// 劇情播放器：章名卡 → 對話框（頭像、名字、打字機效果）；點一下顯示整句／下一句，右上「跳過」
import { CHAPTERS, ENDING, SPEAKERS } from './story.js?v=22';
import { playMusic } from './audio.js?v=22';

const $ = id => document.getElementById(id);

// 拿回 s 片碎片時天空的粉紅程度（0 片最紅、10 片恢復原色）
export const redFor = s => 0.5 * (10 - Math.max(0, Math.min(10, s))) / 10;

const TYPE_MS = 38;   // 打字機每個字的間隔

// segs：[{ kind: 'intro' | 'outro' | 'ending', area }]，依序播完（或按跳過）後呼叫 done
export function playStory(game, segs, done, sfx) {
  const root = $('story'), card = $('story-card'), box = $('story-box');
  let si = -1, lines = [], li = -1, ctx = null, seg = null;
  let typing = null, full = '', shown = 0, onTap = null, finished = false;

  root.classList.remove('hidden');

  const finish = () => {
    if (finished) return;
    finished = true;
    clearInterval(typing);
    root.classList.add('hidden');
    root.onpointerdown = null;
    window.removeEventListener('keydown', onKey);
    done();
  };

  const showCard = (title, name, next) => {
    box.classList.add('hidden');
    $('sc-title').textContent = title;
    $('sc-name').textContent = name;
    card.classList.remove('hidden', 'out');
    void card.offsetWidth;
    card.classList.add('in');
    if (sfx) (title === '感謝遊玩！' ? sfx.win() : sfx.card());
    const t = setTimeout(go, 1800);
    function go() { clearTimeout(t); card.classList.add('hidden'); card.classList.remove('in'); onTap = null; next(); }
    onTap = go;
  };

  const nextSeg = () => {
    si++;
    if (si >= segs.length) return finish();
    seg = segs[si];
    const a = seg.area;
    const ch = seg.kind === 'ending' ? null : CHAPTERS[a];
    lines = seg.kind === 'ending' ? ENDING.lines : ch[seg.kind];
    if (!lines.length) return nextSeg();
    li = -1;
    // 天空起始色調：該章開打前有幾片碎片；第一章開場從原色開始（台詞裡才轉紅）
    const shards = seg.kind === 'ending' ? 9 : a;
    const tint = lines.some(l => l.fx === 'redsky') ? 0 : redFor(shards);
    const holo = seg.kind !== 'ending' && a < 9 && lines.some(l => l.who === 'demon');
    ctx = game.storyScene(seg.kind === 'ending' ? 9 : a, { tint, holo, ending: seg.kind === 'ending' });
    // 配樂：結局先感傷（藍天回來那句換溫暖曲）、第九章感傷、大魔王在場時緊張，其他輕快冒險
    const mood = seg.kind === 'ending' || a === 8 ? 'sad'
      : (holo || (a === 9 && lines.some(l => l.who === 'demon'))) ? 'tense' : 'story';
    playMusic(mood, a);
    if (seg.kind === 'intro') showCard(`${ch.title}　${game.theme.name}`, ch.name, nextLine);
    else if (seg.kind === 'ending') showCard(ENDING.title, ENDING.name, nextLine);
    else nextLine();
  };

  const nextLine = () => {
    li++;
    if (li >= lines.length) {
      if (seg.kind === 'ending') return showCard('感謝遊玩！', '試試主選單的 ∞ 無盡模式', nextSeg);
      return nextSeg();
    }
    const L = lines[li];
    box.classList.remove('hidden');
    box.classList.toggle('narr', L.who === 'narr');
    const name = L.who === 'boss' ? ctx.kingName : SPEAKERS[L.who].name;
    $('sb-name').textContent = name;
    const face = L.who === 'narr' ? null : ctx.faces[L.who];
    $('sb-face').classList.toggle('hidden', !face);
    if (face) $('sb-face').src = face;
    game.storyShot(L.who);
    // 大魔王每一段第一次開口時，來一聲登場音
    if (L.who === 'demon' && !lines.slice(0, li).some(x => x.who === 'demon') && sfx) sfx.demon();
    if (L.fx === 'redsky') { game.setSkyRed(redFor(0)); if (sfx) sfx.redsky(); }
    if (L.fx === 'shard') {
      game.setSkyRed(redFor(seg.area + 1));
      game.floatScreen(`💎 藍天碎片 ${seg.area + 1}/10`, 'gold');
      if (sfx) sfx.shard();
    }
    if (L.fx === 'bluesky') { game.setSkyRed(0); game.skyBlue = 1; if (sfx) sfx.bluesky(); playMusic('ending', 9); }
    // 打字機
    full = L.text; shown = 0;
    const el = $('sb-text');
    el.textContent = '';
    $('sb-next').classList.add('hidden');
    clearInterval(typing);
    typing = setInterval(() => {
      shown++;
      el.textContent = full.slice(0, shown);
      if (sfx) sfx.voice(L.who, full[shown - 1]);
      if (shown >= full.length) endType();
    }, TYPE_MS);
    onTap = () => {
      if (shown < full.length) { shown = full.length; el.textContent = full; endType(); }
      else { if (sfx) sfx.click(); nextLine(); }
    };
  };
  const endType = () => { clearInterval(typing); $('sb-next').classList.remove('hidden'); };

  root.onpointerdown = e => {
    if (e.target.closest('#story-skip')) return;
    if (onTap) onTap();
  };
  const onKey = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (onTap) onTap(); } };
  window.addEventListener('keydown', onKey);
  $('story-skip').onclick = e => { e.stopPropagation(); finish(); };

  nextSeg();
}
