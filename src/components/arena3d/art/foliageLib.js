// src/components/arena3d/art/foliageLib.js
// 3D Volumetric Cel-Shaded Foliage System:
// - Spawns 55-90 angled hand-inked leaf-sprig cards per tree inside a true 3D canopy volume using InstancedMesh
// - Per-instance sunlit-crown / shadow-underside tinting for authentic Studio Ghibli / nhaikanji.com volume!
import * as THREE from 'three';
import { addInkedMesh, makeCanvasTex, seededRand } from './toonPipeline.js';

// Crisp stylized multi-leaf sprig alpha-cutout texture (drawn once, shared across an entire grove!)
export function createLeafSprigTexture({ inkColor = '#16241b', seed = 10 } = {}) {
  const rand = seededRand(seed);
  return makeCanvasTex(256, 256, (ctx) => {
    ctx.clearRect(0, 0, 256, 256);
    const leaves = [];
    for (let i = 0; i < 14; i += 1) {
      const ang = (i / 14) * Math.PI * 2 + (rand() - 0.5) * 0.35;
      const dist = i < 4 ? rand() * 24 : 28 + rand() * 54;
      leaves.push({
        x: 128 + Math.cos(ang) * dist,
        y: 128 + Math.sin(ang) * dist * 0.9,
        rx: 22 + rand() * 14,
        ry: 13 + rand() * 9,
        rot: ang + (rand() - 0.5) * 0.5,
      });
    }

    // Crisp outer ink silhouette
    ctx.fillStyle = inkColor;
    for (const l of leaves) {
      ctx.save();
      ctx.translate(l.x, l.y);
      ctx.rotate(l.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, l.rx + 4.5, l.ry + 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // White/neutral interior tinted per-instance by InstancedMesh color (with subtle top/bottom leaf shading)
    for (const l of leaves) {
      ctx.save();
      ctx.translate(l.x, l.y);
      ctx.rotate(l.rot);
      ctx.fillStyle = l.y < 120 ? '#ffffff' : l.y < 155 ? '#e4e9e6' : '#c2cbc6';
      ctx.beginPath();
      ctx.ellipse(0, 0, l.rx, l.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  });
}

// Creates a single volumetric cel-shaded tree (or pine clinging to a cliff!) with 1 InstancedMesh canopy
export function addVolumetricTree(parent, x, y, z, sprigTex, {
  height = 4.2,
  trunkRadius = 0.2,
  trunkColor = 0x5c3f2e,
  shadowHex = 0x225236,
  midHex = 0x3b8552,
  highlightHex = 0x6ec27a,
  sprigCount = 62,
  canopyRadius = 1.85,
  canopySquashY = 0.72,
  leanX = 0,
  scale = 1,
  seed = 77,
} = {}) {
  const rand = seededRand(seed);
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);

  // Curved tapered trunk
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanX * 0.45, height * 0.48, (rand() - 0.5) * 0.25),
    new THREE.Vector3(leanX, height * 0.92, (rand() - 0.5) * 0.35),
  ]);
  const trunkGeo = new THREE.TubeGeometry(curve, 8, trunkRadius, 7, false);
  const tp = trunkGeo.attributes.position;
  for (let i = 0; i < tp.count; i += 1) {
    const ty = tp.getY(i);
    const ratio = Math.max(0.38, 1.15 - (ty / height) * 0.78);
    const cPt = curve.getPoint(Math.max(0, Math.min(1, ty / (height * 0.92))));
    tp.setX(i, cPt.x + (tp.getX(i) - cPt.x) * ratio);
    tp.setZ(i, cPt.z + (tp.getZ(i) - cPt.z) * ratio);
  }
  trunkGeo.computeVertexNormals();
  addInkedMesh(g, trunkGeo, trunkColor, { outline: 0.024, creases: false });

  // 3 forked boughs reaching into the leaf dome
  for (let b = 0; b < 3; b += 1) {
    const ang = (b / 3) * Math.PI * 2 + rand() * 0.7;
    const start = curve.getPoint(0.58 + b * 0.1);
    const bCurve = new THREE.CatmullRomCurve3([
      start,
      new THREE.Vector3(start.x + Math.cos(ang) * 0.6, start.y + 0.48, start.z + Math.sin(ang) * 0.5),
      new THREE.Vector3(start.x + Math.cos(ang) * 1.15, start.y + 0.95, start.z + Math.sin(ang) * 0.9),
    ]);
    addInkedMesh(g, new THREE.TubeGeometry(bCurve, 5, trunkRadius * 0.45, 5, false), trunkColor, {
      outline: 0.016,
      creases: false,
    });
  }

  // Volumetric 3D InstancedMesh leaf-sprig dome (1 draw call for 60+ lush sprigs!)
  const cardGeo = new THREE.PlaneGeometry(1.18, 1.05);
  const cardMat = new THREE.MeshBasicMaterial({
    map: sprigTex,
    transparent: true,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
  });
  const inst = new THREE.InstancedMesh(cardGeo, cardMat, sprigCount);
  const dummy = new THREE.Object3D();
  const cShadow = new THREE.Color(shadowHex);
  const cMid = new THREE.Color(midHex);
  const cHigh = new THREE.Color(highlightHex);
  const cTmp = new THREE.Color();

  const crownCenterY = height + canopyRadius * 0.25;
  for (let i = 0; i < sprigCount; i += 1) {
    // Fibonacci-like spherical shell + inner volume fill
    const u = rand();
    const v = rand();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const r = canopyRadius * (0.42 + 0.62 * Math.cbrt(rand()));
    const sx = leanX + Math.sin(phi) * Math.cos(theta) * r;
    const sy = crownCenterY + Math.cos(phi) * r * canopySquashY;
    const sz = Math.sin(phi) * Math.sin(theta) * r * 0.82;

    dummy.position.set(sx, sy, sz);
    // Keep cards roughly facing camera with natural organic tilt so canopy feels rich from front & side
    dummy.rotation.set((rand() - 0.5) * 0.45, (rand() - 0.5) * 0.55, rand() * Math.PI * 2);
    const sc = 0.72 + rand() * 0.68;
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);

    // 3-band sunlit cel shading across canopy height
    const ny = (sy - (crownCenterY - canopyRadius * canopySquashY)) / (canopyRadius * canopySquashY * 2);
    if (ny > 0.64) cTmp.copy(cHigh);
    else if (ny > 0.3) cTmp.copy(cMid);
    else cTmp.copy(cShadow);
    inst.setColorAt(i, cTmp);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  g.add(inst);

  parent.add(g);
  return g;
}

// Volumetric cel-shaded bush cluster (1 InstancedMesh)
export function addVolumetricBush(parent, x, y, z, sprigTex, {
  shadowHex = 0x265c3b,
  midHex = 0x428f58,
  highlightHex = 0x6ec27a,
  radius = 0.95,
  sprigCount = 24,
  seed = 33,
} = {}) {
  const rand = seededRand(seed);
  const cardGeo = new THREE.PlaneGeometry(0.82, 0.72);
  const cardMat = new THREE.MeshBasicMaterial({
    map: sprigTex,
    transparent: true,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
  });
  const inst = new THREE.InstancedMesh(cardGeo, cardMat, sprigCount);
  const dummy = new THREE.Object3D();
  const cShadow = new THREE.Color(shadowHex);
  const cMid = new THREE.Color(midHex);
  const cHigh = new THREE.Color(highlightHex);

  for (let i = 0; i < sprigCount; i += 1) {
    const ang = rand() * Math.PI * 2;
    const rad = radius * Math.sqrt(rand());
    const sy = 0.25 + rand() * radius * 0.72;
    dummy.position.set(x + Math.cos(ang) * rad * 1.25, y + sy, z + Math.sin(ang) * rad * 0.75);
    dummy.rotation.set((rand() - 0.5) * 0.35, (rand() - 0.5) * 0.4, rand() * Math.PI * 2);
    dummy.scale.setScalar(0.75 + rand() * 0.55);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    inst.setColorAt(i, sy > radius * 0.65 ? cHigh : sy > radius * 0.38 ? cMid : cShadow);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  parent.add(inst);
  return inst;
}

// Instanced ambient weather / mist / splash particles
export function createWeatherParticles(parent, {
  count = 64,
  colors = [0xffffff],
  size = [0.22, 0.22, 0.08],
  area = { x: 24, yMin: 0.2, yMax: 8.5, zMin: -12, zMax: 5 },
  drift = { x: -0.5, y: -0.5, z: 0.1 },
  sway = 0.35,
  opacity = 0.85,
  seed = 101,
}) {
  const rand = seededRand(seed);
  const geo = new THREE.DodecahedronGeometry(size[0] * 0.55, 0);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const inst = new THREE.InstancedMesh(geo, mat, count);
  const items = [];
  const dummy = new THREE.Object3D();
  const cObj = new THREE.Color();

  for (let i = 0; i < count; i += 1) {
    items.push({
      x: (rand() - 0.5) * area.x,
      y: area.yMin + rand() * (area.yMax - area.yMin),
      z: area.zMin + rand() * (area.zMax - area.zMin),
      rx: rand() * Math.PI * 2,
      ry: rand() * Math.PI * 2,
      phase: rand() * Math.PI * 2,
      speed: 0.65 + rand() * 0.75,
      scale: 0.65 + rand() * 0.85,
    });
    cObj.setHex(colors[i % colors.length]);
    inst.setColorAt(i, cObj);
  }
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  parent.add(inst);

  const update = (dt, t) => {
    const halfX = area.x / 2;
    for (let i = 0; i < count; i += 1) {
      const it = items[i];
      it.x += (drift.x * it.speed + Math.sin(t * 1.45 + it.phase) * sway) * dt;
      it.y += drift.y * it.speed * dt;
      it.z += drift.z * it.speed * dt;
      it.rx += 1.2 * it.speed * dt;
      it.ry += 1.0 * it.speed * dt;
      if (it.y < area.yMin) {
        it.y = area.yMax;
        it.x = (Math.random() - 0.5) * area.x;
      } else if (it.y > area.yMax) {
        it.y = area.yMin;
      }
      if (it.x < -halfX) it.x = halfX;
      if (it.x > halfX) it.x = -halfX;
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(it.rx, it.ry, 0);
      dummy.scale.setScalar(it.scale * (0.85 + Math.sin(t * 2.5 + it.phase) * 0.15));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  };
  update(0.016, 0);
  return { mesh: inst, update };
}
