/**
 * PromptKit — Manifest V3 Background Service Worker
 * - Seeds 5 practical starter prompts on first install.
 * - Handles Gumroad license verification, cached Pro re-verification, and deactivation.
 */
importScripts(
  '../lib/template-engine.js',
  '../lib/starter-prompts.js',
  '../lib/license-manager.js',
  '../lib/prompt-store.js'
);

const LM = self.PromptKit.LicenseManager;
const PS = self.PromptKit.PromptStore;

chrome.runtime.onInstalled.addListener(() => {
  PS.ensureInitialized().catch(() => {});
  LM.reverifyCachedLicense().catch(() => {});
});

chrome.runtime.onStartup.addListener(() => {
  LM.reverifyCachedLicense().catch(() => {});
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || !message.type) return false;

  if (message.type === 'PROMPTKIT_GET_LICENSE_STATUS') {
    LM.reverifyCachedLicense()
      .catch(() => {})
      .then(() => LM.getStatusSnapshot())
      .then((snapshot) => sendResponse({ ok: true, ...snapshot }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message.type === 'PROMPTKIT_VERIFY_LICENSE') {
    LM.verifyLicenseKey(message.licenseKey, {
      incrementUses: message.incrementUses !== false
    })
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: 'unexpected_error', message: err.message }));
    return true;
  }

  if (message.type === 'PROMPTKIT_REVERIFY_LICENSE') {
    LM.reverifyCachedLicense({ force: true })
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: 'unexpected_error', message: err.message }));
    return true;
  }

  if (message.type === 'PROMPTKIT_DEACTIVATE_LICENSE') {
    LM.deactivateLicense()
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  return false;
});
