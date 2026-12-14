"""One PDF with chapters of two books of a subject (class 9 Maths Part I and Part II). No network, no AI.
Run:  python tests/test_two_books.py
"""
import io
import json
import os
import re
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TMP = Path(tempfile.mkdtemp(prefix="ncert-books-"))
os.environ.update(XDG_CONFIG_HOME=str(TMP / "config"), XDG_DATA_HOME=str(TMP / "data"),
                  APPDATA=str(TMP / "config"), LOCALAPPDATA=str(TMP / "data"))
sys.path.insert(0, str(ROOT))

from pypdf import PdfReader, PdfWriter  # noqa: E402

import app as webapp  # noqa: E402
import generator  # noqa: E402
import ncert  # noqa: E402
import pdf_render  # noqa: E402

catalog = ncert.load_catalog()
books = ncert.sibling_books(catalog, "9", "Mathematics", "iemh1")
assert [b["code"] for b in books] == ["iemh1", "iemh2"], books
assert ncert.sibling_books(catalog, "9", "Mathematics", "iemh2") == books
other = next(b for b in catalog["1"]["Mathematics"] if b["medium"] == "Other")
assert ncert.sibling_books(catalog, "1", "Mathematics", other["code"]) == [other]   # many languages: alone
labels = ncert.book_labels([{"code": "a1", "title": "Veena"}, {"code": "b1", "title": "Veena"}])
assert labels == {"a1": "Veena (a1)", "b1": "Veena (b1)"}, labels
print("OK - the two books go together; a book of another language stays alone")

pick = webapp._chapters({"chapters": ["iemh2:1", "iemh1:4", 1, "iemh1:1"]}, books[0], books)
assert pick == [("iemh1", 1), ("iemh1", 4), ("iemh2", 1)], pick
try:
    webapp._chapters({"chapters": ["jesc1:1"]}, books[0], books)
    raise AssertionError("a book of another subject was accepted")
except ValueError:
    pass
client = webapp.app.test_client()
bad = client.post("/api/jobs", headers={"X-App-Token": webapp.TOKEN},
                  json={"cls": "9", "subject": "Mathematics", "book": "iemh1", "chapters": ["iemh2:7"]})
assert bad.status_code == 400 and "PART-II" in bad.get_json()["error"], bad.get_json()
print("OK - chapters of both books accepted; wrong book or number refused")


def one_page() -> bytes:
    writer, out = PdfWriter(), io.BytesIO()
    writer.add_blank_page(200, 200)
    writer.write(out)
    return out.getvalue()


asked = []
ncert.download_chapter_pdf = lambda code, n, log=None, source="auto": (asked.append((code, n)), one_page())[1]
parts = ncert.load_selection("iemh1", pick)
assert asked == pick and [(p.code, p.number) for p in parts] == pick, (asked, parts)
assert parts[2].url.endswith("iemh201.pdf"), parts[2].url
assert [p.code for p in ncert.split_part(parts[2], 1)] == ["iemh2"]
print("OK - each chapter is downloaded from its own book")

groups = [("Ganita Manjari", [1, 4]), ("Ganita Manjari PART-II", [1])]
text = generator.manual_prompt(["summary"], cls="9", subject="Mathematics",
                               book="Ganita Manjari and Ganita Manjari PART-II", chapters=[1, 4, 1], groups=groups)
assert "one of Ganita Manjari chapters 1 and 4; Ganita Manjari PART-II chapter 1" in text, text

base = json.loads((ROOT / "samples" / "class10_science_ch1.json").read_text())
chapters = [dict(base, number=1, url="u", page_note="", book=t) for t, _ns in groups]
out = TMP / "two.pdf"
pdf_render.render_pdf({"cls": 9, "subject": "Mathematics", "book": "A and B", "code": "iemh1"}, chapters, out,
                      ["summary"])
seen = re.sub(r"\s+", " ", " ".join(p.extract_text() for p in PdfReader(str(out)).pages))
for t, _ns in groups:
    assert f"Chapter 1 ({t}):" in seen, t
print("OK - both chapter 1s carry their book's name in the PDF and the prompt names the books")
