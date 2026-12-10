// Skinned Quaternius zombies. One loaded rig per silhouette, shared clips, a pool of clones.
import { AnimationMixer, LoopRepeat, LoopOnce, Color, MeshStandardMaterial } from './vendor/three.module.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { clone as cloneSkinned } from './vendor/SkeletonUtils.js';

const ROLE = {
  walker: 'basic', runner: 'basic', leaper: 'basic', screamer: 'basic',
  shield: 'basic', spitter: 'basic', crawler: 'basic',
  brute: 'brute', bloater: 'brute', boss: 'brute',
};
const TINT = {
  walker: '#ffffff', runner: '#ffd0c8', leaper: '#ffe0c4', screamer: '#ffd0e4',
  shield: '#d8dce6', spitter: '#d4f0d0', crawler: '#e4ecc8',
  brute: '#f0d4bc', bloater: '#e6e2a4', boss: '#f0c4dc',
};
// Bind-pose heights are about 1.34m (basic) and 1.60m (chubby). Scales keep a walker
// near the old board height and leave the brute a wider, hunched silhouette.
const SCALE = {
  walker: 1.22, runner: 1.12, leaper: 1.18, screamer: 1.26,
  shield: 1.24, spitter: 1.16, crawler: 0.82,
  brute: 1.72, bloater: 1.88, boss: 2.15,
};
const CLIPS = ['Walk', 'Run', 'Crawl', 'Punch', 'Idle_Attack', 'HitReact', 'Death'];

function addRim(mat) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    if (prev) prev(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       float rim = pow(1.0 - clamp(dot(normalize(normal), normalize(-vViewPosition)), 0.0, 1.0), 2.1);
       totalEmissiveRadiance += vec3(1.0, 0.72, 0.42) * rim * 0.22;`
    );
  };
  mat.customProgramCacheKey = () => 'rim-zombie';
  mat.needsUpdate = true;
}

function makeActor(gltf, scene) {
  const root = cloneSkinned(gltf.scene);
  const meshes = [];
  root.traverse(o => {
    if (o.isMesh) {
      o.castShadow = false;
      o.frustumCulled = false;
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
  return { root, meshes, mixer, actions, current: '', who: null, acc: 0, hitUntil: 0 };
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

  function materialFor(type, sample) {
    if (cast.mats[type]) return cast.mats[type];
    const mat = sample.clone();
    mat.color = new Color(TINT[type] || '#ffffff');
    mat.emissive = new Color(0x000000);
    mat.emissiveIntensity = 0;
    mat.roughness = 0.84;
    mat.metalness = 0;
    mat.side = 2;
    addRim(mat);
    cast.mats[type] = mat;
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
    const cap = api.tier === 'low' ? 16 : api.tier === 'medium' ? 28 : 42;
    const shown = list.length > cap ? list.slice().sort((a, b) => b.y - a.y).slice(0, cap) : list;
    const need = { basic: 0, brute: 0 };
    for (const z of shown) need[ROLE[z.t] || 'basic']++;
    grow('basic', need.basic);
    grow('brute', need.brute);
    const cursor = { basic: 0, brute: 0 };
    const slowSkin = api.tier === 'low';
    for (const z of shown) {
      const kind = ROLE[z.t] || 'basic';
      const actor = cast.pools[kind][cursor[kind]++];
      const sample = actor.meshes[0] && actor.meshes[0].material;
      const mat = materialFor(z.t, sample && sample.isMaterial ? (cast.mats[z.t] || sample) : new MeshStandardMaterial());
      for (const mesh of actor.meshes) if (mesh.material !== mat) mesh.material = mat;
      const ghost = (game.ghosts || []).find(g => g.z === z);
      const atWall = !ghost && z.y > game.wallY - (z.r || 14) * 0.8;
      let clip = 'Walk';
      let loop = true;
      let rate = z.t === 'runner' || z.t === 'leaper' ? 1.15 : 0.82;
      if (ghost) { clip = 'Death'; loop = false; rate = 2.4; }
      else if (z.flash > 0.05 || actor.hitUntil > api.clock) {
        if (z.flash > 0.05) actor.hitUntil = api.clock + 0.28;
        clip = actor.actions.HitReact ? 'HitReact' : 'Walk';
        loop = false;
        rate = 1.4;
      } else if (atWall && z.t !== 'spitter' && z.t !== 'crawler') {
        clip = actor.actions.Punch ? 'Punch' : 'Idle_Attack';
        rate = 1;
      } else if (z.t === 'crawler' && actor.actions.Crawl) {
        clip = 'Crawl';
        rate = 0.9;
      } else if ((z.t === 'runner' || z.t === 'leaper') && actor.actions.Run) {
        clip = 'Run';
      }
      if (!actor.actions[clip]) clip = 'Walk';
      if (actor.current !== clip) {
        const prev = actor.actions[actor.current];
        const next = actor.actions[clip];
        if (prev && prev !== next) prev.fadeOut(0.1);
        if (next) {
          next.reset();
          next.setLoop(loop ? LoopRepeat : LoopOnce, loop ? Infinity : 1);
          next.clampWhenFinished = !loop;
          next.fadeIn(0.1).play();
          next.timeScale = rate;
        }
        actor.current = clip;
      } else if (actor.actions[clip]) {
        actor.actions[clip].timeScale = rate;
      }
      const w = worldOf(z.x, z.y, game.wallY);
      const k = ghost ? Math.min(1, ghost.t / 0.32) : 0;
      const air = z.air > 0 ? Math.sin(Math.min(1, Math.max(0, 1 - z.air / 0.42)) * Math.PI) * 0.85 : 0;
      const sc = (SCALE[z.t] || 1.1) * (z.variant === 'titan' ? 1.15 : 1);
      actor.root.visible = true;
      actor.root.position.set(w.x, air * (1 - k) - k * 0.15, w.z);
      actor.root.rotation.set(0, Math.PI, 0);
      actor.root.scale.setScalar(sc * (1 - (z.flash > 0 ? 0.04 : 0)));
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
