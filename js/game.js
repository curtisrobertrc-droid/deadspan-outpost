// Deadspan: Outpost: merge tower defence. Plain canvas. v2: sprite art (shared with Deadspan), procedural fallback.
import { AUTOPLAY } from './config.js';
import { IMG, BG, pick, tinted } from './assets.js?v7';
import { buildNightWave } from './nights.js?v2';
import { haptic as _haptic } from './platform.js?v4';
import { SFX as _SFX } from './audio.js?v4';
/* fairness check: the night is fast-forwarded silently once before play (SIM), see fairScale() */
let SIM = false;
const SFX = new Proxy(_SFX, { get: (t, k) => SIM ? () => {} : t[k] });
const haptic = (...a) => SIM ? 0 : _haptic(...a);

const W = 400, COLS = 5, ROWS = 3, MAXLV = 12;
const BGW = 540, BGH = 960, BG_EDGE = 0.652;
const ZIMG = { walker: ['zombie1', 'zombie2'], runner: ['runner'], brute: ['brute'], spitter: ['spitter'], boss: ['boss'], crawler: ['zombie1'], bloater: ['brute'], leaper: ['runner'], shield: ['brute'], screamer: ['spitter'] };
const TIMG = [null, 't_gun', 'turret', 't_mg', 't_mg', 't_rocket', 't_tesla', 't_tesla', 't_rocket', 't_flamer', 't_frost', 't_mortar', 't_apex'];
function rr(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
function shade(hex) { const n = parseInt(hex.slice(1).padEnd(6, hex.slice(1)), 16); const f = v => Math.round(v * 0.45); return `rgb(${f(n >> 16 & 255)},${f(n >> 8 & 255)},${f(n & 255)})`; }
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const GHOST_T = 0.32;
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'k' : String(Math.floor(n));

// turret tiers: merge two of the same tier to get the next
export const TIERS = [
  null,
  { name: 'Pistol',   col: '#9aa5b1', rate: 1.6, dmg: 1,    kind: 'bullet' },
  { name: 'Rifle',    col: '#5fa8ff', rate: 1.8, dmg: 2.1,  kind: 'bullet' },
  { name: 'MG',       col: '#4ade80', rate: 5.0, dmg: 1.6,  kind: 'bullet' },
  { name: 'Shotgun',  col: '#facc15', rate: 1.4, dmg: 3.2,  kind: 'shot', pellets: 5 },
  { name: 'Rocket',   col: '#fb923c', rate: 1.0, dmg: 16,   kind: 'rocket', splash: 55 },
  { name: 'Tesla',    col: '#a78bfa', rate: 1.6, dmg: 18,   kind: 'tesla', chain: 5 },
  { name: 'Laser',    col: '#f472b6', rate: 2.2, dmg: 30,   kind: 'laser' },
  { name: 'Railstorm', col: '#fff',   rate: 2.0, dmg: 80,   kind: 'rocket', splash: 85 },
  { name: 'Flamer',   col: '#ff6a1a', rate: 5.0, dmg: 36,   kind: 'flame' },
  { name: 'Frost',    col: '#7ee0ff', rate: 2.2, dmg: 48,   kind: 'frost' },
  { name: 'Mortar',   col: '#facc15', rate: 0.85, dmg: 120, kind: 'mortar', splash: 92 },
  { name: 'Apex',     col: '#ffe38a', rate: 1.35, dmg: 150, kind: 'laser' },
];
const ZT = {
  walker:  { hp: 1,   sp: 30, dmg: 1,  r: 14, scrap: 2, skin: '#7fb069', shirt: '#6b4f3a' },
  runner:  { hp: 0.6, sp: 62, dmg: 1,  r: 13, scrap: 2, skin: '#a3c45a', shirt: '#8a2b2b' },
  brute:   { hp: 7,   sp: 17, dmg: 4,  r: 24, scrap: 8, skin: '#5d8a4a', shirt: '#3b3b55' },
  spitter: { hp: 1.5, sp: 26, dmg: 1,  r: 15, scrap: 4, skin: '#b8d35a', shirt: '#2f6d5b' },
  boss:    { hp: 1,   sp: 10, dmg: 6,  r: 50, scrap: 60, skin: '#6e9b4f', shirt: '#4a2f5e' },
  crawler: { hp: 0.55, sp: 36, dmg: 1, r: 11, scrap: 2, skin: '#6a8f44', shirt: '#3e4632' },
  bloater: { hp: 3.4, sp: 20, dmg: 2, r: 20, scrap: 6, skin: '#9aaa44', shirt: '#5a6228' },
  leaper:  { hp: 0.95, sp: 34, dmg: 1, r: 14, scrap: 3, skin: '#a8c45a', shirt: '#6a3030' },
  shield:  { hp: 4.8, sp: 18, dmg: 2, r: 18, scrap: 6, skin: '#7f9a58', shirt: '#4a4038' },
  screamer:{ hp: 1.35, sp: 24, dmg: 1, r: 15, scrap: 5, skin: '#d2e07a', shirt: '#6b2a4a' },
};
export const PERKS = {
  dmg:    { t: 'Hollow points', d: 'All turrets +25% damage', i: '💥' },
  rate:   { t: 'Oiled bolts', d: '+20% fire rate', i: '⚡' },
  scrap:  { t: 'Scavengers', d: '+50% scrap from kills', i: '🔩' },
  repair: { t: 'Patch the wall', d: 'Repair wall +40%', i: '🧱' },
  free:   { t: 'Airdrop', d: 'Free Lv 3 turret', i: '📦' },
  crit:   { t: 'Headshots', d: '+15% chance of ×3 crits', i: '🎯' },
  luck:   { t: 'Lucky crates', d: '+30% chance a deploy is Lv 2', i: '🍀' },
  slow:   { t: 'Tar pits', d: 'Zombies 15% slower', i: '🛢' },
};
export function nightInfo(N) { return { waves: 8, boss: N % 3 === 0 }; }

const SPR = {};
function mk(w, h, draw, s = 2) { const c = document.createElement('canvas'); c.width = w * s; c.height = h * s; const x = c.getContext('2d'); x.scale(s, s); draw(x); return c; }
function circ(x, cx, cy, r, col) { x.fillStyle = col; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill(); }
function zsprite(t) {
  const z = ZT[t], size = z.r * 2.2;
  return mk(size, size * 1.25, x => {
    const s = size / 24; x.scale(s, s);
    x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.ellipse(12, 27, 8, 3, 0, 0, 7); x.fill();
    x.fillStyle = z.shirt; x.fillRect(6, 13, 12, 12);
    x.fillStyle = z.skin; x.fillRect(2, 15, 4, 9); x.fillRect(18, 15, 4, 9);
    circ(x, 12, 9, 6.5, z.skin);
    x.fillStyle = t === 'boss' ? '#ffde3b' : '#ff2a2a'; x.fillRect(8, 8, 3, 2.5); x.fillRect(13.5, 8, 3, 2.5);
    x.fillStyle = '#1a1a1a'; x.fillRect(9, 12.5, 6, 1.5);
    if (t === 'spitter') { circ(x, 12, 14, 2.5, '#d9f99d'); }
    if (t === 'boss') { x.fillStyle = '#8b1e1e'; x.fillRect(6, 18, 12, 2); x.fillStyle = '#ccc'; x.fillRect(4, 3, 3, 4); x.fillRect(17, 3, 3, 4); }
  });
}

export class Game {
  constructor(canvas, hooks) {
    this.cv = canvas; this.hooks = hooks; this.tiers = TIERS;
    this.view = null;
    this.ctx = canvas.getContext('2d', { alpha: false });
    for (const t in ZT) SPR[t] = zsprite(t);
    SPR.shadow = mk(64, 24, x => { const g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.scale(1, 24 / 64); x.beginPath(); x.arc(32, 32, 32, 0, 7); x.fill(); }, 1);
    this.ghosts = []; this.shx = this.shy = 0; this.fps = 60; this.frames = 0; this.fpsT0 = performance.now();
    this.parts = []; this.pops = []; this.shots = []; this.fx = []; this.zs = []; this.drops = []; this.blobs = [];
    this.state = 'idle'; this.t = 0; this.shake = 0; this.kickX = 0; this.hitStop = 0; this.drag = null;
    this.battleRate = 1;
    // 2 full, 1 reduced (no shake), 0 minimal. Visual only — never touches damage, spawns or costs.
    this.fxLevel = 2; this.vseed = 0x9e3779b9; this.veil = 0; this.veilCol = '120,16,16'; this.wasClear = true; this.fog = null;
    this.intro = 0; this.bossFlash = 0; this.bossHold = 0; this.finale = 0; this._sc = [];
    this.daily = null; this.dailyPractice = false; this._perkQ = null;
    this.nights = null; this.bossTitle = ''; this.leaks = 0;
    this.blood = []; this.casings = []; this.fly = []; this._lights = []; this.zoom = 1; this._lowS = 0;
    this.gfx = 'high'; this.gfxPref = 'auto'; this.onQuality = null;
    this.setQuality(new URLSearchParams(location.search).get('q') || 'auto');
    this.motes = Array.from({ length: 16 }, (_, i) => ({ x: (i * 47 + 13) % W, y: (i * 83 + 20) % 520, s: 0.8 + (i % 5) * 0.35, p: i * 0.7, v: 8 + (i % 4) * 3 }));
    this.embers = [{ x: 62, yf: 0.55, r: 26 }, { x: 338, yf: 0.62, r: 20 }, { x: 108, yf: 0.78, r: 14 }, { x: 300, yf: 0.84, r: 16 }];
    this.resize();
    this.bindInput();
    this.setupNight(1, {}, {});
    this.last = performance.now(); this.loop = this.loop.bind(this); requestAnimationFrame(this.loop);
  }
  resize() {
    // Fit the portrait playfield inside the stage (the visible iframe, inside safe areas).
    // Floor the CSS size so the canvas can never spill a pixel and open a scrollbar.
    const parent = this.cv.parentElement;
    const vw = parent ? parent.clientWidth : window.innerWidth;
    const vh = parent ? parent.clientHeight : window.innerHeight;
    if (vw < 2 || vh < 2) return;
    this.H = clamp(Math.round(vh / vw * W), 640, 900);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = Math.min(vw / W, vh / this.H);
    const cssW = Math.max(1, Math.floor(W * scale));
    const cssH = Math.max(1, Math.floor(this.H * scale));
    this.wallY = this.H - 330; this.gridY = this.wallY + 50; this.bg = null; this.plate = null;
    this.cv.style.width = cssW + 'px'; this.cv.style.height = cssH + 'px';
    this.cv.width = Math.max(1, Math.round(cssW * this.dpr)); this.cv.height = Math.max(1, Math.round(cssH * this.dpr));
    this.bs = this.cv.width / W;
  }
  slotPos(i) { const c = i % COLS, r = Math.floor(i / COLS); return { x: 52 + c * 74, y: this.gridY + r * 66 }; }
  slotAt(x, y) { for (let i = 0; i < COLS * ROWS; i++) { const p = this.slotPos(i); if (Math.abs(x - p.x) < 34 && Math.abs(y - p.y) < 32) return i; } return -1; }
  bindInput() {
    const pt = e => {
      const r = this.cv.getBoundingClientRect();
      return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * this.H, slot: -1, dropIndex: -1 };
    };
    this.cv.addEventListener('pointerdown', e => {
      if (this.state !== 'play') return; const p = pt(e);
      for (const d of this.drops) if (!d.dead && Math.hypot(d.x - p.x, d.y - p.y) < 34) { this.collectDrop(d); return; }
      const i = this.slotAt(p.x, p.y);
      if (i >= 0 && this.slots[i]) { this.drag = { from: i, x: p.x, y: p.y }; haptic('light'); this.cv.setPointerCapture && this.cv.setPointerCapture(e.pointerId); }
    });
    // Pointer position, not the sim step. 2× substeps must not quantize a drag.
    this.cv.addEventListener('pointermove', e => { if (!this.drag) return; const p = pt(e); this.drag.x = p.x; this.drag.y = p.y; });
    const up = e => { if (!this.drag) return; const p = pt(e); const to = this.slotAt(p.x, p.y); this.dropTurret(this.drag.from, to); this.drag = null; };
    this.cv.addEventListener('pointerup', up); this.cv.addEventListener('pointercancel', () => this.drag = null);
  }

  setupNight(N, up, opts, scale = {}) {
    this.N = N; this.up = up; this.info = nightInfo(N); this.scale = scale;
    this.slots = new Array(COLS * ROWS).fill(null);
    this.wallMax = 30 + 8 * (up.armor || 0); this.wall = this.wallMax;
    this.scrap = 30 + 15 * (up.scrap || 0); this.deploys = 0; this.coins = 0; this.kills = 0;
    this.wave = 0; this.spawnQ = []; this.spawnT = 0; this.waveGap = 2.2; this.perks = {}; this.perkLog = []; this.perkShownFor = 0;
    this.combo = 0; this.comboT = 0; this.frenzy = 0; this.dropT = 6; this.over = false; this.bestTier = 1;
    this.breakPending = false; this.gapBreakSent = false; this.wasClear = true; this.veil = 0; this.hitStop = 0;
    this.zs.length = 0; this.shots.length = 0; this.fx.length = 0; this.parts.length = 0; this.pops.length = 0; this.drops.length = 0; this.blobs.length = 0;
    this.R = mulberry(N * 104729 + 7);
    // Front row, so the first guns sit on the wall the player is defending.
    const starter = Math.min(5, 1 + Math.floor((N - 1) / 4));
    this.place(starter, 2); this.place(1, starter === 1 ? 1 : 3);
  }
  start(N, up) {
    this.daily = null; this.dailyPractice = false; this._perkQ = null; this.nights = null; this.bossTitle = '';
    const sc = this.fairScale(N, up); this.setupNight(N, up, {}, sc); this.state = 'play'; this.last = performance.now();
    if (!SIM) { this.intro = 1.5; this.bossFlash = 0; this.bossHold = 0; this.bossCard = 0; this.finale = 0; }
  }
  // One seeded night. Skips the endless fairness sim so the wave list stays exactly the date's list.
  startDaily(plan, practice) {
    this.daily = plan;
    this.nights = null; this.bossTitle = '';
    this.dailyPractice = !!practice;
    this._perkQ = (plan.perkOffers || []).map(row => row.slice());
    this.setupNight(plan.night, { dmg: 0, scrap: 0, armor: 0, luck: 0 }, {}, {});
    this.R = mulberry((plan.seed || 1) ^ 0xA5A5A5A5);
    this.scrap = plan.startScrap;
    this.coins = plan.startCoins | 0;
    this.wallMax = plan.wallHp;
    this.wall = plan.wallHp;
    this.info = { waves: plan.waveLists.length, boss: plan.waveLists.some(w => w.some(s => s.t === 'boss')) };
    this.state = 'play';
    this.last = performance.now();
    if (!SIM) { this.intro = 1.5; this.bossFlash = 0; this.bossHold = 0; this.bossCard = 0; this.finale = 0; }
  }
  // Campaign night. Skips the endless fairness sim and the endless wave table.
  startNights(def) {
    this.daily = null; this.dailyPractice = false; this._perkQ = null; this.bossTitle = '';
    this.setupNight(def.night, { dmg: 0, scrap: 0, armor: 0, luck: 0 }, {}, {});
    this.nights = def;
    this.R = mulberry(def.seed >>> 0);
    this.scrap = def.scrap;
    this.wallMax = def.wall;
    this.wall = def.wall;
    this.leaks = 0;
    this._endWallPct = null;
    this.info = { waves: def.waves, boss: !!def.boss };
    this.slots = new Array(COLS * ROWS).fill(null);
    this.bestTier = 1;
    for (const pair of def.starters) this.place(pair[0], pair[1]);
    this.state = 'play';
    this.last = performance.now();
    if (!SIM) { this.intro = 1.5; this.bossFlash = 0; this.bossHold = 0; this.bossCard = 0; this.finale = 0; }
  }
  endExtra() {
    if (this.nights) {
      const wallPct = this._endWallPct != null ? this._endWallPct : (this.wallMax ? this.wall / this.wallMax : 0);
      const boss = this.nights.boss || null;
      return {
        mode: 'nights', leaks: this.leaks | 0, wallPct, boss: !!boss,
        bossTitle: boss ? boss.title : '', reward: boss ? boss.reward : '',
        rewardName: boss ? boss.rewardName : '', nextFrom: boss ? boss.nextFrom : 0, nextTo: boss ? boss.nextTo : 0,
      };
    }
    if (!this.daily) return { mode: 'endless' };
    return { mode: 'daily', daily: this.daily.number, date: this.daily.key, practice: !!this.dailyPractice, boss: !!this.info.boss };
  }
  /* Never-impossible check: a handicapped bot (slow, misses drops, -30% damage) plays the night silently.
     Each loss eases the wave it died on (and a little after) until it survives twice in a row. Cached per night + upgrades. */
  fairScale(N, up) {
    const key = N + '|' + JSON.stringify(up || {}); this._fc = this._fc || {}; if (this._fc[key]) return this._fc[key];
    const t0 = performance.now(), sc = { w: {}, boss: 1 }, save = { t: this.t, delay: this.botDelay, nd: this.botNoDrops, cos: this.cos };
    let ok = 0, pass = 0; SIM = true;
    try {
      while (ok < 2 && pass < 24) {
        pass++; this.setupNight(N, up, {}, sc); this.state = 'play'; this.botDelay = 0.4; this.botNoDrops = true; this.botT = 0; this._hc = 0.7;
        let steps = 0; while (!this.over && steps < 30 * 600) { if (this.state === 'perk') this.resumeFromPerk(this._simPerk); this.autopilot(); this.update(1 / 30); steps++; }
        if (this.over && this.wall > 0) { ok++; continue; }
        ok = 0; const w = Math.max(1, this.wave);
        if (w === this.info.waves && this.info.boss && this.zs.some(z => z.t === 'boss')) sc.boss *= 0.55;
        for (let k = w; k <= this.info.waves; k++) sc.w[k] = (sc.w[k] || 1) * (k === w ? 0.7 : 0.9);
      }
    } finally { SIM = false; this._hc = 1; this.t = save.t; this.botDelay = save.delay; this.botNoDrops = save.nd; this.state = 'idle'; this.shake = 0; }
    if (window.__fairDebug) console.log('fair', N, pass, JSON.stringify(sc), Math.round(performance.now() - t0) + 'ms');
    return (this._fc[key] = sc);
  }
  pause(v) { if (this.state === 'play' && v) this.state = 'paused'; else if (this.state === 'paused' && !v) { this.state = 'play'; this.last = performance.now(); } }
  setBattleRate(rate) { this.battleRate = rate === 2 ? 2 : 1; return this.battleRate; }
  resumeFromPerk(id) {
    this.perks[id] = (this.perks[id] || 0) + 1; this.perkLog.push(id);
    if (id === 'repair') this.wall = Math.min(this.wallMax, this.wall + this.wallMax * 0.4);
    if (id === 'free') this.place(3);
    SFX.power(); haptic('success'); this.state = 'play'; this.last = performance.now();
    this.pop(200, this.wallY - 80, PERKS[id].t.toUpperCase(), '#facc15', 26);
  }

  // ---------- economy ----------
  deployCost() { return Math.round(10 + this.deploys * 7); }
  empty() { const e = []; this.slots.forEach((s, i) => { if (!s) e.push(i); }); return e; }
  place(lv, at = -1) {
    const e = this.empty(); if (!e.length) return -1; const i = at >= 0 && !this.slots[at] ? at : e[Math.floor((this.daily ? this.R() : Math.random()) * e.length)];
    this.slots[i] = { lv, cd: (this.daily ? this.R() : Math.random()) * 0.4, ang: -Math.PI / 2, kick: 0, born: 0.25 };
    const p = this.slotPos(i); this.burst(p.x, p.y, TIERS[lv].col, 10, 140); this.bestTier = Math.max(this.bestTier, lv);
    return i;
  }
  deploy() {
    if (this.state !== 'play') return false; const c = this.deployCost();
    if (this.scrap < c || !this.empty().length) { haptic('warning'); return false; }
    this.scrap -= c; this.deploys++;
    const lv = (this.daily ? this.R() : Math.random()) < 0.06 + 0.3 * (this.perks.luck || 0) + 0.04 * (this.up.luck || 0) ? 2 : 1;
    const i = this.place(lv); const p = this.slotPos(i);
    this.pop(p.x, p.y - 30, lv === 2 ? 'LUCKY Lv2!' : 'DEPLOYED', lv === 2 ? '#4ade80' : '#fff', lv === 2 ? 20 : 14);
    SFX.coin(); haptic('light'); return true;
  }
  dropTurret(from, to) {
    if (to < 0 || to === from) return;
    const a = this.slots[from], b = this.slots[to];
    if (!b) { this.slots[to] = a; this.slots[from] = null; return; }
    if (b.lv === a.lv && a.lv < MAXLV) { this.merge(from, to); return; }
    this.slots[to] = a; this.slots[from] = b; // swap
  }
  merge(from, to) {
    const lv = this.slots[to].lv + 1; this.slots[from] = null;
    this.slots[to] = { lv, cd: 0, ang: -Math.PI / 2, kick: 0, born: 0.35 }; this.bestTier = Math.max(this.bestTier, lv);
    const p = this.slotPos(to); this.burst(p.x, p.y, TIERS[lv].col, 26, 260); this.burst(p.x, p.y, '#fff', 8, 160);
    this.pop(p.x, p.y - 36, `${TIERS[lv].name.toUpperCase()}!`, TIERS[lv].col, 22 + lv * 1.5);
    if (!SIM) this.fx.push({ k: 'ring', x: p.x, y: p.y, r: 34 + lv * 4, t: 0, life: 0.28, col: TIERS[lv].col });
    this.addShake(3 + lv * 0.7, p.x); this.punch(0.055); SFX.gateGood(); haptic(lv >= 5 ? 'heavy' : 'medium');
    !SIM && this.hooks.onMerge && this.hooks.onMerge(lv);
  }
  // Lowest tier still under the cap. The smaller slot index sits closer to the wall, so it receives the merge.
  lowestPair() {
    const first = new Map();
    let lv = 0, to = -1, from = -1;
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (!s || s.lv >= MAXLV) continue;
      if (!first.has(s.lv)) { first.set(s.lv, i); continue; }
      if (!lv || s.lv < lv) { lv = s.lv; to = first.get(s.lv); from = i; }
    }
    return lv ? { lv, from, to } : null;
  }
  mergeLowest() {
    if (this.state !== 'play' || this.drag) return false;
    const pair = this.lowestPair();
    if (!pair) { haptic('warning'); return false; }
    this.merge(pair.from, pair.to);
    return true;
  }
  comboMult() { return 1 + Math.min(2, Math.floor(this.combo / 10) * 0.25); }

  // ---------- waves ----------
  buildWave() {
    if (this.daily) {
      const list = this.daily.waveLists[this.wave - 1] || [];
      return list.map(s => ({ t: s.t, hp: s.hp, delay: s.delay }));
    }
    if (this.nights) return buildNightWave(this.nights, this.wave, this.R);
    const N = this.N, w = this.wave, R = this.R; const q = [];
    const sw = (this.scale && this.scale.w && this.scale.w[w]) || 1;
    // The first minute is a lesson: fewer, softer walkers, then the normal curve.
    let ease = 1, gap = 1, soft = 1;
    if (N === 1 && w <= 2) { ease = w === 1 ? 0.5 : 0.75; gap = w === 1 ? 1.65 : 1.2; soft = w === 1 ? 0.72 : 0.88; }
    else if (N === 1 && w <= 4) { ease = 0.9; gap = 1.08; }
    else if (N === 2 && w <= 2) { ease = 0.85; gap = 1.12; }
    const hp = (N === 1 ? 6 : N === 2 ? 11 : 15) * Math.pow(1.17, N - 1) * (1 + 0.09 * w) * sw * soft;
    const n = Math.max(4, Math.round((7 + N * 0.9 + w * 2.2) * Math.sqrt(sw) * ease));
    for (let i = 0; i < n; i++) {
      let t = 'walker'; const r = R();
      if (N >= 2 && r < 0.22) t = 'runner';
      else if (N >= 3 && w >= 2 && r < 0.3 + Math.min(N, 20) * 0.004) t = 'brute';
      else if (N >= 3 && r < 0.4) t = 'spitter';
      else if (r >= 0.97 && N >= 8) t = 'screamer';
      else if (r >= 0.93 && r < 0.97 && N >= 7 && w >= 3) t = 'shield';
      else if (r >= 0.88 && r < 0.93 && N >= 6) t = 'leaper';
      else if (r >= 0.82 && r < 0.88 && N >= 5) t = 'bloater';
      else if (r >= 0.74 && r < 0.82 && N >= 4) t = 'crawler';
      q.push({ t, hp, delay: (i === 0 ? 0 : rnd(0.25, 0.75) * (t === 'brute' ? 1.6 : 1) * gap) * Math.max(0.5, 1 - N * 0.02) });
    }
    if (w === this.info.waves && this.info.boss) q.push({ t: 'boss', hp: hp * (40 + N * 4) * ((this.scale && this.scale.boss) || 1), delay: 1.5 });
    if (w === this.info.waves && !this.info.boss) for (let i = 0; i < Math.round((6 + N) * Math.sqrt(sw)); i++) q.push({ t: R() < 0.5 ? 'runner' : 'walker', hp, delay: 0.12 }); // final rush
    return q;
  }
  spawn(s) {
    const z = ZT[s.t]; let sp = z.sp * (1 - 0.15 * (this.perks.slow || 0)) * (1 + Math.min(this.N, 25) * 0.012);
    if (this.daily && this.daily.speed) sp *= this.daily.speed;
    const body = { t: s.t, x: this.daily ? 40 + z.r + this.R() * Math.max(8, 320 - 2 * z.r) : rnd(40 + z.r, 360 - z.r), y: -30, hp: s.hp * z.hp, max: s.hp * z.hp, sp, r: z.r, dmg: Math.round(z.dmg * (1 + this.N * 0.06)), atk: 0, flash: 0, wob: this.daily ? this.R() * 6 : Math.random() * 6, slowT: 0, air: 0, guard: 0 };
    body.leapT = s.t === 'leaper' ? 0.45 + (body.wob % 1) * 0.8 : 0;
    if (s.t === 'boss' && this.N >= 9) body.variant = 'titan';
    if (s.t === 'boss' && !SIM) { this.bossHold = 0.55; this.bossFlash = 1.2; this.bossCard = 1.2; }
    if (s.finale) {
      body.finale = s.finale;
      body.r = Math.round(body.r * (s.finale.scale || 1.35));
      body.y = 400;
      body.sp = 52;
      body.phase = 'walk';
      body.phaseT = 0;
      body.wind = 0;
      body.windMax = s.finale.wind || 1.25;
      try { body._tint = tinted('boss', 'fin_' + s.finale.id, s.finale.tint, 'color', 0.62); } catch (e) { body._tint = null; }
      if (!SIM) {
        this.bossHold = 1.1; this.bossFlash = 1.7; this.bossCard = 6.2; this.bossTitle = s.finale.title;
      }
    }
    this.zs.push(body);
  }

  // ---------- fx ----------
  setFx(v) { this.fxLevel = v == null ? 2 : v | 0; }
  // Separate from Math.random so juice never steals gameplay rolls (crits, drops, deploys).
  vr(a = 0, b = 1) {
    let x = this.vseed | 0; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.vseed = x | 0;
    return a + (b - a) * ((x >>> 0) / 4294967296);
  }
  pop(x, y, txt, col = '#fff', size = 18, life = 0.85) { if (SIM) return; if (this.pops.length > 36) this.pops.shift(); this.pops.push({ x, y, txt, col, size, t: 0, life }); }
  burst(x, y, col, n = 8, sp = 160) {
    if (SIM) return;
    const fx = this.fxLevel ?? 2;
    // Full effects keep the old loop, including the same Math.random calls, so balance stays put.
    for (let i = 0; i < n && (fx < 2 || this.parts.length < 380); i++) {
      const a = Math.random() * 6.283, s = rnd(sp * 0.3, sp), life = rnd(0.3, 0.7), r = rnd(1.5, 3.5);
      if (fx <= 0 || (fx === 1 && (i & 1)) || this.parts.length >= (fx === 1 ? 180 : 380)) continue;
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, t: 0, col, r });
    }
  }
  spark(x, y, col, n, sp, g = 420) {
    if (SIM || (this.fxLevel ?? 2) <= 0) return;
    const fx = this.fxLevel ?? 2; if (fx === 1) n = Math.max(1, n >> 1);
    for (let i = 0; i < n && this.parts.length < 260; i++) {
      const a = this.vr(0, 6.283), s = this.vr(sp * 0.25, sp);
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - this.vr(10, 70), life: this.vr(0.16, 0.42), t: 0, col, r: this.vr(1.1, 2.4), g, round: 1 });
    }
  }
  addShake(v, x) {
    if (SIM || (this.fxLevel ?? 2) < 2) return;
    this.shake = Math.min(16, this.shake + v);
    if (x != null) this.kickX = Math.max(-8, Math.min(8, this.kickX + (x - W / 2) / (W / 2) * v * 0.45));
  }
  // Brief freeze on the hits that should feel heavy. Visual time only; the fairness sim never calls this.
  punch(sec) {
    if (SIM || (this.fxLevel ?? 2) <= 0) return;
    const s = (this.fxLevel ?? 2) >= 2 ? sec : sec * 0.45;
    this.hitStop = Math.min(0.12, Math.max(this.hitStop, s));
  }
  muzzle(x, y, ang, col) {
    if (SIM || (this.fxLevel ?? 2) <= 0) return;
    const n = (this.fxLevel ?? 2) >= 2 ? 4 : 2;
    for (let i = 0; i < n && this.parts.length < 200; i++) {
      const a = ang + this.vr(-0.45, 0.45), s = this.vr(50, 160);
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: this.vr(0.07, 0.16), t: 0, col, r: this.vr(1.2, 2.3), round: 1 });
    }
  }
  hitFx(x, y, col) { if (SIM || (this.fxLevel ?? 2) <= 0 || this.fx.length > 48) return; this.fx.push({ k: 'hit', x, y, t: 0, life: 0.08, col: col || '#fff' }); }

  hurt(z, d, crit, slow) {
    if (z.dead) return;
    // The finale walks in under its title. Damage starts once the first telegraph is open.
    if (z.finale && (!z.opened || (z.phase === 'wind' && z.wind > (z.windMax || 1) - 0.45))) return;
    if (z.t === 'shield' && (z.guard || 0) <= 0 && d > 0) {
      d *= 0.4; z.guard = 1.35;
      if (!SIM && (this.fxLevel ?? 2) > 0) this.spark(z.x, z.y, '#d7e0ea', 5, 80, 180);
    }
    if (slow) z.slowT = Math.max(z.slowT || 0, 1.3);
    z.hp -= d;
    const fx = this.fxLevel ?? 2;
    if (fx > 0) z.flash = z.finale ? 0.045 : (crit ? 0.16 : 0.11);
    if (!SIM && fx > 0) z.kb = Math.min(16, (z.kb || 0) + (z.t === 'boss' ? 3 : crit ? 9 : 6));
    if (!SIM && fx >= 1 && (crit || ((z.numT || 0) <= 0 && this.pops.length < 16))) {
      const n = Math.max(1, Math.round(d));
      this.pop(z.x + (SIM ? 0 : this.vr(-6, 6)), z.y - z.r - 4, crit ? 'CRIT ' + n : String(n), crit ? '#ffd0a8' : '#fff6e8', crit ? 18 : 13, crit ? 0.7 : 0.5);
      if (!crit) z.numT = 0.12;
    }
    if (z.hp <= 0) this.kill(z);
  }
  kill(z) {
    z.dead = true; this.kills++; this.combo++; this.comboT = 1.4;
    if (this.ghosts.length < 30) this.ghosts.push({ z, t: 0 });
    const zt = ZT[z.t]; const s = Math.round(zt.scrap * (1 + 0.5 * (this.perks.scrap || 0)) * this.comboMult());
    this.scrap += s;
    if (!this.nights) this.coins += z.t === 'boss' ? 60 + this.N * 10 : z.t === 'brute' ? 3 : 1;
    this.burst(z.x, z.y, this.killCol(0), z.t === 'boss' ? 60 : z.t === 'brute' ? 20 : 8, z.t === 'boss' ? 380 : 180); this.burst(z.x, z.y, this.killCol(1), 5, 120);
    this.spark(z.x, z.y, z.t === 'boss' ? '#ffd27a' : '#e7f0c4', z.t === 'boss' ? 16 : z.t === 'brute' ? 8 : 5, z.t === 'boss' ? 260 : 150, 520);
    if (z.t === 'bloater') {
      const R2 = 52 * 52;
      for (const o of this.zs) {
        if (o === z || o.dead) continue;
        const dx = o.x - z.x, dy = o.y - z.y;
        if (dx * dx + dy * dy < R2) this.hurt(o, Math.max(1, z.max * 0.22), false);
      }
      if (z.y > this.wallY - 70) this.hitWall(Math.max(1, Math.round(z.dmg * 0.5)), z.x);
      if (!SIM) this.fx.push({ k: 'ring', x: z.x, y: z.y, r: 52, t: 0, life: 0.35, col: '#d6f07a' });
    }
    if (!SIM && this.wave >= this.info.waves && !this.spawnQ.length) {
      let left = 0;
      for (const o of this.zs) if (o !== z && !o.dead) left++;
      if (!left) { this.finale = 0.8; this.finaleX = z.x; this.finaleY = z.y; }
    }
    if (!SIM && (this.fxLevel ?? 2) > 0 && this.blood.length < 16) this.blood.push({ x: z.x, y: z.y + z.r * 0.45, r: z.r * (z.t === 'boss' ? 1.7 : 1.05), t: 0, life: 2.8 });
    if (!SIM && (this.fxLevel ?? 2) > 0 && this.fly.length < 24) this.fly.push({ x: z.x, y: z.y, tx: 348, ty: 28, t: 0, life: 0.48, col: z.t === 'boss' || z.t === 'brute' ? '#facc15' : '#e7e2d4' });
    if (z.t === 'boss' || z.t === 'brute' || z.t === 'bloater') { this.addShake(z.t === 'boss' ? 14 : 6, z.x); this.punch(z.t === 'boss' ? 0.11 : 0.07); SFX.boom(); haptic('heavy'); this.pop(z.x, z.y - 20, '+' + s, '#facc15', 22); }
    else { this.addShake(1.6, z.x); this.punch(0.04); SFX.kill(); }
    if (this.combo % 10 === 0) { this.pop(200, this.wallY - 40, `COMBO ×${this.comboMult().toFixed(1)}`, '#facc15', 24); haptic('light'); }
  }
  collectDrop(d) {
    d.dead = true; const k = d.k; SFX.power(); haptic('medium'); this.burst(d.x, d.y, '#facc15', 18, 220);
    if (k === 'scrap') { const v = 15 + this.N * 6; this.scrap += v; this.pop(d.x, d.y, '+' + v + ' SCRAP', '#facc15', 22); }
    else if (k === 'frenzy') { this.frenzy = 8; this.pop(d.x, d.y, '×2 FIRE 8s!', '#f472b6', 24); }
    else if (k === 'turret') { if (this.place(2) >= 0) this.pop(d.x, d.y, 'FREE RIFLE!', '#5fa8ff', 22); else { this.scrap += 20; this.pop(d.x, d.y, '+20 SCRAP', '#facc15', 22); } }
    else if (k === 'repair') { this.wall = Math.min(this.wallMax, this.wall + 8); this.pop(d.x, d.y, '+8 WALL', '#4ade80', 22); }
  }

  lose() { if (this.over) return; this._endWallPct = this.wallMax ? Math.max(0, this.wall) / this.wallMax : 0; this.over = true; this.state = 'end'; SFX.lose(); haptic('error'); this.addShake(12); this.veil = 0.62; this.veilCol = '120,10,10'; this.wall = 0; const payload = Object.assign({ win: false, N: this.N, coins: this.coins, kills: this.kills, wave: this.wave, waves: this.info.waves, tier: this.bestTier }, this.endExtra()); if (SIM) return; setTimeout(() => this.hooks.onEnd(payload), 800); }
  win() { if (this.over) return; this.over = true; this.state = 'end'; SFX.win(); haptic('success'); const bonus = 40 + this.N * 12 + (this.info.boss ? 80 + this.N * 10 : 0) + Math.round(this.wall / this.wallMax * 30); if (!this.nights) this.coins += bonus; this.veil = 0.42; this.veilCol = '170,130,40'; const payload = Object.assign({ win: true, N: this.N, coins: this.coins, bonus, kills: this.kills, wave: this.wave, waves: this.info.waves, tier: this.bestTier, wallPct: this.wall / this.wallMax }, this.endExtra()); if (SIM) return; const bn = (this.cos && this.cos.banner) || {}; this.pop(200, this.wallY - 120, bn.t || 'DAWN!', bn.c || '#facc15', 44); this.burst(200, this.wallY - 60, '#facc15', 40, 300); setTimeout(() => this.hooks.onEnd(payload), 1000); }

  // ---------- update ----------
  tickJuice(dt, advanceClock) {
    if (advanceClock) this.t += dt;
    if (this.veil > 0) this.veil = Math.max(0, this.veil - dt * 0.85);
    for (const p of this.parts) { p.t += dt; if (p.g) p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; }
    this.parts = this.parts.filter(p => p.t < p.life);
    for (const p of this.pops) { p.t += dt; p.y -= 36 * dt; }
    this.pops = this.pops.filter(p => p.t < (p.life || 0.85));
    for (const f of this.fx) f.t += dt; this.fx = this.fx.filter(f => f.t < f.life);
    for (const g of this.ghosts) g.t += dt; if (this.ghosts.length) this.ghosts = this.ghosts.filter(g => g.t < GHOST_T);
    for (const b of this.blood) b.t += dt; this.blood = this.blood.filter(b => b.t < b.life);
    for (const f of this.fly) f.t += dt; this.fly = this.fly.filter(f => f.t < f.life);
    for (const s of this.casings) { s.t += dt; s.vy += 520 * dt; s.x += s.vx * dt; s.y += s.vy * dt; if (s.y > s.fy) { s.y = s.fy; s.vy *= -0.35; s.vx *= 0.6; } }
    this.casings = this.casings.filter(s => s.t < s.life);
    this.shake *= Math.pow(0.02, dt);
    this.kickX *= Math.pow(0.04, dt);
  }
  update(dt) {
    const real = dt;
    if (!SIM) {
      if (this.intro > 0) this.intro = Math.max(0, this.intro - real);
      if (this.bossFlash > 0) this.bossFlash = Math.max(0, this.bossFlash - real * 0.65);
      if (this.bossCard > 0) this.bossCard = Math.max(0, this.bossCard - real);
      let slow = 1;
      if (this.bossHold > 0) { this.bossHold = Math.max(0, this.bossHold - real); slow = 0.46; }
      if (this.finale > 0) { this.finale = Math.max(0, this.finale - real); slow = 0.3; }
      dt = real * slow;
    }
    if (!SIM && this.hitStop > 0 && this.state === 'play') {
      this.hitStop = Math.max(0, this.hitStop - dt);
      this.tickJuice(dt * 0.22, true);
      return;
    }
    this.tickJuice(dt, this.state === 'play');
    if (this.state !== 'play') return;
    if (AUTOPLAY && !SIM) this.autopilot();

    // waves
    const boardClear = !this.spawnQ.length && !this.zs.length;
    if (boardClear && !this.wasClear && this.wave > 0 && this.wave < this.info.waves && !SIM) {
      this.veil = Math.max(this.veil || 0, 0.42); this.veilCol = '255,236,190';
      if (this.hooks.onClear) this.hooks.onClear(this.wave);
    }
    this.wasClear = boardClear;
    if (boardClear) {
      // Between waves (not before the first, not after the last — that break is the result screen).
      // Ask once per gap. The hook's promise holds the countdown; a skipped ad resolves immediately
      // and the game was never paused. Pausing itself happens inside the ad "before" callback.
      if (!this.gapBreakSent && this.wave > 0 && this.wave < this.info.waves && !SIM && this.hooks.onBreak) {
        this.gapBreakSent = true;
        const ret = this.hooks.onBreak();
        if (ret && typeof ret.then === 'function') {
          this.breakPending = true;
          ret.finally(() => { this.breakPending = false; });
        }
      }
      if (!this.breakPending) {
        this.waveGap -= dt;
        if (this.waveGap <= 0) {
          if (this.wave >= this.info.waves) { this.win(); return; }
          if (this.wave > 0 && this.wave % 3 === 0 && !this.perkShownFor) { this.perkShownFor = this.wave; this.offerPerks(); return; }
          this.perkShownFor = 0; this.wave++; this.spawnQ = this.buildWave(); this.spawnT = (this.N === 1 && this.wave === 1) ? 2.6 : 0.3; this.waveGap = 2.0;
          !SIM && this.hooks.onWave && this.hooks.onWave(this.wave, this.info.waves, this.daily ? this.wave === this.daily.bossWave : this.wave === this.info.waves && this.info.boss);
        }
      }
    } else this.gapBreakSent = false;
    if (this.spawnQ.length) { this.spawnT -= dt; while (this.spawnQ.length && this.spawnT <= 0) { const s = this.spawnQ.shift(); this.spawn(s); this.spawnT += (this.spawnQ[0] ? this.spawnQ[0].delay : 0); } }

    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    if (this.frenzy > 0) this.frenzy -= dt;

    // supply drops
    this.dropT -= dt;
    if (this.dropT <= 0 && this.zs.length) {
      const ks = ['scrap', 'scrap', 'frenzy', 'turret', 'repair'];
      if (this.daily) { this.dropT = 9 + this.R() * 5; this.drops.push({ k: ks[Math.floor(this.R() * ks.length)], x: 70 + this.R() * 260, y: -20, t: 0 }); }
      else { this.dropT = rnd(9, 14); this.drops.push({ k: ks[Math.floor(Math.random() * ks.length)], x: rnd(70, 330), y: -20, t: 0 }); }
    }
    for (const d of this.drops) { d.t += dt; d.y += 38 * dt; d.x += Math.sin(d.t * 2) * 12 * dt; if (d.y > this.wallY - 20) d.dead = true; }
    this.drops = this.drops.filter(d => !d.dead);

    // zombies
    const wy = this.wallY;
    this._sc.length = 0;
    for (const z of this.zs) if (z.t === 'screamer' && !z.dead) this._sc.push(z);
    for (const z of this.zs) {
      if (z.flash > 0) z.flash -= dt;
      if (z.numT > 0) z.numT -= dt;
      if (z.slowT > 0) z.slowT -= dt;
      if (z.guard > 0) z.guard -= dt;
      if (z.air > 0) z.air -= dt;
      if (z.kb > 0) z.kb = Math.max(0, z.kb - dt * 34);
      z.aura = 0;
      if (z.t !== 'screamer') for (let i = 0; i < this._sc.length; i++) {
        const s = this._sc[i]; const dx = z.x - s.x, dy = z.y - s.y;
        if (dx * dx + dy * dy < 100 * 100) { z.aura = 1; break; }
      }
      const stopY = z.t === 'spitter' ? wy - 150 : wy - z.r * 0.6;
      if (z.t === 'leaper' && z.y < stopY - 40) {
        z.leapT -= dt;
        if (z.leapT <= 0) { z.leapT = 1.9; z.y = Math.min(stopY, z.y + 56); z.air = 0.42; if (!SIM && (this.fxLevel ?? 2) > 0) this.burst(z.x, z.y, '#c8d0a8', 4, 70); }
      }
      const pace = (z.slowT > 0 ? 0.58 : 1) * (z.aura ? 1.22 : 1);
      if (z.y < stopY) { z.y += z.sp * pace * dt; z.x += Math.sin(this.t * 2 + z.wob) * 8 * dt; }
      else if (z.finale) this.finaleBeat(z, dt);
      else {
        z.atk -= dt;
        if (z.atk <= 0) {
          z.atk = z.t === 'spitter' ? 2.2 : 1;
          if (z.t === 'spitter') this.blobs.push({ x: z.x, y: z.y, sy: z.y, tx: z.x, ty: wy, t: 0, dmg: z.dmg });
          else this.hitWall(z.dmg, z.x, z.t);
          if (this.over) return;
        }
      }
    }
    for (const b of this.blobs) { b.t += dt; b.y += 220 * dt; if (b.y >= b.ty) { b.dead = true; this.hitWall(b.dmg, b.x); this.burst(b.x, b.ty, '#d9f99d', 6, 100); if (this.over) return; } }
    this.blobs = this.blobs.filter(b => !b.dead);

    // turrets fire
    const dmgMult = (1 + 0.15 * (this.up.dmg || 0)) * (1 + 0.25 * (this.perks.dmg || 0)) * (this._hc || 1) * ((this.daily && this.daily.dmg) || 1);
    const rateMult = (1 + 0.2 * (this.perks.rate || 0)) * (this.frenzy > 0 ? 2 : 1);
    const crit = 0.15 * (this.perks.crit || 0);
    const live = this.zs.filter(z => !z.dead);
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i]; if (!s) continue; if (s.born > 0) s.born -= dt; if (s.kick > 0) s.kick -= dt * 6;
      if (this.drag && this.drag.from === i) continue;
      s.cd -= dt; if (!live.length) continue;
      const p = this.slotPos(i);
      // target: closest to wall
      const T = TIERS[s.lv];
      const range = T.kind === 'flame' ? 170 : T.kind === 'mortar' ? 360 : 290 + s.lv * 22;
      let tg = null; for (const z of live) if (!z.dead && z.y > -10 && (!tg || z.y > tg.y) && Math.hypot(z.x - p.x, z.y - p.y) < range) tg = z; if (!tg) continue;
      const want = Math.atan2(tg.y - p.y, tg.x - p.x); s.ang += (want - s.ang) * Math.min(1, dt * 18);
      if (s.cd > 0) continue;
      s.cd = 1 / (T.rate * rateMult); s.kick = 1;
      const base = 6 * T.dmg * dmgMult; const isCrit = Math.random() < crit; const d = base * (isCrit ? 3 : 1);
      const mx = p.x + Math.cos(s.ang) * 20, my = p.y + Math.sin(s.ang) * 20;
      if (T.kind === 'bullet' || T.kind === 'frost') this.shots.push({ k: 'b', x: mx, y: my, tx: tg, vx: Math.cos(s.ang) * 900, vy: Math.sin(s.ang) * 900, d, crit: isCrit, col: T.col, slow: T.kind === 'frost' });
      else if (T.kind === 'shot') for (let k = 0; k < T.pellets; k++) { const a = s.ang + (k - (T.pellets - 1) / 2) * 0.09; this.shots.push({ k: 'b', x: mx, y: my, vx: Math.cos(a) * 850, vy: Math.sin(a) * 850, d, crit: isCrit, col: T.col }); }
      else if (T.kind === 'rocket') this.shots.push({ k: 'r', x: mx, y: my, tx: tg, sp: 520, d, splash: T.splash, crit: isCrit, col: T.col });
      else if (T.kind === 'mortar') this.shots.push({ k: 'm', x: mx, y: my, tx: tg, sp: 420, d, splash: T.splash, crit: isCrit, col: T.col });
      else if (T.kind === 'flame') {
        for (const z of live) {
          if (z.dead) continue;
          const dx = z.x - p.x, dy = z.y - p.y, dist = Math.hypot(dx, dy);
          if (dist > 168 || dist < 1) continue;
          let dlt = Math.abs(Math.atan2(dy, dx) - s.ang); if (dlt > Math.PI) dlt = Math.PI * 2 - dlt;
          if (dlt < 0.55) this.hurt(z, d * 0.55, isCrit);
        }
        if (!SIM) this.fx.push({ k: 'flame', x: mx, y: my, ang: s.ang, t: 0, life: 0.12, col: T.col });
      }
      else if (T.kind === 'tesla') { let cur = tg, pts = [[mx, my]], hit = new Set(); for (let c = 0; c < T.chain && cur; c++) { pts.push([cur.x, cur.y]); hit.add(cur); this.hurt(cur, d * (1 - c * 0.12), isCrit && c === 0); let nx = null, nd = 1e9; for (const z of live) if (!z.dead && !hit.has(z)) { const dd = Math.hypot(z.x - cur.x, z.y - cur.y); if (dd < 120 && dd < nd) { nd = dd; nx = z; } } cur = nx; } this.fx.push({ k: 'zap', pts, t: 0, life: 0.12, col: T.col }); SFX.hit(); }
      else if (T.kind === 'laser') { const ex = mx + Math.cos(s.ang) * 900, ey = my + Math.sin(s.ang) * 900; for (const z of live) { if (z.dead) continue; const t2 = ((z.x - mx) * (ex - mx) + (z.y - my) * (ey - my)) / (900 * 900); if (t2 < 0) continue; const qx = mx + (ex - mx) * t2, qy = my + (ey - my) * t2; if (Math.hypot(z.x - qx, z.y - qy) < z.r + 4) this.hurt(z, d, isCrit); } this.fx.push({ k: 'beam', x1: mx, y1: my, x2: ex, y2: ey, t: 0, life: 0.1, col: T.col }); }
      if (T.kind === 'flame') SFX.flame();
      else if (T.kind === 'frost') SFX.frost();
      else if (T.kind === 'mortar') SFX.whistle();
      else if (T.kind !== 'tesla') SFX.shoot();
      if (T.kind !== 'tesla' && T.kind !== 'flame' && (T.rate < 3 || (this.frames & 1))) this.muzzle(mx, my, s.ang, T.col);
    }
    // projectiles
    for (const b of this.shots) {
      if (b.k === 'b') {
        b.x += b.vx * dt; b.y += b.vy * dt; if (b.y < -40 || b.x < -10 || b.x > W + 10 || b.y > this.H) { b.dead = true; continue; }
        for (const z of this.zs) { if (z.dead) continue; const dx = z.x - b.x, dy = z.y - b.y; if (dx * dx + dy * dy < (z.r + 3) ** 2) { this.hurt(z, b.d, b.crit, b.slow); this.spark(b.x, b.y, '#ffe7a3', 4, 120, 280); this.hitFx(b.x, b.y, b.col); b.dead = true; SFX.hit(); break; } }
      } else {
        if (b.tx && b.tx.dead) { let n = null; for (const z of this.zs) if (!z.dead && (!n || z.y > n.y)) n = z; b.tx = n; }
        const tx = b.tx ? b.tx.x : b.x, ty = b.tx ? b.tx.y : b.y - 100; const a = Math.atan2(ty - b.y, tx - b.x);
        b.x += Math.cos(a) * b.sp * dt; b.y += Math.sin(a) * b.sp * dt;
        if (Math.random() < 0.6) this.parts.push({ x: b.x, y: b.y, vx: rnd(-20, 20), vy: rnd(-20, 20), life: 0.3, t: 0, col: '#888', r: 2.5 });
        if (!b.tx || Math.hypot(tx - b.x, ty - b.y) < 10) {
          b.dead = true; for (const z of this.zs) if (!z.dead && Math.hypot(z.x - b.x, z.y - b.y) < b.splash + z.r) this.hurt(z, b.d, false);
          this.burst(b.x, b.y, '#ff9f1a', 16, 220); this.burst(b.x, b.y, '#ffe066', 6, 140); this.spark(b.x, b.y, '#ffd27a', 8, 210, 260); this.fx.push({ k: 'ring', x: b.x, y: b.y, r: b.splash, t: 0, life: 0.25 }); this.addShake(2.4, b.x); this.punch(0.035); SFX.boom();
        }
      }
    }
    this.shots = this.shots.filter(b => !b.dead);
    this.zs = this.zs.filter(z => !z.dead);
  }
  finaleBeat(z, dt) {
    const f = z.finale;
    if (z.phase === 'walk') { z.phase = 'recover'; z.phaseT = f.first || 0.9; }
    if (z.phase === 'recover') {
      z.phaseT -= dt;
      if (z.phaseT <= 0) { z.phase = 'wind'; z.wind = z.windMax || f.wind || 1.25; z.opened = 1; }
      return;
    }
    if (z.phase !== 'wind') return;
    z.wind -= dt;
    if (z.wind > 0) return;
    z.wind = 0;
    z.phase = 'recover';
    z.phaseT = f.recover || 2.5;
    this.hitWall(f.slam || 6, z.x, 'boss');
    if (this.over || SIM) return;
    this.addShake(12, z.x);
    this.punch(0.09);
    this.veil = Math.min(0.48, (this.veil || 0) + 0.22);
    this.veilCol = '90,48,16';
    this.fx.push({ k: 'ring', x: z.x, y: this.wallY - 4, r: 96, t: 0, life: 0.42, col: f.tint || '#ffb347' });
    this.burst(z.x, this.wallY, f.tint || '#ffb347', 22, 240);
    SFX.boom();
  }
  drawSkyTitle(c, card) {
    const dur = 6.2;
    const age = dur - card;
    const rise = Math.min(1, Math.max(0, age / 0.75));
    const ease = 1 - Math.pow(1 - rise, 3);
    const fadeIn = Math.min(1, Math.max(0, age / 0.4));
    const fadeOut = age < 4.8 ? 1 : Math.max(0, 1 - (age - 4.8) / 1.4);
    const y = 152 - (1 - ease) * 190;
    c.setTransform(this.bs, 0, 0, this.bs, 0, 0);
    c.globalAlpha = fadeIn * fadeOut;
    c.font = '900 28px Russo One, system-ui, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 7; c.strokeStyle = '#1a0c08';
    c.strokeText(this.bossTitle, W / 2, y);
    c.fillStyle = '#ffb347';
    c.fillText(this.bossTitle, W / 2, y);
    c.globalAlpha = 1;
    this.base();
  }
  drawFinaleBar(c) {
    const z = (this.zs || []).find(zz => zz.finale && !zz.dead);
    if (!z) return;
    const pct = Math.max(0, z.hp / z.max);
    const col = (z.finale && z.finale.tint) || '#ffb347';
    c.setTransform(this.bs, 0, 0, this.bs, 0, 0);
    const x = 28, y = 196, w = 344, h = 16;
    c.fillStyle = 'rgba(10,8,12,0.86)';
    rr(c, x - 10, y - 26, w + 20, h + 40, 10); c.fill();
    c.strokeStyle = col; c.lineWidth = 2; c.stroke();
    c.font = '700 15px Russo One, system-ui, sans-serif';
    c.textAlign = 'left'; c.textBaseline = 'middle';
    c.lineWidth = 4; c.strokeStyle = '#1a0c08';
    c.strokeText(z.finale.title, x, y - 12);
    c.fillStyle = '#ffe7c2';
    c.fillText(z.finale.title, x, y - 12);
    c.textAlign = 'right'; c.font = '700 12px Russo One, system-ui, sans-serif';
    c.fillStyle = '#fff6e0';
    c.fillText(Math.ceil(pct * 100) + '%', x + w, y - 12);
    c.fillStyle = '#1a1210';
    rr(c, x, y, w, h, 5); c.fill();
    c.fillStyle = col;
    rr(c, x, y, Math.max(6, w * pct), h, 5); c.fill();
    c.globalAlpha = 0.4; c.fillStyle = '#fff';
    c.fillRect(x + 2, y + 2, Math.max(2, w * pct - 4), 4);
    c.globalAlpha = 1;
    this.base();
  }
  drawFinaleOrnament(c, z) {
    const f = z.finale;
    const col = f.tint || '#ffb347';
    const head = z.y - z.r * 2.05;
    c.save();
    if (f.id === 'bellower') {
      c.strokeStyle = col; c.globalAlpha = 0.85; c.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        const rad = 16 + i * 12 + Math.sin(this.t * 6 + i) * 2;
        c.beginPath(); c.arc(z.x, head, rad, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
      }
    } else if (f.id === 'mason') {
      c.fillStyle = '#d9cbb6';
      c.fillRect(z.x - 34, head - 6, 20, 16);
      c.fillRect(z.x + 12, head - 2, 18, 14);
      c.fillStyle = '#8d7d68';
      c.fillRect(z.x - 34, head - 6, 20, 4);
      c.fillRect(z.x + 12, head - 2, 18, 3);
    } else {
      c.strokeStyle = col; c.lineWidth = 2;
      c.beginPath(); c.moveTo(z.x, head - 34); c.lineTo(z.x, head - 6); c.stroke();
      c.globalAlpha = 0.55 + Math.sin(this.t * 5) * 0.2;
      c.fillStyle = '#fff4c8';
      c.beginPath(); c.arc(z.x, head, 8, 0, 7); c.fill();
      c.fillStyle = col; c.globalAlpha = 0.35;
      c.beginPath(); c.arc(z.x, head, 18, 0, 7); c.fill();
    }
    c.restore();
    if (z.phase === 'wind') {
      const u = 1 - Math.max(0, z.wind) / (z.windMax || 1);
      c.save();
      c.globalAlpha = 0.45 + u * 0.5;
      c.strokeStyle = col; c.lineWidth = 6;
      c.beginPath(); c.moveTo(z.x, z.y - z.r); c.lineTo(z.x, this.wallY); c.stroke();
      const rad = 22 + u * 86;
      c.strokeStyle = '#fff6d8'; c.lineWidth = 4;
      c.beginPath(); c.ellipse(z.x, this.wallY - 4, rad, rad * 0.32, 0, 0, 7); c.stroke();
      c.globalAlpha = 0.22 + u * 0.45; c.fillStyle = col;
      c.beginPath(); c.ellipse(z.x, this.wallY - 4, rad, rad * 0.32, 0, 0, 7); c.fill();
      c.restore();
    }
  }
  hitWall(d, x, who) {
    if (this.nights && who && who !== 'boss') this.leaks = (this.leaks || 0) + 1;
    this.wall -= d; this.addShake(1.4 + d * 0.9 + (who === 'brute' ? 5 : who === 'boss' ? 8 : 0), x); this.punch(d >= 4 ? 0.05 : 0.028); SFX.bite(); haptic(d >= 4 ? 'heavy' : 'rigid');
    this.burst(x, this.wallY, '#a8a29e', who === 'brute' || who === 'boss' ? 14 : 6, 120); this.spark(x, this.wallY - 6, '#e7d3b0', who === 'brute' ? 10 : 4, 110, 360);
    this.pop(x, this.wallY - 14, '-' + d, '#ff4d4d', 16 + d);
    if ((this.fxLevel ?? 2) > 0) { this.veil = Math.min(0.4, (this.veil || 0) + 0.1 + d * 0.035); this.veilCol = '140,24,18'; }
    if (this.wall <= 0) { this.wall = 0; this.lose(); }
  }
  offerPerks() {
    let pick;
    if (this.daily && this._perkQ && this._perkQ.length) {
      pick = this._perkQ.shift().filter(id => PERKS[id] && !(id === 'free' && !this.empty().length));
      const roll = () => this.R();
      while (pick.length < 3) {
        const keys = Object.keys(PERKS).filter(k => !pick.includes(k) && !(k === 'free' && !this.empty().length));
        if (!keys.length) break;
        pick.push(keys[Math.floor(roll() * keys.length)]);
      }
    } else {
      const keys = Object.keys(PERKS).filter(k => !(k === 'free' && !this.empty().length));
      pick = []; while (pick.length < 3 && keys.length) pick.push(keys.splice(Math.floor(Math.random() * keys.length), 1)[0]);
    }
    if (SIM) { const pri = ['dmg', 'rate', 'free', 'crit', 'repair', 'luck', 'scrap', 'slow']; this._simPerk = pick.sort((a, b) => pri.indexOf(a) - pri.indexOf(b))[0]; this.state = 'perk'; return; }
    this.state = 'perk'; SFX.power(); this.hooks.onPerk(pick);
  }
  revive() {
    this.over = false; this.wall = Math.max(this.wall, this.wallMax * 0.6); this.state = 'play'; this.last = performance.now();
    for (const z of this.zs) if (z.y > this.wallY - 200 && z.t !== 'boss') z.dead = true; else if (z.t === 'boss') z.y = Math.min(z.y, 60);
    this.zs = this.zs.filter(z => !z.dead); this.pop(200, this.wallY - 80, 'WALL REBUILT!', '#4ade80', 30); this.burst(200, this.wallY, '#4ade80', 30, 260);
  }

  autopilot() {
    // self-play bot: merge highest equal pair, deploy when affordable, grab drops
    if (this.state !== 'play') return;
    this.botT = (this.botT || 0) - 1 / 60; if (this.botT > 0) return; this.botT = this.botDelay || 0.35;
    if (!this.botNoDrops) for (const d of this.drops) if (d.y > 120) { this.collectDrop(d); return; }
    const by = {}; this.slots.forEach((s, i) => { if (s && s.lv < MAXLV) (by[s.lv] = by[s.lv] || []).push(i); });
    const lvls = Object.keys(by).map(Number).sort((a, b) => b - a);
    for (const l of lvls) if (by[l].length >= 2) { this.merge(by[l][1], by[l][0]); return; }
    if (this.scrap >= this.deployCost() && this.empty().length) this.deploy();
  }

  autoGfx() {
    const q = new URLSearchParams(location.search).get('q');
    if (q === 'low' || q === 'medium' || q === 'high') return q;
    const mem = navigator.deviceMemory || 8;
    let phone = false;
    try { phone = matchMedia('(pointer: coarse)').matches; } catch (e) {}
    if (mem <= 2) return 'low';
    if (phone) return 'medium';
    return 'high';
  }
  setQuality(mode) {
    const q = mode || 'auto';
    this.gfxPref = q;
    this.gfxLock = q === 'low' || q === 'medium' || q === 'high';
    this.gfx = this.gfxLock ? q : this.autoGfx();
  }
  gfxCap() {
    const g = this.gfx || 'high';
    if (g === 'low') return { lights: 2, embers: 6, ash: 0, casings: 0, blood: 4, rim: 0, layers: 1, haze: 0 };
    if (g === 'medium') return { lights: 5, embers: 16, ash: 12, casings: 10, blood: 8, rim: 1, layers: 3, haze: 1 };
    return { lights: 8, embers: 26, ash: 20, casings: 16, blood: 12, rim: 1, layers: 3, haze: 1 };
  }
  noteFps() {
    if (this.gfxLock || this.gfx === 'low') return;
    if (this.state !== 'play' || (this.intro || 0) > 0) { this._lowS = 0; return; }
    if (this.fps < 22) return;
    if (this.fps < 50) this._lowS = (this._lowS || 0) + 1; else this._lowS = 0;
    if (this._lowS >= 4) {
      const next = this.gfx === 'high' ? 'medium' : 'low';
      this.gfx = next; this._lowS = 0;
      if (this.onQuality) this.onQuality(next);
    }
  }

  // ---------- render (painted plate, premium 2D pass) ----------
  spr(name, fb, X, Y, h, rot = 0, sq = 0, flash = 0, alpha = 1, pivot = 1) {
    const c = this.ctx, e = IMG[name], b = this.bs; let img, w;
    if (e) { img = pick(e, h * b); w = h * e.aspect; } else if (fb) { img = fb; w = h * fb.width / fb.height; } else return 0;
    const co = Math.cos(rot), si = Math.sin(rot), sx = 1 + sq, sy = 1 - sq;
    const zf = this.zoom || 1, cx = this.zoomX ?? 200, cy = this.zoomY ?? (this.wallY || 400) * 0.42;
    c.setTransform(b * co * sx * zf, b * si * sx * zf, -b * si * sy * zf, b * co * sy * zf, b * (zf * (X + this.shx) + cx * (1 - zf)), b * (zf * (Y + this.shy) + cy * (1 - zf)));
    if (alpha < 1) c.globalAlpha = alpha;
    c.drawImage(img, -w / 2, -h * pivot, w, h);
    if (flash > 0) { c.globalAlpha = Math.min(1, flash * 14) * 0.9 * alpha; c.drawImage(e && e.white ? pick(e, h * b, true) : img, -w / 2, -h * pivot, w, h); }
    c.globalAlpha = 1; this.base(); return w;
  }
  base() {
    const b = this.bs, z = this.zoom || 1;
    const cx = this.zoomX ?? 200, cy = this.zoomY ?? (this.wallY || 400) * 0.42;
    this.ctx.setTransform(b * z, 0, 0, b * z, b * (this.shx + cx * (1 - z)), b * (this.shy + cy * (1 - z)));
  }
  lightDot() {
    if (this._ldot) return this._ldot;
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d');
    const r = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,236,196,0.95)'); r.addColorStop(0.28, 'rgba(255,150,48,0.45)'); r.addColorStop(1, 'rgba(255,80,0,0)');
    x.fillStyle = r; x.fillRect(0, 0, 128, 128); return (this._ldot = cv);
  }
  fadeCut(img, y0, y1, fadeTop, fadeBot) {
    const cv = document.createElement('canvas');
    const sh = Math.max(2, Math.round(y1 - y0));
    cv.width = img.width; cv.height = sh;
    const x = cv.getContext('2d');
    x.drawImage(img, 0, y0, img.width, y1 - y0, 0, 0, img.width, sh);
    x.globalCompositeOperation = 'destination-in';
    const g = x.createLinearGradient(0, 0, 0, sh);
    g.addColorStop(0, fadeTop ? 'rgba(0,0,0,0)' : 'rgba(0,0,0,1)');
    g.addColorStop(fadeTop || 0.001, 'rgba(0,0,0,1)');
    g.addColorStop(1 - (fadeBot || 0.001), 'rgba(0,0,0,1)');
    g.addColorStop(1, fadeBot ? 'rgba(0,0,0,0)' : 'rgba(0,0,0,1)');
    x.fillStyle = g; x.fillRect(0, 0, cv.width, sh);
    return cv;
  }
  ensurePlate() {
    if (!BG || (this.plate && this.plate.w === this.cv.width)) return;
    const anchor = this.wallY + 16;
    let sc = W / BGW, y0 = anchor - BG_EDGE * BGH * sc;
    if (y0 > 0) { sc = anchor / (BG_EDGE * BGH); y0 = 0; }
    const edge = Math.round(BG_EDGE * BGH);
    this.plate = {
      w: this.cv.width, sc, y0, x0: (W - BGW * sc) / 2, drawW: BGW * sc, drawH: BGH * sc,
      sky: this.fadeCut(BG, 0, 340, 0, 0.22),
      mid: this.fadeCut(BG, 250, 560, 0.16, 0.14),
      street: this.fadeCut(BG, 470, edge + 12, 0.12, 0),
      yard: this.fadeCut(BG, edge - 6, BGH, 0.04, 0),
      skyY: 0, midY: 250, streetY: 470, yardY: edge - 6,
    };
  }
  drawPads(c) {
    for (let i = 0; i < COLS * ROWS; i++) {
      const c2 = i % COLS, r = Math.floor(i / COLS); const sx = 52 + c2 * 74, sy = this.gridY + r * 66;
      c.fillStyle = 'rgba(10,12,18,.55)'; rr(c, sx - 33, sy - 27, 66, 60, 13); c.fill();
      const g = c.createLinearGradient(0, sy - 29, 0, sy + 29); g.addColorStop(0, 'rgba(120,130,150,.55)'); g.addColorStop(1, 'rgba(40,46,60,.65)');
      c.fillStyle = g; rr(c, sx - 32, sy - 29, 64, 58, 12); c.fill(); c.strokeStyle = 'rgba(10,12,18,.9)'; c.lineWidth = 2.5; c.stroke();
      c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = 1.5; rr(c, sx - 29, sy - 26, 58, 20, 9); c.stroke();
      if (!this.slots[i]) {
        c.strokeStyle = 'rgba(250,204,21,.55)'; c.lineWidth = 2; c.beginPath();
        c.moveTo(sx, sy - 8); c.lineTo(sx, sy + 8); c.moveTo(sx - 8, sy); c.lineTo(sx + 8, sy); c.stroke();
      }
    }
  }
  drawBg(c) {
    const H = this.H;
    const drift = Math.sin(this.t * 0.22) * 5;
    const cap = this.gfxCap();
    c.fillStyle = '#1a1614'; c.fillRect(-20, -20, W + 40, H + 40);
    if (BG) {
      this.ensurePlate();
      const p = this.plate;
      const band = (img, srcY, par) => {
        if (!img) return;
        const ox = (this.shx + drift) * par;
        c.drawImage(img, p.x0 + ox, p.y0 + srcY * p.sc, p.drawW, img.height / img.width * p.drawW);
      };
      if (cap.layers < 2) {
        c.drawImage(BG, p.x0, p.y0, p.drawW, p.drawH);
      } else {
        band(p.sky, p.skyY, 0.22);
        band(p.mid, p.midY, 0.45);
        band(p.street, p.streetY, 0.72);
        band(p.yard, p.yardY, 0.08);
      }
      const f = c.createLinearGradient(0, 0, 0, 120); f.addColorStop(0, 'rgba(10,8,14,.72)'); f.addColorStop(1, 'rgba(10,8,14,0)'); c.fillStyle = f; c.fillRect(0, 0, W, 120);
    } else {
      const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#221a14'); g.addColorStop(0.6, '#3a2c20'); g.addColorStop(1, '#1d1822'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.fillStyle = '#4a4c55'; c.fillRect(0, this.wallY, W, H - this.wallY);
    }
    this.drawPads(c);
  }
  // cosmetics (visual only)
  tracerCol(def) { const t = this.cos && this.cos.tracer; return !t ? def : t === 'rainbow' ? `hsl(${(this.t * 240) % 360 | 0},100%,65%)` : t; }
  killCol(i) { const k = this.cos && this.cos.kill; return k ? k[(Math.random() * k.length) | 0] : i ? '#9b1c1c' : '#6fbf4f'; }
  tierMips(canvas) {
    const mips = [canvas];
    while (mips[mips.length - 1].height > 24) {
      const src = mips[mips.length - 1];
      const c = document.createElement('canvas');
      c.height = Math.max(1, Math.round(src.height / 2));
      c.width = Math.max(1, Math.round(c.height * src.width / src.height));
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
      x.drawImage(src, 0, 0, c.width, c.height);
      mips.push(c);
    }
    const white = mips.map(src => {
      const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
      const x = c.getContext('2d');
      x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      return c;
    });
    return { aspect: canvas.width / canvas.height, mips, white };
  }
  stamp(ctx, entry, cx, cy, h) {
    const im = entry.mips[0];
    const w = h * entry.aspect;
    ctx.drawImage(im, cx - w / 2, cy - h / 2, w, h);
  }
  // Tiers 9–12 have no source painting. They are built from the painted guns so the shading stays.
  ensureTierArt() {
    if (this._tierArt || !IMG.t_mg || !IMG.t_rocket || !IMG.t_tesla || !IMG.turret || !IMG.t_gun) return;
    const paint = (draw, tint, amt) => {
      const src = document.createElement('canvas'); src.width = 200; src.height = 240;
      const x = src.getContext('2d');
      x.imageSmoothingQuality = 'high';
      draw(x);
      const out = document.createElement('canvas'); out.width = src.width; out.height = src.height;
      const o = out.getContext('2d');
      o.drawImage(src, 0, 0);
      o.globalCompositeOperation = 'color';
      o.globalAlpha = amt;
      o.fillStyle = tint;
      o.fillRect(0, 0, out.width, out.height);
      o.globalCompositeOperation = 'destination-in';
      o.globalAlpha = 1;
      o.drawImage(src, 0, 0);
      o.globalCompositeOperation = 'source-atop';
      o.globalAlpha = 0.55;
      const g = o.createRadialGradient(100, 78, 4, 100, 78, 70);
      g.addColorStop(0, '#fff6d8'); g.addColorStop(0.45, tint); g.addColorStop(1, 'rgba(0,0,0,0)');
      o.fillStyle = g; o.beginPath(); o.arc(100, 78, 70, 0, 7); o.fill();
      return out;
    };
    const put = (name, canvas) => { IMG[name] = this.tierMips(canvas); };
    put('t_flamer', paint(x => {
      this.stamp(x, IMG.t_mg, 100, 132, 210);
      this.stamp(x, IMG.t_gun, 100, 78, 120);
    }, '#ff6a1a', 0.72));
    put('t_frost', paint(x => {
      this.stamp(x, IMG.turret, 100, 150, 168);
      this.stamp(x, IMG.t_tesla, 100, 108, 150);
    }, '#7ee0ff', 0.7));
    put('t_mortar', paint(x => {
      this.stamp(x, IMG.t_rocket, 100, 148, 188);
      this.stamp(x, IMG.t_gun, 100, 86, 150);
    }, '#facc15', 0.42));
    put('t_apex', paint(x => {
      this.stamp(x, IMG.t_mg, 100, 150, 200);
      this.stamp(x, IMG.t_rocket, 100, 96, 132);
      this.stamp(x, IMG.t_tesla, 100, 118, 92);
    }, '#ffe38a', 0.5));
    this._tierArt = 1;
  }
  drawTurret(c, x, y, s, alpha = 1) {
    this.ensureTierArt();
    const T = TIERS[s.lv]; const sc = s.born > 0 ? 1 + s.born * 1.2 : 1; const n = this.tkey ? this.tkey(TIMG[s.lv]) : TIMG[s.lv];
    if (!IMG[n]) return this.drawTurretOld(c, x, y, s, alpha);
    const R = (19 + Math.min(s.lv, 8) * 0.7) * sc;
    // tier ring
    c.globalAlpha = alpha; c.drawImage(SPR.shadow, x - R * 1.2, y + R * 0.3, R * 2.4, R * 0.8);
    const g = c.createRadialGradient(x, y - R * 0.3, R * 0.2, x, y, R); g.addColorStop(0, '#fff'); g.addColorStop(0.35, T.col); g.addColorStop(1, shade(T.col));
    c.fillStyle = g; c.beginPath(); c.arc(x, y + 4, R, 0, 7); c.fill(); c.lineWidth = 2.5; c.strokeStyle = '#0a0f18'; c.stroke();
    if (s.lv >= 7) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = alpha * (0.35 + Math.sin(this.t * 6) * 0.15); c.fillStyle = T.col; c.beginPath(); c.arc(x, y + 4, R * 1.25, 0, 7); c.fill(); c.globalCompositeOperation = 'source-over'; }
    c.globalAlpha = 1;
    const kick = Math.max(0, s.kick), breath = 1 + Math.sin(this.t * 2.4 + x * 0.05) * 0.02;
    const h = 62 * sc * breath;
    const ox = -Math.cos(s.ang) * kick * 6, oy = -Math.sin(s.ang) * kick * 6;
    const idle = Math.sin(this.t * 1.3 + x * 0.02) * 0.03;
    this.spr(n, null, x + ox, y + oy, h, s.ang + Math.PI / 2 + idle, kick * 0.16, 0, alpha, 0.62);
    if (s.born > 0.02 && (this.fxLevel ?? 2) > 0) {
      const u = 1 - Math.min(1, s.born / 0.35);
      c.save(); c.translate(x, y); c.rotate(-0.6 + u * 1.4); c.globalCompositeOperation = 'lighter'; c.globalAlpha = (1 - u) * 0.65 * alpha;
      const g = c.createLinearGradient(-30, 0, 30, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, '#fff6d0'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(-34, -8, 68, 16); c.restore(); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    }
    if (kick > 0.82 && !s._cased && (this.gfxCap().casings > 0) && this.casings.length < this.gfxCap().casings && (this.tiers[s.lv] && this.tiers[s.lv].kind !== 'tesla' && this.tiers[s.lv].kind !== 'laser' && this.tiers[s.lv].kind !== 'flame')) {
      s._cased = true;
      const a = s.ang + 1.4;
      this.casings.push({ x: x + ox, y: y + oy, vx: Math.cos(a) * 90, vy: Math.sin(a) * 70 - 40, fy: y + 18, t: 0, life: 0.7 });
    }
    if (kick < 0.3) s._cased = false;
    if (kick > 0.35 && alpha > 0.5 && (this.fxLevel ?? 2) > 0) {
      const mx = x + ox + Math.cos(s.ang) * h * 0.62, my = y + oy + Math.sin(s.ang) * h * 0.62, fz = (16 + s.lv) * (0.7 + kick * 0.4);
      c.globalCompositeOperation = 'lighter';
      if (IMG.flash) c.drawImage(pick(IMG.flash, fz * this.bs), mx - fz / 2, my - fz / 2, fz, fz);
      c.fillStyle = 'rgba(255,236,190,.8)'; c.beginPath(); c.arc(mx, my, Math.max(2, fz * 0.18), 0, 7); c.fill();
      c.globalCompositeOperation = 'source-over';
    }
    // level badge
    const bx = x + 21 * sc, by = y + 19 * sc; c.globalAlpha = alpha;
    c.fillStyle = '#0a0f18'; c.beginPath(); c.arc(bx, by, 11, 0, 7); c.fill();
    const bg = c.createLinearGradient(0, by - 9, 0, by + 9); bg.addColorStop(0, '#ffe27a'); bg.addColorStop(1, '#e08a00'); c.fillStyle = bg; c.beginPath(); c.arc(bx, by, 9, 0, 7); c.fill();
    c.fillStyle = '#2a1a00'; c.font = '900 12px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';     c.fillText(s.lv, bx, by + 1);
    c.globalAlpha = 1;
  }
  drawTurretOld(c, x, y, s, alpha = 1) {
    const T = TIERS[s.lv]; const sc = s.born > 0 ? 1 + s.born * 1.2 : 1; c.save(); c.globalAlpha = alpha; c.translate(x, y); c.scale(sc, sc);
    c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(0, 14, 22, 7, 0, 0, 7); c.fill();
    c.fillStyle = '#3d3a48'; c.beginPath(); c.arc(0, 4, 19, 0, 7); c.fill();
    c.fillStyle = T.col; c.beginPath(); c.arc(0, 2, 14 + Math.min(s.lv, 8) * 0.5, 0, 7); c.fill();
    c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.arc(0, 4, 9, 0, 7); c.fill();
    c.rotate(s.ang + Math.PI / 2); const k = Math.max(0, s.kick) * 4;
    c.fillStyle = '#1f1d26'; const bw = s.lv >= 3 ? 7 : 5, bl = 16 + s.lv * 1.5;
    if (s.lv === 3 || s.lv === 4) { c.fillRect(-bw - 1, -bl + k, bw, bl); c.fillRect(1, -bl + k, bw, bl); } else c.fillRect(-bw / 2, -bl + k, bw, bl);
    if (s.lv >= 5) { c.fillStyle = T.col; c.fillRect(-bw / 2 - 1, -bl + k - 2, bw + 2, 4); }
    c.rotate(-(s.ang + Math.PI / 2));
    c.fillStyle = '#fff'; c.font = '900 13px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.7)'; c.strokeText(s.lv, 0, 3); c.fillText(s.lv, 0, 3);
    c.restore();
  }
  ensureFog() {
    if (this.fog) return;
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; const x = cv.getContext('2d');
    const g = x.createRadialGradient(128, 48, 8, 128, 48, 120); g.addColorStop(0, 'rgba(186,196,206,.22)'); g.addColorStop(1, 'rgba(186,196,206,0)');
    x.fillStyle = g; x.beginPath(); x.ellipse(128, 48, 120, 40, 0, 0, 7); x.fill(); this.fog = cv;
  }
  gatherLights() {
    const cap = this.gfxCap();
    const L = [];
    const flick = 0.82 + Math.sin(this.t * 11) * 0.12 + Math.sin(this.t * 23) * 0.06;
    const fires = [[78, 0.58, 78], [328, 0.46, 64], [118, 0.74, 36], [292, 0.82, 28]];
    for (let i = 0; i < fires.length && L.length < cap.lights; i++) L.push({ x: fires[i][0], y: this.wallY * fires[i][1], r: fires[i][2], k: 0.85 * flick, col: '#ff9a3c' });
    const lamps = [[96, 0.3, 34], [304, 0.24, 30]];
    for (const [x, yf, r] of lamps) if (L.length < cap.lights) L.push({ x, y: this.wallY * yf, r, k: 0.45, col: '#ffd7a0' });
    if (this.slots && cap.lights > 3) {
      for (let i = 0; i < this.slots.length && L.length < cap.lights; i++) {
        const s = this.slots[i]; if (!s || s.kick < 0.4) continue;
        const p = this.slotPos(i);
        L.push({ x: p.x + Math.cos(s.ang) * 28, y: p.y + Math.sin(s.ang) * 28, r: 36 + s.lv * 2, k: s.kick * 0.7, col: (this.tiers[s.lv] && this.tiers[s.lv].col) || '#fff' });
      }
    }
    return (this._lights = L);
  }
  drawLights(c) {
    const wy = this.wallY;
    c.fillStyle = 'rgba(8,12,24,0.28)'; c.fillRect(0, 0, W, wy);
    c.globalCompositeOperation = 'lighter';
    const dot = this.lightDot();
    for (const L of this._lights) {
      const s = L.r * 2.2 * (0.92 + L.k * 0.15);
      c.globalAlpha = Math.min(0.85, 0.35 + L.k * 0.45);
      c.drawImage(dot, L.x - s / 2, L.y - s / 2, s, s);
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
  litAt(x, y) {
    let a = 0;
    for (const L of this._lights) {
      const d = Math.hypot(x - L.x, y - L.y);
      if (d < L.r) a += (1 - d / L.r) * L.k;
    }
    return a > 1 ? 1 : a;
  }
  drawAtmosphere(c) {
    const fx = this.fxLevel ?? 2; if (fx <= 0) return;
    const wy = this.wallY;
    if (fx >= 1) {
      this.ensureFog();
      const x1 = ((this.t * 14) % (W + 200)) - 100;
      c.globalAlpha = 0.7;
      c.drawImage(this.fog, x1 - this.shx * 0.45, wy * 0.38, 210, 64);
      c.drawImage(this.fog, x1 - 240 - this.shx * 0.45, wy * 0.52, 170, 48);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'lighter';
      for (const e of this.embers) {
        const pulse = 0.045 + Math.sin(this.t * 2.4 + e.x) * 0.028;
        if (pulse <= 0) continue;
        c.fillStyle = `rgba(255,130,40,${pulse})`;
        c.beginPath(); c.arc(e.x - this.shx * 0.25, wy * e.yf, e.r * (0.86 + Math.sin(this.t * 3.1 + e.yf) * 0.14), 0, 6.283); c.fill();
      }
      c.globalCompositeOperation = 'source-over';
    }
    if (fx >= 2) {
      c.fillStyle = '#f4e6c8';
      for (const m of this.motes) {
        const yy = (m.y + this.t * m.v) % Math.max(40, wy - 28);
        const xx = m.x + Math.sin(this.t * 0.35 + m.p) * 10 + this.shx * 0.2;
        c.globalAlpha = 0.16 + Math.sin(this.t * 1.3 + m.p) * 0.1;
        c.fillRect(xx, yy, m.s, m.s);
      }
      c.globalAlpha = 1;
    }
    const cap = this.gfxCap();
    if (!this.rise) this.rise = Array.from({ length: 28 }, (_, i) => ({ x: (i * 47 + 11) % W, p: i * 1.7, s: 1.1 + (i % 4) * 0.4, v: 22 + (i % 6) * 7 }));
    c.fillStyle = '#ffb15a';
    const nE = Math.min(cap.embers, this.rise.length);
    for (let i = 0; i < nE; i++) {
      const m = this.rise[i];
      const span = Math.max(80, this.wallY - 20);
      const yy = this.wallY - 16 - ((this.t * m.v + m.p * 40) % span);
      const xx = m.x + Math.sin(this.t * 0.8 + m.p) * 8 + this.shx * 0.35;
      c.globalAlpha = 0.25 + (yy / this.wallY) * 0.45;
      c.fillRect(xx, yy, m.s, m.s + 1.2);
    }
    if (cap.ash) {
      c.fillStyle = '#c8c2b8';
      for (let i = 0; i < cap.ash; i++) {
        const yy = ((i * 29 + this.t * (8 + i % 5)) % (this.wallY + 30)) - 10;
        const xx = (i * 53 + Math.sin(this.t * 0.3 + i) * 16 + this.shx * 0.5) % W;
        c.globalAlpha = 0.12;
        c.fillRect(xx, yy, 1.4, 1.4);
      }
    }
    if (cap.haze) {
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = 'rgba(255,120,40,0.05)';
      c.beginPath(); c.ellipse(90, this.wallY * 0.58, 70, 22, -0.2, 0, 7); c.fill();
      c.beginPath(); c.ellipse(310, this.wallY * 0.46, 60, 18, 0.2, 0, 7); c.fill();
      c.globalCompositeOperation = 'source-over';
    }
    c.globalAlpha = 1;
  }
  render() {
    if (this.view) { this.view.frame(this); return; }
    if (!this.ctx) return;
    const c = this.ctx, H = this.H;
    // Shake offset uses the visual RNG so it does not consume gameplay rolls.
    const bossZ = (this.zs || []).find(z => z.t === 'boss' && !z.dead);
    const bz = this.bossFlash || 0;
    this.zoom = 1 + (bz > 0.05 ? bz * 0.07 : 0);
    this.zoomX = bossZ ? bossZ.x : 200;
    this.zoomY = bossZ ? bossZ.y : (this.wallY || 400) * 0.4;
    this.shx = (this.vr() - 0.5) * this.shake + this.kickX; this.shy = (this.vr() - 0.5) * this.shake; this.base();
    this.drawBg(c);
    this.gatherLights();
    this.drawLights(c);
    this.drawAtmosphere(c);
    // drops
    for (const d of this.drops) {
      const lab = { scrap: '🔩', frenzy: '×2', turret: '🔫', repair: '🧱' }[d.k];
      c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1; c.beginPath(); c.moveTo(d.x - 14, d.y - 10); c.lineTo(d.x, d.y - 40); c.lineTo(d.x + 14, d.y - 10); c.stroke();
      c.fillStyle = '#e5e7eb'; c.beginPath(); c.arc(d.x, d.y - 42, 16, Math.PI, 0); c.fill();
      const pulse = 1 + Math.sin(this.t * 8) * 0.08; c.save(); c.translate(d.x, d.y); c.scale(pulse, pulse);
      if (IMG.crate) { c.restore(); this.spr('crate', null, d.x, d.y + 15 * pulse, 32 * pulse); c.save(); c.translate(d.x, d.y); c.fillStyle = 'rgba(10,15,24,.75)'; c.beginPath(); c.arc(0, 1, 11, 0, 7); c.fill(); }
      else { c.fillStyle = '#b7791f'; c.fillRect(-15, -12, 30, 26); c.strokeStyle = '#facc15'; c.lineWidth = 3; c.strokeRect(-15, -12, 30, 26); }
      c.font = '900 14px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(lab, 0, 1); c.restore();
      c.font = '800 10px system-ui'; c.fillStyle = '#facc15'; c.textAlign = 'center'; c.fillText('TAP!', d.x, d.y + 24);
    }
    // blood stays on the street and fades
    for (const b of this.blood) {
      const a = 1 - b.t / b.life;
      c.fillStyle = `rgba(110,16,18,${0.55 * a})`;
      c.beginPath(); c.ellipse(b.x, b.y, b.r * 0.9, b.r * 0.38, b.x * 0.01, 0, 7); c.fill();
      c.fillStyle = `rgba(160,24,24,${0.35 * a})`;
      c.beginPath(); c.ellipse(b.x + 3, b.y - 1, b.r * 0.4, b.r * 0.18, 0.4, 0, 7); c.fill();
    }
    // zombies
    const zs = this.zs.slice().sort((a, b) => a.y - b.y);
    const cap = this.gfxCap();
    for (const z of zs) { const w = z.r * 2.6; c.globalAlpha = 0.55; c.drawImage(SPR.shadow, z.x - w / 2, z.y + z.r * 0.7 - w * 0.15, w, w * 0.3); c.globalAlpha = 1; }
    for (const z of zs) {
      const n = z._tint || ZIMG[z.t][Math.floor(z.wob * 10) % ZIMG[z.t].length];
      const ph = this.t * (z.t === 'runner' ? 14 : z.t === 'brute' || z.t === 'boss' ? 6 : 9) + z.wob;
      let h = z.r * (z.t === 'boss' ? 3.6 : 3.8);
      const ky = -(z.kb || 0);
      const hop = z.air > 0 ? Math.sin(Math.min(1, z.air / 0.42) * Math.PI) * z.r * 0.8 : 0;
      const feet = z.y + ky + z.r * 0.7 - hop, bob = (1 - Math.cos(ph * 2)) * 2.1;
      const stretch = Math.sin(ph) * 0.06;
      const squash = (z.flash > 0 ? z.flash * 2.4 : 0) + Math.sin(ph * 2) * 0.045 - stretch;
      if (IMG[n]) this.spr(n, null, z.x, feet - bob, h * (1 + stretch * 0.5), Math.sin(ph) * 0.08, squash, z.flash);
      else { const s = SPR[z.t]; const ww = z.r * 2.2; h = ww * 1.25; c.drawImage(s, z.x - ww / 2, z.y - h / 2, ww, h); if (z.flash > 0) { c.globalAlpha = 0.7; c.fillStyle = '#fff'; c.beginPath(); c.arc(z.x, z.y - 2, ww * 0.4, 0, 7); c.fill(); c.globalAlpha = 1; } }
      if (cap.rim && IMG[n] && IMG[n].white) {
        const lit = this.litAt(z.x, z.y);
        if (lit > 0.08) {
          const e = IMG[n];
          const white = pick(e, h * this.bs, true);
          const ww = h * e.aspect;
          const b = this.bs, zf = this.zoom || 1;
          const cx = this.zoomX ?? 200, cy = this.zoomY ?? this.wallY * 0.42;
          const X = z.x - 1.6, Y = feet - bob + 1;
          c.setTransform(b * zf, 0, 0, b * zf, b * (zf * (X + this.shx) + cx * (1 - zf)), b * (zf * (Y + this.shy) + cy * (1 - zf)));
          c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.min(0.5, lit * 0.42);
          c.drawImage(white, -ww / 2, -h, ww, h);
          c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; this.base();
        }
      }
      if (z.hp < z.max && !z.finale) { h = IMG[n] ? 2 * h - 1.4 * z.r - 6 : h; const bw = z.t === 'boss' ? 90 : z.r * 2; c.fillStyle = '#300'; c.fillRect(z.x - bw / 2, z.y + ky - h / 2 - 7, bw, 4); c.fillStyle = z.t === 'boss' ? '#facc15' : '#e74c3c'; c.fillRect(z.x - bw / 2, z.y + ky - h / 2 - 7, bw * Math.max(0, z.hp) / z.max, 4); }
      if (z.finale) this.drawFinaleOrnament(c, z);
    }
    for (const g of this.ghosts) {
      const z = g.z, k = g.t / GHOST_T; const n = ZIMG[z.t][Math.floor(z.wob * 10) % ZIMG[z.t].length];
      if (IMG[n]) this.spr(n, null, z.x, z.y + z.r * 0.7 + k * 10, z.r * 3.8 * (1 - k * 0.15), k * 1.2, k * 0.45, k < 0.25 ? 1 : 0, 1 - k * 0.85);
    }
    for (const b of this.blobs) { c.fillStyle = '#d9f99d'; c.beginPath(); c.arc(b.x, b.y, 5, 0, 7); c.fill(); }
    // wall
    const wy = this.wallY, pct = this.wall / this.wallMax;
    if (IMG.sandbags) {
      const e = IMG[this.wallKey] || IMG.sandbags, sw = 150, sh = sw / e.aspect; const im = pick(e, sh * this.bs);
      for (let i = 0; i < 4; i++) {
        const x = -20 + i * 118; const dmg = pct < ((i % 3) + 1) * 0.25;
        c.globalAlpha = dmg ? 0.8 : 1; c.drawImage(im, x, wy - sh * 0.62 + (dmg ? 5 : 0), sw, sh);
        if (dmg) {
          c.globalAlpha = 0.85; c.strokeStyle = '#2a2118'; c.lineWidth = 1.4;
          c.beginPath(); c.moveTo(x + 30, wy - 16); c.lineTo(x + 48, wy - 2); c.lineTo(x + 40, wy + 10); c.stroke();
          c.beginPath(); c.moveTo(x + 70, wy - 12); c.lineTo(x + 86, wy + 6); c.stroke();
        }
      }
      c.globalAlpha = 1;
      if (pct < 0.5) { c.fillStyle = `rgba(60,20,10,${(0.5 - pct) * 0.45})`; c.fillRect(0, wy - 24, W, 36); }
    }
    else for (let i = 0; i < 10; i++) { const x = i * 40; const dmg = pct < (i % 3 + 1) * 0.25; c.fillStyle = dmg ? '#57534e' : '#78716c'; c.fillRect(x + 1, wy - 12, 38, 22); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x + 1, wy + 6, 38, 4); if (dmg) { c.strokeStyle = '#292524'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x + 10, wy - 12); c.lineTo(x + 18, wy); c.lineTo(x + 12, wy + 10); c.stroke(); } }
    // Thin diegetic bar just above the sandbags. The readable number lives in the HUD, clear of the center turret.
    const bagH = IMG.sandbags ? 150 / ((IMG[this.wallKey] || IMG.sandbags).aspect) : 28;
    const my = wy - bagH * 0.62 - 9, mx0 = 78, mw = 244;
    if (this.state !== 'idle') {
    c.fillStyle = 'rgba(8,10,16,.8)'; rr(c, mx0, my, mw, 5, 2.5); c.fill();
    const pulse = pct <= 0.3 ? 0.75 + Math.sin(this.t * 8) * 0.25 : 1;
    c.globalAlpha = pulse; c.fillStyle = pct > 0.55 ? '#4ade80' : pct > 0.28 ? '#facc15' : '#ef4444'; rr(c, mx0, my, Math.max(3, mw * pct), 5, 2.5); c.fill(); c.globalAlpha = 1;
    }
    // turrets + merge hints
    const dragLv = this.drag ? this.slots[this.drag.from].lv : 0;
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i]; const p = this.slotPos(i);
      if (this.drag && i !== this.drag.from && s && s.lv === dragLv && dragLv < MAXLV) { c.strokeStyle = '#facc15'; c.lineWidth = 3; c.globalAlpha = 0.6 + Math.sin(this.t * 10) * 0.3; c.strokeRect(p.x - 31, p.y - 28, 62, 56); c.globalAlpha = 1; }
      if (!s) continue; if (this.drag && this.drag.from === i) { this.drawTurret(c, p.x, p.y, s, 0.3); continue; }
      this.drawTurret(c, p.x, p.y, s);
    }
    if (this.drag) this.drawTurret(c, this.drag.x, this.drag.y - 20, this.slots[this.drag.from], 0.9);
    // shots + fx
    c.lineCap = 'round';
    c.globalCompositeOperation = 'lighter';
    for (const b of this.shots) {
      if (b.k === 'b') {
        c.strokeStyle = this.tracerCol(b.col); c.lineWidth = 3.5; c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(b.x - b.vx * 0.016, b.y - b.vy * 0.016); c.stroke();
        c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 1.3; c.stroke();
      } else { c.fillStyle = b.col; c.beginPath(); c.arc(b.x, b.y, 4.5, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(b.x, b.y, 2, 0, 7); c.fill(); }
    }
    c.globalCompositeOperation = 'source-over';
    for (const f of this.fx) {
      const a = 1 - f.t / f.life; c.globalAlpha = a;
      if (f.k === 'zap') { c.strokeStyle = f.col; c.lineWidth = 3; c.beginPath(); f.pts.forEach(([x, y], i) => { const jx = i ? rnd(-6, 6) : 0; i ? c.lineTo(x + jx, y + rnd(-6, 6)) : c.moveTo(x, y); }); c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = 1; c.stroke(); }
      else if (f.k === 'beam') { c.strokeStyle = f.col; c.lineWidth = 7 * a; c.beginPath(); c.moveTo(f.x1, f.y1); c.lineTo(f.x2, f.y2); c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); }
      else if (f.k === 'ring') { c.strokeStyle = f.col || '#ffb347'; c.lineWidth = 3; c.beginPath(); c.arc(f.x, f.y, f.r * (0.4 + 0.6 * f.t / f.life), 0, 7); c.stroke(); }
      else if (f.k === 'hit') { c.globalCompositeOperation = 'lighter'; c.fillStyle = '#fff6d8'; c.beginPath(); c.arc(f.x, f.y, 8 * a, 0, 7); c.fill(); c.globalCompositeOperation = 'source-over'; }
    }
    c.globalAlpha = 1;
    for (const p of this.parts) {
      c.globalAlpha = Math.max(0, 1 - p.t / p.life); c.fillStyle = p.col;
      if (p.round) { c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.283); c.fill(); }
      else c.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
    }
    c.globalAlpha = 1;
    for (const s of this.casings) {
      c.save(); c.translate(s.x, s.y); c.rotate(s.t * 14); c.fillStyle = '#e2b15a'; c.fillRect(-2, -1, 4, 2); c.restore();
    }
    for (const f of this.fly) {
      const u = f.t / f.life, e = u * u;
      c.fillStyle = f.col; c.globalAlpha = 1 - u;
      c.beginPath(); c.arc(f.x + (f.tx - f.x) * e, f.y + (f.ty - f.y) * e, 3.5, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
    const card = this.bossCard || 0;
    if (card > 0.02 && this.bossTitle) this.drawSkyTitle(c, card);
    else if (card > 0.02) {
      const age = 1.2 - card;
      const a = age < 0.4 ? 1 : Math.max(0, 1 - (age - 0.4) / 0.8);
      // Screen space, above the horde. The zoom must not drag this onto the boss.
      c.setTransform(this.bs, 0, 0, this.bs, 0, 0);
      c.globalAlpha = a;
      c.font = '900 26px Russo One, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 6; c.strokeStyle = '#1a0c08'; c.strokeText('BOSS', W / 2, 118);
      c.fillStyle = '#ffb347'; c.fillText('BOSS', W / 2, 118);
      c.globalAlpha = 1;
      this.base();
    }
    if (this.bossTitle) this.drawFinaleBar(c);
    const vig = c.createRadialGradient(W / 2, H * 0.42, H * 0.22, W / 2, H * 0.48, H * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(6,4,10,0.45)');
    c.fillStyle = vig; c.fillRect(0, 0, W, H);
    if (this.frenzy > 0) { c.fillStyle = `rgba(244,114,182,${0.08 + Math.sin(this.t * 12) * 0.04})`; c.fillRect(0, 0, W, H); }
    if (this.veil > 0) { c.fillStyle = `rgba(${this.veilCol},${Math.min(0.55, this.veil)})`; c.fillRect(0, 0, W, H); }
    if (this.combo >= 10) {
      const label = `COMBO ×${this.comboMult().toFixed(1)}`;
      c.font = '900 15px system-ui'; c.textAlign = 'left'; c.textBaseline = 'middle';
      const tw = c.measureText(label).width;
      c.fillStyle = 'rgba(10,12,18,.78)'; rr(c, 10, wy - 48, tw + 18, 22, 8); c.fill();
      c.fillStyle = '#ffe08a'; c.fillText(label, 18, wy - 37);
    }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const p of this.pops) {
      const life = p.life || 0.85;
      const u = Math.min(1, p.t / 0.14), ease = 1 - Math.pow(1 - u, 3);
      const s = p.size * (0.7 + 0.34 * ease);
      const fadeStart = life * 0.55;
      c.globalAlpha = p.t < fadeStart ? 1 : Math.max(0, 1 - (p.t - fadeStart) / (life - fadeStart));
      c.font = `900 ${s | 0}px system-ui,sans-serif`;
      c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,.72)'; c.strokeText(p.txt, p.x, p.y); c.fillStyle = p.col; c.fillText(p.txt, p.x, p.y);
    }
    c.globalAlpha = 1;
  }
  loop(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    try {
      // 2× is two equal update(dt) substeps, and only while the night is actually running.
      // A single doubled dt skips collision and cooldown edges. fairScale calls update()
      // itself, so the pre-night sim stays one step at a time.
      const fast = !SIM && this.state === 'play' && this.battleRate === 2;
      const n = fast ? 2 : 1;
      for (let i = 0; i < n; i++) {
        if (i && this.state !== 'play') break;
        this.update(dt);
      }
      this.render();
    } catch (e) { console.error(e); }
    this.frames++; if (now - this.fpsT0 >= 1000) { this.fps = this.frames * 1000 / (now - this.fpsT0); this.frames = 0; this.fpsT0 = now; this.noteFps(); }
    if (this.hooks.onTick && (this.state === 'play' || this.state === 'perk')) this.hooks.onTick(this);
    requestAnimationFrame(this.loop);
  }
}
