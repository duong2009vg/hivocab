// src/components/arena3d/maps/mapJingyantin.js
// Map 2: Tĩnh Linh Đình — Seireitei (Faithful 3D Cel-Shaded Reconstruction of jingyantin.png)
// Expanded wide-vista Soul Society architecture:
// - Wide lavender-silver diamond stone courtyard paving
// - Seireitei white plaster fortress wall with charcoal kawara coping & wooden wall vents
// - Left blue studded double-door gatehouse with curved sori roof & exposed taruki rafters
// - Right complete golden-roofed Seireitei corner pavilion building (wall, timber columns, windows & sori roof — zero floating roofs!)
// - Multi-layered boundless Seireitei cityscape stretching into the horizon (barracks, timber keep, noble mansions,
//   stepped tiled roofs, silver-white curved spires & twin distant watch-tower obelisks!)
// - Signature cream-stone pillar clamped with 2 riveted steel bands & timber cap
import * as THREE from 'three';
import { addInkedMesh, createCelMaterial, makeCanvasTex, seededRand } from '../art/toonPipeline.js';
import { createSoriRoofGeo } from '../art/archLib.js';
import { addAnimeClouds } from '../art/waterSkyLib.js';
import { createWeatherParticles } from '../art/foliageLib.js';
import {
  addGrassTufts,
  addGroundContactShadow,
  addInstancedGroundScatter,
  addStoneCurbRow,
  addStoneLantern,
} from '../art/groundLib.js';

// Ornate inlaid Seireitei courtyard stone medallion centered beneath the fighting zone
function createSeireiteiMedallionTex() {
  return makeCanvasTex(512, 512, (ctx) => {
    const c = 256;
    // Outer stone border ring
    ctx.strokeStyle = '#6f6a8a';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(c, c, 232, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(c, c, 218, 0, Math.PI * 2);
    ctx.stroke();

    // Inner stone ring + radial flagstone joints
    ctx.strokeStyle = '#7f7a9c';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(c, c, 148, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * 148, c + Math.sin(a) * 148);
      ctx.lineTo(c + Math.cos(a) * 232, c + Math.sin(a) * 232);
      ctx.stroke();
    }

    // Center diamond crest + subtle weathered stone hairline cracks
    ctx.fillStyle = 'rgba(145, 140, 178, 0.22)';
    ctx.beginPath();
    ctx.moveTo(c, c - 92);
    ctx.lineTo(c + 92, c);
    ctx.lineTo(c, c + 92);
    ctx.lineTo(c - 92, c);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#6e698a';
    ctx.lineWidth = 5;
    ctx.stroke();

    // Fine battle-worn crack lines across tiles
    ctx.strokeStyle = 'rgba(65, 60, 86, 0.45)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(148, 170);
    ctx.lineTo(180, 198);
    ctx.lineTo(174, 224);
    ctx.moveTo(352, 312);
    ctx.lineTo(318, 336);
    ctx.lineTo(334, 366);
    ctx.stroke();
  });
}

function createSeireiteiCourtyardTex() {
  return makeCanvasTex(512, 512, (ctx) => {
    ctx.fillStyle = '#c8c4dc';
    ctx.fillRect(0, 0, 512, 512);

    const step = 64;
    for (let y = -step; y <= 512 + step; y += step) {
      for (let x = -step; x <= 512 + step; x += step) {
        const cx = x + step / 2;
        const cy = y + step / 2;
        ctx.fillStyle = ((x / step + y / step) & 1) === 0 ? '#d2cee4' : '#c4c0d8';
        ctx.beginPath();
        ctx.moveTo(cx, y + 3);
        ctx.lineTo(x + step - 3, cy);
        ctx.lineTo(cx, y + step - 3);
        ctx.lineTo(x + 3, cy);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 4, cy);
        ctx.lineTo(cx, y + 4);
        ctx.lineTo(x + step - 4, cy);
        ctx.stroke();

        ctx.strokeStyle = '#8b86a6';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(cx, y);
        ctx.lineTo(x + step, cy);
        ctx.lineTo(cx, y + step);
        ctx.lineTo(x, cy);
        ctx.closePath();
        ctx.stroke();

        ctx.strokeStyle = 'rgba(135, 130, 165, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 13);
        ctx.lineTo(cx + 15, cy);
        ctx.lineTo(cx, cy + 13);
        ctx.lineTo(cx - 15, cy);
        ctx.closePath();
        ctx.stroke();
      }
    }
  }, { repeatX: 8, repeatY: 5 });
}

function createKawaraTileTex({ base = '#585b68', rib = '#868a9a', groove = '#2b2d36', repeatX = 4, repeatY = 2 } = {}) {
  return makeCanvasTex(256, 256, (ctx) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 256);

    for (let x = 0; x < 256; x += 24) {
      ctx.fillStyle = rib;
      ctx.fillRect(x + 3, 0, 7, 256);
      ctx.fillStyle = groove;
      ctx.fillRect(x, 0, 3, 256);
      ctx.fillRect(x + 21, 0, 3, 256);
    }
    for (let y = 0; y < 256; y += 32) {
      ctx.fillStyle = 'rgba(20, 22, 30, 0.45)';
      ctx.fillRect(0, y, 256, 4);
      ctx.fillStyle = 'rgba(235, 240, 255, 0.28)';
      ctx.fillRect(0, y + 4, 256, 2);
    }
    ctx.fillStyle = rib;
    ctx.strokeStyle = groove;
    ctx.lineWidth = 2.5;
    for (let x = 12; x < 256; x += 24) {
      ctx.beginPath();
      ctx.arc(x, 244, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }, { repeatX, repeatY });
}

function createWhitePlasterTex(seed = 51) {
  const rand = seededRand(seed);
  return makeCanvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#f0f0f4';
    ctx.fillRect(0, 0, 256, 256);
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(130, 134, 152, 0.25)');
    g.addColorStop(0.18, 'rgba(255, 255, 255, 0)');
    g.addColorStop(0.84, 'rgba(255, 255, 255, 0)');
    g.addColorStop(1, 'rgba(125, 122, 145, 0.3)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 65; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(165, 166, 182, 0.16)' : 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(rand() * 256, rand() * 256, 6 + rand() * 20, 4 + rand() * 14);
    }
  });
}

function createBlueGateDoorTex() {
  return makeCanvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#2d578f';
    ctx.fillRect(0, 0, 256, 256);

    for (const dx of [6, 132]) {
      ctx.fillStyle = '#3665a4';
      ctx.fillRect(dx, 8, 118, 240);
      ctx.strokeStyle = '#182f52';
      ctx.lineWidth = 5;
      ctx.strokeRect(dx, 8, 118, 240);

      ctx.strokeStyle = '#1d3963';
      ctx.lineWidth = 4;
      ctx.strokeRect(dx + 14, 24, 90, 96);
      ctx.beginPath();
      ctx.moveTo(dx + 59, 36);
      ctx.lineTo(dx + 92, 72);
      ctx.lineTo(dx + 59, 108);
      ctx.lineTo(dx + 26, 72);
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = '#2a4f84';
      ctx.fillRect(dx + 14, 134, 90, 96);
      ctx.strokeRect(dx + 14, 134, 90, 96);
      for (let r = 0; r < 4; r += 1) {
        for (let c = 0; c < 4; c += 1) {
          ctx.fillStyle = '#5c8ed0';
          ctx.beginPath();
          ctx.arc(dx + 27 + c * 21, 149 + r * 22, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#172c4d';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
    }
    ctx.fillStyle = '#132440';
    ctx.fillRect(125, 0, 6, 256);
  });
}

function createCreamPillarTex() {
  const rand = seededRand(88);
  return makeCanvasTex(256, 512, (ctx) => {
    const grad = ctx.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0, '#e3ca95');
    grad.addColorStop(0.28, '#f8e5b8');
    grad.addColorStop(0.75, '#f2daaa');
    grad.addColorStop(1, '#cba96d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 512);

    for (let i = 0; i < 140; i += 1) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(155, 118, 62, 0.26)' : 'rgba(255, 250, 232, 0.4)';
      ctx.fillRect(rand() * 256, rand() * 512, 3 + rand() * 6, 3 + rand() * 6);
    }
  });
}

// Steep curved silver-white Seireitei Soul Society spire roof
function addSeireiteiSpire(parent, x, yBase, z, { width = 3.2, height = 3.6, tint = 0xc9d7f0 } = {}) {
  const g = new THREE.Group();
  g.position.set(x, yBase, z);
  const ink = 0x455373;

  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.56, 0);
  shape.quadraticCurveTo(-width * 0.14, height * 0.42, 0, height);
  shape.quadraticCurveTo(width * 0.14, height * 0.42, width * 0.56, 0);
  shape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.9, bevelEnabled: false });
  extrudeGeo.center();
  addInkedMesh(g, extrudeGeo, tint, {
    position: [0, height * 0.48, 0],
    outline: 0.02,
    outlineColor: ink,
    creaseColor: ink,
    creaseAngle: 32,
  });

  addInkedMesh(g, new THREE.BoxGeometry(width * 0.72, 2.4, 1.15), 0xdce6f7, {
    position: [0, -1.0, 0],
    outline: 0.018,
    outlineColor: ink,
    creaseColor: ink,
  });
  addInkedMesh(g, new THREE.BoxGeometry(0.32, 0.68, 0.12), 0x6780ad, {
    position: [0, 0.62, 0.48],
    outline: 0.012,
    outlineColor: ink,
    creases: false,
  });

  addInkedMesh(g, new THREE.CylinderGeometry(0.04, 0.08, 1.1, 6), 0xf4f8ff, {
    position: [0, height + 0.42, 0],
    outline: 0.014,
    outlineColor: ink,
    creases: false,
  });
  for (const ry of [0.15, 0.42, 0.68]) {
    addInkedMesh(g, new THREE.BoxGeometry(0.34 - ry * 0.18, 0.08, 0.12), 0xf4f8ff, {
      position: [0, height + ry, 0],
      outline: 0.01,
      outlineColor: ink,
      creases: false,
    });
  }

  parent.add(g);
  return g;
}

// Reusable Seireitei background noble house / compound hall for endless cityscape depth!
function addSeireiteiBgHall(parent, x, yBase, z, {
  w = 5.4,
  h = 2.6,
  d = 2.8,
  roofH = 1.05,
  wallCol = 0xebedf5,
  roofCol = 0x697085,
  roofTex = null,
  twoStory = false,
} = {}) {
  const g = new THREE.Group();
  g.position.set(x, yBase, z);
  const ink = 0x3b4154;

  // Main white plaster hall body
  addInkedMesh(g, new THREE.BoxGeometry(w, h, d), wallCol, {
    position: [0, h / 2, 0],
    outline: 0.018,
    outlineColor: ink,
    creaseColor: 0x63697d,
  });
  // Horizontal wooden trim belt & shuttered windows
  addInkedMesh(g, new THREE.BoxGeometry(w + 0.08, 0.16, d + 0.08), 0x8a6948, {
    position: [0, h * 0.42, 0],
    outline: 0,
    creases: false,
  });
  const winCount = Math.max(2, Math.floor(w / 1.7));
  for (let i = 0; i < winCount; i += 1) {
    const wx = -w * 0.34 + (winCount > 1 ? (i / (winCount - 1)) * w * 0.68 : 0);
    addInkedMesh(g, new THREE.BoxGeometry(0.46, 0.54, 0.1), 0x5c4738, {
      position: [wx, h * 0.68, d / 2 + 0.04],
      outline: 0,
      creases: false,
    });
  }

  // Sweeping sori roof
  const rGeo = createSoriRoofGeo(w + 0.9, d + 0.8, roofH, 8);
  addInkedMesh(g, rGeo, roofTex ? 0xffffff : roofCol, {
    position: [0, h - 0.04, 0],
    map: roofTex,
    outline: 0.02,
    outlineColor: ink,
    creaseAngle: 28,
  });

  if (twoStory) {
    const uW = w * 0.66;
    const uH = h * 0.68;
    const uD = d * 0.72;
    addInkedMesh(g, new THREE.BoxGeometry(uW, uH, uD), 0xf3f5fc, {
      position: [0, h + roofH * 0.65 + uH / 2 - 0.2, 0],
      outline: 0.018,
      outlineColor: ink,
      creaseColor: 0x63697d,
    });
    const topGeo = createSoriRoofGeo(uW + 0.85, uD + 0.75, roofH * 0.85, 8);
    addInkedMesh(g, topGeo, roofTex ? 0xffffff : roofCol, {
      position: [0, h + roofH * 0.65 + uH - 0.24, 0],
      map: roofTex,
      outline: 0.02,
      outlineColor: ink,
      creaseAngle: 28,
    });
  }

  parent.add(g);
  return g;
}

export function buildMapJingyantin(group) {
  const courtyardTex = createSeireiteiCourtyardTex();
  const plasterTex = createWhitePlasterTex(51);
  const darkRoofTex = createKawaraTileTex({ base: '#555966', rib: '#8d92a4', groove: '#282b34', repeatX: 5, repeatY: 2 });
  const gateRoofTex = createKawaraTileTex({ base: '#4c505c', rib: '#878c9e', groove: '#22252e', repeatX: 3, repeatY: 2 });
  const goldRoofTex = createKawaraTileTex({ base: '#9e7028', rib: '#d6a44b', groove: '#472f0e', repeatX: 3, repeatY: 2 });
  const blueDoorTex = createBlueGateDoorTex();
  const creamPillarTex = createCreamPillarTex();
  const ink = 0x262934;

  // 1. Wide Lavender-Silver Diamond Stone Courtyard Floor (spacious wide vista!)
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(66, 44),
    createCelMaterial(0xffffff, { map: courtyardTex, bands: 2 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -5.5);
  floor.receiveShadow = true;
  group.add(floor);

  for (const [px, pz, r] of [[7.6, -5.0, 0.14], [7.92, -4.85, 0.11], [8.15, -5.08, 0.12], [4.1, -5.4, 0.09]]) {
    addInkedMesh(group, new THREE.DodecahedronGeometry(r, 0), 0x626675, {
      position: [px, r * 0.55, pz],
      outline: 0.012,
      outlineColor: ink,
      creases: false,
    });
  }

  // 2. Seireitei White Plaster Perimeter Fortress Wall (pushed to z = -7.8 for a wide, open panoramic view!)
  const wallZ = -7.8;
  addInkedMesh(group, new THREE.BoxGeometry(44, 2.05, 0.72), 0xffffff, {
    position: [0, 1.025, wallZ],
    map: plasterTex,
    outline: 0.022,
    outlineColor: ink,
    creaseColor: 0x525668,
  });
  addInkedMesh(group, new THREE.BoxGeometry(44.2, 0.26, 0.84), 0xa19eb4, {
    position: [0, 0.13, wallZ],
    outline: 0.016,
    outlineColor: ink,
    creases: false,
  });
  addInkedMesh(group, new THREE.BoxGeometry(44.4, 0.15, 1.05), 0x5c422c, {
    position: [0, 2.02, wallZ + 0.05],
    outline: 0.014,
    outlineColor: ink,
    creases: false,
  });
  addInkedMesh(group, new THREE.BoxGeometry(44.6, 0.38, 1.28), 0xffffff, {
    position: [0, 2.26, wallZ + 0.08],
    map: darkRoofTex,
    outline: 0.02,
    outlineColor: ink,
    creaseColor: ink,
  });
  for (const vx of [-3.6, -2.2, 3.8, 5.4, 7.1]) {
    addInkedMesh(group, new THREE.BoxGeometry(0.34, 0.44, 0.12), 0x7a5738, {
      position: [vx, 1.22, wallZ + 0.36],
      outline: 0.012,
      outlineColor: ink,
    });
    addInkedMesh(group, new THREE.BoxGeometry(0.2, 0.3, 0.06), 0x3b3540, {
      position: [vx, 1.22, wallZ + 0.42],
      outline: 0,
      creases: false,
    });
  }

  // 3. LEFT STUDDED BLUE-DOOR GATEHOUSE (x = -7.0, z = -7.2)
  const gate = new THREE.Group();
  gate.position.set(-7.0, 0, -7.2);
  for (const px of [-1.68, 1.68]) {
    addInkedMesh(gate, new THREE.BoxGeometry(1.14, 2.15, 1.18), 0xffffff, {
      position: [px, 1.075, 0],
      map: plasterTex,
      outline: 0.022,
      outlineColor: ink,
      creaseColor: 0x4b4e5e,
    });
    addInkedMesh(gate, new THREE.BoxGeometry(0.4, 0.58, 0.14), 0xdadce6, {
      position: [px, 1.18, 0.6],
      outline: 0.014,
      outlineColor: ink,
    });
    for (const bx of [-0.09, 0, 0.09]) {
      addInkedMesh(gate, new THREE.BoxGeometry(0.05, 0.44, 0.08), 0x353844, {
        position: [px + bx, 1.18, 0.66],
        outline: 0,
        creases: false,
      });
    }
  }
  addInkedMesh(gate, new THREE.BoxGeometry(4.5, 0.38, 1.22), 0xf2f2f6, {
    position: [0, 2.02, 0],
    outline: 0.02,
    outlineColor: ink,
  });
  for (const jx of [-1.02, 1.02]) {
    addInkedMesh(gate, new THREE.BoxGeometry(0.22, 1.95, 0.26), 0x6b472b, {
      position: [jx, 0.98, 0.54],
      outline: 0.014,
      outlineColor: ink,
    });
  }
  addInkedMesh(gate, new THREE.BoxGeometry(2.2, 0.15, 0.78), 0x9c8266, {
    position: [0, 0.075, 0.28],
    outline: 0.014,
    outlineColor: ink,
  });
  addInkedMesh(gate, new THREE.BoxGeometry(1.88, 1.82, 0.18), 0xffffff, {
    position: [0, 0.98, 0.22],
    map: blueDoorTex,
    outline: 0.016,
    outlineColor: ink,
  });
  for (let rx = -2.2; rx <= 2.2; rx += 0.38) {
    addInkedMesh(gate, new THREE.BoxGeometry(0.09, 0.11, 0.46), 0x6e4a2d, {
      position: [rx, 2.16, 0.6],
      outline: 0,
      creases: false,
    });
  }
  const gateRoof = createSoriRoofGeo(5.3, 2.45, 1.05, 12);
  addInkedMesh(gate, gateRoof, 0xffffff, {
    position: [0, 2.2, 0.08],
    map: gateRoofTex,
    outline: 0.022,
    outlineColor: ink,
    creaseColor: ink,
    creaseAngle: 24,
  });
  addInkedMesh(gate, new THREE.BoxGeometry(3.3, 0.22, 0.26), 0x7b8092, {
    position: [0, 3.3, 0.08],
    outline: 0.018,
    outlineColor: ink,
  });
  group.add(gate);

  // 4. COMPLETE RIGHT GOLDEN-ROOFED SEIREITEI CORNER PAVILION (x = +10.6, z = -7.3 — full building, ZERO floating roof!)
  const rightPavilion = new THREE.Group();
  rightPavilion.name = 'seireitei_right_pavilion';
  rightPavilion.position.set(10.6, 0, -7.3);
  // Stone plinth foundation
  addInkedMesh(rightPavilion, new THREE.BoxGeometry(4.8, 0.38, 3.6), 0x9592a8, {
    position: [0, 0.19, 0],
    outline: 0.018,
    outlineColor: ink,
  });
  // Lower white plaster story + timber framing
  addInkedMesh(rightPavilion, new THREE.BoxGeometry(4.4, 2.15, 3.2), 0xffffff, {
    position: [0, 1.44, 0],
    map: plasterTex,
    outline: 0.022,
    outlineColor: ink,
    creaseColor: 0x525668,
  });
  // Dark corner timber posts & lattice windows
  for (const cx of [-2.12, -0.75, 0.75, 2.12]) {
    addInkedMesh(rightPavilion, new THREE.BoxGeometry(0.22, 2.18, 0.22), 0x6b472b, {
      position: [cx, 1.45, 1.56],
      outline: 0.014,
      outlineColor: ink,
    });
  }
  for (const wx of [-1.42, 0, 1.42]) {
    addInkedMesh(rightPavilion, new THREE.BoxGeometry(0.86, 0.96, 0.14), 0x5e3e24, {
      position: [wx, 1.45, 1.62],
      outline: 0.014,
      outlineColor: ink,
    });
    addInkedMesh(rightPavilion, new THREE.BoxGeometry(0.68, 0.78, 0.08), 0x2a1f1b, {
      position: [wx, 1.45, 1.68],
      outline: 0,
      creases: false,
    });
  }
  // Mid dark kawara veranda skirt roof
  addInkedMesh(rightPavilion, createSoriRoofGeo(5.3, 4.0, 0.7, 10), 0xffffff, {
    position: [0, 2.48, 0.08],
    map: gateRoofTex,
    outline: 0.02,
    outlineColor: ink,
    creaseAngle: 26,
  });
  // Upper golden-trimmed timber story resting solidly on top of lower story
  addInkedMesh(rightPavilion, new THREE.BoxGeometry(3.7, 1.48, 2.65), 0xf6f5fa, {
    position: [0, 3.55, -0.05],
    map: plasterTex,
    outline: 0.02,
    outlineColor: ink,
    creaseColor: 0x525668,
  });
  for (const wx of [-0.95, 0.95]) {
    addInkedMesh(rightPavilion, new THREE.BoxGeometry(0.76, 0.74, 0.12), 0x704b29, {
      position: [wx, 3.52, 1.3],
      outline: 0.012,
      outlineColor: ink,
    });
  }
  // Exposed timber rafters under golden upper roof
  for (let rx = -2.1; rx <= 2.1; rx += 0.42) {
    addInkedMesh(rightPavilion, new THREE.BoxGeometry(0.09, 0.1, 0.42), 0x6b451f, {
      position: [rx, 4.24, 1.38],
      outline: 0,
      creases: false,
    });
  }
  // Ornate Golden-Bronze Curved Sori Pavilion Roof + Ridge Cap!
  addInkedMesh(rightPavilion, createSoriRoofGeo(5.2, 3.8, 1.18, 12), 0xffffff, {
    position: [0, 4.26, -0.02],
    map: goldRoofTex,
    outline: 0.024,
    outlineColor: 0x3b2710,
    creaseColor: 0x543816,
    creaseAngle: 24,
  });
  addInkedMesh(rightPavilion, new THREE.BoxGeometry(3.0, 0.22, 0.28), 0xd4a448, {
    position: [0, 5.48, -0.02],
    outline: 0.016,
    outlineColor: 0x3b2710,
  });
  group.add(rightPavilion);

  // 5. CENTER INNER PORTCULLIS GATE + WOODEN PLACARD + BALUSTRADE (x = 0.0, z = -7.35)
  const centerGate = new THREE.Group();
  centerGate.position.set(0.0, 0, -7.35);
  addInkedMesh(centerGate, new THREE.BoxGeometry(5.4, 2.45, 1.05), 0xffffff, {
    position: [0, 1.225, 0],
    map: plasterTex,
    outline: 0.022,
    outlineColor: ink,
    creaseColor: 0x4b4e5e,
  });
  addInkedMesh(centerGate, new THREE.BoxGeometry(1.88, 1.85, 0.22), 0x2c2832, {
    position: [0.32, 0.94, 0.48],
    outline: 0,
    creases: false,
  });
  for (let bx = -0.48; bx <= 1.12; bx += 0.22) {
    addInkedMesh(centerGate, new THREE.BoxGeometry(0.075, 1.8, 0.14), 0x736f7d, {
      position: [bx, 0.94, 0.56],
      outline: 0.008,
      outlineColor: ink,
      creases: false,
    });
  }
  addInkedMesh(centerGate, new THREE.BoxGeometry(1.24, 0.62, 0.12), 0xa87644, {
    position: [-1.48, 1.45, 0.56],
    outline: 0.014,
    outlineColor: ink,
  });
  addInkedMesh(centerGate, new THREE.BoxGeometry(6.1, 0.42, 1.55), 0xffffff, {
    position: [0, 2.6, 0.14],
    map: darkRoofTex,
    outline: 0.022,
    outlineColor: ink,
  });
  addInkedMesh(centerGate, new THREE.BoxGeometry(5.4, 0.12, 0.16), 0x87603a, {
    position: [0, 3.34, 0.52],
    outline: 0.012,
    outlineColor: ink,
  });
  for (let rx = -2.5; rx <= 2.5; rx += 0.34) {
    addInkedMesh(centerGate, new THREE.BoxGeometry(0.08, 0.52, 0.1), 0x7d5634, {
      position: [rx, 3.06, 0.52],
      outline: 0,
      creases: false,
    });
  }
  group.add(centerGate);

  // 6. LEFT 2-STORY WHITE SEIREITEI BARRACKS HALL (x = -8.4, z = -11.0)
  const barracks = new THREE.Group();
  barracks.position.set(-8.4, 0, -11.0);
  addInkedMesh(barracks, new THREE.BoxGeometry(10.8, 2.55, 3.1), 0xae8453, {
    position: [0, 1.28, 0],
    outline: 0.022,
    outlineColor: ink,
    creaseColor: 0x5e4124,
  });
  addInkedMesh(barracks, createSoriRoofGeo(11.6, 3.5, 0.72, 10), 0xffffff, {
    position: [0, 2.52, 0.18],
    map: darkRoofTex,
    outline: 0.02,
    outlineColor: ink,
    creaseAngle: 26,
  });
  addInkedMesh(barracks, new THREE.BoxGeometry(10.0, 1.95, 2.7), 0xf6f6fa, {
    position: [0, 3.7, -0.1],
    map: plasterTex,
    outline: 0.022,
    outlineColor: ink,
    creaseColor: 0x62667a,
  });
  for (const wx of [-3.2, 0, 3.2]) {
    addInkedMesh(barracks, new THREE.BoxGeometry(1.0, 0.76, 0.24), 0xdadce6, {
      position: [wx, 3.66, 1.32],
      outline: 0.016,
      outlineColor: ink,
    });
    addInkedMesh(barracks, new THREE.BoxGeometry(1.2, 0.16, 0.32), 0xbec1d0, {
      position: [wx, 4.08, 1.36],
      outline: 0.014,
      outlineColor: ink,
    });
    addInkedMesh(barracks, new THREE.BoxGeometry(0.42, 0.48, 0.08), 0x454958, {
      position: [wx, 3.62, 1.44],
      outline: 0,
      creases: false,
    });
  }
  addInkedMesh(barracks, createSoriRoofGeo(11.2, 3.4, 0.88, 10), 0xffffff, {
    position: [0, 4.65, 0.0],
    map: darkRoofTex,
    outline: 0.022,
    outlineColor: ink,
    creaseAngle: 24,
  });
  group.add(barracks);

  // 7. TOWERING CENTRAL SEIREITEI TIMBER-FRAMED PALACE KEEP (x = -0.35, z = -11.6)
  const keep = new THREE.Group();
  keep.position.set(-0.35, 0, -11.6);
  addInkedMesh(keep, new THREE.BoxGeometry(4.2, 6.2, 3.4), 0xf4f4f8, {
    position: [0, 3.1, 0],
    map: plasterTex,
    outline: 0.024,
    outlineColor: ink,
    creaseColor: 0x5c6074,
  });
  for (const cx of [-1.76, 1.76]) {
    addInkedMesh(keep, new THREE.BoxGeometry(0.3, 6.25, 0.22), 0x7b5332, {
      position: [cx, 3.12, 1.66],
      outline: 0.015,
      outlineColor: ink,
    });
  }
  for (const by of [3.65, 4.88, 6.05]) {
    addInkedMesh(keep, new THREE.BoxGeometry(3.9, 0.22, 0.22), 0x7b5332, {
      position: [0, by, 1.68],
      outline: 0.014,
      outlineColor: ink,
    });
  }
  for (const [wx, wy] of [[-0.62, 3.08], [0.62, 3.08], [0, 4.22]]) {
    addInkedMesh(keep, new THREE.BoxGeometry(0.54, 0.7, 0.16), 0x5c3c24, {
      position: [wx, wy, 1.68],
      outline: 0.012,
      outlineColor: ink,
    });
    addInkedMesh(keep, new THREE.BoxGeometry(0.38, 0.54, 0.08), 0x261a12, {
      position: [wx, wy, 1.74],
      outline: 0,
      creases: false,
    });
  }
  const diamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.48, 0),
    createCelMaterial(0xdcdde8, { bands: 2 })
  );
  diamond.scale.set(1.25, 0.65, 0.28);
  diamond.position.set(0, 5.44, 1.74);
  keep.add(diamond);
  group.add(keep);

  // 8. BOUNDLESS MULTI-LAYERED SEIREITEI BACKGROUND CITYSCAPE (creates endless Soul Society depth!)
  // Mid-background noble compounds right behind the wall (z = -12.8 .. -15.5)
  addSeireiteiBgHall(group, 5.2, 0.0, -12.6, { w: 5.2, h: 2.55, d: 2.6, roofH: 0.95, roofTex: darkRoofTex });
  addSeireiteiBgHall(group, 14.8, 0.0, -12.4, { w: 5.6, h: 2.8, d: 2.8, roofH: 1.05, roofTex: darkRoofTex, twoStory: true });
  addSeireiteiBgHall(group, -15.6, 0.0, -13.2, { w: 6.2, h: 2.9, d: 3.0, roofH: 1.0, roofTex: darkRoofTex, twoStory: true });

  // Deeper third-layer Seireitei rooftops & palace compounds stretching to the horizon (z = -17.5 .. -24.5)
  addSeireiteiBgHall(group, -12.4, 0.2, -18.5, { w: 7.4, h: 3.2, d: 3.0, roofH: 1.1, wallCol: 0xdfe7f6, roofCol: 0x7685a3, twoStory: true });
  addSeireiteiBgHall(group, -5.8, 0.2, -19.2, { w: 5.8, h: 3.1, d: 2.8, roofH: 1.05, wallCol: 0xdce6f7, roofCol: 0x7f8eab });
  addSeireiteiBgHall(group, 2.8, 0.2, -18.8, { w: 6.2, h: 3.0, d: 2.8, roofH: 1.05, wallCol: 0xdfe8f8, roofCol: 0x7a89a8, twoStory: true });
  addSeireiteiBgHall(group, 9.8, 0.2, -19.6, { w: 6.8, h: 3.1, d: 3.0, roofH: 1.1, wallCol: 0xdce6f7, roofCol: 0x7988a8 });
  addSeireiteiBgHall(group, 17.5, 0.2, -20.0, { w: 6.4, h: 3.2, d: 2.8, roofH: 1.05, wallCol: 0xdce6f7, roofCol: 0x7988a8 });

  // Far horizon silhouette layer (z = -24.5 .. -27.5 — fades gently into azure sky haze for boundless feel!)
  for (const [hx, hw, hh] of [[-18, 6.5, 3.8], [-9.2, 7.2, 4.2], [-1.5, 6.2, 4.0], [6.2, 7.0, 4.1], [14.0, 6.8, 4.0]]) {
    addSeireiteiBgHall(group, hx, 0.4, -25.2, { w: hw, h: hh, d: 2.6, roofH: 1.15, wallCol: 0xcbe0fa, roofCol: 0x8ea9d4 });
  }

  // Iconic Steep Curved Silver-White Seireitei Spires & Distant Watch-Tower Obelisks
  addSeireiteiSpire(group, -3.55, 2.95, -14.8, { width: 3.2, height: 3.0 });
  addSeireiteiSpire(group, 3.65, 2.35, -15.0, { width: 3.1, height: 2.9 });
  addSeireiteiSpire(group, -11.4, 3.3, -22.2, { width: 3.0, height: 3.2, tint: 0xd4e2fa });
  addSeireiteiSpire(group, 12.2, 3.1, -22.5, { width: 3.0, height: 3.1, tint: 0xd4e2fa });

  // Distant stone bell-cap behind left barracks
  addInkedMesh(group, new THREE.ConeGeometry(1.08, 1.0, 4), 0xc7bfc6, {
    position: [-5.8, 5.65, -15.8],
    rotation: [0, Math.PI / 4, 0],
    outline: 0.018,
    outlineColor: 0x55586c,
  });

  // Twin tall slender Soul Society watch-tower obelisks on the right horizon
  for (const [tx, th, tz] of [[6.8, 5.2, -16.2], [8.5, 4.0, -16.6]]) {
    addInkedMesh(group, new THREE.BoxGeometry(0.74, th, 0.74), 0xb7c5e2, {
      position: [tx, th / 2, tz],
      outline: 0.016,
      outlineColor: 0x546282,
      creaseColor: 0x6b7b9e,
    });
    addInkedMesh(group, new THREE.BoxGeometry(0.94, 0.82, 0.94), 0x805d60, {
      position: [tx, th + 0.34, tz],
      outline: 0.016,
      outlineColor: 0x3b2c32,
    });
  }

  // 9. SIGNATURE FOREGROUND CREAM-STONE & RIVETED-IRON-BANDED PILLAR (x = +2.35, z = -5.4 — framed behind fighting lane!)
  const pillar = new THREE.Group();
  pillar.name = 'seireitei_iron_pillar';
  pillar.position.set(2.35, 0, -5.4);

  addInkedMesh(pillar, new THREE.BoxGeometry(1.08, 4.65, 1.08), 0xffffff, {
    position: [0, 2.325, 0],
    map: creamPillarTex,
    outline: 0.022,
    outlineColor: 0x332414,
    creaseColor: 0x45321b,
  });
  for (const cy of [1.12, 2.72]) {
    addInkedMesh(pillar, new THREE.BoxGeometry(1.2, 0.66, 1.2), 0x627786, {
      position: [0, cy, 0],
      outline: 0.018,
      outlineColor: 0x1e262e,
      creaseColor: 0x26323c,
    });
    addInkedMesh(pillar, new THREE.BoxGeometry(0.1, 0.66, 0.04), 0x29343e, {
      position: [0, cy, 0.605],
      outline: 0,
      creases: false,
    });
    for (const rx of [-0.44, 0.44]) {
      for (const ry of [-0.19, 0, 0.19]) {
        addInkedMesh(pillar, new THREE.BoxGeometry(0.11, 0.11, 0.08), 0xdce8f2, {
          position: [rx, cy + ry, 0.61],
          outline: 0.008,
          outlineColor: 0x1e262e,
          creases: false,
        });
      }
    }
  }
  addInkedMesh(pillar, new THREE.BoxGeometry(1.22, 0.54, 1.22), 0xc78936, {
    position: [0, 4.88, 0],
    outline: 0.02,
    outlineColor: 0x38220d,
    creaseColor: 0x4d3012,
  });
  // Stepped carved stone plinth grounding the pillar cleanly into the courtyard floor
  addInkedMesh(pillar, new THREE.BoxGeometry(1.52, 0.24, 1.52), 0xa8a4bc, {
    position: [0, 0.12, 0],
    outline: 0.016,
    outlineColor: 0x38344a,
  });
  group.add(pillar);

  // 9b. VER 2 GROUND & FOREGROUND RICHNESS (Seireitei Medallion, Curbs, Stone Lanterns, Moss & Sakura Petals!)
  const medallion = new THREE.Mesh(
    new THREE.PlaneGeometry(6.2, 4.6),
    new THREE.MeshBasicMaterial({
      map: createSeireiteiMedallionTex(),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    })
  );
  medallion.rotation.x = -Math.PI / 2;
  medallion.position.set(0, 0.016, 0.15);
  group.add(medallion);

  // Carved stone drainage curbs separating main fighting court from wall & foreground promenade
  addStoneCurbRow(group, -2.9, -15, 15, {
    blockLen: 1.8,
    height: 0.11,
    depth: 0.28,
    color: 0xa6a2ba,
    altColor: 0x9894ae,
    inkColor: 0x353247,
  });
  addStoneCurbRow(group, 3.15, -15, 15, {
    blockLen: 1.8,
    height: 0.1,
    depth: 0.26,
    color: 0xb0acc4,
    altColor: 0xa19db6,
    inkColor: 0x353247,
  });
  addGroundContactShadow(group, 0, -5.8, 30, 2.2, { opacity: 0.3, color: '#2b283d' });

  // Twin traditional Seireitei Stone Lanterns (Toro) framing the courtyard edges
  const lanternL = addStoneLantern(group, -5.1, 2.45, { scale: 0.92 });
  const lanternR = addStoneLantern(group, 5.25, 2.65, { scale: 0.96 });

  // Subtle moss & grass sprigs peeking between outer courtyard joints
  addGrassTufts(
    group,
    [
      [-5.8, 2.8, 0.72],
      [-4.4, -2.7, 0.65],
      [4.6, -2.75, 0.68],
      [5.9, 2.9, 0.75],
      [-2.1, -2.8, 0.58],
      [3.2, 3.3, 0.62],
    ],
    { color: 0x5c8c58, tipColor: 0x82b87a, inkColor: 0x2c472a, height: 0.26, seed: 221 }
  );

  // Scattered Senbonzakura sakura petals & tiny stone chips resting across the lavender court (1 draw call!)
  addInstancedGroundScatter(group, {
    seed: 233,
    count: 72,
    geometry: 'petal',
    palette: [0xfbcfe8, 0xf9a8d4, 0xfff1f2, 0xf472b6],
    xRange: [-10.5, 10.5],
    zBands: [
      [-2.6, -0.95],
      [1.0, 5.2],
    ],
    scaleRange: [0.85, 1.45],
    flat: true,
    name: 'seireitei_sakura_scatter',
  });

  // 10. Gentle slow-drifting clouds ("gió thổi hiu hiu") + floating reishi & sakura petals
  const clouds = addAnimeClouds(group, [
    [-12.5, 7.2, -26, 6.8, 2.2],
    [8.8, 6.8, -25, 6.2, 2.0],
    [0.8, 8.0, -28, 7.6, 2.2],
  ]);

  const motes = createWeatherParticles(group, {
    count: 38,
    colors: [0xffffff, 0xfbcfe8, 0xe0f2fe, 0xf9a8d4],
    size: [0.14, 0.1, 0.06],
    area: { x: 22, yMin: 0.4, yMax: 5.8, zMin: -10.5, zMax: 3.0 },
    drift: { x: 0.22, y: -0.14, z: 0.04 },
    sway: 0.22,
    opacity: 0.72,
    seed: 505,
  });

  return {
    skyGradientCss: 'linear-gradient(180deg, #1b9bf0 0%, #37b5ff 52%, #9ad9ff 86%, #d6ebff 100%)',
    fogColor: 0x9fdcff,
    fogNear: 26,
    fogFar: 68,
    keyLightColor: 0xfffcf2,
    keyLightIntensity: 2.6,
    keyLightPos: [9, 18, 12],
    hemiSky: 0xd0ecff,
    hemiGround: 0x7e7a96,
    hemiIntensity: 1.35,
    update(dt, t) {
      motes.update(dt, t);
      const glow = 0.88 + Math.sin(t * 4.5) * 0.12;
      lanternL.fireCore.scale.setScalar(glow);
      lanternR.fireCore.scale.setScalar(0.88 + Math.cos(t * 4.2) * 0.12);
      clouds.children.forEach((c, idx) => {
        c.position.x = ((c.position.x + dt * (0.038 + idx * 0.008) + 28) % 56) - 28;
      });
    },
  };
}
