"""
PromptKit — Automated End-to-End Verification Suite
1. Runs JS DOM/UX test suite inside real headless Google Chrome (Blink + V8) via local HTTP server:
   - 5 starter prompts first-install preload
   - {{variable}} parsing, defaults, Unicode/Korean & $ literal substitution
   - 3 AI mock editors: ChatGPT (<textarea>), Claude (ProseMirror contenteditable), Gemini (Quill .ql-editor)
   - /p trigger, URL/p false-positive guard, Alt+P shortcut, Shadow DOM palette keyboard navigation
   - Free 10-prompt / 3-folder / {{variable}} / JSON backup gates vs Pro Gumroad unlock
   - Gumroad refund revocation + 30-day offline grace period + day-31 expiration
2. Validates exported JSON backup artifact round-trip in Python.
3. Audits manifest.json minimal permissions, strict MV3 CSP, PNG icon dimensions, and ZERO test bypass keys.
"""

from __future__ import annotations

import functools
import html
import http.server
import json
import os
from pathlib import Path
import re
import shutil
import socketserver
import struct
import subprocess
import sys
import threading

ROOT_DIR = Path(__file__).resolve().parent.parent
EXT_DIR = ROOT_DIR / "extension"

CHROME_CANDIDATES = [
    # Explicit override (CI, containers, custom installs)
    *(Path(os.environ[var]) for var in ("CHROME_BIN", "PROMPTKIT_CHROME") if os.environ.get(var)),
    # Windows
    Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe"),
    Path(r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"),
    Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"),
    Path(r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"),
    # macOS
    Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"),
    Path("/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"),
    Path("/Applications/Chromium.app/Contents/MacOS/Chromium"),
    # Linux
    Path("/usr/bin/google-chrome"),
    Path("/usr/bin/google-chrome-stable"),
    Path("/usr/bin/chromium"),
    Path("/usr/bin/chromium-browser"),
    Path("/usr/bin/microsoft-edge"),
    Path("/snap/bin/chromium"),
]

PATH_BINARY_NAMES = ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge")


def find_browser() -> Path:
    for p in CHROME_CANDIDATES:
        if p.exists():
            return p
    for name in PATH_BINARY_NAMES:
        found = shutil.which(name)
        if found:
            return Path(found)
    raise FileNotFoundError(
        "Could not find Chrome or Edge binary for headless DOM tests. "
        "Set CHROME_BIN to the browser executable path."
    )


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:  # noqa: A002
        pass


def run_browser_tests() -> dict:
    handler = functools.partial(QuietHandler, directory=str(ROOT_DIR))
    with socketserver.TCPServer(("127.0.0.1", 0), handler) as httpd:
        port = httpd.server_address[1]
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        try:
            browser = find_browser()
            url = f"http://127.0.0.1:{port}/tests/test_harness.html"
            cmd = [
                str(browser),
                "--headless=new",
                "--disable-gpu",
                "--no-sandbox",
                "--virtual-time-budget=6000",
                "--dump-dom",
                url,
            ]
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=30,
                check=False,
            )
            if proc.returncode != 0:
                raise RuntimeError(f"Headless browser exited with {proc.returncode}: {proc.stderr[:400]}")

            match = re.search(r'<pre id="test-result">(.*?)</pre>', proc.stdout, re.DOTALL)
            if not match:
                raise RuntimeError(f"Could not find test-result JSON in dumped DOM:\n{proc.stdout[:600]}")

            raw_json = html.unescape(match.group(1)).strip()
            return json.loads(raw_json)
        finally:
            httpd.shutdown()


def verify_backup_json_artifact(raw_json: str) -> None:
    data = json.loads(raw_json)
    assert data.get("app") == "PromptKit", f"Unexpected app field: {data.get('app')}"
    assert data.get("vendor") == "CleanParse Lab", f"Unexpected vendor field: {data.get('vendor')}"
    assert data.get("schemaVersion") == 1
    assert isinstance(data.get("folders"), list) and "Marketing" in data["folders"]
    assert isinstance(data.get("prompts"), list) and len(data["prompts"]) == 11
    titles = [p["title"] for p in data["prompts"]]
    assert "Pro Launch Announcement (한글)" in titles, "Korean UTF-8 prompt missing from JSON backup"


def verify_png_icons() -> None:
    for size in (16, 32, 48, 128):
        icon_path = EXT_DIR / "icons" / f"icon{size}.png"
        assert icon_path.is_file(), f"Missing icon: {icon_path}"
        blob = icon_path.read_bytes()
        assert blob[:8] == b"\x89PNG\r\n\x1a\n", f"Invalid PNG header in {icon_path.name}"
        w, h = struct.unpack(">II", blob[16:24])
        assert (w, h) == (size, size), f"{icon_path.name} has dimensions {w}x{h}, expected {size}x{size}"


def verify_popup_renders_in_headless_chrome() -> None:
    handler = functools.partial(QuietHandler, directory=str(ROOT_DIR))
    with socketserver.TCPServer(("127.0.0.1", 0), handler) as httpd:
        port = httpd.server_address[1]
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        try:
            browser = find_browser()
            url = f"http://127.0.0.1:{port}/extension/popup/popup.html"
            cmd = [
                str(browser),
                "--headless=new",
                "--disable-gpu",
                "--no-sandbox",
                "--virtual-time-budget=4000",
                "--dump-dom",
                url,
            ]
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=30,
                check=False,
            )
            assert proc.returncode == 0, f"Popup headless render failed: {proc.stderr[:300]}"
            dom = proc.stdout
            assert "Email Polish" in dom, "Starter prompt 'Email Polish' not rendered in popup"
            assert "Executive Report Draft" in dom, "Starter prompt 'Executive Report Draft' not rendered in popup"
            assert "5 / 10 Free prompts" in dom, "Free 5/10 quota text not rendered in popup"
            assert "CleanParse Lab" in dom and "ChatTable" in dom, "CleanParse Lab ChatTable cross-promo missing in popup"
        finally:
            httpd.shutdown()


def verify_manifest_csp_and_no_bypass_keys() -> None:
    manifest_path = EXT_DIR / "manifest.json"
    manifest_str = manifest_path.read_text(encoding="utf-8")
    manifest = json.loads(manifest_str)

    assert manifest["manifest_version"] == 3, "Must be Manifest V3"
    assert set(manifest.get("permissions", [])) == {"activeTab", "storage"}, (
        f"Permissions must be strictly activeTab & storage, got {manifest.get('permissions')}"
    )
    assert manifest.get("host_permissions") == ["https://api.gumroad.com/*"], (
        f"host_permissions must be strictly https://api.gumroad.com/*, got {manifest.get('host_permissions')}"
    )
    assert "<all_urls>" not in manifest_str, "<all_urls> is forbidden"
    assert "*://*/*" not in manifest_str, "*://*/* is forbidden"

    cs_matches = manifest["content_scripts"][0]["matches"]
    assert cs_matches == [
        "https://chatgpt.com/*",
        "https://claude.ai/*",
        "https://gemini.google.com/*",
    ], f"Unexpected content_scripts matches: {cs_matches}"

    # Ensure every referenced file exists
    for icon_path in manifest["icons"].values():
        assert (EXT_DIR / icon_path).is_file(), f"Missing icon: {icon_path}"
    for js_path in manifest["content_scripts"][0]["js"]:
        assert (EXT_DIR / js_path).is_file(), f"Missing content script: {js_path}"
    for css_path in manifest["content_scripts"][0]["css"]:
        assert (EXT_DIR / css_path).is_file(), f"Missing content css: {css_path}"
    assert (EXT_DIR / manifest["background"]["service_worker"]).is_file()
    assert (EXT_DIR / manifest["action"]["default_popup"]).is_file()

    # Strict MV3 CSP audit on popup HTML
    popup_html = (EXT_DIR / "popup" / "popup.html").read_text(encoding="utf-8")
    assert not re.search(r"<script(?![^>]*\bsrc=)", popup_html, re.IGNORECASE), "Inline <script> forbidden by MV3 CSP"
    assert not re.search(r"\bon[a-z]+\s*=", popup_html, re.IGNORECASE), "Inline event handlers forbidden by MV3 CSP"
    assert "cdn.jsdelivr" not in popup_html.lower() and "unpkg.com" not in popup_html.lower()

    # Strict static JS audit: no eval, no new Function, no CDNs, and ZERO test bypass keys in production build
    forbidden_patterns = [
        (r"\beval\s*\(", "eval() forbidden"),
        (r"new\s+Function", "new Function forbidden"),
        (r"cdn\.jsdelivr|unpkg\.com|cdnjs\.cloudflare", "External CDN forbidden"),
        (r"OFFLINE_TEST_KEYS|offlineTestMode|DEMO-PRO|PRO-TEST", "Test/bypass license key forbidden in production"),
    ]
    for js_file in EXT_DIR.rglob("*.js"):
        src = js_file.read_text(encoding="utf-8")
        for pat, err_msg in forbidden_patterns:
            assert not re.search(pat, src, re.IGNORECASE), f"{err_msg} in {js_file.relative_to(EXT_DIR)}"


def main() -> int:
    print("=== PromptKit Automated Verification Suite ===")
    browser_data = run_browser_tests()

    passed_count = 0
    failed_count = 0
    for item in browser_data["results"]:
        status = "PASS" if item["passed"] else "FAIL"
        print(f"  [{status}] {item['name']}")
        if item["passed"]:
            passed_count += 1
        else:
            failed_count += 1
            print(f"         Error: {item.get('error')}")

    py_tests = [
        (
            "Pro JSON backup artifact schema & Korean UTF-8 verification",
            lambda: verify_backup_json_artifact(browser_data["artifacts"]["backupJson"]),
        ),
        (
            "Generated PNG icon signatures & exact dimensions (16/32/48/128)",
            verify_png_icons,
        ),
        (
            "Popup UI Headless Chrome smoke test (5 starters, 5/10 quota, CleanParse Lab ChatTable promo)",
            verify_popup_renders_in_headless_chrome,
        ),
        (
            "MV3 manifest minimal permissions, strict CSP & ZERO production bypass key audit",
            verify_manifest_csp_and_no_bypass_keys,
        ),
    ]

    for name, fn in py_tests:
        try:
            fn()
            print(f"  [PASS] {name}")
            passed_count += 1
        except Exception as exc:  # noqa: BLE001
            print(f"  [FAIL] {name}")
            print(f"         Error: {exc}")
            failed_count += 1

    total = passed_count + failed_count
    print(f"\nResult: {passed_count}/{total} tests passed.")
    return 0 if failed_count == 0 and browser_data.get("allPassed") else 1


if __name__ == "__main__":
    sys.exit(main())
