/**
 * PromptKit — Popup UI Controller (Strict MV3 CSP)
 * Manages prompt CRUD, folder filtering/creation, search, 1-click copy, active-tab insertion,
 * Dark/Light theme persistence, Pro JSON backup/restore, and serverless Gumroad license activation.
 */
(function () {
  'use strict';

  const PK = window.PromptKit;
  const Store = PK.PromptStore;
  const LM = PK.LicenseManager;
  const Engine = PK.TemplateEngine;

  const ui = {
    tierBadge: document.getElementById('tier-badge'),
    themeToggle: document.getElementById('theme-toggle'),
    statusBanner: document.getElementById('status-banner'),
    quotaLabel: document.getElementById('quota-label'),
    quotaBarTrack: document.getElementById('quota-bar-track'),
    quotaBarFill: document.getElementById('quota-bar-fill'),
    vaultView: document.getElementById('vault-view'),
    editorView: document.getElementById('editor-view'),
    searchInput: document.getElementById('search-input'),
    newPromptBtn: document.getElementById('new-prompt-btn'),
    folderFilter: document.getElementById('folder-filter'),
    toggleFolderBtn: document.getElementById('toggle-folder-btn'),
    newFolderForm: document.getElementById('new-folder-form'),
    newFolderInput: document.getElementById('new-folder-input'),
    cancelFolderBtn: document.getElementById('cancel-folder-btn'),
    promptList: document.getElementById('prompt-list'),
    editorHeading: document.getElementById('editor-heading'),
    editorCancelTop: document.getElementById('editor-cancel-top'),
    editorCancelBtn: document.getElementById('editor-cancel-btn'),
    promptForm: document.getElementById('prompt-form'),
    promptTitle: document.getElementById('prompt-title'),
    promptFolder: document.getElementById('prompt-folder'),
    promptShortcut: document.getElementById('prompt-shortcut'),
    promptBody: document.getElementById('prompt-body'),
    detectedVarsWrap: document.getElementById('detected-vars-wrap'),
    detectedVarsList: document.getElementById('detected-vars-list'),
    backupProPill: document.getElementById('backup-pro-pill'),
    exportJsonBtn: document.getElementById('export-json-btn'),
    importJsonBtn: document.getElementById('import-json-btn'),
    importFileInput: document.getElementById('import-file-input'),
    licenseTitle: document.getElementById('license-title'),
    upgradeLink: document.getElementById('upgrade-link'),
    licenseFreePanel: document.getElementById('license-free-panel'),
    licenseProPanel: document.getElementById('license-pro-panel'),
    licenseForm: document.getElementById('license-form'),
    licenseKeyInput: document.getElementById('license-key-input'),
    activateBtn: document.getElementById('activate-btn'),
    proKeyDisplay: document.getElementById('pro-key-display'),
    proStatusNote: document.getElementById('pro-status-note'),
    reverifyBtn: document.getElementById('reverify-btn'),
    deactivateBtn: document.getElementById('deactivate-btn'),
    chattablePromoLink: document.getElementById('chattable-promo-link')
  };

  const state = {
    vault: { prompts: [], folders: [] },
    license: null,
    isPro: false,
    query: '',
    activeFolder: 'ALL',
    editingId: null,
    activeAiTabId: null
  };

  let bannerTimer = null;

  function showBanner(message, type) {
    ui.statusBanner.textContent = message;
    ui.statusBanner.className = 'banner ' + (type || 'info');
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => {
      ui.statusBanner.className = 'banner hidden';
    }, 3600);
  }

  function sendRuntimeMessage(msg) {
    return new Promise((resolve, reject) => {
      if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
        reject(new Error('Extension messaging unavailable'));
        return;
      }
      chrome.runtime.sendMessage(msg, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve(response);
        }
      });
    });
  }

  async function detectActiveAiTab() {
    if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.tabs.query) {
      state.activeAiTabId = null;
      return;
    }
    try {
      const tabs = await new Promise((resolve) => {
        chrome.tabs.query({ active: true, currentWindow: true }, (res) => resolve(res || []));
      });
      const tab = tabs[0];
      if (!tab || !tab.id || !tab.url) {
        state.activeAiTabId = null;
        return;
      }
      const supported =
        tab.url.startsWith('https://chatgpt.com/') ||
        tab.url.startsWith('https://claude.ai/') ||
        tab.url.startsWith('https://gemini.google.com/');
      state.activeAiTabId = supported ? tab.id : null;
    } catch (_) {
      state.activeAiTabId = null;
    }
  }

  async function initTheme() {
    const adapter = LM.createDefaultStorageAdapter();
    try {
      const res = await adapter.get([LM.CONFIG.STORAGE_KEYS.THEME]);
      const saved = res[LM.CONFIG.STORAGE_KEYS.THEME];
      const dark = saved ? saved === 'dark' : Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
      applyTheme(dark ? 'dark' : 'light');
    } catch (_) {
      applyTheme('light');
    }
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    ui.themeToggle.textContent = theme === 'dark' ? '☀' : '☾';
  }

  async function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    const adapter = LM.createDefaultStorageAdapter();
    await adapter.set({ [LM.CONFIG.STORAGE_KEYS.THEME]: next }).catch(() => {});
  }

  async function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }

  function triggerDownload(content, filename) {
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 1000);
  }

  async function refreshData() {
    let snapshot;
    try {
      snapshot = await sendRuntimeMessage({ type: 'PROMPTKIT_GET_LICENSE_STATUS' });
    } catch (_) {
      snapshot = await LM.getStatusSnapshot();
    }
    state.license = snapshot && snapshot.license ? snapshot.license : await LM.getLicenseState();
    state.isPro = Boolean(state.license && state.license.active && state.license.tier === 'pro');
    state.vault = await Store.getVault();
    renderAll();
  }

  function renderAll() {
    renderHeaderAndLicense();
    renderQuota();
    renderFolderControls();
    renderPromptList();
  }

  function renderHeaderAndLicense() {
    ui.upgradeLink.href = LM.CONFIG.GUMROAD_CHECKOUT_URL;
    ui.chattablePromoLink.href = LM.CONFIG.CHATTABLE_PROMO_URL;

    if (state.isPro) {
      ui.tierBadge.textContent = 'PRO';
      ui.tierBadge.className = 'badge badge-pro';
      ui.backupProPill.textContent = 'UNLOCKED';
      ui.licenseTitle.textContent = 'PromptKit Pro Active';
      ui.upgradeLink.classList.add('hidden');
      ui.licenseFreePanel.classList.add('hidden');
      ui.licenseProPanel.classList.remove('hidden');
      ui.proKeyDisplay.textContent = state.license.maskedKey || 'Pro License';
      ui.proStatusNote.textContent = state.license.offlineGrace
        ? 'Offline grace mode (' + state.license.offlineDaysRemaining + ' days left)'
        : 'Verified via Gumroad' + (state.license.email ? ' · ' + state.license.email : '');
    } else {
      ui.tierBadge.textContent = 'FREE';
      ui.tierBadge.className = 'badge badge-free';
      ui.backupProPill.textContent = 'PRO';
      ui.licenseTitle.textContent = 'PromptKit Pro ($9 One-Time)';
      ui.upgradeLink.classList.remove('hidden');
      ui.licenseFreePanel.classList.remove('hidden');
      ui.licenseProPanel.classList.add('hidden');
      if (state.license && state.license.offlineGraceExpired) {
        showBanner('30-day offline grace expired. Connect to the internet and re-verify your key.', 'error');
      }
    }
  }

  function renderQuota() {
    const count = state.vault.prompts.length;
    const maxFree = LM.CONFIG.FREE_MAX_PROMPTS;
    if (state.isPro) {
      ui.quotaLabel.textContent = count + ' prompts · Unlimited Pro active';
      ui.quotaBarTrack.classList.add('hidden');
    } else {
      ui.quotaLabel.textContent = count + ' / ' + maxFree + ' Free prompts';
      ui.quotaBarTrack.classList.remove('hidden');
      const pct = Math.min(100, Math.round((count / maxFree) * 100));
      ui.quotaBarFill.style.width = pct + '%';
      ui.quotaBarFill.classList.toggle('full', count >= maxFree);
    }
  }

  function renderFolderControls() {
    const folders = state.vault.folders || [];
    if (state.activeFolder !== 'ALL' && !folders.includes(state.activeFolder)) {
      state.activeFolder = 'ALL';
    }

    ui.folderFilter.textContent = '';
    const allOpt = document.createElement('option');
    allOpt.value = 'ALL';
    allOpt.textContent = 'All Folders (' + state.vault.prompts.length + ')';
    ui.folderFilter.appendChild(allOpt);

    for (const f of folders) {
      const cnt = state.vault.prompts.filter((p) => p.folder === f).length;
      const opt = document.createElement('option');
      opt.value = f;
      opt.textContent = f + ' (' + cnt + ')';
      ui.folderFilter.appendChild(opt);
    }
    ui.folderFilter.value = state.activeFolder;

    // Also update editor folder dropdown
    const prevFolder = ui.promptFolder.value;
    ui.promptFolder.textContent = '';
    for (const f of folders) {
      const opt = document.createElement('option');
      opt.value = f;
      opt.textContent = f;
      ui.promptFolder.appendChild(opt);
    }
    if (prevFolder && folders.includes(prevFolder)) {
      ui.promptFolder.value = prevFolder;
    }
  }

  function renderPromptList() {
    ui.promptList.textContent = '';
    const filtered = Store.filterPrompts(state.vault.prompts, state.query, state.activeFolder);

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = state.query
        ? 'No prompts match "' + state.query + '".'
        : 'No prompts in this folder yet. Click "+ New" to create one.';
      ui.promptList.appendChild(empty);
      return;
    }

    for (const prompt of filtered) {
      const card = document.createElement('article');
      card.className = 'prompt-card';
      card.setAttribute('role', 'listitem');

      const top = document.createElement('div');
      top.className = 'prompt-card-top';

      const title = document.createElement('div');
      title.className = 'prompt-card-title';
      title.textContent = prompt.title;

      const badges = document.createElement('div');
      badges.className = 'prompt-badges';

      const vars = Engine.extractVariables(prompt.body);
      if (vars.length > 0) {
        const varTag = document.createElement('span');
        varTag.className = 'var-tag';
        varTag.textContent = '{{' + vars.length + '}}';
        varTag.title = vars.map((v) => '{{' + v.name + '}}').join(', ');
        badges.appendChild(varTag);
      }

      const folderTag = document.createElement('span');
      folderTag.className = 'folder-tag';
      folderTag.textContent = prompt.folder;
      badges.appendChild(folderTag);

      top.appendChild(title);
      top.appendChild(badges);

      const preview = document.createElement('div');
      preview.className = 'prompt-preview';
      preview.textContent = prompt.body;

      const actions = document.createElement('div');
      actions.className = 'prompt-card-actions';

      if (state.activeAiTabId) {
        const insertBtn = document.createElement('button');
        insertBtn.type = 'button';
        insertBtn.className = 'btn btn-primary btn-xs';
        insertBtn.textContent = 'Insert';
        insertBtn.addEventListener('click', () => handleInsertIntoTab(prompt));
        actions.appendChild(insertBtn);
      }

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn btn-secondary btn-xs';
      copyBtn.textContent = 'Copy';
      copyBtn.addEventListener('click', async () => {
        try {
          await copyToClipboard(prompt.body);
          copyBtn.textContent = 'Copied!';
          setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1200);
        } catch (_) {
          showBanner('Could not access clipboard.', 'error');
        }
      });

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-ghost btn-xs';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => openEditor(prompt));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger-ghost btn-xs';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => handleDeletePrompt(prompt));

      actions.appendChild(copyBtn);
      actions.appendChild(editBtn);
      actions.appendChild(delBtn);

      card.appendChild(top);
      card.appendChild(preview);
      card.appendChild(actions);
      ui.promptList.appendChild(card);
    }
  }

  async function handleInsertIntoTab(prompt) {
    if (!state.activeAiTabId || typeof chrome === 'undefined' || !chrome.tabs) return;
    chrome.tabs.sendMessage(
      state.activeAiTabId,
      { type: 'PROMPTKIT_INSERT_PROMPT', prompt },
      (res) => {
        if (chrome.runtime.lastError || !res || !res.ok) {
          showBanner('Open a chat on ChatGPT, Claude, or Gemini first.', 'error');
          return;
        }
        window.close();
      }
    );
  }

  function updateDetectedVarsPreview() {
    const vars = Engine.extractVariables(ui.promptBody.value);
    ui.detectedVarsList.textContent = '';
    if (vars.length === 0) {
      ui.detectedVarsWrap.classList.add('hidden');
      return;
    }
    ui.detectedVarsWrap.classList.remove('hidden');
    for (const v of vars) {
      const chip = document.createElement('span');
      chip.className = 'var-tag';
      chip.textContent = '{{' + v.name + (v.defaultValue ? ':' + v.defaultValue : '') + '}}';
      ui.detectedVarsList.appendChild(chip);
    }
  }

  function openEditor(prompt) {
    if (!prompt && !state.isPro && state.vault.prompts.length >= LM.CONFIG.FREE_MAX_PROMPTS) {
      showBanner(
        'Free tier limit reached (10/10 prompts). Upgrade to PromptKit Pro ($9 one-time) for unlimited prompts.',
        'error'
      );
      ui.licenseKeyInput.focus();
      return;
    }

    state.editingId = prompt ? prompt.id : null;
    ui.editorHeading.textContent = prompt ? 'Edit Prompt' : 'New Prompt';
    ui.promptTitle.value = prompt ? prompt.title : '';
    ui.promptShortcut.value = prompt ? (prompt.shortcut || '') : '';
    ui.promptBody.value = prompt ? prompt.body : '';

    const defaultFolder = prompt
      ? prompt.folder
      : (state.activeFolder !== 'ALL' ? state.activeFolder : (state.vault.folders[0] || 'Writing'));
    if (state.vault.folders.includes(defaultFolder)) {
      ui.promptFolder.value = defaultFolder;
    }

    updateDetectedVarsPreview();
    ui.vaultView.classList.add('hidden');
    ui.editorView.classList.remove('hidden');
    ui.promptTitle.focus();
  }

  function closeEditor() {
    state.editingId = null;
    ui.editorView.classList.add('hidden');
    ui.vaultView.classList.remove('hidden');
  }

  async function handleSavePrompt(e) {
    e.preventDefault();
    const payload = {
      title: ui.promptTitle.value,
      folder: ui.promptFolder.value,
      shortcut: ui.promptShortcut.value,
      body: ui.promptBody.value
    };

    const res = state.editingId
      ? await Store.updatePrompt(state.editingId, payload)
      : await Store.addPrompt(payload);

    if (!res.ok) {
      showBanner(res.message || 'Could not save prompt.', 'error');
      return;
    }

    const wasEdit = Boolean(state.editingId);
    closeEditor();
    await refreshData();
    showBanner(wasEdit ? 'Prompt updated.' : 'Prompt saved to vault.', 'success');
  }

  async function handleDeletePrompt(prompt) {
    const res = await Store.deletePrompt(prompt.id);
    if (!res.ok) {
      showBanner(res.message || 'Could not delete prompt.', 'error');
      return;
    }
    await refreshData();
    showBanner('Deleted "' + prompt.title + '".', 'info');
  }

  async function handleAddFolder(e) {
    e.preventDefault();
    const res = await Store.addFolder(ui.newFolderInput.value);
    if (!res.ok) {
      showBanner(res.message || 'Could not add folder.', 'error');
      return;
    }
    ui.newFolderInput.value = '';
    ui.newFolderForm.classList.add('hidden');
    state.activeFolder = res.folder;
    await refreshData();
    showBanner('Folder "' + res.folder + '" created.', 'success');
  }

  async function handleExportJson() {
    const res = await Store.exportBackupJson();
    if (!res.ok) {
      showBanner(res.message || 'JSON export requires PromptKit Pro.', 'error');
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(res.json, 'promptkit-backup-' + stamp + '.json');
    showBanner('Exported ' + res.count + ' prompts to JSON.', 'success');
  }

  async function handleImportFile(e) {
    const file = e.target.files && e.target.files[0];
    ui.importFileInput.value = '';
    if (!file) return;

    const text = await file.text();
    const res = await Store.importBackupJson(text, { mode: 'replace' });
    if (!res.ok) {
      showBanner(res.message || 'Could not import JSON backup.', 'error');
      return;
    }
    await refreshData();
    showBanner('Restored ' + res.importedCount + ' prompts from JSON backup.', 'success');
  }

  async function handleActivateLicense(e) {
    e.preventDefault();
    const key = ui.licenseKeyInput.value.trim();
    if (!key) {
      showBanner('Please enter your Gumroad license key.', 'error');
      return;
    }

    ui.activateBtn.disabled = true;
    ui.activateBtn.textContent = 'Verifying...';
    try {
      let res;
      try {
        res = await sendRuntimeMessage({ type: 'PROMPTKIT_VERIFY_LICENSE', licenseKey: key });
      } catch (_) {
        res = await LM.verifyLicenseKey(key);
      }

      if (res && res.ok) {
        ui.licenseKeyInput.value = '';
        await refreshData();
        showBanner(res.message || 'PromptKit Pro activated!', 'success');
      } else {
        showBanner((res && res.message) || 'License verification failed.', 'error');
      }
    } finally {
      ui.activateBtn.disabled = false;
      ui.activateBtn.textContent = 'Activate';
    }
  }

  async function handleReverifyLicense() {
    ui.reverifyBtn.disabled = true;
    try {
      let res;
      try {
        res = await sendRuntimeMessage({ type: 'PROMPTKIT_REVERIFY_LICENSE' });
      } catch (_) {
        res = await LM.reverifyCachedLicense({ force: true });
      }
      await refreshData();
      if (res && res.ok) {
        showBanner(res.message || 'License verified.', 'success');
      } else {
        showBanner((res && res.message) || 'License could not be verified.', 'error');
      }
    } finally {
      ui.reverifyBtn.disabled = false;
    }
  }

  async function handleDeactivateLicense() {
    try {
      await sendRuntimeMessage({ type: 'PROMPTKIT_DEACTIVATE_LICENSE' });
    } catch (_) {
      await LM.deactivateLicense();
    }
    await refreshData();
    showBanner('Pro license removed from this browser.', 'info');
  }

  function bindEvents() {
    ui.themeToggle.addEventListener('click', toggleTheme);
    ui.searchInput.addEventListener('input', () => {
      state.query = ui.searchInput.value;
      renderPromptList();
    });
    ui.folderFilter.addEventListener('change', () => {
      state.activeFolder = ui.folderFilter.value;
      renderPromptList();
    });
    ui.newPromptBtn.addEventListener('click', () => openEditor(null));
    ui.editorCancelTop.addEventListener('click', closeEditor);
    ui.editorCancelBtn.addEventListener('click', closeEditor);
    ui.promptForm.addEventListener('submit', handleSavePrompt);
    ui.promptBody.addEventListener('input', updateDetectedVarsPreview);

    ui.toggleFolderBtn.addEventListener('click', () => {
      ui.newFolderForm.classList.toggle('hidden');
      if (!ui.newFolderForm.classList.contains('hidden')) {
        ui.newFolderInput.focus();
      }
    });
    ui.cancelFolderBtn.addEventListener('click', () => {
      ui.newFolderInput.value = '';
      ui.newFolderForm.classList.add('hidden');
    });
    ui.newFolderForm.addEventListener('submit', handleAddFolder);

    ui.exportJsonBtn.addEventListener('click', handleExportJson);
    ui.importJsonBtn.addEventListener('click', async () => {
      const access = await LM.checkFeatureAccess('json_backup');
      if (!access.allowed) {
        showBanner(access.message || 'JSON import requires PromptKit Pro.', 'error');
        return;
      }
      ui.importFileInput.click();
    });
    ui.importFileInput.addEventListener('change', handleImportFile);

    ui.licenseForm.addEventListener('submit', handleActivateLicense);
    ui.reverifyBtn.addEventListener('click', handleReverifyLicense);
    ui.deactivateBtn.addEventListener('click', handleDeactivateLicense);
  }

  async function bootstrap() {
    bindEvents();
    await Promise.all([initTheme(), detectActiveAiTab()]);
    await refreshData();
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})();
