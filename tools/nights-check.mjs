// Stars, unlocks and night lists for the Nights route. Endless and Daily are not built here.
import { readFileSync } from 'node:fs';
import {
  NIGHT_COUNT, nightDef, buildNightWave, judgeNight, blankProgress, normalizeProgress,
  applyResult, starTotal, lockReason, BOSSES,
} from '../js/nights.js';

let failed = 0;
function check(name, ok, detail) {
  if (ok) console.log('ok  ' + name);
  else { failed++; console.log('FAIL ' + name + (detail ? ' — ' + detail : '')); }
}

function mulberry(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

check('thirty nights', NIGHT_COUNT === 30);
check('night 1 is not a boss', !nightDef(1).boss && nightDef(1).waves === 5);
for (const n of [10, 20, 30]) {
  const d = nightDef(n);
  check('night ' + n + ' is a finale', !!(d.boss && d.waves === 4 && d.boss.reward));
  const wave = buildNightWave(d, d.waves, mulberry(d.seed));
  check('night ' + n + ' last wave is its boss', wave.length === 1 && wave[0].t === 'boss' && wave[0].finale.id === d.boss.id);
  const again = buildNightWave(d, d.waves, mulberry(d.seed));
  check('night ' + n + ' list is stable', JSON.stringify(wave) === JSON.stringify(again));
}
check('regular wave has no finale', !buildNightWave(nightDef(4), 2, mulberry(1)).some(z => z.finale || z.t === 'boss'));
check('night seed is not the endless seed', [1, 5, 10, 30].every(n => nightDef(n).seed !== (n * 104729 + 7) >>> 0));

const early = buildNightWave(nightDef(1), 1, mulberry(nightDef(1).seed));
check('first night opens with walkers', early.length >= 4 && early.every(z => z.t === 'walker'));

const zero = judgeNight({ win: false, wallPct: 0.9, leaks: 0 });
check('a loss is no stars', zero.count === 0 && zero.mask === 0);
const one = judgeNight({ win: true, wallPct: 0.2, leaks: 2 });
check('survive is one star', one.count === 1 && one.survive && !one.wall && !one.sealed);
const two = judgeNight({ win: true, wallPct: 0.5, leaks: 1 });
check('half the wall is the second star', two.count === 2 && two.wall && !two.sealed);
const three = judgeNight({ win: true, wallPct: 1, leaks: 0 });
check('a clean night is three stars', three.count === 3 && three.mask === 7);
const acid = judgeNight({ win: true, wallPct: 0.4, leaks: 0 });
check('no leak can stand without the wall star', acid.sealed && !acid.wall && acid.count === 2);

let p = normalizeProgress(null);
check('starts on night 1', p.frontier === 1 && starTotal(p) === 0);
let r = applyResult(p, 1, one);
check('one star opens night 2', r.frontier === 2 && p.stars[1] === 1);
r = applyResult(p, 2, zero);
check('a loss does not open the next night', p.frontier === 2 && p.stars[2] === 0);
applyResult(p, 1, three);
check('a better replay keeps the best', p.stars[1] === 3 && p.masks[1] === 7);
for (let n = 2; n <= 9; n++) applyResult(p, n, one);
check('nights 2 to 9 do not open the next set', p.frontier === 10);
r = applyResult(p, 10, two);
check('the bellower opens nights 11 to 20', r.opened && p.frontier === 11 && BOSSES[10].nextFrom === 11);
check('night 15 stays locked until the route reaches it', lockReason(15, p.frontier).includes('before'));
check('night 12 names the gate while the boss stands', lockReason(12, 10).includes('Bellower'));
p = normalizeProgress({ stars: p.stars, masks: p.masks });
check('reload keeps the frontier', p.frontier === 11 && starTotal(p) === 1 * 8 + 3 + 2);

const gameSrc = readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
const waveFn = gameSrc.slice(gameSrc.indexOf('buildWave()'), gameSrc.indexOf('spawn(s)'));
const endlessAt = waveFn.indexOf('const N = this.N');
check('nights return before the endless table', waveFn.indexOf('if (this.nights)') !== -1 && waveFn.indexOf('if (this.nights)') < endlessAt);
check('endless branch still has no nights wave call', !waveFn.slice(endlessAt).includes('buildNightWave'));
const meta = readFileSync(new URL('../js/meta.js', import.meta.url), 'utf8');
check('night rewards stay out of the daily shop', meta.includes('!i.nights'));

if (failed) {
  console.error('\n' + failed + ' failed');
  process.exit(1);
}
console.log('\nall nights checks passed');
