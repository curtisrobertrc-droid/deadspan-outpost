// Painted 2D sprites standing in the 3D scene. Turrets lie flat on the pads
// (the art is drawn from above). Zombies stand and face the camera.
import { TextureLoader, MeshBasicMaterial, Mesh, PlaneGeometry, SRGBColorSpace, DoubleSide } from './vendor/three.module.js';

const ZTEX = {
  walker: ['zombie1', 'zombie2'], runner: ['runner'], leaper: ['runner'],
  brute: ['brute'], shield: ['brute'], bloater: ['brute'],
  spitter: ['spitter'], screamer: ['spitter'], boss: ['boss'], crawler: ['zombie1'],
};
const ZH = { zombie1: 2.5, zombie2: 2.5, runner: 2.3, brute: 3.8, spitter: 2.45, boss: 4.6 };
const TUR = [null, 't_gun', 'turret', 't_mg', 't_mg', 't_rocket', 't_tesla', 't_tesla', 't_rocket', 't_rocket', 't_tesla', 't_rocket', 't_tesla'];

function spriteMat(tex) {
  tex.colorSpace = SRGBColorSpace;
  return new MeshBasicMaterial({
    map: tex, transparent: true, alphaTest: 0.45, depthWrite: true,
    side: DoubleSide, toneMapped: false,
  });
}

export function createBoards(scene) {
  const mats = {};
  const boards = { ready: false };
  const loader = new TextureLoader();
  const names = ['zombie1', 'zombie2', 'runner', 'brute', 'spitter', 'boss', 't_gun', 'turret', 't_mg', 't_rocket', 't_tesla', 'flash', 'sandbags'];
  let left = names.length;
  for (const name of names) {
    loader.load(new URL('../assets/img/' + name + '.webp', import.meta.url).href, (tex) => {
      mats[name] = spriteMat(tex);
      if (--left === 0) boards.ready = true;
    }, undefined, () => { if (--left === 0) boards.ready = true; });
  }

  const zPool = [];
  const tBoards = [];
  const flashes = [];

  function aspect(name) {
    const img = mats[name] && mats[name].map && mats[name].map.image;
    return img && img.width ? img.width / img.height : 0.72;
  }

  function growZ(n) {
    const geo = new PlaneGeometry(1, 1);
    while (zPool.length < n) {
      const mesh = new Mesh(geo, mats.zombie1.clone());
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.castShadow = true;
      scene.add(mesh);
      zPool.push(mesh);
    }
  }

  boards.layWall = (camera) => {
    if (!boards.ready || !mats.sandbags || boards._wall) return;
    boards._wall = true;
    for (let i = 0; i < 5; i++) {
      const mesh = new Mesh(new PlaneGeometry(2.6, 0.42), mats.sandbags);
      mesh.position.set(-5.2 + i * 2.6, 0.22, 0.02);
      mesh.frustumCulled = false;
      scene.add(mesh);
      mesh.userData.wall = true;
    }
  };
  boards.faceWall = (camera) => {
    if (!boards._wall) return;
    scene.traverse(o => {
      if (o.userData && o.userData.wall) o.lookAt(camera.position.x, o.position.y, camera.position.z);
    });
  };

  boards.syncZombies = (list, game, worldOf, camera) => {
    if (!boards.ready) return;
    growZ(list.length);
    for (let i = 0; i < list.length; i++) {
      const z = list[i];
      const namesFor = ZTEX[z.t] || ZTEX.walker;
      const name = namesFor[Math.floor((z.wob || 0) * 10) % namesFor.length];
      const mesh = zPool[i];
      const ghost = (game.ghosts || []).find(g => g.z === z);
      const k = ghost ? Math.min(1, ghost.t / 0.32) : 0;
      const h = (ZH[name] || 1.7) * (z.t === 'crawler' ? 0.62 : 1) * (z.variant === 'titan' ? 1.25 : 1) * (1 - k * 0.25);
      const a = aspect(name);
      mesh.material = mesh.material && mesh.material.map ? mesh.material : mats[name].clone();
      if (mesh.material.map !== mats[name].map) mesh.material.map = mats[name].map;
      mesh.material.opacity = 1 - k;
      mesh.material.color.set(z.flash > 0 ? 0xfff2d8 : 0xffffff);
      const w = worldOf(z.x, z.y, game.wallY);
      const air = z.air > 0 ? Math.sin(Math.min(1, Math.max(0, 1 - z.air / 0.42)) * Math.PI) * 0.7 : 0;
      mesh.visible = true;
      mesh.scale.set(h * a, h, 1);
      mesh.position.set(w.x, h * 0.48 + air * (1 - k) - k * 0.2, w.z);
      mesh.lookAt(camera.position.x, mesh.position.y, camera.position.z);
    }
    for (let i = list.length; i < zPool.length; i++) zPool[i].visible = false;
  };

  boards.placeTurret = (slot, s, parent) => {
    if (!boards.ready || !s) {
      if (slot.board) slot.board.visible = false;
      if (slot.flash) slot.flash.visible = false;
      return;
    }
    const name = TUR[s.lv] || 't_rocket';
    if (!mats[name]) return;
    if (!slot.board) {
      slot.board = new Mesh(new PlaneGeometry(0.7, 0.7), mats[name].clone());
      slot.board.frustumCulled = false;
      slot.board.renderOrder = 2;
      parent.add(slot.board);
      tBoards.push(slot.board);
      slot.flash = new Mesh(new PlaneGeometry(0.55, 0.55), mats.flash.clone());
      slot.flash.visible = false;
      slot.flash.renderOrder = 3;
      parent.add(slot.flash);
      flashes.push(slot.flash);
    }
    if (slot.board.material.map !== mats[name].map) slot.board.material.map = mats[name].map;
    const kick = Math.max(0, s.kick || 0);
    slot.board.visible = true;
    slot.board.position.set(0, 0.18, 0);
    slot.board.rotation.set(0, 0, 0);
    slot.board.rotateX(-Math.PI / 2);
    slot.board.rotateZ(-(s.ang + Math.PI / 2));
    slot.board.translateY(-kick * 0.16);
    const show = kick > 0.35;
    slot.flash.visible = show;
    if (show) {
      slot.flash.position.set(0, 0.2, 0);
      slot.flash.rotation.set(0, 0, 0);
      slot.flash.rotateX(-Math.PI / 2);
      slot.flash.rotateZ(-(s.ang + Math.PI / 2));
      slot.flash.translateY(0.7);
    }
  };

  return boards;
}
