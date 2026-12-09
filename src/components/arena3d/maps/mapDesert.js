// src/components/arena3d/maps/mapDesert.js
// Map 6 (Đợt 4): Sa Mạc Làng Cát — Sunagakure Desert (Faithful 3D Cel-Shaded Reconstruction of desert.png)
// - Seamless golden-yellow to glowing apricot sunset desert sky
// - Sun-bleached rippled golden sand battle floor + weathered sandstone verge & tiny dry desert twigs
// - Left stratified canyon rock pile + ribbed 3D emerald Saguaro cactus
// - Center horizon heat-haze: low golden sunset sun + Sunagakure domed Kazekage palace & slender spire silhouette
// - Right layered desert crag outcrop + multi-level branching bare twisted dead tree + dark weathered rock monolith
// - Gentle wind-swept sunlit sand wisps drifting across the dunes
import * as THREE from 'three';
import { addInkedMesh, createCelMaterial, createSculptedRockGeo, makeCanvasTex, seededRand } from '../art/toonPipeline.js';
import { createWeatherParticles } from '../art/foliageLib.js';
import {
  addGrassTufts,
  addGroundContactShadow,
  addGroundPoolDecal,
  addInstancedGroundScatter,
} from '../art/groundLib.js';

function createDesertSandTex() {
  const rand = seededRand(5055);
  return makeCanvasTex(512, 512, (ctx) => {
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#c8b482');
    grad.addColorStop(0.28, '#e3d09e');
    grad.addColorStop(0.72, '#dec894');
    grad.addColorStop(1, '#c4ae7c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Wind-rippled horizontal dune bands
    for (let y = 18; y < 512; y += 34) {
      ctx.fillStyle = y % 68 === 0 ? 'rgba(255, 248, 214, 0.34)' : 'rgba(156, 130, 82, 0.24)';
      ctx.beginPath();
      ctx.ellipse(256 + (rand() - 0.5) * 140, y, 160 + rand() * 140, 6 + rand() * 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Fine desert grit speckles
    for (let i = 0; i < 120; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 108, 68, 0.28)' : 'rgba(255, 248, 224, 0.35)';
      ctx.fillRect(rand() * 512, rand() * 512, 3, 2);
    }
  }, { repeatX: 5, repeatY: 3 });
}

function createDesertRockTex(seed = 58) {
  const rand = seededRand(seed);
  return makeCanvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#9c8f78';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 24) {
      ctx.fillStyle = y % 48 === 0 ? 'rgba(72, 62, 50, 0.28)' : 'rgba(222, 206, 168, 0.24)';
      ctx.fillRect(0, y, 256, 12);
    }
    ctx.strokeStyle = 'rgba(48, 40, 32, 0.55)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 16; i += 1) {
      const sx = rand() * 256;
      const sy = rand() * 256;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (rand() - 0.5) * 60, sy + (rand() - 0.5) * 40);
      ctx.stroke();
    }
  });
}

// Sculpted ribbed 3D emerald Saguaro Cactus (exact iconic pop of green on desert.png left!)
function addSaguaroCactus(parent, x, z) {
  const g = new THREE.Group();
  g.name = 'desert_saguaro_cactus';
  g.position.set(x, 0, z);
  const green = 0x36a655;
  const lightGreen = 0x56c76d;
  const ink = 0x1b4527;

  // Main fluted vertical trunk
  addInkedMesh(g, new THREE.CapsuleGeometry(0.24, 1.48, 6, 10), green, {
    position: [0, 0.96, 0],
    outline: 0.022,
    outlineColor: ink,
    creases: false,
  });
  // Highlight rib crest along sunlit face
  addInkedMesh(g, new THREE.CapsuleGeometry(0.11, 1.38, 4, 6), lightGreen, {
    position: [-0.08, 0.96, 0.14],
    outline: 0,
    creases: false,
  });

  // Left elbow arm curving up
  const leftArmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.18, 0.68, 0),
    new THREE.Vector3(-0.56, 0.72, 0.04),
    new THREE.Vector3(-0.62, 1.28, 0.04),
  ]);
  addInkedMesh(g, new THREE.TubeGeometry(leftArmCurve, 8, 0.16, 7, false), green, {
    outline: 0.02,
    outlineColor: ink,
    creases: false,
  });
  addInkedMesh(g, new THREE.SphereGeometry(0.16, 8, 8), lightGreen, {
    position: [-0.62, 1.28, 0.04],
    outline: 0.016,
    outlineColor: ink,
    creases: false,
  });

  // Right higher elbow arm curving up
  const rightArmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.18, 0.86, 0),
    new THREE.Vector3(0.54, 0.92, -0.02),
    new THREE.Vector3(0.58, 1.54, -0.02),
  ]);
  addInkedMesh(g, new THREE.TubeGeometry(rightArmCurve, 8, 0.145, 7, false), green, {
    outline: 0.018,
    outlineColor: ink,
    creases: false,
  });
  addInkedMesh(g, new THREE.SphereGeometry(0.145, 8, 8), lightGreen, {
    position: [0.58, 1.54, -0.02],
    outline: 0.015,
    outlineColor: ink,
    creases: false,
  });

  parent.add(g);
  return g;
}

// Tapered 3-level branching bare twisted dead desert tree (exact iconic silhouette on desert.png right!)
function addTwistedDesertTree(parent, x, z) {
  const g = new THREE.Group();
  g.name = 'desert_dead_tree';
  g.position.set(x, 0, z);
  const barkCol = 0x998070;
  const ink = 0x3b2d24;

  const makeTaperedBranch = (pts, rStart, rEnd) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([px, py, pz]) => new THREE.Vector3(px, py, pz)));
    const segs = 10;
    const radial = 6;
    const geo = new THREE.TubeGeometry(curve, segs, rStart, radial, false);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const ring = Math.floor(i / (radial + 1));
      const t = Math.min(1, ring / segs);
      const c = curve.getPoint(t);
      const scaleR = (1 - t) + t * (rEnd / rStart);
      pos.setXYZ(
        i,
        c.x + (pos.getX(i) - c.x) * scaleR,
        c.y + (pos.getY(i) - c.y) * scaleR,
        c.z + (pos.getZ(i) - c.z) * scaleR
      );
    }
    geo.computeVertexNormals();
    addInkedMesh(g, geo, barkCol, { outline: 0.016, outlineColor: ink, creases: false });
  };

  // Main gnarled trunk
  makeTaperedBranch(
    [
      [0, 0, 0],
      [-0.08, 1.15, 0.05],
      [0.04, 2.25, -0.04],
      [-0.1, 3.25, 0.02],
    ],
    0.22,
    0.075
  );

  // Primary sweeping limbs
  const primaryLimbs = [
    [[0.0, 2.05, 0], [-0.75, 2.75, 0.12], [-1.72, 3.45, 0.22]],
    [[-0.04, 2.45, 0], [-0.62, 3.42, -0.08], [-1.18, 4.35, -0.14]],
    [[0.02, 2.55, 0], [0.22, 3.55, 0.06], [0.42, 4.55, 0.1]],
    [[0.04, 2.25, 0], [0.78, 3.12, -0.06], [1.58, 3.92, -0.14]],
    [[0.02, 1.85, 0], [0.82, 2.45, 0.14], [1.62, 2.98, 0.2]],
  ];
  for (const pts of primaryLimbs) {
    makeTaperedBranch(pts, 0.085, 0.022);
  }

  // Secondary delicate forked twigs fanning across the apricot sunset sky!
  const twigs = [
    [[-0.92, 2.92, 0.14], [-1.45, 3.72, 0.18]],
    [[-1.22, 3.12, 0.16], [-1.98, 3.22, 0.24]],
    [[-0.68, 3.48, -0.08], [-0.36, 4.38, -0.06]],
    [[0.22, 3.58, 0.06], [-0.15, 4.42, 0.08]],
    [[0.26, 3.75, 0.08], [0.86, 4.46, 0.12]],
    [[0.85, 3.22, -0.06], [1.18, 4.18, -0.1]],
    [[1.02, 2.6, 0.15], [1.75, 3.38, 0.18]],
  ];
  for (const pts of twigs) {
    makeTaperedBranch(pts, 0.036, 0.012);
  }

  parent.add(g);
  return g;
}

// Sculpted 3D sand terrain with gentle wind-rippled dunes outside the flat central fighting lane (|z| <= 0.95)
function createSculptedDesertFloorGeo() {
  const geo = new THREE.PlaneGeometry(70, 46, 56, 40);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const localZ = pos.getZ(i);
    const worldZ = localZ - 6.0;
    const laneDist = Math.max(0, Math.abs(worldZ) - 0.95);
    const blend = Math.min(1, laneDist / 2.2);
    const ripple =
      Math.sin(x * 0.65 + worldZ * 1.45) * 0.085 +
      Math.cos(x * 0.28 - worldZ * 0.72) * 0.14;
    const sideBank = Math.max(0, (Math.abs(x) - 5.2) * 0.045) * (worldZ > 0 ? 0.55 : 0.8);
    const y = (ripple + sideBank) * blend;
    pos.setY(i, y);
  }
  geo.computeVertexNormals();
  return geo;
}

// Sunagakure storytelling prop: tilted ninja kunai planted in a foreground sand mound
function addPlantedKunai(parent, x, z, rotY = 0.4) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.set(0.28, rotY, -0.32);
  const ink = 0x26211c;

  // Metallic leaf blade buried halfway into the sand
  addInkedMesh(g, new THREE.ConeGeometry(0.085, 0.42, 4), 0x8d97a6, {
    position: [0, 0.14, 0],
    rotation: [Math.PI, 0, 0],
    outline: 0.01,
    outlineColor: ink,
    creases: false,
  });
  // Cloth-wrapped hilt
  addInkedMesh(g, new THREE.CylinderGeometry(0.032, 0.034, 0.28, 6), 0xede6d8, {
    position: [0, 0.46, 0],
    outline: 0.008,
    outlineColor: ink,
    creases: false,
  });
  // Pommel ring
  addInkedMesh(g, new THREE.TorusGeometry(0.065, 0.016, 5, 10), 0x6b7280, {
    position: [0, 0.65, 0],
    outline: 0.006,
    outlineColor: ink,
    creases: false,
  });
  parent.add(g);
  return g;
}

export function buildMapDesert(group) {
  const sandTex = createDesertSandTex();
  const rockTex = createDesertRockTex(58);
  const ink = 0x3b3126;

  // 1. Wide Sculpted Wind-Rippled Golden Desert Floor (Ver 2: real 3D ripples & side dunes outside battle lane!)
  const floor = new THREE.Mesh(
    createSculptedDesertFloorGeo(),
    createCelMaterial(0xffffff, { map: sandTex, bands: 2 })
  );
  floor.position.set(0, 0, -6.0);
  floor.receiveShadow = true;
  group.add(floor);

  // Warm sunset sunlight bands & wind-carved sand shadow streaks across the arena floor
  addGroundPoolDecal(group, -2.4, 1.8, 7.5, 2.4, {
    color: 'rgba(255, 238, 172, 0.42)',
    edgeColor: 'rgba(255, 238, 172, 0)',
    opacity: 0.46,
    seed: 511,
  });
  addGroundPoolDecal(group, 3.1, -1.6, 8.2, 2.8, {
    color: 'rgba(255, 224, 148, 0.36)',
    edgeColor: 'rgba(255, 224, 148, 0)',
    opacity: 0.42,
    seed: 512,
  });
  addGroundContactShadow(group, 0, -7.2, 26, 2.4, { opacity: 0.28, color: '#5c462b' });

  // Half-buried weathered sandstone slabs & low framing rocks along midground & foreground edges
  const buriedSlabs = [
    [-6.6, 2.8, 1.15, 0.42, 0.85, 0x9b8c73, 521],
    [-4.9, 3.6, 0.72, 0.26, 0.62, 0xb09f80, 522],
    [6.4, 2.9, 1.25, 0.46, 0.9, 0x8a7d68, 523],
    [4.6, 3.9, 0.78, 0.28, 0.68, 0xa89778, 524],
    [-3.4, -2.5, 0.56, 0.22, 0.5, 0xb5a27a, 525],
    [2.9, -2.8, 0.68, 0.25, 0.58, 0xa49272, 526],
    [-0.9, 3.8, 0.52, 0.18, 0.44, 0xb8a580, 527],
    [1.6, 4.4, 0.64, 0.2, 0.5, 0x9e8e72, 528],
  ];
  for (const [sx, sz, rx, ry, rz, col, seed] of buriedSlabs) {
    addInkedMesh(group, createSculptedRockGeo(rx, { seed, stretchX: 1.35, stretchY: ry / rx, stretchZ: rz / rx }), col, {
      position: [sx, ry * 0.38, sz],
      map: rockTex,
      outline: 0.016,
      outlineColor: ink,
      creases: false,
    });
  }

  // Sunagakure storytelling props: tilted kunai & weathered stone boundary marker
  addPlantedKunai(group, -3.55, 2.35, 0.55);
  addPlantedKunai(group, 3.85, -2.15, -0.8);
  addInkedMesh(group, new THREE.BoxGeometry(0.44, 1.15, 0.36), 0x8f816c, {
    position: [5.3, 0.52, 2.25],
    rotation: [0.06, -0.35, 0.12],
    map: rockTex,
    outline: 0.018,
    outlineColor: ink,
  });

  // Dry desert grass tufts & tumbleweed sprigs around rocks and foreground corners
  addGrassTufts(
    group,
    [
      [-5.6, 2.4, 1.15],
      [-4.2, 3.2, 0.9],
      [-2.8, -2.3, 0.85],
      [3.3, -2.6, 0.95],
      [5.4, 2.6, 1.2],
      [4.1, 3.5, 0.95],
      [-6.8, -4.4, 1.1],
      [6.1, -4.6, 1.05],
      [-1.4, 3.6, 0.8],
    ],
    {
      color: 0xa48a4a,
      tipColor: 0xcab06a,
      inkColor: 0x524222,
      height: 0.42,
      seed: 551,
    }
  );

  // Instanced desert gravel, pebbles & sun-bleached sandstone chips (1 draw call!)
  addInstancedGroundScatter(group, {
    seed: 561,
    count: 78,
    geometry: 'pebble',
    palette: [0x9e8c6c, 0xb8a37c, 0x7d6e58, 0xcab68c],
    xRange: [-11.5, 11.5],
    zBands: [
      [-5.2, -1.2],
      [1.25, 5.4],
    ],
    scaleRange: [0.08, 0.24],
    name: 'desert_pebble_scatter',
  });

  // Subtle low stepped sandstone rim ledge along horizon line (z = -7.8)
  addInkedMesh(group, new THREE.BoxGeometry(46, 0.18, 0.55), 0x8f7d62, {
    position: [0, 0.05, -7.8],
    outline: 0.012,
    outlineColor: ink,
    creases: false,
  });

  // Small scattered weathered pebbles & tiny dry foreground desert twigs (authentic desert.png detail!)
  for (const [px, pz, r] of [[-4.8, -5.2, 0.14], [1.8, -4.6, 0.12], [5.9, -5.5, 0.18], [9.4, -6.0, 0.16]]) {
    addInkedMesh(group, createSculptedRockGeo(r, { seed: Math.round(px * 10 + 99), stretchX: 1.4, stretchY: 0.55 }), 0xb5a27a, {
      position: [px, r * 0.25, pz],
      outline: 0.012,
      outlineColor: ink,
      creases: false,
    });
  }

  // 2. LEFT STRATIFIED DESERT ROCK OUTCROP + RIBBED 3D SAGUARO CACTUS (z = -7.2)
  addInkedMesh(group, createSculptedRockGeo(1.32, { seed: 61, stretchX: 1.45, stretchY: 0.78, stretchZ: 0.92 }), 0x8d806e, {
    position: [-7.2, 0.56, -7.3],
    map: rockTex,
    outline: 0.026,
    outlineColor: ink,
    creaseAngle: 30,
  });
  addInkedMesh(group, createSculptedRockGeo(1.05, { seed: 62, stretchX: 1.35, stretchY: 0.65, stretchZ: 0.88 }), 0xa3957e, {
    position: [-9.2, 0.42, -7.1],
    map: rockTex,
    outline: 0.022,
    outlineColor: ink,
    creaseAngle: 30,
  });
  addInkedMesh(group, createSculptedRockGeo(0.72, { seed: 63, stretchX: 1.2, stretchY: 0.6, stretchZ: 0.85 }), 0x7a6f5e, {
    position: [-6.1, 0.28, -6.9],
    map: rockTex,
    outline: 0.018,
    outlineColor: ink,
    creases: false,
  });

  // Vibrant emerald 3D Saguaro Cactus!
  addSaguaroCactus(group, -5.25, -6.75);

  // 3. CENTER HORIZON HEAT-HAZE: GOLDEN LOW SUN + SUNAGAKURE DOMED PALACE & MINARET SPIRE!
  const sunTex = makeCanvasTex(256, 256, (ctx) => {
    const g = ctx.createRadialGradient(128, 128, 16, 128, 128, 122);
    g.addColorStop(0, 'rgba(255, 240, 140, 0.95)');
    g.addColorStop(0.52, 'rgba(252, 206, 86, 0.82)');
    g.addColorStop(0.75, 'rgba(248, 178, 76, 0.26)');
    g.addColorStop(1, 'rgba(248, 160, 76, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  });
  const sunDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 5.2),
    new THREE.MeshBasicMaterial({ map: sunTex, transparent: true, opacity: 0.92, depthWrite: false })
  );
  sunDisc.position.set(-1.65, 1.35, -22.5);
  group.add(sunDisc);

  // Hazy apricot-terracotta Sunagakure Palace Dome & Slender Minaret Spire
  const hazeMat = new THREE.MeshBasicMaterial({ color: 0xd98355, transparent: true, opacity: 0.78 });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2.05, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), hazeMat);
  dome.position.set(1.25, -0.05, -21.8);
  group.add(dome);
  const domeNeedle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.07, 1.45, 6), hazeMat);
  domeNeedle.position.set(1.25, 2.55, -21.8);
  group.add(domeNeedle);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.22, 4.15, 8), hazeMat);
  spire.position.set(-0.55, 1.98, -21.4);
  group.add(spire);
  const spireRing = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), hazeMat);
  spireRing.scale.set(1.2, 0.65, 1.2);
  spireRing.position.set(-0.55, 1.45, -21.4);
  group.add(spireRing);

  // Soft distant sandy dunes undulating along far horizon (left & right of palace)
  const duneMat = new THREE.MeshBasicMaterial({ color: 0xe69f60, transparent: true, opacity: 0.6 });
  for (const [dx, rx, ry, dz] of [[-14.5, 9.5, 1.35, -23], [14.5, 10.5, 1.55, -23.5]]) {
    const dune = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), duneMat);
    dune.scale.set(rx, ry, 3.0);
    dune.position.set(dx, -0.1, dz);
    group.add(dune);
  }

  // 4. RIGHT LAYERED DESERT CRAG OUTCROP + TWISTED DEAD TREE + DARK MONOLITH (z = -7.2)
  addInkedMesh(group, createSculptedRockGeo(1.75, { seed: 71, stretchX: 1.4, stretchY: 1.12, stretchZ: 0.95 }), 0x857866, {
    position: [4.25, 0.96, -7.25],
    map: rockTex,
    outline: 0.028,
    outlineColor: ink,
    creaseAngle: 28,
  });
  addInkedMesh(group, createSculptedRockGeo(1.18, { seed: 72, stretchX: 1.25, stretchY: 0.78, stretchZ: 0.88 }), 0xa89b80, {
    position: [2.7, 0.48, -6.95],
    map: rockTex,
    outline: 0.022,
    outlineColor: ink,
    creaseAngle: 30,
  });
  addInkedMesh(group, createSculptedRockGeo(1.05, { seed: 73, stretchX: 1.3, stretchY: 0.62, stretchZ: 0.85 }), 0x726758, {
    position: [5.65, 0.42, -7.0],
    map: rockTex,
    outline: 0.02,
    outlineColor: ink,
  });

  // Sculpted Multi-Level Bare Twisted Desert Tree!
  addTwistedDesertTree(group, 6.85, -6.85);

  // Dark weathered vertical rock monolith flanking far right
  addInkedMesh(group, createSculptedRockGeo(1.02, { seed: 74, stretchX: 0.88, stretchY: 1.28, stretchZ: 0.82 }), 0x6b6254, {
    position: [8.65, 0.76, -6.95],
    map: rockTex,
    outline: 0.024,
    outlineColor: ink,
    creaseAngle: 28,
  });

  // 5. Gentle Wind-Swept Golden Sand Wisps + Low Ground-Skimming Sand Streaks
  const sand = createWeatherParticles(group, {
    count: 54,
    colors: [0xfef3c7, 0xfde68a, 0xf59e0b],
    size: [0.22, 0.055, 0.05],
    area: { x: 28, yMin: 0.25, yMax: 5.2, zMin: -11.5, zMax: 3.5 },
    drift: { x: -2.2, y: -0.06, z: 0.05 },
    sway: 0.16,
    opacity: 0.72,
    seed: 509,
  });

  const groundWind = createWeatherParticles(group, {
    count: 34,
    colors: [0xfef3c7, 0xf4dca0, 0xe8c47a],
    size: [0.58, 0.045, 0.04],
    area: { x: 24, yMin: 0.08, yMax: 0.42, zMin: -4.5, zMax: 4.8 },
    drift: { x: -3.4, y: 0.01, z: 0.02 },
    sway: 0.08,
    opacity: 0.52,
    seed: 519,
  });

  return {
    skyGradientCss: 'linear-gradient(180deg, #ffe891 0%, #ffc870 38%, #f69d5c 68%, #dec999 100%)',
    fogColor: 0xf6b06d,
    fogNear: 28,
    fogFar: 74,
    keyLightColor: 0xffefc4,
    keyLightIntensity: 2.55,
    keyLightPos: [9, 14, 11],
    hemiSky: 0xffe4a8,
    hemiGround: 0x8f734a,
    hemiIntensity: 1.28,
    update(dt, t) {
      sand.update(dt, t);
      groundWind.update(dt, t);
      sunDisc.material.opacity = 0.88 + Math.sin(t * 1.4) * 0.06;
    },
  };
}
