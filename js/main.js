import { Game } from './game.js';
import { LEVELS, UPGRADES, upgradeCost, MAX_UPGRADE, BOSS_NAMES, TRACK_HALF } from './config.js';
import { load, store } from './save.js';
import { initAudio, setMuted, sfx } from './audio.js';

const $ = id => document.getElementById(id);
const save = load();
setMuted(save.muted);

const app = $('app');
let current = 0;
let paused = false;

const show = (id, on) => $(id).classList.toggle('hidden', !on);

const game = new Game($('c'), $('labels'), {
  hud(h) {
    const u = `👥 ${h.units}`;
    if ($('hud-units').textContent !== u) $('hud-units').textContent = u;
    $('hud-progress').style.width = (h.progress * 100).toFixed(1) + '%';
    $('hud-progress').classList.toggle('boss', h.boss);
  },
  end(win, res) {
    save.coins += res.coins;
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
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));

// ---------------------------------------------------- 畫面
function renderMenu() {
  $('m-coins').textContent = save.coins;

  const lv = $('m-levels');
  lv.innerHTML = '';
  LEVELS.forEach((L, i) => {
    const b = document.createElement('button');
    const locked = i >= save.unlocked;
    const boss = L.events.find(e => e.type === 'boss');
    b.innerHTML = `<span>${locked ? '🔒 ' : ''}${L.name}</span><small>Boss：${BOSS_NAMES[boss.kind]}</small>`;
    b.disabled = locked;
    b.onclick = () => startLevel(i);
    lv.appendChild(b);
  });

  const ups = $('m-ups');
  ups.innerHTML = '';
  for (const u of UPGRADES) {
    const lvl = save.up[u.key];
    const max = lvl >= MAX_UPGRADE;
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
}

function startLevel(i) {
  initAudio();
  sfx.click();
  current = i;
  paused = false;
  show('menu', false); show('result', false); show('pause', false);
  show('hud', true);
  $('hud-level').textContent = LEVELS[i].name;
  game.startLevel(i, save.up);
}

function toMenu() {
  game.running = false;
  game.clear();
  paused = false;
  show('result', false); show('pause', false); show('hud', false);
  renderMenu();
  show('menu', true);
}

function togglePause() {
  if (!game.running) return;
  paused = !paused;
  show('pause', paused);
}

$('m-mute').onclick = () => {
  save.muted = !save.muted;
  setMuted(save.muted);
  store(save);
  renderMenu();
};
$('res-retry').onclick = () => startLevel(current);
$('res-next').onclick = () => startLevel(current + 1);
$('res-menu').onclick = () => { sfx.click(); toMenu(); };
$('btn-pause').onclick = togglePause;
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
