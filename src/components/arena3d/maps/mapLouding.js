// src/components/arena3d/maps/mapLouding.js
// Map 3: Nóc Nhà Đêm Trăng — Moonlit Rooftop (Faithful 3D Cel-Shaded Reconstruction of louding.png)
// Wide-angle cinematic framing so the ENTIRE luminous Full Moon, starry indigo sky,
// sweeping 2-tier glossy cobalt-indigo kawara roofs, shachihoko finials, 7 recessed lattice windows,
// battle-damaged veranda railing, and swinging bronze lantern all breathe together cleanly!
import * as THREE from 'three';
import { addInkedMesh, makeCanvasTex, seededRand } from '../art/toonPipeline.js';
import { addAnimeClouds } from '../art/waterSkyLib.js';
import { createWeatherParticles } from '../art/foliageLib.js';
import {
  addGroundContactShadow,
  addGroundPoolDecal,
  addInstancedGroundScatter,
  addStoneLantern,
} from '../art/groundLib.js';

// High-craft glossy moonlight-lit cobalt-indigo Japanese kawara barrel roof tiles
function createCobaltKawaraTex({ repeatX = 10, repeatY = 2.2 } = {}) {
  return makeCanvasTex(512, 512, (ctx) => {
    const bg = ctx.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, '#1e308a');
    bg.addColorStop(0.45, '#2b47b8');
    bg.addColorStop(0.85, '#3b5cd4');
    bg.addColorStop(1, '#1d2d7d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 512);

    const colW = 24;
    for (let x = 0; x < 512; x += colW) {
      ctx.fillStyle = '#0e1647';
      ctx.fillRect(x, 0, 4, 512);
      ctx.fillStyle = '#2c49bd';
      ctx.fillRect(x + 4, 0, 14, 512);
      ctx.fillStyle = '#6f93f8';
      ctx.fillRect(x + 8, 0, 5, 512);
      ctx.fillStyle = '#a8c2ff';
      ctx.fillRect(x + 9, 0, 2, 512);
      ctx.fillStyle = '#141e5c';
      ctx.fillRect(x + 19, 0, 5, 512);
    }

    for (let y = 0; y < 512; y += 36) {
      ctx.fillStyle = 'rgba(10, 14, 48, 0.58)';
      ctx.fillRect(0, y, 512, 5);
      ctx.fillStyle = 'rgba(148, 178, 255, 0.34)';
      ctx.fillRect(0, y + 5, 512, 2.5);
    }

    for (let x = 12; x < 512; x += colW) {
      ctx.fillStyle = '#3b5dd6';
      ctx.strokeStyle = '#0b1033';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, 496, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#8aaeff';
      ctx.beginPath();
      ctx.arc(x - 2, 493, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }, { repeatX, repeatY });
}

function createVioletPlasterTex() {
  const rand = seededRand(606);
  return makeCanvasTex(256, 256, (ctx) => {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#3d3054');
    grad.addColorStop(0.28, '#5a4a78');
    grad.addColorStop(0.8, '#534370');
    grad.addColorStop(1, '#392c4f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 48; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(34, 24, 52, 0.25)' : 'rgba(140, 124, 178, 0.16)';
      ctx.fillRect(rand() * 256, rand() * 256, 10 + rand() * 28, 6 + rand() * 22);
    }
  });
}

function createVerandaDeckTex() {
  return makeCanvasTex(512, 256, (ctx) => {
    ctx.fillStyle = '#523828';
    ctx.fillRect(0, 0, 512, 256);
    for (let y = 0; y < 256; y += 32) {
      ctx.fillStyle = y % 64 === 0 ? '#5c402e' : '#4a3223';
      ctx.fillRect(0, y + 1, 512, 30);
      ctx.fillStyle = '#24160e';
      ctx.fillRect(0, y, 512, 3);
    }
    for (let x = 0; x < 512; x += 128) {
      ctx.fillStyle = 'rgba(28, 16, 10, 0.45)';
      ctx.fillRect(x, 0, 2, 256);
    }
  }, { repeatX: 6, repeatY: 1 });
}

// Custom asymmetric sweeping castle roof slope with upturned far-left corner gable
function createSweepingCastleRoofGeo(width = 26, slopeDepth = 4.0, height = 2.15, { leftFlare = 1.9, segX = 24, segZ = 12 } = {}) {
  const geo = new THREE.PlaneGeometry(width, slopeDepth, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const hw = width / 2;
  const hd = slopeDepth / 2;

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const t = Math.max(0, Math.min(1, (hd - z) / slopeDepth));
    let y = Math.pow(t, 1.48) * height;

    const nxLeft = Math.max(0, (-x - (hw - 4.4)) / 4.4);
    const sweptX = x + nxLeft * t * leftFlare * 1.35;
    const cornerHorn = Math.pow(nxLeft, 2.0) * (1 - t) * 0.44;
    y += cornerHorn;

    pos.setXYZ(i, sweptX, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function addShachihokoFinial(parent, x, y, z, facingX = -1) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.set(facingX * 0.85, 0.85, 0.85);
  const stoneCol = 0x707488;
  const lightCol = 0x9aa0b8;
  const ink = 0x161926;

  addInkedMesh(g, new THREE.BoxGeometry(0.62, 0.46, 0.48), stoneCol, {
    position: [0.18, 0.24, 0],
    outline: 0.018,
    outlineColor: ink,
  });
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.05, 0.25, 0),
    new THREE.Vector3(-0.28, 0.62, 0),
    new THREE.Vector3(-0.42, 1.08, 0),
    new THREE.Vector3(-0.14, 1.24, 0),
  ]);
  addInkedMesh(g, new THREE.TubeGeometry(tailCurve, 8, 0.16, 6, false), lightCol, {
    outline: 0.016,
    outlineColor: ink,
    creases: false,
  });
  addInkedMesh(g, new THREE.ConeGeometry(0.28, 0.52, 5), lightCol, {
    position: [-0.22, 1.18, 0],
    rotation: [0, 0, -0.55],
    outline: 0.014,
    outlineColor: ink,
  });

  parent.add(g);
  return g;
}

export function buildMapLouding(group) {
  const upperRoofTex = createCobaltKawaraTex({ repeatX: 10, repeatY: 2.0 });
  const lowerRoofTex = createCobaltKawaraTex({ repeatX: 12, repeatY: 2.4 });
  const violetWallTex = createVioletPlasterTex();
  const deckTex = createVerandaDeckTex();
  const ink = 0x101326;

  // 1. WIDE WOODEN VERANDA BATTLE DECK (y = 0, pulled open so castle story breathes further back!)
  addInkedMesh(group, new THREE.BoxGeometry(30, 0.42, 5.4), 0xffffff, {
    position: [2.6, -0.21, -0.95],
    map: deckTex,
    outline: 0.02,
    outlineColor: ink,
    castShadow: false,
    receiveShadow: true,
  });
  addInkedMesh(group, new THREE.BoxGeometry(30.2, 0.24, 0.34), 0x3b261b, {
    position: [2.6, -0.08, 1.82],
    outline: 0.016,
    outlineColor: ink,
  });

  // 2. FOREGROUND LOWER COBALT-INDIGO SWEEPING KAWARA ROOF (fills bottom foreground seamlessly)
  const lowerRoofGeo = createSweepingCastleRoofGeo(31.5, 8.2, 3.65, { leftFlare: 2.3, segX: 26, segZ: 12 });
  const lPos = lowerRoofGeo.attributes.position;
  for (let i = 0; i < lPos.count; i += 1) {
    lPos.setY(i, lPos.getY(i) - 3.72);
  }
  lowerRoofGeo.computeVertexNormals();
  addInkedMesh(group, lowerRoofGeo, 0xffffff, {
    position: [2.4, 0, 5.85],
    map: lowerRoofTex,
    outline: 0.022,
    outlineColor: ink,
    creaseColor: 0x16225a,
    creaseAngle: 35,
    castShadow: false,
    receiveShadow: true,
  });
  addInkedMesh(group, new THREE.BoxGeometry(0.32, 0.26, 8.8), 0x7d8094, {
    position: [-12.0, -1.9, 5.8],
    rotation: [0.43, -0.34, 0],
    outline: 0.018,
    outlineColor: ink,
  });

  // Angled wooden roof plaque on lower-right tiles
  const plaque = new THREE.Group();
  plaque.position.set(6.8, -1.15, 4.45);
  plaque.rotation.set(-0.42, 0, -0.22);
  addInkedMesh(plaque, new THREE.BoxGeometry(1.14, 0.68, 0.1), 0x6b3216, {
    outline: 0.016,
    outlineColor: 0x1f0e06,
  });
  addInkedMesh(plaque, new THREE.BoxGeometry(0.92, 0.48, 0.12), 0x8f4b22, {
    outline: 0,
    creases: false,
  });
  group.add(plaque);

  // 3. WEATHERED CEDAR VERANDA BALUSTRADE (pushed to z = -3.45 for spacious wide-angle stage!)
  const railZ = -3.45;
  addInkedMesh(group, new THREE.BoxGeometry(22.4, 0.13, 0.16), 0x996c43, {
    position: [6.4, 0.78, railZ],
    outline: 0.014,
    outlineColor: ink,
  });
  addInkedMesh(group, new THREE.BoxGeometry(22.4, 0.1, 0.14), 0x7a5433, {
    position: [6.4, 0.14, railZ],
    outline: 0.012,
    outlineColor: ink,
  });
  addInkedMesh(group, new THREE.BoxGeometry(2.3, 0.13, 0.16), 0x996c43, {
    position: [-7.55, 0.78, railZ],
    outline: 0.014,
    outlineColor: ink,
  });
  for (let px = -8.6; px <= 16.5; px += 0.65) {
    if (px > -6.35 && px < -4.85) {
      if (Math.abs(px + 5.6) < 0.35) {
        addInkedMesh(group, new THREE.BoxGeometry(0.11, 0.36, 0.11), 0x7d5736, {
          position: [px, 0.19, railZ],
          rotation: [0, 0, -0.24],
          outline: 0.01,
          outlineColor: ink,
        });
      }
      continue;
    }
    addInkedMesh(group, new THREE.BoxGeometry(0.11, 0.76, 0.11), 0x875f3b, {
      position: [px, 0.39, railZ],
      outline: 0.01,
      outlineColor: ink,
      creases: false,
    });
  }

  // 4. UPPER CASTLE STORY: DUSKY VIOLET WALL + PILLARS + 7 RECESSED LATTICE WINDOWS (z = -5.1, compact y = 1.95 so sky & moon open wide!)
  const wallZ = -5.1;
  addInkedMesh(group, new THREE.BoxGeometry(24.5, 1.98, 2.0), 0xffffff, {
    position: [5.0, 0.99, wallZ - 1.0],
    map: violetWallTex,
    outline: 0.022,
    outlineColor: ink,
    creaseColor: 0x261d38,
  });
  addInkedMesh(group, new THREE.BoxGeometry(24.7, 0.22, 0.34), 0x2d2142, {
    position: [5.0, 1.94, wallZ + 0.06],
    outline: 0.014,
    outlineColor: ink,
  });

  // 8 rounded structural pillars dividing the 7 window bays
  for (let i = 0; i < 8; i += 1) {
    const colX = -6.8 + i * 2.42;
    addInkedMesh(group, new THREE.CylinderGeometry(0.15, 0.17, 1.98, 8), 0x6f5b91, {
      position: [colX, 0.99, wallZ + 0.06],
      outline: 0.014,
      outlineColor: ink,
      creases: false,
    });
  }

  // 7 deeply recessed timber-bar lattice windows (koshi-mado)
  for (let i = 0; i < 7; i += 1) {
    const wx = -5.59 + i * 2.42;
    const win = new THREE.Group();
    win.position.set(wx, 1.08, wallZ + 0.04);

    addInkedMesh(win, new THREE.BoxGeometry(1.56, 1.08, 0.18), 0x5c4230, {
      outline: 0.014,
      outlineColor: ink,
    });
    addInkedMesh(win, new THREE.BoxGeometry(1.34, 0.88, 0.1), 0x1c1424, {
      position: [0, 0, 0.06],
      outline: 0,
      creases: false,
    });
    for (let m = -2; m <= 2; m += 1) {
      addInkedMesh(win, new THREE.BoxGeometry(0.09, 0.88, 0.1), 0x6e503a, {
        position: [m * 0.23, 0, 0.1],
        outline: 0.008,
        outlineColor: ink,
        creases: false,
      });
    }
    group.add(win);
  }

  // 5. SWEEPING UPPER COBALT-INDIGO KAWARA CASTLE ROOF (ridge peak at y = 4.02, z = -8.3 — leaves HUGE open sky above for Full Moon!)
  const upperRoofGeo = createSweepingCastleRoofGeo(26.2, 4.1, 2.05, { leftFlare: 1.85, segX: 24, segZ: 12 });
  addInkedMesh(group, upperRoofGeo, 0xffffff, {
    position: [3.8, 1.96, -6.25],
    map: upperRoofTex,
    outline: 0.024,
    outlineColor: ink,
    creaseColor: 0x142054,
    creaseAngle: 35,
  });

  // Curved diagonal stone hip-ridge framing the far-left upturned roof horn
  const hipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-6.1, 4.05, -8.25),
    new THREE.Vector3(-7.65, 2.65, -6.1),
    new THREE.Vector3(-9.1, 2.26, -4.25),
  ]);
  addInkedMesh(group, new THREE.TubeGeometry(hipCurve, 12, 0.14, 6, false), 0x82869c, {
    outline: 0.016,
    outlineColor: ink,
    creases: false,
  });

  // Ornate carved stone ridge beam (mune) crowning the castle roof
  addInkedMesh(group, new THREE.BoxGeometry(23.0, 0.3, 0.38), 0x767a90, {
    position: [5.2, 4.08, -8.28],
    outline: 0.02,
    outlineColor: ink,
    creaseColor: ink,
  });
  addInkedMesh(group, new THREE.BoxGeometry(23.2, 0.11, 0.48), 0x9aa0b8, {
    position: [5.2, 4.26, -8.28],
    outline: 0.014,
    outlineColor: ink,
  });

  // 2 Sculpted Dragon-Fish Shachihoko Finials perched cleanly along the skyline!
  addShachihokoFinial(group, -5.85, 4.24, -8.28, 1);
  addShachihokoFinial(group, 9.8, 4.24, -8.28, -1);

  // 6. SWINGING ANTIQUE BRONZE LANTERN HANGING FROM UPTURNED FAR-LEFT EAVE
  const lanternPivot = new THREE.Group();
  lanternPivot.name = 'moonlit_hanging_lantern';
  lanternPivot.position.set(-9.05, 2.24, -4.25);

  addInkedMesh(lanternPivot, new THREE.CylinderGeometry(0.038, 0.038, 0.5, 6), 0x3b3532, {
    position: [0, -0.25, 0],
    outline: 0.01,
    outlineColor: ink,
    creases: false,
  });
  addInkedMesh(lanternPivot, new THREE.ConeGeometry(0.5, 0.3, 4), 0x5c534a, {
    position: [0, -0.58, 0],
    rotation: [0, Math.PI / 4, 0],
    outline: 0.016,
    outlineColor: ink,
  });
  addInkedMesh(lanternPivot, new THREE.BoxGeometry(0.52, 0.6, 0.52), 0x4d453d, {
    position: [0, -0.98, 0],
    outline: 0.016,
    outlineColor: ink,
  });
  addInkedMesh(lanternPivot, new THREE.BoxGeometry(0.34, 0.42, 0.56), 0xffdd88, {
    position: [0, -0.98, 0],
    emissive: 0xffb84d,
    emissiveIntensity: 1.25,
    outline: 0,
    creases: false,
  });

  const lanternGlowTex = makeCanvasTex(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0, 'rgba(255, 224, 130, 0.72)');
    g.addColorStop(0.5, 'rgba(255, 180, 75, 0.25)');
    g.addColorStop(1, 'rgba(255, 160, 60, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  const lanternGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 2.3),
    new THREE.MeshBasicMaterial({ map: lanternGlowTex, transparent: true, opacity: 0.8, depthWrite: false })
  );
  lanternGlow.position.set(0, -0.98, 0.34);
  lanternPivot.add(lanternGlow);
  group.add(lanternPivot);

  // 7. LUMINOUS FULL MOON IN FULL GLORY ABOVE THE CASTLE RIDGE (clearly visible in BOTH Lobby & Battle!)
  const moonGroup = new THREE.Group();
  moonGroup.position.set(-4.2, 5.25, -16.8);

  const moonTex = makeCanvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#fff9d6';
    ctx.beginPath();
    ctx.arc(128, 128, 118, 0, Math.PI * 2);
    ctx.fill();
    // Subtle lunar mare shading
    ctx.fillStyle = 'rgba(214, 198, 146, 0.42)';
    for (const [cx, cy, cr] of [[92, 96, 30], [156, 122, 34], [114, 164, 24], [164, 78, 19]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.fill();
    }
    // Crisp lunar rim glow
    ctx.strokeStyle = 'rgba(255, 255, 238, 0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(128, 128, 116, 0, Math.PI * 2);
    ctx.stroke();
  });
  const moonDisc = new THREE.Mesh(
    new THREE.CircleGeometry(2.35, 36),
    new THREE.MeshBasicMaterial({ map: moonTex, transparent: true })
  );
  moonGroup.add(moonDisc);

  const haloTex = makeCanvasTex(256, 256, (ctx) => {
    const g = ctx.createRadialGradient(128, 128, 34, 128, 128, 124);
    g.addColorStop(0, 'rgba(255, 248, 204, 0.62)');
    g.addColorStop(0.45, 'rgba(182, 212, 255, 0.28)');
    g.addColorStop(1, 'rgba(60, 88, 175, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  });
  const moonHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(9.6, 9.6),
    new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, opacity: 0.82, depthWrite: false })
  );
  moonHalo.position.z = -0.15;
  moonGroup.add(moonHalo);
  group.add(moonGroup);

  // Wispy indigo-silver night clouds drifting VERY SLOWLY ("gió thổi hiu hiu") across the moonlit sky
  const nightClouds = addAnimeClouds(
    group,
    [
      [-12.8, 4.6, -18.5, 6.8, 2.0],
      [-7.2, 6.5, -19.5, 5.8, 1.8],
      [4.5, 6.2, -19.5, 6.6, 1.9],
      [-15.2, 2.3, -17.5, 5.8, 1.8],
    ],
    '#7b8cc2',
    '#2a366c'
  );

  // Crisp starfield twinkling across the open midnight sky
  const rand = seededRand(909);
  const starGeo = new THREE.CircleGeometry(0.065, 6);
  const starMat = new THREE.MeshBasicMaterial({ color: 0xe6f0ff, transparent: true, opacity: 0.85 });
  const stars = new THREE.InstancedMesh(starGeo, starMat, 42);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 42; i += 1) {
    dummy.position.set(-18 + rand() * 34, 3.2 + rand() * 6.4, -21.5);
    dummy.scale.setScalar(0.55 + rand() * 1.15);
    dummy.updateMatrix();
    stars.setMatrixAt(i, dummy.matrix);
  }
  stars.instanceMatrix.needsUpdate = true;
  group.add(stars);

  // Distant shadowed mountain/castle roof horizon silhouette on the far left for spatial depth
  addInkedMesh(group, new THREE.ConeGeometry(7.5, 3.4, 5), 0x182252, {
    position: [-15.5, 0.2, -16.5],
    outline: 0,
    creases: false,
  });

  // 7b. VER 2 MOONLIT ROOFTOP FLOOR & FOREGROUND DRESSING (3D Timber Beams, Broken Cobalt Tiles, Moonlight & Warm Lanterns!)
  // Raised wooden veranda trim joists & weathered iron stud plates along front & back of fighting lane
  for (const jz of [-1.75, 2.55]) {
    addInkedMesh(group, new THREE.BoxGeometry(26, 0.09, 0.28), 0x3b261a, {
      position: [0, 0.045, jz],
      outline: 0.01,
      outlineColor: 0x140c08,
      creases: false,
    });
    for (let sx = -10; sx <= 10; sx += 2.5) {
      addInkedMesh(group, new THREE.BoxGeometry(0.18, 0.03, 0.18), 0x626b82, {
        position: [sx, 0.1, jz],
        outline: 0,
        creases: false,
      });
    }
  }

  // Contact shadow along the castle roof eaves & shimmering silver moonlight reflection pools on dew-slick planks
  addGroundContactShadow(group, 0, -2.6, 26, 2.2, { opacity: 0.42, color: '#090d24' });
  addGroundPoolDecal(group, -1.8, 0.7, 5.4, 2.2, {
    kind: 'moon',
    opacity: 0.48,
    additive: true,
    seed: 711,
  });
  addGroundPoolDecal(group, 2.4, 1.9, 4.6, 1.8, {
    kind: 'moon',
    opacity: 0.38,
    additive: true,
    seed: 712,
  });

  // Battle-damaged cobalt kawara roof tiles & splintered cedar balustrade shards scattered on deck (2 instanced draw calls!)
  addInstancedGroundScatter(group, {
    seed: 721,
    count: 42,
    geometry: 'tile',
    palette: [0x2b47b8, 0x3b5cd4, 0x1e308a, 0x5272e0],
    xRange: [-9.5, 9.5],
    zBands: [
      [-1.55, -0.95],
      [1.1, 4.6],
    ],
    scaleRange: [0.75, 1.35],
    yBase: 0.015,
    name: 'rooftop_broken_tiles',
  });
  addInstancedGroundScatter(group, {
    seed: 722,
    count: 26,
    geometry: 'shard',
    palette: [0x5c3e2b, 0x452d1f, 0x734f38],
    xRange: [-8.5, 8.5],
    zBands: [
      [-1.5, -1.0],
      [1.15, 4.2],
    ],
    scaleRange: [0.85, 1.45],
    yBase: 0.018,
    name: 'rooftop_broken_wood',
  });

  // Warm amber bronze/stone rooftop lanterns at foreground corners (rich warm-vs-cool contrast against blue moon!)
  const roofLanternL = addStoneLantern(group, -5.2, 2.75, {
    scale: 0.88,
    stoneColor: 0x484d66,
    darkStone: 0x2c3045,
    glowColor: 0xffc864,
    inkColor: 0x0e101c,
  });
  const roofLanternR = addStoneLantern(group, 5.35, 2.85, {
    scale: 0.92,
    stoneColor: 0x484d66,
    darkStone: 0x2c3045,
    glowColor: 0xffc864,
    inkColor: 0x0e101c,
  });

  // Gentle drifting nocturnal fireflies / moonlight motes
  const fireflies = createWeatherParticles(group, {
    count: 34,
    colors: [0xfff4b8, 0x9ec5ff, 0x7dd3fc],
    size: [0.14, 0.14, 0.08],
    area: { x: 24, yMin: 0.3, yMax: 5.5, zMin: -8.5, zMax: 2.5 },
    drift: { x: 0.12, y: 0.16, z: 0.03 },
    sway: 0.28,
    opacity: 0.82,
    seed: 707,
  });

  return {
    skyGradientCss: 'linear-gradient(180deg, #10163d 0%, #1a2662 46%, #26357a 78%, #141b48 100%)',
    fogColor: 0x1d2862,
    fogNear: 26,
    fogFar: 72,
    keyLightColor: 0xdbe9ff,
    keyLightIntensity: 2.35,
    keyLightPos: [-5, 16, 11],
    hemiSky: 0x89aef0,
    hemiGround: 0x261f42,
    hemiIntensity: 1.25,
    update(dt, t) {
      fireflies.update(dt, t);
      lanternPivot.rotation.z = Math.sin(t * 1.8) * 0.085;
      lanternGlow.material.opacity = 0.68 + Math.sin(t * 4.5) * 0.12;
      roofLanternL.fireCore.scale.setScalar(0.9 + Math.sin(t * 5.2) * 0.1);
      roofLanternR.fireCore.scale.setScalar(0.9 + Math.cos(t * 4.8) * 0.1);
      moonHalo.material.opacity = 0.76 + Math.sin(t * 1.4) * 0.08;
      // Gentle breeze drift ("mây bay chậm là là")
      nightClouds.children.forEach((c, idx) => {
        c.position.x = ((c.position.x + dt * (0.032 + idx * 0.008) + 26) % 52) - 26;
      });
    },
  };
}
