/**
 * PromptKit — Serverless Free / Pro Monetization & Gumroad License Manager
 * - Free Tier: Up to 10 saved prompts, 3 folders, /p command palette, unlimited search & copy
 * - Pro Tier ($9 one-time via Gumroad): Unlimited prompts & folders, dynamic {{variable}} form,
 *   full JSON backup & restore
 * - Verifies license keys strictly against official POST https://api.gumroad.com/v2/licenses/verify
 * - Caches verified license in chrome.storage.local with refunded/disputed key revocation
 *   and 30-day offline grace period.
 * - Production build contains ZERO hardcoded test or bypass keys.
 */
(function (root) {
  'use strict';

  const ns = (root.PromptKit = root.PromptKit || {});

  const CONFIG = {
    GUMROAD_VERIFY_URL: 'https://api.gumroad.com/v2/licenses/verify',
    // Live Gumroad product (PromptKit Pro, $9 one-time, license key per sale)
    GUMROAD_PRODUCT_ID: 'u3ZSRnE25aQzQif7pL3JvA==',
    GUMROAD_CHECKOUT_URL: 'https://gumroad.com/l/promptkit-pro',
    CHATTABLE_PROMO_URL: 'https://github.com/ZhannaBee/chattable-ai-exporter',
    FREE_MAX_PROMPTS: 10,
    FREE_MAX_FOLDERS: 3,
    OFFLINE_GRACE_MS: 30 * 24 * 60 * 60 * 1000, // 30 days
    REVERIFY_INTERVAL_MS: 24 * 60 * 60 * 1000,  // 24 hours
    STORAGE_KEYS: {
      LICENSE: 'promptkit_license_v1',
      THEME: 'promptkit_theme_v1'
    }
  };

  function maskLicenseKey(key) {
    const clean = String(key || '').trim();
    if (clean.length <= 8) return '****';
    return clean.slice(0, 4) + '-****-' + clean.slice(-4);
  }

  function createDefaultStorageAdapter() {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      return {
        get(keys) {
          return new Promise((resolve, reject) => {
            chrome.storage.local.get(keys, (res) => {
              if (chrome.runtime && chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
              } else {
                resolve(res || {});
              }
            });
          });
        },
        set(items) {
          return new Promise((resolve, reject) => {
            chrome.storage.local.set(items, () => {
              if (chrome.runtime && chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
              } else {
                resolve();
              }
            });
          });
        },
        remove(keys) {
          return new Promise((resolve, reject) => {
            chrome.storage.local.remove(keys, () => {
              if (chrome.runtime && chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
              } else {
                resolve();
              }
            });
          });
        }
      };
    }

    const mem = Object.create(null);
    return {
      async get(keys) {
        const keyList = Array.isArray(keys) ? keys : [keys];
        const out = {};
        for (const k of keyList) {
          if (k in mem) out[k] = mem[k];
        }
        return out;
      },
      async set(items) {
        Object.assign(mem, items);
      },
      async remove(keys) {
        const keyList = Array.isArray(keys) ? keys : [keys];
        for (const k of keyList) delete mem[k];
      }
    };
  }

  function createLicenseManager(deps) {
    const opts = deps || {};
    const storage = opts.storage || createDefaultStorageAdapter();
    const fetchFn = opts.fetchFn || (typeof fetch === 'function' ? fetch.bind(root) : null);
    const nowFn = opts.nowFn || (() => new Date());
    const productId = opts.productId || CONFIG.GUMROAD_PRODUCT_ID;

    async function getRawRecord() {
      const data = await storage.get([CONFIG.STORAGE_KEYS.LICENSE]);
      return data[CONFIG.STORAGE_KEYS.LICENSE] || null;
    }

    async function getLicenseState() {
      const cached = await getRawRecord();
      if (!cached || cached.tier !== 'pro' || !cached.licenseKey) {
        return {
          tier: 'free',
          active: false,
          mode: 'free',
          maskedKey: '',
          verifiedAt: null,
          lastOnlineVerifiedAt: null,
          offlineGrace: false,
          offlineGraceExpired: false,
          offlineDaysRemaining: 0,
          email: ''
        };
      }

      const nowMs = nowFn().getTime();
      const lastOnlineMs = new Date(cached.lastOnlineVerifiedAt || cached.verifiedAt || 0).getTime();
      const ageMs = nowMs - lastOnlineMs;
      const validTimestamp = Number.isFinite(lastOnlineMs) && lastOnlineMs > 0;
      const withinGrace = validTimestamp && ageMs >= 0 && ageMs <= CONFIG.OFFLINE_GRACE_MS;

      if (!withinGrace) {
        return {
          tier: 'free',
          active: false,
          mode: 'offline_expired',
          maskedKey: cached.maskedKey || maskLicenseKey(cached.licenseKey),
          licenseKey: cached.licenseKey,
          verifiedAt: cached.verifiedAt || null,
          lastOnlineVerifiedAt: cached.lastOnlineVerifiedAt || cached.verifiedAt || null,
          offlineGrace: false,
          offlineGraceExpired: true,
          offlineDaysRemaining: 0,
          email: cached.email || ''
        };
      }

      const daysRemaining = Math.max(0, Math.ceil((CONFIG.OFFLINE_GRACE_MS - ageMs) / (24 * 60 * 60 * 1000)));
      return {
        tier: 'pro',
        active: true,
        mode: cached.mode || 'gumroad',
        maskedKey: cached.maskedKey || maskLicenseKey(cached.licenseKey),
        licenseKey: cached.licenseKey,
        verifiedAt: cached.verifiedAt || null,
        lastOnlineVerifiedAt: cached.lastOnlineVerifiedAt || cached.verifiedAt || null,
        offlineGrace: Boolean(cached.offlineGrace),
        offlineGraceExpired: false,
        offlineDaysRemaining: daysRemaining,
        email: cached.email || ''
      };
    }

    async function deactivateLicense() {
      await storage.remove([CONFIG.STORAGE_KEYS.LICENSE]);
      return { ok: true, tier: 'free' };
    }

    async function handleNetworkFallback(attemptedKey, errorCode) {
      const cached = await getRawRecord();
      if (cached && cached.tier === 'pro' && cached.licenseKey) {
        const sameKey = !attemptedKey || cached.licenseKey === attemptedKey;
        const nowMs = nowFn().getTime();
        const lastOnlineMs = new Date(cached.lastOnlineVerifiedAt || cached.verifiedAt || 0).getTime();
        const ageMs = nowMs - lastOnlineMs;

        if (sameKey && Number.isFinite(lastOnlineMs) && ageMs >= 0 && ageMs <= CONFIG.OFFLINE_GRACE_MS) {
          const daysRemaining = Math.max(0, Math.ceil((CONFIG.OFFLINE_GRACE_MS - ageMs) / (24 * 60 * 60 * 1000)));
          const updated = Object.assign({}, cached, {
            offlineGrace: true,
            lastCheckedAt: nowFn().toISOString()
          });
          await storage.set({ [CONFIG.STORAGE_KEYS.LICENSE]: updated });
          return {
            ok: true,
            tier: 'pro',
            mode: 'gumroad',
            fallback: true,
            offlineGrace: true,
            offlineDaysRemaining: daysRemaining,
            reason: 'offline_cache_grace',
            license: updated,
            message: 'Offline mode: keeping your cached PromptKit Pro license active (' + daysRemaining + ' days grace remaining).'
          };
        }

        if (sameKey && Number.isFinite(lastOnlineMs) && ageMs > CONFIG.OFFLINE_GRACE_MS) {
          return {
            ok: false,
            tier: 'free',
            error: 'offline_grace_expired',
            fallback: false,
            message: 'Your 30-day offline grace period expired. Please connect to the internet to re-verify your Pro license.'
          };
        }
      }

      return {
        ok: false,
        tier: 'free',
        error: errorCode || 'network_error',
        fallback: false,
        message: 'Could not reach Gumroad to verify your license. Please check your internet connection and try again.'
      };
    }

    /**
     * Verify a Gumroad license key via POST https://api.gumroad.com/v2/licenses/verify.
     * Revokes refunded/chargebacked/disputed keys immediately and caches valid keys in storage.
     */
    async function verifyLicenseKey(rawKey, verifyOpts) {
      const options = verifyOpts || {};
      const licenseKey = String(rawKey || '').trim();
      if (!licenseKey) {
        return { ok: false, error: 'empty_key', message: 'Please enter your Gumroad license key.' };
      }

      if (!fetchFn) {
        return handleNetworkFallback(licenseKey, 'fetch_unavailable');
      }

      const body = new URLSearchParams({
        product_id: options.productId || productId,
        license_key: licenseKey,
        increment_uses_count: options.incrementUses === false ? 'false' : 'true'
      });

      let response;
      try {
        response = await fetchFn(CONFIG.GUMROAD_VERIFY_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: body.toString()
        });
      } catch (_) {
        return handleNetworkFallback(licenseKey, 'network_error');
      }

      if (!response || response.status >= 500) {
        return handleNetworkFallback(licenseKey, 'server_error');
      }

      let payload;
      try {
        payload = await response.json();
      } catch (_) {
        return handleNetworkFallback(licenseKey, 'invalid_json');
      }

      if (!response.ok || !payload || payload.success !== true) {
        if (options.isReverify) {
          await deactivateLicense();
        }
        return {
          ok: false,
          tier: 'free',
          error: 'invalid_license',
          message: (payload && payload.message) || 'Invalid Gumroad license key. Please double-check and try again.'
        };
      }

      const purchase = payload.purchase || {};
      const isRevoked = Boolean(
        purchase.refunded ||
        purchase.chargebacked ||
        purchase.disputed ||
        purchase.subscription_cancelled_at ||
        purchase.subscription_ended_at
      );

      if (isRevoked) {
        await deactivateLicense();
        return {
          ok: false,
          tier: 'free',
          error: 'license_revoked',
          message: 'This license key was refunded or disputed and has been deactivated.'
        };
      }

      const nowIso = nowFn().toISOString();
      const existing = await getRawRecord();
      const record = {
        tier: 'pro',
        licenseKey,
        maskedKey: maskLicenseKey(licenseKey),
        mode: 'gumroad',
        verifiedAt: (existing && existing.licenseKey === licenseKey && existing.verifiedAt) || nowIso,
        lastOnlineVerifiedAt: nowIso,
        lastCheckedAt: nowIso,
        offlineGrace: false,
        email: purchase.email || '',
        uses: payload.uses || 1
      };
      await storage.set({ [CONFIG.STORAGE_KEYS.LICENSE]: record });

      return {
        ok: true,
        tier: 'pro',
        mode: 'gumroad',
        fallback: false,
        offlineGrace: false,
        license: record,
        message: 'PromptKit Pro activated! Unlimited prompts, folders, {{variables}}, and JSON backup are unlocked.'
      };
    }

    /**
     * Re-verify a cached Pro license if stale (>24h) or forced.
     * Catches refunded keys when online and enforces 30-day offline grace when offline.
     */
    async function reverifyCachedLicense(opts) {
      const options = opts || {};
      const cached = await getRawRecord();
      if (!cached || cached.tier !== 'pro' || !cached.licenseKey) {
        return { ok: false, tier: 'free', skipped: true, reason: 'no_cached_license' };
      }

      const nowMs = nowFn().getTime();
      const lastCheckMs = new Date(cached.lastCheckedAt || cached.lastOnlineVerifiedAt || cached.verifiedAt || 0).getTime();
      if (!options.force && Number.isFinite(lastCheckMs) && nowMs - lastCheckMs < CONFIG.REVERIFY_INTERVAL_MS) {
        const state = await getLicenseState();
        return { ok: state.active, tier: state.tier, skipped: true, license: state };
      }

      return verifyLicenseKey(cached.licenseKey, {
        incrementUses: false,
        isReverify: true,
        productId: options.productId
      });
    }

    /**
     * Check whether a feature is permitted under current Free / Pro tier.
     * Features:
     * - 'palette' | 'search' | 'copy_prompt': always allowed
     * - 'create_prompt': allowed for Pro, or Free when currentCount < 10
     * - 'create_folder': allowed for Pro, or Free when currentCount < 3
     * - 'variable_form' | 'json_backup': Pro only
     */
    async function checkFeatureAccess(feature, context) {
      const ctx = context || {};
      const license = await getLicenseState();

      if (feature === 'palette' || feature === 'search' || feature === 'copy_prompt') {
        return { allowed: true, tier: license.tier, unlimited: true };
      }

      if (license.tier === 'pro') {
        return { allowed: true, tier: 'pro', unlimited: true };
      }

      if (feature === 'create_prompt') {
        const count = Number(ctx.promptCount || 0);
        if (count < CONFIG.FREE_MAX_PROMPTS) {
          return {
            allowed: true,
            tier: 'free',
            limit: CONFIG.FREE_MAX_PROMPTS,
            remaining: CONFIG.FREE_MAX_PROMPTS - count
          };
        }
        return {
          allowed: false,
          tier: 'free',
          reason: 'free_prompt_limit',
          limit: CONFIG.FREE_MAX_PROMPTS,
          message: 'Free tier includes up to ' + CONFIG.FREE_MAX_PROMPTS + ' prompts. Upgrade to PromptKit Pro ($9 one-time) for unlimited prompts.'
        };
      }

      if (feature === 'create_folder') {
        const count = Number(ctx.folderCount || 0);
        if (count < CONFIG.FREE_MAX_FOLDERS) {
          return {
            allowed: true,
            tier: 'free',
            limit: CONFIG.FREE_MAX_FOLDERS,
            remaining: CONFIG.FREE_MAX_FOLDERS - count
          };
        }
        return {
          allowed: false,
          tier: 'free',
          reason: 'free_folder_limit',
          limit: CONFIG.FREE_MAX_FOLDERS,
          message: 'Free tier includes up to ' + CONFIG.FREE_MAX_FOLDERS + ' folders. Upgrade to PromptKit Pro ($9 one-time) for unlimited folders.'
        };
      }

      if (feature === 'variable_form') {
        return {
          allowed: false,
          tier: 'free',
          reason: 'pro_required',
          message: 'Dynamic {{variable}} fill-in forms require PromptKit Pro ($9 one-time).'
        };
      }

      if (feature === 'json_backup') {
        return {
          allowed: false,
          tier: 'free',
          reason: 'pro_required',
          message: 'JSON backup & restore requires PromptKit Pro ($9 one-time).'
        };
      }

      return { allowed: false, tier: license.tier, reason: 'unknown_feature' };
    }

    async function getStatusSnapshot() {
      const license = await getLicenseState();
      return {
        tier: license.tier,
        isPro: license.tier === 'pro',
        license,
        limits: {
          freeMaxPrompts: CONFIG.FREE_MAX_PROMPTS,
          freeMaxFolders: CONFIG.FREE_MAX_FOLDERS,
          offlineGraceDays: Math.round(CONFIG.OFFLINE_GRACE_MS / (24 * 60 * 60 * 1000))
        },
        checkoutUrl: CONFIG.GUMROAD_CHECKOUT_URL,
        promoUrl: CONFIG.CHATTABLE_PROMO_URL
      };
    }

    return {
      CONFIG,
      getLicenseState,
      verifyLicenseKey,
      reverifyCachedLicense,
      deactivateLicense,
      checkFeatureAccess,
      getStatusSnapshot
    };
  }

  const defaultInstance = createLicenseManager();

  ns.LicenseManager = Object.assign(defaultInstance, {
    createLicenseManager,
    createDefaultStorageAdapter,
    maskLicenseKey,
    CONFIG
  });
})(typeof globalThis !== 'undefined' ? globalThis : self);
