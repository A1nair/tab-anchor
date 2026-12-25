// Set to true to always keep the pinned guard tab open (eliminates the tiny
// race window when spamming Cmd+W rapidly). Default false: only inserts the
// guard tab when a window is down to 1 normal tab, keeping the tab bar clean.
const ALWAYS_KEEP_GUARD = false;

const GUARD_URL = chrome.runtime.getURL('guard.html');
const windowLocks = new Map();

function isGuardTab(tab) {
  return (tab.url || tab.pendingUrl) === GUARD_URL;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTabBusyError(err) {
  const msg = String(err?.message || err || '');
  return msg.includes('cannot be edited') || msg.includes('dragging');
}

async function runTabOp(fn, maxAttempts = 20, delayMs = 60) {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      return await fn();
    } catch (err) {
      if (!isTabBusyError(err) || i === maxAttempts - 1) {
        return null;
      }
      await sleep(delayMs);
    }
  }
  return null;
}

function queueSync(windowId) {
  if (typeof windowId !== 'number' || windowId < 0) return;
  const prev = windowLocks.get(windowId) || Promise.resolve();
  const next = prev
    .catch(() => {})
    .then(() => syncWindow(windowId))
    .finally(() => {
      if (windowLocks.get(windowId) === next) {
        windowLocks.delete(windowId);
      }
    });
  windowLocks.set(windowId, next);
}

async function syncWindow(windowId) {
  let win;
  try {
    win = await chrome.windows.get(windowId, { populate: true });
  } catch {
    return;
  }
  if (!win || win.type !== 'normal') return;

  const tabs = win.tabs || [];
  if (tabs.length === 0) return;

  const guards = tabs.filter(isGuardTab);
  const normals = tabs.filter((t) => !isGuardTab(t));

  // Remove any duplicate guard tabs, keeping at most one.
  if (guards.length > 1) {
    const extraIds = guards.slice(1).map((t) => t.id);
    await runTabOp(() => chrome.tabs.remove(extraIds));
  }

  const guard = guards[0];
  const needGuard = ALWAYS_KEEP_GUARD || normals.length <= 1;

  if (normals.length === 0) {
    // The last normal tab was just closed: open a fresh New Tab so the window stays alive.
    await runTabOp(() => chrome.tabs.create({ windowId, active: true }));
  }

  if (needGuard) {
    if (!guard) {
      await runTabOp(() =>
        chrome.tabs.create({
          windowId,
          url: GUARD_URL,
          pinned: true,
          active: false,
          index: 0,
        })
      );
    } else if (!guard.pinned) {
      await runTabOp(() => chrome.tabs.update(guard.id, { pinned: true }));
    }
  } else if (guard) {
    // Two or more normal tabs in dynamic mode: remove the guard tab.
    await runTabOp(() => chrome.tabs.remove(guard.id));
  }
}

async function bounceFromGuard(tabId, windowId) {
  // Chrome fires tabs.onActivated on mousedown, before mouseup releases the tab-strip
  // edit lock ("Tabs cannot be edited right now (user may be dragging a tab)."),
  // so retry briefly until the lock clears.
  for (let i = 0; i < 25; i++) {
    let tabs;
    try {
      tabs = await chrome.tabs.query({ windowId });
    } catch {
      return;
    }

    const activeTab = tabs.find((t) => t.active);
    if (!activeTab || activeTab.id !== tabId || !isGuardTab(activeTab)) {
      return;
    }

    const normal = tabs.find((t) => !isGuardTab(t));
    if (!normal) {
      return;
    }

    try {
      await chrome.tabs.update(normal.id, { active: true });
      return;
    } catch (err) {
      if (!isTabBusyError(err)) return;
      await sleep(60);
    }
  }
}

async function syncAllWindows() {
  const wins = await chrome.windows.getAll({ windowTypes: ['normal'] });
  for (const w of wins) {
    queueSync(w.id);
  }
}

chrome.runtime.onInstalled.addListener(syncAllWindows);
chrome.runtime.onStartup.addListener(syncAllWindows);
chrome.windows.onCreated.addListener((win) => queueSync(win.id));
chrome.tabs.onCreated.addListener((tab) => queueSync(tab.windowId));
chrome.tabs.onAttached.addListener((_, info) => queueSync(info.newWindowId));
chrome.tabs.onDetached.addListener((_, info) => queueSync(info.oldWindowId));

chrome.tabs.onRemoved.addListener((_, info) => {
  if (!info.isWindowClosing) {
    queueSync(info.windowId);
  }
});

// Bounce focus back to a normal tab if the user accidentally clicks the guard tab.
chrome.tabs.onActivated.addListener(({ tabId, windowId }) => {
  bounceFromGuard(tabId, windowId);
});
