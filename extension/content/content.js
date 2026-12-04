/**
 * PromptKit — Content Script for chatgpt.com, claude.ai, and gemini.google.com
 * - Listens for `/p` slash trigger inside textarea / ProseMirror / Quill contenteditable editors
 *   and `Alt+P` global shortcut.
 * - Renders an isolated Shadow DOM Command Palette near the cursor/input box with:
 *   * Instant search & folder pills
 *   * Full keyboard navigation (ArrowUp/ArrowDown/Enter/Escape/Tab)
 *   * Instant {{variable}} mini-form with live preview (Pro) or upgrade prompt + raw insert (Free)
 *   * Safe InputEvent / Selection API insertion into React / ProseMirror / Quill editors
 */
(function (root) {
  'use strict';

  const PK = root.PromptKit;
  if (!PK || !PK.EditorInjector || !PK.TemplateEngine || !PK.PromptStore || !PK.LicenseManager) {
    return;
  }

  const OVERLAY_ID = PK.EditorInjector.OVERLAY_ROOT_ID;

  function detectHostDarkTheme() {
    try {
      const htmlEl = document.documentElement;
      if (htmlEl.classList.contains('dark') || htmlEl.getAttribute('data-theme') === 'dark') {
        return true;
      }
      const bg = getComputedStyle(document.body).backgroundColor;
      const match = bg && bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (match) {
        const lum = 0.2126 * Number(match[1]) + 0.7152 * Number(match[2]) + 0.0722 * Number(match[3]);
        return lum < 128;
      }
    } catch (_) {
      // Ignore
    }
    return Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  }

  const PALETTE_STYLES = `
    :host {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Malgun Gothic", sans-serif;
    }

    .pk-backdrop {
      position: fixed;
      inset: 0;
      z-index: 2147483645;
      background: transparent;
      pointer-events: auto;
    }

    .pk-panel {
      position: fixed;
      z-index: 2147483646;
      width: 440px;
      max-width: calc(100vw - 24px);
      max-height: min(490px, calc(100vh - 28px));
      display: flex;
      flex-direction: column;
      border-radius: 14px;
      overflow: hidden;
      pointer-events: auto;
      font-size: 13px;
      line-height: 1.45;
      color: var(--pk-text);
      background: var(--pk-bg);
      border: 1px solid var(--pk-border);
      box-shadow: var(--pk-shadow);
      --pk-bg: #ffffff;
      --pk-surface: #f8fafc;
      --pk-hover: #f1f5f9;
      --pk-active: #eef2ff;
      --pk-active-border: #6366f1;
      --pk-border: #e2e8f0;
      --pk-text: #0f172a;
      --pk-muted: #64748b;
      --pk-accent: #4f46e5;
      --pk-accent-hover: #4338ca;
      --pk-pill-bg: #f1f5f9;
      --pk-pill-text: #475569;
      --pk-var-bg: #eef2ff;
      --pk-var-text: #4338ca;
      --pk-pro-bg: #fef3c7;
      --pk-pro-text: #92400e;
      --pk-shadow: 0 18px 48px rgba(15, 23, 42, 0.22), 0 4px 12px rgba(15, 23, 42, 0.08);
    }

    .pk-panel.dark {
      --pk-bg: #111827;
      --pk-surface: #1e293b;
      --pk-hover: #1f2937;
      --pk-active: rgba(99, 102, 241, 0.22);
      --pk-active-border: #818cf8;
      --pk-border: #334155;
      --pk-text: #f8fafc;
      --pk-muted: #94a3b8;
      --pk-accent: #6366f1;
      --pk-accent-hover: #4f46e5;
      --pk-pill-bg: #1e293b;
      --pk-pill-text: #cbd5e1;
      --pk-var-bg: rgba(99, 102, 241, 0.22);
      --pk-var-text: #c7d2fe;
      --pk-pro-bg: rgba(245, 158, 11, 0.2);
      --pk-pro-text: #fcd34d;
      --pk-shadow: 0 22px 54px rgba(0, 0, 0, 0.58), 0 4px 16px rgba(0, 0, 0, 0.4);
    }

    * {
      box-sizing: border-box;
    }

    .pk-header {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 12px;
      border-bottom: 1px solid var(--pk-border);
      background: var(--pk-bg);
    }

    .pk-logo {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      height: 24px;
      padding: 0 7px;
      border-radius: 6px;
      background: linear-gradient(135deg, #4f46e5, #7c3aed);
      color: #ffffff;
      font-weight: 700;
      font-size: 11px;
      letter-spacing: -0.02em;
      flex-shrink: 0;
    }

    .pk-search {
      flex: 1;
      border: none;
      outline: none;
      background: transparent;
      color: var(--pk-text);
      font-size: 13.5px;
      font-family: inherit;
      min-width: 0;
    }

    .pk-search::placeholder {
      color: var(--pk-muted);
    }

    .pk-kbd {
      font-size: 10px;
      font-weight: 600;
      color: var(--pk-muted);
      background: var(--pk-surface);
      border: 1px solid var(--pk-border);
      border-radius: 5px;
      padding: 2px 5px;
      flex-shrink: 0;
    }

    .pk-folders {
      display: flex;
      align-items: center;
      gap: 5px;
      padding: 7px 12px;
      border-bottom: 1px solid var(--pk-border);
      background: var(--pk-surface);
      overflow-x: auto;
      scrollbar-width: none;
    }

    .pk-folders::-webkit-scrollbar {
      display: none;
    }

    .pk-folder-pill {
      border: 1px solid var(--pk-border);
      background: var(--pk-bg);
      color: var(--pk-pill-text);
      font-family: inherit;
      font-size: 11px;
      font-weight: 600;
      padding: 3px 9px;
      border-radius: 999px;
      cursor: pointer;
      white-space: nowrap;
      transition: background 0.12s, color 0.12s, border-color 0.12s;
    }

    .pk-folder-pill.active {
      background: var(--pk-accent);
      color: #ffffff;
      border-color: var(--pk-accent);
    }

    .pk-list {
      overflow-y: auto;
      padding: 6px;
      flex: 1;
      min-height: 120px;
      max-height: 290px;
    }

    .pk-item {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 8px 10px;
      border-radius: 9px;
      border: 1px solid transparent;
      cursor: pointer;
      transition: background 0.1s;
    }

    .pk-item:hover {
      background: var(--pk-hover);
    }

    .pk-item.selected {
      background: var(--pk-active);
      border-color: var(--pk-active-border);
    }

    .pk-item-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .pk-item-title {
      font-weight: 600;
      font-size: 13px;
      color: var(--pk-text);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .pk-item-meta {
      display: flex;
      align-items: center;
      gap: 5px;
      flex-shrink: 0;
    }

    .pk-tag {
      font-size: 10px;
      font-weight: 600;
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--pk-pill-bg);
      color: var(--pk-pill-text);
    }

    .pk-var-chip {
      font-size: 10px;
      font-weight: 600;
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--pk-var-bg);
      color: var(--pk-var-text);
    }

    .pk-pro-chip {
      font-size: 9.5px;
      font-weight: 700;
      padding: 1px 5px;
      border-radius: 999px;
      background: var(--pk-pro-bg);
      color: var(--pk-pro-text);
      letter-spacing: 0.03em;
    }

    .pk-item-preview {
      font-size: 11.5px;
      color: var(--pk-muted);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .pk-empty {
      padding: 28px 16px;
      text-align: center;
      color: var(--pk-muted);
      font-size: 12.5px;
    }

    .pk-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 7px 12px;
      border-top: 1px solid var(--pk-border);
      background: var(--pk-surface);
      font-size: 11px;
      color: var(--pk-muted);
    }

    .pk-hints {
      display: flex;
      align-items: center;
      gap: 9px;
    }

    /* Variable Mini-Form View */
    .pk-var-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 10px 12px;
      border-bottom: 1px solid var(--pk-border);
    }

    .pk-back-btn {
      border: 1px solid var(--pk-border);
      background: var(--pk-surface);
      color: var(--pk-text);
      font-family: inherit;
      font-size: 11.5px;
      font-weight: 600;
      padding: 4px 8px;
      border-radius: 7px;
      cursor: pointer;
    }

    .pk-var-title {
      flex: 1;
      font-weight: 700;
      font-size: 13px;
      color: var(--pk-text);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .pk-var-body {
      padding: 12px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 10px;
      max-height: 350px;
    }

    .pk-field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .pk-label {
      font-size: 11.5px;
      font-weight: 600;
      color: var(--pk-text);
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .pk-label code {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 10.5px;
      color: var(--pk-var-text);
      background: var(--pk-var-bg);
      padding: 1px 5px;
      border-radius: 4px;
    }

    .pk-input,
    .pk-textarea {
      width: 100%;
      border: 1px solid var(--pk-border);
      background: var(--pk-surface);
      color: var(--pk-text);
      border-radius: 8px;
      padding: 7px 9px;
      font-family: inherit;
      font-size: 12.5px;
      outline: none;
      transition: border-color 0.12s;
    }

    .pk-input:focus,
    .pk-textarea:focus {
      border-color: var(--pk-accent);
      background: var(--pk-bg);
    }

    .pk-textarea {
      resize: vertical;
      min-height: 54px;
    }

    .pk-preview-box {
      border: 1px solid var(--pk-border);
      background: var(--pk-surface);
      border-radius: 8px;
      padding: 8px 10px;
      font-size: 11.5px;
      color: var(--pk-muted);
      white-space: pre-wrap;
      max-height: 92px;
      overflow-y: auto;
    }

    .pk-preview-label {
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--pk-muted);
      margin-bottom: 3px;
    }

    .pk-actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
      padding: 10px 12px;
      border-top: 1px solid var(--pk-border);
      background: var(--pk-surface);
    }

    .pk-btn {
      border: 1px solid var(--pk-border);
      background: var(--pk-bg);
      color: var(--pk-text);
      font-family: inherit;
      font-size: 12px;
      font-weight: 600;
      padding: 6px 12px;
      border-radius: 8px;
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
    }

    .pk-btn-primary {
      background: var(--pk-accent);
      border-color: var(--pk-accent);
      color: #ffffff;
    }

    .pk-btn-primary:hover {
      background: var(--pk-accent-hover);
    }

    .pk-btn-pro {
      background: linear-gradient(135deg, #f59e0b, #d97706);
      border-color: #d97706;
      color: #ffffff;
    }

    .pk-gate-card {
      border: 1px solid rgba(245, 158, 11, 0.45);
      background: var(--pk-pro-bg);
      color: var(--pk-pro-text);
      border-radius: 10px;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .pk-gate-title {
      font-weight: 700;
      font-size: 13px;
    }

    .pk-gate-desc {
      font-size: 12px;
      line-height: 1.45;
    }

    .pk-var-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }

    .pk-toast {
      position: fixed;
      bottom: 22px;
      right: 22px;
      z-index: 2147483647;
      padding: 8px 13px;
      border-radius: 10px;
      background: #0f172a;
      color: #f8fafc;
      font-size: 12px;
      font-weight: 600;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.32);
      pointer-events: none;
      opacity: 0;
      transform: translateY(6px);
      transition: opacity 0.16s, transform 0.16s;
    }

    .pk-toast.show {
      opacity: 1;
      transform: translateY(0);
    }
  `;

  function createContentController(deps) {
    const opts = deps || {};
    const store = opts.promptStore || PK.PromptStore;
    const licenseMgr = opts.licenseManager || PK.LicenseManager;
    const injector = opts.editorInjector || PK.EditorInjector;
    const engine = opts.templateEngine || PK.TemplateEngine;

    let overlayHost = null;
    let shadowRoot = null;
    let toastEl = null;
    let toastTimer = null;

    const state = {
      open: false,
      view: 'list', // 'list' | 'variables' | 'pro_gate'
      editorCtx: null,
      prompts: [],
      folders: [],
      isPro: false,
      query: '',
      activeFolder: 'ALL',
      selectedIndex: 0,
      selectedPrompt: null,
      variables: [],
      varValues: {}
    };

    function ensureOverlay() {
      if (overlayHost && document.body && document.body.contains(overlayHost)) {
        return;
      }
      overlayHost = document.createElement('div');
      overlayHost.id = OVERLAY_ID;
      (document.body || document.documentElement).appendChild(overlayHost);
      shadowRoot = overlayHost.attachShadow({ mode: 'open' });

      const style = document.createElement('style');
      style.textContent = PALETTE_STYLES;
      shadowRoot.appendChild(style);

      toastEl = document.createElement('div');
      toastEl.className = 'pk-toast';
      shadowRoot.appendChild(toastEl);
    }

    function showToast(msg) {
      ensureOverlay();
      toastEl.textContent = msg;
      toastEl.classList.add('show');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toastEl.classList.remove('show');
      }, 2200);
    }

    function clearPaletteNodes() {
      if (!shadowRoot) return;
      const oldBackdrop = shadowRoot.querySelector('.pk-backdrop');
      const oldPanel = shadowRoot.querySelector('.pk-panel');
      if (oldBackdrop) oldBackdrop.remove();
      if (oldPanel) oldPanel.remove();
    }

    function computePanelPosition(anchorRect) {
      const panelWidth = Math.min(440, Math.max(280, window.innerWidth - 24));
      const estHeight = 390;
      const margin = 12;

      if (!anchorRect || (anchorRect.width === 0 && anchorRect.height === 0 && anchorRect.top === 0 && anchorRect.left === 0)) {
        return {
          left: Math.max(margin, Math.round((window.innerWidth - panelWidth) / 2)),
          top: Math.max(margin, Math.round(window.innerHeight * 0.22))
        };
      }

      let left = Math.round(anchorRect.left);
      if (left + panelWidth > window.innerWidth - margin) {
        left = window.innerWidth - panelWidth - margin;
      }
      if (left < margin) left = margin;

      // Prefer opening ABOVE the chat composer if near the bottom half of the screen
      const spaceBelow = window.innerHeight - anchorRect.bottom - margin;
      const spaceAbove = anchorRect.top - margin;
      let top;
      if (spaceBelow >= 280 || spaceBelow >= spaceAbove) {
        top = Math.min(window.innerHeight - estHeight - margin, Math.round(anchorRect.bottom + 8));
      } else {
        top = Math.max(margin, Math.round(anchorRect.top - estHeight - 8));
      }
      if (top < margin) top = margin;

      return { left, top };
    }

    function getFilteredPrompts() {
      return store.filterPrompts(state.prompts, state.query, state.activeFolder);
    }

    function closePalette(refocusEditor) {
      state.open = false;
      state.view = 'list';
      state.selectedPrompt = null;
      state.variables = [];
      state.varValues = {};
      clearPaletteNodes();
      if (refocusEditor && state.editorCtx && state.editorCtx.editor) {
        try {
          state.editorCtx.editor.focus();
        } catch (_) {
          // Ignore
        }
      }
    }

    function finalizeInsert(text, promptTitle, promptId) {
      const targetCtx = state.editorCtx || (injector.findPrimaryEditor() ? injector.captureEditorContext(injector.findPrimaryEditor(), 'shortcut') : null);
      closePalette(false);
      if (!targetCtx) {
        showToast('Click into an AI chat box first');
        return { ok: false, error: 'no_editor' };
      }

      const res = injector.insertText(targetCtx, text);
      if (res.ok) {
        if (promptId) {
          store.recordUsage(promptId).catch(() => {});
        }
        showToast('Inserted "' + (promptTitle || 'Prompt') + '"');
      } else {
        showToast('Could not insert prompt into this input');
      }
      return res;
    }

    function handleSelectPrompt(prompt) {
      if (!prompt) return;
      const vars = engine.extractVariables(prompt.body);
      if (vars.length === 0) {
        finalizeInsert(prompt.body, prompt.title, prompt.id);
        return;
      }

      state.selectedPrompt = prompt;
      state.variables = vars;
      state.varValues = {};
      for (const v of vars) {
        state.varValues[v.name] = v.defaultValue || '';
      }

      if (state.isPro) {
        state.view = 'variables';
      } else {
        state.view = 'pro_gate';
      }
      renderPalette();
    }

    function renderListView(panel) {
      const header = document.createElement('div');
      header.className = 'pk-header';

      const logo = document.createElement('span');
      logo.className = 'pk-logo';
      logo.textContent = '/p';

      const search = document.createElement('input');
      search.type = 'text';
      search.className = 'pk-search';
      search.placeholder = 'Search prompts by title, folder, or keyword...';
      search.value = state.query;
      search.setAttribute('aria-label', 'Search prompts');

      const escKbd = document.createElement('span');
      escKbd.className = 'pk-kbd';
      escKbd.textContent = 'ESC';

      header.appendChild(logo);
      header.appendChild(search);
      header.appendChild(escKbd);
      panel.appendChild(header);

      // Folder pills
      const foldersBar = document.createElement('div');
      foldersBar.className = 'pk-folders';
      const folderNames = ['ALL'].concat(state.folders);
      for (const fname of folderNames) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pk-folder-pill' + (state.activeFolder === fname ? ' active' : '');
        btn.textContent = fname === 'ALL' ? 'All' : fname;
        btn.addEventListener('click', () => {
          state.activeFolder = fname;
          state.selectedIndex = 0;
          renderListItems(listEl);
          updateFolderPills(foldersBar);
          search.focus();
        });
        foldersBar.appendChild(btn);
      }
      panel.appendChild(foldersBar);

      // Prompt list container
      const listEl = document.createElement('div');
      listEl.className = 'pk-list';
      listEl.setAttribute('role', 'listbox');
      panel.appendChild(listEl);
      renderListItems(listEl);

      // Footer
      const footer = document.createElement('div');
      footer.className = 'pk-footer';

      const hints = document.createElement('div');
      hints.className = 'pk-hints';
      hints.textContent = '↑↓ Move · ↵ Select · Tab Folder · Esc Close';

      const tier = document.createElement('span');
      tier.textContent = state.isPro
        ? 'PromptKit PRO'
        : state.prompts.length + '/' + licenseMgr.CONFIG.FREE_MAX_PROMPTS + ' Free';

      footer.appendChild(hints);
      footer.appendChild(tier);
      panel.appendChild(footer);

      search.addEventListener('input', () => {
        state.query = search.value;
        state.selectedIndex = 0;
        renderListItems(listEl);
      });

      panel.addEventListener('keydown', (e) => {
        e.stopPropagation();
        const filtered = getFilteredPrompts();
        if (e.key === 'Escape') {
          e.preventDefault();
          closePalette(true);
          return;
        }
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (filtered.length > 0) {
            state.selectedIndex = (state.selectedIndex + 1) % filtered.length;
            renderListItems(listEl);
          }
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (filtered.length > 0) {
            state.selectedIndex = (state.selectedIndex - 1 + filtered.length) % filtered.length;
            renderListItems(listEl);
          }
          return;
        }
        if (e.key === 'Tab') {
          e.preventDefault();
          const allF = ['ALL'].concat(state.folders);
          const idx = allF.indexOf(state.activeFolder);
          state.activeFolder = allF[(idx + 1) % allF.length];
          state.selectedIndex = 0;
          renderListItems(listEl);
          updateFolderPills(foldersBar);
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          const chosen = filtered[state.selectedIndex] || filtered[0];
          if (chosen) handleSelectPrompt(chosen);
        }
      });

      setTimeout(() => search.focus(), 0);
    }

    function updateFolderPills(foldersBar) {
      const pills = foldersBar.querySelectorAll('.pk-folder-pill');
      const folderNames = ['ALL'].concat(state.folders);
      pills.forEach((pill, i) => {
        pill.classList.toggle('active', folderNames[i] === state.activeFolder);
      });
    }

    function renderListItems(listEl) {
      listEl.textContent = '';
      const filtered = getFilteredPrompts();
      if (state.selectedIndex >= filtered.length) {
        state.selectedIndex = Math.max(0, filtered.length - 1);
      }

      if (filtered.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'pk-empty';
        empty.textContent = 'No matching prompts found. Add new prompts in the PromptKit toolbar popup.';
        listEl.appendChild(empty);
        return;
      }

      filtered.forEach((prompt, idx) => {
        const item = document.createElement('div');
        item.className = 'pk-item' + (idx === state.selectedIndex ? ' selected' : '');
        item.setAttribute('role', 'option');
        item.setAttribute('data-prompt-id', prompt.id);

        const top = document.createElement('div');
        top.className = 'pk-item-top';

        const title = document.createElement('span');
        title.className = 'pk-item-title';
        title.textContent = prompt.title;

        const meta = document.createElement('div');
        meta.className = 'pk-item-meta';

        const vars = engine.extractVariables(prompt.body);
        if (vars.length > 0) {
          const varChip = document.createElement('span');
          varChip.className = 'pk-var-chip';
          varChip.textContent = '{{' + vars.length + (vars.length === 1 ? ' var' : ' vars') + '}}';
          meta.appendChild(varChip);
          if (!state.isPro) {
            const proChip = document.createElement('span');
            proChip.className = 'pk-pro-chip';
            proChip.textContent = 'PRO';
            meta.appendChild(proChip);
          }
        }

        const folderTag = document.createElement('span');
        folderTag.className = 'pk-tag';
        folderTag.textContent = prompt.folder;
        meta.appendChild(folderTag);

        top.appendChild(title);
        top.appendChild(meta);

        const preview = document.createElement('div');
        preview.className = 'pk-item-preview';
        preview.textContent = prompt.body.replace(/\s+/g, ' ').slice(0, 110);

        item.appendChild(top);
        item.appendChild(preview);

        item.addEventListener('mouseenter', () => {
          if (state.selectedIndex !== idx) {
            state.selectedIndex = idx;
            const siblings = listEl.querySelectorAll('.pk-item');
            siblings.forEach((s, i) => s.classList.toggle('selected', i === idx));
          }
        });
        item.addEventListener('click', () => handleSelectPrompt(prompt));

        listEl.appendChild(item);

        if (idx === state.selectedIndex && typeof item.scrollIntoView === 'function') {
          item.scrollIntoView({ block: 'nearest' });
        }
      });
    }

    function renderVariableFormView(panel) {
      const prompt = state.selectedPrompt;
      const header = document.createElement('div');
      header.className = 'pk-var-header';

      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'pk-back-btn';
      backBtn.textContent = '← Back';
      backBtn.addEventListener('click', () => {
        state.view = 'list';
        renderPalette();
      });

      const title = document.createElement('div');
      title.className = 'pk-var-title';
      title.textContent = prompt.title;

      const badge = document.createElement('span');
      badge.className = 'pk-var-chip';
      badge.textContent = state.variables.length + ' variables';

      header.appendChild(backBtn);
      header.appendChild(title);
      header.appendChild(badge);
      panel.appendChild(header);

      const formBody = document.createElement('div');
      formBody.className = 'pk-var-body';

      const inputs = [];
      const previewEl = document.createElement('div');
      previewEl.className = 'pk-preview-box';

      function refreshPreview() {
        previewEl.textContent = engine.renderTemplate(prompt.body, state.varValues, { keepUnfilled: true });
      }

      state.variables.forEach((v, idx) => {
        const field = document.createElement('div');
        field.className = 'pk-field';

        const label = document.createElement('label');
        label.className = 'pk-label';
        const labelSpan = document.createElement('span');
        labelSpan.textContent = v.label;
        const code = document.createElement('code');
        code.textContent = '{{' + v.name + '}}';
        label.appendChild(labelSpan);
        label.appendChild(code);

        const control = v.multiline ? document.createElement('textarea') : document.createElement('input');
        if (!v.multiline) control.type = 'text';
        control.className = v.multiline ? 'pk-textarea' : 'pk-input';
        control.placeholder = v.defaultValue ? 'Default: ' + v.defaultValue : 'Enter ' + v.label.toLowerCase() + '...';
        control.value = state.varValues[v.name] || '';
        control.setAttribute('data-var-name', v.name);

        control.addEventListener('input', () => {
          state.varValues[v.name] = control.value;
          refreshPreview();
        });

        control.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Escape') {
            e.preventDefault();
            closePalette(true);
            return;
          }
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || !v.multiline)) {
            e.preventDefault();
            if (!e.ctrlKey && !e.metaKey && idx < inputs.length - 1) {
              inputs[idx + 1].focus();
            } else {
              submitVariables();
            }
          }
        });

        inputs.push(control);
        field.appendChild(label);
        field.appendChild(control);
        formBody.appendChild(field);
      });

      const previewWrap = document.createElement('div');
      const previewLabel = document.createElement('div');
      previewLabel.className = 'pk-preview-label';
      previewLabel.textContent = 'Live Preview';
      previewWrap.appendChild(previewLabel);
      previewWrap.appendChild(previewEl);
      formBody.appendChild(previewWrap);
      refreshPreview();

      panel.appendChild(formBody);

      function submitVariables() {
        const rendered = engine.renderTemplate(prompt.body, state.varValues, { keepUnfilled: false });
        finalizeInsert(rendered, prompt.title, prompt.id);
      }

      const actions = document.createElement('div');
      actions.className = 'pk-actions';

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'pk-btn';
      cancelBtn.textContent = 'Cancel';
      cancelBtn.addEventListener('click', () => closePalette(true));

      const insertBtn = document.createElement('button');
      insertBtn.type = 'button';
      insertBtn.className = 'pk-btn pk-btn-primary';
      insertBtn.setAttribute('data-action', 'insert-filled');
      insertBtn.textContent = 'Insert Prompt (↵)';
      insertBtn.addEventListener('click', submitVariables);

      actions.appendChild(cancelBtn);
      actions.appendChild(insertBtn);
      panel.appendChild(actions);

      if (inputs[0]) {
        setTimeout(() => {
          inputs[0].focus();
          if (typeof inputs[0].select === 'function') inputs[0].select();
        }, 0);
      }
    }

    function renderProGateView(panel) {
      const prompt = state.selectedPrompt;
      const header = document.createElement('div');
      header.className = 'pk-var-header';

      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'pk-back-btn';
      backBtn.textContent = '← Back';
      backBtn.addEventListener('click', () => {
        state.view = 'list';
        renderPalette();
      });

      const title = document.createElement('div');
      title.className = 'pk-var-title';
      title.textContent = prompt.title;

      const proChip = document.createElement('span');
      proChip.className = 'pk-pro-chip';
      proChip.textContent = 'PRO FEATURE';

      header.appendChild(backBtn);
      header.appendChild(title);
      header.appendChild(proChip);
      panel.appendChild(header);

      const body = document.createElement('div');
      body.className = 'pk-var-body';

      const gate = document.createElement('div');
      gate.className = 'pk-gate-card';

      const gateTitle = document.createElement('div');
      gateTitle.className = 'pk-gate-title';
      gateTitle.textContent = 'Unlock Instant {{Variable}} Mini-Forms with PromptKit Pro';

      const gateDesc = document.createElement('div');
      gateDesc.className = 'pk-gate-desc';
      gateDesc.textContent =
        'This prompt contains dynamic placeholders. Upgrade once ($9 one-time via Gumroad) to fill variables interactively right inside ChatGPT, Claude & Gemini — plus unlimited prompts, folders, and JSON backup.';

      const pills = document.createElement('div');
      pills.className = 'pk-var-pills';
      for (const v of state.variables) {
        const p = document.createElement('span');
        p.className = 'pk-var-chip';
        p.textContent = '{{' + v.name + '}}';
        pills.appendChild(p);
      }

      gate.appendChild(gateTitle);
      gate.appendChild(gateDesc);
      gate.appendChild(pills);
      body.appendChild(gate);

      const previewLabel = document.createElement('div');
      previewLabel.className = 'pk-preview-label';
      previewLabel.textContent = 'Template Preview';
      const previewEl = document.createElement('div');
      previewEl.className = 'pk-preview-box';
      previewEl.textContent = prompt.body;
      body.appendChild(previewLabel);
      body.appendChild(previewEl);

      panel.appendChild(body);

      const actions = document.createElement('div');
      actions.className = 'pk-actions';

      const rawBtn = document.createElement('button');
      rawBtn.type = 'button';
      rawBtn.className = 'pk-btn';
      rawBtn.setAttribute('data-action', 'insert-raw');
      rawBtn.textContent = 'Insert Raw Template';
      rawBtn.addEventListener('click', () => {
        finalizeInsert(prompt.body, prompt.title, prompt.id);
      });

      const upgradeLink = document.createElement('a');
      upgradeLink.className = 'pk-btn pk-btn-pro';
      upgradeLink.href = licenseMgr.CONFIG.GUMROAD_CHECKOUT_URL;
      upgradeLink.target = '_blank';
      upgradeLink.rel = 'noopener noreferrer';
      upgradeLink.textContent = 'Unlock Pro ($9)';

      actions.appendChild(rawBtn);
      actions.appendChild(upgradeLink);
      panel.appendChild(actions);

      panel.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Escape') {
          e.preventDefault();
          closePalette(true);
        }
      });
    }

    function renderPalette() {
      ensureOverlay();
      clearPaletteNodes();

      const backdrop = document.createElement('div');
      backdrop.className = 'pk-backdrop';
      backdrop.addEventListener('mousedown', (e) => {
        e.preventDefault();
        closePalette(true);
      });

      const panel = document.createElement('div');
      panel.className = 'pk-panel' + (detectHostDarkTheme() ? ' dark' : '');
      panel.setAttribute('data-view', state.view);

      const pos = computePanelPosition(state.editorCtx && state.editorCtx.anchorRect);
      panel.style.left = pos.left + 'px';
      panel.style.top = pos.top + 'px';

      if (state.view === 'variables') {
        renderVariableFormView(panel);
      } else if (state.view === 'pro_gate') {
        renderProGateView(panel);
      } else {
        renderListView(panel);
      }

      shadowRoot.appendChild(backdrop);
      shadowRoot.appendChild(panel);
    }

    async function openPalette(editor, mode, preselectedPrompt) {
      const target = editor || injector.findPrimaryEditor();
      state.editorCtx = target ? injector.captureEditorContext(target, mode || 'shortcut') : null;

      const [vault, license] = await Promise.all([
        store.getVault(),
        licenseMgr.getLicenseState()
      ]);

      state.prompts = vault.prompts || [];
      state.folders = vault.folders || [];
      state.isPro = Boolean(license && license.active && license.tier === 'pro');
      state.query = '';
      state.activeFolder = 'ALL';
      state.selectedIndex = 0;
      state.open = true;

      if (preselectedPrompt) {
        handleSelectPrompt(preselectedPrompt);
        if (state.open) {
          // handleSelectPrompt opened variables or pro_gate view
          return;
        }
        return;
      }

      state.view = 'list';
      renderPalette();
    }

    function onDocumentInput(e) {
      if (state.open) return;
      const target = injector.resolveEditableTarget(e.target);
      if (!target) return;
      if (injector.detectSlashTrigger(target)) {
        openPalette(target, 'slash').catch(() => {});
      }
    }

    function onDocumentKeydown(e) {
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'p' || e.key === 'P' || e.code === 'KeyP')) {
        e.preventDefault();
        e.stopPropagation();
        if (state.open) {
          closePalette(true);
          return;
        }
        const active = injector.resolveEditableTarget(document.activeElement) || injector.findPrimaryEditor();
        openPalette(active, 'shortcut').catch(() => {});
      }
    }

    function attach() {
      document.addEventListener('input', onDocumentInput, true);
      document.addEventListener('keydown', onDocumentKeydown, true);

      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
        chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
          if (!message || !message.type) return false;
          if (message.type === 'PROMPTKIT_PING') {
            sendResponse({ ok: true, hasEditor: Boolean(injector.findPrimaryEditor()) });
            return false;
          }
          if (message.type === 'PROMPTKIT_INSERT_PROMPT' && message.prompt) {
            const editor = injector.findPrimaryEditor();
            if (!editor) {
              sendResponse({ ok: false, error: 'no_editor', message: 'No active AI chat input found on this tab.' });
              return false;
            }
            openPalette(editor, 'shortcut', message.prompt)
              .then(() => sendResponse({ ok: true }))
              .catch((err) => sendResponse({ ok: false, error: err.message }));
            return true;
          }
          return false;
        });
      }
    }

    function detach() {
      document.removeEventListener('input', onDocumentInput, true);
      document.removeEventListener('keydown', onDocumentKeydown, true);
      closePalette(false);
    }

    return {
      attach,
      detach,
      openPalette,
      closePalette,
      getState: () => Object.assign({}, state),
      getShadowRoot: () => shadowRoot
    };
  }

  PK.createContentController = createContentController;

  // Auto-attach on real browser pages (skip auto-attach if test harness explicitly disables it)
  if (!root.__PROMPTKIT_DISABLE_AUTO_ATTACH__) {
    const controller = createContentController();
    PK.ContentController = controller;
    controller.attach();
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
