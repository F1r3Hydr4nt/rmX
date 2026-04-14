// Injected into x.com tab by popup.js
(async () => {
  if (window.__rmxInjected) return;
  window.__rmxInjected = true;

  // ── Overlay UI ────────────────────────────────────────────────────────────

  const overlay = document.createElement('div');
  overlay.id = '__rmx-overlay';
  overlay.style.cssText = `
    position: fixed; bottom: 24px; right: 24px; z-index: 999999;
    background: #0f1117; border: 1px solid #1d9bf0; border-radius: 14px;
    padding: 16px 18px; width: 290px; font-family: system-ui, sans-serif;
    color: #e7e9ea; font-size: 13px; box-shadow: 0 4px 24px rgba(0,0,0,0.7);
  `;
  overlay.innerHTML = `
    <div style="font-weight:700;color:#1d9bf0;margin-bottom:10px;font-size:14px;">rmX — Screenshot Archive</div>
    <div id="__rmx-status" style="color:#71767b;margin-bottom:12px;min-height:40px;word-break:break-word;">
      Checking host connection…
    </div>
    <button id="__rmx-start" style="
      width:100%;padding:9px;background:#1d9bf0;color:#fff;border:none;
      border-radius:9999px;font-size:13px;font-weight:600;cursor:pointer;margin-bottom:6px;
    " disabled>Start Archive</button>
    <button id="__rmx-close" style="
      width:100%;padding:6px;background:transparent;border:1px solid #333;
      color:#71767b;border-radius:9999px;font-size:12px;cursor:pointer;
    ">Dismiss</button>
  `;
  document.body.appendChild(overlay);

  const statusEl = overlay.querySelector('#__rmx-status');
  const startBtn = overlay.querySelector('#__rmx-start');
  const closeBtn = overlay.querySelector('#__rmx-close');

  function setStatus(text, color = '#71767b') {
    statusEl.style.color = color;
    statusEl.textContent = text;
  }

  closeBtn.addEventListener('click', () => {
    overlay.remove();
    window.__rmxInjected = false;
    window.__rmxRunning = false;
  });

  // ── Helpers ───────────────────────────────────────────────────────────────

  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  function pad(n, len = 4) { return String(n).padStart(len, '0'); }

  function sendMsg(msg) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(msg, (resp) => {
        if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
        else if (resp?.ok === false) reject(new Error(resp.error || 'Failed'));
        else resolve(resp);
      });
    });
  }

  // ── Username & navigation ─────────────────────────────────────────────────

  function getUsername() {
    const m = location.pathname.match(/^\/([^/]+)/);
    return m ? m[1] : null;
  }

  const username = getUsername();
  if (!username) {
    setStatus('Could not detect username. Navigate to x.com/<username> first.', '#f4212e');
    return;
  }

  if (location.pathname !== `/${username}/with_replies`) {
    setStatus(`Navigating to @${username}/with_replies…`);
    location.href = `https://x.com/${username}/with_replies`;
    return;
  }

  // ── Check host connection ─────────────────────────────────────────────────

  let hostOk = false;
  try {
    await sendMsg({ type: 'ping' });
    hostOk = true;
  } catch (e) {
    // ignore — will show install instructions
  }

  if (!hostOk) {
    setStatus(
      'Native host not running.\n\nRun: host\\install.bat <EXT_ID>\nthen reload the extension.',
      '#f4212e'
    );
    startBtn.disabled = true;
    return;
  }

  // Get configured downloads base from storage (default to user's Downloads)
  const { rmxDownloadsBase } = await new Promise(r =>
    chrome.storage.local.get('rmxDownloadsBase', r)
  );
  const downloadsBase = rmxDownloadsBase || 'C:/Users/honoh/Downloads';

  setStatus(`Ready — will save to:\n${downloadsBase}/${username}/`, '#71767b');
  startBtn.disabled = false;

  // ── Start button ──────────────────────────────────────────────────────────

  startBtn.addEventListener('click', async () => {
    if (window.__rmxRunning) return;
    window.__rmxRunning = true;
    startBtn.disabled = true;

    setStatus('Waiting for feed to load…');
    await sleep(3000);

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    let index = 0;

    setStatus(`Archiving @${username}…`);

    while (true) {
      const filename = `${username}/${timestamp}_${pad(index)}.png`;

      try {
        await sendMsg({ type: 'captureAndSave', filename, downloadsBase });
      } catch (e) {
        setStatus(`Error: ${e.message}`, '#f4212e');
        break;
      }

      index++;
      setStatus(`Saved ${index} screenshot(s)\nscroll: ${Math.round(window.scrollY)}px`);

      const prevScrollY = window.scrollY;
      window.scrollBy(0, window.innerHeight);
      await sleep(1800);

      if (Math.round(window.scrollY) === Math.round(prevScrollY)) {
        setStatus(`Done! ${index} screenshots saved to:\n${downloadsBase}/${username}/`, '#00ba7c');
        startBtn.textContent = 'Start Again';
        startBtn.disabled = false;
        window.__rmxRunning = false;
        break;
      }
    }
  });
})();
