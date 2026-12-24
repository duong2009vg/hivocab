// src/components/learning/typingImeUtils.js
// Pure helpers for normalizing English letter input and recovering the real keystroke
// when Vietnamese IMEs (UniKey/EVKey Telex/VNI, Windows/macOS native Telex, mobile IMEs)
// rewrite previously typed characters during English typing exercises.

const COMBINING_ACUTE = '\u0301'; // s / 1
const COMBINING_GRAVE = '\u0300'; // f / 2
const COMBINING_HOOK = '\u0309'; // r / 3
const COMBINING_TILDE = '\u0303'; // x / 4
const COMBINING_DOT = '\u0323'; // j / 5
const COMBINING_CIRCUMFLEX = '\u0302'; // a/e/o / 6
const COMBINING_BREVE = '\u0306'; // w / 8
const COMBINING_HORN = '\u031b'; // w / 7

const TONE_TO_TELEX = {
  [COMBINING_ACUTE]: 's',
  [COMBINING_GRAVE]: 'f',
  [COMBINING_HOOK]: 'r',
  [COMBINING_TILDE]: 'x',
  [COMBINING_DOT]: 'j',
};

const TONE_TO_VNI = {
  [COMBINING_ACUTE]: '1',
  [COMBINING_GRAVE]: '2',
  [COMBINING_HOOK]: '3',
  [COMBINING_TILDE]: '4',
  [COMBINING_DOT]: '5',
};

export function cleanTypedChar(raw) {
  if (!raw) return '';
  return String(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9\-']/g, '');
}

/**
 * Inspect a single character for Vietnamese diacritics / modifiers.
 */
export function decodeVietnameseChar(ch) {
  if (!ch) {
    return {
      base: '',
      toneKey: null,
      modKey: null,
      vniToneKey: null,
      vniModKey: null,
      isVietnamese: false,
    };
  }

  const raw = String(ch);
  if (raw === 'đ' || raw === 'Đ') {
    return {
      base: raw === 'Đ' ? 'D' : 'd',
      toneKey: null,
      modKey: 'd',
      vniToneKey: null,
      vniModKey: '9',
      isVietnamese: true,
    };
  }

  const nfd = raw.normalize('NFD');
  const base = nfd[0] || '';
  const baseLower = base.toLowerCase();
  let toneKey = null;
  let vniToneKey = null;
  let modKey = null;
  let vniModKey = null;

  for (let i = 1; i < nfd.length; i += 1) {
    const mark = nfd[i];
    if (TONE_TO_TELEX[mark]) {
      toneKey = TONE_TO_TELEX[mark];
      vniToneKey = TONE_TO_VNI[mark];
    } else if (mark === COMBINING_CIRCUMFLEX) {
      if (baseLower === 'a' || baseLower === 'e' || baseLower === 'o') {
        modKey = baseLower;
        vniModKey = '6';
      }
    } else if (mark === COMBINING_BREVE) {
      modKey = 'w';
      vniModKey = '8';
    } else if (mark === COMBINING_HORN) {
      modKey = 'w';
      vniModKey = '7';
    }
  }

  return {
    base,
    toneKey,
    modKey,
    vniToneKey,
    vniModKey,
    isVietnamese: Boolean(toneKey || modKey),
  };
}

/**
 * Decode a standalone character (NO preceding synthetic Backspace) from Vietnamese IME.
 * Example: pressing 'w' in Telex with empty/consonant buffer produces standalone 'ư'.
 */
export function normalizeStandaloneTypedText(rawText, { expectedChar = '' } = {}) {
  const expectedLower = cleanTypedChar(expectedChar).toLowerCase();
  const out = [];
  for (const ch of String(rawText || '')) {
    if (ch === ' ') {
      out.push(' ');
      continue;
    }
    const lower = ch.toLowerCase();
    // In Telex, standalone 'ư' comes from pressing 'w' (never 'u')
    if (lower === 'ư') {
      out.push(expectedLower === 'u' ? 'u' : 'w');
      continue;
    }
    const cleaned = cleanTypedChar(ch);
    if (cleaned) out.push(cleaned);
  }
  return out.join('');
}

/**
 * Resolve an input burst that arrived immediately after `backspaceCount` Backspace keydowns
 * (UniKey / EVKey synthetic Backspace + replacement burst on Windows/macOS).
 *
 * Returns:
 *   { action: 'ime_key', text: string } -> cancel pending Backspaces and type `text`
 *   { action: 'backspace_then_type', text: string } -> execute pending Backspaces, then type `text`
 */
export function resolveImeBackspaceBurst(
  burst,
  backspaceCount,
  { expectedChar = '', prevChar = '', wordPrefix = '' } = {}
) {
  const chars = Array.from(String(burst || ''));
  if (chars.length === 0) {
    return { action: 'backspace_then_type', text: '' };
  }

  const expectedLower = cleanTypedChar(expectedChar).toLowerCase();
  const prevLower = cleanTypedChar(prevChar).toLowerCase();
  const prefixLower = String(wordPrefix || '').toLowerCase();

  // 1. Check if any character in the burst carries a Vietnamese accent/modifier
  let foundTone = null;
  let foundMod = null;
  let foundVniTone = null;
  let foundVniMod = null;
  for (const ch of chars) {
    const info = decodeVietnameseChar(ch);
    if (info.toneKey) {
      foundTone = info.toneKey;
      foundVniTone = info.vniToneKey;
    }
    if (info.modKey) {
      foundMod = info.modKey;
      foundVniMod = info.vniModKey;
    }
  }

  if (foundTone || foundMod) {
    // Prefer exact match with expectedChar (handles both Telex & VNI and combined accents like 'ớ', 'ấ')
    const candidates = [foundTone, foundMod, foundVniTone, foundVniMod].filter(Boolean);
    if (expectedLower && candidates.includes(expectedLower)) {
      return { action: 'ime_key', text: expectedLower };
    }
    // Otherwise tone mark was most recently applied (e.g. 'ưởd' + 's' -> 'ướd'); fall back to modifier ('ô' -> 'o', 'đ' -> 'd')
    return { action: 'ime_key', text: foundTone || foundMod };
  }

  // 2. No Vietnamese diacritics in burst (plain ASCII):
  const cleaned = cleanTypedChar(burst);
  if (!cleaned) {
    return { action: 'backspace_then_type', text: '' };
  }

  // 2a. Telex undo: e.g. 'á' + 's' -> 1 BS + 'as'; 'ẻa' + 'r' -> 2 BS + 'ear'; 'ô' + 'o' -> 1 BS + 'oo'
  if (cleaned.length > backspaceCount) {
    return { action: 'ime_key', text: cleaned[cleaned.length - 1] };
  }

  // 2b. Telex 'z' tone removal across >= 2 chars: e.g. 'ỏi' + 'z' -> 2 BS + 'oi' (in 'memorize')
  if (cleaned.length === backspaceCount && cleaned.length >= 2) {
    return { action: 'ime_key', text: 'z' };
  }

  // 2c. Single char + single Backspace: distinguish UniKey ('ư' + 'w' -> BS + 'w', or 'á' + 'z' -> BS + 'a')
  // from a genuinely fast human pressing Backspace and typing a new single letter.
  if (cleaned.length === 1 && backspaceCount === 1) {
    const singleLower = cleaned.toLowerCase();
    if (singleLower === 'w' && prevLower === 'w') {
      return { action: 'ime_key', text: 'w' };
    }
    if (expectedLower === 'z' && prefixLower.includes(singleLower)) {
      return { action: 'ime_key', text: 'z' };
    }
  }

  return { action: 'backspace_then_type', text: cleaned };
}

/**
 * Extract the newly typed character(s) during an OS/mobile IME composition update
 * when `prevText` transitions to `nextText` (e.g. "a" -> "á" => "s", "ea" -> "ẻa" => "r", "á" -> "as" => "s").
 */
export function extractComposingDelta(prevText, nextText, { expectedChar = '' } = {}) {
  const prev = String(prevText || '');
  const next = String(nextText || '');
  if (!next || next === prev) return '';

  // Pure append (e.g. "" -> "f", "f" -> "fa")
  if (next.startsWith(prev)) {
    const added = next.slice(prev.length);
    return normalizeStandaloneTypedText(added, { expectedChar });
  }

  // Find longest common prefix between prev and next
  let prefixLen = 0;
  while (prefixLen < prev.length && prefixLen < next.length && prev[prefixLen] === next[prefixLen]) {
    prefixLen += 1;
  }

  const prevTail = prev.slice(prefixLen);
  const nextTail = next.slice(prefixLen);
  if (!nextTail) return '';

  const resolved = resolveImeBackspaceBurst(nextTail, prevTail.length, {
    expectedChar,
    prevChar: prev.slice(-1),
    wordPrefix: cleanTypedChar(prev),
  });
  return resolved.text || '';
}
