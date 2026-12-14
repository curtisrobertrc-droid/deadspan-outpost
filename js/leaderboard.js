// Shared Deadspan Arcade leaderboard client.
// Nicknames are always two words taken from word lists. There is no free-text name.

export const DEFAULT_ARCADE_URL = 'https://deadspan-arcade.curtis-robert-rc.workers.dev';
export const GAME_ID = 'outpost';
const NICK_KEY = 'outpost_nick_v1';
const MAX_SCORE = 99999999;

// Same child-safe lists the arcade ships, used only when /api/nickname-words is unreachable.
const FALLBACK_ADJECTIVES = ['Amber', 'Bold', 'Brave', 'Bright', 'Calm', 'Cloudy', 'Cosy', 'Cosmic', 'Dusty', 'Gentle', 'Golden', 'Happy', 'Kind', 'Lucky', 'Lunar', 'Merry', 'Misty', 'Nimble', 'Plucky', 'Quiet', 'Rapid', 'Rusty', 'Silver', 'Starry', 'Sunny', 'Swift', 'Tiny', 'Velvet', 'Warm', 'Wild'];
const FALLBACK_NOUNS = ['Badger', 'Beacon', 'Birch', 'Bunny', 'Clover', 'Comet', 'Deer', 'Duck', 'Finch', 'Fox', 'Frog', 'Heron', 'Lantern', 'Maple', 'Marble', 'Mole', 'Moth', 'Mouse', 'Newt', 'Otter', 'Pebble', 'Pigeon', 'Pippin', 'Robin', 'Sparrow', 'Squirrel', 'Starling', 'Turtle', 'Willow', 'Wren'];
const AVATARS = ['🦊', '🦉', '🐢', '🦌', '🐝', '🌟', '🍀', '🌙', '🐦', '🐰'];

const WORD_RE = /^[\p{L}][\p{L}'-]{0,20}$/u;

export function cleanWordList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const raw of list) {
    const w = String(raw == null ? '' : raw).trim();
    if (!WORD_RE.test(w) || out.includes(w)) continue;
    out.push(w);
    if (out.length >= 80) break;
  }
  return out;
}

// Accept the documented shape and a few equivalent list layouts. Never a single free string.
export function listsFromPayload(data) {
  const pair = (a, b) => {
    const A = cleanWordList(a), B = cleanWordList(b);
    return A.length && B.length ? [A, B] : [];
  };
  if (!data) return [];
  if (Array.isArray(data)) {
    if (data.length >= 2 && data.every(x => Array.isArray(x))) return pair(data[0], data[1]);
    return [];
  }
  if (typeof data !== 'object') return [];
  if (Array.isArray(data.lists) && data.lists.length >= 2) return pair(data.lists[0], data.lists[1]);
  const words = data.words && typeof data.words === 'object' ? data.words : data;
  const adj = words.adjectives || words.adjs || words.left;
  const noun = words.nouns || words.right;
  if (Array.isArray(adj) && Array.isArray(noun)) return pair(adj, noun);
  const arrays = Object.keys(words).sort().map(k => words[k]).filter(v => Array.isArray(v) && v.every(x => typeof x === 'string' || typeof x === 'number'));
  if (arrays.length >= 2) return pair(arrays[0], arrays[1]);
  return [];
}

export function fallbackLists() {
  return [FALLBACK_ADJECTIVES.slice(), FALLBACK_NOUNS.slice()];
}

export function nicknameFromLists(lists, current, rng = Math.random) {
  const [a, b] = lists && lists.length >= 2 ? lists : fallbackLists();
  if (!a.length || !b.length) return { nickname: 'Brave Finch', avatar: AVATARS[0] };
  const cur = current || '';
  let nickname = '';
  let avatar = AVATARS[0];
  for (let i = 0; i < 12 && (!nickname || nickname === cur); i++) {
    nickname = `${a[Math.floor(rng() * a.length)]} ${b[Math.floor(rng() * b.length)]}`;
    avatar = AVATARS[Math.floor(rng() * AVATARS.length)];
  }
  return { nickname, avatar };
}

export function isListedNickname(name, lists) {
  if (typeof name !== 'string') return false;
  const parts = name.split(' ');
  if (parts.length !== 2) return false;
  const [a, b] = lists && lists.length >= 2 ? lists : [];
  return !!a && a.includes(parts[0]) && !!b && b.includes(parts[1]);
}

function memoryStore() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

export function nickStore(storage) {
  if (storage) return storage;
  try {
    const k = '__outpost_probe__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return localStorage;
  } catch (e) { return memoryStore(); }
}

export function readNick(storage) {
  try {
    const raw = nickStore(storage).getItem(NICK_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw);
    if (!o || typeof o.nickname !== 'string') return null;
    return { nickname: o.nickname, avatar: AVATARS.includes(o.avatar) ? o.avatar : '' };
  } catch (e) { return null; }
}

export function writeNick(storage, nick) {
  try { nickStore(storage).setItem(NICK_KEY, JSON.stringify({ nickname: nick.nickname, avatar: nick.avatar || '' })); } catch (e) {}
}

// Hostname first. Telegram and the arcade flag are the two cases a hostname cannot see.
export function platformFrom({ host = '', referrer = '', ancestors = [], search = '', portal = '', inTelegram = false } = {}) {
  const blob = [host, referrer, ...ancestors].join(' ').toLowerCase();
  const q = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  if (q.get('arcade') === '1' || blob.includes('deadspan-arcade')) return 'arcade';
  if (portal === 'y8' || blob.includes('y8.com')) return 'y8';
  if (inTelegram || blob.includes('telegram') || blob.includes('t.me')) return 'telegram';
  if (blob.includes('itch.io') || blob.includes('itch.zone')) return 'itch';
  return 'web';
}

export function arcadeFrame({ inFrame = false, host = '', referrer = '', ancestors = [], search = '' } = {}) {
  if (!inFrame) return false;
  if (platformFrom({ host, referrer, ancestors, search }) === 'arcade') return true;
  const origins = (ancestors || []).join(' ').toLowerCase();
  if (origins.includes('deadspan-arcade')) return true;
  if (String(referrer || '').toLowerCase().includes('deadspan-arcade')) return true;
  const q = new URLSearchParams(String(search || '').replace(/^\?/, ''));
  return q.get('arcade') === '1';
}

export function runScore(r) {
  const nights = r && r.win ? (r.N | 0) : Math.max(0, ((r && r.N) || 1) - 1);
  const waves = r && r.win ? ((r.waves | 0) || 0) : Math.max(0, ((r && r.wave) || 1) - 1);
  const kills = Math.max(0, (r && r.kills) | 0);
  const tier = Math.max(1, (r && r.tier) | 0);
  const wall = r && r.win ? Math.max(0, Math.min(100, Math.round((r.wallPct || 0) * 100))) : 0;
  const n = kills * 10 + waves * 100 + nights * 500 + tier * 25 + wall;
  return Math.max(0, Math.min(MAX_SCORE, n | 0));
}

export function buildScoreBody({ nickname, avatar, score, platform, runMs }) {
  const body = {
    game: GAME_ID,
    nickname: String(nickname || ''),
    score: Math.max(0, Math.min(MAX_SCORE, score | 0)),
    platform: platform || 'web',
    runMs: Math.max(0, Math.min(24 * 60 * 60 * 1000, runMs | 0)),
  };
  if (AVATARS.includes(avatar)) body.avatar = avatar;
  return body;
}

// A daily board is real only when the payload is the outpost game, period "day",
// and it echoes the London date we asked for. The weekly payload does not.
export function dailyBoardPayloadOk(data, dateKey) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  if (data.game !== GAME_ID || data.period !== 'day') return false;
  const day = data.date || data.day || data.dayKey;
  return day === dateKey && Array.isArray(data.entries);
}

export function normalizeBoard(data) {
  const entries = data && Array.isArray(data.entries) ? data.entries : [];
  const clean = [];
  for (const e of entries) {
    if (!e || typeof e !== 'object') continue;
    const score = Math.floor(Number(e.score));
    if (!Number.isFinite(score)) continue;
    clean.push({
      nickname: String(e.nickname || 'Player').slice(0, 48),
      avatar: e.avatar == null ? '' : String(e.avatar).slice(0, 64),
      score,
      platform: String(e.platform || '').slice(0, 16),
      at: e.at == null ? '' : String(e.at).slice(0, 40),
    });
  }
  clean.sort((a, b) => b.score - a.score);
  return { entries: clean.slice(0, 20), weekKey: data && data.weekKey ? String(data.weekKey).slice(0, 24) : '' };
}

async function fetchJson(url, opts, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, Object.assign({}, opts, { signal: ctrl.signal }));
    if (!res.ok) return { ok: false, status: res.status };
    return { ok: true, data: await res.json() };
  } catch (e) {
    return { ok: false, status: 0 };
  } finally { clearTimeout(timer); }
}

export function createBoard(baseUrl) {
  const base = String(baseUrl || DEFAULT_ARCADE_URL).replace(/\/+$/, '');
  let lists = fallbackLists();
  return {
    base,
    lists: () => lists,
    async loadWords() {
      const r = await fetchJson(`${base}/api/nickname-words`, { cache: 'no-store' }, 4000);
      const next = r.ok ? listsFromPayload(r.data) : [];
      if (next.length === 2) lists = next;
      return lists;
    },
    async scores(period) {
      const p = period === 'all' ? 'all' : 'week';
      const r = await fetchJson(`${base}/api/scores?game=${GAME_ID}&period=${p}&limit=20`, { cache: 'no-store' }, 4000);
      if (!r.ok) return { ok: false, entries: [], weekKey: '' };
      return Object.assign({ ok: true }, normalizeBoard(r.data));
    },
    async submit(fields) {
      const body = buildScoreBody(fields);
      if (!isListedNickname(body.nickname, lists) || body.score <= 0) return { ok: false };
      return fetchJson(`${base}/api/scores`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }, 4000);
    },
    // Reads today's board. Never posts. A weekly payload, or a rejected period, is "not supported".
    async dailyScores(dateKey) {
      const day = String(dateKey || '');
      const r = await fetchJson(`${base}/api/scores?game=${GAME_ID}&period=day&date=${encodeURIComponent(day)}&limit=20`, { cache: 'no-store' }, 4000);
      if (!r.ok || !dailyBoardPayloadOk(r.data, day)) return { ok: false, supported: false, entries: [], weekKey: '' };
      return Object.assign({ ok: true, supported: true }, normalizeBoard(r.data));
    },
    // Posts only after a GET has proved this date has its own bucket. Otherwise the live API
    // would store the score on the endless outpost board.
    async submitDaily(fields, dateKey) {
      const day = String(dateKey || '');
      const probe = await this.dailyScores(day);
      if (!probe.supported) return { ok: false, supported: false };
      const body = buildScoreBody(fields);
      if (!isListedNickname(body.nickname, lists) || body.score <= 0) return { ok: false, supported: true };
      body.period = 'day';
      body.date = day;
      const res = await fetchJson(`${base}/api/scores`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }, 4000);
      if (!res.ok || !dailyBoardPayloadOk(res.data, day)) return { ok: false, supported: true, echoed: false };
      return Object.assign({ supported: true }, res);
    },
  };
}

export function postArcadeScore(score) {
  if (typeof window === 'undefined' || window.parent === window) return false;
  try {
    window.parent.postMessage({ type: 'deadspan-arcade:score', score: score | 0 }, '*');
    return true;
  } catch (e) { return false; }
}
