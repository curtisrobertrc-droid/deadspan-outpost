// Painted route for Nights. Drawn into the game canvas through game.view,
// in the same frame as the battlefield, so the road sits in the portrait plate.
import { BG } from './assets.js?v7';
import { NIGHT_COUNT, BOSSES, nodePos, routeHeight, starTotal } from './nights.js?v2';

function starPath(c, x, y, r) {
  c.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + i * (Math.PI * 2 / 5);
    const b = a + Math.PI / 5;
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    const qx = x + Math.cos(b) * r * 0.4, qy = y + Math.sin(b) * r * 0.4;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    c.lineTo(qx, qy);
  }
  c.closePath();
}

function rr(c, x, y, w, h, r) {
  c.beginPath();
  if (c.roundRect) c.roundRect(x, y, w, h, r);
  else c.rect(x, y, w, h);
}

export function createNightMap(game) {
  let cam = 0;
  let camTarget = 0;
  let ease = false;
  let selected = 1;
  let drag = null;
  let progress = null;
  const listeners = [];

  function on(el, type, fn, opts) {
    el.addEventListener(type, fn, opts);
    listeners.push([el, type, fn, opts]);
  }

  function pt(e) {
    const r = game.cv.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) / Math.max(1, r.width) * 400,
      y: (e.clientY - r.top) / Math.max(1, r.height) * game.H,
    };
  }

  function clamp(v) {
    const max = Math.max(0, routeHeight() - game.H * 0.55);
    if (v < -20) return -20;
    if (v > max) return max;
    return v;
  }

  function hit(x, y) {
    if (y < 78 || y > game.H - 168) return 0;
    const wy = y + cam;
    let best = 0, bd = 28 * 28;
    for (let i = 1; i <= NIGHT_COUNT; i++) {
      const p = nodePos(i);
      const dx = p.x - x, dy = p.y - wy;
      const rad = BOSSES[i] ? 36 : 26;
      const d = dx * dx + dy * dy;
      if (d <= rad * rad && d < bd) { bd = d; best = i; }
    }
    return best;
  }

  function down(e) {
    if (game.view !== api) return;
    const p = pt(e);
    drag = { x: p.x, y: p.y, cam, moved: false, id: e.pointerId };
    ease = false;
    try { game.cv.setPointerCapture(e.pointerId); } catch (err) {}
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.id || game.view !== api) return;
    const p = pt(e);
    const dy = p.y - drag.y;
    if (Math.abs(dy) > 8 || Math.abs(p.x - drag.x) > 8) drag.moved = true;
    if (drag.moved) cam = clamp(drag.cam - dy);
  }
  function up(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const p = pt(e);
    const tap = !drag.moved;
    drag = null;
    if (tap && game.view === api) {
      const n = hit(p.x, p.y);
      if (n) api.focus(n, true);
    }
  }
  function wheel(e) {
    if (game.view !== api) return;
    e.preventDefault();
    ease = false;
    cam = clamp(cam + e.deltaY * 0.55);
  }

  on(game.cv, 'pointerdown', down);
  on(game.cv, 'pointermove', move);
  on(game.cv, 'pointerup', up);
  on(game.cv, 'pointercancel', up);
  on(game.cv, 'wheel', wheel, { passive: false });

  function drawRoad(c) {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    for (let i = 1; i <= NIGHT_COUNT; i++) {
      const p = nodePos(i);
      const y = p.y - cam;
      if (i === 1) c.moveTo(p.x, y);
      else c.lineTo(p.x, y);
    }
    c.strokeStyle = '#1a120c'; c.lineWidth = 34; c.stroke();
    c.strokeStyle = '#6d4c30'; c.lineWidth = 22; c.stroke();
    c.strokeStyle = 'rgba(232,196,130,0.45)'; c.lineWidth = 3; c.stroke();
    c.setLineDash([2, 14]);
    c.strokeStyle = 'rgba(255,236,200,0.28)'; c.lineWidth = 2; c.stroke();
    c.setLineDash([]);
  }

  function drawSign(c, text, y) {
    c.save();
    c.translate(200, y - cam);
    c.fillStyle = '#3a2a18';
    rr(c, -78, -16, 156, 32, 8); c.fill();
    c.strokeStyle = '#e7c98a'; c.lineWidth = 2; c.stroke();
    c.font = '700 12px Russo One, system-ui, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#ffe7b8';
    c.fillText(text, 0, 1);
    c.restore();
  }

  function drawNode(c, i, now) {
    const prog = progress;
    const frontier = prog ? prog.frontier : 1;
    const stars = prog ? (prog.stars[i] | 0) : 0;
    const p = nodePos(i);
    const x = p.x, y = p.y - cam;
    if (y < 40 || y > game.H - 200) return;
    const boss = BOSSES[i];
    const locked = i > frontier;
    const current = i === frontier && frontier <= NIGHT_COUNT;
    const sel = i === selected;
    const pulse = current ? 1 + Math.sin(now / 280) * 0.06 : 1;
    const rad = (boss ? 28 : 20) * (sel ? 1.06 : 1) * pulse;

    if (current || sel) {
      c.globalAlpha = current ? 0.45 + Math.sin(now / 280) * 0.2 : 0.35;
      c.strokeStyle = current ? '#b6f27a' : '#ffd36b';
      c.lineWidth = 3;
      c.beginPath(); c.arc(x, y, rad + 8, 0, 7); c.stroke();
      c.globalAlpha = 1;
    }

    const g = c.createRadialGradient(x - 4, y - 6, 2, x, y, rad);
    if (locked) { g.addColorStop(0, '#4a5874'); g.addColorStop(1, '#242c3e'); }
    else if (boss && stars === 0) { g.addColorStop(0, '#ffd27a'); g.addColorStop(1, '#a85a18'); }
    else if (stars) { g.addColorStop(0, '#ffe7a0'); g.addColorStop(1, '#c4842a'); }
    else { g.addColorStop(0, '#d7efb0'); g.addColorStop(1, '#3f7a28'); }
    c.fillStyle = g;
    c.beginPath(); c.arc(x, y, rad, 0, 7); c.fill();
    c.strokeStyle = '#140e0a'; c.lineWidth = 3; c.stroke();

    if (boss) {
      c.strokeStyle = locked ? '#8a93a8' : '#ffe08a';
      c.lineWidth = 2;
      c.beginPath(); c.arc(x, y, rad + 4, 0, 7); c.stroke();
    }

    c.font = '700 ' + (boss ? 16 : 14) + 'px Russo One, system-ui, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = locked ? '#c5cedd' : '#1a1208';
    c.fillText(String(i), x, y + 1);

    if (locked) {
      c.strokeStyle = '#1a1208'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x - 8, y + rad * 0.15); c.lineTo(x + 8, y + rad * 0.15); c.stroke();
    }

    const mask = prog ? (prog.masks[i] | 0) : 0;
    for (let s = 0; s < 3; s++) {
      const on = !!(mask & (1 << s)) || (!mask && s < stars);
      starPath(c, x - 16 + s * 16, y + rad + 12, 6);
      c.fillStyle = on ? '#ffd36b' : 'rgba(20,16,12,0.55)';
      c.fill();
      c.strokeStyle = on ? '#6a4a10' : 'rgba(0,0,0,0.35)';
      c.lineWidth = 1; c.stroke();
    }

    if (boss) {
      c.font = '700 11px Russo One, system-ui, sans-serif';
      c.fillStyle = locked ? 'rgba(220,226,238,0.7)' : '#ffe7b8';
      c.fillText(boss.short, x, y + rad + 28);
    }
  }

  function frame() {
    const c = game.ctx;
    if (!c) return;
    const now = performance.now();
    if (ease) {
      cam += (camTarget - cam) * 0.16;
      if (Math.abs(camTarget - cam) < 0.6) { cam = camTarget; ease = false; }
    }
    cam = clamp(cam);
    game.zoom = 1; game.shx = 0; game.shy = 0; game.zoomX = 200; game.zoomY = game.H * 0.4;
    game.base();
    const H = game.H;
    const sky = c.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#121826');
    sky.addColorStop(0.42, '#2a3548');
    sky.addColorStop(0.78, '#3d342c');
    sky.addColorStop(1, '#241810');
    c.fillStyle = sky;
    c.fillRect(0, 0, 400, H);

    if (BG) {
      c.save();
      c.globalAlpha = 0.22;
      const bh = 400 * (BG.height / BG.width);
      c.drawImage(BG, 0, -((cam * 0.12) % bh), 400, bh);
      c.drawImage(BG, 0, -((cam * 0.12) % bh) + bh, 400, bh);
      c.restore();
    }

    // Moon, fixed in the sky.
    c.save();
    c.fillStyle = 'rgba(255,236,196,0.1)';
    c.beginPath(); c.arc(318, 86, 36, 0, 7); c.fill();
    c.fillStyle = '#f3e6c4';
    c.beginPath(); c.arc(318, 86, 16, 0, 7); c.fill();
    c.fillStyle = 'rgba(180,160,120,0.35)';
    c.beginPath(); c.arc(312, 82, 4, 0, 7); c.fill();
    c.restore();

    drawRoad(c);
    drawSign(c, 'THE FENCE', nodePos(1).y - 62);
    drawSign(c, 'THE YARD', (nodePos(10).y + nodePos(11).y) / 2);
    drawSign(c, 'THE GATE', (nodePos(20).y + nodePos(21).y) / 2);

    for (let i = 1; i <= NIGHT_COUNT; i++) drawNode(c, i, now);

    // Soft bands so nodes tuck under the header and the dock.
    const top = c.createLinearGradient(0, 0, 0, 86);
    top.addColorStop(0, 'rgba(10,12,18,0.92)');
    top.addColorStop(1, 'rgba(10,12,18,0)');
    c.fillStyle = top; c.fillRect(0, 0, 400, 86);
    const bot = c.createLinearGradient(0, H - 188, 0, H);
    bot.addColorStop(0, 'rgba(10,12,18,0)');
    bot.addColorStop(0.35, 'rgba(10,12,18,0.55)');
    bot.addColorStop(1, 'rgba(10,12,18,0.94)');
    c.fillStyle = bot; c.fillRect(0, H - 188, 400, 188);

    const vig = c.createRadialGradient(200, H * 0.4, H * 0.2, 200, H * 0.45, H * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.38)');
    c.fillStyle = vig; c.fillRect(0, 0, 400, H);
  }

  const api = {
    frame,
    focus(n, fromTap) {
      n = Math.max(1, Math.min(NIGHT_COUNT, n | 0));
      selected = n;
      const p = nodePos(n);
      camTarget = clamp(p.y - game.H * 0.40);
      ease = true;
      if (fromTap !== false && api.onSelect) api.onSelect(n);
    },
    selected() { return selected; },
    setProgress(p) { progress = p; },
    starLine() { return progress ? starTotal(progress) : 0; },
    destroy() {
      for (const [el, type, fn, opts] of listeners) el.removeEventListener(type, fn, opts);
      listeners.length = 0;
    },
    onSelect: null,
  };
  return api;
}
