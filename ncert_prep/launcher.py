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
import re
import shlex
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.parse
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


# Opening the installed copy (no title bar) needs Chrome's id for it, and Chrome's id cannot be worked out here (tried).
# So it is recorded: `--install` watches for the shortcut Chrome makes when the app is installed and saves its
# arguments; `--use-app-id ID` saves one by hand (for an app installed before). Names are not used: the published page
# is installed as "NCERTNotezo" too.
APP_RECORD = settings.data_dir() / "installed_app.json"


def _shortcut_files(home: Path | None = None) -> list[Path]:
    """The shortcut files Chrome (Linux) or Chrome/Edge (Windows) make for an installed app that are about NCERTNotezo."""
    if os.name == "nt":
        start = Path(os.environ.get("APPDATA", ""), "Microsoft", "Windows", "Start Menu", "Programs")
        return sorted(start.rglob("NCERTNotezo*.lnk")) if start.is_dir() else []
    apps = (home or Path.home()) / ".local/share/applications"
    return sorted(f for f in apps.glob("chrome-*.desktop") if "Name=NCERTNotezo" in _read(f).splitlines())


def _read(f: Path) -> str:
    try:
        return f.read_text()
    except (OSError, UnicodeDecodeError):
        return ""


def _shortcut_args(f: Path) -> list[str] | None:
    """The browser arguments inside a shortcut file: --app-id=... and --profile-directory=..."""
    if f.suffix == ".desktop":
        for line in _read(f).splitlines():
            if line.startswith("Exec="):
                try:
                    args = shlex.split(line[5:])[1:]
                except ValueError:
                    return None
                if any(re.fullmatch(r"--app-id=[a-p]{32}", a) for a in args):
                    return [a for a in args if a.startswith(("--app-id=", "--profile-directory="))]
        return None
    try:
        data = f.read_bytes()   # Windows .lnk: the target's arguments are stored as text
    except OSError:
        return None
    for text in (data.decode("latin-1"), data.decode("utf-16-le", "ignore")):
        m = re.search(r"--app-id=([a-p]{32})", text)
        if m:
            return [m.group(0)]
    return None


def record_app(args: list[str], source: str) -> None:
    APP_RECORD.parent.mkdir(parents=True, exist_ok=True)
    APP_RECORD.write_text(json.dumps({"args": args, "source": source}))


def installed_app_args(exe: str) -> list[str] | None:
    """Arguments that open the recorded installed copy, or None (then a plain app window is used). Only Chrome is
    supported on Linux; a recorded app whose shortcut is gone (uninstalled) is ignored."""
    try:
        rec = json.loads(APP_RECORD.read_text())
        args = [a for a in rec["args"] if isinstance(a, str) and re.fullmatch(r"--(app-id=[a-p]{32}|profile-directory=[\w .-]+)", a)]
        source = Path(rec.get("source", ""))
    except (OSError, ValueError, KeyError, TypeError):
        return None
    if "edge" in os.path.basename(exe).lower() and os.name != "nt":
        return None
    if not any(a.startswith("--app-id=") for a in args) or not source.is_file():
        return None
    return args


def watch_for_install(timeout: float = 900, interval: float = 2.0) -> None:
    """Install mode: wait for a new NCERTNotezo shortcut and record it."""
    seen = set(_shortcut_files())
    end = time.time() + timeout
    while time.time() < end:
        for f in _shortcut_files():
            if f not in seen:
                args = _shortcut_args(f)
                if args:
                    record_app(args, str(f))
                    print("Installed app recognised. From now on this opens it (no browser title bar).", flush=True)
                    return
                seen.add(f)
        time.sleep(interval)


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


def window_args(exe: str, url: str, install_mode: bool = False) -> list[str]:
    """The command that opens the page. The installed app always opens the fixed address (PREFERRED_PORT), so
    it is used only when this copy really listens there; on any other port a plain app window is opened at the
    real address (the installed window would only say 'refused to connect')."""
    if install_mode:
        return [exe, url]
    installed = installed_app_args(exe)
    if installed and urllib.parse.urlsplit(url).port != PREFERRED_PORT:
        print(f"The installed app opens port {PREFERRED_PORT}, but this copy listens on {url} (port "
              f"{PREFERRED_PORT} was busy when it started), so a normal app window is opened instead. Quit the app "
              "and start it again to get the installed window back.", flush=True)
        installed = None
    return [exe, *installed] if installed else [exe, f"--app={url}", f"--window-size={WINDOW_SIZE}"]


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
                args = window_args(path, url, "--install" in sys.argv[1:])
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
    if "--use-app-id" in sys.argv[1:]:   # for an app installed before: bash ncert-prep.sh --use-app-id <32 letters>
        rest = sys.argv[sys.argv.index("--use-app-id") + 1:]
        if not rest or not re.fullmatch(r"[a-p]{32}", rest[0]):
            print("Give the 32-letter app id (a-p), e.g. from the Exec line of ~/.local/share/applications/chrome-<id>-Default.desktop")
            sys.exit(2)
        src = next((f for f in _shortcut_files() if f"--app-id={rest[0]}" in _read(f)), None)
        record_app((_shortcut_args(src) if src else None) or [f"--app-id={rest[0]}"], str(src) if src else "")
        print("Saved." if src else "Saved, but no shortcut for this id was found, so it is ignored until one exists.")
        return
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
    if "--install" in sys.argv[1:]:
        threading.Thread(target=watch_for_install, daemon=True).start()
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
