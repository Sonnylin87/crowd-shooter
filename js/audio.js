// 全部音效用 Web Audio 即時合成，不需要音檔
let ctx = null;
let master = null;
let noiseBuf = null;
let muted = false;
const VOLUME = 0.35;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : VOLUME;
  master.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : VOLUME;
}

function tone(freq, dur, type = 'square', vol = 0.2, slide = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur, vol = 0.3, freq = 1000) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

const last = {};
function ok(key, ms) {
  const now = performance.now();
  if (last[key] && now - last[key] < ms) return false;
  last[key] = now;
  return true;
}

export const sfx = {
  shoot()  { if (ok('shoot', 70)) tone(880 + Math.random() * 240, 0.035, 'square', 0.035, 0.5); },
  hit()    { if (ok('hit', 45)) tone(320, 0.05, 'triangle', 0.1, 0.5); },
  kill()   { if (ok('kill', 50)) noise(0.08, 0.14, 2200); },
  join()   { if (ok('join', 60)) tone(660, 0.09, 'sine', 0.22, 1.6); },
  lose()   { if (ok('lose', 80)) tone(220, 0.12, 'sawtooth', 0.12, 0.4); },
  gate()   { if (ok('gate', 110)) tone(1300, 0.05, 'sine', 0.05, 1.3); },
  chest()  {
    noise(0.35, 0.4, 1600);
    tone(523, 0.1, 'square', 0.14);
    setTimeout(() => tone(784, 0.22, 'square', 0.14), 90);
  },
  thud()   { noise(0.5, 0.6, 300); tone(90, 0.45, 'sine', 0.5, 0.4); },
  boss()   { tone(110, 0.7, 'sawtooth', 0.2, 0.7); setTimeout(() => tone(98, 0.8, 'sawtooth', 0.2, 0.6), 350); },
  win()    { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.2, 'square', 0.14), i * 110)); },
  fail()   { [392, 330, 262].forEach((f, i) => setTimeout(() => tone(f, 0.28, 'triangle', 0.2), i * 170)); },
  click()  { tone(700, 0.04, 'sine', 0.12); },
};

export function vibrate(ms) {
  if (muted || !navigator.vibrate) return;
  if (!ok('vib', 60)) return;
  try { navigator.vibrate(ms); } catch (e) { /* 不支援就算了 */ }
}
