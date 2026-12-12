// src/components/arena3d/Stage3DBuilder.js
// Async lazy dispatcher for all 6 High-Craft Cel-Shaded 3D Arena Battlegrounds.
// Each map chunk is dynamically imported on demand so entering Lobby only downloads 1 map instead of all 6.
import * as THREE from 'three';
import { disposeObject3D } from './toonMaterials.js';

const STAGE_LOADERS = {
  pubu: () => import('./maps/mapPubu.js').then((m) => m.buildMapPubu),
  muyecun: () => import('./maps/mapMuyecun.js').then((m) => m.buildMapMuyecun),
  jingyantin: () => import('./maps/mapJingyantin.js').then((m) => m.buildMapJingyantin),
  liuhunjie: () => import('./maps/mapLiuhunjie.js').then((m) => m.buildMapLiuhunjie),
  desert: () => import('./maps/mapDesert.js').then((m) => m.buildMapDesert),
  louding: () => import('./maps/mapLouding.js').then((m) => m.buildMapLouding),
};

const loadedBuilders = new Map();

export async function loadStage3D(stageId = 'pubu') {
  const key = STAGE_LOADERS[stageId] ? stageId : 'pubu';
  let builder = loadedBuilders.get(key);
  if (!builder) {
    builder = await STAGE_LOADERS[key]();
    loadedBuilders.set(key, builder);
  }

  const group = new THREE.Group();
  group.name = `stage3d_${key}`;
  const meta = builder(group);

  return {
    id: key,
    group,
    ...meta,
    dispose() {
      disposeObject3D(group);
    },
  };
}
