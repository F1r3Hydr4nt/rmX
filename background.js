const HOST_NAME = 'com.rmx.host';

// Send one message to the native host and get one response back.
// Opens a fresh connection each time — safe for MV3 service workers
// which can be killed and restarted between calls.
function callHost(msg) {
  return new Promise((resolve, reject) => {
    let port;
    try {
      port = chrome.runtime.connectNative(HOST_NAME);
    } catch (e) {
      return reject(e);
    }

    const timer = setTimeout(() => {
      try { port.disconnect(); } catch (_) {}
      reject(new Error('Native host timeout'));
    }, 8000);

    port.onMessage.addListener((resp) => {
      clearTimeout(timer);
      port.disconnect();
      if (resp.ok) resolve(resp);
      else reject(new Error(resp.error || 'Host error'));
    });

    port.onDisconnect.addListener(() => {
      clearTimeout(timer);
      const err = chrome.runtime.lastError?.message || 'Native host disconnected';
      reject(new Error(err));
    });

    port.postMessage(msg);
  });
}

// Auto-reinject content script after page reload during a delete session.
chrome.tabs.onUpdated.addListener(async (tabId, info, tab) => {
  if (info.status !== 'complete') return;
  if (!tab.url || (!tab.url.includes('x.com') && !tab.url.includes('twitter.com'))) return;

  const { rmxDeleteState } = await chrome.storage.local.get('rmxDeleteState');
  if (!rmxDeleteState?.active) return;

  // Small delay to let the page settle before injecting.
  await new Promise(r => setTimeout(r, 2000));
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: () => { window.__rmxInjected = false; window.__rmxRunning = false; }
    });
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
  } catch (e) { /* tab may have navigated away */ }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'ping') {
    callHost({ cmd: 'ping' })
      .then(() => sendResponse({ ok: true }))
      .catch((e) => sendResponse({ ok: false, error: e.message }));
    return true;
  }

  if (msg.type === 'captureAndSave') {
    const { filename, downloadsBase } = msg;
    chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: 'png' }, async (dataUrl) => {
      if (chrome.runtime.lastError) {
        sendResponse({ ok: false, error: chrome.runtime.lastError.message });
        return;
      }
      const b64 = dataUrl.split(',')[1];
      const fullPath = `${downloadsBase}/${filename}`.replace(/\//g, '\\');
      try {
        await callHost({ cmd: 'write', path: fullPath, data: b64 });
        sendResponse({ ok: true });
      } catch (e) {
        sendResponse({ ok: false, error: e.message });
      }
    });
    return true;
  }
});
