// 所有數值都集中在這裡，調難度只要改這個檔

export const TRACK_HALF = 3.4;        // 跑道半寬（x 方向）
export const SPAWN_Z = -90;           // 物件從多遠的地方出現
export const BULLET_SPEED = 32;
export const BULLET_RANGE = -12;      // 子彈射程：飛到這裡就消失（敵人要走很近才打得到，畫面才會塞滿）
export const BOSS_RANGE = -28;        // Boss 出場後的射程
export const ENCIRCLE_Z = -22;        // 敵人走到這裡才開始往軍團包抄，之前保持鋪滿整條路
export const GRUNT_HP_MULT = 0.5;     // 射程縮短後敵人會衝到很近，小兵血量打折補回來（用 tools/sim.js 調）
export const CHEST_HP_MULT = 0.5;     // 射程短了，寶箱血量也減半，不然來不及打開
export const BULLET_CAP = 2400;       // 全場子彈上限，超過就把傷害併到現有子彈
// 人海倍率：敵我人數都 ×CROWD，每人傷害與小兵血量 ÷CROWD，所以難度跟原本一樣、畫面更滿
export const CROWD = 6;
// 敵人另外再多：小兵數 ×ENEMY_CROWD、血量 ÷ENEMY_CROWD；小兵撞到我方要累積 ENEMY_CROWD/CROWD 下才倒一個人
export const ENEMY_CROWD = 24;
export const WOUND_PER_UNIT = ENEMY_CROWD / CROWD;
export const SQUAD_CAP = 50 * CROWD;  // 軍團人數上限，超過換算成 ATK
export const OVERFLOW_ATK = 0.01 / CROWD;   // 超過上限時每多 1 人加的 ATK
export const BASE_FIRE_INTERVAL = 0.4;
export const SLOT_SPACING = 0.33 / Math.sqrt(CROWD);   // 費馬螺旋陣型的間距（人多就排密一點）
export const PERSON_SCALE = 0.6;      // 小人的繪製大小（人多所以縮小）
export const ENEMY_DRAW = 1.5;        // 敵人畫大一點（只改外觀、不改碰撞，第一人稱才看得清楚）
export const BIG_COUNT = 3;           // 每輪大個子數量（左中右）
export const BIG_HP_EACH = 0.5;       // 每隻大個子的血量倍率（3 隻 × 0.5 = 總血量 1.5 倍）
// 一輪的大個子：左中右錯開一點時間出發
function pushBigs(ev, t, side, hp) {
  const xs = BIG_COUNT === 1 ? [side * 1.2] : Array.from({ length: BIG_COUNT }, (_, j) => (j / (BIG_COUNT - 1) * 2 - 1) * 2.2 * side);
  xs.forEach((x, j) => ev.push({ t: t + j * 0.6, type: 'big', x, hp: hp * (BIG_COUNT === 1 ? 1 : BIG_HP_EACH) }));
}

// 加人門：軍團走過哪一邊，就依那扇門改變人數
export const GATE_OPS = {
  x2:    { label: 'X2',  good: true,  apply: n => n * 2 },
  x3:    { label: 'X3',  good: true,  apply: n => n * 3 },
  add5:  { label: `+${5 * CROWD}`,  good: true,  apply: n => n + 5 * CROWD },
  add10: { label: `+${10 * CROWD}`, good: true,  apply: n => n + 10 * CROWD },
  sub5:  { label: `-${5 * CROWD}`,  good: false, apply: n => n - 5 * CROWD },
  div2:  { label: '÷2',  good: false, apply: n => Math.ceil(n / 2) },
};

export const BUFFS = {
  atk:    { label: 'ATK+50%', icon: '🔫' },
  rate:   { label: '射速+30%', icon: '⚡' },
  pierce: { label: '穿透+1',  icon: '🎯' },
  spread: { label: '散射+1',  icon: '✨' },
};

export const ENEMY = {
  grunt: { r: 0.3,  walk: 2.2, lives: 1, scale: 1 },
  big:   { r: 0.55, walk: 1.4, lives: 3 * CROWD, scale: 1.8 },   // 碰撞時算 3×CROWD 換 1
};

// Boss 種類：charge 靠近時加速衝撞；jump 每隔幾秒跳起砸地（有預警圈）；summon 每隔幾秒召喚小兵
export const BOSS_KINDS = {
  charge: { name: '衝撞巨人', charge: true },
  jump:   { name: '跳躍巨人', jump: 4.5 },
  summon: { name: '召喚巨人', summon: 4.5, summonN: 10 },
  rage:   { name: '狂暴巨人', charge: true, jump: 2.6, speed: 4.2 },
  both:   { name: '巨人王',   charge: true, jump: 3.5, summon: 7, summonN: 8 },
};
export const BOSS_NAMES = Object.fromEntries(Object.entries(BOSS_KINDS).map(([k, v]) => [k, v.name]));

// 升級：100 關需要長期成長，費用每級 ×1.12；起始人數升到 47 級就是 50 人（上限）
export const UPGRADES = [
  { key: 'count', name: '起始人數', base: 20, max: 47, desc: l => `開場 ${(3 + l) * CROWD} 人` },
  { key: 'atk',   name: '攻擊力',   base: 30, max: 100, desc: l => `攻擊 +${l * 10}%` },
  { key: 'rate',  name: '射速',     base: 30, max: 100, desc: l => `射速 +${l * 8}%` },
];
export const MAX_UPGRADE = 100;
export const upgradeCost = (u, lvl) => Math.round(u.base * Math.pow(1.12, lvl));

// 過關金幣：(基本 + 每關加成) × (勝利 1 / 失敗 0.3×進度) + 擊殺數 × 0.5
export const REWARD = { base: 50, perLevel: 30, failRatio: 0.3, perKill: 0.5 / ENEMY_CROWD };

// ---------- 關卡 ----------
// 每一「輪」(cycle 秒) 會出：兩組加人門、兩波小兵、(偶數輪) 一個寶箱、(bigFrom 之後) 一隻大個子
function makeLevel(o) {
  const ev = [];
  for (let c = 0; c < o.cycles; c++) {
    const t = c * o.cycle;
    const side = c % 2 ? 1 : -1;
    const n = (o.wave + o.grow * c) * ENEMY_CROWD;
    // 每輪兩組加人門
    for (const [k, dt] of [[0, 0], [1, o.cycle / 2]]) {
      const [left, right] = o.gates[(c * 2 + k) % o.gates.length];
      ev.push({ t: t + dt, type: 'gate', left, right });
    }
    // 敵人比門晚 4 秒出發，讓玩家先吃到門
    ev.push({ t: t + 4, type: 'grunts', n, x: side * 1.5 });
    ev.push({ t: t + 4 + o.cycle * 0.55, type: 'grunts', n, x: -side });
    const chest = c % 2 === 0 && o.chests[c / 2];
    if (chest) ev.push({ t: t + 6, type: 'chest', x: -side * 1.8, ...chest, hp: chest.hp * CHEST_HP_MULT });
    if (c >= o.bigFrom) pushBigs(ev, t + 4 + o.cycle * 0.8, side, o.bigHp + c * o.bigGrow);
  }
  const bossT = o.cycles * o.cycle + 4;
  ev.push({ t: bossT, type: 'boss', ...o.boss });
  // 打 Boss 期間持續有門和少量小兵
  for (let k = 0; k < 10; k++) {
    const t = bossT + 1 + k * 7;
    ev.push({ t, type: 'gate', left: k % 2 ? 'add10' : 'sub5', right: k % 2 ? 'div2' : 'add5' });
    ev.push({ t: t + 3, type: 'grunts', n: o.bossAdds * ENEMY_CROWD, x: k % 2 ? 1 : -1 });
  }
  ev.sort((a, b) => a.t - b.t);
  return { name: o.name, scroll: o.scroll, gruntHp: o.gruntHp * GRUNT_HP_MULT / ENEMY_CROWD, bossT, events: ev };
}

// 每 10 關換一個場景配色
// bg = 天空（也是霧的顏色）、ground = 跑道兩旁的地面、deco = 兩旁裝飾物（tree 樹 / building 大樓 / rock 石頭 / crystal 水晶）
export const THEMES = [
// deco：兩旁的裝飾（Blender 做的 assets/scenery.glb，每區一種）；decoCol：每個裝飾乘上的微調色
// （模型本身有真的顏色，所以多半是接近白色的淡色；city/neon 的白色牆面、燈條會被染成該色）
  { name: '夜城',   bg: 0x8fb4e8, ground: 0x6f8a5a, deco: 'city',   decoCol: [0xffffff, 0xdfe8ff, 0xfff0dc, 0xe8e4f0], boss: 0xc62828 },
  { name: '沙漠',   bg: 0xf3d9a4, ground: 0xe2b86b, deco: 'cactus', decoCol: [0xffffff, 0xeaffd8, 0xfff2dc], boss: 0xb5651d },
  { name: '森林',   bg: 0xa8dcb0, ground: 0x5fae4e, deco: 'tree',   decoCol: [0xffffff, 0xe2ffd4, 0xfff6cc], boss: 0x6a1b9a },
  { name: '雪原',   bg: 0xd8ecfa, ground: 0xf2f7fb, deco: 'pine',   decoCol: [0xffffff, 0xe6f4ff, 0xeefff2], boss: 0x1565c0 },
  { name: '火山',   bg: 0xf0a070, ground: 0x8a5a4a, deco: 'lava',   decoCol: [0xffffff, 0xffe6d6, 0xf2e2e2], boss: 0xff6f00 },
  { name: '深海',   bg: 0x5ec3d8, ground: 0xe8d49a, deco: 'coral',  decoCol: [0xffffff, 0xffe0f0, 0xdcfff4], boss: 0x00897b },
  { name: '霓虹',   bg: 0xc9a0f0, ground: 0x7a6aa8, deco: 'neon',   decoCol: [0xff6ad5, 0x6ae0ff, 0xffe66a], boss: 0xd81b60 },
  { name: '天空',   bg: 0xb8e2ff, ground: 0xffffff, deco: 'cloud',  decoCol: [0xffffff, 0xfff6d8, 0xffe8f4], boss: 0xf9a825 },
  { name: '廢墟',   bg: 0xcdbfa8, ground: 0x9a9a7a, deco: 'ruin',   decoCol: [0xffffff, 0xf2eee2, 0xe6eedc], boss: 0x5d4037 },
  { name: '魔王城', bg: 0xd88aa8, ground: 0x7a4a6a, deco: 'spire',  decoCol: [0xffffff, 0xffe0f0, 0xeee0ff], boss: 0x880e4f },
];

export const LEVEL_COUNT = 100;

// 預估玩家打到第 i 關時大約有幾級升級（用過關金幣推算，三種升級平均分配）
export function expectedUpgrade(i) {
  let coins = 0;
  for (let k = 0; k < i; k++) coins += REWARD.base + REWARD.perLevel * k + 100; // 100 ≈ 擊殺獎勵
  let n = 0, spent = 0;
  while (n < 100 && spent + 3 * 27 * Math.pow(1.12, n) <= coins) { spent += 3 * 27 * Math.pow(1.12, n); n++; }
  return n;
}
// 玩家火力倍率（攻擊 × 射速）
const power = n => (1 + 0.1 * n) * (1 + 0.08 * n);

function rng(seed) {
  return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const GOOD = ['add5', 'add10', 'x2', 'x3'];
const BAD = ['sub5', 'div2'];
const BOSS_CYCLE = ['charge', 'jump', 'summon', 'rage'];

// 第 1–3 關沿用原本手調過的版本，第 4 關以後用公式產生
const HANDMADE = [
  {
    scroll: 7, gruntHp: 2,
    cycles: 5, cycle: 9, wave: 8, grow: 4,
    bigFrom: 2, bigHp: 14, bigGrow: 3,
    gates: [['add5', 'sub5'], ['div2', 'add5'], ['add10', 'x2'], ['x2', 'sub5'], ['add5', 'x2'], ['div2', 'add10'], ['x3', 'add10'], ['sub5', 'x2'], ['add10', 'div2'], ['x2', 'x3']],
    chests: [{ hp: 16, buff: 'atk' }, { hp: 35, buff: 'rate' }, { hp: 60, buff: 'spread' }],
    boss: { kind: 'charge', hp: 2200, scale: 1 },
    bossAdds: 14,
  },
  {
    scroll: 7.5, gruntHp: 3,
    cycles: 6, cycle: 9, wave: 14, grow: 5,
    bigFrom: 1, bigHp: 20, bigGrow: 5,
    gates: [['sub5', 'add5'], ['add5', 'div2'], ['x2', 'add10'], ['sub5', 'x2'], ['div2', 'add10'], ['x2', 'sub5'], ['add10', 'x3'], ['div2', 'x2'], ['sub5', 'add10'], ['x3', 'div2'], ['add10', 'x2'], ['div2', 'sub5']],
    chests: [{ hp: 30, buff: 'atk' }, { hp: 60, buff: 'pierce' }, { hp: 100, buff: 'atk' }],
    boss: { kind: 'jump', hp: 5500, scale: 1.2 },
    bossAdds: 18,
  },
  {
    scroll: 8, gruntHp: 4,
    cycles: 6, cycle: 9, wave: 16, grow: 6,
    bigFrom: 1, bigHp: 30, bigGrow: 6,
    gates: [['add5', 'div2'], ['sub5', 'add5'], ['add10', 'sub5'], ['div2', 'x2'], ['x2', 'sub5'], ['div2', 'add10'], ['sub5', 'x3'], ['x2', 'div2'], ['add10', 'sub5'], ['div2', 'x2'], ['x3', 'sub5'], ['sub5', 'div2']],
    chests: [{ hp: 45, buff: 'rate' }, { hp: 90, buff: 'spread' }, { hp: 150, buff: 'atk' }],
    boss: { kind: 'both', hp: 11000, scale: 1.4 },
    bossAdds: 22,
  },
];

export const DIFF = { midBump: 0.35, hpBase: 2.2, hpPerLevel: 0.002, bossBase: 3000, bossPerLevel: 0.003 };

function genLevel(i) {
  const r = rng(i * 7919 + 13);
  const pick = a => a[Math.floor(r() * a.length)];
  // 火力倍率按「預估升級數的 85%」算，另外每關再多一點點，讓後面越來越吃操作
  // 中段（約 12–50 關）預估升級數成長很快、會變太簡單，額外加一段難度，到 90 關淡出
  const mid = 1 + DIFF.midBump * Math.min(1, i / 12) * Math.min(1, Math.max(0, (90 - i) / 40));
  const P = power(expectedUpgrade(i) * 0.85) * (1 + DIFF.hpPerLevel * i) * mid;
  const cycles = 6 + Math.min(2, Math.floor(i / 30));
  const badChance = Math.min(0.75, 0.45 + i * 0.004);   // 後期壞門變多
  const gates = [];
  for (let k = 0; k < cycles * 2; k++) {
    let a = pick(GOOD), b = r() < badChance ? pick(BAD) : pick(GOOD);
    if (i >= 40 && r() < 0.12) a = pick(BAD);           // 偶爾兩邊都是壞門，挑傷害小的
    gates.push(r() < 0.5 ? [a, b] : [b, a]);
  }
  const bossLevel = i % 10 === 9;
  const kind = bossLevel ? 'both' : BOSS_CYCLE[i % 4];
  const kindHp = { charge: 0.95, jump: 0.95, summon: 1.8, rage: 0.75, both: 0.85 }[kind];
  return {
    scroll: Math.min(9.5, 8 + i * 0.02), gruntHp: Math.round(DIFF.hpBase * P),
    cycles, cycle: 9,
    wave: Math.min(28, 16 + Math.floor(i / 8)), grow: Math.min(9, 6 + Math.floor(i / 30)),
    bigFrom: i >= 20 ? 0 : 1, bigHp: Math.round(8 * P), bigGrow: Math.round(1.6 * P),
    gates,
    chests: [
      { hp: Math.round(12 * P), buff: pick(['atk', 'rate']) },
      { hp: Math.round(24 * P), buff: pick(['pierce', 'spread', 'atk']) },
      { hp: Math.round(40 * P), buff: pick(['atk', 'rate', 'spread']) },
    ],
    boss: { kind, hp: Math.round(DIFF.bossBase * P * kindHp * (1 + DIFF.bossPerLevel * i)), scale: bossLevel ? 1.45 : 1.1 + (i % 10) * 0.03 },
    bossAdds: Math.min(34, 22 + Math.floor(i / 8)),
  };
}

// ---------- 每關的魔王都不一樣：名字、外型、招式數值 ----------
// 每區 10 個稱號，配上 Boss 種類的稱呼 → 100 個不重複的名字
const BOSS_TITLES = [
  ['暗巷', '鐵拳', '霓燈', '夜行', '鋼筋', '地鐵', '水泥', '午夜', '煙囪', '黑幫'],
  ['流沙', '烈日', '仙人掌', '駝峰', '砂暴', '金字塔', '蠍尾', '海市蜃樓', '枯骨', '黃沙'],
  ['苔蘚', '藤蔓', '巨木', '毒菇', '蕨葉', '樹根', '螢火', '野莓', '樹皮', '綠影'],
  ['冰柱', '雪崩', '霜牙', '凍原', '冰晶', '寒風', '雪球', '極光', '冰川', '白霜'],
  ['熔岩', '火山灰', '烈焰', '硫磺', '赤鐵', '岩漿', '火花', '黑曜石', '焦土', '炎獄'],
  ['珊瑚', '海藻', '漩渦', '深淵', '珍珠', '海潮', '章魚', '鯊齒', '燈籠魚', '海溝'],
  ['電音', '螢光', '雷射', '故障', '像素', '迴路', '霓光', '電波', '數位', '幻彩'],
  ['雲朵', '雷雲', '彩虹', '羽翼', '暴風', '星屑', '晴空', '月光', '流星', '天穹'],
  ['碎石', '鏽鐵', '斷牆', '灰燼', '殘骸', '瓦礫', '枯藤', '破鐘', '塵埃', '遺跡'],
  ['魔眼', '血月', '骷髏', '黑焰', '咒印', '暗影', '詛咒', '冥火', '深紅', '終焉'],
];
const KIND_NOUN = { charge: '衝撞巨人', jump: '跳躍巨人', summon: '召喚巨人', rage: '狂暴巨人', both: '巨人王' };
const EYE_COLORS = [0xfff27a, 0x7afff2, 0xff5a5a, 0xb6ff5a, 0xffffff, 0xd07aff];

function bossIdentity(i, kind) {
  const r = rng(i * 104729 + 7);
  const pick = a => a[Math.floor(r() * a.length)];
  const range = (a, b) => a + r() * (b - a);
  const king = kind === 'both';
  const area = Math.floor(i / 10) % BOSS_TITLES.length;
  const look = {
    body: pick(['capsule', 'box', 'round']),
    bodyW: range(0.85, 1.2),
    head: pick(['sphere', 'box', 'cone']),
    headS: range(0.8, 1.25),
    eyes: pick([1, 2, 2, 3]),
    eyeColor: pick(EYE_COLORS),
    horns: king ? 'crown' : pick(['none', 'two', 'two', 'four', 'antenna']),
    hornLen: range(0.7, 1.5),
    spikes: r() < 0.45,
    pads: king || r() < 0.4,
    belt: r() < 0.4,
    tail: r() < 0.35,
    armL: range(0.85, 1.25),
    fist: pick(['ball', 'box', 'spike']),
    hue: range(-0.08, 0.08), light: range(-0.08, 0.1),
  };
  // 招式數值小幅浮動（±15% 左右），讓同種 Boss 打起來也不一樣
  const mods = { speed: range(0.85, 1.2), jump: range(0.8, 1.2), summon: range(0.8, 1.2), summonN: Math.round(range(-2, 3)), chargeAt: range(-26, -18) };
  return { name: BOSS_TITLES[area][i % 10] + KIND_NOUN[kind], look, mods };
}

// 第 100 關＝劇情的赤天大魔王：最霸氣的組合（皇冠＋四隻角、尖刺肩甲、體型最大）
export const FINAL_BOSS = {
  name: '赤天大魔王',
  look: {
    body: 'box', bodyW: 1.3, head: 'box', headS: 1.3, eyes: 3, eyeColor: 0xfff27a,
    horns: 'crown', extraHorns: 'four', hornLen: 1.6, spikes: true, pads: true, belt: true, tail: true,
    armL: 1.3, fist: 'spike', hue: 0, light: 0,
  },
};

export const LEVELS = Array.from({ length: LEVEL_COUNT }, (_, i) => {
  const L = {
    ...makeLevel({ name: `第 ${i + 1} 關`, ...(HANDMADE[i] || genLevel(i)) }),
    theme: THEMES[Math.floor(i / 10) % THEMES.length],
    bossLevel: i % 10 === 9,
  };
  const boss = L.events.find(e => e.type === 'boss');
  Object.assign(boss, bossIdentity(i, boss.kind));
  if (i === LEVEL_COUNT - 1) Object.assign(boss, FINAL_BOSS);   // 劇情的大魔王：名字、外型固定（招式數值不動）
  L.bossName = boss.name;
  return L;
});

// 劇情場景要用的：第 a 區巨人王的外型與顏色
export const kingOf = a => {
  const L = LEVELS[a * 10 + 9];
  return { look: L.events.find(e => e.type === 'boss').look, color: L.theme.boss, theme: L.theme, name: L.bossName };
};

// ---------- 無盡模式 ----------
// 一段 = 2 輪（約 18 秒），難度等於第 i 關；每段難度 +ENDLESS.step 關，每 ENDLESS.bossEvery 段出一隻 Boss
export const ENDLESS = {
  step: 1,            // 每段難度增加幾關（場景跟著換）
  grow: 1.07,         // 每段敵人血量再 ×1.07（關卡公式成長太慢，無盡模式要靠這個越來越難）
  bossEvery: 4,       // 幾段出一隻 Boss（約 72 秒）
  startBack: 8,       // 從「目前解鎖關卡 - 8 關」的難度開始
  segCoin: 0.2,       // 每跑完一段給「該關過關金幣」的幾成
  bossCoin: 0.5,      // 打倒 Boss 給幾成
  bossHp: 0.6,        // 無盡 Boss 血量倍率（每 70 秒一隻，不能每隻都像最終關）
  buffCap: 1,         // 寶箱增益每種最多疊幾層（關卡模式一關只有 3 個寶箱，無盡模式要設上限）
  overflowCap: 3,     // 人數超過上限換來的 ATK 最多 +300%（關卡打到 Boss 時通常約 +450%）
};

const levelParams = i => HANDMADE[i] || genLevel(Math.min(i, 400));

export function endlessSegment(i, s) {
  const o = levelParams(i);
  const m = Math.pow(ENDLESS.grow, s);
  const ev = [];
  for (let c = 0; c < 2; c++) {
    const t = c * o.cycle;
    const side = (s * 2 + c) % 2 ? 1 : -1;
    const n = (o.wave + o.grow * (2 + c)) * ENEMY_CROWD;
    for (const [k, dt] of [[0, 0], [1, o.cycle / 2]]) {
      const [left, right] = o.gates[(s * 4 + c * 2 + k) % o.gates.length];
      ev.push({ t: t + dt, type: 'gate', left, right });
    }
    ev.push({ t: t + 4, type: 'grunts', n, x: side * 1.5 });
    ev.push({ t: t + 4 + o.cycle * 0.55, type: 'grunts', n, x: -side });
    if (c === 0) {
      const chest = o.chests[s % o.chests.length];
      ev.push({ t: t + 6, type: 'chest', x: -side * 1.8, ...chest, hp: chest.hp * CHEST_HP_MULT * m });
    }
    pushBigs(ev, t + 4 + o.cycle * 0.8, side, (o.bigHp + (2 + c) * o.bigGrow) * m);
  }
  ev.sort((a, b) => a.t - b.t);
  return {
    events: ev, duration: 2 * o.cycle,
    scroll: o.scroll, gruntHp: o.gruntHp * GRUNT_HP_MULT / ENEMY_CROWD * m,
    theme: THEMES[Math.floor(i / 10) % THEMES.length],
  };
}

// 第 n 隻無盡 Boss（難度第 i 關）；每 5 隻有一隻巨人王
export function endlessBoss(i, n, seg) {
  const kind = n % 5 === 4 ? 'both' : BOSS_CYCLE[n % 4];
  const o = levelParams(i);
  const kindHp = { charge: 0.95, jump: 0.95, summon: 1.8, rage: 0.75, both: 0.85 };
  const baseKind = o.boss.kind;
  const hp = Math.round(o.boss.hp / (kindHp[baseKind] || 1) * kindHp[kind] * ENDLESS.bossHp * Math.pow(ENDLESS.grow, seg));
  return {
    type: 'boss', kind, hp, scale: kind === 'both' ? 1.45 : 1.1 + (n % 10) * 0.03,
    ...bossIdentity(Math.floor(i / 10) * 10 + (n % 10), kind),   // 名字跟著目前場景
    adds: o.bossAdds * ENEMY_CROWD,
  };
}

export const levelCoins = i => REWARD.base + REWARD.perLevel * i;
