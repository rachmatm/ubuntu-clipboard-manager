# Clipboard Manager – Walkthrough

### A fully-featured Electron.js desktop clipboard manager for Ubuntu with a premium dark glassmorphism UI.

---

## Project Structure

```
clipboard-manager/
├── assets/
│   └── tray-icon.png          # System tray icon
├── src/
│   ├── main.js                # Main Electron process
│   ├── preload.js             # Context-bridge IPC bridge
│   └── renderer/
│       ├── index.html         # App shell
│       ├── styles.css         # Dark glassmorphism theme
│       └── app.js             # All UI + state logic
├── package.json
└── .gitignore
```

---

## Key Features Implemented

| Feature | Details |
|---|---|
| **Clipboard monitoring** | Polls every 800ms for text & image changes |
| **Default tabs** | All, Text, Images |
| **Custom tabs** | Create, rename, delete with emoji icons |
| **Item cards** | Text preview (5 lines), image thumbnail, timestamp |
| **Copy action** | One-click or double-click to copy back to clipboard |
| **Pin items** | Pin important entries — they float to the top |
| **Tab assignment** | Assign any item to a custom tab via 🗂️ Tab button |
| **Search** | Live search across the active tab (`Ctrl+F`) |
| **Duplicate filter** | Moves duplicates to top instead of re-adding |
| **System tray** | Hides to tray on close; click tray icon to toggle |
| **Global shortcut** | `Ctrl+Shift+V` toggles window from anywhere |
| **Persistent storage** | History + tabs saved via `electron-store` (survives restarts) |
| **Settings panel** | Max history size, duplicate filter, polling interval |
| **Frameless window** | Custom title bar with minimize/maximize/close buttons |

---

## How to Run

```bash
cd clipboard-antigravity
npm install
npm start
```

> The `--no-sandbox` flag is pre-configured in [package.json](./package.json) for Ubuntu compatibility.

---

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+Shift+V` | Assign the latest item to active custom tab |
| `Ctrl+F` | Focus search bar |
| `Escape` | Close open modal |
| Double-click card | Copy item to clipboard |

---


## Build for Distribution

```bash
npm run build
# Produces AppImage and .deb in dist/
```
