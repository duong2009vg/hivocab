// src/components/arena3d/art/toonPipeline.js
// Core anime cel-shading & dual-ink line-art pipeline:
// - Crisp 2-band and 3-band MeshToonMaterial ramps
// - Architectural interior crease ink via EdgesGeometry + LineSegments (the secret behind clean anime 3D illustration!)
// - Subtle non-bloated BackSide silhouette hulls
import * as THREE from 'three';
import { getOutlineMaterial, getToonGradientMap } from '../toonMaterials.js';
import { getActiveGraphicsTier, getTierRenderBudget } from './deviceProfile.js';

const creaseMatCache = new Map();
const celMatCache = new Map();
const canvasTexCache = new Map();
const MAX_CANVAS_TEX_CACHE = 48;
let cachedGradient2 = null;

function getCurrentBudget() {
  return getTierRenderBudget(getActiveGraphicsTier());
}

export function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function makeCanvasTex(w, h, drawFn, { repeatX = 1, repeatY = 1, cacheKey = '' } = {}) {
  const budget = getCurrentBudget();
  const scaledW = Math.max(32, Math.round((w * budget.texScale) / 16) * 16);
  const scaledH = Math.max(32, Math.round((h * budget.texScale) / 16) * 16);

  if (cacheKey) {
    const fullKey = `${cacheKey}|${scaledW}x${scaledH}|${repeatX}x${repeatY}`;
    const existing = canvasTexCache.get(fullKey);
    if (existing) return existing;

    const canvas = document.createElement('canvas');
    canvas.width = scaledW;
    canvas.height = scaledH;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.save();
      ctx.scale(scaledW / w, scaledH / h);
      drawFn(ctx, w, h);
      ctx.restore();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    if (repeatX !== 1 || repeatY !== 1) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    }
    tex.userData.shared = true;
    tex.needsUpdate = true;
    if (canvasTexCache.size >= MAX_CANVAS_TEX_CACHE) {
      const oldestKey = canvasTexCache.keys().next().value;
      if (oldestKey) canvasTexCache.delete(oldestKey);
    }
    canvasTexCache.set(fullKey, tex);
    return tex;
  }

  const canvas = document.createElement('canvas');
  canvas.width = scaledW;
  canvas.height = scaledH;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.save();
    ctx.scale(scaledW / w, scaledH / h);
    drawFn(ctx, w, h);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function getCelGradient2() {
  if (!cachedGradient2) {
    // Crisp 2-tone anime shadow/lit split
    const data = new Uint8Array([136, 136, 136, 255, 255, 255, 255, 255]);
    const tex = new THREE.DataTexture(data, 2, 1, THREE.RGBAFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    cachedGradient2 = tex;
  }
  return cachedGradient2;
}

export function createCelMaterial(color, opts = {}) {
  const {
    bands = 3,
    map = null,
    emissive = 0x000000,
    emissiveIntensity = 0,
    transparent = false,
    opacity = 1,
    side = THREE.FrontSide,
    depthWrite = !transparent,
    alphaTest = 0,
  } = opts;

  // Share immutable MeshToonMaterials across props to cut GPU shader/state switches
  const canShare = !map;
  if (canShare) {
    const cacheKey = `${color}|${bands}|${emissive}|${emissiveIntensity}|${transparent ? 1 : 0}|${opacity}|${side}|${depthWrite ? 1 : 0}|${alphaTest}`;
    const existing = celMatCache.get(cacheKey);
    if (existing) return existing;
    const mat = new THREE.MeshToonMaterial({
      color: new THREE.Color(color),
      gradientMap: bands === 2 ? getCelGradient2() : getToonGradientMap(3),
      map: null,
      emissive: new THREE.Color(emissive),
      emissiveIntensity,
      transparent,
      opacity,
      side,
      depthWrite,
      alphaTest,
    });
    mat.userData.shared = true;
    celMatCache.set(cacheKey, mat);
    return mat;
  }

  return new THREE.MeshToonMaterial({
    color: new THREE.Color(color),
    gradientMap: bands === 2 ? getCelGradient2() : getToonGradientMap(3),
    map,
    emissive: new THREE.Color(emissive),
    emissiveIntensity,
    transparent,
    opacity,
    side,
    depthWrite,
    alphaTest,
  });
}

export function getCreaseLineMaterial(colorHex = 0x1e221b, opacity = 0.72) {
  const key = `${colorHex}_${opacity.toFixed(2)}`;
  const existing = creaseMatCache.get(key);
  if (existing) return existing;
  const mat = new THREE.LineBasicMaterial({
    color: new THREE.Color(colorHex),
    transparent: opacity < 1,
    opacity,
  });
  mat.userData.shared = true;
  creaseMatCache.set(key, mat);
  return mat;
}

// Adds a cel-shaded mesh with crisp architectural crease lines (EdgesGeometry) + optional subtle silhouette hull
export function addInkedMesh(parent, geometry, color, opts = {}) {
  const {
    position = [0, 0, 0],
    rotation = [0, 0, 0],
    scale = [1, 1, 1],
    outline = 0.022,
    outlineColor = 0x1b1f1a,
    creases = true,
    creaseAngle = 28,
    creaseColor = 0x22261e,
    creaseOpacity = 0.78,
    castShadow = true,
    receiveShadow = true,
    bands = 3,
    map = null,
    emissive = 0x000000,
    emissiveIntensity = 0,
    transparent = false,
    opacity = 1,
    side = THREE.FrontSide,
    name = '',
  } = opts;

  const mat = createCelMaterial(color, {
    bands,
    map,
    emissive,
    emissiveIntensity,
    transparent,
    opacity,
    side,
  });

  const budget = getCurrentBudget();
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(position[0], position[1], position[2]);
  mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  // On medium/low GPUs, skip shadow casting on static background scenery (fighters still cast shadows)
  mesh.castShadow = !budget.skipStaticShadows && castShadow && !transparent;
  mesh.receiveShadow = receiveShadow && budget.shadows;
  if (name) mesh.name = name;

  if (outline > 0 && !transparent && !budget.skipStaticShadows) {
    const hull = new THREE.Mesh(geometry, getOutlineMaterial(outline, outlineColor));
    hull.userData.isOutline = true;
    hull.castShadow = false;
    hull.receiveShadow = false;
    mesh.add(hull);
  }

  if (creases && !transparent && !budget.skipCreases) {
    const edgesGeo = new THREE.EdgesGeometry(geometry, creaseAngle);
    const lines = new THREE.LineSegments(edgesGeo, getCreaseLineMaterial(creaseColor, creaseOpacity));
    lines.userData.isCrease = true;
    mesh.add(lines);
  }

  if (parent) parent.add(mesh);
  return mesh;
}

// Stratified organic rock geometry (flat sculpted planes + soft weathered corners, zero spiky noise)
export function createSculptedRockGeo(radius = 1.0, {
  seed = 1,
  detail = 2,
  stretchX = 1.25,
  stretchY = 0.85,
  stretchZ = 0.95,
  flattenBottom = true,
  strata = 0.08,
} = {}) {
  const rand = seededRand(seed);
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position;
  const p1 = rand() * 6;
  const p2 = rand() * 6;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ridge = 1 + strata * Math.sin(y * 5.2 + p1);
    const warp = 0.88 + 0.14 * Math.sin(x * 2.1 + p1) * Math.cos(z * 2.3 + p2);
    const fy = flattenBottom && y < 0 ? y * 0.48 : y;
    pos.setXYZ(i, x * stretchX * warp * ridge, fy * stretchY * warp, z * stretchZ * warp * ridge);
  }
  geo.computeVertexNormals();
  return geo;
}
