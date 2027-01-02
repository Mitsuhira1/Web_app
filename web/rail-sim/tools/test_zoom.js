/* 表示盤の拡大の検査(3 路線)。web/ を 8400 番で出しておく。node tools/test_zoom.js [幅 高さ] */
const { chromium } = require('playwright'), assert = (c, s) => { if (!c) { console.log('NG', s); process.exitCode = 1; } };
(async () => {
  const W = +process.argv[2] || 1920, H = +process.argv[3] || 1080, br = await chromium.launch(), err = [];
  await Promise.all([0, 1, 2].map(async l => {
    const p = await br.newPage({ viewport: { width: W, height: H } }); p.setDefaultTimeout(30000); p.on('pageerror', e => err.push(e.message));
    await p.goto('http://localhost:8400/rail-sim/'); await p.waitForTimeout(400); if (l) await p.click(`[data-line="${l}"]`); await p.waitForTimeout(300); await p.evaluate(() => RS.pick(8, 0)); await p.click('#f .go'); await p.waitForSelector('#m1 .bar', { timeout: 60000 }); await p.evaluate(() => { RS.hold(true); RS.w.run(600); RS.draw.now(); });
    const k = Math.min(W / 1920, H / 1080), b = await p.locator('.wall').boundingBox(), X = b.x + 950 * k, Y = b.y + 200 * k, N = '路線 ' + l + ' ', ok = (c, s) => assert(c, N + s), btn = t => p.locator(`.bz button[aria-label="表示盤を${t}"]`);
    const at = (x, y) => p.evaluate(([x, y]) => { const o = new DOMPoint(x, y).matrixTransform(document.querySelector('.wall svg').getScreenCTM().inverse()); return [o.x, o.y]; }, [x, y]), near = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1]) < 2, z = () => p.textContent('.bz .n');
    const o = await at(X, Y); await p.mouse.move(X, Y); if (l === 1) await p.keyboard.down('Control'); for (let i = 0; i < 4; i++) await p.mouse.wheel(0, -100); await p.waitForTimeout(200); if (l === 1) await p.keyboard.up('Control');
    ok(await z() === '2.2倍', 'ホイール ' + await z()); ok(near(await at(X, Y), o), 'カーソルの所が動く');
    await p.mouse.down(); await p.mouse.move(X - 80, Y - 60, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(100); ok(near(await at(X - 80, Y - 60), o), '引いて送る'); ok(!await p.locator('#menu1').count(), '引いた後にメニューが開く');
    // 拡大したまま、列車を押す
    const nos = await p.evaluate(() => RS.w.trains.map(t => t.trip.no)); let hit = 0; for (const n of nos) { const q = p.locator('#board .wall ' + (l === 2 ? `[data-no="${n}"]` : '.hit'), l === 2 ? {} : { hasText: n }).filter({ visible: true }).last(); if (!await q.count()) continue; const r = await q.boundingBox(); if (r.x < b.x || r.y < b.y || r.x + r.width > b.x + b.width || r.y + r.height > b.y + b.height) continue; await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2); ok(await p.locator('#menu1').count() && (await p.textContent('#menu1')).includes(n.replace('入', '')), '列車を押す ' + n); await p.keyboard.press('Escape'); hit++; if (hit > 2) break; } ok(hit, '見えている列車が無い');
    while (await btn('拡大').isEnabled()) await btn('拡大').click(); ok(await z() === (l === 1 ? '3.0倍' : '4.0倍'), '最大 ' + await z()); await btn('縮小').click(); ok(parseFloat(await z()) < 3, '縮小'); await btn('等倍に戻す').click(); ok(await z() === '1.0倍' && await btn('縮小').isDisabled(), '等倍');
    ok(await p.evaluate(() => { const v = document.querySelector('.wall'); return v.scrollTop === 0 && v.scrollHeight === v.clientHeight; }), '等倍で縦にずれる');
    // マルチの「連絡」が増えても、ボタンの列に入る
    ok(await p.evaluate(() => { const b = document.querySelector('#m1 .bar'), e = document.createElement('button'); e.textContent = '連絡'; b.insertBefore(e, b.querySelector('i')); const r = b.scrollWidth <= b.clientWidth && [...b.querySelectorAll('button')].every(x => x.scrollWidth <= x.clientWidth + 1); e.remove(); return r; }), 'ボタンの列からはみ出す');
    await p.close();
  })); await br.close(); assert(!err.length, err.join(' / ')); console.log(W + 'x' + H, process.exitCode ? 'NG あり' : 'ok');
})();
