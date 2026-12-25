# TabAnchor

A minimal, stateless Manifest V3 Chrome extension that keeps your browser window open when you close the last tab.

Built primarily for **macOS full-screen Chrome** users tired of getting kicked back to the desktop and losing their full-screen Space every time the last tab is closed.

## Why TabAnchor?

Chrome does not expose a native setting or `onBeforeRemoved` API to prevent closing the last tab from destroying the window. Existing extensions often break on macOS (where closing a window keeps the Chrome process alive) or lose track of pinned tab IDs when a Manifest V3 service worker goes idle.

TabAnchor fixes this with a ~150-line, zero-dependency design:

- **Stateless & MV3-safe**: Identifies its guard tab by extension URL rather than in-memory `tabId` caches — survives service worker restarts and macOS close/reopen window cycles reliably.
- **Dynamic by default**: Keeps the tab bar completely clean when 2+ tabs are open; automatically inserts a lightweight pinned guard tab only when a window drops to 1 tab.
- **Per-window serialization & retry**: Queues window sync operations to prevent duplicate guard tabs and retries Chrome's `Tabs cannot be edited right now` drag lock.
- **Auto-bounce focus**: Accidentally clicking the guard tab automatically bounces focus back to your active tab (backed by both background and page-side visibility checks).
- **Dark-mode friendly**: Uses `color-scheme: light dark` and an adaptive minimal dot SVG favicon so transitions never flash white.
- **Minimal permissions**: Only requests `"tabs"` — no host permissions, no network access, no storage.

## How It Works

1. When a normal window has **1 tab**, TabAnchor pins a lightweight `guard.html` tab at index `0`.
2. When you close your last normal tab (`⌘ + W` or `×`), the guard tab keeps the window (and full-screen Space) alive while TabAnchor immediately opens a fresh New Tab and focuses it.
3. When you open a **2nd normal tab**, TabAnchor removes the guard tab so your tab bar stays clutter-free.
4. Intentionally closing the entire window (`⌘ + Shift + W` or the red close button) sets `isWindowClosing = true` and is never blocked.

## Installation

1. Clone this repository:
   ```bash
   git clone https://github.com/A1nair/tab-anchor.git
   ```
2. Open `chrome://extensions` in Chrome and enable **Developer mode** (top right).
3. Click **Load unpacked** and select the cloned `tab-anchor` directory.
4. *(Optional)* To enable in Incognito windows, open **Details** on TabAnchor and toggle **Allow in Incognito**.

> Note: Keep the repository folder in place — Chrome loads unpacked extensions directly from disk by reference.

## Configuration

At the top of `background.js`:

```js
const ALWAYS_KEEP_GUARD = false;
```

- `false` *(default)*: Dynamic mode — guard tab appears only when 1 normal tab remains.
- `true`: Always-pinned mode — keeps the guard tab permanently pinned in every window, eliminating the tiny async window if you spam `⌘ + W` rapidly across your last two tabs.

After changing the flag, click the reload icon (↻) on TabAnchor in `chrome://extensions`.

## License

[MIT](LICENSE)
