"""ChatGPT (OpenAI) and GitHub Copilot (GitHub Models) engines, against a stub (no network, no real key).
Run:  python tests/test_openai_chat.py
The wire format is written from the services' published request format and is NOT verified against the live services.
"""
import io
import json
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TMP = Path(tempfile.mkdtemp(prefix="ncert-chat-"))
os.environ.update(XDG_CONFIG_HOME=str(TMP / "config"), XDG_DATA_HOME=str(TMP / "data"),
                  APPDATA=str(TMP / "config"), LOCALAPPDATA=str(TMP / "data"))
for k in ("OPENAI_API_KEY", "GITHUB_MODELS_TOKEN"):
    os.environ.pop(k, None)
sys.path.insert(0, str(ROOT))

from pypdf import PdfWriter  # noqa: E402

import app as webapp  # noqa: E402
import generator  # noqa: E402
import openai_chat as oc  # noqa: E402

BASE = "http://127.0.0.1:5000"
OKEY, GKEY = "sk-test-0000000000001234", "ghp_TEST000000000000000000000000001234"


def pdf_bytes(pages=2) -> bytes:
    w = PdfWriter()
    for _ in range(pages):
        w.add_blank_page(200, 200)
    b = io.BytesIO()
    w.write(b)
    return b.getvalue()


class Resp:
    def __init__(self, status=200, body=None, lines=None):
        self.status_code, self._body, self.lines = status, body, lines or []
        self.ok = status < 400
        self.text = json.dumps(body) if body is not None else ""

    def json(self):
        if self._body is None:
            raise ValueError("no json")
        return self._body

    def iter_lines(self):
        return iter(self.lines)

    def close(self):
        pass


def sse(text, finish="stop", usage=True):
    half = len(text) // 2
    lines = [("data: " + json.dumps({"choices": [{"delta": {"content": text[:half]}}]})).encode(),
             b"", ("data: " + json.dumps({"choices": [{"delta": {"content": text[half:]}, "finish_reason": finish}]})).encode()]
    if usage:
        lines.append(("data: " + json.dumps({"choices": [], "usage": {"prompt_tokens": 11, "completion_tokens": 22}})).encode())
    return lines + [b"data: [DONE]"]


ANSWER = {"chapter_title": "Matter", "key_points": [{"point": "Everything is made of particles."}]}
calls = []


class Stub:
    """Routes by URL; `plan` is a list of responses for the chat endpoint, used in order."""
    def __init__(self, plan):
        self.plan = list(plan)

    def get(self, url, headers=None, timeout=None, **kw):
        calls.append(("GET", url, headers))
        if "api.openai.com" in url:
            return Resp(body={"data": [{"id": i} for i in ("gpt-4o-mini", "gpt-5", "gpt-4o", "text-embedding-3-small",
                                                          "gpt-4o-audio-preview", "whisper-1", "o3", "dall-e-3")]})
        return Resp(body=[{"id": "openai/gpt-4.1", "name": "GPT-4.1", "limits": {"max_output_tokens": 32768}},
                          {"id": "openai/text-embedding-3-large", "rate_limit_tier": "embeddings"},
                          {"id": "meta/llama-3.3-70b-instruct", "name": "Llama"}])

    def post(self, url, data=None, headers=None, stream=None, timeout=None, **kw):
        calls.append(("POST", url, headers, json.loads(data)))
        return self.plan.pop(0)


# ---- model lists
oc.SESSION = Stub([])
om = oc.list_models("openai", OKEY)
assert [m["id"] for m in om][:2] == ["gpt-5", "gpt-4o"] and "text-embedding-3-small" not in [m["id"] for m in om], om
assert all("audio" not in m["id"] and "whisper" not in m["id"] and "dall" not in m["id"] for m in om), om
gm = oc.list_models("github", GKEY)
assert [m["id"] for m in gm] == ["openai/gpt-4.1", "meta/llama-3.3-70b-instruct"] and gm[0]["output_limit"] == 32768, gm
assert calls[0][2]["Authorization"] == f"Bearer {OKEY}" and calls[1][2]["X-GitHub-Api-Version"] == "2022-11-28"
print("OK - model lists filtered and ranked for both services")

# ---- one request each: PDF file part for OpenAI, extracted text for GitHub
logs = []
calls.clear()
oc.SESSION = Stub([Resp(lines=sse(json.dumps(ANSWER)))])
data, usage = oc.generate("openai", pdf_bytes(), "PROMPT", "SYSTEM", {"type": "object"}, api_key=OKEY, model="gpt-5", log=logs.append)
assert data == ANSWER and usage == "11 in / 22 out tokens", (data, usage)
body = calls[0][3]
assert calls[0][1] == "https://api.openai.com/v1/chat/completions" and body["model"] == "gpt-5" and body["stream"] is True
assert body["messages"][0] == {"role": "system", "content": "SYSTEM"}
assert body["messages"][1]["content"][0]["file"]["file_data"].startswith("data:application/pdf;base64,"), "PDF sent as a file part"
assert body["response_format"]["json_schema"]["schema"] == {"type": "object"}
calls.clear()
oc.SESSION = Stub([Resp(lines=sse("```json\n" + json.dumps(ANSWER) + "\n```"))])
data, _ = oc.generate("github", pdf_bytes(3), "PROMPT", "SYSTEM", {"type": "object"}, api_key=GKEY, model="openai/gpt-4.1", log=logs.append)
assert data == ANSWER
assert calls[0][1] == "https://models.github.ai/inference/chat/completions"
user = calls[0][3]["messages"][1]["content"]
assert isinstance(user, str) and "--- Page 3 ---" in user and user.endswith("PROMPT"), "text, not a PDF, for GitHub Models"
assert calls[0][2]["Authorization"] == f"Bearer {GKEY}" and "file" not in json.dumps(calls[0][3]["messages"]), calls[0]
print("OK - OpenAI gets the PDF, GitHub Models gets the chapter text; answers parsed (fenced JSON too)")

# ---- errors
for status, text, exc in [(401, "bad key", RuntimeError), (429, "slow down", oc.UsageLimit), (404, "no such model", oc.ModelUnavailable)]:
    oc.SESSION = Stub([Resp(status, {"error": {"message": text}})])
    try:
        oc.generate("openai", pdf_bytes(), "P", "S", {}, api_key=OKEY, model="m", log=logs.append)
    except exc as e:
        assert text in str(e) or status == 401, e
        assert (status == 401) == ("rejected" in str(e)), e
    else:
        raise AssertionError(status)
for lines, why in [(sse("{}", finish="length"), "cut off"), (sse("not json"), "not valid JSON"), ([b"data: [DONE]"], "empty")]:
    oc.SESSION = Stub([Resp(lines=lines)])
    try:
        oc.generate("openai", pdf_bytes(), "P", "S", {}, api_key=OKEY, model="m", log=logs.append)
    except oc.ModelUnavailable as e:
        assert why in str(e), e
    else:
        raise AssertionError(why)
print("OK - rejected key, rate limit, missing model, cut-off, bad JSON and empty answers are told apart")

# ---- generate_chapter: fallback to the next listed model, then results shaped like the other engines
logs.clear()
calls.clear()
oc.SESSION = Stub([Resp(429, {"error": {"message": "quota"}}), Resp(lines=sse(json.dumps(ANSWER)))])
res = generator.generate_chapter(pdf_bytes(), cls="9", subject="Science", book="Science", chapter=1, engine="openai",
                                 api_key=OKEY, model="gpt-5", sections=["key_points"], log=logs.append)
assert res["key_points"] == ANSWER["key_points"] and res["chapter_title"] == "Matter"
posts = [c for c in calls if c[0] == "POST"]
assert [p[3]["model"] for p in posts] == ["gpt-5", "gpt-4o"], [p[3]["model"] for p in posts]
assert any("Trying gpt-4o instead" in l for l in logs), logs
print("OK - generate_chapter falls back to another model of the key and fills the usual result")

# ---- the app: save keys, pick models, status, validation
client = webapp.app.test_client()
H = {"X-App-Token": webapp.TOKEN}
oc.SESSION = Stub([])


def post(path, body):
    return client.post(path, json=body, headers=H, base_url=BASE)


r = post("/api/settings", {"openai_key": "short"})
assert r.status_code == 400, r.get_json()
r = post("/api/settings", {"openai_key": OKEY, "engine": "openai"})
j = r.get_json()
assert r.status_code == 200 and j["settings"]["engine"] == "openai" and j["settings"]["openai_model"] == "gpt-5", j
assert j["settings"]["openai_key_set"] and OKEY not in json.dumps(j) and j["settings"]["openai_key_hint"] == "…1234"
assert [m["id"] for m in j["openai_models"]][0] == "gpt-5"
r = post("/api/settings", {"openai_model": "gpt-4o"})
assert r.get_json()["settings"]["openai_model"] == "gpt-4o"
r = post("/api/settings", {"openai_model": "nope"})
assert r.status_code == 400
r = post("/api/settings", {"github_key": GKEY, "engine": "github"})
j = r.get_json()
assert j["settings"]["github_model"] == "openai/gpt-4.1" and j["settings"]["engine"] == "github", j
st = client.get("/api/status", headers=H, base_url=BASE).get_json()
assert st["settings"]["env_openai_key"] is False and "GitHub Copilot" in st["ai"] and "text is sent" in st["ai"], st["ai"]
assert "ChatGPT" in "\n".join(webapp.describe_ai({**webapp.settings.load(), "engine": "openai"}))
assert post("/api/chat/models", {"provider": "github"}).get_json()["current"] == "openai/gpt-4.1"
assert post("/api/chat/models", {"provider": "x"}).status_code == 400
r = post("/api/settings", {"openai_key": ""})           # removing a key
assert not r.get_json()["settings"]["openai_key_set"] and r.get_json()["settings"]["openai_model"] == ""
assert webapp._model_tag({"engine": "openai", "model": "gpt-5", "gemini_model": ""}) == "openai-gpt-5"
print("OK - the app saves keys (masked), checks them, picks and changes models, and describes the AI")
