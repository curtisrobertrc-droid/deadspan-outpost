// Telegram Mini App checks for the Pages build.
// Pure link/score rules run in Node. The browser half drives the real page with a mocked Telegram.WebApp.
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  miniAppLink, challengeParam, challengeText, beatLabel, parseStartParam,
  scorePlatform, prepText, scoreCardLines, rankFromSubmit, rankOnBoard, groupInt,
} from '../js/challenge.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ART = '/opt/cursor/artifacts';
let failed = 0;
function check(name, cond) {
  if (!cond) { failed++; console.error('FAIL', name); }
  else console.log('ok', name);
}

const link = miniAppLink('DeadspanGameBot', 'outpost', 'ref_4242');
check('invite link', link === 'https://t.me/DeadspanGameBot/outpost?startapp=ref_4242');
check('challenge link', miniAppLink('DeadspanGameBot', 'outpost', challengeParam(1840, 4242)) === 'https://t.me/DeadspanGameBot/outpost?startapp=ch_1840_4242');
check('no id still uses the app', miniAppLink('DeadspanGameBot', 'outpost', '') === 'https://t.me/DeadspanGameBot/outpost');
check('missing ref id is zero', challengeParam(12, null) === 'ch_12_0');
check('challenge sentence', challengeText(7) === 'I held the wall to night 7 in Deadspan: Outpost, beat me');
check('beat label is only the number', beatLabel(1840) === 'Beat 1840');
check('parse challenge', JSON.stringify(parseStartParam('ch_1840_999')) === JSON.stringify({ kind: 'challenge', score: 1840, refId: '999' }));
check('parse ref', parseStartParam('ref_42').id === '42');
check('reject free text', parseStartParam('ch_10_hello') === null && parseStartParam('Beat me kid') === null && parseStartParam('ch_10_12_<b>') === null);
check('platform when initData present', scorePlatform('user=1&hash=abc', 'web') === 'telegram');
check('platform when initData absent', scorePlatform('', 'web') === 'web' && scorePlatform(null, 'y8') === 'y8');
check('prep text keeps the deep link', prepText(challengeText(3), link).includes('night 3') && prepText(challengeText(3), link).includes(link) && prepText(challengeText(3), link).length <= 180);
const lines = scoreCardLines({ night: 4, score: 2500, best: 9000, rank: 6 });
check('card lines', lines.includes('NIGHT 4') && lines.includes('SCORE 2,500') && lines.includes('BEST 9,000') && lines.includes('WEEKLY #6'));
check('card omits unknown rank', !scoreCardLines({ night: 1, score: 10, best: 10, rank: null }).some(l => l.startsWith('WEEKLY')));
check('rank is a number', rankFromSubmit({ data: { rank: 4 } }) === 4 && rankFromSubmit({ data: { rank: '2nd place' } }) === null && rankFromSubmit({ data: { place: 'Alice' } }) === null);
check('board rank ignores other text', rankOnBoard({ entries: [{ nickname: 'Brave Finch', score: 10 }, { nickname: 'Swift Fox', score: 4 }] }, 'Swift Fox') === 2);
check('grouped score', groupInt(1840) === '1,840');

if (!existsSync(join(ROOT, 'dist/y8/index.html'))) execFileSync('python3', ['tools/build_y8.py'], { cwd: ROOT, stdio: 'inherit' });

const indexHtml = await readFile(join(ROOT, 'index.html'), 'utf8');
check('pages html has no y8 sdk', !indexHtml.includes('y8.min.js') && !indexHtml.includes('window.PORTAL'));
check('pages html has the challenge button', indexHtml.includes('Challenge a friend') && indexHtml.includes('id="beatBanner"'));

const TG = `<script src="https://telegram.org/js/telegram-web-app.js"></script>`;
const mockTg = `
window.__tgLog = [];
window.__posts = [];
window.__blocked = [];
const log = (n) => window.__tgLog.push(n);
const back = {
  visible: false,
  show() { this.visible = true; log('back:show'); },
  hide() { this.visible = false; log('back:hide'); },
  onClick(fn) { this.press = fn; log('back:onClick'); },
  offClick() {},
};
const params = new URLSearchParams(location.search);
window.Telegram = { WebApp: {
  initData: 'query_id=test&user=%7B%22id%22%3A4242%7D&auth_date=1&hash=abc',
  initDataUnsafe: { user: { id: 4242 }, start_param: params.get('startapp') || '' },
  viewportStableHeight: 844,
  viewportHeight: 844,
  _ev: {},
  safeAreaInset: { top: 12, bottom: 8, left: 0, right: 0 },
  contentSafeAreaInset: { top: 47, bottom: 20, left: 0, right: 0 },
  ready() { log('ready'); },
  expand() { log('expand'); },
  isVersionAtLeast() { return true; },
  disableVerticalSwipes() { log('swipes'); },
  setHeaderColor(c) { log('header:' + c); },
  setBackgroundColor(c) { log('bg:' + c); },
  BackButton: back,
  HapticFeedback: { impactOccurred() {}, notificationOccurred() {} },
  onEvent(name, fn) { (this._ev[name] || (this._ev[name] = [])).push(fn); log('on:' + name); },
  openTelegramLink(url) { this.opened = url; log('open:' + url); },
  shareMessage(id, cb) { this.shared = id; log('shareMessage:' + id); if (cb) cb(true); },
}};
const orig = window.fetch.bind(window);
window.fetch = (url, opts) => {
  const u = String(url);
  const method = (opts && opts.method) || 'GET';
  if (/y8\\.com|adsgram|sad\\.min\\.js|telegram\\.org/i.test(u)) { window.__blocked.push(u); return Promise.reject(new Error('blocked')); }
  if (u.includes('/api/nickname-words')) return json({ adjectives: ['Brave', 'Swift'], nouns: ['Finch', 'Fox'] });
  if (u.includes('/api/scores') && method === 'POST') { const body = JSON.parse(opts.body); window.__posts.push(body); return json({ ok: true, rank: 4 }); }
  if (u.includes('/api/scores')) return json({ weekKey: '2026-W50', entries: [{ nickname: 'Brave Finch', score: 25, platform: 'telegram' }] });
  if (u.includes('/shareprep')) {
    const body = JSON.parse(opts.body); window.__posts.push({ shareprep: true, text: body.text, game: body.game });
    if (params.get('sharefail') === '1') return json({ error: 'unavailable' }, 503);
    return json({ id: 'prep_outpost_1' });
  }
  return orig(url, opts);
};
function json(data, status) { return Promise.resolve(new Response(JSON.stringify(data), { status: status || 200, headers: { 'Content-Type': 'application/json' } })); }
`;
const mockWeb = `
window.__posts = [];
window.__shares = [];
window.__blocked = [];
const params = new URLSearchParams(location.search);
const orig = window.fetch.bind(window);
window.fetch = (url, opts) => {
  const u = String(url);
  const method = (opts && opts.method) || 'GET';
  if (/y8\\.com|adsgram|sad\\.min\\.js/i.test(u)) { window.__blocked.push(u); return Promise.reject(new Error('blocked')); }
  if (u.includes('/api/nickname-words')) return json({ adjectives: ['Brave', 'Swift'], nouns: ['Finch', 'Fox'] });
  if (u.includes('/api/scores') && method === 'POST') { window.__posts.push(JSON.parse(opts.body)); return json({ ok: true }); }
  if (u.includes('/api/scores')) return json({ weekKey: '2026-W50', entries: [] });
  return orig(url, opts);
};
function json(data, status) { return Promise.resolve(new Response(JSON.stringify(data), { status: status || 200, headers: { 'Content-Type': 'application/json' } })); }
window.__copied = '';
function setNav(name, value) {
  Object.defineProperty(navigator, name, { configurable: true, value });
}
if (params.get('copymode') === '1') {
  setNav('share', async () => { const e = new Error('unsupported'); throw e; });
  setNav('canShare', () => false);
  setNav('clipboard', { writeText: async (s) => { window.__copied = s; return true; } });
} else {
  setNav('share', async (data) => {
    const files = [];
    for (const f of data.files || []) {
      const buf = new Uint8Array(await f.arrayBuffer());
      files.push({ name: f.name, type: f.type, size: f.size, png: buf[0] === 0x89 && buf[1] === 0x50 });
    }
    window.__shares.push({ title: data.title, text: data.text, url: data.url, files });
  });
  setNav('canShare', (data) => !!(data && data.files && data.files.length));
}
`;

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
function serve(req, res) {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === '/mock-tg.js') return res.end(mockTg);
  if (url.pathname === '/mock-web.js') return res.end(mockWeb);
  let path = decodeURIComponent(url.pathname);
  if (path.endsWith('/')) path += 'index.html';
  const file = normalize(join(ROOT, path));
  if (!file.startsWith(normalize(ROOT))) { res.writeHead(403); return res.end(); }
  readFile(file).then(buf => {
    if ((url.pathname === '/' || url.pathname === '/index.html') && file.endsWith('index.html')) {
      let html = buf.toString('utf8');
      const mock = url.searchParams.get('web') === '1' ? '/mock-web.js' : '/mock-tg.js';
      html = html.replace(TG, `<script src="${mock}"></script>`);
      res.writeHead(200, { 'Content-Type': 'text/html' });
      return res.end(html);
    }
    if (file.endsWith('index.html') && buf.includes(TG)) {
      const html = buf.toString('utf8').replace(TG, '<script></script>');
      res.writeHead(200, { 'Content-Type': 'text/html' });
      return res.end(html);
    }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(buf);
  }).catch(() => { res.writeHead(404); res.end('missing'); });
}

const server = createServer(serve);
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const origin = `http://127.0.0.1:${port}`;

const chrome = spawn('google-chrome', [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage',
  '--remote-debugging-port=0', '--user-data-dir=/tmp/outpost-chrome-' + process.pid,
  'about:blank',
], { stdio: ['ignore', 'pipe', 'pipe'] });
let dbg = '';
const wsUrl = await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('chrome did not open a devtools port')), 15000);
  const take = s => {
    dbg += s;
    const m = dbg.match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) { clearTimeout(timer); resolve(m[1]); }
  };
  chrome.stdout.on('data', d => take(d.toString()));
  chrome.stderr.on('data', d => take(d.toString()));
  chrome.on('exit', () => reject(new Error('chrome exited early')));
});
const ver = await (await fetch(wsUrl.replace(/^ws:/, 'http:').replace(/\/devtools\/browser\/.*$/, '/json/version'))).json();
const bws = new WebSocket(ver.webSocketDebuggerUrl);
await new Promise(r => { bws.onopen = r; });
let seq = 0;
const waiters = new Map();
function send(socket, method, params = {}) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    waiters.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
bws.onmessage = ev => {
  const msg = JSON.parse(ev.data);
  if (msg.id && waiters.has(msg.id)) {
    const w = waiters.get(msg.id); waiters.delete(msg.id);
    if (msg.error) w.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
    else w.resolve(msg.result);
  }
};
const { targetId } = await send(bws, 'Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send(bws, 'Target.attachToTarget', { targetId, flatten: true });
function cdp(method, params = {}) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    waiters.set(id, { resolve, reject });
    bws.send(JSON.stringify({ id, method, params, sessionId }));
  });
}
await cdp('Page.enable');
await cdp('Runtime.enable');
await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });

async function evaluate(expression) {
  const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) {
    const d = r.exceptionDetails;
    throw new Error((d.exception && d.exception.description) || d.text || 'eval failed');
  }
  return r.result.value;
}
async function waitFor(expression, ms = 10000) {
  const t0 = Date.now();
  let last;
  while (Date.now() - t0 < ms) {
    last = await evaluate(expression);
    if (last) return last;
    await new Promise(r => setTimeout(r, 80));
  }
  throw new Error('timed out: ' + expression + ' last=' + JSON.stringify(last));
}
async function shot(name) {
  const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
  const dest = join(ART, name);
  await mkdir(ART, { recursive: true });
  await writeFile(dest, Buffer.from(data, 'base64'));
  console.log('shot', dest);
  return dest;
}
async function open(path) {
  await cdp('Page.navigate', { url: origin + path });
  await waitFor('document.getElementById("menu") && document.getElementById("menu").classList.contains("on")', 20000);
}

try {
  await open('/?qa=1&startapp=ch_1840_999');
  const boot = await evaluate(`(() => {
    const log = window.__tgLog || [];
    const stage = document.getElementById('stage');
    const banner = document.getElementById('beatBanner');
    return {
      ready: log.indexOf('ready'),
      expand: log.indexOf('expand'),
      header: log.includes('header:#14121c'),
      backBound: log.includes('back:onClick'),
      events: log.filter(x => x.startsWith('on:')),
      backVisible: window.Telegram.WebApp.BackButton.visible,
      banner: banner.textContent,
      bannerHidden: banner.hidden,
      bodyHasRef: document.body.innerText.includes('999'),
      top: parseFloat(stage.style.top),
      height: parseFloat(stage.style.height),
      inner: window.innerHeight,
      portal: window.PORTAL || '',
      y8: !!document.querySelector('script[src*="y8"]'),
      ads: !!document.querySelector('script[src*="adsgram"]'),
      blocked: window.__blocked,
    };
  })()`);
  check('ready then expand', boot.ready === 0 && boot.expand > boot.ready);
  check('header colour', boot.header);
  check('back button bound and hidden on the menu', boot.backBound && boot.backVisible === false);
  check('viewport and safe-area listeners', boot.events.includes('on:viewportChanged') && boot.events.includes('on:safeAreaChanged') && boot.events.includes('on:contentSafeAreaChanged'));
  console.log('layout', boot.top, boot.height, boot.inner);
  check('stage uses content safe area', boot.top === 47 && boot.height === boot.inner - 47 - 20);
  await evaluate(`(() => { const tg = window.Telegram.WebApp; tg.viewportStableHeight = 640; (tg._ev.viewportChanged || []).forEach(fn => fn()); })()`);
  const capped = await waitFor(`parseFloat(document.getElementById('stage').style.height) === 573`);
  check('viewportStableHeight caps the stage', !!capped);
  await evaluate(`(() => { const tg = window.Telegram.WebApp; tg.viewportStableHeight = 844; (tg._ev.viewportChanged || []).forEach(fn => fn()); })()`);
  await waitFor(`parseFloat(document.getElementById('stage').style.height) === 777`);
  check('beat banner is the score only', boot.banner === 'Beat 1840' && boot.bannerHidden === false && boot.bodyHasRef === false);
  check('pages build is not a portal', boot.portal === '' && boot.y8 === false && boot.ads === false && boot.blocked.length === 0);
  await shot('beat_banner_menu.png');

  await evaluate(`document.getElementById('btnInvite').click()`);
  const invite = await evaluate(`document.getElementById('inviteLink').textContent`);
  check('invite uses the outpost app', invite === 'https://t.me/DeadspanGameBot/outpost?startapp=ref_4242');
  await evaluate(`window.Telegram.WebApp.BackButton.press()`);
  const shopClosed = await waitFor(`!document.getElementById('invite').classList.contains('on') && !window.Telegram.WebApp.BackButton.visible`);
  check('back closes the invite sheet', !!shopClosed);

  await evaluate(`document.getElementById('btnShop').click()`);
  const shopOpen = await waitFor(`document.getElementById('shop').classList.contains('on') && window.Telegram.WebApp.BackButton.visible === true`);
  check('back shows over the shop', !!shopOpen);
  await evaluate(`window.Telegram.WebApp.BackButton.press()`);
  await waitFor(`!document.getElementById('shop').classList.contains('on')`);

  const nightBack = await evaluate(`(async () => {
    window.__game.state = 'play';
    document.getElementById('menu').classList.remove('on');
    document.getElementById('hud').classList.add('on');
    await new Promise(r => setTimeout(r, 30));
    const shown = window.Telegram.WebApp.BackButton.visible === true;
    window.Telegram.WebApp.BackButton.press();
    const paused = window.__game.state === 'paused' && document.getElementById('pauseOv').classList.contains('on');
    window.Telegram.WebApp.BackButton.press();
    await new Promise(r => setTimeout(r, 30));
    const left = document.getElementById('menu').classList.contains('on') && window.__game.state === 'idle';
    return { shown, paused, left };
  })()`);
  check('back pauses a night, then leaves it', nightBack.shown && nightBack.paused && nightBack.left);

  await evaluate(`window.__game.lose()`);
  await waitFor(`document.getElementById('result').classList.contains('on') && (window.__posts || []).some(p => p && p.game === 'outpost')`);
  const over = await evaluate(`(() => {
    const post = window.__posts.find(p => p && p.game === 'outpost');
    const btn = document.getElementById('btnChallenge');
    return {
      post,
      label: btn.textContent,
      shown: btn.style.display !== 'none' && getComputedStyle(btn).display !== 'none',
      back: window.Telegram.WebApp.BackButton.visible,
      title: document.getElementById('resTitle').textContent,
    };
  })()`);
  check('score posts as telegram', over.post && over.post.platform === 'telegram' && over.post.score > 0 && !('initData' in over.post) && over.post.nickname.split(' ').length === 2);
  check('challenge button is on the results', over.label === 'Challenge a friend' && over.shown && over.back === true);
  await shot('challenge_button_game_over.png');

  await evaluate(`document.getElementById('btnChallenge').click()`);
  const shared = await waitFor(`window.__lastChallenge && window.Telegram.WebApp.shared ? window.__lastChallenge : null`);
  const prep = await evaluate(`window.__posts.find(p => p && p.shareprep) || null`);
  check('shareMessage via shareprep', !!shared && shared.text === 'I held the wall to night 1 in Deadspan: Outpost, beat me' && shared.link === 'https://t.me/DeadspanGameBot/outpost?startapp=ch_' + over.post.score + '_4242' && shared.rank === 4 && shared.bytes > 500);
  check('shareprep carries the sentence and the deep link', prep && prep.game === 'outpost' && prep.text.includes(shared.text) && prep.text.includes(shared.link));
  check('prepared id was shared', await evaluate(`window.Telegram.WebApp.shared`) === 'prep_outpost_1');

  const card = await evaluate(`(async () => {
    const mod = await import('/js/challenge.js?v1');
    const blob = await mod.renderScoreCard({ night: 1, score: ${over.post.score}, best: ${over.post.score}, rank: 4, logoUrl: '/assets/icon.svg' });
    const buf = new Uint8Array(await blob.arrayBuffer());
    let s = ''; for (const b of buf) s += String.fromCharCode(b);
    return { png: buf[0] === 137 && buf[1] === 80, w: 960, bytes: buf.length, b64: btoa(s) };
  })()`);
  check('score card is a png', card.png && card.bytes > 5000);
  await mkdir(ART, { recursive: true });
  await writeFile(join(ART, 'score_card.png'), Buffer.from(card.b64, 'base64'));
  console.log('shot', join(ART, 'score_card.png'));

  await evaluate(`window.Telegram.WebApp.BackButton.press()`);
  const backMenu = await waitFor(`document.getElementById('menu').classList.contains('on') && document.getElementById('beatBanner').textContent === 'Beat 1840'`);
  check('back from results returns to the menu', !!backMenu);

  await open('/?qa=1&startapp=ch_50_7&sharefail=1');
  await evaluate(`window.__game.lose()`);
  await waitFor(`document.getElementById('result').classList.contains('on')`);
  await evaluate(`document.getElementById('btnChallenge').click()`);
  const opened = await waitFor(`window.Telegram.WebApp.opened || null`);
  check('shareprep failure uses t.me/share', typeof opened === 'string' && opened.startsWith('https://t.me/share/url?') && decodeURIComponent(opened).includes('https://t.me/DeadspanGameBot/outpost?startapp=ch_') && decodeURIComponent(opened).includes('I held the wall to night 1 in Deadspan: Outpost, beat me'));

  await open('/?qa=1&web=1');
  const webBoot = await evaluate(`({ tg: !!(window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData), banner: document.getElementById('beatBanner').hidden })`);
  check('plain browser has no initData and no beat banner', webBoot.tg === false && webBoot.banner === true);
  await evaluate(`window.__game.lose()`);
  await waitFor(`(window.__posts || []).some(p => p && p.platform === 'web')`);
  check('web score is not marked telegram', true);
  await evaluate(`document.getElementById('btnChallenge').click()`);
  const webShare = await waitFor(`(window.__shares && window.__shares[0]) || null`);
  check('browser share sends the card, the sentence and the link', webShare && webShare.text === 'I held the wall to night 1 in Deadspan: Outpost, beat me' && /^https:\/\/t\.me\/DeadspanGameBot\/outpost\?startapp=ch_\d+_0$/.test(webShare.url) && webShare.files[0] && webShare.files[0].png && webShare.files[0].type === 'image/png');

  await open('/?qa=1&web=1&copymode=1');
  await evaluate(`window.__game.lose()`);
  await waitFor(`document.getElementById('result').classList.contains('on')`);
  await evaluate(`document.getElementById('btnChallenge').click()`);
  const copied = await waitFor(`window.__copied || null`);
  check('share falls back to copying the link', typeof copied === 'string' && copied.includes('I held the wall to night 1 in Deadspan: Outpost, beat me') && /https:\/\/t\.me\/DeadspanGameBot\/outpost\?startapp=ch_\d+_0/.test(copied));

  await open('/dist/y8/index.html?qa=1');
  const y8 = await evaluate(`(() => {
    const btn = document.getElementById('btnChallenge');
    return {
      portal: window.PORTAL || '',
      sdk: !!document.querySelector('script[src*="y8.min.js"]'),
      hidden: !btn || getComputedStyle(btn).display === 'none',
      adsGram: !!document.querySelector('script[src*="adsgram"]'),
    };
  })()`);
  check('y8 build still boots and hides the challenge button', y8.portal === 'y8' && y8.sdk === true && y8.hidden === true && y8.adsGram === false);
} catch (e) {
  failed++;
  console.error('FAIL', e && e.stack || e);
} finally {
  try { chrome.kill('SIGKILL'); } catch (e) {}
  server.close();
}

if (failed) { console.error(failed + ' failed'); process.exit(1); }
console.log('all passed');
