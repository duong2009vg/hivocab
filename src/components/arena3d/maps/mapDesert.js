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

export function buildMapDesert(group) {
  const sandTex = createDesertSandTex();
  const rockTex = createDesertRockTex(58);
  const ink = 0x3b3126;

  // 1. Wide Rippled Golden Desert Floor (extends smoothly to z = +10 so foreground bottom never breaks)
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(70, 46),
    createCelMaterial(0xffffff, { map: sandTex, bands: 2 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -6.0);
  floor.receiveShadow = true;
  group.add(floor);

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

  // 5. Gentle Wind-Swept Golden Sand Wisps Drifting Across the Dunes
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
      sunDisc.material.opacity = 0.88 + Math.sin(t * 1.4) * 0.06;
    },
  };
}
