// Injected into x.com tab by popup.js
(async () => {
  if (window.__rmxInjected) return;
  window.__rmxInjected = true;

  // ── Read mode set by popup ────────────────────────────────────────────────
  const { rmxMode } = await new Promise(r => chrome.storage.local.get('rmxMode', r));
  const isDeleteMode = rmxMode === 'delete';

  // ── Overlay UI ────────────────────────────────────────────────────────────

  const accentColor = isDeleteMode ? '#f4212e' : '#1d9bf0';
  const title       = isDeleteMode ? 'rmX — Delete Activity' : 'rmX — Screenshot Archive';
  const startLabel  = isDeleteMode ? 'Start Deleting' : 'Start Archive';

  const overlay = document.createElement('div');
  overlay.id = '__rmx-overlay';
  overlay.style.cssText = `
    position: fixed; bottom: 24px; right: 24px; z-index: 999999;
    background: #0f1117; border: 1px solid ${accentColor}; border-radius: 14px;
    padding: 16px 18px; width: 290px; font-family: system-ui, sans-serif;
    color: #e7e9ea; font-size: 13px; box-shadow: 0 4px 24px rgba(0,0,0,0.7);
  `;
  overlay.innerHTML = `
    <div style="font-weight:700;color:${accentColor};margin-bottom:10px;font-size:14px;">${title}</div>
    <div id="__rmx-status" style="color:#71767b;margin-bottom:12px;min-height:40px;word-break:break-word;">
      Checking host connection…
    </div>
    <button id="__rmx-start" style="
      width:100%;padding:9px;background:${accentColor};color:#fff;border:none;
      border-radius:9999px;font-size:13px;font-weight:600;cursor:pointer;margin-bottom:6px;
    " disabled>${startLabel}</button>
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
    window.__rmxStop = true;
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

  // Wait for an element matching selector to appear in the DOM
  function waitForEl(selector, timeoutMs = 3000) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(selector);
      if (existing) return resolve(existing);
      const timer = setTimeout(() => { obs.disconnect(); reject(new Error(`Timeout waiting for ${selector}`)); }, timeoutMs);
      const obs = new MutationObserver(() => {
        const el = document.querySelector(selector);
        if (el) { clearTimeout(timer); obs.disconnect(); resolve(el); }
      });
      obs.observe(document.body, { childList: true, subtree: true });
    });
  }

  // Wait for a specific node to be removed from the DOM
  function waitForRemoval(node, timeoutMs = 4000) {
    return new Promise((resolve) => {
      if (!document.body.contains(node)) return resolve();
      const timer = setTimeout(() => { obs.disconnect(); resolve(); }, timeoutMs);
      const obs = new MutationObserver(() => {
        if (!document.body.contains(node)) { clearTimeout(timer); obs.disconnect(); resolve(); }
      });
      obs.observe(document.body, { childList: true, subtree: true });
    });
  }

  // Scroll to absolute bottom, waiting until position stabilises
  async function scrollToBottom() {
    let last = -1;
    let sameCount = 0;
    while (true) {
      const h = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight);
      window.scrollTo(0, h);
      await sleep(1800);
      const cur = Math.round(window.scrollY);
      if (cur === Math.round(last)) {
        sameCount++;
        if (sameCount >= 2) break; // stable for two consecutive checks
      } else {
        sameCount = 0;
      }
      last = window.scrollY;
    }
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

  // ── Check host connection (only needed for archive mode) ──────────────────

  if (!isDeleteMode) {
    let hostOk = false;
    try {
      await sendMsg({ type: 'ping' });
      hostOk = true;
    } catch (e) { /* ignore */ }

    if (!hostOk) {
      setStatus('Native host not running.\n\nRun: host\\install.bat <EXT_ID>\nthen reload the extension.', '#f4212e');
      return;
    }

    const { rmxDownloadsBase } = await new Promise(r => chrome.storage.local.get('rmxDownloadsBase', r));
    const downloadsBase = rmxDownloadsBase || 'C:/Users/honoh/Downloads';

    setStatus(`Ready — will save to:\n${downloadsBase}/${username}/`);
    startBtn.disabled = false;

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

    return; // archive mode wired up — done
  }

  // ── DELETE MODE ───────────────────────────────────────────────────────────

  setStatus(`Ready to delete all activity for @${username}.\nThis cannot be undone.`);
  startBtn.disabled = false;

  function onDeleteStart() {
    if (window.__rmxRunning) return;
    window.__rmxRunning = true;
    window.__rmxStop = false;
    startBtn.removeEventListener('click', onDeleteStart);
    startBtn.textContent = 'Stop';
    startBtn.style.background = '#333';
    startBtn.addEventListener('click', () => { window.__rmxStop = true; setStatus('Stopping…'); });
    runDeleteLoop();
  }

  async function runDeleteLoop() {
    // Top-down approach: stay near scroll position 0 so X's virtual DOM always
    // renders content. Delete the first actionable tweet, the feed shifts up,
    // the next tweet appears. No virtualization gaps.
    setStatus('Loading feed…');
    window.scrollTo(0, 0);
    await sleep(2500);

    let deleted = 0;
    // Permanently skip articles we cannot delete (context tweets, others' posts).
    const skipped = new WeakSet();
    // Track consecutive empty-DOM rounds to detect true completion.
    let emptyRounds = 0;

    // Return the first article we haven't permanently skipped.
    function pickTarget() {
      const articles = document.querySelectorAll('article[data-testid="tweet"]');
      for (let i = 0; i < articles.length; i++) {
        if (!skipped.has(articles[i])) return articles[i];
      }
      return null;
    }

    while (!window.__rmxStop) {
      // Always reset to top so X renders content from the beginning of the timeline.
      window.scrollTo(0, 0);
      await sleep(1000);

      const article = pickTarget();

      if (!article) {
        // No actionable article visible. Scroll down a bit to trigger lazy load,
        // then check again. After several empty rounds, declare done.
        emptyRounds++;
        if (emptyRounds >= 4) {
          setStatus(`All done! Deleted ${deleted} item(s).`, '#00ba7c');
          break;
        }
        setStatus(`Waiting for more posts to load… (${emptyRounds}/4)`);
        window.scrollBy(0, window.innerHeight);
        await sleep(2000);
        continue;
      }

      emptyRounds = 0;
      article.scrollIntoView({ behavior: 'smooth', block: 'center' });
      await sleep(700);

      if (window.__rmxStop) break;

      // Determine: repost or original post?
      const socialCtx = article.querySelector('[data-testid="socialContext"]');
      const isRepost = socialCtx && /repost/i.test(socialCtx.textContent);

      if (isRepost) {
        // ── Undo repost ────────────────────────────────────────────────────
        setStatus(`Undoing repost… (${deleted} deleted so far)`);
        const unretweetBtn = article.querySelector('button[data-testid="unretweet"]');
        if (!unretweetBtn) { skipped.add(article); continue; }

        unretweetBtn.click();
        try {
          const confirmBtn = await waitForEl('[data-testid="unretweetConfirm"]', 2000);
          confirmBtn.click();
        } catch { /* no confirm needed */ }

        await waitForRemoval(article, 5000);
        if (document.body.contains(article)) {
          skipped.add(article); // context tweet left behind — skip it
          continue;
        }

      } else {
        // ── Delete original post ───────────────────────────────────────────
        setStatus(`Deleting post… (${deleted} deleted so far)`);
        const caretBtn = article.querySelector('button[data-testid="caret"]');
        if (!caretBtn) { skipped.add(article); continue; }

        caretBtn.click();

        let deleteItem = null;
        try {
          await waitForEl('[role="menu"]', 2500);
          for (const item of document.querySelectorAll('[role="menuitem"]')) {
            if (item.textContent.trim().toLowerCase() === 'delete') {
              deleteItem = item; break;
            }
          }
        } catch {
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          await sleep(400);
          skipped.add(article);
          continue;
        }

        if (!deleteItem) {
          // Someone else's post (e.g. the tweet being replied to) — skip forever
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          await sleep(400);
          skipped.add(article);
          continue;
        }

        deleteItem.click();

        try {
          const confirmBtn = await waitForEl('[data-testid="confirmationSheetConfirm"]', 3000);
          confirmBtn.click();
        } catch {
          await sleep(600);
          skipped.add(article);
          continue;
        }

        await waitForRemoval(article, 5000);
        if (document.body.contains(article)) {
          skipped.add(article);
          continue;
        }
      }

      deleted++;
      setStatus(`Deleted ${deleted} item(s)…`);
      await sleep(600);
    }

    if (!window.__rmxStop) {
      setStatus(`All done! Deleted ${deleted} item(s).`, '#00ba7c');
    }
    window.__rmxRunning = false;
    startBtn.textContent = startLabel;
    startBtn.style.background = accentColor;
    startBtn.addEventListener('click', onDeleteStart);
  }

  startBtn.addEventListener('click', onDeleteStart);
})();
