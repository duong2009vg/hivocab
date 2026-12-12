// src/components/arena3d/CombatVFX3D.js
// Organic Anime 3D Combat VFX Engine:
// - GLSL noise-eroded Tapered Crescent Slashes & Continuous Cero Energy Beams
// - Camera-facing 3D Jagged Lightning Ribbons (Chidori / Raikiri — thick & glowing on mobile/desktop)
// - Live trailing particle sub-emitters on flying projectiles
// - Real silhouette Sprite Afterimages (Shunpo / Dash)
// - Procedural soft-painted Sakura Petals, Ice Crystals, Flame Wisps, Starburst Flares, Ground Dust & Cracks
import * as THREE from 'three';
import { createToonMaterial, disposeObject3D } from './toonMaterials.js';
import {
  createCrossedBeamGeo,
  createEnergyRibbonMaterial,
  createLightningRibbonGeo,
  createTaperedCrescentGeo,
  generateJaggedLightningPoints,
  getFlameWispTexture,
  getGlowDiscTexture,
  getIceCrystalTexture,
  getSakuraPetalTexture,
  getStarburstTexture,
  getVortexRingTexture,
} from './art/energyVfxLib.js';

let cachedCrackTexture = null;

function getGroundCrackTexture() {
  if (cachedCrackTexture) return cachedCrackTexture;
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 118);
  grad.addColorStop(0, 'rgba(30, 24, 20, 0.58)');
  grad.addColorStop(0.5, 'rgba(42, 34, 28, 0.25)');
  grad.addColorStop(1, 'rgba(42, 34, 28, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#241D18';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const rays = 9;
  for (let i = 0; i < rays; i += 1) {
    const baseAng = (i / rays) * Math.PI * 2 + (i % 2) * 0.14;
    const len = 78 + (i % 3) * 18;
    ctx.lineWidth = i % 2 === 0 ? 4.2 : 2.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    let px = cx;
    let py = cy;
    const steps = 4;
    for (let s = 1; s <= steps; s += 1) {
      const r = (len * s) / steps;
      const jitter = ((i * 13 + s * 7) % 5 - 2) * 0.11;
      px = cx + Math.cos(baseAng + jitter) * r;
      py = cy + Math.sin(baseAng + jitter) * r;
      ctx.lineTo(px, py);
      if (s === 2 && i % 2 === 0) {
        const branchAng = baseAng + (i % 4 === 0 ? 0.45 : -0.45);
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(branchAng) * 28, py + Math.sin(branchAng) * 28);
        ctx.moveTo(px, py);
      }
    }
    ctx.stroke();
  }

  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let i = 0; i <= 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    const r = 24 + (i % 3) * 6;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  cachedCrackTexture = tex;
  return tex;
}

export function createCombatVFX3D(scene) {
  const root = new THREE.Group();
  root.name = 'combat_vfx_3d';
  scene.add(root);

  const isCompactGpu =
    typeof window !== 'undefined' &&
    (window.innerWidth < 768 ||
      (typeof navigator !== 'undefined' && navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4));
  const vfxScaleCount = (desktopCount) =>
    isCompactGpu ? Math.max(3, Math.round(desktopCount * 0.45)) : desktopCount;

  const items = [];
  const projectiles = [];

  // Shared cached textures & lightweight geometries (never disposed individually)
  const glowTex = getGlowDiscTexture();
  const starburstTex = getStarburstTexture();
  const vortexTex = getVortexRingTexture();
  const flameTex = getFlameWispTexture();
  const sakuraTex = getSakuraPetalTexture();
  const iceTex = getIceCrystalTexture();

  const unitPlaneGeo = new THREE.PlaneGeometry(1, 1);
  unitPlaneGeo.userData.shared = true;
  const smokeGeo = new THREE.DodecahedronGeometry(0.28, 1);
  smokeGeo.userData.shared = true;
  const crackGeo = new THREE.PlaneGeometry(2.3, 1.35);
  crackGeo.userData.shared = true;
  const slashBladeGeo = createTaperedCrescentGeo(0.95, 0.48, Math.PI * 0.98, 24);
  slashBladeGeo.userData.shared = true;
  const slashOuterGeo = createTaperedCrescentGeo(0.98, 0.72, Math.PI * 1.04, 24);
  slashOuterGeo.userData.shared = true;
  const beamGeo = createCrossedBeamGeo(0.76);
  beamGeo.userData.shared = true;
  const beamCoreGeo = createCrossedBeamGeo(0.32);
  beamCoreGeo.userData.shared = true;

  // Helper: spawn a soft velocity-stretched energy streak / ember mote
  function spawnEnergyMote(x, y, z, color, { vx = 0, vy = 0, vz = 0, size = 0.24, stretch = 2.1, maxAge = 0.28, tex = glowTex, gravity = 0 } = {}) {
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: new THREE.Color(color || '#FFFDF7'),
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(unitPlaneGeo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(size * stretch, size, 1);
    if (vx !== 0 || vy !== 0) {
      mesh.rotation.z = Math.atan2(vy, vx);
    }
    root.add(mesh);

    let curVy = vy;
    items.push({
      mesh,
      age: 0,
      maxAge,
      update(dt, p) {
        mesh.position.x += vx * dt;
        mesh.position.y += curVy * dt;
        mesh.position.z += vz * dt;
        if (gravity) curVy -= gravity * dt;
        if (vx !== 0 || curVy !== 0) {
          mesh.rotation.z = Math.atan2(curVy, vx);
        }
        const fade = Math.max(0, 1 - p);
        mat.opacity = 0.95 * fade;
        mesh.scale.set(size * stretch * (0.45 + fade * 0.65), size * (0.4 + fade * 0.6), 1);
      },
    });
  }

  // Helper: spawn a thick luminous 3D jagged lightning bolt (main + forked branch)
  function spawnLightningBolt(startVec, endVec, color, { halfWidth = 0.14, maxAge = 0.24, segments = 9, jitter = 0.42, fork = true } = {}) {
    const pts = generateJaggedLightningPoints(startVec, endVec, { segments, jitter });
    const geo = createLightningRibbonGeo(pts, halfWidth);
    const mat = createEnergyRibbonMaterial(color || '#38BDF8', {
      coreColor: '#FFFFFF',
      opacity: 1.0,
      speed: 14.0,
      noiseScale: 6.5,
      additive: true,
    });
    const mesh = new THREE.Mesh(geo, mat);
    root.add(mesh);
    items.push({
      mesh,
      age: 0,
      maxAge,
      update(dt, p) {
        mat.uniforms.uTime.value += dt;
        // Electric flicker pulse before vanishing
        const flicker = p < 0.55 ? (Math.sin(p * 42) > -0.35 ? 1.0 : 0.45) : Math.max(0, 1 - (p - 0.55) / 0.45);
        mat.uniforms.uOpacity.value = flicker;
      },
    });

    if (fork && pts.length >= 5) {
      const branchIdx = Math.floor(pts.length * (0.35 + Math.random() * 0.3));
      const branchStart = pts[branchIdx].clone();
      const branchEnd = branchStart
        .clone()
        .add(new THREE.Vector3((Math.random() - 0.5) * 1.1, (Math.random() - 0.5) * 1.35, (Math.random() - 0.5) * 0.3));
      spawnLightningBolt(branchStart, branchEnd, color, {
        halfWidth: halfWidth * 0.58,
        maxAge: maxAge * 0.85,
        segments: 5,
        jitter: jitter * 0.65,
        fork: false,
      });
    }
  }

  // 1. Organic GLSL Tapered Anime Crescent Slash (sharp horns + scrolling energy shader + flying slash sparks)
  function spawnSlashArc(x, y, z, facing, color, isSuper = false) {
    const group = new THREE.Group();
    group.position.set(x + facing * 0.52, y, z + 0.18);
    const tiltZ = (Math.random() - 0.5) * 1.05;
    group.rotation.set(
      (Math.random() - 0.5) * 0.42,
      facing > 0 ? 0.12 : Math.PI - 0.12,
      tiltZ
    );

    const outerMat = createEnergyRibbonMaterial(color || '#F59E0B', {
      coreColor: color || '#F59E0B',
      opacity: 0.72,
      speed: 7.5,
      noiseScale: 3.6,
      additive: true,
    });
    const outerMesh = new THREE.Mesh(slashOuterGeo, outerMat);
    outerMesh.position.z = -0.02;
    group.add(outerMesh);

    const bladeMat = createEnergyRibbonMaterial(color || '#F59E0B', {
      coreColor: '#FFFDF7',
      opacity: 1.0,
      speed: 9.5,
      noiseScale: 4.8,
      additive: true,
    });
    const bladeMesh = new THREE.Mesh(slashBladeGeo, bladeMat);
    group.add(bladeMesh);

    const baseScale = isSuper ? 1.62 : 1.14;
    group.scale.setScalar(baseScale * 0.55);
    root.add(group);

    items.push({
      mesh: group,
      age: 0,
      maxAge: isSuper ? 0.3 : 0.22,
      update(dt, p) {
        outerMat.uniforms.uTime.value += dt;
        bladeMat.uniforms.uTime.value += dt;
        group.scale.setScalar(baseScale * (0.55 + Math.pow(p, 0.65) * 0.85));
        group.rotation.z += facing * dt * 6.8;
        const fade = Math.max(0, 1 - p * p);
        outerMat.uniforms.uOpacity.value = 0.72 * fade;
        bladeMat.uniforms.uOpacity.value = fade;
      },
    });

    // Shed 4–6 razor energy streaks flying along the slash arc
    const sparkN = isSuper ? 7 : 4;
    for (let i = 0; i < sparkN; i += 1) {
      const ang = (Math.random() - 0.5) * 1.8;
      const spd = (isSuper ? 5.8 : 3.8) + Math.random() * 2.6;
      spawnEnergyMote(
        x + facing * (0.55 + Math.random() * 0.4),
        y + (Math.random() - 0.5) * 0.75,
        z + 0.24,
        i % 2 === 0 ? '#FFFDF7' : color,
        {
          vx: facing * Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: isSuper ? 0.2 : 0.14,
          stretch: 3.1,
          maxAge: 0.2 + Math.random() * 0.12,
        }
      );
    }
  }

  // 2. Real Sprite Silhouette Afterimage (Shunpo / Dash Ghost)
  function spawnDashGhost(x, y, z, color, snapshot = null) {
    if (snapshot && snapshot.texture) {
      const geo = new THREE.PlaneGeometry(1, 1);
      const uv = geo.attributes.uv;
      const { u0, uSpan, v0, vSpan } = snapshot;
      uv.setXY(0, u0, v0 + vSpan);
      uv.setXY(1, u0 + uSpan, v0 + vSpan);
      uv.setXY(2, u0, v0);
      uv.setXY(3, u0 + uSpan, v0);
      uv.needsUpdate = true;

      const mat = new THREE.MeshBasicMaterial({
        map: snapshot.texture,
        color: new THREE.Color(color || '#38BDF8'),
        transparent: true,
        opacity: 0.62,
        alphaTest: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x + (snapshot.offsetX || 0), y + (snapshot.offsetY || 0.9), z - 0.06);
      mesh.scale.set(snapshot.scaleX || 1.6, snapshot.scaleY || 2.0, 1);
      root.add(mesh);

      items.push({
        mesh,
        age: 0,
        maxAge: 0.28,
        update(_dt, p) {
          mat.opacity = 0.62 * (1 - p);
        },
      });
      return;
    }

    spawnEnergyMote(x, y + 0.9, z - 0.05, color || '#38BDF8', {
      size: 0.75,
      stretch: 0.65,
      maxAge: 0.22,
    });
  }

  // 3. Ground Dust Kick-Up
  function spawnGroundDust(x, z = 0, facing = 1, count = 4) {
    for (let i = 0; i < count; i += 1) {
      const mat = createToonMaterial(i % 2 === 0 ? 0xf5efe6 : 0xe2d5c3, {
        transparent: true,
        opacity: 0.76,
      });
      const puff = new THREE.Mesh(smokeGeo, mat);
      const startS = 0.24 + Math.random() * 0.22;
      puff.position.set(
        x - facing * (0.15 + Math.random() * 0.45),
        0.12 + Math.random() * 0.14,
        z + (Math.random() - 0.5) * 0.35
      );
      puff.scale.setScalar(startS);
      root.add(puff);

      const vx = -facing * (1.2 + Math.random() * 1.9);
      const vy = 0.55 + Math.random() * 0.95;
      items.push({
        mesh: puff,
        age: 0,
        maxAge: 0.34 + Math.random() * 0.16,
        update(dt, p) {
          puff.position.x += vx * dt * (1 - p * 0.5);
          puff.position.y += vy * dt * (1 - p * 0.4);
          puff.scale.setScalar(startS * (1 + p * 1.15));
          mat.opacity = 0.76 * (1 - p);
        },
      });
    }
  }

  // 4. Radial Ground Impact Crack + Luminous Ground Energy Vortex
  function spawnGroundCrack(x, z = 0, color = '#3D352E', isSuper = false) {
    const tex = getGroundCrackTexture();
    if (tex) {
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: isSuper ? 0.9 : 0.7,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(crackGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = (Math.random() - 0.5) * 0.8;
      mesh.position.set(x, 0.045, z);
      const targetScale = isSuper ? 1.48 : 0.94;
      mesh.scale.setScalar(targetScale * 0.5);
      root.add(mesh);

      items.push({
        mesh,
        age: 0,
        maxAge: isSuper ? 1.75 : 1.15,
        update(_dt, p) {
          const pop = Math.min(1, p * 8);
          mesh.scale.setScalar(targetScale * (0.5 + pop * 0.5));
          mat.opacity = (isSuper ? 0.9 : 0.7) * (p < 0.45 ? 1 : Math.max(0, 1 - (p - 0.45) / 0.55));
        },
      });
    }

    const ringMat = new THREE.MeshBasicMaterial({
      map: vortexTex,
      color: new THREE.Color(color || '#ECA43B'),
      transparent: true,
      opacity: isSuper ? 0.92 : 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const gRing = new THREE.Mesh(unitPlaneGeo, ringMat);
    gRing.rotation.x = -Math.PI / 2;
    gRing.position.set(x, 0.055, z);
    root.add(gRing);
    items.push({
      mesh: gRing,
      age: 0,
      maxAge: isSuper ? 0.44 : 0.3,
      update(dt, p) {
        gRing.scale.setScalar(0.9 + p * (isSuper ? 3.8 : 2.3));
        gRing.rotation.z += dt * 5;
        ringMat.opacity = (isSuper ? 0.92 : 0.72) * (1 - p);
      },
    });
  }

  // 5. Per-character Organic Elemental Hit VFX
  function spawnElementalHit(x, y, z, color, kind = 'crescent_slash', { isSuper = false, fromX = null } = {}) {
    if (kind === 'sakura_storm') {
      // Byakuya: real notched cherry blossom petals swirling in a 3D vortex
      const count = isSuper ? 22 : 13;
      for (let i = 0; i < count; i += 1) {
        const pMat = new THREE.MeshBasicMaterial({
          map: sakuraTex,
          color: i % 3 === 0 ? 0xfff1f2 : 0xffffff,
          transparent: true,
          opacity: 0.96,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const petal = new THREE.Mesh(unitPlaneGeo, pMat);
        const startAng = (i / count) * Math.PI * 2;
        const startR = 0.22 + Math.random() * 0.35;
        petal.position.set(x + Math.cos(startAng) * startR, y + (Math.random() - 0.5) * 0.75, z + 0.25);
        const sc = (isSuper ? 0.32 : 0.23) + Math.random() * 0.1;
        petal.scale.set(sc, sc * 1.1, 1);
        root.add(petal);

        let ang = startAng;
        const swirlSpeed = (i % 2 === 0 ? 1 : -1) * (5.8 + Math.random() * 3.2);
        const expandSpd = (isSuper ? 2.8 : 1.9) + Math.random() * 1.2;
        const liftSpd = 0.55 + Math.random() * 1.3;
        items.push({
          mesh: petal,
          age: 0,
          maxAge: 0.62 + Math.random() * 0.25,
          update(dt, p) {
            ang += swirlSpeed * dt;
            const r = startR + expandSpd * p;
            petal.position.x = x + Math.cos(ang) * r;
            petal.position.y += liftSpd * dt;
            petal.position.z = z + 0.22 + Math.sin(ang) * 0.55;
            petal.rotation.set(ang * 1.2, ang * 0.8, ang * 0.6);
            pMat.opacity = Math.max(0, 1 - p * p);
          },
        });
      }
      return;
    }

    if (kind === 'ice_shard') {
      // Rukia / Toushirou: gleaming faceted translucent ice shards + frost mist burst
      const count = isSuper ? 14 : 8;
      for (let i = 0; i < count; i += 1) {
        const iMat = new THREE.MeshBasicMaterial({
          map: iceTex,
          transparent: true,
          opacity: 0.96,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const shard = new THREE.Mesh(unitPlaneGeo, iMat);
        const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
        shard.position.set(x, y, z + 0.24);
        const sc = (isSuper ? 0.52 : 0.36) + Math.random() * 0.16;
        shard.scale.set(sc * 0.55, sc, 1);
        shard.rotation.z = ang - Math.PI / 2;
        root.add(shard);

        const spd = (isSuper ? 4.8 : 3.2) + Math.random() * 2.0;
        const vx = Math.cos(ang) * spd;
        const vy = Math.sin(ang) * spd + 1.1;
        let curVy = vy;
        items.push({
          mesh: shard,
          age: 0,
          maxAge: 0.44 + Math.random() * 0.16,
          update(dt, p) {
            shard.position.x += vx * dt;
            shard.position.y += curVy * dt;
            curVy -= 9.0 * dt;
            shard.rotation.z += dt * 4.5;
            iMat.opacity = Math.max(0, 1 - p);
          },
        });
      }
      return;
    }

    if (kind === 'chidori_bolt') {
      // Sasuke / Kakashi: thick glowing 3D jagged lightning ribbons with forked sub-bolts!
      const boltCount = isSuper ? 4 : 2;
      const sx = typeof fromX === 'number' ? fromX : x - 1.5;
      for (let b = 0; b < boltCount; b += 1) {
        const start = new THREE.Vector3(
          b === 0 ? sx : x + (Math.random() - 0.5) * 1.8,
          b === 0 ? y + 0.08 : y + (Math.random() - 0.5) * 1.4,
          z + 0.3
        );
        const end = new THREE.Vector3(
          x + (Math.random() - 0.5) * 0.4,
          y + (Math.random() - 0.5) * 0.5,
          z + 0.32
        );
        spawnLightningBolt(start, end, b % 2 === 0 ? color || '#38BDF8' : '#A78BFA', {
          halfWidth: isSuper ? 0.18 : 0.12,
          maxAge: isSuper ? 0.34 : 0.24,
          segments: 9,
          jitter: isSuper ? 0.52 : 0.35,
          fork: true,
        });
      }
      return;
    }

    if (kind === 'fireball_orb') {
      // Itachi / Madara: soft organic rising flame tongues + drifting golden embers
      const count = isSuper ? 12 : 7;
      const firePalette = ['#FDE047', '#F97316', '#EF4444'];
      for (let i = 0; i < count; i += 1) {
        const fMat = new THREE.MeshBasicMaterial({
          map: flameTex,
          color: new THREE.Color(firePalette[i % firePalette.length]),
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const flame = new THREE.Mesh(unitPlaneGeo, fMat);
        const sc = (isSuper ? 1.15 : 0.78) + Math.random() * 0.38;
        flame.position.set(x + (Math.random() - 0.5) * 1.15, 0.45 + Math.random() * 0.65, z + 0.22);
        flame.scale.set(sc * 0.72, sc * 1.25, 1);
        flame.rotation.z = (Math.random() - 0.5) * 0.35;
        root.add(flame);

        const vy = 2.0 + Math.random() * 1.8;
        const vx = (Math.random() - 0.5) * 1.1;
        items.push({
          mesh: flame,
          age: 0,
          maxAge: 0.46 + Math.random() * 0.18,
          update(dt, p) {
            flame.position.x += vx * dt;
            flame.position.y += vy * dt;
            flame.scale.set(sc * (0.72 + p * 0.3), sc * (1.25 + p * 0.45), 1);
            fMat.opacity = Math.max(0, 0.92 * (1 - p * p));
          },
        });
      }
      return;
    }

    if (kind === 'sand_wave') {
      // Gaara: surging golden-ochre sand wave + swirling dust streaks
      const count = isSuper ? 12 : 7;
      for (let i = 0; i < count; i += 1) {
        const sMat = new THREE.MeshBasicMaterial({
          map: flameTex,
          color: new THREE.Color(i % 2 === 0 ? '#D97706' : '#FCD34D'),
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const wisp = new THREE.Mesh(unitPlaneGeo, sMat);
        const sc = 0.52 + Math.random() * 0.42;
        wisp.position.set(x + (Math.random() - 0.5) * 1.15, 0.22, z + (Math.random() - 0.5) * 0.3);
        wisp.scale.set(sc, sc * 1.35, 1);
        wisp.rotation.z = (Math.random() - 0.5) * 0.7;
        root.add(wisp);
        const vx = (Math.random() - 0.5) * 2.2;
        const vy = 2.3 + Math.random() * 1.9;
        let curVy = vy;
        items.push({
          mesh: wisp,
          age: 0,
          maxAge: 0.48 + Math.random() * 0.16,
          update(dt, p) {
            wisp.position.x += vx * dt;
            wisp.position.y = Math.max(0.12, wisp.position.y + curVy * dt);
            curVy -= 7.2 * dt;
            sMat.opacity = 0.85 * (1 - p);
          },
        });
      }
      return;
    }

    // Default / Getsuga / Rasengan / Cero: swirling chakra energy vortex burst
    const vMat = new THREE.MeshBasicMaterial({
      map: vortexTex,
      color: new THREE.Color(color || '#F59E0B'),
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const vortex = new THREE.Mesh(unitPlaneGeo, vMat);
    vortex.position.set(x, y, z + 0.26);
    root.add(vortex);
    items.push({
      mesh: vortex,
      age: 0,
      maxAge: isSuper ? 0.38 : 0.26,
      update(dt, p) {
        vortex.scale.setScalar(0.85 + p * (isSuper ? 3.2 : 1.95));
        vortex.rotation.z += dt * 11;
        vMat.opacity = 0.95 * (1 - p);
      },
    });
  }

  // 6. Impact Burst (Starburst Anime Flare + Vortex Shockwave + Velocity-Stretched Energy Streaks)
  function spawnImpactBurst(x, y, z, color, { isSuper = false, withSmoke = false } = {}) {
    const mainColor = new THREE.Color(isSuper ? '#F97316' : color || '#F59E0B');

    // 1. Swirling brushed shockwave ring
    const ringMat = new THREE.MeshBasicMaterial({
      map: vortexTex,
      color: isSuper ? new THREE.Color('#FDE047') : mainColor,
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(unitPlaneGeo, ringMat);
    ring.position.set(x, y, z + 0.3);
    const ringTargetScale = isSuper ? 3.6 : 2.15;
    root.add(ring);
    items.push({
      mesh: ring,
      age: 0,
      maxAge: isSuper ? 0.34 : 0.24,
      update(dt, p) {
        ring.scale.setScalar(0.55 + Math.pow(p, 0.7) * ringTargetScale);
        ring.rotation.z += dt * 9;
        ringMat.opacity = Math.max(0, 0.96 * (1 - p));
      },
    });

    // 2. Crisp 4-point anime starburst impact flare
    const flareMat = new THREE.MeshBasicMaterial({
      map: starburstTex,
      color: 0xfffdf7,
      transparent: true,
      opacity: 1,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const flare = new THREE.Mesh(unitPlaneGeo, flareMat);
    flare.position.set(x, y, z + 0.34);
    flare.rotation.z = Math.random() * Math.PI * 0.5;
    root.add(flare);
    items.push({
      mesh: flare,
      age: 0,
      maxAge: isSuper ? 0.24 : 0.17,
      update(dt, p) {
        const s = (isSuper ? 2.6 : 1.55) * (0.65 + Math.sin(p * Math.PI) * 0.75);
        flare.scale.setScalar(s);
        flare.rotation.z += dt * 3.5;
        flareMat.opacity = Math.max(0, 1 - p * p);
      },
    });

    // 3. Velocity-stretched luminous energy streaks (replaces blocky OctahedronGeometry sparks!)
    const sparkCount = isSuper ? 16 : 9;
    for (let i = 0; i < sparkCount; i += 1) {
      const ang = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.38;
      const spd = (isSuper ? 6.6 : 4.2) + Math.random() * 3.2;
      spawnEnergyMote(x, y, z + 0.22, i % 2 === 0 ? color || '#F59E0B' : '#FEF08A', {
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd + 1.2,
        vz: (Math.random() - 0.5) * 1.6,
        size: isSuper ? 0.18 : 0.13,
        stretch: isSuper ? 3.4 : 2.6,
        maxAge: 0.26 + Math.random() * 0.16,
        gravity: 9.5,
      });
    }

    // 4. Stylized toon smoke puffs
    if (withSmoke || isSuper) {
      const puffs = isSuper ? 5 : 3;
      for (let i = 0; i < puffs; i += 1) {
        const smMat = createToonMaterial(isSuper ? 0xfed7aa : 0xe2e8f0, {
          transparent: true,
          opacity: 0.74,
        });
        const sm = new THREE.Mesh(smokeGeo, smMat);
        sm.position.set(
          x + (Math.random() - 0.5) * 0.85,
          y + (Math.random() - 0.5) * 0.5,
          z + (Math.random() - 0.5) * 0.35
        );
        const startS = (isSuper ? 0.85 : 0.58) + Math.random() * 0.32;
        sm.scale.setScalar(startS);
        root.add(sm);

        const vx = (Math.random() - 0.5) * 1.7;
        const vy = 0.75 + Math.random() * 1.3;
        items.push({
          mesh: sm,
          age: 0,
          maxAge: 0.42 + Math.random() * 0.18,
          update(dt, p) {
            sm.position.x += vx * dt;
            sm.position.y += vy * dt;
            sm.scale.setScalar(startS * (1 + p * 0.85));
            smMat.opacity = 0.74 * (1 - p);
          },
        });
      }
    }
  }

  // 7. Continuous Cero / Energy Beam (for Ulquiorra / Aizen)
  function spawnEnergyBeam({ x, y, z, targetX, facing, color, onHit }) {
    const dist = Math.max(1.2, Math.abs(targetX - x));
    const beamGroup = new THREE.Group();
    beamGroup.position.set(x, y, z + 0.18);
    if (facing < 0) beamGroup.scale.x = -1;

    // Outer plasma beam (GLSL scrolling noise shader)
    const outerMat = createEnergyRibbonMaterial(color || '#10B981', {
      coreColor: color || '#10B981',
      opacity: 0.88,
      speed: 12.0,
      noiseScale: 5.5,
      additive: true,
    });
    const outerBeam = new THREE.Mesh(beamGeo, outerMat);
    beamGroup.add(outerBeam);

    // Incandescent white-hot inner spine
    const coreMat = createEnergyRibbonMaterial('#FFFFFF', {
      coreColor: '#FFFFFF',
      opacity: 1.0,
      speed: 16.0,
      noiseScale: 7.0,
      additive: true,
    });
    const coreBeam = new THREE.Mesh(beamCoreGeo, coreMat);
    beamGroup.add(coreBeam);

    // Muzzle charge vortex at caster's hand
    const muzzleMat = new THREE.MeshBasicMaterial({
      map: starburstTex,
      color: new THREE.Color(color || '#10B981'),
      transparent: true,
      opacity: 1,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const muzzle = new THREE.Mesh(unitPlaneGeo, muzzleMat);
    muzzle.position.set(0, 0, 0.08);
    muzzle.scale.setScalar(1.35);
    beamGroup.add(muzzle);

    root.add(beamGroup);

    let hitFired = false;
    items.push({
      mesh: beamGroup,
      age: 0,
      maxAge: 0.44,
      update(dt, p) {
        outerMat.uniforms.uTime.value += dt;
        coreMat.uniforms.uTime.value += dt;
        const grow = Math.min(1, p * 5.2);
        const curLen = dist * grow;
        outerBeam.scale.set(curLen, 0.75 + Math.sin(p * Math.PI) * 0.55, 1);
        coreBeam.scale.set(curLen, 0.65 + Math.sin(p * Math.PI) * 0.45, 1);
        muzzle.rotation.z += dt * 10;
        muzzle.scale.setScalar(1.35 * (1 - p * 0.45));

        if (!hitFired && grow >= 0.92) {
          hitFired = true;
          onHit?.();
        }
        const fade = p < 0.6 ? 1 : Math.max(0, 1 - (p - 0.6) / 0.4);
        outerMat.uniforms.uOpacity.value = 0.88 * fade;
        coreMat.uniforms.uOpacity.value = fade;
        muzzleMat.opacity = fade;
      },
    });
  }

  // 8. Signature Organic Projectiles with Live Trailing Particles
  function spawnProjectile({ x, y, z, targetX, facing, color, kind = 'crescent_slash', speed = 13.5, onHit }) {
    // Cero / Hollow Reiatsu fires a continuous plasma energy beam straight to target!
    if (kind === 'cero_orb') {
      spawnEnergyBeam({ x, y, z, targetX, facing, color, onHit });
      return;
    }

    const g = new THREE.Group();
    g.position.set(x, y, z + 0.16);
    const col = new THREE.Color(color || '#38BDF8');
    const shaderMats = [];

    if (kind === 'crescent_slash') {
      // Getsuga Tenshou: razor-sharp tapered crescent energy wave with scrolling plasma shader
      const outerMat = createEnergyRibbonMaterial(color || '#F97316', {
        coreColor: color || '#F97316',
        opacity: 0.78,
        speed: 9.0,
        noiseScale: 4.5,
      });
      const outer = new THREE.Mesh(slashOuterGeo, outerMat);
      outer.rotation.z = facing > 0 ? 0 : Math.PI;
      outer.scale.setScalar(0.92);
      g.add(outer);
      shaderMats.push(outerMat);

      const innerMat = createEnergyRibbonMaterial(color || '#F97316', {
        coreColor: '#FFFDF7',
        opacity: 1.0,
        speed: 12.0,
        noiseScale: 5.2,
      });
      const inner = new THREE.Mesh(slashBladeGeo, innerMat);
      inner.rotation.z = outer.rotation.z;
      inner.scale.setScalar(0.88);
      inner.position.z = 0.02;
      g.add(inner);
      shaderMats.push(innerMat);
    } else if (kind === 'rasengan_orb') {
      // Rasengan: incandescent core + 3 orthogonal spinning chakra vortex rings
      const core = new THREE.Mesh(
        unitPlaneGeo,
        new THREE.MeshBasicMaterial({
          map: starburstTex,
          color: 0xe0f2fe,
          transparent: true,
          opacity: 1,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      core.scale.setScalar(1.05);
      g.add(core);
      for (let i = 0; i < 3; i += 1) {
        const r = new THREE.Mesh(
          unitPlaneGeo,
          new THREE.MeshBasicMaterial({
            map: vortexTex,
            color: col,
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
        );
        r.scale.setScalar(1.18 - i * 0.14);
        r.rotation.set(i * 0.75, i * 0.6, i * 1.1);
        g.add(r);
      }
      g.userData.spin = true;
    } else if (kind === 'fireball_orb') {
      // Katon Fireball: layered flickering flame glow + swirling ember halo
      const halo = new THREE.Mesh(
        unitPlaneGeo,
        new THREE.MeshBasicMaterial({
          map: glowTex,
          color: 0xef4444,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      halo.scale.setScalar(1.65);
      g.add(halo);
      const vortex = new THREE.Mesh(
        unitPlaneGeo,
        new THREE.MeshBasicMaterial({
          map: vortexTex,
          color: 0xf97316,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      vortex.scale.setScalar(1.22);
      g.add(vortex);
      const hotCore = new THREE.Mesh(
        unitPlaneGeo,
        new THREE.MeshBasicMaterial({
          map: starburstTex,
          color: 0xfef08a,
          transparent: true,
          opacity: 1,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      hotCore.scale.setScalar(0.95);
      g.add(hotCore);
      g.userData.spin = true;
    } else if (kind === 'sand_wave') {
      // Gaara: surging golden-sand vortex wave
      const waveMat = createEnergyRibbonMaterial('#D97706', {
        coreColor: '#FDE68A',
        opacity: 0.95,
        speed: 8.5,
        noiseScale: 5.0,
        additive: false,
      });
      const wave = new THREE.Mesh(slashBladeGeo, waveMat);
      wave.rotation.z = facing > 0 ? 0 : Math.PI;
      wave.scale.setScalar(0.85);
      g.add(wave);
      shaderMats.push(waveMat);
    } else if (kind === 'sakura_storm') {
      // Byakuya: swirling stream of real notched sakura petals
      for (let i = 0; i < 9; i += 1) {
        const ang = (i / 9) * Math.PI * 2;
        const p = new THREE.Mesh(
          unitPlaneGeo,
          new THREE.MeshBasicMaterial({
            map: sakuraTex,
            transparent: true,
            opacity: 0.95,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        p.position.set(Math.cos(ang) * 0.42, Math.sin(ang) * 0.36, (i % 3 - 1) * 0.14);
        p.scale.setScalar(0.28);
        p.rotation.z = ang;
        g.add(p);
      }
      g.userData.spin = true;
    } else if (kind === 'ice_shard') {
      // Rukia / Toushirou: gleaming faceted ice lance cluster
      for (let i = 0; i < 4; i += 1) {
        const sh = new THREE.Mesh(
          unitPlaneGeo,
          new THREE.MeshBasicMaterial({
            map: iceTex,
            transparent: true,
            opacity: 0.96,
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
        );
        sh.position.set((i % 2) * 0.16, (i - 1.5) * 0.22, 0.04);
        sh.scale.set(0.32, 0.72, 1);
        sh.rotation.z = -facing * (Math.PI / 2);
        g.add(sh);
      }
    } else {
      // Chidori / Raikiri: blazing starburst lightning orb + crackling electric arcs
      const core = new THREE.Mesh(
        unitPlaneGeo,
        new THREE.MeshBasicMaterial({
          map: starburstTex,
          color: 0xe0f2fe,
          transparent: true,
          opacity: 1,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      core.scale.setScalar(1.35);
      g.add(core);
      const boltPts = generateJaggedLightningPoints(
        new THREE.Vector3(-facing * 0.9, 0, 0),
        new THREE.Vector3(facing * 0.35, 0, 0),
        { segments: 6, jitter: 0.28 }
      );
      const bMat = createEnergyRibbonMaterial(color || '#38BDF8', {
        coreColor: '#FFFFFF',
        opacity: 1,
        speed: 15.0,
        noiseScale: 6.5,
      });
      g.add(new THREE.Mesh(createLightningRibbonGeo(boltPts, 0.13), bMat));
      shaderMats.push(bMat);
    }

    root.add(g);
    projectiles.push({
      mesh: g,
      targetX,
      facing,
      speed,
      color: color || '#38BDF8',
      kind,
      shaderMats,
      trailTimer: 0,
      onHit,
    });
  }

  // ── X-Slash (Dual Crossed Crescent Arcs + Cross-Flare for Combo / Crit) ────
  function spawnXSlash(x, y, z, facing, color, accent2 = '#FDE047') {
    spawnSlashArc(x, y + 0.08, z, facing, color, true);
    const g = new THREE.Group();
    g.position.set(x + facing * 0.45, y + 0.05, z + 0.16);
    g.rotation.z = facing > 0 ? -0.68 : Math.PI + 0.68;

    const mat = createEnergyRibbonMaterial(accent2, {
      coreColor: '#FFFFFF',
      opacity: 0.96,
      speed: 14,
      noiseScale: 4.2,
    });
    const blade = new THREE.Mesh(slashBladeGeo, mat);
    blade.scale.set(1.55, 1.55, 1);
    g.add(blade);

    const flareMat = new THREE.MeshBasicMaterial({
      map: starburstTex,
      color: 0xffffff,
      transparent: true,
      opacity: 1,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const flare = new THREE.Mesh(unitPlaneGeo, flareMat);
    flare.scale.setScalar(1.9);
    g.add(flare);

    root.add(g);
    items.push({
      mesh: g,
      age: 0,
      maxAge: 0.32,
      update(dt, p) {
        mat.uniforms.uTime.value += dt;
        mat.uniforms.uOpacity.value = Math.max(0, 1 - p * p);
        flareMat.opacity = Math.max(0, 1 - p * 1.4);
        flare.scale.setScalar(1.9 + p * 1.6);
        g.scale.setScalar(1 + p * 0.42);
      },
    });
  }

  // ── Guard Break (Crimson Shattering Shield on Wrong Answer / Self Damage) ──
  function spawnGuardBreak(x, y, z, facing) {
    const g = new THREE.Group();
    g.position.set(x + facing * 0.45, y, z + 0.25);

    const ringMat = new THREE.MeshBasicMaterial({
      map: vortexTex,
      color: 0xef4444,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(unitPlaneGeo, ringMat);
    ring.scale.setScalar(1.35);
    g.add(ring);

    const shardCount = vfxScaleCount(6);
    const shards = [];
    for (let i = 0; i < shardCount; i += 1) {
      const ang = (i / shardCount) * Math.PI * 2 + 0.25;
      const sm = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xf87171 : 0xfca5a5,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const shard = new THREE.Mesh(unitPlaneGeo, sm);
      shard.scale.set(0.24, 0.42, 1);
      shard.rotation.z = ang;
      g.add(shard);
      shards.push({
        mesh: shard,
        mat: sm,
        vx: Math.cos(ang) * (2.6 + (i % 3) * 0.8),
        vy: Math.sin(ang) * (2.4 + (i % 2) * 0.7),
      });
    }

    root.add(g);
    items.push({
      mesh: g,
      age: 0,
      maxAge: 0.46,
      update(dt, p) {
        ring.scale.setScalar(1.35 + p * 1.45);
        ringMat.opacity = Math.max(0, 1 - p * 1.35);
        for (const sh of shards) {
          sh.mesh.position.x += sh.vx * dt;
          sh.mesh.position.y += sh.vy * dt;
          sh.vy -= 6.5 * dt;
          sh.mesh.rotation.z += dt * 7;
          sh.mat.opacity = Math.max(0, 1 - p);
        }
      },
    });
  }

  // ── Half-Screen Mega Ulti Engine (4 signature archetypes covering all 16 fighters) ──
  // Uses oversized shared geometries (2-5 draw calls) + adaptive particle budget for locked 60fps on mobile.
  function spawnMegaUlti({ attackerX, defenderX, facing, color, kind = 'crescent_slash' }) {
    const mainColor = color || '#F97316';
    const spanCenterX = (attackerX + defenderX) * 0.5 + facing * 1.1;

    // 1. MEGA BEAM (Cero / Rasengan / Amaterasu Fire — spans half the arena horizontally!)
    if (kind === 'cero_orb' || kind === 'rasengan_orb' || kind === 'fireball_orb') {
      const g = new THREE.Group();
      const startX = attackerX + facing * 0.55;
      const beamLen = Math.max(6.8, Math.abs(defenderX - startX) + 3.6);
      g.position.set(startX + (facing * beamLen) * 0.5, 1.35, 0.22);

      const outerMat = createEnergyRibbonMaterial(mainColor, {
        coreColor: '#FFFBEB',
        opacity: 0.98,
        speed: 18.0,
        noiseScale: 3.4,
      });
      const outerBeam = new THREE.Mesh(beamGeo, outerMat);
      outerBeam.scale.set(beamLen, 2.75, 2.75);
      g.add(outerBeam);

      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const coreBeam = new THREE.Mesh(beamCoreGeo, coreMat);
      coreBeam.scale.set(beamLen * 1.02, 1.65, 1.65);
      g.add(coreBeam);

      const muzzleMat = new THREE.MeshBasicMaterial({
        map: starburstTex,
        color: new THREE.Color(mainColor),
        transparent: true,
        opacity: 1,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const muzzle = new THREE.Mesh(unitPlaneGeo, muzzleMat);
      muzzle.position.set(-facing * beamLen * 0.48, 0, 0.15);
      muzzle.scale.setScalar(3.4);
      g.add(muzzle);

      const impactNova = new THREE.Mesh(unitPlaneGeo, muzzleMat.clone());
      impactNova.position.set(facing * (Math.abs(defenderX - startX) - beamLen * 0.5), 0, 0.18);
      impactNova.scale.setScalar(4.2);
      g.add(impactNova);

      root.add(g);
      items.push({
        mesh: g,
        age: 0,
        maxAge: 0.72,
        update(dt, p) {
          outerMat.uniforms.uTime.value += dt;
          const swell = p < 0.16 ? 0.35 + (p / 0.16) * 0.85 : p < 0.72 ? 1.15 + Math.sin(p * 42) * 0.08 : Math.max(0.05, 1.15 * (1 - (p - 0.72) / 0.28));
          outerBeam.scale.set(beamLen, 2.75 * swell, 2.75 * swell);
          coreBeam.scale.set(beamLen * 1.02, 1.65 * swell, 1.65 * swell);
          const alpha = p > 0.68 ? Math.max(0, 1 - (p - 0.68) / 0.32) : 1;
          outerMat.uniforms.uOpacity.value = alpha * 0.98;
          coreMat.opacity = alpha * 0.96;
          muzzleMat.opacity = alpha;
          impactNova.material.opacity = alpha;
          muzzle.rotation.z += dt * 7;
          impactNova.rotation.z -= dt * 9;
          impactNova.scale.setScalar(3.6 + p * 2.4);
        },
      });

      const motes = vfxScaleCount(16);
      for (let i = 0; i < motes; i += 1) {
        const mx = startX + facing * (Math.random() * beamLen * 0.85);
        spawnEnergyMote(mx, 0.5 + Math.random() * 2.1, 0.2, kind === 'fireball_orb' ? '#F97316' : mainColor, {
          vx: facing * (5.5 + Math.random() * 5),
          vy: (Math.random() - 0.5) * 3.4,
          size: 0.34 + Math.random() * 0.32,
          stretch: 2.8,
          maxAge: 0.48,
          tex: kind === 'fireball_orb' ? flameTex : glowTex,
        });
      }
      spawnGroundCrack(defenderX, 0, mainColor, true);
      return;
    }

    // 2. SKY-TO-GROUND LIGHTNING BARRAGE (Chidori / Kirin / Raikiri — 5 giant bolts across enemy half)
    if (kind === 'chidori_bolt') {
      const boltCount = vfxScaleCount(6);
      for (let i = 0; i < boltCount; i += 1) {
        const spread = (i - (boltCount - 1) / 2) * 1.05;
        const start = new THREE.Vector3(defenderX - facing * 1.4 + spread * 0.6, 6.2 + (i % 2) * 0.7, 0.15);
        const end = new THREE.Vector3(defenderX + spread, 0.05, 0.15);
        spawnLightningBolt(start, end, i % 2 === 0 ? mainColor : '#E0F2FE', {
          halfWidth: i === Math.floor(boltCount / 2) ? 0.28 : 0.17,
          maxAge: 0.56,
          segments: 8,
          jitter: 0.58,
          fork: !isCompactGpu,
        });
      }
      // Giant vertical impact shockwave flare on enemy half
      const g = new THREE.Group();
      g.position.set(defenderX, 1.5, 0.24);
      const flareMat = new THREE.MeshBasicMaterial({
        map: starburstTex,
        color: new THREE.Color(mainColor),
        transparent: true,
        opacity: 1,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const flare = new THREE.Mesh(unitPlaneGeo, flareMat);
      flare.scale.set(5.4, 4.6, 1);
      g.add(flare);
      root.add(g);
      items.push({
        mesh: g,
        age: 0,
        maxAge: 0.55,
        update(dt, p) {
          flare.rotation.z += dt * 4.5;
          flare.scale.set(5.4 * (0.85 + p * 0.55), 4.6 * (0.85 + p * 0.45), 1);
          flareMat.opacity = Math.max(0, 1 - p * p);
        },
      });
      spawnGroundCrack(defenderX, 0, mainColor, true);
      spawnGroundCrack(defenderX + facing * 1.2, 0, '#E0F2FE', false);
      return;
    }

    // 3. HALF-SCREEN ELEMENTAL DOMAIN STORM (Senbonzakura Sakura / Ice Vortex / Sand Tsunami)
    if (kind === 'sakura_storm' || kind === 'ice_shard' || kind === 'sand_wave') {
      const stormTex = kind === 'sakura_storm' ? sakuraTex : kind === 'ice_shard' ? iceTex : flameTex;
      const g = new THREE.Group();
      g.position.set(defenderX, 1.75, 0.15);

      const vortexMat = new THREE.MeshBasicMaterial({
        map: vortexTex,
        color: new THREE.Color(mainColor),
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const vortex = new THREE.Mesh(unitPlaneGeo, vortexMat);
      vortex.scale.set(6.2, 4.8, 1);
      g.add(vortex);

      const pillarMat = createEnergyRibbonMaterial(mainColor, {
        coreColor: '#FFFFFF',
        opacity: 0.85,
        speed: 11,
        noiseScale: 4.5,
      });
      const pillar = new THREE.Mesh(beamGeo, pillarMat);
      pillar.rotation.z = Math.PI / 2;
      pillar.scale.set(5.6, 2.4, 2.4);
      g.add(pillar);

      root.add(g);
      items.push({
        mesh: g,
        age: 0,
        maxAge: 0.85,
        update(dt, p) {
          pillarMat.uniforms.uTime.value += dt;
          vortex.rotation.z += dt * 6.5 * facing;
          const sScale = p < 0.2 ? 0.4 + (p / 0.2) * 0.8 : 1.2 + p * 0.25;
          vortex.scale.set(6.2 * sScale, 4.8 * sScale, 1);
          const alpha = p > 0.65 ? Math.max(0, 1 - (p - 0.65) / 0.35) : 0.92;
          vortexMat.opacity = alpha;
          pillarMat.uniforms.uOpacity.value = alpha * 0.85;
        },
      });

      const swirlCount = vfxScaleCount(32);
      for (let i = 0; i < swirlCount; i += 1) {
        const px = spanCenterX + (Math.random() - 0.35) * 4.8;
        const py = 0.25 + Math.random() * 3.4;
        spawnEnergyMote(px, py, (Math.random() - 0.5) * 0.8, kind === 'sakura_storm' ? '#FBCFE8' : mainColor, {
          vx: facing * (3.2 + Math.random() * 4.5),
          vy: 1.0 + Math.random() * 2.8,
          size: kind === 'sakura_storm' ? 0.36 + Math.random() * 0.22 : 0.42 + Math.random() * 0.28,
          stretch: kind === 'ice_shard' ? 1.8 : 1.05,
          maxAge: 0.65 + Math.random() * 0.25,
          tex: stormTex,
        });
      }
      spawnGroundCrack(defenderX, 0, mainColor, true);
      return;
    }

    // 4. HALF-SCREEN MEGA GETSUGA SLASH WAVE (Ichigo / Bankai / Kenpachi — giant crescent sweeping across half screen!)
    const g = new THREE.Group();
    const startX = attackerX + facing * 0.3;
    const travelDist = Math.max(5.6, Math.abs(defenderX - startX) + 3.0);
    g.position.set(startX, 1.55, 0.2);

    const bladeMat = createEnergyRibbonMaterial(mainColor, {
      coreColor: '#FFFFFF',
      opacity: 1,
      speed: 16.0,
      noiseScale: 3.6,
    });
    const outerBlade = new THREE.Mesh(slashOuterGeo, bladeMat);
    outerBlade.scale.set(facing * 3.35, 3.85, 1);
    g.add(outerBlade);

    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const innerBlade = new THREE.Mesh(slashBladeGeo, innerMat);
    innerBlade.scale.set(facing * 2.85, 3.25, 1);
    innerBlade.position.z = 0.06;
    g.add(innerBlade);

    const haloMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: new THREE.Color(mainColor),
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const halo = new THREE.Mesh(unitPlaneGeo, haloMat);
    halo.scale.set(4.2, 5.0, 1);
    halo.position.z = -0.05;
    g.add(halo);

    root.add(g);
    items.push({
      mesh: g,
      age: 0,
      maxAge: 0.62,
      update(dt, p) {
        bladeMat.uniforms.uTime.value += dt;
        const ease = 1 - Math.pow(1 - p, 2.2);
        g.position.x = startX + facing * travelDist * ease;
        const scaleGrow = 0.85 + p * 0.45;
        outerBlade.scale.set(facing * 3.35 * scaleGrow, 3.85 * scaleGrow, 1);
        innerBlade.scale.set(facing * 2.85 * scaleGrow, 3.25 * scaleGrow, 1);
        const alpha = p > 0.6 ? Math.max(0, 1 - (p - 0.6) / 0.4) : 1;
        bladeMat.uniforms.uOpacity.value = alpha;
        innerMat.opacity = alpha * 0.92;
        haloMat.opacity = alpha * 0.8;
      },
    });

    const motes = vfxScaleCount(18);
    for (let i = 0; i < motes; i += 1) {
      spawnEnergyMote(
        startX + facing * (Math.random() * travelDist * 0.8),
        0.35 + Math.random() * 2.9,
        0.18,
        i % 3 === 0 ? '#FDE047' : mainColor,
        {
          vx: facing * (4.5 + Math.random() * 5.2),
          vy: (Math.random() - 0.4) * 3.0,
          size: 0.3 + Math.random() * 0.28,
          stretch: 2.6,
          maxAge: 0.45,
        }
      );
    }
    spawnGroundCrack(defenderX - facing * 0.8, 0, mainColor, false);
    spawnGroundCrack(defenderX + facing * 0.4, 0, mainColor, true);
  }

  function update(dt) {
    for (let i = items.length - 1; i >= 0; i -= 1) {
      const it = items[i];
      it.age += dt;
      const p = Math.min(1, it.age / it.maxAge);
      it.update(dt, p);
      if (it.age >= it.maxAge) {
        root.remove(it.mesh);
        disposeObject3D(it.mesh);
        items.splice(i, 1);
      }
    }

    for (let i = projectiles.length - 1; i >= 0; i -= 1) {
      const pr = projectiles[i];
      pr.mesh.position.x += pr.facing * pr.speed * dt;
      if (pr.shaderMats?.length) {
        for (const sm of pr.shaderMats) {
          sm.uniforms.uTime.value += dt;
        }
      }
      if (pr.mesh.userData.spin) {
        pr.mesh.rotation.z += dt * 11 * pr.facing;
      }

      // Live trailing sub-emitter sheds organic particles as projectile flies!
      pr.trailTimer += dt;
      if (pr.trailTimer >= 0.024) {
        pr.trailTimer = 0;
        const px = pr.mesh.position.x - pr.facing * 0.22;
        const py = pr.mesh.position.y + (Math.random() - 0.5) * 0.36;
        const pz = pr.mesh.position.z;
        if (pr.kind === 'sakura_storm') {
          spawnEnergyMote(px, py, pz, '#FFFFFF', {
            vx: -pr.facing * 1.4,
            vy: (Math.random() - 0.5) * 1.1,
            size: 0.24,
            stretch: 1.0,
            maxAge: 0.34,
            tex: sakuraTex,
          });
        } else if (pr.kind === 'fireball_orb') {
          spawnEnergyMote(px, py, pz, '#F97316', {
            vx: -pr.facing * 1.8,
            vy: 0.9 + Math.random() * 1.1,
            size: 0.42,
            stretch: 1.25,
            maxAge: 0.28,
            tex: flameTex,
          });
        } else if (pr.kind === 'chidori_bolt') {
          const tailStart = new THREE.Vector3(px - pr.facing * 0.55, py + (Math.random() - 0.5) * 0.3, pz);
          const tailEnd = new THREE.Vector3(px + pr.facing * 0.2, pr.mesh.position.y, pz);
          spawnLightningBolt(tailStart, tailEnd, pr.color, {
            halfWidth: 0.09,
            maxAge: 0.14,
            segments: 4,
            jitter: 0.24,
            fork: false,
          });
        } else {
          spawnEnergyMote(px, py, pz, pr.color, {
            vx: -pr.facing * 2.1,
            vy: (Math.random() - 0.5) * 0.9,
            size: 0.22,
            stretch: 2.6,
            maxAge: 0.22,
          });
        }
      }

      const reached =
        (pr.facing > 0 && pr.mesh.position.x >= pr.targetX - 0.45) ||
        (pr.facing < 0 && pr.mesh.position.x <= pr.targetX + 0.45);
      if (reached) {
        pr.onHit?.();
        root.remove(pr.mesh);
        disposeObject3D(pr.mesh);
        projectiles.splice(i, 1);
      }
    }
  }

  function clear() {
    for (const it of items) {
      root.remove(it.mesh);
      disposeObject3D(it.mesh);
    }
    items.length = 0;
    for (const pr of projectiles) {
      root.remove(pr.mesh);
      disposeObject3D(pr.mesh);
    }
    projectiles.length = 0;
  }

  function dispose() {
    clear();
    scene.remove(root);
    unitPlaneGeo.dispose();
    smokeGeo.dispose();
    crackGeo.dispose();
    slashBladeGeo.dispose();
    slashOuterGeo.dispose();
    beamGeo.dispose();
    beamCoreGeo.dispose();
  }

  return {
    spawnSlashArc,
    spawnXSlash,
    spawnGuardBreak,
    spawnMegaUlti,
    spawnDashGhost,
    spawnGroundDust,
    spawnGroundCrack,
    spawnElementalHit,
    spawnImpactBurst,
    spawnProjectile,
    update,
    clear,
    dispose,
  };
}
