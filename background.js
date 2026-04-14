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
