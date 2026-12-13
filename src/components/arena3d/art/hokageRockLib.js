// src/components/arena3d/art/hokageRockLib.js
// Iconic 3D Cel-Shaded Hokage Rock Monument (Núi Hokage — Konohagakure)
// Reconstructs the towering sandstone Hokage cliff & all 5 sculpted stone Hokage faces:
//   1. Hashirama Senju (Đệ Nhất) — Konoha headband + long straight side locks
//   2. Tobirama Senju (Đệ Nhị) — Armored happuri cheek/brow guard + spiky swept-up mane + 3 clan marks
//   3. Hiruzen Sarutobi (Đệ Tam) — Tallest central spiky crown mane + weathered brow + pointed goatee
//   4. Minato Namikaze (Đệ Tứ) — Iconic wild spiky layered bangs + cheek locks + Konoha headband peek
//   5. Tsunade (Đệ Ngũ) — Graceful sculpted jawline + center-parted flowing bangs + Byakugō forehead diamond
// Plus zig-zag cliff stairs, wooden cliffside landings, Konoha ridge observatory domes & Red Hokage Mansion (火)!
import * as THREE from 'three';
import { addInkedMesh, createSculptedRockGeo, makeCanvasTex, seededRand } from './toonPipeline.js';
import { addVolumetricTree } from './foliageLib.js';

// Warm ochre-sandstone cliff texture with vertical sedimentary striations & carved anime shadow bands
function createHokageSandstoneTex(seed = 808) {
  const rand = seededRand(seed);
  return makeCanvasTex(512, 512, (ctx) => {
    const bg = ctx.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, '#dfc092');
    bg.addColorStop(0.55, '#cfa874');
    bg.addColorStop(1, '#b58957');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 512);

    // Vertical anime cliff flutes & weathered fissures (signature look of Hokage Rock!)
    for (let x = 0; x < 512; x += 14) {
      const shade = rand();
      ctx.fillStyle =
        shade > 0.65
          ? 'rgba(255, 240, 206, 0.24)'
          : shade > 0.3
            ? 'rgba(122, 86, 48, 0.22)'
            : 'rgba(84, 56, 30, 0.30)';
      ctx.fillRect(x, 0, 5 + rand() * 9, 512);
    }

    // Horizontal rock strata shelves
    for (let y = 24; y < 512; y += 54) {
      ctx.fillStyle = 'rgba(92, 62, 34, 0.16)';
      ctx.fillRect(0, y, 512, 6 + rand() * 8);
    }

    // Crisp inked rock crack lines
    ctx.strokeStyle = 'rgba(62, 42, 22, 0.48)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 28; i += 1) {
      let cx = rand() * 512;
      let cy = rand() * 512;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 3; s += 1) {
        cx += (rand() - 0.5) * 28;
        cy += 24 + rand() * 54;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
  }, { repeatX: 3, repeatY: 1 });
}

// High-contrast cel-shaded carved stone facial relief texture tailored to each Hokage's distinct likeness
function createHokageFaceReliefTex(id) {
  return makeCanvasTex(256, 256, (ctx) => {
    // Warm sunlit sandstone base + left/right sculptural shading
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, '#ebd0a4');
    grad.addColorStop(0.55, '#d5b07e');
    grad.addColorStop(1, '#a97e4f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle stone chisel texture
    ctx.fillStyle = 'rgba(98, 66, 36, 0.08)';
    for (let i = 0; i < 18; i += 1) {
      ctx.fillRect(10 + i * 13, 0, 4, 256);
    }

    // Cheekbone shadow planes (classic anime stone monument contrast)
    ctx.fillStyle = 'rgba(110, 74, 40, 0.28)';
    ctx.beginPath();
    ctx.moveTo(16, 118);
    ctx.lineTo(54, 150);
    ctx.lineTo(44, 232);
    ctx.lineTo(12, 232);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(240, 118);
    ctx.lineTo(202, 150);
    ctx.lineTo(212, 232);
    ctx.lineTo(244, 232);
    ctx.closePath();
    ctx.fill();

    // Deep recessed eye sockets (bold readability from distance!)
    const isFemale = id === 'tsunade';
    const isElder = id === 'hiruzen';
    const browY = isElder ? 92 : 96;

    // Furrowed brow shadow arch
    ctx.fillStyle = '#6c4928';
    ctx.beginPath();
    ctx.moveTo(46, browY - 4);
    ctx.lineTo(116, browY + (isElder ? 10 : 4));
    ctx.lineTo(128, browY + 12);
    ctx.lineTo(140, browY + (isElder ? 10 : 4));
    ctx.lineTo(210, browY - 4);
    ctx.lineTo(206, browY + 16);
    ctx.lineTo(142, browY + 24);
    ctx.lineTo(128, browY + 20);
    ctx.lineTo(114, browY + 24);
    ctx.lineTo(50, browY + 16);
    ctx.closePath();
    ctx.fill();

    // Sculpted stone eyes (almond lids + hollow shadow + pale carved sclera)
    for (const side of [-1, 1]) {
      const ex = 128 + side * 46;
      const ey = browY + 24;
      // Dark carved upper lid recess
      ctx.fillStyle = '#472d16';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 24, isFemale ? 11 : 10, side * (isElder ? -0.14 : -0.06), 0, Math.PI * 2);
      ctx.fill();

      // Pale sandstone eyeball relief
      ctx.fillStyle = '#e7caa0';
      ctx.beginPath();
      ctx.ellipse(ex, ey + 2, 17, isFemale ? 7 : 6, side * -0.04, 0, Math.PI * 2);
      ctx.fill();

      // Subtle carved pupil depression
      ctx.fillStyle = '#5c3c1e';
      ctx.beginPath();
      ctx.arc(ex, ey + 2, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center nose bridge highlight + shadow underside
    ctx.fillStyle = '#f2d9b1';
    ctx.fillRect(120, browY + 18, 16, 48);
    ctx.fillStyle = '#6e4a28';
    ctx.beginPath();
    ctx.moveTo(112, 168);
    ctx.lineTo(128, 178);
    ctx.lineTo(144, 168);
    ctx.lineTo(136, 160);
    ctx.lineTo(120, 160);
    ctx.closePath();
    ctx.fill();

    // Sculpted mouth & lower lip shadow
    ctx.strokeStyle = '#4b2f17';
    ctx.lineWidth = isFemale ? 5 : 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (isElder) {
      ctx.moveTo(96, 200);
      ctx.quadraticCurveTo(128, 190, 160, 200);
    } else if (isFemale) {
      ctx.moveTo(104, 196);
      ctx.quadraticCurveTo(128, 201, 152, 196);
    } else {
      ctx.moveTo(96, 198);
      ctx.lineTo(160, 198);
    }
    ctx.stroke();

    // Lower lip carved shadow crescent
    ctx.fillStyle = 'rgba(84, 54, 28, 0.55)';
    ctx.beginPath();
    ctx.ellipse(128, 211, isFemale ? 18 : 22, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Character-specific iconic carved markings
    if (id === 'tobirama') {
      // Tobirama's iconic 3 diagonal clan markings on cheeks & chin!
      ctx.strokeStyle = '#5e381a';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(46, 158);
      ctx.lineTo(74, 174);
      ctx.moveTo(210, 158);
      ctx.lineTo(182, 174);
      ctx.moveTo(128, 218);
      ctx.lineTo(128, 240);
      ctx.stroke();
    } else if (id === 'hiruzen') {
      // Mature weathered nasolabial & forehead frown lines
      ctx.strokeStyle = '#6b4726';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(102, 166);
      ctx.quadraticCurveTo(84, 186, 86, 208);
      ctx.moveTo(154, 166);
      ctx.quadraticCurveTo(172, 186, 170, 208);
      ctx.moveTo(120, 68);
      ctx.lineTo(120, 88);
      ctx.moveTo(136, 68);
      ctx.lineTo(136, 88);
      ctx.stroke();
    } else if (id === 'tsunade') {
      // Tsunade's iconic Byakugō diamond seal carved on center of forehead!
      ctx.fillStyle = '#6c4527';
      ctx.beginPath();
      ctx.moveTo(128, 52);
      ctx.lineTo(138, 68);
      ctx.lineTo(128, 84);
      ctx.lineTo(118, 68);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c89e6b';
      ctx.beginPath();
      ctx.moveTo(128, 59);
      ctx.lineTo(133, 68);
      ctx.lineTo(128, 77);
      ctx.lineTo(123, 68);
      ctx.closePath();
      ctx.fill();
    }
  });
}

// Konoha Leaf headband plate texture (carved sandstone) for Hashirama & Minato
function createSandstoneHeadbandTex() {
  return makeCanvasTex(256, 80, (ctx) => {
    ctx.fillStyle = '#e4c798';
    ctx.fillRect(0, 0, 256, 80);
    ctx.strokeStyle = '#5c3e20';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 72);
    // Konoha leaf spiral carved in stone
    ctx.strokeStyle = '#4f3319';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(128, 42, 18, 0.25, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(128, 42, 8, 0, Math.PI * 1.55);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(144, 48);
    ctx.lineTo(166, 56);
    ctx.stroke();
  });
}

// Helper: curved tapered stone hair lock for Hokage monument hair crowns
function createStoneSpikeLock(points, baseR = 0.28, tipR = 0.04) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const geo = new THREE.TubeGeometry(curve, 8, baseR, 5, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const ring = Math.floor(i / 6);
    const t = Math.min(1, ring / 8);
    const c = curve.getPoint(t);
    const taper = 1 - t + t * (tipR / baseR);
    pos.setXYZ(
      i,
      c.x + (pos.getX(i) - c.x) * taper,
      c.y + (pos.getY(i) - c.y) * taper,
      c.z + (pos.getZ(i) - c.z) * taper
    );
  }
  geo.computeVertexNormals();
  return geo;
}

// Sculpted 3D Stone Hokage Head protruding directly out of the sandstone cliff face!
function addSculptedHokageFace(parent, id, x, y, z, { scale = 1, sandstoneTex, headbandTex }) {
  const g = new THREE.Group();
  g.name = `hokage_face_${id}`;
  g.position.set(x, y, z);
  g.scale.setScalar(scale);

  const stoneLight = 0xe2c394;
  const stoneMid = 0xcfa874;
  const stoneDark = 0x9c7446;
  const ink = 0x3b2817;
  const faceTex = createHokageFaceReliefTex(id);

  // Carved rocky shoulder/neck plinth fusing face seamlessly into the cliff wall
  addInkedMesh(g, new THREE.CylinderGeometry(1.05, 1.38, 1.75, 8), stoneDark, {
    position: [0, -1.65, -0.35],
    map: sandstoneTex,
    outline: 0.032,
    outlineColor: ink,
    creases: false,
  });

  // Main sculpted cranium & angled jawline protruding forward from the cliff
  const jawW = id === 'tsunade' ? 1.56 : id === 'minato' ? 1.6 : 1.74;
  const headH = id === 'hiruzen' ? 2.24 : 2.12;
  addInkedMesh(g, new THREE.BoxGeometry(jawW, headH, 1.45), stoneMid, {
    position: [0, 0, 0.05],
    map: sandstoneTex,
    outline: 0.038,
    outlineColor: ink,
    creaseColor: ink,
    creaseAngle: 32,
  });

  // Sculpted front face relief plane slightly recessed/curved onto the stone head
  const facePlate = new THREE.Mesh(
    new THREE.PlaneGeometry(jawW * 0.94, headH * 0.92),
    new THREE.MeshBasicMaterial({ map: faceTex })
  );
  facePlate.position.set(0, -0.02, 0.79);
  g.add(facePlate);

  // Tapered chin wedge under face for strong 3D profile silhouette
  addInkedMesh(g, new THREE.BoxGeometry(jawW * 0.64, 0.44, 0.96), stoneLight, {
    position: [0, -headH * 0.52, 0.25],
    rotation: [0.18, 0, 0],
    outline: 0.026,
    outlineColor: ink,
    creases: false,
  });

  // Real 3D protruding sculpted stone nose bridge & brow ridge so directional light casts anime shadows!
  addInkedMesh(g, new THREE.ConeGeometry(0.17, 0.56, 4), stoneLight, {
    position: [0, -0.14, 0.91],
    rotation: [Math.PI * 0.42, Math.PI / 4, 0],
    outline: 0.02,
    outlineColor: ink,
    creases: false,
  });
  addInkedMesh(g, new THREE.BoxGeometry(jawW * 0.84, id === 'tsunade' ? 0.14 : 0.2, 0.3), stoneLight, {
    position: [0, id === 'tsunade' ? 0.26 : 0.34, 0.76],
    outline: 0.02,
    outlineColor: ink,
    creases: false,
  });

  // Distinct signature hair / helmet / beard sculptures for each of the 5 Hokage
  if (id === 'hashirama') {
    // 1ST HOKAGE: Wide Konoha forehead protector headband + thick long straight stone hair framing cheeks
    addInkedMesh(g, new THREE.BoxGeometry(1.94, 0.52, 1.56), 0xd4b282, {
      position: [0, 0.76, 0.14],
      outline: 0.034,
      outlineColor: ink,
    });
    addInkedMesh(g, new THREE.BoxGeometry(1.36, 0.42, 0.18), 0xffffff, {
      position: [0, 0.76, 0.92],
      map: headbandTex,
      outline: 0.02,
      outlineColor: ink,
    });
    // Rounded crown hair cap above headband
    addInkedMesh(g, new THREE.SphereGeometry(1.06, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), stoneMid, {
      position: [0, 0.92, -0.02],
      scale: [1.0, 0.72, 0.88],
      map: sandstoneTex,
      outline: 0.032,
      outlineColor: ink,
      creases: false,
    });
    // Long thick straight side hair columns framing Hashirama's face
    for (const sx of [-1.05, 1.05]) {
      addInkedMesh(g, new THREE.BoxGeometry(0.46, 2.35, 1.08), stoneDark, {
        position: [sx, -0.18, -0.04],
        rotation: [0, 0, sx < 0 ? 0.06 : -0.06],
        map: sandstoneTex,
        outline: 0.03,
        outlineColor: ink,
      });
    }
  } else if (id === 'tobirama') {
    // 2ND HOKAGE: Iconic armored happuri face-guard framing forehead & cheeks + swept-up spiky stone hair!
    // Curved forehead armor band
    addInkedMesh(g, new THREE.BoxGeometry(1.92, 0.44, 1.54), 0xc7a372, {
      position: [0, 0.68, 0.16],
      outline: 0.034,
      outlineColor: ink,
    });
    // Center brow visor point dipping slightly between eyebrows (signature Tobirama happuri!)
    addInkedMesh(g, new THREE.ConeGeometry(0.26, 0.34, 4), 0xdab888, {
      position: [0, 0.44, 0.9],
      rotation: [Math.PI, Math.PI / 4, 0],
      outline: 0.02,
      outlineColor: ink,
      creases: false,
    });
    // Rigid side cheek/jaw armor plates flanking both sides of Tobirama's face
    for (const sx of [-0.94, 0.94]) {
      addInkedMesh(g, new THREE.BoxGeometry(0.36, 1.72, 1.15), 0xbe9866, {
        position: [sx, -0.22, 0.24],
        rotation: [0, 0, sx < 0 ? -0.06 : 0.06],
        outline: 0.03,
        outlineColor: ink,
      });
      // Rectangular armored ear-rivet plates
      addInkedMesh(g, new THREE.BoxGeometry(0.24, 0.56, 0.56), 0xd8b786, {
        position: [sx * 1.12, -0.12, 0.22],
        outline: 0.024,
        outlineColor: ink,
      });
    }
    // Swept-up spiky silver-stone hair spikes fanning above the happuri crown
    const tobiSpikes = [
      [[0, 0.85, 0.15], [0, 1.48, -0.05], [0, 1.92, -0.45]],
      [[-0.45, 0.82, 0.15], [-0.68, 1.4, -0.02], [-0.88, 1.78, -0.35]],
      [[0.45, 0.82, 0.15], [0.68, 1.4, -0.02], [0.88, 1.78, -0.35]],
      [[-0.82, 0.72, 0.1], [-1.18, 1.18, -0.05], [-1.36, 1.42, -0.35]],
      [[0.82, 0.72, 0.1], [1.18, 1.18, -0.05], [1.36, 1.42, -0.35]],
    ];
    for (const pts of tobiSpikes) {
      addInkedMesh(g, createStoneSpikeLock(pts, 0.34, 0.06), stoneLight, {
        map: sandstoneTex,
        outline: 0.03,
        outlineColor: ink,
        creases: false,
      });
    }
  } else if (id === 'hiruzen') {
    // 3RD HOKAGE: Tallest central majestic swept-up spiky crown mane + iconic pointed stone goatee beard!
    const hiruzenCrown = [
      [[0, 0.96, 0.15], [0, 1.72, 0.0], [0, 2.38, -0.35]],
      [[-0.46, 0.92, 0.12], [-0.72, 1.62, -0.02], [-0.95, 2.18, -0.32]],
      [[0.46, 0.92, 0.12], [0.72, 1.62, -0.02], [0.95, 2.18, -0.32]],
      [[-0.86, 0.78, 0.08], [-1.26, 1.32, -0.05], [-1.52, 1.72, -0.35]],
      [[0.86, 0.78, 0.08], [1.26, 1.32, -0.05], [1.52, 1.72, -0.35]],
      [[-1.02, 0.35, 0.02], [-1.34, 0.42, -0.1], [-1.46, 0.12, -0.35]],
      [[1.02, 0.35, 0.02], [1.34, 0.42, -0.1], [1.46, 0.12, -0.35]],
    ];
    for (const pts of hiruzenCrown) {
      addInkedMesh(g, createStoneSpikeLock(pts, 0.38, 0.06), stoneLight, {
        map: sandstoneTex,
        outline: 0.034,
        outlineColor: ink,
        creases: false,
      });
    }
    // Iconic sculpted pointed goatee beard jutting cleanly below Hiruzen's chin!
    addInkedMesh(g, new THREE.ConeGeometry(0.46, 0.92, 6), stoneLight, {
      position: [0, -1.42, 0.44],
      rotation: [Math.PI, 0, 0],
      outline: 0.03,
      outlineColor: ink,
      creases: false,
    });
  } else if (id === 'minato') {
    // 4TH HOKAGE: Iconic wild spiky layered blonde-stone hair tufts + long cheek-framing side bangs!
    // Subtle Konoha headband tucked under bangs
    addInkedMesh(g, new THREE.BoxGeometry(1.52, 0.32, 0.18), 0xffffff, {
      position: [0, 0.62, 0.84],
      map: headbandTex,
      outline: 0.016,
      outlineColor: ink,
    });
    const minatoSpikes = [
      // Wild jagged top & outer radial spikes (unmistakable Yellow Flash silhouette!)
      [[0, 0.9, 0.12], [-0.15, 1.48, 0.02], [-0.32, 1.92, -0.2]],
      [[0.22, 0.92, 0.12], [0.46, 1.5, 0.02], [0.72, 1.88, -0.2]],
      [[-0.56, 0.82, 0.1], [-1.05, 1.24, 0.0], [-1.52, 1.38, -0.18]],
      [[0.56, 0.82, 0.1], [1.05, 1.24, 0.0], [1.52, 1.38, -0.18]],
      [[-0.84, 0.45, 0.08], [-1.36, 0.56, -0.02], [-1.72, 0.32, -0.2]],
      [[0.84, 0.45, 0.08], [1.36, 0.56, -0.02], [1.72, 0.32, -0.2]],
      // 3 crisp spiky bangs dropping across forehead (stopped cleanly above eyes!)
      [[-0.42, 0.95, 0.52], [-0.46, 0.58, 0.88], [-0.36, 0.24, 0.92]],
      [[0.02, 0.98, 0.54], [0.05, 0.62, 0.92], [-0.04, 0.28, 0.94]],
      [[0.44, 0.95, 0.52], [0.48, 0.58, 0.88], [0.38, 0.24, 0.92]],
      // 2 long iconic jaw-framing bangs dropping past cheeks
      [[-0.78, 0.74, 0.38], [-0.94, -0.18, 0.62], [-0.76, -1.24, 0.54]],
      [[0.78, 0.74, 0.38], [0.94, -0.18, 0.62], [0.76, -1.24, 0.54]],
    ];
    for (const pts of minatoSpikes) {
      addInkedMesh(g, createStoneSpikeLock(pts, 0.28, 0.045), stoneLight, {
        map: sandstoneTex,
        outline: 0.028,
        outlineColor: ink,
        creases: false,
      });
    }
  } else if (id === 'tsunade') {
    // 5TH HOKAGE: Smooth arched crown + 3D Byakugō forehead diamond seal + center-parted flowing bangs!
    addInkedMesh(g, new THREE.OctahedronGeometry(0.14, 0), 0x8a5b32, {
      position: [0, 0.52, 0.82],
      scale: [0.75, 1.35, 0.35],
      outline: 0.014,
      outlineColor: ink,
      creases: false,
    });
    addInkedMesh(g, new THREE.SphereGeometry(1.12, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), stoneLight, {
      position: [0, 0.84, -0.04],
      scale: [1.08, 0.78, 0.92],
      map: sandstoneTex,
      outline: 0.034,
      outlineColor: ink,
      creases: false,
    });
    // Thick sweeping parted bangs framing left & right sides gracefully down past jaw
    const tsunadeLocks = [
      [[-0.12, 1.18, 0.32], [-0.88, 0.82, 0.52], [-1.08, -0.25, 0.48], [-0.92, -1.35, 0.34]],
      [[0.12, 1.18, 0.32], [0.88, 0.82, 0.52], [1.08, -0.25, 0.48], [0.92, -1.35, 0.34]],
      [[-0.55, 1.05, 0.1], [-1.22, 0.42, 0.14], [-1.26, -0.82, 0.06]],
      [[0.55, 1.05, 0.1], [1.22, 0.42, 0.14], [1.26, -0.82, 0.06]],
    ];
    for (const pts of tsunadeLocks) {
      addInkedMesh(g, createStoneSpikeLock(pts, 0.38, 0.14), stoneLight, {
        map: sandstoneTex,
        outline: 0.032,
        outlineColor: ink,
        creases: false,
      });
    }
  }

  parent.add(g);
  return g;
}

// Iconic Red Konoha Hokage Residence Mansion (`火` plaque + domed roof with white ribs!)
function addHokageResidenceMansion(parent, x, z) {
  const g = new THREE.Group();
  g.name = 'hokage_residence_mansion';
  g.position.set(x, 0, z);
  const ink = 0x3b1d18;

  // Wide lower red-terracotta tiered base
  addInkedMesh(g, new THREE.CylinderGeometry(2.35, 2.75, 2.55, 12), 0xbe4b3d, {
    position: [0, 1.28, 0],
    outline: 0.024,
    outlineColor: ink,
  });
  // Upper stepped tier + golden cornice trim
  addInkedMesh(g, new THREE.CylinderGeometry(1.78, 2.1, 1.05, 12), 0xcf5646, {
    position: [0, 3.05, 0],
    outline: 0.022,
    outlineColor: ink,
  });
  // Signature domed white-ribbed rooftop crown
  addInkedMesh(g, new THREE.SphereGeometry(1.68, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), 0xdce4e8, {
    position: [0, 3.55, 0],
    scale: [1, 0.72, 1],
    outline: 0.022,
    outlineColor: 0x3b4852,
    creases: false,
  });
  // Iconic circular `火` (Fire) Hokage emblem plaque on front facade
  const fireTex = makeCanvasTex(128, 128, (ctx) => {
    ctx.fillStyle = '#f8f1dc';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#6b231b';
    ctx.lineWidth = 10;
    ctx.strokeRect(6, 6, 116, 116);
    ctx.fillStyle = '#9e2a20';
    ctx.font = 'bold 82px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('火', 64, 68);
  });
  addInkedMesh(g, new THREE.BoxGeometry(0.92, 0.92, 0.16), 0xffffff, {
    position: [0, 2.95, 1.98],
    map: fireTex,
    outline: 0.016,
    outlineColor: ink,
  });

  parent.add(g);
  return g;
}

// Complete Hokage Rock Monument Backdrop (Mountain Cliff + 5 Hokage Faces + Stairs + Ridge Domes + Forest Belt)
export function addHokageRockMonument(parent, sprigTex) {
  const monument = new THREE.Group();
  monument.name = 'konoha_hokage_rock_monument';

  const sandstoneTex = createHokageSandstoneTex(808);
  const headbandTex = createSandstoneHeadbandTex();
  const ink = 0x3a2817;

  // 1. MASSIVE SANDSTONE HOKAGE MOUNTAIN CLIFF FACE (spanning x = -28..+28, rising to y = 10.7!)
  const cliffZ = -23.8;

  // Main broad sandstone cliff wall backing all 5 Hokage faces (raised +0.7 so all 5 chins clear every shop roof/tank!)
  addInkedMesh(monument, new THREE.BoxGeometry(27.5, 11.4, 5.2), 0xd4ae7a, {
    position: [0, 5.7, cliffZ - 1.2],
    map: sandstoneTex,
    outline: 0.05,
    outlineColor: ink,
    creaseColor: 0x5c3e20,
    creaseAngle: 30,
  });

  // Sculpted buttress rock pillars framing between & around the 5 Hokage faces for rich relief depth
  for (const [bx, by, bw, bh, bz, col] of [
    [-11.8, 5.5, 6.8, 11.0, cliffZ - 0.9, 0xcca470],
    [-17.6, 5.3, 7.6, 10.6, cliffZ - 0.3, 0xc39a65],
    [-23.8, 5.1, 7.2, 10.2, cliffZ + 0.5, 0xb88f5c],
    [11.6, 5.6, 6.4, 11.2, cliffZ - 0.8, 0xc9a06c],
    // Dramatic shadowed right canyon ravine slope (matches reference image 2!)
    [17.4, 5.9, 7.8, 11.8, cliffZ + 0.6, 0x7a6552],
    [23.5, 6.1, 8.2, 12.2, cliffZ + 1.8, 0x625042],
  ]) {
    addInkedMesh(monument, new THREE.BoxGeometry(bw, bh, 4.6), col, {
      position: [bx, by, bz],
      map: sandstoneTex,
      outline: 0.045,
      outlineColor: ink,
      creaseAngle: 32,
    });
  }

  // Rugged organic mountain rock crags & peaks crowning the top of Hokage Cliff (y = 11.4..13.2)
  for (const [rx, ry, rz, rad, sx, sy, col, seed] of [
    [-15.2, 11.6, cliffZ - 2.6, 2.2, 1.35, 1.15, 0xbc9566, 811],
    [-9.5, 11.4, cliffZ - 2.2, 1.85, 1.6, 0.72, 0xcba474, 812],
    [5.2, 11.8, cliffZ - 3.2, 2.35, 1.45, 1.18, 0xb89062, 813],
    [12.4, 11.6, cliffZ - 2.4, 2.15, 1.55, 0.88, 0x9b7a58, 814],
    [19.2, 11.7, cliffZ - 1.2, 2.4, 1.5, 0.92, 0x735e4c, 815],
  ]) {
    addInkedMesh(
      monument,
      createSculptedRockGeo(rad, { seed, stretchX: sx, stretchY: sy, stretchZ: 0.85 }),
      col,
      {
        position: [rx, ry, rz],
        map: sandstoneTex,
        outline: 0.042,
        outlineColor: ink,
        creaseAngle: 34,
      }
    );
  }

  // Iconic Konoha ridge observatory domes perched atop the left crest of Hokage Rock (from anime ref image 2!)
  for (const [dx, dr, dh] of [
    [-8.6, 1.45, 1.05],
    [-5.8, 1.35, 0.92],
    [-3.1, 1.25, 0.85],
  ]) {
    addInkedMesh(monument, new THREE.SphereGeometry(dr, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.5), 0xa85652, {
      position: [dx, 11.4, cliffZ - 2.2],
      scale: [1, dh / dr, 0.85],
      outline: 0.026,
      outlineColor: 0x452220,
      creases: false,
    });
  }

  // 2. ALL 5 SCULPTED 3D HOKAGE FACES (Hashirama -> Tobirama -> Hiruzen -> Minato -> Tsunade)
  // Staggered heights match both reference photos verbatim; elevated cleanly above every rooftop & water tank!
  const faceZ = cliffZ + 1.45;
  addSculptedHokageFace(monument, 'hashirama', -7.25, 9.35, faceZ, {
    scale: 1.04,
    sandstoneTex,
    headbandTex,
  });
  addSculptedHokageFace(monument, 'tobirama', -3.65, 8.6, faceZ + 0.1, {
    scale: 1.02,
    sandstoneTex,
    headbandTex,
  });
  addSculptedHokageFace(monument, 'hiruzen', 0.0, 9.7, faceZ + 0.22, {
    scale: 1.1,
    sandstoneTex,
    headbandTex,
  });
  addSculptedHokageFace(monument, 'minato', 3.65, 8.5, faceZ + 0.12, {
    scale: 1.0,
    sandstoneTex,
    headbandTex,
  });
  addSculptedHokageFace(monument, 'tsunade', 7.3, 9.45, faceZ + 0.06, {
    scale: 1.06,
    sandstoneTex,
    headbandTex,
  });

  // 3. ZIG-ZAG CLIFFSIDE STAIRS & WOODEN MAINTENANCE LANDINGS (signature detail from anime ref image 2!)
  const stairMatColor = 0xe8cfa0;
  // Upper-left diagonal stairway descending from Hashirama's chin toward far left cliff
  addInkedMesh(monument, new THREE.BoxGeometry(6.8, 0.24, 0.5), stairMatColor, {
    position: [-12.6, 7.75, faceZ - 0.15],
    rotation: [0, 0, 0.28],
    outline: 0.016,
    outlineColor: ink,
  });
  // Lower zig-zag stair flight returning right
  addInkedMesh(monument, new THREE.BoxGeometry(6.2, 0.24, 0.5), stairMatColor, {
    position: [-12.2, 6.25, faceZ - 0.1],
    rotation: [0, 0, -0.24],
    outline: 0.016,
    outlineColor: ink,
  });
  // Small cantilevered cliffside wooden shelters beneath the monument
  for (const [sx, sy] of [
    [-10.4, 5.25],
    [-4.8, 5.45],
    [-1.4, 5.55],
  ]) {
    addInkedMesh(monument, new THREE.BoxGeometry(1.15, 0.56, 0.65), 0xe6d6b5, {
      position: [sx, sy, faceZ - 0.05],
      outline: 0.016,
      outlineColor: ink,
    });
    addInkedMesh(monument, new THREE.BoxGeometry(1.32, 0.18, 0.82), 0x804232, {
      position: [sx, sy + 0.35, faceZ - 0.02],
      outline: 0.014,
      outlineColor: ink,
    });
  }

  // 4. LUSH KONOHA FOREST CANOPY BELT hugging the foot of Hokage Rock (z = -18.8)
  for (const [tx, tz, rad, seed] of [
    [-13.5, -18.8, 1.95, 831],
    [-9.6, -18.6, 1.75, 832],
    [-5.8, -18.9, 1.65, 833],
    [1.8, -18.8, 1.75, 834],
    [5.9, -18.7, 1.85, 835],
    [10.2, -18.5, 1.95, 836],
    [14.2, -18.2, 2.05, 837],
  ]) {
    addVolumetricTree(monument, tx, 0.4, tz, sprigTex, {
      height: 2.6,
      trunkRadius: 0.22,
      trunkColor: 0x4f3824,
      shadowHex: 0x1e4c26,
      midHex: 0x3b7d38,
      highlightHex: 0x6cb54c,
      sprigCount: 34,
      canopyRadius: rad,
      canopySquashY: 0.78,
      seed,
    });
  }

  // 5. Iconic Red Hokage Residence Mansion (`火`) nestled in front of the mountain base!
  addHokageResidenceMansion(monument, -1.85, -15.6);

  parent.add(monument);
  return monument;
}
