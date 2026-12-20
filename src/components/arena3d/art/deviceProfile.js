// src/components/arena3d/art/deviceProfile.js
// Smart 3-tier GPU/Device capability detector & render budget resolver for Vocab Battle 3D.
// Replaces naive `innerWidth < 768` check so flagship phones run crisp while older laptops/low-RAM phones stay 60fps.

let cachedAutoTier = null;
let activeTier = 'medium';

const WEAK_GPU_RE = /swiftshader|llvmpipe|software|mali-4|mali-t|adreno\s*\(tm\)\s*[2345]\d\d|powervr\s*sgx|intel\(r\)\s*hd\s*graphics\s*(2|3|4|5)\d\d\d|intel\(r\)\s*uhd\s*graphics\s*600/i;
const STRONG_GPU_RE = /apple\s*(m[1-9]|a1[4-9]|gpu)|nvidia|geforce|rtx|gtx|radeon\s*rx|adreno\s*\(tm\)\s*[78]\d\d|mali-g7[7-9]|mali-g[89]|immortalis|xclipse/i;

function probeWebGLRendererString() {
  if (typeof document === 'undefined') return '';
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false });
    if (!gl) return '';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const str = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
    try {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    } catch (_) {}
    return str;
  } catch {
    return '';
  }
}

export function detectAutoGraphicsTier() {
  if (cachedAutoTier) return cachedAutoTier;
  if (typeof window === 'undefined') return 'medium';

  const prefersReduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  const cores = Number(navigator?.hardwareConcurrency) || 0;
  const mem = Number(navigator?.deviceMemory) || 0; // GB (Chrome/Edge/Android; undefined on Safari)
  const rendererStr = probeWebGLRendererString();

  if (prefersReduced || WEAK_GPU_RE.test(rendererStr) || (mem > 0 && mem <= 2) || (cores > 0 && cores <= 2)) {
    cachedAutoTier = 'low';
    return cachedAutoTier;
  }

  const isMobileUA = /Android|iPhone|iPad|iPod/i.test(navigator?.userAgent || '');
  const isAppleMobile = /iPhone|iPad/i.test(navigator?.userAgent || '');

  if (
    STRONG_GPU_RE.test(rendererStr) ||
    (!isMobileUA && (mem >= 8 || cores >= 8)) ||
    (isAppleMobile && (window.devicePixelRatio || 1) >= 3 && Math.min(window.screen?.width || 0, window.screen?.height || 0) >= 390)
  ) {
    cachedAutoTier = 'high';
    return cachedAutoTier;
  }

  if ((mem > 0 && mem <= 4) || (cores > 0 && cores <= 4) || isMobileUA) {
    cachedAutoTier = 'medium';
    return cachedAutoTier;
  }

  cachedAutoTier = 'medium';
  return cachedAutoTier;
}

export function resolveGraphicsTier(preference = 'auto') {
  const pref = String(preference || 'auto').toLowerCase();
  if (pref === 'high' || pref === 'medium' || pref === 'low') {
    return pref;
  }
  return detectAutoGraphicsTier();
}

export function setActiveGraphicsTier(tier) {
  if (tier === 'high' || tier === 'medium' || tier === 'low') {
    activeTier = tier;
  }
}

export function getActiveGraphicsTier() {
  return activeTier;
}

export function getTierRenderBudget(tier = activeTier) {
  if (tier === 'high') {
    return {
      tier: 'high',
      maxDpr: 1.75,
      antialias: true,
      shadows: true,
      shadowMapSize: 1024,
      pcfShadows: true,
      texScale: 1,
      vfxScale: 1,
      skipStaticShadows: false,
      skipCreases: false,
      lobbyFpsCap: 30,
    };
  }
  if (tier === 'low') {
    return {
      tier: 'low',
      maxDpr: 1.0,
      antialias: false,
      shadows: false,
      shadowMapSize: 512,
      pcfShadows: false,
      texScale: 0.6,
      vfxScale: 0.4,
      skipStaticShadows: true,
      skipCreases: true,
      lobbyFpsCap: 24,
    };
  }
  return {
    tier: 'medium',
    maxDpr: 1.35,
    antialias: true,
    shadows: true,
    shadowMapSize: 512,
    pcfShadows: false,
    texScale: 0.85,
    vfxScale: 0.65,
    skipStaticShadows: true,
    skipCreases: false,
    lobbyFpsCap: 30,
  };
}
