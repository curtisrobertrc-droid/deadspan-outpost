// Nights route. A separate campaign from Endless and Daily.
// Waves, seeds and stars live here so the endless table in game.js stays untouched.
// Progress is stored by the caller under its own key, not inside the endless save.

export const NIGHT_COUNT = 30;
export const CHAPTER = 10;
export const WALL_STAR = 0.5;
export const NIGHTS_KEY = 'outpost_nights_v1';

const CHAPTERS = { 1: 'The Fence', 2: 'The Yard', 3: 'The Gate' };

// Cosmetic ids match the catalogue. Nothing here changes damage or scrap.
export const BOSSES = {
  10: {
    id: 'bellower', title: 'THE BELLOWER', short: 'The Bellower',
    reward: 'bn_bellow', rewardName: 'Bellower banner',
    tint: '#d6e27a', scale: 1.34, slam: 6, wind: 1.28, recover: 2.65, first: 0.85,
    nextFrom: 11, nextTo: 20,
  },
  20: {
    id: 'mason', title: 'THE MASON', short: 'The Mason',
    reward: 'tu_ashlar', rewardName: 'Ashlar turret finish',
    tint: '#e4d2b0', scale: 1.46, slam: 7, wind: 1.48, recover: 2.5, first: 0.85,
    nextFrom: 21, nextTo: 30,
  },
  30: {
    id: 'lantern', title: 'THE LANTERN', short: 'The Lantern',
    reward: 'bn_vigil', rewardName: 'Vigil banner',
    tint: '#d7c6ff', scale: 1.52, slam: 8, wind: 1.18, recover: 2.35, first: 0.75,
    nextFrom: 0, nextTo: 0,
  },
};

const BLURBS = {
  1: 'Two pistols. They walk. Hold the bags.',
  2: 'A few more of them. Same plan.',
  3: 'Keep the front row shooting.',
  4: 'Runners start to show. Merge if you can.',
  5: 'The lane gets longer. Do not let one through.',
  6: 'Scrap is coming in. Spend it.',
  7: 'A thicker wave. Clear them before the bags.',
  8: 'They press the wall. Shoot early.',
  9: 'The last quiet night on the fence.',
  10: 'The Bellower. The slam is painted on the ground before it lands.',
  11: 'The yard is open. A rifle on the wall.',
  12: 'Spitters hang back. Kill them before the lob.',
  13: 'Runners in the mix. Merge up.',
  14: 'A brute hits hard if it arrives. Stop it short.',
  15: 'Wall above half earns the second star.',
  16: 'Nothing may touch the bags. That is the third star.',
  17: 'The yard is loud. Keep deploying.',
  18: 'Brutes in the lane. Focus the front.',
  19: 'One more night, then the stone.',
  20: 'The Mason. When the ground lights, a fist is coming.',
  21: 'The gate. An MG and a pistol to start.',
  22: 'Crawlers in the front. Small, and many.',
  23: 'Leapers skip forward. Shoot early.',
  24: 'The lane is crowded. Merge before the grid fills.',
  25: 'Hold half the wall for the second star.',
  26: 'Brutes and spit together. Clear the spitters.',
  27: 'A long wave. The guns have to be ready.',
  28: 'They try the edges. The row covers them.',
  29: 'The last night before the light.',
  30: 'The Lantern. A circle falls, then the burn.',
};

export function chapterOf(n) { return Math.ceil((n | 0) / CHAPTER); }

export function nightDef(n) {
  n = n | 0;
  if (n < 1 || n > NIGHT_COUNT) return null;
  const chapter = chapterOf(n);
  const local = ((n - 1) % CHAPTER) + 1;
  const boss = BOSSES[n] || null;
  const starters = chapter === 1 ? [[1, 2], [1, 1]] : chapter === 2 ? [[2, 2], [1, 1]] : [[3, 2], [1, 3]];
  return {
    night: n,
    chapter,
    chapterName: CHAPTERS[chapter],
    local,
    waves: boss ? 4 : 5,
    boss,
    // Not the endless seed (N * 104729 + 7). Each night is its own list.
    seed: (Math.imul(n, 0x9E3779B1) ^ 0x4E494748) >>> 0,
    scrap: (boss ? 46 : 32) + chapter * 4 + (local > 6 ? 4 : 0),
    wall: 42 + chapter * 2,
    starters,
    blurb: BLURBS[n] || '',
  };
}

export function buildNightWave(def, wave, R) {
  const ch = def.chapter;
  const q = [];
  if (def.boss && wave === def.waves) {
    q.push({
      t: 'boss',
      hp: 820 + (ch - 1) * 340,
      delay: 0.45,
      finale: def.boss,
    });
    return q;
  }
  const local = def.local;
  const easing = def.boss ? 0.82 : 1;
  const hp = Math.round((7.2 + ch * 1.05) * (1 + 0.07 * (wave - 1)) * easing * (1 + Math.max(0, local - 4) * 0.02));
  const n = Math.max(4, Math.round((3 + wave + (ch - 1)) * easing));
  for (let i = 0; i < n; i++) {
    let t = 'walker';
    const r = R();
    if (ch === 1 && local >= 4 && r < 0.2) t = 'runner';
    else if (ch === 2 && r < 0.14) t = 'runner';
    else if (ch === 2 && wave >= 2 && r < 0.28) t = 'spitter';
    else if (ch === 2 && local >= 6 && wave >= 3 && r < 0.36) t = 'brute';
    else if (ch >= 3 && r < 0.12) t = 'runner';
    else if (ch >= 3 && r < 0.24) t = 'crawler';
    else if (ch >= 3 && wave >= 2 && r < 0.34) t = 'spitter';
    else if (ch >= 3 && wave >= 2 && r < 0.44) t = 'leaper';
    else if (ch >= 3 && local >= 6 && wave >= 3 && r < 0.52) t = 'brute';
    const delay = i === 0 ? 0 : Math.round((0.34 + R() * 0.4) * (t === 'brute' ? 1.4 : 1) * 100) / 100;
    q.push({ t, hp, delay });
  }
  if (!def.boss && wave === def.waves) {
    for (let i = 0; i < 2 + ch; i++) q.push({ t: R() < 0.3 ? 'runner' : 'walker', hp, delay: 0.16 });
  }
  return q;
}

export function judgeNight(r) {
  const survive = !!(r && r.win);
  const wall = survive && (Number(r.wallPct) || 0) >= WALL_STAR;
  const sealed = survive && ((r.leaks | 0) === 0);
  const count = (survive ? 1 : 0) + (wall ? 1 : 0) + (sealed ? 1 : 0);
  const mask = (survive ? 1 : 0) | (wall ? 2 : 0) | (sealed ? 4 : 0);
  return { survive, wall, sealed, count, mask };
}

export function blankProgress() {
  return { v: 1, stars: Array(NIGHT_COUNT + 1).fill(0), masks: Array(NIGHT_COUNT + 1).fill(0), frontier: 1 };
}

function inferMask(count) {
  if (count >= 3) return 7;
  if (count === 2) return 3;
  if (count === 1) return 1;
  return 0;
}

export function normalizeProgress(raw) {
  const p = blankProgress();
  const stars = raw && Array.isArray(raw.stars) ? raw.stars : [];
  const masks = raw && Array.isArray(raw.masks) ? raw.masks : null;
  for (let i = 1; i <= NIGHT_COUNT; i++) {
    let v = stars[i] | 0;
    if (v < 0) v = 0;
    if (v > 3) v = 3;
    p.stars[i] = v;
    let m = masks ? (masks[i] | 0) : inferMask(v);
    if (m < 0) m = 0;
    if (m > 7) m = 7;
    if (v === 0) m = 0;
    if (v >= 1 && (m & 1) === 0) m |= 1;
    p.masks[i] = m;
  }
  let walk = 1;
  while (walk <= NIGHT_COUNT && p.stars[walk] >= 1) walk++;
  p.frontier = walk;
  return p;
}

export function starTotal(p) {
  let s = 0;
  for (let i = 1; i <= NIGHT_COUNT; i++) s += p.stars[i] | 0;
  return s;
}

// A clear of the current frontier night opens the next node.
// A finale (10, 20, 30) is what opens the following set of ten.
export function applyResult(progress, night, judged) {
  night = night | 0;
  const count = judged.count | 0;
  const mask = judged.mask | 0;
  const prev = progress.stars[night] | 0;
  if (count > prev) {
    progress.stars[night] = count;
    progress.masks[night] = mask;
  } else if (count === prev && count > 0) {
    progress.masks[night] = (progress.masks[night] | 0) | mask;
  }
  const before = progress.frontier;
  let walk = 1;
  while (walk <= NIGHT_COUNT && progress.stars[walk] >= 1) walk++;
  progress.frontier = walk;
  const boss = BOSSES[night] || null;
  const opened = !!(boss && count >= 1 && before <= night && walk > night);
  return {
    prev,
    best: progress.stars[night] | 0,
    improved: (progress.stars[night] | 0) > prev,
    opened,
    frontier: progress.frontier,
    count,
    mask: progress.masks[night] | 0,
  };
}

export function lockReason(n, frontier) {
  n = n | 0;
  if (n <= frontier) return '';
  const gate = Math.floor((n - 1) / CHAPTER) * CHAPTER;
  if (gate >= CHAPTER && frontier <= gate) {
    const boss = BOSSES[gate];
    return boss.short + ' holds nights ' + (gate + 1) + '–' + Math.min(NIGHT_COUNT, gate + CHAPTER) + '.';
  }
  return 'Clear the night before this one.';
}

export function nodePos(i) {
  const t = (i | 0) - 1;
  return { x: 200 + Math.sin(t * 0.68 + 0.4) * 96, y: 150 + t * 112 };
}

export function routeHeight() {
  return nodePos(NIGHT_COUNT).y + 210;
}
