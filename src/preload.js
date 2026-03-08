'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('clipboardAPI', {
  // Window controls
  minimize: () => ipcRenderer.send('window:minimize'),
  maximize: () => ipcRenderer.send('window:maximize'),
  close: () => ipcRenderer.send('window:close'),

  // Clipboard
  copyText: (text) => ipcRenderer.invoke('clipboard:write', text),
  copyImage: (dataUrl) => ipcRenderer.invoke('clipboard:write-image', dataUrl),

  // History
  loadHistory: () => ipcRenderer.invoke('history:load'),
  saveHistory: (history) => ipcRenderer.invoke('history:save', history),
  clearHistory: () => ipcRenderer.invoke('history:clear'),

  // Tabs
  loadTabs: () => ipcRenderer.invoke('tabs:load'),
  saveTabs: (tabs) => ipcRenderer.invoke('tabs:save', tabs),

  // Settings
  loadSettings: () => ipcRenderer.invoke('settings:load'),
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings),

  // Events from main process
  onShortcutPaste: (callback) => {
    ipcRenderer.on('shortcut:paste', () => callback());
  },
  onNewItem: (callback) => {
    ipcRenderer.on('clipboard:new-item', (_, item) => callback(item));
  },
  onHistoryUpdated: (callback) => {
    ipcRenderer.on('clipboard:updated', (_, history) => callback(history));
  },

  // Remove listeners (cleanup)
  removeAllListeners: (channel) => {
    ipcRenderer.removeAllListeners(channel);
  }
});
