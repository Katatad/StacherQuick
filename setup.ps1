# StacherQuick (Firefox) setup: points Firefox at the helper and makes sure yt-dlp + ffmpeg exist.
# Run with setup.bat (no admin needed; everything goes in your user account).
# -Yes: never prompt (downloads yt-dlp/ffmpeg/deno if missing). For scripts and AI agents.
param([switch]$Yes)
$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$hostDir = Join-Path $root "host"
$tools = Join-Path $root "tools"
$stacher = Join-Path $env:USERPROFILE ".stacher"
$hostName = "com.stacherquick.host"
$addonId = "{5f3c1e2a-9b7d-4a6e-8c0f-2d1b3a4c5e6f}"   # must match browser_specific_settings.gecko.id in extension\manifest.json

function Say($t, $c = "Gray") { Write-Host $t -ForegroundColor $c }
Say "`nStacherQuick setup (Firefox)`n" Cyan

# 1. Python (needs tkinter for the folder picker)
$py = $null
$probe = 'import sys, tkinter; print(sys.executable)'
foreach ($cand in @(@("py", "-3"), @("python"), @("python3"))) {
    try {
        $exe = $cand[0]; $rest = @($cand | Select-Object -Skip 1)
        $out = & $exe @rest -c $probe 2>$null
        if ($LASTEXITCODE -eq 0 -and $out -and (Test-Path $out.Trim())) { $py = $out.Trim(); break }
    } catch {}
}
if (-not $py) {
    Say "Python 3 wasn't found." Red
    Say "Install it from https://www.python.org/downloads/ (keep 'tcl/tk' ticked), then run setup.bat again."
    exit 1
}
Say "Python: $py" Green
$hostBat = Join-Path $hostDir "host.bat"
Set-Content -Path $hostBat -Encoding ASCII -Value "@echo off`r`n`"$py`" -u `"%~dp0host.py`" %*"

# 2. Write the Firefox native messaging manifest (absolute path to host.bat) and register it.
#    Firefox on Windows looks in HKCU\Software\Mozilla\NativeMessagingHosts\<name>.
$json = Join-Path $hostDir "$hostName.json"
$manifest = [ordered]@{
    name               = $hostName
    description        = "StacherQuick - runs Stacher7's yt-dlp"
    path               = $hostBat
    type               = "stdio"
    allowed_extensions = @($addonId)
}
$jsonText = $manifest | ConvertTo-Json -Depth 4
[System.IO.File]::WriteAllText($json, $jsonText, (New-Object System.Text.UTF8Encoding($false)))
$reg = "HKCU:\Software\Mozilla\NativeMessagingHosts\$hostName"
New-Item -Path $reg -Force | Out-Null
Set-ItemProperty -Path $reg -Name "(default)" -Value $json
Say "Helper registered for Firefox (and other Firefox-based browsers)." Green

# 3. yt-dlp / ffmpeg / deno
function Have($name) {
    (Test-Path (Join-Path $stacher "$name.exe")) -or (Test-Path (Join-Path $tools "$name.exe")) -or (Get-Command $name -ErrorAction SilentlyContinue)
}
if (Test-Path (Join-Path $stacher "yt-dlp.exe")) {
    Say "Stacher7 found: using its yt-dlp and ffmpeg." Green
} elseif ((Have "yt-dlp") -and (Have "ffmpeg")) {
    Say "yt-dlp and ffmpeg found." Green
} else {
    Say "Stacher7 isn't installed and yt-dlp/ffmpeg weren't found."
    $a = if ($Yes) { "y" } else { Read-Host "Download yt-dlp, ffmpeg and deno into $tools now? (about 150 MB) [Y/n]" }
    if ($a -notmatch '^[nN]') {
        New-Item -ItemType Directory -Force $tools | Out-Null
        $tmp = Join-Path $env:TEMP "stacherquick-setup"
        New-Item -ItemType Directory -Force $tmp | Out-Null
        $ProgressPreference = "SilentlyContinue"
        if (-not (Have "yt-dlp")) {
            Say "Downloading yt-dlp..."
            Invoke-WebRequest "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe" -OutFile (Join-Path $tools "yt-dlp.exe")
        }
        if (-not (Have "ffmpeg")) {
            Say "Downloading ffmpeg..."
            $z = Join-Path $tmp "ffmpeg.zip"
            Invoke-WebRequest "https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip" -OutFile $z
            Expand-Archive $z -DestinationPath (Join-Path $tmp "ff") -Force
            Get-ChildItem (Join-Path $tmp "ff") -Recurse -Include ffmpeg.exe, ffprobe.exe | Copy-Item -Destination $tools -Force
        }
        if (-not (Have "deno")) {
            Say "Downloading deno (YouTube needs it for some videos)..."
            $z = Join-Path $tmp "deno.zip"
            Invoke-WebRequest "https://github.com/denoland/deno/releases/latest/download/deno-x86_64-pc-windows-msvc.zip" -OutFile $z
            Expand-Archive $z -DestinationPath $tools -Force
        }
        Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
        Say "Tools installed in $tools" Green
    } else {
        Say "Skipped. Install Stacher7, or put yt-dlp.exe and ffmpeg.exe in $tools, then reload the add-on." Yellow
    }
}

Say "`nDone. Now load the add-on in Firefox:" Cyan
Say "  1. Open about:debugging#/runtime/this-firefox"
Say "  2. Click 'Load Temporary Add-on...'"
Say "  3. Pick the file $(Join-Path $root 'extension\manifest.json')"
Say "  4. Click the StacherQuick icon in the toolbar: the dot should be green."
Say "     If a banner asks for YouTube access, click Allow, then reload any open YouTube tabs.`n"
Say "Note: Firefox removes temporary add-ons when it closes. To keep it permanently, sign it on" DarkGray
Say "addons.mozilla.org (unlisted) or use Firefox Developer Edition / Nightly / ESR with" DarkGray
Say "xpinstall.signatures.required set to false in about:config.`n" DarkGray
