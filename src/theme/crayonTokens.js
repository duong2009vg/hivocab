// src/theme/crayonTokens.js
// Single source of truth for HiVocab Cozy Crayon design tokens (synced with DESIGN.md)
// + 60fps GPU-composited motion presets calibrated with stringers Motion Track.

export const CRAYON_COLORS = {
  canvas: '#FAF5EB',
  surface: '#FFFDF9',
  surfaceMuted: '#F5EFE3',
  border: '#E3D7C5',
  ink: '#382E2B',
  inkDark: '#211A14',
  muted: '#6E6259',

  primary: '#4D6B53',
  primaryHover: '#3E5943',
  primarySoft: '#E8F1E8',

  accent: '#D95D39',
  accentHover: '#BF4D2C',
  accentSoft: '#FBECE7',

  warning: '#D98A1C',
  warningSoft: '#FEF3C7',

  sky: '#2A7BA0',
  skySoft: '#EAF4FB',
};

export const CRAYON_RADII = {
  sheet: '24px',
  card: '24px',
  listGroup: '16px',
  button: '9999px',
  chip: '9999px',
};

export const CRAYON_MOTION = {
  springOut: 'cubic-bezier(0.22, 1, 0.36, 1)',
  springPop: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
  sheetSnapMs: 260,
  drumRollMs: 420,
  longPressMs: 380,
};

export function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)')?.matches);
}

/**
 * Lightweight haptic pulse (safe no-op on iOS Safari / desktop / reduced-motion).
 */
export function triggerHaptic(pattern = 8) {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  if (prefersReducedMotion()) return;
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore browsers blocking vibrate before user gesture
  }
}
