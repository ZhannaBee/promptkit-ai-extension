/**
 * PromptKit — Safe AI Editor Detector & Text Injector
 * Supports:
 * - ChatGPT (chatgpt.com): #prompt-textarea (ProseMirror contenteditable OR <textarea>)
 * - Claude (claude.ai): div.ProseMirror[contenteditable="true"]
 * - Google Gemini (gemini.google.com): rich-textarea .ql-editor[contenteditable="true"]
 *
 * Uses native HTMLTextAreaElement value setter + InputEvent for React controlled textareas,
 * and Selection API + beforeinput/execCommand/Range fallback + InputEvent for ProseMirror & Quill
 * so host framework state never breaks.
 */
(function (root) {
  'use strict';

  const ns = (root.PromptKit = root.PromptKit || {});

  const OVERLAY_ROOT_ID = 'promptkit-overlay-root';
  const SLASH_TRIGGER_REGEX = /(?:^|[\s\u00A0\n])(\/p)$/;

  const PRIMARY_EDITOR_SELECTORS = [
    '#prompt-textarea',
    'div.ProseMirror[contenteditable="true"]',
    'rich-textarea .ql-editor[contenteditable="true"]',
    '.ql-editor[contenteditable="true"]',
    'textarea[data-id]',
    'textarea[placeholder]',
    '[role="textbox"][contenteditable="true"]',
    '[contenteditable="true"]'
  ];

  function isInsidePromptKitOverlay(node) {
    if (!node) return false;
    const el = node.nodeType === 1 ? node : node.parentElement;
    if (!el) return false;
    if (el.id === OVERLAY_ROOT_ID) return true;
    if (typeof el.closest === 'function' && el.closest('#' + OVERLAY_ROOT_ID)) return true;
    const rootNode = typeof el.getRootNode === 'function' ? el.getRootNode() : null;
    if (rootNode && rootNode.host && rootNode.host.id === OVERLAY_ROOT_ID) return true;
    return false;
  }

  function isContentEditableEl(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.isContentEditable) return true;
    const attr = el.getAttribute('contenteditable');
    return attr === '' || attr === 'true' || attr === 'plaintext-only';
  }

  function resolveEditableTarget(node) {
    if (!node) return null;
    const el = node.nodeType === 1 ? node : node.parentElement;
    if (!el || isInsidePromptKitOverlay(el)) return null;

    if (el.tagName === 'TEXTAREA') {
      if (el.disabled || el.readOnly) return null;
      return el;
    }

    // Walk up to the outermost contenteditable root (ProseMirror / Quill)
    let cur = el;
    let editableRoot = null;
    while (cur && cur.nodeType === 1 && cur !== document.body && cur !== document.documentElement) {
      if (isInsidePromptKitOverlay(cur)) return null;
      if (isContentEditableEl(cur)) {
        editableRoot = cur;
      } else if (editableRoot) {
        break;
      }
      cur = cur.parentElement;
    }
    return editableRoot;
  }

  function findPrimaryEditor(doc) {
    const d = doc || document;
    const active = resolveEditableTarget(d.activeElement);
    if (active) return active;

    for (const sel of PRIMARY_EDITOR_SELECTORS) {
      const candidates = d.querySelectorAll(sel);
      for (const el of candidates) {
        if (isInsidePromptKitOverlay(el)) continue;
        const resolved = resolveEditableTarget(el);
        if (!resolved) continue;
        const rect = resolved.getBoundingClientRect();
        if (rect.width > 0 || rect.height > 0 || d.body.contains(resolved)) {
          return resolved;
        }
      }
    }
    return null;
  }

  function getEditorText(editor) {
    if (!editor) return '';
    if (editor.tagName === 'TEXTAREA') {
      return editor.value || '';
    }
    return (editor.innerText !== undefined ? editor.innerText : editor.textContent) || '';
  }

  function getTextBeforeCaret(editor) {
    if (!editor) return '';
    if (editor.tagName === 'TEXTAREA') {
      const pos = typeof editor.selectionStart === 'number' ? editor.selectionStart : editor.value.length;
      return editor.value.slice(0, pos);
    }

    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) {
      return getEditorText(editor);
    }
    const range = sel.getRangeAt(0);
    if (!editor.contains(range.endContainer)) {
      return '';
    }
    try {
      const pre = document.createRange();
      pre.selectNodeContents(editor);
      pre.setEnd(range.endContainer, range.endOffset);
      return pre.toString();
    } catch (_) {
      return getEditorText(editor);
    }
  }

  function detectSlashTrigger(editor) {
    const before = getTextBeforeCaret(editor);
    if (!before) return false;
    return SLASH_TRIGGER_REGEX.test(before);
  }

  function captureEditorContext(editor, mode) {
    const ctx = {
      editor,
      mode: mode || 'shortcut', // 'slash' | 'shortcut'
      isTextarea: editor.tagName === 'TEXTAREA',
      selectionStart: 0,
      selectionEnd: 0,
      savedRange: null,
      anchorRect: null
    };

    if (ctx.isTextarea) {
      ctx.selectionStart = typeof editor.selectionStart === 'number' ? editor.selectionStart : editor.value.length;
      ctx.selectionEnd = typeof editor.selectionEnd === 'number' ? editor.selectionEnd : ctx.selectionStart;
      ctx.anchorRect = editor.getBoundingClientRect();
      return ctx;
    }

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const r = sel.getRangeAt(0);
      if (editor.contains(r.startContainer) && editor.contains(r.endContainer)) {
        ctx.savedRange = r.cloneRange();
        const rect = r.getBoundingClientRect();
        if (rect && (rect.width > 0 || rect.height > 0 || rect.top > 0 || rect.left > 0)) {
          ctx.anchorRect = rect;
        }
      }
    }
    if (!ctx.anchorRect) {
      ctx.anchorRect = editor.getBoundingClientRect();
    }
    return ctx;
  }

  function dispatchSafeInputEvents(target, dataText, inputType) {
    try {
      const inputEvt = new InputEvent('input', {
        bubbles: true,
        cancelable: false,
        inputType: inputType || 'insertText',
        data: dataText
      });
      target.dispatchEvent(inputEvt);
    } catch (_) {
      target.dispatchEvent(new Event('input', { bubbles: true }));
    }
    target.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /**
   * Find a Range covering the `count` characters immediately preceding `endRange` inside `editor`.
   */
  function createBackwardRange(editor, endRange, count) {
    const startContainer = endRange.endContainer;
    const startOffset = endRange.endOffset;

    if (startContainer.nodeType === 3 && startOffset >= count) {
      const r = document.createRange();
      r.setStart(startContainer, startOffset - count);
      r.setEnd(startContainer, startOffset);
      return r;
    }

    // Walk text nodes inside editor up to endRange
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) {
      textNodes.push(node);
    }

    // Locate where endContainer/endOffset falls in textNodes
    let endNodeIdx = -1;
    let endCharOffset = 0;

    if (startContainer.nodeType === 3) {
      endNodeIdx = textNodes.indexOf(startContainer);
      endCharOffset = startOffset;
    } else {
      // Element container: find last text node before offset
      for (let i = textNodes.length - 1; i >= 0; i--) {
        const cmp = document.createRange();
        cmp.selectNodeContents(textNodes[i]);
        if (cmp.compareBoundaryPoints(Range.END_TO_END, endRange) <= 0) {
          endNodeIdx = i;
          endCharOffset = textNodes[i].nodeValue.length;
          break;
        }
      }
    }

    if (endNodeIdx === -1) return null;

    let remaining = count;
    let curIdx = endNodeIdx;
    let curOffset = endCharOffset;

    while (curIdx >= 0 && remaining > 0) {
      const available = curOffset;
      if (available >= remaining) {
        const r = document.createRange();
        r.setStart(textNodes[curIdx], curOffset - remaining);
        r.setEnd(textNodes[endNodeIdx], endCharOffset);
        return r;
      }
      remaining -= available;
      curIdx -= 1;
      if (curIdx >= 0) {
        curOffset = textNodes[curIdx].nodeValue.length;
      }
    }
    return null;
  }

  /**
   * Build a DocumentFragment with text nodes and <br> for newlines, returning fragment & last node.
   */
  function createTextFragment(text) {
    const frag = document.createDocumentFragment();
    const lines = String(text || '').split('\n');
    let lastNode = null;
    for (let i = 0; i < lines.length; i++) {
      if (i > 0) {
        const br = document.createElement('br');
        frag.appendChild(br);
        lastNode = br;
      }
      if (lines[i].length > 0 || lines.length === 1) {
        const tn = document.createTextNode(lines[i]);
        frag.appendChild(tn);
        lastNode = tn;
      }
    }
    return { frag, lastNode };
  }

  function insertIntoTextarea(textarea, text, ctx) {
    textarea.focus();

    const currentVal = textarea.value || '';
    let start = ctx && typeof ctx.selectionStart === 'number' ? ctx.selectionStart : textarea.selectionStart;
    let end = ctx && typeof ctx.selectionEnd === 'number' ? ctx.selectionEnd : textarea.selectionEnd;

    if (typeof start !== 'number' || start > currentVal.length) start = currentVal.length;
    if (typeof end !== 'number' || end > currentVal.length) end = start;

    if (ctx && ctx.mode === 'slash' && start >= 2 && currentVal.slice(start - 2, start) === '/p') {
      start -= 2;
    }

    const nextValue = currentVal.slice(0, start) + text + currentVal.slice(end);
    const nativeSetter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');

    if (nativeSetter && typeof nativeSetter.set === 'function') {
      nativeSetter.set.call(textarea, nextValue);
    } else {
      textarea.value = nextValue;
    }

    const caretPos = start + text.length;
    try {
      textarea.setSelectionRange(caretPos, caretPos);
    } catch (_) {
      // Ignore selection errors on hidden elements
    }

    dispatchSafeInputEvents(textarea, text, 'insertText');
    return { ok: true, targetType: 'textarea', value: textarea.value };
  }

  function insertIntoContentEditable(editor, text, ctx) {
    editor.focus();
    const sel = window.getSelection();
    if (!sel) {
      return { ok: false, error: 'no_selection_api' };
    }

    // Restore saved range or create collapsed range at the end of the editor
    let range = null;
    if (ctx && ctx.savedRange && editor.contains(ctx.savedRange.startContainer) && editor.contains(ctx.savedRange.endContainer)) {
      range = ctx.savedRange.cloneRange();
    } else if (sel.rangeCount > 0 && editor.contains(sel.getRangeAt(0).endContainer)) {
      range = sel.getRangeAt(0).cloneRange();
    } else {
      range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
    }

    // If triggered by /p, select the preceding 2-char "/p" token so it gets cleanly replaced
    if (ctx && ctx.mode === 'slash') {
      const slashRange = createBackwardRange(editor, range, 2);
      if (slashRange && slashRange.toString() === '/p') {
        range = slashRange;
      }
    }

    sel.removeAllRanges();
    sel.addRange(range);

    const beforeText = getEditorText(editor);

    // Fire cancelable beforeinput so ProseMirror / Quill hooks can observe it
    let beforeInputCanceled = false;
    try {
      const beforeEvt = new InputEvent('beforeinput', {
        bubbles: true,
        cancelable: true,
        inputType: 'insertText',
        data: text
      });
      beforeInputCanceled = !editor.dispatchEvent(beforeEvt);
    } catch (_) {
      // Older InputEvent fallback
    }

    // If the host framework intercepted beforeinput and already updated the DOM, stop here
    if (beforeInputCanceled && getEditorText(editor) !== beforeText) {
      return { ok: true, targetType: 'contenteditable', method: 'beforeinput', value: getEditorText(editor) };
    }

    // Primary strategy: document.execCommand('insertText') (best compatibility with ProseMirror & Quill)
    let insertedByCommand = false;
    try {
      if (typeof document.execCommand === 'function') {
        const execOk = document.execCommand('insertText', false, text);
        const afterCmdText = getEditorText(editor);
        const expectedSnippet = text.split('\n')[0].slice(0, 24);
        if (execOk && afterCmdText !== beforeText && (!expectedSnippet || afterCmdText.includes(expectedSnippet))) {
          insertedByCommand = true;
        }
      }
    } catch (_) {
      insertedByCommand = false;
    }

    if (insertedByCommand) {
      // Ensure Quill / Angular / React listeners definitely receive an InputEvent
      dispatchSafeInputEvents(editor, text, 'insertText');
      return { ok: true, targetType: 'contenteditable', method: 'execCommand', value: getEditorText(editor) };
    }

    // Fallback strategy: Pure Selection/Range DOM manipulation + InputEvent
    const liveRange = sel.rangeCount > 0 && editor.contains(sel.getRangeAt(0).startContainer)
      ? sel.getRangeAt(0)
      : range;

    liveRange.deleteContents();
    const { frag, lastNode } = createTextFragment(text);
    liveRange.insertNode(frag);

    if (lastNode) {
      const endRange = document.createRange();
      if (lastNode.nodeType === 3) {
        endRange.setStart(lastNode, lastNode.nodeValue.length);
        endRange.setEnd(lastNode, lastNode.nodeValue.length);
      } else {
        endRange.setStartAfter(lastNode);
        endRange.setEndAfter(lastNode);
      }
      sel.removeAllRanges();
      sel.addRange(endRange);
    }

    dispatchSafeInputEvents(editor, text, 'insertText');
    return { ok: true, targetType: 'contenteditable', method: 'range', value: getEditorText(editor) };
  }

  function insertText(ctxOrEditor, text) {
    const isCtx = ctxOrEditor && typeof ctxOrEditor === 'object' && 'editor' in ctxOrEditor;
    const ctx = isCtx ? ctxOrEditor : captureEditorContext(ctxOrEditor, 'shortcut');
    const editor = ctx && ctx.editor;
    if (!editor) {
      return { ok: false, error: 'no_editor', message: 'No active AI chat input found.' };
    }

    const str = String(text || '');
    if (editor.tagName === 'TEXTAREA') {
      return insertIntoTextarea(editor, str, ctx);
    }
    return insertIntoContentEditable(editor, str, ctx);
  }

  ns.EditorInjector = {
    OVERLAY_ROOT_ID,
    SLASH_TRIGGER_REGEX,
    isInsidePromptKitOverlay,
    resolveEditableTarget,
    findPrimaryEditor,
    getEditorText,
    getTextBeforeCaret,
    detectSlashTrigger,
    captureEditorContext,
    insertText
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
