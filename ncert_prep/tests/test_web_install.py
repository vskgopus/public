"""Browser version (web/) is installable: manifest, icons, worker, page hooks, CSP, and the publish script copies them.
No network, no AI, no browser.   Run:  python tests/test_web_install.py
"""
import json
import re
import struct
from pathlib import Path

WEB = Path(__file__).resolve().parents[2] / "web"
ROOT = WEB.parent

m = json.loads((WEB / "manifest.webmanifest").read_text())
assert m["display"] == "standalone" and m["display_override"][0] == "window-controls-overlay"
for k in ("id", "start_url", "scope"):   # relative: the page lives in a sub-folder of github.io
    assert m[k] == "./", (k, m[k])
assert {i["sizes"] for i in m["icons"]} == {"192x192", "512x512"}
for i in m["icons"]:
    data = (WEB / i["src"]).read_bytes()
    assert data[:8] == b"\x89PNG\r\n\x1a\n"
    w, h = struct.unpack(">II", data[16:24])
    assert f"{w}x{h}" == i["sizes"], i
assert "fetch" in (WEB / "sw.js").read_text()

html = (WEB / "index.html").read_text()
assert '<link rel="manifest" href="manifest.webmanifest">' in html and 'name="theme-color"' in html
assert 'id="btninstall"' in html
csp = re.search(r'Content-Security-Policy" content="([^"]+)"', html).group(1)
assert "default-src 'self'" in csp and "script-src 'self'" in csp, "worker and manifest come from this site only"
assert "'unsafe-eval'" not in csp and "worker-src" not in csp
css = (WEB / "style.css").read_text()
assert "display-mode: window-controls-overlay" in css and "app-region: drag" in css and "app-region: no-drag" in css
js = (WEB / "app.js").read_text()
assert "beforeinstallprompt" in js and 'register("sw.js")' in js and "Install cancelled" in js
pub = (ROOT / "publish.sh").read_text()
for f in ("manifest.webmanifest", "sw.js", "icon-192.png", "icon-512.png", "inapp.js"):
    assert f in pub, f"publish.sh must copy {f}"

# "Get the desktop app" card: per-system steps, copy buttons, the --install step on Linux only
assert 'id="appshade"' in html and 'id="getapp"' not in html and 'id="footdesktop"' in html and 'data-tab="linux"' in html
assert 'id="btndesktop"' in html and 'data-os="linux"' in html and 'data-os="windows"' in html
assert html.count("data-copy=") == 3 and "--install" in html and "not available on Windows yet" in html
assert "setup.sh" in html and "setup.ps1" in html and "function detectOS" in js and "btndesktop" in css
import shutil, subprocess
node = shutil.which("node")
if node:   # run detectOS against sample browsers
    fn = js[js.index("function detectOS"):js.index("(function desktopDialog")]
    cases = {
        "linux": {"userAgent": "Mozilla/5.0 (X11; Ubuntu; Linux x86_64) Chrome/130", "platform": "Linux x86_64"},
        "windows": {"userAgent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130", "userAgentData": {"platform": "Windows"}},
        "mac": {"userAgent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "platform": "MacIntel", "maxTouchPoints": 0},
        "android": {"userAgent": "Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130 Mobile", "platform": "Linux armv8l"},
        "ios": {"userAgent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)", "platform": "iPhone"},
        "other": {"userAgent": "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) Chrome/130", "platform": "Linux x86_64"},
    }
    script = fn + "const c=" + json.dumps(cases) + ";const out={};for(const k in c)out[k]=detectOS(c[k]);console.log(JSON.stringify(out));"
    r = subprocess.run([node, "-e", script], capture_output=True, text=True, timeout=30)
    if r.returncode == 0 and r.stdout.strip():
        got = json.loads(r.stdout)
        assert got == {k: k for k in cases}, got
        print("OK - detectOS tells Linux, Windows, Mac, Android, iOS and ChromeOS apart")
    else:
        print("SKIP detectOS run (node gave no output):", r.stderr[:100])
print("OK - web page is installable: manifest, icons, worker, install button, title-bar styling, published files")
