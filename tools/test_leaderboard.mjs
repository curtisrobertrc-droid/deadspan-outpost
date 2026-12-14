import {
  listsFromPayload, nicknameFromLists, isListedNickname, platformFrom, arcadeFrame,
  runScore, buildScoreBody, normalizeBoard, fallbackLists,
} from '../js/leaderboard.js';

let failed = 0;
function check(name, cond) {
  if (!cond) { failed++; console.error('FAIL', name); }
  else console.log('ok', name);
}

const lists = listsFromPayload({ adjectives: ['Brave', 'Swift'], nouns: ['Finch', 'Fox'] });
check('lists pair', lists[0].includes('Brave') && lists[1].includes('Fox'));
check('rejects free string', listsFromPayload({ name: 'typed name' }).length === 0);
check('rejects one list', listsFromPayload({ adjectives: ['Brave'] }).length === 0);
check('nested words', listsFromPayload({ words: { nouns: ['Otter'], adjectives: ['Calm'] } })[0][0] === 'Calm');
check('drops junk words', !listsFromPayload({ adjectives: ['<script>'], nouns: ['Fox'] }).length);

const nick = nicknameFromLists(lists, '', () => 0);
check('nickname from lists', nick.nickname === 'Brave Finch' && isListedNickname(nick.nickname, lists));
check('rejects free text', !isListedNickname('Cool Kid', lists) && !isListedNickname('Brave', lists));
const again = nicknameFromLists(lists, 'Brave Finch', () => 0.99);
check('reroll changes name', again.nickname !== 'Brave Finch' && isListedNickname(again.nickname, lists));

check('platform itch', platformFrom({ host: 'html-classic.itch.zone' }) === 'itch');
check('platform y8 host', platformFrom({ host: 'www.y8.com' }) === 'y8');
check('platform y8 portal', platformFrom({ host: 'cdn.example.com', portal: 'y8' }) === 'y8');
check('platform telegram flag', platformFrom({ host: 'curtisrobertrc-droid.github.io', inTelegram: true }) === 'telegram');
check('platform web', platformFrom({ host: 'curtisrobertrc-droid.github.io' }) === 'web');
check('platform arcade query', platformFrom({ host: 'curtisrobertrc-droid.github.io', search: '?arcade=1' }) === 'arcade');
check('platform arcade ancestor', platformFrom({ host: 'curtisrobertrc-droid.github.io', ancestors: ['https://deadspan-arcade.curtis-robert-rc.workers.dev'] }) === 'arcade');
check('arcade beats y8 when flagged', platformFrom({ host: 'www.y8.com', search: '?arcade=1' }) === 'arcade');

check('post only in arcade frame', arcadeFrame({ inFrame: true, ancestors: ['https://deadspan-arcade.curtis-robert-rc.workers.dev'] }));
check('no post on itch frame', !arcadeFrame({ inFrame: true, host: 'html.itch.zone', referrer: 'https://itch.io/x' }));
check('no post when top-level arcade flag', !arcadeFrame({ inFrame: false, search: '?arcade=1' }));
check('post when arcade flag inside a frame', arcadeFrame({ inFrame: true, search: '?arcade=1', host: 'github.io' }));

const death = runScore({ win: false, N: 1, wave: 1, waves: 8, kills: 0, tier: 1 });
const win = runScore({ win: true, N: 1, wave: 8, waves: 8, kills: 40, tier: 3, wallPct: 0.8 });
check('scores are ints', Number.isInteger(death) && Number.isInteger(win) && win > death);
check('loss on wave 1 is small', death === 25);

const body = buildScoreBody({ nickname: 'Brave Finch', avatar: '🦊', score: 12.9, platform: 'web', runMs: 1500.2 });
check('body shape', body.game === 'outpost' && body.score === 12 && body.runMs === 1500 && body.platform === 'web' && body.avatar === '🦊' && !('initData' in body));
const bare = buildScoreBody({ nickname: 'Brave Finch', avatar: '<img>', score: -4, platform: 'web', runMs: -10 });
check('drops unsafe avatar and clamps', bare.avatar === undefined && bare.score === 0 && bare.runMs === 0);

const board = normalizeBoard({ weekKey: '2026-W50', entries: [{ nickname: 'A', score: 10, platform: 'itch', at: '2026-12-01', avatar: '🦉' }, { nickname: 'B', score: 50, platform: 'web' }] });
check('sorts and keeps week', board.entries[0].nickname === 'B' && board.entries[1].score === 10 && board.weekKey === '2026-W50');
check('bad payload is empty', normalizeBoard(null).entries.length === 0);
check('fallback lists are pairs', fallbackLists()[0].length > 10 && isListedNickname('Brave Finch', fallbackLists()));

if (failed) { console.error(failed + ' failed'); process.exit(1); }
console.log('all passed');
