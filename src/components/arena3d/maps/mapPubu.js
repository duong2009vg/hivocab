// src/components/arena3d/maps/mapPubu.js
// Showpiece Map 1: Thung Lũng Tận Cùng (Final Valley)
// Faithfully reconstructs pubu.png in rich anime cel-shaded 3D:
// - Sculpted Madara Uchiha (left) & Hashirama Senju (right) statues with 14 curved stone hair locks,
//   4-tier lamellar shoulder sode, carved chest plates, noble profile faces, Konoha headband, and 2-finger Confrontation Seal!
// - 3-layer animated anime waterfall + churning base foam + 3 staggered weathered stone pillars with live water-spray crowns
// - Stratified mossy gorge cliffs with 3D volumetric cliffside pines + carved timber gorge bridge deck.
import * as THREE from 'three';
import { addInkedMesh, createSculptedRockGeo, makeCanvasTex, seededRand } from '../art/toonPipeline.js';
import { addVolumetricBush, addVolumetricTree, createLeafSprigTexture } from '../art/foliageLib.js';
import { addCarvedGorgeBridge } from '../art/archLib.js';
import { addAnimeClouds, createAnimeWaterfall, createSoftMistParticles } from '../art/waterSkyLib.js';
import {
  addGrassTufts,
  addGroundContactShadow,
  addGroundPoolDecal,
  addInstancedGroundScatter,
  addStoneLantern,
} from '../art/groundLib.js';

// High-resolution weathered mossy limestone & engraved samurai armor textures
function createLimestoneTexture(seed = 71) {
  const rand = seededRand(seed);
  return makeCanvasTex(512, 512, (ctx) => {
    ctx.fillStyle = '#aeb383';
    ctx.fillRect(0, 0, 512, 512);

    // Stratified sedimentary stone bands
    for (let y = 0; y < 512; y += 32) {
      ctx.fillStyle = y % 64 === 0 ? 'rgba(90, 96, 58, 0.16)' : 'rgba(226, 232, 180, 0.14)';
      ctx.fillRect(0, y, 512, 16);
    }

    // Organic weathering & moss stains
    for (let i = 0; i < 85; i += 1) {
      const moss = i % 5 === 0;
      ctx.fillStyle = moss
        ? 'rgba(72, 108, 62, 0.25)'
        : i % 2 === 0
          ? 'rgba(70, 75, 45, 0.2)'
          : 'rgba(235, 240, 192, 0.16)';
      ctx.beginPath();
      ctx.ellipse(rand() * 512, rand() * 512, 14 + rand() * 44, 8 + rand() * 24, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp weathered rock hairline cracks
    ctx.strokeStyle = 'rgba(42, 46, 28, 0.52)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 24; i += 1) {
      let cx = rand() * 512;
      let cy = rand() * 512;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 3; s += 1) {
        cx += (rand() - 0.5) * 56;
        cy += (rand() - 0.5) * 44;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
  });
}

function createLamellarArmorTexture() {
  return makeCanvasTex(512, 512, (ctx) => {
    ctx.fillStyle = '#b4b988';
    ctx.fillRect(0, 0, 512, 512);
    // Horizontal lamellar armor lacing rows + rectangular riveted plates
    for (let row = 0; row < 6; row += 1) {
      const y = row * 85;
      ctx.fillStyle = row % 2 === 0 ? '#aeb483' : '#b9be8d';
      ctx.fillRect(0, y, 512, 85);
      // Sunlit top bevel
      ctx.fillStyle = '#dce2ab';
      ctx.fillRect(0, y + 6, 512, 7);
      // Deep carved shadow seam
      ctx.fillStyle = '#42472c';
      ctx.fillRect(0, y, 512, 7);
      // Vertical plate divisions + carved lacing rivets
      for (let col = 0; col < 6; col += 1) {
        const x = col * 85;
        ctx.fillStyle = '#42472c';
        ctx.fillRect(x, y, 6, 85);
        ctx.fillStyle = '#5c633f';
        ctx.fillRect(x + 28, y + 24, 10, 14);
        ctx.fillRect(x + 52, y + 24, 10, 14);
      }
    }
  });
}

function createKonohaHeadbandTexture() {
  return makeCanvasTex(256, 96, (ctx) => {
    ctx.fillStyle = '#cfd4a2';
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = '#333822';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 88);
    // Rivet dots on left & right of forehead plate
    ctx.fillStyle = '#474d30';
    for (const rx of [28, 228]) {
      for (const ry of [28, 48, 68]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Engraved Leaf Village swirl emblem
    ctx.strokeStyle = '#2d321d';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(128, 50, 22, 0.2, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(128, 50, 10, 0, Math.PI * 1.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(148, 58);
    ctx.lineTo(172, 68);
    ctx.stroke();
  });
}

// Helper: curved tapered stone hair lock for Madara's iconic sweeping stone mane
function createCurvedHairLock(points, baseRadius = 0.42, tipRadius = 0.05) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const geo = new THREE.TubeGeometry(curve, 12, baseRadius, 6, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const ringIdx = Math.floor(i / 7);
    const t = Math.min(1, ringIdx / 12);
    const center = curve.getPoint(t);
    const taper = (1 - t) + t * (tipRadius / baseRadius);
    pos.setXYZ(
      i,
      center.x + (pos.getX(i) - center.x) * taper,
      center.y + (pos.getY(i) - center.y) * taper * 0.78,
      center.z + (pos.getZ(i) - center.z) * taper
    );
  }
  geo.computeVertexNormals();
  return geo;
}

// Monumental Sculpted Statue of Madara Uchiha (left) or Hashirama Senju (right)
function addSculptedWarriorStatue(parent, side, { stoneTex, armorTex, headbandTex, sprigTex }) {
  const isMadara = side < 0;
  const g = new THREE.Group();
  g.name = isMadara ? 'statue_madara' : 'statue_hashirama';
  // Calibrated to both Lobby & Battle camera frustums so full statues (waist, lamellar armor,
  // raised 2-finger Confrontation Seals, Madara mane / Hashirama Konoha headband) + blue sky crown stay 100% unclipped!
  g.position.set(side * 6.35, -1.65, -10.4);
  g.scale.setScalar(0.66);
  g.rotation.y = isMadara ? Math.PI * 0.42 : -Math.PI * 0.42;

  const stoneCol = 0xb5ba89;
  const lightStone = 0xc9ce9c;
  const darkStone = 0x767c54;
  const ink = 0x222618;

  // 1. Stratified Blocky Canyon Cliff Pedestal behind statue + moss patches + cliffside pine
  const cliff = new THREE.Group();
  cliff.position.set(0, 0, -2.55);
  const cliffBlocks = [
    [0, 1.35, 0, 5.8, 2.7, 4.2],
    [-0.25, 3.65, -0.45, 5.2, 2.2, 3.8],
    [-0.55, 5.65, -0.9, 4.6, 2.0, 3.4],
  ];
  for (const [bx, by, bz, bw, bh, bd] of cliffBlocks) {
    addInkedMesh(cliff, new THREE.BoxGeometry(bw, bh, bd), stoneCol, {
      position: [bx, by, bz],
      map: stoneTex,
      outline: 0.036,
      outlineColor: ink,
      creaseColor: ink,
      creaseAngle: 24,
    });
    // Mossy top lip on each canyon rock shelf
    addInkedMesh(cliff, new THREE.BoxGeometry(bw + 0.08, 0.22, bd + 0.08), 0x62804d, {
      position: [bx, by + bh / 2 + 0.08, bz],
      outline: 0.015,
      outlineColor: ink,
      creases: false,
    });
  }
  g.add(cliff);

  // Volumetric mountain pine clinging to the rocky canyon crest behind each statue
  addVolumetricTree(g, isMadara ? -1.8 : 1.8, 6.2, -3.4, sprigTex, {
    height: 2.9,
    trunkRadius: 0.16,
    trunkColor: 0x5c4130,
    shadowHex: 0x1d4732,
    midHex: 0x336e4c,
    highlightHex: 0x5ba36d,
    sprigCount: 54,
    canopyRadius: 1.65,
    leanX: isMadara ? 0.5 : -0.5,
    seed: isMadara ? 301 : 302,
  });
  addVolumetricBush(g, isMadara ? 1.5 : -1.5, 2.75, -1.2, sprigTex, {
    shadowHex: 0x265236,
    midHex: 0x457d4d,
    highlightHex: 0x6ca868,
    radius: 0.78,
    sprigCount: 20,
    seed: isMadara ? 305 : 306,
  });

  // 2. Sculpted Draped Robe Base + Multi-Plate Lamellar Samurai Cuirass (dō)
  addInkedMesh(g, new THREE.CylinderGeometry(1.52, 2.28, 4.6, 12), stoneCol, {
    position: [0, 2.3, 0],
    map: stoneTex,
    outline: 0.036,
    outlineColor: ink,
    creaseAngle: 34,
  });
  // Carved front kimono robe folds
  for (const fx of [-0.55, 0.55]) {
    addInkedMesh(g, new THREE.BoxGeometry(0.45, 3.8, 0.35), lightStone, {
      position: [fx, 2.1, 1.52],
      rotation: [0.1, fx * 0.25, 0],
      map: stoneTex,
      outline: 0.02,
      outlineColor: ink,
    });
  }

  // Stacked 4-plate lamellar chest cuirass (matches rectangular armor tiles in pubu.png!)
  for (let tier = 0; tier < 4; tier += 1) {
    const w = 2.48 - tier * 0.05;
    addInkedMesh(g, new THREE.BoxGeometry(w, 0.78, 1.92), lightStone, {
      position: [0, 4.35 + tier * 0.74, 0.1],
      map: armorTex,
      outline: 0.03,
      outlineColor: ink,
      creaseColor: ink,
      creaseAngle: 20,
    });
  }

  // Sculpted Samurai Collar Plate (Nodowa)
  addInkedMesh(g, new THREE.TorusGeometry(0.96, 0.24, 7, 14), 0x9aa070, {
    position: [0, 7.12, 0.14],
    rotation: [Math.PI / 2, 0, 0],
    outline: 0.024,
    outlineColor: ink,
    creases: false,
  });

  // 3. Layered 4-Tier Samurai Shoulder Armor (Sode — unmistakable iconic silhouette in pubu.png!)
  for (const sx of [-1.52, 1.52]) {
    const sode = new THREE.Group();
    sode.position.set(sx, 6.72, 0.06);
    sode.rotation.z = sx < 0 ? 0.18 : -0.18;
    for (let p = 0; p < 4; p += 1) {
      addInkedMesh(sode, new THREE.BoxGeometry(1.06 + p * 0.05, 0.5, 1.62), lightStone, {
        position: [sx < 0 ? -p * 0.04 : p * 0.04, -p * 0.48, 0],
        map: armorTex,
        outline: 0.028,
        outlineColor: ink,
        creaseColor: ink,
        creaseAngle: 20,
      });
    }
    g.add(sode);
  }

  // 4. Sculpted Stone Head with Crisp Anime Profile (Brow, Nose Bridge, Cheek, Jaw)
  const head = new THREE.Group();
  head.position.set(0, 8.38, 0.22);

  // Neck column + main sculpted cranium & jaw
  addInkedMesh(head, new THREE.CylinderGeometry(0.54, 0.62, 0.8, 10), stoneCol, {
    position: [0, -0.92, -0.04],
    outline: 0.022,
    outlineColor: ink,
    creases: false,
  });
  addInkedMesh(head, new THREE.SphereGeometry(1.12, 16, 14), lightStone, {
    scale: [0.9, 1.12, 1.06],
    map: stoneTex,
    outline: 0.032,
    outlineColor: ink,
    creases: false,
  });
  // Carved jaw/chin wedge + straight anime nose ridge + shadowed brow recess
  addInkedMesh(head, new THREE.BoxGeometry(0.95, 0.62, 0.92), lightStone, {
    position: [0, -0.58, 0.34],
    rotation: [0.16, 0, 0],
    outline: 0.022,
    outlineColor: ink,
    creaseAngle: 30,
  });
  addInkedMesh(head, new THREE.ConeGeometry(0.19, 0.52, 4), lightStone, {
    position: [0, -0.06, 1.16],
    rotation: [Math.PI * 0.44, Math.PI / 4, 0],
    outline: 0.016,
    outlineColor: ink,
    creaseAngle: 25,
  });
  // Deep carved eye-socket shadow brow bar
  addInkedMesh(head, new THREE.BoxGeometry(1.34, 0.24, 0.34), darkStone, {
    position: [0, 0.24, 0.96],
    outline: 0.015,
    outlineColor: ink,
    creases: false,
  });
  // Subtle stone mouth line
  addInkedMesh(head, new THREE.BoxGeometry(0.46, 0.07, 0.14), darkStone, {
    position: [0, -0.46, 0.98],
    outline: 0,
    creases: false,
  });

  if (isMadara) {
    // MADARA'S MONUMENTAL 14-LOCK SWEEPING SPIKY STONE HAIR MANE (true curved locks, NOT straight cones!)
    const lockSpecs = [
      // Upper sweeping crown spikes
      [[0, 0.82, -0.1], [0, 1.25, -1.55], [0, 0.95, -3.55]],
      [[-0.45, 0.72, -0.1], [-0.75, 1.05, -1.45], [-1.05, 0.68, -3.25]],
      [[0.45, 0.72, -0.1], [0.75, 1.05, -1.45], [1.05, 0.68, -3.25]],
      // Massive mid-mane sweeping backward locks (longest iconic spikes in pubu.png!)
      [[0, 0.38, -0.35], [0, 0.32, -2.25], [0, -0.55, -4.65]],
      [[-0.65, 0.32, -0.3], [-1.05, 0.22, -2.05], [-1.35, -0.55, -4.25]],
      [[0.65, 0.32, -0.3], [1.05, 0.22, -2.05], [1.35, -0.55, -4.25]],
      // Lower cascading mane locks draping down onto the cliff pedestal
      [[0, -0.25, -0.45], [0, -1.05, -2.15], [0, -2.55, -4.15]],
      [[-0.78, -0.22, -0.35], [-1.25, -0.95, -1.95], [-1.45, -2.35, -3.75]],
      [[0.78, -0.22, -0.35], [1.25, -0.95, -1.95], [1.45, -2.35, -3.75]],
      // Outer flare spikes framing silhouette
      [[-0.85, 0.65, -0.2], [-1.42, 0.85, -1.35], [-1.85, 0.35, -2.85]],
      [[0.85, 0.65, -0.2], [1.42, 0.85, -1.35], [1.85, 0.35, -2.85]],
      [[0, 1.02, 0.05], [0, 1.55, -0.95], [0, 1.52, -2.45]],
    ];
    for (const pts of lockSpecs) {
      addInkedMesh(head, createCurvedHairLock(pts, 0.48, 0.05), 0xb9be8d, {
        map: stoneTex,
        outline: 0.032,
        outlineColor: ink,
        creaseAngle: 35,
      });
    }
    // 2 iconic long face-framing stone hair bangs dropping down across Madara's cheeks/chest!
    for (const sx of [-0.72, 0.72]) {
      const bangGeo = createCurvedHairLock(
        [
          [sx * 0.85, 0.78, 0.42],
          [sx * 1.05, -0.35, 0.82],
          [sx * 0.92, -2.15, 0.78],
        ],
        0.34,
        0.06
      );
      addInkedMesh(head, bangGeo, 0xc0c594, {
        map: stoneTex,
        outline: 0.028,
        outlineColor: ink,
        creaseAngle: 32,
      });
    }
  } else {
    // HASHIRAMA'S KONOHA FOREHEAD PROTECTOR HEADBAND & SCULPTED LONG STRAIGHT HAIR
    addInkedMesh(head, new THREE.CylinderGeometry(1.06, 1.09, 0.42, 16), 0x8b9064, {
      position: [0, 0.46, 0.06],
      outline: 0.025,
      outlineColor: ink,
      creases: false,
    });
    // Engraved Leaf Village metal forehead plate!
    addInkedMesh(head, new THREE.BoxGeometry(1.06, 0.38, 0.24), 0xffffff, {
      position: [0, 0.46, 1.06],
      map: headbandTex,
      outline: 0.02,
      outlineColor: ink,
      creaseAngle: 25,
    });
    // Sculpted layered straight hair locks draping gracefully down his back & sides
    for (let i = -2; i <= 2; i += 1) {
      const lx = i * 0.48;
      const hairColGeo = createCurvedHairLock(
        [
          [lx, 0.75, -0.32],
          [lx * 1.15, -0.75, -0.92],
          [lx * 1.25, -2.85, -1.18],
        ],
        0.4,
        0.16
      );
      addInkedMesh(head, hairColGeo, 0xa8ad7d, {
        map: stoneTex,
        outline: 0.028,
        outlineColor: ink,
        creaseAngle: 35,
      });
    }
    // Side hair framing face cleanly
    for (const sx of [-0.76, 0.76]) {
      addInkedMesh(head, new THREE.BoxGeometry(0.32, 1.95, 0.42), 0xb2b786, {
        position: [sx, -0.58, 0.32],
        map: stoneTex,
        outline: 0.022,
        outlineColor: ink,
      });
    }
  }
  g.add(head);

  // 5. ICONIC RAISED 2-FINGER CONFRONTATION SEAL (Tairitsu no In!) — sculpted sleeve, wrist, fist, thumb & 2 tall fingers!
  const sealArm = new THREE.Group();
  sealArm.position.set(isMadara ? 0.68 : -0.68, 5.95, 1.38);

  // Wide carved samurai robe sleeve draping below forearm
  addInkedMesh(sealArm, new THREE.BoxGeometry(1.22, 2.35, 1.35), stoneCol, {
    position: [0, -1.0, -0.18],
    map: stoneTex,
    outline: 0.032,
    outlineColor: ink,
    creaseAngle: 24,
  });
  // Armored wrist bracer (kote)
  addInkedMesh(sealArm, new THREE.CylinderGeometry(0.42, 0.48, 0.55, 10), 0x9aa070, {
    position: [0, 0.16, 0.16],
    outline: 0.022,
    outlineColor: ink,
  });
  // Sculpted palm/fist + curled ring/pinky knuckles + wrapped thumb
  addInkedMesh(sealArm, new THREE.BoxGeometry(0.76, 0.68, 0.68), lightStone, {
    position: [0, 0.66, 0.24],
    outline: 0.024,
    outlineColor: ink,
    creaseAngle: 26,
  });
  // Wrapped stone thumb pressing across curled fingers
  addInkedMesh(sealArm, new THREE.CapsuleGeometry(0.13, 0.36, 5, 8), 0xcfd4a2, {
    position: [isMadara ? -0.12 : 0.12, 0.72, 0.56],
    rotation: [0, 0, isMadara ? -1.1 : 1.1],
    outline: 0.018,
    outlineColor: ink,
    creases: false,
  });
  // TWO TALL UPRIGHT CONFRONTATION SEAL FINGERS (index + middle finger side by side!)
  for (const fx of [-0.14, 0.14]) {
    addInkedMesh(sealArm, new THREE.CapsuleGeometry(0.115, 0.94, 6, 10), 0xd4d9a8, {
      position: [fx, 1.48, 0.22],
      outline: 0.022,
      outlineColor: ink,
      creases: false,
    });
  }
  g.add(sealArm);

  // 6. Lower Arm Holding Carved Stone Scroll / Weapon Hilt across waist (sculpted sleeve + rounded fist)
  const lowerArm = new THREE.Group();
  lowerArm.position.set(isMadara ? -0.58 : 0.58, 3.82, 1.32);
  // Flowing stone sleeve connecting cleanly to torso
  addInkedMesh(lowerArm, new THREE.CylinderGeometry(0.46, 0.54, 1.45, 9), stoneCol, {
    position: [isMadara ? -0.35 : 0.35, 0.42, -0.52],
    rotation: [0.65, 0, isMadara ? 0.48 : -0.48],
    map: stoneTex,
    outline: 0.024,
    outlineColor: ink,
    creases: false,
  });
  // Sculpted fist wrapping around the hilt/scroll
  addInkedMesh(lowerArm, new THREE.SphereGeometry(0.44, 10, 8), lightStone, {
    scale: [1.05, 0.9, 0.95],
    outline: 0.022,
    outlineColor: ink,
    creases: false,
  });
  // Carved cylindrical weapon hilt / ancient scroll held firmly in lower hand
  addInkedMesh(lowerArm, new THREE.CylinderGeometry(0.18, 0.2, 2.05, 10), 0x9da272, {
    rotation: [0.58, 0, isMadara ? -0.42 : 0.42],
    outline: 0.022,
    outlineColor: ink,
  });
  // Ornamental pommel cap on scroll/hilt
  addInkedMesh(lowerArm, new THREE.CylinderGeometry(0.24, 0.24, 0.18, 10), 0xc8cd9b, {
    position: [isMadara ? 0.36 : -0.36, 0.78, 0.44],
    rotation: [0.58, 0, isMadara ? -0.42 : 0.42],
    outline: 0.018,
    outlineColor: ink,
  });
  g.add(lowerArm);

  parent.add(g);
  return g;
}

// Weathered Mossy Stone Gorge Pillar with animated 3D splashing water droplets on top!
function addWaterfallStonePillar(parent, x, topY, z, { stoneTex, seed = 10 }) {
  const g = new THREE.Group();
  const ink = 0x222920;

  // Stacked 3 weathered rock drums for organic sculpted silhouette (NOT a plain cylinder!)
  const baseH = topY + 2.4;
  for (let i = 0; i < 3; i += 1) {
    const segH = baseH / 3;
    const rad = 0.78 - i * 0.04;
    addInkedMesh(g, new THREE.CylinderGeometry(rad, rad * 1.08, segH + 0.08, 8), 0x859082, {
      position: [x + (i === 1 ? 0.04 : 0), -2.4 + segH * (i + 0.5), z],
      rotation: [0, i * 0.4 + seed, 0],
      map: stoneTex,
      outline: 0.026,
      outlineColor: ink,
      creaseAngle: 28,
    });
  }

  // Broad flat mossy weathered tabletop cap
  addInkedMesh(g, new THREE.CylinderGeometry(1.06, 0.78, 0.52, 9), 0x9ca575, {
    position: [x, topY, z],
    map: stoneTex,
    outline: 0.028,
    outlineColor: ink,
    creaseAngle: 24,
  });
  // Green moss crown rim on tabletop edge
  addInkedMesh(g, new THREE.CylinderGeometry(1.08, 1.04, 0.14, 9), 0x678552, {
    position: [x, topY + 0.22, z],
    outline: 0.014,
    outlineColor: ink,
    creases: false,
  });

  // Animated 3D water-spray crown droplets bursting off the top of the pillar!
  const dropCount = 14;
  const dropGeo = new THREE.IcosahedronGeometry(0.16, 0);
  const dropMat = new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.88, depthWrite: false });
  const drops = new THREE.InstancedMesh(dropGeo, dropMat, dropCount);
  const rand = seededRand(seed * 19);
  const dropData = [];
  for (let i = 0; i < dropCount; i += 1) {
    dropData.push({
      ang: (i / dropCount) * Math.PI * 2 + rand() * 0.4,
      rad: 0.25 + rand() * 0.72,
      phase: rand() * Math.PI * 2,
      speed: 5.5 + rand() * 3.5,
      hMax: 0.45 + rand() * 0.55,
    });
  }
  g.add(drops);
  parent.add(g);

  const dummy = new THREE.Object3D();
  return (t) => {
    for (let i = 0; i < dropCount; i += 1) {
      const d = dropData[i];
      const cyc = (t * d.speed + d.phase) % (Math.PI);
      const lift = Math.sin(cyc) * d.hMax;
      const spread = d.rad * (0.75 + (cyc / Math.PI) * 0.55);
      dummy.position.set(x + Math.cos(d.ang) * spread, topY + 0.34 + lift, z + Math.sin(d.ang) * spread * 0.65);
      const sc = Math.max(0.15, Math.sin(cyc) * 1.25);
      dummy.scale.set(sc * 1.1, sc * 0.9, sc);
      dummy.updateMatrix();
      drops.setMatrixAt(i, dummy.matrix);
    }
    drops.instanceMatrix.needsUpdate = true;
  };
}

export function buildMapPubu(group) {
  const stoneTex = createLimestoneTexture(71);
  const armorTex = createLamellarArmorTexture();
  const headbandTex = createKonohaHeadbandTexture();
  const sprigTex = createLeafSprigTexture({ inkColor: '#16241b', seed: 303 });

  // 1. Deep turquoise canyon river basin below the battle bridge
  const riverTex = makeCanvasTex(512, 512, (ctx) => {
    ctx.fillStyle = '#257eb0';
    ctx.fillRect(0, 0, 512, 512);
    const rand = seededRand(41);
    for (let i = 0; i < 40; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(180, 232, 255, 0.35)' : 'rgba(20, 74, 118, 0.25)';
      ctx.beginPath();
      ctx.ellipse(rand() * 512, rand() * 512, 42 + rand() * 90, 8 + rand() * 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }, { repeatX: 4, repeatY: 3 });
  const river = new THREE.Mesh(new THREE.PlaneGeometry(120, 85), new THREE.MeshBasicMaterial({ map: riverTex }));
  river.rotation.x = -Math.PI / 2;
  river.position.y = -2.35;
  group.add(river);

  // 2. Foreground Carved Timber & Stone Gorge Bridge Deck (extended forward so bottom edge never exposes empty blue)
  addCarvedGorgeBridge(group, { length: 32, depth: 7.4, zCenter: 1.0 });

  // 2b. Ver 2 Final Valley Bridge Surface & Foreground Dressing (wet mist puddles, moss, battle scars, stone lanterns)
  addGroundContactShadow(group, 0, -2.38, 28, 0.85, { opacity: 0.36, color: '#1b1610' });
  addGroundContactShadow(group, 0, 4.15, 28, 0.9, { opacity: 0.34, color: '#1b1610' });

  // Waterfall spray puddles shimmering along wet outer bridge planks (outside central combat lane)
  addGroundPoolDecal(group, -5.2, -1.75, 2.7, 1.05, { kind: 'puddle', opacity: 0.52, seed: 701 });
  addGroundPoolDecal(group, 4.8, -1.6, 2.4, 0.95, { kind: 'puddle', opacity: 0.48, seed: 702 });
  addGroundPoolDecal(group, 2.2, 2.85, 2.9, 1.1, { kind: 'puddle', opacity: 0.44, seed: 703 });
  addGroundPoolDecal(group, -3.4, 2.65, 2.1, 0.82, { kind: 'puddle', opacity: 0.38, seed: 704 });

  // Etched historical clash gouges on outer bridge planks
  const scarTex = makeCanvasTex(256, 128, (ctx) => {
    ctx.strokeStyle = 'rgba(38, 28, 18, 0.65)';
    ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(28, 32);
    ctx.lineTo(136, 76);
    ctx.lineTo(222, 92);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(64, 96);
    ctx.lineTo(176, 42);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(232, 212, 168, 0.32)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(30, 36);
    ctx.lineTo(136, 80);
    ctx.stroke();
  });
  for (const [sx, sz, rotY] of [
    [-4.3, 1.95, 0.24],
    [5.35, 1.55, -0.35],
  ]) {
    const scar = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 0.9),
      new THREE.MeshBasicMaterial({ map: scarTex, transparent: true, opacity: 0.72, depthWrite: false })
    );
    scar.rotation.x = -Math.PI / 2;
    scar.rotation.z = rotY;
    scar.position.set(sx, 0.017, sz);
    group.add(scar);
  }

  // Moss & cliff-fern tufts clinging along bridge timber joints and stone bollard bases
  addGrassTufts(
    group,
    [
      [-9.0, -2.05, 1.15],
      [-7.1, -2.28, 0.95],
      [-5.6, -2.22, 0.78],
      [5.8, -2.24, 0.82],
      [7.4, -2.26, 0.95],
      [8.9, -2.02, 1.18],
      [-8.6, 3.65, 1.12],
      [-6.8, 3.35, 0.88],
      [-5.4, 3.55, 0.75],
      [5.5, 3.45, 0.8],
      [7.1, 3.5, 0.92],
      [8.7, 3.68, 1.15],
    ],
    {
      color: 0x2f5e36,
      tipColor: 0x5c9652,
      inkColor: 0x182b18,
      height: 0.34,
      seed: 711,
    }
  );

  // Instanced fallen canyon pine leaves & mossy bridge-edge pebbles (1 draw call each)
  addInstancedGroundScatter(group, {
    seed: 712,
    count: 46,
    geometry: 'leaf',
    palette: [0x3d6e42, 0x568a4c, 0x7a9652, 0x4a6938],
    xRange: [-10.5, 10.5],
    zBands: [
      [-2.45, -1.35],
      [1.85, 4.1],
    ],
    scaleRange: [0.65, 1.35],
    yBase: 0.018,
    flat: true,
    name: 'pubu_fallen_leaves',
  });
  addInstancedGroundScatter(group, {
    seed: 713,
    count: 34,
    geometry: 'pebble',
    palette: [0x8b906c, 0x6f7556, 0xa3a882, 0x5a684a],
    xRange: [-10.2, 10.2],
    zBands: [
      [-2.45, -1.65],
      [2.55, 4.15],
    ],
    scaleRange: [0.22, 0.48],
    yBase: 0.016,
    name: 'pubu_bridge_pebbles',
  });

  // Twin weathered mossy stone bridge lanterns framing the outer flanks
  const bridgeLanterns = [
    addStoneLantern(group, -6.45, 2.88, {
      scale: 0.78,
      stoneColor: 0xaab084,
      darkStone: 0x777d56,
      glowColor: 0xffe49e,
      inkColor: 0x222618,
    }),
    addStoneLantern(group, 6.45, 2.88, {
      scale: 0.78,
      stoneColor: 0xaab084,
      darkStone: 0x777d56,
      glowColor: 0xffe49e,
      inkColor: 0x222618,
    }),
  ];

  // Outer-flank Final Valley battle relic: chipped canyon rock + tilted inked kunai stuck into timber deck
  const relicGroup = new THREE.Group();
  relicGroup.position.set(-7.65, 0, 2.48);
  addInkedMesh(relicGroup, createSculptedRockGeo(0.42, { seed: 721, stretchX: 1.25, stretchY: 0.62, stretchZ: 0.95 }), 0x8b9068, {
    position: [0.32, 0.14, 0.16],
    map: stoneTex,
    outline: 0.018,
    outlineColor: 0x222618,
    creaseAngle: 32,
  });
  const kunai = new THREE.Group();
  kunai.position.set(-0.08, 0.14, -0.04);
  kunai.rotation.set(0.18, 0.45, -0.42);
  addInkedMesh(kunai, new THREE.ConeGeometry(0.065, 0.34, 4), 0x4b5563, {
    position: [0, 0.02, 0],
    rotation: [Math.PI, 0, 0],
    outline: 0.01,
    outlineColor: 0x16191f,
    creases: false,
  });
  addInkedMesh(kunai, new THREE.CylinderGeometry(0.024, 0.024, 0.22, 6), 0xefe9db, {
    position: [0, 0.26, 0],
    outline: 0.008,
    outlineColor: 0x222618,
    creases: false,
  });
  addInkedMesh(kunai, new THREE.TorusGeometry(0.055, 0.015, 6, 12), 0x3f4752, {
    position: [0, 0.41, 0],
    outline: 0.006,
    outlineColor: 0x16191f,
    creases: false,
  });
  relicGroup.add(kunai);
  group.add(relicGroup);

  // Foreground mossy canyon rock peeking above the gorge river on the far right flank
  addInkedMesh(group, createSculptedRockGeo(1.15, { seed: 725, stretchX: 1.35, stretchY: 0.72, stretchZ: 1.05 }), 0x7e855c, {
    position: [8.8, -1.55, 5.4],
    map: stoneTex,
    outline: 0.024,
    outlineColor: 0x222618,
    creaseAngle: 30,
  });

  // 3. 3-Layer Animated Anime Waterfall + Churning Base Foam Clouds (crest at y = 4.6 so cobalt sky crowns the top!)
  const waterfall = createAnimeWaterfall(group, { width: 28, height: 8.8, z: -14.2, yBottom: -4.2 });

  // 4. The 3 Iconic Staggered Mossy Stone Pillars Rising from the Waterfall Spray
  const pillarUpdaters = [
    addWaterfallStonePillar(group, -2.75, 1.65, -8.4, { stoneTex, seed: 1 }),
    addWaterfallStonePillar(group, 0.0, 0.95, -7.8, { stoneTex, seed: 2 }),
    addWaterfallStonePillar(group, 2.75, 1.95, -8.4, { stoneTex, seed: 3 }),
  ];

  // 5. Colossal Sculpted MADARA (left) & HASHIRAMA (right) Statues with 2-Finger Confrontation Seal!
  addSculptedWarriorStatue(group, -1, { stoneTex, armorTex, headbandTex, sprigTex });
  addSculptedWarriorStatue(group, 1, { stoneTex, armorTex, headbandTex, sprigTex });

  // 6. Dramatic Outer Gorge Cliff Walls + Volumetric Cliffside Pines Framing the Sky
  for (const sx of [-1, 1]) {
    addInkedMesh(group, createSculptedRockGeo(4.8, { seed: sx < 0 ? 410 : 411, stretchX: 1.35, stretchY: 1.45, stretchZ: 1.0 }), 0x898f64, {
      position: [sx * 13.8, 1.2, -11.4],
      map: stoneTex,
      outline: 0.036,
      outlineColor: 0x222618,
      creaseAngle: 32,
    });
    // Additional cliffside volumetric pine trees framing outer gorge shoulders (clearly visible in sky!)
    addVolumetricTree(group, sx * 10.6, 2.6, -10.8, sprigTex, {
      height: 2.5,
      trunkColor: 0x5c4130,
      shadowHex: 0x1b452f,
      midHex: 0x316e4a,
      highlightHex: 0x5ca36c,
      sprigCount: 54,
      canopyRadius: 1.55,
      leanX: -sx * 0.42,
      seed: sx < 0 ? 420 : 421,
    });
  }

  // 7. High-altitude anime clouds drifting across the bright cobalt Final Valley sky above the waterfall!
  const clouds = addAnimeClouds(group, [
    [-11.0, 7.2, -21, 7.4, 2.6],
    [0.2, 7.9, -23, 8.8, 2.8],
    [11.4, 6.9, -21, 7.0, 2.5],
  ]);

  // 8. Soft painted translucent waterfall mist rising strictly behind the pillars (never blocking fighters!)
  const mist = createSoftMistParticles(group, {
    count: 42,
    area: { x: 15, yMin: -0.6, yMax: 3.6, zMin: -13.2, zMax: -5.4 },
    drift: { x: 0.08, y: 0.72, z: 0.12 },
    size: 0.76,
    opacity: 0.42,
    seed: 303,
  });

  // 8b. Gentle foreground waterfall spray drifting across outer bridge apron (subtle depth, clear center)
  const foreMist = createSoftMistParticles(group, {
    count: 18,
    area: { x: 16, yMin: 0.08, yMax: 0.92, zMin: 2.35, zMax: 4.35 },
    drift: { x: 0.18, y: 0.16, z: 0.06 },
    size: 0.56,
    opacity: 0.2,
    seed: 731,
  });

  return {
    skyGradientCss: 'linear-gradient(180deg, #476bd1 0%, #6489ea 46%, #82c4e8 72%, #2c6e9e 100%)',
    fogColor: 0x78acdf,
    fogNear: 28,
    fogFar: 74,
    keyLightColor: 0xfffbe6,
    keyLightIntensity: 2.55,
    keyLightPos: [7, 16, 12],
    hemiSky: 0xc2ddff,
    hemiGround: 0x4d5940,
    hemiIntensity: 1.25,
    update(dt, t) {
      waterfall.update(dt, t);
      mist.update(dt, t);
      foreMist.update(dt, t);
      riverTex.offset.y -= dt * 0.18;
      for (const fn of pillarUpdaters) fn(t);
      bridgeLanterns.forEach((l, idx) => {
        const pulse = 0.92 + Math.sin(t * 4.2 + idx * 1.9) * 0.08;
        l.fireCore.scale.setScalar(pulse);
      });
      clouds.children.forEach((c) => {
        c.position.x = ((c.position.x + dt * 0.04 + 26) % 52) - 26;
      });
    },
  };
}
