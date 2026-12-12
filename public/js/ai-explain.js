/**
 * SYNAPSE — Select Text to Ask ChatGPT / Claude
 * Lightweight zero-backend floating toolbar for all public pages.
 */
(function () {
  if (window.__synapseAiExplainInit) return;
  window.__synapseAiExplainInit = true;

  const STYLE_ID = 'synapse-ai-explain-style';
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #synapseSelectToolbar {
        position: absolute;
        z-index: 99999;
        display: none;
        align-items: center;
        gap: 2px;
        padding: 4px;
        border-radius: 999px;
        background: #0f172a;
        border: 1px solid rgba(255, 255, 255, 0.14);
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
        font-family: 'Lexend', 'DM Sans', system-ui, sans-serif;
        user-select: none;
        animation: synapsePopIn 0.14s ease-out;
      }
      [data-theme="light"] #synapseSelectToolbar {
        background: #ffffff;
        border-color: #e2e8f0;
        box-shadow: 0 10px 30px rgba(15, 23, 42, 0.15);
      }
      @media (max-width: 768px) {
        #synapseSelectToolbar.mobile-dock {
          position: fixed !important;
          top: auto !important;
          bottom: 78px !important;
          left: 50% !important;
          transform: translateX(-50%) !important;
          max-width: calc(100vw - 20px);
          overflow-x: auto;
          padding: 5px 6px;
          box-shadow: 0 12px 35px rgba(0, 0, 0, 0.35);
        }
      }
      @keyframes synapsePopIn {
        from { opacity: 0; transform: translateY(4px) scale(0.97); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }
      .syn-sel-btn {
        border: none;
        background: transparent;
        color: #f8fafc;
        font-family: inherit;
        font-size: 12.5px;
        font-weight: 600;
        padding: 6px 12px;
        border-radius: 999px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        white-space: nowrap;
        transition: background 0.15s ease, color 0.15s ease;
      }
      [data-theme="light"] .syn-sel-btn {
        color: #1e293b;
      }
      .syn-sel-btn:hover {
        background: rgba(255, 255, 255, 0.12);
      }
      [data-theme="light"] .syn-sel-btn:hover {
        background: #f1f5f9;
      }
      .syn-sel-btn.primary {
        background: #2563eb;
        color: #ffffff !important;
      }
      .syn-sel-btn.primary:hover {
        background: #1d4ed8;
      }
      .syn-sel-close {
        padding: 6px 9px;
        opacity: 0.65;
        font-size: 13px;
      }
      .syn-sel-close:hover {
        opacity: 1;
      }
    `;
    document.head.appendChild(style);
  }

  const toolbar = document.createElement('div');
  toolbar.id = 'synapseSelectToolbar';
  toolbar.innerHTML = `
    <button type="button" class="syn-sel-btn primary" data-ai="chatgpt" title="Explain with ChatGPT">✨ ChatGPT</button>
    <button type="button" class="syn-sel-btn" data-ai="claude" title="Explain with Claude">Claude</button>
    <button type="button" class="syn-sel-btn" data-ai="copy" title="Copy selected text">📋 Copy</button>
    <button type="button" class="syn-sel-btn syn-sel-close" data-ai="close" title="Close">&times;</button>
  `;
  document.body.appendChild(toolbar);

  let lastSelectedText = '';
  let lastContextText = '';

  function hideToolbar() {
    toolbar.style.display = 'none';
  }

  function isEditableTarget(node) {
    if (!node) return false;
    const el = node.nodeType === 3 ? node.parentElement : node;
    if (!el) return false;
    return Boolean(el.closest('input, textarea, select, [contenteditable="true"]'));
  }

  function buildPrompt(selected, context) {
    const title = document.title || 'SYNAPSE SPPU PYQ Portal';
    const url = window.location.href;
    let prompt = `I'm on "${title}" (${url}).\n\n`;
    if (context && context !== selected) {
      prompt += `Context around it:\n"""${context.slice(0, 450)}"""\n\n`;
    }
    prompt += `The part I want explained:\n"""${selected.slice(0, 500)}"""\n\n`;
    prompt += `Explain this clearly in simple terms for an SPPU Engineering student. Include a quick example if helpful and keep it concise.`;
    return prompt;
  }

  function showToolbarForSelection() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
      hideToolbar();
      return;
    }

    const text = sel.toString().trim();
    if (text.length < 3 || isEditableTarget(sel.anchorNode)) {
      hideToolbar();
      return;
    }

    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      hideToolbar();
      return;
    }

    lastSelectedText = text;
    const parentEl = sel.anchorNode && (sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode);
    const containerEl = parentEl ? (parentEl.closest('p, li, td, article, section, div') || parentEl) : null;
    lastContextText = containerEl ? (containerEl.innerText || '').trim().replace(/\s+/g, ' ') : '';

    const isMobile = window.innerWidth <= 768;
    if (isMobile) {
      toolbar.classList.add('mobile-dock');
      toolbar.style.display = 'flex';
      return;
    }

    toolbar.classList.remove('mobile-dock');
    toolbar.style.display = 'flex';
    const tbRect = toolbar.getBoundingClientRect();
    const scrollX = window.scrollX || window.pageXOffset;
    const scrollY = window.scrollY || window.pageYOffset;

    let top = rect.top + scrollY - tbRect.height - 10;
    if (top < scrollY + 8) {
      top = rect.bottom + scrollY + 10;
    }
    let left = rect.left + scrollX + (rect.width / 2) - (tbRect.width / 2);
    const maxLeft = document.documentElement.clientWidth + scrollX - tbRect.width - 10;
    left = Math.max(scrollX + 10, Math.min(left, maxLeft));

    toolbar.style.top = `${top}px`;
    toolbar.style.left = `${left}px`;
  }

  toolbar.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });

  toolbar.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-ai]');
    if (!btn) return;
    const ai = btn.getAttribute('data-ai');
    if (ai === 'close') {
      hideToolbar();
      window.getSelection()?.removeAllRanges();
      return;
    }
    if (!lastSelectedText) return;
    if (ai === 'copy') {
      const doFeedback = () => {
        const orig = btn.textContent;
        btn.textContent = '✓ Copied';
        setTimeout(() => {
          btn.textContent = orig;
          hideToolbar();
        }, 1200);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(lastSelectedText).then(doFeedback).catch(() => {
          document.execCommand('copy');
          doFeedback();
        });
      } else {
        document.execCommand('copy');
        doFeedback();
      }
      return;
    }
    const prompt = buildPrompt(lastSelectedText, lastContextText);
    const targetUrl = ai === 'claude'
      ? `https://claude.ai/new?q=${encodeURIComponent(prompt)}`
      : `https://chatgpt.com/?q=${encodeURIComponent(prompt)}`;
    window.open(targetUrl, '_blank', 'noopener');
    hideToolbar();
  });

  let selTimer = null;
  document.addEventListener('mouseup', () => {
    clearTimeout(selTimer);
    selTimer = setTimeout(showToolbarForSelection, 20);
  });
  document.addEventListener('touchend', () => {
    clearTimeout(selTimer);
    selTimer = setTimeout(showToolbarForSelection, 150);
  });
  document.addEventListener('selectionchange', () => {
    if (window.innerWidth <= 768) {
      clearTimeout(selTimer);
      selTimer = setTimeout(showToolbarForSelection, 220);
    }
  });
  document.addEventListener('mousedown', (e) => {
    if (!toolbar.contains(e.target)) {
      hideToolbar();
    }
  });
})();
