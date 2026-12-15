"""The page footer of a two-book PDF has a long title; it must be cut so the page number stays clear.
No network, no AI.   Run:  python tests/test_footer.py
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from reportlab.pdfbase import pdfmetrics  # noqa: E402

import pdf_render  # noqa: E402

short = "CBSE Class 9 Mathematics - Exam Preparation"
assert pdf_render.fit_text(short, pdf_render.FONT, 8, 400) == short
long_ = ("CBSE Class 9 Social Science - Understanding Society India and Beyond PART-I and "
         "Understanding Society India and Beyond PART-II - Exam Preparation")
cut = pdf_render.fit_text(long_, pdf_render.FONT, 8, 300)
assert cut.endswith("…") and cut != long_
assert pdfmetrics.stringWidth(cut, pdf_render.FONT, 8) <= 300
print("OK - a footer title that is too long is cut with an ellipsis; a short one is untouched")
