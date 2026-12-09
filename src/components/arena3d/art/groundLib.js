// src/components/arena3d/art/groundLib.js
// Shared Ver 2 Ground & Foreground Dressing Engine for 3D Cel-Shaded Arena Maps:
// - Instanced pebbles / tiles / petals / fallen leaves (1 draw call per scatter layer!)
// - Flush ground decals: contact AO strips, dappled sunlight pools, puddles, wheel ruts, arena medallions & cracks
// - 3D curbs, stepping stones, grass/dry-reed tufts, stone lanterns (Toro), crates/barrels & ninja props
import * as THREE from 'three';
import { addInkedMesh, createCelMaterial, makeCanvasTex, seededRand } from './toonPipeline.js';

// 1. Instanced Ground Scatter (pebbles, broken roof tiles, fallen leaves, sakura petals) — 1 draw call!
export function addInstancedGroundScatter(
  parent,
  {
    seed = 101,
    count = 64,
    geometry = 'pebble', // 'pebble' | 'petal' | 'leaf' | 'tile' | 'shard'
    palette = [0x9e9585, 0x7c7468, 0xbab09e],
    xRange = [-11, 11],
    zBands = [
      [-2.3, -0.95],
      [0.95, 5.8],
    ],
    scaleRange = [0.08, 0.22],
    yBase = 0.02,
    flat = false,
    name = 'ground_scatter',
  } = {}
) {
  const rand = seededRand(seed);
  let geo;
  if (geometry === 'petal' || geometry === 'leaf') {
    geo = new THREE.PlaneGeometry(0.18, 0.12);
    geo.rotateX(-Math.PI / 2);
  } else if (geometry === 'tile') {
    geo = new THREE.BoxGeometry(0.28, 0.045, 0.22);
  } else if (geometry === 'shard') {
    geo = new THREE.BoxGeometry(0.32, 0.055, 0.12);
  } else {
    geo = new THREE.DodecahedronGeometry(0.14, 0);
    geo.scale(1.15, 0.52, 0.92);
  }

  const mat =
    geometry === 'petal' || geometry === 'leaf'
      ? new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
      : createCelMaterial(0xffffff, { steps: 2 });

  const inst = new THREE.InstancedMesh(geo, mat, count);
  inst.name = name;
  inst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (let i = 0; i < count; i += 1) {
    const band = zBands[i % zBands.length];
    const x = xRange[0] + rand() * (xRange[1] - xRange[0]);
    const z = band[0] + rand() * (band[1] - band[0]);
    const s = scaleRange[0] + rand() * (scaleRange[1] - scaleRange[0]);

    dummy.position.set(x, yBase + (flat ? 0.004 * (i % 3) : s * 0.16), z);
    if (flat) {
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(s * (0.85 + rand() * 0.45), 1, s * (0.85 + rand() * 0.45));
    } else {
      dummy.rotation.set((rand() - 0.5) * 0.45, rand() * Math.PI * 2, (rand() - 0.5) * 0.45);
      dummy.scale.set(s * (0.8 + rand() * 0.5), s * (0.7 + rand() * 0.5), s * (0.8 + rand() * 0.5));
    }
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);

    color.setHex(palette[Math.floor(rand() * palette.length)]);
    inst.setColorAt(i, color);
  }

  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  parent.add(inst);
  return inst;
}

// 2. Soft Ground Contact Shadow / Ambient Occlusion Strip (grounds walls, fences & storefronts!)
export function addGroundContactShadow(parent, x, z, width, depth, { opacity = 0.34, color = '#1e1914' } = {}) {
  const tex = makeCanvasTex(128, 64, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0.0, 'rgba(0,0,0,0)');
    g.addColorStop(0.32, color);
    g.addColorStop(0.68, color);
    g.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 64);
  });
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity,
      depthWrite: false,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.014, z);
  parent.add(mesh);
  return mesh;
}

// 3. Dappled Sunlight / Moonlight / Puddle Reflection Pool
export function addGroundPoolDecal(
  parent,
  x,
  z,
  width,
  depth,
  {
    color = '#fff8dc',
    edgeColor = 'rgba(255,248,220,0)',
    opacity = 0.28,
    additive = false,
    seed = 77,
    kind = 'sun', // 'sun' | 'puddle' | 'moon'
  } = {}
) {
  const rand = seededRand(seed);
  const tex = makeCanvasTex(256, 128, (ctx) => {
    if (kind === 'puddle') {
      // Glossy anime rainwater puddle with dark wet earth rim & sky highlight streak
      ctx.fillStyle = 'rgba(72, 58, 42, 0.38)';
      ctx.beginPath();
      ctx.ellipse(128, 64, 114, 48, 0, 0, Math.PI * 2);
      ctx.fill();

      const pGrad = ctx.createLinearGradient(20, 20, 236, 108);
      pGrad.addColorStop(0, '#9bd4f5');
      pGrad.addColorStop(0.5, '#6cb4e8');
      pGrad.addColorStop(1, '#cdeeff');
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.ellipse(128, 64, 100, 39, -0.05, 0, Math.PI * 2);
      ctx.fill();

      // Diagonal crisp anime water shine bars
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.ellipse(98, 52, 34, 6, -0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(158, 72, 22, 4, -0.22, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (kind === 'moon') {
      const mGrad = ctx.createRadialGradient(128, 64, 6, 128, 64, 118);
      mGrad.addColorStop(0, 'rgba(220, 234, 255, 0.72)');
      mGrad.addColorStop(0.45, 'rgba(150, 186, 255, 0.32)');
      mGrad.addColorStop(1, 'rgba(120, 156, 240, 0)');
      ctx.fillStyle = mGrad;
      ctx.fillRect(0, 0, 256, 128);
      // Shimmering dew glints
      ctx.fillStyle = 'rgba(240, 248, 255, 0.75)';
      for (let i = 0; i < 12; i += 1) {
        ctx.fillRect(36 + rand() * 184, 26 + rand() * 76, 8 + rand() * 18, 2);
      }
      return;
    }

    // Dappled warm sunlight through tree canopy
    for (let i = 0; i < 14; i += 1) {
      const cx = 36 + rand() * 184;
      const cy = 24 + rand() * 80;
      const rx = 18 + rand() * 34;
      const ry = 10 + rand() * 18;
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
      g.addColorStop(0, color);
      g.addColorStop(1, edgeColor);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, (rand() - 0.5) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.016, z);
  parent.add(mesh);
  return mesh;
}

// 4. Parallel Cart Wheel Ruts running along dirt village streets
export function addWheelRuts(parent, zCenter, width = 26, { color = '#8c6d42', opacity = 0.38 } = {}) {
  const tex = makeCanvasTex(512, 128, (ctx) => {
    for (const ry of [36, 92]) {
      const g = ctx.createLinearGradient(0, ry - 14, 0, ry + 14);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.5, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, ry - 14, 512, 28);
      // Subtle sunlit raised ridge beside each rut
      ctx.fillStyle = 'rgba(255, 245, 214, 0.28)';
      ctx.fillRect(0, ry + 11, 512, 5);
    }
  }, { repeatX: 3, repeatY: 1 });

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, 2.1),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity,
      depthWrite: false,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, 0.015, zCenter);
  parent.add(mesh);
  return mesh;
}

// 5. 3D Grass / Dry Desert Reed Tufts (clustered crossed blades — crisp & ultra-lightweight!)
export function addGrassTufts(
  parent,
  positions = [],
  {
    color = 0x4f9342,
    tipColor = 0x7bc257,
    inkColor = 0x26441d,
    height = 0.38,
    seed = 313,
  } = {}
) {
  const rand = seededRand(seed);
  const group = new THREE.Group();
  group.name = 'ground_grass_tufts';

  const bladeGeo = new THREE.ConeGeometry(0.055, height, 3);
  bladeGeo.translate(0, height * 0.5, 0);

  const mainMat = createCelMaterial(color, { steps: 2 });
  const tipMat = createCelMaterial(tipColor, { steps: 2 });

  for (const [tx, tz, sc = 1] of positions) {
    const tuft = new THREE.Group();
    tuft.position.set(tx, 0, tz);
    const blades = 5;
    for (let i = 0; i < blades; i += 1) {
      const ang = (i / blades) * Math.PI * 2 + rand() * 0.5;
      const b = new THREE.Mesh(bladeGeo, i % 2 === 0 ? mainMat : tipMat);
      b.position.set(Math.cos(ang) * 0.08 * sc, 0, Math.sin(ang) * 0.08 * sc);
      b.rotation.set((rand() - 0.5) * 0.45, ang, (rand() - 0.5) * 0.48);
      const sY = sc * (0.7 + rand() * 0.55);
      b.scale.set(sc * 0.9, sY, sc * 0.9);
      tuft.add(b);
    }
    // Small base pebble/moss shadow anchor
    const base = new THREE.Mesh(
      new THREE.CircleGeometry(0.24 * sc, 8),
      new THREE.MeshBasicMaterial({ color: inkColor, transparent: true, opacity: 0.25, depthWrite: false })
    );
    base.rotation.x = -Math.PI / 2;
    base.position.y = 0.012;
    tuft.add(base);

    group.add(tuft);
  }

  parent.add(group);
  return group;
}

// 6. Carved 3D Stone Curb / Gutter Strip separating street & sidewalks
export function addStoneCurbRow(
  parent,
  z,
  xStart,
  xEnd,
  {
    blockLen = 1.4,
    height = 0.12,
    depth = 0.24,
    color = 0x9e9b95,
    altColor = 0x8a8780,
    inkColor = 0x2f2b26,
  } = {}
) {
  const g = new THREE.Group();
  let idx = 0;
  for (let x = xStart; x < xEnd; x += blockLen + 0.06) {
    const w = Math.min(blockLen, xEnd - x);
    if (w < 0.25) break;
    addInkedMesh(g, new THREE.BoxGeometry(w, height, depth), idx % 2 === 0 ? color : altColor, {
      position: [x + w / 2, height / 2, z],
      outline: 0.01,
      outlineColor: inkColor,
      creases: false,
    });
    idx += 1;
  }
  parent.add(g);
  return g;
}

// 7. Stepping Flagstones (slightly raised flat cel-shaded slabs with inked rims)
export function addSteppingStones(parent, stones = [], { color = 0xb8b2a6, altColor = 0xa69f92, inkColor = 0x3b352e } = {}) {
  const g = new THREE.Group();
  stones.forEach(([x, z, w = 0.72, d = 0.46, rotY = 0], idx) => {
    addInkedMesh(g, new THREE.BoxGeometry(w, 0.045, d), idx % 2 === 0 ? color : altColor, {
      position: [x, 0.022, z],
      rotation: [0, rotY, 0],
      outline: 0.008,
      outlineColor: inkColor,
      creases: false,
    });
  });
  parent.add(g);
  return g;
}

// 8. Traditional Japanese Stone Lantern (Toro) with Warm Glowing Core
export function addStoneLantern(
  parent,
  x,
  z,
  {
    scale = 1,
    stoneColor = 0xb8b5c2,
    darkStone = 0x8a8799,
    glowColor = 0xffe49e,
    inkColor = 0x26232e,
  } = {}
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);

  // Hexagonal base pedestal
  addInkedMesh(g, new THREE.CylinderGeometry(0.42, 0.48, 0.16, 6), darkStone, {
    position: [0, 0.08, 0],
    outline: 0.014,
    outlineColor: inkColor,
  });
  // Stone pillar shaft
  addInkedMesh(g, new THREE.CylinderGeometry(0.14, 0.18, 0.85, 6), stoneColor, {
    position: [0, 0.58, 0],
    outline: 0.014,
    outlineColor: inkColor,
  });
  // Firebox platform
  addInkedMesh(g, new THREE.CylinderGeometry(0.32, 0.24, 0.14, 6), darkStone, {
    position: [0, 1.06, 0],
    outline: 0.012,
    outlineColor: inkColor,
  });
  // Glowing paper lantern core
  const fireCore = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.34, 0.28),
    new THREE.MeshBasicMaterial({ color: glowColor })
  );
  fireCore.position.set(0, 1.29, 0);
  g.add(fireCore);
  // 4 corner stone mullions framing firebox
  for (const sx of [-0.15, 0.15]) {
    for (const sz of [-0.15, 0.15]) {
      addInkedMesh(g, new THREE.BoxGeometry(0.055, 0.36, 0.055), stoneColor, {
        position: [sx, 1.29, sz],
        outline: 0.008,
        outlineColor: inkColor,
        creases: false,
      });
    }
  }
  // Curved pagoda cap roof + lotus finial
  addInkedMesh(g, new THREE.ConeGeometry(0.52, 0.34, 6), darkStone, {
    position: [0, 1.62, 0],
    outline: 0.016,
    outlineColor: inkColor,
  });
  addInkedMesh(g, new THREE.SphereGeometry(0.09, 6, 6), stoneColor, {
    position: [0, 1.82, 0],
    outline: 0.01,
    outlineColor: inkColor,
    creases: false,
  });

  // Soft warm glow pool on the ground beneath the lantern
  addGroundPoolDecal(g, 0, 0, 2.2, 2.2, {
    color: 'rgba(255, 224, 140, 0.42)',
    edgeColor: 'rgba(255, 224, 140, 0)',
    opacity: 0.55,
    additive: true,
    seed: Math.round(Math.abs(x * 13 + z * 7)) + 11,
  });

  parent.add(g);
  return { group: g, fireCore };
}

// 9. Wooden Crate & Sack Cluster (for Konoha / Rukongai street corners)
export function addStreetCrateCluster(parent, x, z, { flip = 1, scale = 1 } = {}) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.set(flip * scale, scale, scale);
  const ink = 0x2e2115;

  // Main timber crate
  addInkedMesh(g, new THREE.BoxGeometry(0.72, 0.62, 0.68), 0xc4955c, {
    position: [0, 0.31, 0],
    rotation: [0, 0.18, 0],
    outline: 0.014,
    outlineColor: ink,
  });
  // Diagonal brace slat on front
  addInkedMesh(g, new THREE.BoxGeometry(0.68, 0.08, 0.05), 0x8f6638, {
    position: [0, 0.31, 0.35],
    rotation: [0, 0.18, 0.55],
    outline: 0,
    creases: false,
  });
  // Secondary smaller crate stacked slightly askew
  addInkedMesh(g, new THREE.BoxGeometry(0.46, 0.4, 0.44), 0xb08149, {
    position: [0.12, 0.82, -0.05],
    rotation: [0, -0.25, 0],
    outline: 0.012,
    outlineColor: ink,
  });
  // Plump straw rice sack leaning beside crate
  addInkedMesh(g, new THREE.CylinderGeometry(0.24, 0.28, 0.56, 8), 0xdac392, {
    position: [-0.52, 0.27, 0.12],
    rotation: [0.1, 0.2, -0.18],
    outline: 0.014,
    outlineColor: ink,
    creases: false,
  });
  // Clay water jar beside crate
  addInkedMesh(g, new THREE.CylinderGeometry(0.16, 0.22, 0.42, 10), 0x7d5c48, {
    position: [0.56, 0.21, 0.18],
    outline: 0.012,
    outlineColor: ink,
    creases: false,
  });

  parent.add(g);
  return g;
}
