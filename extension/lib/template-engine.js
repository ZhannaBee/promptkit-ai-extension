/**
 * PromptKit — {{variable}} Template Engine
 * Extracts unique placeholders (preserving first-seen order), supports optional defaults
 * via {{name:default value}}, infers human-friendly labels & multiline inputs, and safely
 * substitutes user values without regex replacement injection ($& / $1 bugs).
 */
(function (root) {
  'use strict';

  const ns = (root.PromptKit = root.PromptKit || {});

  // Matches {{variable_name}} or {{variable_name:default value}}
  const VAR_PATTERN = /\{\{\s*([^{}:]+?)(?:\s*:\s*([^{}]*?))?\s*\}\}/g;

  const MULTILINE_HINTS = [
    'draft',
    'notes',
    'code',
    'text',
    'body',
    'content',
    'points',
    'context',
    'email',
    'input',
    'snippet',
    'transcript',
    'message',
    'passage',
    'details',
    'data'
  ];

  function normalizeVarName(raw) {
    return String(raw || '').trim();
  }

  function formatVarLabel(name) {
    const clean = normalizeVarName(name).replace(/[_-]+/g, ' ');
    if (!clean) return 'Value';
    return clean.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
  }

  function isLikelyMultiline(name) {
    const lower = normalizeVarName(name).toLowerCase();
    return MULTILINE_HINTS.some((hint) => lower.includes(hint));
  }

  /**
   * Extract ordered unique variables from a template string.
   * @param {string} template
   * @returns {Array<{name: string, label: string, defaultValue: string, multiline: boolean}>}
   */
  function extractVariables(template) {
    const src = String(template || '');
    const seen = new Map();
    VAR_PATTERN.lastIndex = 0;

    let match;
    while ((match = VAR_PATTERN.exec(src)) !== null) {
      const name = normalizeVarName(match[1]);
      if (!name) continue;
      const defaultValue = match[2] !== undefined ? String(match[2]).trim() : '';

      if (!seen.has(name)) {
        seen.set(name, {
          name,
          label: formatVarLabel(name),
          defaultValue,
          multiline: isLikelyMultiline(name)
        });
      } else if (defaultValue && !seen.get(name).defaultValue) {
        seen.get(name).defaultValue = defaultValue;
      }
    }
    return Array.from(seen.values());
  }

  function hasVariables(template) {
    return extractVariables(template).length > 0;
  }

  /**
   * Render a template by replacing {{var}} or {{var:default}} tokens.
   * Uses a replacer callback so special `$` sequences in user values are preserved verbatim.
   * @param {string} template
   * @param {Record<string, string>} values
   * @param {{keepUnfilled?: boolean}} [options]
   * @returns {string}
   */
  function renderTemplate(template, values, options) {
    const src = String(template || '');
    const map = values || {};
    const opts = options || {};
    const keepUnfilled = opts.keepUnfilled === true;

    return src.replace(VAR_PATTERN, (fullMatch, rawName, rawDefault) => {
      const name = normalizeVarName(rawName);
      if (!name) return fullMatch;

      const hasOwn = Object.prototype.hasOwnProperty.call(map, name);
      const rawVal = hasOwn ? map[name] : undefined;

      if (rawVal !== undefined && rawVal !== null && String(rawVal) !== '') {
        return String(rawVal);
      }

      if (rawDefault !== undefined && String(rawDefault).trim() !== '') {
        return String(rawDefault).trim();
      }

      return keepUnfilled ? fullMatch : '';
    });
  }

  ns.TemplateEngine = {
    VAR_PATTERN,
    extractVariables,
    hasVariables,
    renderTemplate,
    formatVarLabel,
    isLikelyMultiline
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
