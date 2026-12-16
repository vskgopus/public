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

# the installed copy is recorded (never looked up by name: the published page is installed as "NCERTNotezo" too)
assert j["name"] == "NCERTNotezo"
url = "http://127.0.0.1:47821/"
exe = "/opt/google/chrome/google-chrome"
local_id, web_id = "jnjdelpakmifahkabbijcabachffjkoe", "lplckepfkbdbcmmjibaaoopchmbdcbic"
if os.name != "nt":
    import json, subprocess, threading, time
    d = TMP / ".local/share/applications"
    d.mkdir(parents=True)

    def desktop(app_id, name="NCERTNotezo"):   # the shape of a real Chrome-made file
        f = d / f"chrome-{app_id}-Default.desktop"
        f.write_text("[Desktop Entry]\nVersion=1.0\nTerminal=false\nType=Application\n"
                     f"Name={name}\nExec=/opt/google/chrome/google-chrome --profile-directory=Default --app-id={app_id}\n"
                     f"Icon=/x/{app_id}.png\nStartupWMClass=chrome-{app_id}-Default\n")
        return f

    assert launcher.installed_app_args(exe) is None, "nothing recorded -> normal app window"
    desktop("fmpnliohjhemenmnlpbfagaolkdacoja", "Claude")
    web = desktop(web_id)
    assert launcher.installed_app_args(exe) is None, "an installed app is not used unless recorded"
    assert launcher._shortcut_files() == [web], "only NCERTNotezo shortcuts are considered"

    # --install: a shortcut that appears while it watches is recorded (the published page's, installed earlier, is not)
    t = threading.Thread(target=launcher.watch_for_install, kwargs=dict(timeout=20, interval=0.1))
    t.start(); time.sleep(0.5)
    desktop(local_id)
    t.join(25)
    assert not t.is_alive()
    assert sorted(launcher.installed_app_args(exe)) == sorted(["--profile-directory=Default", f"--app-id={local_id}"])

    # --use-app-id for an app installed before: saves its id, with the profile read from its shortcut
    launcher.APP_RECORD.unlink()
    saved = subprocess.run([sys.executable, str(ROOT / "launcher.py"), "--use-app-id", web_id], capture_output=True, text=True,
                           env=dict(os.environ, NCERT_NO_BROWSER="1"))
    assert saved.returncode == 0 and "Saved." in saved.stdout, saved
    assert sorted(launcher.installed_app_args(exe)) == sorted(["--profile-directory=Default", f"--app-id={web_id}"])
    bad = subprocess.run([sys.executable, str(ROOT / "launcher.py"), "--use-app-id", "nope"], capture_output=True, text=True)
    assert bad.returncode == 2
    assert launcher.installed_app_args("/usr/bin/microsoft-edge") is None, "Edge is not used on Linux"
    desktop_file = d / f"chrome-{web_id}-Default.desktop"

    cmds = []
    launcher.subprocess.Popen = lambda args, **kw: cmds.append(args)
    launcher.shutil.which = lambda n: "/usr/bin/google-chrome" if n == "google-chrome" else None
    launcher.open_window(url)
    assert cmds[0][0] == "/usr/bin/google-chrome" and f"--app-id={web_id}" in cmds[0], cmds
    desktop_file.unlink()   # uninstalled: the record is ignored
    launcher.open_window(url)
    assert cmds[1][1] == f"--app={url}", cmds
print("OK - the installed app is recorded (--install watch or --use-app-id) and opened with --app-id; else a plain window")
if os.name != "nt":
    sys.argv.append("--install")
    launcher.open_window(url)
    assert cmds[-1] == ["/usr/bin/google-chrome", url], cmds
    sys.argv.pop()
print("OK - --install opens an ordinary browser window (where Chrome offers Install)")
