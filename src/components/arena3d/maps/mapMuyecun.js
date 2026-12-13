// src/components/arena3d/maps/mapMuyecun.js
// Map 4: Làng Lá Konoha (Faithful 3D Cel-Shaded Reconstruction of muyecun.png)
// - Sunlit sandy village street with grassy roadside edges
// - Udon & Soba Shop (うどん・そば) with burgundy awning & crimson noren
// - Yamanaka Flower Shop (花) with cyan display glass, 3D flower buckets, silver Konoha water storage tanks,
//   wooden utility pole & drooping catenary power wires
// - Dango Sweet Shop (甘味処 / だんご) with 3 dango roof medallions, giant 3D bowl & red roadside bench
// - Long cedar plank fence with golden-amber compound roof & street yatai ramen cart + glowing red lantern
// - Volumetric 3D cel-shaded Konoha oak trees, multi-layered village skyline & slow-drifting clouds!
import * as THREE from 'three';
import { addInkedMesh, createCelMaterial, makeCanvasTex, seededRand } from '../art/toonPipeline.js';
import { addVolumetricBush, addVolumetricTree, createLeafSprigTexture, createWeatherParticles } from '../art/foliageLib.js';
import { addAnimeClouds } from '../art/waterSkyLib.js';
import { addHokageRockMonument } from '../art/hokageRockLib.js';
import {
  addGrassTufts,
  addGroundContactShadow,
  addGroundPoolDecal,
  addInstancedGroundScatter,
  addSteppingStones,
  addStoneCurbRow,
  addStreetCrateCluster,
  addWheelRuts,
} from '../art/groundLib.js';

// Warm sunlit Konoha village dirt road texture
function createKonohaStreetTex() {
  const rand = seededRand(2026);
  return makeCanvasTex(512, 512, (ctx) => {
    ctx.fillStyle = '#e7cfa0';
    ctx.fillRect(0, 0, 512, 512);
    // Soft sun-baked horizontal road variation
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, 'rgba(182, 146, 94, 0.35)');
    g.addColorStop(0.28, 'rgba(248, 232, 194, 0.28)');
    g.addColorStop(0.75, 'rgba(232, 206, 158, 0.16)');
    g.addColorStop(1, 'rgba(188, 152, 98, 0.3)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 60; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(186, 150, 96, 0.25)' : 'rgba(255, 246, 222, 0.28)';
      ctx.beginPath();
      ctx.ellipse(rand() * 512, rand() * 512, 30 + rand() * 90, 8 + rand() * 18, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Subtle pebble speckles
    for (let i = 0; i < 90; i += 1) {
      ctx.fillStyle = 'rgba(138, 108, 68, 0.26)';
      ctx.fillRect(rand() * 512, rand() * 512, 3, 2);
    }
  }, { repeatX: 5, repeatY: 3 });
}

// Cedar plank fence texture
function createCedarFenceTex() {
  const rand = seededRand(81);
  return makeCanvasTex(512, 256, (ctx) => {
    ctx.fillStyle = '#bc965e';
    ctx.fillRect(0, 0, 512, 256);
    for (let x = 0; x < 512; x += 18) {
      const shade = (x / 18) % 3;
      ctx.fillStyle = shade === 0 ? '#c7a168' : shade === 1 ? '#b28c56' : '#bd975f';
      ctx.fillRect(x + 1, 0, 16, 256);
      ctx.fillStyle = '#5c4223';
      ctx.fillRect(x, 0, 2, 256);
      // Subtle weathered wood grain lines
      ctx.fillStyle = 'rgba(72, 48, 22, 0.24)';
      ctx.fillRect(x + 4 + rand() * 6, rand() * 120, 2, 60 + rand() * 90);
    }
    // Bottom moss & earth shadow along fence base
    const baseGrad = ctx.createLinearGradient(0, 210, 0, 256);
    baseGrad.addColorStop(0, 'rgba(62, 92, 38, 0)');
    baseGrad.addColorStop(1, 'rgba(62, 92, 38, 0.42)');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 210, 512, 46);
  }, { repeatX: 3, repeatY: 1 });
}

// Ribbed tiled roof texture for Konoha shops & golden compound roof
function createKonohaRoofTex(baseHex, ribHex, lineHex, repeatX = 4) {
  return makeCanvasTex(256, 256, (ctx) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 20) {
      ctx.fillStyle = ribHex;
      ctx.fillRect(x + 3, 0, 7, 256);
      ctx.fillStyle = lineHex;
      ctx.fillRect(x, 0, 3, 256);
    }
    for (let y = 0; y < 256; y += 36) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(0, y, 256, 4);
    }
  }, { repeatX, repeatY: 1 });
}

// Crisp Japanese calligraphy signboard texture
function createSignTex(bgHex, borderHex, text, textHex, { fontSize = 54, w = 256, h = 96 } = {}) {
  return makeCanvasTex(w, h, (ctx) => {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 7;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = textHex;
    ctx.font = `bold ${fontSize}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 2);
  });
}

// Yamanaka Flower Shop painted stucco banner (`花` + floral vines!)
function createFlowerBannerTex() {
  return makeCanvasTex(256, 128, (ctx) => {
    ctx.fillStyle = '#eff2cf';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#5e7046';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, 248, 120);

    // Painted green leafy vine scrollwork flanking center calligraphy
    ctx.strokeStyle = '#4b8a42';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(18, 64);
    ctx.quadraticCurveTo(55, 24, 92, 64);
    ctx.moveTo(164, 64);
    ctx.quadraticCurveTo(200, 24, 238, 64);
    ctx.stroke();

    // Hanging basket blobs
    for (const bx of [54, 202]) {
      ctx.fillStyle = '#8f6942';
      ctx.fillRect(bx - 16, 62, 32, 24);
      ctx.fillStyle = '#6ec25a';
      ctx.beginPath();
      ctx.arc(bx, 56, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.arc(bx - 6, 52, 5, 0, Math.PI * 2);
      ctx.arc(bx + 7, 56, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bold painted kanji 花 (Flower)
    ctx.fillStyle = '#6b4228';
    ctx.font = 'bold 72px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('花', 128, 68);
  });
}

// Helper: Silver cylindrical Konoha rooftop water storage tank with domed cap & steel ribs
function addKonohaWaterTank(parent, x, yBase, z, { radius = 0.62, height = 1.65 } = {}) {
  const g = new THREE.Group();
  g.position.set(x, yBase, z);
  const ink = 0x26313a;

  // Riveted brushed steel cylinder texture
  addInkedMesh(g, new THREE.CylinderGeometry(radius, radius, height, 12), 0xb8c3cc, {
    position: [0, height / 2, 0],
    outline: 0.018,
    outlineColor: ink,
    creaseAngle: 42,
  });
  // Steel clamping bands around tank
  for (const ry of [0.3, height * 0.68]) {
    addInkedMesh(g, new THREE.TorusGeometry(radius + 0.02, 0.03, 5, 14), 0x6f7c87, {
      position: [0, ry, 0],
      rotation: [Math.PI / 2, 0, 0],
      outline: 0,
      creases: false,
    });
  }
  // Domed top cap + steel rooftop handrail ring
  addInkedMesh(g, new THREE.SphereGeometry(radius, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0xd4dde5, {
    position: [0, height, 0],
    scale: [1, 0.42, 1],
    outline: 0.016,
    outlineColor: ink,
    creases: false,
  });
  // Vertical maintenance ladder rungs on front face
  for (let ly = 0.25; ly < height; ly += 0.28) {
    addInkedMesh(g, new THREE.BoxGeometry(0.24, 0.04, 0.05), 0x4b555e, {
      position: [-radius * 0.35, ly, radius + 0.02],
      outline: 0,
      creases: false,
    });
  }
  parent.add(g);
  return g;
}

export function buildMapMuyecun(group) {
  const streetTex = createKonohaStreetTex();
  const fenceTex = createCedarFenceTex();
  const goldRoofTex = createKonohaRoofTex('#d4932c', '#edb54c', '#73480e', 5);
  const oliveRoofTex = createKonohaRoofTex('#6b7532', '#8f9c46', '#2f3615', 4);
  const darkGreenRoofTex = createKonohaRoofTex('#23472c', '#3a6e46', '#102415', 4);
  const sprigTex = createLeafSprigTexture({ inkColor: '#172919', seed: 202 });
  const ink = 0x26211a;

  // 1. Wide Sunlit Konoha Dirt Street (extended to 96x46 so wide & ultrawide cams NEVER expose empty edges!)
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(96, 46),
    createCelMaterial(0xffffff, { map: streetTex, bands: 2 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -4.0);
  floor.receiveShadow = true;
  group.add(floor);

  // Soft green grass verge strips hugging left & right roadside edges
  for (const [gx, gw] of [
    [-16.2, 12.5],
    [6.5, 16.5],
    [18.8, 11.5],
  ]) {
    const grassVerge = new THREE.Mesh(
      new THREE.PlaneGeometry(gw, 2.0),
      createCelMaterial(0x7ca644, { bands: 2 })
    );
    grassVerge.rotation.x = -Math.PI / 2;
    grassVerge.position.set(gx, 0.015, -6.5);
    group.add(grassVerge);
  }

  // 2. UDON & SOBA SHOP (`うどん・そば`, x = -8.6, z = -7.4)
  const udon = new THREE.Group();
  udon.position.set(-8.6, 0, -7.4);
  addInkedMesh(udon, new THREE.BoxGeometry(3.8, 2.05, 2.6), 0xebd994, {
    position: [0, 1.025, 0],
    outline: 0.022,
    outlineColor: ink,
    creaseColor: 0x5c4b2c,
  });
  // Slanted burgundy awning roof
  addInkedMesh(udon, new THREE.BoxGeometry(4.1, 0.85, 2.95), 0x7c3a54, {
    position: [0, 2.38, 0.08],
    rotation: [0.18, 0, 0],
    outline: 0.022,
    outlineColor: ink,
  });
  // Iconic blue signboard `うどん・そば`
  const udonSignTex = createSignTex('#3d5282', '#1e2942', 'うどん・そば', '#dbeafe', { fontSize: 38 });
  addInkedMesh(udon, new THREE.BoxGeometry(2.65, 0.52, 0.12), 0xffffff, {
    position: [0, 2.42, 1.56],
    map: udonSignTex,
    outline: 0.014,
    outlineColor: ink,
  });
  // Shop entry with crimson noren & sliding wooden door + side box
  addInkedMesh(udon, new THREE.BoxGeometry(0.95, 1.38, 0.12), 0x453222, {
    position: [-1.02, 0.72, 1.28],
    outline: 0.012,
    outlineColor: ink,
  });
  addInkedMesh(udon, new THREE.BoxGeometry(0.98, 0.44, 0.16), 0x8a2424, {
    position: [-1.02, 1.22, 1.34],
    outline: 0.012,
    outlineColor: ink,
  });
  addInkedMesh(udon, new THREE.BoxGeometry(0.86, 1.35, 0.12), 0xc4a464, {
    position: [-0.02, 0.68, 1.28],
    outline: 0.012,
    outlineColor: ink,
  });
  addInkedMesh(udon, new THREE.BoxGeometry(0.98, 0.92, 0.7), 0xb8965c, {
    position: [1.22, 0.46, 1.48],
    outline: 0.014,
    outlineColor: ink,
  });
  addInkedMesh(udon, new THREE.BoxGeometry(1.12, 0.18, 0.85), 0x6b3a4a, {
    position: [1.22, 0.98, 1.48],
    outline: 0.012,
    outlineColor: ink,
  });
  // Rooftop silver water tank behind Udon shop
  addKonohaWaterTank(udon, 0.65, 2.65, -0.45, { radius: 0.55, height: 1.25 });
  group.add(udon);

  // Far-left Complete 2-Story Konoha Tea & Noodle House (`茶`, x = -12.75, z = -7.4) + Outer Shop + Oak Trees!
  const teaShop = new THREE.Group();
  teaShop.name = 'konoha_left_tea_shop';
  teaShop.position.set(-12.75, 0, -7.4);
  addInkedMesh(teaShop, new THREE.BoxGeometry(4.0, 3.1, 2.8), 0xebd9a4, {
    position: [0, 1.55, 0],
    outline: 0.022,
    outlineColor: ink,
    creaseColor: 0x5c4b2c,
  });
  addInkedMesh(teaShop, new THREE.BoxGeometry(4.35, 0.9, 3.15), 0xffffff, {
    position: [0, 3.45, 0.06],
    rotation: [0.16, 0, 0],
    map: oliveRoofTex,
    outline: 0.022,
    outlineColor: ink,
  });
  addInkedMesh(teaShop, new THREE.BoxGeometry(4.2, 0.45, 1.25), 0x546e38, {
    position: [0, 1.52, 1.42],
    rotation: [0.32, 0, 0],
    outline: 0.016,
    outlineColor: ink,
  });
  const teaSignTex = createSignTex('#f5edd4', '#3d2c1e', '茶処', '#2b1e14', { fontSize: 46, w: 160, h: 80 });
  addInkedMesh(teaShop, new THREE.BoxGeometry(1.5, 0.62, 0.12), 0xffffff, {
    position: [0.45, 2.38, 1.46],
    map: teaSignTex,
    outline: 0.014,
    outlineColor: ink,
  });
  // Dark indigo noren & lattice windows
  addInkedMesh(teaShop, new THREE.BoxGeometry(1.35, 0.48, 0.14), 0x2c426b, {
    position: [-0.85, 1.18, 1.44],
    outline: 0.012,
    outlineColor: ink,
  });
  addInkedMesh(teaShop, new THREE.BoxGeometry(1.15, 0.72, 0.12), 0x6b4b30, {
    position: [-0.95, 2.52, 1.42],
    outline: 0.012,
    outlineColor: ink,
  });
  addKonohaWaterTank(teaShop, -0.75, 3.8, -0.35, { radius: 0.52, height: 1.25 });
  group.add(teaShop);

  // Far-left Outer Konoha Timber Shop (`x = -17.3, z = -7.5`) + Volumetric Oak Trees closing the left horizon!
  const farLeftShop = new THREE.Group();
  farLeftShop.position.set(-17.35, 0, -7.5);
  addInkedMesh(farLeftShop, new THREE.BoxGeometry(4.4, 2.65, 2.9), 0xe3cf98, {
    position: [0, 1.325, 0],
    outline: 0.022,
    outlineColor: ink,
  });
  addInkedMesh(farLeftShop, new THREE.BoxGeometry(4.75, 0.85, 3.2), 0xffffff, {
    position: [0, 2.98, 0.05],
    rotation: [0.16, 0, 0],
    map: darkGreenRoofTex,
    outline: 0.022,
    outlineColor: ink,
  });
  addInkedMesh(farLeftShop, new THREE.BoxGeometry(1.4, 0.5, 0.14), 0x8a2424, {
    position: [0.8, 1.25, 1.48],
    outline: 0.012,
    outlineColor: ink,
  });
  group.add(farLeftShop);

  addVolumetricTree(group, -15.1, 0, -6.35, sprigTex, {
    height: 3.1,
    trunkRadius: 0.25,
    trunkColor: 0x5c3e26,
    shadowHex: 0x245826,
    midHex: 0x489c38,
    highlightHex: 0x82cf4e,
    sprigCount: 54,
    canopyRadius: 1.65,
    canopySquashY: 0.84,
    seed: 215,
  });
  addVolumetricTree(group, -20.6, 0, -6.7, sprigTex, {
    height: 3.4,
    trunkRadius: 0.28,
    trunkColor: 0x593922,
    shadowHex: 0x204e22,
    midHex: 0x429134,
    highlightHex: 0x7ac74a,
    sprigCount: 58,
    canopyRadius: 1.85,
    canopySquashY: 0.82,
    seed: 216,
  });
  addVolumetricBush(group, -11.1, 0, -6.2, sprigTex, {
    shadowHex: 0x225426,
    midHex: 0x439136,
    highlightHex: 0x7bc44c,
    radius: 0.82,
    sprigCount: 20,
    seed: 217,
  });

  // 3. YAMANAKA FLOWER SHOP (`花`, x = -4.65, z = -7.35) + 3D FLOWER BUCKETS + SILVER KONOHA WATER TANKS!
  const flower = new THREE.Group();
  flower.name = 'yamanaka_flower_shop';
  flower.position.set(-4.65, 0, -7.35);

  addInkedMesh(flower, new THREE.BoxGeometry(3.75, 2.45, 2.75), 0xe8ebc8, {
    position: [0, 1.225, 0],
    outline: 0.022,
    outlineColor: ink,
    creaseColor: 0x4c5439,
  });
  // Painted `花` calligraphy & vine facade sign
  const flowerBannerTex = createFlowerBannerTex();
  addInkedMesh(flower, new THREE.BoxGeometry(3.45, 1.0, 0.12), 0xffffff, {
    position: [0, 1.88, 1.38],
    map: flowerBannerTex,
    outline: 0.014,
    outlineColor: ink,
  });
  // Cyan glass display windows flanking open shop entry
  for (const gx of [-1.22, 1.22]) {
    addInkedMesh(flower, new THREE.BoxGeometry(0.95, 1.28, 0.12), 0x5cb8cc, {
      position: [gx, 0.66, 1.38],
      outline: 0.014,
      outlineColor: ink,
    });
    // 3D flower buckets bursting with colorful blossoms!
    for (const [bx, bz, flowerHex] of [[-0.24, 0.34, 0x7c8cf8], [0.16, 0.38, 0xf472b6], [0.0, 0.46, 0xeef2ff]]) {
      addInkedMesh(flower, new THREE.CylinderGeometry(0.14, 0.11, 0.34, 7), 0x89a8ba, {
        position: [gx + bx, 0.17, 1.35 + bz],
        outline: 0.01,
        outlineColor: ink,
        creases: false,
      });
      addInkedMesh(flower, new THREE.DodecahedronGeometry(0.19, 0), flowerHex, {
        position: [gx + bx, 0.42, 1.35 + bz],
        outline: 0.012,
        outlineColor: ink,
        creases: false,
      });
    }
  }
  // Open wooden interior entrance
  addInkedMesh(flower, new THREE.BoxGeometry(1.22, 1.32, 0.14), 0xc7a76c, {
    position: [0, 0.66, 1.34],
    outline: 0.014,
    outlineColor: ink,
  });
  // Olive-green pitched shop roof
  addInkedMesh(flower, new THREE.BoxGeometry(4.05, 0.85, 3.05), 0xffffff, {
    position: [0, 2.86, 0.04],
    rotation: [0.15, 0, 0],
    map: oliveRoofTex,
    outline: 0.022,
    outlineColor: ink,
  });
  // Iconic cluster of 3 Silver Konoha Water Storage Tanks towering behind the flower shop roof!
  addKonohaWaterTank(flower, -0.95, 3.1, -0.35, { radius: 0.56, height: 1.5 });
  addKonohaWaterTank(flower, 0.68, 3.1, -0.25, { radius: 0.68, height: 1.85 });
  addKonohaWaterTank(flower, -0.1, 3.1, -0.95, { radius: 0.42, height: 1.25 });
  group.add(flower);

  // Iconic Wooden Konoha Utility Pole + Transformer + Drooping Catenary Wires!
  const pole = new THREE.Group();
  pole.position.set(-2.55, 0, -6.45);
  addInkedMesh(pole, new THREE.CylinderGeometry(0.11, 0.14, 4.95, 8), 0x6f6860, {
    position: [0, 2.48, 0],
    outline: 0.016,
    outlineColor: ink,
    creases: false,
  });
  addInkedMesh(pole, new THREE.BoxGeometry(0.55, 0.72, 0.48), 0x595550, {
    position: [0.08, 4.18, 0.1],
    outline: 0.016,
    outlineColor: ink,
  });
  addInkedMesh(pole, new THREE.BoxGeometry(1.1, 0.09, 0.1), 0x4f4a44, {
    position: [0, 4.65, 0],
    outline: 0.01,
    outlineColor: ink,
  });
  // Drooping catenary overhead power wires stretching across Dango shop!
  for (const wy of [4.62, 4.35]) {
    const wireCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, wy, 0),
      new THREE.Vector3(2.3, wy - 0.36, -0.2),
      new THREE.Vector3(4.6, wy + 0.05, -0.35),
    ]);
    const wire = new THREE.Mesh(
      new THREE.TubeGeometry(wireCurve, 12, 0.022, 4, false),
      new THREE.MeshBasicMaterial({ color: 0x262626 })
    );
    pole.add(wire);
  }
  group.add(pole);

  // 4. DANGO SWEET SHOP (`甘味処` & `だんご`, x = -0.45, z = -7.35)
  const dango = new THREE.Group();
  dango.name = 'konoha_dango_shop';
  dango.position.set(-0.45, 0, -7.35);

  // 2-story warm cream timber facade
  addInkedMesh(dango, new THREE.BoxGeometry(3.85, 3.25, 2.75), 0xeae0b5, {
    position: [0, 1.625, 0],
    outline: 0.022,
    outlineColor: ink,
    creaseColor: 0x5c5033,
  });
  // Dark forest-green lower awning + upper pitched roof
  addInkedMesh(dango, new THREE.BoxGeometry(4.1, 0.56, 1.35), 0xffffff, {
    position: [0, 1.56, 1.42],
    rotation: [0.35, 0, 0],
    map: darkGreenRoofTex,
    outline: 0.018,
    outlineColor: ink,
  });
  addInkedMesh(dango, new THREE.BoxGeometry(4.25, 0.92, 3.15), 0xffffff, {
    position: [0, 3.65, 0.05],
    rotation: [0.16, 0, 0],
    map: darkGreenRoofTex,
    outline: 0.022,
    outlineColor: ink,
  });
  // 2nd floor recessed brown slatted windows
  for (const wx of [-0.9, 0.88]) {
    addInkedMesh(dango, new THREE.BoxGeometry(1.05, 0.72, 0.12), 0x6b4b30, {
      position: [wx, 2.68, 1.38],
      outline: 0.012,
      outlineColor: ink,
    });
  }
  // 3 Iconic Square Hanging Signboards (`甘` `味` `処`)
  const kanjiChars = ['甘', '味', '処'];
  kanjiChars.forEach((ch, idx) => {
    const kTex = createSignTex('#f7f2dc', '#3d2c1e', ch, '#2b1e14', { fontSize: 64, w: 96, h: 96 });
    addInkedMesh(dango, new THREE.BoxGeometry(0.68, 0.62, 0.1), 0xffffff, {
      position: [-0.88 + idx * 0.88, 2.15, 1.52],
      map: kTex,
      outline: 0.012,
      outlineColor: ink,
    });
  });
  // 3 Iconic Golden Dango Medallions (`だ` `ん` `ご`) + Giant Sculpted 3D Sweet Bowl on Roof!
  const dangoChars = ['だ', 'ん', 'ご'];
  dangoChars.forEach((ch, idx) => {
    const dTex = createSignTex('#e8d484', '#5c451e', ch, '#382510', { fontSize: 56, w: 96, h: 96 });
    addInkedMesh(dango, new THREE.CylinderGeometry(0.32, 0.32, 0.14, 12), 0xffffff, {
      position: [-1.18 + idx * 0.68, 3.85, 1.52],
      rotation: [Math.PI / 2, 0, 0],
      map: dTex,
      outline: 0.014,
      outlineColor: ink,
      creases: false,
    });
  });
  // Giant sculpted wooden bowl with white sweet mound on top-right roof corner!
  addInkedMesh(dango, new THREE.CylinderGeometry(0.68, 0.42, 0.56, 12), 0x7d321c, {
    position: [1.15, 3.82, 1.35],
    outline: 0.018,
    outlineColor: ink,
    creases: false,
  });
  addInkedMesh(dango, new THREE.SphereGeometry(0.45, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0xfff8dc, {
    position: [1.15, 4.05, 1.35],
    scale: [1.1, 0.72, 1.1],
    outline: 0.014,
    outlineColor: ink,
    creases: false,
  });
  // Ground floor crimson noren entry & wooden roadside bench!
  addInkedMesh(dango, new THREE.BoxGeometry(0.86, 0.5, 0.14), 0x7d1e1e, {
    position: [1.28, 1.02, 1.44],
    outline: 0.012,
    outlineColor: ink,
  });
  addInkedMesh(dango, new THREE.BoxGeometry(1.38, 0.24, 0.42), 0x8a3428, {
    position: [-0.2, 0.26, 1.62],
    outline: 0.012,
    outlineColor: ink,
  });
  group.add(dango);

  // 5. LUSH 3D VOLUMETRIC KONOHA OAK TREES & ROADSIDE SHRUBS!
  addVolumetricTree(group, 2.25, 0, -6.9, sprigTex, {
    height: 3.15,
    trunkRadius: 0.24,
    trunkColor: 0x5c3e26,
    shadowHex: 0x265c28,
    midHex: 0x4ca33b,
    highlightHex: 0x86d452,
    sprigCount: 68,
    canopyRadius: 1.65,
    canopySquashY: 0.85,
    seed: 211,
  });
  addVolumetricBush(group, 2.95, 0, -6.35, sprigTex, {
    shadowHex: 0x225426,
    midHex: 0x439136,
    highlightHex: 0x7bc44c,
    radius: 0.86,
    sprigCount: 24,
    seed: 212,
  });
  // Towering far-right Konoha village shade tree framing the right edge
  addVolumetricTree(group, 10.65, 0, -6.5, sprigTex, {
    height: 3.35,
    trunkRadius: 0.3,
    trunkColor: 0x593922,
    shadowHex: 0x215223,
    midHex: 0x449635,
    highlightHex: 0x7ecf4c,
    sprigCount: 74,
    canopyRadius: 1.85,
    canopySquashY: 0.82,
    seed: 213,
  });
  // Low carved stone water trough beside right tree
  addInkedMesh(group, new THREE.BoxGeometry(0.92, 0.42, 0.56), 0x8c9096, {
    position: [9.45, 0.21, -6.5],
    outline: 0.014,
    outlineColor: ink,
  });

  // 6. LONG CEDAR PLANK FENCE + GOLDEN-AMBER COMPOUND ROOF + STREET RAMEN CART (YATAI!)
  const fence = new THREE.Group();
  fence.position.set(6.5, 0, -7.45);
  addInkedMesh(fence, new THREE.BoxGeometry(8.2, 2.25, 0.35), 0xffffff, {
    position: [0, 1.125, 0],
    map: fenceTex,
    outline: 0.022,
    outlineColor: ink,
    creaseColor: 0x593d20,
  });
  // Decorative wavy roof tile coping atop cedar fence
  addInkedMesh(fence, new THREE.BoxGeometry(8.4, 0.38, 0.65), 0xd19438, {
    position: [0, 2.38, 0.05],
    outline: 0.018,
    outlineColor: ink,
  });
  // Tall golden-amber pitched Konoha compound roof rising behind the cedar fence!
  addInkedMesh(fence, new THREE.BoxGeometry(7.8, 1.38, 2.6), 0xffffff, {
    position: [-0.2, 3.15, -1.2],
    rotation: [0.35, 0, 0],
    map: goldRoofTex,
    outline: 0.022,
    outlineColor: 0x4a2e0a,
  });
  // Secondary peaked golden gable on left end of compound roof
  addInkedMesh(fence, new THREE.BoxGeometry(3.4, 1.65, 2.8), 0xffffff, {
    position: [-1.85, 3.45, -1.65],
    rotation: [0.32, 0, 0],
    map: goldRoofTex,
    outline: 0.022,
    outlineColor: 0x4a2e0a,
  });
  group.add(fence);

  // Iconic Konoha Street Yatai Ramen Cart with spoked wheels, navy noren & glowing red lantern!
  const cart = new THREE.Group();
  cart.name = 'konoha_ramen_cart';
  cart.position.set(7.25, 0, -6.15);

  // Wooden counter body + wheels + wooden stool bench
  addInkedMesh(cart, new THREE.BoxGeometry(1.75, 0.62, 0.92), 0xb88f52, {
    position: [0, 0.72, 0],
    outline: 0.016,
    outlineColor: ink,
  });
  for (const wx of [-0.45, 0.45]) {
    addInkedMesh(cart, new THREE.TorusGeometry(0.32, 0.05, 6, 12), 0x4f351e, {
      position: [wx, 0.34, 0.48],
      outline: 0.012,
      outlineColor: ink,
      creases: false,
    });
  }
  addInkedMesh(cart, new THREE.BoxGeometry(0.95, 0.32, 0.34), 0x7d5836, {
    position: [-0.65, 0.16, 0.68],
    outline: 0.012,
    outlineColor: ink,
  });
  // 4 corner canopy posts + slanted timber awning + navy noren
  for (const px of [-0.78, 0.78]) {
    for (const pz of [-0.38, 0.38]) {
      addInkedMesh(cart, new THREE.BoxGeometry(0.08, 1.15, 0.08), 0x5c3c22, {
        position: [px, 1.48, pz],
        outline: 0.008,
        outlineColor: ink,
      });
    }
  }
  addInkedMesh(cart, new THREE.BoxGeometry(2.15, 0.16, 1.32), 0x783924, {
    position: [0, 2.08, 0],
    rotation: [0.22, 0, 0],
    outline: 0.016,
    outlineColor: ink,
  });
  addInkedMesh(cart, new THREE.BoxGeometry(1.05, 0.36, 0.08), 0x2c426b, {
    position: [-0.32, 1.78, 0.48],
    outline: 0.01,
    outlineColor: ink,
  });
  // Glowing red paper lantern (chōchin) swinging gently from cart corner!
  const lantern = new THREE.Group();
  lantern.position.set(0.84, 1.62, 0.48);
  addInkedMesh(lantern, new THREE.SphereGeometry(0.2, 10, 8), 0xd93832, {
    scale: [0.92, 1.18, 0.92],
    emissive: 0xc42822,
    emissiveIntensity: 0.45,
    outline: 0.014,
    outlineColor: 0x3b100e,
    creases: false,
  });
  cart.add(lantern);
  group.add(cart);

  // Far-right Konoha Ninja Tool Shop (`忍具`, x = +14.9, z = -7.4) + Cedar Fence Continuation + Towering Oak Trees!
  const ninjaShop = new THREE.Group();
  ninjaShop.name = 'konoha_right_ninja_shop';
  ninjaShop.position.set(14.9, 0, -7.4);
  addInkedMesh(ninjaShop, new THREE.BoxGeometry(4.5, 3.05, 2.85), 0xe9ddb0, {
    position: [0, 1.525, 0],
    outline: 0.022,
    outlineColor: ink,
    creaseColor: 0x5c4f32,
  });
  addInkedMesh(ninjaShop, new THREE.BoxGeometry(4.85, 0.92, 3.2), 0xffffff, {
    position: [0, 3.42, 0.06],
    rotation: [0.16, 0, 0],
    map: darkGreenRoofTex,
    outline: 0.022,
    outlineColor: ink,
  });
  addInkedMesh(ninjaShop, new THREE.BoxGeometry(4.6, 0.48, 1.3), 0xffffff, {
    position: [0, 1.56, 1.44],
    rotation: [0.34, 0, 0],
    map: goldRoofTex,
    outline: 0.016,
    outlineColor: ink,
  });
  const ninjaSignTex = createSignTex('#3d4e34', '#1d2918', '忍具', '#f8f1d4', { fontSize: 52, w: 160, h: 84 });
  addInkedMesh(ninjaShop, new THREE.BoxGeometry(1.55, 0.65, 0.12), 0xffffff, {
    position: [-0.45, 2.38, 1.48],
    map: ninjaSignTex,
    outline: 0.014,
    outlineColor: ink,
  });
  addInkedMesh(ninjaShop, new THREE.BoxGeometry(1.15, 0.5, 0.14), 0x8a2424, {
    position: [-0.95, 1.15, 1.46],
    outline: 0.012,
    outlineColor: ink,
  });
  addInkedMesh(ninjaShop, new THREE.BoxGeometry(1.25, 1.25, 0.12), 0xc4a464, {
    position: [0.9, 0.65, 1.44],
    outline: 0.012,
    outlineColor: ink,
  });
  addKonohaWaterTank(ninjaShop, 0.85, 3.75, -0.35, { radius: 0.55, height: 1.35 });
  group.add(ninjaShop);

  // Far-right compound continuation & shade oaks closing off the right horizon completely
  addInkedMesh(group, new THREE.BoxGeometry(4.6, 2.25, 0.35), 0xffffff, {
    position: [19.6, 1.125, -7.45],
    map: fenceTex,
    outline: 0.022,
    outlineColor: ink,
  });
  addInkedMesh(group, new THREE.BoxGeometry(4.8, 0.38, 0.65), 0xd19438, {
    position: [19.6, 2.38, -7.4],
    outline: 0.018,
    outlineColor: ink,
  });
  addVolumetricTree(group, 18.8, 0, -6.4, sprigTex, {
    height: 3.45,
    trunkRadius: 0.28,
    trunkColor: 0x593922,
    shadowHex: 0x204e22,
    midHex: 0x439335,
    highlightHex: 0x7ccc4b,
    sprigCount: 60,
    canopyRadius: 1.9,
    canopySquashY: 0.82,
    seed: 218,
  });
  addVolumetricBush(group, 12.2, 0, -6.25, sprigTex, {
    shadowHex: 0x225426,
    midHex: 0x439136,
    highlightHex: 0x7bc44c,
    radius: 0.88,
    sprigCount: 22,
    seed: 219,
  });

  // 6b. VER 2 KONOHA STREET GROUND & FOREGROUND DRESSING (extended cleanly across x = -24 .. +24!)
  addStoneCurbRow(group, -3.15, -24.5, 24.5, {
    blockLen: 1.5,
    height: 0.11,
    depth: 0.24,
    color: 0xa8a092,
    altColor: 0x999183,
    inkColor: ink,
  });
  addStoneCurbRow(group, 3.45, -24.5, 24.5, {
    blockLen: 1.6,
    height: 0.12,
    depth: 0.26,
    color: 0xa29a8c,
    altColor: 0x928a7c,
    inkColor: ink,
  });

  // Stepping flagstones leading to Yamanaka Flower Shop & Dango Sweet Shop
  addSteppingStones(group, [
    [-3.6, -2.55, 0.82, 0.48, 0.04],
    [-2.85, -1.95, 0.72, 0.44, -0.06],
    [0.55, -2.6, 0.86, 0.48, -0.04],
    [1.25, -1.95, 0.72, 0.44, 0.05],
    [-4.3, 2.85, 0.8, 0.5, 0.08],
    [-3.2, 3.05, 0.74, 0.44, -0.05],
  ]);

  // Subtle wagon tracks, dappled oak sunlight pools, storefront contact shadow & sky-reflecting rain puddle!
  addWheelRuts(group, 0.2, 48, { color: '#9c7c4e', opacity: 0.32 });
  addGroundContactShadow(group, 0, -4.6, 48, 2.4, { opacity: 0.26, color: '#3b2c1a' });
  addGroundPoolDecal(group, -2.8, 1.35, 5.2, 2.2, {
    color: 'rgba(255, 248, 198, 0.46)',
    edgeColor: 'rgba(255, 248, 198, 0)',
    opacity: 0.55,
    seed: 241,
  });
  addGroundPoolDecal(group, 2.6, 2.35, 2.65, 1.18, {
    kind: 'puddle',
    opacity: 0.82,
    seed: 242,
  });

  // Roadside wooden A-frame menu stand beside Dango shop
  const aFrame = new THREE.Group();
  aFrame.position.set(2.35, 0, -2.75);
  aFrame.rotation.y = -0.25;
  addInkedMesh(aFrame, new THREE.BoxGeometry(0.54, 0.76, 0.06), 0x7c4f2a, {
    position: [0, 0.38, 0.1],
    rotation: [-0.18, 0, 0],
    outline: 0.012,
    outlineColor: ink,
  });
  addInkedMesh(aFrame, new THREE.BoxGeometry(0.44, 0.58, 0.02), 0xfef7e4, {
    position: [0, 0.4, 0.135],
    rotation: [-0.18, 0, 0],
    outline: 0,
    creases: false,
  });
  addInkedMesh(aFrame, new THREE.BoxGeometry(0.54, 0.76, 0.06), 0x6b4322, {
    position: [0, 0.38, -0.1],
    rotation: [0.18, 0, 0],
    outline: 0.012,
    outlineColor: ink,
  });
  group.add(aFrame);

  // Foreground crate & basket framing clusters across inner & outer street corners
  addStreetCrateCluster(group, -5.65, 2.85, { scale: 0.92 });
  addStreetCrateCluster(group, -11.4, 2.95, { flip: -1, scale: 0.86 });
  addStreetCrateCluster(group, 5.85, 2.95, { flip: -1, scale: 0.88 });
  addStreetCrateCluster(group, 11.6, 2.9, { scale: 0.9 });

  // Lush Konoha grass tufts peeking along fence, curbs & outer left/right street edges
  addGrassTufts(
    group,
    [
      [-13.2, 3.1, 1.05],
      [-10.4, -2.95, 0.96],
      [-8.8, 3.25, 0.9],
      [-6.5, 2.75, 1.05],
      [-4.6, 3.25, 0.85],
      [-5.2, -2.95, 0.92],
      [-1.1, -3.0, 0.78],
      [3.8, -2.95, 0.88],
      [4.5, 3.2, 0.9],
      [6.6, 2.85, 1.0],
      [9.4, -2.95, 0.95],
      [10.2, 3.25, 0.92],
      [13.4, 3.05, 1.04],
      [0.4, 3.35, 0.82],
    ],
    { color: 0x4b9940, tipColor: 0x7fd45b, inkColor: 0x224a1c, height: 0.34, seed: 251 }
  );

  // Instanced fallen Konoha leaves & tiny street pebbles (expanded to x = -18..+18, 1 draw call each!)
  addInstancedGroundScatter(group, {
    seed: 261,
    count: 92,
    geometry: 'leaf',
    palette: [0x6ec25a, 0x9ce06c, 0xf2c94c, 0xd49b38],
    xRange: [-18.5, 18.5],
    zBands: [
      [-2.85, -1.05],
      [1.05, 5.2],
    ],
    scaleRange: [0.85, 1.45],
    flat: true,
    name: 'konoha_fallen_leaves',
  });
  addInstancedGroundScatter(group, {
    seed: 262,
    count: 64,
    geometry: 'pebble',
    palette: [0x9e917a, 0xb8a88e, 0x7d7262],
    xRange: [-18.5, 18.5],
    zBands: [
      [-3.0, -1.2],
      [1.3, 5.2],
    ],
    scaleRange: [0.06, 0.16],
    name: 'konoha_pebbles',
  });

  // 7. MULTI-LAYERED DISTANT KONOHA VILLAGE SKYLINE (extended full-bleed x = -25..+25 flanking Hokage Mansion!)
  const bgLayer = new THREE.Group();
  for (const [bx, bw, bh, bz, wallCol, roofCol, isDome] of [
    [-23.5, 4.4, 3.1, -13.6, 0xd7e2dc, 0x628058, false],
    [-19.2, 3.6, 3.0, -14.0, 0xd9e0d2, 0xa84b3a, false],
    [-15.4, 2.3, 3.3, -14.4, 0xc8d9de, 0x5c7c8a, true],
    [-12.2, 3.2, 2.9, -13.8, 0xd9e8e4, 0xd49c3d, false],
    [-8.6, 2.1, 3.1, -14.2, 0xc8d9de, 0x2e7fa3, true],
    [-6.0, 3.6, 2.5, -13.0, 0xd6d1c4, 0xa84132, false],
    [2.6, 4.0, 2.6, -14.4, 0xdce6e0, 0x4b8756, false],
    [6.8, 3.4, 2.7, -14.8, 0xcfdce0, 0x5c8566, false],
    [9.8, 1.9, 3.2, -15.0, 0xc8dbd4, 0x9c6e3b, true],
    [13.4, 4.0, 2.9, -13.8, 0xd8e0d5, 0x7c8a56, false],
    [17.6, 3.8, 3.1, -14.2, 0xd4dfd8, 0xa85842, false],
    [21.6, 2.4, 3.3, -14.5, 0xc8d9de, 0x46786b, true],
    [25.2, 4.4, 3.0, -13.8, 0xd8e2d8, 0x7a8858, false],
  ]) {
    addInkedMesh(bgLayer, new THREE.BoxGeometry(bw, bh, 2.2), wallCol, {
      position: [bx, bh / 2, bz],
      outline: 0.016,
      outlineColor: 0x455459,
      creaseColor: 0x627378,
    });
    if (isDome) {
      addInkedMesh(bgLayer, new THREE.ConeGeometry(bw * 0.56, 1.45, 8), roofCol, {
        position: [bx, bh + 0.68, bz],
        outline: 0.016,
        outlineColor: 0x3b484d,
      });
    } else {
      addInkedMesh(bgLayer, new THREE.BoxGeometry(bw + 0.4, 0.68, 2.5), roofCol, {
        position: [bx, bh + 0.32, bz],
        outline: 0.016,
        outlineColor: 0x3b484d,
      });
    }
  }
  group.add(bgLayer);

  // 7b. ICONIC HOKAGE ROCK MONUMENT (Núi Hokage + 5 Carved Stone Hokage Faces + Ridge Domes + Hokage Residence!)
  addHokageRockMonument(group, sprigTex);

  // 8. Fluffy Konoha daytime clouds drifting VERY SLOWLY above Hokage Mountain ("gió thổi hiu hiu") + floating leaves!
  const clouds = addAnimeClouds(group, [
    [-14.5, 13.0, -31, 7.6, 2.4],
    [-2.5, 14.2, -33, 8.8, 2.6],
    [9.5, 12.8, -31, 7.2, 2.3],
    [19.0, 13.8, -32, 7.8, 2.5],
  ]);

  const leaves = createWeatherParticles(group, {
    count: 34,
    colors: [0x6ec25a, 0x9ce06c, 0xfef08a],
    size: [0.16, 0.1, 0.04],
    area: { x: 24, yMin: 0.4, yMax: 6.2, zMin: -9.0, zMax: 2.0 },
    drift: { x: -0.22, y: -0.24, z: 0.05 },
    sway: 0.32,
    opacity: 0.85,
    seed: 204,
  });

  return {
    skyGradientCss: 'linear-gradient(180deg, #2784de 0%, #59aef5 48%, #9ed4fc 78%, #e7cfa0 100%)',
    fogColor: 0x9cd1f7,
    fogNear: 38,
    fogFar: 102,
    keyLightColor: 0xfff9e6,
    keyLightIntensity: 2.55,
    keyLightPos: [9, 19, 14],
    hemiSky: 0xd9f2ff,
    hemiGround: 0x9e8458,
    hemiIntensity: 1.28,
    // Balanced panoramic Konoha camera: keeps foreground shops & fighters lush while framing all 5 Hokage faces cleanly!
    cameraOverride: {
      fovDelta: 3,
      lobbyPos: [0, 2.45, 10.6],
      lobbyLook: [0, 1.48, 0],
      battlePos: [0, 2.65, 11.5],
      battleLook: [0, 0.92, 0],
      mobileLobbyPos: [0, 2.45, 11.4],
      mobileLobbyLook: [0, 1.0, 0],
      mobileBattlePos: [0, 2.7, 12.6],
      mobileBattleLook: [0, 0.45, 0],
    },
    update(dt, t) {
      leaves.update(dt, t);
      lantern.rotation.z = Math.sin(t * 2.2) * 0.08;
      clouds.children.forEach((c, idx) => {
        c.position.x = ((c.position.x + dt * (0.036 + idx * 0.006) + 32) % 64) - 32;
      });
    },
  };
}
