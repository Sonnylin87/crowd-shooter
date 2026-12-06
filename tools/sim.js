// 難度模擬 bot（不會被遊戲載入，只在調數值時用）
// 用法：python -m http.server 8765 開 http://localhost:8765/ ，在 console 執行：
//   window.__simLevels = [10, 20, 30];   // 可省略，預設測一組代表關卡
//   eval(await (await fetch('/tools/sim.js')).text());
// 跑完看 window.__simOut（每行：關卡 | Boss | 升級85%結果 | 升級100%結果 | 隨便選門結果）
// 注意：會改到 localhost 的存檔（金幣）；跑完記得重新整理
(async () => {
  const C = await import('./js/config.js');
  const g = window.__game;
  function run(i, f, smart) {
    const n = Math.round(C.expectedUpgrade(i) * f);
    g.startLevel(i, { count: Math.min(47, n), atk: n, rate: n });
    let steps = 0;
    while (!g.ended && steps < 60 * 400) {
      const gs = g.gates.filter(q => !q.used && q.z < 1).sort((a, b) => b.z - a.z);
      let tx = g.targetX;
      if (gs.length) {
        const z = gs[0].z, pair = gs.filter(q => Math.abs(q.z - z) < 0.5);
        const u = g.units.length;
        const val = q => C.GATE_OPS[q.op].apply(u);
        const best = smart ? pair.reduce((a, b) => val(a) >= val(b) ? a : b) : pair[Math.floor((gs[0].id * 7) % pair.length)];
        tx = (best.x0 + best.x1) / 2;
      }
      if (g.warn.visible) { const wx = g.warn.position.x; tx = wx > 0 ? -2.8 : 2.8; }
      g.setTarget(tx);
      g.update(1 / 60); steps++;
    }
    return { win: g.win, prog: +(g.result?.progress ?? 0).toFixed(2), n };
  }
  const out = [];
  const LV = window.__simLevels || [3, 4, 5, 8, 10, 12, 15, 20, 25, 30, 45, 50, 60, 75, 80, 90, 99, 100];
  for (const lv of LV) {
    const i = lv - 1, kind = C.LEVELS[i].events.find(e => e.type === 'boss').kind;
    const r = [lv, kind];
    for (const f of [0.85, 1.0]) { const a = run(i, f, true); r.push(`${f}:${a.win ? 'W' : 'L'} n${a.n} p${a.prog}`); }
    r.push('rand ' + (run(i, 1.0, false).win ? 'W' : 'L'));
    await new Promise(z => setTimeout(z, 0));   // 讓分頁喘口氣，不然瀏覽器工具會逾時
    out.push(r.join(' | '));
  }
  g.running = false;
  window.__simOut = out;
  console.log('SIMDONE ' + JSON.stringify(out));
})();
