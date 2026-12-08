// src/components/arena3d/Fighter3DBuilder.js
// Authentic HD-2D BVN Sprite Fighter inside the 3D Cel-Shaded Arena:
// Streams the existing R2 BVN sprite sheets (sheet_v2.png + frames.json) onto razor-sharp NearestFilter
// 3D sprite planes with real silhouette ground shadows (customDepthMaterial), hit-flash, and 3D VFX accents.
import * as THREE from 'three';
import { loadFighterPack } from '../../services/bvnAssetLoader.js';
import { disposeObject3D } from './toonMaterials.js';

// Per-fighter combat VFX flavor matched 1:1 to CharacterRoster.js
export const FIGHTER_VFX_SPECS = {
  ichigo: { accent: 0xf97316, projectile: 'crescent_slash' },
  ichigo_bankai: { accent: 0xef4444, projectile: 'crescent_slash' },
  rukia: { accent: 0x38bdf8, projectile: 'ice_shard' },
  byakuya: { accent: 0xec4899, projectile: 'sakura_storm' },
  toushirou: { accent: 0x22d3ee, projectile: 'ice_shard' },
  kenpachi: { accent: 0xeab308, projectile: 'crescent_slash' },
  ulquiorra: { accent: 0x10b981, projectile: 'cero_orb' },
  aizen: { accent: 0xa855f7, projectile: 'cero_orb' },
  naruto: { accent: 0xf59e0b, projectile: 'rasengan_orb' },
  naruto_hermit: { accent: 0xe66946, projectile: 'rasengan_orb' },
  sasuke: { accent: 0x3b82f6, projectile: 'chidori_bolt' },
  sasuke_susanoo: { accent: 0x8b5cf6, projectile: 'chidori_bolt' },
  kakashi: { accent: 0x0ea5e9, projectile: 'chidori_bolt' },
  itachi: { accent: 0xdc2626, projectile: 'fireball_orb' },
  gaara: { accent: 0xd97706, projectile: 'sand_wave' },
  madara: { accent: 0xb91c1c, projectile: 'fireball_orb' },
};

const TARGET_HD2D_BASE_HEIGHT = 2.05;

function resolveBvnClip(pack, name) {
  const clips = pack?.meta?.clips;
  if (!clips) return null;
  if (clips[name]?.frames?.length) return clips[name];
  if (name === 'attack1' || name === 'attack2' || name === 'attack3') {
    if (clips.attack?.frames?.length) return clips.attack;
  }
  if (name === 'walk' && clips.dash?.frames?.length) return clips.dash;
  if (name === 'skill' && clips.super?.frames?.length) return clips.super;
  if (name === 'skill' && clips.attack?.frames?.length) return clips.attack;
  if (name === 'ko' && clips.hurt?.frames?.length) return clips.hurt;
  return clips.idle || null;
}

export function createFighter3DController(fighterId = 'ichigo') {
  const spec = FIGHTER_VFX_SPECS[fighterId] || FIGHTER_VFX_SPECS.ichigo;
  const root = new THREE.Group();
  root.name = `fighter_hd2d_${fighterId}`;

  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.62, 20),
    new THREE.MeshBasicMaterial({ color: 0x090c14, transparent: true, opacity: 0.38, depthWrite: false })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.03;
  root.add(shadowDisc);

  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 1.04, 24),
    new THREE.MeshBasicMaterial({
      color: spec.accent,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.06;
  root.add(auraRing);

  const spritePivot = new THREE.Group();
  root.add(spritePivot);

  const spriteMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
  });

  const spriteMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), spriteMat);
  spriteMesh.castShadow = true;
  spriteMesh.receiveShadow = false;
  spriteMesh.visible = false;
  spritePivot.add(spriteMesh);

  const loadingRing = new THREE.Mesh(
    new THREE.RingGeometry(0.38, 0.54, 20),
    new THREE.MeshBasicMaterial({
      color: spec.accent,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    })
  );
  loadingRing.rotation.x = -Math.PI / 2;
  loadingRing.position.y = 0.07;
  root.add(loadingRing);

  let pack = null;
  let texture = null;
  let disposed = false;
  let lastFrameKey = '';
  let pixelScale = 0.042;

  loadFighterPack(fighterId).then((loaded) => {
    if (disposed || !loaded?.sheet || !loaded?.meta?.clips) return;
    pack = loaded;
    const baseH = Math.max(36, Math.min(84, Number(pack.meta.baseHeight) || 48));
    pixelScale = TARGET_HD2D_BASE_HEIGHT / baseH;

    texture = new THREE.Texture(pack.sheet);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.flipY = true;
    texture.needsUpdate = true;

    spriteMat.map = texture;
    spriteMat.needsUpdate = true;
    spriteMesh.customDepthMaterial = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: texture,
      alphaTest: 0.45,
    });
    spriteMesh.visible = true;
    loadingRing.visible = false;
  });

  function applySpriteFrame(clipName, frameIdx, facing) {
    if (!pack || !texture) return;
    const clipObj = resolveBvnClip(pack, clipName);
    const frames = clipObj?.frames || [];
    if (!frames.length) return;
    const idx = Math.max(0, Math.min(frames.length - 1, frameIdx));
    const fr = frames[idx];
    const sheetW = pack.sheet.naturalWidth || pack.meta.width || 1;
    const sheetH = pack.sheet.naturalHeight || pack.meta.height || 1;

    const key = `${clipName}_${idx}_${facing}`;
    if (key === lastFrameKey) return;
    lastFrameKey = key;

    const u0 = fr.x / sheetW;
    const uSpan = fr.w / sheetW;
    const vSpan = fr.h / sheetH;
    const v0 = 1 - (fr.y + fr.h) / sheetH;

    texture.repeat.set(uSpan, vSpan);
    texture.offset.set(u0, v0);

    const worldW = fr.w * pixelScale;
    const worldH = fr.h * pixelScale;
    spriteMesh.scale.set(facing * worldW, worldH, 1);

    const anchorOffsetX = (fr.w / 2 - fr.ax) * pixelScale * facing;
    const anchorOffsetY = (fr.ay - fr.h / 2) * pixelScale;
    spriteMesh.position.set(anchorOffsetX, Math.max(worldH * 0.46, anchorOffsetY), 0);
  }

  return {
    kind: 'hd2d',
    id: fighterId,
    spec,
    root,
    shadowDisc,
    auraRing,
    setHitFlash(active) {
      if (active) spriteMat.color.setRGB(2.4, 2.4, 2.4);
      else spriteMat.color.setHex(0xffffff);
    },
    updatePose(clipName, progress, t, _dt, facing, viewMode) {
      if (!pack) {
        loadingRing.rotation.z = t * 3;
        loadingRing.material.opacity = 0.45 + Math.sin(t * 7) * 0.25;
        return;
      }
      const clipObj = resolveBvnClip(pack, clipName);
      const frames = clipObj?.frames || [];
      const fps = Number(clipObj?.fps) || 10;
      let frameIdx = 0;
      if (frames.length > 0) {
        if (clipName === 'idle' || clipName === 'walk' || clipName === 'dash' || clipName === 'win') {
          frameIdx = Math.floor(t * fps) % frames.length;
        } else if (clipName === 'ko') {
          frameIdx = frames.length - 1;
        } else {
          frameIdx = Math.min(frames.length - 1, Math.floor(progress * frames.length));
        }
      }

      const spriteFacing = viewMode === 'battle' ? facing : 1;
      applySpriteFrame(clipName, frameIdx, spriteFacing);

      spritePivot.rotation.z =
        clipName === 'hurt' ? -facing * 0.14 : clipName === 'ko' ? -facing * 0.85 : 0;
      spritePivot.position.y = clipName === 'ko' ? 0.12 : 0;
      root.rotation.y = 0;
    },
    dispose() {
      disposed = true;
      if (texture) texture.dispose();
      if (spriteMesh.customDepthMaterial) spriteMesh.customDepthMaterial.dispose();
      disposeObject3D(root);
    },
  };
}
