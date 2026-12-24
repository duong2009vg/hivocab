// src/components/wordcraft/toyWoodTextures.js
// Procedural Canvas 2D textures for the Horizontal Rail 3D Toy-Wood Word Craft Workbench:
// - Clean horizontal N×1 wooden blocks (Root = 3 blocks, Prefix = 2 blocks, Suffix = 1-2 blocks, Modifier = 2 blocks)
// - Carved cell dividers so each block visually shows its 1 / 2 / 3 wooden segments
// - Minimalist painted-wood top face: narrow diverse kawaii face tucked directly above crisp word (no boxes/badges)
// - Warm oak Left/Right workbench mat textures with etched Vietnamese titles ("GỐC TỪ" & "GHÉP THÊM")
// - Recessed horizontal N×1 oak assembly rail texture with clear numbered/zoned wooden slots
import * as THREE from 'three';

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function hashString(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const TOY_BLOCK_PALETTES = {
  root: [
    { top: '#36B2F2', side: '#2387C7', dark: '#155D8F' },
    { top: '#94D638', side: '#6CA61D', dark: '#4B780D' },
    { top: '#1DBFAE', side: '#118D7F', dark: '#0A6157' },
    { top: '#FF6352', side: '#CD3E30', dark: '#94241A' },
  ],
  prefix: [
    { top: '#8566F4', side: '#5E40C8', dark: '#3F2496' },
    { top: '#6D7AF7', side: '#4A56CC', dark: '#303A99' },
  ],
  suffix: [
    { top: '#FF64AF', side: '#CD3881', dark: '#941E58' },
    { top: '#FF8566', side: '#CC5539', dark: '#94351F' },
  ],
  modifier: [
    { top: '#FF9B30', side: '#CD6E12', dark: '#914905' },
    { top: '#3AC7D8', side: '#1C92A1', dark: '#0F6470' },
  ],
  chained: {
    top: '#FFCE32',
    side: '#D19A10',
    dark: '#946804',
  },
};

export function isPrimaryRole(role) {
  return (
    role === 'root' ||
    role === 'bound_root' ||
    role === 'col_left' ||
    role === 'idiom_left' ||
    role === 'pv_verb' ||
    role === 'comp_left'
  );
}

export function computeAffixBlockCount(label) {
  const cleanLetters = String(label || '').trim().replace(/^-+|-+$/g, '').trim();
  return cleanLetters.length >= 4 || cleanLetters.includes(' ') ? 2 : 1;
}

/**
 * Determines exact horizontal wooden block length (in grid units) & assembly behavior:
 * - Root / Primary: 3 blocks wide
 * - Prefix / Suffix / Right chunk:
 *     2-3 characters (excluding hyphens) -> 1 block wide
 *     4+ characters (or multi-word)      -> 2 blocks wide
 * - Modifier (V2, V3, So sánh hơn/nhất...): 2 blocks wide — tossed DIRECTLY onto a Root block!
 */
export function getHorizontalBlockSpec(tile, isMerged = false) {
  const role = tile?.role || 'root';
  const label = String(tile?.label || '').trim();

  if (isMerged || isPrimaryRole(role)) {
    return {
      blocks: 3,
      slotKind: 'root',
      tossDirectlyOnRoot: false,
    };
  }
  if (role === 'prefix') {
    return {
      blocks: computeAffixBlockCount(label),
      slotKind: 'prefix', // Must be placed BEFORE (to the left of) root
      tossDirectlyOnRoot: false,
    };
  }
  if (role === 'modifier') {
    return {
      blocks: 2,
      slotKind: 'modifier', // Inflection/comparison — throw directly onto target root!
      tossDirectlyOnRoot: true,
    };
  }
  // Suffix, phrasal particle, compound/collocation right piece -> must be placed AFTER (to the right of) root
  return {
    blocks: computeAffixBlockCount(label),
    slotKind: 'suffix',
    tossDirectlyOnRoot: false,
  };
}

export function pickBlockPalette(role, index = 0, isMerged = false) {
  if (isMerged) return TOY_BLOCK_PALETTES.chained;
  if (isPrimaryRole(role)) {
    const list = TOY_BLOCK_PALETTES.root;
    return list[Math.abs(index) % list.length];
  }
  if (role === 'prefix') {
    const list = TOY_BLOCK_PALETTES.prefix;
    return list[Math.abs(index) % list.length];
  }
  if (role === 'modifier') {
    const list = TOY_BLOCK_PALETTES.modifier;
    return list[Math.abs(index) % list.length];
  }
  const list = TOY_BLOCK_PALETTES.suffix;
  return list[Math.abs(index) % list.length];
}

export const IDLE_PERSONALITIES = ['cheerful', 'curious', 'shy', 'chill', 'grin'];

export function pickPersonality(tile, index = 0) {
  const seed = hashString(tile?.id || tile?.label || String(index)) + index * 7;
  return IDLE_PERSONALITIES[seed % IDLE_PERSONALITIES.length];
}

export function createMintFloorTexture() {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = makeRng(77);

  ctx.fillStyle = '#C4E7DA';
  ctx.fillRect(0, 0, size, size);

  const tiles = 4;
  const step = size / tiles;
  for (let i = 0; i < tiles; i++) {
    for (let j = 0; j < tiles; j++) {
      const k = rand();
      ctx.fillStyle =
        k < 0.5
          ? `rgba(255,255,255,${0.06 + rand() * 0.08})`
          : `rgba(56,138,118,${0.04 + rand() * 0.07})`;
      ctx.fillRect(i * step, j * step, step, step);

      const g = ctx.createLinearGradient(i * step, j * step, i * step + step, j * step + step);
      g.addColorStop(0, 'rgba(255,255,255,0.16)');
      g.addColorStop(1, 'rgba(38,108,88,0.07)');
      ctx.fillStyle = g;
      ctx.fillRect(i * step, j * step, step, step);
    }
  }

  for (let i = 0; i < 18000; i++) {
    ctx.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(42,102,84,0.06)';
    ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 2, 1 + rand() * 2);
  }

  ctx.fillStyle = '#9ECDC0';
  for (let i = 0; i <= tiles; i++) {
    ctx.fillRect(i * step - 3, 0, 6, size);
    ctx.fillRect(0, i * step - 3, size, 6);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  for (let i = 0; i <= tiles; i++) {
    ctx.fillRect(i * step + 3, 0, 2, size);
    ctx.fillRect(0, i * step + 3, size, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(42, 42);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

export function createWoodGrainTexture(topHex = '#E3A766', botHex = '#C9843E', seed = 5) {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rand = makeRng(seed);

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, topHex);
  grad.addColorStop(1, botHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 680; i++) {
    const y = rand() * h;
    const x = rand() * w;
    const len = 40 + rand() * 220;
    ctx.strokeStyle =
      i % 4 !== 0
        ? `rgba(118, 62, 22, ${0.065 + rand() * 0.095})`
        : `rgba(255, 238, 204, ${0.14 + rand() * 0.14})`;
    ctx.lineWidth = 0.7 + rand() * 2.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + len * 0.3, y - 3, x + len * 0.7, y + 3, x + len, y + 1);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createPaintedWoodGrainMap() {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rand = makeRng(11);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 360; i++) {
    const y = rand() * h;
    const x = rand() * w;
    const len = 30 + rand() * 120;
    ctx.strokeStyle = `rgba(115, 76, 46, ${0.05 + rand() * 0.095})`;
    ctx.lineWidth = 0.6 + rand() * 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + len * 0.3, y - 2, x + len * 0.7, y + 2, x + len, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Recessed horizontal N×1 oak assembly tray interior (uniform open free-placement slots —
 * no fixed zone locks; players can drop blocks freely anywhere along the wooden rail!).
 */
export function createHorizontalTrayInteriorTexture(cols = 6) {
  const pxPerCol = 180;
  const w = cols * pxPerCol;
  const h = 240;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#F5E8D2';
  ctx.fillRect(0, 0, w, h);

  for (let c = 0; c < cols; c++) {
    const gx = c * pxPerCol;
    const grad = ctx.createRadialGradient(
      gx + pxPerCol * 0.48,
      h * 0.42,
      14,
      gx + pxPerCol * 0.5,
      h * 0.5,
      pxPerCol * 0.8
    );
    grad.addColorStop(0, '#FDF6EA');
    grad.addColorStop(1, '#EEDBC0');
    ctx.fillStyle = grad;
    ctx.fillRect(gx + 3, 3, pxPerCol - 6, h - 6);
  }

  // Uniform carved wooden slot grooves across the entire rail
  for (let c = 0; c <= cols; c++) {
    ctx.strokeStyle = '#D2B58C';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(c * pxPerCol, 0);
    ctx.lineTo(c * pxPerCol, h);
    ctx.stroke();

    if (c < cols) {
      ctx.strokeStyle = 'rgba(255,255,255,0.78)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(c * pxPerCol + 5, 0);
      ctx.lineTo(c * pxPerCol + 5, h);
      ctx.stroke();
    }
  }

  // Realistic inner-rail AO shadow along top & left recessed walls
  const topAO = ctx.createLinearGradient(0, 0, 0, 46);
  topAO.addColorStop(0, 'rgba(115, 66, 26, 0.28)');
  topAO.addColorStop(1, 'rgba(115, 66, 26, 0)');
  ctx.fillStyle = topAO;
  ctx.fillRect(0, 0, w, 46);

  const leftAO = ctx.createLinearGradient(0, 0, 36, 0);
  leftAO.addColorStop(0, 'rgba(115, 66, 26, 0.20)');
  leftAO.addColorStop(1, 'rgba(115, 66, 26, 0)');
  ctx.fillStyle = leftAO;
  ctx.fillRect(0, 0, 36, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Warm carved wooden desk mat texture for the Left ("GỐC TỪ") & Right ("GHÉP THÊM") staging zones.
 */
export function createWoodZoneMatTexture(title, subtitle, tone = 'oak') {
  const w = 768;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rand = makeRng(tone === 'oak' ? 23 : 47);

  const bg = ctx.createLinearGradient(0, 0, w, h);
  if (tone === 'oak') {
    bg.addColorStop(0, '#F3DFC0');
    bg.addColorStop(1, '#E5C69A');
  } else {
    bg.addColorStop(0, '#EDD7B8');
    bg.addColorStop(1, '#DCB88B');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal wooden plank grain
  for (let i = 0; i < 420; i++) {
    const y = rand() * h;
    const x = rand() * w;
    const len = 60 + rand() * 260;
    ctx.strokeStyle =
      i % 3 === 0 ? 'rgba(255,248,232,0.22)' : `rgba(128,78,34,${0.045 + rand() * 0.06})`;
    ctx.lineWidth = 1 + rand() * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + len * 0.33, y - 2, x + len * 0.66, y + 2, x + len, y);
    ctx.stroke();
  }

  // Carved inner plank groove frame
  ctx.strokeStyle = 'rgba(126, 76, 32, 0.28)';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, w - 40, h - 40);
  ctx.strokeStyle = 'rgba(255, 250, 238, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(26, 26, w - 52, h - 52);

  // Etched wood-burned header bar at the top edge of the wooden mat
  ctx.fillStyle = 'rgba(120, 72, 30, 0.10)';
  ctx.fillRect(26, 26, w - 52, 72);

  ctx.fillStyle = '#6A3F1A';
  ctx.font = '900 32px "Nunito", "Quicksand", system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 48, 63);

  if (subtitle) {
    ctx.fillStyle = 'rgba(106, 63, 26, 0.72)';
    ctx.font = '700 22px "Nunito", "Quicksand", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(subtitle, w - 48, 64);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createSoftShadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, 'rgba(0,0,0,0.88)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.40)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return new THREE.CanvasTexture(canvas);
}

function drawNarrowDiverseFace(ctx, cx, cy, scale, mood = 'idle', personality = 'cheerful', blink = false) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  const ink = '#241811';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const eyeX = 25;
  const eyeY = -5;
  const effective = mood === 'idle' || mood === 'selected' ? personality : mood;

  const blushAlpha =
    effective === 'shy' || effective === 'happy' || effective === 'magnet' || effective === 'pant'
      ? 0.62
      : effective === 'sweat'
        ? 0.16
        : 0.44;
  ctx.fillStyle = `rgba(255, 86, 112, ${blushAlpha})`;
  ctx.beginPath();
  ctx.ellipse(-46, 14, 12.5, 7.5, 0, 0, Math.PI * 2);
  ctx.ellipse(46, 14, 12.5, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const drawOpenEyes = ({
    rx = 17,
    ry = 21,
    pupilR = 8.8,
    gazeX = 0,
    gazeY = 1,
    halfLid = false,
    sparkle = false,
  } = {}) => {
    for (const s of [-1, 1]) {
      const ex = s * eyeX;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const px = ex + gazeX - s * 1.3;
      const py = eyeY + gazeY;
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(px, py, pupilR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(px - 3.3, py - 4.4, sparkle ? 4.4 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px + 3.2, py + 3.4, sparkle ? 2.2 : 1.7, 0, Math.PI * 2);
      ctx.fill();

      if (halfLid) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, rx + 2, ry + 2, 0, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(ex - rx - 4, eyeY - ry - 4, rx * 2 + 8, ry * 0.72);
        ctx.restore();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 4.8;
        ctx.beginPath();
        ctx.moveTo(ex - rx + 1, eyeY - 4);
        ctx.lineTo(ex + rx - 1, eyeY - 2);
        ctx.stroke();
      }
    }
  };

  if (effective === 'happy') {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 6.2;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(s * eyeX, eyeY + 4, 15.5, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    }
    ctx.fillStyle = '#E34654';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.arc(0, 16, 13.5, 0.05 * Math.PI, 0.95 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (effective === 'sweat') {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5.8;
    ctx.beginPath();
    ctx.moveTo(-eyeX - 13, eyeY - 8);
    ctx.lineTo(-eyeX + 7, eyeY + 1);
    ctx.lineTo(-eyeX - 13, eyeY + 10);
    ctx.moveTo(eyeX + 13, eyeY - 8);
    ctx.lineTo(eyeX - 7, eyeY + 1);
    ctx.lineTo(eyeX + 13, eyeY + 10);
    ctx.stroke();

    ctx.lineWidth = 4.8;
    ctx.beginPath();
    ctx.moveTo(-13, 24);
    ctx.quadraticCurveTo(-6, 18, 0, 23);
    ctx.quadraticCurveTo(6, 29, 13, 22);
    ctx.stroke();

    ctx.fillStyle = '#75E6FF';
    ctx.strokeStyle = '#1D7AA3';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(56, -30);
    ctx.quadraticCurveTo(69, -10, 56, -3);
    ctx.quadraticCurveTo(43, -10, 56, -30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (blink && mood === 'idle') {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5.4;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * eyeX - 14, eyeY + 2);
      ctx.quadraticCurveTo(s * eyeX, eyeY + 9, s * eyeX + 14, eyeY + 2);
      ctx.stroke();
    }
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.arc(0, 16, 9.5, 0.14 * Math.PI, 0.86 * Math.PI);
    ctx.stroke();
  } else if (effective === 'drag') {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4.2;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(s * eyeX, eyeY - 21, 13, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();
    }
    drawOpenEyes({ rx: 19, ry: 23, pupilR: 8.8, gazeY: -1, sparkle: true });
    ctx.fillStyle = '#E34654';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.ellipse(0, 20, 8.5, 10.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (effective === 'magnet') {
    drawOpenEyes({ rx: 19, ry: 23, pupilR: 10.2, gazeY: -1, sparkle: true });
    ctx.fillStyle = '#E34654';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(0, 15, 13, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (effective === 'run' || effective === 'pant') {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4.4;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      if (effective === 'run') {
        ctx.moveTo(s * (eyeX - 10), eyeY - 24);
        ctx.lineTo(s * (eyeX + 10), eyeY - 29);
      } else {
        ctx.arc(s * eyeX, eyeY - 20, 12, Math.PI * 1.2, Math.PI * 1.8);
      }
      ctx.stroke();
    }
    drawOpenEyes({ rx: 17.5, ry: 21, pupilR: 9.2, gazeY: effective === 'run' ? -3 : 0.5 });
    ctx.fillStyle = '#E34654';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, 18, 9.5, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (effective === 'curious') {
    drawOpenEyes({ rx: 17.5, ry: 21.5, pupilR: 8.8, gazeX: 4.8, gazeY: -1 });
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.arc(-4.8, 16, 4.8, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(4.8, 16, 4.8, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
  } else if (effective === 'shy') {
    drawOpenEyes({ rx: 16.5, ry: 19.5, pupilR: 9.4, gazeY: 2 });
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(0, 15, 6.8, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
  } else if (effective === 'chill') {
    drawOpenEyes({ rx: 17, ry: 19.5, pupilR: 8.4, gazeX: -2.8, gazeY: 2, halfLid: true });
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(-9, 18);
    ctx.quadraticCurveTo(2, 24, 12, 13);
    ctx.stroke();
  } else if (effective === 'grin') {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(s * eyeX, eyeY - 20, 11.5, Math.PI * 1.2, Math.PI * 1.8);
      ctx.stroke();
    }
    drawOpenEyes({ rx: 17, ry: 21, pupilR: 9, gazeY: 1 });
    ctx.fillStyle = '#E34654';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 15, 11.5, 0.04 * Math.PI, 0.96 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    drawOpenEyes({ rx: 17, ry: 20.5, pupilR: 9, gazeY: 1.5 });
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.arc(0, 15, 10, 0.14 * Math.PI, 0.86 * Math.PI);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Generates a crisp high-DPI top-face texture for a horizontal `blocks × 1` wooden strip:
 * - Painted oak wood grain + subtle carved vertical dividers showing the 1 / 2 / 3 block segments
 * - Narrow diverse kawaii face tucked closely above the crisp word (no white box, no role badges!)
 */
export function createHorizontalBlockTopTexture({
  blocks = 3,
  label,
  palette,
  mood = 'idle',
  personality = 'cheerful',
  blink = false,
  isHinted = false,
  isSelected = false,
  seed = 1,
}) {
  const pxPerCol = 216;
  const w = blocks * pxPerCol;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rand = makeRng(seed * 131 + 17);

  ctx.fillStyle = palette.top;
  ctx.fillRect(0, 0, w, h);

  // Authentic flowing wood grain streaks
  for (let i = 0; i < 95; i++) {
    const y = rand() * h;
    const x = rand() * w * 0.45;
    const len = w * (0.4 + rand() * 0.65);
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,255,255,0.13)' : 'rgba(55,28,10,0.085)';
    ctx.lineWidth = 1.2 + rand() * 2.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + len * 0.35, y - 2.5, x + len * 0.7, y + 2.5, x + len, y);
    ctx.stroke();
  }

  const sheen = ctx.createLinearGradient(0, 0, 0, h);
  sheen.addColorStop(0, 'rgba(255,255,255,0.26)');
  sheen.addColorStop(0.4, 'rgba(255,255,255,0.02)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.12)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  // Carved vertical wooden block dividers (visibly shows 1, 2, or 3 wooden unit blocks!)
  for (let b = 1; b < blocks; b++) {
    const gx = b * pxPerCol;
    ctx.fillStyle = 'rgba(35, 18, 8, 0.13)';
    ctx.fillRect(gx - 2, 18, 3, h - 36);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.fillRect(gx + 1, 18, 2, h - 36);
  }

  if (isHinted || isSelected) {
    ctx.fillStyle = isHinted ? 'rgba(255, 245, 165, 0.28)' : 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(0, 0, w, h);
  }

  // 1. NARROW DIVERSE FACE positioned directly above the word
  const faceScale = blocks === 1 ? 0.92 : 1.06;
  drawNarrowDiverseFace(ctx, w / 2, 82, faceScale, mood, personality, blink);

  // 2. WORD ONLY — bold warm-white text with espresso outline directly on painted wood
  const cleanLabel = String(label || '').trim();
  const maxTextW = w - 28;
  let fontSize = blocks === 1 ? 66 : blocks === 2 ? 72 : 82;
  ctx.font = `900 ${fontSize}px "Nunito", "Quicksand", system-ui, -apple-system, sans-serif`;
  while (ctx.measureText(cleanLabel).width > maxTextW && fontSize > 30) {
    fontSize -= 3;
    ctx.font = `900 ${fontSize}px "Nunito", "Quicksand", system-ui, -apple-system, sans-serif`;
  }

  const tx = w / 2;
  const ty = 178;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.save();
  ctx.fillStyle = 'rgba(34, 18, 10, 0.36)';
  ctx.fillText(cleanLabel, tx, ty + 4.5);
  ctx.restore();

  ctx.strokeStyle = '#261810';
  ctx.lineWidth = Math.max(8, fontSize * 0.18);
  ctx.strokeText(cleanLabel, tx, ty);

  ctx.fillStyle = '#FFFDF9';
  ctx.fillText(cleanLabel, tx, ty);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}
