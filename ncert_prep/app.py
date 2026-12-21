"""NCERTNotezo - local web app (started by launcher.py, or `python app.py`).

Pick class / subject / book / chapters; chapters are downloaded from ncert.nic.in, the AI
writes notes and question banks, and a printable PDF is produced. The AI is Claude, through
the person's own Claude login (Pro/Max, via Claude Code) or an Anthropic API key, or Google
Gemini with the person's own (free) Gemini API key.
"""
from __future__ import annotations

import dataclasses
import hashlib
import json
import os
import re
import secrets
import threading
import time
import traceback
import uuid

from pathlib import Path

from flask import Flask, Response, abort, jsonify, render_template, request, send_file

import claude_cli
import figures
import gemini
import openai_chat
import generator
import about
import ncert
import settings
from pdf_render import render_pdf

DATA = settings.data_dir()
ncert.CACHE_DIR = DATA / "pdfs"          # downloaded NCERT chapters
RESULTS = DATA / "results"               # Claude output per chapter part, so work is never lost
OUT_DIR = DATA / "output"                # finished PDFs
for d in (RESULTS, OUT_DIR):
    d.mkdir(parents=True, exist_ok=True)

app = Flask(__name__)
JOBS: dict[str, dict] = {}
CATALOG = ncert.load_catalog()
shutdown_event = threading.Event()        # set by the Quit button; launcher.py waits on it
TOKEN = secrets.token_urlsafe(24)         # web pages from other sites can't read this, so they can't act
VERSION = settings.code_version()         # reported in /api/status; the launcher restarts older copies


@app.before_request
def guard():
    # Only answer requests addressed to this computer (blocks DNS-rebinding tricks) ...
    host = (request.host or "").rsplit(":", 1)[0]
    if host not in ("127.0.0.1", "localhost"):
        abort(403)
    # ... and only accept actions from our own page, which carries the per-run token.
    if request.method == "POST" and request.headers.get("X-App-Token") != TOKEN:
        abort(403)


def english_catalog() -> dict:
    """English-medium books only (prompts and PDF fonts are for English)."""
    out = {}
    for cls, subjects in CATALOG.items():
        for subj, books in subjects.items():
            eng = [b for b in books if b["medium"] == "English"]
            if eng:
                out.setdefault(cls, {})[subj] = eng
    return out


@app.get("/")
def index():
    return render_template("index.html", catalog=english_catalog(), token=TOKEN)


# ------------------------------------------------------------------ installable web app (own title bar)
# Chrome/Edge can install this page as an app. The installed window has no browser title bar: the page's own
# header (window-controls-overlay) is the title bar. Needs the same address every time (launcher.PREFERRED_PORT).

MANIFEST = {
    "id": "/", "name": "NCERTNotezo", "short_name": "NCERTNotezo",
    "description": "Printable CBSE study PDFs from NCERT books",
    "start_url": "/", "scope": "/", "display": "standalone",
    "display_override": ["window-controls-overlay", "standalone"],
    "theme_color": "#0b1220", "background_color": "#0b1220",
    "icons": [{"src": "/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
              {"src": "/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any"}],
}


@app.get("/manifest.webmanifest")
def manifest():
    resp = jsonify(MANIFEST)
    resp.headers["Content-Type"] = "application/manifest+json"
    return resp


@app.get("/icon-<int:size>.png")
def app_icon(size: int):
    if size not in (192, 512):
        abort(404)
    from io import BytesIO
    from PIL import Image
    img = Image.open(Path(__file__).parent / "assets" / "icon.png").convert("RGBA").resize((size, size), Image.LANCZOS)
    buf = BytesIO()
    img.save(buf, "PNG")
    return Response(buf.getvalue(), mimetype="image/png")


@app.get("/sw.js")
def service_worker():
    # Installing needs a worker on some Chrome versions; this one caches nothing and answers nothing itself.
    return Response("self.addEventListener('fetch', () => {});\n", mimetype="text/javascript")


# ------------------------------------------------------------------ settings & login

@app.get("/api/status")
def api_status():
    s = settings.load()
    has_env_key = bool(os.environ.get("ANTHROPIC_API_KEY"))
    s_desc = describe_ai(s)
    busy = any(j["status"] in ("queued", "running") for j in JOBS.values())
    return jsonify(version=VERSION, about=about.info(), busy=busy, ai=s_desc[0], api_model=generator.MODEL,
                   settings=settings.public(s) | {"env_key": has_env_key, "env_gemini_key": bool(_env_gemini_key()),
                                                  "env_openai_key": bool(_env_chat_key("openai")),
                                                  "env_github_key": bool(_env_chat_key("github"))},
                   claude=claude_cli.status(), output_dir=str(OUT_DIR))


@app.post("/api/settings")
def api_settings():
    f = request.get_json(force=True)
    changes = {}
    if f.get("engine") in ("claude_login", "api_key", "gemini", "openai", "github"):
        changes["engine"] = f["engine"]
    models = None
    if "gemini_api_key" in f:
        gkey = str(f["gemini_api_key"]).strip()
        if gkey and (len(gkey) < 20 or re.search(r"\s", gkey)):
            return jsonify(error="That doesn't look like a Gemini API key. Copy it again from Google AI Studio."), 400
        changes.update(gemini_api_key=gkey, gemini_model="", gemini_output_limit=0)
        if gkey:   # check the key now and pick a model it can use
            try:
                models = gemini.list_models(gkey)
            except (RuntimeError, gemini.UsageLimit) as e:
                return jsonify(error=str(e)), 400
            if not models:
                return jsonify(error="This key works but Google lists no Gemini text models for it."), 400
            best = gemini.default_model(models)
            changes.update(gemini_model=best["id"], gemini_output_limit=best["output_limit"])
    if "gemini_model" in f:
        key = changes.get("gemini_api_key", settings.load()["gemini_api_key"]) or _env_gemini_key()
        try:
            models = models or gemini.list_models(key)
        except (RuntimeError, gemini.UsageLimit) as e:
            return jsonify(error=str(e)), 400
        chosen = next((m for m in models if m["id"] == f["gemini_model"]), None)
        if not chosen:
            return jsonify(error="That Gemini model is not available for this key."), 400
        changes.update(gemini_model=chosen["id"], gemini_output_limit=chosen["output_limit"])
    chat_models = {}
    for prov in ("openai", "github"):
        err = _chat_settings(prov, f, changes, chat_models)
        if err:
            return jsonify(error=err), 400
    if "api_key" in f:
        key = str(f["api_key"]).strip()
        if key and not key.startswith("sk-ant-"):
            return jsonify(error="That doesn't look like an Anthropic API key (it should start with sk-ant-)."), 400
        changes["api_key"] = key
    if "sections" in f:
        try:
            changes["sections"] = _sections(f["sections"])
        except ValueError as e:
            return jsonify(error=str(e)), 400
    if "practice_counts" in f:
        try:
            changes["practice_counts"] = generator.practice_counts(f["practice_counts"])
        except ValueError as e:
            return jsonify(error=str(e)), 400
    if "chapter_source" in f:
        if f["chapter_source"] not in ncert.SOURCES:
            return jsonify(error="Choose Automatic, NCERT only or Internet Archive only."), 400
        changes["chapter_source"] = f["chapter_source"]
    if "split_pages" in f:
        try:
            changes["split_pages"] = max(0, min(50, int(f["split_pages"] or 0)))
        except ValueError:
            return jsonify(error="Pages per part must be a number."), 400
    out = {"settings": settings.public(settings.save(changes))}
    if models is not None:
        out["gemini_models"] = models
    for prov, found in chat_models.items():
        out[f"{prov}_models"] = found
    return jsonify(out)


def describe_ai(s: dict | None = None, sections=None, counts=None) -> list[str]:
    """Plain lines saying which AI is used, which model, and what the AI writes versus what the app does."""
    s = s or settings.load()
    if s["engine"] == "claude_login":
        st = claude_cli.status()
        state = ("signed in" if st.get("logged_in") else "NOT signed in: open Settings and log in") \
            if st.get("installed") else "Claude Code is NOT installed"
        lines = [f"AI: Claude login, your Claude Pro/Max plan through Claude Code ({state}); "
                 "the model is the one Claude Code uses by default."]
    elif s["engine"] == "gemini":
        key = "key saved" if (s["gemini_api_key"] or _env_gemini_key()) else "NO key saved"
        lines = [f"AI: Google Gemini, model {s['gemini_model'] or '(none chosen)'} ({key}); if it is busy or out of "
                 "quota the app tries your key's other Gemini models, one by one."]
    elif s["engine"] in ("openai", "github"):
        prov = s["engine"]
        key = "key saved" if (s[_KEYFIELD[prov]] or _env_chat_key(prov)) else "NO key saved"
        extra = (" The chapter's text is sent (this engine cannot read the PDF itself), so it does not see the "
                 "book's pictures." if prov == "github" else "")
        lines = [f"AI: {openai_chat.PROVIDERS[prov]['name']}, model {s[prov + '_model'] or '(none chosen)'} ({key}); "
                 f"if it is busy or out of quota the app tries up to two other models your key lists.{extra}"]
    else:
        key = "key saved" if (s["api_key"] or os.environ.get("ANTHROPIC_API_KEY")) else "NO key saved"
        lines = [f"AI: Claude API (pay per use), model {generator.MODEL} ({key})."]
    if sections is not None:
        what = {"diagrams": "diagram outlines", "figures": "notes on the book's figures"}
        ai = [what.get(k, generator.SECTIONS[k]["label"].lower()) for k in generator.ai_sections(sections, counts)]
        app_side = ["downloading the chapter from ncert.nic.in"]
        if "diagrams" in sections:
            app_side.append("drawing the diagrams from the AI's outline")
        if "figures" in sections:
            app_side.append("cutting the figures out of the book pages")
        if generator.PRACTICE_TEST in sections:
            app_side.append("building the practice test paper and its answer key from the AI's questions")
        app_side.append("laying out the PDF")
        lines.append("The AI writes: " + ", ".join(ai) + ".")
        lines.append("The app does without AI: " + ", ".join(app_side) + ".")
    return lines


def _env_gemini_key() -> str:
    return next((os.environ[k] for k in gemini.ENV_KEYS if os.environ.get(k)), "")


_KEYFIELD = {"openai": "openai_api_key", "github": "github_token"}
_KEYNAME = {"openai": "OpenAI API key", "github": "GitHub token"}


def _env_chat_key(provider: str) -> str:
    return next((os.environ[k] for k in openai_chat.ENV_KEYS[provider] if os.environ.get(k)), "")


def _chat_settings(prov: str, f: dict, changes: dict, found: dict) -> str:
    """Handle `<prov>_key` / `<prov>_model` in a settings request for ChatGPT (openai) or Copilot (github).
    Returns an error message, or "" when fine; fills `changes` and `found` (the model list)."""
    field, mfield = _KEYFIELD[prov], prov + "_model"
    ask, models = prov + "_key", None
    if ask in f:
        key = str(f[ask]).strip()
        if key and (len(key) < 20 or re.search(r"\s", key)):
            return f"That doesn't look like a {_KEYNAME[prov]}. Copy it again."
        changes.update({field: key, mfield: ""})
        if key:    # check the key now and pick a model it can use
            try:
                models = openai_chat.list_models(prov, key)
            except (RuntimeError, openai_chat.UsageLimit) as e:
                return str(e)
            if not models:
                return f"This key works but {openai_chat.PROVIDERS[prov]['name']} lists no text models for it."
            changes[mfield] = openai_chat.default_model(models)["id"]
    if mfield in f:
        key = changes.get(field, settings.load()[field]) or _env_chat_key(prov)
        try:
            models = models or openai_chat.list_models(prov, key)
        except (RuntimeError, openai_chat.UsageLimit) as e:
            return str(e)
        if not any(m["id"] == f[mfield] for m in models):
            return f"That model is not available for this key."
        changes[mfield] = f[mfield]
    if models is not None:
        found[prov] = models
    return ""


@app.post("/api/chat/models")
def api_chat_models():
    """The models the saved ChatGPT (openai) or Copilot (github) key can use."""
    prov = (request.get_json(force=True) or {}).get("provider")
    if prov not in _KEYFIELD:
        return jsonify(error="Unknown engine."), 400
    s = settings.load()
    key = s[_KEYFIELD[prov]] or _env_chat_key(prov)
    if not key:
        return jsonify(error=f"Save a {_KEYNAME[prov]} first."), 400
    try:
        return jsonify(models=openai_chat.list_models(prov, key), current=s[prov + "_model"])
    except (RuntimeError, openai_chat.UsageLimit) as e:
        return jsonify(error=str(e)), 400


@app.post("/api/gemini/models")
def api_gemini_models():
    """The Gemini models the saved key can use (for the model list in Settings)."""
    key = settings.load()["gemini_api_key"] or _env_gemini_key()
    if not key:
        return jsonify(error="Save a Gemini API key first."), 400
    try:
        return jsonify(models=gemini.list_models(key), current=settings.load()["gemini_model"])
    except (RuntimeError, gemini.UsageLimit) as e:
        return jsonify(error=str(e)), 400


@app.post("/api/claude/login")
def api_login():
    try:
        return jsonify(claude=claude_cli.start_login())
    except RuntimeError as e:
        return jsonify(error=str(e)), 400


@app.post("/api/claude/code")
def api_login_code():
    claude_cli.send_login_code(request.get_json(force=True).get("code", ""))
    return jsonify(ok=True)


@app.post("/api/claude/logout")
def api_logout():
    claude_cli.logout()
    return jsonify(claude=claude_cli.status())


@app.post("/api/quit")
def api_quit():
    shutdown_event.set()
    return jsonify(ok=True)


# ------------------------------------------------------------------ jobs

def _int(v):
    return int(v) if str(v or "").strip() else None


def _sections(value) -> list[str]:
    """Validate the ticked sections; keep the standard order."""
    if not isinstance(value, list):
        raise ValueError("Sections must be a list.")
    unknown = [v for v in value if v not in generator.ALL_OPTIONS]
    if unknown:
        raise ValueError(f"Unknown section: {unknown[0]}")
    chosen = [k for k in generator.ALL_OPTIONS if k in value]
    if not chosen:
        raise ValueError("Tick at least one section to include in the PDF.")
    return chosen


MAX_CHAPTERS = 6


def _chapters(f: dict, book: dict, books: list[dict]) -> list[tuple[str, int]]:
    """The chosen (book code, chapter) pairs, in book order. "chapters" holds numbers of the chosen book and
    "code:number" for a chapter of a sibling book; the older chapter_from/chapter_to still work."""
    if f.get("chapters") is None:
        first = _int(f.get("chapter_from")) or book["first_chapter"]
        last = _int(f.get("chapter_to")) or first
        return [(book["code"], n) for n in range(first, min(last, first + MAX_CHAPTERS) + 1)]
    if not isinstance(f["chapters"], list):
        raise ValueError("chapters must be a list of chapter numbers")
    order = [b["code"] for b in books]
    pairs = set()
    for item in f["chapters"]:
        code, _sep, number = str(item).rpartition(":")
        code, n = code or book["code"], _int(number)
        if code not in order:
            raise ValueError(f"book {code!r} does not belong to this subject")
        if n is not None:
            pairs.add((code, n))
    return sorted(pairs, key=lambda x: (order.index(x[0]), x[1]))


@app.post("/api/jobs")
def create_job():
    f = request.get_json(force=True)
    try:
        cls, subject, code = str(f["cls"]), f["subject"], f["book"]
        book = ncert.find_book(CATALOG, cls, subject, code)
        books = ncert.sibling_books(CATALOG, cls, subject, code)
        by_code = {b["code"]: b for b in books}
        chapters = _chapters(f, book, books)
        p_from, p_to = _int(f.get("page_from")), _int(f.get("page_to"))
        sections = _sections(f.get("sections", settings.load()["sections"]))
        counts = generator.practice_counts(f.get("practice_counts", settings.load()["practice_counts"]))
        if generator.PRACTICE_TEST in sections and not generator.test_sections(counts):
            raise ValueError("The practice test needs at least one question: set a count above 0.")
    except (KeyError, ValueError) as e:
        return jsonify(error=f"Invalid request: {e}"), 400
    if not chapters:
        return jsonify(error="Tick at least one chapter."), 400
    for c, n in chapters:
        b = by_code[c]
        if not b["first_chapter"] <= n <= b["last_chapter"]:
            return jsonify(error=f"Chapters of {b['title']} must be between {b['first_chapter']} "
                                 f"and {b['last_chapter']}."), 400
    if len(chapters) > MAX_CHAPTERS:
        return jsonify(error=f"Please choose at most {MAX_CHAPTERS} chapters per PDF."), 400
    if p_from and p_to and p_from > p_to:
        return jsonify(error="'Pages from' must not be greater than 'Pages to'."), 400

    s = settings.save({"sections": sections, "practice_counts": counts})   # remembered for next time
    if s["engine"] == "claude_login":
        st = claude_cli.status()
        if not st["installed"]:
            return jsonify(error="Claude Code is not installed. Open Settings to install it, or switch to an API key."), 400
        if not st["logged_in"]:
            return jsonify(error="You are not logged in to Claude. Open Settings and click 'Log in with Claude'."), 400
    elif s["engine"] == "gemini":
        if not (s["gemini_api_key"] or _env_gemini_key()):
            return jsonify(error="No Gemini API key saved. Add one in Settings, or choose Claude."), 400
        if not s["gemini_model"]:
            return jsonify(error="No Gemini model chosen. Open Settings and save your Gemini key again."), 400
    elif s["engine"] in ("openai", "github"):
        prov = s["engine"]
        if not (s[_KEYFIELD[prov]] or _env_chat_key(prov)):
            return jsonify(error=f"No {_KEYNAME[prov]} saved. Add one in Settings, or choose another AI."), 400
        if not s[prov + "_model"]:
            return jsonify(error=f"No model chosen. Open Settings and save your {_KEYNAME[prov]} again."), 400
    elif not (s["api_key"] or os.environ.get("ANTHROPIC_API_KEY")):
        return jsonify(error="No API key saved. Add one in Settings, or switch to Claude login."), 400

    labels = ncert.book_labels(books)
    groups = [(labels[c], [n for x, n in chapters if x == c]) for c in dict.fromkeys(c for c, _n in chapters)]
    titles = " and ".join(t for t, _ns in groups)
    numbers = [n for _c, n in chapters]
    job_id = uuid.uuid4().hex[:12]
    JOBS[job_id] = {"status": "queued", "log": [], "file": None, "error": None, "started": time.time(),
                    "progress": "", "cancel": threading.Event(),
                    "manual": generator.manual_prompt(sections, counts, cls=cls, subject=subject, book=titles,
                                                      chapters=numbers, p_from=p_from, p_to=p_to,
                                                      groups=groups if len(groups) > 1 else None),
                    "chapter_files": [ncert.CACHE_DIR / f"{c}{n:02d}.pdf" for c, n in chapters]}
    params = dict(cls=cls, subject=subject, book=book, books=by_code, labels=labels, groups=groups, chapters=chapters, p_from=p_from,
                  p_to=p_to, engine=s["engine"], split=s["split_pages"], sections=sections, counts=counts,
                  source=s["chapter_source"] if s["chapter_source"] in ncert.SOURCES else "auto",
                  api_key=(s["gemini_api_key"] or _env_gemini_key()) if s["engine"] == "gemini"
                  else (s[_KEYFIELD[s["engine"]]] or _env_chat_key(s["engine"])) if s["engine"] in _KEYFIELD else s["api_key"],
                  gemini_model=s["gemini_model"], gemini_output_limit=s["gemini_output_limit"],
                  model=s[s["engine"] + "_model"] if s["engine"] in _KEYFIELD else "")
    threading.Thread(target=_run_job, args=(job_id, params), daemon=True).start()
    return jsonify(id=job_id)


def _model_tag(p: dict) -> str:
    """Which model wrote a result: Claude results keep the old key, so earlier saves are reused."""
    if p["engine"] in _KEYFIELD:
        return f"{p['engine']}-{p['model']}"
    return f"gemini-{p['gemini_model']}" if p["engine"] == "gemini" else generator.MODEL


def _result_stem(code: str, part: ncert.ChapterPart, model: str = generator.MODEL) -> str:
    key = f"{code}-{part.number}-{part.first_page}-{part.last_page}-{model}"
    return f"{code}{part.number:02d}_p{part.first_page}-{part.last_page}_{hashlib.sha1(key.encode()).hexdigest()[:8]}"


def _result_path(code: str, part: ncert.ChapterPart, needed: list[str], model: str) -> "os.PathLike":
    """Where to save the AI's result for this part and set of sections."""
    tag = hashlib.sha1(",".join(needed).encode()).hexdigest()[:6]
    return RESULTS / f"{_result_stem(code, part, model)}_{tag}.json"


def _saved_result(code: str, part: ncert.ChapterPart, needed: list[str], model: str) -> dict | None:
    """A result saved earlier for this part that already has every needed section.

    Results made before sections were selectable have no tag in the name and hold the
    original five sections; they are reused whenever those are enough."""
    for path in sorted(RESULTS.glob(_result_stem(code, part, model) + "*.json")):
        try:
            data = json.loads(path.read_text())
        except (OSError, ValueError):
            continue
        if all(k in data for k in needed):
            return data
    return None


def _saved_lacking_basic(code: str, part: ncert.ChapterPart, needed: list[str], model: str):
    """(data, path) of a saved result that has every needed section except the basic summary (it became a
    default later), or None. The app asks the AI for just that section and adds it to the saved file."""
    if "summary_basic" not in needed:
        return None
    rest = [k for k in needed if k != "summary_basic"]
    if not rest:
        return None
    for path in sorted(RESULTS.glob(_result_stem(code, part, model) + "*.json")):
        try:
            data = json.loads(path.read_text())
        except (OSError, ValueError):
            continue
        if "summary_basic" not in data and all(k in data for k in rest):
            return data, path
    return None


def _run_job(job_id: str, p: dict) -> None:
    job = JOBS[job_id]
    cancel = job["cancel"]

    def log(msg: str) -> None:
        """A line for the console on the page (and the terminal, if the app was started from one)."""
        line = f"{time.strftime('%H:%M:%S')}  {msg}"
        job["log"].append(line)
        job["progress"] = ""
        print(line, flush=True)

    def progress(msg: str) -> None:
        job["progress"] = msg

    def check_stop() -> None:
        if cancel.is_set():
            raise generator.Cancelled("Stopped.")

    try:
        job["status"] = "running"
        book = p["book"]
        engine_name = {"claude_login": "your Claude login", "gemini": f"Google Gemini ({p['gemini_model']})",
                       "openai": f"ChatGPT ({p['model']})", "github": f"GitHub Copilot ({p['model']})"}.get(
            p["engine"], "the Claude API")
        for line in describe_ai(settings.load(), p["sections"], p["counts"]):
            log(line)
        model = _model_tag(p)
        where = {"auto": "ncert.nic.in", "ncert": "ncert.nic.in (NCERT only)",
                 "archive": "the Internet Archive (as chosen in Settings)"}[p["source"]]
        many = len(p["chapters"]) > 1
        groups, two_books = p["groups"], len(p["groups"]) > 1
        what = (generator.selection_text(groups) if two_books else
                f"chapter{'s' if many else ''} {generator.chapter_list(groups[0][1])} of '{groups[0][0]}'")
        log(f"Downloading {what} from {where} …")
        parts = ncert.load_selection(book["code"], p["chapters"], p["p_from"], p["p_to"], log=log, source=p["source"])
        chapters = []
        for part in parts:
            code = part.code
            book = p["books"][code]
            of_book = f" of {p['labels'][code]}" if two_books else ""
            pieces = ncert.split_part(part, p["split"])
            results = []
            for i, piece in enumerate(pieces, 1):
                note = ""
                if piece.first_page != 1 or piece.last_page != piece.total_pages:
                    note = f", pages {piece.first_page}–{piece.last_page} of {piece.total_pages}"
                needed = generator.ai_sections(p["sections"], p["counts"])
                earlier = _saved_result(code, piece, needed, model)
                if earlier is not None:
                    log(f"Chapter {piece.number}{of_book}{note}: using the result saved earlier.")
                    results.append(earlier)
                    continue
                lacking = _saved_lacking_basic(code, piece, needed, model)
                if lacking is not None:
                    check_stop()
                    log(f"Chapter {piece.number}{of_book}{note}: the result saved earlier has no basic summary; asking "
                        f"{engine_name} for just that and adding it to the saved result …")
                    extra = generator.generate_chapter(piece.pdf, cls=p["cls"], subject=p["subject"],
                                                       book=book["title"], chapter=piece.number, page_note=note,
                                                       engine=p["engine"], api_key=p["api_key"],
                                                       sections=["summary_basic"], gemini_model=p["gemini_model"], model=p["model"],
                                                       gemini_output_limit=p["gemini_output_limit"], log=log,
                                                       progress=progress, cancel=cancel)
                    data, path = lacking
                    data["summary_basic"] = extra["summary_basic"]
                    path.write_text(json.dumps(data, ensure_ascii=False))
                    results.append(data)
                    continue
                check_stop()
                label = f" (part {i} of {len(pieces)})" if len(pieces) > 1 else ""
                log(f"Writing notes and questions for chapter {piece.number}{of_book}{label}{note} with {engine_name}. "
                    "This takes a few minutes …")
                data = generator.generate_chapter(piece.pdf, cls=p["cls"], subject=p["subject"],
                                                  book=book["title"], chapter=piece.number, page_note=note,
                                                  engine=p["engine"], api_key=p["api_key"],
                                                  sections=needed, gemini_model=p["gemini_model"], model=p["model"],
                                                  gemini_output_limit=p["gemini_output_limit"], log=log,
                                                  progress=progress, cancel=cancel)
                _result_path(code, piece, needed, model).write_text(json.dumps(data, ensure_ascii=False))
                results.append(data)
            data = generator.merge_parts(results) if len(results) > 1 else results[0]
            note = ""
            if part.first_page != 1 or part.last_page != part.total_pages:
                note = f"Pages {part.first_page}–{part.last_page} of the chapter PDF"
            data.update(number=part.number, url=part.url, page_note=note, source=dataclasses.asdict(part.source))
            if "figures" in p["sections"]:
                data["book_figures"] = _book_figures(part, log)
            if two_books:
                data["book"] = p["labels"][code]       # chapter numbers repeat between the books
            else:
                data.pop("book", None)
            chapters.append(data)

        check_stop()
        log("Building the printable PDF …")
        book = p["books"][parts[0].code]
        name = p["subject"] if two_books or book["title"].lower() == p["subject"].lower() else f"{p['subject']}_{book['title']}"
        tags = []               # file name: Ch3, Ch1to4 (a run) or Ch1_4_5, one tag for each book
        for _title, ns in groups:
            run = len(ns) > 1 and ns[-1] - ns[0] == len(ns) - 1
            tags.append("Ch" + (f"{ns[0]}to{ns[-1]}" if run else "_".join(map(str, ns))))
        chs = "_".join(tags)
        stamp = time.strftime("%Y%m%d-%H%M%S")
        out = OUT_DIR / (re.sub(r"[^A-Za-z0-9]+", "_", f"Class{p['cls']}_{name}_{chs}") + f"_{stamp}.pdf")
        render_pdf({"cls": p["cls"], "subject": p["subject"], "code": book["code"],
                    "book": " and ".join(t for t, _ns in groups) if two_books else book["title"]},
                   chapters, out, p["sections"], p["counts"])
        job.update(status="done", file=str(out), filename=out.name)
        log(f"Done. Saved to {out}")
    except (generator.Cancelled, gemini.Cancelled, claude_cli.Cancelled):
        log("Stopped. Parts finished before Stop are saved; Prepare continues from them.")
        job.update(status="stopped", error="Stopped. Parts finished before Stop are saved; click Prepare to continue.")
    except gemini.UsageLimit as e:
        job.update(status="error", error=f"The Gemini usage limit for your key was reached ({str(e)[:900]}). "
                   "Free keys have per-minute and daily limits. Finished parts are saved: click Prepare again "
                   "after a minute, or after the daily limit resets, and the app will continue where it "
                   "stopped. Ticking fewer sections also helps.")
    except claude_cli.UsageLimit as e:
        job.update(status="error", error=f"Your Claude usage limit was reached ({str(e)[:160]}). "
                   "Finished parts are saved: click Prepare again after the limit resets and the app will continue "
                   "where it stopped. Splitting chapters into smaller parts in Settings also helps.")
    except Exception as e:  # show every failure on the page
        traceback.print_exc()
        msg = str(e) if isinstance(e, RuntimeError) else f"{type(e).__name__}: {e}"
        log(f"Error: {msg}")
        job.update(status="error", error=msg)
    finally:
        job["progress"] = ""
        if job["status"] == "error" and not job["log"][-1].split("  ", 1)[-1].startswith("Error"):
            log(f"Error: {job['error']}")


def _book_figures(part, log) -> list[dict]:
    """The chapter's numbered figures, cut from the NCERT pages (no AI involved)."""
    try:
        found = figures.find_figures(part.pdf)
    except Exception as e:  # a figure problem must not cost the whole PDF
        log(f"Chapter {part.number}: could not take the figures from the book pages ({type(e).__name__}: {e}).")
        return []
    log(f"Chapter {part.number}: took {len(found)} numbered figure{'s' if len(found) != 1 else ''} from the book pages.")
    return found


@app.get("/api/jobs/<job_id>")
def job_status(job_id):
    job = JOBS.get(job_id) or abort(404)
    return jsonify({k: job[k] for k in ("status", "log", "error", "progress")} | {
        "elapsed": int(time.time() - job["started"]),
        "file": job["file"],
        # for doing it by hand when the run failed
        "manual": job["manual"] if job["status"] == "error" else None,
        "chapter_files": [str(f) for f in job["chapter_files"] if f.exists()] if job["status"] == "error" else [],
        "download": f"/api/jobs/{job_id}/pdf" if job["status"] == "done" else None})


@app.post("/api/jobs/<job_id>/stop")
def job_stop(job_id):
    """Stop button: the running request is abandoned; finished parts stay saved."""
    job = JOBS.get(job_id) or abort(404)
    job["cancel"].set()
    job["progress"] = "Stopping …"
    return jsonify(ok=True)


@app.get("/api/jobs/<job_id>/pdf")
def job_pdf(job_id):
    job = JOBS.get(job_id) or abort(404)
    if job["status"] != "done":
        abort(409)
    return send_file(job["file"], mimetype="application/pdf",
                     as_attachment=request.args.get("download") == "1", download_name=job["filename"])


# ------------------------------------------------------------------ books saved on this computer
# Chapters are always looked for in ncert.CACHE_DIR first (ncert.download_chapter_pdf); this saves a whole
# subject or class there ahead of time, so later runs need no network for the book.

@app.get("/api/library")
def api_library():
    cls, subject = request.args.get("cls", ""), request.args.get("subject") or None
    books = ncert.library_books(english_catalog(), cls, subject)
    if not books:
        return jsonify(error="No such class or subject."), 400
    return jsonify(books=books, folder=str(ncert.CACHE_DIR), total=sum(b["total"] for b in books),
                   saved=sum(b["saved"] for b in books))


@app.post("/api/library/download")
def library_download():
    f = request.get_json(force=True)
    cls, subject = str(f.get("cls", "")), f.get("subject") or None
    books = ncert.library_books(english_catalog(), cls, subject)
    if not books:
        return jsonify(error="No such class or subject."), 400
    if any(j.get("kind") == "library" and j["status"] in ("queued", "running") for j in JOBS.values()):
        return jsonify(error="A download is already running."), 409
    source = settings.load()["chapter_source"]
    job_id = uuid.uuid4().hex[:12]
    job = JOBS[job_id] = {"kind": "library", "status": "queued", "log": [], "file": None, "error": None,
                          "started": time.time(), "progress": "", "cancel": threading.Event(), "manual": None,
                          "chapter_files": []}
    threading.Thread(target=_run_library, args=(job_id, books, source if source in ncert.SOURCES else "auto"),
                     daemon=True).start()
    return jsonify(id=job_id)


def _run_library(job_id: str, books: list[dict], source: str) -> None:
    job = JOBS[job_id]

    def log(msg: str) -> None:
        line = f"{time.strftime('%H:%M:%S')}  {msg}"
        job["log"].append(line)
        job["progress"] = ""
        print(line, flush=True)

    try:
        job["status"] = "running"
        log(f"Saving {len(books)} book{'s' if len(books) != 1 else ''} in {ncert.CACHE_DIR} "
            "(chapters already there are not downloaded again).")
        r = ncert.download_library(books, log, source=source, cancel=job["cancel"],
                                   progress=lambda m: job.__setitem__("progress", m))
        log(f"Done: {r['got']} downloaded, {r['had']} already saved, {len(r['failed'])} could not be had.")
        if r["stopped"]:
            job["status"], job["error"] = "stopped", "Stopped. What was saved is kept."
        elif r["failed"]:
            job["status"], job["error"] = "error", f"{len(r['failed'])} chapter(s) could not be saved; see the log."
        else:
            job["status"] = "done"
    except Exception as e:                       # never leave the page waiting
        job["status"], job["error"] = "error", f"{type(e).__name__}: {e}"


@app.post("/api/open-folder")
def open_folder():
    """Open the folder with the finished PDFs (or, with which="books", the saved NCERT chapters) in the file manager."""
    import subprocess
    import sys
    folder = ncert.CACHE_DIR if (request.get_json(silent=True) or {}).get("which") == "books" else OUT_DIR
    folder.mkdir(parents=True, exist_ok=True)
    if os.name == "nt":
        os.startfile(folder)  # type: ignore[attr-defined]
    else:
        subprocess.Popen(["open" if sys.platform == "darwin" else "xdg-open", str(folder)])
    return jsonify(ok=True)


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("PORT", 5000)), threaded=True)
