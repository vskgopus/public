"""setup.ps1 (Windows one-line installer): shape checks only, as PowerShell is not available here. Run: python tests/test_windows_setup.py
Not run on a real Windows PC.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ps = (ROOT / "setup.ps1").read_text()
assert "https://github.com/vskgopus/public/archive/refs/heads/$Branch.zip" in ps
assert '"ncert-prep"' in ps and "LOCALAPPDATA" in ps and "ncert_prep\\install.ps1" in ps
assert ps.count("{") == ps.count("}") and ps.count("(") == ps.count(")"), "unbalanced brackets"
assert (ROOT / "install.ps1").exists() and "setup.ps1" in (ROOT / "README.md").read_text()
assert not re.search(r"(sk-[A-Za-z0-9]{10,}|ghp_[A-Za-z0-9]{10,})", ps), "no keys in the script"
print("OK - setup.ps1 downloads the public zip, copies it to %LOCALAPPDATA%\\ncert-app and runs install.ps1 (shape only)")
