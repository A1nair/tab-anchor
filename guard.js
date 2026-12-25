const GUARD_URL = chrome.runtime.getURL('guard.html');

async function bounceIfVisible(attempt = 0) {
  if (document.visibilityState !== 'visible' || attempt >= 15) return;
  try {
    const tabs = await chrome.tabs.query({ currentWindow: true });
    const normal = tabs.find((t) => (t.url || t.pendingUrl) !== GUARD_URL);
    if (!normal) return;
    await chrome.tabs.update(normal.id, { active: true });
  } catch {
    setTimeout(() => bounceIfVisible(attempt + 1), 80);
  }
}

function scheduleBounce() {
  setTimeout(() => bounceIfVisible(0), 30);
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') scheduleBounce();
});
window.addEventListener('focus', scheduleBounce);
window.addEventListener('mouseup', scheduleBounce);

if (document.visibilityState === 'visible') {
  scheduleBounce();
}
