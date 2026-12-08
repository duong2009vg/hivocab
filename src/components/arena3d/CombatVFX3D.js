// src/components/arena3d/CombatVFX3D.js
// Manages cel-shaded 3D combat VFX: slash arcs, character projectiles, impact shockwaves, dust clouds, sparks & dash ghosts.
import * as THREE from 'three';
import { createToonMaterial, disposeObject3D } from './toonMaterials.js';

export function createCombatVFX3D(scene) {
  const root = new THREE.Group();
  root.name = 'combat_vfx_3d';
  scene.add(root);

  const items = [];
  const projectiles = [];

  // Shared lightweight primitives (never disposed individually)
  const sparkGeo = new THREE.OctahedronGeometry(0.11, 0);
  sparkGeo.userData.shared = true;
  const smokeGeo = new THREE.DodecahedronGeometry(0.28, 1);
  smokeGeo.userData.shared = true;
  const ringGeo = new THREE.RingGeometry(0.32, 0.56, 20);
  ringGeo.userData.shared = true;
  const slashGeo = new THREE.TorusGeometry(0.95, 0.11, 6, 18, Math.PI * 0.85);
  slashGeo.userData.shared = true;

  function spawnSlashArc(x, y, z, facing, color, isSuper = false) {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color || '#F59E0B'),
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(slashGeo, mat);
    mesh.position.set(x + facing * 0.55, y, z + 0.12);
    mesh.rotation.set((Math.random() - 0.5) * 0.6, facing > 0 ? 0.15 : Math.PI - 0.15, (Math.random() - 0.5) * 1.1);
    const baseScale = isSuper ? 1.5 : 1.05;
    mesh.scale.setScalar(baseScale * 0.65);
    root.add(mesh);

    items.push({
      mesh,
      age: 0,
      maxAge: isSuper ? 0.28 : 0.2,
      update(dt, p) {
        mesh.scale.setScalar(baseScale * (0.65 + p * 0.7));
        mesh.rotation.z += facing * dt * 6.5;
        mat.opacity = Math.max(0, 1 - p * p);
      },
    });
  }

  function spawnDashGhost(x, y, z, color) {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color || '#38BDF8'),
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.72, 4, 8), mat);
    mesh.position.set(x, y + 0.82, z);
    root.add(mesh);

    items.push({
      mesh,
      age: 0,
      maxAge: 0.26,
      update(_dt, p) {
        mat.opacity = 0.52 * (1 - p);
        mesh.scale.set(1 - p * 0.25, 1 + p * 0.12, 1 - p * 0.25);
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
    const ringTargetScale = isSuper ? 3.2 : 1.9;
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
        core.scale.setScalar((isSuper ? 1.8 : 1.15) * (1 - p * 0.4));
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
      // Getsuga Tenshou curved crescent blade wave!
      const wave = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.14, 6, 16, Math.PI * 1.05),
        new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })
      );
      wave.rotation.z = facing > 0 ? -Math.PI * 0.52 : Math.PI * 0.48;
      g.add(wave);
      const core = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.06, 6, 16, Math.PI * 1.0),
        new THREE.MeshBasicMaterial({ color: 0xfffdf7 })
      );
      core.rotation.z = wave.rotation.z;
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
      // Chidori / lightning bolt cluster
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
    smokeGeo.dispose();
    ringGeo.dispose();
    slashGeo.dispose();
  }

  return {
    spawnSlashArc,
    spawnDashGhost,
    spawnImpactBurst,
    spawnProjectile,
    update,
    clear,
    dispose,
  };
}
