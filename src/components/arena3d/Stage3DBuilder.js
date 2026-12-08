// src/components/arena3d/Stage3DBuilder.js
// Clean modular dispatcher for all 6 High-Craft Cel-Shaded 3D Arena Battlegrounds:
// 1. pubu       — Thung Lũng Tận Cùng (Final Valley)
// 2. muyecun    — Làng Lá Konoha (Konoha Commercial Street)
// 3. jingyantin — Tĩnh Linh Đình (Seireitei)
// 4. liuhunjie  — Lưu Hồn Nhai (Rukongai Town)
// 5. desert     — Sa Mạc Làng Cát (Sunagakure Desert)
// 6. louding    — Nóc Nhà Đêm Trăng (Moonlit Castle Rooftop)
import * as THREE from 'three';
import { disposeObject3D } from './toonMaterials.js';
import { buildMapPubu } from './maps/mapPubu.js';
import { buildMapMuyecun } from './maps/mapMuyecun.js';
import { buildMapJingyantin } from './maps/mapJingyantin.js';
import { buildMapLiuhunjie } from './maps/mapLiuhunjie.js';
import { buildMapDesert } from './maps/mapDesert.js';
import { buildMapLouding } from './maps/mapLouding.js';

const STAGE_BUILDERS = {
  pubu: buildMapPubu,
  muyecun: buildMapMuyecun,
  jingyantin: buildMapJingyantin,
  liuhunjie: buildMapLiuhunjie,
  desert: buildMapDesert,
  louding: buildMapLouding,
};

export function buildStage3D(stageId = 'pubu') {
  const group = new THREE.Group();
  group.name = `stage3d_${stageId}`;
  const builder = STAGE_BUILDERS[stageId] || buildMapPubu;
  const meta = builder(group);

  return {
    id: stageId,
    group,
    ...meta,
    dispose() {
      disposeObject3D(group);
    },
  };
}
