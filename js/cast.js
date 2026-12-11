// Skinned Quaternius zombies. One rig per silhouette, shared clips, a pool of clones.
// Bodies stay opaque. Type is read from scale plus a chunky accessory, never a fade.
import { AnimationMixer, LoopRepeat, LoopOnce, Color, MeshStandardMaterial, Mesh, BoxGeometry, SphereGeometry, CylinderGeometry, ConeGeometry, TorusGeometry } from './vendor/three.module.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { clone as cloneSkinned } from './vendor/SkeletonUtils.js';

const ROLE = {
  walker: 'basic', runner: 'basic', leaper: 'basic', screamer: 'basic',
  shield: 'basic', spitter: 'basic', crawler: 'basic',
  brute: 'brute', bloater: 'brute', boss: 'brute',
};
// Near-white so the atlas colours stay. Accessories carry the silhouette.
const TINT = {
  walker: '#ffffff', runner: '#ffe4de', leaper: '#ffd8cc', screamer: '#ffd0e6',
  shield: '#e6ecf2', spitter: '#e7f6d8', crawler: '#eef2dc',
  brute: '#c8b4a4', bloater: '#d2cc88', boss: '#6e587c',
};
// Bind pose is about 1.34m (basic) and 1.60m (chubby). Scales are for a phone.
const SCALE = {
  walker: 1.58, runner: 1.42, leaper: 1.5, screamer: 1.72,
  shield: 1.66, spitter: 1.52, crawler: 1.36,
  brute: 1.78, bloater: 1.95, boss: 2.2,
};
const CLIPS = ['Walk', 'Run', 'Crawl', 'Punch', 'Idle_Attack', 'HitReact', 'Death'];

const dressMat = {
  hivis: null, hat: null, red: null, sac: null, steel: null, horn: null, eye: null, pustule: null,
};

function mats(THREE_Color) {
  if (dressMat.hivis) return dressMat;
  dressMat.hivis = new MeshStandardMaterial({ color: 0xff6a12, roughness: 0.4, metalness: 0.08, emissive: 0xff4a00, emissiveIntensity: 0.55 });
  dressMat.hat = new MeshStandardMaterial({ color: 0xf0c020, roughness: 0.38, metalness: 0.25, emissive: 0x8a6a00, emissiveIntensity: 0.2 });
  dressMat.red = new MeshStandardMaterial({ color: 0xc4322a, roughness: 0.5, metalness: 0.1, emissive: 0x6a140e, emissiveIntensity: 0.25 });
  dressMat.sac = new MeshStandardMaterial({ color: 0x9dcc3a, roughness: 0.35, metalness: 0.05, emissive: 0x88c020, emissiveIntensity: 1.4 });
  dressMat.steel = new MeshStandardMaterial({ color: 0xb7c0c8, roughness: 0.32, metalness: 0.82 });
  dressMat.horn = new MeshStandardMaterial({ color: 0x2a1830, roughness: 0.45, metalness: 0.3, emissive: 0x6a2060, emissiveIntensity: 0.4 });
  dressMat.eye = new MeshStandardMaterial({ color: 0xfff2c4, emissive: 0xffe08a, emissiveIntensity: 2.4, roughness: 0.3 });
  dressMat.pustule = new MeshStandardMaterial({ color: 0xc6d24a, roughness: 0.4, emissive: 0xa8b020, emissiveIntensity: 0.6 });
  void THREE_Color;
  return dressMat;
}

function addRim(mat) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    if (prev) prev(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       float rim = pow(1.0 - clamp(dot(normalize(normal), normalize(-vViewPosition)), 0.0, 1.0), 3.2);
       totalEmissiveRadiance += vec3(1.0, 0.72, 0.42) * rim * 0.28;`
    );
  };
  mat.customProgramCacheKey = () => 'rim-zombie-v3';
  mat.needsUpdate = true;
}

function box(w, h, d, x, y, z, mat, parent) {
  const m = new Mesh(new BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.userData.dress = 1;
  parent.add(m);
  return m;
}
function put(parent, ...ms) {
  for (const m of ms) { m.userData.dress = 1; m.castShadow = true; parent.add(m); }
}

function bone(root, name) {
  let found = null;
  root.traverse(o => { if (o.name === name) found = o; });
  return found;
}
function dress(root, type) {
  const M = mats();
  const torso = bone(root, 'Torso') || bone(root, 'Abdomen') || root;
  const head = bone(root, 'Head') || torso;
  const hips = bone(root, 'Hips') || torso;
  if (type === 'brute' || type === 'boss') {
    box(0.34, 0.28, 0.08, 0, 0.02, 0.16, M.hivis, torso);
    box(0.28, 0.06, 0.09, 0, 0.1, 0.17, M.hat, torso);
    const hat = new Mesh(new CylinderGeometry(0.11, 0.12, 0.08, 8), M.hat);
    hat.position.set(0, 0.16, 0.02);
    const brim = new Mesh(new CylinderGeometry(0.18, 0.18, 0.025, 8), M.hat);
    brim.position.set(0, 0.11, 0.02);
    put(head, hat, brim);
  }
  if (type === 'bloater') {
    for (const [x, y, z, r] of [[0, 0.02, 0.18, 0.1], [-0.1, 0.06, 0.12, 0.07], [0.1, -0.02, 0.12, 0.07]]) {
      const s = new Mesh(new SphereGeometry(r, 8, 6), M.pustule);
      s.position.set(x, y, z);
      put(torso, s);
    }
  }
  if (type === 'boss') {
    const hornL = new Mesh(new ConeGeometry(0.035, 0.22, 5), M.horn);
    const hornR = hornL.clone();
    hornL.position.set(-0.08, 0.22, 0); hornR.position.set(0.08, 0.2, 0);
    hornL.rotation.z = 0.4; hornR.rotation.z = -0.35;
    const eyeL = new Mesh(new SphereGeometry(0.03, 6, 5), M.eye);
    const eyeR = eyeL.clone();
    eyeL.position.set(-0.045, 0.04, 0.1);
    eyeR.position.set(0.045, 0.04, 0.1);
    put(head, hornL, hornR, eyeL, eyeR);
  }
  if (type === 'runner' || type === 'leaper') {
    box(0.26, 0.07, 0.05, 0, 0.04, 0.14, M.red, torso);
  }
  if (type === 'spitter') {
    const sac = new Mesh(new SphereGeometry(0.11, 8, 6), M.sac);
    sac.position.set(0, -0.02, 0.16);
    put(torso, sac);
  }
  if (type === 'shield') {
    const plate = new Mesh(new BoxGeometry(0.05, 0.36, 0.28), M.steel);
    plate.position.set(-0.16, 0.02, 0.1);
    put(torso, plate);
  }
  if (type === 'screamer') {
    box(0.2, 0.16, 0.05, 0, 0.02, 0.1, M.red, head);
  }
  if (type === 'crawler') {
    box(0.22, 0.05, 0.06, 0, 0.05, 0.1, M.hivis, hips);
  }
}

function makeActor(gltf, scene) {
  const root = cloneSkinned(gltf.scene);
  const meshes = [];
  root.traverse(o => {
    if (o.isMesh) {
      o.castShadow = false;
      o.frustumCulled = false;
      o.material.transparent = false;
      o.material.opacity = 1;
      o.material.depthWrite = true;
      meshes.push(o);
    }
  });
  const mixer = new AnimationMixer(root);
  const actions = {};
  for (const name of CLIPS) {
    const clip = gltf.animations.find(c => c.name === name);
    if (!clip) continue;
    const action = mixer.clipAction(clip);
    action.enabled = true;
    actions[name] = action;
  }
  root.visible = false;
  scene.add(root);
  return { root, meshes, mixer, actions, current: '', who: null, acc: 0, hitUntil: 0, mat: null, dressed: '' };
}

export function createCast(scene) {
  const cast = { ready: false, src: null, lodSrc: null, pools: { basic: [], brute: [] }, mats: {} };
  let lodOn = false;
  const loader = new GLTFLoader();
  const url = name => new URL('../assets/models/' + name, import.meta.url).href;
  Promise.all([
    loader.loadAsync(url('zombie-basic.glb')),
    loader.loadAsync(url('zombie-brute.glb')),
    loader.loadAsync(url('zombie-basic-lod.glb')),
    loader.loadAsync(url('zombie-brute-lod.glb')),
  ]).then(([basic, brute, basicLod, bruteLod]) => {
    cast.src = { basic, brute };
    cast.lodSrc = { basic: basicLod, brute: bruteLod };
    cast.ready = true;
  }).catch(err => console.warn('zombie rigs failed', err));

  function materialFor(actor, type, sample) {
    const mat = (sample && sample.isMaterial ? sample.clone() : new MeshStandardMaterial({ color: 0xffffff }));
    mat.color = new Color(TINT[type] || '#ffffff');
    mat.emissive = new Color(0x000000);
    mat.emissiveIntensity = 1;
    mat.roughness = 0.78;
    mat.metalness = 0.02;
    mat.transparent = false;
    mat.opacity = 1;
    mat.depthWrite = true;
    mat.alphaTest = 0;
    mat.side = 0;
    addRim(mat);
    actor.mat = mat;
    return mat;
  }

  function clearPools() {
    for (const kind of ['basic', 'brute']) {
      for (const actor of cast.pools[kind]) {
        actor.mixer.stopAllAction();
        scene.remove(actor.root);
      }
      cast.pools[kind] = [];
    }
  }

  function grow(kind, n) {
    const bank = (lodOn && cast.lodSrc) ? cast.lodSrc : cast.src;
    const gltf = bank[kind];
    const pool = cast.pools[kind];
    while (pool.length < n) pool.push(makeActor(gltf, scene));
  }

  cast.sync = (list, game, api, worldOf) => {
    if (!cast.ready) return;
    const wantLod = api.tier === 'low';
    if (wantLod !== lodOn) {
      lodOn = wantLod;
      clearPools();
    }
    const cap = api.tier === 'low' ? 18 : api.tier === 'medium' ? 30 : 44;
    const shown = (list.length > cap ? list.slice().sort((a, b) => b.y - a.y).slice(0, cap) : list.slice())
      .sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : a.y - b.y));
    const need = { basic: 0, brute: 0 };
    for (const z of shown) need[ROLE[z.t] || 'basic']++;
    grow('basic', need.basic);
    grow('brute', need.brute);
    const cursor = { basic: 0, brute: 0 };
    const slowSkin = api.tier === 'low';
    for (const z of shown) {
      const kind = ROLE[z.t] || 'basic';
      const actor = cast.pools[kind][cursor[kind]++];
      if (actor.dressed !== z.t) {
        const drop = [];
        actor.root.traverse(o => { if (o.userData && o.userData.dress) drop.push(o); });
        drop.forEach(o => o.parent && o.parent.remove(o));
        dress(actor.root, z.t);
        actor.dressed = z.t;
        const sample = actor.meshes[0] && actor.meshes[0].material;
        const mat = materialFor(actor, z.t, sample);
        for (const mesh of actor.meshes) mesh.material = mat;
      }
      const ghost = z.corpse != null;
      const atWall = !ghost && z.y > game.wallY - (z.r || 14) * 0.8;
      let clip = 'Walk';
      let loop = true;
      let rate = z.t === 'runner' || z.t === 'leaper' ? 1.2 : 0.85;
      if (ghost) { clip = 'Death'; loop = false; rate = 1.35; }
      else if (z.flash > 0.04 || actor.hitUntil > api.clock) {
        if (z.flash > 0.04) actor.hitUntil = api.clock + 0.16;
        clip = actor.actions.HitReact ? 'HitReact' : 'Walk';
        loop = false;
        rate = 1.5;
      } else if (atWall && z.t !== 'spitter' && z.t !== 'crawler') {
        clip = actor.actions.Punch ? 'Punch' : 'Idle_Attack';
        rate = 1;
      } else if (z.t === 'crawler' && actor.actions.Crawl) {
        clip = 'Crawl';
        rate = 0.95;
      } else if ((z.t === 'runner' || z.t === 'leaper') && actor.actions.Run) {
        clip = 'Run';
      }
      if (!actor.actions[clip]) clip = 'Walk';
      if (actor.current !== clip) {
        const prev = actor.actions[actor.current];
        const next = actor.actions[clip];
        if (prev && prev !== next) prev.fadeOut(0.08);
        if (next) {
          next.reset();
          next.setLoop(loop ? LoopRepeat : LoopOnce, loop ? Infinity : 1);
          next.clampWhenFinished = !loop;
          next.fadeIn(0.08).play();
          next.timeScale = rate;
        }
        actor.current = clip;
      } else if (actor.actions[clip]) {
        actor.actions[clip].timeScale = rate;
      }
      if (actor.mat) {
        const flash = !ghost && z.flash > 0.02;
        actor.mat.emissive.set(flash ? 0xfff6ee : 0x000000);
        actor.mat.emissiveIntensity = flash ? 2.4 : 1;
        actor.mat.transparent = false;
        actor.mat.opacity = 1;
      }
      const w = worldOf(z.x, z.y, game.wallY);
      const k = ghost ? Math.min(1, z.corpse) : 0;
      const air = !ghost && z.air > 0 ? Math.sin(Math.min(1, Math.max(0, 1 - z.air / 0.42)) * Math.PI) * 0.9 : 0;
      const jitter = z.t === 'boss' ? 1 : (0.94 + ((z.wob || 0) % 1) * 0.1);
      const sc = (SCALE[z.t] || 1.5) * (z.variant === 'titan' ? 1.12 : 1) * jitter;
      const knock = !ghost && z.flash > 0 ? z.flash * 1.6 : 0;
      actor.root.visible = true;
      actor.root.position.set(w.x, air - k * 0.35, w.z + knock);
      actor.root.rotation.set(k * 1.35, Math.PI + Math.sin((game.t || 0) * 1.5 + (z.wob || 0)) * 0.04, k * 0.35);
      actor.root.scale.setScalar(sc);
      actor.who = z;
      const step = slowSkin ? 1 / 15 : 0;
      const dt = api.dt || 0.016;
      if (slowSkin) {
        actor.acc += dt;
        if (actor.acc >= step) { actor.mixer.update(actor.acc); actor.acc = 0; }
      } else actor.mixer.update(dt);
    }
    for (const kind of ['basic', 'brute']) {
      for (let i = cursor[kind]; i < cast.pools[kind].length; i++) cast.pools[kind][i].root.visible = false;
    }
  };
  return cast;
}
