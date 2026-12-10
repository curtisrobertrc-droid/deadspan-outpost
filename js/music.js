// Layered synth score. No samples. Follows the fight: drone under the menu,
// a pulse and hats as the wall gets busy, a harsher layer on boss waves.
import { masterBus } from './audio.js?v4';

let started = false;
let next = 0;
let step = 0;
let filter = null;
let bus = null;
const mood = { intensity: 0.1, boss: false, dawn: false, finale: false, play: false };
const live = [];

function killDead(t) {
  for (let i = live.length - 1; i >= 0; i--) if (live[i] < t) live.splice(i, 1);
}

function voice(c, t, freq, dur, type, vol, dest) {
  if (live.length > 24) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(Math.max(30, freq), t);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g); g.connect(dest);
  o.start(t); o.stop(t + dur + 0.02);
  live.push(t + dur + 0.05);
}

function hat(c, t, vol, dest) {
  if (live.length > 24) return;
  const dur = 0.05;
  const b = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = c.createBufferSource();
  const g = c.createGain();
  const f = c.createBiquadFilter();
  f.type = 'highpass'; f.frequency.value = 4000;
  s.buffer = b; g.gain.setValueAtTime(vol, t);
  s.connect(f); f.connect(g); g.connect(dest);
  s.start(t);
  live.push(t + dur);
}

export function syncMood(game) {
  if (!game || game.state === 'idle' || game.state === 'end') {
    mood.play = false;
    mood.intensity = game && game.state === 'end' && game.wall > 0 ? 0.35 : 0.12;
    mood.boss = false;
    mood.dawn = !!(game && game.state === 'end' && game.wall > 0);
    mood.finale = false;
    return;
  }
  const zs = game.zs || [];
  let near = 0;
  const wall = game.wallY || 400;
  for (const z of zs) if (!z.dead && z.y > wall - 180) near++;
  const wave = game.info && game.info.waves ? game.wave / game.info.waves : 0;
  let intensity = Math.max(0.18, Math.min(1, zs.length / 16 * 0.55 + near / 6 * 0.45 + wave * 0.25));
  const boss = zs.some(z => z.t === 'boss' && !z.dead) || (game.bossFlash || 0) > 0.2;
  if (boss) intensity = Math.min(1, intensity + 0.28);
  mood.play = game.state === 'play' || game.state === 'perk';
  mood.intensity = mood.intensity * 0.85 + intensity * 0.15;
  mood.boss = boss;
  mood.dawn = false;
  mood.finale = (game.finale || 0) > 0;
}

export function ensureMusic() {
  if (started) return;
  const master = masterBus();
  if (!master) return;
  const c = master.context;
  bus = c.createGain();
  bus.gain.value = 0.9;
  filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 4200;
  bus.connect(filter);
  filter.connect(master);
  started = true;
  const tick = () => {
    if (!started) return;
    try {
      const t = c.currentTime;
      killDead(t);
      const inten = mood.intensity;
      const bpm = (mood.dawn ? 84 : 76) + inten * 48 + (mood.boss ? 10 : 0);
      const beat = 60 / bpm;
      if (filter) {
        const f = mood.finale ? 700 : mood.boss ? 2400 : 1800 + inten * 4200;
        filter.frequency.setTargetAtTime(f, t, 0.08);
      }
      if (bus) bus.gain.setTargetAtTime(mood.finale ? 0.45 : 1, t, 0.05);
      if (next < t) next = t + 0.02;
      let guard = 0;
      while (next < t + 0.25 && guard++ < 8) {
        const minor = mood.dawn ? [220, 277.18, 329.63, 440] : [220, 261.63, 329.63, 392];
        const root = mood.boss ? 51.9 : 55;
        if (step % 8 === 0) voice(c, next, root, beat * 4, 'sine', 0.05 + inten * 0.02, bus);
        if (step % 8 === 0) voice(c, next, root * 1.5, beat * 4, 'triangle', 0.015 + inten * 0.02, bus);
        if (inten > 0.2 && step % 4 === 0) {
          const n = minor[(step / 4) % minor.length | 0];
          voice(c, next, n, beat * 1.6, 'triangle', 0.02 + inten * 0.03, bus);
        }
        if (inten > 0.38 && mood.play && step % 2 === 0) voice(c, next, 48, 0.12, 'sine', 0.06 + inten * 0.04, bus);
        if (inten > 0.5 && mood.play) hat(c, next, 0.025 + inten * 0.03, bus);
        if (mood.boss && step % 8 === 4) voice(c, next, 73, beat * 2, 'sawtooth', 0.018, bus);
        next += beat / 2;
        step++;
      }
    } catch (e) {}
    setTimeout(tick, 80);
  };
  tick();
}

document.addEventListener('pointerdown', () => ensureMusic(), { passive: true });
