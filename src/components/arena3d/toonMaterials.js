// src/components/arena3d/toonMaterials.js
// Shared cel-shaded (MeshToonMaterial) & inverted-hull dark outline factory + GPU disposal + WebGL check.
import * as THREE from 'three';

let cachedGradient3 = null;
let cachedGradient4 = null;
const outlineMaterialCache = new Map();

export function isWebGLAvailable() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false });
    return Boolean(gl);
  } catch {
    return false;
  }
}

export function getToonGradientMap(steps = 3) {
  if (steps === 4) {
    if (!cachedGradient4) {
      const data = new Uint8Array([92, 92, 92, 255, 165, 165, 165, 255, 224, 224, 224, 255, 255, 255, 255, 255]);
      const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
      tex.minFilter = THREE.NearestFilter;
      tex.magFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
      cachedGradient4 = tex;
    }
    return cachedGradient4;
  }
  if (!cachedGradient3) {
    const data = new Uint8Array([118, 118, 118, 255, 205, 205, 205, 255, 255, 255, 255, 255]);
    const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    cachedGradient3 = tex;
  }
  return cachedGradient3;
}

export function createToonMaterial(color, opts = {}) {
  const {
    emissive = 0x000000,
    emissiveIntensity = 0,
    transparent = false,
    opacity = 1,
    side = THREE.FrontSide,
    map = null,
    steps = 3,
    depthWrite = !transparent,
  } = opts;

  return new THREE.MeshToonMaterial({
    color: new THREE.Color(color),
    gradientMap: getToonGradientMap(steps),
    emissive: new THREE.Color(emissive),
    emissiveIntensity,
    transparent,
    opacity,
    side,
    map,
    depthWrite,
  });
}

export function getOutlineMaterial(thickness = 0.032, colorHex = 0x16181f) {
  const key = `${thickness.toFixed(4)}_${colorHex}`;
  const existing = outlineMaterialCache.get(key);
  if (existing) return existing;

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uThickness: { value: thickness },
    },
    vertexShader: /* glsl */ `
      uniform float uThickness;
      void main() {
        vec3 extruded = position + normalize(normal) * uThickness;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(extruded, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: true,
  });
  mat.userData.shared = true;
  outlineMaterialCache.set(key, mat);
  return mat;
}

export function addOutlinedMesh(parent, geometry, color, opts = {}) {
  const {
    position = [0, 0, 0],
    rotation = [0, 0, 0],
    scale = [1, 1, 1],
    outline = 0.028,
    outlineColor = 0x151820,
    castShadow = true,
    receiveShadow = true,
    name = '',
    emissive = 0x000000,
    emissiveIntensity = 0,
    transparent = false,
    opacity = 1,
    side = THREE.FrontSide,
    map = null,
    steps = 3,
    unlit = false,
  } = opts;

  const mat = unlit
    ? new THREE.MeshBasicMaterial({
        color: new THREE.Color(color),
        transparent,
        opacity,
        side,
        map,
        depthWrite: !transparent,
      })
    : createToonMaterial(color, {
        emissive,
        emissiveIntensity,
        transparent,
        opacity,
        side,
        map,
        steps,
      });

  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(position[0], position[1], position[2]);
  mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.castShadow = castShadow && !transparent;
  mesh.receiveShadow = receiveShadow;
  if (name) mesh.name = name;

  if (outline > 0 && !transparent) {
    const outMesh = new THREE.Mesh(geometry, getOutlineMaterial(outline, outlineColor));
    outMesh.name = name ? `${name}_outline` : 'outline';
    outMesh.castShadow = false;
    outMesh.receiveShadow = false;
    outMesh.userData.isOutline = true;
    mesh.add(outMesh);
  }

  if (parent) parent.add(mesh);
  return mesh;
}

export function disposeObject3D(root) {
  if (!root) return;
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();

  root.traverse((obj) => {
    if (obj.geometry && !obj.geometry.userData?.shared) {
      geometries.add(obj.geometry);
    }
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const m of mats) {
      if (!m || m.userData?.shared) continue;
      materials.add(m);
      if (
        m.map &&
        m.map !== cachedGradient3 &&
        m.map !== cachedGradient4 &&
        !m.map.userData?.shared
      ) {
        textures.add(m.map);
      }
    }
  });

  for (const t of textures) t.dispose();
  for (const m of materials) m.dispose();
  for (const g of geometries) g.dispose();
}
