// src/components/arena3d/art/waterSkyLib.js
// Stylized anime waterfall (crisp vertical Ghibli/Naruto brush streaks — no blotchy dots),
// soft painted splash mist billows, layered drifting clouds & misty canyon horizons.
import * as THREE from 'three';
import { makeCanvasTex, seededRand } from './toonPipeline.js';

function createSoftMistPuffTexture(tint = '#f2fbff', shadow = '#b9dff5') {
  return makeCanvasTex(128, 128, (ctx) => {
    const puffs = [
      [64, 70, 34],
      [42, 74, 24],
      [86, 74, 24],
      [54, 54, 24],
      [76, 56, 22],
    ];
    ctx.fillStyle = shadow;
    for (const [x, y, r] of puffs) {
      ctx.beginPath();
      ctx.arc(x, y + 6, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = tint;
    for (const [x, y, r] of puffs) {
      ctx.beginPath();
      ctx.arc(x, y, r * 0.92, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

// 3-Layer Animated Stylized Anime Waterfall (crisp painted vertical ribbons + fast foam streaks + soft splash billows)
export function createAnimeWaterfall(parent, {
  width = 28,
  height = 8.8,
  z = -14.2,
  yBottom = -4.2,
} = {}) {
  const g = new THREE.Group();
  g.name = 'anime_waterfall';

  // Layer 1: Authentic anime painted cel-shaded cascade (crisp vertical ribbons, ZERO polka dots!)
  const baseTex = makeCanvasTex(512, 512, (ctx) => {
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#eef9ff');
    grad.addColorStop(0.08, '#b2e1fa');
    grad.addColorStop(0.45, '#6cb7e2');
    grad.addColorStop(0.82, '#86cbe9');
    grad.addColorStop(1, '#f2fbff');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    const rand = seededRand(88);
    // Broad vertical cerulean shadow & bright cyan highlights
    for (let x = 0; x < 512; x += 12) {
      const pick = Math.floor(rand() * 3);
      ctx.fillStyle =
        pick === 0
          ? 'rgba(255, 255, 255, 0.38)'
          : pick === 1
            ? 'rgba(56, 134, 192, 0.28)'
            : 'rgba(182, 232, 255, 0.34)';
      ctx.fillRect(x, 0, 4 + rand() * 8, 512);
    }

    // Crisp tapered vertical anime falling water streaks (tileable across Y!)
    for (let i = 0; i < 110; i += 1) {
      const sx = rand() * 512;
      const sy = rand() * 512;
      const sw = 2 + rand() * 6;
      const sh = 75 + rand() * 170;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.55)' : 'rgba(220, 245, 255, 0.38)';
      ctx.fillRect(sx, sy, sw, sh);
      // Wrap vertically for seamless repeat
      if (sy + sh > 512) {
        ctx.fillRect(sx, 0, sw, sy + sh - 512);
      }
    }
  }, { repeatX: 2.2, repeatY: 1 });
  baseTex.wrapS = THREE.RepeatWrapping;
  baseTex.wrapT = THREE.RepeatWrapping;

  const mainSheet = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: baseTex })
  );
  mainSheet.position.set(0, yBottom + height / 2, z);
  g.add(mainSheet);

  // Layer 2: Faster translucent razor-crisp white foam ribbons scrolling at 1.55x speed
  const foamTex = makeCanvasTex(512, 512, (ctx) => {
    ctx.clearRect(0, 0, 512, 512);
    const rand = seededRand(144);
    for (let i = 0; i < 95; i += 1) {
      const x = rand() * 512;
      const y = rand() * 512;
      const w = 1.8 + rand() * 4.5;
      const h = 65 + rand() * 155;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.fillRect(x, y, w, h);
      if (y + h > 512) {
        ctx.fillRect(x, 0, w, y + h - 512);
      }
    }
  }, { repeatX: 2.4, repeatY: 1 });
  foamTex.wrapS = THREE.RepeatWrapping;
  foamTex.wrapT = THREE.RepeatWrapping;

  const foamOverlay = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: foamTex, transparent: true, opacity: 0.65, depthWrite: false })
  );
  foamOverlay.position.set(0, yBottom + height / 2, z + 0.14);
  g.add(foamOverlay);

  // Layer 3: Sculpted upper white foam crest lip where the upper river spills over the canyon rim
  const crestMat = new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.94, depthWrite: false });
  const crestLip = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.52), crestMat);
  crestLip.position.set(0, yBottom + height - 0.12, z + 0.22);
  g.add(crestLip);

  // Soft distant upper river surface peeking right above the lip
  const upperRim = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 4, 1.4),
    new THREE.MeshBasicMaterial({ color: 0x7bc2e8 })
  );
  upperRim.rotation.x = -Math.PI / 2;
  upperRim.position.set(0, yBottom + height + 0.08, z - 0.7);
  g.add(upperRim);

  // Layer 4: Painted billowing anime splash mist clouds churning along the waterfall base
  const puffTex = createSoftMistPuffTexture('#f5fcff', '#bee3f8');
  const puffMat = new THREE.MeshBasicMaterial({
    map: puffTex,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const cloudCount = 24;
  const puffGeo = new THREE.PlaneGeometry(3.2, 2.3);
  const splashInst = new THREE.InstancedMesh(puffGeo, puffMat, cloudCount);
  const rand = seededRand(202);
  const puffs = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < cloudCount; i += 1) {
    puffs.push({
      x: -width * 0.42 + (i / (cloudCount - 1)) * width * 0.84 + (rand() - 0.5) * 0.8,
      y: yBottom + 1.85 + rand() * 1.45,
      z: z + 0.6 + rand() * 1.6,
      phase: rand() * Math.PI * 2,
      baseScale: 0.82 + rand() * 0.68,
    });
  }
  g.add(splashInst);
  parent.add(g);

  const update = (dt, t) => {
    baseTex.offset.y += dt * 1.05;
    foamTex.offset.y += dt * 1.65;
    for (let i = 0; i < cloudCount; i += 1) {
      const p = puffs[i];
      const pulse = 0.88 + Math.sin(t * 4.2 + p.phase) * 0.18;
      dummy.position.set(p.x, p.y + Math.sin(t * 3.4 + p.phase) * 0.22, p.z);
      dummy.rotation.set(0, 0, Math.sin(t * 1.2 + p.phase) * 0.06);
      dummy.scale.set(p.baseScale * pulse * 1.15, p.baseScale * pulse * 0.92, 1);
      dummy.updateMatrix();
      splashInst.setMatrixAt(i, dummy.matrix);
    }
    splashInst.instanceMatrix.needsUpdate = true;
  };
  update(0.016, 0);

  return { group: g, update };
}

// Hand-painted soft anime cloud layer
export function addAnimeClouds(parent, coords, tint = '#ffffff', shadow = '#cde4fa') {
  const tex = makeCanvasTex(256, 128, (ctx) => {
    const blobs = [
      [128, 72, 44],
      [88, 78, 34],
      [168, 78, 34],
      [60, 86, 22],
      [196, 86, 22],
      [110, 56, 30],
      [148, 58, 28],
    ];
    ctx.fillStyle = shadow;
    for (const [x, y, r] of blobs) {
      ctx.beginPath();
      ctx.arc(x, y + 6, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = tint;
    for (const [x, y, r] of blobs) {
      ctx.beginPath();
      ctx.arc(x, y, r * 0.94, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.92, depthWrite: false });
  const group = new THREE.Group();
  for (const [x, y, z, w, h] of coords) {
    const c = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    c.position.set(x, y, z);
    group.add(c);
  }
  parent.add(group);
  return group;
}

// Soft painted translucent floating mist sprites (for waterfall spray without faceted polygons!)
export function createSoftMistParticles(parent, {
  count = 42,
  area = { x: 16, yMin: -0.6, yMax: 3.6, zMin: -13.2, zMax: -5.4 },
  drift = { x: 0.08, y: 0.72, z: 0.14 },
  size = 0.72,
  opacity = 0.42,
  seed = 303,
} = {}) {
  const rand = seededRand(seed);
  const tex = createSoftMistPuffTexture('#ffffff', '#d6efff');
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const geo = new THREE.PlaneGeometry(size, size * 0.78);
  const inst = new THREE.InstancedMesh(geo, mat, count);
  const items = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < count; i += 1) {
    items.push({
      x: (rand() - 0.5) * area.x,
      y: area.yMin + rand() * (area.yMax - area.yMin),
      z: area.zMin + rand() * (area.zMax - area.zMin),
      phase: rand() * Math.PI * 2,
      speed: 0.65 + rand() * 0.75,
      scale: 0.65 + rand() * 0.85,
    });
  }
  parent.add(inst);

  const update = (dt, t) => {
    const halfX = area.x / 2;
    for (let i = 0; i < count; i += 1) {
      const it = items[i];
      it.x += (drift.x * it.speed + Math.sin(t * 1.1 + it.phase) * 0.18) * dt;
      it.y += drift.y * it.speed * dt;
      it.z += drift.z * it.speed * dt;
      if (it.y > area.yMax) {
        it.y = area.yMin;
        it.x = (rand() - 0.5) * area.x;
        it.z = area.zMin + rand() * (area.zMax - area.zMin);
      }
      if (it.x < -halfX) it.x = halfX;
      if (it.x > halfX) it.x = -halfX;
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(0, 0, Math.sin(t * 0.8 + it.phase) * 0.08);
      dummy.scale.setScalar(it.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  };
  update(0.016, 0);
  return { mesh: inst, update };
}
