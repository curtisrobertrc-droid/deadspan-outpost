// Determinism for the daily challenge, plus a check that endless wave building is still the old path.
import { readFileSync } from 'node:fs';
import {
  buildDaily, dailySignature, dailyNumber, dailyScore, londonKey, labelForKey,
  msUntilLondonMidnight, formatCountdown, prevLondonKey, DAILY_EPOCH,
} from '../js/daily.js';
import { scoreCardLines, challengeText } from '../js/challenge.js';
import { dailyBoardPayloadOk } from '../js/leaderboard.js';

let failed = 0;
function check(name, ok, detail) {
  if (ok) console.log('ok  ' + name);
  else { failed++; console.log('FAIL ' + name + (detail ? ' — ' + detail : '')); }
}

function summarize(plan) {
  return {
    number: plan.number,
    night: plan.night,
    startCoins: plan.startCoins,
    startScrap: plan.startScrap,
    wallHp: plan.wallHp,
    bossWave: plan.bossWave,
    modifiers: plan.modifiers.map(m => m.id),
    waves: plan.waveLists.map(w => w.map(z => `${z.t}:${z.hp}:${z.delay}`).join(' ')),
  };
}

const dates = ['2026-12-12', '2026-12-13'];
const logs = {};
for (const key of dates) {
  const a = buildDaily(key);
  const b = buildDaily(key);
  logs[key] = summarize(a);
  check(key + ' stable', dailySignature(a) === dailySignature(b));
  check(key + ' eight waves', a.waveLists.length === 8);
  check(key + ' has a boss', a.waveLists.some(w => w.some(z => z.t === 'boss')));
  check(key + ' boss sits on its wave', a.waveLists[a.bossWave - 1].some(z => z.t === 'boss'));
  check(key + ' coins and scrap', a.startCoins >= 0 && a.startScrap >= 18);
  const types = new Set(a.waveLists.flat().map(z => z.t));
  check(key + ' specials or boss', [...types].some(t => t !== 'walker' && t !== 'runner'));
}
check('dates differ', dailySignature(buildDaily(dates[0])) !== dailySignature(buildDaily(dates[1])));
check('number 1 is epoch', dailyNumber(DAILY_EPOCH) === 1);
check('12 Dec 2026 is 346', dailyNumber('2026-12-12') === 346);
check('prev day', prevLondonKey('2026-12-12') === '2026-12-11');

const winter = londonKey(new Date('2026-12-12T23:30:00Z'));
const summer = londonKey(new Date('2026-07-04T23:30:00Z'));
check('London winter evening', winter === '2026-12-12', winter);
check('London summer is already the next morning', summer === '2026-07-05', summer);
const noon = new Date('2026-12-12T12:00:00Z');
const left = msUntilLondonMidnight(noon);
check('countdown is under 26h', left > 0 && left <= 26 * 3600 * 1000, String(left));
check('countdown format', /^\d{2}:\d{2}:\d{2}$/.test(formatCountdown(left)), formatCountdown(left));
check('label', labelForKey('2026-12-12').includes('12') && labelForKey('2026-12-12').includes('2026'));

const win = dailyScore({ win: true, waves: 8, wave: 8, kills: 40, wallPct: 0.5 });
const loss = dailyScore({ win: false, waves: 8, wave: 3, kills: 10 });
check('clear scores above a loss', win > loss, `${win} vs ${loss}`);
check('loss ignores the night number', dailyScore({ win: false, N: 9, waves: 8, wave: 3, kills: 10 }) === loss);

const card = scoreCardLines({ night: 4, score: 1200, best: 800, daily: 346 });
check('card daily headline', card[2] === 'DAILY #346', card[2]);
check('card night unchanged', scoreCardLines({ night: 4, score: 10, best: 10 })[2] === 'NIGHT 4');
check('share text', challengeText(4, 346).includes('Daily #346'));
check('share text endless', challengeText(4) === 'I held the wall to night 4 in Deadspan: Outpost, beat me');

const weekly = { game: 'outpost', period: 'week', weekKey: '2026-W50', entries: [] };
check('weekly payload is not a daily board', dailyBoardPayloadOk(weekly, '2026-12-12') === false);
check('echoed day is a daily board', dailyBoardPayloadOk({ game: 'outpost', period: 'day', date: '2026-12-12', entries: [] }, '2026-12-12') === true);
check('other game id is not accepted', dailyBoardPayloadOk({ game: 'outpost-daily', period: 'day', date: '2026-12-12', entries: [] }, '2026-12-12') === false);
check('wrong date is not accepted', dailyBoardPayloadOk({ game: 'outpost', period: 'day', date: '2026-12-13', entries: [] }, '2026-12-12') === false);

const gameSrc = readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
check('endless seed unchanged', gameSrc.includes('this.R = mulberry(N * 104729 + 7)'));
check('endless still uses the fairness sim', /start\(N, up\) \{\s*this\.daily = null;[\s\S]*?this\.fairScale\(N, up\)/.test(gameSrc));
check('endless wave table still there', gameSrc.includes("if (N >= 2 && r < 0.22) t = 'runner'"));
const waveFn = gameSrc.slice(gameSrc.indexOf('buildWave()'), gameSrc.indexOf('spawn(s)'));
const endlessBranch = waveFn.slice(waveFn.indexOf('const N = this.N'));
check('daily returns before the endless table', waveFn.indexOf('if (this.daily)') < waveFn.indexOf('const N = this.N'));
check('endless branch has no daily reference', !endlessBranch.includes('this.daily'));

try {
  const res = await fetch('https://deadspan-arcade.curtis-robert-rc.workers.dev/api/scores?game=outpost&period=day&date=2026-12-12&limit=1');
  const body = await res.json();
  check('live API rejects period=day', res.status === 400 && body.error === 'Period must be week or all', JSON.stringify(body));
  const other = await fetch('https://deadspan-arcade.curtis-robert-rc.workers.dev/api/scores?game=outpost-daily&period=week&limit=1');
  const otherBody = await other.json();
  check('live API rejects outpost-daily', other.status === 400 && otherBody.error === 'Game is not supported', JSON.stringify(otherBody));
  const ignored = await fetch('https://deadspan-arcade.curtis-robert-rc.workers.dev/api/scores?game=outpost&period=week&date=2026-12-12&limit=1');
  const ignoredBody = await ignored.json();
  check('live API ignores a date on the weekly board', ignored.status === 200 && ignoredBody.period === 'week' && !ignoredBody.date, JSON.stringify(ignoredBody));
} catch (e) {
  check('live API probe', false, e.message);
}

console.log('\nWave lists (each date generated once; a second build matched):');
for (const key of dates) {
  console.log('\n' + key + ' Daily #' + logs[key].number);
  console.log(JSON.stringify(logs[key], null, 2));
}

if (failed) {
  console.error('\n' + failed + ' failed');
  process.exit(1);
}
console.log('\nall checks passed');
