// Daily challenge. One Europe/London civil day, one seeded run, the same for every player.
// The seed owns wave makeup, special and boss order, starting scrap, starting coins, and modifiers.
// Endless nights do not call this module.

export const DAILY_EPOCH = '2026-01-01';
const SALT = 'outpost-daily-v1:';
const PERK_IDS = ['dmg', 'rate', 'scrap', 'repair', 'free', 'crit', 'luck', 'slow'];

export const MODIFIERS = [
  { id: 'brittle', name: 'Brittle Wall', desc: 'The wall starts on 22 HP.', wall: 22 },
  { id: 'reinforced', name: 'Reinforced Wall', desc: 'The wall starts on 46 HP.', wall: 46 },
  { id: 'lean', name: 'Lean Supplies', desc: 'Fewer crates at dusk.', scrap: -14 },
  { id: 'crates', name: 'Full Crates', desc: 'Extra scrap at dusk.', scrap: 20 },
  { id: 'runners', name: 'Runner Tide', desc: 'The horde is mostly runners.', weights: { runner: 36, walker: -18 } },
  { id: 'acid', name: 'Acid Night', desc: 'Spitters hang back and lob.', weights: { spitter: 26, walker: -8 } },
  { id: 'heavy', name: 'Heavy Meat', desc: 'More brutes in every wave.', weights: { brute: 16, walker: -8 } },
  { id: 'early', name: 'Early Tyrant', desc: 'The boss arrives on wave 6.', bossWave: 6 },
  { id: 'slow', name: 'Tar on the Street', desc: 'The horde moves slower.', speed: 0.86 },
  { id: 'glass', name: 'Glass Cannons', desc: 'Turrets hit harder. The wall is thinner.', dmg: 1.15, wallMul: 0.75 },
  { id: 'purse', name: 'Fat Purse', desc: 'More coins on the table at dusk.', coins: 40 },
  { id: 'swarm', name: 'Swarm', desc: 'Bigger waves, slightly softer bodies.', count: 3, hpMul: 0.85 },
];

const pad = n => String(n).padStart(2, '0');

function zonedParts(date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const g = type => parts.find(p => p.type === type).value;
  return {
    year: +g('year'), month: +g('month'), day: +g('day'),
    hour: +g('hour'), minute: +g('minute'), second: +g('second'),
  };
}

export function londonKey(now = new Date()) {
  const p = zonedParts(now);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

export function labelForKey(key) {
  const [y, m, d] = String(key || '').split('-').map(Number);
  if (!y || !m || !d) return '';
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d, 12)));
}

export function msUntilLondonMidnight(now = new Date()) {
  const key = londonKey(now);
  let lo = now.getTime();
  let hi = lo + 26 * 3600 * 1000;
  while (hi - lo > 1000) {
    const mid = Math.floor((lo + hi) / 2);
    if (londonKey(new Date(mid)) === key) lo = mid;
    else hi = mid;
  }
  let t = lo;
  while (londonKey(new Date(t)) === key && t - now.getTime() < 27 * 3600 * 1000) t += 1000;
  return Math.max(0, t - now.getTime());
}

export function formatCountdown(ms) {
  const s = Math.max(0, Math.ceil(Number(ms) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return [h, m, sec].map(pad).join(':');
}

function utcNoon(key) {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d, 12);
}

export function dailyNumber(key) {
  const n = Math.round((utcNoon(key) - utcNoon(DAILY_EPOCH)) / 86400000) + 1;
  return n | 0;
}

export function prevLondonKey(key) {
  const t = utcNoon(key) - 86400000;
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function hashSeed(text) {
  let h = 2166136261;
  const s = SALT + text;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = t + Math.imul(t ^ (t >>> 7), 61 | t) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function baseWeights(night, wave) {
  return {
    walker: 46,
    runner: night >= 2 ? 16 : 4,
    brute: night >= 3 && wave >= 2 ? 10 : 0,
    spitter: night >= 3 && wave >= 2 ? 12 : 3,
    crawler: night >= 4 ? 8 : 0,
    bloater: night >= 5 && wave >= 3 ? 6 : 0,
    leaper: night >= 6 && wave >= 2 ? 6 : 0,
    shield: night >= 7 && wave >= 3 ? 5 : 0,
    screamer: night >= 8 && wave >= 4 ? 4 : 0,
  };
}

function pickWeighted(R, weights) {
  let total = 0;
  const keys = Object.keys(weights);
  for (const k of keys) total += Math.max(0, weights[k] || 0);
  if (total <= 0) return 'walker';
  let roll = R() * total;
  for (const k of keys) {
    roll -= Math.max(0, weights[k] || 0);
    if (roll < 0) return k;
  }
  return 'walker';
}

function perkOffers(R) {
  const out = [];
  for (let n = 0; n < 2; n++) {
    const pool = PERK_IDS.slice();
    const row = [];
    while (row.length < 3 && pool.length) row.push(pool.splice(Math.floor(R() * pool.length), 1)[0]);
    out.push(row);
  }
  return out;
}

function buildWaveList(R, wave, night, bossWave, weights, hpMul, countBonus) {
  let count = 5 + wave + Math.floor(R() * 3) + countBonus;
  if (wave > bossWave) count += 3;
  count = Math.max(4, Math.min(22, count));
  const bag = [];
  for (let i = 0; i < count; i++) bag.push(pickWeighted(R, weights));
  const specials = ['crawler', 'bloater', 'leaper', 'shield', 'screamer'].filter(t => (weights[t] || 0) > 0);
  if (wave >= 4 && specials.length) {
    const t = specials[Math.floor(R() * specials.length)];
    bag.splice(Math.floor(R() * (bag.length + 1)), 0, t);
  }
  if (wave === bossWave) bag.splice(Math.floor(R() * (bag.length + 1)), 0, 'boss');
  const base = (14 + night * 2.2) * (1 + 0.07 * (wave - 1)) * hpMul;
  return bag.map((t, i) => {
    const hp = t === 'boss'
      ? Math.round(base * (18 + night * 1.2))
      : Math.round(base * (0.92 + R() * 0.16));
    const delay = i === 0 ? 0 : Math.round((0.22 + R() * 0.55) * (t === 'brute' || t === 'boss' ? 1.55 : 1) * 100) / 100;
    return { t, hp, delay };
  });
}

export function buildDaily(key) {
  const date = String(key || '');
  const seed = hashSeed(date);
  const R = mulberry(seed);
  const night = 4 + Math.floor(R() * 6);
  const picked = [];
  const pool = MODIFIERS.map(m => Object.assign({}, m));
  for (let i = 0; i < 2; i++) picked.push(pool.splice(Math.floor(R() * pool.length), 1)[0]);

  let wall = 34, scrap = 42, coins = 30, speed = 1, dmg = 1, hpMul = 1, bossWave = 8, countBonus = 0;
  for (const m of picked) {
    if (m.wall != null) wall = m.wall;
    if (m.wallMul) wall = Math.round(wall * m.wallMul);
    if (m.scrap) scrap += m.scrap;
    if (m.coins) coins += m.coins;
    if (m.speed) speed = Math.round(speed * m.speed * 1000) / 1000;
    if (m.dmg) dmg = Math.round(dmg * m.dmg * 1000) / 1000;
    if (m.hpMul) hpMul = Math.round(hpMul * m.hpMul * 1000) / 1000;
    if (m.bossWave) bossWave = m.bossWave;
    if (m.count) countBonus += m.count;
  }
  wall = Math.max(16, Math.min(64, wall));
  scrap = Math.max(18, Math.min(120, scrap));
  coins = Math.max(0, Math.min(160, coins));

  const waveLists = [];
  for (let wave = 1; wave <= 8; wave++) {
    const weights = baseWeights(night, wave);
    for (const m of picked) {
      if (!m.weights) continue;
      for (const [k, v] of Object.entries(m.weights)) weights[k] = Math.max(0, (weights[k] || 0) + v);
    }
    waveLists.push(buildWaveList(R, wave, night, bossWave, weights, hpMul, countBonus));
  }

  return {
    key: date,
    number: dailyNumber(date),
    seed,
    night,
    waves: 8,
    bossWave,
    startScrap: scrap,
    startCoins: coins,
    wallHp: wall,
    speed,
    dmg,
    modifiers: picked.map(m => ({ id: m.id, name: m.name, desc: m.desc })),
    waveLists,
    perkOffers: perkOffers(R),
  };
}

export function dailySignature(plan) {
  return JSON.stringify({
    number: plan.number,
    seed: plan.seed,
    night: plan.night,
    startScrap: plan.startScrap,
    startCoins: plan.startCoins,
    wallHp: plan.wallHp,
    speed: plan.speed,
    dmg: plan.dmg,
    bossWave: plan.bossWave,
    modifiers: plan.modifiers.map(m => m.id),
    perks: plan.perkOffers,
    waves: plan.waveLists,
  });
}

export function dailyScore(r) {
  const wavesCleared = r && r.win ? (r.waves | 0) : Math.max(0, ((r && r.wave) | 0) - 1);
  const kills = Math.max(0, (r && r.kills) | 0);
  const wall = r && r.win ? Math.max(0, Math.min(100, Math.round((r.wallPct || 0) * 100))) : 0;
  const clear = r && r.win ? 2500 : 0;
  const n = kills * 10 + wavesCleared * 200 + wall * 5 + clear;
  return Math.max(0, Math.min(99999999, n | 0));
}

export const STREAK_ITEM = 'tu_dawn';
export const STREAK_DAYS = 7;
