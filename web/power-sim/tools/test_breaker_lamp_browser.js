// 4〜7号機: 主操作盤の遮断器の開閉器の灯が、遮断器の本当の状態と合うか。定格(入 = 赤)→ タービンを止めて遮断器が開いた後(切 = 緑)(2026-12-22)
// 使い方: python3 -m http.server -d web 8400 を動かしてから  node tools/test_breaker_lamp_browser.js
const { chromium } = require('playwright');
const U = process.env.PPS_URL || 'http://127.0.0.1:8400/power-sim/';
const PL = { bn800: 'bn800Sim', candu6: 'candu6Sim', vver1200: 'vverSim', gthtr300: 'gthtrSim' };
(async () => {
  const b = await chromium.launch(); let ng = 0;
  await Promise.all(Object.keys(PL).map(async pl => {
    const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    await p.goto(U + pl + '/index.html?ic=rated'); await p.waitForTimeout(3000);
    const read = () => p.evaluate(k => {
      const h = document.querySelector('#cbOn').parentElement.querySelector('.pps-pistol');   // 7号機は、同じ欄に起動装置 SFC の開閉器もある
      return { brk: !!window[k]().getState().brk, red: h.classList.contains('closed'), green: h.classList.contains('open') };
    }, PL[pl]);
    const a = await read();
    await p.evaluate(k => window[k]().tgTrip('手動'), PL[pl]);
    await p.waitForFunction(k => !window[k]().getState().brk, PL[pl], { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(700);
    const c = await read(), ok = a.brk && a.red && !a.green && !c.brk && !c.red && c.green;
    if (!ok) ng++;
    console.log((ok ? 'ok ' : 'NG ') + pl + ' 定格 ' + JSON.stringify(a) + ' → トリップ後 ' + JSON.stringify(c));
  }));
  await b.close(); console.log(ng ? 'NG ' + ng + ' 件' : 'すべて ok'); process.exit(ng ? 1 : 0);
})();
