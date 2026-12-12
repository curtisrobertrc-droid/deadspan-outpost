// Challenge links and the game-over score card.
// A challenge carries a score and a numeric id only. No names, no free text.

export function miniAppLink(bot, shortName, startapp) {
  const b = String(bot || 'DeadspanGameBot').replace(/^@/, '').replace(/[^A-Za-z0-9_]/g, '') || 'DeadspanGameBot';
  const s = String(shortName || '').replace(/[^A-Za-z0-9_]/g, '');
  const base = `https://t.me/${b}${s ? `/${s}` : ''}`;
  const param = String(startapp || '');
  if (!/^[A-Za-z0-9_]{1,64}$/.test(param)) return base;
  return `${base}?startapp=${param}`;
}

export function challengeParam(score, refId) {
  const n = Math.max(0, Math.min(99999999, Math.floor(Number(score) || 0)));
  const id = /^\d{1,15}$/.test(String(refId == null ? '' : refId)) ? String(refId) : '0';
  return `ch_${n}_${id}`;
}

export function challengeText(night, daily) {
  const d = Math.floor(Number(daily));
  if (Number.isFinite(d) && d > 0) return `I played Daily #${d} in Deadspan: Outpost, beat me`;
  const n = Math.max(0, Math.min(100000, Math.floor(Number(night) || 0)));
  return `I held the wall to night ${n} in Deadspan: Outpost, beat me`;
}

export function beatLabel(score) {
  const n = Math.max(0, Math.min(99999999, Math.floor(Number(score) || 0)));
  return `Beat ${n}`;
}

// ref_<id> invites, or ch_<score>_<id> challenges. Anything else is ignored.
export function parseStartParam(raw) {
  const p = String(raw || '');
  let m = /^ref_(\d{1,15})$/.exec(p);
  if (m) return { kind: 'ref', id: m[1] };
  m = /^ch_(\d{1,8})_(\d{1,15})$/.exec(p);
  if (m) return { kind: 'challenge', score: Number(m[1]), refId: m[2] };
  return null;
}

// Arcade board: Telegram only when initData is actually present.
export function scorePlatform(initData, detected) {
  return initData ? 'telegram' : (detected || 'web');
}

// Worker /shareprep keeps the first 180 characters of text. Put the deep link in that text.
export function prepText(sentence, link) {
  const line = `${sentence}\n${link}`;
  return line.length <= 180 ? line : String(sentence).slice(0, 180);
}

export function groupInt(n) {
  const v = Math.max(0, Math.floor(Number(n) || 0));
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function scoreCardLines({ night, score, best, rank, daily }) {
  const d = Math.floor(Number(daily));
  const lines = [
    'DEADSPAN',
    'OUTPOST',
    Number.isFinite(d) && d > 0 ? `DAILY #${d}` : `NIGHT ${Math.max(0, Math.floor(Number(night) || 0))}`,
    `SCORE ${groupInt(score)}`,
    `BEST ${groupInt(best)}`,
  ];
  const rk = Math.floor(Number(rank));
  if (Number.isFinite(rk) && rk >= 1 && rk <= 1000000) lines.push(`WEEKLY #${rk}`);
  return lines;
}

export function rankFromSubmit(res) {
  const d = res && res.data && typeof res.data === 'object' && !Array.isArray(res.data) ? res.data : null;
  if (!d) return null;
  const raw = d.rank != null ? d.rank : (d.place != null ? d.place : d.weeklyRank);
  if (typeof raw === 'string' && !/^\d{1,7}$/.test(raw)) return null;
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n) || n < 1 || n > 1000000) return null;
  return n;
}

export function rankOnBoard(board, nickname) {
  if (!board || !Array.isArray(board.entries) || typeof nickname !== 'string' || !nickname) return null;
  const i = board.entries.findIndex(e => e && e.nickname === nickname);
  return i >= 0 ? i + 1 : null;
}

function roundRect(g, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rr, y);
  g.arcTo(x + w, y, x + w, y + h, rr);
  g.arcTo(x + w, y + h, x, y + h, rr);
  g.arcTo(x, y + h, x, y, rr);
  g.arcTo(x, y, x + w, y, rr);
  g.closePath();
}

export async function renderScoreCard(opts) {
  const night = Math.max(0, Math.floor(Number(opts.night) || 0));
  const score = Math.max(0, Math.floor(Number(opts.score) || 0));
  const best = Math.max(0, Math.floor(Number(opts.best) || 0));
  const dailyN = Math.floor(Number(opts.daily));
  const daily = Number.isFinite(dailyN) && dailyN > 0 ? dailyN : 0;
  const lines = scoreCardLines({ night, score, best, rank: opts.rank, daily });
  const weekly = lines.find(l => l.startsWith('WEEKLY #')) || '';
  const W = 960, H = 540;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  g.fillStyle = '#100e16';
  g.fillRect(0, 0, W, H);
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#243044');
  sky.addColorStop(0.42, '#3a241c');
  sky.addColorStop(1, '#120e14');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#7ec850';
  g.fillRect(0, 0, 14, H);

  g.font = '900 58px system-ui, Segoe UI, sans-serif';
  g.fillStyle = '#ffffff';
  g.fillText('DEAD', 48, 86);
  const deadW = g.measureText('DEAD').width;
  g.fillStyle = '#7ec850';
  g.fillText('SPAN', 48 + deadW + 4, 86);
  g.font = '800 22px system-ui, Segoe UI, sans-serif';
  g.fillStyle = '#ffd36b';
  g.fillText('OUTPOST', 50, 118);

  let logo = null;
  if (opts.logoUrl) {
    try {
      const img = new Image();
      img.src = opts.logoUrl;
      await img.decode();
      logo = img;
    } catch (e) { logo = null; }
  }
  if (logo) {
    roundRect(g, 820, 36, 96, 96, 18);
    g.save();
    roundRect(g, 820, 36, 96, 96, 18);
    g.clip();
    g.drawImage(logo, 820, 36, 96, 96);
    g.restore();
  } else {
    g.fillStyle = '#1a1410';
    roundRect(g, 820, 36, 96, 96, 18);
    g.fill();
    g.fillStyle = '#7ec850';
    g.beginPath();
    g.arc(868, 68, 10, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fb923c';
    g.beginPath();
    g.arc(868, 104, 14, 0, Math.PI * 2);
    g.fill();
  }

  g.fillStyle = '#ffe08a';
  g.font = daily ? '900 72px system-ui, Segoe UI, sans-serif' : '900 92px system-ui, Segoe UI, sans-serif';
  g.fillText(daily ? `DAILY #${daily}` : `NIGHT ${night}`, 48, daily ? 210 : 230);
  if (daily && opts.dateLabel) {
    g.font = '700 22px system-ui, Segoe UI, sans-serif';
    g.fillStyle = '#ffd36b';
    g.fillText(String(opts.dateLabel), 50, 248);
  }

  const pills = [
    ['SCORE', groupInt(score)],
    ['BEST', groupInt(best)],
  ];
  if (weekly) pills.push(['WEEKLY', weekly.slice(8)]);
  const pillY = daily && opts.dateLabel ? 276 : 268;
  let x = 48;
  for (const [k, v] of pills) {
    g.font = '800 28px system-ui, Segoe UI, sans-serif';
    const vw = g.measureText(v).width;
    const pw = Math.max(150, vw + 36);
    g.fillStyle = 'rgba(8,12,22,.72)';
    roundRect(g, x, pillY, pw, 78, 16);
    g.fill();
    g.strokeStyle = 'rgba(255,211,107,.45)';
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = '#9aa8c3';
    g.font = '800 14px system-ui, Segoe UI, sans-serif';
    g.fillText(k, x + 16, pillY + 26);
    g.fillStyle = '#ffffff';
    g.font = '800 28px system-ui, Segoe UI, sans-serif';
    g.fillText(v, x + 16, pillY + 60);
    x += pw + 16;
  }

  g.fillStyle = '#5c4a3a';
  g.fillRect(0, 430, W, 28);
  for (let sx = 8; sx < W; sx += 46) {
    g.fillStyle = sx % 92 < 46 ? '#8a7058' : '#6e5844';
    roundRect(g, sx, 414, 40, 26, 6);
    g.fill();
  }
  g.fillStyle = '#0c1018';
  g.fillRect(0, 458, W, 82);
  g.fillStyle = '#7ec850';
  g.font = '900 32px system-ui, Segoe UI, sans-serif';
  g.fillText('BEAT ME', 48, 508);
  g.fillStyle = '#c9d4e8';
  g.font = '700 18px system-ui, Segoe UI, sans-serif';
  g.fillText('Deadspan: Outpost', 220, 506);

  const blob = await new Promise(res => canvas.toBlob(b => res(b), 'image/png'));
  return blob;
}
