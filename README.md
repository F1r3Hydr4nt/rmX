# rmX — X Account Archiver & Activity Deleter

A Chromium/Brave browser extension with two modes:

- **Screenshot Archive** — scrolls through an X (Twitter) account's With Replies timeline and saves a screenshot at each step, silently, with no download prompts
- **Delete Activity** — automatically deletes all posts and undoes all reposts on an account, working through the feed top-down with automatic page reloads to keep X's feed fresh

---

## Requirements

- **Brave** or any Chromium-based browser
- **Python 3.8+** ([python.org](https://www.python.org/downloads/))
- **PyInstaller** (used once to build the native host binary)

---

## Installation

### 1. Load the extension

1. Open `brave://extensions` (or `chrome://extensions`)
2. Enable **Developer mode** (toggle, top-right)
3. Click **Load unpacked** → select this folder (`rmX/`)
4. Copy the **Extension ID** shown under the extension name
   - Looks like: `ngipikppipijjehaemmbeimdfnfkbdpd`

### 2. Build the native host

Open a terminal in the `host/` folder and run:

```
pip install pyinstaller
pyinstaller --onefile --name rmx_host --console rmx_host.py
```

This creates `host/dist/rmx_host.exe`.

### 3. Register the native host

Still in the `host/` folder, run:

```
install.bat <YOUR_EXTENSION_ID>
```

Example:
```
install.bat ngipikppipijjehaemmbeimdfnfkbdpd
```

This writes the native messaging manifest and registers it in the Windows registry for both Brave and Chrome.

### 4. Reload the extension

Go back to `brave://extensions` and click the **↺ reload** icon on rmX.

The popup should now show a **green dot** next to "Host: connected".

---

## Usage

### Screenshot Archive

1. Log into X and navigate to a profile page (e.g. `x.com/username`)
2. Click the **rmX** extension icon
3. Click **Screenshot Archive**
4. An overlay panel appears in the bottom-right of the tab
5. Click **Start Archive** in the overlay
6. The extension scrolls down the With Replies timeline, saving a PNG at each step
7. Screenshots are saved to `Downloads/<username>/` — no save dialogs

### Delete Activity

1. Log into X and navigate to your own profile page
2. Click the **rmX** extension icon
3. Click **Delete Activity** (red button)
4. An overlay panel appears in the tab
5. Click **Start Deleting** in the overlay
6. The extension works top-down through the With Replies feed:
   - **Reposts** → clicks Undo Repost and confirms
   - **Your posts** → clicks `…` → Delete → confirms
   - **Others' posts** (reply context) → skipped automatically
7. Every 4 deletions the page reloads automatically to keep X's feed in sync — progress is saved and the session resumes without any action needed
8. Click **Stop** at any time to pause

---

## How it works

```
content.js              — in-page overlay UI, archive scroll loop, delete loop
background.js           — captures screenshots, relays to native host,
                          auto-reinjection after reload during delete sessions
host/rmx_host.py        — Python native messaging host source
host/dist/rmx_host.exe  — compiled host binary (built by PyInstaller)
```

**Screenshot Archive**: captures each viewport via `chrome.tabs.captureVisibleTab`, sends the base64 PNG to the Python host over Chrome's native messaging protocol (stdin/stdout), Python writes it directly to disk — no `chrome.downloads` API, no save dialogs.

**Delete Activity**: pure DOM automation in the content script — no native host involved. Identifies tweets by their `/status/<id>` URL so skipped context tweets are remembered correctly across X's virtual DOM recycling. Auto-reloads every 4 deletions; `background.js` detects the reload and reinjjects the script to resume automatically.

---

## Troubleshooting

**Popup shows "Host: not installed"**
- Make sure you ran `install.bat <EXT_ID>` with the correct extension ID
- Make sure `host/dist/rmx_host.exe` exists (run the PyInstaller step)
- Reload the extension after running install

**Popup shows "Host: error: timeout"**
- The exe may have been blocked by antivirus — check Windows Defender and add an exclusion for `host/dist/rmx_host.exe`
- Try running `host/dist/rmx_host.exe` directly in a terminal to verify it launches

**Delete Activity stops early**
- Make sure you are on your own profile page (not someone else's)
- If X rate-limits you, wait a few minutes and click Start Deleting again — it will resume from where it left off

**Target shows `@home` or other non-username**
- Navigate to an actual X profile page first (e.g. `x.com/yourusername`), then open the popup

**Re-installing after the extension ID changes**
- If the extension ID changes (e.g. after reloading unpacked), re-run `install.bat <NEW_ID>`
