// src/components/arena3d/Stage3DBuilder.js
// Async lazy dispatcher + 2-slot LRU geometry cache for all 6 High-Craft Cel-Shaded 3D Arena Battlegrounds.
// - preloadStage3D(stageId) downloads the map JS chunk early (e.g., during Map Roulette / Lobby idle)
// - Built Three.js Groups are kept in a bounded 2-slot LRU cache so re-entering a recent map takes < 2ms!
import * as THREE from 'three';
import { disposeObject3D } from './toonMaterials.js';
import { getActiveGraphicsTier } from './art/deviceProfile.js';

const STAGE_LOADERS = {
  pubu: () => import('./maps/mapPubu.js').then((m) => m.buildMapPubu),
  muyecun: () => import('./maps/mapMuyecun.js').then((m) => m.buildMapMuyecun),
  jingyantin: () => import('./maps/mapJingyantin.js').then((m) => m.buildMapJingyantin),
  liuhunjie: () => import('./maps/mapLiuhunjie.js').then((m) => m.buildMapLiuhunjie),
  desert: () => import('./maps/mapDesert.js').then((m) => m.buildMapDesert),
  louding: () => import('./maps/mapLouding.js').then((m) => m.buildMapLouding),
};

const loadedBuilders = new Map();
const builtStageLru = new Map(); // cacheKey -> { id, tier, group, meta, inUse }
const MAX_CACHED_STAGES = 2;

export function preloadStage3D(stageId = 'pubu') {
  const key = STAGE_LOADERS[stageId] ? stageId : 'pubu';
  if (loadedBuilders.has(key)) return Promise.resolve(loadedBuilders.get(key));
  return STAGE_LOADERS[key]()
    .then((builder) => {
      loadedBuilders.set(key, builder);
      return builder;
    })
    .catch(() => null);
}

function evictOverflowStages(protectedKey = '') {
  while (builtStageLru.size > MAX_CACHED_STAGES) {
    let evicted = false;
    for (const [k, entry] of builtStageLru.entries()) {
      if (k !== protectedKey && !entry.inUse) {
        disposeObject3D(entry.group);
        builtStageLru.delete(k);
        evicted = true;
        break;
      }
    }
    if (!evicted) break;
  }
}

export function clearStage3DCache() {
  for (const [, entry] of builtStageLru.entries()) {
    if (!entry.inUse) {
      disposeObject3D(entry.group);
    }
  }
  builtStageLru.clear();
}

export async function loadStage3D(stageId = 'pubu', { allowCache = true } = {}) {
  const key = STAGE_LOADERS[stageId] ? stageId : 'pubu';
  const tier = getActiveGraphicsTier();
  const cacheKey = `${key}|${tier}`;

  if (allowCache && builtStageLru.has(cacheKey)) {
    const cached = builtStageLru.get(cacheKey);
    if (!cached.inUse) {
      // Refresh LRU order
      builtStageLru.delete(cacheKey);
      builtStageLru.set(cacheKey, cached);
      cached.inUse = true;
      return {
        id: key,
        group: cached.group,
        ...cached.meta,
        release() {
          cached.inUse = false;
          evictOverflowStages(cacheKey);
        },
        dispose() {
          // On unmount/context reset, release back to LRU unless hard-disposed
          cached.inUse = false;
          evictOverflowStages(cacheKey);
        },
        hardDispose() {
          cached.inUse = false;
          builtStageLru.delete(cacheKey);
          disposeObject3D(cached.group);
        },
      };
    }
  }

  let builder = loadedBuilders.get(key);
  if (!builder) {
    builder = await STAGE_LOADERS[key]();
    loadedBuilders.set(key, builder);
  }

  const group = new THREE.Group();
  group.name = `stage3d_${key}`;
  const meta = builder(group);

  if (allowCache) {
    const entry = { id: key, tier, group, meta, inUse: true };
    builtStageLru.set(cacheKey, entry);
    evictOverflowStages(cacheKey);
    return {
      id: key,
      group,
      ...meta,
      release() {
        entry.inUse = false;
        evictOverflowStages(cacheKey);
      },
      dispose() {
        entry.inUse = false;
        evictOverflowStages(cacheKey);
      },
      hardDispose() {
        entry.inUse = false;
        builtStageLru.delete(cacheKey);
        disposeObject3D(group);
      },
    };
  }

  return {
    id: key,
    group,
    ...meta,
    release() {
      disposeObject3D(group);
    },
    dispose() {
      disposeObject3D(group);
    },
    hardDispose() {
      disposeObject3D(group);
    },
  };
}
