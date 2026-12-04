/**
 * PromptKit — First-Install Starter Prompts (5 practical templates)
 * Preloaded on first install so users experience immediate value within 5 seconds:
 * 1. Email Polish  2. Meeting Notes Summary  3. Code Review  4. Translation  5. Report Draft
 */
(function (root) {
  'use strict';

  const ns = (root.PromptKit = root.PromptKit || {});

  const STARTER_FOLDERS = [
    'Writing',
    'Productivity',
    'Engineering'
  ];

  function createStarterPrompts(nowIso) {
    const ts = nowIso || new Date().toISOString();
    return [
      {
        id: 'starter-email-polish',
        title: 'Email Polish',
        folder: 'Writing',
        shortcut: 'email',
        body:
          'Rewrite the email below so it is clear, concise, and {{tone:professional}} for {{audience:my manager}}. Preserve all key facts and end with a polite, actionable next step.\n\nDraft email:\n{{email_draft}}',
        createdAt: ts,
        updatedAt: ts,
        usageCount: 0,
        isStarter: true
      },
      {
        id: 'starter-meeting-summary',
        title: 'Meeting Notes Summary',
        folder: 'Productivity',
        shortcut: 'meeting',
        body:
          'Summarize the meeting notes below for {{audience:the product team}}. Organize the output into three crisp sections:\n1. Key Decisions\n2. Action Items (Owner + Due Date)\n3. Open Questions & Risks\n\nMeeting notes:\n{{meeting_notes}}',
        createdAt: ts,
        updatedAt: ts,
        usageCount: 0,
        isStarter: true
      },
      {
        id: 'starter-code-review',
        title: 'Senior Code Review',
        folder: 'Engineering',
        shortcut: 'review',
        body:
          'Act as a senior {{language:TypeScript}} engineer. Review the code below for bugs, edge cases, security risks, and maintainability. List findings by severity and include concrete refactored snippets.\n\nCode:\n```{{language:TypeScript}}\n{{code_snippet}}\n```',
        createdAt: ts,
        updatedAt: ts,
        usageCount: 0,
        isStarter: true
      },
      {
        id: 'starter-translation',
        title: 'Natural Translation',
        folder: 'Writing',
        shortcut: 'translate',
        body:
          'Translate the text below into natural, idiomatic {{target_language:English}} using a {{tone:clear and natural}} register. Preserve technical terms, formatting, and nuance without extra commentary.\n\nSource text:\n{{source_text}}',
        createdAt: ts,
        updatedAt: ts,
        usageCount: 0,
        isStarter: true
      },
      {
        id: 'starter-report-draft',
        title: 'Executive Report Draft',
        folder: 'Productivity',
        shortcut: 'report',
        body:
          'Draft a structured executive report on {{topic}} for {{audience:leadership}} in a {{tone:concise, data-driven}} tone. Include:\n- Executive Summary\n- Key Findings\n- Risks & Trade-offs\n- Recommended Next Steps\n\nKey points:\n{{key_points}}',
        createdAt: ts,
        updatedAt: ts,
        usageCount: 0,
        isStarter: true
      }
    ];
  }

  ns.StarterPrompts = {
    STARTER_FOLDERS,
    createStarterPrompts
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
