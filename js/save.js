const KEY = 'crowd-shooter-save-v1';

const fresh = () => ({ coins: 0, unlocked: 1, up: { count: 0, atk: 0, rate: 0 }, muted: false });

export function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s) return { ...fresh(), ...s, up: { ...fresh().up, ...(s.up || {}) } };
  } catch (e) { /* 壞掉的存檔就重來 */ }
  return fresh();
}

export function store(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* 無痕模式可能不能存 */ }
}
