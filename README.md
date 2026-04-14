# rmX — X Account Screenshot Archiver

A Chromium/Brave browser extension that automatically scrolls through an X (Twitter) account's **With Replies** timeline and saves a screenshot at each step — silently, with no download prompts.

Screenshots are saved to `Downloads/<username>/` via a Python native messaging host, bypassing all browser download restrictions.

---

## Requirements

- **Brave** or any Chromium-based browser
- **Python 3.8+** ([python.org](https://www.python.org/downloads/))
- **PyInstaller** (installed automatically in step 3)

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

1. Log into X in your browser
2. Navigate to any X profile page (e.g. `x.com/username`)
3. Click the **rmX** extension icon
4. Click **Screenshot Archive**
5. An overlay panel appears in the bottom-right of the tab
6. Click **Start Archive** in the overlay
7. The extension scrolls to the bottom of the With Replies timeline, saving a PNG at each step
8. Screenshots are saved to `Downloads/<username>/` with no prompts

---

## How it works

```
content.js          — in-page overlay UI, scroll loop
background.js       — captures tab screenshots, relays to native host
host/rmx_host.py    — Python native messaging host, writes PNGs to disk
host/dist/rmx_host.exe — compiled host binary (built by PyInstaller)
```

The browser captures each viewport via `chrome.tabs.captureVisibleTab`, sends the base64 PNG to the Python host over Chrome's native messaging protocol (stdin/stdout), and Python writes it directly to disk — no `chrome.downloads` API involved, no save dialogs.

---

## Troubleshooting

**Popup shows "Host: not installed"**
- Make sure you ran `install.bat <EXT_ID>` with the correct extension ID
- Make sure `host/dist/rmx_host.exe` exists (run the PyInstaller step)
- Reload the extension after running install

**Popup shows "Host: error: timeout"**
- The exe may have been blocked by antivirus — check Windows Defender and add an exclusion for `host/dist/rmx_host.exe`
- Try running `host/dist/rmx_host.exe` directly in a terminal to see if it launches

**Target shows `@home` or other non-username**
- Navigate to an actual X profile page first (e.g. `x.com/elonmusk`), then open the popup

**Re-installing after extension reload**
- If the extension ID changes (e.g. you reloaded unpacked), re-run `install.bat <NEW_ID>`
