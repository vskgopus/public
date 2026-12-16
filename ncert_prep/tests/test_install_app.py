"""Installable app (own title bar): manifest, icons, worker, page hooks, fixed port, app id, --app-id launch.
No network, no AI, no browser.   Run:  python tests/test_install_app.py
"""
import os
import re
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TMP = Path(tempfile.mkdtemp(prefix="ncert-pwa-"))
os.environ.update(XDG_CONFIG_HOME=str(TMP / "config"), XDG_DATA_HOME=str(TMP / "data"), HOME=str(TMP),
                  APPDATA=str(TMP / "config"), LOCALAPPDATA=str(TMP / "data"))
sys.path.insert(0, str(ROOT))

import app as webapp  # noqa: E402
import launcher  # noqa: E402

c = webapp.app.test_client()
m = c.get("/manifest.webmanifest")
assert m.status_code == 200 and m.mimetype == "application/manifest+json"
j = m.get_json()
assert j["display"] == "standalone" and j["display_override"][0] == "window-controls-overlay"
assert j["start_url"] == "/" and j["id"] == "/" and j["scope"] == "/"
sizes = {i["sizes"] for i in j["icons"]}
assert sizes == {"192x192", "512x512"}, sizes
for size in (192, 512):
    r = c.get(f"/icon-{size}.png")
    assert r.status_code == 200 and r.data[:8] == b"\x89PNG\r\n\x1a\n"
assert c.get("/icon-100.png").status_code == 404
sw = c.get("/sw.js")
assert sw.status_code == 200 and "javascript" in sw.mimetype and b"fetch" in sw.data
html = c.get("/").get_data(as_text=True)
assert '<link rel="manifest" href="/manifest.webmanifest">' in html
assert "display-mode: window-controls-overlay" in html and "titlebar-area-width" in html
assert "app-region: drag" in html and "app-region: no-drag" in html
assert 'id="btninstall"' in html and "beforeinstallprompt" in html and 'register("/sw.js")' in html
assert not c.get("/manifest.webmanifest", headers={"Host": "evil.example"}).status_code == 200, "host guard"
assert "Waiting for Chrome" in html and "Install cancelled" in html, "the Install button reports what happened"
print("OK - manifest, icons, worker and page hooks for the installed app")

# fixed port when free, else some other free port
assert launcher.PREFERRED_PORT == 47821
p = launcher.pick_port()
assert p == launcher.PREFERRED_PORT or p > 0
import socket
with socket.socket() as s:
    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    s.bind(("127.0.0.1", launcher.PREFERRED_PORT))
    s.listen()
    assert launcher.pick_port() != launcher.PREFERRED_PORT, "busy port -> another one"
if os.name == "posix":   # a copy just closed leaves TIME_WAIT behind: the port still counts as free
    srv = socket.socket()
    srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    srv.bind(("127.0.0.1", launcher.PREFERRED_PORT))
    srv.listen()
    cli = socket.create_connection(("127.0.0.1", launcher.PREFERRED_PORT))
    conn, _ = srv.accept()
    conn.close(); cli.close(); srv.close()   # the side that closes first keeps the TIME_WAIT
    assert launcher.pick_port() == launcher.PREFERRED_PORT, "TIME_WAIT must not hide the fixed port"
print("OK - launcher uses the fixed port when free")

# the installed copy is found by its name (Chrome's .desktop file), never by a computed id
assert j["name"] == launcher.INSTALLED_NAME == "NCERTNotezo Desktop", "manifest name is what the launcher looks for"
url = "http://127.0.0.1:47821/"
exe = "/opt/google/chrome/google-chrome"
real_id, web_id = "jnjdelpakmifahkabbijcabachffjkoe", "lplckepfkbdbcmmjibaaoopchmbdcbic"
if os.name != "nt":
    d = TMP / ".local/share/applications"
    d.mkdir(parents=True)
    assert launcher.installed_app_args(exe) is None, "not installed -> normal app window"

    def desktop(app_id, name):   # the shape of a real Chrome-made file
        (d / f"chrome-{app_id}-Default.desktop").write_text(
            "[Desktop Entry]\nVersion=1.0\nTerminal=false\nType=Application\n"
            f"Name={name}\nExec=/opt/google/chrome/google-chrome --profile-directory=Default --app-id={app_id}\n"
            f"Icon=/x/{app_id}.png\nStartupWMClass=chrome-{app_id}-Default\n")

    desktop(web_id, "NCERTNotezo")   # the published page, installed: must not be taken for the local app
    desktop("fmpnliohjhemenmnlpbfagaolkdacoja", "Claude")
    assert launcher.installed_app_args(exe) is None, "other apps with similar names are ignored"
    desktop(real_id, "NCERTNotezo Desktop")
    assert launcher.installed_app_args(exe) == ["--profile-directory=Default", f"--app-id={real_id}"]
    assert launcher.installed_app_args("/usr/bin/microsoft-edge") is None, "Edge is not looked up on Linux"
    cmds = []
    launcher.subprocess.Popen = lambda args, **kw: cmds.append(args)
    launcher.shutil.which = lambda n: "/usr/bin/google-chrome" if n == "google-chrome" else None
    launcher.open_window(url)
    assert cmds[0] == ["/usr/bin/google-chrome", "--profile-directory=Default", f"--app-id={real_id}"], cmds
    (d / f"chrome-{real_id}-Default.desktop").unlink()
    launcher.open_window(url)
    assert cmds[1][1] == f"--app={url}", cmds
print("OK - the installed copy is found by name and opens with --app-id, else a plain app window")
if os.name != "nt":
    sys.argv.append("--install")
    launcher.open_window(url)
    assert cmds[-1] == ["/usr/bin/google-chrome", url], cmds
    sys.argv.pop()
print("OK - --install opens an ordinary browser window (where Chrome offers Install)")
