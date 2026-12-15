// The AI engines of the browser version. Each reads the chapter and returns JSON matching the
// schema built from the ticked sections (same prompts as the desktop app).
//
// Claude: Anthropic's official SDK (bundled in vendor/), with the user's own API key, called
//         straight from the browser (dangerouslyAllowBrowser: the key is the user's own and stays
//         in this browser).
// Gemini: Google's REST API with the user's own (free) key; the same request format as the
//         desktop app's gemini.py.
// OpenAI: ChatGPT models through the OpenAI API (chat completions, streamed), the user's own key.
// GitHub: GitHub Models (GitHub's OpenAI-style API, the "Copilot" option) with the user's own token.
//         It takes text only, so the page sends the chapter's extracted text, not the PDF.
// The OpenAI and GitHub request formats follow the providers' public documentation as the author
// knows it; they were NOT tried against the real services (tests use a stubbed fetch), and whether
// GitHub Models allows calls from a web page (CORS) is unchecked.
import { Anthropic } from "./vendor/anthropic-sdk-1.3.0.mjs";

export class Stopped extends Error {}
export class UsageLimit extends Error {}

export const CLAUDE_MODELS = [
  { id: "claude-opus-5-5", name: "Claude Opus 5.5 (best)", price: "$4 / $20 per million input / output tokens" },
  { id: "claude-sonnet-5-5", name: "Claude Sonnet 5.5 (cheaper)", price: "$2 / $10 per million input / output tokens" },
  { id: "claude-haiku-5-5", name: "Claude Haiku 5.5 (cheapest)", price: "$0.10 / $0.50 per million input / output tokens" },
];

const mins = s => (s >= 60 ? `${Math.floor(s / 60)} min ${String(Math.floor(s % 60)).padStart(2, "0")} s` : `${Math.floor(s)} s`);

// ------------------------------------------------------------------ Claude

export async function claude({ pdfBase64, prompt, system, schema, apiKey, model, title, log, progress, signal }) {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 3, timeout: 30 * 60 * 1000 });
  const body = {
    model,
    max_tokens: 64000,
    system,
    thinking: { type: "adaptive" },
    output_config: { effort: "high", format: { type: "json_schema", schema } },
    messages: [{ role: "user", content: [
      { type: "document", source: { type: "base64", media_type: "application/pdf", data: pdfBase64 }, title },
      { type: "text", text: prompt },
    ] }],
  };
  // If a safety classifier declines, let the API retry on a suitable model (not offered on Haiku).
  if (!model.startsWith("claude-haiku")) Object.assign(body, { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });

  const started = Date.now();
  let chars = 0, wroteFirst = false, lastShown = 0;
  log(`Sending the chapter PDF (${(pdfBase64.length * 0.75 / 1e6).toFixed(1)} MB) to Claude (${model}) …`);
  let stream;
  try {
    stream = client.beta.messages.stream(body, { signal });
    for await (const event of stream) {
      if (event.type === "message_start") log("Claude accepted the request and is reading the chapter …");
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        if (!wroteFirst) { wroteFirst = true; log(`Claude started writing the answer after ${mins((Date.now() - started) / 1000)}.`); }
        chars += event.delta.text.length;
      }
      const now = Date.now();
      if (now - lastShown > 700) {
        lastShown = now;
        progress(wroteFirst ? `Receiving the answer from Claude: ${chars.toLocaleString()} characters, ${mins((now - started) / 1000)} so far`
                            : `Claude is reading the chapter and thinking … ${mins((now - started) / 1000)} so far`);
      }
    }
  } catch (e) {
    if (signal?.aborted) throw new Stopped("Stopped.");
    if (e instanceof Anthropic.AuthenticationError) throw new Error("The Claude API key was rejected. Check it in Settings.");
    if (e instanceof Anthropic.PermissionDeniedError) throw new Error(`Your Claude API key may not use ${model} (${e.message}).`);
    if (e instanceof Anthropic.RateLimitError) throw new UsageLimit(`Claude rate or usage limit reached (${e.message}).`);
    if (e instanceof Anthropic.BadRequestError) throw new Error(`Claude could not take this request: ${e.message}`);
    if (e instanceof Anthropic.APIConnectionError) throw new Error("Could not reach the Claude API. Check your internet connection.");
    if (e instanceof Anthropic.APIError) throw new Error(`Claude API error ${e.status ?? ""}: ${e.message}`);
    throw e;
  }
  const message = await stream.finalMessage();
  if (message.stop_reason === "refusal") throw new Error(`Claude declined this request (${message.stop_details?.category ?? "no category"}).`);
  if (message.stop_reason === "max_tokens") throw new Error("The output was too long; split the chapter into smaller parts in Settings, or tick fewer sections.");
  const text = message.content.filter(b => b.type === "text").map(b => b.text).join("");
  log(`Claude finished writing: ${text.length.toLocaleString()} characters in ${mins((Date.now() - started) / 1000)}.`);
  let data;
  try { data = JSON.parse(text); } catch { throw new Error("Claude returned incomplete material. Try again, or split the chapter in Settings."); }
  return { data, usage: `Claude ${message.model}: ${message.usage.input_tokens} in / ${message.usage.output_tokens} out tokens` };
}

// ------------------------------------------------------------------ Gemini

const GEMINI = "https://generativelanguage.googleapis.com/v1beta";
const SKIP = /image|tts|audio|live|embed|computer-use|robotics|native|veo|imagen|aqa|learnlm|gemma/i;

async function gemErr(r) {
  try { const j = await r.json(); return [String(j.error?.status || ""), String(j.error?.message || "").slice(0, 300)]; }
  catch { return ["", (await r.text().catch(() => "")).slice(0, 300)]; }
}

const version = id => parseFloat((id.match(/gemini-(\d+(?:\.\d+)?)/) || [0, 0])[1]);
const rank = m => {
  const id = m.id;
  return [/preview|exp|latest|\d{3}$|-\d{2}-\d{2}/.test(id) ? 1 : 0, id.includes("flash") && !id.includes("lite") ? 0 : 1,
          id.includes("lite") ? 1 : 0, -version(id), id];
};
const cmp = (a, b) => { const x = rank(a), y = rank(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; return 0; };

export async function geminiModels(apiKey) {
  const out = []; let token = "";
  for (let i = 0; i < 10; i++) {
    const url = `${GEMINI}/models?pageSize=100${token ? `&pageToken=${encodeURIComponent(token)}` : ""}`;
    let r;
    try { r = await fetch(url, { headers: { "x-goog-api-key": apiKey } }); }
    catch { throw new Error("Could not reach the Gemini API. Check your internet connection."); }
    if (!r.ok) {
      const [status, msg] = await gemErr(r);
      if (/api.?key|API_KEY|permission|unauthenticated/i.test(msg + status)) throw new Error(`The Gemini API key was rejected (${msg || status}).`);
      throw new Error(`Gemini API error ${r.status} ${status}: ${msg}`);
    }
    const j = await r.json();
    for (const m of j.models || []) {
      const id = String(m.name || "").replace(/^models\//, "");
      if (id.startsWith("gemini") && (m.supportedGenerationMethods || []).includes("generateContent") && !SKIP.test(id))
        out.push({ id, name: m.displayName || id, outputLimit: m.outputTokenLimit || 0 });
    }
    token = j.nextPageToken || "";
    if (!token) break;
  }
  return out.sort(cmp);
}

class ModelUnavailable extends Error {}

// Why Gemini stopped and what it counted, for messages and the console: "stop reason STOP;
// promptTokenCount 1234, candidatesTokenCount 0". Every numeric usage field is shown as Google sends it.
const stopInfo = (finish, usage) => `stop reason ${finish || "none given"}; ` +
  (Object.entries(usage).filter(([, v]) => typeof v === "number").map(([k, v]) => `${k} ${v}`).join(", ") || "no token counts");

async function geminiOnce({ pdfBase64, prompt, system, schema, apiKey, model, outputLimit, log, progress, signal, simplified = false }) {
  const config = { responseMimeType: "application/json", responseJsonSchema: simplified ? simplify(schema) : schema };
  if (outputLimit) config.maxOutputTokens = outputLimit;
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: [{ inlineData: { mimeType: "application/pdf", data: pdfBase64 } }, { text: prompt }] }],
    generationConfig: config,
  });
  const url = `${GEMINI}/models/${model}:streamGenerateContent?alt=sse`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const sent = Date.now();
    log(`Sending the chapter PDF (${(pdfBase64.length * 0.75 / 1e6).toFixed(1)} MB) to Google Gemini (${model})${attempt > 1 ? ` (attempt ${attempt})` : ""} …`);
    const tick = setInterval(() => progress(`Waiting for Google's reply … ${mins((Date.now() - sent) / 1000)} so far (Gemini reads and thinks before it answers)`), 1000);
    let r;
    try { r = await fetch(url, { method: "POST", headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" }, body, signal }); }
    catch (e) { clearInterval(tick); if (signal?.aborted) throw new Stopped("Stopped."); throw new Error("Could not reach the Gemini API. Check your internet connection."); }
    clearInterval(tick);
    if (r.ok) return readGemini(r, { log, progress, signal, sent });
    const [status, msg] = await gemErr(r);
    if (r.status === 429 || status === "RESOURCE_EXHAUSTED") throw new UsageLimit(msg || "usage limit reached");
    if (r.status === 404) throw new ModelUnavailable(`not available to this key (${msg})`);
    if (r.status === 400 && !simplified && /schema/i.test(msg)) {
      log("Google did not accept the detailed output format; retrying with a simpler one …");
      return geminiOnce({ pdfBase64, prompt, system, schema, apiKey, model, outputLimit, log, progress, signal, simplified: true });
    }
    if ([500, 502, 503, 504].includes(r.status)) {
      if (attempt >= 2 && /high demand|overloaded/i.test(msg)) throw new ModelUnavailable(`busy (HTTP ${r.status}: ${msg.slice(0, 120)})`);
      if (attempt === 3) throw new ModelUnavailable(`busy after ${attempt} tries (HTTP ${r.status})`);
      log(`Google is busy (HTTP ${r.status}: ${msg.slice(0, 120) || "no details"}). Trying again in ${10 * attempt} s …`);
      await new Promise(res => setTimeout(res, 10000 * attempt));
      continue;
    }
    if (/api.?key|API_KEY|permission|unauthenticated/i.test(msg + status)) throw new Error(`The Gemini API key was rejected (${msg || status}).`);
    if (r.status === 401 || r.status === 403 || /too large|size|exceed|pages/i.test(msg)) throw new Error(`Gemini API error ${r.status} ${status}: ${msg}`);
    throw new ModelUnavailable(`Gemini API error ${r.status} ${status}: ${msg}`);
  }
}

async function readGemini(r, { log, progress, signal, sent }) {
  log(`Google accepted the request after ${mins((Date.now() - sent) / 1000)}; Gemini is writing.`);
  const reader = r.body.getReader(), dec = new TextDecoder("utf-8");
  let buf = "", text = "", finish = "", block = "", usage = {}, first = false, last = 0;
  const take = chunk => {
    let d; try { d = JSON.parse(chunk); } catch { return; }
    if (d.error) {
      if (d.error.status === "RESOURCE_EXHAUSTED" || d.error.code === 429) throw new UsageLimit(d.error.message || "usage limit reached");
      throw new ModelUnavailable(`Gemini reported an error while answering: ${d.error.status || ""} ${d.error.message || ""}`);
    }
    if (d.promptFeedback?.blockReason) block = d.promptFeedback.blockReason;
    Object.assign(usage, d.usageMetadata || {});
    const c = (d.candidates || [])[0];
    if (c) {
      for (const p of c.content?.parts || []) if (p.text && !p.thought) {
        if (!first) { first = true; log(`Gemini started writing the answer, ${mins((Date.now() - sent) / 1000)} after sending.`); }
        text += p.text;
      }
      if (c.finishReason) finish = c.finishReason;
    }
  };
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const event = buf.slice(0, i); buf = buf.slice(i + 2);
        const data = event.split("\n").filter(l => l.startsWith("data: ")).map(l => l.slice(6)).join("\n");
        if (data) take(data);
      }
      const now = Date.now();
      if (now - last > 700) { last = now; progress(`Receiving the answer from Gemini: ${text.length.toLocaleString()} characters, ${mins((now - sent) / 1000)} since sending`); }
    }
    if (buf.trim().startsWith("data: ")) take(buf.trim().slice(6));
  } catch (e) {
    if (signal?.aborted) throw new Stopped("Stopped.");
    if (e instanceof UsageLimit || e instanceof ModelUnavailable) throw e;
    throw new ModelUnavailable(`the connection to Google dropped while Gemini was answering (${e.message})`);
  }
  const info = stopInfo(finish, usage);
  if (block) throw new Error(`Gemini declined this request (${block}).`);
  log(`Gemini finished writing: ${text.length.toLocaleString()} characters, ${mins((Date.now() - sent) / 1000)} after sending (${info}).`);
  // A reply with no text (seen 2026-11-16 as "0 characters") counts as a model that is not answering,
  // so the next model is tried; the reason Google gave is kept in the message.
  if (!text.trim()) throw new ModelUnavailable(`it answered with no text (${info})`);
  if (finish === "MAX_TOKENS") throw new ModelUnavailable(`The output was too long for Gemini; split the chapter into smaller parts in Settings (${info}).`);
  if (finish && finish !== "STOP") throw new ModelUnavailable(`Gemini stopped early (${info}). Try again, or split the chapter in Settings.`);
  let data;
  try { data = JSON.parse(text); } catch { throw new ModelUnavailable(`Gemini returned incomplete material (${info}). Try again, or split the chapter in Settings.`); }
  return { data, usage: `${usage.promptTokenCount ?? "?"} in / ${usage.candidatesTokenCount ?? "?"} out tokens` };
}

function simplify(schema) {
  const s = JSON.parse(JSON.stringify(schema));
  const walk = n => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (n && typeof n === "object") {
      delete n.additionalProperties;
      if (n.type === "integer" && n.enum) { n.description = `${n.description || ""} One of: ${n.enum.join(", ")}.`.trim(); delete n.enum; }
      Object.values(n).forEach(walk);
    }
  };
  walk(s);
  return s;
}

// A model that answered while the chosen one did not is tried first for 30 minutes (same as the
// desktop app's stand-in). Kept in memory only, with the key it was found for.
const STANDIN_MS = 30 * 60 * 1000;
let standin = null;

// The chosen model first (or the stand-in, if one answered recently); if a model fails (busy, withdrawn,
// out of quota, empty, cut off or unreadable answer, ...), every other model the key lists, one by one
// (Flash models first).
export async function gemini(opts) {
  const { apiKey, model, log } = opts;
  const queue = [{ id: model, outputLimit: opts.outputLimit || 0 }], tried = [];
  if (standin && standin.apiKey === apiKey && standin.until > Date.now() && standin.id !== model) {
    log(`Trying ${standin.id} first: it answered recently while ${model} did not.`);
    queue.unshift({ id: standin.id, outputLimit: standin.outputLimit });
  }
  let lookedUp = false, limits = 0;
  while (queue.length) {
    const m = queue.shift();
    try {
      const res = await geminiOnce({ ...opts, model: m.id, outputLimit: m.outputLimit });
      if (m.id !== model) {
        standin = { id: m.id, outputLimit: m.outputLimit, apiKey, until: Date.now() + STANDIN_MS };
        log(`Tip: ${m.id} answered while ${model} did not. You can choose ${m.id} in Settings.`);
      } else standin = null;
      return { data: res.data, usage: `Gemini ${m.id}: ${res.usage}` };
    } catch (e) {
      if (!(e instanceof ModelUnavailable) && !(e instanceof UsageLimit)) throw e;
      if (standin && standin.id === m.id) standin = null;
      limits += e instanceof UsageLimit ? 1 : 0;
      tried.push(`${m.id}: ${e instanceof UsageLimit ? `usage limit reached (${e.message.slice(0, 160)})` : e.message}`);
      if (!lookedUp) {
        lookedUp = true;
        try {
          const skip = new Set([m.id, ...queue.map(q => q.id)]);
          const others = (await geminiModels(apiKey)).filter(x => !skip.has(x.id));
          queue.push(...others.sort((a, b) => !a.id.includes("flash") - !b.id.includes("flash")));
        } catch { /* no fallbacks */ }
      }
      if (queue.length) log(`Gemini ${m.id} ${e instanceof UsageLimit ? "has reached your key's usage limit" : `did not give an answer (${e.message})`}. Trying ${queue[0].id} instead …`);
    }
  }
  if (limits === tried.length) throw new UsageLimit(`every model tried has reached its limit: ${tried.join("; ")}`);
  throw new Error(`No Gemini model answered. ${tried.join(" | ")}. Try again later, choose another model in Settings, or split the chapter.`);
}


// ------------------------------------------------------------------ OpenAI (ChatGPT) and GitHub Models (Copilot)

const PROVIDERS = {
  openai: { name: "OpenAI", url: "https://api.openai.com/v1/chat/completions", pdf: true,
            headers: k => ({ Authorization: `Bearer ${k}` }) },
  github: { name: "GitHub Models", url: "https://models.github.ai/inference/chat/completions", pdf: false,
            headers: k => ({ Authorization: `Bearer ${k}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }) },
};
const netError = provider => new Error(provider === "github"
  ? "Could not reach GitHub Models from this page. GitHub may not allow web pages to call it (a browser CORS limit), or the connection failed. Try the desktop app, or another AI here."
  : "Could not reach the OpenAI API. Check your internet connection.");

async function chatErr(r) {
  try { const j = await r.json(); const e = j.error || j; return [String(e.code || e.type || ""), String(e.message || "").slice(0, 300)]; }
  catch { return ["", ""]; }
}
const gptVersion = id => parseFloat((id.match(/gpt-(\d+(?:\.\d+)?)/) || [0, 0])[1]);
const isMini = id => /mini|nano|lite/i.test(id);

// Models the key can use for text, best guess first. OpenAI: gpt-/chatgpt-/o-series, newest gpt version first,
// full-size before mini; the id list has no output limits.
export async function openaiModels(apiKey) {
  let r;
  try { r = await fetch("https://api.openai.com/v1/models", { headers: PROVIDERS.openai.headers(apiKey) }); }
  catch { throw netError("openai"); }
  if (!r.ok) {
    const [code, msg] = await chatErr(r);
    if (r.status === 401 || r.status === 403) throw new Error(`The OpenAI API key was rejected (${msg || code || r.status}).`);
    throw new Error(`OpenAI API error ${r.status}: ${msg || code}`);
  }
  const j = await r.json();
  const keep = id => /^(gpt-|chatgpt-|o\d)/.test(id) && !/audio|realtime|image|tts|transcribe|embed|moderation|search|instruct|codex|dall|whisper/i.test(id);
  const dated = id => /-\d{4}-\d{2}-\d{2}$|-\d{4}$|preview/.test(id) ? 1 : 0;
  return (j.data || []).map(m => String(m.id || "")).filter(keep)
    .map(id => ({ id, name: id, outputLimit: 0 }))
    .sort((a, b) => (gptVersion(b.id) - gptVersion(a.id)) || (isMini(a.id) - isMini(b.id)) || (dated(a.id) - dated(b.id)) || (a.id < b.id ? -1 : 1));
}

// GitHub Models catalog: [{id: "openai/gpt-4.1", name, limits: {max_output_tokens}, rate_limit_tier}].
export async function githubModels(token) {
  let r;
  try { r = await fetch("https://models.github.ai/catalog/models", { headers: PROVIDERS.github.headers(token) }); }
  catch { throw netError("github"); }
  if (!r.ok) {
    const [code, msg] = await chatErr(r);
    if (r.status === 401 || r.status === 403) throw new Error(`The GitHub token was rejected (${msg || code || r.status}). It needs the “models: read” permission.`);
    throw new Error(`GitHub Models error ${r.status}: ${msg || code}`);
  }
  const j = await r.json();
  const list = Array.isArray(j) ? j : j.models || [];
  return list.filter(m => m.id && !/embed/i.test(`${m.id} ${m.rate_limit_tier || ""}`))
    .map(m => ({ id: String(m.id), name: m.name || String(m.id), outputLimit: m.limits?.max_output_tokens || 0 }))
    .sort((a, b) => (!a.id.startsWith("openai/") - !b.id.startsWith("openai/")) || (isMini(a.id) - isMini(b.id))
      || (gptVersion(b.id) - gptVersion(a.id)) || (a.id < b.id ? -1 : 1));
}

async function chatOnce({ provider, pdfBase64, text, prompt, system, schema, apiKey, model, log, progress, signal, simplified = false }) {
  const P = PROVIDERS[provider];
  const userContent = P.pdf
    ? [{ type: "file", file: { filename: "chapter.pdf", file_data: `data:application/pdf;base64,${pdfBase64}` } }, { type: "text", text: prompt }]
    : `${prompt}\n\n${text}`;
  const body = JSON.stringify({
    model, stream: true, stream_options: { include_usage: true },
    messages: [{ role: "system", content: system }, { role: "user", content: userContent }],
    response_format: { type: "json_schema", json_schema: { name: "notes", schema: simplified ? simplify(schema) : schema, strict: false } },
  });
  const size = P.pdf ? `the chapter PDF (${(pdfBase64.length * 0.75 / 1e6).toFixed(1)} MB)` : `the chapter text (${(text.length / 1e3).toFixed(0)} thousand characters)`;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const sent = Date.now();
    log(`Sending ${size} to ${P.name} (${model})${attempt > 1 ? ` (attempt ${attempt})` : ""} …`);
    const tick = setInterval(() => progress(`Waiting for ${P.name}'s reply … ${mins((Date.now() - sent) / 1000)} so far (the model reads and thinks before it answers)`), 1000);
    let r;
    try { r = await fetch(P.url, { method: "POST", headers: { ...P.headers(apiKey), "Content-Type": "application/json" }, body, signal }); }
    catch { clearInterval(tick); if (signal?.aborted) throw new Stopped("Stopped."); throw netError(provider); }
    clearInterval(tick);
    if (r.ok) return readChat(r, { P, log, progress, signal, sent });
    const [code, msg] = await chatErr(r);
    if (r.status === 401 || r.status === 403) throw new Error(provider === "github"
      ? `The GitHub token was rejected (${msg || code || r.status}). It needs the “models: read” permission.`
      : `The OpenAI API key was rejected (${msg || code || r.status}).`);
    if (r.status === 429) throw new UsageLimit(msg || "usage limit reached");
    if (r.status === 404) throw new ModelUnavailable(`not available to this key (${msg})`);
    if (r.status === 400 && !simplified && /schema|response_format/i.test(msg)) {
      log(`${P.name} did not accept the detailed output format; retrying with a simpler one …`);
      return chatOnce({ provider, pdfBase64, text, prompt, system, schema, apiKey, model, log, progress, signal, simplified: true });
    }
    if ([500, 502, 503, 504].includes(r.status)) {
      if (attempt === 2) throw new ModelUnavailable(`busy after ${attempt} tries (HTTP ${r.status})`);
      log(`${P.name} is busy (HTTP ${r.status}: ${msg.slice(0, 120) || "no details"}). Trying again in 5 s …`);
      await new Promise(res => setTimeout(res, 5000));
      continue;
    }
    throw new ModelUnavailable(`${P.name} error ${r.status}: ${msg || code}`);
  }
}

// Server-sent events: "data: {json}" lines, text in choices[0].delta.content, "data: [DONE]" at the end.
async function readChat(r, { P, log, progress, signal, sent }) {
  log(`${P.name} accepted the request after ${mins((Date.now() - sent) / 1000)}; the model is writing.`);
  const reader = r.body.getReader(), dec = new TextDecoder("utf-8");
  let buf = "", text = "", finish = "", usage = {}, first = false, last = 0;
  const take = chunk => {
    if (chunk === "[DONE]") return;
    let d; try { d = JSON.parse(chunk); } catch { return; }
    if (d.error) {
      if (d.error.code === "rate_limit_exceeded" || d.error.type === "rate_limit_error" || d.error.code === 429) throw new UsageLimit(d.error.message || "usage limit reached");
      throw new ModelUnavailable(`${P.name} reported an error while answering: ${d.error.message || d.error.code || ""}`);
    }
    if (d.usage) usage = d.usage;
    const c = (d.choices || [])[0];
    if (c) {
      const piece = c.delta?.content;
      if (typeof piece === "string" && piece) {
        if (!first) { first = true; log(`${P.name} started writing the answer, ${mins((Date.now() - sent) / 1000)} after sending.`); }
        text += piece;
      }
      if (c.finish_reason) finish = c.finish_reason;
    }
  };
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.search(/\r?\n\r?\n/)) >= 0) {
        const m = buf.slice(i).match(/^\r?\n\r?\n/), event = buf.slice(0, i); buf = buf.slice(i + m[0].length);
        const data = event.split(/\r?\n/).filter(l => l.startsWith("data:")).map(l => l.slice(5).trim()).join("\n");
        if (data) take(data);
      }
      const now = Date.now();
      if (now - last > 700) { last = now; progress(`Receiving the answer from ${P.name}: ${text.length.toLocaleString()} characters, ${mins((now - sent) / 1000)} since sending`); }
    }
    const rest = buf.trim();
    if (rest.startsWith("data:")) take(rest.slice(5).trim());
  } catch (e) {
    if (signal?.aborted) throw new Stopped("Stopped.");
    if (e instanceof UsageLimit || e instanceof ModelUnavailable) throw e;
    throw new ModelUnavailable(`the connection to ${P.name} dropped while it was answering (${e.message})`);
  }
  const info = `finish reason ${finish || "none given"}; ${usage.prompt_tokens ?? "?"} in / ${usage.completion_tokens ?? "?"} out tokens`;
  log(`${P.name} finished writing: ${text.length.toLocaleString()} characters, ${mins((Date.now() - sent) / 1000)} after sending (${info}).`);
  if (finish === "content_filter") throw new Error(`${P.name} declined this request (content filter).`);
  if (finish === "length") throw new Error("The output was too long for this model; split the chapter into smaller parts in Settings, or tick fewer sections.");
  if (!text.trim()) throw new ModelUnavailable(`it answered with no text (${info})`);
  let data;
  const bare = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");      // some models fence the JSON
  try { data = JSON.parse(bare); } catch { throw new ModelUnavailable(`${P.name} returned incomplete material (${info}). Try again, or split the chapter in Settings.`); }
  return { data, usage: `${usage.prompt_tokens ?? "?"} in / ${usage.completion_tokens ?? "?"} out tokens` };
}

// The chosen model first; if it is busy, withdrawn, out of quota or gives no usable answer, up to two other
// models the key lists (the desktop app tries them all; the page stops sooner because each try can take minutes).
async function chat(provider, opts, list) {
  const { model, log } = opts, P = PROVIDERS[provider];
  const queue = [model], tried = [];
  let lookedUp = false, limits = 0;
  while (queue.length) {
    const id = queue.shift();
    try {
      const res = await chatOnce({ ...opts, provider, model: id });
      if (id !== model) log(`Tip: ${id} answered while ${model} did not. You can choose ${id} in Settings.`);
      return { data: res.data, usage: `${P.name} ${id}: ${res.usage}` };
    } catch (e) {
      if (!(e instanceof ModelUnavailable) && !(e instanceof UsageLimit)) throw e;
      limits += e instanceof UsageLimit ? 1 : 0;
      tried.push(`${id}: ${e instanceof UsageLimit ? `usage limit reached (${e.message.slice(0, 160)})` : e.message}`);
      if (!lookedUp) {
        lookedUp = true;
        try { queue.push(...(await list(opts.apiKey)).map(m => m.id).filter(x => x !== id && x !== model).slice(0, 2)); } catch { /* no fallbacks */ }
      }
      if (queue.length) log(`${P.name} ${id} ${e instanceof UsageLimit ? "has reached your usage limit" : `did not give an answer (${e.message})`}. Trying ${queue[0]} instead …`);
    }
  }
  if (limits === tried.length) throw new UsageLimit(`every model tried has reached its limit: ${tried.join("; ")}`);
  throw new Error(`No ${P.name} model answered. ${tried.join(" | ")}. Try again later, choose another model in Settings, or split the chapter.`);
}

export const openai = opts => chat("openai", opts, openaiModels);
export const github = opts => chat("github", opts, githubModels);

// Text of the PDF's pages for the text-only engine (pdf.js, vendored; no CDN). Pages are labelled
// "--- Page n ---", counting from `firstPage`.
export async function pdfText(bytes, firstPage = 1) {
  const at = f => new URL(`./vendor/${f}`, import.meta.url).href;
  const mod = await import(at("pdf.min.mjs"));
  // Run pdf.js's worker code in the page itself (no separate Worker; same approach as the claude.ai page).
  globalThis.pdfjsWorker = await import(at("pdf.worker.min.mjs"));
  mod.GlobalWorkerOptions.workerSrc = at("pdf.worker.min.mjs");
  const pdf = await mod.getDocument({ data: new Uint8Array(bytes) }).promise;
  const pages = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const tc = await (await pdf.getPage(p)).getTextContent();
    pages.push(`--- Page ${firstPage + p - 1} ---\n` + tc.items.map(it => it.str + (it.hasEOL ? "\n" : "")).join("").replace(/[ \t]+\n/g, "\n").trim());
  }
  return pages.join("\n\n");
}
