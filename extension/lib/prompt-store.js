/**
 * PromptKit — Local Prompt Vault & Folder Store (chrome.storage.local)
 * - Auto-preloads 5 practical starter prompts on first install.
 * - Enforces Free tier limits (max 10 prompts, max 3 folders) and unlocks unlimited storage
 *   plus full JSON backup/restore when Pro is active.
 */
(function (root) {
  'use strict';

  const ns = (root.PromptKit = root.PromptKit || {});

  const STORAGE_KEYS = {
    VAULT: 'promptkit_vault_v1'
  };

  function generateId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return 'pk_' + crypto.randomUUID().slice(0, 12);
    }
    return 'pk_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function normalizeFolderName(name) {
    return String(name || '').trim().replace(/\s+/g, ' ').slice(0, 32);
  }

  function normalizePromptInput(input, fallbackFolder) {
    const title = String(input && input.title ? input.title : '').trim().slice(0, 100);
    const body = String(input && input.body ? input.body : '').trim();
    const folder = normalizeFolderName((input && input.folder) || fallbackFolder || 'Writing') || 'Writing';
    const shortcut = String(input && input.shortcut ? input.shortcut : '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 24);
    return { title, body, folder, shortcut };
  }

  function createPromptStore(deps) {
    const opts = deps || {};
    const LM = opts.licenseManager || ns.LicenseManager;
    const storage = opts.storage || (LM && LM.createDefaultStorageAdapter ? LM.createDefaultStorageAdapter() : null);
    const nowFn = opts.nowFn || (() => new Date());

    if (!storage) {
      throw new Error('PromptStore requires a storage adapter');
    }

    async function readRawVault() {
      const data = await storage.get([STORAGE_KEYS.VAULT]);
      return data[STORAGE_KEYS.VAULT] || null;
    }

    async function writeRawVault(vault) {
      await storage.set({ [STORAGE_KEYS.VAULT]: vault });
      return vault;
    }

    async function ensureInitialized() {
      const existing = await readRawVault();
      if (existing && existing.seeded === true && Array.isArray(existing.prompts)) {
        if (!Array.isArray(existing.folders) || existing.folders.length === 0) {
          existing.folders = (ns.StarterPrompts && ns.StarterPrompts.STARTER_FOLDERS
            ? ns.StarterPrompts.STARTER_FOLDERS.slice()
            : ['Writing', 'Productivity', 'Engineering']);
          await writeRawVault(existing);
        }
        return existing;
      }

      const nowIso = nowFn().toISOString();
      const starters = ns.StarterPrompts ? ns.StarterPrompts.createStarterPrompts(nowIso) : [];
      const folders = ns.StarterPrompts ? ns.StarterPrompts.STARTER_FOLDERS.slice() : ['Writing', 'Productivity', 'Engineering'];

      const initialVault = {
        schemaVersion: 1,
        seeded: true,
        updatedAt: nowIso,
        folders,
        prompts: starters
      };
      await writeRawVault(initialVault);
      return initialVault;
    }

    async function getVault() {
      const vault = await ensureInitialized();
      return {
        schemaVersion: vault.schemaVersion || 1,
        seeded: true,
        updatedAt: vault.updatedAt,
        folders: vault.folders.slice(),
        prompts: vault.prompts.map((p) => Object.assign({}, p))
      };
    }

    async function addFolder(rawName) {
      const name = normalizeFolderName(rawName);
      if (!name) {
        return { ok: false, error: 'empty_folder', message: 'Please enter a folder name.' };
      }

      const vault = await ensureInitialized();
      const exists = vault.folders.some((f) => f.toLowerCase() === name.toLowerCase());
      if (exists) {
        return { ok: false, error: 'duplicate_folder', message: 'That folder already exists.' };
      }

      const access = await LM.checkFeatureAccess('create_folder', { folderCount: vault.folders.length });
      if (!access.allowed) {
        return {
          ok: false,
          error: access.reason || 'free_folder_limit',
          proRequired: true,
          message: access.message
        };
      }

      vault.folders.push(name);
      vault.updatedAt = nowFn().toISOString();
      await writeRawVault(vault);
      return { ok: true, folder: name, folders: vault.folders.slice() };
    }

    async function deleteFolder(folderName) {
      const target = normalizeFolderName(folderName);
      const vault = await ensureInitialized();
      if (vault.folders.length <= 1) {
        return { ok: false, error: 'last_folder', message: 'You must keep at least one folder.' };
      }
      const nextFolders = vault.folders.filter((f) => f !== target);
      if (nextFolders.length === vault.folders.length) {
        return { ok: false, error: 'not_found', message: 'Folder not found.' };
      }
      const fallback = nextFolders[0];
      vault.folders = nextFolders;
      vault.prompts = vault.prompts.map((p) =>
        p.folder === target ? Object.assign({}, p, { folder: fallback, updatedAt: nowFn().toISOString() }) : p
      );
      vault.updatedAt = nowFn().toISOString();
      await writeRawVault(vault);
      return { ok: true, folders: vault.folders.slice(), fallbackFolder: fallback };
    }

    async function addPrompt(input) {
      const vault = await ensureInitialized();
      const clean = normalizePromptInput(input, vault.folders[0]);
      if (!clean.title) {
        return { ok: false, error: 'empty_title', message: 'Please enter a prompt title.' };
      }
      if (!clean.body) {
        return { ok: false, error: 'empty_body', message: 'Please enter prompt content.' };
      }

      const access = await LM.checkFeatureAccess('create_prompt', { promptCount: vault.prompts.length });
      if (!access.allowed) {
        return {
          ok: false,
          error: access.reason || 'free_prompt_limit',
          proRequired: true,
          limit: access.limit,
          message: access.message
        };
      }

      // Ensure folder exists (respecting Free folder limit if it's a brand-new folder)
      const folderMatch = vault.folders.find((f) => f.toLowerCase() === clean.folder.toLowerCase());
      if (folderMatch) {
        clean.folder = folderMatch;
      } else {
        const folderAccess = await LM.checkFeatureAccess('create_folder', { folderCount: vault.folders.length });
        if (!folderAccess.allowed) {
          return {
            ok: false,
            error: folderAccess.reason || 'free_folder_limit',
            proRequired: true,
            message: folderAccess.message
          };
        }
        vault.folders.push(clean.folder);
      }

      const nowIso = nowFn().toISOString();
      const prompt = {
        id: generateId(),
        title: clean.title,
        folder: clean.folder,
        shortcut: clean.shortcut,
        body: clean.body,
        createdAt: nowIso,
        updatedAt: nowIso,
        usageCount: 0,
        isStarter: false
      };

      vault.prompts.unshift(prompt);
      vault.updatedAt = nowIso;
      await writeRawVault(vault);
      return { ok: true, prompt, total: vault.prompts.length };
    }

    async function updatePrompt(id, patch) {
      const vault = await ensureInitialized();
      const idx = vault.prompts.findIndex((p) => p.id === id);
      if (idx === -1) {
        return { ok: false, error: 'not_found', message: 'Prompt not found.' };
      }

      const existing = vault.prompts[idx];
      const merged = normalizePromptInput(
        {
          title: patch && patch.title !== undefined ? patch.title : existing.title,
          body: patch && patch.body !== undefined ? patch.body : existing.body,
          folder: patch && patch.folder !== undefined ? patch.folder : existing.folder,
          shortcut: patch && patch.shortcut !== undefined ? patch.shortcut : existing.shortcut
        },
        existing.folder
      );

      if (!merged.title) {
        return { ok: false, error: 'empty_title', message: 'Please enter a prompt title.' };
      }
      if (!merged.body) {
        return { ok: false, error: 'empty_body', message: 'Please enter prompt content.' };
      }

      const folderMatch = vault.folders.find((f) => f.toLowerCase() === merged.folder.toLowerCase());
      if (folderMatch) {
        merged.folder = folderMatch;
      } else {
        const folderAccess = await LM.checkFeatureAccess('create_folder', { folderCount: vault.folders.length });
        if (!folderAccess.allowed) {
          return {
            ok: false,
            error: folderAccess.reason || 'free_folder_limit',
            proRequired: true,
            message: folderAccess.message
          };
        }
        vault.folders.push(merged.folder);
      }

      const nowIso = nowFn().toISOString();
      const updated = Object.assign({}, existing, merged, { updatedAt: nowIso });
      vault.prompts[idx] = updated;
      vault.updatedAt = nowIso;
      await writeRawVault(vault);
      return { ok: true, prompt: updated };
    }

    async function deletePrompt(id) {
      const vault = await ensureInitialized();
      const next = vault.prompts.filter((p) => p.id !== id);
      if (next.length === vault.prompts.length) {
        return { ok: false, error: 'not_found', message: 'Prompt not found.' };
      }
      vault.prompts = next;
      vault.updatedAt = nowFn().toISOString();
      await writeRawVault(vault);
      return { ok: true, total: vault.prompts.length };
    }

    async function recordUsage(id) {
      const vault = await ensureInitialized();
      const idx = vault.prompts.findIndex((p) => p.id === id);
      if (idx === -1) return null;
      const nowIso = nowFn().toISOString();
      vault.prompts[idx] = Object.assign({}, vault.prompts[idx], {
        usageCount: Number(vault.prompts[idx].usageCount || 0) + 1,
        lastUsedAt: nowIso
      });
      await writeRawVault(vault);
      return vault.prompts[idx];
    }

    function filterPrompts(prompts, query, folder) {
      const q = String(query || '').trim().toLowerCase();
      const f = String(folder || 'ALL');
      return (prompts || []).filter((p) => {
        if (f && f !== 'ALL' && p.folder !== f) return false;
        if (!q) return true;
        const haystack = [p.title, p.folder, p.shortcut, p.body].join(' ').toLowerCase();
        return haystack.includes(q);
      });
    }

    /**
     * Pro Feature: Export entire prompt vault as a structured JSON backup string.
     */
    async function exportBackupJson() {
      const access = await LM.checkFeatureAccess('json_backup');
      if (!access.allowed) {
        return {
          ok: false,
          error: access.reason || 'pro_required',
          proRequired: true,
          message: access.message
        };
      }

      const vault = await getVault();
      const payload = {
        app: 'PromptKit',
        vendor: 'CleanParse Lab',
        schemaVersion: 1,
        exportedAt: nowFn().toISOString(),
        folders: vault.folders,
        prompts: vault.prompts
      };
      return {
        ok: true,
        json: JSON.stringify(payload, null, 2),
        count: vault.prompts.length,
        folderCount: vault.folders.length
      };
    }

    /**
     * Pro Feature: Restore or merge prompts & folders from a JSON backup string.
     * @param {string} rawJson
     * @param {{mode?: 'replace' | 'merge'}} [importOpts]
     */
    async function importBackupJson(rawJson, importOpts) {
      const access = await LM.checkFeatureAccess('json_backup');
      if (!access.allowed) {
        return {
          ok: false,
          error: access.reason || 'pro_required',
          proRequired: true,
          message: access.message
        };
      }

      let parsed;
      try {
        parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
      } catch (_) {
        return { ok: false, error: 'invalid_json', message: 'Invalid JSON file. Please select a valid PromptKit backup.' };
      }

      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.prompts)) {
        return {
          ok: false,
          error: 'invalid_schema',
          message: 'Unrecognized backup format: expected a JSON object with a "prompts" array.'
        };
      }

      const nowIso = nowFn().toISOString();
      const mode = (importOpts && importOpts.mode) === 'merge' ? 'merge' : 'replace';

      const sanitizedPrompts = [];
      const folderSet = new Set();

      if (Array.isArray(parsed.folders)) {
        for (const f of parsed.folders) {
          const nf = normalizeFolderName(f);
          if (nf) folderSet.add(nf);
        }
      }

      const seenIds = new Set();
      for (const item of parsed.prompts) {
        if (!item || typeof item !== 'object') continue;
        const clean = normalizePromptInput(item, 'Writing');
        if (!clean.title || !clean.body) continue;
        folderSet.add(clean.folder);
        let id = String(item.id || '').trim() || generateId();
        if (seenIds.has(id)) id = generateId();
        seenIds.add(id);
        sanitizedPrompts.push({
          id,
          title: clean.title,
          folder: clean.folder,
          shortcut: clean.shortcut,
          body: clean.body,
          createdAt: typeof item.createdAt === 'string' ? item.createdAt : nowIso,
          updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : nowIso,
          usageCount: Math.max(0, Number(item.usageCount || 0)) || 0,
          isStarter: Boolean(item.isStarter)
        });
      }

      if (sanitizedPrompts.length === 0) {
        return { ok: false, error: 'empty_backup', message: 'No valid prompts found in the selected JSON file.' };
      }

      if (folderSet.size === 0) {
        folderSet.add('Writing');
      }

      const currentVault = await ensureInitialized();
      let finalPrompts;
      let finalFolders;

      if (mode === 'merge') {
        const mergedFolders = new Set(currentVault.folders);
        for (const f of folderSet) mergedFolders.add(f);
        finalFolders = Array.from(mergedFolders);

        const byId = new Map(currentVault.prompts.map((p) => [p.id, p]));
        for (const p of sanitizedPrompts) {
          byId.set(p.id, p);
        }
        finalPrompts = Array.from(byId.values());
      } else {
        finalFolders = Array.from(folderSet);
        finalPrompts = sanitizedPrompts;
      }

      const nextVault = {
        schemaVersion: 1,
        seeded: true,
        updatedAt: nowIso,
        folders: finalFolders,
        prompts: finalPrompts
      };
      await writeRawVault(nextVault);

      return {
        ok: true,
        mode,
        importedCount: sanitizedPrompts.length,
        totalPrompts: finalPrompts.length,
        totalFolders: finalFolders.length
      };
    }

    return {
      STORAGE_KEYS,
      ensureInitialized,
      getVault,
      addFolder,
      deleteFolder,
      addPrompt,
      updatePrompt,
      deletePrompt,
      recordUsage,
      filterPrompts,
      exportBackupJson,
      importBackupJson
    };
  }

  const defaultInstance = createPromptStore();

  ns.PromptStore = Object.assign(defaultInstance, {
    createPromptStore,
    STORAGE_KEYS
  });
})(typeof globalThis !== 'undefined' ? globalThis : self);
