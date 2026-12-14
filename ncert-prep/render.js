// Turn the AI's material into a printable document (HTML; the browser saves it as PDF).
// A port of the desktop app's pdf_render.py: same sections, order, diagrams and practice test.
// Everything the AI wrote is escaped before it goes into the page.
import { DATA } from "./data.js";

export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const QUESTION_KEYS = ["one_mark", "short_answer", "long_answer", "case_based"];
const hl = (text, terms) => {   // escaped text with the given terms in bold (whole words, any case)
  const words = [...new Set((terms || []).map(t => String(t).trim()).filter(Boolean))].sort((a, b) => b.length - a.length);
  const out = esc(strip(text));
  if (!words.length) return out;
  const re = new RegExp("(?<![\\p{L}\\p{N}_])(" + words.map(w => esc(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")(?![\\p{L}\\p{N}_])", "giu");
  return out.split(/(&[#\w]+;)/).map(part => /^&[#\w]+;$/.test(part) ? part : part.replace(re, "<strong>$1</strong>")).join("");
};
const strip = s => String(s ?? "").replace(/\*\*(.+?)\*\*/g, "$1").replace(/`/g, "");

// Answers: lines starting with "- " become bullets, other lines paragraphs.
function answer(text) {
  const lines = String(text ?? "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lines.length) return "";
  let html = '<div class="ans"><span class="ans-label">Ans.</span> ', inList = false;
  lines.forEach((line, i) => {
    const m = line.match(/^[-•–]\s+(.*)$/);
    if (m) { if (!inList) { html += "<ul>"; inList = true; } html += `<li>${esc(strip(m[1]))}</li>`; }
    else { if (inList) { html += "</ul>"; inList = false; } html += (i ? "<p>" : "<span>") + esc(strip(line)) + (i ? "</p>" : "</span>"); }
  });
  return html + (inList ? "</ul>" : "") + "</div>";
}

// 0.5 -> "½", 1.5 -> "1½", 2 -> "2"
function mark(value) {
  const v = +value || 0, whole = Math.floor(v);
  return (whole ? String(whole) : "") + (v - whole >= 0.25 ? "½" : "") || "0";
}

// An answer as plain text, or a marking scheme: steps with their marks on the right, then the boxed final answer.
// item: the answer text, or a question with "steps"/"final" (results saved earlier have "answer").
function solution(item) {
  if (!item || typeof item !== "object") return item ? answer(item) : "";
  const steps = (item.steps || []).filter(x => String(x.text ?? "").trim());
  if (!steps.length) return item.answer ? answer(item.answer) : "";
  const rows = steps.map((x, i) => `<div class="step"><span>${i ? "" : '<span class="ans-label">Ans.</span> '}${esc(strip(String(x.text).replace(/^\s*[-•–]\s+/, "")))}</span><span class="mk">[${mark(x.marks)} M]</span></div>`).join("");
  const final = String(item.final ?? "").trim();
  return `<div class="ans">${rows}${final ? `<div class="final">${esc(strip(final))}</div>` : ""}</div>`;
}

const optionList = options => (options || []).map((o, i) => {
  o = String(o).trim();
  const prefix = /^\(?[a-dA-D][).]/.test(o) ? "" : `(${"abcd"[i] ?? i + 1}) `;
  return `<div class="opt">${esc(strip(prefix + o))}</div>`;
}).join("");

function question(label, text, tag = "", options = [], ans = "") {
  return `<div class="q keep"><div class="qtext"><b>${esc(label)}</b> ${esc(strip(text))}${tag ? ` <span class="tag">[${esc(tag)}]</span>` : ""}</div>${optionList(options)}${solution(ans)}</div>`;
}

// ------------------------------------------------------------------ diagrams

function nodeHtml(n, withNum = "") {
  const details = (n.details || []).map(d => String(d).trim()).filter(Boolean);
  return `<b>${esc(withNum + (n.label || ""))}</b>${details.length ? "<br>" + details.map(esc).join("<br>") : ""}`;
}

function flow(nodes) {
  return `<div class="flow">${nodes.map((n, i) => `${i ? '<div class="arrow-down" aria-hidden="true"></div>' : ""}<div class="node">${nodeHtml(n)}</div>`).join("")}</div>`;
}

function cycle(nodes) {
  const n = nodes.length, W = 640, H = 300, cx = W / 2, cy = H / 2, rx = 230, ry = 105, bw = n <= 5 ? 150 : 124, bh = 46;
  const pts = nodes.map((_, i) => { const a = Math.PI / 2 - (2 * Math.PI * i) / n; return [cx + rx * Math.cos(a), cy - ry * Math.sin(a)]; });
  const edge = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1]; const t = Math.min(dx ? bw / 2 / Math.abs(dx) : 1e9, dy ? bh / 2 / Math.abs(dy) : 1e9); return [a[0] + dx * t, a[1] + dy * t]; };
  let arrows = "";
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n], s = edge(a, b), e = edge(b, a);
    arrows += `<line x1="${s[0].toFixed(1)}" y1="${s[1].toFixed(1)}" x2="${e[0].toFixed(1)}" y2="${e[1].toFixed(1)}" marker-end="url(#ah)"/>`;
  }
  const boxes = nodes.map((nd, i) => `<div class="cnode" style="left:${((pts[i][0] - bw / 2) / W * 100).toFixed(2)}%;top:${((pts[i][1] - bh / 2) / H * 100).toFixed(2)}%;width:${(bw / W * 100).toFixed(2)}%">${esc(`${i + 1}. ${nd.label || ""}`)}</div>`).join("");
  const legend = nodes.map((nd, i) => (nd.details || []).length ? `<li><b>${i + 1}. ${esc(nd.label || "")}:</b> ${esc(nd.details.join("; "))}</li>` : "").join("");
  return `<div class="cycle" style="aspect-ratio:${W}/${H}"><svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z"/></marker></defs>${arrows}</svg>${boxes}</div>${legend ? `<ul class="legend">${legend}</ul>` : ""}`;
}

function conceptMap(title, nodes) {
  let out = "";
  for (let i = 0; i < nodes.length; i += 5) {
    const chunk = nodes.slice(i, i + 5);
    out += `<div class="cmap"><div class="croot">${esc(title)}</div><div class="cbranches" style="grid-template-columns:repeat(${chunk.length},1fr)">${chunk.map(n => `<div class="cbranch"><div class="ctitle">${esc(n.label || "")}</div><ul>${(n.details || []).map(d => `<li>${esc(d)}</li>`).join("")}</ul></div>`).join("")}</div></div>`;
  }
  return out;
}

function diagram(dg) {
  const nodes = (dg.nodes || []).filter(n => String(n.label || "").trim());
  if (!nodes.length) return "";
  const body = dg.kind === "concept_map" ? conceptMap(dg.title || "", nodes)
    : dg.kind === "cycle" && nodes.length >= 3 && nodes.length <= 8 ? cycle(nodes) : flow(nodes);
  return `<figure class="diagram keep"><h4>${esc(dg.title || "")}</h4>${body}${dg.caption ? `<figcaption>${esc(dg.caption)}</figcaption>` : ""}</figure>`;
}

function grid(header, rows, firstBold = true) {
  return `<table class="grid"><thead><tr>${header.map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td${firstBold && !i ? ' class="b"' : ""}>${esc(strip(c))}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

const partLabel = j => `(${["i", "ii", "iii", "iv", "v", "vi", "vii", "viii"][j] ?? j + 1})`;
const marksTag = m => m ? `${m} mark${m === 1 ? "" : "s"}` : "";
const caseTotal = c => (c.questions || []).reduce((s, q) => s + (+q.marks || 0), 0);   // an OR question adds nothing

// A case-based question: passage, then sub-questions (i), (ii), ..., some with an OR question.
function caseBlock(label, c, answers = true, totalTag = false) {
  const total = caseTotal(c);
  let html = `<div class="keep"><div class="qtext"><b>${esc(label)}</b> Read the passage and answer the questions that follow.${totalTag && total ? ` <span class="tag">[${total} marks]</span>` : ""}</div><div class="passage">${esc(c.passage || "")}</div></div>`;
  (c.questions || []).forEach((q, j) => {
    const m = +q.marks || 0;
    html += question(partLabel(j), q.question || "", marksTag(m), q.options, answers ? q : "");
    for (const alt of q.alternative || []) html += question("OR", alt.question || "", marksTag(m), [], answers ? alt : "");
  });
  return html;
}

// ------------------------------------------------------------------ chapter

// "3", or "3 (Part II)" when the document has chapters of two books.
const chNum = ch => `${ch.number}${ch.book ? ` (${ch.book})` : ""}`;

function chapterHtml(ch, sections) {
  let n = 0;
  const bar = (t, key) => `<h3 class="bar${n++ && QUESTION_KEYS.includes(key) ? " pg" : ""}">${n}. ${esc(t)}</h3>`;   // question sections start a new page
  let html = `<section class="chapter"><h2>Chapter ${esc(chNum(ch))}: ${esc(ch.chapter_title || "")}</h2>`;
  if (ch.page_note) html += `<p class="muted">${esc(ch.page_note)}</p>`;
  html += `<p class="src">Source: ${esc(ch.url)}</p>`;
  for (const key of sections) {
    const items = ch[key] || [];
    if (key === "summary_basic" && !(key in ch)) continue;   // a saved result that predates it
    if (key === "summary") {
      html += bar("Summary Notes (Detailed)", key) + items.map(b => `<div class="topic"><h4>${esc(b.topic)}</h4><ul>${(b.points || []).map(p => `<li>${esc(strip(p))}</li>`).join("")}</ul></div>`).join("");
    } else if (key === "summary_basic") {
      html += bar("Summary Notes (Basic)", key) + items.map(b => `<div class="topic"><h4>${esc(b.topic)}</h4><ul>${(b.points || []).map(p => `<li>${hl(p, (b.terms || []).map(d => d.term))}</li>`).join("")}</ul></div>`).join("");
      const seen = new Set(), terms = [];   // older saved results have no terms
      for (const b of items) for (const d of b.terms || []) { const k = String(d.term).trim().toLowerCase(); if (!seen.has(k)) { seen.add(k); terms.push([d.term, d.meaning]); } }
      if (terms.length) html += `<div class="keep"><h4>Definitions of Terms</h4>${grid(["Term", "Meaning"], terms)}</div>`;
    } else if (key === "diagrams") {
      html += bar("Diagrams to Understand the Chapter", key) + items.map(diagram).join("");
    } else if (key === "key_points") {
      html += bar("Key Points to Remember", key) + (items.length ? `<ul class="keypoints">${items.map(k => `<li>${esc(strip(k))}</li>`).join("")}</ul>` : "");
    } else if (key === "formulas") {
      html += bar("Formula Summary", key);
      const groups = items.filter(g => (g.formulas || []).length);
      html += groups.map(g => `<div class="keep"><h4>${esc(g.topic)}</h4>${grid(["Name", "Formula", "Meaning and use"], g.formulas.map(f => [f.name, f.formula, f.use]))}</div>`).join("")
        || `<p>This chapter has no formulas to summarise.</p>`;
    } else if (key === "revision_table") {
      html += bar("Quick Revision Table", key) + (items.length ? grid(["Topic", "In short", "Remember"], items.map(r => [r.topic, r.in_short, r.remember])) : "");
    } else if (key === "differences") {
      html += bar("Differences", key) + items.map(d => `<div class="keep"><h4>Difference between ${esc(d.a)} and ${esc(d.b)}</h4>${grid(["Basis", d.a, d.b], (d.rows || []).map(r => [r.basis, r.a, r.b]))}</div>`).join("");
    } else if (key === "one_mark") {
      html += bar("One Mark Questions (1 mark each)", key) + items.map((q, i) => question(`${i + 1}.`, q.question, q.kind, q.options, q.answer)).join("");
    } else if (key === "short_answer") {
      html += bar("Short Answer Questions (2 / 3 marks)", key) + [...items].sort((a, b) => a.marks - b.marks).map((q, i) => question(`${i + 1}.`, q.question, `${q.marks} marks`, [], q)).join("");
    } else if (key === "long_answer") {
      html += bar("Long Answer Questions (5 marks)", key) + items.map((q, i) => question(`${i + 1}.`, q.question, "5 marks", [], q)).join("");
    } else if (key === "case_based") {
      html += bar("Case-Based Questions", key) + items.map((c, i) => caseBlock(`${i + 1}.`, c, true, true)).join("");
    }
  }
  return html + "</section>";
}

// ------------------------------------------------------------------ practice test

const spread = (items, k) => items.length <= k ? [...items] : Array.from({ length: k }, (_, i) => items[Math.floor(i * items.length / k)]);

// One chapter's test as [heading, marks per question or 0, [[kind, question]]], like practice_paper() in pdf_render.py.
export function practicePaper(chapter, counts = DATA.practiceCounts) {
  const c = { ...DATA.practiceCounts, ...counts };
  const pool = {};
  for (const k of DATA.questionSections) pool[k] = chapter[k] || [];
  const ar = pool.one_mark.filter(q => q.kind === "Assertion-Reason"), mcq = pool.one_mark.filter(q => q.kind === "MCQ");
  const other = pool.one_mark.filter(q => q.kind !== "MCQ" && q.kind !== "Assertion-Reason");
  const first = spread(mcq, c.m1);
  first.push(...spread(other, c.m1 - first.length));   // too few MCQs: other 1-mark kinds fill the places
  first.push(...spread(ar, c.ar));
  const sa = pool.short_answer;
  return [["1 mark each", 1, "one", first],
          ["2 marks each", 2, "plain", spread(sa.filter(q => q.marks === 2), c.m2)],
          ["3 marks each", 3, "plain", spread(sa.filter(q => q.marks === 3), c.m3)],
          ["5 marks each", 5, "plain", spread(pool.long_answer, c.m5)],
          ["Case-based questions", 0, "case", spread(pool.case_based, c.case)]]
    .filter(g => g[3].length)                            // letters follow the sections actually present
    .map(([title, marks, kind, qs], i) => [`Section ${"ABCDE"[i]}: ${title}`, marks, qs.map(q => [kind, q])]);
}

const paperTotal = paper => paper.reduce((s, [, m, qs]) => s + (m ? m * qs.length : qs.reduce((t, [, c]) => t + caseTotal(c), 0)), 0);

// rows: [question number or "", cell HTML, marks]
const paperTable = rows => `<table class="grid paper"><thead><tr><th>Q.No</th><th>Question</th><th>Marks</th></tr></thead><tbody>${
  rows.map(([n, cell, m]) => `<tr><td class="b">${n}</td><td>${cell}</td><td class="b">${m}</td></tr>`).join("")}</tbody></table>`;

// The school format: for each chapter, sections A to E as Q.No | Question | Marks tables; then the answer key with
// the marks of each step. Question numbers run on from chapter to chapter.
function practiceHtml(chapters, counts) {
  const papers = chapters.map(ch => [ch, practicePaper(ch, counts)]).filter(([, p]) => p.length);
  if (!papers.length) return "";
  const many = papers.length > 1;
  let test = `<section class="chapter pagebreak"><h3 class="bar">Practice Test</h3><p>Chapter${many ? "s" : ""} ${esc(papers.map(([c]) => chNum(c)).join(", "))} · Answer all questions. ${many ? "Each chapter is a separate test. " : ""}The answer key is on the pages after the test.</p>`;
  let key = `<section class="chapter pagebreak"><h3 class="bar">Practice Test: Answer Key</h3>`, num = 0;
  const cell = (text, options) => `<div>${esc(strip(text))}</div>${optionList(options)}`;
  papers.forEach(([ch, paper], i) => {
    const title = `Chapter ${chNum(ch)}: ${ch.chapter_title || ""}`;
    test += `<h4${i ? ' class="pg"' : ""}>${esc(title)} · Maximum marks: ${paperTotal(paper)}</h4>`;
    key += `<h4>${esc(title)}</h4>`;
    for (const [heading, marks, qs] of paper) {
      test += `<h4>${esc(heading)}</h4>`;
      key += `<h4>${esc(heading)}</h4>`;
      const rows = [];
      for (const [kind, q] of qs) {
        num++;
        if (kind === "case") {
          rows.push([num, cell(q.passage || ""), ""]);
          key += `<div class="q"><div class="qtext"><b>${num}.</b> Case-based question</div></div>`;
          (q.questions || []).forEach((part, j) => {
            const m = +part.marks || 0;
            let html = cell(`${partLabel(j)} ${part.question || ""}`, part.options);
            key += question(partLabel(j), part.question || "", marksTag(m), [], part);
            for (const alt of part.alternative || []) {
              html += `<b>OR</b>${cell(alt.question || "")}`;
              key += question("OR", alt.question || "", marksTag(m), [], alt);
            }
            rows.push(["", html, m]);
          });
          continue;
        }
        rows.push([num, cell(q.question, q.options), marks]);
        key += question(`${num}.`, q.question, "", [], kind === "one" ? { steps: [{ text: q.answer, marks: 1 }] } : q);
      }
      test += paperTable(rows);
    }
  });
  return test + "</section>" + key + "</section>";
}

// ------------------------------------------------------------------ document

export function documentHtml(meta, chapters, options, testCounts) {
  const practice = options.includes(DATA.practiceTest);
  const sections = DATA.order.filter(k => options.includes(k));
  const contents = sections.map(k => DATA.sections[k].label).concat(practice ? ["Practice test with answer key"] : []);
  const names = { one_mark: "one-mark", short_answer: "short-answer", long_answer: "long-answer", case_based: "case-based" };
  const counts = DATA.questionSections.filter(k => sections.includes(k)).map(k => `${chapters.reduce((s, c) => s + (c[k] || []).length, 0)} ${names[k]}`);
  const qline = counts.length > 1 ? counts.slice(0, -1).join(", ") + " and " + counts.at(-1) : counts.join("");
  const bookPart = meta.book.trim().toLowerCase() === meta.subject.trim().toLowerCase() ? "" : ` · ${meta.book}`;
  const today = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
  let html = `<section class="cover"><div class="cover-in"><p class="kick">CBSE Exam Preparation</p><h1>Class ${esc(meta.cls)} ${esc(meta.subject)}${esc(bookPart)}</h1>
    <p class="chs">${esc(chapters.map(c => `Ch ${chNum(c)}: ${c.chapter_title || ""}`).join(", "))}</p>
    <p class="muted">Contents: ${esc(contents.map((c, i) => `${i + 1}. ${c}`).join("  ·  "))}</p>
    ${qline ? `<p class="muted">${esc(qline)} questions with answers</p>` : ""}
    <p class="muted small">Based on the official NCERT textbook (ncert.nic.in). Prepared ${esc(today)} with ${esc(meta.ai)}.</p></div></section>`;
  if (sections.length) for (const ch of chapters) html += chapterHtml(ch, sections);
  if (practice) html += practiceHtml(chapters, testCounts);
  return html;
}
