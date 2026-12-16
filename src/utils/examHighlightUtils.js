// src/utils/examHighlightUtils.js
// Cozy Crayon Yellow Highlight Engine for THPT Exam Room
// Uses TreeWalker TextNode splitting so highlights safely cross HTML tags (<strong>, <em>, <p>)
// without breaking [data-jump-q] blank buttons or throwing InvalidStateError.

const HL_STORAGE_PREFIX = 'hv_thpt_hl_v1_';
const HL_ATTR = 'data-hi-hl';
const HL_ID_ATTR = 'data-hl-id';
const HL_CLASS = 'hi-crayon-hl';

function isExcludedNode(node) {
  const el = node?.nodeType === 1 ? node : node?.parentElement;
  if (!el) return true;
  if (el.closest('button, [data-jump-q], [data-no-highlight="true"], input, textarea, select')) {
    return true;
  }
  return false;
}

/**
 * Finds the nearest [data-highlightable="true"] container for a DOM node.
 */
export function getHighlightableContainer(node) {
  const el = node?.nodeType === 1 ? node : node?.parentElement;
  if (!el || typeof el.closest !== 'function') return null;
  return el.closest('[data-highlightable="true"]');
}

/**
 * Computes character offset of a (node, offset) pair relative to a container's highlightable text.
 */
function getTextOffsetInContainer(container, targetNode, targetOffset) {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      if (isExcludedNode(n)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  let total = 0;
  let current = walker.nextNode();
  while (current) {
    if (current === targetNode) {
      return total + targetOffset;
    }
    total += current.nodeValue?.length || 0;
    current = walker.nextNode();
  }
  return -1;
}

/**
 * Resolves a character offset inside a container back into a (TextNode, offset) pair.
 */
function resolveTextOffset(container, charOffset) {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      if (isExcludedNode(n)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  let remaining = charOffset;
  let current = walker.nextNode();
  while (current) {
    const len = current.nodeValue?.length || 0;
    if (remaining <= len) {
      return { node: current, offset: Math.max(0, remaining) };
    }
    remaining -= len;
    current = walker.nextNode();
  }
  return null;
}

/**
 * Applies a yellow Cozy Crayon highlight (<mark>) across all valid TextNodes intersecting `range`.
 * Returns the generated highlight id, or null if nothing highlightable was selected.
 */
export function applyYellowHighlight(range, customId) {
  if (!range || range.collapsed) return null;

  const startContainer = getHighlightableContainer(range.startContainer);
  const endContainer = getHighlightableContainer(range.endContainer);
  if (!startContainer || !endContainer || startContainer !== endContainer) {
    return null;
  }

  const hlId = customId || `hl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  // Collect all intersecting TextNodes first (mutating DOM during TreeWalker traversal skips nodes)
  const textNodes = [];
  const walker = document.createTreeWalker(startContainer, NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      if (!n.nodeValue || !n.nodeValue.trim()) {
        // Still allow single spaces inside a multi-word range if intersecting
        if (!n.nodeValue) return NodeFilter.FILTER_REJECT;
      }
      if (isExcludedNode(n)) return NodeFilter.FILTER_REJECT;
      // Avoid double-wrapping already highlighted marks
      if (n.parentElement?.closest(`mark[${HL_ATTR}="true"]`)) {
        return NodeFilter.FILTER_REJECT;
      }
      try {
        if (range.intersectsNode(n)) {
          return NodeFilter.FILTER_ACCEPT;
        }
      } catch {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_REJECT;
    },
  });

  let node = walker.nextNode();
  while (node) {
    textNodes.push(node);
    node = walker.nextNode();
  }

  if (textNodes.length === 0) return null;

  let wrappedCount = 0;
  for (let i = 0; i < textNodes.length; i++) {
    let target = textNodes[i];
    const len = target.nodeValue?.length || 0;
    if (len === 0) continue;

    let start = 0;
    let end = len;
    if (target === range.startContainer) {
      start = Math.max(0, Math.min(len, range.startOffset));
    }
    if (target === range.endContainer) {
      end = Math.max(0, Math.min(len, range.endOffset));
    }
    if (end <= start) continue;

    // Skip pure whitespace fragments at edges
    const slice = target.nodeValue.slice(start, end);
    if (!slice.trim() && textNodes.length === 1) continue;

    if (end < len) {
      target.splitText(end);
    }
    if (start > 0) {
      target = target.splitText(start);
    }

    const mark = document.createElement('mark');
    mark.className = HL_CLASS;
    mark.setAttribute(HL_ATTR, 'true');
    mark.setAttribute(HL_ID_ATTR, hlId);
    target.parentNode?.insertBefore(mark, target);
    mark.appendChild(target);
    wrappedCount += 1;
  }

  return wrappedCount > 0 ? hlId : null;
}

/**
 * Unwraps all <mark> fragments sharing `hlId` inside `rootEl` and normalizes adjacent text nodes.
 */
export function removeHighlightById(rootEl, hlId) {
  if (!rootEl || !hlId) return false;
  const marks = rootEl.querySelectorAll(`mark[${HL_ATTR}="true"][${HL_ID_ATTR}="${CSS.escape(hlId)}"]`);
  if (!marks.length) return false;

  const parents = new Set();
  marks.forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    parents.add(parent);
    while (mark.firstChild) {
      parent.insertBefore(mark.firstChild, mark);
    }
    parent.removeChild(mark);
  });

  parents.forEach((p) => {
    try {
      p.normalize();
    } catch {
      // ignore
    }
  });
  return true;
}

/**
 * Removes every yellow highlight inside `rootEl`.
 */
export function clearAllHighlights(rootEl) {
  if (!rootEl) return 0;
  const marks = rootEl.querySelectorAll(`mark[${HL_ATTR}="true"]`);
  const parents = new Set();
  marks.forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    parents.add(parent);
    while (mark.firstChild) {
      parent.insertBefore(mark.firstChild, mark);
    }
    parent.removeChild(mark);
  });
  parents.forEach((p) => {
    try {
      p.normalize();
    } catch {
      // ignore
    }
  });
  return marks.length;
}

/**
 * Counts unique highlight groups inside `rootEl`.
 */
export function countUniqueHighlights(rootEl) {
  if (!rootEl) return 0;
  const ids = new Set();
  rootEl.querySelectorAll(`mark[${HL_ATTR}="true"]`).forEach((m) => {
    const id = m.getAttribute(HL_ID_ATTR);
    if (id) ids.add(id);
  });
  return ids.size;
}

/**
 * Serializes all highlights inside `[data-highlightable="true"][data-hl-key]` containers
 * into sessionStorage for the current examId so switching mobile views preserves them.
 */
export function saveHighlightsForExam(rootEl, examId) {
  if (!rootEl || !examId || typeof sessionStorage === 'undefined') return;
  try {
    const containers = rootEl.querySelectorAll('[data-highlightable="true"][data-hl-key]');
    const records = [];
    containers.forEach((container) => {
      const key = container.getAttribute('data-hl-key');
      if (!key) return;
      const byId = new Map();
      container.querySelectorAll(`mark[${HL_ATTR}="true"]`).forEach((mark) => {
        const id = mark.getAttribute(HL_ID_ATTR);
        if (!id) return;
        if (!byId.has(id)) byId.set(id, []);
        byId.get(id).push(mark);
      });
      byId.forEach((marks, id) => {
        const firstMark = marks[0];
        const lastMark = marks[marks.length - 1];
        const firstText = firstMark.firstChild;
        const lastText = lastMark.lastChild;
        if (!firstText || !lastText) return;
        const start = getTextOffsetInContainer(container, firstText, 0);
        const end = getTextOffsetInContainer(
          container,
          lastText,
          lastText.nodeValue?.length || 0
        );
        if (start >= 0 && end > start) {
          records.push({ id, key, start, end });
        }
      });
    });

    const storageKey = `${HL_STORAGE_PREFIX}${examId}`;
    if (records.length === 0) {
      sessionStorage.removeItem(storageKey);
    } else {
      sessionStorage.setItem(storageKey, JSON.stringify(records));
    }
  } catch {
    // ignore storage quota / private mode
  }
}

/**
 * Restores previously saved highlights for `examId` into matching `[data-hl-key]` containers.
 */
export function restoreHighlightsForExam(rootEl, examId) {
  if (!rootEl || !examId || typeof sessionStorage === 'undefined') return 0;
  try {
    const raw = sessionStorage.getItem(`${HL_STORAGE_PREFIX}${examId}`);
    if (!raw) return 0;
    const records = JSON.parse(raw);
    if (!Array.isArray(records) || records.length === 0) return 0;

    let restored = 0;
    for (const rec of records) {
      if (!rec?.key || typeof rec.start !== 'number' || typeof rec.end !== 'number') continue;
      const container = rootEl.querySelector(
        `[data-highlightable="true"][data-hl-key="${CSS.escape(rec.key)}"]`
      );
      if (!container) continue;
      // Skip if already restored
      if (container.querySelector(`mark[${HL_ID_ATTR}="${CSS.escape(rec.id)}"]`)) continue;

      const startPos = resolveTextOffset(container, rec.start);
      const endPos = resolveTextOffset(container, rec.end);
      if (!startPos || !endPos) continue;

      const range = document.createRange();
      range.setStart(startPos.node, startPos.offset);
      range.setEnd(endPos.node, endPos.offset);
      if (applyYellowHighlight(range, rec.id)) {
        restored += 1;
      }
    }
    return restored;
  } catch {
    return 0;
  }
}

export function clearSavedHighlightsForExam(examId) {
  if (!examId || typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.removeItem(`${HL_STORAGE_PREFIX}${examId}`);
  } catch {
    // ignore
  }
}
