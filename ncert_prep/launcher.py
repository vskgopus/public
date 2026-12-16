"""Start NCERTNotezo as a desktop app.

Starts the local server on this computer only (127.0.0.1) and opens it in an app-style
browser window (Chrome / Chromium / Edge in --app mode, or the default browser).
If the same version is already running, it just opens another window. If an older
version is still running (for example after an update), it stops that copy first, unless
it is busy preparing a PDF, so the new version starts.
"""
from __future__ import annotations

import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
os.chdir(HERE)

import settings  # noqa: E402

STATE = settings.data_dir() / "running.json"


# App window: short enough for a laptop screen, and at least 1000 px wide so the page keeps its two-column layout.
WINDOW_SIZE = "1040,700"

# The page can be installed as an app (own title bar) only if its address stays the same, so use one fixed port
# when it is free (a copy that cannot get it falls back to a free port and opens as a normal app window).
PREFERRED_PORT = 47821


def pick_port() -> int:
    with socket.socket() as s:
        if os.name == "posix":   # like the real server: connections left from a copy just closed must not count
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            s.bind(("127.0.0.1", PREFERRED_PORT))
            return PREFERRED_PORT
        except OSError:
            return free_port()


def app_id_for(url: str) -> str:
    """Chrome/Edge's id for the installed copy of the page at this address (manifest id "/"): the first 16 bytes of
    the SHA-256 of "http://127.0.0.1:PORT/", each nibble written as a letter a-p. Worked out from Chromium's
    rules, not yet checked against a real install: compare with the app's id in chrome://apps."""
    import hashlib
    digest = hashlib.sha256(url.encode()).digest()[:16]
    return "".join(chr(ord("a") + (b >> 4)) + chr(ord("a") + (b & 15)) for b in digest)


def installed_app_id(url: str, exe: str) -> str | None:
    """The app id if the page is installed as an app for this browser (so `--app-id=` opens it without a title bar)."""
    app_id = app_id_for(url)
    name = os.path.basename(exe).lower()
    edge = "edge" in name
    if os.name == "nt":
        base = Path(os.environ.get("LOCALAPPDATA", ""),
                    r"Microsoft\Edge\User Data" if edge else r"Google\Chrome\User Data")
        found = (base / "Default" / "Web Applications" / "Manifest Resources" / app_id).is_dir()
    else:
        found = (not edge) and (Path.home() / ".local/share/applications" / f"chrome-{app_id}-Default.desktop").is_file()
    if not found and os.name == "posix" and not edge:
        # An installed NCERTNotezo under another id means the id worked out above is wrong: say so, don't guess.
        for f in (Path.home() / ".local/share/applications").glob("chrome-*-Default.desktop"):
            try:
                if "Name=NCERTNotezo" in f.read_text().splitlines():
                    print(f"Note: an installed NCERTNotezo ({f.name}) does not match the expected app id {app_id}; "
                          "opening the plain app window. Please report this.", flush=True)
            except OSError:
                pass
    return app_id if found else None


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def running_instance() -> dict | None:
    """The copy recorded in running.json, if it still answers: url, version, busy, token, pid."""
    try:
        state = json.loads(STATE.read_text())
        url = state["url"]
        with urllib.request.urlopen(url + "api/status", timeout=2) as r:
            if r.status != 200:
                return None
            status = json.loads(r.read() or b"{}")
    except (OSError, ValueError, KeyError):
        return None
    return {"url": url, "version": status.get("version"), "busy": bool(status.get("busy")),
            "token": state.get("token"), "pid": state.get("pid")}


def _answers(url: str) -> bool:
    try:
        with urllib.request.urlopen(url + "api/status", timeout=1):
            return True
    except OSError:
        return False


def _is_our_launcher(pid: int) -> bool:
    """Guard before ending a process by number: it must be this app's launcher."""
    try:
        cmd = Path(f"/proc/{pid}/cmdline").read_bytes().replace(b"\0", b" ").decode(errors="replace")
        return "launcher.py" in cmd
    except OSError:
        return os.name == "nt"     # no /proc on Windows; the copy answered at its recorded address


def stop_instance(inst: dict, wait: float = 15) -> bool:
    """Ask an older copy to quit (or end its process if it is too old to be asked)."""
    try:
        if inst.get("token"):
            req = urllib.request.Request(inst["url"] + "api/quit", data=b"{}", method="POST",
                                         headers={"X-App-Token": inst["token"], "Content-Type": "application/json"})
            urllib.request.urlopen(req, timeout=5).read()
        elif inst.get("pid") and _is_our_launcher(int(inst["pid"])):
            os.kill(int(inst["pid"]), signal.SIGTERM)
        else:
            return False
    except OSError:
        pass
    end = time.time() + wait
    while time.time() < end:
        if not _answers(inst["url"]):
            return True
        time.sleep(0.3)
    return False


def browser_env(env: dict | None = None) -> dict:
    """The environment for the browser. A terminal started from a snap-packaged VS Code carries the
    snap's GTK/GLib settings (GSETTINGS_SCHEMA_DIR and others) and Chrome then aborts with
    "Settings schema ... does not contain a key". The snap saves each original value in
    <NAME>_VSCODE_SNAP_ORIG (empty = it was not set); put those back."""
    env = dict(os.environ if env is None else env)
    for key in [k for k in env if k.endswith("_VSCODE_SNAP_ORIG")]:
        name, orig = key[:-len("_VSCODE_SNAP_ORIG")], env.pop(key)
        if orig:
            env[name] = orig
        else:
            env.pop(name, None)
    return env


def open_window(url: str) -> None:
    """Prefer a chromeless app window; fall back to the default browser.
    With --install: an ordinary browser window, where Chrome/Edge offer "Install" (they do not in an --app window)."""
    if os.environ.get("NCERT_NO_BROWSER"):
        return
    if "--install" in sys.argv[1:]:
        print("Install mode: in the browser window press the Install button in the page's header "
              "(or the install icon in the address bar). Next start opens the installed app.", flush=True)
    candidates = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge",
                  "brave-browser"]
    if os.name == "nt":
        pf = [os.environ.get(v, "") for v in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA")]
        candidates = [str(Path(p, rel)) for p in pf if p for rel in (
            r"Microsoft\Edge\Application\msedge.exe", r"Google\Chrome\Application\chrome.exe")] + candidates
    for exe in candidates:
        path = exe if os.path.isfile(exe) else shutil.which(exe)
        if path:
            try:
                app_id = installed_app_id(url, path)
                args = ([path, url] if "--install" in sys.argv[1:] else
                        [path, f"--app-id={app_id}"] if app_id
                        else [path, f"--app={url}", f"--window-size={WINDOW_SIZE}"])
                subprocess.Popen(args, env=browser_env(),
                                 stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                return
            except OSError:
                continue
    opener = shutil.which("xdg-open") if os.name == "posix" else None
    if opener:   # same clean environment for the default browser
        try:
            subprocess.Popen([opener, url], env=browser_env(), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            return
        except OSError:
            pass
    webbrowser.open(url)


def main() -> None:
    inst = running_instance()
    if inst:
        if inst["version"] == settings.code_version():
            open_window(inst["url"])
            return
        if inst["busy"]:
            print("An older copy of NCERTNotezo is still preparing a PDF, so it was left running. "
                  "Start the app again after it finishes (or press Quit app) to use the updated version.",
                  flush=True)
            open_window(inst["url"])
            return
        print("An older copy of NCERTNotezo is running; stopping it to start the updated version …", flush=True)
        if not stop_instance(inst):
            print("Could not stop the older copy; opening it instead. Use Quit app in Settings, then start "
                  "the app again.", flush=True)
            open_window(inst["url"])
            return

    from werkzeug.serving import make_server
    import app as webapp

    port = int(os.environ.get("PORT") or pick_port())
    url = f"http://127.0.0.1:{port}/"
    server = make_server("127.0.0.1", port, webapp.app, threaded=True)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    # The token lets a newer launcher ask this copy to quit; the file is readable only by this user.
    STATE.unlink(missing_ok=True)
    fd = os.open(STATE, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as f:
        json.dump({"url": url, "pid": os.getpid(), "token": webapp.TOKEN, "version": webapp.VERSION}, f)
    if hasattr(signal, "SIGTERM"):   # ending this process (e.g. by a newer launcher) shuts down cleanly
        signal.signal(signal.SIGTERM, lambda *_: webapp.shutdown_event.set())
    print(f"NCERTNotezo is running at {url}  (close with the Quit button or Ctrl+C)")
    for line in webapp.describe_ai():
        print(line, flush=True)
    print("Each job prints here what the AI writes and what the app does itself.", flush=True)
    if not os.environ.get("NCERT_NO_BROWSER"):
        open_window(url)
    try:
        while not webapp.shutdown_event.wait(1):
            pass
    except KeyboardInterrupt:
        pass
    finally:
        server.shutdown()
        try:
            if json.loads(STATE.read_text()).get("pid") == os.getpid():   # a newer copy may own it now
                STATE.unlink()
        except (OSError, ValueError):
            pass


if __name__ == "__main__":
    main()
