// src/components/arena3d/maps/mapLiuhunjie.js
// Map 5: Lưu Hồn Nhai — Rukongai Town (Faithful 3D Cel-Shaded Reconstruction of liuhunjie.png)
// - Golden-ochre village dirt road under bright cobalt daytime sky
// - Iconic 4-tier pale-wooden Rukongai watchtower with belfry bell & upturned sori roof cap (100% unclipped!)
// - Left rustic twin-bay timber open storefront + weathered timber shed
// - Wooden palisade fence gap with leaning 3D spoked wooden wagon wheel
// - Center grey curved-tile shop with twin dusty-rose noren curtains, banded water barrel & leaning bamboo poles
// - Right 2-story timber balcony pavilion with signature little black cat perched on the roof!
// - Lush volumetric emerald roadside bushes & saplings + slow-drifting clouds!
import * as THREE from 'three';
import { addInkedMesh, createCelMaterial, makeCanvasTex, seededRand } from '../art/toonPipeline.js';
import { createSoriRoofGeo } from '../art/archLib.js';
import { addVolumetricBush, addVolumetricTree, createLeafSprigTexture, createWeatherParticles } from '../art/foliageLib.js';
import { addAnimeClouds } from '../art/waterSkyLib.js';
import {
  addGrassTufts,
  addGroundContactShadow,
  addGroundPoolDecal,
  addInstancedGroundScatter,
  addStoneCurbRow,
  addStreetCrateCluster,
  addWheelRuts,
} from '../art/groundLib.js';

function createRukongaiDirtTex() {
  const rand = seededRand(4044);
  return makeCanvasTex(512, 512, (ctx) => {
    ctx.fillStyle = '#d4bc89';
    ctx.fillRect(0, 0, 512, 512);
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, 'rgba(155, 128, 78, 0.34)');
    g.addColorStop(0.35, 'rgba(240, 222, 178, 0.25)');
    g.addColorStop(1, 'rgba(168, 138, 86, 0.34)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 48; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(175, 145, 92, 0.28)' : 'rgba(246, 232, 195, 0.28)';
      ctx.beginPath();
      ctx.ellipse(rand() * 512, rand() * 512, 38 + rand() * 98, 10 + rand() * 20, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }, { repeatX: 5, repeatY: 3 });
}

// Rustic horizontal pale-sandalwood log/plank siding texture
function createRusticWoodTex(base = '#d4b882', line = '#7a5d36') {
  return makeCanvasTex(256, 256, (ctx) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 26) {
      ctx.fillStyle = y % 52 === 0 ? '#dfc590' : base;
      ctx.fillRect(0, y + 2, 256, 22);
      ctx.fillStyle = line;
      ctx.fillRect(0, y, 256, 3);
    }
  });
}

// Straw-striped wooden shingle roof texture (authentic Rukongai roofs in liuhunjie.png!)
function createStrawRoofTex(base = '#c4ae78', rib = '#e3d09e', groove = '#695836', repeatX = 4) {
  return makeCanvasTex(256, 256, (ctx) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 20) {
      ctx.fillStyle = rib;
      ctx.fillRect(x + 3, 0, 8, 256);
      ctx.fillStyle = groove;
      ctx.fillRect(x, 0, 3, 256);
    }
    for (let y = 0; y < 256; y += 44) {
      ctx.fillStyle = 'rgba(54, 42, 20, 0.26)';
      ctx.fillRect(0, y, 256, 4);
    }
  }, { repeatX, repeatY: 1 });
}

// Charcoal-slate ribbed tile roof for center noren shop
function createGreyTileTex() {
  return makeCanvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#48505c';
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 18) {
      ctx.fillStyle = '#7c8696';
      ctx.fillRect(x + 3, 0, 6, 256);
      ctx.fillStyle = '#20252c';
      ctx.fillRect(x, 0, 3, 256);
    }
    for (let y = 0; y < 256; y += 28) {
      ctx.fillStyle = 'rgba(18, 22, 28, 0.42)';
      ctx.fillRect(0, y, 256, 4);
    }
    for (let x = 9; x < 256; x += 18) {
      ctx.fillStyle = '#9aa4b5';
      ctx.beginPath();
      ctx.arc(x, 246, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }, { repeatX: 4, repeatY: 1 });
}

// Helper: Twin-bay open rustic Rukongai timber storefront (used on left & right wings!)
function addRukongaiStorefront(parent, x, z, { width = 6.2, woodTex, strawRoofTex } = {}) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const ink = 0x2b2116;

  // Main timber building shell
  addInkedMesh(g, new THREE.BoxGeometry(width, 2.05, 2.6), 0x453b34, {
    position: [0, 1.025, 0],
    outline: 0.02,
    outlineColor: ink,
  });
  // Twin recessed dark open bays with wooden counter & high barred vent window
  for (const bx of [-width * 0.24, width * 0.24]) {
    addInkedMesh(g, new THREE.BoxGeometry(width * 0.34, 1.56, 0.14), 0x261d18, {
      position: [bx, 0.8, 1.28],
      outline: 0.012,
      outlineColor: ink,
    });
    // Tiny upper white-barred transom window inside open bay
    addInkedMesh(g, new THREE.BoxGeometry(0.55, 0.24, 0.08), 0xc7bfb2, {
      position: [bx + 0.35, 1.32, 1.32],
      outline: 0,
      creases: false,
    });
  }
  // Pale horizontal log-planked exterior columns flanking bays
  for (const px of [-width * 0.45, 0, width * 0.45]) {
    addInkedMesh(g, new THREE.BoxGeometry(0.68, 1.98, 0.26), 0xffffff, {
      position: [px, 0.99, 1.24],
      map: woodTex,
      outline: 0.014,
      outlineColor: ink,
    });
  }
  // Sage-green lower eave trim strip (distinctive color accent from liuhunjie.png!)
  addInkedMesh(g, new THREE.BoxGeometry(width + 0.45, 0.34, 1.1), 0x56735a, {
    position: [0, 2.08, 1.02],
    rotation: [0.28, 0, 0],
    outline: 0.016,
    outlineColor: ink,
  });
  // Broad pale-straw ribbed timber shingle roof
  addInkedMesh(g, new THREE.BoxGeometry(width + 0.55, 0.72, 2.95), 0xffffff, {
    position: [0, 2.48, -0.05],
    rotation: [0.22, 0, 0],
    map: strawRoofTex,
    outline: 0.02,
    outlineColor: ink,
  });

  parent.add(g);
  return g;
}

export function buildMapLiuhunjie(group) {
  const dirtTex = createRukongaiDirtTex();
  const woodTex = createRusticWoodTex('#d4b882', '#7a5d36');
  const strawRoofTex = createStrawRoofTex('#c4ae78', '#e3d09e', '#695836', 4);
  const goldRoofTex = createStrawRoofTex('#d69e46', '#f0be68', '#78501c', 3);
  const greyTileTex = createGreyTileTex();
  const sprigTex = createLeafSprigTexture({ inkColor: '#132917', seed: 404 });
  const ink = 0x261e14;

  // 1. Wide Golden-Ochre Rukongai Village Dirt Road
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(62, 38),
    createCelMaterial(0xffffff, { map: dirtTex, bands: 2 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -4.0);
  floor.receiveShadow = true;
  group.add(floor);

  // 2. ICONIC TALL 4-TIER PALE-WOODEN RUKONGAI WATCHTOWER (x = -8.4, z = -11.2 — entire 4 tiers + finial unclipped in sky!)
  const tower = new THREE.Group();
  tower.name = 'rukongai_watchtower';
  tower.position.set(-8.4, 0, -11.2);
  const towerHStep = 1.25;
  for (let tier = 0; tier < 4; tier += 1) {
    const w = 1.95 - tier * 0.24;
    const ty = 1.2 + tier * towerHStep;
    const isTopBelfry = tier === 3;
    if (isTopBelfry) {
      // Open wooden corner posts framing hanging bronze watch-bell!
      for (const cx of [-w * 0.4, w * 0.4]) {
        for (const cz of [-w * 0.4, w * 0.4]) {
          addInkedMesh(tower, new THREE.BoxGeometry(0.14, 0.96, 0.14), 0xc4ad78, {
            position: [cx, ty + 0.48, cz],
            outline: 0.012,
            outlineColor: ink,
          });
        }
      }
      // Bronze alarm bell hanging inside top tier!
      addInkedMesh(tower, new THREE.CylinderGeometry(0.16, 0.24, 0.36, 8), 0x45505e, {
        position: [0, ty + 0.56, 0],
        outline: 0.012,
        outlineColor: ink,
        creases: false,
      });
    } else {
      addInkedMesh(tower, new THREE.BoxGeometry(w, towerHStep, w), 0xffffff, {
        position: [0, ty + towerHStep / 2, 0],
        map: woodTex,
        outline: 0.018,
        outlineColor: ink,
        creaseColor: 0x6b5636,
      });
      // Small dark lookout slit window on each story
      addInkedMesh(tower, new THREE.BoxGeometry(0.22, 0.32, 0.08), 0x473826, {
        position: [0, ty + towerHStep * 0.55, w / 2 + 0.03],
        outline: 0,
        creases: false,
      });
    }
    // Sweeping sori tier skirt eave
    const eaveGeo = createSoriRoofGeo(w * 1.56, w * 1.56, isTopBelfry ? 0.52 : 0.34, 8);
    addInkedMesh(tower, eaveGeo, 0x9c8656, {
      position: [0, ty + (isTopBelfry ? 0.94 : towerHStep - 0.06), 0],
      outline: 0.016,
      outlineColor: ink,
      creaseAngle: 26,
    });
  }
  // Ornate wooden top finial spire (`top ≈ 6.7` at `z = -11.2`, 100% unclipped inside blue sky!)
  addInkedMesh(tower, new THREE.CylinderGeometry(0.06, 0.12, 0.56, 6), 0xb89f68, {
    position: [0, 6.62, 0],
    outline: 0.012,
    outlineColor: ink,
    creases: false,
  });
  group.add(tower);

  // Traditional white-walled, green-eaved Rukongai houses peeking right behind left storefront!
  for (const [hx, hw] of [[-9.6, 2.8], [-6.8, 3.2]]) {
    addInkedMesh(group, new THREE.BoxGeometry(hw, 2.8, 2.4), 0xebebe6, {
      position: [hx, 1.4, -9.8],
      outline: 0.016,
      outlineColor: 0x45544b,
    });
    addInkedMesh(group, createSoriRoofGeo(hw + 0.7, 2.9, 0.92, 8), 0x709480, {
      position: [hx, 2.75, -9.8],
      outline: 0.016,
      outlineColor: 0x354a3f,
    });
  }

  // 3. LEFT RUSTIC TWIN-BAY TIMBER STOREFRONT + ADJACENT TIMBER SHED (x = -7.6, z = -7.2)
  addRukongaiStorefront(group, -7.8, -7.2, { width: 6.4, woodTex, strawRoofTex });

  // Adjacent weathered plank shed with tiny barred square windows
  const shed = new THREE.Group();
  shed.position.set(-3.75, 0, -7.3);
  addInkedMesh(shed, new THREE.BoxGeometry(1.95, 1.55, 2.0), 0xc7ad7d, {
    position: [0, 0.775, 0],
    map: woodTex,
    outline: 0.018,
    outlineColor: ink,
  });
  addInkedMesh(shed, new THREE.BoxGeometry(2.15, 0.52, 2.2), 0x8f7444, {
    position: [0, 1.78, 0.05],
    rotation: [0.22, 0, 0],
    outline: 0.016,
    outlineColor: ink,
  });
  for (const wx of [-0.45, 0.45]) {
    addInkedMesh(shed, new THREE.BoxGeometry(0.28, 0.34, 0.08), 0x4f3e2c, {
      position: [wx, 0.96, 1.02],
      outline: 0.008,
      outlineColor: ink,
    });
  }
  group.add(shed);

  // 4. WOODEN PALISADE FENCE GAP + LEANING 3D SPOKED WAGON WHEEL (x = -1.65, z = -7.8)
  for (let fx = -2.7; fx <= -0.5; fx += 0.24) {
    const fh = 1.65 + ((Math.round(fx * 10) % 3) * 0.07);
    addInkedMesh(group, new THREE.BoxGeometry(0.2, fh, 0.18), 0xbca372, {
      position: [fx, fh / 2, -7.85],
      outline: 0.01,
      outlineColor: ink,
      creases: false,
    });
  }
  // Distant grey-roofed house peeking above the palisade fence
  addInkedMesh(group, createSoriRoofGeo(3.6, 2.2, 0.78, 8), 0xffffff, {
    position: [-1.45, 2.05, -10.4],
    map: greyTileTex,
    outline: 0.016,
    outlineColor: 0x333a45,
  });

  // 3D Spoked Wooden Wagon Wheel leaning casually against the shed corner!
  const wheel = new THREE.Group();
  wheel.position.set(-2.55, 0.52, -6.75);
  wheel.rotation.set(0.08, 0.36, 0.12);
  addInkedMesh(wheel, new THREE.TorusGeometry(0.5, 0.06, 6, 16), 0x5c4128, {
    outline: 0.014,
    outlineColor: ink,
    creases: false,
  });
  addInkedMesh(wheel, new THREE.CylinderGeometry(0.11, 0.11, 0.14, 8), 0x4f3620, {
    rotation: [Math.PI / 2, 0, 0],
    outline: 0.01,
    outlineColor: ink,
    creases: false,
  });
  for (let s = 0; s < 4; s += 1) {
    addInkedMesh(wheel, new THREE.BoxGeometry(0.96, 0.045, 0.045), 0x6b4c30, {
      rotation: [0, 0, (s * Math.PI) / 4],
      outline: 0,
      creases: false,
    });
  }
  group.add(wheel);

  // 5. CENTER GREY-TILE CURVED ROOF SHOP + TWIN DUSTY-ROSE NOREN + BARREL + BAMBOO POLES (x = +1.45, z = -7.2)
  const centerShop = new THREE.Group();
  centerShop.name = 'rukongai_noren_shop';
  centerShop.position.set(1.45, 0, -7.2);

  addInkedMesh(centerShop, new THREE.BoxGeometry(4.4, 2.18, 2.75), 0xe6d6b3, {
    position: [0, 1.09, 0],
    outline: 0.02,
    outlineColor: ink,
    creaseColor: 0x5c4d35,
  });
  // Dark shop entrance + warm orange-brown awning
  addInkedMesh(centerShop, new THREE.BoxGeometry(1.95, 1.52, 0.14), 0x261d18, {
    position: [-0.55, 0.78, 1.36],
    outline: 0.012,
    outlineColor: ink,
  });
  addInkedMesh(centerShop, new THREE.BoxGeometry(2.3, 0.24, 0.76), 0xb87035, {
    position: [-0.55, 1.62, 1.62],
    rotation: [0.3, 0, 0],
    outline: 0.014,
    outlineColor: ink,
  });
  // Twin Iconic Dusty-Rose Split Noren Curtains!
  for (const nx of [-1.02, -0.32]) {
    addInkedMesh(centerShop, new THREE.BoxGeometry(0.64, 1.18, 0.08), 0xab717c, {
      position: [nx, 0.92, 1.62],
      rotation: [0.16, 0, 0],
      outline: 0.014,
      outlineColor: 0x452830,
    });
  }
  // Slatted wooden side panel to right of entrance
  addInkedMesh(centerShop, new THREE.BoxGeometry(1.45, 1.48, 0.18), 0xffffff, {
    position: [1.35, 0.74, 1.36],
    map: woodTex,
    outline: 0.014,
    outlineColor: ink,
  });
  // Sweeping Charcoal-Grey Curved Kawara Roof!
  addInkedMesh(centerShop, createSoriRoofGeo(5.35, 3.65, 1.35, 12), 0xffffff, {
    position: [0, 2.15, 0.08],
    map: greyTileTex,
    outline: 0.022,
    outlineColor: 0x1e232b,
    creaseAngle: 24,
  });
  addInkedMesh(centerShop, new THREE.BoxGeometry(3.5, 0.2, 0.26), 0x6f7887, {
    position: [0, 3.52, 0.08],
    outline: 0.016,
    outlineColor: 0x1e232b,
  });

  // Banded Wooden Water Barrel + Leaning Bamboo Pole Bundle beside shop!
  addInkedMesh(centerShop, new THREE.CylinderGeometry(0.36, 0.33, 0.92, 10), 0x8f7454, {
    position: [1.52, 0.5, 1.82],
    outline: 0.016,
    outlineColor: ink,
    creases: false,
  });
  for (const by of [0.28, 0.72]) {
    addInkedMesh(centerShop, new THREE.TorusGeometry(0.36, 0.03, 5, 12), 0x453a2e, {
      position: [1.52, by, 1.82],
      rotation: [Math.PI / 2, 0, 0],
      outline: 0,
      creases: false,
    });
  }
  for (let bp = 0; bp < 5; bp += 1) {
    addInkedMesh(centerShop, new THREE.CylinderGeometry(0.055, 0.065, 2.25, 6), 0xcfb97e, {
      position: [2.15 + bp * 0.14, 1.08, 1.65],
      rotation: [0.06, 0, -0.05 + bp * 0.025],
      outline: 0.01,
      outlineColor: ink,
      creases: false,
    });
  }
  group.add(centerShop);

  // 6. RIGHT 2-STORY TIMBER BALCONY HALL + SIGNATURE BLACK ROOF CAT! (x = +7.35, z = -7.2)
  addRukongaiStorefront(group, 7.35, -7.2, { width: 6.4, woodTex, strawRoofTex });

  // Upper 2nd-story sunlit cedar balcony pavilion
  const upperHall = new THREE.Group();
  upperHall.position.set(7.45, 2.75, -7.65);
  addInkedMesh(upperHall, new THREE.BoxGeometry(3.8, 1.55, 2.15), 0xe6d4aa, {
    position: [0, 0.78, 0],
    outline: 0.018,
    outlineColor: ink,
  });
  // Slatted balcony railing wrapping upper veranda
  addInkedMesh(upperHall, new THREE.BoxGeometry(4.2, 0.11, 0.14), 0xc48a46, {
    position: [0, 0.72, 1.24],
    outline: 0.012,
    outlineColor: ink,
  });
  for (let rx = -1.95; rx <= 1.95; rx += 0.32) {
    addInkedMesh(upperHall, new THREE.BoxGeometry(0.08, 0.68, 0.08), 0xb87e3c, {
      position: [rx, 0.36, 1.24],
      outline: 0,
      creases: false,
    });
  }
  // Golden-straw pitched upper roof (top ≈ 4.95 — completely unclipped!)
  addInkedMesh(upperHall, new THREE.BoxGeometry(4.45, 0.85, 2.65), 0xffffff, {
    position: [0, 1.88, 0.04],
    rotation: [0.22, 0, 0],
    map: goldRoofTex,
    outline: 0.02,
    outlineColor: ink,
  });
  group.add(upperHall);

  // Iconic Little Black Cat perched on the right roof edge (exact easter egg from liuhunjie.png!)
  const cat = new THREE.Group();
  cat.position.set(10.1, 2.75, -6.5);
  addInkedMesh(cat, new THREE.BoxGeometry(0.32, 0.2, 0.16), 0x1a1a22, { outline: 0.01, outlineColor: 0x0a0a0f, creases: false });
  addInkedMesh(cat, new THREE.SphereGeometry(0.11, 8, 8), 0x1a1a22, { position: [-0.14, 0.14, 0], outline: 0.008, outlineColor: 0x0a0a0f, creases: false });
  addInkedMesh(cat, new THREE.CylinderGeometry(0.025, 0.03, 0.28, 5), 0x1a1a22, { position: [0.18, 0.16, 0], rotation: [0, 0, -0.4], outline: 0, creases: false });
  group.add(cat);

  // Far-right quiet green-white Rukongai cottage peeking past the balcony hall
  addInkedMesh(group, new THREE.BoxGeometry(2.6, 1.65, 2.2), 0xdbe6de, {
    position: [12.1, 0.825, -8.4],
    outline: 0.016,
    outlineColor: 0x3b4d42,
  });
  addInkedMesh(group, createSoriRoofGeo(3.0, 2.5, 0.58, 6), 0x768a82, {
    position: [12.1, 1.65, -8.4],
    outline: 0.016,
    outlineColor: 0x303e38,
  });

  // 7. LUSH VOLUMETRIC BRIGHT-GREEN ROADSIDE SAPLINGS & BUSHES (behind fighting lane z = 0!)
  addVolumetricBush(group, -5.0, 0, -4.6, sprigTex, {
    shadowHex: 0x155c24,
    midHex: 0x2c9c38,
    highlightHex: 0x62d458,
    radius: 0.72,
    sprigCount: 22,
    seed: 411,
  });
  addVolumetricTree(group, 1.35, 0, -4.5, sprigTex, {
    height: 1.35,
    trunkRadius: 0.09,
    trunkColor: 0x5c422c,
    shadowHex: 0x155c24,
    midHex: 0x2e9e3a,
    highlightHex: 0x67d95b,
    sprigCount: 38,
    canopyRadius: 0.82,
    canopySquashY: 0.85,
    seed: 412,
  });
  addVolumetricTree(group, 4.95, 0, -4.5, sprigTex, {
    height: 1.25,
    trunkRadius: 0.085,
    trunkColor: 0x5c422c,
    shadowHex: 0x155c24,
    midHex: 0x2c9c38,
    highlightHex: 0x62d458,
    sprigCount: 36,
    canopyRadius: 0.78,
    canopySquashY: 0.85,
    seed: 413,
  });
  addVolumetricBush(group, 10.8, 0, -4.7, sprigTex, {
    shadowHex: 0x155c24,
    midHex: 0x2c9c38,
    highlightHex: 0x62d458,
    radius: 0.78,
    sprigCount: 22,
    seed: 414,
  });

  // 7b. VER 2 RUKONGAI STREET GROUND & FOREGROUND DRESSING (Ox-Cart Ruts, Ditch Planks, Notice Board & Crates!)
  addWheelRuts(group, 0.25, 28, { color: '#7d5f36', opacity: 0.44 });
  addGroundContactShadow(group, 0, -4.4, 28, 2.5, { opacity: 0.3, color: '#2b2012' });
  addGroundPoolDecal(group, -1.6, 1.9, 6.2, 2.4, {
    color: 'rgba(255, 244, 200, 0.38)',
    edgeColor: 'rgba(255, 244, 200, 0)',
    opacity: 0.45,
    seed: 441,
  });

  // Shallow roadside drainage stone edge + weathered wooden plank footbridges in front of shops
  addStoneCurbRow(group, -3.15, -14, 14, {
    blockLen: 1.45,
    height: 0.1,
    depth: 0.22,
    color: 0x8f8778,
    altColor: 0x7e7668,
    inkColor: ink,
  });
  for (const bx of [-3.4, 2.95]) {
    for (let p = 0; p < 3; p += 1) {
      addInkedMesh(group, new THREE.BoxGeometry(1.45, 0.06, 0.24), p % 2 === 0 ? 0xa88254 : 0x997348, {
        position: [bx, 0.05, -3.4 + p * 0.27],
        outline: 0.008,
        outlineColor: ink,
        creases: false,
      });
    }
  }

  // Traditional Rukongai wooden town notice board (Kosatsu) framing left foreground
  const notice = new THREE.Group();
  notice.position.set(-5.15, 0, 2.55);
  notice.rotation.y = 0.26;
  for (const px of [-0.52, 0.52]) {
    addInkedMesh(notice, new THREE.BoxGeometry(0.1, 1.45, 0.1), 0x5c4228, {
      position: [px, 0.72, 0],
      outline: 0.012,
      outlineColor: ink,
    });
  }
  addInkedMesh(notice, new THREE.BoxGeometry(1.16, 0.72, 0.08), 0xbfa06c, {
    position: [0, 1.02, 0],
    outline: 0.014,
    outlineColor: ink,
  });
  // Pinned parchment notices
  for (const [nx, ny, nw, nh] of [[-0.28, 1.06, 0.34, 0.42], [0.22, 1.02, 0.38, 0.46]]) {
    addInkedMesh(notice, new THREE.BoxGeometry(nw, nh, 0.02), 0xf6ebd4, {
      position: [nx, ny, 0.05],
      outline: 0.006,
      outlineColor: ink,
      creases: false,
    });
  }
  // Slanted protective wooden eaves over board
  addInkedMesh(notice, new THREE.BoxGeometry(1.38, 0.1, 0.44), 0x4d3722, {
    position: [0, 1.48, 0.04],
    rotation: [0.24, 0, 0],
    outline: 0.012,
    outlineColor: ink,
  });
  group.add(notice);

  // Foreground street sacks, crates & clay jars on right & far-left corners
  addStreetCrateCluster(group, 5.55, 2.75, { flip: -1, scale: 0.96 });
  addStreetCrateCluster(group, -6.5, 3.15, { scale: 0.85 });

  // Wild grass & tall reeds along the rustic palisade & foreground shoulders
  addGrassTufts(
    group,
    [
      [-6.1, 2.65, 1.12],
      [-4.2, 3.25, 0.92],
      [-2.1, -2.95, 0.86],
      [0.4, -3.0, 0.95],
      [4.1, -2.95, 0.88],
      [4.5, 3.15, 1.0],
      [6.4, 2.8, 1.15],
      [1.2, 3.4, 0.84],
    ],
    { color: 0x3b8c3b, tipColor: 0x6ec254, inkColor: 0x1e471e, height: 0.38, seed: 451 }
  );

  // Instanced cobblestones, gravel & dry straw twigs along street shoulders (1 draw call!)
  addInstancedGroundScatter(group, {
    seed: 461,
    count: 74,
    geometry: 'pebble',
    palette: [0x948978, 0xaba08d, 0x73695b, 0xbfa97a],
    xRange: [-11, 11],
    zBands: [
      [-3.0, -1.1],
      [1.2, 5.4],
    ],
    scaleRange: [0.07, 0.21],
    name: 'rukongai_cobble_scatter',
  });

  // 8. Stretched bright daytime clouds drifting VERY SLOWLY ("gió thổi hiu hiu") + warm village dust motes
  const clouds = addAnimeClouds(group, [
    [-9.5, 6.9, -22, 6.8, 1.9],
    [-4.2, 8.2, -24, 5.4, 1.6],
    [3.8, 5.6, -21, 7.2, 2.0],
    [11.5, 7.2, -23, 6.4, 1.9],
  ]);

  const dust = createWeatherParticles(group, {
    count: 30,
    colors: [0xfef3c7, 0xd4bc89, 0x86efac],
    size: [0.13, 0.09, 0.04],
    area: { x: 24, yMin: 0.4, yMax: 5.5, zMin: -9.0, zMax: 2.0 },
    drift: { x: -0.22, y: -0.1, z: 0.04 },
    sway: 0.22,
    opacity: 0.72,
    seed: 408,
  });

  return {
    skyGradientCss: 'linear-gradient(180deg, #1676d4 0%, #3798ee 52%, #7cc4fa 82%, #d4bc89 100%)',
    fogColor: 0x82c7f7,
    fogNear: 28,
    fogFar: 74,
    keyLightColor: 0xfff9e6,
    keyLightIntensity: 2.55,
    keyLightPos: [7, 17, 12],
    hemiSky: 0xcce8ff,
    hemiGround: 0x8f7a50,
    hemiIntensity: 1.25,
    update(dt, t) {
      dust.update(dt, t);
      clouds.children.forEach((c, idx) => {
        c.position.x = ((c.position.x + dt * (0.036 + idx * 0.006) + 28) % 56) - 28;
      });
    },
  };
}
