import { CFG, AUTOPLAY, DEVOK, QS } from './config.js';
import { initPortal, IS_PORTAL, TARGET, gameplay, loadingDone, PortalAds, onAdMute, onAdPause, portalScore, happytime, store } from './portal.js?v4';
import { tg, initPlatform, inTelegram, loadLocal, loadCloud, save, haptic, startParam, shareInvite, copyInvite, inviteLink, userId } from './platform.js?v5';
import { parseStartParam, scorePlatform, challengeParam, challengeText, beatLabel, miniAppLink, prepText, renderScoreCard, rankFromSubmit, rankOnBoard } from './challenge.js?v2';
import { Ads } from './ads.js?v4';
import { Payments } from './payments.js?v4';
import { setSound, setVolume, setAdMute, unlockAudio, SFX } from './audio.js?v4';
import { ensureMusic, syncMood } from './music.js?v1';
import { Game, fmt, nightInfo, PERKS, TIERS } from './game.js?v25';
import { createBoard, platformFrom, arcadeFrame, runScore, readNick, writeNick, nicknameFromLists, isListedNickname, postArcadeScore } from './leaderboard.js?v2';
import { loadAssets } from './assets.js?v7';
import { createMeta } from './meta.js?v14';
import { CATALOG, CATS, applyTo } from './catalog.js?v10';
import { buildDaily, londonKey, labelForKey, msUntilLondonMidnight, formatCountdown, prevLondonKey, dailyScore, STREAK_ITEM, STREAK_DAYS } from './daily.js?v1';
import { nightDef, judgeNight, normalizeProgress, applyResult, starTotal, lockReason, NIGHT_COUNT, NIGHTS_KEY } from './nights.js?v2';
import { createNightMap } from './nightmap.js?v3';
onAdMute(setAdMute);
await initPortal();

initPlatform();
const $ = s => document.querySelector(s);
const DEF = { v: 1, night: 1, coins: 0, best: 0, bestScore: 0, bestTier: 1, up: { dmg: 0, scrap: 0, armor: 0, luck: 0 }, daily: { last: '', streak: 0 }, dailyRun: { spent: '', last: '', streak: 0, scoreDay: '', score: 0, best: 0 }, runs: 0, sound: true, vol: 0.8, fx: 2, refClaimed: false, created: Date.now() };
const norm = o => {
  const s = Object.assign({}, DEF, o || {});
  s.up = Object.assign({}, DEF.up, s.up);
  s.daily = Object.assign({}, DEF.daily, s.daily);
  s.dailyRun = Object.assign({}, DEF.dailyRun, s.dailyRun);
  if (!o || o.fx == null) { try { if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) s.fx = 1; } catch (e) {} }
  return s;
};
let S = norm(loadLocal());
if (typeof S.vol !== 'number' || Number.isNaN(S.vol)) S.vol = 0.8;
const persist = () => save(S);
function loadNightsProgress() {
  try { return normalizeProgress(JSON.parse(store.get(NIGHTS_KEY) || 'null')); }
  catch (e) { return normalizeProgress(null); }
}
let nightsProgress = loadNightsProgress();
function saveNights() { try { store.set(NIGHTS_KEY, JSON.stringify({ v: 1, stars: nightsProgress.stars, masks: nightsProgress.masks })); } catch (e) {} }
setVolume(S.vol);
loadCloud().then(c => { if (c && (c.night > S.night || (c.night === S.night && c.coins > S.coins))) { const ref = S.referrer, pend = S.refPending, paid = S.refInviteePaid, run = S.dailyRun; S = norm(c); if (!c.dailyRun) S.dailyRun = Object.assign({}, DEF.dailyRun, run); if (typeof S.vol !== 'number' || Number.isNaN(S.vol)) S.vol = 0.8; if (ref && !S.referrer) { S.referrer = ref; S.refPending = S.refPending || pend; S.refInviteePaid = S.refInviteePaid || paid; } persist(); refresh(); if (typeof meta !== "undefined") meta.reapply(); } });
setSound(!!S.sound && S.vol > 0);

function hostBits() {
  let ancestors = [];
  try { if (location.ancestorOrigins) ancestors = Array.from(location.ancestorOrigins); } catch (e) {}
  return { host: location.hostname, referrer: document.referrer || '', ancestors, search: location.search, portal: window.PORTAL || '', inTelegram, inFrame: window.parent !== window };
}
const PLATFORM = platformFrom(hostBits());
const ARCADE = PLATFORM === 'arcade';
const boardApi = createBoard(CFG.ARCADE_URL);
let ident = readNick();
if (!ident || !isListedNickname(ident.nickname, boardApi.lists())) {
  ident = nicknameFromLists(boardApi.lists(), ident && ident.nickname);
  writeNick(null, ident);
}
boardApi.loadWords().then(lists => {
  if (!ident || !isListedNickname(ident.nickname, lists)) {
    ident = nicknameFromLists(lists, ident && ident.nickname);
    writeNick(null, ident);
    paintNick();
  }
}).catch(() => {});

// Store the referrer locally. Coin rewards (both players, once the invitee finishes night 1) are paid by the Worker when leaderboards are on; until then they are queued quietly.
// A challenge link is ch_<score>_<id>: the score is a number, the id is numeric. Nothing typed by another player is shown.
let challenge = null;
let weekRank = null;
let rankWait = Promise.resolve();
{
  const parsed = parseStartParam(startParam()); const me = String(userId() || '');
  const refId = parsed && (parsed.kind === 'ref' ? parsed.id : (parsed.kind === 'challenge' && parsed.refId !== '0' ? parsed.refId : ''));
  if (refId && refId !== me && !S.referrer) { S.referrer = refId; persist(); }
  if (parsed && parsed.kind === 'challenge') challenge = parsed;
}

const UPS = [
  { id: 'dmg', name: 'Turret damage', icon: '💥', desc: '+15% damage for every turret', base: 45, g: 1.5, max: 40 },
  { id: 'scrap', name: 'Starting scrap', icon: '🔩', desc: '+15 scrap at dusk', base: 40, g: 1.45, max: 30 },
  { id: 'armor', name: 'Wall armour', icon: '🧱', desc: '+8 wall HP', base: 50, g: 1.5, max: 30 },
  { id: 'luck', name: 'Lucky deploys', icon: '🍀', desc: '+4% chance a deploy is Lv 2', base: 80, g: 1.7, max: 10 },
];
const cost = u => Math.round(u.base * Math.pow(u.g, S.up[u.id]));

let game = null;
let heldByAd = false;
function readSafe() {
  const probe = document.getElementById('safeProbe');
  const s = probe ? getComputedStyle(probe) : null;
  const css = {
    t: s ? (parseFloat(s.paddingTop) || 0) : 0,
    r: s ? (parseFloat(s.paddingRight) || 0) : 0,
    b: s ? (parseFloat(s.paddingBottom) || 0) : 0,
    l: s ? (parseFloat(s.paddingLeft) || 0) : 0,
  };
  const n = v => Math.max(0, Number(v) || 0);
  const a = (inTelegram && tg && tg.safeAreaInset) || {};
  const c = (inTelegram && tg && tg.contentSafeAreaInset) || {};
  return {
    t: Math.max(css.t, n(a.top), n(c.top)),
    r: Math.max(css.r, n(a.right), n(c.right)),
    b: Math.max(css.b, n(a.bottom), n(c.bottom)),
    l: Math.max(css.l, n(a.left), n(c.left)),
  };
}
// Scale a screen's contents so the title, buttons and footer stay inside the stage.
// zoom is reset before measuring so it cannot compound, and it recentres the flex layout.
function fitOverlay(el) {
  if (!el) return;
  el.style.zoom = '1';
  if (el.classList.contains('screen') && !el.classList.contains('on')) return;
  const er = el.getBoundingClientRect();
  if (er.width < 20 || er.height < 20) return;
  let top = Infinity, bot = -Infinity, left = Infinity, right = -Infinity, n = 0;
  for (const k of el.children) {
    const r = k.getBoundingClientRect();
    if (r.width < 1 && r.height < 1) continue;
    n++; top = Math.min(top, r.top); bot = Math.max(bot, r.bottom); left = Math.min(left, r.left); right = Math.max(right, r.right);
  }
  if (!n) return;
  const s = Math.min(1, (er.height - 2) / Math.max(1, bot - top), (er.width - 2) / Math.max(1, right - left));
  if (s < 0.995) el.style.zoom = String(Math.max(0.4, Math.round(s * 100) / 100));
}
let laying = false;
function layout() {
  if (laying) return;
  laying = true;
  try {
    const stage = document.getElementById('stage');
    if (!stage) return;
    const vv = window.visualViewport;
    const safe = readSafe();
    const vx = vv ? vv.offsetLeft : 0, vy = vv ? vv.offsetTop : 0;
    const vw = vv ? vv.width : document.documentElement.clientWidth;
    const vh = vv ? vv.height : document.documentElement.clientHeight;
    let height = Math.max(0, vh - safe.t - safe.b);
    if (inTelegram && tg && tg.viewportStableHeight) {
      const cap = tg.viewportStableHeight - safe.t - safe.b;
      if (cap > 0) height = Math.min(height, cap);
    }
    stage.style.left = (vx + safe.l) + 'px';
    stage.style.top = (vy + safe.t) + 'px';
    stage.style.width = Math.max(0, vw - safe.l - safe.r) + 'px';
    stage.style.height = height + 'px';
    if (game) game.resize();
    const cv = document.getElementById('cv');
    const ui = cv && cv.clientWidth ? Math.min(1, Math.max(0.45, cv.clientWidth / 400)) : 1;
    document.documentElement.style.setProperty('--ui', ui.toFixed(4));
    for (const id of ['loading', 'menu', 'result', 'dailyIntro', 'nightResult']) fitOverlay(document.getElementById(id));
  } finally { laying = false; }
}
let layoutQueued = false;
function requestLayout() {
  if (layoutQueued) return;
  layoutQueued = true;
  requestAnimationFrame(() => { layoutQueued = false; layout(); });
}
layout();
window.addEventListener('resize', requestLayout);
window.addEventListener('orientationchange', () => setTimeout(requestLayout, 60));
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', requestLayout);
  window.visualViewport.addEventListener('scroll', requestLayout);
}
if (window.ResizeObserver) new ResizeObserver(() => requestLayout()).observe(document.documentElement);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(requestLayout);

game = new Game($('#cv'), {
  onTick: g => {
    $('#hudLevel').textContent = g.nights
      ? ((g.zs || []).some(z => z.finale && !z.dead) ? `NIGHT ${g.N} · FINALE` : `NIGHT ${g.N} · WAVE ${Math.max(1, g.wave)}/${g.info.waves}`)
      : g.daily ? `DAILY #${g.daily.number} · WAVE ${Math.max(1, g.wave)}/${g.info.waves}` : `NIGHT ${g.N} · WAVE ${Math.max(1, g.wave)}/${g.info.waves}`;
    $('#hudCoins').textContent = fmt(S.coins + g.coins);
    $('#hudScrap').textContent = fmt(g.scrap);
    const wp = g.wallMax > 0 ? g.wall / g.wallMax : 0;
    $('#hudWall').textContent = Math.ceil(g.wall);
    $('#hudWallBar').style.width = (Math.max(0, wp) * 100).toFixed(1) + '%';
    const meter = $('#wallMeter');
    if (meter) { meter.classList.toggle('low', wp <= 0.3); meter.classList.toggle('mid', wp > 0.3 && wp <= 0.55); }
    $('#hudBar').style.width = (Math.max(0, g.wave) / g.info.waves * 100).toFixed(1) + '%';
    syncMood(g);
    const c = g.deployCost(), full = !g.empty().length; const b = $('#btnDeploy');
    b.classList.toggle('no', g.scrap < c || full);
    $('#deployCost').textContent = full ? 'GRID FULL: DRAG TO MERGE' : `🔩 ${c} scrap`;
    paintMerge(g);
    coachTick(g);
  },
  onWave: (w, n, boss) => {
    if (game.nights) {
      const fin = game.nights.boss && boss;
      banner(
        fin ? '☠ ' + game.nights.boss.title : w === n ? 'FINAL WAVE' : `NIGHT ${game.N} · WAVE ${w}`,
        fin ? 'The slam is marked before it lands.' : w === 1 ? 'Deploy turrets. Drag matching numbers together.' : 'Hold the wall.',
        fin ? 'boss' : w === n ? 'final' : 'start',
      );
      return;
    }
    if (game.daily) {
      const mods = (game.daily.modifiers || []).map(m => m.name).join(' · ');
      banner(boss ? '☠ BOSS WAVE' : w === n ? 'FINAL WAVE' : `DAILY #${game.daily.number} · WAVE ${w}`, mods || 'Hold the wall.', boss ? 'boss' : w === n ? 'final' : 'start');
      return;
    }
    banner(boss ? '☠ BOSS WAVE' : w === n ? 'FINAL WAVE' : `WAVE ${w}`, boss ? 'Merge up. Hold the wall.' : w === 1 ? 'Deploy turrets. Drag matching numbers together.' : 'Hold the wall.', boss ? 'boss' : w === n ? 'final' : 'start');
  },
  onClear: () => banner('WAVE CLEAR', 'The wall is holding.', 'clear'),
  onBreak: () => (TARGET === 'y8' && !ARCADE ? PortalAds.interstitial('between-waves') : null),
  onPerk: opts => { gameplay(false); showPerks(opts); },
  onMerge: lv => { if (game.nights) return; if (lv > S.bestTier) { S.bestTier = lv; persist(); if (lv >= 3) setTimeout(() => toast(`New turret unlocked: ${TIERS[lv].name}!`), 200); } },
  onEnd: r => showResult(r),
});
if (DEVOK) window.__game = game;
let nightMap = null;
game.onQuality = tier => { S.gfx = tier; persist(); applyGfx(); toast('Graphics eased to ' + tier + ' to stay smooth'); };
// An ad pauses only from its own before-ad callback, and only unpauses if this break was the one that paused.
onAdPause(on => {
  if (on) { if (game.state === 'play') { game.pause(true); heldByAd = true; } }
  else if (heldByAd) { heldByAd = false; if (game.state === 'paused') game.pause(false); }
});
const SPEED_KEY = 'outpost_speed';
function readBattleSpeed() {
  try { return localStorage.getItem(SPEED_KEY) === '2' ? 2 : 1; } catch (e) { return 1; }
}
function writeBattleSpeed(rate) {
  try { localStorage.setItem(SPEED_KEY, rate === 2 ? '2' : '1'); } catch (e) {}
}
function paintSpeed(rate) {
  const fast = rate === 2;
  const btn = $('#btnSpeed');
  if (!btn) return;
  btn.textContent = fast ? '2×' : '1×';
  btn.classList.toggle('fast', fast);
  btn.setAttribute('aria-pressed', fast ? 'true' : 'false');
  btn.setAttribute('aria-label', fast ? 'Battle speed 2×. Tap or press F for 1×.' : 'Battle speed 1×. Tap or press F for 2×.');
}
function setBattleSpeed(rate) {
  const next = rate === 2 ? 2 : 1;
  if (game && game.setBattleRate) game.setBattleRate(next);
  writeBattleSpeed(next);
  paintSpeed(next);
  return next;
}
function toggleSpeed() {
  setBattleSpeed(game && game.battleRate === 2 ? 1 : 2);
}
setBattleSpeed(readBattleSpeed());
layout();

// cosmetics, daily shop, season pass, leaderboards (cosmetic only; see js/meta.js)
const net = {
  enabled: () => !!(CFG.LEADERBOARDS && CFG.BACKEND_URL && inTelegram),
  configured: () => !!(CFG.LEADERBOARDS && CFG.BACKEND_URL),
  post: (path, body) => fetch(CFG.BACKEND_URL + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ initData: tg.initData }, body)) }).then(r => r.json()),
};
const CAT_BY_ID = Object.fromEntries(CATALOG.map(i => [i.id, i]));
const meta = createMeta({ portal: IS_PORTAL, getS: () => S, persist, game: 'outpost', catalog: CATALOG, cats: CATS, toast: m => toast(m), fmt, sfx: () => SFX.coin(),
  apply: eq => applyTo(game, eq, CAT_BY_ID), net, refresh: () => refresh(), metricLabel: v => `Night ${Math.floor(v / 10000)} · ${fmt(v % 10000)} pts` });
if (DEVOK) window.__meta = meta;

function banner(t, sub, kind) {
  const b = $('#waveBanner');
  b.className = 'on ' + (kind || 'start');
  b.innerHTML = `<div class="plate"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
  clearTimeout(banner.t);
  banner.t = setTimeout(() => b.classList.remove('on'), kind === 'clear' ? 1100 : 1600);
}
const FX_ICON = ['💤', '🌫', '✨'];
function applyFx() {
  const v = S.fx == null ? 2 : S.fx | 0;
  if (game) game.setFx(v);
  const icon = FX_ICON[v] || FX_ICON[2];
  const label = v >= 2 ? 'Effects full. Tap to reduce.' : v === 1 ? 'Reduced effects, screen shake off. Tap for minimal.' : 'Effects minimal. Tap for full.';
  const fxBtn = $('#setFx'); if (fxBtn) fxBtn.textContent = v >= 2 ? 'Effects: full' : v === 1 ? 'Effects: reduced' : 'Effects: minimal';
  for (const id of ['#btnFx', '#btnFxHud']) {
    const el = $(id); if (!el) continue;
    el.textContent = icon; el.setAttribute('aria-label', label); el.classList.toggle('off', v === 0);
  }
  document.documentElement.dataset.fx = String(v);
}
function applyGfx() {
  const qs = new URLSearchParams(location.search).get('q');
  const g = (qs === 'low' || qs === 'medium' || qs === 'high') ? qs : (S.gfx || 'auto');
  const b = $('#setQual'); if (b) b.textContent = 'Graphics: ' + (S.gfx || 'auto');
  if (game && game.setQuality) game.setQuality(g);
}
function cycleGfx() {
  const order = ['auto', 'high', 'medium', 'low'];
  const cur = S.gfx || 'auto';
  S.gfx = order[(order.indexOf(cur) + 1) % order.length];
  persist(); applyGfx();
  toast('Graphics: ' + S.gfx);
}
function cycleFx() {
  S.fx = ((S.fx == null ? 2 : S.fx | 0) + 2) % 3;
  persist(); applyFx();
  toast(S.fx >= 2 ? 'Effects: full' : S.fx === 1 ? 'Effects: reduced, screen shake off' : 'Effects: minimal');
}
let revived = false;
let lastWin = false, lastReviveOffer = -1e9;
async function play() {
  unlockAudio(); ensureMusic(); haptic('medium'); revived = false;
  if (IS_PORTAL && !ARCADE) await PortalAds.beforePlay({ afterWin: lastWin });
  show('hud'); game.start(S.night, S.up); game.runT0 = game.t; gameplay(true);
  $('#pauseOv').classList.remove('on');
}
function show(id) {
  for (const el of document.querySelectorAll('.screen')) el.classList.toggle('on', el.id === id);
  if (id !== 'hud') { $('#pauseOv').classList.remove('on'); const c = $('#coach'); if (c) c.hidden = true; }
  if (id === 'menu' || id === 'dailyIntro' || id === 'nights' || id === 'nightResult') syncMood(null);
  if (game) game.view = id === 'nights' ? nightMap : null;
  fitOverlay(document.getElementById(id));
}
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600); }

const GOAL_TEXT = ['Survive the night', 'Wall above half', 'Nothing reaches the wall'];
function goalItems(mask, extra) {
  return GOAL_TEXT.map((label, i) => {
    const met = !!(mask & (1 << i));
    const note = extra && extra[i] ? ' · ' + extra[i] : '';
    return `<li class="${met ? 'met' : ''}"><i>${met ? '★' : '·'}</i><span>${label}${note}</span></li>`;
  }).join('');
}
function paintNightsMenu() {
  const note = $('#nightsMenuNote');
  const line = $('#nightsStarLine');
  const total = starTotal(nightsProgress);
  const cap = NIGHT_COUNT * 3;
  if (line) line.textContent = total + ' / ' + cap;
  if (!note) return;
  if (nightsProgress.frontier > NIGHT_COUNT) note.textContent = total + ' stars · route complete';
  else if (total > 0) note.textContent = total + ' stars · night ' + nightsProgress.frontier;
  else note.textContent = 'A route of thirty nights';
}
function paintNightDock(n) {
  const def = nightDef(n);
  if (!def) return;
  const locked = n > nightsProgress.frontier;
  const mask = nightsProgress.masks[n] | 0;
  const name = $('#nightPickName');
  const chap = $('#nightPickChap');
  const blurb = $('#nightPickBlurb');
  const goals = $('#nightPickGoals');
  const btn = $('#btnNightPlay');
  if (name) name.textContent = def.boss ? def.boss.title : 'Night ' + n;
  if (chap) chap.textContent = def.chapterName;
  if (blurb) blurb.textContent = locked ? lockReason(n, nightsProgress.frontier) : def.blurb;
  if (goals) goals.innerHTML = goalItems(locked ? 0 : mask);
  if (btn) {
    btn.disabled = locked;
    btn.textContent = locked ? 'LOCKED' : (nightsProgress.stars[n] ? 'REPLAY' : 'PLAY');
  }
}
function openNights(focus) {
  if (!nightMap) {
    nightMap = createNightMap(game);
    nightMap.onSelect = paintNightDock;
  }
  nightMap.setProgress(nightsProgress);
  const n = focus || Math.min(NIGHT_COUNT, nightsProgress.frontier);
  paintNightsMenu();
  show('nights');
  nightMap.focus(n, false);
  paintNightDock(n);
}
async function beginNight(n, bypass) {
  const def = nightDef(n);
  if (!def) return;
  if (!bypass && n > nightsProgress.frontier) { toast(lockReason(n, nightsProgress.frontier)); return; }
  unlockAudio(); ensureMusic(); haptic('medium'); revived = false;
  if (IS_PORTAL && !ARCADE) await PortalAds.beforePlay({ afterWin: false });
  show('hud');
  game.startNights(def);
  game.runT0 = game.t;
  gameplay(true);
  $('#pauseOv').classList.remove('on');
}

function showPerks(opts) {
  const box = $('#perkList'); box.innerHTML = '';
  for (const id of opts) {
    const p = PERKS[id]; const b = document.createElement('button'); b.className = 'perk';
    b.innerHTML = `<span class="ic">${p.i}</span><span><b>${p.t}</b><br><small>${p.d}</small></span>`;
    b.onclick = () => { $('#perk').classList.remove('on'); game.resumeFromPerk(id); gameplay(true); };
    box.appendChild(b);
  }
  $('#perk').classList.add('on');
  if (AUTOPLAY) setTimeout(() => { const pri = ['dmg', 'rate', 'free', 'crit', 'repair', 'luck', 'scrap', 'slow']; const best = opts.slice().sort((a, b) => pri.indexOf(a) - pri.indexOf(b))[0]; box.children[opts.indexOf(best)].click(); }, 900);
}

function today() { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
function yesterday() { const d = new Date(Date.now() - 864e5); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
const dailyReady = () => S.daily.last !== today();
const dailyAmount = () => { const st = S.daily.last === yesterday() ? S.daily.streak + 1 : 1; return { st, amt: 100 + (Math.min(st, 7) - 1) * 50 + (st % 7 === 0 ? 300 : 0) + S.night * 5 }; };

function refresh() {
  paintChallenge();
  paintDailyClocks();
  paintNightsMenu();
  $('#menuLevel').textContent = S.night;
  $('#menuCoins').textContent = fmt(S.coins);
  const info = nightInfo(S.night); const left = 3 - (S.night % 3);
  $('#menuBoss').textContent = (info.boss ? '☠ BOSS NIGHT' : `Boss in ${left} night${left === 1 ? '' : 's'} · best turret: ${TIERS[S.bestTier].name}`) + (S.bestScore > 0 ? ` · best ${fmt(S.bestScore)}` : '');
  const how = $('#menuHow'); if (how) how.textContent = S.runs ? 'Tap DEPLOY for turrets · Drag two of the same number together to merge · Tap supply drops' : 'First night: tap DEPLOY, then drag two matching numbers together.';
  $('#dailyDot').style.display = dailyReady() ? 'block' : 'none';
  if (typeof meta !== 'undefined') $('#passDot').style.display = meta.claimable() ? 'block' : 'none';
  paintVol();
  applyFx();
  applyGfx();
  $('#shopCoins').textContent = fmt(S.coins);
  const list = $('#upList'); list.innerHTML = '';
  for (const u of UPS) {
    const lv = S.up[u.id], c = cost(u), maxed = lv >= u.max;
    const row = document.createElement('div'); row.className = 'up';
    row.innerHTML = `<div class="ic">${u.icon}</div><div class="t"><b>${u.name}</b> <span class="lv">Lv ${lv}</span><br><small>${u.desc}</small></div><button class="buy" ${maxed || S.coins < c ? 'disabled' : ''}>${maxed ? 'MAX' : '🪙 ' + fmt(c)}</button>`;
    row.querySelector('button').onclick = () => { if (S.coins < c || maxed) return; S.coins -= c; S.up[u.id]++; persist(); SFX.coin(); haptic('light'); refresh(); };
    list.appendChild(row);
  }
  const st = $('#starList'); st.innerHTML = '';
  for (const p of CFG.STAR_PRODUCTS) {
    const row = document.createElement('div'); row.className = 'up';
    row.innerHTML = `<div class="ic">⭐</div><div class="t"><b>${p.title}</b><br><small>${p.desc || ''} · cosmetic only, fixed contents</small></div><button class="buy star">${p.stars} ⭐</button>`;
    row.querySelector('button').onclick = async () => {
      if (!Payments.enabled()) return toast('Telegram Stars shop opens soon!');
      const r = await Payments.buy(p.sku);
      if (r.ok) { applyGrant(r.grant); toast('Thanks! Unlocked.'); } else if (r.reason !== 'cancelled') toast('Purchase not completed.');
    };
    st.appendChild(row);
  }
  const mg = $('#moreGames'); mg.innerHTML = '';
  if (!IS_PORTAL) for (const g of CFG.MORE_GAMES) { const a = document.createElement('a'); a.className = 'more'; a.href = g.url; a.innerHTML = `<img src="${g.icon}" alt=""><span><span class="k">MORE GAMES</span><br><b>${g.name}</b><small>${g.tag}</small></span>`; mg.appendChild(a); }
}

function countUp(el, to) {
  let reduce = false;
  try { reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  if (!el) return;
  if (reduce || to < 40) { el.textContent = fmt(to); return; }
  const t0 = performance.now(), dur = 650;
  const step = now => {
    const u = Math.min(1, (now - t0) / dur);
    el.textContent = fmt(Math.round(to * (1 - Math.pow(1 - u, 3))));
    if (u < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function paintChallenge() {
  const el = $('#beatBanner');
  if (!el) return;
  if (!challenge) { el.hidden = true; el.textContent = ''; return; }
  el.hidden = false;
  el.textContent = beatLabel(challenge.score);
}
function paintNick() {
  const av = $('#nickAvatar'), nm = $('#nickName');
  if (av) av.textContent = ident && ident.avatar ? ident.avatar : '';
  if (nm) nm.textContent = ident && ident.nickname ? ident.nickname : '…';
}
let boardPeriod = 'week';
async function loadBoard() {
  const list = $('#boardList'), note = $('#boardNote');
  if (!list || !note) return;
  $('#tabWeek').classList.toggle('on', boardPeriod === 'week');
  $('#tabAll').classList.toggle('on', boardPeriod === 'all');
  list.textContent = '';
  note.textContent = 'Loading…';
  const week = $('#boardWeek'); if (week) week.textContent = '';
  const mine = document.createElement('div'); mine.className = 'pbrow';
  const lab = document.createElement('span'); lab.textContent = 'Your best on this device';
  const val = document.createElement('b'); val.textContent = S.bestScore > 0 ? fmt(S.bestScore) : '—';
  mine.append(lab, val); list.appendChild(mine);
  let r;
  try { r = await boardApi.scores(boardPeriod); } catch (e) { r = { ok: false }; }
  if (!$('#board').classList.contains('on')) return;
  if (!r.ok) { note.textContent = 'The board is offline. Your best on this device is still saved.'; return; }
  note.textContent = '';
  if (week && r.weekKey && boardPeriod === 'week') week.textContent = 'Week ' + r.weekKey;
  if (!r.entries.length) { note.textContent = boardPeriod === 'week' ? 'No scores yet this week.' : 'No scores yet.'; return; }
  appendBoardRows(list, r.entries);
}
function appendBoardRows(list, entries) {
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const row = document.createElement('div');
    row.className = 'lbr' + (ident && e.nickname === ident.nickname ? ' me' : '');
    const rk = document.createElement('span'); rk.className = 'rk'; rk.textContent = String(i + 1);
    const av = document.createElement('span'); av.className = 'av'; av.textContent = e.avatar || '';
    const nm = document.createElement('span'); nm.className = 'nm';
    const name = document.createElement('span'); name.textContent = e.nickname; nm.appendChild(name);
    if (e.platform) { const sm = document.createElement('small'); sm.textContent = e.platform; nm.appendChild(sm); }
    const sc = document.createElement('b'); sc.textContent = fmt(e.score);
    row.append(rk, av, nm, sc); list.appendChild(row);
  }
}
function resetBoardChrome() {
  const board = $('#board');
  if (board) board.classList.remove('daily');
  const h = board && board.querySelector('h2'); if (h) h.textContent = 'Leaderboard';
  const weekTab = $('#tabWeek'), allTab = $('#tabAll');
  if (weekTab) weekTab.hidden = false;
  if (allTab) allTab.hidden = false;
}
function openBoard() { resetBoardChrome(); paintNick(); $('#board').classList.add('on'); loadBoard(); }
async function openDailyBoard() {
  paintNick();
  const board = $('#board');
  board.classList.add('on', 'daily');
  const h = board.querySelector('h2'); if (h) h.textContent = `Daily #${todayPlan().number}`;
  const weekTab = $('#tabWeek'), allTab = $('#tabAll');
  if (weekTab) weekTab.hidden = true;
  if (allTab) allTab.hidden = true;
  const list = $('#boardList'), note = $('#boardNote');
  if (!list || !note) return;
  list.textContent = '';
  note.textContent = 'Loading…';
  const week = $('#boardWeek'); if (week) week.textContent = labelForKey(todayPlan().key);
  const mine = document.createElement('div'); mine.className = 'pbrow';
  const lab = document.createElement('span'); lab.textContent = 'Your best today, on this device';
  const val = document.createElement('b'); val.textContent = dailyBestToday() > 0 ? fmt(dailyBestToday()) : '—';
  mine.append(lab, val); list.appendChild(mine);
  let r;
  try { r = await boardApi.dailyScores(todayPlan().key); } catch (e) { r = { supported: false }; }
  if (!board.classList.contains('on') || !board.classList.contains('daily')) return;
  if (!r.supported) {
    note.textContent = 'The shared daily board is not live yet. Everyone still plays the same run. Your best today stays on this device.';
    return;
  }
  if (!r.entries.length) { note.textContent = 'No scores on today’s board yet.'; return; }
  note.textContent = '';
  appendBoardRows(list, r.entries);
}
function rerollNick() {
  ident = nicknameFromLists(boardApi.lists(), ident && ident.nickname);
  writeNick(null, ident); paintNick();
}
let coach = 0;
function setCoach(step) {
  coach = step;
  const el = $('#coach'), btn = $('#btnDeploy');
  const show = (step === 1 || step === 2) && $('#hud').classList.contains('on') && !$('#pauseOv').classList.contains('on');
  if (el) el.hidden = !show;
  if (!show || !el) { if (btn) btn.classList.remove('hint'); return; }
  $('#coachTitle').textContent = step === 1 ? 'Your guns are ready' : 'Merge matches';
  $('#coachBody').textContent = step === 1 ? 'Tap DEPLOY to add a turret. They fire on their own.' : 'Drag two turrets with the same number together.';
  if (btn) btn.classList.toggle('hint', step === 1);
}
function coachTick(g) {
  if (S.runs > 0 || AUTOPLAY) { if (coach !== 3) setCoach(3); return; }
  if (g.state !== 'play') return;
  if (coach === 3) return;
  if (!coach) coach = 1;
  if (coach === 1 && g.deploys > 0) coach = 2;
  if (coach === 2 && g.bestTier >= 2) coach = 3;
  if (coach < 3 && g.t - (g.runT0 || 0) > 28) coach = 3;
  setCoach(coach);
}
function paintVol() {
  const pct = Math.round((typeof S.vol === 'number' ? S.vol : 0.8) * 100);
  const range = $('#volRange'), num = $('#volNum'), mute = $('#setMute'), snd = $('#btnSound');
  if (range) range.value = String(pct);
  if (num) num.textContent = String(pct);
  const audible = !!S.sound && pct > 0;
  if (mute) mute.textContent = audible ? 'Mute' : 'Unmute';
  if (snd) { snd.textContent = audible ? '🔊' : '🔇'; snd.setAttribute('aria-label', audible ? 'Mute' : 'Unmute'); }
}
function applyVol(pct) {
  S.vol = Math.max(0, Math.min(1, (Number(pct) || 0) / 100));
  S.sound = S.vol > 0;
  setVolume(S.vol); setSound(S.sound); persist(); paintVol();
}
function toggleMute() {
  unlockAudio();
  if (S.sound && S.vol > 0) { S.sound = false; setSound(false); }
  else { if (!(S.vol > 0)) { S.vol = 0.8; setVolume(S.vol); } S.sound = true; setSound(true); }
  persist(); paintVol();
}
function setPause(v) {
  if (heldByAd) return;
  if (!$('#hud').classList.contains('on')) return;
  if (v && game.state !== 'play') return;
  if (!v && game.state !== 'paused') return;
  game.pause(v);
  $('#pauseOv').classList.toggle('on', v);
  const note = document.querySelector('#pauseOv .pausepanel small');
  if (note) note.textContent = game.nights ? 'The route will wait.' : game.daily ? (game.dailyPractice ? 'Practice. Leave whenever you like.' : 'Leaving keeps today’s scored run used.') : 'The wall will hold.';
  if (coach === 1 || coach === 2) setCoach(coach);
  gameplay(!v);
}
function leaveNight() {
  const nights = !!game.nights;
  $('#pauseOv').classList.remove('on');
  if (game.state === 'paused') game.pause(false);
  game.state = 'idle';
  gameplay(false);
  if (nights) { game.nights = null; openNights(); return; }
  refresh();
  show('menu');
}

function currentDailyKey() {
  if (DEVOK) {
    const pin = QS.get('dailyday');
    if (pin && /^\d{4}-\d{2}-\d{2}$/.test(pin)) return pin;
  }
  return londonKey(new Date());
}
let dailyPlanCache = null;
function todayPlan() {
  const key = currentDailyKey();
  if (!dailyPlanCache || dailyPlanCache.key !== key) dailyPlanCache = buildDaily(key);
  return dailyPlanCache;
}
function dailySpent() { return S.dailyRun.spent === todayPlan().key; }
function dailyBestToday() { return S.dailyRun.scoreDay === todayPlan().key ? (S.dailyRun.score | 0) : 0; }
function paintDailyClocks() {
  const plan = todayPlan();
  const left = `Next challenge in ${formatCountdown(msUntilLondonMidnight(new Date()))}`;
  const num = `Daily #${plan.number}`;
  const numEl = $('#dailyNum'), countEl = $('#dailyCount'), btn = $('#btnDailyRun');
  if (numEl) numEl.textContent = num;
  if (countEl) countEl.textContent = left;
  if (btn) btn.setAttribute('aria-label', `${num}. ${left}`);
  const diNum = $('#diNum'), diDate = $('#diDate'), diCount = $('#diCount');
  if (diNum) diNum.textContent = num;
  if (diDate) diDate.textContent = labelForKey(plan.key);
  if (diCount) diCount.textContent = left;
}
function paintDailyIntro() {
  const plan = todayPlan();
  paintDailyClocks();
  const spent = dailySpent();
  const best = dailyBestToday();
  const mods = $('#diMods');
  if (mods) {
    mods.textContent = '';
    for (const m of plan.modifiers) {
      const li = document.createElement('li');
      const b = document.createElement('b'); b.textContent = m.name;
      const s = document.createElement('span'); s.textContent = m.desc;
      li.append(b, s); mods.appendChild(li);
    }
  }
  const scrap = $('#diScrap'), coins = $('#diCoins'), bestEl = $('#diBest');
  if (scrap) scrap.textContent = fmt(plan.startScrap);
  if (coins) coins.textContent = fmt(plan.startCoins);
  if (bestEl) bestEl.textContent = best > 0 ? fmt(best) : '—';
  const streak = S.dailyRun.streak | 0;
  const owned = !!(S.cos && Array.isArray(S.cos.own) && S.cos.own.includes(STREAK_ITEM));
  const starterLv = Math.min(5, 1 + Math.floor((plan.night - 1) / 4));
  const gunName = TIERS[starterLv] ? TIERS[starterLv].name : 'Pistol';
  const guns = starterLv <= 1 ? 'a Pistol' : `${gunName === 'MG' ? 'an' : 'a'} ${gunName} and a Pistol`;
  let note = `Same loadout for every player. You start with ${guns}. Upgrades stay on Defend.`;
  if (owned) note += ` Streak ${streak}. Dawn Watch is in the Style shop.`;
  else if (streak <= 0) note += ` A ${STREAK_DAYS}-day streak unlocks Dawn Watch, a turret finish. Cosmetic only.`;
  else {
    const leftDays = Math.max(0, STREAK_DAYS - streak);
    note += ` Streak ${streak}. ${leftDays} more scored day${leftDays === 1 ? '' : 's'} unlock${leftDays === 1 ? 's' : ''} Dawn Watch. Cosmetic only.`;
  }
  const noteEl = $('#diNote'); if (noteEl) noteEl.textContent = note;
  const status = $('#diStatus');
  if (status) status.textContent = spent ? 'Your scored run is in. Practice as much as you like.' : 'One scored attempt today. Practice does not count.';
  const scoreBtn = $('#btnDailyScore'), prac = $('#btnDailyPractice');
  if (scoreBtn && prac) {
    if (spent) {
      scoreBtn.disabled = true;
      scoreBtn.className = 'big';
      scoreBtn.textContent = best > 0 ? `SCORED · ${fmt(best)}` : 'SCORED RUN USED';
      prac.className = '';
      prac.textContent = 'PRACTICE';
    } else {
      scoreBtn.disabled = false;
      scoreBtn.className = 'big';
      scoreBtn.textContent = 'PLAY FOR SCORE';
      prac.className = '';
      prac.textContent = 'Practice · not scored';
    }
  }
}
function openDailyIntro() { paintDailyIntro(); show('dailyIntro'); }
function beginDaily(practice) {
  const plan = todayPlan();
  if (!practice && dailySpent()) { paintDailyIntro(); return; }
  if (!practice) { S.dailyRun.spent = plan.key; persist(); }
  unlockAudio(); ensureMusic(); haptic('medium'); revived = false;
  show('hud');
  game.startDaily(plan, practice);
  game.runT0 = game.t;
  gameplay(true);
  $('#pauseOv').classList.remove('on');
}
function finishDailyStreak(key, score) {
  let streak;
  if (S.dailyRun.last === key) streak = S.dailyRun.streak | 0;
  else if (S.dailyRun.last === prevLondonKey(key)) streak = (S.dailyRun.streak | 0) + 1;
  else streak = 1;
  const nextScore = Math.max(S.dailyRun.scoreDay === key ? (S.dailyRun.score | 0) : 0, score);
  S.dailyRun.last = key;
  S.dailyRun.streak = streak;
  S.dailyRun.scoreDay = key;
  S.dailyRun.score = nextScore;
  S.dailyRun.best = Math.max(S.dailyRun.best | 0, nextScore);
  S.dailyRun.spent = key;
  if (streak >= STREAK_DAYS) meta.grant(STREAK_ITEM, `${STREAK_DAYS}-day streak`);
  persist();
  return { streak, score: nextScore };
}

async function showDailyResult(r) {
  gameplay(false); lastWin = false;
  const coachEl = $('#coach'); if (coachEl) coachEl.hidden = true;
  const deployBtn = $('#btnDeploy'); if (deployBtn) deployBtn.classList.remove('hint');
  const practice = !!r.practice;
  const score = dailyScore(r);
  const key = r.date || todayPlan().key;
  const number = r.daily || todayPlan().number;
  let todayBest = S.dailyRun.scoreDay === key ? (S.dailyRun.score | 0) : 0;
  if (!practice) {
    const saved = finishDailyStreak(key, score);
    todayBest = saved.score;
  }
  const status = $('#resBoard');
  const localBoard = 'Today’s board is on this device for now. Your best is saved here.';
  if (status) status.textContent = practice ? 'Practice run. Not counted toward today’s score.' : localBoard;
  if (!practice && score > 0 && ident) {
    const runMs = Math.max(0, Math.round((game.t - (game.runT0 || game.t)) * 1000));
    const postedPlatform = scorePlatform(tg && tg.initData, PLATFORM);
    rankWait = boardApi.submitDaily({ nickname: ident.nickname, avatar: ident.avatar, score, platform: postedPlatform, runMs }, key).then(res => {
      if (res && res.ok) {
        const rk = rankFromSubmit(res);
        if (rk) weekRank = rk;
        if (status) status.textContent = 'Sent to today’s board';
      } else if (status) {
        status.textContent = res && res.supported
          ? 'Today’s board did not take the score. Your best is saved on this device.'
          : 'Today’s board is on this device for now. Your best is saved here.';
      }
    }).catch(() => { if (status) status.textContent = 'Today’s board is on this device for now. Your best is saved here.'; });
  } else rankWait = Promise.resolve();
  $('#resTitle').textContent = r.win ? 'DAILY HELD' : 'WALL BREACHED';
  $('#resTitle').className = r.win ? 'win' : 'lose';
  const screen = $('#result');
  screen.classList.toggle('victory', !!r.win);
  screen.classList.toggle('defeat', !r.win);
  const card = screen.querySelector('.card');
  if (card) { card.classList.toggle('win', !!r.win); card.classList.toggle('lose', !r.win); }
  const mark = $('#resMark'); if (mark) mark.textContent = r.win ? '☀' : '☠';
  const kills = $('#resKills'); if (kills) kills.textContent = fmt(r.kills);
  const wave = $('#resWave'); if (wave) wave.textContent = `${r.win ? r.waves : r.wave}/${r.waves}`;
  const tier = $('#resTier'); if (tier) tier.textContent = (TIERS[r.tier] && TIERS[r.tier].name) || 'Pistol';
  const bestEl = $('#resBest');
  if (bestEl) {
    bestEl.textContent = practice ? (todayBest > 0 ? 'TODAY ' + fmt(todayBest) : 'NOT COUNTED') : 'TODAY’S BEST';
    bestEl.classList.toggle('fresh', !practice && score > 0 && score >= todayBest);
  }
  countUp($('#resScore'), score);
  const dailyLine = $('#resDaily');
  if (dailyLine) {
    dailyLine.hidden = false;
    const mods = (game.daily && game.daily.modifiers || []).map(m => m.name).join(' · ');
    dailyLine.textContent = practice
      ? `Daily #${number} practice. ${mods}`
      : `Daily #${number}. ${mods}`;
  }
  $('#resSub').textContent = practice
    ? 'Practice. This run stays off the board and off your coins.'
    : (r.win ? `Daily #${number} held until dawn` : `The horde broke through on Daily #${number}`);
  $('#resCoins').textContent = practice ? 'Not kept' : '+' + fmt(r.coins);
  const earned = practice ? 0 : r.coins;
  let collected = false;
  const collect = () => { if (collected || practice) return; collected = true; S.coins += earned; persist(); refresh(); };
  const adBtn = $('#btnDouble'), revBtn = $('#btnRevive');
  adBtn.style.display = !practice && !ARCADE && Ads.available() && earned > 0 ? '' : 'none';
  const offerRevive = !ARCADE && !r.win && !revived && Ads.available() && (!IS_PORTAL || performance.now() - lastReviveOffer > 180000);
  if (offerRevive && IS_PORTAL) lastReviveOffer = performance.now();
  revBtn.style.display = offerRevive ? '' : 'none';
  adBtn.onclick = async () => { adBtn.disabled = true; const ok = await Ads.showRewarded('double-coins'); adBtn.disabled = false; if (ok) { if (!collected) { collected = true; S.coins += earned * 2; persist(); refresh(); } SFX.coin(); toast(`Doubled! +${fmt(earned * 2)} coins`); adBtn.style.display = 'none'; $('#resCoins').textContent = '+' + fmt(earned * 2); } else toast('No ad available right now'); };
  revBtn.onclick = async () => { revBtn.disabled = true; const ok = await Ads.showRewarded('rebuild-wall'); revBtn.disabled = false; if (ok) { revived = true; show('hud'); game.revive(); gameplay(true); } else toast('No ad available right now'); };
  $('#btnNext').textContent = practice ? 'PRACTICE AGAIN' : 'MENU';
  $('#btnNext').onclick = () => { collect(); if (practice) beginDaily(true); else { refresh(); show('menu'); } };
  $('#btnMenu').style.display = practice ? '' : 'none';
  $('#btnMenu').onclick = () => { collect(); refresh(); show('menu'); };
  const boardBtn = $('#btnBoardResult'); if (boardBtn) { boardBtn.textContent = 'Today’s board'; boardBtn.onclick = () => openDailyBoard(); }
  const shareBtn = $('#btnShareScore');
  if (shareBtn) {
    shareBtn.style.display = (IS_PORTAL || ARCADE) ? 'none' : '';
    const shareText = practice
      ? `I practiced Daily #${number} in Deadspan: Outpost.`
      : `I scored ${fmt(score)} on Daily #${number} in Deadspan: Outpost. Think you can beat it?`;
    shareBtn.onclick = () => doShare(shareText);
  }
  const chalBtn = $('#btnChallenge');
  if (chalBtn) {
    chalBtn.style.display = (practice || IS_PORTAL || ARCADE) ? 'none' : '';
    chalBtn.onclick = () => doChallenge(r.N, score, Math.max(todayBest, score), chalBtn, { daily: number, dateLabel: labelForKey(key) });
  }
  if (TARGET === 'y8' && !ARCADE) { try { await PortalAds.interstitial('game-over'); } catch (e) {} }
  show('result');
}

async function showNightsResult(r) {
  gameplay(false);
  const coachEl = $('#coach'); if (coachEl) coachEl.hidden = true;
  const deployBtn = $('#btnDeploy'); if (deployBtn) deployBtn.classList.remove('hint');
  const judged = judgeNight(r);
  const night = r.N | 0;
  const saved = applyResult(nightsProgress, night, judged);
  saveNights();
  const fresh = !!(r.boss && r.win && r.reward && meta.grant(r.reward));
  const def = nightDef(night);
  const title = $('#nrTitle');
  if (title) {
    title.textContent = r.win ? (r.boss ? 'FINALE FALLS' : 'NIGHT HELD') : 'WALL BREACHED';
    title.className = r.win ? 'win' : 'lose';
  }
  const screen = $('#nightResult');
  if (screen) { screen.classList.toggle('victory', !!r.win); screen.classList.toggle('defeat', !r.win); }
  const card = $('#nightCard');
  if (card) { card.classList.toggle('win', !!r.win); card.classList.toggle('lose', !r.win); }
  const mark = $('#nrMark'); if (mark) mark.textContent = r.win ? (r.boss ? '☠' : '☀') : '☠';
  const sub = $('#nrSub');
  if (sub) {
    sub.textContent = r.win
      ? (saved.improved ? 'A new mark on the route.' : 'Your best on this night still stands.')
      : 'The wall fell. The route is still here.';
  }
  const pct = Math.round((Number(r.wallPct) || 0) * 100);
  const leaks = r.leaks | 0;
  const stars = $('#nrStars');
  if (stars) {
    stars.innerHTML = [0, 1, 2].map(i => `<span class="starbit${judged.count > i ? ' on' : ''}"></span>`).join('');
  }
  const goals = $('#nrGoals');
  if (goals) {
    goals.innerHTML = goalItems(judged.mask, [
      r.win ? 'held' : 'fell',
      pct + '%',
      leaks ? leaks + ' reached it' : 'clear',
    ]);
  }
  const unlock = $('#nrUnlock');
  if (unlock) {
    const showUnlock = !!(r.win && r.boss);
    unlock.hidden = !showUnlock;
    if (showUnlock) {
      const kicker = $('#nrUnlockKicker');
      const ut = $('#nrUnlockTitle');
      const body = $('#nrUnlockBody');
      if (kicker) kicker.textContent = fresh ? 'Cosmetic unlocked' : 'Finale';
      if (ut) ut.textContent = (r.bossTitle || 'The finale') + ' falls';
      if (body) {
        const span = r.nextFrom ? ' Nights ' + r.nextFrom + '–' + r.nextTo + ' are on the route.' : ' The route is complete.';
        body.textContent = (fresh ? (r.rewardName || 'A finish') + ' is in the Style shop.' : (r.rewardName || 'The finish') + ' is already in the Style shop.') + span + ' Cosmetic only.';
      }
      const reward = $('#nrReward');
      if (reward) {
        reward.textContent = '';
        const item = meta.item(r.reward);
        if (item) {
          const src = item.preview && item.preview();
          if (src) { const img = document.createElement('img'); img.src = src; img.alt = ''; reward.appendChild(img); }
          else if (item.v && item.v.t) {
            const chip = document.createElement('span');
            chip.className = 'bannerchip';
            chip.textContent = item.v.t;
            chip.style.color = item.v.c || '#ffd36b';
            reward.appendChild(chip);
          }
          const lab = document.createElement('span');
          lab.textContent = item.name;
          reward.appendChild(lab);
        }
      }
      if (r.win) happytime();
    }
  }
  const next = $('#btnNightNext');
  const retry = $('#btnNightRetry');
  const mapBtn = $('#btnNightMap');
  if (next) {
    const canNext = !!r.win && night < NIGHT_COUNT && nightsProgress.frontier > night;
    next.hidden = !canNext;
    next.textContent = 'NIGHT ' + (night + 1) + ' ▶';
    next.onclick = () => beginNight(night + 1);
  }
  if (retry) retry.onclick = () => beginNight(night);
  if (mapBtn) mapBtn.onclick = () => openNights(Math.min(NIGHT_COUNT, nightsProgress.frontier));
  const styleBtn = $('#btnNightStyle');
  if (styleBtn) styleBtn.onclick = () => meta.open('coll');
  if (TARGET === 'y8' && !ARCADE) { try { await PortalAds.interstitial('game-over'); } catch (e) {} }
  show('nightResult');
}

async function showResult(r) {
  if (r && r.mode === 'daily') return showDailyResult(r);
  if (r && r.mode === 'nights') return showNightsResult(r);
  const dailyLine = $('#resDaily'); if (dailyLine) { dailyLine.hidden = true; dailyLine.textContent = ''; }
  const menuBtn = $('#btnMenu'); if (menuBtn) menuBtn.style.display = '';
  const boardBtn0 = $('#btnBoardResult'); if (boardBtn0) boardBtn0.textContent = '🏆 Leaderboard';
  S.runs++; gameplay(false); lastWin = r.win;
  const coachEl = $('#coach'); if (coachEl) coachEl.hidden = true;
  const deployBtn = $('#btnDeploy'); if (deployBtn) deployBtn.classList.remove('hint');
  const score = runScore(r);
  const prevBest = S.bestScore | 0;
  if (score > prevBest) S.bestScore = score;
  const runMs = Math.max(0, Math.round((game.t - (game.runT0 || game.t)) * 1000));
  persist();
  if (score > 0 && arcadeFrame(hostBits())) postArcadeScore(score);
  const status = $('#resBoard');
  if (status) status.textContent = score > 0 ? 'Score saved on this device' : '';
  weekRank = null;
  const postedPlatform = scorePlatform(tg && tg.initData, PLATFORM);
  rankWait = score > 0 && ident
    ? boardApi.submit({ nickname: ident.nickname, avatar: ident.avatar, score, platform: postedPlatform, runMs }).then(async res => {
      let rk = rankFromSubmit(res);
      if (!rk) { try { rk = rankOnBoard(await boardApi.scores('week'), ident.nickname); } catch (e) {} }
      if (rk) weekRank = rk;
      if (status) status.textContent = res && res.ok ? 'Sent to the weekly board' : 'Board offline · best saved on this device';
    }).catch(() => { if (status) status.textContent = 'Board offline · best saved on this device'; })
    : Promise.resolve();
  $('#resTitle').textContent = r.win ? (nightInfo(r.N).boss ? 'BOSS SLAIN!' : 'YOU SURVIVED!') : 'WALL BREACHED!';
  $('#resTitle').className = r.win ? 'win' : 'lose';
  const screen = $('#result');
  screen.classList.toggle('victory', !!r.win);
  screen.classList.toggle('defeat', !r.win);
  const card = screen.querySelector('.card');
  if (card) { card.classList.toggle('win', !!r.win); card.classList.toggle('lose', !r.win); }
  const mark = $('#resMark'); if (mark) mark.textContent = r.win ? '☀' : '☠';
  const kills = $('#resKills'); if (kills) kills.textContent = fmt(r.kills);
  const wave = $('#resWave'); if (wave) wave.textContent = `${r.win ? r.waves : r.wave}/${r.waves}`;
  const tier = $('#resTier'); if (tier) tier.textContent = (TIERS[r.tier] && TIERS[r.tier].name) || 'Pistol';
  const bestEl = $('#resBest');
  if (bestEl) { bestEl.textContent = score > prevBest && score > 0 ? 'NEW BEST' : 'BEST ' + fmt(Math.max(prevBest, score)); bestEl.classList.toggle('fresh', score > prevBest && score > 0); }
  countUp($('#resScore'), score);
  const boardBtn = $('#btnBoardResult'); if (boardBtn) boardBtn.onclick = () => openBoard();
  if (r.win && nightInfo(r.N).boss) happytime();
  $('#resSub').textContent = r.win ? `Night ${r.N} held until dawn` : `The horde broke through on night ${r.N}`;
  $('#resCoins').textContent = '+' + fmt(r.coins);
  meta.addXp(r.kills * 0.5 + (r.win ? 40 + r.N * 2 : 10));
  { const cleared = r.win ? r.N : r.N - 1, pts = Math.min(9999, r.kills * 3 + (r.tier || 0) * 100);
    if (cleared > 0 && IS_PORTAL) portalScore(cleared * 10000 + pts);
  if (cleared > 0) meta.recordRun(cleared * 10000 + pts, cleared, { kills: r.kills, win: r.win, dur: Math.round(game.t - (game.runT0 || 0)), ref: refBy() }); }
  const earned = r.coins; let collected = false;
  const collect = mult => { if (collected) return; collected = true; S.coins += earned * mult; if (r.win) { S.night = r.N + 1; S.best = Math.max(S.best, r.N); } persist(); refresh(); };
  const adBtn = $('#btnDouble'), revBtn = $('#btnRevive');
  adBtn.style.display = !ARCADE && Ads.available() && earned > 0 ? '' : 'none';
  // portals: don't offer a revive ad on every death (CrazyGames rule), at most one offer every 3 minutes
  const offerRevive = !ARCADE && !r.win && !revived && Ads.available() && (!IS_PORTAL || performance.now() - lastReviveOffer > 180000);
  if (offerRevive && IS_PORTAL) lastReviveOffer = performance.now();
  revBtn.style.display = offerRevive ? '' : 'none';
  adBtn.onclick = async () => { adBtn.disabled = true; const ok = await Ads.showRewarded('double-coins'); adBtn.disabled = false; if (ok) { collect(2); SFX.coin(); toast(`Doubled! +${fmt(earned * 2)} coins`); adBtn.style.display = 'none'; $('#resCoins').textContent = '+' + fmt(earned * 2); } else toast('No ad available right now'); };
  revBtn.onclick = async () => { revBtn.disabled = true; const ok = await Ads.showRewarded('rebuild-wall'); revBtn.disabled = false; if (ok) { revived = true; lastWin = false; show('hud'); game.revive(); gameplay(true); } else toast('No ad available right now'); };
  $('#btnNext').textContent = r.win ? `NIGHT ${r.N + 1} ▶` : 'TRY AGAIN ↻';
  $('#btnNext').onclick = () => { collect(1); play(); };
  $('#btnMenu').onclick = () => { collect(1); refresh(); show('menu'); };
  const shareBtn = $('#btnShareScore');
  if (shareBtn) {
    shareBtn.style.display = (IS_PORTAL || ARCADE) ? 'none' : '';
    const shareText = r.win
      ? `I survived night ${r.N} in Deadspan: Outpost! Think you can beat my score? 🧟🧱`
      : `I made it to wave ${r.wave}/${r.waves} on night ${r.N} in Deadspan: Outpost. Bet you can beat my score! 🧟🧱`;
    shareBtn.onclick = () => doShare(shareText);
  }
  const chalBtn = $('#btnChallenge');
  if (chalBtn) {
    chalBtn.style.display = (IS_PORTAL || ARCADE) ? 'none' : '';
    const nightHeld = r.N;
    const bestNow = Math.max(prevBest, score);
    chalBtn.onclick = () => doChallenge(nightHeld, score, bestNow, chalBtn);
  }
  const clearedNow = r.win ? r.N : r.N - 1;
  if (S.referrer && clearedNow >= 1) { S.refPending = true; persist(); }
  syncInvites(Math.max(0, clearedNow));
  if (TARGET === 'y8' && !ARCADE) { try { await PortalAds.interstitial('game-over'); } catch (e) {} }
  show('result');
  if (AUTOPLAY && !window.__noAutoNext) setTimeout(() => $('#btnNext').click(), 2500);
}

function openDaily() {
  const { st, amt } = dailyAmount();
  const done = dailyReady() ? (st - 1) % 7 : ((S.daily.streak - 1) % 7) + 1;
  $('#dailyDays').innerHTML = Array.from({ length: 7 }, (_, i) => `<div class="day ${i < done ? 'got' : ''} ${dailyReady() && i === done ? 'now' : ''}">D${i + 1}</div>`).join('');
  $('#dailyAmt').textContent = dailyReady() ? `🪙 ${fmt(amt)}` : 'Come back tomorrow!';
  $('#btnClaim').style.display = dailyReady() ? '' : 'none';
  $('#btnClaim2').style.display = !ARCADE && dailyReady() && Ads.available() ? '' : 'none';
  const claim = mult => { S.coins += amt * mult; S.daily = { last: today(), streak: st }; persist(); refresh(); SFX.coin(); haptic('success'); toast(`+${fmt(amt * mult)} coins · ${st}-day streak`); $('#daily').classList.remove('on'); };
  $('#btnClaim').onclick = () => claim(1);
  $('#btnClaim2').onclick = async () => { const ok = await Ads.showRewarded('daily-double'); if (ok) claim(2); else toast('No ad available right now'); };
  $('#daily').classList.add('on');
}

function applyGrant(c) { if (!c) return; for (const id of c.items || []) meta.grant(id, 'Unlocked'); if (c.premium) meta.premium(true); persist(); refresh(); }
const refBy = () => S.referrer || undefined;
const clearedBest = () => Math.max(S.best || 0, Math.max(0, (S.night || 1) - 1));
async function tryPreparedShare(text) {
  if (!net.enabled()) return null;
  try {
    const r = await Promise.race([
      net.post('/shareprep', { game: 'outpost', text }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 1200)),
    ]);
    return r && r.id ? r.id : null;
  } catch (e) { return null; }
}
async function syncInvites(cleared) {
  const cl = Math.max(clearedBest(), cleared || 0);
  if (S.referrer && cl >= 1 && !S.refInviteePaid) { S.refPending = true; persist(); }
  if (!net.enabled()) return null;
  try {
    const r = await net.post('/ref', { game: 'outpost', ref: S.referrer || undefined, cleared: cl });
    if (!r || r.error) return r;
    let got = 0;
    if (r.bonus && !S.refInviteePaid) { S.coins += r.bonus; S.refInviteePaid = true; S.refPending = false; got += r.bonus; toast(`Invite bonus: +${fmt(r.bonus)} coins!`); }
    if (r.claim) { S.coins += r.claim; got += r.claim; toast(`A friend finished night 1! +${fmt(r.claim)} coins`); }
    S.inviteStats = { invites: r.invites || 0, cleared: r.cleared || 0, earned: r.earned || 0 };
    persist(); if (got) { SFX.coin(); haptic('success'); } refresh(); renderInviteStats();
    return r;
  } catch (e) { return null; }
}
async function doChallenge(night, score, best, btn, extra) {
  if (btn) btn.disabled = true;
  try { await Promise.race([rankWait, new Promise(r => setTimeout(r, 900))]); } catch (e) {}
  const dailyN = extra && extra.daily;
  const text = challengeText(night, dailyN);
  const link = miniAppLink(CFG.BOT_USERNAME, CFG.MINI_APP_SHORT_NAME, challengeParam(score, userId()));
  let file = null;
  try {
    const blob = await renderScoreCard({ night, score, best, rank: dailyN ? null : weekRank, daily: dailyN, dateLabel: extra && extra.dateLabel, logoUrl: 'assets/icon.svg' });
    if (blob) file = new File([blob], 'deadspan-outpost.png', { type: 'image/png' });
  } catch (e) {}
  if (QS.get('qa') === '1') window.__lastChallenge = { text, link, rank: weekRank, bytes: file ? file.size : 0 };
  try {
    const preparedId = await tryPreparedShare(prepText(text, link));
    const res = await shareInvite(CFG.BOT_USERNAME, text, { preparedId, title: CFG.GAME_NAME, link, file });
    if (res.aborted) return;
    if (res.method === 'copy' && res.ok) toast('Link copied — send it to a friend!');
    else if (!res.ok) toast('Could not share just now. Try Copy link in Invite.');
  } finally { if (btn) btn.disabled = false; }
}
async function doShare(text) {
  const preparedId = await tryPreparedShare(text);
  const res = await shareInvite(CFG.BOT_USERNAME, text, { preparedId, title: CFG.GAME_NAME });
  if (res.aborted) return;
  if (res.method === 'copy' && res.ok) toast('Link copied — send it to a friend!');
  else if (!res.ok) toast('Could not share just now. Try Copy link in Invite.');
}
function renderInviteStats() {
  const box = $('#inviteStats'); if (!box) return;
  if (net.enabled() && S.inviteStats) {
    const s = S.inviteStats;
    box.innerHTML = `<div><b class="n">${s.invites || 0}</b> friend${(s.invites === 1) ? '' : 's'} joined</div><div>${s.cleared || 0} finished night 1 · you've earned 🪙 ${fmt(s.earned || 0)}</div>`;
  } else {
    box.innerHTML = `<p class="blurb">Your link works now. Coin rewards (🪙 ${fmt(CFG.REFERRAL_BONUS)} each, once a friend finishes night 1) start when leaderboards go live.${S.refPending ? ' Your own bonus is saved and will be added then.' : ''}</p>`;
  }
}
function openInvite() {
  const el = $('#inviteLink'); if (el) el.textContent = inviteLink(CFG.BOT_USERNAME);
  renderInviteStats();
  $('#invite').classList.add('on');
  syncInvites();
}

if (ARCADE) document.body.classList.add('arcade');
$('#btnStyle').onclick = () => meta.open('daily');
$('#btnPass').onclick = () => meta.open('pass');
$('#btnRanks').onclick = () => meta.open('ranks');
$('#btnPlay').onclick = play;
$('#btnNights').onclick = () => openNights();
$('#btnNightsBack').onclick = () => { refresh(); show('menu'); };
$('#btnDailyRun').onclick = () => openDailyIntro();
$('#btnDailyScore').onclick = () => beginDaily(false);
$('#btnDailyPractice').onclick = () => beginDaily(true);
$('#btnDailyBoard').onclick = () => openDailyBoard();
$('#btnDailyBack').onclick = () => { refresh(); show('menu'); };
function paintMerge(g) {
  const b = $('#btnMerge'); if (!b || !g) return;
  const pair = g.lowestPair();
  const ready = !!pair;
  b.classList.toggle('no', !ready);
  b.setAttribute('aria-disabled', ready ? 'false' : 'true');
  const hint = $('#mergeHint');
  if (hint) hint.textContent = ready ? `Lv${pair.lv} → Lv${pair.lv + 1}` : 'No pair';
}
function popBtn(id) {
  const b = $(id); if (!b) return;
  b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
}
function tapDeploy() {
  if (!game || !game.deploy()) return false;
  popBtn('#btnDeploy');
  return true;
}
function tapMerge() {
  if (!game || !game.mergeLowest()) return false;
  popBtn('#btnMerge');
  paintMerge(game);
  return true;
}
function battleHotkey(e) {
  if (e.metaKey || e.ctrlKey || e.altKey) return false;
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return false;
  if (!game || game.state !== 'play' || game.over) return false;
  if (!$('#hud').classList.contains('on')) return false;
  if ($('#pauseOv').classList.contains('on')) return false;
  if (document.querySelector('.modal.on')) return false;
  if ($('#result').classList.contains('on') || $('#nightResult').classList.contains('on')) return false;
  return true;
}
$('#btnDeploy').onclick = () => { tapDeploy(); };
$('#btnMerge').onclick = () => { tapMerge(); };
$('#btnShop').onclick = () => { refresh(); $('#shop').classList.add('on'); };
$('#btnDaily').onclick = openDaily;
$('#btnInvite').onclick = () => { if (!ARCADE) openInvite(); };
$('#btnShareInvite').onclick = () => doShare(`I survived night ${S.best || S.night} in Deadspan: Outpost. Think you can hold the wall longer? 🧟🧱`);
$('#btnCopyInvite').onclick = async () => { const r = await copyInvite(CFG.BOT_USERNAME, `I survived in Deadspan: Outpost. Think you can hold the wall longer? 🧟🧱`); toast(r.ok ? 'Link copied — send it to a friend!' : 'Could not copy the link'); };
$('#btnSound').onclick = toggleMute;
$('#btnSettings').onclick = () => { unlockAudio(); paintVol(); $('#settings').classList.add('on'); };
$('#volRange').oninput = () => applyVol($('#volRange').value);
$('#setMute').onclick = toggleMute;
$('#setFx').onclick = cycleFx;
const setQual = $('#setQual'); if (setQual) setQual.onclick = cycleGfx;
$('#btnBoard').onclick = openBoard;
$('#btnReroll').onclick = rerollNick;
$('#tabWeek').onclick = () => { boardPeriod = 'week'; loadBoard(); };
$('#tabAll').onclick = () => { boardPeriod = 'all'; loadBoard(); };
$('#btnPause').onclick = () => setPause(true);
$('#btnSpeed').onclick = () => toggleSpeed();
$('#btnResume').onclick = e => { e.stopPropagation(); setPause(false); };
$('#btnLeave').onclick = e => { e.stopPropagation(); leaveNight(); };
$('#btnPauseSettings').onclick = e => { e.stopPropagation(); unlockAudio(); paintVol(); $('#settings').classList.add('on'); };
const pausePanel = document.querySelector('#pauseOv .pausepanel');
if (pausePanel) pausePanel.addEventListener('click', e => e.stopPropagation());
$('#pauseOv').onclick = () => setPause(false);
window.addEventListener('keydown', e => {
  const typing = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable);
  if ((e.key === 'f' || e.key === 'F') && !typing && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
    e.preventDefault();
    toggleSpeed();
    return;
  }
  const mergeKey = e.key === 'm' || e.key === 'M';
  const deployKey = e.key === 'd' || e.key === 'D' || e.key === ' ';
  if ((mergeKey || deployKey) && battleHotkey(e)) {
    if (e.key === ' ') e.preventDefault();
    if (!e.repeat) { if (mergeKey) tapMerge(); else tapDeploy(); }
    return;
  }
  if (e.key !== 'Escape' && e.key !== 'p' && e.key !== 'P') return;
  if (typing) return;
  if ($('#dailyIntro').classList.contains('on')) { if (e.key === 'Escape') { refresh(); show('menu'); } return; }
  if ($('#nights').classList.contains('on')) { if (e.key === 'Escape') { refresh(); show('menu'); } return; }
  if ($('#nightResult').classList.contains('on')) { if (e.key === 'Escape') openNights(); return; }
  if (['settings', 'board', 'shop', 'perk', 'daily', 'invite'].some(id => document.getElementById(id).classList.contains('on'))) return;
  setPause(game.state === 'play');
});
$('#btnFx').onclick = cycleFx;
$('#btnFxHud').onclick = cycleFx;
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => b.closest('.modal').classList.remove('on');
document.addEventListener('visibilitychange', () => { if (heldByAd) return; const po = document.getElementById('pauseOv'); if (document.hidden || !(po && po.classList.contains('on'))) game.pause(document.hidden); });
function backTarget() {
  if ($('#perk').classList.contains('on')) return 'perk';
  const modal = [...document.querySelectorAll('.modal.on')].find(m => m.id !== 'perk');
  if (modal) return modal;
  if ($('#pauseOv').classList.contains('on')) return 'pause';
  if ($('#nights').classList.contains('on')) return 'nights';
  if ($('#nightResult').classList.contains('on')) return 'nightResult';
  if ($('#dailyIntro').classList.contains('on')) return 'dailyIntro';
  if ($('#hud').classList.contains('on')) return 'hud';
  if ($('#result').classList.contains('on')) return 'result';
  return null;
}
function syncBack() {
  if (!tg || !tg.BackButton) return;
  const open = backTarget();
  try {
    if (open && open !== 'perk') tg.BackButton.show();
    else tg.BackButton.hide();
  } catch (e) {}
}
function onBack() {
  const open = backTarget();
  if (!open || open === 'perk') return;
  if (open === 'pause') { leaveNight(); return; }
  if (open === 'hud') { setPause(true); return; }
  if (open === 'dailyIntro') { refresh(); show('menu'); return; }
  if (open === 'nights') { refresh(); show('menu'); return; }
  if (open === 'nightResult') { openNights(); return; }
  if (open === 'result') { const b = $('#btnMenu'); if (b) b.click(); return; }
  open.classList.remove('on');
}
if (tg && tg.BackButton) {
  try {
    if (tg.BackButton.onClick) tg.BackButton.onClick(onBack);
    else if (tg.onEvent) tg.onEvent('backButtonClicked', onBack);
  } catch (e) {}
  new MutationObserver(() => syncBack()).observe(document.body, { attributes: true, subtree: true, attributeFilter: ['class'] });
  syncBack();
}
if (inTelegram && tg && tg.onEvent) {
  tg.onEvent('viewportChanged', requestLayout);
  tg.onEvent('safeAreaChanged', requestLayout);
  tg.onEvent('contentSafeAreaChanged', requestLayout);
}
if (IS_PORTAL) {
  // no Telegram invites, no Stars shop, no cross-links or outgoing links on web portals
  for (const sel of ['#btnInvite', '#btnShareScore', '#btnChallenge', '#starList', '#moreGames', '#menu footer']) { const el = $(sel); if (el) el.style.display = 'none'; }
  const sl = $('#starList'); if (sl && sl.previousElementSibling && sl.previousElementSibling.tagName === 'H3') sl.previousElementSibling.style.display = 'none';
  // Poki/CrazyGames ad UX: 🎬 icon on every rewarded button, plain continue button above them
  for (const b of document.querySelectorAll('button.ad')) b.textContent = b.textContent.replace(/^▶/, '🎬');
  const nx = $('#btnNext'), first = $('#btnDouble'); if (nx && first) first.parentNode.insertBefore(nx, first);
}
Ads.preload();
if (!IS_PORTAL) Payments.claim().then(c => { if (c && ((c.items || []).length || c.premium)) { applyGrant(c); toast('Purchase delivered!'); } });
meta.checkRewards();
syncInvites();
refresh();
if (DEVOK) window.__fps = () => game.fps;
if (DEVOK) window.__nights = { begin: (n, bypass) => beginNight(n, bypass !== false), open: openNights, progress: () => nightsProgress };
loadAssets(p => { $('#loadFill').style.width = Math.round(p * 100) + '%'; }).then(() => {
  game.bg = null; meta.reapply(); show('menu'); loadingDone();
  paintDailyClocks();
  paintNightsMenu();
  if (DEVOK && QS.get('daily') === '1') openDailyIntro();
  const nightPin = DEVOK ? Number(QS.get('night')) : 0;
  if (nightPin >= 1 && nightPin <= NIGHT_COUNT) beginNight(nightPin, true);
  else if (DEVOK && QS.get('nights') === '1') openNights();
  if (AUTOPLAY && QS.get('daily') !== '1' && QS.get('nights') !== '1' && !(nightPin >= 1)) setTimeout(play, 400);
});
setInterval(() => {
  if ($('#menu').classList.contains('on') || $('#dailyIntro').classList.contains('on') || $('#nights').classList.contains('on')) paintDailyClocks();
}, 1000);
