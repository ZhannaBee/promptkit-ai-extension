# Privacy Policy — PromptKit (/p Prompt Vault & Variables for ChatGPT, Claude & Gemini)

**Effective Date:** December 4, 2026  
**Publisher:** CleanParse Lab  
**Extension Name:** PromptKit — /p Prompt Vault & Variables for ChatGPT, Claude & Gemini  
**Version:** 1.0.0

## 1. Core Privacy Principle: 100% Browser-Local Storage & Processing

PromptKit is built to run **entirely inside your browser** with zero backend servers.

- **Zero Prompt or Chat Collection:** Your saved prompts, folders, `{{variable}}` entries, AI chat messages, and JSON backup files stay **100% locally on your device**. PromptKit never reads, logs, transmits, or sells your conversations or prompt library.
- **Zero Analytics, Tracking, or External Scripts:** PromptKit contains **no** analytics, telemetry, crash reporting, advertising SDKs, or external CDN assets.
- **Zero Backend Infrastructure:** CleanParse Lab operates no server that stores your prompts or monitors your browsing activity.

## 2. Data Stored Locally on Your Device (`chrome.storage.local`)

PromptKit uses Chrome's `storage` permission exclusively to persist local extension data in `chrome.storage.local`:

1. **Prompt Vault & Folders:** Your saved prompts (including the 5 starter templates preloaded on first install), folder names, and local usage counts.
2. **Appearance Preference:** Your selected Light or Dark theme for the popup UI.
3. **Optional Pro License Cache:** If you activate a PromptKit Pro license key, the verified license key status and last verification timestamp are cached locally so Pro features continue working seamlessly offline (up to a 30-day offline grace period).

None of this data leaves your browser except during explicit Gumroad license verification described below.

## 3. Optional External Request: Gumroad License Verification

PromptKit makes **zero network requests** during normal use (typing `/p`, pressing `Alt+P`, searching prompts, filling `{{variables}}`, copying prompts, or exporting/importing JSON backups all work 100% offline).

The **only** external network request PromptKit ever performs is verifying a PromptKit Pro license key against Gumroad's official API:

- **Endpoint:** `POST https://api.gumroad.com/v2/licenses/verify`
- **Data Sent:** Your entered `license_key` and PromptKit's `product_id`.
- **Purpose:** Confirm that a one-time Gumroad Pro purchase is valid and has not been refunded or disputed. Cached Pro keys are periodically re-verified in the background when online, with an automatic 30-day offline grace period if you are disconnected.
- **Third-Party Policy:** License verification is processed by Gumroad under [Gumroad's Privacy Policy](https://gumroad.com/privacy). No prompts, variable values, chat contents, or page URLs are ever included in this request.

## 4. Minimal Permissions Justification

PromptKit follows the principle of least privilege and never requests `<all_urls>`:

- **`storage`:** Stores your prompt vault, folders, theme preference, and optional cached Pro license state locally in `chrome.storage.local`.
- **`activeTab`:** Enables the PromptKit toolbar popup to insert a chosen prompt directly into the active supported AI tab when you click **Insert**.
- **Content Scripts (`https://chatgpt.com/*`, `https://claude.ai/*`, `https://gemini.google.com/*`):** Strictly scoped to the three supported AI chat web apps to detect `/p` or `Alt+P`, display the Shadow DOM command palette, and safely insert your chosen prompt into the chat composer.
- **Host Permission (`https://api.gumroad.com/*`):** Used solely to verify optional PromptKit Pro license keys via Gumroad's official API.

## 5. Data Export & Deletion

You remain in complete control of your data at all times:

1. **Delete Individual Items:** Edit or delete any prompt directly in the PromptKit popup.
2. **Deactivate License:** Click **Deactivate** inside the popup to remove your cached license key immediately.
3. **Full Removal:** Uninstalling PromptKit from `chrome://extensions` permanently deletes all local `chrome.storage.local` data stored by the extension.

## 6. Contact

If you have any questions about this Privacy Policy, please contact **CleanParse Lab** via the support link on the Chrome Web Store listing or your Gumroad purchase receipt.
