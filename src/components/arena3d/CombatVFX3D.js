// src/components/arena3d/CombatVFX3D.js
// Manages cel-shaded 3D combat VFX:
// 1. Real silhouette Sprite Afterimages (Shunpo / Dash)
// 2. Two-layer inked Anime Slash Arcs
// 3. Per-character Elemental Hit VFX (Sakura Storm, Ice Shatter, Chidori Lightning, Flame Pillars, Sand Wave, Getsuga/Chakra)
// 4. Ground Impact Dust puffs & radial Ground Crack decals
// 5. Character projectiles & impact shockwaves
import * as THREE from 'three';
import { createToonMaterial, disposeObject3D } from './toonMaterials.js';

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

  // Soft crater shadow
  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 118);
  grad.addColorStop(0, 'rgba(30, 24, 20, 0.58)');
  grad.addColorStop(0.5, 'rgba(42, 34, 28, 0.25)');
  grad.addColorStop(1, 'rgba(42, 34, 28, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Crisp cel-shaded anime jagged radial cracks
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

  // Inner broken rock ring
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

  const items = [];
  const projectiles = [];

  // Shared lightweight primitives (never disposed individually)
  const sparkGeo = new THREE.OctahedronGeometry(0.11, 0);
  sparkGeo.userData.shared = true;
  const iceGeo = new THREE.OctahedronGeometry(0.14, 0);
  iceGeo.scale(0.65, 2.2, 0.65);
  iceGeo.userData.shared = true;
  const petalGeo = new THREE.PlaneGeometry(0.18, 0.11);
  petalGeo.userData.shared = true;
  const smokeGeo = new THREE.DodecahedronGeometry(0.28, 1);
  smokeGeo.userData.shared = true;
  const ringGeo = new THREE.RingGeometry(0.32, 0.56, 20);
  ringGeo.userData.shared = true;
  const slashOuterGeo = new THREE.TorusGeometry(0.98, 0.15, 6, 18, Math.PI * 0.92);
  slashOuterGeo.userData.shared = true;
  const slashGeo = new THREE.TorusGeometry(0.96, 0.11, 6, 18, Math.PI * 0.88);
  slashGeo.userData.shared = true;
  const slashCoreGeo = new THREE.TorusGeometry(0.95, 0.045, 5, 16, Math.PI * 0.82);
  slashCoreGeo.userData.shared = true;
  const crackGeo = new THREE.PlaneGeometry(2.3, 1.35);
  crackGeo.userData.shared = true;

  // 1. Two-layer inked Anime Slash Arc (dark ink silhouette + elemental arc + bright white flash core)
  function spawnSlashArc(x, y, z, facing, color, isSuper = false) {
    const group = new THREE.Group();
    group.position.set(x + facing * 0.55, y, z + 0.16);
    group.rotation.set(
      (Math.random() - 0.5) * 0.55,
      facing > 0 ? 0.15 : Math.PI - 0.15,
      (Math.random() - 0.5) * 1.15
    );

    const inkMat = new THREE.MeshBasicMaterial({
      color: 0x241d18,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const inkMesh = new THREE.Mesh(slashOuterGeo, inkMat);
    inkMesh.position.z = -0.02;
    group.add(inkMesh);

    const mainMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color || '#F59E0B'),
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mainMesh = new THREE.Mesh(slashGeo, mainMat);
    group.add(mainMesh);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xfffdf7,
      transparent: true,
      opacity: 0.98,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const coreMesh = new THREE.Mesh(slashCoreGeo, coreMat);
    coreMesh.position.z = 0.02;
    group.add(coreMesh);

    const baseScale = isSuper ? 1.55 : 1.08;
    group.scale.setScalar(baseScale * 0.62);
    root.add(group);

    items.push({
      mesh: group,
      age: 0,
      maxAge: isSuper ? 0.3 : 0.21,
      update(dt, p) {
        group.scale.setScalar(baseScale * (0.62 + p * 0.78));
        group.rotation.z += facing * dt * 7.2;
        const fade = Math.max(0, 1 - p * p);
        inkMat.opacity = 0.85 * fade;
        mainMat.opacity = 0.96 * fade;
        coreMat.opacity = Math.max(0, 1 - p * 1.35);
      },
    });
  }

  // 2. Real Sprite Silhouette Afterimage (Shunpo / Dash Ghost)
  function spawnDashGhost(x, y, z, color, snapshot = null) {
    if (snapshot && snapshot.texture) {
      const geo = new THREE.PlaneGeometry(1, 1);
      const uv = geo.attributes.uv;
      const { u0, uSpan, v0, vSpan } = snapshot;
      // PlaneGeometry default vertex order: TL(0,1), TR(1,1), BL(0,0), BR(1,0)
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

    // Fallback capsule ghost if sprite sheet hasn't finished loading yet
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color || '#38BDF8'),
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.7, 4, 8), mat);
    mesh.position.set(x, y + 0.82, z - 0.05);
    root.add(mesh);

    items.push({
      mesh,
      age: 0,
      maxAge: 0.24,
      update(_dt, p) {
        mat.opacity = 0.45 * (1 - p);
        mesh.scale.set(1 - p * 0.25, 1 + p * 0.12, 1 - p * 0.25);
      },
    });
  }

  // 3. Ground Dust Kick-Up (on dash launch / knockback / heavy landing)
  function spawnGroundDust(x, z = 0, facing = 1, count = 4) {
    for (let i = 0; i < count; i += 1) {
      const mat = createToonMaterial(i % 2 === 0 ? 0xf5efe6 : 0xe2d5c3, {
        transparent: true,
        opacity: 0.78,
      });
      const puff = new THREE.Mesh(smokeGeo, mat);
      const startS = 0.26 + Math.random() * 0.22;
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
          mat.opacity = 0.78 * (1 - p);
        },
      });
    }
  }

  // 4. Radial Ground Impact Crack Decal (on heavy hit / Crit / Ulti / KO)
  function spawnGroundCrack(x, z = 0, color = '#3D352E', isSuper = false) {
    const tex = getGroundCrackTexture();
    if (!tex) return;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: isSuper ? 0.92 : 0.72,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(crackGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = (Math.random() - 0.5) * 0.8;
    mesh.position.set(x, 0.045, z);
    const targetScale = isSuper ? 1.45 : 0.92;
    mesh.scale.setScalar(targetScale * 0.5);
    root.add(mesh);

    items.push({
      mesh,
      age: 0,
      maxAge: isSuper ? 1.75 : 1.15,
      update(_dt, p) {
        const pop = Math.min(1, p * 8);
        mesh.scale.setScalar(targetScale * (0.5 + pop * 0.5));
        mat.opacity = (isSuper ? 0.92 : 0.72) * (p < 0.45 ? 1 : Math.max(0, 1 - (p - 0.45) / 0.55));
      },
    });

    // Subtle colored ground shock ring matching fighter's element
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color || '#ECA43B'),
      transparent: true,
      opacity: isSuper ? 0.88 : 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const gRing = new THREE.Mesh(ringGeo, ringMat);
    gRing.rotation.x = -Math.PI / 2;
    gRing.position.set(x, 0.055, z);
    root.add(gRing);
    items.push({
      mesh: gRing,
      age: 0,
      maxAge: isSuper ? 0.42 : 0.28,
      update(_dt, p) {
        gRing.scale.setScalar(0.6 + p * (isSuper ? 3.8 : 2.2));
        ringMat.opacity = (isSuper ? 0.88 : 0.65) * (1 - p);
      },
    });
  }

  // 5. Per-character Signature Elemental Hit VFX
  function spawnElementalHit(x, y, z, color, kind = 'crescent_slash', { isSuper = false, fromX = null } = {}) {
    if (kind === 'sakura_storm') {
      // Byakuya: swirling Senbonzakura pink cherry blossom vortex
      const count = isSuper ? 22 : 13;
      const palette = [0xf9a8d4, 0xec4899, 0xfff1f2];
      for (let i = 0; i < count; i += 1) {
        const pMat = new THREE.MeshBasicMaterial({
          color: palette[i % palette.length],
          transparent: true,
          opacity: 0.96,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const petal = new THREE.Mesh(petalGeo, pMat);
        const startAng = (i / count) * Math.PI * 2;
        const startR = 0.2 + Math.random() * 0.35;
        petal.position.set(x + Math.cos(startAng) * startR, y + (Math.random() - 0.5) * 0.7, z + 0.25);
        petal.scale.setScalar(isSuper ? 1.35 : 1.0);
        root.add(petal);

        let ang = startAng;
        const swirlSpeed = (i % 2 === 0 ? 1 : -1) * (6.5 + Math.random() * 3.5);
        const expandSpd = (isSuper ? 3.2 : 2.1) + Math.random() * 1.4;
        const liftSpd = 0.6 + Math.random() * 1.5;
        items.push({
          mesh: petal,
          age: 0,
          maxAge: 0.55 + Math.random() * 0.25,
          update(dt, p) {
            ang += swirlSpeed * dt;
            const r = startR + expandSpd * p;
            petal.position.x = x + Math.cos(ang) * r;
            petal.position.y += liftSpd * dt;
            petal.position.z = z + 0.2 + Math.sin(ang) * 0.55;
            petal.rotation.set(ang * 1.3, ang, ang * 0.7);
            pMat.opacity = Math.max(0, 1 - p * p);
          },
        });
      }
      return;
    }

    if (kind === 'ice_shard') {
      // Rukia / Toushirou: shattering translucent cyan ice crystals + frost floor ring
      const count = isSuper ? 14 : 8;
      for (let i = 0; i < count; i += 1) {
        const iMat = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0x67e8f9 : 0xe0f2fe,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
        });
        const shard = new THREE.Mesh(iceGeo, iMat);
        const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
        shard.position.set(x, y, z + 0.2);
        shard.rotation.set(Math.random() * 2, Math.random() * 2, ang);
        const sc = (isSuper ? 1.4 : 0.95) + Math.random() * 0.3;
        shard.scale.setScalar(sc);
        root.add(shard);

        const spd = (isSuper ? 5.2 : 3.5) + Math.random() * 2.2;
        const vx = Math.cos(ang) * spd;
        const vy = Math.sin(ang) * spd + 1.4;
        let curVy = vy;
        items.push({
          mesh: shard,
          age: 0,
          maxAge: 0.42 + Math.random() * 0.16,
          update(dt, p) {
            shard.position.x += vx * dt;
            shard.position.y += curVy * dt;
            curVy -= 10.5 * dt;
            shard.rotation.z += dt * 9;
            iMat.opacity = Math.max(0, 1 - p);
          },
        });
      }
      return;
    }

    if (kind === 'chidori_bolt') {
      // Sasuke / Kakashi: crackling jagged 3D lightning bolts
      const boltCount = isSuper ? 6 : 3;
      const startX = typeof fromX === 'number' ? fromX : x - 1.4;
      for (let b = 0; b < boltCount; b += 1) {
        const pts = [];
        const segs = 7;
        for (let s = 0; s <= segs; s += 1) {
          const t = s / segs;
          const bx = THREE.MathUtils.lerp(b === 0 ? startX : x + (Math.random() - 0.5) * 1.5, x, t);
          const by = y + (s === 0 || s === segs ? 0 : (Math.random() - 0.5) * (isSuper ? 1.5 : 0.95));
          const bz = z + 0.35 + (Math.random() - 0.5) * 0.4;
          pts.push(new THREE.Vector3(bx, by, bz));
        }
        const bGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const bMat = new THREE.LineBasicMaterial({
          color: b % 2 === 0 ? new THREE.Color(color || '#38BDF8') : 0xf0f9ff,
          transparent: true,
          opacity: 1,
        });
        const line = new THREE.Line(bGeo, bMat);
        root.add(line);
        items.push({
          mesh: line,
          age: 0,
          maxAge: isSuper ? 0.3 : 0.2,
          update(_dt, p) {
            bMat.opacity = Math.max(0, 1 - p);
            line.position.y = (Math.random() - 0.5) * 0.08;
          },
        });
      }
      return;
    }

    if (kind === 'fireball_orb') {
      // Itachi / Madara: rising flame pillars + glowing drifting embers
      const count = isSuper ? 12 : 7;
      for (let i = 0; i < count; i += 1) {
        const fCol = i % 3 === 0 ? 0xfde047 : i % 2 === 0 ? 0xf97316 : 0xdc2626;
        const fMat = new THREE.MeshBasicMaterial({
          color: fCol,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        });
        const flame = new THREE.Mesh(smokeGeo, fMat);
        const sc = (isSuper ? 0.9 : 0.55) + Math.random() * 0.35;
        flame.position.set(x + (Math.random() - 0.5) * 1.1, 0.25 + Math.random() * 0.7, z + 0.15);
        flame.scale.set(sc * 0.75, sc * 1.45, sc * 0.75);
        root.add(flame);
        const vy = 2.4 + Math.random() * 2.2;
        const vx = (Math.random() - 0.5) * 1.2;
        items.push({
          mesh: flame,
          age: 0,
          maxAge: 0.44 + Math.random() * 0.18,
          update(dt, p) {
            flame.position.x += vx * dt;
            flame.position.y += vy * dt;
            flame.scale.set(sc * (0.75 - p * 0.4), sc * (1.45 + p * 0.4), sc * 0.75);
            fMat.opacity = Math.max(0, 0.9 * (1 - p));
          },
        });
      }
      return;
    }

    if (kind === 'sand_wave') {
      // Gaara: erupting golden-ochre sand wave & swirling grains
      const count = isSuper ? 14 : 8;
      for (let i = 0; i < count; i += 1) {
        const sMat = createToonMaterial(i % 2 === 0 ? 0xd97706 : 0xfcd34d, {
          transparent: true,
          opacity: 0.88,
        });
        const grain = new THREE.Mesh(smokeGeo, sMat);
        const sc = 0.25 + Math.random() * 0.35;
        grain.position.set(x + (Math.random() - 0.5) * 1.2, 0.1, z + (Math.random() - 0.5) * 0.4);
        grain.scale.setScalar(sc);
        root.add(grain);
        const vx = (Math.random() - 0.5) * 2.4;
        const vy = 2.6 + Math.random() * 2.4;
        let curVy = vy;
        items.push({
          mesh: grain,
          age: 0,
          maxAge: 0.48 + Math.random() * 0.16,
          update(dt, p) {
            grain.position.x += vx * dt;
            grain.position.y = Math.max(0.08, grain.position.y + curVy * dt);
            curVy -= 8.5 * dt;
            sMat.opacity = 0.88 * (1 - p);
          },
        });
      }
      return;
    }

    // Default / Getsuga / Rasengan / Cero: crossed energy wave rings
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color || '#F59E0B'),
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const waveRing = new THREE.Mesh(ringGeo, ringMat);
    waveRing.position.set(x, y, z + 0.25);
    waveRing.rotation.set(0.35, 0.25, Math.random() * Math.PI);
    root.add(waveRing);
    items.push({
      mesh: waveRing,
      age: 0,
      maxAge: isSuper ? 0.36 : 0.26,
      update(dt, p) {
        waveRing.scale.setScalar(0.6 + p * (isSuper ? 3.8 : 2.3));
        waveRing.rotation.z += dt * 8;
        ringMat.opacity = 0.92 * (1 - p);
      },
    });
  }

  function spawnImpactBurst(x, y, z, color, { isSuper = false, withSmoke = false } = {}) {
    const mainColor = new THREE.Color(isSuper ? '#F97316' : color || '#F59E0B');

    // 1. Expanding shockwave ring facing camera
    const ringMat = new THREE.MeshBasicMaterial({
      color: isSuper ? new THREE.Color('#FDE047') : mainColor,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(x, y, z + 0.3);
    const ringTargetScale = isSuper ? 3.4 : 2.0;
    root.add(ring);
    items.push({
      mesh: ring,
      age: 0,
      maxAge: isSuper ? 0.34 : 0.24,
      update(_dt, p) {
        ring.scale.setScalar(0.5 + p * ringTargetScale);
        ringMat.opacity = Math.max(0, 1 - p);
      },
    });

    // 2. Bright white-gold core flash sphere
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xfffdf7,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const core = new THREE.Mesh(smokeGeo, coreMat);
    core.position.set(x, y, z + 0.2);
    root.add(core);
    items.push({
      mesh: core,
      age: 0,
      maxAge: 0.18,
      update(_dt, p) {
        core.scale.setScalar((isSuper ? 1.85 : 1.18) * (1 - p * 0.4));
        coreMat.opacity = 1 - p;
      },
    });

    // 3. Tumbling cel-shaded sparks
    const sparkCount = isSuper ? 18 : 10;
    for (let i = 0; i < sparkCount; i += 1) {
      const ang = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.4;
      const spd = (isSuper ? 6.5 : 4.2) + Math.random() * 3.5;
      const sMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? mainColor : new THREE.Color('#FEF08A'),
        transparent: true,
        opacity: 1,
      });
      const sp = new THREE.Mesh(sparkGeo, sMat);
      sp.position.set(x, y, z + 0.15);
      sp.scale.setScalar(isSuper ? 1.3 : 0.9);
      root.add(sp);

      const vx = Math.cos(ang) * spd;
      const vy = Math.sin(ang) * spd + 1.8;
      const vz = (Math.random() - 0.5) * 2.5;
      let curVy = vy;

      items.push({
        mesh: sp,
        age: 0,
        maxAge: 0.32 + Math.random() * 0.18,
        update(dt, p) {
          sp.position.x += vx * dt;
          sp.position.y += curVy * dt;
          sp.position.z += vz * dt;
          curVy -= 11.5 * dt;
          sp.rotation.x += dt * 10;
          sp.rotation.y += dt * 8;
          sMat.opacity = Math.max(0, 1 - p);
          sp.scale.setScalar(Math.max(0.05, (1 - p) * (isSuper ? 1.3 : 0.9)));
        },
      });
    }

    // 4. Stylized toon smoke puffs
    if (withSmoke || isSuper) {
      const puffs = isSuper ? 6 : 3;
      for (let i = 0; i < puffs; i += 1) {
        const smMat = createToonMaterial(isSuper ? 0xfed7aa : 0xe2e8f0, {
          transparent: true,
          opacity: 0.78,
        });
        const sm = new THREE.Mesh(smokeGeo, smMat);
        sm.position.set(
          x + (Math.random() - 0.5) * 0.9,
          y + (Math.random() - 0.5) * 0.55,
          z + (Math.random() - 0.5) * 0.4
        );
        const startS = (isSuper ? 0.95 : 0.65) + Math.random() * 0.35;
        sm.scale.setScalar(startS);
        root.add(sm);

        const vx = (Math.random() - 0.5) * 1.8;
        const vy = 0.8 + Math.random() * 1.4;
        items.push({
          mesh: sm,
          age: 0,
          maxAge: 0.45 + Math.random() * 0.2,
          update(dt, p) {
            sm.position.x += vx * dt;
            sm.position.y += vy * dt;
            sm.scale.setScalar(startS * (1 + p * 0.85));
            smMat.opacity = 0.78 * (1 - p);
          },
        });
      }
    }
  }

  function spawnProjectile({ x, y, z, targetX, facing, color, kind = 'crescent_slash', speed = 13.5, onHit }) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const col = new THREE.Color(color || '#38BDF8');

    if (kind === 'crescent_slash') {
      const inkWave = new THREE.Mesh(
        new THREE.TorusGeometry(0.7, 0.17, 6, 16, Math.PI * 1.08),
        new THREE.MeshBasicMaterial({ color: 0x241d18, side: THREE.DoubleSide })
      );
      inkWave.rotation.z = facing > 0 ? -Math.PI * 0.52 : Math.PI * 0.48;
      inkWave.position.z = -0.02;
      g.add(inkWave);
      const wave = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.13, 6, 16, Math.PI * 1.05),
        new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })
      );
      wave.rotation.z = inkWave.rotation.z;
      g.add(wave);
      const core = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.055, 6, 16, Math.PI * 0.98),
        new THREE.MeshBasicMaterial({ color: 0xfffdf7 })
      );
      core.rotation.z = wave.rotation.z;
      core.position.z = 0.02;
      g.add(core);
    } else if (kind === 'rasengan_orb' || kind === 'cero_orb' || kind === 'fireball_orb' || kind === 'sand_wave') {
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 12, 10),
        new THREE.MeshBasicMaterial({ color: col })
      );
      g.add(orb);
      const shell = new THREE.Mesh(
        new THREE.TorusGeometry(0.55, 0.06, 6, 16),
        new THREE.MeshBasicMaterial({ color: 0xfffdf7, transparent: true, opacity: 0.9 })
      );
      shell.rotation.x = Math.PI / 3;
      g.add(shell);
      g.userData.spin = true;
    } else if (kind === 'sakura_storm' || kind === 'ice_shard') {
      const shardCol = kind === 'sakura_storm' ? 0xf9a8d4 : 0x67e8f9;
      for (let i = 0; i < 6; i += 1) {
        const ang = (i / 6) * Math.PI * 2;
        const sh = new THREE.Mesh(
          new THREE.ConeGeometry(0.14, 0.45, 4),
          new THREE.MeshBasicMaterial({ color: shardCol })
        );
        sh.position.set(Math.cos(ang) * 0.38, Math.sin(ang) * 0.38, (i % 2 - 0.5) * 0.25);
        sh.rotation.z = -facing * (Math.PI / 2);
        g.add(sh);
      }
      g.userData.spin = true;
    } else {
      const core = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.38, 0),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe })
      );
      g.add(core);
      const halo = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.55, 0),
        new THREE.MeshBasicMaterial({ color: col, wireframe: true })
      );
      g.add(halo);
      g.userData.spin = true;
    }

    root.add(g);
    projectiles.push({
      mesh: g,
      targetX,
      facing,
      speed,
      onHit,
    });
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
      if (pr.mesh.userData.spin) {
        pr.mesh.rotation.x += dt * 12;
        pr.mesh.rotation.z += dt * 9;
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
    sparkGeo.dispose();
    iceGeo.dispose();
    petalGeo.dispose();
    smokeGeo.dispose();
    ringGeo.dispose();
    slashOuterGeo.dispose();
    slashGeo.dispose();
    slashCoreGeo.dispose();
    crackGeo.dispose();
  }

  return {
    spawnSlashArc,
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
