"""Saving whole books ahead of time ("Books on this computer"): chapters already saved are not downloaded
again, one missing chapter does not stop the rest, a dead connection stops after 5 failures, Stop works, and
the web routes report the counts. No network (the downloader is replaced), no AI.
Run:  python tests/test_library.py
"""
import os
import sys
import tempfile
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TMP = Path(tempfile.mkdtemp(prefix="ncert-library-"))
os.environ.update(XDG_CONFIG_HOME=str(TMP / "config"), XDG_DATA_HOME=str(TMP / "data"),
                  APPDATA=str(TMP / "config"), LOCALAPPDATA=str(TMP / "data"))
sys.path.insert(0, str(ROOT))

import app as webapp  # noqa: E402
import ncert  # noqa: E402

ncert.CACHE_DIR = TMP / "pdfs"
ncert.CACHE_DIR.mkdir(parents=True)
catalog = webapp.english_catalog()
books = ncert.library_books(catalog, "10", "Science")
assert books and all(b["saved"] == 0 and b["total"] >= 1 for b in books), books
b0 = books[0]
chapters = [(b["code"], n) for b in books for n in range(b["first_chapter"], b["last_chapter"] + 1)]

asked = []
fail = {"mode": None, "bad": None}


def fake_download(code, number, log=None, source="auto"):
    asked.append((code, number))
    if fail["mode"] == "down":
        raise ncert.DownloadError("connection dropped")
    if (code, number) == fail["bad"]:
        e = ncert.DownloadError("no such file")
        e.not_found = True
        raise e
    (ncert.CACHE_DIR / f"{code}{number:02d}.pdf").write_bytes(b"%PDF-1.4\n" + b"x" * 2000)
    return b""


ncert.download_chapter_pdf = fake_download
logs = []

# 1. everything missing: all downloaded, and the counts follow
r = ncert.download_library(books, logs.append)
assert r["got"] == len(chapters) and r["had"] == 0 and not r["failed"], r
assert all(b["saved"] == b["total"] for b in ncert.library_books(catalog, "10", "Science"))
print(f"OK - {len(chapters)} chapters of Class 10 Science saved")

# 2. run again: nothing is asked of the network
asked.clear()
r = ncert.download_library(books, logs.append)
assert r["had"] == len(chapters) and r["got"] == 0 and not asked, (r, asked)
print("OK - chapters already saved are not downloaded again")

# 3. one chapter NCERT does not have: noted, the rest still saved
for f in ncert.CACHE_DIR.glob("*.pdf"):
    f.unlink()
fail["bad"] = chapters[1]
r = ncert.download_library(books, logs.append)
assert len(r["failed"]) == 1 and r["got"] == len(chapters) - 1, r
print("OK - a missing chapter does not stop the others")

# 4. the connection is down: gives up after 5 in a row, not after the whole class
for f in ncert.CACHE_DIR.glob("*.pdf"):
    f.unlink()
fail.update(mode="down", bad=None)
asked.clear()
r = ncert.download_library(books, logs.append)
assert len(asked) == 5 and len(r["failed"]) == 5, (len(asked), r)
print("OK - gives up after 5 failures in a row")

# 5. Stop
fail["mode"] = None
cancel = threading.Event()
seen = []
fake = ncert.download_chapter_pdf


def stopping(code, number, log=None, source="auto"):
    seen.append(number)
    cancel.set()
    return fake(code, number, log, source)


ncert.download_chapter_pdf = stopping
r = ncert.download_library(books, logs.append, cancel=cancel)
assert r["stopped"] and len(seen) == 1, (r, seen)
ncert.download_chapter_pdf = fake
print("OK - Stop ends it after the current chapter")

# 6. the web routes
for f in ncert.CACHE_DIR.glob("*.pdf"):
    f.unlink()
c = webapp.app.test_client()
H = {"X-App-Token": webapp.TOKEN}
j = c.get("/api/library?cls=10&subject=Science").get_json()
assert j["saved"] == 0 and j["total"] == len(chapters) and j["folder"] == str(ncert.CACHE_DIR), j
assert c.get("/api/library?cls=99").status_code == 400
assert c.post("/api/library/download", json={"cls": "10", "subject": "Science"}).status_code == 403   # no token
jid = c.post("/api/library/download", json={"cls": "10", "subject": "Science"}, headers=H).get_json()["id"]
for _ in range(100):
    st = c.get(f"/api/jobs/{jid}").get_json()
    if st["status"] not in ("queued", "running"):
        break
    time.sleep(0.1)
assert st["status"] == "done", st
assert c.get("/api/library?cls=10&subject=Science").get_json()["saved"] == len(chapters)
print("OK - routes: counts, token needed, background job finishes")
