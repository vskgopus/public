"""Colour modes of the desktop page: a button cycles Auto / Light / Dark / Paper, remembered; the system-dark rules apply in Auto only.
No network, no AI.   Run:  python tests/test_theme.py
"""
import os
import re
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TMP = Path(tempfile.mkdtemp(prefix="ncert-theme-"))
os.environ.update(XDG_CONFIG_HOME=str(TMP / "config"), XDG_DATA_HOME=str(TMP / "data"),
                  APPDATA=str(TMP / "config"), LOCALAPPDATA=str(TMP / "data"))
sys.path.insert(0, str(ROOT))

import app as webapp  # noqa: E402

html = webapp.app.test_client().get("/").get_data(as_text=True)
assert 'id="btntheme"' in html, "theme button"
assert html.index('dataset.theme = localStorage.getItem("ncert-theme")') < html.index("<style>"), "theme set before the styles load (no flash)"
for name in ("dark", "paper", "light"):
    assert f':root[data-theme="{name}"]' in html, name
for m in re.finditer(r"@media \(prefers-color-scheme: dark\) \{\s*([^{]+)\{", html):
    assert 'data-theme="auto"' in m.group(1), "system-dark rules must apply in Auto only: " + m.group(1)
assert '|| "dark"; } catch (e) { document.documentElement.dataset.theme = "dark"; }' in html, "dark is the default mode"
assert 'THEMES = [["auto", "Auto"], ["light", "Light"], ["dark", "Dark"], ["paper", "Paper"]]' in html
assert '<meta name="theme-color"' in html and "function tintWindow()" in html and html.count("tintWindow();") >= 1, "window title bar follows the theme"
print("OK - colour modes: button, remembered choice, set before paint, system dark only in Auto")
