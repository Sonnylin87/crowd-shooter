// 所有數值都集中在這裡，調難度只要改這個檔

export const TRACK_HALF = 3.4;        // 跑道半寬（x 方向）
export const SPAWN_Z = -90;           // 物件從多遠的地方出現
export const BULLET_SPEED = 32;
export const BULLET_RANGE = -28;      // 子彈射程：飛到這裡就消失（敵人要走近才打得到）
export const BULLET_CAP = 600;        // 全場子彈上限，超過就把傷害併到現有子彈
export const SQUAD_CAP = 50;          // 軍團人數上限，超過換算成 ATK
export const OVERFLOW_ATK = 0.01;     // 超過上限時每多 1 人 +1% ATK
export const BASE_FIRE_INTERVAL = 0.4;
export const SLOT_SPACING = 0.33;     // 費馬螺旋陣型的間距

// 加人門：軍團走過哪一邊，就依那扇門改變人數
export const GATE_OPS = {
  x2:    { label: 'X2',  good: true,  apply: n => n * 2 },
  x3:    { label: 'X3',  good: true,  apply: n => n * 3 },
  add5:  { label: '+5',  good: true,  apply: n => n + 5 },
  add10: { label: '+10', good: true,  apply: n => n + 10 },
  sub5:  { label: '-5',  good: false, apply: n => n - 5 },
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
  big:   { r: 0.55, walk: 1.4, lives: 3, scale: 1.8 },   // 碰撞時算 3 換 1
};

export const BOSS_NAMES = { charge: '衝撞巨人', jump: '跳躍巨人', both: '巨人王' };

export const MAX_UPGRADE = 20;
export const UPGRADES = [
  { key: 'count', name: '起始人數', base: 20, desc: l => `開場 ${3 + l} 人` },
  { key: 'atk',   name: '攻擊力',   base: 30, desc: l => `攻擊 +${l * 10}%` },
  { key: 'rate',  name: '射速',     base: 30, desc: l => `射速 +${l * 8}%` },
];
export const upgradeCost = (u, lvl) => Math.round(u.base * Math.pow(1.5, lvl));

// 過關金幣：(基本 + 每關加成) × (勝利 1 / 失敗 0.3×進度) + 擊殺數 × 0.5
export const REWARD = { base: 50, perLevel: 30, failRatio: 0.3, perKill: 0.5 };

// ---------- 關卡 ----------
// 每一「輪」(cycle 秒) 會出：兩組加人門、兩波小兵、(偶數輪) 一個寶箱、(bigFrom 之後) 一隻大個子
function makeLevel(o) {
  const ev = [];
  for (let c = 0; c < o.cycles; c++) {
    const t = c * o.cycle;
    const side = c % 2 ? 1 : -1;
    const n = o.wave + o.grow * c;
    // 每輪兩組加人門
    for (const [k, dt] of [[0, 0], [1, o.cycle / 2]]) {
      const [left, right] = o.gates[(c * 2 + k) % o.gates.length];
      ev.push({ t: t + dt, type: 'gate', left, right });
    }
    // 敵人比門晚 4 秒出發，讓玩家先吃到門
    ev.push({ t: t + 4, type: 'grunts', n, x: side * 1.5 });
    ev.push({ t: t + 4 + o.cycle * 0.55, type: 'grunts', n, x: -side });
    const chest = c % 2 === 0 && o.chests[c / 2];
    if (chest) ev.push({ t: t + 6, type: 'chest', x: -side * 1.8, ...chest });
    if (c >= o.bigFrom) ev.push({ t: t + 4 + o.cycle * 0.8, type: 'big', x: side * 1.2, hp: o.bigHp + c * o.bigGrow });
  }
  const bossT = o.cycles * o.cycle + 4;
  ev.push({ t: bossT, type: 'boss', ...o.boss });
  // 打 Boss 期間持續有門和少量小兵
  for (let k = 0; k < 10; k++) {
    const t = bossT + 1 + k * 7;
    ev.push({ t, type: 'gate', left: k % 2 ? 'add10' : 'sub5', right: k % 2 ? 'div2' : 'add5' });
    ev.push({ t: t + 3, type: 'grunts', n: o.bossAdds, x: k % 2 ? 1 : -1 });
  }
  ev.sort((a, b) => a.t - b.t);
  return { name: o.name, scroll: o.scroll, gruntHp: o.gruntHp, bossT, events: ev };
}

export const LEVELS = [
  makeLevel({
    name: '第 1 關', scroll: 7, gruntHp: 2,
    cycles: 5, cycle: 9, wave: 8, grow: 4,
    bigFrom: 2, bigHp: 14, bigGrow: 3,
    gates: [['add5', 'sub5'], ['div2', 'add5'], ['add10', 'x2'], ['x2', 'sub5'], ['add5', 'x2'], ['div2', 'add10'], ['x3', 'add10'], ['sub5', 'x2'], ['add10', 'div2'], ['x2', 'x3']],
    chests: [{ hp: 16, buff: 'atk' }, { hp: 35, buff: 'rate' }, { hp: 60, buff: 'spread' }],
    boss: { kind: 'charge', hp: 2200, scale: 1 },
    bossAdds: 14,
  }),
  makeLevel({
    name: '第 2 關', scroll: 7.5, gruntHp: 3,
    cycles: 6, cycle: 9, wave: 14, grow: 5,
    bigFrom: 1, bigHp: 20, bigGrow: 5,
    gates: [['sub5', 'add5'], ['add5', 'div2'], ['x2', 'add10'], ['sub5', 'x2'], ['div2', 'add10'], ['x2', 'sub5'], ['add10', 'x3'], ['div2', 'x2'], ['sub5', 'add10'], ['x3', 'div2'], ['add10', 'x2'], ['div2', 'sub5']],
    chests: [{ hp: 30, buff: 'atk' }, { hp: 60, buff: 'pierce' }, { hp: 100, buff: 'atk' }],
    boss: { kind: 'jump', hp: 5500, scale: 1.2 },
    bossAdds: 18,
  }),
  makeLevel({
    name: '第 3 關', scroll: 8, gruntHp: 4,
    cycles: 6, cycle: 9, wave: 16, grow: 6,
    bigFrom: 1, bigHp: 30, bigGrow: 6,
    gates: [['add5', 'div2'], ['sub5', 'add5'], ['add10', 'sub5'], ['div2', 'x2'], ['x2', 'sub5'], ['div2', 'add10'], ['sub5', 'x3'], ['x2', 'div2'], ['add10', 'sub5'], ['div2', 'x2'], ['x3', 'sub5'], ['sub5', 'div2']],
    chests: [{ hp: 45, buff: 'rate' }, { hp: 90, buff: 'spread' }, { hp: 150, buff: 'atk' }],
    boss: { kind: 'both', hp: 11000, scale: 1.4 },
    bossAdds: 22,
  }),
];
