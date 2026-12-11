// Perspective battlefield. The sim stays in the old 400-wide board; this view only draws it.
import * as THREE from './vendor/three.module.js';
import { createCast } from './cast.js?v3';
import { createSet, makeGun } from './set.js?v1';

// Tuned so a portrait phone shows the street in the top half, the sandbag wall
// on the midline, and the full 5×3 grid above the deploy button.
const XSCALE = 0.0165;
const ZSCALE = 16 / 520;
const NEG = 0.52;
const MAX_Z = 72;
const SLOT_N = 15;

const QUAL = {
  low:    { dpr: 1,    bloom: false, bloomScale: 0.25, shadows: false, shadow: 0,    normal: false, dust: 12, muzzle: 0, boom: 0 },
  medium: { dpr: 1.05, bloom: true,  bloomScale: 0.33, shadows: true,  shadow: 512,  normal: true,  dust: 24, muzzle: 2, boom: 1 },
  high:   { dpr: 1.2,  bloom: true,  bloomScale: 0.4,  shadows: true,  shadow: 1024, normal: true,  dust: 40, muzzle: 3, boom: 2 },
};

const BIOMES = [
  { id: 'ruins', ground: '#6d5e4e', path: '#51483e', grass: '#6a7a3c', leaf: '#3d6240', fog: '#2a221c', skyTop: '#24324e', skyHor: '#ff8a3c', sun: '#ffc48a', hemi: '#ffb48a', hemiG: '#3a2c24', gain: [1.08, 0.98, 0.9], density: 0.02 },
  { id: 'marsh', ground: '#2a3428', path: '#1c261c', grass: '#3e7a3a', leaf: '#1d4a28', fog: '#14201a', skyTop: '#0c1814', skyHor: '#6d8a48', sun: '#d5e2a4', hemi: '#7aa088', hemiG: '#1a2818', gain: [0.96, 1.04, 0.98], density: 0.026 },
  { id: 'snow',  ground: '#c5ced6', path: '#aeb8c2', grass: '#e4ecee', leaf: '#3d5a4a', fog: '#d0d8e0', skyTop: '#24344e', skyHor: '#e2b8b4', sun: '#ffe4d0', hemi: '#d5e2f0', hemiG: '#8a96a4', gain: [0.94, 0.98, 1.08], density: 0.022 },
  { id: 'ash',   ground: '#3a2a24', path: '#241816', grass: '#5a4030', leaf: '#3a241c', fog: '#1a100e', skyTop: '#140806', skyHor: '#a33a1c', sun: '#ff7840', hemi: '#c07858', hemiG: '#2a1410', gain: [1.12, 0.94, 0.82], density: 0.024 },
  { id: 'city',  ground: '#32363e', path: '#262a30', grass: '#3a4a38', leaf: '#243028', fog: '#10141c', skyTop: '#070a14', skyHor: '#2a3e68', sun: '#9ec0ff', hemi: '#7080aa', hemiG: '#1a1c22', gain: [0.96, 1.0, 1.08], density: 0.02 },
];

const ZVIS = {
  walker:   { h: 1.62, shoulder: 0.46, col: '#6d8f48', step: 7.5 },
  runner:   { h: 1.5,  shoulder: 0.34, col: '#c4493a', step: 11 },
  brute:    { h: 2.45, shoulder: 0.95, col: '#3e4460', step: 4.6, hunch: 1 },
  spitter:  { h: 1.55, shoulder: 0.42, col: '#2f8f72', step: 6.5, sac: 1 },
  boss:     { h: 3.7,  shoulder: 1.2,  col: '#6a3478', step: 4.2, horns: 1 },
  crawler:  { h: 1.05, shoulder: 0.52, col: '#5c6b3a', step: 9, crawl: 1 },
  bloater:  { h: 1.85, shoulder: 0.9,  col: '#8a8a32', step: 5.5, sac: 1.4 },
  leaper:   { h: 1.75, shoulder: 0.36, col: '#a33b32', step: 8.2 },
  shield:   { h: 1.82, shoulder: 0.6,  col: '#6e5a48', step: 5.8, shield: 1 },
  screamer: { h: 1.98, shoulder: 0.32, col: '#b04a78', step: 6.8, scream: 1 },
};

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = t => t * t * (3 - 2 * t);

export function worldOf(x, y, wallY) {
  let z = (wallY - y) * ZSCALE;
  if (z < 0) z *= NEG;
  return { x: (x - 200) * XSCALE, z, zScale: ZSCALE };
}
export function logicalOf(wx, wz, wallY) {
  let z = wz;
  if (z < 0) z /= NEG;
  return { x: wx / XSCALE + 200, y: wallY - z / ZSCALE };
}

function detectTier() {
  const q = new URLSearchParams(location.search).get('q');
  if (q === 'low' || q === 'medium' || q === 'high') return q;
  const mem = navigator.deviceMemory || 8;
  const cores = navigator.hardwareConcurrency || 8;
  let phone = false;
  try { phone = matchMedia('(pointer: coarse)').matches; } catch (e) {}
  if (mem <= 2 || cores <= 2) return 'low';
  if (phone) return 'medium';
  return 'high';
}

function std(color, rough, metal) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  return m;
}

function mergeGeos(geos) {
  let vcount = 0, icount = 0;
  for (const g of geos) {
    vcount += g.attributes.position.count;
    icount += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(vcount * 3);
  const norm = new Float32Array(vcount * 3);
  const limb = new Float32Array(vcount);
  const idx = new Uint32Array(icount);
  let v = 0, iOff = 0;
  for (const g of geos) {
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    const l = g.attributes.limb.array;
    pos.set(p, v * 3);
    norm.set(n, v * 3);
    limb.set(l, v);
    const base = v;
    const cnt = g.attributes.position.count;
    if (g.index) {
      const ix = g.index.array;
      for (let k = 0; k < ix.length; k++) idx[iOff++] = ix[k] + base;
    } else {
      for (let k = 0; k < cnt; k++) idx[iOff++] = base + k;
    }
    v += cnt;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  geo.setAttribute('limb', new THREE.BufferAttribute(limb, 1));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  return geo;
}

function tagged(geo, limb, x, y, z, sx, sy, sz) {
  const g = geo.clone();
  if (sx) g.scale(sx, sy, sz);
  g.translate(x, y, z);
  const a = new Float32Array(g.attributes.position.count);
  a.fill(limb);
  g.setAttribute('limb', new THREE.BufferAttribute(a, 1));
  return g;
}

const ZOMBIE_VS = `
attribute float limb;
attribute float iPhase;
attribute float iDead;
uniform float uTime;
uniform float uStep;
uniform float uCrawl;
uniform float uScream;
uniform float uSac;
vec3 spinX(vec3 p, vec3 piv, float a) {
  vec3 q = p - piv;
  float s = sin(a), c = cos(a);
  return vec3(q.x, c * q.y - s * q.z, s * q.y + c * q.z) + piv;
}
`;

function zombieMaterial(vis) {
  const mat = std(vis.col, 0.72, 0.04);
  mat.emissive = new THREE.Color(vis.col);
  mat.emissiveIntensity = 0.28;
  mat.userData.shader = null;
  mat.onBeforeCompile = shader => {
    shader.uniforms.uTime = { value: 0 };
    shader.uniforms.uStep = { value: vis.step };
    shader.uniforms.uCrawl = { value: vis.crawl ? 1 : 0 };
    shader.uniforms.uScream = { value: vis.scream ? 1 : 0 };
    shader.uniforms.uSac = { value: vis.sac ? 1 : 0 };
    shader.vertexShader = ZOMBIE_VS + shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vLimb;');
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vLimb = limb;
      float live = 1.0 - iDead;
      float ph = uTime * uStep + iPhase;
      float sw = sin(ph) * live;
      float bob = abs(sin(ph)) * 0.05 * live;
      if (limb < 1.5) transformed.y += bob;
      if (limb > 0.5 && limb < 1.5) {
        transformed = spinX(transformed, vec3(0.0, 1.26, 0.0), -bob * 1.6 + uScream * sin(uTime * 9.0) * 0.18);
      }
      if (limb > 1.5 && limb < 3.5) {
        float side = limb < 2.5 ? -1.0 : 1.0;
        float ang = sw * 0.62 * side + uCrawl * 0.9;
        transformed = spinX(transformed, vec3(limb < 2.5 ? -0.28 : 0.28, 1.18, 0.0), ang);
      }
      if (limb > 3.5 && limb < 5.5) {
        float side = limb < 4.5 ? 1.0 : -1.0;
        transformed = spinX(transformed, vec3(limb < 4.5 ? -0.12 : 0.12, 0.76, 0.0), sw * 0.78 * side);
        transformed.y += bob * 0.2;
      }
      if (limb > 5.5 && limb < 6.5 && uSac > 0.5) {
        vec3 piv = vec3(0.0, 1.05, 0.22);
        transformed = piv + (transformed - piv) * (1.0 + sin(uTime * 3.2 + iPhase) * 0.07);
      }
      if (limb > 6.5 && limb < 7.5) transformed.y += bob;
    `);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLimb;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vLimb > 0.5 && vLimb < 1.5) diffuseColor.rgb *= vec3(1.45, 1.12, 0.78);
        else if (vLimb > 3.5 && vLimb < 5.5) diffuseColor.rgb *= vec3(0.28, 0.26, 0.24);
        else if (vLimb > 5.5 && vLimb < 6.5) diffuseColor.rgb *= vec3(0.62, 0.64, 0.58);
        else if (vLimb > 1.5 && vLimb < 3.5) diffuseColor.rgb *= vec3(1.25, 1.0, 0.75);
        else diffuseColor.rgb *= vec3(0.85, 0.9, 0.7);
      `)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (vLimb > 6.5 && vLimb < 7.5) totalEmissiveRadiance += vec3(1.0, 0.16, 0.08) * 1.6;
        if (vLimb > 5.5 && vLimb < 6.5) totalEmissiveRadiance += vec3(0.45, 0.7, 0.12) * 0.35;
        float rim = pow(1.0 - clamp(dot(normalize(normal), normalize(-vViewPosition)), 0.0, 1.0), 2.0);
        totalEmissiveRadiance += vec3(1.0, 0.78, 0.48) * rim * 0.22;
      `);
    mat.userData.shader = shader;
  };
  return mat;
}

function buildZombieGeo(vis) {
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const parts = [];
  const leg = box(0.11, 0.72, 0.12);
  parts.push(tagged(leg, 4, -0.1, 0.36, 0));
  parts.push(tagged(leg, 5, 0.1, 0.36, 0));
  parts.push(tagged(box(0.13, 0.1, 0.2), 4, -0.1, 0.06, 0.04));
  parts.push(tagged(box(0.13, 0.1, 0.2), 5, 0.1, 0.06, 0.04));
  const hunched = !!vis.hunch;
  parts.push(tagged(box(hunched ? 0.52 : 0.34, hunched ? 0.5 : 0.42, hunched ? 0.32 : 0.2), 0, 0, hunched ? 0.78 : 0.96, hunched ? 0.16 : 0));
  parts.push(tagged(box(hunched ? 0.7 : 0.5, 0.12, 0.28), 0, 0, hunched ? 0.98 : 1.18, hunched ? 0.18 : 0));
  parts.push(tagged(box(0.16, 0.22, 0.02), 0, 0.18, hunched ? 0.62 : 0.78, 0.14));
  const head = new THREE.SphereGeometry(hunched ? 0.18 : 0.15, 8, 6);
  parts.push(tagged(head, 1, 0, hunched ? 1.18 : 1.42, hunched ? 0.28 : 0.02));
  const arm = box(hunched ? 0.12 : 0.08, hunched ? 0.62 : 0.48, hunched ? 0.12 : 0.08);
  parts.push(tagged(arm, 2, hunched ? -0.38 : -0.28, hunched ? 0.7 : 0.9, hunched ? 0.2 : 0.02));
  parts.push(tagged(arm, 3, hunched ? 0.38 : 0.28, hunched ? 0.7 : 0.9, hunched ? 0.2 : 0.02));
  parts.push(tagged(box(0.14, 0.035, 0.04), 7, 0, 1.46, 0.12));
  if (vis.shield) parts.push(tagged(box(0.06, 0.82, 0.5), 6, -0.42, 1.0, 0.18));
  if (vis.horns) {
    parts.push(tagged(box(0.06, 0.38, 0.06), 6, -0.1, 1.68, 0));
    parts.push(tagged(box(0.06, 0.38, 0.06), 6, 0.1, 1.68, 0));
  }
  if (vis.sac) {
    const s = new THREE.SphereGeometry(0.2 * vis.sac, 8, 6);
    parts.push(tagged(s, 6, 0, 1.02, 0.24));
  }
  return mergeGeos(parts);
}

const SKY_VS = `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position.z = gl_Position.w;
}
`;
const SKY_FS = `
precision mediump float;
varying vec3 vDir;
uniform vec3 uTop;
uniform vec3 uHor;
uniform vec3 uSun;
uniform float uTime;
uniform float uNight;
uniform float uDawn;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
void main() {
  vec3 dir = normalize(vDir);
  float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 col = mix(uHor, uTop, smoothstep(0.0, 0.65, h));
  vec3 sunD = normalize(uSun);
  float sun = pow(max(dot(dir, sunD), 0.0), mix(18.0, 80.0, uNight));
  col += mix(vec3(1.0, 0.72, 0.4), vec3(0.7, 0.8, 1.0), uNight) * sun * (1.0 - uDawn * 0.2);
  vec3 moonD = normalize(vec3(-0.4, 0.55, 0.6));
  float moon = pow(max(dot(dir, moonD), 0.0), 140.0) * smoothstep(0.35, 0.8, uNight) * (1.0 - uDawn);
  col += vec3(0.85, 0.9, 1.0) * moon;
  float stars = step(0.9975, hash(floor(dir.xy * 90.0))) * smoothstep(0.25, 0.7, uNight) * smoothstep(0.15, 0.45, dir.y) * (1.0 - uDawn);
  col += stars * 0.9;
  float plane = dir.y > 0.02 ? 1.0 / dir.y : 8.0;
  vec2 uv = dir.xz * plane * 0.35 + vec2(uTime * 0.012, uTime * 0.004);
  float n = noise(uv) + noise(uv * 2.1 + 4.0) * 0.5;
  float cloud = smoothstep(0.62, 0.95, n) * smoothstep(0.02, 0.22, dir.y);
  vec3 cloudCol = mix(vec3(0.85, 0.7, 0.58), vec3(0.55, 0.6, 0.7), uNight);
  cloudCol = mix(cloudCol, vec3(1.0, 0.82, 0.62), uDawn);
  col = mix(col, cloudCol, cloud * 0.72);
  gl_FragColor = vec4(col, 1.0);
}
`;

const GRADE_FS = `
precision mediump float;
uniform sampler2D tDiffuse;
uniform sampler2D tBloom;
varying vec2 vUv;
uniform float uBloom;
uniform vec3 uGain;
uniform float uVignette;
uniform float uFlash;
uniform vec3 uWash;
uniform float uWashAmt;
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb + texture2D(tBloom, vUv).rgb * uBloom;
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.18);
  vec3 shadow = vec3(0.86, 0.93, 1.08);
  vec3 high = vec3(1.08, 1.0, 0.9);
  c *= mix(shadow, high, smoothstep(0.08, 0.62, luma));
  c *= uGain;
  c = mix(c, uWash, clamp(uWashAmt, 0.0, 0.45));
  float v = smoothstep(0.55, 1.2, length(vUv - 0.5));
  c *= 1.0 - v * uVignette;
  c += uFlash;
  gl_FragColor = vec4(c, 1.0);
}
`;
const BLUR_FS = `
precision mediump float;
uniform sampler2D tDiffuse;
uniform vec2 uDir;
varying vec2 vUv;
void main() {
  vec3 acc = vec3(0.0);
  acc += texture2D(tDiffuse, vUv + uDir * -4.0).rgb * 0.05;
  acc += texture2D(tDiffuse, vUv + uDir * -3.0).rgb * 0.09;
  acc += texture2D(tDiffuse, vUv + uDir * -2.0).rgb * 0.12;
  acc += texture2D(tDiffuse, vUv + uDir * -1.0).rgb * 0.15;
  acc += texture2D(tDiffuse, vUv).rgb * 0.18;
  acc += texture2D(tDiffuse, vUv + uDir * 1.0).rgb * 0.15;
  acc += texture2D(tDiffuse, vUv + uDir * 2.0).rgb * 0.12;
  acc += texture2D(tDiffuse, vUv + uDir * 3.0).rgb * 0.09;
  acc += texture2D(tDiffuse, vUv + uDir * 4.0).rgb * 0.05;
  gl_FragColor = vec4(acc, 1.0);
}
`;
const BRIGHT_FS = `
precision mediump float;
uniform sampler2D tDiffuse;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  gl_FragColor = vec4(c * smoothstep(0.78, 1.25, l), 1.0);
}
`;
const FULL_VS = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

function makeTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function noise2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
function groundTexture(biome, size) {
  const S = size || 512;
  const t = makeTex(S, S, (g, w, h) => {
    const tint = biome.id === 'snow' ? '#8e98a2' : biome.id === 'marsh' ? '#2e3830' : biome.id === 'ash' ? '#322824' : '#2a2e33';
    g.fillStyle = tint;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 18000; i++) {
      const x = Math.random() * w, y = Math.random() * h;
      const a = 0.04 + Math.random() * 0.16;
      g.fillStyle = Math.random() > 0.5 ? `rgba(0,0,0,${a})` : `rgba(180,176,168,${a * 0.35})`;
      g.fillRect(x, y, 1 + Math.random() * 3, 1 + Math.random() * 2);
    }
    g.strokeStyle = 'rgba(12,12,14,0.85)';
    g.lineWidth = 2;
    g.lineCap = 'round';
    for (let i = 0; i < 70; i++) {
      g.beginPath();
      let x = Math.random() * w, y = Math.random() * h;
      g.moveTo(x, y);
      const segs = 5 + (i % 6);
      for (let k = 0; k < segs; k++) {
        x += (noise2(i, k) - 0.5) * 90;
        y += (noise2(k, i) - 0.35) * 70;
        g.lineTo(x, y);
      }
      g.stroke();
      g.strokeStyle = 'rgba(70,68,64,0.35)';
      g.lineWidth = 1;
      g.stroke();
      g.strokeStyle = 'rgba(12,12,14,0.75)';
      g.lineWidth = 2;
    }
    for (let i = 0; i < 9; i++) {
      const x = 80 + (i * 97) % (w - 160), y = 40 + (i * 173) % (h - 80);
      const rad = 28 + (i % 4) * 16;
      const pud = g.createRadialGradient(x, y, 2, x, y, rad);
      pud.addColorStop(0, 'rgba(18,22,28,0.72)');
      pud.addColorStop(0.7, 'rgba(40,48,58,0.35)');
      pud.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = pud;
      g.beginPath(); g.ellipse(x, y, rad, rad * 0.62, i, 0, 7); g.fill();
      g.strokeStyle = 'rgba(210,220,230,0.28)';
      g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(x - 4, y - 3, rad * 0.45, 3, -0.4, 0, 7); g.stroke();
    }
    g.fillStyle = 'rgba(90,78,66,0.55)';
    for (let i = 0; i < 80; i++) {
      g.save();
      g.translate(Math.random() * w, Math.random() * h);
      g.rotate(Math.random() * 6);
      g.fillRect(0, 0, 6 + Math.random() * 18, 3 + Math.random() * 6);
      g.restore();
    }
    g.fillStyle = 'rgba(20,12,8,0.45)';
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.ellipse(120 + i * 150, 200 + (i % 3) * 220, 40, 18, i, 0, 7);
      g.fill();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 4);
  t.anisotropy = 4;
  const rough = makeTex(S, S, (g2, rw, rh) => {
    g2.fillStyle = '#ffffff';
    g2.fillRect(0, 0, rw, rh);
    for (let i = 0; i < 10; i++) {
      const x = 80 + (i * 97) % (rw - 160), y = 40 + (i * 173) % (rh - 80);
      const rad = 30 + (i % 4) * 18;
      const pud = g2.createRadialGradient(x, y, 2, x, y, rad);
      pud.addColorStop(0, '#2a2a2a');
      pud.addColorStop(0.65, '#8a8a8a');
      pud.addColorStop(1, '#ffffff');
      g2.fillStyle = pud;
      g2.beginPath(); g2.ellipse(x, y, rad, rad * 0.62, i, 0, 7); g2.fill();
    }
  });
  rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
  rough.repeat.set(3, 4);
  rough.colorSpace = THREE.LinearSRGBColorSpace;
  return { map: t, rough };
}
function bunkerTexture() {
  const t = makeTex(512, 512, (g, w, h) => {
    g.fillStyle = '#5e666e';
    g.fillRect(0, 0, w, h);
    const plates = 4;
    const pw = w / plates, ph = h / plates;
    for (let r = 0; r < plates; r++) {
      for (let c = 0; c < plates; c++) {
        const x = c * pw + 3, y = r * ph + 3;
        const grd = g.createLinearGradient(x, y, x, y + ph);
        grd.addColorStop(0, '#8b949e');
        grd.addColorStop(0.45, '#6a727c');
        grd.addColorStop(1, '#4e565e');
        g.fillStyle = grd;
        g.fillRect(x, y, pw - 6, ph - 6);
        g.strokeStyle = 'rgba(20,24,28,0.65)';
        g.lineWidth = 3;
        g.strokeRect(x, y, pw - 6, ph - 6);
        g.fillStyle = '#2c3238';
        for (const [bx, by] of [[10, 10], [pw - 22, 10], [10, ph - 22], [pw - 22, ph - 22]]) {
          g.beginPath(); g.arc(x + bx, y + by, 3.2, 0, 7); g.fill();
          g.fillStyle = '#9aa3ad';
          g.beginPath(); g.arc(x + bx - 0.6, y + by - 0.6, 1.2, 0, 7); g.fill();
          g.fillStyle = '#2c3238';
        }
      }
    }
    for (let i = 0; i < 28; i++) {
      g.fillStyle = i % 2 ? '#141414' : '#f2c01a';
      g.fillRect(i * (w / 28), 0, w / 28 + 1, 36);
    }
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(0, 36, w, 8);
  });
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function facadeTexture() {
  const color = makeTex(256, 512, (g, w, h) => {
    g.fillStyle = '#6a655c';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2500; i++) {
      g.fillStyle = `rgba(0,0,0,${Math.random() * 0.2})`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 3; c++) {
        const x = 16 + c * 80, y = 18 + r * 70;
        g.fillStyle = '#1c1916';
        g.fillRect(x, y, 52, 46);
        const roll = noise2(r * 3.1, c * 9.2);
        if (roll > 0.62) {
          g.fillStyle = roll > 0.84 ? '#ffb15e' : '#7f96b0';
          g.globalAlpha = 0.7;
          g.fillRect(x + 5, y + 5, 42, 36);
          g.globalAlpha = 1;
        } else if (roll < 0.18) {
          g.fillStyle = '#3a342c';
          g.beginPath();
          g.moveTo(x, y + 46); g.lineTo(x + 26, y + 8); g.lineTo(x + 52, y + 46); g.fill();
        }
        g.strokeStyle = '#3e3a34';
        g.lineWidth = 4;
        g.strokeRect(x - 2, y - 2, 56, 50);
      }
    }
    g.strokeStyle = 'rgba(20,16,12,0.7)';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(20, 40); g.lineTo(80, 220); g.lineTo(40, 400); g.stroke();
    g.beginPath(); g.moveTo(200, 30); g.lineTo(140, 260); g.lineTo(210, 480); g.stroke();
  });
  const glow = makeTex(256, 512, (g, w, h) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 3; c++) {
        const roll = noise2(r * 3.1, c * 9.2);
        if (roll > 0.62) {
          g.fillStyle = roll > 0.84 ? '#ffb15e' : '#9eb6d0';
          g.fillRect(21 + c * 80, 23 + r * 70, 42, 36);
        }
      }
    }
    g.globalAlpha = 1;
  });
  color.anisotropy = glow.anisotropy = 4;
  return { color, glow };
}
function facadeStyle(style) {
  const paint = (glowOnly) => (g, w, h) => {
    g.fillStyle = glowOnly ? '#000' : (style === 2 ? '#4e4a44' : '#6a645c');
    g.fillRect(0, 0, w, h);
    if (!glowOnly) {
      for (let i = 0; i < 1200; i++) {
        g.fillStyle = `rgba(0,0,0,${Math.random() * 0.18})`;
        g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
    }
    const cols = style === 1 ? 2 : 3;
    const rows = style === 0 ? 6 : 5;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (style !== 1 && noise2(r + style, c * 2.3) < 0.22) continue;
        const x = 18 + c * (cols === 2 ? 110 : 78) + (r % 2) * 8;
        const y = 24 + r * (style === 0 ? 78 : 90);
        if (!glowOnly) {
          g.fillStyle = '#161412';
          g.fillRect(x, y, 44, 36);
        }
        const roll = noise2(r * 1.7 + style, c * 4.1);
        if (style === 1) {
          if (!glowOnly) {
            g.fillStyle = '#5a4632';
            g.fillRect(x + 2, y + 2, 40, 32);
            g.strokeStyle = '#2a2218';
            g.lineWidth = 2;
            for (let p = 0; p < 4; p++) { g.beginPath(); g.moveTo(x + 4, y + 8 + p * 7); g.lineTo(x + 40, y + 8 + p * 7); g.stroke(); }
          }
        } else if (roll > (style === 2 ? 0.82 : 0.7)) {
          g.fillStyle = roll > 0.9 ? '#ffb15e' : '#8aa0b8';
          if (!glowOnly) g.globalAlpha = 0.75;
          g.fillRect(x + 4, y + 4, 36, 28);
          g.globalAlpha = 1;
        } else if (!glowOnly && roll < 0.16) {
          g.fillStyle = '#2c2824';
          g.beginPath(); g.moveTo(x, y + 36); g.lineTo(x + 22, y + 6); g.lineTo(x + 44, y + 36); g.fill();
        }
        if (!glowOnly) {
          g.strokeStyle = '#3a3632';
          g.lineWidth = 3;
          g.strokeRect(x - 1, y - 1, 46, 38);
        }
      }
    }
  };
  const color = makeTex(256, 512, paint(false));
  const glow = makeTex(256, 512, paint(true));
  color.anisotropy = glow.anisotropy = 4;
  return { color, glow };
}

function softTex() {
  return makeTex(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,0.55)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  });
}

function badgeTex(n, col) {
  return makeTex(128, 128, (g) => {
    g.fillStyle = '#140e08';
    g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.fill();
    g.fillStyle = col;
    g.beginPath(); g.arc(64, 64, 48, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1a1208';
    g.font = '700 72px Russo One, system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(n), 64, 70);
  });
}

function sway(mat, amount) {
  mat.onBeforeCompile = shader => {
    shader.uniforms.uTime = { value: 0 };
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       float h = max(position.y, 0.0);
       transformed.x += sin(uTime * 1.5 + position.x * 2.0 + position.z) * h * ${amount.toFixed(3)};
       transformed.z += cos(uTime * 1.2 + position.z) * h * ${(amount * 0.6).toFixed(3)};`);
    mat.userData.shader = shader;
  };
  return mat;
}

export function createView(canvas) {
  let gl = null;
  try { gl = canvas.getContext('webgl2', { antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' }); } catch (e) {}
  if (!gl) return null;

  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x07080c, 1);
  renderer.shadowMap.enabled = false;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  const cast = createCast(scene);
  scene.fog = new THREE.FogExp2(0x1c2838, 0.012);
  const camera = new THREE.PerspectiveCamera(48, 1, 0.15, 90);
  scene.add(camera);

  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: new THREE.Color('#152033') },
      uHor: { value: new THREE.Color('#e07a3c') },
      uSun: { value: new THREE.Vector3(-0.35, 0.22, -0.15) },
      uTime: { value: 0 }, uNight: { value: 0.35 }, uDawn: { value: 0 },
    },
    vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(40, 24, 16), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  camera.add(sky);

  // Cool moon key, warm fire fill. Intensities are aimed at a dusk luma around 65.
  const hemi = new THREE.HemisphereLight(0x8eabcc, 0x3a2a22, 0.72);
  const amb = new THREE.AmbientLight(0xc5d0dc, 0.22);
  const sun = new THREE.DirectionalLight(0xc5d6f2, 2.6);
  sun.position.set(-7, 16, -8);
  sun.castShadow = false;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 48;
  sun.shadow.camera.left = sun.shadow.camera.bottom = -14;
  sun.shadow.camera.right = sun.shadow.camera.top = 14;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  const fill = new THREE.DirectionalLight(0x9eb4d4, 0.55);
  fill.position.set(4, 8, -12);
  const rim = new THREE.DirectionalLight(0xff9a4a, 1.15);
  rim.position.set(6, 5, 12);
  scene.add(hemi, amb, sun, sun.target, fill, rim);
  sun.target.position.set(0, 0, 4);

  const set = createSet(THREE, scene, renderer);


  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(160 * 3);
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xe7d7c0, size: 0.06, transparent: true, opacity: 0.45, depthWrite: false, sizeAttenuation: true }));
  dust.visible = false;
  scene.add(dust);
  const motes = Array.from({ length: 160 }, (_, i) => ({
    x: (i * 1.7) % 16 - 8, y: (i * 0.37) % 3, z: (i * 2.3) % 20 - 2, s: 0.4 + (i % 5) * 0.15, v: 0.15 + (i % 4) * 0.05,
  }));

  const sparkGeo = new THREE.BufferGeometry();
  const sparkPos = new Float32Array(400 * 3);
  const sparkCol = new Float32Array(400 * 3);
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ size: 0.12, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
  scene.add(sparks);
  const casingMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.035, 0.11), std(0xe2b15a, 0.28, 0.8), 40);
  casingMesh.frustumCulled = false;
  casingMesh.count = 0;
  scene.add(casingMesh);
  const casings = [];

  const blob = new THREE.InstancedMesh(new THREE.CircleGeometry(0.42, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false }), MAX_Z + SLOT_N);
  blob.frustumCulled = false;
  scene.add(blob);

  const rigs = {};
  const zombieMats = [];
  for (const type in ZVIS) {
    const vis = ZVIS[type];
    const geo = buildZombieGeo(vis);
    const phase = new THREE.InstancedBufferAttribute(new Float32Array(MAX_Z), 1);
    const dead = new THREE.InstancedBufferAttribute(new Float32Array(MAX_Z), 1);
    geo.setAttribute('iPhase', phase);
    geo.setAttribute('iDead', dead);
    const mat = zombieMaterial(vis);
    zombieMats.push(mat);
    const mesh = new THREE.InstancedMesh(geo, mat, MAX_Z);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    scene.add(mesh);
    rigs[type] = { mesh, phase, dead, vis, mat };
  }

  const flashMat = new THREE.MeshBasicMaterial({ color: 0xfff1c2, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const turretProtos = [];
  const metalMats = [];
  function buildTurret(lv, tier) {
    return makeGun(THREE, lv, tier, metalMats);
  }

  const pads = [];
  const padTex = makeTex(128, 128, (g) => {
    g.fillStyle = '#2a3036';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#8a7340';
    g.lineWidth = 5;
    g.setLineDash([7, 5]);
    g.beginPath(); g.arc(64, 64, 52, 0, 7); g.stroke();
    g.setLineDash([]);
    g.strokeStyle = '#c6a24a';
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(64, 40); g.lineTo(64, 88); g.moveTo(40, 64); g.lineTo(88, 64); g.stroke();
  });
  const padGeo = new THREE.CylinderGeometry(0.46, 0.5, 0.07, 10);
  for (let i = 0; i < SLOT_N; i++) {
    const mat = std(0xffffff, 0.42, 0.62);
    mat.map = padTex;
    mat.emissive = new THREE.Color(0x000000);
    const mesh = new THREE.Mesh(padGeo, mat);
    mesh.receiveShadow = true;
    scene.add(mesh);
    pads.push(mesh);
  }
  const slotGroups = [];
  for (let i = 0; i < SLOT_N; i++) {
    const g = new THREE.Group();
    scene.add(g);
    slotGroups.push({ g, lv: 0, model: null, badge: null });
  }
  const ghost = new THREE.Group();
  ghost.visible = false;
  scene.add(ghost);

  const pickGeo = new THREE.BoxGeometry(1.7, 1.9, 1.7);
  const pickMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const slotPick = new THREE.InstancedMesh(pickGeo, pickMat, SLOT_N);
  slotPick.layers.set(1);
  slotPick.frustumCulled = false;
  scene.add(slotPick);
  const dropPick = new THREE.InstancedMesh(new THREE.SphereGeometry(0.7, 8, 6), pickMat, 8);
  dropPick.layers.set(2);
  dropPick.frustumCulled = false;
  scene.add(dropPick);

  const shotMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 80);
  shotMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(80 * 3), 3);
  shotMesh.frustumCulled = false;
  shotMesh.count = 0;
  scene.add(shotMesh);

  const rings = [];
  const ringGeo = new THREE.RingGeometry(0.75, 1, 28);
  ringGeo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 1, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    m.visible = false;
    scene.add(m);
    rings.push(m);
  }
  const beams = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 6), new THREE.MeshBasicMaterial({ color: 0xff88cc, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    m.visible = false;
    scene.add(m);
    beams.push(m);
  }
  const zaps = [];
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 4), new THREE.MeshBasicMaterial({ color: 0xc4b5ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    m.visible = false;
    scene.add(m);
    zaps.push(m);
  }
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xff7a28, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false });
  const flames = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.3, 7), flameMat.clone());
    m.rotation.x = Math.PI / 2;
    m.visible = false;
    scene.add(m);
    flames.push(m);
  }
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.45, 2.4, 8), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  pillar.visible = false;
  scene.add(pillar);

  const muzzleLights = [];
  for (let i = 0; i < 4; i++) {
    const l = new THREE.PointLight(0xffe2b0, 0, 6, 2);
    scene.add(l);
    muzzleLights.push(l);
  }
  const boomLights = [];
  for (let i = 0; i < 2; i++) {
    const l = new THREE.PointLight(0xffaa44, 0, 9, 2);
    scene.add(l);
    boomLights.push(l);
  }

  const rt = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: true, stencilBuffer: false });
  const rtA = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false, stencilBuffer: false });
  const rtB = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false, stencilBuffer: false });
  const quadScene = new THREE.Scene();
  const quadCam = new THREE.Camera();
  const postMat = shaderMat(BRIGHT_FS, { tDiffuse: { value: rt.texture } });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
  quadScene.add(quad);
  const blurMat = shaderMat(BLUR_FS, { tDiffuse: { value: rtA.texture }, uDir: { value: new THREE.Vector2(1, 0) } });
  const gradeMat = shaderMat(GRADE_FS, {
    tDiffuse: { value: rt.texture }, tBloom: { value: rtB.texture },
    uBloom: { value: 0.8 }, uGain: { value: new THREE.Color(1, 1, 1) }, uVignette: { value: 0.46 },
    uFlash: { value: 0 }, uWash: { value: new THREE.Color(0.5, 0.05, 0.04) }, uWashAmt: { value: 0 },
  });

  function shaderMat(src, uniforms) {
    const m = new THREE.ShaderMaterial({ uniforms, vertexShader: FULL_VS, fragmentShader: src, depthTest: false, depthWrite: false, toneMapped: false });
    return m;
  }

  const overlay = document.createElement('canvas');
  overlay.style.cssText = 'position:absolute;pointer-events:none;z-index:2;';
  if (canvas.parentElement) canvas.parentElement.appendChild(overlay);
  const octx = overlay.getContext('2d');

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const titanCol = new THREE.Color('#8a3030');
  const coldCol = new THREE.Color('#9fd4ff');
  const steelCol = new THREE.Color('#d5dde8');
  const whiteCol = new THREE.Color('#ffffff');
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const lookA = new THREE.Vector3(0, 0.35, 3.4);
  const lookB = new THREE.Vector3(0, 1.1, 0.6);
  const finLook = new THREE.Vector3();
  const nightColTop = new THREE.Color('#070912');
  const nightHor = new THREE.Color('#1a2744');
  const dawnTop = new THREE.Color('#f2c39a');
  const dawnHor = new THREE.Color('#ffb070');
  const yAxis = new THREE.Vector3(0, 1, 0);
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  const slotRay = new THREE.Raycaster();
  slotRay.layers.set(1);
  const dropRay = new THREE.Raycaster();
  dropRay.layers.set(2);
  const ndc = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const badges = {};

  const api = {
    tier: 'high', pref: 'auto', locked: false, onQuality: null, clock: 0, then: performance.now(),
    dawn: 0, cssW: 400, cssH: 700, _lowS: 0, _bossSeen: 0, draws: 0,
  };
  const qs = new URLSearchParams(location.search);
  api.locked = qs.get('q') === 'low' || qs.get('q') === 'medium' || qs.get('q') === 'high';
  api._autoTier = detectTier();
  api.tier = api._autoTier;

  function applyTier(name) {
    api.tier = QUAL[name] ? name : 'medium';
    api.q = QUAL[api.tier];
    renderer.shadowMap.enabled = !!api.q.shadows;
    sun.castShadow = !!api.q.shadows;
    if (api.q.shadow) {
      sun.shadow.mapSize.set(api.q.shadow, api.q.shadow);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
    renderer.shadowMap.needsUpdate = true;
    set.setQuality(api.q);
    if (api.cssW) api.resize(api.cssW, api.cssH);
  }
  api.setQuality = mode => {
    api.pref = mode || 'auto';
    api.locked = api.pref !== 'auto';
    if (api.pref === 'auto') applyTier(api._autoTier || detectTier());
    else applyTier(api.pref);
  };
  api.noteFps = (fps, state, intro) => {
    if (api.locked || api.tier === 'low') return;
    if (state !== 'play' || intro > 0) { api._lowS = 0; return; }
    if (fps < 22) return;
    if (fps < 50) api._lowS++; else api._lowS = 0;
    if (api._lowS >= 4) {
      const next = api.tier === 'high' ? 'medium' : 'low';
      api._autoTier = next;
      if (api.pref !== 'auto') api.pref = next;
      applyTier(next);
      api._lowS = 0;
      if (api.onQuality) api.onQuality(next);
    }
  };

  api.resize = (cssW, cssH) => {
    api.cssW = cssW; api.cssH = cssH;
    const dpr = Math.min(window.devicePixelRatio || 1, (api.q || QUAL.high).dpr);
    const bw = Math.max(1, Math.floor(cssW * dpr));
    const bh = Math.max(1, Math.floor(cssH * dpr));
    renderer.setPixelRatio(1);
    renderer.setSize(bw, bh, false);
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    camera.aspect = cssW / Math.max(1, cssH);
    camera.updateProjectionMatrix();
    rt.setSize(bw, bh);
    const bs = (api.q || QUAL.high).bloomScale;
    rtA.setSize(Math.max(1, Math.floor(bw * bs)), Math.max(1, Math.floor(bh * bs)));
    rtB.setSize(Math.max(1, Math.floor(bw * bs)), Math.max(1, Math.floor(bh * bs)));
    const parent = canvas.parentElement;
    if (parent && overlay.parentElement !== parent) parent.appendChild(overlay);
    overlay.style.width = cssW + 'px';
    overlay.style.height = cssH + 'px';
    overlay.style.left = canvas.offsetLeft + 'px';
    overlay.style.top = canvas.offsetTop + 'px';
    const od = Math.min(window.devicePixelRatio || 1, 2);
    overlay.width = Math.max(1, Math.round(cssW * od));
    overlay.height = Math.max(1, Math.round(cssH * od));
    api.od = od;
  };

  function layoutStatic() {
    set.syncWall(1, null);
  }

  function showBiome(game) {
    api.biome = 'ruins';
    api.biomeGain = [1.04, 1.0, 0.96];
    void game;
  }

  function syncWall(game) {
    const pct = game.wallMax > 0 ? game.wall / game.wallMax : 1;
    set.syncWall(pct, game.wallTint || null);
  }

  function spillBlood(x, y, wallY) {
    if (!api._blood) {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d');
      g.fillStyle = '#7a1218';
      for (let i = 0; i < 7; i++) {
        g.beginPath();
        g.ellipse(32 + (i - 3) * 4, 34 + (i % 3) * 3, 10 + (i % 4) * 4, 6 + (i % 3) * 2, i, 0, 7);
        g.fill();
      }
      const map = new THREE.CanvasTexture(c);
      api._blood = [];
      for (let i = 0; i < 18; i++) {
        const m = new THREE.Mesh(new THREE.CircleGeometry(0.42, 9), new THREE.MeshBasicMaterial({ map, color: 0x8a1418, transparent: true, opacity: 0, depthWrite: false }));
        m.rotation.x = -Math.PI / 2;
        m.visible = false;
        scene.add(m);
        api._blood.push({ m, life: 0 });
      }
    }
    const slot = api._blood.find(b => b.life <= 0) || api._blood[0];
    const w = worldOf(x, y, wallY);
    slot.m.visible = true;
    slot.m.position.set(w.x, 0.035, w.z);
    slot.m.material.opacity = 0.9;
    slot.life = 3.4;
    slot.m.scale.setScalar(0.85 + Math.random() * 0.7);
    slot.m.rotation.z = Math.random() * 6;
  }
  function writeZombies(game) {
    const bag = api._corpses || (api._corpses = []);
    for (const g of game.ghosts || []) {
      if (!bag.some(c => c.ref === g.z)) {
        bag.push({ ref: g.z, x: g.z.x, y: g.z.y, t: g.z.t, r: g.z.r, wob: g.z.wob, variant: g.z.variant, born: api.clock });
        spillBlood(g.z.x, g.z.y, game.wallY);
      }
    }
    api._corpses = bag.filter(c => api.clock - c.born < 1.4);
    const list = [];
    for (const z of game.zs) if (!z.dead) list.push(z);
    for (const c of api._corpses) {
      list.push({ t: c.t, x: c.x, y: c.y, r: c.r, wob: c.wob, variant: c.variant, flash: 0, air: 0, corpse: Math.min(1, (api.clock - c.born) / 0.8) });
    }
    if (list.length > MAX_Z) {
      list.sort((a, b) => b.y - a.y);
      list.length = MAX_Z;
    }
    const by = {};
    for (const z of list) {
      const t = rigs[z.t] ? z.t : 'walker';
      (by[t] || (by[t] = [])).push(z);
    }
    let blobI = 0;
    if (cast.ready) {
      for (const type in rigs) rigs[type].mesh.count = 0;
      cast.sync(list, game, api, worldOf);
      for (const z of list) {
        const w = worldOf(z.x, z.y, game.wallY);
        const k = z.corpse != null ? z.corpse : 0;
        dummy.position.set(w.x, 0.03, w.z);
        dummy.rotation.set(0, 0, 0);
        const bs = (0.42 + (z.r || 14) * 0.012) * (1 - k);
        dummy.scale.set(bs, 1, bs * 0.72);
        dummy.updateMatrix();
        blob.setMatrixAt(blobI++, dummy.matrix);
      }
    } else for (const type in rigs) {
      const rig = rigs[type];
      const arr = by[type] || [];
      rig.mesh.count = arr.length;
      const base = rig.vis;
      for (let i = 0; i < arr.length; i++) {
        const z = arr[i];
        const w = worldOf(z.x, z.y, game.wallY);
        const k = z.corpse != null ? z.corpse : 0;
        const air = z.air > 0 ? Math.sin(clamp(1 - z.air / 0.42, 0, 1) * Math.PI) * 1.15 : 0;
        dummy.position.set(w.x, air * (1 - k) - k * 0.25, w.z);
        dummy.rotation.set((base.crawl ? 1.05 : 0) + k * 1.25, Math.PI + Math.sin(game.t * 2 + z.wob) * 0.08, (z.wob % 1 - 0.5) * k * 0.6);
        const sc = base.h / 1.42;
        const wide = base.shoulder / 0.42;
        const hit = z.flash > 0 ? 0.08 : 0;
        dummy.scale.set(sc * wide, sc * (1 - hit), sc * wide);
        dummy.updateMatrix();
        rig.mesh.setMatrixAt(i, dummy.matrix);
        rig.phase.setX(i, z.wob * 1.7);
        rig.dead.setX(i, k);
        color.set(base.col);
        const shade = 0.78 + ((z.wob * 17) % 1) * 0.35;
        color.multiplyScalar(shade);
        if (z.variant === 'titan') color.lerp(titanCol, 0.45);
        if (z.slowT > 0) color.lerp(coldCol, 0.55);
        if (z.t === 'shield' && z.guard > 0.4) color.lerp(steelCol, 0.4);
        if (z.flash > 0) color.lerp(whiteCol, Math.min(1, z.flash * 9));
        rig.mesh.setColorAt(i, color);
        dummy.position.set(w.x, 0.03 + air * 0.02, w.z);
        dummy.rotation.set(0, 0, 0);
        const bs = (0.55 + base.h * 0.18) * (1 - k) * (air > 0.2 ? 0.7 : 1);
        dummy.scale.set(bs, 1, bs * 0.7);
        dummy.updateMatrix();
        blob.setMatrixAt(blobI++, dummy.matrix);
      }
      rig.mesh.instanceMatrix.needsUpdate = true;
      if (rig.mesh.instanceColor) rig.mesh.instanceColor.needsUpdate = true;
      rig.phase.needsUpdate = true;
      rig.dead.needsUpdate = true;
      if (rig.mat.userData.shader) rig.mat.userData.shader.uniforms.uTime.value = api.clock;
    }
    for (let i = blobI; i < blob.count; i++) {
      dummy.position.set(0, -20, 0);
      dummy.scale.set(0.001, 0.001, 0.001);
      dummy.updateMatrix();
      blob.setMatrixAt(i, dummy.matrix);
    }
    blob.count = Math.max(blobI, 1);
    blob.instanceMatrix.needsUpdate = true;
  }

  function ensureTurrets(game) {
    const n = (game.tiers && game.tiers.length) || 0;
    if (turretProtos.length === n) return;
    for (let lv = 1; lv < n; lv++) {
      if (!turretProtos[lv] && game.tiers[lv]) turretProtos[lv] = buildTurret(lv, game.tiers[lv]);
    }
  }

  function syncTurrets(game) {
    ensureTurrets(game);
    const dragFrom = game.drag ? game.drag.from : -1;
    const dragLv = dragFrom >= 0 && game.slots[dragFrom] ? game.slots[dragFrom].lv : 0;
    if (game.turretTint) {
      for (const m of metalMats) m.color.set('#3e4638').lerp(new THREE.Color(game.turretTint), 0.72);
    }
    let pillarOn = false;
    for (let i = 0; i < SLOT_N; i++) {
      const s = game.slots ? game.slots[i] : null;
      const p = game.slotPos(i);
      const w = worldOf(p.x, p.y, game.wallY);
      pads[i].position.set(w.x, 0.11, w.z);
      const hot = dragLv && s && s.lv === dragLv && dragLv < (game.tiers.length - 1) && i !== dragFrom;
      pads[i].material.emissive.set(hot ? 0xfacc15 : 0xc6a24a);
      pads[i].material.emissiveIntensity = hot ? 0.85 + Math.sin(api.clock * 8) * 0.25 : (s ? 0.04 : 0.22 + Math.sin(api.clock * 2.2 + i) * 0.07);
      dummy.position.set(w.x, 0.95, w.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      slotPick.setMatrixAt(i, dummy.matrix);
      const slot = slotGroups[i];
      if (!s) { slot.g.visible = false; continue; }
      slot.g.visible = true;
      if (slot.lv !== s.lv) {
        if (slot.model) slot.g.remove(slot.model);
        const proto = turretProtos[s.lv];
        slot.model = proto ? proto.clone(true) : new THREE.Group();
        slot.g.add(slot.model);
        const tier = game.tiers[s.lv];
        const key = s.lv + ':' + (tier ? tier.col : '');
        if (!badges[key]) badges[key] = badgeTex(s.lv, tier ? tier.col : '#ffd36b');
        if (slot.badge) slot.g.remove(slot.badge);
        slot.badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: badges[key], transparent: true, depthWrite: false }));
        slot.badge.scale.set(0.52, 0.52, 0.52);
        slot.badge.position.set(0.48, 1.25, 0);
        slot.g.add(slot.badge);
        slot.lv = s.lv;
      }
      const born = s.born > 0 ? 1 + s.born * 0.9 : 1;
      const dim = dragFrom === i ? 0.72 : 1;
      slot.g.position.set(w.x, 0.08, w.z);
      slot.g.scale.setScalar(born * dim * 1.05);
      const yoke = slot.model.getObjectByName('yoke');
      const recoil = slot.model.getObjectByName('recoil');
      const flash = slot.model.getObjectByName('flash');
      if (yoke) {
        const dx = Math.cos(s.ang), dy = Math.sin(s.ang);
        yoke.rotation.y = Math.atan2(dx, -dy);
      }
      if (recoil) recoil.position.z = -Math.max(0, s.kick) * 0.2;
      if (flash) {
        flash.visible = s.kick > 0.45 && (game.fxLevel ?? 2) > 0;
        flash.scale.setScalar(0.28 + Math.min(0.7, s.kick * 0.55));
      }
      const tierNow = game.tiers && game.tiers[s.lv];
      if (s.kick > 0.82 && !s._cased && (game.fxLevel ?? 2) > 0 && tierNow && tierNow.kind !== 'tesla' && tierNow.kind !== 'laser' && tierNow.kind !== 'flame') {
        s._cased = true;
        const dx = Math.cos(s.ang), dy = Math.sin(s.ang);
        casings.push({ x: w.x - dx * 0.15, y: 0.7, z: w.z + dy * 0.15, vx: -dx * 1.4 + (i % 2 ? 0.8 : -0.8), vy: 2.2, vz: dy * 1.2, life: 0.7 });
        if (casings.length > 40) casings.shift();
      }
      if (s.kick < 0.25) s._cased = false;
      if (s.born > 0.12) {
        pillar.visible = true;
        pillar.position.set(w.x, 1.2, w.z);
        pillar.material.opacity = Math.min(0.85, s.born * 2);
        pillar.scale.set(1, 0.4 + s.born * 2.2, 1);
        pillarOn = true;
      }
    }
    if (!pillarOn) pillar.visible = false;
    slotPick.instanceMatrix.needsUpdate = true;
    if (dragFrom >= 0 && game.slots[dragFrom]) {
      const s = game.slots[dragFrom];
      const w = worldOf(game.drag.x, game.drag.y, game.wallY);
      ghost.visible = true;
      ghost.position.set(w.x, 0.4, w.z);
      if (ghost.userData.lv !== s.lv) {
        while (ghost.children.length) ghost.remove(ghost.children[0]);
        if (turretProtos[s.lv]) ghost.add(turretProtos[s.lv].clone(true));
        ghost.userData.lv = s.lv;
      }
    } else ghost.visible = false;
  }

  function syncShots(game) {
    const shots = game.shots || [];
    const n = Math.min(shots.length, 80);
    shotMesh.count = n;
    for (let i = 0; i < n; i++) {
      const b = shots[i];
      const w = worldOf(b.x, b.y, game.wallY);
      let lift = 0.85;
      if (b.k === 'm' && b.tx) {
        const d = Math.hypot((b.tx.x || b.x) - b.x, (b.tx.y || b.y) - b.y);
        const u = clamp(1 - d / 240, 0, 1);
        lift += Math.sin(u * Math.PI) * 2.6;
      } else if (b.k === 'r') lift = 1.05;
      dummy.position.set(w.x, lift, w.z);
      const dir = tmp.set(b.vx || Math.cos(b.ang || 0), 0, -(b.vy || 0));
      if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1);
      dir.normalize();
      dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
      const len = b.k === 'b' ? 0.42 : 0.7;
      const th = b.k === 'b' ? 0.045 : 0.12;
      dummy.scale.set(th, th, len);
      dummy.updateMatrix();
      shotMesh.setMatrixAt(i, dummy.matrix);
      const col = game.tracerCol ? game.tracerCol(b.col || '#fff') : (b.col || '#fff');
      color.set(col);
      shotMesh.setColorAt(i, color);
    }
    shotMesh.instanceMatrix.needsUpdate = true;
    if (shotMesh.instanceColor) shotMesh.instanceColor.needsUpdate = true;
  }

  function orient(mesh, a, b, thick) {
    tmp2.copy(b).sub(a);
    const len = Math.max(0.05, tmp2.length());
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(yAxis, tmp2.multiplyScalar(1 / len));
    mesh.scale.set(thick, len, thick);
    mesh.visible = true;
  }

  function syncFx(game) {
    let ri = 0, bi = 0, zi = 0, fi = 0, mi = 0;
    const q = api.q;
    for (const f of game.fx || []) {
      if (f.k === 'ring' && ri < rings.length) {
        const w = worldOf(f.x, f.y, game.wallY);
        const m = rings[ri++];
        const u = f.t / f.life;
        m.visible = true;
        m.position.set(w.x, 0.15 + u * 0.4, w.z);
        const rad = (f.r || 40) * XSCALE * (0.45 + u);
        m.scale.set(rad, rad, rad);
        m.material.opacity = 1 - u;
        m.material.color.set(f.col || '#ffb347');
        if (ri <= q.boom) {
          const L = boomLights[ri - 1];
          L.intensity = (1 - u) * 18;
          L.position.set(w.x, 1.2, w.z);
          L.color.set(f.col || '#ffaa44');
        }
      } else if (f.k === 'beam' && bi < beams.length) {
        const a = worldOf(f.x1, f.y1, game.wallY);
        const b = worldOf(f.x2, f.y2, game.wallY);
        const m = beams[bi++];
        orient(m, tmp.set(a.x, 0.9, a.z), tmp2.set(b.x, 0.9, b.z), 0.045 * (1 - f.t / f.life) + 0.02);
        m.material.color.set(f.col || '#f472b6');
        m.material.opacity = 1 - f.t / f.life;
      } else if (f.k === 'zap' && f.pts) {
        for (let p = 1; p < f.pts.length && zi < zaps.length; p++) {
          const a = worldOf(f.pts[p - 1][0], f.pts[p - 1][1], game.wallY);
          const b = worldOf(f.pts[p][0], f.pts[p][1], game.wallY);
          const m = zaps[zi++];
          orient(m, tmp.set(a.x, 0.95, a.z), tmp2.set(b.x, 0.95, b.z), 0.05);
          m.material.color.set(f.col || '#c4b5ff');
          m.material.opacity = 1 - f.t / f.life;
        }
      } else if (f.k === 'hit') {
        // sparks already cover hits
      }
    }
    for (const b of game.blobs || []) {
      if (ri >= rings.length) break;
    }
    // flame cones from firing turrets
    if ((game.fxLevel ?? 2) > 0 && game.slots) {
      for (let i = 0; i < game.slots.length && fi < flames.length; i++) {
        const s = game.slots[i];
        if (!s || s.kick < 0.35) continue;
        const tier = game.tiers[s.lv];
        if (!tier || tier.kind !== 'flame') continue;
        const p = game.slotPos(i);
        const w = worldOf(p.x, p.y, game.wallY);
        const dx = Math.cos(s.ang), dy = Math.sin(s.ang);
        const m = flames[fi++];
        m.visible = true;
        m.position.set(w.x + dx * 0.9, 0.7, w.z - dy * 0.9);
        tmp.set(dx, 0.05, -dy).normalize();
        m.quaternion.setFromUnitVectors(yAxis, tmp);
        m.scale.setScalar(0.7 + s.kick);
        m.material.opacity = 0.45 + s.kick * 0.4;
      }
    }
    for (let i = ri; i < rings.length; i++) rings[i].visible = false;
    for (let i = bi; i < beams.length; i++) beams[i].visible = false;
    for (let i = zi; i < zaps.length; i++) zaps[i].visible = false;
    for (let i = fi; i < flames.length; i++) flames[i].visible = false;
    for (let i = ri; i < boomLights.length; i++) boomLights[i].intensity = 0;

    // muzzle lights
    mi = 0;
    if (q.muzzle > 0 && game.slots && (game.fxLevel ?? 2) > 0) {
      for (let i = 0; i < game.slots.length && mi < q.muzzle; i++) {
        const s = game.slots[i];
        if (!s || s.kick < 0.5) continue;
        const slot = slotGroups[i];
        const flash = slot.model && slot.model.getObjectByName('muzzle');
        const L = muzzleLights[mi++];
        if (flash) {
          flash.getWorldPosition(L.position);
          const tier = game.tiers[s.lv];
          L.color.set(tier ? tier.col : '#fff1c4');
          L.intensity = s.kick * 14;
        }
      }
    }
    for (let i = mi; i < muzzleLights.length; i++) muzzleLights[i].intensity = 0;

    const parts = game.parts || [];
    const pn = Math.min(parts.length, 400);
    for (let i = 0; i < pn; i++) {
      const p = parts[i];
      const w = worldOf(p.x, p.y, game.wallY);
      const a = Math.max(0, 1 - p.t / p.life);
      sparkPos[i * 3] = w.x;
      sparkPos[i * 3 + 1] = 0.4 + a * 0.8 + (p.g ? (1 - a) * 0.6 : 0);
      sparkPos[i * 3 + 2] = w.z;
      color.set(p.col || '#fff');
      sparkCol[i * 3] = color.r * a;
      sparkCol[i * 3 + 1] = color.g * a;
      sparkCol[i * 3 + 2] = color.b * a;
    }
    sparkGeo.setDrawRange(0, pn);
    sparkGeo.attributes.position.needsUpdate = true;
    sparkGeo.attributes.color.needsUpdate = true;

    // drops
    const drops = game.drops || [];
    for (let i = 0; i < 8; i++) {
      const d = drops[i];
      if (!d || d.dead) {
        dummy.position.set(0, -30, 0);
        dummy.scale.set(0.01, 0.01, 0.01);
      } else {
        const w = worldOf(d.x, d.y, game.wallY);
        dummy.position.set(w.x, 1.1, w.z);
        dummy.scale.set(1, 1, 1);
      }
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      dropPick.setMatrixAt(i, dummy.matrix);
    }
    dropPick.instanceMatrix.needsUpdate = true;
    dropPick.count = Math.max(1, Math.min(8, drops.length));
  }

  const dropMeshes = [];
  const crateMat = std(0xb7791f, 0.6, 0.15);
  const chuteMat = new THREE.MeshBasicMaterial({ color: 0xe8eef2, side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.42), crateMat);
    const chute = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.28, 6), chuteMat);
    chute.position.y = 0.85;
    g.add(crate, chute);
    g.visible = false;
    scene.add(g);
    dropMeshes.push(g);
  }

  const acidMat = new THREE.MeshStandardMaterial({ color: 0xd9f99d, emissive: 0x88aa22, emissiveIntensity: 0.6, roughness: 0.35 });
  const acids = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 7, 6), acidMat);
    m.visible = false;
    scene.add(m);
    acids.push(m);
  }
  function syncDrops(game) {
    const drops = game.drops || [];
    const blobs = game.blobs || [];
    for (let i = 0; i < acids.length; i++) {
      const b = blobs[i];
      const m = acids[i];
      if (!b || b.dead) { m.visible = false; continue; }
      const w = worldOf(b.x, b.y, game.wallY);
      const span = Math.max(1, (b.ty || b.y) - (b.sy || b.y));
      const u = clamp((b.y - (b.sy || b.y)) / span, 0, 1);
      m.visible = true;
      m.position.set(w.x, 0.4 + Math.sin(u * Math.PI) * 1.5, w.z);
    }
    for (let i = 0; i < dropMeshes.length; i++) {
      const d = drops[i];
      const m = dropMeshes[i];
      if (!d || d.dead) { m.visible = false; continue; }
      const w = worldOf(d.x, d.y, game.wallY);
      m.visible = true;
      m.position.set(w.x, 0.7 + Math.sin(api.clock * 3 + i) * 0.08, w.z);
      m.rotation.y = api.clock * 0.6 + i;
    }
  }

  function syncLights(game) {
    const wp = game.info && game.info.waves > 1 ? clamp((Math.max(game.wave, 1) - 1) / (game.info.waves - 1), 0, 1) : 0;
    const wantDawn = (game.over && game.wall > 0) || (game.state === 'end' && game.wall > 0) ? 1 : 0;
    api.dawn += ((game.state === 'idle' ? 0 : wantDawn) - api.dawn) * 0.03;
    api.nightAmt = (game.state === 'idle' ? 0.2 : wp) * (1 - api.dawn);
    const n = Math.min(0.5, api.nightAmt);
    skyMat.uniforms.uTop.value.set('#152033').lerp(nightColTop, n * 0.85).lerp(dawnTop, api.dawn);
    skyMat.uniforms.uHor.value.set('#e07a3c').lerp(nightHor, n * 0.4).lerp(dawnHor, api.dawn);
    skyMat.uniforms.uTime.value = api.clock;
    skyMat.uniforms.uNight.value = 0.28 + n * 0.45;
    skyMat.uniforms.uDawn.value = api.dawn;
    skyMat.uniforms.uSun.value.set(-0.45, 0.18 + (1 - n) * 0.12, -0.2);
    sun.intensity = 2.05 - n * 0.25 + api.dawn * 0.35;
    sun.position.set(-6, 15, -6);
    sun.color.set('#d7e4f8');
    rim.intensity = 1.35 + n * 0.55;
    rim.color.set('#ff8a3a');
    fill.intensity = 0.7;
    fill.color.set('#9eb6d8');
    hemi.intensity = 0.78 + api.dawn * 0.15;
    hemi.color.set('#8eabcc');
    hemi.groundColor.set('#3a2c24');
    amb.intensity = 0.28;
    renderer.toneMappingExposure = 0.9 + api.dawn * 0.08 - n * 0.04 + Math.min(game.bossFlash || 0, 1) * 0.06;
    gradeMat.uniforms.uGain.value.setRGB(1.04, 1.0, 0.96);
    if (api._blood) {
      for (const b of api._blood) {
        if (b.life <= 0) continue;
        b.life -= api.dt || 0.016;
        b.m.material.opacity = Math.max(0, b.life / 3.4) * 0.82;
        if (b.life <= 0) b.m.visible = false;
      }
    }
  }

  function syncDust() {
    dust.visible = false;
    set.update(api.clock, Math.min(0.55, api.nightAmt || 0));
  }

  function fitFov() {
    const aspect = camera.aspect || 0.56;
    return aspect >= 0.52 ? 48 : 48 + (0.52 - aspect) * 40;
  }
  function updateCamera(game) {
    const fov = fitFov();
    if (game.state === 'idle') {
      const a = api.clock * 0.16;
      camera.position.set(Math.sin(a) * 2.4, 6.4, -0.6);
      camera.lookAt(Math.sin(a) * 0.25, 1.35, 8.2);
      camera.fov = 40;
      camera.updateProjectionMatrix();
      return;
    }
    const introT = game.intro > 0 ? clamp(game.intro / 1.5, 0, 1) : 0;
    const k = smooth(introT);
    const playP = tmp.set(0, 11.4, -14.6);
    const heroP = tmp2.set(1.8, 8.2, -3.4);
    const pos = camPos.lerpVectors(playP, heroP, k);
    const playL = new THREE.Vector3(0, 0.22, 0.35);
    const heroL = new THREE.Vector3(0, 1.3, 7.2);
    const look = camLook.lerpVectors(playL, heroL, k);
    const wantBoss = (game.bossFlash || 0) > 0.12 || (game.bossHold || 0) > 0 ? 1 : 0;
    api.bossMix = (api.bossMix || 0) + (wantBoss - (api.bossMix || 0)) * Math.min(1, (api.dt || 0.016) * 1.35);
    if (api.bossMix > 0.01) {
      const boss = (game.zs || []).find(z => z.t === 'boss' && !z.dead);
      if (boss) {
        const w = worldOf(boss.x, boss.y, game.wallY);
        const bp = finLook.set(w.x * 0.35, 5.6, w.z - 5.2);
        pos.lerp(bp, api.bossMix * 0.72);
        look.lerp(tmp2.set(w.x, 1.8, w.z), api.bossMix * 0.8);
      }
    }
    const fin = game.finale > 0 ? clamp(game.finale / 0.8, 0, 1) : 0;
    if (fin > 0 && game.finaleX != null) {
      const f = worldOf(game.finaleX, game.finaleY, game.wallY);
      look.lerp(new THREE.Vector3(f.x, 1.4, f.z), fin * 0.7);
    }
    const breathe = (game.fxLevel ?? 2) > 0 && game.state !== 'paused' ? Math.sin(api.clock * 0.6) * 0.04 : 0;
    pos.y += breathe;
    const sh = (game.fxLevel ?? 2) >= 2 ? (game.shake || 0) : 0;
    pos.x += (Math.random() - 0.5) * sh * 0.07 + (game.kickX || 0) * 0.04;
    pos.y += (Math.random() - 0.5) * sh * 0.04;
    camera.position.copy(pos);
    camera.lookAt(look);
    camera.rotation.z += api.bossMix * 0.03 + (game.kickX || 0) * 0.005;
    camera.fov = fov - api.bossMix * 6 - fin * 4;
    camera.updateProjectionMatrix();
  }

  function drawOverlay(game) {
    const ctx = octx;
    if (!ctx) return;
    const w = overlay.width, h = overlay.height;
    ctx.clearRect(0, 0, w, h);
    const dpr = api.od || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cw = api.cssW, ch = api.cssH;
    const project = (x, y, lift) => {
      const wp = worldOf(x, y, game.wallY);
      tmp.set(wp.x, lift, wp.z).project(camera);
      return { x: (tmp.x * 0.5 + 0.5) * cw, y: (-tmp.y * 0.5 + 0.5) * ch, z: tmp.z };
    };
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const z of game.zs) {
      if (z.dead || z.hp >= z.max) continue;
      const lift = z.t === 'boss' ? 4.6 : (z.t === 'brute' || z.t === 'bloater' ? 3.4 : 2.45);
      const p = project(z.x, z.y, lift);
      if (p.z > 1) continue;
      const bw = z.t === 'boss' ? 70 : Math.max(22, z.r * 1.3);
      ctx.fillStyle = 'rgba(20,6,6,0.8)';
      ctx.fillRect(p.x - bw / 2, p.y, bw, 4);
      ctx.fillStyle = z.t === 'boss' ? '#facc15' : '#ef4444';
      ctx.fillRect(p.x - bw / 2, p.y, bw * Math.max(0, z.hp) / z.max, 4);
    }
    for (const d of game.drops || []) {
      if (d.dead) continue;
      const p = project(d.x, d.y, 1.6);
      ctx.font = '800 11px Russo One, system-ui, sans-serif';
      ctx.fillStyle = '#ffd36b';
      ctx.fillText('TAP', p.x, p.y);
    }
    if (game.combo >= 10) {
      const p = project(70, game.wallY, 2.2);
      ctx.font = '700 14px Russo One, system-ui, sans-serif';
      ctx.fillStyle = '#ffe08a';
      ctx.textAlign = 'left';
      ctx.fillText('COMBO ×' + (game.comboMult ? game.comboMult().toFixed(1) : ''), 16, 78);
      ctx.textAlign = 'center';
    }
    for (const p of game.pops || []) {
      const life = p.life || 0.85;
      const u = Math.min(1, p.t / 0.14);
      const ease = 1 - Math.pow(1 - u, 3);
      const s = (p.size || 16) * (0.7 + 0.34 * ease);
      const fadeStart = life * 0.55;
      ctx.globalAlpha = p.t < fadeStart ? 1 : Math.max(0, 1 - (p.t - fadeStart) / (life - fadeStart));
      const at = project(p.x, p.y, 1.3);
      ctx.font = `700 ${s | 0}px Russo One, system-ui, sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.72)';
      ctx.strokeText(p.txt, at.x, at.y);
      ctx.fillStyle = p.col || '#fff';
      ctx.fillText(p.txt, at.x, at.y);
    }
    ctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  function gradePass(game) {
    const q = api.q;
    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);
    if (q.bloom) {
      quad.material = postMat;
      postMat.uniforms.tDiffuse.value = rt.texture;
      renderer.setRenderTarget(rtA);
      renderer.render(quadScene, quadCam);
      blurMat.uniforms.tDiffuse.value = rtA.texture;
      blurMat.uniforms.uDir.value.set(1 / rtA.width, 0);
      quad.material = blurMat;
      renderer.setRenderTarget(rtB);
      renderer.render(quadScene, quadCam);
      blurMat.uniforms.tDiffuse.value = rtB.texture;
      blurMat.uniforms.uDir.value.set(0, 1 / rtB.height);
      renderer.setRenderTarget(rtA);
      renderer.render(quadScene, quadCam);
      gradeMat.uniforms.tBloom.value = rtA.texture;
      gradeMat.uniforms.uBloom.value = 0.55;
    } else {
      gradeMat.uniforms.uBloom.value = 0;
    }
    gradeMat.uniforms.tDiffuse.value = rt.texture;
    const flash = (game.hitStop || 0) > 0.045 ? 0.16 : ((game.bossFlash || 0) > 0.95 ? 0.22 : 0);
    gradeMat.uniforms.uFlash.value = flash;
    const veil = game.veil || 0;
    gradeMat.uniforms.uWashAmt.value = Math.min(0.5, veil);
    if (game.frenzy > 0) {
      gradeMat.uniforms.uWash.value.setRGB(0.7, 0.2, 0.45);
      gradeMat.uniforms.uWashAmt.value = Math.max(gradeMat.uniforms.uWashAmt.value, 0.08);
    } else if (String(game.veilCol || '').indexOf('170') === 0) {
      gradeMat.uniforms.uWash.value.setRGB(0.9, 0.7, 0.3);
    } else {
      gradeMat.uniforms.uWash.value.setRGB(0.55, 0.08, 0.05);
    }
    gradeMat.uniforms.uVignette.value = 0.2 + (game.bossFlash || 0) * 0.08;
    quad.material = gradeMat;
    renderer.setRenderTarget(null);
    renderer.render(quadScene, quadCam);
  }

  api.pick = (e, game) => {
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    slotRay.setFromCamera(ndc, camera);
    dropRay.setFromCamera(ndc, camera);
    ray.setFromCamera(ndc, camera);
    const dh = dropRay.intersectObject(dropPick);
    let dropIndex = -1;
    if (dh.length && game.drops && game.drops[dh[0].instanceId] && !game.drops[dh[0].instanceId].dead) dropIndex = dh[0].instanceId;
    const sh = slotRay.intersectObject(slotPick);
    const slot = sh.length ? sh[0].instanceId : -1;
    const hit = new THREE.Vector3();
    let x = 200, y = game.wallY;
    if (ray.ray.intersectPlane(groundPlane, hit)) {
      const l = logicalOf(hit.x, hit.z, game.wallY);
      x = l.x; y = l.y;
    }
    if (slot >= 0) {
      const p = game.slotPos(slot);
      return { x: p.x, y: p.y, slot, dropIndex };
    }
    return { x, y, slot: -1, dropIndex };
  };

  function tickCasings(dt) {
    for (let i = casings.length - 1; i >= 0; i--) {
      const c = casings[i];
      c.life -= dt;
      c.vy -= 8 * dt;
      c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
      if (c.y < 0.06) { c.y = 0.06; c.vy *= -0.25; c.vx *= 0.5; c.vz *= 0.5; }
      if (c.life <= 0) casings.splice(i, 1);
    }
    const n = Math.min(casings.length, 40);
    casingMesh.count = n;
    for (let i = 0; i < n; i++) {
      const c = casings[i];
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set(c.life * 9, 0, c.life * 6);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      casingMesh.setMatrixAt(i, dummy.matrix);
    }
    if (n) casingMesh.instanceMatrix.needsUpdate = true;
  }

  api.frame = game => {
    renderer.info.reset();
    const now = performance.now();
    const dt = Math.min(0.05, (now - api.then) / 1000);
    api.then = now;
    api.dt = dt;
    api.rigged = cast.ready;
    if (game.state !== 'paused') api.clock += dt;
    if (!api.q) applyTier(api.tier);
    showBiome(game);
    syncWall(game);
    writeZombies(game);
    syncTurrets(game);
    syncShots(game);
    syncFx(game);
    syncDrops(game);
    syncLights(game);
    syncDust();
    tickCasings(dt);
    updateCamera(game);
    // boss entrance ring once
    if ((game.bossFlash || 0) > 1.05 && api._bossSeen < 1) {
      const boss = (game.zs || []).find(z => z.t === 'boss');
      if (boss) game.fx.push({ k: 'ring', x: boss.x, y: boss.y, r: 90, t: 0, life: 0.6, col: '#ffb347' });
    }
    api._bossSeen = game.bossFlash || 0;
    gradePass(game);
    drawOverlay(game);
    api.draws = renderer.info.render.calls;
    api.tris = renderer.info.render.triangles;
  };

  api.setQuality(api.locked ? api._autoTier : 'auto');
  layoutStatic();
  api.resize(400, 700);
  return api;
}
