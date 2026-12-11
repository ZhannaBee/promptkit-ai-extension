# PromptKit — `/p` Prompt Vault & `{{Variables}}` for ChatGPT, Claude & Gemini

Type `/p` or press `Alt+P` inside **ChatGPT**, **Claude**, or **Google Gemini** to search saved prompts, fill dynamic `{{variables}}` in an inline mini-form, and insert cleanly without breaking the editor. 100% browser-local, Manifest V3, no servers, no account.

**Install:** [Chrome Web Store](https://chromewebstore.google.com/detail/oidlgdjckfaaoklgdahoofapplkbkigl) · [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/kagdnehknojjopmdjpflocoihmhihdpo)
**Pro ($9 one-time):** [Get the license key on Gumroad](https://9413612092659.gumroad.com/l/promptkit-pro)

## What it does

- **Instant `/p` and `Alt+P` command palette** in a Shadow DOM overlay, so it never clashes with the site's CSS.
- **Full-text search** across prompt titles, folders, tags and prompt bodies.
- **Keyboard only:** arrows to move, Tab to switch folders, Enter to insert, Esc to close.
- **Smart `/p` detection** that ignores typed web addresses that merely end in `/p`.
- **Framework-safe insertion** through native `InputEvent` and `Selection` APIs — React, ProseMirror and Quill editor state stays intact.
- **5 practical starter prompts** preloaded on first install.
- **Clean dark/light vault popup** to create, edit, delete and organise prompts in folders, with one-click copy.

Supported AI platforms: **ChatGPT** (chatgpt.com, ProseMirror & textarea composers), **Claude** (claude.ai, ProseMirror), **Google Gemini** (gemini.google.com, Quill).

## Free vs Pro

| | Free | Pro — $9 once |
|---|---|---|
| Saved prompts / folders | 10 prompts, 3 folders | Unlimited |
| `/p`, `Alt+P`, search, copy | Unlimited | Unlimited |
| `{{variable}}` mini-forms with defaults & live preview | — | Yes |
| JSON backup & restore | — | Yes |

Pro is activated with a Gumroad license key inside the popup (the key arrives with the receipt). No subscription.

## Privacy

- Your prompt vault is stored in your browser's local extension storage, on your device.
- No analytics, telemetry, ads or external scripts.
- Permissions: `storage` and `activeTab` only, with strict Manifest V3 CSP.
- The only network request is the optional Gumroad license check.
- Full policy: [PRIVACY_POLICY.md](PRIVACY_POLICY.md)

## Project Structure

```text
chrome_ext_promptkit/
├── extension/                    # Unpacked Chrome extension (load in chrome://extensions)
│   ├── manifest.json             # MV3 manifest (permissions: activeTab, storage; host: api.gumroad.com only)
│   ├── icons/                    # Generated PNG icons (16, 32, 48, 128)
│   ├── lib/
│   │   ├── template-engine.js    # {{variable}} & {{var:default}} parser + safe renderer
│   │   ├── starter-prompts.js    # 5 practical starter templates preloaded on first install
│   │   ├── license-manager.js    # Serverless Gumroad API v2 verification, refund revocation, 30-day offline grace
│   │   ├── prompt-store.js       # chrome.storage.local CRUD, Free 10-prompt / 3-folder limits, Pro JSON backup/restore
│   │   └── editor-injector.js    # React/ProseMirror/Quill-safe /p detection & InputEvent/Selection insertion
│   ├── background/
│   │   └── service-worker.js     # First-install starter preload + Gumroad verification messaging
│   ├── content/
│   │   ├── content.js            # Shadow DOM /p & Alt+P command palette + {{variable}} mini-form
│   │   └── content.css           # Minimal overlay container reset
│   └── popup/
│       ├── popup.html            # Strict MV3 CSP Dark/Light popup UI + CleanParse Lab ChatTable cross-promo
│       ├── popup.css
│       └── popup.js
├── tests/
│   ├── test_harness.html         # Headless Chrome DOM/UX test suite across 3 mock AI editors
│   └── test_runner.py            # Launches headless Chrome + runs JSON, icon, MV3 CSP & zero-bypass audits
├── scripts/
│   ├── generate_icons.py         # Pure-Python anti-aliased PNG icon generator
│   └── build_package.py          # Clean Chrome Web Store .zip packager & verifier
├── dist/
│   └── promptkit-v1.0.0.zip
├── PRIVACY_POLICY.md
└── CHROME_WEB_STORE_LISTING.md
```

## Quick Start

### 1. Load Unpacked in Chrome
1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked** and select `chrome_ext_promptkit/extension/`
4. Visit `chatgpt.com`, `claude.ai`, or `gemini.google.com` and type `/p` or press `Alt+P`

### 2. Gumroad Pro Product (configured for the live listing)
`CONFIG.GUMROAD_PRODUCT_ID` and `CONFIG.GUMROAD_CHECKOUT_URL` in [extension/lib/license-manager.js](extension/lib/license-manager.js) (and the checkout `href` in [extension/popup/popup.html](extension/popup/popup.html)) point at the live **PromptKit Pro** product:

- Product ID: `u3ZSRnE25aQzQif7pL3JvA==`
- Checkout: `https://gumroad.com/l/promptkit-pro` ($9 one-time, license key issued per sale)

Update both places only when replacing the Gumroad product.

> Production builds intentionally contain **zero** hardcoded test or bypass keys. All Pro license verification uses Gumroad's official `POST https://api.gumroad.com/v2/licenses/verify` endpoint with refund revocation and a 30-day offline grace cache.

### 3. Run Automated Tests & Build Store Package
```bash
python scripts/generate_icons.py
python tests/test_runner.py
python scripts/build_package.py
```

## Also by CleanParse Lab

- **ChatTable** — export AI chat tables to real Excel, CSV and Markdown · [Chrome](https://chromewebstore.google.com/detail/gfihfoihjnlghgjdbbbgkjamblibgpni) · [Edge](https://microsoftedge.microsoft.com/addons/detail/ekbeabkhlfkgncbcabmcfbgijfmangpe)
- **CleanParse Lab** — all three extensions in one place · https://zhannabee.github.io/

## Listed on

- [PromptKit on Ext Watch](https://extwatch.com/extensions/promptkit-p-prompt-vault-variables-for-chatgpt-claude-gemini-oidlgdjckfaaoklgdahoofapplkbkigl)
