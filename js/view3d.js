// Perspective battlefield. The sim stays in the old 400-wide board; this view only draws it.
import * as THREE from './vendor/three.module.js';
import { createCast } from './cast.js?v3';
import { createBoards } from './boards.js?v6';

const XSCALE = 11 / 400;
const FIELD = 18;
const MAX_Z = 72;
const SLOT_N = 15;

const QUAL = {
  low:    { dpr: 1,    bloom: false, bloomScale: 0.25, shadows: false, grass: 12, trees: 4,  rocks: 6,  dust: 16, fires: 1, muzzle: 0, boom: 0, cars: 3, tex: 512,  tongues: 2 },
  medium: { dpr: 1.1,  bloom: true,  bloomScale: 0.3,  shadows: false, grass: 36, trees: 7,  rocks: 10, dust: 36, fires: 2, muzzle: 2, boom: 1, cars: 4, tex: 512,  tongues: 3 },
  high:   { dpr: 1.35, bloom: true,  bloomScale: 0.4,  shadows: true,  grass: 72, trees: 10, rocks: 16, dust: 72, fires: 3, muzzle: 3, boom: 2, cars: 6, tex: 1024, tongues: 3 },
};

const BIOMES = [
  { id: 'ruins', ground: '#6d5e4e', path: '#51483e', grass: '#6a7a3c', leaf: '#3d6240', fog: '#2a2420', skyTop: '#24324e', skyHor: '#c46a3a', sun: '#ffc48a', hemi: '#ffb48a', hemiG: '#3a2c24', gain: [1.02, 0.96, 0.9], density: 0.004 },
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
  const zScale = FIELD / Math.max(520, wallY + 40);
  let z = (wallY - y) * zScale;
  if (z < 0) z *= 0.5;
  return { x: (x - 200) * XSCALE, z, zScale };
}
export function logicalOf(wx, wz, wallY) {
  const zScale = FIELD / Math.max(520, wallY + 40);
  let z = wz;
  if (z < 0) z /= 0.5;
  return { x: wx / XSCALE + 200, y: wallY - z / zScale };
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
  c *= uGain;
  float luma = dot(c, vec3(0.3, 0.55, 0.15));
  c += (c - vec3(luma)) * 0.1;
  c = mix(c, c * vec3(1.05, 0.98, 0.9), 0.25);
  c = mix(c, uWash, clamp(uWashAmt, 0.0, 0.55));
  float v = smoothstep(0.62, 1.2, length(vUv - 0.5));
  c *= 1.0 - v * uVignette;
  c += uFlash;
  gl_FragColor = vec4(max(c, 0.0), 1.0);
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
  gl_FragColor = vec4(c * smoothstep(0.58, 1.05, l), 1.0);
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
    const tint = biome.id === 'snow' ? '#8e98a2' : biome.id === 'marsh' ? '#2a342c' : biome.id === 'ash' ? '#32241c' : '#3a3e44';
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
    g.fillStyle = '#5a534c';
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
    g.fillStyle = glowOnly ? '#000' : (style === 2 ? '#3a342e' : '#564e46');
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
  renderer.toneMappingExposure = 1.15;
  renderer.setClearColor(0x07080c, 1);
  renderer.shadowMap.enabled = false;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  const cast = createCast(scene);
  const boards = createBoards(scene);
  scene.fog = new THREE.FogExp2(0x8a7260, 0.007);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.12, 90);
  scene.add(camera);

  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: new THREE.Color('#10182a') },
      uHor: { value: new THREE.Color('#c56a3a') },
      uSun: { value: new THREE.Vector3(-0.4, 0.5, 0.4) },
      uTime: { value: 0 }, uNight: { value: 0 }, uDawn: { value: 0 },
    },
    vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(40, 24, 16), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  camera.add(sky);

  const hemi = new THREE.HemisphereLight(0xd7e4ff, 0x8a6a48, 2.05);
  const amb = new THREE.AmbientLight(0xfff4e4, 0.72);
  const sun = new THREE.DirectionalLight(0xffe2b8, 5.1);
  sun.position.set(6, 14, -14);
  sun.castShadow = false;
  sun.shadow.mapSize.set(512, 512);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 60;
  sun.shadow.camera.left = sun.shadow.camera.bottom = -18;
  sun.shadow.camera.right = sun.shadow.camera.top = 18;
  sun.shadow.bias = -0.0006;
  const fill = new THREE.DirectionalLight(0xd5e4ff, 1.35);
  fill.position.set(-4, 7, 12);
  const rim = new THREE.DirectionalLight(0x9ecfff, 1.85);
  rim.position.set(7, 4, 14);
  scene.add(hemi, amb, sun, sun.target, fill, rim);
  sun.target.position.set(0, 0, 5);

  const groundMat = std(0xffffff, 1, 0.42);
  const bootGround = groundTexture(BIOMES[0], 512);
  groundMat.map = bootGround.map;
  groundMat.roughnessMap = bootGround.rough;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(48, 48), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, -2.4);
  ground.scale.set(0.4, 0.16, 1);
  ground.receiveShadow = true;
  scene.add(ground);
  const bunkerMat = std(0xffffff, 0.46, 0.55);
  bunkerMat.map = bunkerTexture();
  const bunker = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), bunkerMat);
  bunker.rotation.x = -Math.PI / 2;
  bunker.position.set(0, 0.025, -6.4);
  bunker.receiveShadow = true;
  scene.add(bunker);

  const grassMat = sway(std(0x5a6a34, 0.9, 0.0), 0.22);
  const grassGeo = new THREE.ConeGeometry(0.14, 0.46, 4);
  grassGeo.translate(0, 0.23, 0);
  const grass = new THREE.InstancedMesh(grassGeo, grassMat, 120);
  grass.frustumCulled = false;
  grass.receiveShadow = true;
  scene.add(grass);

  const trunkMat = std(0x3a2a1c, 0.9, 0.0);
  const leafMat = sway(std(0x2f4a30, 0.85, 0.0), 0.06);
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.14, 1.1, 5), trunkMat, 12);
  const crowns = new THREE.InstancedMesh(new THREE.ConeGeometry(0.62, 1.5, 6), leafMat, 12);
  trunks.frustumCulled = crowns.frustumCulled = false;
  trunks.castShadow = crowns.castShadow = true;
  scene.add(trunks, crowns);

  const rockMat = std(0x5a564e, 0.95, 0.05);
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.35, 0), rockMat, 24);
  rocks.frustumCulled = false;
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  scene.add(rocks);

  const concMat = std(0x6e6a64, 0.86, 0.04);
  const bagMat = std(0xffffff, 0.96, 0.0);
  bagMat.map = makeTex(128, 128, (g) => {
    g.fillStyle = '#8f8774';
    g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 3) {
      g.strokeStyle = y % 6 ? 'rgba(50,42,28,0.28)' : 'rgba(220,206,170,0.22)';
      g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke();
    }
    for (let x = 0; x < 128; x += 3) {
      g.strokeStyle = 'rgba(40,34,24,0.16)';
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke();
    }
    g.strokeStyle = '#5a5142';
    g.lineWidth = 1.4;
    g.setLineDash([3, 3]);
    g.strokeRect(10, 12, 108, 104);
    g.beginPath(); g.moveTo(64, 12); g.lineTo(64, 116); g.stroke();
    g.setLineDash([]);
  });
  const wallBlocks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.95, 0.42, 0.7), concMat, 16);
  const bagGeo = new THREE.SphereGeometry(0.2, 8, 6);
  bagGeo.scale(1.35, 0.48, 0.72);
  const wallBags = new THREE.InstancedMesh(bagGeo, bagMat, 40);
  const wireMat = std(0x2a2e32, 0.35, 0.85);
  const wire = new THREE.InstancedMesh(new THREE.TorusGeometry(0.16, 0.012, 4, 8), wireMat, 24);
  wallBlocks.frustumCulled = wallBags.frustumCulled = wire.frustumCulled = false;
  wallBlocks.castShadow = wallBags.castShadow = true;
  wallBlocks.receiveShadow = wallBags.receiveShadow = true;
  scene.add(wallBlocks, wallBags, wire);

  const city = new THREE.Group();
  city.visible = false;
  scene.add(city);
  const skylineMat = new THREE.MeshBasicMaterial({ color: 0x2c384c });
  const skyline = new THREE.Group();
  scene.add(skyline);

  const carMat = std(0x3a342e, 0.86, 0.18);
  const wheel = new THREE.CylinderGeometry(0.22, 0.22, 0.14, 8);
  wheel.rotateZ(Math.PI / 2);
  const carGeo = mergeGeos([
    tagged(new THREE.BoxGeometry(1.15, 0.32, 2.5), 0, 0, 0.38, 0),
    tagged(new THREE.BoxGeometry(1.0, 0.38, 1.15), 0, 0, 0.7, -0.15),
    tagged(new THREE.BoxGeometry(1.05, 0.08, 0.9), 0, 0, 0.58, 0.85),
    tagged(wheel, 0, -0.55, 0.22, 0.75),
    tagged(wheel, 0, 0.55, 0.22, 0.75),
    tagged(wheel, 0, -0.55, 0.22, -0.75),
    tagged(wheel, 0, 0.55, 0.22, -0.75),
  ]);
  const cars = new THREE.InstancedMesh(carGeo, carMat, 6);
  cars.visible = false;
  cars.frustumCulled = false;
  cars.castShadow = true;
  scene.add(cars);
  const jerseyGeo = new THREE.CylinderGeometry(0.2, 0.36, 1.35, 5);
  jerseyGeo.rotateZ(Math.PI / 2);
  const jersey = new THREE.InstancedMesh(jerseyGeo, std(0x4a4844, 0.9, 0.05), 8);
  jersey.frustumCulled = false;
  scene.add(jersey);
  const lamps = [];
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.4, 6), std(0x2a2e32, 0.4, 0.7));
    pole.position.y = 1.2;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffb25a, emissiveIntensity: 1.1, roughness: 0.3 }));
    head.position.y = 2.45;
    const light = new THREE.PointLight(0xffc48a, 0, 8, 2);
    light.position.y = 2.3;
    g.add(pole, head, light);
    scene.add(g);
    lamps.push({ g, light });
  }
  const bgTex = new THREE.TextureLoader().load(new URL('../assets/img/bg.webp', import.meta.url).href);
  bgTex.colorSpace = THREE.SRGBColorSpace;
  bgTex.repeat.set(1, 1);
  bgTex.offset.set(0, 0);
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), new THREE.MeshBasicMaterial({ map: bgTex, toneMapped: false, fog: false }));
  backdrop.position.set(0, 3.1, 4.6);
  backdrop.rotation.y = Math.PI;
  backdrop.material.color.setRGB(1.22, 1.14, 1.05);
  scene.add(backdrop);

  const flameMat = new THREE.SpriteMaterial({
    map: makeTex(64, 96, (g) => {
      const r = g.createRadialGradient(32, 62, 2, 32, 58, 34);
      r.addColorStop(0, 'rgba(255,244,200,0.95)');
      r.addColorStop(0.28, 'rgba(255,150,40,0.75)');
      r.addColorStop(0.62, 'rgba(160,30,8,0.28)');
      r.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 96);
    }),
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const smokeMat = new THREE.SpriteMaterial({ map: softTex(), transparent: true, depthWrite: false, opacity: 0.32, color: 0x5c5854 });
  const fires = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    const tongues = [];
    for (let k = 0; k < 3; k++) {
      const s = new THREE.Sprite(flameMat.clone());
      s.position.set((k - 1) * 0.08, 0.42 + k * 0.28, 0);
      s.scale.set(0.55 - k * 0.08, 0.72 - k * 0.1, 1);
      g.add(s);
      tongues.push(s);
    }
    const smoke = new THREE.Sprite(smokeMat.clone());
    smoke.position.y = 1.35;
    smoke.scale.set(1.5, 1.8, 1);
    const light = new THREE.PointLight(0xff7a30, 0, 7.5, 2);
    light.position.y = 0.55;
    g.add(smoke, light);
    scene.add(g);
    fires.push({ g, tongues, smoke, light });
  }

  const fogTex = softTex();
  const fogMat = new THREE.MeshBasicMaterial({ map: fogTex, transparent: true, opacity: 0.18, depthWrite: false, color: 0xc8d0d8 });
  const fogCards = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.2), fogMat);
    m.position.set((i - 1.5) * 3.2, 0.7, 4 + i * 2.5);
    scene.add(m);
    fogCards.push(m);
  }
  const groundFog = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(18, 3.2), new THREE.MeshBasicMaterial({ map: fogTex, transparent: true, depthWrite: false, opacity: 0.2, color: 0xd2c2b0 }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(0, 0.18, 9 + i * 3.2);
    scene.add(m);
    groundFog.push(m);
  }

  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(160 * 3);
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xe7d7c0, size: 0.06, transparent: true, opacity: 0.45, depthWrite: false, sizeAttenuation: true }));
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
    const col = new THREE.Color(tier.col || '#9aa5b1');
    const metal = std(0xd5dde6, 0.38, 0.62);
    metal.userData.role = 'metal';
    metalMats.push(metal);
    const accent = std(col, 0.34, 0.5);
    accent.emissive = col.clone();
    accent.emissiveIntensity = lv >= 7 ? 0.75 : 0.32;
    const dark = std(0x17191e, 0.55, 0.4);
    const root = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.58, 0.28, 10), metal);
    base.position.y = 0.16;
    base.castShadow = true;
    const skirt = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.045, 6, 16), accent);
    skirt.rotation.x = Math.PI / 2;
    skirt.position.y = 0.3;
    const cheekL = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.32, 7), dark);
    cheekL.rotation.x = Math.PI / 2;
    cheekL.position.set(-0.2, 0.44, 0.04);
    const cheekR = cheekL.clone();
    cheekR.position.x = 0.2;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.12, 8), accent);
    collar.position.y = 0.28;
    collar.castShadow = true;
    const yoke = new THREE.Group();
    yoke.name = 'yoke';
    yoke.position.y = 0.42;
    const housing = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), metal);
    housing.scale.set(1.05, 0.7, 1.25);
    housing.position.set(0, 0.06, -0.04);
    housing.castShadow = true;
    yoke.add(housing);
    const recoil = new THREE.Group();
    recoil.name = 'recoil';
    const kind = tier.kind;
    const len = 0.42 + Math.min(lv, 8) * 0.055;
    const muzzle = new THREE.Object3D();
    muzzle.name = 'muzzle';
    if (kind === 'tesla') {
      for (let i = 0; i < 4; i++) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.16 + i * 0.01, 0.03, 6, 10), accent);
        coil.rotation.x = Math.PI / 2;
        coil.position.y = 0.05 + i * 0.12;
        recoil.add(coil);
      }
      muzzle.position.y = 0.58;
    } else if (kind === 'flame') {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.36, 8), dark);
      tank.rotation.z = Math.PI / 2;
      tank.position.set(-0.22, 0.02, -0.05);
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.14, 0.62, 7), metal);
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.z = 0.32;
      recoil.add(tank, nozzle);
      muzzle.position.z = 0.66;
    } else if (kind === 'mortar') {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.7, 8), dark);
      tube.rotation.x = Math.PI / 2 - 0.9;
      tube.position.set(0, 0.18, 0.12);
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.06, 8), metal);
      recoil.add(tube, plate);
      muzzle.position.set(0, 0.45, 0.28);
    } else {
      const barrels = (kind === 'shot') ? 1 : (lv === 3 || lv === 4 ? 2 : (lv >= 12 ? 3 : 1));
      const wide = kind === 'shot' ? 0.16 : 0.07;
      for (let b = 0; b < barrels; b++) {
        const off = (b - (barrels - 1) / 2) * 0.16;
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(wide * 0.42, wide * 0.62, len, 10), lv >= 8 ? accent : dark);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(off, 0.02, len * 0.35);
        recoil.add(barrel);
      }
      if (lv >= 5 && kind !== 'laser') {
        const box = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.26, 7), dark);
        box.rotation.z = Math.PI / 2;
        box.position.set(0.2, -0.02, -0.05);
        recoil.add(box);
      }
      if (kind === 'laser' || lv >= 12) {
        const core = new THREE.Mesh(new THREE.OctahedronGeometry(lv >= 12 ? 0.16 : 0.1), accent);
        core.position.set(0, 0.16, 0.05);
        recoil.add(core);
      }
      muzzle.position.z = len * 0.72;
    }
    const flash = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), flashMat);
    flash.name = 'flash';
    flash.visible = false;
    muzzle.add(flash);
    recoil.add(muzzle);
    yoke.add(recoil);
    root.add(base, skirt, cheekL, cheekR, collar, yoke);
    root.userData.lv = lv;
    return root;
  }

  const pads = [];
  const padTex = makeTex(128, 128, (g) => {
    g.fillStyle = '#3a4048';
    g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 300; i++) {
      g.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`;
      g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
    }
    g.strokeStyle = '#1c242c';
    g.lineWidth = 10;
    g.beginPath(); g.arc(64, 64, 58, 0, 7); g.stroke();
    g.strokeStyle = '#8a8470';
    g.lineWidth = 3;
    g.beginPath(); g.arc(64, 64, 50, 0, 7); g.stroke();
    g.fillStyle = '#4a515a';
    g.beginPath(); g.arc(64, 64, 48, 0, 7); g.fill();
    g.fillStyle = '#23282e';
    for (const [x, y] of [[64, 30], [64, 98], [30, 64], [98, 64]]) { g.beginPath(); g.arc(x, y, 2.4, 0, 7); g.fill(); }
  });
  const padGeo = new THREE.CylinderGeometry(0.72, 0.8, 0.16, 10);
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

  const barBg = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.08, 0.08), new THREE.MeshBasicMaterial({ color: 0x140c0c }));
  const barFg = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.08, 0.08), new THREE.MeshBasicMaterial({ color: 0x4ade80 }));
  barBg.position.set(0, 1.45, -0.15);
  barFg.position.set(0, 1.45, -0.12);
  scene.add(barBg, barFg);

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
  const lookA = new THREE.Vector3(0, 0.35, 0.15);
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
    renderer.shadowMap.needsUpdate = true;
    grass.count = api.q.grass;
    trunks.count = crowns.count = api.q.trees;
    rocks.count = api.q.rocks;
    cars.count = api.q.cars;
    if (api.biome) {
      const b = BIOMES.find(x => x.id === api.biome) || BIOMES[0];
      const gkey = b.id + ':' + api.q.tex;
      if (!api.gtex) api.gtex = {};
      if (!api.gtex[gkey]) api.gtex[gkey] = groundTexture(b, api.q.tex);
      groundMat.map = api.gtex[gkey].map;
      groundMat.roughnessMap = api.gtex[gkey].rough;
      groundMat.needsUpdate = true;
    }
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
    const q = api.q;
    const d = dummy;
    for (let i = 0; i < q.grass; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const lane = 5.1 + (i % 5) * 0.45;
      d.position.set(side * lane, 0, -1 + (i * 1.7) % 18);
      d.rotation.set(0, i, 0);
      const s = 0.7 + (i % 5) * 0.18;
      d.scale.set(s, 0.6 + (i % 4) * 0.25, s);
      d.updateMatrix();
      grass.setMatrixAt(i, d.matrix);
    }
    grass.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < q.trees; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (7.2 + (i % 3) * 0.8);
      const z = -1 + (i * 2.4) % 18;
      d.position.set(x, 0.55, z);
      d.rotation.set(0, 0, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      trunks.setMatrixAt(i, d.matrix);
      d.position.set(x, 1.55, z);
      d.scale.set(1, 0.85 + (i % 3) * 0.2, 1);
      d.updateMatrix();
      crowns.setMatrixAt(i, d.matrix);
    }
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < q.rocks; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      d.position.set(side * (4.2 + (i % 5) * 0.7), 0.12, (i * 1.9) % 18 - 1);
      d.rotation.set(i, i * 0.7, i * 0.2);
      const s = 0.35 + (i % 4) * 0.22;
      d.scale.set(s, s * 0.7, s * 1.1);
      d.updateMatrix();
      rocks.setMatrixAt(i, d.matrix);
    }
    rocks.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 16; i++) {
      const x = -6.4 + i * 0.85;
      d.position.set(x, 0.28, 0);
      d.rotation.set(0, 0, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      wallBlocks.setMatrixAt(i, d.matrix);
    }
    wallBlocks.instanceMatrix.needsUpdate = true;
    if (!city.children.length) {
      const faces = [0, 1, 2].map(style => {
        const pack = facadeStyle(style);
        const mat = std(0xffffff, 0.82, 0.06);
        mat.map = pack.color;
        mat.emissiveMap = pack.glow;
        mat.emissive = new THREE.Color('#ffd2a4');
        mat.emissiveIntensity = style === 2 ? 0.25 : 0.7;
        return mat;
      });
      const specs = [
        { x: -4.7, z: 4.4, w: 2.4, d: 1.7, h: 2.2, face: 1, roof: 'break' },
        { x: 4.9, z: 5.6, w: 1.5, d: 1.5, h: 5.4, face: 0, roof: 'ant' },
        { x: -5.1, z: 9.2, w: 1.8, d: 1.6, h: 3.6, face: 2, roof: 'tank' },
        { x: 5.2, z: 10.8, w: 2.2, d: 1.8, h: 2.8, face: 1, roof: 'break' },
        { x: -4.5, z: 14.2, w: 2.6, d: 1.9, h: 4.2, face: 0, roof: 'tank' },
        { x: 4.7, z: 15.4, w: 1.4, d: 1.4, h: 6.2, face: 2, roof: 'ant' },
        { x: -5.3, z: 18.5, w: 2.0, d: 1.7, h: 3.1, face: 1, roof: 'break' },
        { x: 0.4, z: 20.5, w: 3.2, d: 2.0, h: 7.1, face: 0, roof: 'ant' },
      ];
      for (const s of specs) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), faces[s.face]);
        body.position.y = s.h / 2;
        body.castShadow = true;
        g.add(body);
        if (s.roof === 'tank') {
          const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.36, 8), std(0x5a646e, 0.45, 0.65));
          tank.position.set(s.w * 0.12, s.h + 0.2, 0);
          g.add(tank);
        } else if (s.roof === 'ant') {
          const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 1.1, 4), std(0x22262c, 0.4, 0.7));
          mast.position.set(0, s.h + 0.55, 0);
          const dish = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.04, 0.22), std(0x3a4048, 0.4, 0.5));
          dish.position.set(0.1, s.h + 0.95, 0);
          g.add(mast, dish);
        } else {
          const lip = new THREE.Mesh(new THREE.BoxGeometry(s.w * 0.45, 0.28, 0.14), std(0x6a6560, 0.9, 0.02));
          lip.position.set(-s.w * 0.18, s.h + 0.08, s.d * 0.35);
          lip.rotation.z = 0.22;
          g.add(lip);
        }
        g.position.set(s.x, 0, s.z);
        city.add(g);
      }
      const far = [[-12, 3.2], [-7, 5.5], [-2, 4.1], [3, 6.4], [8, 3.6], [12, 5.1], [0, 7.4]];
      far.forEach(([x, h], i) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(2.2 + (i % 3), h, 1.4), skylineMat);
        m.position.set(x, h / 2, 24);
        skyline.add(m);
      });
    }
    const cspecs = [[-1.7, 2.6, 0.35, 1], [1.85, 5.4, -0.5, 1.05], [-1.45, 8.6, 0.15, 0.95], [1.7, 11.8, 2.5, 1.05], [-1.9, 15.2, -0.2, 0.9], [1.35, 7.2, 1.1, 0.85]];
    for (let i = 0; i < 6; i++) {
      const [x, z, rot, sc] = cspecs[i];
      d.position.set(x, 0, z);
      d.rotation.set(0, rot, (i % 2) * 0.08);
      d.scale.setScalar(sc);
      d.updateMatrix();
      cars.setMatrixAt(i, d.matrix);
    }
    cars.instanceMatrix.needsUpdate = true;
    const bars = [[-3.1, 3.2], [3.1, 4.4], [-3.15, 8.8], [3.15, 9.6], [-3.05, 13.5], [3.2, 14.2], [-2.9, 6.1], [2.95, 16.4]];
    for (let i = 0; i < 8; i++) {
      d.position.set(bars[i][0], 0.32, bars[i][1]);
      d.rotation.set(0, i % 2 ? 0.15 : -0.1, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      jersey.setMatrixAt(i, d.matrix);
    }
    jersey.instanceMatrix.needsUpdate = true;
    const lampAt = [[-3.4, 2.2], [3.4, 6.5], [-3.5, 11], [3.45, 15]];
    for (let i = 0; i < lamps.length; i++) lamps[i].g.position.set(lampAt[i][0], 0, lampAt[i][1]);
    const burn = [[-1.7, 2.6], [1.85, 5.4], [1.7, 11.8]];
    for (let i = 0; i < fires.length && i < burn.length; i++) {
      fires[i].g.position.set(burn[i][0], 0.4, burn[i][1]);
    }
  }

  function showBiome(game) {
    const idx = ((game.N || 1) - 1) % BIOMES.length;
    const b = BIOMES[idx];
    if (api.biome === b.id) return;
    api.biome = b.id;
    const tex = (api.q && api.q.tex) || 512;
    const gkey = b.id + ':' + tex;
    if (!api.gtex) api.gtex = {};
    if (!api.gtex[gkey]) api.gtex[gkey] = groundTexture(b, tex);
    groundMat.map = api.gtex[gkey].map;
    groundMat.roughnessMap = api.gtex[gkey].rough;
    groundMat.needsUpdate = true;
    grassMat.color.set(b.grass);
    leafMat.color.set(b.leaf);
    scene.fog.color.set(b.fog);
    scene.fog.density = b.density;
    hemi.color.set(b.hemi);
    hemi.groundColor.set(b.hemiG);
    sun.color.set(b.sun);
    api.biomeGain = b.gain;
    api.biomeSky = b;
    cars.visible = false;
    fogMat.color.set(b.id === 'snow' ? 0xf4f7fb : b.id === 'ash' ? 0x6a4030 : 0xc8d0d8);
  }

  function syncWall(game) {
    const pct = game.wallMax > 0 ? game.wall / game.wallMax : 1;
    const tint = game.wallTint ? new THREE.Color(game.wallTint) : null;
    for (let i = 0; i < 16; i++) {
      const broken = pct < ((i % 5) + 1) * 0.16;
      const x = -6.4 + i * 0.85;
      dummy.position.set(x, broken ? 0.12 : 0.28, broken ? 0.06 : 0);
      dummy.rotation.set(broken ? 0.2 : 0, 0, broken ? 0.15 : 0);
      dummy.scale.set(1, broken ? 0.55 : 1, 1);
      dummy.updateMatrix();
      wallBlocks.setMatrixAt(i, dummy.matrix);
    }
    for (let i = 0; i < 40; i++) {
      const col = i % 20;
      const row = (i / 20) | 0;
      const broken = pct < ((col % 5) + 1) * 0.16;
      const x = -6.2 + col * 0.65;
      dummy.position.set(x + (row ? 0.16 : 0), (broken ? 0.32 : 0.58) + row * 0.22, row ? 0.08 : -0.06);
      dummy.rotation.set(broken ? 0.8 : 0.08, col * 0.35, broken ? 0.4 : (col % 2 ? 0.12 : -0.08));
      dummy.scale.set(0.95 + (col % 3) * 0.06, broken ? 0.7 : 1, 1);
      dummy.updateMatrix();
      wallBags.setMatrixAt(i, dummy.matrix);
    }
    for (let i = 0; i < 24; i++) {
      const broken = pct < ((i % 5) + 1) * 0.18;
      dummy.position.set(-6.2 + i * 0.54, broken ? 0.35 : 1.18, 0.02);
      dummy.rotation.set(Math.PI / 2, i * 0.4, broken ? 1.2 : 0);
      dummy.scale.setScalar(broken ? 0.4 : 1);
      dummy.updateMatrix();
      wire.setMatrixAt(i, dummy.matrix);
    }
    wallBlocks.instanceMatrix.needsUpdate = true;
    wallBags.instanceMatrix.needsUpdate = true;
    wire.instanceMatrix.needsUpdate = true;
    if (tint) {
      concMat.color.set('#6d675c').lerp(tint, 0.55);
      bagMat.color.set('#c2a36a').lerp(tint, 0.45);
    }
    const col = pct > 0.55 ? 0x4ade80 : pct > 0.28 ? 0xfacc15 : 0xef4444;
    barFg.material.color.setHex(col);
    barFg.scale.x = Math.max(0.02, pct);
    barFg.position.x = -2.1 * (1 - pct);
  }

  function writeZombies(game) {
    const list = [];
    for (const z of game.zs) if (!z.dead) list.push(z);
    for (const g of game.ghosts) list.push(g.z);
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
    if (boards.ready) {
      for (const type in rigs) rigs[type].mesh.count = 0;
      boards.layWall(camera);
      boards.faceWall(camera);
      boards.syncZombies(list, game, worldOf, camera);
      if (cast.ready) cast.sync([], game, api, worldOf);
      for (const z of list) {
        const w = worldOf(z.x, z.y, game.wallY);
        const ghost = game.ghosts.find(g => g.z === z);
        const k = ghost ? Math.min(1, ghost.t / 0.32) : 0;
        dummy.position.set(w.x, 0.03, w.z);
        dummy.rotation.set(0, 0, 0);
        const bs = (0.38 + (z.r || 14) * 0.01) * (1 - k);
        dummy.scale.set(bs, 1, bs * 0.7);
        dummy.updateMatrix();
        blob.setMatrixAt(blobI++, dummy.matrix);
      }
    } else if (cast.ready) {
      if (!api.blood) {
        api.blood = [];
        const geo = new THREE.CircleGeometry(0.42, 12);
        for (let i = 0; i < 18; i++) {
          const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x9a1c16, transparent: true, opacity: 0, depthWrite: false }));
          m.rotation.x = -Math.PI / 2;
          m.position.y = 0.04;
          m.visible = false;
          scene.add(m);
          api.blood.push(m);
        }
        api.bloodI = 0;
      }
      for (const splat of api.blood) {
        if (!splat.visible) continue;
        splat.material.opacity *= 0.985;
        if (splat.material.opacity < 0.05) splat.visible = false;
      }
      for (const type in rigs) rigs[type].mesh.count = 0;
      cast.sync(list, game, api, worldOf);
      for (const z of list) {
        const w = worldOf(z.x, z.y, game.wallY);
        const ghost = game.ghosts.find(g => g.z === z);
        if (ghost && !ghost._bled) {
          ghost._bled = true;
          const splat = api.blood[api.bloodI++ % api.blood.length];
          splat.visible = true;
          splat.material.opacity = 0.9;
          splat.position.set(w.x, 0.04, w.z);
          splat.scale.setScalar(0.7 + (z.r || 14) / 28);
        }
        const k = ghost ? Math.min(1, ghost.t / 0.32) : 0;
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
        const ghost = game.ghosts.find(g => g.z === z);
        const k = ghost ? clamp(ghost.t / 0.32, 0, 1) : 0;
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
      for (const m of metalMats) m.color.set('#d5dde6').lerp(new THREE.Color(game.turretTint), 0.62);
    }
    let pillarOn = false;
    for (let i = 0; i < SLOT_N; i++) {
      const s = game.slots ? game.slots[i] : null;
      const p = game.slotPos(i);
      const w = worldOf(p.x, p.y, game.wallY);
      pads[i].position.set(w.x, 0.04, w.z);
      const hot = dragLv && s && s.lv === dragLv && dragLv < (game.tiers.length - 1) && i !== dragFrom;
      pads[i].material.emissive.set(hot ? 0xfacc15 : 0x1a1e24);
      pads[i].material.emissiveIntensity = hot ? 0.55 : (s ? 0.04 : 0.18);
      dummy.position.set(w.x, 0.95, w.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      slotPick.setMatrixAt(i, dummy.matrix);
      const slot = slotGroups[i];
      if (!s) { slot.g.visible = false; continue; }
      slot.g.visible = true;
      if (boards.ready && slot.model) slot.model.visible = false;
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
      slot.g.position.set(w.x, 0, w.z);
      slot.g.scale.setScalar(born * dim * 1.2);
      if (boards.ready) boards.placeTurret(slot, s, slot.g);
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
        flash.scale.setScalar(0.8 + s.kick * 1.8 + s.lv * 0.06);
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
        m.scale.setScalar(0.35 + s.kick * 0.25);
        m.material.opacity = 0.28 + s.kick * 0.2;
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
    const q = api.q;
    const night = api.nightAmt || 0;
    for (let i = 0; i < fires.length; i++) {
      const f = fires[i];
      const allow = i < q.fires;
      f.g.visible = allow || i === 0;
      const flick = 0.72 + Math.sin(api.clock * 13 + i * 2.1) * 0.22 + Math.sin(api.clock * 27 + i) * 0.1;
      const tongues = (api.q && api.q.tongues) || 3;
      f.tongues.forEach((s, k) => {
        s.visible = k < tongues && f.g.visible;
        const wob = 0.85 + flick * 0.35 + Math.sin(api.clock * 17 + k + i) * 0.12;
        s.scale.set((0.72 - k * 0.12) * wob, (1.05 - k * 0.12) * (0.85 + flick * 0.45), 1);
        s.material.opacity = 0.55 + flick * 0.35;
      });
      f.smoke.position.y = 1.15 + Math.sin(api.clock * 0.8 + i) * 0.15 + (api.clock * 0.15 + i) % 0.4;
      f.smoke.material.opacity = 0.18 + flick * 0.12;
      f.light.intensity = (allow ? 1 : 0) * (2.2 + flick * 6 + night * 2);
    }
    const wp = game.info && game.info.waves > 1 ? clamp((Math.max(game.wave, 1) - 1) / (game.info.waves - 1), 0, 1) : 0;
    const wantDawn = (game.over && game.wall > 0) || (game.state === 'end' && game.wall > 0) ? 1 : 0;
    api.dawn += (wantDawn - api.dawn) * 0.03;
    api.nightAmt = wp * (1 - api.dawn);
    const b = api.biomeSky || BIOMES[0];
    skyMat.uniforms.uTop.value.set(b.skyTop).lerp(nightColTop, api.nightAmt).lerp(dawnTop, api.dawn);
    skyMat.uniforms.uHor.value.set(b.skyHor).lerp(nightHor, api.nightAmt * 0.85).lerp(dawnHor, api.dawn);
    skyMat.uniforms.uTime.value = api.clock;
    skyMat.uniforms.uNight.value = api.nightAmt;
    skyMat.uniforms.uDawn.value = api.dawn;
    const sunLift = 0.35 + (1 - api.nightAmt) * 0.5 + api.dawn * 0.4;
    skyMat.uniforms.uSun.value.set(-0.25, sunLift, -0.2);
    sun.intensity = 2.4 + (1 - api.nightAmt) * 0.7 + api.dawn * 0.5;
    sun.position.set(4, 11 + sunLift * 6, -12);
    sun.color.set('#ffd7a8');
    hemi.intensity = 0.7 + (1 - api.nightAmt) * 0.25 + api.dawn * 0.2;
    rim.intensity = 0.85 + api.nightAmt * 0.35;
    renderer.toneMappingExposure = 1.55 + api.dawn * 0.1 - api.nightAmt * 0.04 + Math.min(game.bossFlash || 0, 1) * 0.12;
    city.traverse(o => { if (o.material && o.material.emissiveMap) o.material.emissiveIntensity = 0.35 + api.nightAmt * 0.45; });
    if (grassMat.userData.shader) grassMat.userData.shader.uniforms.uTime.value = api.clock;
    if (leafMat.userData.shader) leafMat.userData.shader.uniforms.uTime.value = api.clock;
    const gain = api.biomeGain || [1, 1, 1];
    gradeMat.uniforms.uGain.value.setRGB(gain[0], gain[1], gain[2]);
  }

  function syncDust() {
    const n = api.q.dust;
    const biome = api.biome || 'ruins';
    const up = biome === 'ash' || biome === 'ruins' ? 1 : biome === 'snow' ? -1 : 0.2;
    for (let i = 0; i < n; i++) {
      const m = motes[i];
      m.y += m.v * 0.016 * (up || 0.2);
      m.x += Math.sin(api.clock * 0.4 + m.z) * 0.004;
      if (m.y > 3.2) m.y = 0;
      if (m.y < 0) m.y = 3;
      dustPos[i * 3] = m.x;
      dustPos[i * 3 + 1] = m.y;
      dustPos[i * 3 + 2] = m.z;
    }
    dustGeo.setDrawRange(0, n);
    dustGeo.attributes.position.needsUpdate = true;
    dust.material.color.set(biome === 'snow' ? 0xf4f8ff : biome === 'ash' ? 0xff8844 : biome === 'marsh' ? 0xc6e6a0 : 0xe7d7c0);
    fogMat.color.set(biome === 'snow' ? 0xe7eef6 : 0x6a5344);
    fogMat.opacity = biome === 'snow' ? 0.12 : 0.1;
    for (let i = 0; i < fogCards.length; i++) {
      const rise = (api.clock * 0.25 + i * 0.7) % 3;
      fogCards[i].position.x = Math.sin(api.clock * 0.15 + i) * 1.4 + (i % 2 ? -1.6 : 1.7);
      fogCards[i].position.y = 0.6 + rise;
      fogCards[i].position.z = 2.4 + (i * 3.1) % 12;
      fogCards[i].lookAt(camera.position.x, fogCards[i].position.y, camera.position.z);
    }
    for (let i = 0; i < lamps.length; i++) lamps[i].light.intensity = (api.q && i < api.q.fires) ? 3.5 + Math.sin(api.clock * 6 + i) * 0.4 : (i < 2 ? 1.2 : 0);
  }

  function updateCamera(game) {
    const introT = game.intro > 0 ? clamp(game.intro / 1.5, 0, 1) : 0;
    const k = smooth(introT);
    if (game.state === 'idle') {
      const a = api.clock * 0.08;
      camera.position.set(Math.sin(a) * 0.8, 7.4, -2.2);
      camera.lookAt(0, 2.4, 4.2);
      camera.fov = 48;
      camera.updateProjectionMatrix();
      return;
    }
    const playP = tmp.set(0, 15.5, -11.5);
    const airP = tmp2.set(2.2, 15.5, 6.2);
    const pos = camPos.lerpVectors(playP, airP, k);
    const look = camLook.lerpVectors(lookA, lookB, k);
    const boss = clamp(game.bossFlash || 0, 0, 1);
    pos.y += boss * 2.1;
    pos.z += boss * 1.6;
    look.z += boss * 2.4;
    look.y += boss * 0.8;
    const fin = game.finale > 0 ? clamp(game.finale / 0.8, 0, 1) : 0;
    if (fin > 0 && game.finaleX != null) {
      const f = worldOf(game.finaleX, game.finaleY, game.wallY);
      look.lerp(finLook.set(f.x, 1.1, f.z), fin * 0.72);
      pos.y += fin * 0.4;
    }
    const breathe = (game.fxLevel ?? 2) > 0 && game.state !== 'paused' ? Math.sin(api.clock * 0.6) * 0.05 : 0;
    pos.y += breathe;
    const sh = (game.fxLevel ?? 2) >= 2 ? (game.shake || 0) : 0;
    pos.x += (Math.random() - 0.5) * sh * 0.035 + (game.kickX || 0) * 0.03;
    pos.y += (Math.random() - 0.5) * sh * 0.02;
    camera.position.copy(pos);
    camera.lookAt(look);
    camera.rotation.z += boss * 0.04 + (game.kickX || 0) * 0.004;
    camera.fov = 46 + boss * 3 - fin * 4;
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
      const p = project(z.x, z.y, z.r * 0.045 + 1.6);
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
      ctx.fillText('COMBO ×' + (game.comboMult ? game.comboMult().toFixed(1) : ''), 16, 132);
      ctx.textAlign = 'center';
    }
    for (const p of game.pops || []) {
      const life = p.life || 0.85;
      const u = Math.min(1, p.t / 0.14);
      const ease = 1 - Math.pow(1 - u, 3);
      const s = (p.size || 16) * (0.7 + 0.34 * ease);
      const fadeStart = life * 0.55;
      ctx.globalAlpha = p.t < fadeStart ? 1 : Math.max(0, 1 - (p.t - fadeStart) / (life - fadeStart));
      const at = project(p.x, p.y, 2.6);
      at.y -= 28;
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
      gradeMat.uniforms.uBloom.value = 0.32;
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
    gradeMat.uniforms.uVignette.value = 0.08 + (game.bossFlash || 0) * 0.08;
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
