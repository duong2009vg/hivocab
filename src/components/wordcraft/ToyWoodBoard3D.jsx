// src/components/wordcraft/ToyWoodBoard3D.jsx
// Simplified, ultra-clean Horizontal-Rail 3D Toy-Wood Word Craft Workbench:
// - Single Horizontal N×1 recessed oak assembly rail (cols [0..1] Prefix 2-block | [2..4] Root 3-block | [5..] Suffix 1-2 block)
// - Clean horizontal N×1 wooden blocks ONLY (no confusing polyomino shapes!)
// - Two carved wooden staging mats below the rail: Left = "GỐC TỪ" (roots run in from left), Right = "GHÉP THÊM" (affixes/modifiers run in from right)
// - Verb/Comparison modifiers (role==='modifier') don't need an empty slot — toss them directly onto any Root block!
// - Automatic screen-projection camera guard guaranteeing generous clearance below the floating ClueCard
// - Slow natural jogging entrance with dust puffs & skid-to-stop
import React, { useState, useEffect, useRef, useCallback } from 'react';
import * as THREE from 'three';
import { playTileSfx } from '../../services/wordCraftStorage.js';
import {
  getHorizontalBlockSpec,
  pickBlockPalette,
  pickPersonality,
  createMintFloorTexture,
  createWoodGrainTexture,
  createPaintedWoodGrainMap,
  createHorizontalTrayInteriorTexture,
  createWoodZoneMatTexture,
  createSoftShadowTexture,
  createHorizontalBlockTopTexture,
} from './toyWoodTextures.js';

const CELL_W = 0.72; // Width of 1 horizontal wooden block unit at rail scale 1.0
const CELL_D = 0.88; // Depth of the 1-row horizontal wooden block
const RAIL_SURF = 0.165;
const MAT_SURF = 0.095;
const MAT_SCALE_DESKTOP = 0.70;
const MAT_SCALE_MOBILE = 0.78; // Larger, thumb-friendly toy scale on portrait phones!
const BLOCK_H = 0.22;
const BLOCK_BEVEL = 0.034;
const LIFT_Y = 0.72;
const HORIZON_HEX = 0xdbf0eb;
const ZENITH_HEX = 0xb8daf0;
const SHADOW_TINT = new THREE.Color('#5a3618');
const TAU = Math.PI * 2;

function seededRand(seed) {
  let x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

function lerpAngle(a, b, t) {
  const d = (((b - a + Math.PI) % TAU) + TAU) % TAU - Math.PI;
  return a + d * t;
}

function createRoundedRectShape(w, d, r) {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hd = d / 2;
  const cr = Math.min(r, hw * 0.45, hd * 0.45);
  s.moveTo(-hw + cr, -hd);
  s.lineTo(hw - cr, -hd);
  s.quadraticCurveTo(hw, -hd, hw, -hd + cr);
  s.lineTo(hw, hd - cr);
  s.quadraticCurveTo(hw, hd, hw - cr, hd);
  s.lineTo(-hw + cr, hd);
  s.quadraticCurveTo(-hw, hd, -hw, hd - cr);
  s.lineTo(-hw, -hd + cr);
  s.quadraticCurveTo(-hw, -hd, -hw + cr, -hd);
  return s;
}

function createBeveledBoxGeometry(w, d, h, bevel = 0.025, r = 0.1) {
  const shape = createRoundedRectShape(w - bevel * 2, d - bevel * 2, r);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.03, h - bevel * 2),
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 8,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the 3D beveled horizontal `blocks × 1` wooden strip, UV-mapped top face, and snap-guide silhouette.
 */
function buildHorizontalBlockGeometryBundle(blocks) {
  const fullW = blocks * CELL_W - 0.04;
  const fullD = CELL_D - 0.04;
  const bodyGeo = createBeveledBoxGeometry(fullW, fullD, BLOCK_H, BLOCK_BEVEL, 0.11);

  const topGeo = new THREE.PlaneGeometry(fullW - BLOCK_BEVEL * 1.4, fullD - BLOCK_BEVEL * 1.4);
  topGeo.rotateX(-Math.PI / 2);
  topGeo.translate(0, BLOCK_H + 0.0025, 0);

  const guideShape = createRoundedRectShape(fullW - 0.03, fullD - 0.03, 0.09);
  const guideGeo = new THREE.ShapeGeometry(guideShape, 6);
  guideGeo.rotateX(-Math.PI / 2);

  return { bodyGeo, topGeo, guideGeo, fullW, fullD };
}

function createBlobShadow(shadowTex, w, d, opacity = 0.36) {
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    color: SHADOW_TINT,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.scale.set(w, d, 1);
  mesh.renderOrder = 1;
  return { mesh, mat };
}

function createSkyDome() {
  const geo = new THREE.SphereGeometry(260, 32, 18);
  const pos = geo.attributes.position;
  const colors = [];
  const horizon = new THREE.Color(HORIZON_HEX);
  const zenith = new THREE.Color(ZENITH_HEX);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 260;
    const t = Math.min(1, Math.pow(Math.max(0, y), 0.55) * 1.08);
    c.copy(horizon).lerp(zenith, t);
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  });
  const dome = new THREE.Mesh(geo, mat);
  dome.renderOrder = -10;
  return dome;
}

/**
 * Seamless carpenter-crafted Horizontal `cols × 1` Oak Assembly Rail Tray.
 */
function buildHorizontalWoodRailTray(cols, woodMat, darkWoodMat, pegMat, interiorTex, shadowTex) {
  const group = new THREE.Group();
  const insetW = cols * CELL_W;
  const insetD = CELL_D;
  const rail = 0.28;
  const outerW = insetW + rail * 2;
  const outerD = insetD + rail * 2;

  const { mesh: trayShadow } = createBlobShadow(shadowTex, outerW + 1.15, outerD + 1.0, 0.42);
  trayShadow.position.set(0.08, 0.004, 0.18);
  group.add(trayShadow);

  const plinth = new THREE.Mesh(
    createBeveledBoxGeometry(outerW - 0.04, outerD - 0.04, RAIL_SURF, 0.022, 0.13),
    darkWoodMat
  );
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const insetMat = new THREE.MeshStandardMaterial({
    map: interiorTex,
    roughness: 0.85,
    metalness: 0.01,
  });
  const inset = new THREE.Mesh(new THREE.PlaneGeometry(insetW + 0.02, insetD + 0.02), insetMat);
  inset.rotation.x = -Math.PI / 2;
  inset.position.y = RAIL_SURF + 0.003;
  inset.receiveShadow = true;
  group.add(inset);

  // Continuous beveled oak outer rail frame
  const outerShape = createRoundedRectShape(outerW, outerD, 0.14);
  const hole = new THREE.Path();
  const hw = insetW / 2;
  const hd = insetD / 2;
  hole.moveTo(-hw, -hd);
  hole.lineTo(-hw, hd);
  hole.lineTo(hw, hd);
  hole.lineTo(hw, -hd);
  hole.lineTo(-hw, -hd);
  outerShape.holes.push(hole);

  const rimGeo = new THREE.ExtrudeGeometry(outerShape, {
    depth: 0.13,
    bevelEnabled: true,
    bevelThickness: 0.036,
    bevelSize: 0.036,
    bevelSegments: 4,
    curveSegments: 8,
  });
  rimGeo.rotateX(-Math.PI / 2);
  rimGeo.computeVertexNormals();

  const rails = new THREE.Mesh(rimGeo, woodMat);
  rails.position.y = RAIL_SURF + 0.03;
  rails.castShadow = true;
  rails.receiveShadow = true;
  group.add(rails);

  // 4 carved corner wooden dowel pegs
  const pegGeo = new THREE.CylinderGeometry(0.055, 0.058, 0.024, 18);
  const pegRimGeo = new THREE.TorusGeometry(0.058, 0.01, 8, 18);
  const pegTopY = RAIL_SURF + 0.198;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = sx * (outerW / 2 - rail / 2);
      const pz = sz * (outerD / 2 - rail / 2);
      const peg = new THREE.Mesh(pegGeo, pegMat);
      peg.position.set(px, pegTopY, pz);
      group.add(peg);

      const collar = new THREE.Mesh(pegRimGeo, darkWoodMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(px, pegTopY - 0.004, pz);
      group.add(collar);
    }
  }

  return { group, outerW, outerD };
}

/**
 * Beveled wooden desk mat platform for the Left ("GỐC TỪ") & Right ("GHÉP THÊM") staging zones.
 */
function buildWoodZoneMat(matW, matD, surfaceTex, darkWoodMat, shadowTex) {
  const group = new THREE.Group();

  const { mesh: shadow } = createBlobShadow(shadowTex, matW + 0.8, matD + 0.75, 0.34);
  shadow.position.set(0.06, 0.004, 0.14);
  group.add(shadow);

  const base = new THREE.Mesh(
    createBeveledBoxGeometry(matW, matD, MAT_SURF, 0.022, 0.14),
    darkWoodMat
  );
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const topMat = new THREE.MeshStandardMaterial({
    map: surfaceTex,
    roughness: 0.78,
    metalness: 0.02,
  });
  const topPlane = new THREE.Mesh(new THREE.PlaneGeometry(matW - 0.08, matD - 0.08), topMat);
  topPlane.rotation.x = -Math.PI / 2;
  topPlane.position.y = MAT_SURF + 0.003;
  topPlane.receiveShadow = true;
  group.add(topPlane);

  return group;
}

function getRailSlotWorldPos(slotStartCol, blocks, trayCols, trayCenterZ) {
  const insetW = trayCols * CELL_W;
  const cx = -insetW / 2 + (slotStartCol + blocks / 2) * CELL_W;
  return { x: cx, z: trayCenterZ };
}

/**
 * Proportionally stretches a shorter completed pair `(leftBlocks, rightBlocks)` so
 * `leftBlocks + rightBlocks === trayCols`, filling 100% of the wooden tray wall-to-wall!
 */
function computeFittedBlockWidths(leftBlocks, rightBlocks, isLeftRoot, trayCols) {
  let l = leftBlocks;
  let r = rightBlocks;
  let deficit = trayCols - (l + r);
  if (deficit <= 0) return { leftBlocks: l, rightBlocks: r };
  let giveRoot = true;
  while (deficit > 0) {
    if (giveRoot) {
      if (isLeftRoot) l++;
      else r++;
    } else {
      if (isLeftRoot) r++;
      else l++;
    }
    giveRoot = !giveRoot;
    deficit--;
  }
  return { leftBlocks: l, rightBlocks: r };
}

/**
 * Resolves free horizontal rail placement + relative order enforcement + automatic rail sliding:
 * - Empty rail: drop at ANY column the player hovers over.
 * - Partner already on rail: prefix MUST go BEFORE root, suffix MUST go AFTER root.
 *   If there isn't enough room on that side, automatically slides the existing block along the rail!
 */
function planRailPlacement(piece, dropWorldX, pieces, trayCols, trayCenterZ) {
  const blocks = piece.spec.blocks;
  const insetW = trayCols * CELL_W;
  const maxCol = Math.max(0, trayCols - blocks);

  const defaultCol =
    piece.spec.slotKind === 'prefix'
      ? 0
      : piece.spec.slotKind === 'suffix'
        ? maxCol
        : Math.floor((trayCols - blocks) / 2);

  const desiredCol =
    typeof dropWorldX === 'number'
      ? Math.max(0, Math.min(maxCol, Math.round((dropWorldX + insetW / 2) / CELL_W - blocks / 2)))
      : defaultCol;

  const partner = pieces.find(
    (other) => other.uid !== piece.uid && other.onBoard && other.isRootSlot !== piece.isRootSlot
  );

  if (!partner) {
    return { valid: true, col: desiredCol, partner: null, partnerNewCol: null };
  }

  const pCol = typeof partner.railCol === 'number' ? partner.railCol : 0;
  const pBlocks = partner.spec.blocks;
  const pCenterX = getRailSlotWorldPos(pCol, pBlocks, trayCols, trayCenterZ).x;

  const mustBeLeft =
    (piece.spec.slotKind === 'prefix' && partner.isRootSlot) ||
    (piece.isRootSlot && partner.spec.slotKind === 'suffix');
  const mustBeRight =
    (piece.spec.slotKind === 'suffix' && partner.isRootSlot) ||
    (piece.isRootSlot && partner.spec.slotKind === 'prefix');

  if (mustBeLeft) {
    // Reject if user deliberately drags a prefix behind (to the right of) the root
    if (typeof dropWorldX === 'number' && dropWorldX > pCenterX + CELL_W * 0.35) {
      return { valid: false, reason: 'wrong_side', col: desiredCol, partner, partnerNewCol: pCol };
    }
    if (pCol >= blocks) {
      return { valid: true, col: pCol - blocks, partner, partnerNewCol: pCol };
    }
    // Auto-shift partner right just enough so both blocks fit flush in the rail!
    const shiftedPartnerCol = Math.min(trayCols - pBlocks, blocks);
    const col = Math.max(0, shiftedPartnerCol - blocks);
    return { valid: true, col, partner, partnerNewCol: shiftedPartnerCol };
  }

  if (mustBeRight) {
    // Reject if user deliberately drags a suffix in front of (to the left of) the root
    if (typeof dropWorldX === 'number' && dropWorldX < pCenterX - CELL_W * 0.35) {
      return { valid: false, reason: 'wrong_side', col: desiredCol, partner, partnerNewCol: pCol };
    }
    if (pCol + pBlocks + blocks <= trayCols) {
      return { valid: true, col: pCol + pBlocks, partner, partnerNewCol: pCol };
    }
    // Auto-shift partner left just enough so both blocks fit flush in the rail!
    const shiftedPartnerCol = Math.max(0, trayCols - blocks - pBlocks);
    const col = Math.min(maxCol, shiftedPartnerCol + pBlocks);
    return { valid: true, col, partner, partnerNewCol: shiftedPartnerCol };
  }

  return { valid: true, col: desiredCol, partner, partnerNewCol: pCol };
}

/**
 * Plans slow natural jogging entrance from the LEFT edge (Roots) or RIGHT edge (Affixes/Modifiers)!
 */
function buildSideRunnerPlan(spotX, spotZ, fromSide, indexInGroup, seedOffset) {
  const dir = fromSide === 'left' ? -1 : 1;
  const r1 = seededRand(indexInGroup * 43 + 11 + seedOffset) - 0.5;
  const r2 = seededRand(indexInGroup * 67 + 29 + seedOffset) - 0.5;

  const startX = dir * (8.4 + indexInGroup * 0.55 + Math.abs(r1) * 1.1);
  const startZ = spotZ + 1.2 + r2 * 1.4;
  const midX = (startX + spotX) * 0.52;
  const midZ = spotZ + 0.75 + r1 * 0.65;

  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(startX, 0, startZ),
    new THREE.Vector3(midX, 0, midZ),
    new THREE.Vector3(spotX, 0, spotZ)
  );
  const L = curve.getLength();
  return {
    curve,
    L,
    dist: 0,
    v: 3.15 + seededRand(indexInGroup * 83 + 5) * 0.42, // Natural human/toy jogging speed (~2.0-2.4s)
    delay: indexInGroup * 0.16,
    skid: -1,
    skidFrom: 0,
    dustT: 0.08,
    phase: seededRand(indexInGroup * 19) * TAU,
    seed: indexInGroup * 1.7 + (fromSide === 'left' ? 0.5 : 4.2),
  };
}

/**
 * Computes the Horizontal Rail Tray + Wooden Mats layout:
 * - Desktop (>=640px): Side-by-side Left ("GỐC TỪ") & Right ("GHÉP THÊM") wooden mats below the rail.
 * - Portrait Mobile (<640px): Vertically stacked centered mats ("GỐC TỪ" above "GHÉP THÊM") so camera stays
 *   tightly zoomed in and blocks render ~75% larger & thumb-friendly!
 */
function computeWorkbenchLayout(rootTiles, modifierTiles, isMobile, seedOffset = 0, lessonMaxRailCols = 0) {
  const modSpecs = modifierTiles.map((t) => getHorizontalBlockSpec(t, false));
  const maxPrefixBlocks = modSpecs.reduce(
    (mx, s) => (s.slotKind === 'prefix' ? Math.max(mx, s.blocks) : mx),
    0
  );
  const maxSuffixBlocks = modSpecs.reduce(
    (mx, s) => (s.slotKind === 'suffix' ? Math.max(mx, s.blocks) : mx),
    0
  );
  const fallbackCols = Math.max(4, Math.min(8, maxPrefixBlocks + 3 + maxSuffixBlocks));
  const trayCols =
    lessonMaxRailCols >= 3 ? Math.max(3, Math.min(8, lessonMaxRailCols)) : fallbackCols;
  const trayCenterZ = 0.0;
  const matScale = isMobile ? MAT_SCALE_MOBILE : MAT_SCALE_DESKTOP;

  const rootCount = rootTiles.length;
  const modCount = modifierTiles.length;
  const rootCellStepX = 3 * CELL_W * matScale + (isMobile ? 0.14 : 0.18);
  const modCellStepX = 2 * CELL_W * matScale + (isMobile ? 0.16 : 0.20);
  const rowStepZ = CELL_D * matScale + (isMobile ? 0.20 : 0.24);

  let rootCols;
  let rootRows;
  let modCols;
  let modRows;
  let leftMat;
  let rightMat;
  let totalMatsW;
  let matsBottomZ;

  if (isMobile) {
    // Portrait stacked wooden mats (compact horizontal width -> huge legible blocks on phones!)
    rootCols = rootCount <= 2 ? Math.max(1, rootCount) : 2;
    rootRows = Math.max(1, Math.ceil(rootCount / rootCols));
    modCols = modCount <= 3 ? Math.max(1, modCount) : 3;
    modRows = Math.max(1, Math.ceil(modCount / modCols));

    const sharedW = Math.max(
      trayCols * CELL_W + 0.25,
      rootCols * rootCellStepX + 0.34,
      modCols * modCellStepX + 0.34,
      3.8
    );
    const rootMatD = Math.max(1.38, rootRows * rowStepZ + 0.56);
    const modMatD = Math.max(1.38, modRows * rowStepZ + 0.56);

    const rootMatZ = trayCenterZ + CELL_D / 2 + 0.54 + rootMatD / 2;
    const modMatZ = rootMatZ + rootMatD / 2 + 0.30 + modMatD / 2;

    leftMat = { x: 0, z: rootMatZ, w: sharedW, d: rootMatD };
    rightMat = { x: 0, z: modMatZ, w: sharedW, d: modMatD };
    totalMatsW = sharedW;
    matsBottomZ = modMatZ + modMatD / 2;
  } else {
    // Desktop side-by-side wooden mats
    rootCols = rootCount <= 2 ? 1 : 2;
    rootRows = Math.max(1, Math.ceil(rootCount / rootCols));
    modCols = modCount <= 2 ? 1 : 2;
    modRows = Math.max(1, Math.ceil(modCount / modCols));
    const maxMatRows = Math.max(rootRows, modRows);

    const leftMatW = Math.max(2.35, rootCols * rootCellStepX + 0.36);
    const rightMatW = Math.max(2.35, modCols * modCellStepX + 0.36);
    const matD = Math.max(1.75, maxMatRows * rowStepZ + 0.72);

    const gapBetweenMats = 0.48;
    totalMatsW = leftMatW + gapBetweenMats + rightMatW;
    const leftMatX = -totalMatsW / 2 + leftMatW / 2;
    const rightMatX = totalMatsW / 2 - rightMatW / 2;
    const matsCenterZ = trayCenterZ + CELL_D / 2 + 0.62 + matD / 2;

    leftMat = { x: leftMatX, z: matsCenterZ, w: leftMatW, d: matD };
    rightMat = { x: rightMatX, z: matsCenterZ, w: rightMatW, d: matD };
    matsBottomZ = matsCenterZ + matD / 2;
  }

  const pieces = [];
  const now = performance.now();
  let seq = 1;

  // 1. Root blocks on the "GỐC TỪ" wooden mat (running in from the LEFT edge!)
  rootTiles.forEach((tile, i) => {
    const spec = getHorizontalBlockSpec(tile, false);
    const row = Math.floor(i / rootCols);
    const col = i % rootCols;
    const itemsInRow = row === rootRows - 1 ? rootCount - row * rootCols : rootCols;
    const rowW = (itemsInRow - 1) * rootCellStepX;
    const r1 = seededRand(i * 17 + 3 + seedOffset) - 0.5;

    const spotX = leftMat.x - rowW / 2 + col * rootCellStepX + r1 * 0.04;
    const spotZ = leftMat.z - leftMat.d / 2 + (isMobile ? 0.54 : 0.64) + row * rowStepZ;
    const run = buildSideRunnerPlan(spotX, spotZ, 'left', i, seedOffset);

    pieces.push({
      uid: `p3d_${seq++}_${tile.id}`,
      tile,
      spec,
      isRootSlot: true,
      personality: pickPersonality(tile, i),
      paletteIndex: i,
      x: spotX,
      z: spotZ,
      homeX: spotX,
      homeZ: spotZ,
      onBoard: false,
      railCol: -1,
      rotY: r1 * 0.04,
      isMerged: false,
      isChainable: false,
      mergedFrom: null,
      rule: null,
      state: 'run',
      run,
      pantT: 0,
      mood: 'run',
      blinkUntil: 0,
      nextBlinkAt: now + 3400 + seededRand(i * 71 + 19) * 3800,
      shakeUntil: 0,
      popUntil: 0,
    });
  });

  // 2. Affix / Modifier blocks on the "GHÉP THÊM" wooden mat (running in from the RIGHT edge!)
  modifierTiles.forEach((tile, i) => {
    const spec = modSpecs[i];
    const row = Math.floor(i / modCols);
    const col = i % modCols;
    const itemsInRow = row === modRows - 1 ? modCount - row * modCols : modCols;
    const rowW = (itemsInRow - 1) * modCellStepX;
    const r1 = seededRand(i * 23 + 101 + seedOffset) - 0.5;

    const spotX = rightMat.x - rowW / 2 + col * modCellStepX + r1 * 0.04;
    const spotZ = rightMat.z - rightMat.d / 2 + (isMobile ? 0.54 : 0.64) + row * rowStepZ;
    const run = buildSideRunnerPlan(spotX, spotZ, 'right', i, seedOffset);

    pieces.push({
      uid: `p3d_${seq++}_${tile.id}`,
      tile,
      spec,
      isRootSlot: false,
      personality: pickPersonality(tile, i + 11),
      paletteIndex: i,
      x: spotX,
      z: spotZ,
      homeX: spotX,
      homeZ: spotZ,
      onBoard: false,
      railCol: -1,
      rotY: r1 * 0.05,
      isMerged: false,
      isChainable: false,
      mergedFrom: null,
      rule: null,
      state: 'run',
      run,
      pantT: 0,
      mood: 'run',
      blinkUntil: 0,
      nextBlinkAt: now + 3700 + seededRand(i * 89 + 31) * 4200,
      shakeUntil: 0,
      popUntil: 0,
    });
  });

  return {
    pieces,
    trayCols,
    trayCenterZ,
    leftMat,
    rightMat,
    totalMatsW,
    matsBottomZ,
    matScale,
    isMobileLayout: isMobile,
  };
}

export function ToyWoodBoard3D({
  boardKey,
  rootTiles = [],
  modifierTiles = [],
  scatterSeed = 0,
  clueBottomY = 0,
  lessonMaxRailCols = 0,
  onEvaluatePair,
  onWordCompleted,
  shouldRespawnTile,
  shouldKeepChainedResult,
  hintIds = [],
  onActiveTileIdsChange,
  onWebGLUnsupported,
}) {
  const mountRef = useRef(null);
  const uidCounterRef = useRef(700);
  const resolveTimerRef = useRef(null);

  const stateRef = useRef({
    pieces: [],
    trayCols: 6,
    trayCenterZ: 0.0,
    leftMat: { x: -2.1, z: 2.0, w: 3.4, d: 2.0 },
    rightMat: { x: 2.1, z: 2.0, w: 3.4, d: 2.0 },
    totalMatsW: 7.2,
    matsBottomZ: 3.0,
    matScale: MAT_SCALE_DESKTOP,
    isMobileLayout: false,
    selectedUid: null,
    draggingUid: null,
    hoverRailPieceUid: null,
    magnetRootUid: null, // Root highlighted when tossing a verb/comparison modifier directly onto it!
    hintSet: new Set(),
    modeClock: 0,
    resolvingPair: false,
  });

  const callbacksRef = useRef({
    onEvaluatePair,
    onWordCompleted,
    shouldRespawnTile,
    shouldKeepChainedResult,
    onActiveTileIdsChange,
    onWebGLUnsupported,
  });
  callbacksRef.current = {
    onEvaluatePair,
    onWordCompleted,
    shouldRespawnTile,
    shouldKeepChainedResult,
    onActiveTileIdsChange,
    onWebGLUnsupported,
  };

  const threeRef = useRef(null);
  const [sceneNonce, setSceneNonce] = useState(0);
  const [isMobileViewport, setIsMobileViewport] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth < 640 : false)
  );
  const clueBottomYRef = useRef(clueBottomY);
  clueBottomYRef.current = clueBottomY;

  useEffect(() => {
    stateRef.current.hintSet = new Set(hintIds || []);
    threeRef.current?.refreshAllTextures?.();
  }, [hintIds]);

  useEffect(() => {
    return () => {
      if (resolveTimerRef.current) clearTimeout(resolveTimerRef.current);
    };
  }, []);

  /**
   * Evaluates a combined pair `(partnerPiece, actionPiece)`:
   * - For prefix/suffix snapped into the horizontal oak rail -> celebrates side-by-side inside the rail!
   * - For direct modifier toss (`V2`, `V3`, `So sánh hơn/nhất`) -> celebrates right on the target root!
   */
  const resolvePair = useCallback(
    (partnerPiece, actionPiece, { directToss = false, actionCol = null, partnerCol = null } = {}) => {
      const st = stateRef.current;
      if (!partnerPiece || !actionPiece || partnerPiece.uid === actionPiece.uid || st.resolvingPair) return;

      const outcome = callbacksRef.current.onEvaluatePair?.(partnerPiece.tile, actionPiece.tile);
      if (!outcome) return;

      if (!directToss) {
        if (typeof partnerCol === 'number') {
          partnerPiece.railCol = partnerCol;
          const pPos = getRailSlotWorldPos(partnerCol, partnerPiece.spec.blocks, st.trayCols, st.trayCenterZ);
          partnerPiece.x = pPos.x;
          partnerPiece.z = pPos.z;
        }
        const resolvedCol =
          typeof actionCol === 'number'
            ? actionCol
            : Math.max(0, Math.min(st.trayCols - actionPiece.spec.blocks, 0));
        const snapPos = getRailSlotWorldPos(resolvedCol, actionPiece.spec.blocks, st.trayCols, st.trayCenterZ);
        actionPiece.onBoard = true;
        actionPiece.railCol = resolvedCol;
        actionPiece.state = 'board';
        actionPiece.x = snapPos.x;
        actionPiece.z = snapPos.z;
      } else {
        // Snap tossed modifier briefly onto the target root for tactile impact
        actionPiece.x = partnerPiece.x;
        actionPiece.z = partnerPiece.z;
      }
      actionPiece.popUntil = performance.now() + 280;

    if (outcome.accepted && outcome.rule) {
      st.resolvingPair = true;
      const rule = outcome.rule;
      const isChainable = Boolean(rule.chainable);
      const fusedWord = rule.result.word;
      const mergedLabels = [partnerPiece.tile.label, actionPiece.tile.label];

      partnerPiece.mood = 'happy';
      actionPiece.mood = 'happy';
      partnerPiece.state = 'celebrating';
      actionPiece.state = 'celebrating';
      threeRef.current?.refreshPieceTexture?.(partnerPiece.uid, false);
      threeRef.current?.refreshPieceTexture?.(actionPiece.uid, false);
      threeRef.current?.spawnBurst?.(
        partnerPiece.x,
        0.55,
        partnerPiece.z,
        isChainable ? '#FFCE32' : '#94D638'
      );

      if (outcome.status === 'sandbox_discovery') {
        callbacksRef.current.onWordCompleted?.(rule, mergedLabels);
      }

      const finalizeIntoTray = outcome.status === 'target_hit' || !isChainable;
      const keepChainedGolden = Boolean(callbacksRef.current.shouldKeepChainedResult?.(rule));

      // Auto-expand shorter completed words so they fill 100% of the lesson's wooden tray wall-to-wall!
      if (finalizeIntoTray) {
        if (!directToss) {
          const pCol = typeof partnerPiece.railCol === 'number' ? partnerPiece.railCol : 0;
          const aCol = typeof actionPiece.railCol === 'number' ? actionPiece.railCol : 0;
          const leftPiece = pCol <= aCol ? partnerPiece : actionPiece;
          const rightPiece = leftPiece === partnerPiece ? actionPiece : partnerPiece;

          const fitted = computeFittedBlockWidths(
            leftPiece.spec.blocks,
            rightPiece.spec.blocks,
            leftPiece.isRootSlot,
            st.trayCols
          );

          if (fitted.leftBlocks !== leftPiece.spec.blocks) {
            leftPiece.spec = { ...leftPiece.spec, blocks: fitted.leftBlocks };
            threeRef.current?.resizePieceBlock?.(leftPiece.uid, fitted.leftBlocks);
          }
          if (fitted.rightBlocks !== rightPiece.spec.blocks) {
            rightPiece.spec = { ...rightPiece.spec, blocks: fitted.rightBlocks };
            threeRef.current?.resizePieceBlock?.(rightPiece.uid, fitted.rightBlocks);
          }

          leftPiece.railCol = 0;
          const lPos = getRailSlotWorldPos(0, fitted.leftBlocks, st.trayCols, st.trayCenterZ);
          leftPiece.x = lPos.x;
          leftPiece.z = lPos.z;
          leftPiece.popUntil = performance.now() + 340;

          rightPiece.railCol = fitted.leftBlocks;
          const rPos = getRailSlotWorldPos(fitted.leftBlocks, fitted.rightBlocks, st.trayCols, st.trayCenterZ);
          rightPiece.x = rPos.x;
          rightPiece.z = rPos.z;
          rightPiece.popUntil = performance.now() + 340;
        } else if (partnerPiece.onBoard && partnerPiece.spec.blocks < st.trayCols) {
          // Verb/comparison modifier tossed onto Root inside the tray -> stretch Root wall-to-wall!
          partnerPiece.spec = { ...partnerPiece.spec, blocks: st.trayCols };
          threeRef.current?.resizePieceBlock?.(partnerPiece.uid, st.trayCols);
          partnerPiece.railCol = 0;
          const cPos = getRailSlotWorldPos(0, st.trayCols, st.trayCols, st.trayCenterZ);
          partnerPiece.x = cPos.x;
          partnerPiece.z = cPos.z;
          partnerPiece.popUntil = performance.now() + 340;
        }
      }

      resolveTimerRef.current = setTimeout(() => {
        resolveTimerRef.current = null;
        st.resolvingPair = false;

        if (finalizeIntoTray) {
          callbacksRef.current.onWordCompleted?.(rule, mergedLabels);
        }

        if (finalizeIntoTray && !keepChainedGolden) {
          const remaining = st.pieces.filter(
            (p) => p.uid !== partnerPiece.uid && p.uid !== actionPiece.uid
          );
          const nextList = [...remaining];

          const consumedOriginals = [partnerPiece, actionPiece].filter((p) => !p.isMerged);
          for (const orig of consumedOriginals) {
            const alreadyOnBoard = nextList.some((p) => !p.isMerged && p.tile.id === orig.tile.id);
            if (!alreadyOnBoard && callbacksRef.current.shouldRespawnTile?.(orig.tile.id, rule.id)) {
              nextList.push({
                ...orig,
                spec: getHorizontalBlockSpec(orig.tile, false),
                uid: `respawn3d_${++uidCounterRef.current}_${orig.tile.id}`,
                x: orig.homeX,
                z: orig.homeZ,
                onBoard: false,
                railCol: -1,
                state: 'rack',
                mood: 'idle',
                popUntil: performance.now() + 340,
                shakeUntil: 0,
              });
            }
          }

          st.pieces = nextList;
          st.selectedUid = null;
          threeRef.current?.syncMeshes?.();
          callbacksRef.current.onActiveTileIdsChange?.(st.pieces.map((p) => p.tile.id));
          return;
        }

        // CHAINABLE / LADDER STEP -> spawn glowing golden 3-block Root right inside the wooden rail ready for the next step!
        const fusedTileId = `root:${fusedWord.toLowerCase()}`;
        const existingChain = st.pieces.find(
          (p) => p.isMerged && p.isChainable && p.tile.id === fusedTileId
        );
        if (existingChain) {
          [partnerPiece, actionPiece].forEach((piece) => {
            piece.onBoard = false;
            piece.railCol = -1;
            piece.state = 'rack';
            piece.x = piece.homeX;
            piece.z = piece.homeZ;
            piece.mood = 'idle';
          });
          existingChain.mood = 'happy';
          existingChain.popUntil = performance.now() + 450;
          threeRef.current?.refreshAllTextures?.();
          return;
        }

        const fusedTile = {
          id: fusedTileId,
          label: fusedWord,
          role: 'root',
          sublabel: rule.result.pos,
          isChained: true,
        };
        // Keep golden ladder root at clean 3 blocks so the next prefix (1-2) or suffix (1-2) fits comfortably beside it!
        const fusedSpec = { ...getHorizontalBlockSpec(fusedTile, true), blocks: 3 };
        const centerCol = Math.floor((st.trayCols - fusedSpec.blocks) / 2);
        const railRootPos = getRailSlotWorldPos(centerCol, fusedSpec.blocks, st.trayCols, st.trayCenterZ);

        // Also give it a clean home spot on the left wooden mat if user drags it off the rail
        const homeX = st.leftMat.x;
        const homeZ = st.leftMat.z + st.leftMat.d * 0.22;

        const fusedPiece = {
          uid: `fused3d_${++uidCounterRef.current}_${rule.id}`,
          tile: fusedTile,
          spec: fusedSpec,
          isRootSlot: true,
          personality: 'cheerful',
          paletteIndex: 0,
          x: railRootPos.x,
          z: railRootPos.z,
          homeX,
          homeZ,
          onBoard: true,
          railCol: centerCol,
          rotY: 0,
          isMerged: true,
          isChainable: true,
          mergedFrom: mergedLabels,
          rule,
          state: 'board',
          run: null,
          pantT: 0,
          mood: 'happy',
          blinkUntil: 0,
          nextBlinkAt: performance.now() + 3200,
          popUntil: performance.now() + 550,
          shakeUntil: 0,
        };

        const remaining = st.pieces.filter(
          (p) => p.uid !== partnerPiece.uid && p.uid !== actionPiece.uid
        );
        const nextList = [...remaining, fusedPiece];

        const consumedOriginals = [partnerPiece, actionPiece].filter((p) => !p.isMerged);
        for (const orig of consumedOriginals) {
          const alreadyOnBoard = nextList.some((p) => !p.isMerged && p.tile.id === orig.tile.id);
          if (!alreadyOnBoard && callbacksRef.current.shouldRespawnTile?.(orig.tile.id, rule.id)) {
            nextList.push({
              ...orig,
              uid: `respawn3d_${++uidCounterRef.current}_${orig.tile.id}`,
              x: orig.homeX,
              z: orig.homeZ,
              onBoard: false,
              state: 'rack',
              mood: 'idle',
              popUntil: performance.now() + 340,
              shakeUntil: 0,
            });
          }
        }

        st.pieces = nextList;
        st.selectedUid = null;
        threeRef.current?.syncMeshes?.();
        callbacksRef.current.onActiveTileIdsChange?.(st.pieces.map((p) => p.tile.id));
      }, 420);
      return;
    }

    // REJECTED PAIR -> sweat face + shake, then actionPiece hops cleanly back to its wooden mat!
    partnerPiece.mood = 'sweat';
    actionPiece.mood = 'sweat';
    partnerPiece.shakeUntil = performance.now() + 380;
    actionPiece.shakeUntil = performance.now() + 380;
    threeRef.current?.refreshPieceTexture?.(partnerPiece.uid, false);
    threeRef.current?.refreshPieceTexture?.(actionPiece.uid, false);

    resolveTimerRef.current = setTimeout(() => {
      resolveTimerRef.current = null;
      actionPiece.onBoard = false;
      actionPiece.railCol = -1;
      actionPiece.state = 'rack';
      actionPiece.x = actionPiece.homeX;
      actionPiece.z = actionPiece.homeZ;
      setTimeout(() => {
        if (actionPiece.mood === 'sweat') {
          actionPiece.mood = 'idle';
          threeRef.current?.refreshPieceTexture?.(actionPiece.uid, false);
        }
        if (partnerPiece.mood === 'sweat') {
          partnerPiece.mood = partnerPiece.onBoard ? 'happy' : 'idle';
          threeRef.current?.refreshPieceTexture?.(partnerPiece.uid, false);
        }
      }, 320);
    }, 280);
  }, []);

  /**
   * Snaps a Root / Prefix / Suffix block freely into the horizontal oak rail, enforcing relative order
   * (prefix before root, suffix after root) and automatically shifting an existing block when needed!
   */
  const placePieceOnRail = useCallback(
    (piece, dropWorldX = null) => {
      const st = stateRef.current;
      if (!piece || st.resolvingPair) return;

      // If a verb/comparison modifier is dropped into the rail while a Root is sitting there, apply it directly!
      if (piece.spec.tossDirectlyOnRoot) {
        const rootInRail = st.pieces.find((p) => p.onBoard && p.isRootSlot);
        if (rootInRail) {
          playTileSfx('tap');
          resolvePair(rootInRail, piece, { directToss: true });
        } else {
          piece.onBoard = false;
          piece.railCol = -1;
          piece.state = 'rack';
          piece.x = piece.homeX;
          piece.z = piece.homeZ;
          piece.mood = 'idle';
          threeRef.current?.refreshPieceTexture?.(piece.uid, false);
        }
        return;
      }

      // Return any previous piece of the SAME role (e.g. swapping root for root, or prefix for prefix)
      for (const other of st.pieces) {
        if (other.uid !== piece.uid && other.onBoard && other.isRootSlot === piece.isRootSlot) {
          other.onBoard = false;
          other.railCol = -1;
          other.state = 'rack';
          other.x = other.homeX;
          other.z = other.homeZ;
          other.mood = 'idle';
          threeRef.current?.refreshPieceTexture?.(other.uid, false);
        }
      }

      const plan = planRailPlacement(piece, dropWorldX, st.pieces, st.trayCols, st.trayCenterZ);

      // Rejected relative side (e.g. trying to put a prefix AFTER a root, or suffix BEFORE a root!)
      if (!plan.valid) {
        playTileSfx('tap');
        piece.onBoard = false;
        piece.railCol = -1;
        piece.state = 'rack';
        piece.x = piece.homeX;
        piece.z = piece.homeZ;
        piece.mood = 'sweat';
        piece.shakeUntil = performance.now() + 360;
        threeRef.current?.refreshPieceTexture?.(piece.uid, false);
        setTimeout(() => {
          if (piece.mood === 'sweat') {
            piece.mood = 'idle';
            threeRef.current?.refreshPieceTexture?.(piece.uid, false);
          }
        }, 520);
        return;
      }

      playTileSfx('tap');

      if (plan.partner) {
        resolvePair(plan.partner, piece, {
          directToss: false,
          actionCol: plan.col,
          partnerCol: plan.partnerNewCol,
        });
        return;
      }

      const snapPos = getRailSlotWorldPos(plan.col, piece.spec.blocks, st.trayCols, st.trayCenterZ);
      piece.onBoard = true;
      piece.railCol = plan.col;
      piece.state = 'board';
      piece.x = snapPos.x;
      piece.z = snapPos.z;
      piece.mood = 'happy';
      piece.popUntil = performance.now() + 260;
      threeRef.current?.refreshPieceTexture?.(piece.uid, false);
    },
    [resolvePair]
  );

  // Mount Three.js studio diorama once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      callbacksRef.current.onWebGLUnsupported?.();
      return undefined;
    }

    const isMobileInit = window.innerWidth < 640;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobileInit ? 1.5 : 2));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.setClearColor(HORIZON_HEX, 1);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(HORIZON_HEX, 34, 130);

    const camera = new THREE.PerspectiveCamera(
      30,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.1,
      400
    );
    scene.add(camera);

    const skyDome = createSkyDome();
    scene.add(skyDome);

    const hemiLight = new THREE.HemisphereLight(0xfffcf4, 0xb8ccb9, 0.92);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff0d8, 1.18);
    sunLight.position.set(-7, 15, 8);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(isMobileInit ? 1024 : 2048, isMobileInit ? 1024 : 2048);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 40;
    const sd = 11.5;
    sunLight.shadow.camera.left = -sd;
    sunLight.shadow.camera.right = sd;
    sunLight.shadow.camera.top = sd;
    sunLight.shadow.camera.bottom = -sd;
    sunLight.shadow.bias = -0.0006;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0xd9ecff, 0.44);
    rimLight.position.set(9, 7, -10);
    scene.add(rimLight);

    // Shared procedural textures & materials
    const floorTex = createMintFloorTexture();
    const woodTex = createWoodGrainTexture('#E3A662', '#C8823C', 5);
    woodTex.repeat.set(0.38, 0.38);
    const darkWoodTex = createWoodGrainTexture('#A16434', '#7B461F', 17);
    darkWoodTex.repeat.set(0.38, 0.38);
    const grainMap = createPaintedWoodGrainMap();
    grainMap.repeat.set(0.6, 0.6);
    const shadowTex = createSoftShadowTexture();

    const leftMatSurfaceTex = createWoodZoneMatTexture('GỐC TỪ', 'Kéo vào khay', 'oak');
    const rightMatSurfaceTex = createWoodZoneMatTexture('GHÉP THÊM', 'Tiền · Hậu · Biến đổi', 'honey');

    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.56, metalness: 0.02 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ map: darkWoodTex, roughness: 0.64, metalness: 0.02 });
    const pegMat = new THREE.MeshStandardMaterial({ color: 0xc27a43, roughness: 0.48, metalness: 0.04 });

    const floorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(260, 260),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.92, metalness: 0 })
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const railHolder = new THREE.Group();
    scene.add(railHolder);

    const matsHolder = new THREE.Group();
    scene.add(matsHolder);

    const blocksHolder = new THREE.Group();
    scene.add(blocksHolder);

    // Translucent snap-guide preview inside the horizontal rail
    const guideMat = new THREE.MeshBasicMaterial({
      color: '#4AA159',
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const guideMesh = new THREE.Mesh(new THREE.BufferGeometry(), guideMat);
    guideMesh.visible = false;
    guideMesh.renderOrder = 2;
    scene.add(guideMesh);

    // Glowing target aura ring when tossing a verb/comparison modifier directly onto a Root block!
    const tossRingGeo = new THREE.RingGeometry(0.75, 0.88, 36);
    const tossRingMat = new THREE.MeshBasicMaterial({
      color: '#F59E0B',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const tossRing = new THREE.Mesh(tossRingGeo, tossRingMat);
    tossRing.rotation.x = -Math.PI / 2;
    tossRing.visible = false;
    scene.add(tossRing);

    // Pre-built horizontal block geometry cache for lengths 1 through 8 (supports dynamic auto-fit stretching!)
    const blockGeoCache = new Map();
    [1, 2, 3, 4, 5, 6, 7, 8].forEach((len) => {
      blockGeoCache.set(len, buildHorizontalBlockGeometryBundle(len));
    });

    const sharedArmGeo = new THREE.CapsuleGeometry(0.042, 0.12, 4, 8);
    const sharedHandGeo = new THREE.SphereGeometry(0.056, 10, 8);
    const sharedFootGeo = new THREE.SphereGeometry(0.072, 10, 8);

    // Footstep dust puffs & celebratory 3D wood chips
    const particles = [];
    const burstGeo = new THREE.BoxGeometry(0.088, 0.088, 0.088);
    const dustGeo = new THREE.SphereGeometry(0.10, 8, 6);

    const spawnDust = (wx, wy, wz, vx, vy, vz, scale = 1) => {
      const mat = new THREE.MeshBasicMaterial({
        color: '#F3FAF6',
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(dustGeo, mat);
      mesh.position.set(wx, wy, wz);
      mesh.scale.setScalar(0.55 * scale);
      scene.add(mesh);
      particles.push({
        kind: 'dust',
        mesh,
        mat,
        vx,
        vy,
        vz,
        vr: 0,
        life: 0.42,
        maxLife: 0.42,
        baseScale: scale,
      });
    };

    const spawnBurstImpl = (wx, wy, wz, colorHex) => {
      const colors = [colorHex, '#FFFDF7', '#FFCE32', '#36B2F2', '#FF64AF'];
      for (let i = 0; i < 18; i++) {
        const mat = new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.42 });
        const mesh = new THREE.Mesh(burstGeo, mat);
        mesh.position.set(wx, wy, wz);
        const angle = (Math.PI * 2 * i) / 18 + Math.random() * 0.3;
        const speed = 1.9 + Math.random() * 2.3;
        scene.add(mesh);
        particles.push({
          kind: 'chip',
          mesh,
          mat,
          vx: Math.cos(angle) * speed,
          vy: 2.8 + Math.random() * 2.2,
          vz: Math.sin(angle) * speed,
          vr: (Math.random() - 0.5) * 11,
          life: 0.64,
          maxLife: 0.64,
          baseScale: 1,
        });
      }
    };

    const meshMap = new Map();
    let currentRailInteriorTex = null;

    const rebuildWorkbench = (trayCols, trayCenterZ, leftMatSpec, rightMatSpec) => {
      railHolder.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material && obj.material !== woodMat && obj.material !== darkWoodMat && obj.material !== pegMat) {
          obj.material.dispose?.();
        }
      });
      while (railHolder.children.length > 0) railHolder.remove(railHolder.children[0]);
      if (currentRailInteriorTex) currentRailInteriorTex.dispose();

      currentRailInteriorTex = createHorizontalTrayInteriorTexture(trayCols);
      const { group: railGroup } = buildHorizontalWoodRailTray(
        trayCols,
        woodMat,
        darkWoodMat,
        pegMat,
        currentRailInteriorTex,
        shadowTex
      );
      railGroup.position.set(0, 0, trayCenterZ);
      railHolder.add(railGroup);

      // Rebuild Left ("GỐC TỪ") & Right ("GHÉP THÊM") wooden mats
      matsHolder.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material && obj.material !== darkWoodMat) obj.material.dispose?.();
      });
      while (matsHolder.children.length > 0) matsHolder.remove(matsHolder.children[0]);

      const leftMatMesh = buildWoodZoneMat(
        leftMatSpec.w,
        leftMatSpec.d,
        leftMatSurfaceTex,
        darkWoodMat,
        shadowTex
      );
      leftMatMesh.position.set(leftMatSpec.x, 0, leftMatSpec.z);
      matsHolder.add(leftMatMesh);

      const rightMatMesh = buildWoodZoneMat(
        rightMatSpec.w,
        rightMatSpec.d,
        rightMatSurfaceTex,
        darkWoodMat,
        shadowTex
      );
      rightMatMesh.position.set(rightMatSpec.x, 0, rightMatSpec.z);
      matsHolder.add(rightMatMesh);
    };

    const createBlockEntry = (piece) => {
      const st = stateRef.current;
      const blocks = piece.spec.blocks;
      const { bodyGeo, topGeo, fullW, fullD } = blockGeoCache.get(blocks) || blockGeoCache.get(2);
      const palette = pickBlockPalette(piece.tile.role, piece.paletteIndex, piece.isMerged);
      const isHinted = !piece.isMerged && st.hintSet.has(piece.tile.id);
      const isSelected = st.selectedUid === piece.uid;

      const initPt = piece.state === 'run' && piece.run ? piece.run.curve.getPoint(0) : null;
      const initX = initPt ? initPt.x : piece.x;
      const initZ = initPt ? initPt.z : piece.z;
      const initScale = piece.onBoard ? 1.0 : st.matScale;
      const initY = piece.onBoard ? RAIL_SURF : MAT_SURF;

      const group = new THREE.Group();
      group.position.set(initX, initY, initZ);
      group.scale.setScalar(initScale);
      group.rotation.y = piece.rotY || 0;

      const bodyMat = new THREE.MeshStandardMaterial({
        color: palette.side,
        map: grainMap,
        roughness: 0.45,
        metalness: 0.03,
      });
      const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      bodyMesh.userData.pieceUid = piece.uid;
      group.add(bodyMesh);

      const topTex = createHorizontalBlockTopTexture({
        blocks,
        label: piece.tile.label,
        palette,
        mood: piece.mood || 'idle',
        personality: piece.personality || 'cheerful',
        blink: false,
        isHinted,
        isSelected,
        seed: piece.paletteIndex + 1,
      });
      const topMat = new THREE.MeshStandardMaterial({
        map: topTex,
        roughness: 0.42,
        metalness: 0.02,
      });
      const topMesh = new THREE.Mesh(topGeo, topMat);
      topMesh.userData.pieceUid = piece.uid;
      group.add(topMesh);

      // Cute stubby arms & feet (tuck cleanly away when snapped flush into the horizontal oak rail!)
      const limbGroup = new THREE.Group();
      const limbMat = new THREE.MeshStandardMaterial({ color: palette.dark, roughness: 0.48 });

      const leftArmPivot = new THREE.Group();
      leftArmPivot.position.set(-fullW / 2 + 0.015, BLOCK_H * 0.48, 0.02);
      const leftArmMesh = new THREE.Mesh(sharedArmGeo, limbMat);
      leftArmMesh.position.set(-0.07, 0, 0);
      leftArmMesh.rotation.z = Math.PI / 2;
      leftArmMesh.castShadow = true;
      const leftHand = new THREE.Mesh(sharedHandGeo, limbMat);
      leftHand.position.set(-0.145, 0, 0);
      leftArmPivot.add(leftArmMesh, leftHand);
      limbGroup.add(leftArmPivot);

      const rightArmPivot = new THREE.Group();
      rightArmPivot.position.set(fullW / 2 - 0.015, BLOCK_H * 0.48, 0.02);
      const rightArmMesh = new THREE.Mesh(sharedArmGeo, limbMat);
      rightArmMesh.position.set(0.07, 0, 0);
      rightArmMesh.rotation.z = Math.PI / 2;
      rightArmMesh.castShadow = true;
      const rightHand = new THREE.Mesh(sharedHandGeo, limbMat);
      rightHand.position.set(0.145, 0, 0);
      rightArmPivot.add(rightArmMesh, rightHand);
      limbGroup.add(rightArmPivot);

      const footOffset = Math.min(fullW * 0.28, 0.48);
      const footZ = fullD / 2 + 0.02;
      const leftFoot = new THREE.Mesh(sharedFootGeo, limbMat);
      leftFoot.scale.set(1.05, 0.72, 1.25);
      leftFoot.position.set(-footOffset, 0.056, footZ);
      leftFoot.castShadow = true;
      limbGroup.add(leftFoot);

      const rightFoot = new THREE.Mesh(sharedFootGeo, limbMat);
      rightFoot.scale.set(1.05, 0.72, 1.25);
      rightFoot.position.set(footOffset, 0.056, footZ);
      rightFoot.castShadow = true;
      limbGroup.add(rightFoot);

      group.add(limbGroup);

      const baseShW = fullW * 1.18;
      const baseShD = fullD * 1.26;
      const { mesh: shadowMesh, mat: shadowMat } = createBlobShadow(
        shadowTex,
        baseShW * initScale,
        baseShD * initScale,
        0.34
      );
      shadowMesh.position.set(initX + 0.04, initY + 0.004, initZ + 0.06);
      blocksHolder.add(shadowMesh);

      blocksHolder.add(group);
      return {
        uid: piece.uid,
        group,
        limbGroup,
        bodyMesh,
        topMesh,
        bodyMat,
        topMat,
        topTex,
        limbMat,
        shadowMesh,
        shadowMat,
        baseShW,
        baseShD,
        leftArmPivot,
        rightArmPivot,
        leftFoot,
        rightFoot,
        footZ,
        hitMeshes: [bodyMesh, topMesh],
        curX: initX,
        curY: initY,
        curZ: initZ,
        curScale: initScale,
        curRotY: piece.rotY || 0,
        limbVis: piece.onBoard ? 0 : 1,
        lastMoodKey: `${blocks}:${piece.mood || 'idle'}:false:${isHinted}:${isSelected}`,
      };
    };

    const resizePieceBlockImpl = (uid, newBlocks) => {
      const entry = meshMap.get(uid);
      const st = stateRef.current;
      const piece = st.pieces.find((p) => p.uid === uid);
      if (!entry || !piece) return;
      const clamped = Math.max(1, Math.min(8, newBlocks));
      const bundle = blockGeoCache.get(clamped);
      if (!bundle) return;

      entry.bodyMesh.geometry = bundle.bodyGeo;
      entry.topMesh.geometry = bundle.topGeo;
      entry.baseShW = bundle.fullW * 1.18;
      entry.baseShD = bundle.fullD * 1.26;
      entry.leftArmPivot.position.x = -bundle.fullW / 2 + 0.015;
      entry.rightArmPivot.position.x = bundle.fullW / 2 - 0.015;
      const footOffset = Math.min(bundle.fullW * 0.28, 0.56);
      entry.leftFoot.position.x = -footOffset;
      entry.rightFoot.position.x = footOffset;
      // Force top texture regeneration at the new block count!
      entry.lastMoodKey = '';
      refreshPieceTextureImpl(uid, false);
    };

    const disposeEntry = (entry) => {
      blocksHolder.remove(entry.group);
      blocksHolder.remove(entry.shadowMesh);
      entry.shadowMesh.geometry.dispose();
      entry.topTex?.dispose();
      entry.topMat?.dispose();
      entry.bodyMat?.dispose();
      entry.limbMat?.dispose();
      entry.shadowMat?.dispose();
    };

    const refreshPieceTextureImpl = (uid, isBlinking = false) => {
      const entry = meshMap.get(uid);
      const st = stateRef.current;
      const piece = st.pieces.find((p) => p.uid === uid);
      if (!entry || !piece) return;

      const isHinted = !piece.isMerged && st.hintSet.has(piece.tile.id);
      const isSelected = st.selectedUid === piece.uid;
      const effectiveMood =
        st.draggingUid === piece.uid
          ? 'drag'
          : st.magnetRootUid === piece.uid
            ? 'magnet'
            : piece.mood || 'idle';
      const blinkState = Boolean(isBlinking && effectiveMood === 'idle');
      const nextKey = `${piece.spec.blocks}:${effectiveMood}:${blinkState}:${isHinted}:${isSelected}`;
      if (entry.lastMoodKey === nextKey) return;
      entry.lastMoodKey = nextKey;

      const palette = pickBlockPalette(piece.tile.role, piece.paletteIndex, piece.isMerged);
      const nextTex = createHorizontalBlockTopTexture({
        blocks: piece.spec.blocks,
        label: piece.tile.label,
        palette,
        mood: effectiveMood,
        personality: piece.personality || 'cheerful',
        blink: blinkState,
        isHinted,
        isSelected,
        seed: piece.paletteIndex + 1,
      });
      entry.topMat.map = nextTex;
      entry.topMat.needsUpdate = true;
      entry.topTex?.dispose();
      entry.topTex = nextTex;
    };

    const refreshAllTexturesImpl = () => {
      for (const uid of meshMap.keys()) {
        refreshPieceTextureImpl(uid, false);
      }
    };

    const syncMeshesImpl = () => {
      const st = stateRef.current;
      const activeUids = new Set(st.pieces.map((p) => p.uid));
      for (const [uid, entry] of meshMap.entries()) {
        if (!activeUids.has(uid)) {
          disposeEntry(entry);
          meshMap.delete(uid);
        }
      }
      for (const piece of st.pieces) {
        if (!meshMap.has(piece.uid)) {
          meshMap.set(piece.uid, createBlockEntry(piece));
        } else {
          refreshPieceTextureImpl(piece.uid, false);
        }
      }
    };

    /**
     * Dual-bound screen-projected camera framing:
     * Projects BOTH the top rim of the horizontal oak rail (>= clueBottomY + margin) AND the bottom
     * edge of the wooden mats (<= h - 76px on mobile to clear the floating Khay button), dynamically
     * tuning `dist` and `lookZ` so the entire workbench fits cleanly & boldly on every phone & desktop!
     */
    const updateCameraLayout = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      const aspect = w / h;
      const isMobile = w < 640;
      const hasRightTray = w >= 768;

      setIsMobileViewport((prev) => (prev === isMobile ? prev : isMobile));

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
      renderer.setSize(w, h);
      camera.aspect = aspect;

      const st = stateRef.current;
      const measuredClueY = clueBottomYRef.current || (isMobile ? 210 : 155);
      const minRailTopPx = measuredClueY + (isMobile ? 26 : 50);
      const maxBottomPx = h - (isMobile ? 76 : 24);

      const lookX = hasRightTray ? 1.05 : 0;

      const neededSpanW = Math.max(st.totalMatsW + (isMobile ? 0.55 : 1.1), st.trayCols * CELL_W + (isMobile ? 0.75 : 1.4));
      camera.fov = isMobile ? 35 : 30;
      const vFovRad = (camera.fov * Math.PI) / 180;
      const hFovHalfTan = Math.tan(vFovRad / 2) * aspect * (hasRightTray ? 0.78 : 0.94);
      const distByWidth = neededSpanW / 2 / Math.max(0.2, hFovHalfTan);
      let dist = Math.max(isMobile ? 12.6 : 15.0, Math.min(25, distByWidth));
      const elev = ((isMobile ? 55 : 50) * Math.PI) / 180;

      let lookZ = (st.trayCenterZ + st.matsBottomZ) * 0.48 - 0.45;
      const railTopProbe = new THREE.Vector3(0, RAIL_SURF + 0.2, st.trayCenterZ - CELL_D / 2 - 0.3);
      const bottomProbe = new THREE.Vector3(0, MAT_SURF, st.matsBottomZ + 0.12);

      for (let iter = 0; iter < 7; iter++) {
        camera.position.set(lookX, Math.sin(elev) * dist, lookZ + Math.cos(elev) * dist);
        camera.lookAt(lookX, 0.08, lookZ);
        camera.updateMatrixWorld();
        camera.updateProjectionMatrix();

        const topPx = (1 - railTopProbe.clone().project(camera).y) * 0.5 * h;
        const botPx = (1 - bottomProbe.clone().project(camera).y) * 0.5 * h;

        const topTooHigh = topPx < minRailTopPx - 2;
        const botTooLow = botPx > maxBottomPx + 2;
        if (!topTooHigh && !botTooLow) break;

        if (topTooHigh && botTooLow) {
          // Both ends tight -> pull camera back slightly so vertical span fits comfortably!
          dist = Math.min(26, dist * 1.08);
        } else if (topTooHigh) {
          const deficitPx = minRailTopPx - topPx;
          const worldShift = (deficitPx / h) * dist * Math.tan(vFovRad / 2) * 2.05;
          lookZ -= worldShift;
        } else if (botTooLow) {
          const overflowPx = botPx - maxBottomPx;
          // If there's room at the top, shift slightly up; otherwise pull camera back
          const topSparePx = Math.max(0, topPx - minRailTopPx);
          if (topSparePx > 8) {
            const shiftPx = Math.min(overflowPx, topSparePx * 0.85);
            lookZ += (shiftPx / h) * dist * Math.tan(vFovRad / 2) * 2.05;
          } else {
            dist = Math.min(26, dist * 1.07);
          }
        }
      }
    };

    // Raycaster drag-and-drop (rail snapping + direct modifier toss onto any Root!)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -LIFT_Y);
    const dragIntersect = new THREE.Vector3();

    const dragMeta = {
      uid: null,
      startClientX: 0,
      startClientY: 0,
      offsetX: 0,
      offsetZ: 0,
      isTouch: false,
      moved: false,
    };

    const setPointerFromEvent = (e) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    // Forgiving screen-space proximity pick for small 1-block affixes on touchscreens
    const pickPieceAtClient = (clientX, clientY, isTouch) => {
      const hitTargets = [];
      for (const entry of meshMap.values()) hitTargets.push(...entry.hitMeshes);
      const hits = raycaster.intersectObjects(hitTargets, false);
      if (hits.length > 0) {
        return hits[0].object.userData.pieceUid;
      }
      if (!isTouch) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      let bestUid = null;
      let bestDistPx = 44; // 44px Apple HIG thumb hit slop!
      const tmp = new THREE.Vector3();
      for (const [uid, entry] of meshMap.entries()) {
        tmp.set(entry.curX, entry.curY + BLOCK_H * 0.5, entry.curZ).project(camera);
        const sx = rect.left + (tmp.x + 1) * 0.5 * rect.width;
        const sy = rect.top + (1 - tmp.y) * 0.5 * rect.height;
        const d = Math.hypot(sx - clientX, sy - clientY);
        if (d < bestDistPx) {
          bestDistPx = d;
          bestUid = uid;
        }
      }
      return bestUid;
    };

    const isOverHorizontalRail = (wx, wz) => {
      const halfW = (stateRef.current.trayCols * CELL_W) / 2 + 0.65;
      const halfD = CELL_D / 2 + 0.68;
      return Math.abs(wx) <= halfW && Math.abs(wz - stateRef.current.trayCenterZ) <= halfD;
    };

    const findNearestRootTarget = (draggedPiece, wx, wz) => {
      let best = null;
      let bestD = Infinity;
      for (const c of stateRef.current.pieces) {
        if (c.uid === draggedPiece.uid || !c.isRootSlot) continue;
        const d = Math.hypot((wx - c.x) * 0.72, wz - c.z);
        if (d < 1.05 && d < bestD) {
          bestD = d;
          best = c;
        }
      }
      return best;
    };

    const updateRailGuide = (piece, show, dropWorldX = null) => {
      if (!show || !piece || piece.spec.tossDirectlyOnRoot) {
        guideMesh.visible = false;
        stateRef.current.hoverRailPieceUid = null;
        return;
      }
      const st = stateRef.current;
      const plan = planRailPlacement(piece, dropWorldX, st.pieces, st.trayCols, st.trayCenterZ);
      const { guideGeo } = blockGeoCache.get(piece.spec.blocks) || blockGeoCache.get(2);
      if (guideMesh.geometry !== guideGeo) guideMesh.geometry = guideGeo;
      const snapPos = getRailSlotWorldPos(plan.col, piece.spec.blocks, st.trayCols, st.trayCenterZ);
      guideMesh.position.set(snapPos.x, RAIL_SURF + 0.008, snapPos.z);
      if (plan.valid) {
        const palette = pickBlockPalette(piece.tile.role, piece.paletteIndex, piece.isMerged);
        guideMat.color.set(palette.top);
      } else {
        // Warm coral-red preview warns that prefix belongs before root / suffix belongs after root!
        guideMat.color.set('#EF4444');
      }
      guideMesh.visible = true;
      st.hoverRailPieceUid = piece.uid;
    };

    const onPointerDown = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      if (stateRef.current.resolvingPair) return;
      const isTouch = e.pointerType === 'touch';
      setPointerFromEvent(e);
      raycaster.setFromCamera(pointerNdc, camera);

      const uid = pickPieceAtClient(e.clientX, e.clientY, isTouch);
      if (!uid) {
        if (stateRef.current.selectedUid) {
          const prevSel = stateRef.current.selectedUid;
          stateRef.current.selectedUid = null;
          refreshPieceTextureImpl(prevSel, false);
        }
        return;
      }

      if (isTouch) e.preventDefault();
      const piece = stateRef.current.pieces.find((p) => p.uid === uid);
      if (!piece) return;

      if (piece.state === 'run' || piece.state === 'pant') {
        const entry = meshMap.get(uid);
        piece.state = 'rack';
        piece.mood = 'idle';
        if (entry) {
          piece.x = entry.curX;
          piece.z = entry.curZ;
        }
      }

      raycaster.ray.intersectPlane(dragPlane, dragIntersect);
      dragMeta.uid = uid;
      dragMeta.startClientX = e.clientX;
      dragMeta.startClientY = e.clientY;
      dragMeta.isTouch = isTouch;
      dragMeta.offsetX = piece.x - dragIntersect.x;
      dragMeta.offsetZ = piece.z - dragIntersect.z;
      dragMeta.moved = false;

      try {
        renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    };

    const onPointerMove = (e) => {
      if (!dragMeta.uid) return;
      const dxPx = e.clientX - dragMeta.startClientX;
      const dyPx = e.clientY - dragMeta.startClientY;
      const st = stateRef.current;

      if (!dragMeta.moved && Math.hypot(dxPx, dyPx) > 7) {
        dragMeta.moved = true;
        const prevSel = st.selectedUid;
        st.selectedUid = null;
        st.draggingUid = dragMeta.uid;
        const p = st.pieces.find((x) => x.uid === dragMeta.uid);
        if (p && p.onBoard) {
          p.onBoard = false;
          p.railCol = -1;
          p.state = 'rack';
        }
        if (prevSel) refreshPieceTextureImpl(prevSel, false);
        refreshPieceTextureImpl(dragMeta.uid, false);
        playTileSfx('tap');
      }

      if (dragMeta.moved) {
        setPointerFromEvent(e);
        raycaster.setFromCamera(pointerNdc, camera);
        if (raycaster.ray.intersectPlane(dragPlane, dragIntersect)) {
          const piece = st.pieces.find((p) => p.uid === dragMeta.uid);
          if (piece) {
            // Lift block slightly ahead of the user's thumb on touchscreens so text & face are never covered!
            const thumbLiftZ = dragMeta.isTouch ? -0.58 : 0;
            piece.x = Math.max(-6.8, Math.min(6.8, dragIntersect.x + dragMeta.offsetX));
            piece.z = Math.max(-3.2, Math.min(6.2, dragIntersect.z + dragMeta.offsetZ + thumbLiftZ));

            if (piece.spec.tossDirectlyOnRoot) {
              // Verb/Comparison modifier -> highlight target Root block directly!
              updateRailGuide(null, false);
              const rootHit = findNearestRootTarget(piece, piece.x, piece.z);
              const nextMag = rootHit ? rootHit.uid : null;
              if (nextMag !== st.magnetRootUid) {
                const prevMag = st.magnetRootUid;
                st.magnetRootUid = nextMag;
                if (prevMag) refreshPieceTextureImpl(prevMag, false);
                if (nextMag) refreshPieceTextureImpl(nextMag, false);
              }
            } else {
              // Prefix / Root / Suffix -> show glowing slot guide inside the Horizontal Oak Rail!
              if (st.magnetRootUid) {
                const prevMag = st.magnetRootUid;
                st.magnetRootUid = null;
                refreshPieceTextureImpl(prevMag, false);
              }
              updateRailGuide(piece, isOverHorizontalRail(piece.x, piece.z), piece.x);
            }
          }
        }
      }
    };

    const onPointerUp = (e) => {
      if (!dragMeta.uid) return;
      const activeUid = dragMeta.uid;
      const wasMoved = dragMeta.moved;
      dragMeta.uid = null;
      dragMeta.moved = false;

      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }

      const st = stateRef.current;
      const piece = st.pieces.find((p) => p.uid === activeUid);
      updateRailGuide(null, false);
      const prevMag = st.magnetRootUid;
      st.magnetRootUid = null;
      if (prevMag) refreshPieceTextureImpl(prevMag, false);

      if (wasMoved) {
        st.draggingUid = null;
        if (!piece) return;

        // 1. Verb/Comparison modifier tossed DIRECTLY onto any Root block (no empty slot needed!)
        if (piece.spec.tossDirectlyOnRoot) {
          const rootHit = findNearestRootTarget(piece, piece.x, piece.z);
          if (rootHit) {
            playTileSfx('tap');
            resolvePair(rootHit, piece, { directToss: true });
            return;
          }
          if (isOverHorizontalRail(piece.x, piece.z)) {
            placePieceOnRail(piece);
            return;
          }
        } else {
          // 2. Prefix / Root / Suffix dropped into the Horizontal Oak Rail -> snaps freely with order check!
          if (isOverHorizontalRail(piece.x, piece.z)) {
            placePieceOnRail(piece, piece.x);
            return;
          }

          // 3. Also allow dragging an affix directly onto a Root sitting on the Left Wooden Mat!
          if (!piece.isRootSlot) {
            const directRoot = findNearestRootTarget(piece, piece.x, piece.z);
            if (directRoot) {
              for (const other of st.pieces) {
                if (other.onBoard && other.uid !== directRoot.uid && other.uid !== piece.uid) {
                  other.onBoard = false;
                  other.railCol = -1;
                  other.state = 'rack';
                  other.x = other.homeX;
                  other.z = other.homeZ;
                  other.mood = 'idle';
                }
              }
              const rootCol = piece.spec.slotKind === 'prefix' ? piece.spec.blocks : 0;
              const actionCol = piece.spec.slotKind === 'prefix' ? 0 : rootCol + directRoot.spec.blocks;
              const rPos = getRailSlotWorldPos(rootCol, directRoot.spec.blocks, st.trayCols, st.trayCenterZ);
              directRoot.onBoard = true;
              directRoot.railCol = rootCol;
              directRoot.state = 'board';
              directRoot.x = rPos.x;
              directRoot.z = rPos.z;
              playTileSfx('tap');
              resolvePair(directRoot, piece, {
                directToss: false,
                actionCol,
                partnerCol: rootCol,
              });
              return;
            }
          }
        }

        // Return cleanly to its Left / Right wooden mat spot
        piece.onBoard = false;
        piece.state = 'rack';
        piece.x = piece.homeX;
        piece.z = piece.homeZ;
        piece.mood = 'idle';
        refreshPieceTextureImpl(piece.uid, false);
        return;
      }

      // Tap interaction: tap Root/Prefix/Suffix -> snaps into rail; tap Modifier -> applies to Root in rail!
      if (!piece) return;
      if (piece.onBoard) {
        playTileSfx('tap');
        piece.onBoard = false;
        piece.railCol = -1;
        piece.state = 'rack';
        piece.x = piece.homeX;
        piece.z = piece.homeZ;
        piece.mood = 'idle';
        refreshPieceTextureImpl(piece.uid, false);
      } else {
        placePieceOnRail(piece, null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('resize', updateCameraLayout);

    updateCameraLayout();

    threeRef.current = {
      rebuildWorkbench,
      syncMeshes: syncMeshesImpl,
      resizePieceBlock: resizePieceBlockImpl,
      refreshPieceTexture: refreshPieceTextureImpl,
      refreshAllTextures: refreshAllTexturesImpl,
      spawnBurst: spawnBurstImpl,
      updateCameraLayout,
    };
    setSceneNonce((n) => n + 1);

    let rafId = 0;
    let lastTime = performance.now();

    const animate = (now) => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden) {
        lastTime = now;
        return;
      }
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const t = now * 0.001;
      const st = stateRef.current;
      st.modeClock += dt;

      if (guideMesh.visible) {
        guideMat.opacity = 0.30 + Math.sin(t * 7.5) * 0.11;
      }

      let showTossRing = false;

      for (let i = 0; i < st.pieces.length; i++) {
        const p = st.pieces[i];
        const entry = meshMap.get(p.uid);
        if (!entry) continue;

        const phase = i * 1.31;

        // ── 1. TWO-SIDED SLOW NATURAL JOGGING ENTRANCE (Left = Roots, Right = Affixes) ──
        if (p.state === 'run' && p.run) {
          const R = p.run;
          if (st.modeClock < R.delay) {
            const pt0 = R.curve.getPoint(0);
            entry.curX = pt0.x;
            entry.curY = 0.008;
            entry.curZ = pt0.z;
            entry.group.position.set(entry.curX, entry.curY, entry.curZ);
            entry.shadowMesh.position.set(entry.curX + 0.04, 0.01, entry.curZ + 0.06);
            continue;
          }

          if (R.skid < 0) {
            R.dist += R.v * dt;
            if (R.dist >= R.L - 1.1) {
              R.skid = 0;
              R.skidFrom = R.dist;
              for (let d = 0; d < 4; d++) {
                spawnDust(
                  entry.curX + (Math.random() - 0.5) * 0.4,
                  MAT_SURF + 0.04,
                  entry.curZ + 0.2,
                  (Math.random() - 0.5) * 0.6,
                  0.32 + Math.random() * 0.4,
                  (Math.random() - 0.5) * 0.4,
                  0.85
                );
              }
            }
          } else {
            R.skid += dt;
            const k = 1 - Math.pow(1 - Math.min(1, R.skid / 0.46), 3);
            R.dist = R.skidFrom + (R.L - R.skidFrom) * k;
            if (R.skid >= 0.46) {
              p.state = 'pant';
              p.pantT = 0;
              p.mood = 'pant';
              p.x = p.homeX;
              p.z = p.homeZ;
              refreshPieceTextureImpl(p.uid, false);
              continue;
            }
          }

          const u = Math.min(1, R.dist / Math.max(0.01, R.L));
          const pt = R.curve.getPointAt(u);
          const tg = R.curve.getTangentAt(Math.min(0.999, u + 0.001));
          const sideX = tg.z;
          const sideZ = -tg.x;
          const isSkidding = R.skid >= 0;
          const weave = !isSkidding ? Math.sin(t * 4.2 + R.seed * 3) * 0.13 * (1 - u * 0.8) : 0;

          const rx = pt.x + sideX * weave;
          const rz = pt.z + sideZ * weave;
          const groundY = u > 0.72 ? MAT_SURF : 0.008;

          R.phase += dt * TAU * (isSkidding ? 0.4 : 2.3 + R.v * 0.14);
          const stride = Math.sin(R.phase);
          const hopY = isSkidding ? 0 : Math.abs(stride) * 0.075;

          const skidBlend = isSkidding ? Math.min(1, R.skid / 0.46) : 0;
          const travelAngle = Math.atan2(tg.x, tg.z) * 0.35; // Gentle lean-in angle so text stays readable while jogging!
          const wantHeading = travelAngle * (1 - skidBlend) + (p.rotY || 0) * skidBlend;
          entry.curRotY = lerpAngle(entry.curRotY, wantHeading, Math.min(1, dt * 8));

          entry.curX = rx;
          entry.curY = groundY + hopY;
          entry.curZ = rz;
          entry.curScale = st.matScale;
          entry.group.position.set(rx, entry.curY, rz);
          entry.group.scale.setScalar(st.matScale);
          entry.group.rotation.set(isSkidding ? 0.10 : -0.06, entry.curRotY, isSkidding ? 0 : stride * 0.10);

          entry.leftArmPivot.rotation.z = isSkidding ? 0.35 : stride * 0.55;
          entry.rightArmPivot.rotation.z = isSkidding ? -0.35 : -stride * 0.55;
          entry.leftFoot.position.z = entry.footZ + (isSkidding ? 0.05 : stride * 0.14);
          entry.rightFoot.position.z = entry.footZ - (isSkidding ? -0.05 : stride * 0.14);
          entry.leftFoot.position.y = 0.056 + (isSkidding ? 0 : Math.max(0, stride) * 0.075);
          entry.rightFoot.position.y = 0.056 + (isSkidding ? 0 : Math.max(0, -stride) * 0.075);

          if (!isSkidding) {
            R.dustT -= dt;
            if (R.dustT <= 0) {
              R.dustT = 0.11 + Math.random() * 0.06;
              spawnDust(
                rx - tg.x * 0.35,
                groundY + 0.05,
                rz - tg.z * 0.35,
                -tg.x * 0.35,
                0.28 + Math.random() * 0.3,
                -tg.z * 0.35,
                0.68
              );
            }
          }

          entry.shadowMesh.position.set(rx + 0.04, groundY + 0.004, rz + 0.06);
          entry.shadowMesh.scale.set(
            entry.baseShW * st.matScale * (1 + hopY * 0.35),
            entry.baseShD * st.matScale * (1 + hopY * 0.35),
            1
          );
          entry.shadowMat.opacity = Math.max(0.14, 0.34 - hopY * 0.35);
          continue;
        }

        if (p.state === 'pant') {
          p.pantT += dt;
          if (p.pantT >= 0.65) {
            p.state = 'rack';
            p.mood = 'idle';
            refreshPieceTextureImpl(p.uid, false);
          }
        }

        // ── 2. NORMAL INTERACTIVE PLAY ──
        const isDragging = st.draggingUid === p.uid;
        const isOverRail = isDragging && st.hoverRailPieceUid === p.uid;
        const isMagnetRoot = st.magnetRootUid === p.uid;
        const isShaking = p.shakeUntil > now;
        const isPopping = p.popUntil > now;

        if (!isDragging && p.state === 'rack' && p.mood === 'idle') {
          if (p.nextBlinkAt && now >= p.nextBlinkAt) {
            p.blinkUntil = now + 135;
            p.nextBlinkAt = now + 3200 + seededRand(i * 59 + Math.floor(now * 0.01)) * 4200;
            refreshPieceTextureImpl(p.uid, true);
          } else if (p.blinkUntil > 0 && now >= p.blinkUntil) {
            p.blinkUntil = 0;
            refreshPieceTextureImpl(p.uid, false);
          }
        }

        const targetScale = p.onBoard || isOverRail ? 1.0 : isDragging ? Math.max(0.84, st.matScale + 0.08) : st.matScale;
        const baseSurfY = p.onBoard ? RAIL_SURF : MAT_SURF;
        const targetY = isDragging ? LIFT_Y : isMagnetRoot ? baseSurfY + 0.14 : baseSurfY;
        const lerpSpeed = isDragging ? 22 : 14;
        const alpha = 1 - Math.exp(-lerpSpeed * dt);

        const prevX = entry.curX;
        const prevZ = entry.curZ;
        entry.curX += (p.x - entry.curX) * alpha;
        entry.curY += (targetY - entry.curY) * alpha;
        entry.curZ += (p.z - entry.curZ) * alpha;
        entry.curScale += (targetScale - entry.curScale) * Math.min(1, dt * 14);

        const targetRotY = p.onBoard || isDragging ? 0 : p.rotY || 0;
        entry.curRotY = lerpAngle(entry.curRotY, targetRotY, alpha);

        const shakeX = isShaking ? Math.sin(t * 54) * 0.10 : 0;
        entry.group.position.set(entry.curX + shakeX, entry.curY, entry.curZ);
        entry.group.rotation.y = entry.curRotY;

        const vx = (entry.curX - prevX) / Math.max(0.008, dt);
        const vz = (entry.curZ - prevZ) / Math.max(0.008, dt);
        const tiltZ = isDragging ? Math.max(-0.18, Math.min(0.18, -vx * 0.025)) : 0;
        const tiltX = isDragging ? Math.max(-0.15, Math.min(0.15, vz * 0.02)) : 0;
        entry.group.rotation.z += (tiltZ - entry.group.rotation.z) * Math.min(1, dt * 16);
        entry.group.rotation.x += (tiltX - entry.group.rotation.x) * Math.min(1, dt * 16);

        const pantBob = p.state === 'pant' ? Math.sin(p.pantT * 18) * 0.045 : 0;
        const popBoost = isPopping ? 1 + Math.sin(((p.popUntil - now) / 280) * Math.PI) * 0.08 : 1;
        entry.group.scale.set(
          entry.curScale * popBoost,
          entry.curScale * (1 + pantBob) * popBoost,
          entry.curScale * popBoost
        );

        // Tuck little limbs smoothly away when snapped flush inside the horizontal oak rail
        const wantLimb = p.onBoard || isOverRail ? 0 : 1;
        entry.limbVis += (wantLimb - entry.limbVis) * Math.min(1, dt * 14);
        entry.limbGroup.scale.setScalar(Math.max(0.001, entry.limbVis));
        entry.limbGroup.visible = entry.limbVis > 0.03;

        if (entry.limbGroup.visible) {
          const waveFreq = isDragging ? 15 : 2.8;
          const waveAmp = isDragging ? 0.5 : 0.16;
          entry.leftArmPivot.rotation.z = Math.sin(t * waveFreq + phase) * waveAmp;
          entry.rightArmPivot.rotation.z = -Math.sin(t * waveFreq + phase + 0.7) * waveAmp;
          const kick = isDragging ? Math.sin(t * 17 + phase) * 0.065 : Math.sin(t * 2.4 + phase) * 0.01;
          entry.leftFoot.position.z = entry.footZ;
          entry.rightFoot.position.z = entry.footZ;
          entry.leftFoot.position.y = 0.056 + kick;
          entry.rightFoot.position.y = 0.056 - kick;
        }

        const liftHeight = Math.max(0, entry.curY - baseSurfY);
        entry.shadowMesh.visible = !p.onBoard;
        if (entry.shadowMesh.visible) {
          entry.shadowMesh.position.set(entry.curX + shakeX + 0.04, MAT_SURF + 0.004, entry.curZ + 0.06);
          entry.shadowMesh.scale.set(
            entry.baseShW * entry.curScale * (1 + liftHeight * 0.25),
            entry.baseShD * entry.curScale * (1 + liftHeight * 0.25),
            1
          );
          entry.shadowMat.opacity = Math.max(0.14, 0.34 - liftHeight * 0.26);
        }

        if (isMagnetRoot) {
          showTossRing = true;
          tossRing.position.set(entry.curX, baseSurfY + 0.02, entry.curZ);
          tossRing.scale.set(1.45 * entry.curScale, 0.85 * entry.curScale, 1);
        }
      }

      tossRing.visible = showTossRing;

      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          scene.remove(pt.mesh);
          pt.mat.dispose();
          particles.splice(i, 1);
          continue;
        }
        const ratio = pt.life / pt.maxLife;
        if (pt.kind === 'dust') {
          pt.vy *= 0.94;
          pt.mesh.position.x += pt.vx * dt;
          pt.mesh.position.y += pt.vy * dt;
          pt.mesh.position.z += pt.vz * dt;
          pt.mesh.scale.setScalar((0.55 + (1 - ratio) * 0.95) * pt.baseScale);
          pt.mat.opacity = 0.62 * ratio;
        } else {
          pt.vy -= 11 * dt;
          pt.mesh.position.x += pt.vx * dt;
          pt.mesh.position.y += pt.vy * dt;
          pt.mesh.position.z += pt.vz * dt;
          pt.mesh.rotation.x += pt.vr * dt;
          pt.mesh.rotation.y += pt.vr * dt;
          pt.mesh.scale.setScalar(Math.max(0.01, ratio));
        }
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('resize', updateCameraLayout);

      for (const entry of meshMap.values()) disposeEntry(entry);
      meshMap.clear();
      for (const pt of particles) {
        scene.remove(pt.mesh);
        pt.mat.dispose();
      }
      for (const { bodyGeo, topGeo, guideGeo } of blockGeoCache.values()) {
        bodyGeo.dispose();
        topGeo.dispose();
        guideGeo.dispose();
      }
      blockGeoCache.clear();
      sharedArmGeo.dispose();
      sharedHandGeo.dispose();
      sharedFootGeo.dispose();
      tossRingGeo.dispose();
      tossRingMat.dispose();
      burstGeo.dispose();
      dustGeo.dispose();
      floorTex.dispose();
      woodTex.dispose();
      darkWoodTex.dispose();
      grainMap.dispose();
      shadowTex.dispose();
      leftMatSurfaceTex.dispose();
      rightMatSurfaceTex.dispose();
      if (currentRailInteriorTex) currentRailInteriorTex.dispose();
      woodMat.dispose();
      darkWoodMat.dispose();
      pegMat.dispose();
      guideMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      threeRef.current = null;
    };
  }, [placePieceOnRail, resolvePair]);

  // Re-initialize horizontal oak rail + Left/Right wooden mats + two-sided jogging entrance
  useEffect(() => {
    if (sceneNonce === 0 || !threeRef.current) return;
    if (resolveTimerRef.current) {
      clearTimeout(resolveTimerRef.current);
      resolveTimerRef.current = null;
    }
    const layout = computeWorkbenchLayout(
      rootTiles,
      modifierTiles,
      isMobileViewport,
      scatterSeed,
      lessonMaxRailCols
    );

    const st = stateRef.current;
    st.pieces = layout.pieces;
    st.trayCols = layout.trayCols;
    st.trayCenterZ = layout.trayCenterZ;
    st.leftMat = layout.leftMat;
    st.rightMat = layout.rightMat;
    st.totalMatsW = layout.totalMatsW;
    st.matsBottomZ = layout.matsBottomZ;
    st.matScale = layout.matScale;
    st.isMobileLayout = layout.isMobileLayout;
    st.selectedUid = null;
    st.draggingUid = null;
    st.hoverRailPieceUid = null;
    st.magnetRootUid = null;
    st.modeClock = 0;
    st.resolvingPair = false;

    threeRef.current.rebuildWorkbench(
      layout.trayCols,
      layout.trayCenterZ,
      layout.leftMat,
      layout.rightMat
    );
    threeRef.current.syncMeshes();
    threeRef.current.updateCameraLayout();
    callbacksRef.current.onActiveTileIdsChange?.(st.pieces.map((p) => p.tile.id));
  }, [sceneNonce, boardKey, scatterSeed, lessonMaxRailCols, isMobileViewport]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (sceneNonce > 0 && threeRef.current) {
      threeRef.current.updateCameraLayout();
    }
  }, [sceneNonce, clueBottomY]);

  return (
    <div
      ref={mountRef}
      data-testid="wc-tabletop"
      data-renderer="three-toy-wood"
      className="fixed inset-0 w-screen h-[100dvh] overflow-hidden select-none bg-[#DBF0EB]"
    />
  );
}

export default ToyWoodBoard3D;
