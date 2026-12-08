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
  src.loop = true;   // 雜訊只有 1 秒，長一點的音效（劇情）要循環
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

  // ---------------- 劇情
  // 說話音：打字時每個字一聲「嘰哩咕嚕」，每個角色音色不同（旁白不出聲）
  voice(who, ch) {
    if (!ctx || muted || who === 'narr' || /[\s，。！？、…「」（）,.!?~：]/.test(ch)) return;
    if (!ok('voice', 55)) return;
    const V = VOICES[who] || VOICES.boss;
    const f = V.notes[Math.floor(Math.random() * V.notes.length)];
    tone(f, V.dur, V.type, V.vol, V.slide);
    if (V.growl) noise(V.dur, V.growl, 500);
  },
  // 章名卡：咻一聲＋低音「咚」
  card()   { sweep(0.5, 300, 3000, 0.25); setTimeout(() => tone(82, 0.6, 'sine', 0.45, 0.6), 180); },
  // 天空變紅：低沉往下滑的不祥聲＋轟隆
  redsky() { tone(220, 1.6, 'sawtooth', 0.12, 0.35); tone(233, 1.6, 'sawtooth', 0.1, 0.33); noise(1.4, 0.3, 220); },
  // 拿到碎片：閃閃發亮的上行琶音
  shard()  {
    [1047, 1319, 1568, 2093].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'sine', 0.16), i * 80));
    setTimeout(() => [2637, 3136].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'triangle', 0.07), i * 60)), 340);
  },
  // 藍天回來了：大三和弦慢慢往上、亮晶晶
  bluesky() {
    [523, 659, 784, 1047, 1319, 1568, 2093].forEach((f, i) => setTimeout(() => tone(f, 0.9, 'sine', 0.13), i * 140));
    sweep(1.6, 400, 6000, 0.12);
  },
  // 大魔王影像出現
  demon()  { tone(73, 1.2, 'sawtooth', 0.22, 0.8); tone(110, 1.0, 'square', 0.08, 0.7); noise(0.9, 0.35, 260); },
};

// 角色音色：notes＝隨機挑的音高（五聲音階，聽起來像在講話）
const VOICES = {
  abu:   { notes: [523, 587, 659, 784, 880], dur: 0.05, type: 'square', vol: 0.05, slide: 1.15 },      // 高、快、碎嘴
  boss:  { notes: [131, 147, 165, 196], dur: 0.08, type: 'sawtooth', vol: 0.07, slide: 0.85 },          // 粗聲巨人
  demon: { notes: [82, 92, 98, 110], dur: 0.1, type: 'sawtooth', vol: 0.09, slide: 0.8, growl: 0.06 },  // 低沉、帶一點沙啞
};

// 濾波雜訊從 f0 掃到 f1（咻～的聲音）
function sweep(dur, f0, f1, vol) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass'; f.Q.value = 2;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.4);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.3);
  src.stop(t + dur + 0.05);
}

export function vibrate(ms) {
  if (muted || !navigator.vibrate) return;
  if (!ok('vib', 60)) return;
  try { navigator.vibrate(ms); } catch (e) { /* 不支援就算了 */ }
}

// ======================================================== 背景音樂
// 也是即時合成：鼓、貝斯、和弦琶音、主旋律。每區（10 關）換調和旋律，Boss 出場換成快速緊張版
const MUSIC_VOL = 0.22;
let musicGain = null;
let musicOn = true;
let track = null;          // 目前在放的曲子設定
let step = 0, nextT = 0, timer = null;

// 小調和弦進行（根音相對主音的半音數, 是否大三和弦）
const PROG = {
  menu:  [[0, 0], [-4, 1], [3, 1], [-2, 1]],                 // i VI III VII
  level: [[0, 0], [-4, 1], [3, 1], [-2, 1], [0, 0], [-4, 1], [-2, 1], [-5, 0]],
  boss:  [[0, 0], [0, 0], [-4, 1], [-2, 1], [0, 0], [1, 1], [-4, 1], [-5, 0]],
};
const KEYS = [57, 55, 59, 52, 54, 56, 53, 58, 50, 51];        // 每區的主音（MIDI）

const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

function mrng(seed) {
  return () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
}

// 用種子產生一段 2 小節（32 格）的主旋律：音高是和弦內音的級數，-1 是休止
function makeMelody(seed, density) {
  const r = mrng(seed);
  const m = [];
  for (let i = 0; i < 32; i++) {
    const strong = i % 4 === 0;
    if (r() < (strong ? 0.85 : density)) m.push(Math.floor(r() * 5));
    else m.push(-1);
  }
  return m;
}

function musicVoice(freq, t, dur, type, vol, attack = 0.005) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(musicGain);
  o.start(t); o.stop(t + dur + 0.03);
}

function drum(kind, t, vol) {
  if (kind === 'kick') {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(g).connect(musicGain);
    o.start(t); o.stop(t + 0.2);
    return;
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = kind === 'hat' ? 'highpass' : 'bandpass';
  f.frequency.value = kind === 'hat' ? 7000 : 1800;
  const g = ctx.createGain();
  const dur = kind === 'hat' ? 0.04 : 0.14;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(musicGain);
  src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
}

// ---------------- 劇情配樂：story 輕快冒險（大調）、tense 大魔王（緊張）、sad 感傷、ending 藍天回來（溫暖大調）
const STORY_MUSIC = {
  story:  { bpm: 104, keyOff: 3, prog: [[0, 1], [7, 1], [9, 0], [5, 1]] },              // I V vi IV
  tense:  { bpm: 80,  keyOff: -12, prog: [[0, 0], [1, 1], [0, 0], [-2, 1]] },           // i bII i bVII，低沉
  sad:    { bpm: 70,  keyOff: 0, prog: [[0, 0], [5, 0], [-4, 1], [-5, 1]] },            // i iv VI V
  ending: { bpm: 92,  keyOff: 3, prog: [[0, 1], [5, 1], [9, 0], [7, 1], [0, 1], [5, 1], [7, 1], [7, 1]] },  // I IV vi V…
};

function storyStep(s, t) {
  const T = track, sp = 60 / T.bpm / 4, K = T.kind;
  const bar = Math.floor(s / 16) % T.prog.length;
  const [rootOff, major] = T.prog[bar];
  const root = T.key + rootOff;
  const chord = [0, major ? 4 : 3, 7, 12, major ? 16 : 15];
  const i = s % 16;
  if (K === 'story') {
    if (i === 0 || i === 8) drum('kick', t, 0.45);
    if (i === 4 || i === 12) drum('snare', t, 0.1);
    if (i % 4 === 2) drum('hat', t, 0.04);
    if (i % 4 === 0) musicVoice(mtof(root - 24), t, sp * 3.5, 'triangle', 0.3);
    if (i % 2 === 0) musicVoice(mtof(root + chord[(i / 2) % 4]), t, sp * 1.8, 'sine', 0.07);
  } else if (K === 'tense') {
    // 心跳般的大鼓、低音持續、每小節一個沉重和弦
    if (i === 0 || i === 3) drum('kick', t, i === 0 ? 0.7 : 0.45);
    if (i === 0) {
      musicVoice(mtof(root - 12), t, sp * 15, 'sawtooth', 0.07, 0.3);
      for (const c of chord.slice(0, 3)) musicVoice(mtof(root + c), t, sp * 14, 'sawtooth', 0.025, 0.4);
    }
    if (i === 8) musicVoice(mtof(root - 12 + 1), t, sp * 2, 'square', 0.04);
  } else if (K === 'sad') {
    // 沒有鼓，慢慢的琶音和長音
    if (i === 0) musicVoice(mtof(root - 12), t, sp * 15, 'triangle', 0.18, 0.2);
    if (i % 3 === 0) musicVoice(mtof(root + chord[(i / 3) % 5]), t, sp * 4, 'sine', 0.07, 0.03);
  } else {
    // ending：輕鼓、明亮的琶音、高音鈴聲
    if (i === 0 || i === 8) drum('kick', t, 0.4);
    if (i === 12) drum('snare', t, 0.08);
    if (i % 2 === 1) drum('hat', t, 0.03);
    if (i % 8 === 0) musicVoice(mtof(root - 24), t, sp * 7, 'triangle', 0.3);
    musicVoice(mtof(root + chord[i % 4]), t, sp * 1.2, 'sine', 0.05);
    if (i === 0 || i === 6) musicVoice(mtof(root + 24 + chord[(bar + i) % 3]), t, sp * 6, 'sine', 0.05);
  }
  // 主旋律：每 2 小節的後半出現（tense 沒有旋律）
  const mel = T.melody[s % 32];
  if (K !== 'tense' && mel >= 0 && Math.floor(s / 16) % 2 === 1) {
    const oct = K === 'ending' ? 24 : 12;
    musicVoice(mtof(root + oct + chord[mel]), t, sp * (K === 'sad' ? 3.5 : 1.8), K === 'story' ? 'triangle' : 'sine', K === 'sad' ? 0.07 : 0.08, 0.01);
  }
}

function playStep(s, t) {
  if (STORY_MUSIC[track.kind]) return storyStep(s, t);
  const T = track, sp = 60 / T.bpm / 4;               // 一格 = 16 分音符
  const bar = Math.floor(s / 16) % T.prog.length;
  const [rootOff, major] = T.prog[bar];
  const root = T.key + rootOff;
  const chord = [0, major ? 4 : 3, 7, 12, major ? 16 : 15];
  const i = s % 16;

  // 鼓
  if (T.kind === 'menu') {
    if (i === 0 || i === 10) drum('kick', t, 0.5);
    if (i === 8) drum('snare', t, 0.12);
    if (i % 4 === 2) drum('hat', t, 0.05);
  } else if (T.kind === 'level') {
    if (i % 4 === 0) drum('kick', t, 0.7);
    if (i === 4 || i === 12) drum('snare', t, 0.25);
    if (i % 2 === 1) drum('hat', t, 0.08);
  } else {
    if (i % 4 === 0 || i === 7 || i === 14) drum('kick', t, 0.8);
    if (i === 4 || i === 12) drum('snare', t, 0.3);
    drum('hat', t, i % 2 ? 0.09 : 0.05);
  }

  // 貝斯
  const bassNote = root - 24;
  if (T.kind === 'menu') {
    if (i === 0 || i === 8) musicVoice(mtof(bassNote), t, sp * 7, 'triangle', 0.35);
  } else if (T.kind === 'level') {
    if (i % 2 === 0) musicVoice(mtof(bassNote + (i % 8 === 6 ? 12 : 0)), t, sp * 1.6, 'triangle', 0.4);
  } else {
    musicVoice(mtof(bassNote + (i % 8 === 7 ? 12 : 0)), t, sp * 0.9, 'sawtooth', 0.16);
  }

  // 和弦琶音
  if (T.kind !== 'boss' || i % 2 === 0) {
    const arpEvery = T.kind === 'menu' ? 2 : 1;
    if (i % arpEvery === 0) {
      const n = root + chord[(i / arpEvery) % 4];
      musicVoice(mtof(n), t, sp * 1.5, T.kind === 'menu' ? 'sine' : 'square', T.kind === 'menu' ? 0.07 : 0.035);
    }
  }
  if (T.kind === 'boss' && (i === 0 || i === 6 || i === 12)) {
    for (const c of chord.slice(0, 3)) musicVoice(mtof(root + c), t, sp * 2, 'sawtooth', 0.05);
  }

  // 主旋律（第 3–4、7–8 小節…每 4 小節的後半出現，避免太吵）
  const mel = T.melody[s % 32];
  if (mel >= 0 && Math.floor(s / 32) % 2 === 1) {
    musicVoice(mtof(root + 12 + chord[mel]), t, sp * 1.8, T.kind === 'menu' ? 'triangle' : 'square', T.kind === 'menu' ? 0.09 : 0.06, 0.01);
  }
}

function scheduler() {
  if (!ctx || !track) return;
  // 切到背景分頁時計時器變慢，回來時不要一口氣補放一大堆音符
  if (nextT < ctx.currentTime - 0.5) nextT = ctx.currentTime + 0.05;
  const sp = 60 / track.bpm / 4;
  while (nextT < ctx.currentTime + 0.12) {
    playStep(step, nextT);
    step++;
    nextT += sp;
  }
}

// kind: 'menu' | 'level' | 'boss'，劇情用 'story' | 'tense' | 'sad' | 'ending'；area: 第幾區（0–9），用來換調和旋律
export function playMusic(kind, area = 0) {
  if (!ctx) return;
  if (!musicGain) {
    musicGain = ctx.createGain();
    musicGain.connect(ctx.destination);
  }
  musicGain.gain.value = musicOn ? MUSIC_VOL : 0;
  if (track && track.kind === kind && track.area === area) return;
  const SM = STORY_MUSIC[kind];
  if (SM) {
    // 劇情配樂（每章換調和旋律）
    track = {
      kind, area, key: KEYS[area % KEYS.length] + SM.keyOff, prog: SM.prog, bpm: SM.bpm,
      melody: makeMelody(area * 31 + { story: 19, tense: 23, sad: 29, ending: 37 }[kind], kind === 'sad' ? 0.15 : 0.3),
    };
  } else {
    const key = KEYS[area % KEYS.length] + (kind === 'boss' ? -2 : 0);
    track = {
      kind, area, key, prog: PROG[kind],
      bpm: { menu: 96, level: 128, boss: 152 }[kind],
      melody: makeMelody(area * 31 + { menu: 1, level: 7, boss: 13 }[kind], kind === 'boss' ? 0.55 : 0.4),
    };
  }
  step = 0;
  nextT = ctx.currentTime + 0.06;
  if (!timer) timer = setInterval(scheduler, 25);
}

export function stopMusic() {
  track = null;
  if (timer) { clearInterval(timer); timer = null; }
}

export function setMusicOn(on) {
  musicOn = on;
  if (musicGain) musicGain.gain.value = on ? MUSIC_VOL : 0;
}
