// src/components/arena3d/art/hokageRockLib.js
// Anime Cel-Shaded 3D Bas-Relief Hokage Rock Monument (Núi Hokage — Konohagakure)
// Combines:
// - High-resolution 2048x896 cel-shaded anime sandstone sculpture illustration of all 5 Hokage
//   (Hashirama, Tobirama, Hiruzen, Minato, Tsunade) carved seamlessly into the living cliff face
// - Real 3D vertex-displaced bas-relief cliff geometry (132x36 mesh) pushing each Hokage bust,
//   ridge crest & canyon walls into true 3D depth with camera parallax
// - 3D foreground/midground Konoha forest canopy belt & Red Hokage Residence Mansion (`火`)!
import * as THREE from 'three';
import { addInkedMesh, makeCanvasTex, seededRand } from './toonPipeline.js';
import { addVolumetricTree } from './foliageLib.js';

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function gauss2(dx, dy, sx, sy) {
  return Math.exp(-((dx * dx) / (2 * sx * sx) + (dy * dy) / (2 * sy * sy)));
}

const PAL = {
  hi: '#f4dfba',       // Bright sunlit sandstone edge
  light: '#e5c696',    // Sunlit warm face plane
  base: '#d2ab77',     // Main sandstone ochre
  mid: '#b68c59',      // Sculpted shadow plane
  deep: '#87623a',     // Deep carved recess (under brow, nose, chin, cliff clefts)
  dark: '#573c21',     // Darkest chisel shadow (eye sockets, mouth line, clan marks)
  ink: '#3a2614',      // Crisp anime ink outline
  gorgeMid: '#766353', // Shadowed right canyon wall
  gorgeDark: '#52443a',
  domeRed: '#a8534b',
  domeShadow: '#73342f',
  peakRock: '#b9966a',
  peakDark: '#876846',
};

// Helper: draw crisp anime stone eye with upper brow shadow, chiseled socket & pale stone iris
function drawCarvedEye(ctx, x, y, w, h, side, { stern = 0, feminine = false } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(side * stern);

  // Recessed orbital shadow under brow
  ctx.fillStyle = PAL.deep;
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.25, w * 1.18, h * 1.12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Dark carved almond eye cavity
  ctx.fillStyle = PAL.dark;
  ctx.beginPath();
  ctx.moveTo(-w, 0);
  ctx.quadraticCurveTo(0, -h * (feminine ? 1.05 : 0.92), w, -h * 0.12);
  ctx.quadraticCurveTo(0, h * (feminine ? 0.92 : 0.78), -w, 0);
  ctx.closePath();
  ctx.fill();

  // Pale carved stone sclera / eye surface
  ctx.fillStyle = PAL.light;
  ctx.beginPath();
  ctx.moveTo(-w * 0.78, 0.5);
  ctx.quadraticCurveTo(0, -h * (feminine ? 0.62 : 0.48), w * 0.76, -h * 0.08);
  ctx.quadraticCurveTo(0, h * (feminine ? 0.58 : 0.46), -w * 0.78, 0.5);
  ctx.closePath();
  ctx.fill();

  // Subtle carved iris ring (stone monument look — hollow/matte carved eye, NOT cartoon pupils)
  ctx.strokeStyle = PAL.deep;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(side * 1.5, 0.5, h * 0.36, 0, Math.PI * 2);
  ctx.stroke();

  // Bold anime upper lash / brow crease
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = feminine ? 2.4 : 2.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-w * 1.05, h * 0.05);
  ctx.quadraticCurveTo(0, -h * 1.08, w * 1.02, -h * 0.14);
  ctx.stroke();

  // Subtle lower eyelid highlight rim
  ctx.strokeStyle = PAL.hi;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-w * 0.6, h * 0.78);
  ctx.quadraticCurveTo(0, h * 1.08, w * 0.6, h * 0.72);
  ctx.stroke();

  ctx.restore();
}

// Helper: draw sculpted anime stone nose with sunlit ridge, right shadow plane & cast nostril shadow
function drawCarvedNose(ctx, cx, yTop, yTip, width) {
  // Right shadow side of nose wedge
  ctx.fillStyle = PAL.mid;
  ctx.beginPath();
  ctx.moveTo(cx + 1, yTop);
  ctx.lineTo(cx + width * 0.95, yTip - 2);
  ctx.lineTo(cx + 2, yTip + 4);
  ctx.closePath();
  ctx.fill();

  // Sunlit left ridge of nose bridge
  ctx.fillStyle = PAL.hi;
  ctx.beginPath();
  ctx.moveTo(cx - width * 0.35, yTop);
  ctx.lineTo(cx + width * 0.18, yTop);
  ctx.lineTo(cx + width * 0.25, yTip - 1);
  ctx.lineTo(cx - width * 0.42, yTip - 2);
  ctx.closePath();
  ctx.fill();

  // Sharp cast shadow underneath nose tip & nostril indentations
  ctx.fillStyle = PAL.dark;
  ctx.beginPath();
  ctx.moveTo(cx - width * 0.75, yTip + 1);
  ctx.quadraticCurveTo(cx, yTip + 11, cx + width * 0.85, yTip);
  ctx.lineTo(cx + width * 0.52, yTip - 4);
  ctx.quadraticCurveTo(cx, yTip + 2, cx - width * 0.48, yTip - 3);
  ctx.closePath();
  ctx.fill();

  // Crisp ink outline along nose bridge shadow side
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(cx + width * 0.18, yTop + 4);
  ctx.lineTo(cx + width * 0.72, yTip - 1);
  ctx.lineTo(cx, yTip + 6);
  ctx.stroke();
}

// Helper: draw sculpted stone lips & chin cleft shadow
function drawCarvedMouth(ctx, cx, y, halfW, { frown = 0, feminine = false } = {}) {
  // Upper lip soft highlight
  ctx.fillStyle = PAL.hi;
  ctx.beginPath();
  ctx.ellipse(cx, y - 4, halfW * 0.75, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Carved mouth crease
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = feminine ? 2.4 : 3.0;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - halfW, y + frown);
  ctx.quadraticCurveTo(cx, y - frown * 0.65 + (feminine ? 2.5 : 0), cx + halfW, y + frown);
  ctx.stroke();

  // Lower lip cast shadow crescent
  ctx.fillStyle = PAL.deep;
  ctx.beginPath();
  ctx.ellipse(cx, y + 8, halfW * 0.56, 3.8, 0, 0, Math.PI * 2);
  ctx.fill();
}

// Helper: draw sculpted base head contour (anatomical anime jawline + sunlit left plane + shadowed right plane)
function drawStoneHeadBase(ctx, cx, cy, w, h, { jawWidth = 0.52, chinY = 1.0, neckExtend = 95 } = {}) {
  // Tapered organic rock buttress below chin fading smoothly into cliff striations (no hard bottom rectangle!)
  const neckGrad = ctx.createLinearGradient(cx, cy + h * 0.5, cx, cy + h + neckExtend * 1.4);
  neckGrad.addColorStop(0, PAL.base);
  neckGrad.addColorStop(0.42, 'rgba(182, 140, 89, 0.72)');
  neckGrad.addColorStop(1, 'rgba(182, 140, 89, 0)');
  ctx.fillStyle = neckGrad;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.78, cy + h * 0.45);
  ctx.lineTo(cx + w * 0.78, cy + h * 0.45);
  ctx.quadraticCurveTo(cx + w * 1.25, cy + h * 1.3, cx + w * 1.38, cy + h + neckExtend * 1.4);
  ctx.lineTo(cx - w * 1.38, cy + h + neckExtend * 1.4);
  ctx.quadraticCurveTo(cx - w * 1.25, cy + h * 1.3, cx - w * 0.78, cy + h * 0.45);
  ctx.closePath();
  ctx.fill();

  // Soft sculpted cast shadow right beneath jawline & chin
  ctx.fillStyle = 'rgba(110, 74, 38, 0.55)';
  ctx.beginPath();
  ctx.ellipse(cx + 3, cy + h * chinY + 10, w * jawWidth * 0.96, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Anatomical anime head silhouette path (rounded brow -> cheekbone -> crisp jaw corner -> tapered chin)
  const buildHeadPath = () => {
    ctx.beginPath();
    ctx.moveTo(cx, cy - h * 0.96);
    ctx.bezierCurveTo(cx + w * 0.92, cy - h * 0.95, cx + w * 1.04, cy - h * 0.25, cx + w * 0.94, cy + h * 0.22);
    ctx.lineTo(cx + w * jawWidth, cy + h * 0.72);
    ctx.quadraticCurveTo(cx + w * 0.22, cy + h * chinY, cx, cy + h * chinY);
    ctx.quadraticCurveTo(cx - w * 0.22, cy + h * chinY, cx - w * jawWidth, cy + h * 0.72);
    ctx.lineTo(cx - w * 0.94, cy + h * 0.22);
    ctx.bezierCurveTo(cx - w * 1.04, cy - h * 0.25, cx - w * 0.92, cy - h * 0.95, cx, cy - h * 0.96);
    ctx.closePath();
  };

  // Base sunlit stone fill
  const faceGrad = ctx.createLinearGradient(cx - w, cy - h * 0.5, cx + w, cy + h * 0.8);
  faceGrad.addColorStop(0, PAL.hi);
  faceGrad.addColorStop(0.52, PAL.light);
  faceGrad.addColorStop(0.84, PAL.base);
  faceGrad.addColorStop(1, PAL.mid);
  ctx.fillStyle = faceGrad;
  buildHeadPath();
  ctx.fill();

  // Right-side sculptural cheek/jaw cel shadow plane (gives crisp 3D monument chiseling!)
  ctx.save();
  buildHeadPath();
  ctx.clip();
  ctx.fillStyle = 'rgba(135, 98, 58, 0.42)';
  ctx.beginPath();
  ctx.moveTo(cx + w * 0.38, cy - h);
  ctx.lineTo(cx + w * 1.2, cy - h);
  ctx.lineTo(cx + w * 1.2, cy + h * 1.2);
  ctx.lineTo(cx + w * 0.08, cy + h * 1.2);
  ctx.quadraticCurveTo(cx + w * 0.52, cy + h * 0.42, cx + w * 0.58, cy + h * 0.04);
  ctx.closePath();
  ctx.fill();

  // Subtle left cheek plane contour
  ctx.fillStyle = 'rgba(155, 114, 68, 0.22)';
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.98, cy + h * 0.15);
  ctx.quadraticCurveTo(cx - w * 0.55, cy + h * 0.42, cx - w * 0.42, cy + h * 0.98);
  ctx.lineTo(cx - w * 1.1, cy + h * 1.1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Crisp anime ink jawline contour
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 2.8;
  buildHeadPath();
  ctx.stroke();
}

// 1ST HOKAGE — HASHIRAMA SENJU (Broad noble face, wide Konoha headband, long thick straight hair)
function paintHashirama(ctx, cx, cy) {
  const w = 52;
  const h = 68;

  // Thick long straight stone hair mass flanking both sides behind jawline
  ctx.fillStyle = PAL.mid;
  ctx.beginPath();
  ctx.moveTo(cx - w * 1.38, cy - h * 0.35);
  ctx.quadraticCurveTo(cx - w * 1.55, cy + h * 0.65, cx - w * 1.32, cy + h * 1.48);
  ctx.lineTo(cx + w * 1.32, cy + h * 1.48);
  ctx.quadraticCurveTo(cx + w * 1.55, cy + h * 0.65, cx + w * 1.38, cy - h * 0.35);
  ctx.quadraticCurveTo(cx, cy - h * 1.32, cx - w * 1.38, cy - h * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 2.8;
  ctx.stroke();

  // Vertical carved hair lock grooves
  ctx.strokeStyle = PAL.deep;
  ctx.lineWidth = 2.2;
  for (const sx of [-1.22, -1.04, 1.04, 1.22]) {
    ctx.beginPath();
    ctx.moveTo(cx + w * sx, cy - h * 0.25);
    ctx.lineTo(cx + w * sx * 1.04, cy + h * 1.35);
    ctx.stroke();
  }

  // Sculpted noble face
  drawStoneHeadBase(ctx, cx, cy, w, h, { jawWidth: 0.62, chinY: 0.98, neckExtend: 85 });

  // Wide curved Konoha headband wrapping cleanly across upper brow
  ctx.fillStyle = PAL.base;
  ctx.beginPath();
  ctx.moveTo(cx - w * 1.06, cy - h * 0.56);
  ctx.quadraticCurveTo(cx, cy - h * 0.72, cx + w * 1.06, cy - h * 0.56);
  ctx.lineTo(cx + w * 1.02, cy - h * 0.18);
  ctx.quadraticCurveTo(cx, cy - h * 0.32, cx - w * 1.02, cy - h * 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Forehead metal plate with carved Konoha swirl
  ctx.fillStyle = PAL.hi;
  ctx.beginPath();
  ctx.roundRect(cx - 32, cy - h * 0.55, 64, 24, 3);
  ctx.fill();
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  // Konoha Leaf swirl emblem
  ctx.strokeStyle = PAL.dark;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx - 2, cy - h * 0.37, 7, 0.2, Math.PI * 1.85);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx + 4, cy - h * 0.35);
  ctx.lineTo(cx + 12, cy - h * 0.32);
  ctx.stroke();

  // Calm heroic eyebrows, wide-set eyes, strong nose & firm mouth
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy - 8);
  ctx.lineTo(cx - 11, cy - 6);
  ctx.moveTo(cx + 11, cy - 6);
  ctx.lineTo(cx + 34, cy - 8);
  ctx.stroke();

  drawCarvedEye(ctx, cx - 22, cy + 4, 13, 6.2, -1, { stern: 0.04 });
  drawCarvedEye(ctx, cx + 22, cy + 4, 13, 6.2, 1, { stern: 0.04 });
  drawCarvedNose(ctx, cx, cy - 4, cy + 28, 13);
  drawCarvedMouth(ctx, cx, cy + 44, 16, { frown: 1.2 });
}

// 2ND HOKAGE — TOBIRAMA SENJU (Curved happuri face-guard helmet + spiky swept mane + 3 clan marks!)
function paintTobirama(ctx, cx, cy) {
  const w = 48;
  const h = 66;

  // Layered spiky swept-up stone hair crown rising above happuri helmet
  const spikes = [
    [-54, -36, -68, -72, -32, -52],
    [-38, -50, -48, -96, -16, -64],
    [-16, -60, -14, -108, 12, -62],
    [10, -60, 26, -104, 34, -52],
    [32, -50, 58, -86, 52, -34],
  ];
  for (const [x1, y1, tx, ty, x2, y2] of spikes) {
    ctx.fillStyle = PAL.light;
    ctx.beginPath();
    ctx.moveTo(cx + x1, cy + y1);
    ctx.quadraticCurveTo(cx + (x1 + tx) * 0.5, cy + ty * 0.85, cx + tx, cy + ty);
    ctx.quadraticCurveTo(cx + (x2 + tx) * 0.5, cy + ty * 0.8, cx + x2, cy + y2);
    ctx.closePath();
    ctx.fill();
    // Shadow edge on right half of each spike
    ctx.fillStyle = PAL.mid;
    ctx.beginPath();
    ctx.moveTo(cx + tx, cy + ty);
    ctx.lineTo(cx + (x1 + x2) * 0.5, cy + (y1 + y2) * 0.5);
    ctx.lineTo(cx + x2, cy + y2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  // Sculpted stern face
  drawStoneHeadBase(ctx, cx, cy, w, h, { jawWidth: 0.56, chinY: 0.98, neckExtend: 80 });

  // ICONIC HAPPURI ARMORED FACE-GUARD curving across brow & hugging BOTH cheeks down to jaw!
  ctx.fillStyle = PAL.base;
  ctx.beginPath();
  ctx.moveTo(cx - w * 1.12, cy - h * 0.56);
  ctx.quadraticCurveTo(cx, cy - h * 0.82, cx + w * 1.12, cy - h * 0.56);
  ctx.lineTo(cx + w * 1.16, cy + h * 0.52);
  ctx.lineTo(cx + w * 0.78, cy + h * 0.72);
  ctx.lineTo(cx + w * 0.72, cy - h * 0.14);
  ctx.lineTo(cx + w * 0.22, cy - h * 0.22);
  ctx.lineTo(cx, cy - h * 0.08); // Center pointed brow visor!
  ctx.lineTo(cx - w * 0.22, cy - h * 0.22);
  ctx.lineTo(cx - w * 0.72, cy - h * 0.14);
  ctx.lineTo(cx - w * 0.78, cy + h * 0.72);
  ctx.lineTo(cx - w * 1.16, cy + h * 0.52);
  ctx.closePath();
  ctx.fill();

  // Sunlit top bevel on happuri brow band
  ctx.fillStyle = PAL.hi;
  ctx.beginPath();
  ctx.moveTo(cx - w * 1.06, cy - h * 0.54);
  ctx.quadraticCurveTo(cx, cy - h * 0.78, cx + w * 1.06, cy - h * 0.54);
  ctx.lineTo(cx + w * 0.96, cy - h * 0.36);
  ctx.quadraticCurveTo(cx, cy - h * 0.56, cx - w * 0.96, cy - h * 0.36);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Re-stroke full happuri outline crisply
  ctx.beginPath();
  ctx.moveTo(cx - w * 1.12, cy - h * 0.56);
  ctx.quadraticCurveTo(cx, cy - h * 0.82, cx + w * 1.12, cy - h * 0.56);
  ctx.lineTo(cx + w * 1.16, cy + h * 0.52);
  ctx.lineTo(cx + w * 0.78, cy + h * 0.72);
  ctx.lineTo(cx + w * 0.72, cy - h * 0.14);
  ctx.lineTo(cx + w * 0.22, cy - h * 0.22);
  ctx.lineTo(cx, cy - h * 0.08);
  ctx.lineTo(cx - w * 0.22, cy - h * 0.22);
  ctx.lineTo(cx - w * 0.72, cy - h * 0.14);
  ctx.lineTo(cx - w * 0.78, cy + h * 0.72);
  ctx.lineTo(cx - w * 1.16, cy + h * 0.52);
  ctx.closePath();
  ctx.stroke();

  // Stern furrowed brows, intense eyes, sharp nose, firm mouth
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(cx - 31, cy - 7);
  ctx.lineTo(cx - 9, cy - 2);
  ctx.moveTo(cx + 9, cy - 2);
  ctx.lineTo(cx + 31, cy - 7);
  ctx.stroke();

  drawCarvedEye(ctx, cx - 20, cy + 6, 11.5, 5.5, -1, { stern: 0.12 });
  drawCarvedEye(ctx, cx + 20, cy + 6, 11.5, 5.5, 1, { stern: 0.12 });
  drawCarvedNose(ctx, cx, cy - 2, cy + 28, 12);
  drawCarvedMouth(ctx, cx, cy + 43, 14, { frown: 2.2 });

  // ICONIC 3 CARVED SENJU CLAN MARKS (2 diagonal cheek marks + 1 chin vertical bar!)
  ctx.strokeStyle = PAL.dark;
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 31, cy + 24);
  ctx.lineTo(cx - 19, cy + 31);
  ctx.moveTo(cx + 31, cy + 24);
  ctx.lineTo(cx + 19, cy + 31);
  ctx.moveTo(cx, cy + 52);
  ctx.lineTo(cx, cy + 62);
  ctx.stroke();
}

// 3RD HOKAGE — HIRUZEN SARUTOBI (Tallest central lion-like spiky crown mane + weathered brow + pointed goatee!)
function paintHiruzen(ctx, cx, cy) {
  const w = 55;
  const h = 72;

  // Majestic sweeping spiky mane framing top & sides (tallest silhouette breaking sky cleanly!)
  const mane = [
    [-64, 18, -82, -16, -50, -24],
    [-58, -18, -76, -68, -36, -54],
    [-40, -52, -52, -114, -14, -68],
    [-16, -66, -4, -128, 16, -66],
    [14, -68, 44, -116, 40, -52],
    [36, -54, 74, -72, 58, -18],
    [50, -24, 82, -18, 64, 18],
  ];
  // Inner mane rock base
  ctx.fillStyle = PAL.base;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 24, w * 1.18, h * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();

  for (const [x1, y1, tx, ty, x2, y2] of mane) {
    ctx.fillStyle = PAL.hi;
    ctx.beginPath();
    ctx.moveTo(cx + x1, cy + y1);
    ctx.quadraticCurveTo(cx + (x1 + tx) * 0.55, cy + ty * 0.85, cx + tx, cy + ty);
    ctx.quadraticCurveTo(cx + (x2 + tx) * 0.55, cy + ty * 0.8, cx + x2, cy + y2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = PAL.mid;
    ctx.beginPath();
    ctx.moveTo(cx + tx, cy + ty);
    ctx.lineTo(cx + (x1 + x2) * 0.5, cy + (y1 + y2) * 0.5);
    ctx.lineTo(cx + x2, cy + y2);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }

  // Sculpted elder face
  drawStoneHeadBase(ctx, cx, cy, w, h, { jawWidth: 0.52, chinY: 0.96, neckExtend: 95 });

  // Organic swept-back hairline tufts framing Hiruzen's brow (NO flat headband bar!)
  ctx.fillStyle = PAL.light;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.96, cy - h * 0.16);
  ctx.quadraticCurveTo(cx - w * 0.82, cy - h * 0.68, cx - w * 0.42, cy - h * 0.62);
  ctx.quadraticCurveTo(cx - w * 0.18, cy - h * 0.82, cx, cy - h * 0.66);
  ctx.quadraticCurveTo(cx + w * 0.18, cy - h * 0.82, cx + w * 0.42, cy - h * 0.62);
  ctx.quadraticCurveTo(cx + w * 0.82, cy - h * 0.68, cx + w * 0.96, cy - h * 0.16);
  ctx.lineTo(cx + w * 1.08, cy - h * 0.72);
  ctx.quadraticCurveTo(cx, cy - h * 1.08, cx - w * 1.08, cy - h * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.94, cy - h * 0.18);
  ctx.quadraticCurveTo(cx - w * 0.8, cy - h * 0.68, cx - w * 0.42, cy - h * 0.62);
  ctx.quadraticCurveTo(cx - w * 0.18, cy - h * 0.82, cx, cy - h * 0.66);
  ctx.quadraticCurveTo(cx + w * 0.18, cy - h * 0.82, cx + w * 0.42, cy - h * 0.62);
  ctx.quadraticCurveTo(cx + w * 0.8, cy - h * 0.68, cx + w * 0.94, cy - h * 0.18);
  ctx.stroke();

  // Iconic sculpted pointed goatee beard jutting seamlessly from chin!
  ctx.fillStyle = PAL.light;
  ctx.beginPath();
  ctx.moveTo(cx - 24, cy + h * 0.78);
  ctx.quadraticCurveTo(cx - 20, cy + h * 1.18, cx, cy + h * 1.34);
  ctx.quadraticCurveTo(cx + 20, cy + h * 1.18, cx + 24, cy + h * 0.78);
  ctx.quadraticCurveTo(cx, cy + h * 0.92, cx - 24, cy + h * 0.78);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PAL.mid;
  ctx.beginPath();
  ctx.moveTo(cx, cy + h * 0.86);
  ctx.lineTo(cx + 24, cy + h * 0.78);
  ctx.quadraticCurveTo(cx + 18, cy + h * 1.16, cx, cy + h * 1.34);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx - 24, cy + h * 0.78);
  ctx.quadraticCurveTo(cx - 20, cy + h * 1.18, cx, cy + h * 1.34);
  ctx.quadraticCurveTo(cx + 20, cy + h * 1.18, cx + 24, cy + h * 0.78);
  ctx.stroke();

  // Mature furrowed eyebrows, deep nasolabial wrinkles, noble nose & stern mouth
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 3.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 38, cy - 15);
  ctx.quadraticCurveTo(cx - 20, cy - 20, cx - 8, cy - 10);
  ctx.moveTo(cx + 8, cy - 10);
  ctx.quadraticCurveTo(cx + 20, cy - 20, cx + 38, cy - 15);
  ctx.stroke();

  // Forehead frown lines & weathered cheek folds
  ctx.strokeStyle = PAL.deep;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(cx - 5, cy - 24);
  ctx.lineTo(cx - 5, cy - 12);
  ctx.moveTo(cx + 5, cy - 24);
  ctx.lineTo(cx + 5, cy - 12);
  ctx.moveTo(cx - 17, cy + 22);
  ctx.quadraticCurveTo(cx - 29, cy + 36, cx - 26, cy + 52);
  ctx.moveTo(cx + 17, cy + 22);
  ctx.quadraticCurveTo(cx + 29, cy + 36, cx + 26, cy + 52);
  ctx.stroke();

  drawCarvedEye(ctx, cx - 23, cy - 1, 13, 6.0, -1, { stern: 0.14 });
  drawCarvedEye(ctx, cx + 23, cy - 1, 13, 6.0, 1, { stern: 0.14 });
  drawCarvedNose(ctx, cx, cy - 8, cy + 25, 14);
  drawCarvedMouth(ctx, cx, cy + 42, 18, { frown: 4.5 });
}

// 4TH HOKAGE — MINATO NAMIKAZE (Youthful sharp V-jaw, wild layered spiky blonde-stone bangs & long side locks!)
function paintMinato(ctx, cx, cy) {
  const w = 46;
  const h = 64;

  // Back spiky outer hair tufts flaring wildly around crown (Yellow Flash silhouette!)
  const outerSpikes = [
    [-46, 12, -78, 22, -46, -12],
    [-48, -14, -80, -34, -42, -38],
    [-40, -40, -64, -80, -20, -56],
    [-20, -56, -18, -100, 6, -62],
    [6, -62, 28, -96, 32, -52],
    [32, -52, 68, -76, 46, -34],
    [46, -34, 80, -28, 48, -8],
    [46, -8, 76, 22, 44, 16],
  ];
  for (const [x1, y1, tx, ty, x2, y2] of outerSpikes) {
    ctx.fillStyle = PAL.light;
    ctx.beginPath();
    ctx.moveTo(cx + x1, cy + y1);
    ctx.lineTo(cx + tx, cy + ty);
    ctx.lineTo(cx + x2, cy + y2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  // Sharp youthful V-jaw face
  drawStoneHeadBase(ctx, cx, cy, w, h, { jawWidth: 0.44, chinY: 0.98, neckExtend: 82 });

  // Subtle Konoha headband tucked across brow beneath spiky bangs
  ctx.fillStyle = PAL.base;
  ctx.fillRect(cx - 32, cy - 34, 64, 15);
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 1.8;
  ctx.strokeRect(cx - 32, cy - 34, 64, 15);

  // Calm sharp eyes, slender nose, confident composed mouth
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx - 30, cy - 6);
  ctx.lineTo(cx - 10, cy - 3);
  ctx.moveTo(cx + 10, cy - 3);
  ctx.lineTo(cx + 30, cy - 6);
  ctx.stroke();

  drawCarvedEye(ctx, cx - 19, cy + 6, 11.5, 5.6, -1, { stern: 0.06 });
  drawCarvedEye(ctx, cx + 19, cy + 6, 11.5, 5.6, 1, { stern: 0.06 });
  drawCarvedNose(ctx, cx, cy - 2, cy + 26, 10.5);
  drawCarvedMouth(ctx, cx, cy + 41, 13, { frown: 0.8 });

  // Iconic FOREGROUND layered spiky bangs & 2 long cheek-framing side bangs!
  const frontBangs = [
    // Left long jaw-framing lock
    [[-46, -42], [-56, 8], [-44, 66], [-32, 16], [-34, -36]],
    // Right long jaw-framing lock
    [[46, -42], [56, 8], [44, 66], [32, 16], [34, -36]],
    // 3 sharp forehead bangs sweeping right down to eyebrow line
    [[-34, -56], [-36, -24], [-24, -8], [-16, -26], [-12, -56]],
    [[-12, -62], [-8, -28], [2, -6], [10, -28], [14, -62]],
    [[14, -56], [18, -26], [28, -9], [36, -24], [36, -54]],
  ];
  for (const pts of frontBangs) {
    ctx.fillStyle = PAL.hi;
    ctx.beginPath();
    ctx.moveTo(cx + pts[0][0], cy + pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) {
      ctx.lineTo(cx + pts[i][0], cy + pts[i][1]);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }
}

// 5TH HOKAGE — TSUNADE (Graceful feminine anime jawline, Byakugō forehead diamond, thick center-parted flowing waves!)
function paintTsunade(ctx, cx, cy) {
  const w = 48;
  const h = 66;

  // Back voluminous stone hair silhouette framing shoulders & neck
  ctx.fillStyle = PAL.base;
  ctx.beginPath();
  ctx.moveTo(cx, cy - h * 1.18);
  ctx.bezierCurveTo(cx + w * 1.45, cy - h * 1.12, cx + w * 1.65, cy + h * 0.15, cx + w * 1.38, cy + h * 1.42);
  ctx.lineTo(cx - w * 1.38, cy + h * 1.42);
  ctx.bezierCurveTo(cx - w * 1.65, cy + h * 0.15, cx - w * 1.45, cy - h * 1.12, cx, cy - h * 1.18);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 2.8;
  ctx.stroke();

  // Graceful sculpted feminine face
  drawStoneHeadBase(ctx, cx, cy, w, h, { jawWidth: 0.45, chinY: 0.96, neckExtend: 85 });

  // ICONIC BYAKUGŌ DIAMOND SEAL carved crisply at forehead center!
  ctx.fillStyle = PAL.dark;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 42);
  ctx.lineTo(cx + 5.5, cy - 32);
  ctx.lineTo(cx, cy - 22);
  ctx.lineTo(cx - 5.5, cy - 32);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PAL.base;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 37);
  ctx.lineTo(cx + 2.5, cy - 32);
  ctx.lineTo(cx, cy - 27);
  ctx.lineTo(cx - 2.5, cy - 32);
  ctx.closePath();
  ctx.fill();

  // Refined serene eyebrows, expressive feminine anime eyes, delicate nose & calm lips
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cx - 31, cy - 10);
  ctx.quadraticCurveTo(cx - 19, cy - 14, cx - 10, cy - 8);
  ctx.moveTo(cx + 10, cy - 8);
  ctx.quadraticCurveTo(cx + 19, cy - 14, cx + 31, cy - 10);
  ctx.stroke();

  drawCarvedEye(ctx, cx - 20, cy + 2, 12.2, 6.6, -1, { stern: 0.03, feminine: true });
  drawCarvedEye(ctx, cx + 20, cy + 2, 12.2, 6.6, 1, { stern: 0.03, feminine: true });
  drawCarvedNose(ctx, cx, cy - 5, cy + 23, 9.5);
  drawCarvedMouth(ctx, cx, cy + 39, 13.5, { frown: -0.5, feminine: true });

  // Thick center-parted flowing S-curved hair bangs framing BOTH cheeks gracefully!
  for (const side of [-1, 1]) {
    ctx.fillStyle = side < 0 ? PAL.hi : PAL.light;
    ctx.beginPath();
    ctx.moveTo(cx + side * 4, cy - h * 1.12);
    ctx.bezierCurveTo(
      cx + side * w * 1.25,
      cy - h * 0.96,
      cx + side * w * 1.36,
      cy + h * 0.25,
      cx + side * w * 0.92,
      cy + h * 1.24
    );
    ctx.quadraticCurveTo(cx + side * w * 0.72, cy + h * 0.78, cx + side * w * 0.86, cy + h * 0.14);
    ctx.bezierCurveTo(
      cx + side * w * 0.96,
      cy - h * 0.44,
      cx + side * w * 0.56,
      cy - h * 0.74,
      cx + side * 4,
      cy - h * 0.78
    );
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Flowing hair strand crease inside each wave
    ctx.strokeStyle = PAL.mid;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(cx + side * w * 0.55, cy - h * 0.88);
    ctx.bezierCurveTo(
      cx + side * w * 1.12,
      cy - h * 0.45,
      cx + side * w * 1.15,
      cy + h * 0.35,
      cx + side * w * 0.94,
      cy + h * 1.05
    );
    ctx.stroke();
  }
}

// Paint the complete 2048x896 Anime Cel-Shaded Hokage Mountain Cliff & 5 Carved Hokage Faces!
// Top edge above the mountain ridge is transparent (alphaTest cutout) so Hiruzen's spiky mane,
// ridge peaks, and terracotta observatory domes silhouette cleanly against the bright blue Konoha sky!
function createHokageMonumentCanvasTex() {
  const W = 2048;
  const H = 896;
  const rand = seededRand(909);

  return makeCanvasTex(W, H, (ctx) => {
    ctx.clearRect(0, 0, W, H);

    // 1. Distant mountain peaks & 3 iconic Konoha observatory domes rising behind the ridge crest!
    const drawPeak = (px, py, pw, ph, col, darkCol) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(px - pw, py + ph);
      ctx.lineTo(px - pw * 0.35, py + ph * 0.18);
      ctx.lineTo(px, py);
      ctx.lineTo(px + pw * 0.4, py + ph * 0.25);
      ctx.lineTo(px + pw, py + ph);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = darkCol;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + pw * 0.4, py + ph * 0.25);
      ctx.lineTo(px + pw, py + ph);
      ctx.lineTo(px + pw * 0.08, py + ph);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = PAL.ink;
      ctx.lineWidth = 3;
      ctx.stroke();
    };
    drawPeak(480, 76, 130, 160, PAL.peakRock, PAL.peakDark);
    drawPeak(1190, 56, 150, 180, PAL.peakRock, PAL.peakDark);
    drawPeak(1560, 108, 175, 165, PAL.gorgeMid, PAL.gorgeDark);

    // 3 Iconic terracotta observatory domes atop the left mountain ridge (aspect-corrected 1:1!)
    for (const [dx, dy, dr, dh] of [
      [780, 174, 34, 48],
      [855, 180, 30, 42],
      [918, 184, 26, 36],
    ]) {
      ctx.fillStyle = PAL.domeRed;
      ctx.beginPath();
      ctx.ellipse(dx, dy, dr, dh, 0, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PAL.domeShadow;
      ctx.beginPath();
      ctx.ellipse(dx + dr * 0.28, dy, dr * 0.72, dh * 0.94, 0, Math.PI * 1.48, Math.PI * 2);
      ctx.lineTo(dx + dr * 0.28, dy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#4a201c';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(dx, dy, dr, dh, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
    }

    // 2. Main organic jagged sandstone mountain cliff silhouette (full width 0..2048!)
    const ridgeY = (x) => {
      const centerLift = Math.exp(-Math.pow((x - 1024) / 340, 2)) * 22;
      const rightDrop = smoothstep(1440, 1680, x) * 32 - smoothstep(1680, 1980, x) * 44;
      return (
        186 -
        centerLift +
        rightDrop +
        Math.sin(x * 0.0085) * 18 +
        Math.cos(x * 0.021 + 0.7) * 11 +
        Math.sin(x * 0.052) * 5
      );
    };

    const buildCliffPath = () => {
      ctx.beginPath();
      ctx.moveTo(0, H);
      ctx.lineTo(0, ridgeY(0));
      for (let x = 16; x <= W; x += 16) {
        ctx.lineTo(x, ridgeY(x));
      }
      ctx.lineTo(W, H);
      ctx.closePath();
    };

    const cliffGrad = ctx.createLinearGradient(0, 150, 0, H);
    cliffGrad.addColorStop(0, PAL.hi);
    cliffGrad.addColorStop(0.28, PAL.light);
    cliffGrad.addColorStop(0.68, PAL.base);
    cliffGrad.addColorStop(1, PAL.mid);
    ctx.fillStyle = cliffGrad;
    buildCliffPath();
    ctx.fill();

    // Clip all cliff rock striations, clefts, shadowed right gorge & stairs strictly inside the cliff silhouette!
    ctx.save();
    buildCliffPath();
    ctx.clip();

    // Sculpted vertical sandstone rock facets & diagonal anime cliff shadows (NO horizontal plaid grid!)
    for (let i = 0; i < 140; i += 1) {
      const rx = rand() * W;
      const ry = 150 + rand() * 340;
      const rw = 10 + rand() * 38;
      const rh = 240 + rand() * 480;
      ctx.fillStyle =
        i % 3 === 0
          ? 'rgba(255, 244, 218, 0.26)'
          : i % 3 === 1
            ? 'rgba(136, 98, 56, 0.24)'
            : 'rgba(92, 62, 32, 0.22)';
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + rw, ry + 14);
      ctx.lineTo(rx + rw * 0.78 + (rand() - 0.5) * 18, ry + rh);
      ctx.lineTo(rx - rw * 0.22, ry + rh);
      ctx.closePath();
      ctx.fill();
    }

    // Crisp vertical anime rock fracture ink lines
    ctx.strokeStyle = 'rgba(72, 48, 24, 0.45)';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    for (let i = 0; i < 65; i += 1) {
      let cx = rand() * W;
      let cy = 185 + rand() * 280;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 4; s += 1) {
        cx += (rand() - 0.5) * 20;
        cy += 45 + rand() * 75;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }

    // Dramatic shadowed right gorge mountain wall (exact signature contrast from anime ref image 2!)
    ctx.fillStyle = PAL.gorgeMid;
    ctx.beginPath();
    ctx.moveTo(1485, 230);
    ctx.quadraticCurveTo(1640, 210, 1780, 170);
    ctx.lineTo(W, 140);
    ctx.lineTo(W, H);
    ctx.lineTo(1380, H);
    ctx.quadraticCurveTo(1430, 520, 1485, 230);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = PAL.gorgeDark;
    ctx.beginPath();
    ctx.moveTo(1570, 260);
    ctx.lineTo(W, 180);
    ctx.lineTo(W, H);
    ctx.lineTo(1465, H);
    ctx.quadraticCurveTo(1515, 510, 1570, 260);
    ctx.closePath();
    ctx.fill();

    // Subtle carved zig-zag stone cliff stairway descending along left sandstone face (ref image 2!)
    ctx.strokeStyle = PAL.hi;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(690, 320);
    ctx.lineTo(445, 422);
    ctx.lineTo(630, 488);
    ctx.lineTo(395, 580);
    ctx.stroke();
    ctx.strokeStyle = PAL.deep;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(690, 326);
    ctx.lineTo(445, 428);
    ctx.lineTo(630, 494);
    ctx.lineTo(395, 586);
    ctx.stroke();

    // Tiny cantilevered wooden maintenance landings clinging below the faces
    for (const [lx, ly] of [
      [530, 560],
      [785, 515],
      [965, 505],
    ]) {
      ctx.fillStyle = '#efe2c2';
      ctx.fillRect(lx - 18, ly, 36, 16);
      ctx.fillStyle = '#7c4132';
      ctx.fillRect(lx - 22, ly - 5, 44, 7);
      ctx.strokeStyle = PAL.ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(lx - 18, ly, 36, 16);
    }

    ctx.restore();

    // Crisp anime ridge crest outline separating sandstone cliff from blue sky
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, ridgeY(0));
    for (let x = 16; x <= W; x += 16) {
      ctx.lineTo(x, ridgeY(x));
    }
    ctx.stroke();

    // 3. PAINT ALL 5 ANIME-ACCURATE SCULPTED HOKAGE FACES SEAMLESSLY INTO THE SANDSTONE CLIFF!
    // Apply exact world-space aspect correction (mesh 66x14.2 vs canvas 2048x896 => ratio 2.033)
    // so EVERY Hokage face has true 1:1 undistorted heroic anime proportions (zero horizontal stretching!)
    const WORLD_ASPECT_COMP = (896 / 2048) * (66 / 14.2); // ~2.033
    const paintFaceAspectFixed = (drawFn, cx, cy, scale = 1.28) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale / WORLD_ASPECT_COMP, scale);
      drawFn(ctx, 0, 0);
      ctx.restore();
    };

    paintFaceAspectFixed(paintHashirama, 818, 304, 1.32);
    paintFaceAspectFixed(paintTobirama, 920, 356, 1.30);
    paintFaceAspectFixed(paintHiruzen, 1024, 276, 1.36);
    paintFaceAspectFixed(paintMinato, 1126, 358, 1.28);
    paintFaceAspectFixed(paintTsunade, 1230, 296, 1.34);
  });
}

// Real 3D Vertex-Displaced Bas-Relief Cliff Mesh carrying the 2048x896 Hokage Sculpture!
function createHokageReliefCliffMesh() {
  const width = 66;
  const height = 14.2;
  const geo = new THREE.PlaneGeometry(width, height, 132, 34);
  const pos = geo.attributes.position;

  // World-space face centers matching aspect-corrected canvas positions (x = (cx - 1024) / 2048 * 66, y = (1 - cy / 896) * 14.2)
  const faceBulges = [
    { x: -6.65, y: 9.4, rx: 1.55, ry: 2.35, push: 1.45 }, // Hashirama
    { x: -3.35, y: 8.55, rx: 1.45, ry: 2.25, push: 1.38 }, // Tobirama
    { x: 0.0, y: 9.85, rx: 1.65, ry: 2.55, push: 1.65 },   // Hiruzen (tallest central relief)
    { x: 3.30, y: 8.52, rx: 1.42, ry: 2.20, push: 1.38 },  // Minato
    { x: 6.65, y: 9.52, rx: 1.55, ry: 2.35, push: 1.45 },  // Tsunade
  ];

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const yLocal = pos.getY(i); // -height/2 .. +height/2
    const yWorld = yLocal + height / 2;

    // Gentle canyon curvature bowing forward at far left & far right edges + organic rock flutes
    const canyonBow = smoothstep(11, 32, Math.abs(x)) * 3.8;
    const rockFlutes = Math.sin(x * 0.45) * 0.35 + Math.cos(x * 1.1 + yWorld * 0.3) * 0.18;

    // True 3D bas-relief protrusion behind each sculpted Hokage face!
    let facePush = 0;
    for (const f of faceBulges) {
      facePush += f.push * gauss2(x - f.x, yWorld - f.y, f.rx, f.ry);
    }

    pos.setXYZ(i, x, yWorld, canyonBow + rockFlutes + facePush);
  }
  geo.computeVertexNormals();

  const tex = createHokageMonumentCanvasTex();
  tex.anisotropy = 4;

  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    alphaTest: 0.35,
    transparent: false,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'hokage_rock_bas_relief_cliff';
  return mesh;
}

// Iconic Red Konoha Hokage Residence Mansion (`火` plaque + white-ribbed dome roof)
function addHokageResidenceMansion(parent, x, z) {
  const g = new THREE.Group();
  g.name = 'hokage_residence_mansion';
  g.position.set(x, 0, z);
  const ink = 0x3b1d18;

  addInkedMesh(g, new THREE.CylinderGeometry(2.35, 2.75, 2.55, 12), 0xbe4b3d, {
    position: [0, 1.28, 0],
    outline: 0.024,
    outlineColor: ink,
  });
  addInkedMesh(g, new THREE.CylinderGeometry(1.78, 2.1, 1.05, 12), 0xcf5646, {
    position: [0, 3.05, 0],
    outline: 0.022,
    outlineColor: ink,
  });
  addInkedMesh(g, new THREE.SphereGeometry(1.68, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), 0xdce4e8, {
    position: [0, 3.55, 0],
    scale: [1, 0.72, 1],
    outline: 0.022,
    outlineColor: 0x3b4852,
    creases: false,
  });
  const fireTex = makeCanvasTex(128, 128, (ctx) => {
    ctx.fillStyle = '#f8f1dc';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#6b231b';
    ctx.lineWidth = 10;
    ctx.strokeRect(6, 6, 116, 116);
    ctx.fillStyle = '#9e2a20';
    ctx.font = 'bold 82px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('火', 64, 68);
  });
  addInkedMesh(g, new THREE.BoxGeometry(0.92, 0.92, 0.16), 0xffffff, {
    position: [0, 2.95, 1.98],
    map: fireTex,
    outline: 0.016,
    outlineColor: ink,
  });

  parent.add(g);
  return g;
}

// Complete Hokage Rock Monument Backdrop (3D Bas-Relief Cliff + 5 Anime Hokage Faces + Forest Belt + Hokage Mansion)
export function addHokageRockMonument(parent, sprigTex) {
  const monument = new THREE.Group();
  monument.name = 'konoha_hokage_rock_monument';
  const cliffZ = -23.5;

  // 1. 3D Bas-Relief Sculpted Hokage Mountain Cliff (2048x896 crisp anime carving + real 3D relief depth!)
  const cliffMesh = createHokageReliefCliffMesh();
  cliffMesh.position.set(0, 0.25, cliffZ);
  monument.add(cliffMesh);

  // 2. Lush Konoha Forest Canopy Belt hugging the full mountain base (x = -24 .. +24)
  for (const [tx, tz, rad, seed] of [
    [-22.5, -18.2, 2.2, 829],
    [-18.0, -18.5, 2.05, 830],
    [-13.5, -18.8, 1.95, 831],
    [-9.6, -18.6, 1.75, 832],
    [-5.8, -18.9, 1.65, 833],
    [1.8, -18.8, 1.75, 834],
    [5.9, -18.7, 1.85, 835],
    [10.2, -18.5, 1.95, 836],
    [14.4, -18.2, 2.05, 837],
    [18.8, -17.9, 2.15, 838],
    [23.2, -17.6, 2.25, 839],
  ]) {
    addVolumetricTree(monument, tx, 0.4, tz, sprigTex, {
      height: 2.6,
      trunkRadius: 0.22,
      trunkColor: 0x4f3824,
      shadowHex: 0x1e4c26,
      midHex: 0x3b7d38,
      highlightHex: 0x6cb54c,
      sprigCount: 30,
      canopyRadius: rad,
      canopySquashY: 0.78,
      seed,
    });
  }

  // 3. Iconic Red Hokage Residence Mansion (`火`) nestled in front of the mountain base
  addHokageResidenceMansion(monument, -1.85, -15.6);

  parent.add(monument);
  return monument;
}
