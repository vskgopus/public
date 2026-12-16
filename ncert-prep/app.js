// NCERTNotezo in the browser: choose a chapter, download it from NCERT, hand the file to the
// page, and the AI (the user's own Claude, Gemini, OpenAI or GitHub key) writes the material, which the
// browser prints or saves as a PDF. Nothing is sent anywhere except to the chosen AI.
import { DATA } from "./data.js";
import { CLAUDE_MODELS, Stopped, UsageLimit, claude, gemini, geminiModels, openai, openaiModels, github, githubModels, pdfText } from "./ai.js";
import { documentHtml, esc } from "./render.js";
import { inAppBrowser } from "./inapp.js";

const $ = id => document.getElementById(id);
const opt = (sel, items) => { sel.innerHTML = items.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join(""); };

// ------------------------------------------------------------------ settings (this browser only)
// A built-in browser (Instagram, Facebook …) often cannot print or save a PDF: say so at the top.
const IN_APP = inAppBrowser();
if (IN_APP) {
  $("inappname").textContent = IN_APP; $("inapp").hidden = false;
  $("copylink").onclick = async () => {
    try { await navigator.clipboard.writeText(location.href); $("copylink").textContent = "Link copied. Paste it in Chrome or Safari."; }
    catch { $("copylink").textContent = "Could not copy: press and hold the address and copy it."; }
  };
}
const SAVED = "ncert-prep-settings", KEYS = "ncert-prep-keys";
const store = {
  get(k, area = localStorage) { try { return JSON.parse(area.getItem(k) || "{}"); } catch { return {}; } },
  set(k, v, area = localStorage) { try { area.setItem(k, JSON.stringify(v)); } catch { /* private mode: keep in memory */ } },
  drop(k, area = localStorage) { try { area.removeItem(k); } catch { /* ignore */ } },
};
let S = { engine: "claude", claudeModel: CLAUDE_MODELS[0].id, geminiModel: "", geminiOutputLimit: 0, openaiModel: "", githubModel: "", split: 0,
          sections: DATA.defaultSections, practiceCounts: DATA.practiceCounts, remember: false, ...store.get(SAVED) };
if (S.practiceCounts && !("ar" in S.practiceCounts)) S.practiceCounts = DATA.practiceCounts;   // saved for the old paper layout
let K = { claude: "", gemini: "", openai: "", github: "", ...store.get(KEYS, S.remember ? localStorage : sessionStorage) };
const saveSettings = () => store.set(SAVED, S);
function saveKeys() {
  store.drop(KEYS, localStorage); store.drop(KEYS, sessionStorage);
  store.set(KEYS, K, S.remember ? localStorage : sessionStorage);
}

// ------------------------------------------------------------------ chapter picker
const C = DATA.catalog;
const MAX_CHAPTERS = 6;                      // same limit as the desktop app
const clsLabel = c => c === "11-12" ? "Class 11–12 (combined)" : `Class ${c}`;
const book = () => (C[$("cls").value]?.[$("subject").value] || []).find(b => b[0] === $("book").value);
const nn = n => String(n).padStart(2, "0");
// The list holds every book of the subject (Part I and II, several readers), so one document can take chapters from two.
const books = () => C[$("cls").value]?.[$("subject").value] || [];
const bookLabel = b => books().filter(x => x[1] === b[1]).length > 1 ? `${b[1]} (${b[0]})` : b[1];   // book_labels() in ncert.py
const chapters = () => [...document.querySelectorAll("#chs input:checked")].map(i => ({ code: i.dataset.code, n: +i.value }));
const chapterCode = c => `${c.code}${nn(c.n)}`;
const chapterUrl = c => DATA.chapterUrl.replace("{code}", c.code).replace("{nn}", nn(c.n));
// The ticked chapters by book: [[title, [numbers]]]
const groupsOf = list => [...new Set(list.map(c => c.code))].map(code => [bookLabel(books().find(b => b[0] === code)), list.filter(c => c.code === code).map(c => c.n)]);
const nameOf = list => { const two = groupsOf(list).length > 1; return c => `${c.n}${two ? ` of ${bookLabel(books().find(b => b[0] === c.code))}` : ""}`; };
function fillClasses() { opt($("cls"), Object.keys(C).map(c => [c, clsLabel(c)])); $("cls").value = C["10"] ? "10" : Object.keys(C)[0]; fillSubjects(); }
function fillSubjects() { opt($("subject"), Object.keys(C[$("cls").value]).sort().map(s => [s, s])); if (C[$("cls").value].Science) $("subject").value = "Science"; fillBooks(); }
function fillBooks() { opt($("book"), C[$("cls").value][$("subject").value].map(b => [b[0], b[1]])); fillChapters(); }
function fillChapters() {
  const chosenBook = book(), all = books(), rows = [];
  for (const b of all) {
    if (all.length > 1) rows.push(`<div class="chbook">${esc(bookLabel(b))}</div>`);
    for (let i = b[2]; i <= b[3]; i++) rows.push(`<label><input type="checkbox" name="ch" value="${i}" data-code="${esc(b[0])}" aria-label="${esc(b[1])} chapter ${i}"${b[0] === chosenBook[0] && i === b[2] ? " checked" : ""}><span>${i}</span></label>`);
  }
  $("chs").innerHTML = rows.join(""); chaptersChanged();
}
function chaptersChanged() {
  const ns = chapters(), many = ns.length > 1, named = nameOf(ns);
  document.querySelectorAll("#chs input").forEach(i => i.disabled = !i.checked && ns.length >= MAX_CHAPTERS);
  $("chhint").textContent = !ns.length ? "Tick at least one chapter."
    : many ? `${ns.length} chapters in one document: one AI request per chapter (more if you split long chapters), and a practice test for each chapter.${ns.length >= MAX_CHAPTERS ? ` That is the most for one document.` : ""}`
    : `One chapter. Tick more chapters, in any order, to prepare several (up to ${MAX_CHAPTERS}) in one document.`;
  $("getpdfh").textContent = many ? "Get the chapter PDFs" : "Get the chapter PDF";
  $("dls").innerHTML = ns.map(c => `<a class="bigbtn" href="${esc(chapterUrl(c))}" target="_blank" rel="noopener noreferrer">Download chapter ${esc(named(c))} from NCERT</a>`).join("");
  $("choose").textContent = many ? "Next: use the downloaded files" : "Next: use the downloaded file";
  $("dlall").hidden = $("dlallhint").hidden = !many;
  $("dlall").textContent = `Download all ${ns.length} chapters`;
  $("wantname").textContent = ns.map(c => `${chapterCode(c)}.pdf`).join(", ");
  $("choosehint").lastChild.textContent = many ? " from Downloads (select them all at once, or choose again to add more). You can also drop them here." : " from Downloads. You can also drop it here.";
  $("pagesrange").hidden = many;            // a page range only makes sense for one chapter
  fileNotes = [];
  showFiles();
}
$("cls").onchange = fillSubjects; $("subject").onchange = fillBooks; $("book").onchange = fillChapters;
$("chs").onchange = chaptersChanged;

// ------------------------------------------------------------------ the chapter files
const FILES = new Map();   // "jesc101" -> { name, bytes: Uint8Array, pages, odd } (odd: a single chapter given a file with another name)
let fileNotes = [];
const fileKey = c => chapterCode(c).toLowerCase();
async function useFiles(list) {
  const files = [...list || []];
  if (!files.length) return;
  if (!chapters().length) { $("chhint").textContent = "Tick at least one chapter first."; return; }
  const ns = chapters(), want = ns.map(fileKey);
  fileNotes = [];
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-") { fileNotes.push(`“${file.name}” is not a PDF file. Choose the chapter PDFs you downloaded.`); continue; }
    let pages = 0;
    try { pages = (await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true })).getPageCount(); }
    catch { fileNotes.push(`“${file.name}” could not be read as a PDF. Download it again from NCERT.`); continue; }
    const base = file.name.toLowerCase().replace(/\s*\(\d+\)(?=\.pdf$)/, "").replace(/\.pdf$/, "");
    if (want.includes(base)) FILES.set(base, { name: file.name, bytes, pages, odd: false });
    else if (want.length === 1) FILES.set(want[0], { name: file.name, bytes, pages, odd: true });
    else fileNotes.push(`“${file.name}” is not one of the chosen chapters (${ns.map(c => `${chapterCode(c)}.pdf`).join(", ")}); it was skipped.`);
  }
  showFiles();
}
function showFiles() {
  const ns = chapters(), named = nameOf(ns);
  const rows = ns.map(c => {
    const n = esc(named(c)), f = FILES.get(fileKey(c)), want = `${chapterCode(c)}.pdf`, size = f && `${(f.bytes.length / 1e6).toFixed(1)} MB · ${f.pages} pages`;
    if (!f) return { warn: true, html: `<div class="miss">Chapter ${n}: <b>${esc(want)}</b> not chosen yet</div>` };
    if (f.odd) return { warn: true, html: `<div><b>${esc(f.name)}</b> · ${size}<br>This is not the file NCERT names <b>${esc(want)}</b>. If it is the right chapter you can continue; otherwise choose ${esc(want)}.</div>` };
    return { warn: false, html: `<div>${ns.length > 1 ? `Chapter ${n}: ` : ""}<b>${esc(f.name)}</b> · ${size} ✓</div>` };
  });
  const have = rows.some(r => !r.html.includes('class="miss"'));
  if (!have && !fileNotes.length) { $("filebox").hidden = true; return; }
  $("filebox").innerHTML = rows.map(r => r.html).join("") + fileNotes.map(m => `<div class="miss">${esc(m)}</div>`).join("");
  $("filebox").hidden = false; $("filebox").classList.toggle("warn", rows.some(r => r.warn) || fileNotes.length > 0);
}

$("choose").onclick = async () => {
  if (window.showOpenFilePicker) {        // Chrome / Edge on a computer: open straight in Downloads
    try {
      const hs = await window.showOpenFilePicker({ startIn: "downloads", multiple: true, types: [{ description: "PDF", accept: { "application/pdf": [".pdf"] } }] });
      return useFiles(await Promise.all(hs.map(h => h.getFile())));
    } catch (e) { if (e.name === "AbortError") return; }
  }
  $("file").click();
};
// One button opens every chosen chapter's NCERT link (one tab each). The page cannot save NCERT's files into a folder itself:
// ncert.nic.in does not let web pages read its files, which is why the person downloads them.
$("dlall").onclick = () => {
  const links = [...document.querySelectorAll("#dls a")];
  links.forEach(a => window.open(a.href, "_blank", "noopener,noreferrer"));
  $("dlallhint").textContent = `Opened ${links.length} tabs. Save each PDF from its tab with the download (↓) button, all into one folder. If only the first tab opened, allow pop-ups for this page (the icon in the address bar) and press the button again.`;
};
// Attach everything in a folder in one go (Chrome / Edge on a computer): the chosen chapters found there are used.
if (window.showDirectoryPicker) $("choosedir").hidden = $("choosedirhint").hidden = false;
$("choosedir").onclick = async () => {
  try {
    const dir = await window.showDirectoryPicker({ startIn: "downloads" });
    const want = new Set(chapters().map(fileKey)), found = [];
    for await (const [name, handle] of dir.entries()) {
      if (handle.kind !== "file" || !/\.pdf$/i.test(name)) continue;
      if (want.has(name.toLowerCase().replace(/\s*\(\d+\)(?=\.pdf$)/, "").replace(/\.pdf$/, ""))) found.push(await handle.getFile());
    }
    if (!found.length) { fileNotes = [`None of ${chapters().map(c => `${chapterCode(c)}.pdf`).join(", ")} is in that folder.`]; showFiles(); return; }
    return useFiles(found);
  } catch (e) { if (e.name !== "AbortError") { fileNotes = ["Could not read that folder: " + e.message]; showFiles(); } }
};
$("file").onchange = () => { useFiles($("file").files); $("file").value = ""; };
const box = $("getpdf");
box.addEventListener("dragover", e => { e.preventDefault(); box.classList.add("drop"); });
box.addEventListener("dragleave", () => box.classList.remove("drop"));
box.addEventListener("drop", e => { e.preventDefault(); box.classList.remove("drop"); useFiles(e.dataTransfer.files); });

// ------------------------------------------------------------------ sections
const SEC = () => [...document.querySelectorAll("input[name=sec]")];
const chosen = () => SEC().filter(b => b.checked).map(b => b.value);
const TC = () => [...document.querySelectorAll("[data-tc]")];
const counts = () => Object.fromEntries(TC().map(i => {
  const n = Math.max(0, Math.min(DATA.practiceLimits[i.dataset.tc], Math.floor(+i.value || 0))); return [i.dataset.tc, n]; }));
const testKinds = c => DATA.questionSections.filter(k => Object.entries(c).some(([x, n]) => n > 0 && DATA.countSection[x] === k));
function checkSections() {
  const test = $("sec-test").checked, any = chosen().length > 0, noq = test && !testKinds(counts()).length;
  $("testbox").hidden = !test; $("testhint").hidden = !test;
  $("secmsg").textContent = !any ? "Tick at least one section." : noq ? "The practice test needs at least one question: set a count above 0."
    : "Figures from the book are in the desktop app for now. Each extra section adds time and AI usage.";
  $("secmsg").className = "hint" + (any && !noq ? "" : " error");
  return any && !noq;
}
const sectionsChanged = () => { checkSections(); S.sections = chosen(); S.practiceCounts = counts(); saveSettings(); };
SEC().forEach(b => { b.checked = S.sections.includes(b.value); b.onchange = sectionsChanged; });
TC().forEach(i => { i.value = S.practiceCounts?.[i.dataset.tc] ?? DATA.practiceCounts[i.dataset.tc]; i.onchange = sectionsChanged; });
checkSections();

// ------------------------------------------------------------------ AI card + settings
const ENGINES = {   // engine -> what the card and the checks need
  claude: { name: "Claude API", key: "Anthropic API key", model: () => S.claudeModel },
  gemini: { name: "Google Gemini", key: "Gemini API key", model: () => S.geminiModel },
  openai: { name: "ChatGPT (OpenAI API)", key: "OpenAI API key", model: () => S.openaiModel },
  github: { name: "GitHub Copilot (GitHub Models)", key: "GitHub token", model: () => S.githubModel },
};
const engineReady = () => !!K[S.engine] && !!ENGINES[S.engine].model();
function aiCard() {
  const E = ENGINES[S.engine] || ENGINES.claude, ready = engineReady();
  const model = S.engine === "claude" ? (CLAUDE_MODELS.find(m => m.id === S.claudeModel)?.name || S.claudeModel) : (E.model() || "no model yet");
  $("ainame").textContent = E.name;
  $("aidot").className = "dot " + (ready ? "ok" : "warn");
  $("aidetail").textContent = ready ? `Model: ${model}. Your key is saved in this browser only${S.remember ? "" : " (until you close this tab)"}.`
    : `Add your ${E.key} in Settings to start.`;
  $("aisetup").textContent = ready ? "Change AI" : "Set up the AI";
  for (const [id, short] of [["claude", "claude"], ["gemini", "gem"], ["openai", "openai"], ["github", "github"]]) {
    $(`eng-${short}`).checked = S.engine === id; $(`opt-${short}`).classList.toggle("sel", S.engine === id);
  }
  $("claude-state").textContent = K.claude ? `A key is saved (…${K.claude.slice(-4)}).` : "No key saved yet.";
  $("gem-state").textContent = K.gemini ? `A key is saved (…${K.gemini.slice(-4)}).${S.geminiModel ? ` Model: ${S.geminiModel}.` : ""}` : "No key saved yet.";
  $("openai-state").textContent = K.openai ? `A key is saved (…${K.openai.slice(-4)}).${S.openaiModel ? ` Model: ${S.openaiModel}.` : ""}` : "No key saved yet.";
  $("github-state").textContent = K.github ? `A token is saved (…${K.github.slice(-4)}).${S.githubModel ? ` Model: ${S.githubModel}.` : ""}` : "No token saved yet.";
  $("remember").checked = !!S.remember; $("split").value = String(S.split || 0);
}
opt($("claudemodel"), CLAUDE_MODELS.map(m => [m.id, m.name]));
$("claudemodel").value = S.claudeModel;
const priceNote = () => { $("claudeprice").textContent = `Price (Anthropic list price, Nov 2026): ${CLAUDE_MODELS.find(m => m.id === $("claudemodel").value).price}.`; };
priceNote();
$("claudemodel").onchange = () => { S.claudeModel = $("claudemodel").value; saveSettings(); priceNote(); aiCard(); };
const say = (m, bad) => { $("smsg").textContent = m; $("smsg").className = "msg " + (bad ? "bad" : "ok"); };
const openPanel = () => { $("shade").hidden = false; aiCard(); $("close").focus(); };
const closePanel = () => { $("shade").hidden = true; $("btnsettings").focus(); };
$("btnsettings").onclick = openPanel; $("aisetup").onclick = openPanel; $("close").onclick = closePanel;
$("shade").onclick = e => { if (e.target === $("shade")) closePanel(); };
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("shade").hidden) closePanel(); });
document.querySelectorAll("input[name=engine]").forEach(r => r.onchange = () => { S.engine = r.value; saveSettings(); aiCard(); });
$("saveclaude").onclick = () => {
  const k = $("claudekey").value.trim();
  if (k && !k.startsWith("sk-ant-")) return say("That doesn't look like an Anthropic API key (it should start with sk-ant-).", true);
  K.claude = k; S.engine = "claude"; saveKeys(); saveSettings(); $("claudekey").value = ""; say(k ? "Claude API key saved." : "Claude API key removed."); aiCard();
};
function showGemModels(models) {
  opt($("gemmodel"), models.map(m => [m.id, m.name === m.id ? m.id : `${m.name} (${m.id})`]));
  $("gemmodel").value = S.geminiModel; $("gem-model-row").hidden = !models.length;
  $("gemmodel").onchange = () => { const m = models.find(x => x.id === $("gemmodel").value); S.geminiModel = m.id; S.geminiOutputLimit = m.outputLimit; saveSettings(); aiCard(); };
}
$("savegem").onclick = async () => {
  const k = $("gemkey").value.trim();
  if (!k) { K.gemini = ""; S.geminiModel = ""; saveKeys(); saveSettings(); say("Gemini key removed."); return aiCard(); }
  $("savegem").disabled = true; say("Checking the key with Google…");
  try {
    const models = await geminiModels(k);
    if (!models.length) throw new Error("This key works but Google lists no Gemini text models for it.");
    K.gemini = k; S.engine = "gemini"; S.geminiModel = models[0].id; S.geminiOutputLimit = models[0].outputLimit;
    saveKeys(); saveSettings(); showGemModels(models); $("gemkey").value = ""; say(`Gemini key saved. Model: ${S.geminiModel}.`);
  } catch (e) { say(e.message, true); }
  $("savegem").disabled = false; aiCard();
};
// ChatGPT (OpenAI) and GitHub Models: same flow as Gemini: check the key by listing models, pick the first, offer the list.
function showModels(kind, models) {
  const sel = $(`${kind}model`), field = kind === "openai" ? "openaiModel" : "githubModel";
  opt(sel, models.map(m => [m.id, m.name === m.id ? m.id : `${m.name} (${m.id})`]));
  sel.value = S[field]; $(`${kind}-model-row`).hidden = !models.length;
  sel.onchange = () => { S[field] = sel.value; saveSettings(); aiCard(); };
}
for (const [kind, list, label, looksOk, badKey] of [
  ["openai", openaiModels, "OpenAI", k => k.startsWith("sk-"), "That doesn't look like an OpenAI API key (it should start with sk-)."],
  ["github", githubModels, "GitHub", k => /^(ghp_|github_pat_|gho_|ghu_)/.test(k), "That doesn't look like a GitHub token (it should start with github_pat_ or ghp_)."]]) {
  $(`save${kind}`).onclick = async () => {
    const k = $(`${kind}key`).value.trim(), field = kind === "openai" ? "openaiModel" : "githubModel";
    if (!k) { K[kind] = ""; S[field] = ""; saveKeys(); saveSettings(); say(`${label} key removed.`); return aiCard(); }
    if (!looksOk(k)) return say(badKey, true);
    $(`save${kind}`).disabled = true; say(`Checking the key with ${label}…`);
    try {
      const models = await list(k);
      if (!models.length) throw new Error(`This key works but ${label} lists no text models for it.`);
      K[kind] = k; S.engine = kind; S[field] = models[0].id;
      saveKeys(); saveSettings(); showModels(kind, models); $(`${kind}key`).value = ""; say(`${label} key saved. Model: ${S[field]}.`);
    } catch (e) { say(e.message, true); }
    $(`save${kind}`).disabled = false; aiCard();
  };
}
if (K.openai) openaiModels(K.openai).then(m => showModels("openai", m)).catch(() => {});
if (K.github) githubModels(K.github).then(m => showModels("github", m)).catch(() => {});
$("remember").onchange = () => { S.remember = $("remember").checked; saveSettings(); saveKeys(); aiCard(); };
$("forget").onclick = () => { K = { claude: "", gemini: "", openai: "", github: "" }; store.drop(KEYS, localStorage); store.drop(KEYS, sessionStorage); say("Saved keys forgotten."); aiCard(); };
$("split").onchange = () => { S.split = +$("split").value; saveSettings(); };
if (K.gemini) geminiModels(K.gemini).then(showGemModels).catch(() => {});

// ------------------------------------------------------------------ console
const lines = [];
let live = "";
function show() {
  const c = $("console");
  c.innerHTML = lines.map(l => `<div class="${/  Error: /.test(l) ? "err" : /  (Done\.|Claude finished|Gemini finished|OpenAI finished|GitHub Models finished)/.test(l) ? "ok" : /  (AI: |The AI writes|The page does without AI)/.test(l) ? "ai" : ""}">${esc(l)}</div>`).join("")
    + (live ? `<div class="live">… ${esc(live)}</div>` : "");
  c.scrollTop = c.scrollHeight;
}
const log = m => { lines.push(`${new Date().toLocaleTimeString("en-GB")}  ${m}`); live = ""; show(); };
const progress = m => { live = m; show(); };

// ------------------------------------------------------------------ prepare
const b64 = bytes => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
async function cut(bytes, from, to) {        // pages from..to (1-based) as a new PDF
  const src = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
  const out = await PDFLib.PDFDocument.create();
  const pages = await out.copyPages(src, Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i));
  pages.forEach(p => out.addPage(p));
  return await out.save();
}
function merge(parts, keys) {
  const merged = { chapter_title: parts[0].chapter_title };
  for (const k of keys) {
    const seen = new Set(), items = [];
    for (const p of parts) for (const it of p[k] || []) { const sig = JSON.stringify(it).toLowerCase(); if (!seen.has(sig)) { seen.add(sig); items.push(it); } }
    merged[k] = items;
  }
  return merged;
}
const fmt = (tpl, v) => tpl.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "");

const DONE = new Map();   // finished chapters of this tab, so a retry after an error or Stop does not ask the AI again
let running = null;

// Prompt to paste into a chat AI when a run fails; same text as manual_prompt() in generator.py.
const chapterList = ns => ns.length > 2 && ns.at(-1) - ns[0] === ns.length - 1 ? `${ns[0]} to ${ns.at(-1)}`
  : ns.length > 1 ? `${ns.slice(0, -1).join(", ")} and ${ns.at(-1)}` : `${ns[0]}`;   // chapter_list() in generator.py
const selectionText = groups => groups.map(([t, ns]) => `${t} chapter${ns.length > 1 ? "s" : ""} ${chapterList(ns)}`).join("; ");
function manualPrompt(options, testCounts, { cls, subject, book, ns, groups, pf, pt }) {
  const M = DATA.manual, fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]);
  const one = ns.length === 1 && !groups;
  const chapter = one ? `Chapter ${ns[0]}` : `the attached chapter (one of ${groups ? selectionText(groups) : `Chapters ${chapterList(ns)}`})`;
  const pages = one && (pf || pt) ? `, only pages ${pf || 1} to ${pt || "the end"} of the PDF` : "";
  const parts = DATA.order.filter(k => options.includes(k)).map(k => M.sections[k]);
  if (options.includes(DATA.practiceTest))
    parts.push(fill(M.test, { list: Object.entries(M.testKinds).filter(([k]) => testCounts[k]).map(([k, words]) => `${testCounts[k]} ${words}`).join(", ") }));
  const rules = M.rules + (options.some(k => DATA.questionSections.includes(k)) ? ` ${M.answers}` : "");
  return [fill(M.head, { cls, subject, book, chapter, pages }), ...parts.map((t, i) => `Part ${i + 1}. ${t}`), rules].join("\n\n");
}
$("manualcopy").onclick = async () => {
  const t = $("manualtext");
  try { await navigator.clipboard.writeText(t.value); } catch { t.select(); document.execCommand("copy"); }
  $("manualcopy").textContent = "Copied";
};
$("stop").onclick = () => { running?.abort(); $("stop").disabled = true; };
function finish(msg, ok) {
  running = null; live = ""; show();
  $("state").innerHTML = ok ? esc(msg) : `<span class="error">${esc(msg)}</span>`;
  $("go").disabled = false; $("stop").hidden = true;
}

$("f").onsubmit = async e => {
  e.preventDefault();
  const fail = m => { $("status").hidden = false; $("state").innerHTML = `<span class="error">${esc(m)}</span>`; $("status").scrollIntoView({ block: "center" }); };
  if (!engineReady()) return (openPanel(), say(`Add your ${ENGINES[S.engine].key} first.`, true));
  const ns = chapters();
  if (!ns.length) return fail("Tick at least one chapter.");
  const missing = ns.filter(c => !FILES.has(fileKey(c)));
  if (missing.length) return fail(ns.length === 1 ? "First download the chapter from NCERT, then press “Next: use the downloaded file” and choose it."
    : `Still missing: ${missing.map(c => `${chapterCode(c)}.pdf`).join(", ")}. Download them from NCERT, then press “Next: use the downloaded files” and choose them (you can pick several at once).`);
  if (!checkSections()) return fail(chosen().length ? "The practice test needs at least one question: set a count above 0." : "Tick at least one section.");
  if (ns.length === 1) {
    const total = FILES.get(fileKey(ns[0])).pages, pf = +$("pf").value || 1, pt = +$("pt").value || total;
    if (pf < 1 || pt > total || pf > pt) return fail(`Pages must be between 1 and ${total}, and “From” not after “To”.`);
  }

  const options = chosen(), testCounts = counts();
  const keys = DATA.order.filter(k => options.includes(k) || (options.includes(DATA.practiceTest) && testKinds(testCounts).includes(k)));
  const groups = groupsOf(ns), twoBooks = groups.length > 1, named = nameOf(ns);
  const titles = groups.map(([t]) => t).join(" and "), cls = $("cls").value, subject = $("subject").value;
  const titleOf = c => books().find(b => b[0] === c.code)[1];
  const schema = { type: "object", additionalProperties: false, required: ["chapter_title", ...keys],
                   properties: { chapter_title: { type: "string", description: "Official chapter title as printed in the book" },
                                 ...Object.fromEntries(keys.map(k => [k, DATA.sections[k].schema])) } };
  const items = keys.map((k, i) => `${i + 1}. ${DATA.sections[k].prompt}`).join("\n");
  const outro = keys.some(k => DATA.questionSections.includes(k)) ? DATA.outro : "";

  lines.length = 0; live = ""; $("status").hidden = false; $("actions").innerHTML = ""; $("doc").hidden = true; $("manual").hidden = true;
  $("go").disabled = true; $("stop").hidden = false; $("stop").disabled = false;
  const t0 = Date.now();
  const ticker = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); $("state").innerHTML = `<span class="spinner"></span>Working… ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }, 1000);
  running = new AbortController();
  const signal = running.signal;
  const aiName = `${ENGINES[S.engine].name}, model ${ENGINES[S.engine].model()}`;
  log(`AI: ${aiName} (your own key, from this browser).`);
  log(`The AI writes: ${keys.map(k => k === "diagrams" ? "diagram outlines" : DATA.sections[k].label.toLowerCase()).join(", ")}.`);
  log(`The page does without AI: cutting pages${S.split ? " and splitting the chapter" : ""}, drawing diagrams${options.includes(DATA.practiceTest) ? ", building the practice paper and its answer key" : ""}, laying out the document.`);
  try {
    const model = ENGINES[S.engine].model();
    const datas = [];
    for (const [ci, ch] of ns.entries()) {
      const number = ch.n, bookTitle = titleOf(ch);
      if (signal.aborted) throw new Stopped("Stopped.");
      const f = FILES.get(fileKey(ch)), total = f.pages, single = ns.length === 1;
      const pf = single ? +$("pf").value || 1 : 1, pt = single ? +$("pt").value || total : total;
      const which = ns.length > 1 ? `chapter ${named(ch)} (${ci + 1} of ${ns.length})` : `chapter ${number}`;
      const pageNote = pf !== 1 || pt !== total ? `Pages ${pf}–${pt} of the chapter PDF` : "";
      const cacheKey = [fileKey(ch), f.bytes.length, pf, pt, S.split, keys.join(","), S.engine, model].join("|");
      let data;
      if (DONE.has(cacheKey)) {
        data = { ...DONE.get(cacheKey) };
        log(`Using the material already written for ${which} (from your earlier try in this tab).`);
      } else {
        let bytes = f.bytes;
        if (pf !== 1 || pt !== total) { log(`Keeping pages ${pf}–${pt} of ${total}.`); bytes = await cut(f.bytes, pf, pt); }
        const size = pt - pf + 1, step = S.split && size > S.split ? S.split : size;
        const pieces = [];
        for (let a = 0; a < size; a += step) pieces.push([a + 1, Math.min(size, a + step)]);
        const results = [];
        for (const [i, [a, z]] of pieces.entries()) {
          if (signal.aborted) throw new Stopped("Stopped.");
          const part = pieces.length > 1 ? await cut(bytes, a, z) : bytes;
          const first = pf + a - 1, last = pf + z - 1;
          const note = first !== 1 || last !== total ? `, pages ${first}–${last} of ${total}` : "";
          log(`Writing the material for ${which}${pieces.length > 1 ? ` (part ${i + 1} of ${pieces.length})` : ""}${note} …`);
          const prompt = fmt(DATA.intro, { cls, subject, book: bookTitle, chapter: number, pages_note: note }) + items + outro;
          const args = { pdfBase64: b64(part), prompt, system: DATA.system, schema, log, progress, signal, title: `${bookTitle} - Chapter ${number}` };
          let res;
          if (S.engine === "claude") res = await claude({ ...args, apiKey: K.claude, model: S.claudeModel });
          else if (S.engine === "gemini") res = await gemini({ ...args, apiKey: K.gemini, model: S.geminiModel, outputLimit: S.geminiOutputLimit });
          else if (S.engine === "openai") res = await openai({ ...args, apiKey: K.openai, model: S.openaiModel });
          else {   // GitHub Models reads text only: send the pages' text, not the PDF
            log("GitHub Models takes text only, so the chapter's text is extracted first; figures and pictures are not seen.");
            const text = await pdfText(part, first);
            if (text.replace(/--- Page \d+ ---/g, "").trim().length < 200) throw new Error("No readable text was found in these pages (a scanned PDF?). Choose another AI.");
            res = await github({ ...args, text, pdfBase64: "", apiKey: K.github, model: S.githubModel,
                                 prompt: args.prompt.replace("The NCERT pages are attached.", "The NCERT pages are given below as text (\"--- Page n ---\" starts each page). Figures and pictures are missing, and some formulas, tables or symbols may be garbled: use the book's meaning, and never add content that is not in these pages.") });
          }
          for (const k of keys) res.data[k] ??= [];
          log(`Chapter ${named(ch)}${note}: ${keys.map(k => `${res.data[k].length} ${DATA.countWords[k]}`).join(", ")} (${res.usage}).`);
          results.push(res.data);
        }
        data = results.length > 1 ? merge(results, keys) : results[0];
        data.chapter_title ||= `Chapter ${number}`;
        DONE.set(cacheKey, { ...data });
      }
      datas.push(Object.assign(data, { number, url: chapterUrl(ch), page_note: pageNote,
                                       book: twoBooks ? bookLabel(books().find(b => b[0] === ch.code)) : "" }));   // numbers repeat between books
    }
    log("Laying out the document …");
    $("doc").innerHTML = documentHtml({ cls: clsLabel(cls).replace(/^Class /, ""), subject, book: titles, ai: aiName }, datas, options, testCounts);
    $("doc").hidden = false;
    if (IN_APP) log(`Warning: ${IN_APP}'s built-in browser may not be able to save the PDF. If “Save as PDF” does nothing, open this page in Chrome or Safari.`);
    log("Done. Press “Save as PDF”. A print window opens: choose “Save as PDF” as the destination (on a phone: Share → Print → Save as PDF).");
    clearInterval(ticker);
    finish(`Ready in ${Math.max(1, Math.round((Date.now() - t0) / 60000))} min.`, true);
    $("actions").innerHTML = '<button type="button" class="primary" id="print">Save as PDF</button><button type="button" id="view">View the document</button>';
    // The browser's print window is how a page saves a PDF; the page title becomes the suggested file name.
    const fileTitle = `NCERT Class ${clsLabel(cls).replace(/^Class /, "")} ${subject} ${datas.map(d => `Ch ${d.number}${d.book ? ` ${d.book}` : ""}`).join(", ")}`.replace(/[\\/:*?"<>|]+/g, " ");
    $("print").onclick = () => {
      const old = document.title;
      document.title = fileTitle;
      window.addEventListener("afterprint", () => { document.title = old; }, { once: true });
      window.print();
    };
    $("view").onclick = () => $("doc").scrollIntoView({ behavior: "smooth" });
  } catch (err) {
    clearInterval(ticker);
    if (err instanceof Stopped) { log("Stopped."); finish("Stopped.", false); return; }
    const msg = err instanceof UsageLimit ? `Usage limit reached: ${err.message} Try again later, or choose another model in Settings.` : err.message;
    log(`Error: ${msg}`);
    finish(msg, false);
    $("manualtext").value = manualPrompt(options, testCounts, { cls: clsLabel(cls).replace(/^Class /, ""), subject, book: titles,
      ns: ns.map(c => c.n), groups: twoBooks ? groups : null, pf: ns.length === 1 ? +$("pf").value : 0, pt: ns.length === 1 ? +$("pt").value : 0 });
    $("manualcopy").textContent = "Copy prompt"; $("manual").hidden = false;
  }
};

fillClasses();
{ const A = DATA.about, el = $("about"), l = document.createElement("a");   // name, version, author, licence
  el.textContent = A.line + " · "; l.href = A.license_url; l.target = "_blank"; l.rel = "noopener"; l.textContent = "Licence"; el.append(l); }
aiCard();
if (!engineReady()) setTimeout(openPanel, 400);
// ---------------- install as an app (own window and title bar); Chrome/Edge only, offered by the browser itself
let installPrompt = null;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); installPrompt = e; $("btninstall").hidden = false; });
addEventListener("appinstalled", () => { installPrompt = null; $("btninstall").querySelector(".lbl").textContent = "Installed"; });
$("btninstall").onclick = async () => {
  const lbl = $("btninstall").querySelector(".lbl");
  if (!installPrompt) { lbl.textContent = "Not offered by the browser"; return; }
  lbl.textContent = "Waiting for the browser…";
  try {
    installPrompt.prompt();
    const r = await installPrompt.userChoice;
    lbl.textContent = r.outcome === "accepted" ? "Installed" : "Install cancelled";
  } catch (e) { lbl.textContent = "Failed: " + (e && e.message || e); }
  installPrompt = null;
};
// "Get the desktop app": show the steps for this computer's system first.
function detectOS(nav = navigator) {
  const ua = nav.userAgent || "", plat = (nav.userAgentData && nav.userAgentData.platform) || nav.platform || "";
  if (/android/i.test(ua)) return "android";
  if (/iphone|ipad|ipod/i.test(ua) || (/mac/i.test(plat) && nav.maxTouchPoints > 1)) return "ios";
  if (/win/i.test(plat) || /windows/i.test(ua)) return "windows";
  if (/mac/i.test(plat) || /mac os/i.test(ua)) return "mac";
  if (/cros/i.test(ua)) return "other";
  if (/linux|x11/i.test(plat + " " + ua)) return "linux";
  return "other";
}
(function desktopDialog() {
  const os = detectOS(), supported = os === "linux" || os === "windows";
  const shade = $("appshade"), secs = [...shade.querySelectorAll("section[data-os]")], tabs = [...shade.querySelectorAll("[data-tab]")];
  const pick = k => { secs.forEach(x => { x.hidden = x.dataset.os !== k; }); tabs.forEach(t => t.setAttribute("aria-selected", String(t.dataset.tab === k))); };
  pick(supported ? os : "linux");
  tabs.forEach(t => { if (t.dataset.tab === os) t.textContent += " (this computer)"; t.onclick = () => pick(t.dataset.tab); });
  $("btndesktop").querySelector(".lbl").textContent = supported ? "Get for " + (os === "windows" ? "Windows" : "Linux") : "Desktop app";
  if (!supported) $("osnone").hidden = false;
  let opener = null;
  const open = e => { opener = e.currentTarget; shade.hidden = false; $("appclose").focus(); };
  const close = () => { shade.hidden = true; if (opener) opener.focus(); };
  $("btndesktop").onclick = open; $("footdesktop").onclick = open; $("appclose").onclick = close;
  shade.onclick = e => { if (e.target === shade) close(); };
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !shade.hidden) close(); });
  shade.querySelectorAll("[data-copy]").forEach(b => b.onclick = async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = "Copied"; }
    catch (e) { b.textContent = "Select the command and copy it"; }
  });
})();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
