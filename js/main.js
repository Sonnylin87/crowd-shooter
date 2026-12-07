import { Game } from './game.js?v=16';
import { LEVELS, UPGRADES, upgradeCost, MAX_UPGRADE, BOSS_NAMES, TRACK_HALF, ENDLESS } from './config.js?v=16';
import { load, store } from './save.js?v=16';
import { initAudio, setMuted, sfx, playMusic, stopMusic, setMusicOn } from './audio.js?v=16';

const $ = id => document.getElementById(id);
const save = load();
setMuted(save.muted);
setMusicOn(save.music !== false);

const app = $('app');
let current = 0;
let mode = 'level';   // 'level' 或 'endless'
let lastHudText = '';
let paused = false;

const show = (id, on) => $(id).classList.toggle('hidden', !on);

const game = new Game($('c'), $('labels'), {
  hud(h) {
    const u = `👥 ${h.units}`;
    if ($('hud-units').textContent !== u) $('hud-units').textContent = u;
    $('hud-progress').style.width = (h.progress * 100).toFixed(1) + '%';
    $('hud-progress').classList.toggle('boss', h.boss);
    if (h.endless) {
      const t = `∞ ${h.endless.dist} m・Boss ×${h.endless.bosses}`;
      if (t !== lastHudText) { lastHudText = t; $('hud-level').textContent = t; }
    }
  },
  end(win, res) {
    save.coins += res.coins;
    if (res.endless) {
      const best = save.endlessBest || 0;
      const record = res.dist > best;
      if (record) save.endlessBest = res.dist;
      store(save);
      $('res-title').textContent = record ? '🏆 新紀錄！' : '無盡模式結束';
      $('res-title').style.color = record ? '#ffd23f' : '#ff8a5a';
      $('res-info').textContent = `跑了 ${res.dist} 公尺・打倒 ${res.bosses} 隻 Boss・擊倒 ${res.kills} 個敵人（最高 ${Math.max(best, res.dist)} 公尺）`;
      $('res-coins').textContent = `+${res.coins} 🪙`;
      show('res-next', false);
      show('hud', false);
      show('result', true);
      stopMusic();
      return;
    }
    if (win) save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, current + 2));
    store(save);
    const last = current === LEVELS.length - 1;
    $('res-title').textContent = win ? (last ? '全部通關！' : '勝利！') : '全軍覆沒';
    $('res-title').style.color = win ? '#ffd23f' : '#ff5252';
    $('res-info').textContent = `擊倒 ${res.kills} 個敵人`;
    $('res-coins').textContent = `+${res.coins} 🪙`;
    show('res-next', win && !last);
    show('hud', false);
    show('result', true);
    stopMusic();
  },
});

// ---------------------------------------------------- 版面
function layout() {
  const W = window.innerWidth, H = window.innerHeight;
  const w = Math.min(W, H * 9 / 16);
  const h = Math.min(H, w * 20 / 9);
  app.style.width = w + 'px';
  app.style.height = h + 'px';
  game.resize(w, h);
}
window.addEventListener('resize', layout);
layout();

// ---------------------------------------------------- 操作
let drag = null;
app.addEventListener('pointerdown', e => {
  if (e.target.closest('button') || !game.running || paused) return;
  drag = { x: e.clientX, target: game.targetX };
});
window.addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = (e.clientX - drag.x) / app.clientWidth;
  game.setTarget(drag.target + dx * TRACK_HALF * 2.6);
});
window.addEventListener('pointerup', () => { drag = null; });
window.addEventListener('pointercancel', () => { drag = null; });

const keys = new Set();
window.addEventListener('keydown', e => {
  keys.add(e.key.toLowerCase());
  if (e.key === 'Escape' || e.key === 'p') togglePause();
  if (e.key.toLowerCase() === 'v' && game.running) toggleView();
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));

// ---------------------------------------------------- 畫面
function renderMenu() {
  $('m-coins').textContent = save.coins;

  const lv = $('m-levels');
  lv.innerHTML = '';
  // 100 關用格子排，每 10 關一個區（標題顯示場景名稱），只展開到已解鎖的下一區
  const shownAreas = Math.min(Math.ceil(LEVELS.length / 10), Math.floor((save.unlocked - 1) / 10) + 2);
  for (let a = 0; a < shownAreas; a++) {
    const head = document.createElement('div');
    head.className = 'area';
    head.textContent = `${a * 10 + 1}–${a * 10 + 10}　${LEVELS[a * 10].theme.name}`;
    lv.appendChild(head);
    const grid = document.createElement('div');
    grid.className = 'grid';
    for (let i = a * 10; i < Math.min(LEVELS.length, a * 10 + 10); i++) {
      const L = LEVELS[i];
      const b = document.createElement('button');
      const locked = i >= save.unlocked;
      b.innerHTML = locked ? '🔒' : `${i + 1}${L.bossLevel ? '<small>👑</small>' : ''}`;
      b.title = `${L.name}　Boss：${L.bossName}`;
      if (i === save.unlocked - 1) b.classList.add('next');
      if (L.bossLevel) b.classList.add('king');
      b.disabled = locked;
      b.onclick = () => startLevel(i);
      grid.appendChild(b);
    }
    lv.appendChild(grid);
  }
  $('m-next').textContent = `▶ 繼續：第 ${Math.min(save.unlocked, LEVELS.length)} 關`;
  $('m-endless').innerHTML = `∞ 無盡模式<small>${save.endlessBest ? `最高 ${save.endlessBest} 公尺` : '越跑越難，看你撐多遠'}</small>`;

  const ups = $('m-ups');
  ups.innerHTML = '';
  for (const u of UPGRADES) {
    const lvl = save.up[u.key];
    const max = lvl >= (u.max ?? MAX_UPGRADE);
    const cost = upgradeCost(u, lvl);
    const row = document.createElement('div');
    row.className = 'up';
    row.innerHTML = `<div class="info"><b>${u.name} Lv.${lvl}</b><span>${u.desc(lvl)}${max ? '' : ` → ${u.desc(lvl + 1)}`}</span></div>`;
    const btn = document.createElement('button');
    btn.textContent = max ? 'MAX' : `🪙 ${cost}`;
    btn.disabled = max || save.coins < cost;
    btn.onclick = () => {
      if (save.coins < cost || max) return;
      save.coins -= cost;
      save.up[u.key]++;
      store(save);
      initAudio(); sfx.join();
      renderMenu();
    };
    row.appendChild(btn);
    ups.appendChild(row);
  }

  $('m-mute').textContent = save.muted ? '🔇 音效：關' : '🔊 音效：開';
  $('m-music').textContent = save.music === false ? '🎵 音樂：關' : '🎵 音樂：開';
}

function startLevel(i) {
  initAudio();
  sfx.click();
  mode = 'level';
  current = i;
  paused = false;
  show('menu', false); show('result', false); show('pause', false);
  show('hud', true);
  $('hud-level').textContent = `${LEVELS[i].name}・${LEVELS[i].bossName}`;
  game.startLevel(i, save.up);
  playMusic('level', Math.floor(i / 10));
}

// 無盡模式：從「目前解鎖的關卡往回 8 關」的難度開始
function startEndless() {
  initAudio();
  sfx.click();
  mode = 'endless';
  paused = false;
  show('menu', false); show('result', false); show('pause', false);
  show('hud', true);
  lastHudText = '';
  const startI = Math.max(0, Math.min(save.unlocked, LEVELS.length) - 1 - ENDLESS.startBack);
  $('hud-level').textContent = '∞ 無盡模式';
  game.startEndless(save.up, startI);
  current = startI;
  playMusic('level', game.area);
}

function toMenu() {
  game.running = false;
  game.clear();
  paused = false;
  show('result', false); show('pause', false); show('hud', false);
  renderMenu();
  show('menu', true);
  playMusic('menu');
}

function togglePause() {
  if (!game.running) return;
  paused = !paused;
  show('pause', paused);
  if (paused) stopMusic();
  else playMusic(game.boss && game.boss.hp > 0 ? 'boss' : 'level', game.area);
}

$('m-next').onclick = () => startLevel(Math.min(save.unlocked, LEVELS.length) - 1);
$('m-endless').onclick = startEndless;
$('m-mute').onclick = () => {
  save.muted = !save.muted;
  setMuted(save.muted);
  store(save);
  renderMenu();
};
$('m-music').onclick = () => {
  save.music = save.music === false;
  setMusicOn(save.music);
  store(save);
  initAudio();
  if (save.music) playMusic('menu');
  renderMenu();
};
// 瀏覽器規定要先有點擊才能出聲音：第一次點畫面就開始放主選單音樂
window.addEventListener('pointerdown', () => {
  initAudio();
  if (!game.running && $('result').classList.contains('hidden')) playMusic('menu');
}, { once: true });
$('res-retry').onclick = () => (mode === 'endless' ? startEndless() : startLevel(current));
$('res-next').onclick = () => startLevel(current + 1);
$('res-menu').onclick = () => { sfx.click(); toMenu(); };
$('btn-pause').onclick = togglePause;
// 視角切換：俯視 ⇄ 第一人稱（記在存檔）
function toggleView() {
  save.fpv = !save.fpv;
  store(save);
  game.setFpv(save.fpv);
  $('btn-view').textContent = save.fpv ? '🗺️' : '👁️';
}
game.setFpv(!!save.fpv);
$('btn-view').textContent = save.fpv ? '🗺️' : '👁️';
$('btn-view').onclick = () => { sfx.click(); toggleView(); };
$('pause-resume').onclick = togglePause;
$('pause-quit').onclick = toMenu;
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.running && !paused) togglePause();
});

// ---------------------------------------------------- 主迴圈
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (game.running && !paused) {
    let dir = 0;
    if (keys.has('a') || keys.has('arrowleft')) dir -= 1;
    if (keys.has('d') || keys.has('arrowright')) dir += 1;
    if (dir) game.setTarget(game.targetX + dir * dt * 9);
    game.update(dt);
  }
  game.render();
  requestAnimationFrame(frame);
}

renderMenu();
requestAnimationFrame(frame);

// 方便在 console 測試
window.__game = game;
