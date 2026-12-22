# StacherQuick (Firefox)

Unofficial companion for [Stacher7](https://stacher.io): download from YouTube straight from YouTube's own menus. Not made by or affiliated with the Stacher developers.

This is the Firefox port of [WolvePlex463/StacherQuick](https://github.com/WolvePlex463/StacherQuick) (same features and UI, adapted to Firefox's Manifest V3, native messaging and shortcuts).

- **Stash** as MP4 / MP3 / WAV from the ⋮ menu on any video, the top of the player's right-click menu, or the browser right-click menu.
- **Whole playlist**, **clip a section** (trim right in YouTube's player: drag the start/end on the progress bar, preview, stash), **keyboard shortcut** (Alt+Shift+D: last format).
- **Save to a set folder or ask every time**, with a separate folder for audio if you want.
- **Login cookies** (Firefox, Chrome, Brave, Edge, Opera, Vivaldi, Chromium, Whale or a cookies.txt) for age-restricted / members-only videos. Used only when a video needs it. Firefox's own cookies are the most reliable choice in this port.
- Progress, cancel, retry, open file, show in folder, plain-English errors, and a one-click yt-dlp update.

MP4 uses `bv*[vcodec^=avc1]+ba[ext=m4a]/bv*+ba/b` (H.264 + AAC, plays everywhere).

## Requirements

- Windows, and **Firefox 140 or newer** (or a Firefox-based browser such as Zen, Waterfox or LibreWolf).
- [Python 3](https://www.python.org/downloads/) (runs the small helper that starts yt-dlp).
- **Stacher7** installed: StacherQuick uses its yt-dlp and ffmpeg, so they stay updated together.
  No Stacher? Setup can download yt-dlp, ffmpeg and deno for you instead.

## Agent Prompt

For AI agents with computer use:

```text
Install StacherQuick for Firefox on this Windows PC: from this folder run setup.ps1 with -Yes, load the "extension\manifest.json" file as a temporary add-on in Firefox (about:debugging#/runtime/this-firefox -> Load Temporary Add-on, or walk me through it), click the StacherQuick toolbar icon, grant YouTube access if the popup asks, and confirm the StacherQuick icon shows a green dot.
```

## Install

1. Keep this folder somewhere permanent (for example `Documents\StacherQuick-Firefox`).
2. Double-click **setup.bat**. It writes `host\host.bat`, registers the helper with Firefox and checks yt-dlp/ffmpeg.
3. In Firefox open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…** and pick `extension\manifest.json`.
4. Click the StacherQuick toolbar icon. The dot should be green. Set your folder and go.
5. If the popup shows **Allow YouTube access**, click **Allow** (Firefox asks you to confirm), then reload any YouTube tabs that were already open. Without that permission Firefox won't inject the Stash buttons into YouTube.

Moving the folder later? Run setup.bat again (it re-registers the new helper path).

### Keeping it after Firefox restarts

`about:debugging` loads *temporary* add-ons, and Firefox removes them when it closes. To keep StacherQuick permanently you can either:

- use **Firefox Developer Edition, Nightly or ESR**, open `about:config` and set `xpinstall.signatures.required` to `false`, then install the add-on permanently (for example by zipping the contents of `extension\` into an `.xpi` and opening it in Firefox); or
- submit the `extension` folder to [addons.mozilla.org](https://addons.mozilla.org/developers/) as an **unlisted** add-on to have it signed for self-distribution.

After installing permanently, run setup.bat once so the helper is registered for your final extension folder.

## How it works

The extension can't run programs itself, so a tiny Python helper (`host\host.py`) is registered with Firefox as a native messaging host. Setup writes `host\com.stacherquick.host.json` with the absolute path to `host\host.bat` and points Firefox's registry key `HKCU\Software\Mozilla\NativeMessagingHosts\com.stacherquick.host` at it. The extension sends it the link and format, and it runs yt-dlp from `%USERPROFILE%\.stacher` (Stacher's copy), else `tools\`, else your PATH. Nothing is sent anywhere except YouTube and, for the update check, GitHub.

## Uninstall

Run **uninstall.bat**, remove the add-on in Firefox (`about:addons`, or `about:debugging` for a temporary one), delete the folder.

## Notes

- Firefox treats YouTube access as an opt-in permission. If you revoke it from the extensions menu, the popup's **Allow** banner lets you grant it again; reload open YouTube tabs afterwards so the Stash buttons come back.
- The popup's **Change** shortcut link opens Firefox's *Manage Extension Shortcuts* page directly (Firefox 137+). You can also reach it from `about:addons` → gear icon → **Manage Extension Shortcuts**. The manifest requests Alt+Shift+D for "last format"; if that's taken, set another shortcut there.
- Chromium browsers lock and encrypt cookies on Windows, so "use cookies from Chrome/Brave/Edge" often fails while that browser is open. Firefox or a cookies.txt file is reliable.
- Only download what you have the right to download.
