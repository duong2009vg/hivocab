// src/components/arena3d/art/archLib.js
// High-craft Japanese architectural primitives:
// - Concave sori hipped roofs with exposed wooden under-rafters (taruki)
// - Detailed carved wooden & stone gorge bridge deck (with plank grooves, timber girders, side posts & ornamental trim)
// - Stone tōrō lanterns, fences, curved beams
import * as THREE from 'three';
import { addInkedMesh, makeCanvasTex } from './toonPipeline.js';

export function createSoriRoofGeo(width = 6.2, depth = 4.4, height = 2.0, segs = 14) {
  const geo = new THREE.PlaneGeometry(width, depth, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const hw = width / 2;
  const hd = depth / 2;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const nx = Math.abs(x) / hw;
    const nz = Math.abs(z) / hd;
    const distFromRidge = Math.max(nz, Math.max(0, (nx - 0.4) / 0.6));
    const t = Math.max(0, Math.min(1, 1 - distFromRidge));
    const cornerLift = Math.pow(nx * nz, 2.2) * 0.36;
    pos.setY(i, Math.pow(t, 1.52) * height + cornerLift);
  }
  geo.computeVertexNormals();
  return geo;
}

// Detailed carved timber & stonework battle bridge (used in Final Valley `pubu`!)
export function addCarvedGorgeBridge(parent, {
  length = 32,
  depth = 7.4,
  zCenter = 1.0,
  plankColor = '#5e4334',
  trimColor = 0x3b281e,
  stoneColor = 0x7c8266,
} = {}) {
  const g = new THREE.Group();
  g.name = 'gorge_bridge';

  const plankTex = makeCanvasTex(512, 256, (ctx) => {
    ctx.fillStyle = plankColor;
    ctx.fillRect(0, 0, 512, 256);
    for (let x = 0; x < 512; x += 22) {
      const alt = (x / 22) % 3;
      ctx.fillStyle = alt === 0 ? '#6b4d3c' : alt === 1 ? '#573d2f' : '#634636';
      ctx.fillRect(x + 1, 0, 20, 256);
      // Subtle wood grain streaks + plank rivets
      ctx.fillStyle = 'rgba(28, 16, 10, 0.35)';
      ctx.fillRect(x + 4, 24, 14, 3);
      ctx.fillRect(x + 4, 228, 14, 3);
      ctx.strokeStyle = '#241610';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x + 1, 1, 20, 254);
    }
    // Carved dark front/back edge beams
    ctx.fillStyle = '#36231a';
    ctx.fillRect(0, 0, 512, 16);
    ctx.fillRect(0, 240, 512, 16);
  }, { repeatX: 5, repeatY: 1 });

  // Main deck slab (top sits strictly at y = 0 so fighter feet & shadows land cleanly!)
  addInkedMesh(g, new THREE.BoxGeometry(length, 0.64, depth), 0xffffff, {
    position: [0, -0.32, zCenter],
    map: plankTex,
    outline: 0.024,
    creases: true,
    castShadow: false,
    receiveShadow: true,
  });

  // Solid recessed carved timber apron under front edge so bottom screen edge stays richly framed
  addInkedMesh(g, new THREE.BoxGeometry(length, 2.2, 0.55), 0x352219, {
    position: [0, -1.52, zCenter + depth / 2 - 0.25],
    outline: 0.018,
    creases: true,
  });

  // Carved ornamental wooden rim beams along front & back edges
  addInkedMesh(g, new THREE.BoxGeometry(length + 0.2, 0.26, 0.32), trimColor, {
    position: [0, -0.05, zCenter + depth / 2 + 0.06],
    outline: 0.018,
    creases: true,
  });
  addInkedMesh(g, new THREE.BoxGeometry(length + 0.2, 0.22, 0.32), trimColor, {
    position: [0, -0.04, zCenter - depth / 2 - 0.06],
    outline: 0.018,
    creases: true,
  });

  // Heavy structural timber cross-beams
  for (let x = -14; x <= 14; x += 2.8) {
    addInkedMesh(g, new THREE.BoxGeometry(0.34, 0.58, depth + 0.4), 0x452f23, {
      position: [x, -0.72, zCenter],
      outline: 0.016,
      creases: true,
    });
  }

  // Low weathered stone corner bollards at outer bridge flanks
  for (const sx of [-9.4, 9.4]) {
    for (const sz of [zCenter - depth / 2 + 0.3, zCenter + depth / 2 - 0.8]) {
      addInkedMesh(g, new THREE.BoxGeometry(0.68, 0.92, 0.68), stoneColor, {
        position: [sx, 0.42, sz],
        outline: 0.022,
        creases: true,
      });
      addInkedMesh(g, new THREE.BoxGeometry(0.84, 0.2, 0.84), 0x9aa078, {
        position: [sx, 0.92, sz],
        outline: 0.018,
        creases: true,
      });
    }
  }

  parent.add(g);
  return g;
}
