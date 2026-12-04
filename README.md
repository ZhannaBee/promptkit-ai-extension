# PromptKit — `/p` Prompt Vault & `{{Variables}}` for ChatGPT, Claude & Gemini

100% browser-local Chrome Extension (**Manifest V3**) by **CleanParse Lab** — type `/p` or press `Alt+P` inside **ChatGPT**, **Claude**, or **Google Gemini** to search saved prompts, fill dynamic `{{variables}}` in an inline Shadow DOM mini-form, and insert cleanly without breaking React, ProseMirror, or Quill editor state. Zero backend servers (`$0` server cost).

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
