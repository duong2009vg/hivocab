// src/components/arena3d/SignatureUltis3D.js
// 16 distinct, character-authentic 3D Signature Ultimates matching each fighter's 2D BVN Ulti.
// Built exclusively from shared procedural Three.js geometries + cached canvas/GLSL textures
// with adaptive mobile particle scaling (vfxScaleCount) for locked 60fps & zero extra asset downloads.

import * as THREE from 'three';

let cachedCrowTex = null;
let cachedShurikenTex = null;

function getCrowTexture() {
  if (cachedCrowTex) return cachedCrowTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, 128, 128);
  // Crisp anime crow silhouette with subtle crimson eye glow
  ctx.fillStyle = '#09090B';
  ctx.strokeStyle = '#DC2626';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(64, 58);
  ctx.quadraticCurveTo(38, 22, 8, 36);
  ctx.quadraticCurveTo(30, 56, 46, 68);
  ctx.lineTo(38, 86);
  ctx.lineTo(64, 76);
  ctx.lineTo(90, 86);
  ctx.lineTo(82, 68);
  ctx.quadraticCurveTo(98, 56, 120, 36);
  ctx.quadraticCurveTo(90, 22, 64, 58);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sharp beak + red Tsukuyomi eye
  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.arc(64, 56, 3.2, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  cachedCrowTex = tex;
  return tex;
}

function getRasenshurikenTexture() {
  if (cachedShurikenTex) return cachedShurikenTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  const cx = 128;
  const cy = 128;
  ctx.clearRect(0, 0, 256, 256);

  // Outer wind aura glow
  const aura = ctx.createRadialGradient(cx, cy, 18, cx, cy, 122);
  aura.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  aura.addColorStop(0.35, 'rgba(125, 211, 252, 0.72)');
  aura.addColorStop(0.75, 'rgba(251, 146, 60, 0.25)');
  aura.addColorStop(1, 'rgba(251, 146, 60, 0)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, 256, 256);

  // 4 sweeping curved wind shuriken blades
  for (let i = 0; i < 4; i += 1) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((i * Math.PI) / 2);
    const bladeGrad = ctx.createLinearGradient(0, 0, 118, 0);
    bladeGrad.addColorStop(0, '#FFFFFF');
    bladeGrad.addColorStop(0.55, '#E0F2FE');
    bladeGrad.addColorStop(1, 'rgba(253, 186, 116, 0.85)');
    ctx.fillStyle = bladeGrad;
    ctx.beginPath();
    ctx.moveTo(14, -14);
    ctx.quadraticCurveTo(68, -38, 120, -4);
    ctx.quadraticCurveTo(72, 24, 14, 14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Glowing swirling core
  const core = ctx.createRadialGradient(cx, cy, 4, cx, cy, 34);
  core.addColorStop(0, '#FFFFFF');
  core.addColorStop(0.6, '#38BDF8');
  core.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  cachedShurikenTex = tex;
  return tex;
}

export function createSignatureUltis3D(ctx) {
  const {
    root,
    items,
    isCompactGpu,
    vfxScaleCount,
    glowTex,
    starburstTex,
    vortexTex,
    flameTex,
    sakuraTex,
    iceTex,
    unitPlaneGeo,
    beamGeo,
    beamCoreGeo,
    slashBladeGeo,
    slashOuterGeo,
    createEnergyRibbonMaterial,
    spawnEnergyMote,
    spawnLightningBolt,
    spawnGroundCrack,
  } = ctx;

  // Shared extra primitives (disposed once in dispose())
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  boxGeo.userData.shared = true;
  const sphereGeo = new THREE.SphereGeometry(0.5, 16, 12);
  sphereGeo.userData.shared = true;
  const coneGeo = new THREE.ConeGeometry(0.5, 1, 6);
  coneGeo.userData.shared = true;
  const pyramidGeo = new THREE.ConeGeometry(0.7, 1, 4);
  pyramidGeo.userData.shared = true;
  const torusGeo = new THREE.TorusGeometry(0.5, 0.085, 8, 24);
  torusGeo.userData.shared = true;

  const crowTex = getCrowTexture();
  const shurikenTex = getRasenshurikenTexture();

  // Helper: create a dual-layer sweeping crescent wave
  function spawnCrescentWave({ x, y, facing, outerColor, coreColor, scaleX, scaleY, travel, tiltZ = 0, delay = 0, maxAge = 0.64 }) {
    const g = new THREE.Group();
    g.position.set(x, y, 0.24);
    g.visible = delay <= 0;

    const outerMat = createEnergyRibbonMaterial(outerColor, {
      coreColor,
      opacity: 0.98,
      speed: 14,
      noiseScale: 3.6,
    });
    const outerMesh = new THREE.Mesh(slashOuterGeo, outerMat);
    outerMesh.scale.set(facing * scaleX, scaleY, 1);
    outerMesh.rotation.z = tiltZ;
    g.add(outerMesh);

    const coreMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(coreColor),
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: coreColor === '#09090B' ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    const coreMesh = new THREE.Mesh(slashBladeGeo, coreMat);
    coreMesh.scale.set(facing * scaleX * 0.9, scaleY * 0.92, 1);
    coreMesh.rotation.z = tiltZ;
    coreMesh.position.z = 0.03;
    g.add(coreMesh);

    root.add(g);
    let elapsedDelay = 0;
    const totalMax = maxAge + delay;
    items.push({
      mesh: g,
      age: 0,
      maxAge: totalMax,
      update(dt) {
        if (elapsedDelay < delay) {
          elapsedDelay += dt;
          if (elapsedDelay >= delay) g.visible = true;
          return;
        }
        const p = Math.min(1, (elapsedDelay - delay + dt) / maxAge);
        elapsedDelay += dt;
        outerMat.uniforms.uTime.value += dt;
        g.position.x += facing * travel * dt;
        const grow = 0.8 + p * 0.55;
        outerMesh.scale.set(facing * scaleX * grow, scaleY * grow, 1);
        coreMesh.scale.set(facing * scaleX * 0.9 * grow, scaleY * 0.92 * grow, 1);
        const alpha = p > 0.62 ? Math.max(0, 1 - (p - 0.62) / 0.38) : 1;
        outerMat.uniforms.uOpacity.value = alpha;
        coreMat.opacity = alpha * 0.96;
      },
    });
  }

  // ── 1. ICHIGO — GETSUGA TENSHO (Colossal Golden-Cyan Ground-Skimming Crescent) ──
  function ultiIchigo({ attackerX, defenderX, facing }) {
    spawnCrescentWave({
      x: attackerX + facing * 0.7,
      y: 1.55,
      facing,
      outerColor: '#F97316',
      coreColor: '#FFFBEB',
      scaleX: 3.6,
      scaleY: 4.2,
      travel: 9.8,
      maxAge: 0.74,
    });
    spawnCrescentWave({
      x: attackerX + facing * 0.3,
      y: 1.45,
      facing,
      outerColor: '#38BDF8',
      coreColor: '#E0F2FE',
      scaleX: 2.9,
      scaleY: 3.5,
      travel: 9.2,
      delay: 0.08,
      maxAge: 0.64,
    });
    const sparks = vfxScaleCount(20);
    for (let i = 0; i < sparks; i += 1) {
      spawnEnergyMote(attackerX + facing * (0.6 + Math.random() * 4.2), 0.35 + Math.random() * 2.4, 0.25, i % 3 === 0 ? '#38BDF8' : '#FDBA74', {
        vx: facing * (6.5 + Math.random() * 5),
        vy: 0.8 + Math.random() * 2.5,
        size: 0.38 + Math.random() * 0.28,
        stretch: 2.8,
        maxAge: 0.56,
        tex: glowTex,
      });
    }
    spawnGroundCrack(defenderX - facing * 0.9, 0, '#F97316', true);
    spawnGroundCrack(defenderX + facing * 0.6, 0, '#FDE047', true);
  }

  // ── 2. ICHIGO BANKAI — KUROI GETSUGA (3-Hit Black-Core Crimson Slash Barrage) ──
  function ultiIchigoBankai({ attackerX, defenderX, facing }) {
    const tilts = [0.26 * facing, -0.32 * facing, 0];
    for (let i = 0; i < 3; i += 1) {
      spawnCrescentWave({
        x: attackerX + facing * (0.5 + i * 0.45),
        y: 1.35 + (i === 1 ? 0.35 : 0),
        facing,
        outerColor: '#DC2626',
        coreColor: '#09090B',
        scaleX: 3.1 + i * 0.35,
        scaleY: 3.4 + i * 0.4,
        travel: 11.2,
        tiltZ: tilts[i],
        delay: i * 0.13,
        maxAge: 0.56,
      });
    }
    // Crimson horizontal spatial slash across defender
    const g = new THREE.Group();
    g.position.set(defenderX, 1.35, 0.3);
    const tearMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const tear = new THREE.Mesh(unitPlaneGeo, tearMat);
    tear.scale.set(5.8, 0.28, 1);
    tear.rotation.z = -0.14 * facing;
    g.add(tear);
    root.add(g);
    items.push({
      mesh: g,
      age: 0,
      maxAge: 0.72,
      update(_dt, p) {
        tear.scale.set(5.8 + p * 2.2, 0.32 * (1 - p * 0.6), 1);
        tearMat.opacity = Math.max(0, 1 - p * 1.15);
      },
    });
    const sparks = vfxScaleCount(18);
    for (let i = 0; i < sparks; i += 1) {
      spawnEnergyMote(defenderX + (Math.random() - 0.5) * 3.2, 0.4 + Math.random() * 2.2, 0.25, i % 2 === 0 ? '#EF4444' : '#18181B', {
        vx: facing * (5 + Math.random() * 6),
        vy: (Math.random() - 0.5) * 4,
        size: 0.34,
        stretch: 3.2,
        maxAge: 0.52,
        tex: flameTex,
      });
    }
    spawnGroundCrack(defenderX, 0, '#EF4444', true);
  }

  // ── 3. RUKIA — TSUKISHIRO (White Moon Glacial Floor Circle & Sky Light Pillar) ──
  function ultiRukia({ defenderX }) {
    const g = new THREE.Group();
    g.position.set(defenderX, 0.08, 0.1);

    // Expanding glowing white-moon magic ring on the ground
    const ringMat = new THREE.MeshBasicMaterial({
      map: vortexTex,
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const floorCircle = new THREE.Mesh(unitPlaneGeo, ringMat);
    floorCircle.rotation.x = -Math.PI / 2;
    floorCircle.scale.setScalar(5.4);
    g.add(floorCircle);

    const outerTorusMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const floorTorus = new THREE.Mesh(torusGeo, outerTorusMat);
    floorTorus.rotation.x = Math.PI / 2;
    floorTorus.scale.setScalar(5.2);
    g.add(floorTorus);

    // Towering glacial pillar shooting straight to the sky
    const pillarMat = createEnergyRibbonMaterial('#7DD3FC', {
      coreColor: '#FFFFFF',
      opacity: 0.95,
      speed: 9.5,
      noiseScale: 3.5,
    });
    const pillar = new THREE.Mesh(beamGeo, pillarMat);
    pillar.rotation.z = Math.PI / 2;
    pillar.position.y = 3.2;
    pillar.scale.set(6.8, 3.2, 3.2);
    g.add(pillar);

    const innerCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const innerCore = new THREE.Mesh(beamCoreGeo, innerCoreMat);
    innerCore.rotation.z = Math.PI / 2;
    innerCore.position.y = 3.2;
    innerCore.scale.set(6.8, 1.5, 1.5);
    g.add(innerCore);

    root.add(g);
    items.push({
      mesh: g,
      age: 0,
      maxAge: 0.92,
      update(dt, p) {
        pillarMat.uniforms.uTime.value += dt;
        floorCircle.rotation.z += dt * 2.8;
        const pillarGrow = p < 0.18 ? p / 0.18 : 1;
        pillar.scale.set(6.8 * pillarGrow, 3.2 * (0.85 + Math.sin(p * 18) * 0.08), 3.2);
        innerCore.scale.set(6.8 * pillarGrow, 1.5, 1.5);
        const alpha = p > 0.68 ? Math.max(0, 1 - (p - 0.68) / 0.32) : 1;
        ringMat.opacity = alpha * 0.96;
        outerTorusMat.opacity = alpha * 0.92;
        pillarMat.uniforms.uOpacity.value = alpha * 0.95;
        innerCoreMat.opacity = alpha * 0.85;
      },
    });

    const shards = vfxScaleCount(24);
    for (let i = 0; i < shards; i += 1) {
      const ang = (i / shards) * Math.PI * 2;
      spawnEnergyMote(defenderX + Math.cos(ang) * (0.6 + Math.random() * 1.9), 0.3 + Math.random() * 2.8, 0.25, i % 2 === 0 ? '#E0F2FE' : '#38BDF8', {
        vx: Math.cos(ang) * 1.4,
        vy: 2.8 + Math.random() * 2.6,
        size: 0.42 + Math.random() * 0.26,
        stretch: 1.5,
        maxAge: 0.78,
        tex: iceTex,
      });
    }
    spawnGroundCrack(defenderX, 0, '#7DD3FC', true);
  }

  // ── 4. BYAKUYA — SENBONZAKURA KAGEYOSHI (Twin Pink Petal Walls -> Cyclone) ──
  function ultiByakuya({ defenderX, facing }) {
    const g = new THREE.Group();
    g.position.set(defenderX, 1.8, 0.16);

    const vortexMat = new THREE.MeshBasicMaterial({
      map: vortexTex,
      color: 0xf472b6,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const vortex = new THREE.Mesh(unitPlaneGeo, vortexMat);
    vortex.scale.set(6.4, 5.0, 1);
    g.add(vortex);

    // Twin sakura blade walls converging inward on defender
    const wallLeftMat = createEnergyRibbonMaterial('#EC4899', { coreColor: '#FDF2F8', opacity: 0.9, speed: 12, noiseScale: 4.5 });
    const wallRightMat = createEnergyRibbonMaterial('#F472B6', { coreColor: '#FDF2F8', opacity: 0.9, speed: 12, noiseScale: 4.5 });
    const wallL = new THREE.Mesh(beamGeo, wallLeftMat);
    wallL.rotation.z = Math.PI / 2;
    wallL.position.set(-2.3, 0, 0.08);
    wallL.scale.set(5.4, 1.55, 1.55);
    g.add(wallL);

    const wallR = new THREE.Mesh(beamGeo, wallRightMat);
    wallR.rotation.z = Math.PI / 2;
    wallR.position.set(2.3, 0, 0.08);
    wallR.scale.set(5.4, 1.55, 1.55);
    g.add(wallR);

    root.add(g);
    items.push({
      mesh: g,
      age: 0,
      maxAge: 0.9,
      update(dt, p) {
        wallLeftMat.uniforms.uTime.value += dt;
        wallRightMat.uniforms.uTime.value += dt;
        vortex.rotation.z += dt * 7.5 * facing;
        const pinch = Math.max(0.45, 2.3 * (1 - p * 1.15));
        wallL.position.x = -pinch;
        wallR.position.x = pinch;
        const alpha = p > 0.68 ? Math.max(0, 1 - (p - 0.68) / 0.32) : 0.92;
        vortexMat.opacity = alpha;
        wallLeftMat.uniforms.uOpacity.value = alpha;
        wallRightMat.uniforms.uOpacity.value = alpha;
      },
    });

    const petals = vfxScaleCount(38);
    for (let i = 0; i < petals; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      spawnEnergyMote(defenderX + side * (0.4 + Math.random() * 2.6), 0.25 + Math.random() * 3.4, (Math.random() - 0.5) * 0.9, i % 3 === 0 ? '#FDF2F8' : '#F472B6', {
        vx: -side * (2.6 + Math.random() * 3.6),
        vy: 1.2 + Math.random() * 2.4,
        size: 0.34 + Math.random() * 0.24,
        stretch: 1.1,
        maxAge: 0.72 + Math.random() * 0.22,
        tex: sakuraTex,
      });
    }
    spawnGroundCrack(defenderX, 0, '#EC4899', true);
  }

  // ── 5. TOUSHIROU — HYŌRINMARU (Articulated 3D Swooping Ice Dragon + Ice Spikes) ──
  function ultiToushirou({ attackerX, defenderX, facing }) {
    const g = new THREE.Group();
    const segCount = isCompactGpu ? 7 : 10;
    const segs = [];
    const bodyMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const headMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    for (let i = 0; i < segCount; i += 1) {
      const isHead = i === 0;
      const m = new THREE.Mesh(isHead ? coneGeo : sphereGeo, isHead ? headMat : bodyMat);
      const r = isHead ? 1.15 : Math.max(0.38, 1.05 - i * 0.08);
      m.scale.set(r, isHead ? 1.85 : r, r);
      if (isHead) m.rotation.z = -facing * Math.PI * 0.65;
      g.add(m);
      segs.push({ mesh: m, idx: i });
    }

    // 5 Jagged Ice Stalagmites erupting at defender
    const spikes = [];
    const spikeMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const spikeCount = isCompactGpu ? 3 : 5;
    for (let k = 0; k < spikeCount; k += 1) {
      const sp = new THREE.Mesh(coneGeo, spikeMat);
      const offset = (k - (spikeCount - 1) / 2) * 0.78;
      sp.position.set(defenderX + offset, 0.9 + (k % 2) * 0.35, 0.18);
      sp.rotation.z = -offset * 0.14;
      sp.scale.set(0.68, 2.2 + (k % 2) * 0.9, 0.68);
      g.add(sp);
      spikes.push(sp);
    }

    root.add(g);
    items.push({
      mesh: g,
      age: 0,
      maxAge: 0.92,
      update(_dt, p) {
        for (const seg of segs) {
          const sp = Math.max(0, Math.min(1.12, p * 1.45 - seg.idx * 0.055));
          const x = attackerX + (defenderX - attackerX + facing * 1.1) * sp;
          const arcY = 4.6 * (1 - sp) * (1 - sp) + 0.95 + Math.sin(sp * 11 + seg.idx * 0.6) * 0.45;
          seg.mesh.position.set(x, Math.max(0.55, arcY), 0.25 + Math.cos(sp * 9 + seg.idx) * 0.22);
        }
        const spikeP = Math.max(0, Math.min(1, (p - 0.32) / 0.25));
        const fade = p > 0.72 ? Math.max(0, 1 - (p - 0.72) / 0.28) : 1;
        bodyMat.opacity = fade * 0.92;
        headMat.opacity = fade * 0.98;
        spikeMat.opacity = spikeP * fade * 0.9;
        for (const sp of spikes) {
          sp.position.y = spikeP * 1.15;
        }
      },
    });

    const iceCount = vfxScaleCount(20);
    for (let i = 0; i < iceCount; i += 1) {
      spawnEnergyMote(defenderX + (Math.random() - 0.5) * 3.4, 0.5 + Math.random() * 2.8, 0.28, '#A5F3FC', {
        vx: facing * (2 + Math.random() * 3.2),
        vy: 1.5 + Math.random() * 2.6,
        size: 0.44,
        stretch: 1.7,
        maxAge: 0.7,
        tex: iceTex,
      });
    }
    spawnGroundCrack(defenderX, 0, '#22D3EE', true);
  }

  // ── 6. KENPACHI — CUỒNG KIẾM LÔI ÁP (Golden-Violet Reiatsu + Giant Vertical Cleave) ──
  function ultiKenpachi({ attackerX, defenderX, facing }) {
    const g = new THREE.Group();

    // Towering golden-violet Reiatsu aura pillar around Kenpachi
    const reiatsuMat = createEnergyRibbonMaterial('#EAB308', { coreColor: '#FEF9C3', opacity: 0.92, speed: 15, noiseScale: 4 });
    const reiatsu = new THREE.Mesh(beamGeo, reiatsuMat);
    reiatsu.rotation.z = Math.PI / 2;
    reiatsu.position.set(attackerX, 2.6, 0.05);
    reiatsu.scale.set(5.4, 2.2, 2.2);
    g.add(reiatsu);

    // Colossal vertical downward sword cleave splitting the defender's half
    const cleaveMat = createEnergyRibbonMaterial('#FACC15', { coreColor: '#FFFFFF', opacity: 0.98, speed: 18, noiseScale: 2.8 });
    const cleave = new THREE.Mesh(beamGeo, cleaveMat);
    cleave.rotation.z = Math.PI / 2 - facing * 0.14;
    cleave.position.set(defenderX, 3.1, 0.28);
    cleave.scale.set(6.6, 2.4, 2.4);
    g.add(cleave);

    const shockMat = new THREE.MeshBasicMaterial({
      map: starburstTex,
      color: 0xfef08a,
      transparent: true,
      opacity: 1,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const shock = new THREE.Mesh(unitPlaneGeo, shockMat);
    shock.position.set(defenderX, 0.9, 0.3);
    shock.scale.set(5.6, 3.4, 1);
    g.add(shock);

    root.add(g);
    items.push({
      mesh: g,
      age: 0,
      maxAge: 0.78,
      update(dt, p) {
        reiatsuMat.uniforms.uTime.value += dt;
        cleaveMat.uniforms.uTime.value += dt;
        const drop = p < 0.2 ? p / 0.2 : 1;
        cleave.position.y = 5.4 - drop * 2.4;
        shock.scale.set(5.6 * (0.7 + p * 0.65), 3.4 * (0.8 + p * 0.4), 1);
        const alpha = p > 0.64 ? Math.max(0, 1 - (p - 0.64) / 0.36) : 1;
        reiatsuMat.uniforms.uOpacity.value = alpha * 0.85;
        cleaveMat.uniforms.uOpacity.value = alpha * 0.98;
        shockMat.opacity = alpha;
      },
    });

    const rocks = vfxScaleCount(16);
    for (let i = 0; i < rocks; i += 1) {
      spawnEnergyMote(defenderX + (Math.random() - 0.5) * 3.2, 0.25 + Math.random() * 1.4, 0.25, i % 3 === 0 ? '#9333EA' : '#FACC15', {
        vx: (Math.random() - 0.5) * 6.5,
        vy: 3.5 + Math.random() * 4.2,
        size: 0.42 + Math.random() * 0.25,
        stretch: 2.2,
        maxAge: 0.6,
        tex: flameTex,
      });
    }
    spawnGroundCrack(defenderX, 0, '#EAB308', true);
    spawnGroundCrack(defenderX + facing * 1.1, 0, '#9333EA', true);
  }

  // ── 7. ULQUIORRA — CERO OSCURAS (Pitch-Black Core + Neon Emerald Mega Beam) ──
  function ultiUlquiorra({ attackerX, defenderX, facing }) {
    const g = new THREE.Group();
    const startX = attackerX + facing * 0.6;
    const beamLen = Math.max(7.2, Math.abs(defenderX - startX) + 3.8);
    g.position.set(startX + (facing * beamLen) * 0.5, 1.38, 0.22);

    const outerMat = createEnergyRibbonMaterial('#10B981', { coreColor: '#A7F3D0', opacity: 0.98, speed: 20, noiseScale: 3.2 });
    const outerBeam = new THREE.Mesh(beamGeo, outerMat);
    outerBeam.scale.set(beamLen, 3.05, 3.05);
    g.add(outerBeam);

    // Signature pitch-black Oscuras core beam
    const darkCoreMat = new THREE.MeshBasicMaterial({
      color: 0x050809,
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const darkCore = new THREE.Mesh(beamCoreGeo, darkCoreMat);
    darkCore.scale.set(beamLen * 1.01, 1.42, 1.42);
    darkCore.position.z = 0.06;
    g.add(darkCore);

    // Emerald impact sphere at target
    const novaMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const nova = new THREE.Mesh(sphereGeo, novaMat);
    nova.position.set(facing * (Math.abs(defenderX - startX) - beamLen * 0.5), 0, 0.14);
    nova.scale.setScalar(3.2);
    g.add(nova);

    root.add(g);
    items.push({
      mesh: g,
      age: 0,
      maxAge: 0.8,
      update(dt, p) {
        outerMat.uniforms.uTime.value += dt;
        const swell = p < 0.15 ? 0.35 + (p / 0.15) * 0.85 : p < 0.72 ? 1.18 + Math.sin(p * 44) * 0.08 : Math.max(0.05, 1.18 * (1 - (p - 0.72) / 0.28));
        outerBeam.scale.set(beamLen, 3.05 * swell, 3.05 * swell);
        darkCore.scale.set(beamLen * 1.01, 1.42 * swell, 1.42 * swell);
        nova.scale.setScalar(2.6 + p * 3.1);
        const alpha = p > 0.68 ? Math.max(0, 1 - (p - 0.68) / 0.32) : 1;
        outerMat.uniforms.uOpacity.value = alpha * 0.98;
        darkCoreMat.opacity = alpha * 0.96;
        novaMat.opacity = alpha * 0.85;
      },
    });

    const motes = vfxScaleCount(18);
    for (let i = 0; i < motes; i += 1) {
      spawnEnergyMote(startX + facing * (Math.random() * beamLen * 0.88), 0.5 + Math.random() * 2.1, 0.26, i % 3 === 0 ? '#064E3B' : '#34D399', {
        vx: facing * (6 + Math.random() * 5),
        vy: (Math.random() - 0.5) * 3.2,
        size: 0.38,
        stretch: 3.1,
        maxAge: 0.52,
        tex: glowTex,
      });
    }
    spawnGroundCrack(defenderX, 0, '#10B981', true);
  }

  // ── 8. AIZEN — HADŌ #90 KUROHITSUGI (3D Black Coffin + Piercing Violet Spears) ──
  function ultiAizen({ defenderX }) {
    const g = new THREE.Group();
    g.position.set(defenderX, 1.9, 0.22);

    // Monolithic 3D Black Coffin
    const coffinMat = new THREE.MeshBasicMaterial({
      color: 0x090512,
      transparent: true,
      opacity: 0.94,
    });
    const coffin = new THREE.Mesh(boxGeo, coffinMat);
    coffin.scale.set(2.35, 3.7, 2.1);
    g.add(coffin);

    // Glowing violet arcane frame around coffin
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.55,
      wireframe: true,
    });
    const auraBox = new THREE.Mesh(boxGeo, auraMat);
    auraBox.scale.set(2.52, 3.85, 2.26);
    g.add(auraBox);

    // 6-8 piercing violet spears stabbing inward through the coffin
    const spearCount = isCompactGpu ? 4 : 8;
    const spears = [];
    const spearMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    for (let i = 0; i < spearCount; i += 1) {
      const ang = (i / spearCount) * Math.PI * 2;
      const sp = new THREE.Mesh(coneGeo, spearMat);
      sp.scale.set(0.34, 2.8, 0.34);
      sp.rotation.z = ang + Math.PI / 2;
      sp.position.set(Math.cos(ang) * 2.8, Math.sin(ang) * 2.2, 0.15);
      g.add(sp);
      spears.push({ mesh: sp, ang });
    }

    root.add(g);
    items.push({
      mesh: g,
      age: 0,
      maxAge: 0.96,
      update(_dt, p) {
        // Slam down -> hold & pierce -> shatter burst
        if (p < 0.22) {
          g.position.y = 4.6 - (p / 0.22) * 2.7;
        } else {
          g.position.y = 1.9;
        }
        const pierceP = Math.max(0, Math.min(1, (p - 0.25) / 0.32));
        spearMat.opacity = p < 0.24 ? 0 : p > 0.78 ? Math.max(0, 1 - (p - 0.78) / 0.22) : 0.95;
        for (const sp of spears) {
          const dist = 2.9 - pierceP * 2.1;
          sp.mesh.position.set(Math.cos(sp.ang) * dist, Math.sin(sp.ang) * dist * 0.85, 0.18);
        }
        if (p > 0.76) {
          const shatter = (p - 0.76) / 0.24;
          coffin.scale.set(2.35 * (1 + shatter * 0.45), 3.7 * (1 + shatter * 0.3), 2.1);
          coffinMat.opacity = Math.max(0, 0.94 * (1 - shatter));
          auraMat.opacity = Math.max(0, 0.65 * (1 - shatter));
        }
      },
    });

    const shards = vfxScaleCount(20);
    for (let i = 0; i < shards; i += 1) {
      const ang = (i / shards) * Math.PI * 2;
      spawnEnergyMote(defenderX + Math.cos(ang) * 1.1, 1.4 + Math.sin(ang) * 1.4, 0.3, i % 2 === 0 ? '#C084FC' : '#3B0764', {
        vx: Math.cos(ang) * (3.2 + Math.random() * 2.8),
        vy: Math.sin(ang) * 3.0,
        size: 0.4,
        stretch: 2.2,
        maxAge: 0.78,
        tex: iceTex,
      });
    }
    spawnGroundCrack(defenderX, 0, '#A855F7', true);
  }

  // ── 9. NARUTO — ODAMA RASENGAN (Giant Multi-Ring Swirling Chakra Sphere -> Wind Blast) ──
  function ultiNaruto({ attackerX, defenderX, facing }) {
    const g = new THREE.Group();
    g.position.set(attackerX + facing * 0.9, 1.35, 0.26);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const core = new THREE.Mesh(sphereGeo, coreMat);
    core.scale.setScalar(2.05);
    g.add(core);

    const shellMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const shell = new THREE.Mesh(sphereGeo, shellMat);
    shell.scale.setScalar(2.75);
    g.add(shell);

    const rings = [];
    for (let i = 0; i < 3; i += 1) {
      const rm = new THREE.MeshBasicMaterial({
        color: i === 2 ? 0xf59e0b : 0xbae6fd,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const rMesh = new THREE.Mesh(torusGeo, rm);
      rMesh.scale.setScalar(2.7 + i * 0.35);
      rMesh.rotation.set(i * 0.9, i * 1.1, 0);
      g.add(rMesh);
      rings.push({ mesh: rMesh, mat: rm, i });
    }

    root.add(g);
    items.push({
      mesh: g,
      age: 0,
      maxAge: 0.82,
      update(dt, p) {
        const travel = Math.min(1, p * 2.2);
        g.position.x = attackerX + facing * 0.9 + (defenderX - attackerX) * travel;
        const burst = p > 0.45 ? 1 + ((p - 0.45) / 0.55) * 1.35 : 0.75 + p * 0.65;
        core.scale.setScalar(2.05 * burst);
        shell.scale.setScalar(2.75 * burst);
        const alpha = p > 0.66 ? Math.max(0, 1 - (p - 0.66) / 0.34) : 1;
        coreMat.opacity = alpha * 0.96;
        shellMat.opacity = alpha * 0.72;
        for (const r of rings) {
          r.mesh.rotation.x += dt * (8 + r.i * 3);
          r.mesh.rotation.y += dt * (10 - r.i * 2);
          r.mesh.scale.setScalar((2.7 + r.i * 0.35) * burst);
          r.mat.opacity = alpha * 0.92;
        }
      },
    });

    const motes = vfxScaleCount(20);
    for (let i = 0; i < motes; i += 1) {
      spawnEnergyMote(defenderX + (Math.random() - 0.5) * 2.8, 0.5 + Math.random() * 2.2, 0.25, i % 3 === 0 ? '#F59E0B' : '#38BDF8', {
        vx: facing * (5.5 + Math.random() * 4.5),
        vy: (Math.random() - 0.5) * 3.8,
        size: 0.42,
        stretch: 2.5,
        maxAge: 0.62,
        tex: glowTex,
      });
    }
    spawnGroundCrack(defenderX, 0, '#38BDF8', true);
  }

  // ── 10. NARUTO HERMIT — FUTON: RASENSHURIKEN (4-Blade Giant Wind Shuriken -> Expanding Wind Dome) ──
  function ultiNarutoHermit({ attackerX, defenderX, facing }) {
    const g = new THREE.Group();
    g.position.set(attackerX + facing * 0.9, 1.55, 0.26);

    const bladeMat = new THREE.MeshBasicMaterial({
      map: shurikenTex || starburstTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.98,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const shuriken = new THREE.Mesh(unitPlaneGeo, bladeMat);
    shuriken.scale.set(3.4, 3.4, 1);
    g.add(shuriken);

    // Expanding giant wind dome on impact
    const domeMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const dome = new THREE.Mesh(sphereGeo, domeMat);
    dome.scale.setScalar(0.5);
    g.add(dome);

    const domeRingMat = new THREE.MeshBasicMaterial({
      color: 0xfb923c,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const domeRing = new THREE.Mesh(torusGeo, domeRingMat);
    domeRing.rotation.x = Math.PI / 2;
    g.add(domeRing);

    root.add(g);
    items.push({
      mesh: g,
      age: 0,
      maxAge: 0.92,
      update(dt, p) {
        shuriken.rotation.z -= dt * 22 * facing;
        if (p < 0.36) {
          const fly = p / 0.36;
          g.position.x = attackerX + facing * 0.9 + (defenderX - attackerX - facing * 0.5) * fly;
          shuriken.scale.setScalar(3.2 + fly * 0.9);
        } else {
          const expP = (p - 0.36) / 0.64;
          const fade = expP > 0.55 ? Math.max(0, 1 - (expP - 0.55) / 0.45) : 1;
          shuriken.scale.setScalar(4.1 + expP * 3.0);
          bladeMat.opacity = fade * 0.92;
          dome.scale.setScalar(2.4 + expP * 4.4);
          domeMat.opacity = fade * 0.62;
          domeRing.scale.setScalar(2.6 + expP * 5.2);
          domeRing.rotation.z += dt * 10;
          domeRingMat.opacity = fade * 0.85;
        }
      },
    });

    const windMotes = vfxScaleCount(24);
    for (let i = 0; i < windMotes; i += 1) {
      const ang = (i / windMotes) * Math.PI * 2;
      spawnEnergyMote(defenderX + Math.cos(ang) * 1.4, 1.4 + Math.sin(ang) * 1.4, 0.25, i % 3 === 0 ? '#FB923C' : '#BAE6FD', {
        vx: Math.cos(ang) * 5.2,
        vy: Math.sin(ang) * 3.8,
        size: 0.4,
        stretch: 2.8,
        maxAge: 0.72,
        tex: glowTex,
      });
    }
    spawnGroundCrack(defenderX, 0, '#FB923C', true);
  }

  // ── 11. SASUKE — KIRIN / CHIDORI TRUE SPEAR (Colossal Sky-to-Ground Thunder Pillar + Ground Arcs) ──
  function ultiSasuke({ defenderX, facing }) {
    // 1 colossal central Kirin bolt + flanking lightning storm
    spawnLightningBolt(
      new THREE.Vector3(defenderX - facing * 0.6, 6.8, 0.22),
      new THREE.Vector3(defenderX, 0.05, 0.22),
      '#60A5FA',
      { halfWidth: 0.44, maxAge: 0.68, segments: 9, jitter: 0.45, fork: true }
    );
    const boltCount = vfxScaleCount(6);
    for (let i = 0; i < boltCount; i += 1) {
      const spread = (i - (boltCount - 1) / 2) * 1.1;
      spawnLightningBolt(
        new THREE.Vector3(defenderX + spread * 0.7, 6.4 + (i % 2) * 0.6, 0.16),
        new THREE.Vector3(defenderX + spread, 0.05, 0.16),
        i % 2 === 0 ? '#3B82F6' : '#E0F2FE',
        { halfWidth: 0.18, maxAge: 0.58, segments: 8, jitter: 0.6, fork: !isCompactGpu }
      );
    }
    // Horizontal ground lightning chains crackling across enemy half
    spawnLightningBolt(
      new THREE.Vector3(defenderX - 2.4, 0.35, 0.25),
      new THREE.Vector3(defenderX + 2.4, 0.35, 0.25),
      '#BAE6FD',
      { halfWidth: 0.2, maxAge: 0.54, segments: 9, jitter: 0.42, fork: false }
    );

    const g = new THREE.Group();
    g.position.set(defenderX, 1.5, 0.26);
    const flareMat = new THREE.MeshBasicMaterial({
      map: starburstTex,
      color: 0x60a5fa,
      transparent: true,
      opacity: 1,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const flare = new THREE.Mesh(unitPlaneGeo, flareMat);
    flare.scale.set(5.8, 5.0, 1);
    g.add(flare);
    root.add(g);
    items.push({
      mesh: g,
      age: 0,
      maxAge: 0.62,
      update(dt, p) {
        flare.rotation.z += dt * 5;
        flare.scale.set(5.8 * (0.85 + p * 0.5), 5.0 * (0.85 + p * 0.45), 1);
        flareMat.opacity = Math.max(0, 1 - p * p);
      },
    });
    spawnGroundCrack(defenderX, 0, '#3B82F6', true);
    spawnGroundCrack(defenderX + facing * 1.2, 0, '#E0F2FE', false);
  }

  // ── 12. SASUKE SUSANOO — SUSANOO ARROW + AMATERASU BLACK FLAME SEA ──
  function ultiSasukeSusanoo({ attackerX, defenderX, facing }) {
    const g = new THREE.Group();

    // Towering translucent purple Susanoo ribcage aura behind Sasuke
    const ribMat = new THREE.MeshBasicMaterial({
      color: 0x8b5cf6,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const susanooGroup = new THREE.Group();
    susanooGroup.position.set(attackerX - facing * 0.25, 1.9, -0.15);
    for (let r = 0; r < 3; r += 1) {
      const rib = new THREE.Mesh(torusGeo, ribMat);
      rib.scale.set(2.4 + r * 0.35, 1.5 + r * 0.22, 1.8);
      rib.position.y = (r - 1) * 0.65;
      rib.rotation.x = Math.PI * 0.42;
      susanooGroup.add(rib);
    }
    g.add(susanooGroup);

    // Colossal Purple Susanoo Arrow piercing across the arena
    const startX = attackerX + facing * 0.7;
    const beamLen = Math.max(6.4, Math.abs(defenderX - startX) + 3.0);
    const arrowMat = createEnergyRibbonMaterial('#7C3AED', { coreColor: '#F5D0FE', opacity: 0.98, speed: 19, noiseScale: 3.0 });
    const shaft = new THREE.Mesh(beamGeo, arrowMat);
    shaft.position.set(startX + (facing * beamLen) * 0.5, 1.5, 0.24);
    shaft.scale.set(beamLen, 1.75, 1.75);
    g.add(shaft);

    const tipMat = new THREE.MeshBasicMaterial({
      color: 0xe9d5ff,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const tip = new THREE.Mesh(coneGeo, tipMat);
    tip.position.set(defenderX + facing * 0.5, 1.5, 0.26);
    tip.rotation.z = -facing * Math.PI * 0.5;
    tip.scale.set(1.35, 2.2, 1.35);
    g.add(tip);

    // Amaterasu Black Flame Sea igniting on enemy ground
    const blackFireMat = new THREE.MeshBasicMaterial({
      map: flameTex,
      color: 0x090512,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const blackFlames = [];
    const flameCols = isCompactGpu ? 4 : 6;
    for (let k = 0; k < flameCols; k += 1) {
      const bf = new THREE.Mesh(unitPlaneGeo, blackFireMat);
      bf.position.set(defenderX + (k - (flameCols - 1) / 2) * 0.85, 1.05, 0.28);
      bf.scale.set(1.45, 2.35 + (k % 2) * 0.65, 1);
      g.add(bf);
      blackFlames.push(bf);
    }

    root.add(g);
    items.push({
      mesh: g,
      age: 0,
      maxAge: 0.96,
      update(dt, p) {
        arrowMat.uniforms.uTime.value += dt;
        const fade = p > 0.72 ? Math.max(0, 1 - (p - 0.72) / 0.28) : 1;
        ribMat.opacity = fade * 0.82;
        arrowMat.uniforms.uOpacity.value = p > 0.55 ? Math.max(0, 1 - (p - 0.55) / 0.45) : 0.98;
        tipMat.opacity = arrowMat.uniforms.uOpacity.value;
        blackFireMat.opacity = p < 0.18 ? (p / 0.18) * 0.95 : fade * 0.95;
        for (let i = 0; i < blackFlames.length; i += 1) {
          blackFlames[i].scale.y = (2.2 + Math.sin(p * 26 + i) * 0.35) * (p < 0.2 ? p / 0.2 : 1);
        }
      },
    });

    const embers = vfxScaleCount(18);
    for (let i = 0; i < embers; i += 1) {
      spawnEnergyMote(defenderX + (Math.random() - 0.5) * 4.2, 0.35 + Math.random() * 1.9, 0.3, i % 2 === 0 ? '#7C3AED' : '#09090B', {
        vx: (Math.random() - 0.5) * 2.2,
        vy: 2.2 + Math.random() * 2.6,
        size: 0.46,
        stretch: 1.8,
        maxAge: 0.78,
        tex: flameTex,
      });
    }
    spawnGroundCrack(defenderX, 0, '#7C3AED', true);
  }

  // ── 13. KAKASHI — RAIKIRI & KAMUI SPACE-TIME SPIRAL VORTEX ──
  function ultiKakashi({ attackerX, defenderX, facing }) {
    // Piercing cyan Raikiri lightning lance
    spawnLightningBolt(
      new THREE.Vector3(attackerX + facing * 0.5, 1.35, 0.22),
      new THREE.Vector3(defenderX, 1.35, 0.22),
      '#38BDF8',
      { halfWidth: 0.28, maxAge: 0.45, segments: 8, jitter: 0.34, fork: true }
    );

    // Spinning Kamui dimensional black-crimson spiral on defender
    const g = new THREE.Group();
    g.position.set(defenderX, 1.5, 0.28);

    const singularityMat = new THREE.MeshBasicMaterial({
      color: 0x050508,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    const singularity = new THREE.Mesh(sphereGeo, singularityMat);
    singularity.scale.setScalar(1.8);
    g.add(singularity);

    const spiralMat = new THREE.MeshBasicMaterial({
      map: vortexTex,
      color: 0xef4444,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const spiralPlane = new THREE.Mesh(unitPlaneGeo, spiralMat);
    spiralPlane.scale.setScalar(5.4);
    g.add(spiralPlane);

    const kamuiRings = [];
    for (let i = 0; i < 4; i += 1) {
      const rm = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x0ea5e9 : 0xef4444,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const ring = new THREE.Mesh(torusGeo, rm);
      ring.scale.setScalar(1.5 + i * 0.85);
      g.add(ring);
      kamuiRings.push({ mesh: ring, mat: rm, i });
    }

    root.add(g);
    items.push({
      mesh: g,
      age: 0,
      maxAge: 0.92,
      update(dt, p) {
        spiralPlane.rotation.z -= dt * 11 * facing;
        // Swell open then warp-implode inward!
        const warp = p < 0.65 ? 0.55 + (p / 0.65) * 0.7 : Math.max(0.08, 1.25 * (1 - (p - 0.65) / 0.35));
        singularity.scale.setScalar(1.85 * warp);
        spiralPlane.scale.setScalar(5.4 * warp);
        const alpha = p > 0.78 ? Math.max(0, 1 - (p - 0.78) / 0.22) : 1;
        singularityMat.opacity = alpha * 0.96;
        spiralMat.opacity = alpha * 0.92;
        for (const r of kamuiRings) {
          r.mesh.rotation.z += dt * (9 + r.i * 2.5) * (r.i % 2 === 0 ? 1 : -1);
          r.mesh.rotation.x = Math.sin(p * 8 + r.i) * 0.55;
          r.mesh.scale.setScalar((1.5 + r.i * 0.85) * warp);
          r.mat.opacity = alpha * 0.88;
        }
      },
    });
    spawnGroundCrack(defenderX, 0, '#0EA5E9', true);
  }

  // ── 14. ITACHI — TSUKUYOMI (Giant Blood Moon + Swooping Black Crow Storm) ──
  function ultiItachi({ attackerX, defenderX, facing }) {
    const g = new THREE.Group();

    // Giant crimson Tsukuyomi Blood Moon rising behind upper stage
    const moonMat = new THREE.MeshBasicMaterial({
      color: 0xdc2626,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const moon = new THREE.Mesh(sphereGeo, moonMat);
    moon.position.set(defenderX - facing * 0.6, 3.25, -1.2);
    moon.scale.setScalar(4.4);
    g.add(moon);

    const haloMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xef4444,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const halo = new THREE.Mesh(unitPlaneGeo, haloMat);
    halo.position.set(defenderX - facing * 0.6, 3.25, -1.25);
    halo.scale.setScalar(7.6);
    g.add(halo);

    // Swarm of swooping black crows crossing half the screen
    const crowCount = vfxScaleCount(16);
    const crows = [];
    const crowMat = new THREE.MeshBasicMaterial({
      map: crowTex || flameTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.98,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (let i = 0; i < crowCount; i += 1) {
      const cm = new THREE.Mesh(unitPlaneGeo, crowMat);
      const sz = 0.68 + (i % 4) * 0.2;
      cm.scale.set(sz * facing, sz, 1);
      const startPosX = attackerX - facing * (0.4 + (i % 5) * 0.55);
      const startPosY = 0.6 + (i % 6) * 0.52;
      cm.position.set(startPosX, startPosY, 0.25 + (i % 3) * 0.12);
      g.add(cm);
      crows.push({
        mesh: cm,
        vx: facing * (8.5 + (i % 4) * 2.2),
        baseY: startPosY,
        phase: i * 0.85,
      });
    }

    root.add(g);
    items.push({
      mesh: g,
      age: 0,
      maxAge: 0.95,
      update(dt, p) {
        const rise = p < 0.22 ? p / 0.22 : 1;
        moon.position.y = 2.1 + rise * 1.25;
        halo.position.y = moon.position.y;
        const fade = p > 0.72 ? Math.max(0, 1 - (p - 0.72) / 0.28) : 1;
        moonMat.opacity = fade * 0.92;
        haloMat.opacity = fade * 0.82;
        crowMat.opacity = fade;
        for (const cr of crows) {
          cr.mesh.position.x += cr.vx * dt;
          cr.mesh.position.y = cr.baseY + Math.sin(p * 14 + cr.phase) * 0.55;
          cr.mesh.rotation.z = Math.sin(p * 18 + cr.phase) * 0.25;
        }
      },
    });
    spawnGroundCrack(defenderX, 0, '#DC2626', true);
  }

  // ── 15. GAARA — SABAKU TAISŌ (Golden Sand Tsunami + Crushing Sand Pyramid) ──
  function ultiGaara({ attackerX, defenderX, facing }) {
    const g = new THREE.Group();

    // Sweeping Sand Tsunami Ribbon
    const startX = attackerX + facing * 0.5;
    const waveLen = Math.max(5.8, Math.abs(defenderX - startX) + 2.4);
    const waveMat = createEnergyRibbonMaterial('#D97706', { coreColor: '#FDE68A', opacity: 0.94, speed: 12, noiseScale: 4.2 });
    const wave = new THREE.Mesh(beamGeo, waveMat);
    wave.position.set(startX + (facing * waveLen) * 0.5, 1.35, 0.16);
    wave.scale.set(waveLen, 2.5, 2.5);
    g.add(wave);

    // Towering Golden Sand Pyramid encasing & crushing defender
    const pyrMat = new THREE.MeshBasicMaterial({
      color: 0xd97706,
      transparent: true,
      opacity: 0.92,
    });
    const pyramid = new THREE.Mesh(pyramidGeo, pyrMat);
    pyramid.position.set(defenderX, 1.8, 0.24);
    pyramid.scale.set(3.4, 3.6, 3.4);
    g.add(pyramid);

    const edgeMat = new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: 0.7,
      wireframe: true,
    });
    const pyrEdge = new THREE.Mesh(pyramidGeo, edgeMat);
    pyrEdge.position.set(defenderX, 1.8, 0.24);
    pyrEdge.scale.set(3.52, 3.72, 3.52);
    g.add(pyrEdge);

    root.add(g);
    items.push({
      mesh: g,
      age: 0,
      maxAge: 0.94,
      update(dt, p) {
        waveMat.uniforms.uTime.value += dt;
        pyramid.rotation.y += dt * 1.4;
        pyrEdge.rotation.y = pyramid.rotation.y;
        const rise = p < 0.24 ? p / 0.24 : 1;
        // Rise up -> crush inward -> burst
        const crush = p > 0.52 && p < 0.74 ? 1 - ((p - 0.52) / 0.22) * 0.35 : p >= 0.74 ? 0.65 + ((p - 0.74) / 0.26) * 0.8 : 1;
        pyramid.scale.set(3.4 * crush, 3.6 * rise * crush, 3.4 * crush);
        pyrEdge.scale.set(3.52 * crush, 3.72 * rise * crush, 3.52 * crush);
        pyramid.position.y = 1.8 * rise * crush;
        pyrEdge.position.y = pyramid.position.y;
        const fade = p > 0.74 ? Math.max(0, 1 - (p - 0.74) / 0.26) : 1;
        pyrMat.opacity = fade * 0.92;
        edgeMat.opacity = fade * 0.7;
        waveMat.uniforms.uOpacity.value = fade * 0.9;
      },
    });

    const sandCount = vfxScaleCount(28);
    for (let i = 0; i < sandCount; i += 1) {
      spawnEnergyMote(defenderX + (Math.random() - 0.5) * 4.2, 0.25 + Math.random() * 3.0, 0.28, i % 2 === 0 ? '#F59E0B' : '#FDE68A', {
        vx: (Math.random() - 0.5) * 5.2,
        vy: 1.4 + Math.random() * 3.0,
        size: 0.45,
        stretch: 1.5,
        maxAge: 0.78,
        tex: flameTex,
      });
    }
    spawnGroundCrack(defenderX, 0, '#D97706', true);
  }

  // ── 16. MADARA — TENGAI SHINSEI (Colossal Flaming Meteor Impact + Fire Shockwave Dome) ──
  function ultiMadara({ defenderX, facing }) {
    const g = new THREE.Group();

    // Giant molten meteor plummeting diagonally from upper sky
    const meteorGroup = new THREE.Group();
    const startX = defenderX - facing * 2.8;
    meteorGroup.position.set(startX, 6.8, 0.22);

    const rockMat = new THREE.MeshBasicMaterial({
      color: 0x3b120e,
      transparent: true,
      opacity: 0.98,
    });
    const rock = new THREE.Mesh(sphereGeo, rockMat);
    rock.scale.setScalar(3.3);
    meteorGroup.add(rock);

    const magmaMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.85,
      wireframe: true,
    });
    const magma = new THREE.Mesh(sphereGeo, magmaMat);
    magma.scale.setScalar(3.45);
    meteorGroup.add(magma);

    const coronaMat = new THREE.MeshBasicMaterial({
      map: flameTex,
      color: 0xef4444,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const corona = new THREE.Mesh(unitPlaneGeo, coronaMat);
    corona.scale.setScalar(5.8);
    meteorGroup.add(corona);
    g.add(meteorGroup);

    // Expanding crimson-orange fire dome on impact
    const blastMat = new THREE.MeshBasicMaterial({
      color: 0xea580c,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const blastDome = new THREE.Mesh(sphereGeo, blastMat);
    blastDome.position.set(defenderX, 0.8, 0.2);
    blastDome.scale.setScalar(0.5);
    g.add(blastDome);

    root.add(g);
    items.push({
      mesh: g,
      age: 0,
      maxAge: 0.98,
      update(dt, p) {
        rock.rotation.z += dt * 3.5;
        magma.rotation.y += dt * 4.2;
        if (p < 0.42) {
          const fall = p / 0.42;
          const ease = fall * fall;
          meteorGroup.position.x = startX + (defenderX - startX) * ease;
          meteorGroup.position.y = 6.8 - ease * 5.2;
        } else {
          const expP = (p - 0.42) / 0.58;
          const fade = expP > 0.5 ? Math.max(0, 1 - (expP - 0.5) / 0.5) : 1;
          meteorGroup.position.set(defenderX, 1.55, 0.22);
          meteorGroup.scale.setScalar(1 + expP * 0.45);
          rockMat.opacity = fade * 0.95;
          magmaMat.opacity = fade * 0.85;
          coronaMat.opacity = fade * 0.9;
          blastDome.scale.set(2.8 + expP * 5.4, 2.2 + expP * 4.2, 2.8 + expP * 5.4);
          blastMat.opacity = fade * 0.72;
        }
      },
    });

    const fireCount = vfxScaleCount(26);
    for (let i = 0; i < fireCount; i += 1) {
      spawnEnergyMote(defenderX + (Math.random() - 0.5) * 4.8, 0.4 + Math.random() * 2.8, 0.3, i % 3 === 0 ? '#FDE047' : '#DC2626', {
        vx: (Math.random() - 0.5) * 6.4,
        vy: 2.0 + Math.random() * 4.2,
        size: 0.52,
        stretch: 2.0,
        maxAge: 0.8,
        tex: flameTex,
      });
    }
    spawnGroundCrack(defenderX, 0, '#DC2626', true);
    spawnGroundCrack(defenderX + facing * 1.3, 0, '#F97316', true);
  }

  const DISPATCH = {
    ichigo: ultiIchigo,
    ichigo_bankai: ultiIchigoBankai,
    rukia: ultiRukia,
    byakuya: ultiByakuya,
    toushirou: ultiToushirou,
    kenpachi: ultiKenpachi,
    ulquiorra: ultiUlquiorra,
    aizen: ultiAizen,
    naruto: ultiNaruto,
    naruto_hermit: ultiNarutoHermit,
    sasuke: ultiSasuke,
    sasuke_susanoo: ultiSasukeSusanoo,
    kakashi: ultiKakashi,
    itachi: ultiItachi,
    gaara: ultiGaara,
    madara: ultiMadara,
  };

  function spawnSignatureUlti(params) {
    const fn = DISPATCH[params?.fighterId] || ultiIchigo;
    fn(params);
  }

  function dispose() {
    boxGeo.dispose();
    sphereGeo.dispose();
    coneGeo.dispose();
    pyramidGeo.dispose();
    torusGeo.dispose();
  }

  return {
    spawnSignatureUlti,
    dispose,
  };
}
