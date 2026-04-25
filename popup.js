const startBtn    = document.getElementById('startBtn');
const deleteBtn   = document.getElementById('deleteBtn');
const statusEl    = document.getElementById('status');
const targetRow   = document.getElementById('targetRow');
const hostDot     = document.getElementById('hostDot');
const hostLabel   = document.getElementById('hostLabel');
const installNote = document.getElementById('installNote');
const folderInput = document.getElementById('folderInput');

const DEFAULT_FOLDER = 'C:/Users/honoh/Downloads';

function normalizeFolder(s) {
  return (s || '').trim().replace(/\\/g, '/').replace(/\/+$/, '');
}

function setStatus(text) { statusEl.textContent = text; }

const RESERVED = new Set(['home','explore','notifications','messages','search','settings','i','compose']);

function getUsername(url) {
  try {
    const u = new URL(url);
    if (!u.hostname.includes('x.com') && !u.hostname.includes('twitter.com')) return null;
    const m = u.pathname.match(/^\/([A-Za-z0-9_]{1,50})/);
    if (!m) return null;
    if (RESERVED.has(m[1].toLowerCase())) return null;
    return m[1];
  } catch { return null; }
}

async function getCurrentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function injectOverlay(tabId) {
  await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const el = document.getElementById('__rmx-overlay');
      if (el) el.remove();
      window.__rmxInjected = false;
      window.__rmxRunning = false;
    }
  });
  await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
}

function sendMsg(msg) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(msg, (resp) => {
      if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
      else resolve(resp);
    });
  });
}

(async () => {
  const tab = await getCurrentTab();
  const isX = tab?.url && (tab.url.includes('x.com') || tab.url.includes('twitter.com'));
  const username = getUsername(tab?.url || '');

  const { rmxDownloadsBase } = await chrome.storage.local.get('rmxDownloadsBase');
  folderInput.value = rmxDownloadsBase || DEFAULT_FOLDER;
  folderInput.addEventListener('change', async () => {
    const v = normalizeFolder(folderInput.value);
    folderInput.value = v;
    await chrome.storage.local.set({ rmxDownloadsBase: v || DEFAULT_FOLDER });
  });

  if (!tab || !isX) {
    targetRow.textContent = 'Navigate to x.com first';
    startBtn.disabled = true;
  } else {
    targetRow.textContent = username
      ? `Target: @${username}/with_replies`
      : 'Navigate to x.com/<username>';
  }

  // Check native host (with timeout so popup never hangs on "checking…")
  let hostOk = false;
  try {
    const r = await Promise.race([
      sendMsg({ type: 'ping' }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 6000))
    ]);
    hostOk = r?.ok === true;
  } catch (e) {
    hostLabel.textContent = `error: ${e.message}`;
  }

  if (hostOk) {
    hostDot.className = 'host-status host-ok';
    hostLabel.textContent = 'connected';
    if (isX && username) {
      startBtn.disabled = false;
      deleteBtn.disabled = false;
    }
  } else {
    hostDot.className = 'host-status host-fail';
    hostLabel.textContent = 'not installed';
    installNote.style.display = 'block';
    installNote.innerHTML = `
      Run once to install:<br>
      <code>host\\install.bat &lt;EXT_ID&gt;</code><br><br>
      Find EXT_ID at <b>brave://extensions</b><br>
      (enable Developer mode first)
    `;
    startBtn.disabled = true;
  }

  async function launchMode(mode) {
    if (!tab || !username) return;
    const folder = normalizeFolder(folderInput.value) || DEFAULT_FOLDER;
    folderInput.value = folder;
    await chrome.storage.local.set({ rmxDownloadsBase: folder });
    setStatus(`Injecting (${mode} mode)…`);
    try {
      const targetUrl = `https://x.com/${username}/with_replies`;
      if (!tab.url.includes(`/${username}/with_replies`)) {
        await chrome.tabs.update(tab.id, { url: targetUrl });
        setStatus('Navigating… overlay will appear in the tab.');
        await new Promise(resolve => {
          chrome.tabs.onUpdated.addListener(function listener(tabId, info) {
            if (tabId === tab.id && info.status === 'complete') {
              chrome.tabs.onUpdated.removeListener(listener);
              resolve();
            }
          });
        });
        await new Promise(r => setTimeout(r, 1500));
      }
      await chrome.storage.local.set({ rmxMode: mode });
      await injectOverlay(tab.id);
      setStatus('Overlay injected — see the page.');
    } catch (e) {
      setStatus(`Error: ${e.message}`);
    }
  }

  startBtn.addEventListener('click', () => launchMode('archive'));
  deleteBtn.addEventListener('click', () => launchMode('delete'));
})();
