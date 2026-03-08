'use strict';

const { app, BrowserWindow, clipboard, Tray, Menu, ipcMain, globalShortcut, nativeImage, shell } = require('electron');
const path = require('path');
const Store = require('electron-store');

// Initialize persistent store
const store = new Store({
  name: 'clipboard-data',
  defaults: {
    tabs: [
      { id: 'all', name: 'All', icon: '🗂️', pinned: true, builtIn: true },
      { id: 'text', name: 'Text', icon: '📝', pinned: true, builtIn: true },
      { id: 'images', name: 'Images', icon: '🖼️', pinned: true, builtIn: true }
    ],
    history: [],
    settings: {
      maxHistory: 500,
      filterDuplicates: true,
      autoStart: false,
      pollingInterval: 800,
      showNotifications: false
    }
  }
});

let mainWindow = null;
let tray = null;
let clipboardPoller = null;
let lastText = '';
let lastImageHash = '';

// ─── Window ──────────────────────────────────────────────────────────────────
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 960,
    height: 680,
    minWidth: 720,
    minHeight: 500,
    frame: false,
    transparent: false,
    resizable: true,
    show: false,
    icon: path.join(__dirname, '..', 'assets', 'tray-icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('close', (e) => {
    if (app.isQuitting) return;  // ← lets quit through
    e.preventDefault();
    mainWindow.hide();
  });
}

// ─── Tray ─────────────────────────────────────────────────────────────────────
function createTray() {
  const iconPath = path.join(__dirname, '..', 'assets', 'tray-icon.png');
  let img = nativeImage.createFromPath(iconPath);
  // Resize to 16x16 for the tray
  img = img.resize({ width: 16, height: 16 });
  tray = new Tray(img);
  tray.setToolTip('Clipboard Manager');
  updateTrayMenu();
  tray.on('click', () => toggleWindow());
}

function updateTrayMenu() {
  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show / Hide',
      click: () => toggleWindow()
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        app.isQuitting = true;
        app.quit();
      }
    }
  ]);
  tray.setContextMenu(contextMenu);
}

function toggleWindow() {
  if (!mainWindow) return;
  if (mainWindow.isVisible()) {
    mainWindow.hide();
  } else {
    mainWindow.show();
    mainWindow.focus();
  }
}

// ─── Clipboard Polling ────────────────────────────────────────────────────────
function startClipboardPolling() {
  // Initialize with current clipboard content
  lastText = clipboard.readText() || '';
  const img = clipboard.readImage();
  lastImageHash = img.isEmpty() ? '' : img.toDataURL().substring(0, 64);

  const settings = store.get('settings');
  const interval = settings.pollingInterval || 800;

  clipboardPoller = setInterval(() => {
    checkClipboard();
  }, interval);
}

function checkClipboard() {
  if (!mainWindow) return;
  const settings = store.get('settings');

  // ── Text
  const currentText = clipboard.readText() || '';
  if (currentText && currentText !== lastText) {
    lastText = currentText;
    const item = {
      id: Date.now().toString() + Math.random().toString(36).slice(2, 7),
      type: 'text',
      content: currentText,
      preview: currentText.substring(0, 200),
      timestamp: Date.now(),
      pinned: false,
      tabIds: ['all', 'text']
    };
    addHistoryItem(item, settings);
    return; // Don't check image in same tick
  }

  // ── Image
  const img = clipboard.readImage();
  if (!img.isEmpty()) {
    const dataUrl = img.toDataURL();
    const hashSample = dataUrl.substring(0, 64);
    if (hashSample !== lastImageHash) {
      lastImageHash = hashSample;
      const item = {
        id: Date.now().toString() + Math.random().toString(36).slice(2, 7),
        type: 'image',
        content: dataUrl,
        preview: dataUrl,
        timestamp: Date.now(),
        pinned: false,
        tabIds: ['all', 'images']
      };
      addHistoryItem(item, settings);
    }
  }
}

function addHistoryItem(item, settings) {
  let history = store.get('history') || [];

  // Deduplicate
  if (settings.filterDuplicates) {
    const duplicate = history.find(h => h.type === item.type && h.content === item.content);
    if (duplicate) {
      // Move duplicate to top
      history = history.filter(h => h.id !== duplicate.id);
      duplicate.timestamp = item.timestamp;
      history.unshift(duplicate);
      store.set('history', history);
      mainWindow.webContents.send('clipboard:updated', history);
      return;
    }
  }

  history.unshift(item);

  // Trim to max
  const maxHistory = settings.maxHistory || 500;
  if (history.length > maxHistory) {
    history = history.slice(0, maxHistory);
  }

  store.set('history', history);

  // Notify renderer
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('clipboard:new-item', item);
    mainWindow.webContents.send('clipboard:updated', history);
  }
}

// ─── IPC Handlers ────────────────────────────────────────────────────────────
function setupIPC() {
  // Window controls
  ipcMain.on('window:minimize', () => mainWindow?.minimize());
  ipcMain.on('window:maximize', () => {
    if (mainWindow?.isMaximized()) mainWindow.unmaximize();
    else mainWindow?.maximize();
  });
  ipcMain.on('window:close', () => mainWindow?.hide());

  // Clipboard write
  ipcMain.handle('clipboard:write', (_, text) => {
    clipboard.writeText(text);
    lastText = text; // Prevent re-capturing what we just wrote
    return true;
  });

  // Clipboard write image (base64)
  ipcMain.handle('clipboard:write-image', (_, dataUrl) => {
    const img = nativeImage.createFromDataURL(dataUrl);
    clipboard.writeImage(img);
    return true;
  });

  // History
  ipcMain.handle('history:load', () => store.get('history') || []);
  ipcMain.handle('history:save', (_, history) => {
    store.set('history', history);
    return true;
  });
  ipcMain.handle('history:clear', () => {
    store.set('history', []);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('clipboard:updated', []);
    }
    return true;
  });

  // Tabs
  ipcMain.handle('tabs:load', () => store.get('tabs'));
  ipcMain.handle('tabs:save', (_, tabs) => {
    store.set('tabs', tabs);
    return true;
  });

  // Settings
  ipcMain.handle('settings:load', () => store.get('settings'));
  ipcMain.handle('settings:save', (_, settings) => {
    store.set('settings', settings);
    // Restart poller with new interval if changed
    if (clipboardPoller) {
      clearInterval(clipboardPoller);
      startClipboardPolling();
    }
    return true;
  });
}

// ─── App Lifecycle ────────────────────────────────────────────────────────────
app.whenReady().then(() => {
  createWindow();
  createTray();
  setupIPC();
  startClipboardPolling();

  // Global shortcut
  globalShortcut.register('CommandOrControl+Shift+V', () => {
    if (mainWindow && mainWindow.isVisible()) {
      mainWindow.webContents.send('shortcut:paste');
    } else {
      //toggleWindow();
    }
  });
});

app.on('window-all-closed', (e) => {
  e.preventDefault(); // Keep running in tray
});

app.on('before-quit', () => {
  app.isQuitting = true;
  if (clipboardPoller) clearInterval(clipboardPoller);
  globalShortcut.unregisterAll();
});

app.on('activate', () => {
  if (mainWindow) mainWindow.show();
});
