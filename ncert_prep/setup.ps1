# NCERTNotezo - download (or update) and install on Windows 10/11 with one command. No GitHub login needed.
# Run again any time to update; your settings and PDFs are kept (they live outside the app folder).
#
#   irm https://raw.githubusercontent.com/vskgopus/public/ncert-prep/ncert_prep/setup.ps1 | iex
#
# Not yet run on a real Windows PC by Claude (written from install.ps1 and setup.sh); tell the owner if it fails.
$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Branch = if ($env:NCERT_BRANCH) { $env:NCERT_BRANCH } else { "ncert-prep" }
$Dir = if ($env:NCERT_DIR) { $env:NCERT_DIR } else { Join-Path $env:LOCALAPPDATA "ncert-app" }
$Zip = "https://github.com/vskgopus/public/archive/refs/heads/$Branch.zip"

$Tmp = Join-Path ([IO.Path]::GetTempPath()) ("ncert-" + [Guid]::NewGuid().ToString("N").Substring(0, 8))
New-Item -ItemType Directory -Path $Tmp | Out-Null
try {
    Write-Host "`n==> Downloading NCERTNotezo ($Branch) ..." -ForegroundColor Cyan
    $file = Join-Path $Tmp "app.zip"
    Invoke-WebRequest -Uri $Zip -OutFile $file -UseBasicParsing
    Expand-Archive -Path $file -DestinationPath $Tmp -Force
    $src = Get-ChildItem -Path $Tmp -Directory | Select-Object -First 1      # public-<branch>\
    if (-not (Test-Path (Join-Path $src.FullName "ncert_prep\install.ps1"))) { throw "The download has no ncert_prep\install.ps1." }

    Write-Host "==> Copying to $Dir ..." -ForegroundColor Cyan
    New-Item -ItemType Directory -Force -Path $Dir | Out-Null
    # Copy over the old files; the .venv created by the installer is not in the zip, so it stays.
    Copy-Item -Path (Join-Path $src.FullName "*") -Destination $Dir -Recurse -Force
} finally {
    Remove-Item -Recurse -Force $Tmp -ErrorAction SilentlyContinue
}

Set-Location (Join-Path $Dir "ncert_prep")
& powershell -NoProfile -ExecutionPolicy Bypass -File ".\install.ps1"
