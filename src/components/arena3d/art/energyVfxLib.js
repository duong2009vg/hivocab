// src/components/arena3d/art/energyVfxLib.js
// Organic Anime Energy VFX Library (0 external assets, 60fps mobile-safe):
// - Procedural GLSL scrolling noise-eroded Energy Ribbon & Rising Aura Curtain shaders
// - Tapered Crescent Slash & camera-facing 3D Jagged Lightning Ribbon geometries
// - Cached high-res CanvasTexture sprites (soft glow, starburst flare, chakra vortex, flame wisp, sakura petal, ice crystal)
import * as THREE from 'three';

const textureCache = {};

function makeCanvasTexture(key, size, drawFn) {
  if (textureCache[key]) return textureCache[key];
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  drawFn(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  textureCache[key] = tex;
  return tex;
}

// 1. Soft incandescent glow mote / radial orb
export function getGlowDiscTexture() {
  return makeCanvasTexture('glow_disc', 128, (ctx, s) => {
    const c = s / 2;
    const g = ctx.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    g.addColorStop(0.22, 'rgba(255, 252, 240, 0.92)');
    g.addColorStop(0.5, 'rgba(255, 255, 255, 0.36)');
    g.addColorStop(0.8, 'rgba(255, 255, 255, 0.08)');
    g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
}

// 2. Crisp 4-point anime starburst flare + soft halo
export function getStarburstTexture() {
  return makeCanvasTexture('starburst_flare', 256, (ctx, s) => {
    const c = s / 2;
    const halo = ctx.createRadialGradient(c, c, 2, c, c, c * 0.85);
    halo.addColorStop(0, 'rgba(255, 255, 255, 1)');
    halo.addColorStop(0.2, 'rgba(255, 250, 232, 0.82)');
    halo.addColorStop(0.55, 'rgba(255, 255, 255, 0.16)');
    halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, s, s);

    // 4 razor-sharp anime flare spikes + 4 diagonal secondary spikes
    const spikes = [
      { ang: 0, len: c * 0.96, w: 12, alpha: 0.98 },
      { ang: Math.PI / 2, len: c * 0.96, w: 12, alpha: 0.98 },
      { ang: Math.PI, len: c * 0.96, w: 12, alpha: 0.98 },
      { ang: (Math.PI * 3) / 2, len: c * 0.96, w: 12, alpha: 0.98 },
      { ang: Math.PI / 4, len: c * 0.54, w: 6, alpha: 0.65 },
      { ang: (Math.PI * 3) / 4, len: c * 0.54, w: 6, alpha: 0.65 },
      { ang: (Math.PI * 5) / 4, len: c * 0.54, w: 6, alpha: 0.65 },
      { ang: (Math.PI * 7) / 4, len: c * 0.54, w: 6, alpha: 0.65 },
    ];
    for (const sp of spikes) {
      ctx.save();
      ctx.translate(c, c);
      ctx.rotate(sp.ang);
      const grad = ctx.createLinearGradient(0, 0, sp.len, 0);
      grad.addColorStop(0, `rgba(255,255,255,${sp.alpha})`);
      grad.addColorStop(0.45, `rgba(255,255,255,${sp.alpha * 0.55})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -sp.w);
      ctx.lineTo(sp.len, 0);
      ctx.lineTo(0, sp.w);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  });
}

// 3. Swirling brushed chakra / reiatsu energy vortex ring
export function getVortexRingTexture() {
  return makeCanvasTexture('vortex_ring', 256, (ctx, s) => {
    const c = s / 2;
    // Soft luminous ring base
    const base = ctx.createRadialGradient(c, c, c * 0.28, c, c, c * 0.96);
    base.addColorStop(0.0, 'rgba(255,255,255,0)');
    base.addColorStop(0.32, 'rgba(255,255,255,0.22)');
    base.addColorStop(0.56, 'rgba(255,255,255,0.72)');
    base.addColorStop(0.76, 'rgba(255,255,255,0.26)');
    base.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);

    // Sweeping spiral brush streaks
    ctx.lineCap = 'round';
    for (let arm = 0; arm < 7; arm += 1) {
      const startAng = (arm / 7) * Math.PI * 2;
      const steps = 28;
      for (let i = 0; i < steps; i += 1) {
        const t0 = i / steps;
        const t1 = (i + 1) / steps;
        const r0 = c * (0.34 + t0 * 0.56);
        const r1 = c * (0.34 + t1 * 0.56);
        const a0 = startAng + t0 * 1.95;
        const a1 = startAng + t1 * 1.95;
        const fade = Math.sin(t0 * Math.PI);
        ctx.strokeStyle = `rgba(255, 255, 255, ${(fade * 0.85).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.2, fade * 9.5);
        ctx.beginPath();
        ctx.moveTo(c + Math.cos(a0) * r0, c + Math.sin(a0) * r0);
        ctx.lineTo(c + Math.cos(a1) * r1, c + Math.sin(a1) * r1);
        ctx.stroke();
      }
    }
  });
}

// 4. Organic flickering flame / energy wisp tongue (replaces ConeGeometry)
export function getFlameWispTexture() {
  return makeCanvasTexture('flame_wisp', 128, (ctx, s) => {
    const cx = s * 0.5;
    // Soft outer glow tongue
    ctx.save();
    const grad = ctx.createRadialGradient(cx, s * 0.68, 4, cx, s * 0.52, s * 0.46);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.35, 'rgba(255, 250, 235, 0.85)');
    grad.addColorStop(0.7, 'rgba(255, 255, 255, 0.25)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, s * 0.05);
    ctx.bezierCurveTo(cx + s * 0.14, s * 0.26, cx + s * 0.36, s * 0.56, cx + s * 0.2, s * 0.84);
    ctx.quadraticCurveTo(cx, s * 0.96, cx - s * 0.22, s * 0.82);
    ctx.bezierCurveTo(cx - s * 0.36, s * 0.58, cx - s * 0.12, s * 0.3, cx, s * 0.05);
    ctx.closePath();
    ctx.fill();

    // Bright inner flame spine
    const inner = ctx.createLinearGradient(cx, s * 0.18, cx, s * 0.86);
    inner.addColorStop(0, 'rgba(255,255,255,0)');
    inner.addColorStop(0.4, 'rgba(255,255,255,0.95)');
    inner.addColorStop(0.82, 'rgba(255,255,255,0.75)');
    inner.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = inner;
    ctx.beginPath();
    ctx.moveTo(cx + 2, s * 0.18);
    ctx.quadraticCurveTo(cx + s * 0.13, s * 0.58, cx, s * 0.86);
    ctx.quadraticCurveTo(cx - s * 0.13, s * 0.58, cx + 2, s * 0.18);
    ctx.fill();
    ctx.restore();
  });
}

// 5. Authentic notched cherry blossom petal (Byakuya Senbonzakura)
export function getSakuraPetalTexture() {
  return makeCanvasTexture('sakura_petal', 128, (ctx, s) => {
    const cx = s * 0.5;
    const grad = ctx.createLinearGradient(cx, s * 0.12, cx, s * 0.9);
    grad.addColorStop(0, '#FFF5F8');
    grad.addColorStop(0.45, '#FBCFE8');
    grad.addColorStop(1, '#EC4899');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, s * 0.88);
    ctx.bezierCurveTo(s * 0.14, s * 0.66, s * 0.16, s * 0.2, cx - s * 0.08, s * 0.14);
    ctx.lineTo(cx, s * 0.25); // signature sakura notch
    ctx.lineTo(cx + s * 0.08, s * 0.14);
    ctx.bezierCurveTo(s * 0.84, s * 0.2, s * 0.86, s * 0.66, cx, s * 0.88);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(157, 23, 77, 0.35)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  });
}

// 6. Sharp faceted translucent ice crystal (Rukia / Toushirou)
export function getIceCrystalTexture() {
  return makeCanvasTexture('ice_crystal', 128, (ctx, s) => {
    const cx = s * 0.5;
    const grad = ctx.createLinearGradient(cx, s * 0.04, cx, s * 0.96);
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.35, '#A5F3FC');
    grad.addColorStop(0.75, '#22D3EE');
    grad.addColorStop(1, '#0284C7');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, s * 0.04);
    ctx.lineTo(cx + s * 0.24, s * 0.34);
    ctx.lineTo(cx + s * 0.14, s * 0.94);
    ctx.lineTo(cx, s * 0.82);
    ctx.lineTo(cx - s * 0.14, s * 0.94);
    ctx.lineTo(cx - s * 0.24, s * 0.34);
    ctx.closePath();
    ctx.fill();

    // Bright specular ridge down center
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.beginPath();
    ctx.moveTo(cx, s * 0.06);
    ctx.lineTo(cx + s * 0.09, s * 0.34);
    ctx.lineTo(cx, s * 0.78);
    ctx.lineTo(cx - s * 0.04, s * 0.34);
    ctx.closePath();
    ctx.fill();
  });
}

// ---------- GLSL PROCEDURAL ENERGY SHADERS ----------

const ENERGY_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ENERGY_RIBBON_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uSpeed;
  uniform float uNoiseScale;
  uniform vec3 uColor;
  uniform vec3 uCoreColor;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.55;
    for (int i = 0; i < 3; i++) {
      v += a * vnoise(p);
      p = p * 2.08 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    // Distance from ribbon centerline (vUv.y = 0.5 is spine)
    float distCenter = abs(vUv.y - 0.5) * 2.0;
    // Soft longitudinal fade at both tips
    float tipFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.84, vUv.x);

    // Scrolling streaky plasma noise
    vec2 nUv = vec2(vUv.x * uNoiseScale - uTime * uSpeed, vUv.y * (uNoiseScale * 0.65));
    float n = fbm(nUv);
    float streak = fbm(vec2(vUv.x * (uNoiseScale * 1.9) - uTime * (uSpeed * 1.55), vUv.y * 2.2));

    // Organic edge erosion: breaks up straight mesh borders into flickering energy wisps
    float widthMask = 1.0 - smoothstep(0.18, 0.96, distCenter + (n - 0.5) * 0.55);
    float coreMask = pow(max(0.0, 1.0 - distCenter * 1.35 + (streak - 0.5) * 0.28), 2.1);

    float alpha = clamp((widthMask * 0.85 + coreMask * 0.65) * tipFade * uOpacity, 0.0, 1.0);
    if (alpha < 0.015) discard;

    vec3 col = mix(uColor, uCoreColor, clamp(coreMask * 1.15 + streak * 0.25, 0.0, 1.0));
    gl_FragColor = vec4(col, alpha);
  }
`;

export function createEnergyRibbonMaterial(
  color = '#38BDF8',
  {
    coreColor = '#FFFDF7',
    opacity = 0.96,
    speed = 5.5,
    noiseScale = 4.2,
    additive = true,
  } = {}
) {
  return new THREE.ShaderMaterial({
    vertexShader: ENERGY_VERTEX_SHADER,
    fragmentShader: ENERGY_RIBBON_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: Math.random() * 10 },
      uOpacity: { value: opacity },
      uSpeed: { value: speed },
      uNoiseScale: { value: noiseScale },
      uColor: { value: new THREE.Color(color) },
      uCoreColor: { value: new THREE.Color(coreColor) },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}

// Rising vertical Chakra / Reiatsu Flame Curtain Shader for 100% Mana Charged Aura
const AURA_CURTAIN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uColor;
  uniform vec3 uCoreColor;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.5);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.55;
    for (int i = 0; i < 3; i++) {
      v += a * vnoise(p);
      p = p * 2.05 + vec2(11.3, 27.9);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    // Seamless horizontal wrap around cylinder using sin/cos of vUv.x * 2*PI
    float ang = vUv.x * 6.2831853;
    vec2 wrapCoord = vec2(cos(ang) * 1.4 + sin(ang) * 1.4, vUv.y * 3.6 - uTime * 3.4);
    float flame = fbm(wrapCoord);
    float detail = fbm(vec2(cos(ang * 2.0) * 1.8, vUv.y * 6.2 - uTime * 5.2));

    // Flickering rising tongues: strong near feet (y=0.1..0.45), naturally dissolving into wisps near top (y=1)
    float baseFade = smoothstep(0.0, 0.14, vUv.y);
    float topErode = 1.0 - smoothstep(0.15, 0.96, vUv.y + (0.52 - flame) * 0.72);
    float tongues = smoothstep(0.32, 0.76, flame * 0.72 + detail * 0.38);

    float alpha = clamp(baseFade * topErode * tongues * uOpacity, 0.0, 1.0);
    if (alpha < 0.02) discard;

    float hot = clamp((1.0 - vUv.y) * 0.75 + detail * 0.4, 0.0, 1.0);
    vec3 col = mix(uColor, uCoreColor, hot * 0.65);
    gl_FragColor = vec4(col, alpha);
  }
`;

export function createAuraCurtainMaterial(color = '#F59E0B', { opacity = 0.78 } = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: ENERGY_VERTEX_SHADER,
    fragmentShader: AURA_CURTAIN_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uColor: { value: new THREE.Color(color) },
      uCoreColor: { value: new THREE.Color('#FFFDF7') },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

// ---------- CUSTOM ORGANIC GEOMETRIES ----------

// Tapered Crescent Slash Blade Geometry (razor-sharp tips at both ends, full curved belly in middle)
export function createTaperedCrescentGeo(radius = 0.95, maxWidth = 0.42, arcAngle = Math.PI * 0.95, segs = 24) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segs; i += 1) {
    const u = i / segs;
    const angle = (u - 0.5) * arcAngle;
    // Asymmetric blade profile: sharper leading/trailing horns
    const taper = Math.pow(Math.sin(u * Math.PI), 0.72);
    const halfW = maxWidth * 0.5 * taper;

    const rInner = Math.max(0.05, radius - halfW * 1.15);
    const rOuter = radius + halfW * 0.85;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);

    positions.push(ca * rInner, sa * rInner, 0);
    uvs.push(u, 0);
    positions.push(ca * rOuter, sa * rOuter, 0);
    uvs.push(u, 1);

    if (i < segs) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Generate jagged 3D polyline points for authentic crackling lightning bolts
export function generateJaggedLightningPoints(start, end, { segments = 9, jitter = 0.42 } = {}) {
  const pts = [];
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const p = new THREE.Vector3().lerpVectors(start, end, t);
    if (i > 0 && i < segments) {
      const env = Math.sin(t * Math.PI);
      p.y += (Math.random() - 0.5) * 2 * jitter * env;
      p.z += (Math.random() - 0.5) * jitter * 0.65 * env;
      p.x += (Math.random() - 0.5) * jitter * 0.35 * env;
    }
    pts.push(p);
  }
  return pts;
}

// Camera-facing 3D Lightning Ribbon Mesh (thick luminous electric bolt — never clamped to 1px!)
export function createLightningRibbonGeo(points, maxHalfWidth = 0.14) {
  const n = points.length;
  const positions = [];
  const uvs = [];
  const indices = [];
  const dir = new THREE.Vector3();
  const perp = new THREE.Vector3();
  const camAxis = new THREE.Vector3(0, 0, 1);

  for (let i = 0; i < n; i += 1) {
    const u = i / Math.max(1, n - 1);
    const p = points[i];
    if (i < n - 1) {
      dir.subVectors(points[i + 1], p);
    } else if (i > 0) {
      dir.subVectors(p, points[i - 1]);
    }
    if (dir.lengthSq() < 1e-6) dir.set(1, 0, 0);
    dir.normalize();
    perp.crossVectors(dir, camAxis).normalize();
    if (perp.lengthSq() < 1e-6) perp.set(0, 1, 0);

    // Slight organic width flicker + smooth taper at tips
    const taper = Math.pow(Math.sin(Math.min(1, Math.max(0.04, u)) * Math.PI), 0.55);
    const hw = maxHalfWidth * (0.55 + taper * 0.65);

    positions.push(p.x - perp.x * hw, p.y - perp.y * hw, p.z - perp.z * hw);
    uvs.push(u, 0);
    positions.push(p.x + perp.x * hw, p.y + perp.y * hw, p.z + perp.z * hw);
    uvs.push(u, 1);

    if (i < n - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

// Crossed Energy Beam Geometry along +X (length = 1.0, scaled dynamically along X)
export function createCrossedBeamGeo(height = 0.62) {
  const h = height * 0.5;
  // Two crossed quads (XY plane + XZ plane) anchored at x = 0..1
  const positions = [
    // Vertical quad (XY)
    0, -h, 0, 1, -h, 0, 1, h, 0, 0, h, 0,
    // Horizontal quad (XZ)
    0, 0, -h, 1, 0, -h, 1, 0, h, 0, 0, h,
  ];
  const uvs = [
    0, 0, 1, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1, 0, 1,
  ];
  const indices = [
    0, 1, 2, 0, 2, 3,
    4, 5, 6, 4, 6, 7,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}
