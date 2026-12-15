"""ChatGPT (OpenAI API) and GitHub Copilot (GitHub Models) engines.

Both speak the OpenAI "chat completions" format, so one module serves both:
  provider "openai": api.openai.com, the person's OpenAI API key; the chapter PDF is sent as a file part.
  provider "github": models.github.ai, a GitHub personal access token with the models:read permission
                     (GitHub Models, the API behind Copilot's model catalogue). It takes text only, so the
                     chapter's extracted text is sent instead of the PDF (the book's own figures come from
                     figures.py as usual).

NOT checked against the live services (written from their published request format; the tests use a stub).
The first real run may need a small fix, mainly the model list filter and the strict/JSON-schema handling.
"""
from __future__ import annotations

import base64
import io
import json
import re
import time

import requests

from generator import Cancelled          # the same Stop exception the app already handles

SESSION = requests.Session()            # replaced by a stub in the tests
ENV_KEYS = {"openai": ("OPENAI_API_KEY",), "github": ("GITHUB_MODELS_TOKEN",)}
PROVIDERS = {
    "openai": {"name": "ChatGPT (OpenAI)", "chat": "https://api.openai.com/v1/chat/completions",
               "models": "https://api.openai.com/v1/models", "pdf": True},
    "github": {"name": "GitHub Copilot (GitHub Models)", "chat": "https://models.github.ai/inference/chat/completions",
               "models": "https://models.github.ai/catalog/models", "pdf": False},
}
_OPENAI_SKIP = re.compile(r"audio|realtime|image|tts|transcribe|embed|moderation|search|instruct|codex|dall|whisper|"
                          r"davinci|babbage|computer-use|sora|omni-moderation", re.I)


class UsageLimit(RuntimeError):
    """The key's rate or quota limit was reached."""


class ModelUnavailable(RuntimeError):
    """This model did not give usable material (not available, cut off, ...); another model may."""


def _headers(provider: str, key: str) -> dict:
    h = {"Authorization": f"Bearer {key}"}
    if provider == "github":
        h |= {"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"}
    return h


def _message(r: requests.Response) -> str:
    try:
        err = r.json()
        err = err.get("error", err) if isinstance(err, dict) else {}
        return str(err.get("message") or err.get("code") or "")[:400] if isinstance(err, dict) else str(err)[:400]
    except ValueError:
        return r.text[:400]


def _check(r: requests.Response, provider: str) -> None:
    if r.ok:
        return
    name, msg = PROVIDERS[provider]["name"], _message(r)
    if r.status_code in (401, 403):
        what = "token" if provider == "github" else "API key"
        extra = " (it needs the models:read permission)" if provider == "github" else ""
        raise RuntimeError(f"The {name} {what} was rejected{extra}. Check it in Settings (said: {msg or r.status_code}).")
    if r.status_code == 429 or re.search(r"quota|rate.?limit", msg, re.I):
        raise UsageLimit(msg or "rate limit reached")
    if r.status_code in (400, 404, 422):
        raise ModelUnavailable(f"{msg or r.status_code}")
    raise RuntimeError(f"{name} error {r.status_code}: {msg}")


def _version(mid: str) -> float:
    m = re.search(r"(?:gpt-|^o|^chatgpt-)(\d+(?:\.\d+)?)", mid)
    return float(m.group(1)) if m else 0.0


def list_models(provider: str, key: str) -> list[dict]:
    """Models the key can use to write text: [{id, name, output_limit}], best guess first."""
    try:
        r = SESSION.get(PROVIDERS[provider]["models"], headers=_headers(provider, key), timeout=30)
    except requests.RequestException as e:
        raise RuntimeError(f"Could not reach {PROVIDERS[provider]['name']}. Check your internet connection ({e}).")
    _check(r, provider)
    data = r.json()
    models = []
    if provider == "openai":
        for m in data.get("data", []):
            mid = str(m.get("id", ""))
            if re.match(r"(gpt-|chatgpt-|o\d)", mid) and not _OPENAI_SKIP.search(mid):
                models.append({"id": mid, "name": mid, "output_limit": 0})
        # newest version first, full-size before mini/nano, dated snapshots and previews last
        models.sort(key=lambda m: (bool(re.search(r"preview|\d{4}-\d{2}-\d{2}", m["id"])), -_version(m["id"]),
                                   bool(re.search(r"mini|nano", m["id"])), m["id"]))
    else:
        for m in data if isinstance(data, list) else data.get("models", []):
            mid = str(m.get("id", ""))
            if mid and "embed" not in mid.lower() and "embed" not in str(m.get("rate_limit_tier", "")).lower():
                models.append({"id": mid, "name": m.get("name") or mid,
                               "output_limit": int((m.get("limits") or {}).get("max_output_tokens") or 0)})
        models.sort(key=lambda m: (not m["id"].startswith("openai/"), -_version(m["id"].split("/")[-1]), m["id"]))
    return models


def default_model(models: list[dict]) -> dict | None:
    return models[0] if models else None


def fallbacks(models: list[dict], current: str, limit: int = 2) -> list[dict]:
    """A few other models to try when `current` fails."""
    return [m for m in models if m["id"] != current][:limit]


def pdf_text(pdf_bytes: bytes) -> str:
    """The chapter's text, page by page, for engines that cannot read a PDF."""
    from pypdf import PdfReader
    reader = PdfReader(io.BytesIO(pdf_bytes))
    return "\n\n".join(f"--- Page {i} ---\n{(p.extract_text() or '').strip()}" for i, p in enumerate(reader.pages, 1))


def _body(provider: str, pdf_bytes: bytes, prompt: str, system: str, schema: dict, model: str) -> dict:
    if PROVIDERS[provider]["pdf"]:
        user = [{"type": "file", "file": {"filename": "chapter.pdf", "file_data":
                                            "data:application/pdf;base64," + base64.standard_b64encode(pdf_bytes).decode()}},
                {"type": "text", "text": prompt}]
    else:
        user = "The chapter text follows (the book's pages, in order).\n\n" + pdf_text(pdf_bytes) + "\n\n" + prompt
    return {"model": model, "stream": True, "stream_options": {"include_usage": True},
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
            "response_format": {"type": "json_schema", "json_schema": {"name": "notes", "schema": schema, "strict": False}}}


def generate(provider: str, pdf_bytes: bytes, prompt: str, system: str, schema: dict, *, api_key: str, model: str,
             log=print, progress=None, cancel=None, idle_timeout: int = 600) -> tuple[dict, str]:
    """One request to one model. Returns (data, usage text). Raises UsageLimit / ModelUnavailable (another model may
    work), Cancelled, or RuntimeError."""
    name = PROVIDERS[provider]["name"]
    body = _body(provider, pdf_bytes, prompt, system, schema, model)
    log(f"Sending the chapter {'PDF' if PROVIDERS[provider]['pdf'] else 'text'} ({len(pdf_bytes) / 1e6:.1f} MB) to {name} ({model}) …")
    try:
        r = SESSION.post(PROVIDERS[provider]["chat"], data=json.dumps(body).encode(), stream=True,
                         headers=_headers(provider, api_key) | {"Content-Type": "application/json"},
                         timeout=(20, idle_timeout))
    except requests.exceptions.ReadTimeout:
        raise ModelUnavailable(f"{name} sent nothing for {idle_timeout // 60} minutes")
    except requests.RequestException as e:
        raise RuntimeError(f"Could not reach {name}. Check your internet connection ({e}).")
    _check(r, provider)
    started, last, pieces, finish, usage = time.time(), 0.0, [], "", ""
    try:
        for raw in r.iter_lines():
            if cancel is not None and cancel.is_set():
                raise Cancelled("Stopped.")
            line = raw.decode("utf-8", "replace") if isinstance(raw, bytes) else raw
            if not line.startswith("data:"):
                continue
            chunk = line[5:].strip()
            if chunk == "[DONE]":
                break
            try:
                ev = json.loads(chunk)
            except ValueError:
                continue
            if ev.get("error"):
                raise ModelUnavailable(str(ev["error"].get("message") if isinstance(ev["error"], dict) else ev["error"])[:300])
            for ch in ev.get("choices") or []:
                pieces.append((ch.get("delta") or {}).get("content") or "")
                finish = ch.get("finish_reason") or finish
            if ev.get("usage"):
                u = ev["usage"]
                usage = f"{u.get('prompt_tokens', 0)} in / {u.get('completion_tokens', 0)} out tokens"
            now = time.time()
            if progress and now - last >= 1:
                last = now
                n = sum(map(len, pieces))
                progress(f"Receiving the answer from {name}: {n:,} characters, {int(now - started)} s so far" if n
                         else f"{name} is reading and thinking … {int(now - started)} s so far")
    except Cancelled:
        raise
    except requests.RequestException as e:
        raise ModelUnavailable(f"the connection to {name} broke while it was answering ({type(e).__name__})")
    finally:
        r.close()
    text = "".join(pieces).strip()
    if finish == "length":
        raise ModelUnavailable("the answer was cut off (too long for this model); try another model or split the chapter")
    if finish == "content_filter":
        raise RuntimeError(f"{name} declined this request (content filter).")
    if not text:
        raise ModelUnavailable("it sent an empty answer")
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text)
    try:
        data = json.loads(text)
    except ValueError:
        raise ModelUnavailable("its answer was not valid JSON")
    if not isinstance(data, dict):
        raise ModelUnavailable("its answer was not a JSON object")
    log(f"{name} finished writing: {len(text):,} characters in {int(time.time() - started)} s.")
    return data, usage or "usage not reported"
