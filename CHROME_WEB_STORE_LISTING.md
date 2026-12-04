# Chrome Web Store Listing — PromptKit

## Extension Metadata

- **Name:** `PromptKit — /p Prompt Vault & Variables for ChatGPT, Claude & Gemini`
- **Publisher / Provider:** `CleanParse Lab`
- **Short Summary (132 chars max — 129 chars):**  
  `Type /p or Alt+P on ChatGPT, Claude & Gemini to insert saved prompts with dynamic {{variable}} forms — 100% local, zero servers.`
- **Category:** Productivity
- **Language:** English (full UTF-8 / Korean / CJK / Unicode prompt & variable support)
- **Pricing Model:** Free with optional one-time Pro upgrade ($9 via Gumroad — no subscription)

---

## Detailed Description (Store Listing Copy)

Stop hunting through Notion docs, sticky notes, and old chats just to reuse your best AI prompts.

**PromptKit** brings an instant, keyboard-first **`/p` Command Palette** directly into **ChatGPT**, **Claude**, and **Google Gemini**. Type `/p` (or press `Alt+P`), pick a saved prompt with arrow keys and Enter, fill in any `{{variables}}` in a sleek mini-form, and watch your completed prompt drop cleanly into the chat box.

Everything runs **100% locally inside your browser**. Zero servers, zero accounts, zero tracking, and strict Manifest V3 privacy.

### Supported AI Platforms
- **ChatGPT** (`chatgpt.com`) — supports both ProseMirror `contenteditable` and `<textarea>` composers
- **Claude** (`claude.ai`) — supports ProseMirror `contenteditable`
- **Google Gemini** (`gemini.google.com`) — supports Quill `.ql-editor` `contenteditable`

### Key Features

**1. Instant `/p` & `Alt+P` Shadow DOM Command Palette**
- Opens right next to your cursor or chat box with zero CSS conflicts against the host site.
- Fast full-text search across titles, folders, tags, and prompt bodies.
- Complete keyboard navigation: `↑` / `↓` to move, `Tab` to switch folders, `Enter` to insert, `Esc` to close.
- Smart `/p` detection ignores URLs like `https://example.com/p` and cleanly removes the `/p` trigger before insertion.
- Framework-safe insertion using native `InputEvent` and `Selection` APIs so React, ProseMirror, and Angular/Quill editor states never break.

**2. Dynamic `{{Variable}}` Mini-Forms (Pro)**
- Turn static snippets into reusable prompt templates with `{{topic}}`, `{{tone}}`, `{{audience}}`, or optional defaults like `{{tone:professional}}`.
- Selecting a template with variables opens an instant inline mini-form with smart single-line / multi-line fields and a **live rendered preview** before inserting.

**3. 5 Practical Starter Prompts Included Out of the Box**
Start getting value within 5 seconds of installing — preloaded with 5 ready-to-use templates:
- **Email Polish** (`Writing`)
- **Meeting Notes Summary** (`Productivity`)
- **Senior Code Review** (`Engineering`)
- **Natural Translation** (`Writing`)
- **Executive Report Draft** (`Productivity`)

**4. Clean Dark/Light Vault Popup**
- Create, edit, delete, folder-organize, search, 1-click copy, or insert prompts directly into your active AI tab.
- Automatic Dark/Light theme toggle that remembers your preference.
- **Full JSON Backup & Restore (Pro)** so you can back up or transfer your entire prompt library across machines anytime.

**5. Privacy-First, Zero-Server Architecture**
- 100% client-side storage in `chrome.storage.local` — your prompts never touch our servers.
- Minimal permissions (`storage` and `activeTab` only — never `<all_urls>`).
- Strict Manifest V3 CSP (`script-src 'self'; object-src 'self';`) with zero external CDNs or remote code.

---

### Free vs. Pro ($9 One-Time — No Subscription!)

**Free Forever**
- Up to **10 saved prompts** & **3 folders** (starts with 5 starter templates)
- Unlimited `/p` & `Alt+P` command palette usage across ChatGPT, Claude & Gemini
- Unlimited search, 1-click copy, and direct raw template insertion
- Dark & Light popup UI

**PromptKit Pro ($9 One-Time via Gumroad)**
- **Unlimited** prompts and custom folders
- **Dynamic `{{variable}}` mini-forms** with defaults & live preview inside the `/p` palette
- **Full JSON backup & restore** for your entire prompt vault
- Instant serverless activation via Gumroad License Key (includes 30-day offline grace period)

---

### Built by CleanParse Lab
Pair PromptKit with **ChatTable** by CleanParse Lab to export ChatGPT, Claude & Gemini tables directly to real Excel (`.xlsx`), CSV, and clean Markdown.

---

## Chrome Web Store Reviewer Notes & Permission Justifications

### Single Purpose Statement
PromptKit lets users store reusable AI prompts locally and insert them into ChatGPT, Claude, and Google Gemini via a `/p` or `Alt+P` command palette with optional dynamic `{{variable}}` substitution.

### Permission Justifications
1. **`storage`:** Stores the user's local prompt library, folders, starter seed flag, Light/Dark popup theme preference, and optional cached Gumroad Pro license state in `chrome.storage.local`.
2. **`activeTab`:** Allows the popup UI to send a user-triggered `Insert` command to the currently active supported AI tab.
3. **Content Scripts (`https://chatgpt.com/*`, `https://claude.ai/*`, `https://gemini.google.com/*`):** Strictly scoped to the three supported AI chat sites to detect `/p` or `Alt+P`, render the Shadow DOM command palette, and insert selected prompts into the chat input. No `<all_urls>` or wildcard host access is requested.
4. **Host Permission (`https://api.gumroad.com/*`):** Strictly limited to Gumroad's official license verification API (`POST /v2/licenses/verify`), called only when a user activates or verifies an optional Pro license key.
5. **Remote Code:** None. All JavaScript, CSS, and icons are bundled locally under strict Manifest V3 CSP (`script-src 'self'; object-src 'self';`).

### Suggested Store Screenshots (1280×800)
1. **Hero Shot:** Typing `/p` in ChatGPT showing the crisp Shadow DOM command palette floating above the composer with folder pills and keyboard hints.
2. **Dynamic `{{Variables}}` Mini-Form:** Filling `{{topic}}`, `{{audience}}`, and `{{tone}}` inside Claude with live preview and 1-click insertion.
3. **Multi-Platform Support:** Split collage of PromptKit running seamlessly in ChatGPT, Claude, and Google Gemini.
4. **Dark/Light Vault Popup:** Managing folders, searching prompts, copying with 1 click, and exporting JSON backups.
5. **Privacy & Pricing Summary:** 100% Local · Minimal Permissions (`storage`, `activeTab`) · $9 One-Time Pro via Gumroad.
