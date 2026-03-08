'use strict';

// ─── State ─────────────────────────────────────────────────────────────────
let state = {
  tabs: [],
  history: [],
  activeTabId: 'all',
  searchQuery: '',
  settings: {},
  editingTabId: null,
  selectedEmoji: '📌'
};

// ─── DOM Refs ───────────────────────────────────────────────────────────────
const $ = id => document.getElementById(id);
const tabList = $('tab-list');
const itemsGrid = $('items-grid');
const emptyState = $('empty-state');
const searchInput = $('search-input');
const searchClear = $('btn-search-clear');
const itemCount = $('item-count');
const toast = $('toast');

// Modals
const modalSettings = $('modal-settings');
const modalAddTab = $('modal-add-tab');

// ─── Utilities ─────────────────────────────────────────────────────────────
function formatTime(ts) {
  const now = Date.now();
  const diff = now - ts;
  if (diff < 60000) return 'just now';
  if (diff < 3600000) return Math.floor(diff / 60000) + 'm ago';
  if (diff < 86400000) return Math.floor(diff / 3600000) + 'h ago';
  return new Date(ts).toLocaleDateString();
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let toastTimer = null;
function showToast(msg, type = '') {
  toast.textContent = msg;
  toast.className = 'toast show' + (type ? ' ' + type : '');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.className = 'toast';
  }, 2400);
}

// ─── Tab Helpers ────────────────────────────────────────────────────────────
function getActiveTabItems() {
  const tab = state.tabs.find(t => t.id === state.activeTabId);
  if (!tab) return [];

  let items = state.history;

  // Built-in filter tabs
  if (tab.id === 'all') { /* no filter */ }
  else if (tab.id === 'text') items = items.filter(i => i.type === 'text');
  else if (tab.id === 'images') items = items.filter(i => i.type === 'image');
  else {
    // Custom tab: items that have been assigned to this tab
    items = items.filter(i => i.tabIds && i.tabIds.includes(tab.id));
  }

  // Search filter
  if (state.searchQuery) {
    const q = state.searchQuery.toLowerCase();
    items = items.filter(i =>
      i.type === 'text' && i.content.toLowerCase().includes(q)
    );
  }

  // Pinned items first
  items = [...items.filter(i => i.pinned), ...items.filter(i => !i.pinned)];

  return items;
}

function getTabCount(tab) {
  let items = state.history;
  if (tab.id === 'all') return items.length;
  if (tab.id === 'text') return items.filter(i => i.type === 'text').length;
  if (tab.id === 'images') return items.filter(i => i.type === 'image').length;
  return items.filter(i => i.tabIds && i.tabIds.includes(tab.id)).length;
}

// ─── Render Tabs ────────────────────────────────────────────────────────────
function renderTabs() {
  tabList.innerHTML = '';
  state.tabs.forEach(tab => {
    const count = getTabCount(tab);
    const isActive = tab.id === state.activeTabId;
    const li = document.createElement('div');
    li.className = 'tab-item' + (isActive ? ' active' : '');
    li.dataset.tabId = tab.id;
    li.title = tab.name;

    li.innerHTML = `
      <span class="tab-icon">${tab.icon}</span>
      <span class="tab-name">${escapeHtml(tab.name)}${!tab.builtIn ? `<button class="tab-edit-btn" data-tab-id="${tab.id}" title="Edit tab">✏️</button>` : ''}</span>
      <span class="tab-count">${count}</span>
    `;

    li.addEventListener('click', (e) => {
      if (e.target.classList.contains('tab-edit-btn')) return;
      setActiveTab(tab.id);
    });

    const editBtn = li.querySelector('.tab-edit-btn');
    if (editBtn) {
      editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openEditTab(tab.id);
      });
    }

    tabList.appendChild(li);
  });
}

function setActiveTab(id) {
  state.activeTabId = id;
  renderTabs();
  renderItems();
}

// ─── Render Items ────────────────────────────────────────────────────────────
function renderItems(flashId = null) {
  const items = getActiveTabItems();
  const count = items.length;
  itemCount.textContent = count + (count === 1 ? ' item' : ' items');

  if (count === 0) {
    emptyState.classList.remove('hidden');
    itemsGrid.innerHTML = '';
    return;
  }
  emptyState.classList.add('hidden');

  itemsGrid.innerHTML = items.map(item => buildCardHTML(item, flashId)).join('');

  // Wire up card buttons
  itemsGrid.querySelectorAll('.card-btn.copy').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      copyItem(btn.dataset.id);
    });
  });
  itemsGrid.querySelectorAll('.card-btn.pin').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      pinItem(btn.dataset.id);
    });
  });
  itemsGrid.querySelectorAll('.card-btn.delete').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      deleteItem(btn.dataset.id);
    });
  });
  // Click card to copy
  itemsGrid.querySelectorAll('.item-card').forEach(card => {
    card.addEventListener('dblclick', () => {
      copyItem(card.dataset.id);
    });
  });

  // Add tab assignment to custom tabs via right-click context (handled via button)
  if (state.tabs.filter(t => !t.builtIn).length > 0) {
    itemsGrid.querySelectorAll('.card-btn.save-tab').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        showTabAssignMenu(btn.dataset.id, btn);
      });
    });
  }
}

function buildCardHTML(item, flashId) {
  const isNew = item.id === flashId;
  const timeStr = formatTime(item.timestamp);
  const isPinned = item.pinned;

  const customTabs = state.tabs.filter(t => !t.builtIn);
  const saveTabBtn = customTabs.length > 0
    ? `<span class="card-btn-sep"></span><button class="card-btn save-tab" data-id="${item.id}" title="Save to tab">🗂️ Tab</button>`
    : '';

  if (item.type === 'image') {
    return `
      <div class="item-card${isPinned ? ' pinned' : ''}${isNew ? ' new-flash' : ''}" data-id="${item.id}">
        <div class="card-header">
          <span class="card-type-badge badge-image">Image</span>
          ${isPinned ? '<span class="card-pin">📌</span>' : ''}
          <span class="card-time">${timeStr}</span>
        </div>
        <div class="card-content">
          <img class="card-image" src="${item.content}" alt="Clipboard image" />
        </div>
        <div class="card-actions">
          <button class="card-btn copy" data-id="${item.id}" title="Copy image">📋 Copy</button>
          <span class="card-btn-sep"></span>
          <button class="card-btn pin${isPinned ? ' pinned' : ''}" data-id="${item.id}" title="${isPinned ? 'Unpin' : 'Pin'}">📌 ${isPinned ? 'Unpin' : 'Pin'}</button>
          ${saveTabBtn}
          <span class="card-btn-sep"></span>
          <button class="card-btn delete" data-id="${item.id}" title="Delete">🗑️</button>
        </div>
      </div>`;
  }

  const preview = escapeHtml(item.preview || item.content.substring(0, 200));
  return `
    <div class="item-card${isPinned ? ' pinned' : ''}${isNew ? ' new-flash' : ''}" data-id="${item.id}">
      <div class="card-header">
        <span class="card-type-badge badge-text">Text</span>
        ${isPinned ? '<span class="card-pin">📌</span>' : ''}
        <span class="card-time">${timeStr}</span>
      </div>
      <div class="card-content">
        <p class="card-text">${preview}</p>
      </div>
      <div class="card-actions">
        <button class="card-btn copy" data-id="${item.id}" title="Copy to clipboard">📋 Copy</button>
        <span class="card-btn-sep"></span>
        <button class="card-btn pin${isPinned ? ' pinned' : ''}" data-id="${item.id}" title="${isPinned ? 'Unpin' : 'Pin'}">📌 ${isPinned ? 'Unpin' : 'Pin'}</button>
        ${saveTabBtn}
        <span class="card-btn-sep"></span>
        <button class="card-btn delete" data-id="${item.id}" title="Delete">🗑️</button>
      </div>
    </div>`;
}

// ─── Item Actions ───────────────────────────────────────────────────────────
async function copyItem(id) {
  const item = state.history.find(i => i.id === id);
  if (!item) return;
  if (item.type === 'image') {
    await window.clipboardAPI.copyImage(item.content);
  } else {
    await window.clipboardAPI.copyText(item.content);
  }
  showToast('✓ Copied to clipboard!', 'success');
}

function pinItem(id) {
  const idx = state.history.findIndex(i => i.id === id);
  if (idx === -1) return;
  state.history[idx].pinned = !state.history[idx].pinned;
  persist();
  renderItems();
  renderTabs();
}

function deleteItem(id) {
  state.history = state.history.filter(i => i.id !== id);
  persist();
  renderItems();
  renderTabs();
}

// ─── Tab Assignment ─────────────────────────────────────────────────────────
function showTabAssignMenu(itemId, anchor) {
  // Remove existing menu
  document.querySelectorAll('.tab-assign-menu').forEach(m => m.remove());

  const item = state.history.find(i => i.id === itemId);
  if (!item) return;

  const customTabs = state.tabs.filter(t => !t.builtIn);
  const menu = document.createElement('div');
  menu.className = 'tab-assign-menu';
  menu.style.cssText = `
    position: fixed;
    background: var(--bg-elevated);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    padding: 4px;
    z-index: 500;
    box-shadow: var(--shadow-md);
    min-width: 150px;
  `;

  const rect = anchor.getBoundingClientRect();
  menu.style.left = rect.left + 'px';
  menu.style.top = (rect.bottom + 4) + 'px';

  customTabs.forEach(tab => {
    const assigned = item.tabIds && item.tabIds.includes(tab.id);
    const opt = document.createElement('div');
    opt.style.cssText = `
      padding: 7px 10px; border-radius: 6px; cursor: pointer;
      font-size: 13px; display: flex; align-items: center; gap: 8px;
      color: var(--text-primary);
      transition: background 0.15s;
    `;
    opt.innerHTML = `${tab.icon} ${escapeHtml(tab.name)} ${assigned ? '<span style="margin-left:auto;color:var(--accent)">✓</span>' : ''}`;
    opt.addEventListener('mouseenter', () => opt.style.background = 'var(--bg-card)');
    opt.addEventListener('mouseleave', () => opt.style.background = '');
    opt.addEventListener('click', () => {
      toggleItemTab(itemId, tab.id);
      menu.remove();
    });
    menu.appendChild(opt);
  });

  document.body.appendChild(menu);

  const close = (e) => {
    if (!menu.contains(e.target)) {
      menu.remove();
      document.removeEventListener('click', close);
    }
  };
  setTimeout(() => document.addEventListener('click', close), 0);
}

function toggleItemTab(itemId, tabId) {
  const idx = state.history.findIndex(i => i.id === itemId);
  if (idx === -1) return;
  const item = state.history[idx];
  if (!item.tabIds) item.tabIds = ['all'];
  if (item.tabIds.includes(tabId)) {
    item.tabIds = item.tabIds.filter(id => id !== tabId);
    showToast('Removed from tab');
  } else {
    item.tabIds.push(tabId);
    showToast('✓ Added to tab', 'success');
  }
  persist();
  renderItems();
  renderTabs();
}

// ─── Persistence ─────────────────────────────────────────────────────────────
async function persist() {
  await window.clipboardAPI.saveHistory(state.history);
  await window.clipboardAPI.saveTabs(state.tabs);
}

// ─── Settings Modal ──────────────────────────────────────────────────────────
function openSettings() {
  $('setting-max-history').value = state.settings.maxHistory || 500;
  $('setting-filter-duplicates').checked = state.settings.filterDuplicates !== false;
  $('setting-polling-interval').value = state.settings.pollingInterval || 800;
  modalSettings.hidden = false;
}

function closeSettings() {
  modalSettings.hidden = true;
}

async function saveSettings() {
  state.settings.maxHistory = parseInt($('setting-max-history').value) || 500;
  state.settings.filterDuplicates = $('setting-filter-duplicates').checked;
  state.settings.pollingInterval = parseInt($('setting-polling-interval').value) || 800;
  await window.clipboardAPI.saveSettings(state.settings);
  closeSettings();
  showToast('✓ Settings saved', 'success');
}

// ─── Add/Edit Tab Modal ──────────────────────────────────────────────────────
function openAddTab() {
  state.editingTabId = null;
  state.selectedEmoji = '📌';
  $('modal-tab-title').textContent = 'New Tab';
  $('input-tab-name').value = '';
  $('btn-confirm-add-tab').textContent = 'Create Tab';
  $('btn-delete-tab').hidden = true;
  // Reset emoji selection
  document.querySelectorAll('.emoji-opt').forEach(e => e.classList.remove('selected'));
  document.querySelector('.emoji-opt[data-emoji="📌"]')?.classList.add('selected');
  modalAddTab.hidden = false;
  setTimeout(() => $('input-tab-name').focus(), 100);
}

function openEditTab(id) {
  const tab = state.tabs.find(t => t.id === id);
  if (!tab) return;
  state.editingTabId = id;
  state.selectedEmoji = tab.icon;
  $('modal-tab-title').textContent = 'Edit Tab';
  $('input-tab-name').value = tab.name;
  $('btn-confirm-add-tab').textContent = 'Save';
  $('btn-delete-tab').hidden = false;
  $('btn-delete-tab').classList.add('danger');
  document.querySelectorAll('.emoji-opt').forEach(e => {
    e.classList.toggle('selected', e.dataset.emoji === tab.icon);
  });
  modalAddTab.hidden = false;
  setTimeout(() => $('input-tab-name').focus(), 100);
}

function closeAddTab() {
  modalAddTab.hidden = true;
  state.editingTabId = null;
}

async function confirmTab() {
  const name = $('input-tab-name').value.trim();
  if (!name) { showToast('Please enter a tab name', 'error'); return; }

  if (state.editingTabId) {
    // Edit existing
    const idx = state.tabs.findIndex(t => t.id === state.editingTabId);
    if (idx !== -1) {
      state.tabs[idx].name = name;
      state.tabs[idx].icon = state.selectedEmoji;
    }
  } else {
    // Create new
    const newTab = {
      id: 'tab_' + Date.now(),
      name,
      icon: state.selectedEmoji,
      builtIn: false
    };
    state.tabs.push(newTab);
    state.activeTabId = newTab.id;
  }

  await window.clipboardAPI.saveTabs(state.tabs);
  closeAddTab();
  renderTabs();
  renderItems();
  showToast('✓ Tab saved', 'success');
}

async function deleteTab() {
  if (!state.editingTabId) return;
  state.tabs = state.tabs.filter(t => t.id !== state.editingTabId);
  // Remove tab from history items
  state.history.forEach(item => {
    if (item.tabIds) item.tabIds = item.tabIds.filter(id => id !== state.editingTabId);
  });
  if (state.activeTabId === state.editingTabId) state.activeTabId = 'all';
  await persist();
  closeAddTab();
  renderTabs();
  renderItems();
  showToast('Tab deleted');
}

// ─── Search ───────────────────────────────────────────────────────────────────
searchInput.addEventListener('input', () => {
  state.searchQuery = searchInput.value;
  searchClear.classList.toggle('visible', !!state.searchQuery);
  renderItems();
});

$('btn-search-clear').addEventListener('click', () => {
  searchInput.value = '';
  state.searchQuery = '';
  searchClear.classList.remove('visible');
  renderItems();
  searchInput.focus();
});

// ─── Clear All ────────────────────────────────────────────────────────────────
$('btn-clear-all').addEventListener('click', async () => {
  if (!confirm('Clear ALL clipboard history? This cannot be undone.')) return;
  state.history = [];
  await window.clipboardAPI.clearHistory();
  renderItems();
  renderTabs();
  showToast('History cleared');
});

// ─── Window Controls ──────────────────────────────────────────────────────────
$('btn-minimize').addEventListener('click', () => window.clipboardAPI.minimize());
$('btn-maximize').addEventListener('click', () => window.clipboardAPI.maximize());
$('btn-close').addEventListener('click', () => window.clipboardAPI.close());

// ─── Settings Bindings ────────────────────────────────────────────────────────
$('btn-settings').addEventListener('click', openSettings);
$('btn-close-settings').addEventListener('click', closeSettings);
$('btn-cancel-settings').addEventListener('click', closeSettings);
$('btn-save-settings').addEventListener('click', saveSettings);

// Click outside modal to close
modalSettings.addEventListener('click', e => { if (e.target === modalSettings) closeSettings(); });
modalAddTab.addEventListener('click', e => { if (e.target === modalAddTab) closeAddTab(); });

// ─── Add/Edit Tab Bindings ────────────────────────────────────────────────────
$('btn-add-tab').addEventListener('click', openAddTab);
$('btn-close-add-tab').addEventListener('click', closeAddTab);
$('btn-cancel-add-tab').addEventListener('click', closeAddTab);
$('btn-confirm-add-tab').addEventListener('click', confirmTab);
$('btn-delete-tab').addEventListener('click', deleteTab);

// Emoji picker
$('emoji-grid').addEventListener('click', e => {
  const opt = e.target.closest('.emoji-opt');
  if (!opt) return;
  document.querySelectorAll('.emoji-opt').forEach(o => o.classList.remove('selected'));
  opt.classList.add('selected');
  state.selectedEmoji = opt.dataset.emoji;
});

// Enter key in tab name input
$('input-tab-name').addEventListener('keydown', e => {
  if (e.key === 'Enter') confirmTab();
});

// Keyboard shortcuts
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (!modalSettings.hidden) { closeSettings(); return; }
    if (!modalAddTab.hidden) { closeAddTab(); return; }
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
    e.preventDefault();
    searchInput.focus();
    searchInput.select();
  }
});

// ─── Init ─────────────────────────────────────────────────────────────────────
async function init() {
  // Load persisted data
  const [tabs, history, settings] = await Promise.all([
    window.clipboardAPI.loadTabs(),
    window.clipboardAPI.loadHistory(),
    window.clipboardAPI.loadSettings()
  ]);

  state.tabs = tabs;
  state.history = history;
  state.settings = settings;

  renderTabs();
  renderItems();

  // Listen for new clipboard items from main process
  window.clipboardAPI.onNewItem((item) => {
    // Already deduplicated by main process if needed
    // Just re-render (main also sends 'updated')
  });

  window.clipboardAPI.onShortcutPaste(() => {
    // If on a custom tab, assign the latest item to this tab
    const tab = state.tabs.find(t => t.id === state.activeTabId);
    if (tab && !tab.builtIn && state.history.length > 0) {
      const latestItem = state.history[0];
      if (!latestItem.tabIds) latestItem.tabIds = ['all'];
      if (!latestItem.tabIds.includes(tab.id)) {
        latestItem.tabIds.push(tab.id);
        persist();
        renderItems();
        renderTabs();
        showToast(`✓ Saved to ${tab.name}`, 'success');
        return;
      }
    }
    // If not handled, just hide the window (toggle behavior)
    // window.clipboardAPI.close();
  });

  window.clipboardAPI.onHistoryUpdated((history) => {
    state.history = history;
    const latest = history[0];
    renderItems(latest ? latest.id : null);
    renderTabs();
  });
}

init();
