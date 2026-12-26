/* JR神戸線の画面の操作の検査。web/ を 8400 番で出しておく。node tools/test_ui_jr.js [幅 高さ] */
const { chromium } = require('playwright'), assert = (c, s) => { if (!c) { console.log('NG', s); process.exitCode = 1; } };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: +process.argv[2] || 1920, height: +process.argv[3] || 1080 } }), err = []; p.setDefaultTimeout(8000); p.on('pageerror', e => err.push(e.message)); p.on('console', m => m.type() === 'error' && err.push(m.text()));
  await p.goto('http://localhost:8400/rail-sim/'); await p.waitForTimeout(300); await p.click('.lines tr:nth-child(3)'); await p.waitForTimeout(300); await p.evaluate(() => RS.pick(10, 0)); await p.click('#f button'); await p.waitForSelector('#m1 .bar', { timeout: 60000 });
  const T0 = await p.evaluate(() => [RS.w.il.now, performance.now()]); await p.waitForTimeout(3000); const T1 = await p.evaluate(() => [RS.w.il.now, performance.now()]); assert(Math.abs(T1[0] - T0[0] - (T1[1] - T0[1]) / 1000) < 1, '時計が現実と同じ速さでない ' + (T1[0] - T0[0])); await p.evaluate(() => RS.hold(true));
  const tab = (m, t) => p.click(`${m} .bar button:text-is("${t}")`), key = t => p.click(`#m1 .mbox .keys button:text-is("${t}")`);
  // 盤の駅名 → 在線・進路
  await p.click('#board .hit:has(text:text-is("芦屋")), #board text:text-is("芦屋")'); assert(await p.textContent('#m1 .tt .on') === '芦屋', '駅が開かない ' + await p.textContent('#m1 .tt .on'));
  // 中央扱い → 進路を設定 → 解除 → PRC
  await key('中央'); assert(await p.evaluate(() => RS.w.mode[8]) === 'C', '中央扱い');
  const R = await p.evaluate(() => {   // 今すぐ設定できる場内の進路を 1 つ
    const w = RS.w, g = w.g; Object.keys(w.il.act).filter(k => /^09/.test(k)).forEach(k => w.clearRoute(w.il.act[k].r.sig));
    for (let n = 0; n < 900; n++) { const k = Object.keys(g.routes).filter(k => g.routes[k].kind === 'home' && /^09/.test(k) && !w.il.sig[g.routes[k].sig].route && g.routes[k].tcs.every(t => !w.il.tc[t].down && !w.il.tc[t].lock) && Object.keys(g.routes[k].pts).every(q => !w.il.pt[q].lock))[0]; if (k) { const r = g.routes[k]; RS.draw.now(); return { k, no: g.signals[r.sig].no, name: g.signals[r.sig].name, x: g.exits[r.exit].label.replace('番線', ''), sig: r.sig }; } w.run(1); } return null; });
  assert(R, '設定できる進路が無い');
  await p.click(`#m1 .mb:has(text:text-is("${R.no}"))`); await p.locator('#m1 .mb.can').filter({ hasText: new RegExp('^' + R.x) }).first().click(); assert(await p.textContent('#m1 .mbox output >> nth=2') === R.name, '信号機名称 ' + R.name); await key('実行'); assert(await p.evaluate(k => !!RS.w.il.act[k], R.k), '進路が設定されない ' + R.k);
  await key('解除'); await p.click(`#m1 .mb:has(text:text-is("${R.no}"))`); await key('実行'); assert(await p.evaluate(k => !RS.w.il.sig[k].lever, R.sig), '解除されない'); await key('PRC'); assert(await p.evaluate(() => RS.w.mode[8]) === 'PRC', 'PRC');
  // ダイヤ: 区間を切り替えて、線の右クリック → 抑止
  for (const n of ['兵庫—西明石', '西明石—姫路', '大阪—兵庫']) await p.click(`#m2 button:text-is("${n}")`);
  const box = await p.locator('#m2 canvas').boundingBox(); let hit = 0; for (let x = 0.5; x < 0.95 && !hit; x += 0.01) { await p.mouse.click(box.x + box.width * x, box.y + box.height * 0.42, { button: 'right' }); hit = await p.locator('#menu1').count(); } assert(hit, 'ダイヤのメニュー');
  if (hit) { const c = await p.evaluate(() => RS.w.changes.length); await p.click('#menu1 button:text-is("抑止")'); assert(await p.evaluate(() => RS.w.changes.length) === c + 1 || (await p.locator('#menu1 .mm').textContent()), '抑止の結果'); await p.keyboard.press('Escape'); }
  // 盤の列車 → 番線変更
  const Q = await p.evaluate(() => { const w = RS.w; let r = null; w.trains.forEach(t => { if (r || t.trip.type === '入換' || t.v < 5) return; const z = t.trip.steps.filter((q, i) => i > t.i + 1 && q.s !== undefined && w.L.stations[q.s].inter && w.tracksFor(t.trip, q.s).length)[0]; if (z) r = [t.trip.no, z.s]; }); RS.draw.now(); return r; }), no = Q[0];
  await p.locator('#board .hit', { hasText: no }).filter({ visible: true }).last().click(); assert(await p.textContent('#menu1 .mh b') === no, '列車のメニュー ' + no); await p.selectOption('#menu1 select', String(Q[1])); await p.click('#menu1 button:text-is("番線変更")'); const sm = await p.locator('.smenu button').count(); assert(sm, '番線変更の一覧'); if (sm) { const c0 = await p.evaluate(() => RS.w.changes.length); await p.click('.smenu button >> nth=0'); assert(await p.evaluate(() => RS.w.changes.length) === c0 + 1 || (await p.locator('#menu1 .mm').textContent()), '番線変更'); } await p.keyboard.press('Escape');
  // 通告: 区間・線ごとの徐行、全停止
  await tab('#m2', '通告'); await p.selectOption('#m2 [aria-label="区間"]', '20'); await p.locator('#m2 [aria-label="線"]').selectOption({ index: 1 }); const t0 = await p.evaluate(() => Object.keys(RS.w.tsr).length); await p.click('#m2 button:text-is("手配")'); assert(await p.evaluate(() => Object.keys(RS.w.tsr).length) === t0 + 1, '線ごとの徐行');
  await p.click('#m2 button:text-is("全列車 停止手配")'); assert(await p.evaluate(() => RS.w.stop), '全停止'); await p.click('#m2 button:text-is("全列車 停止手配 解除")');
  // 設備 → 電話
  await tab('#m1', '設備状態'); await p.locator('#m1 .equip tr').filter({ hasText: /\d+号/ }).first().click(); await tab('#m1', '通告'); assert((await p.locator('#m1 [aria-label="設備"]').inputValue()).slice(0, 3) === 'pt|', '選んだ設備が電話の欄に入る'); await p.click('#m1 .tel button:text-is("保守出動")'); assert(await p.evaluate(() => RS.w.jobs.length) > 0, '保守出動');
  // 運転整理・臨時
  await tab('#m1', '運転整理'); const n = await p.evaluate(() => RS.w.trips.length); await p.click('#m1 button:text-is("運転")'); assert(await p.evaluate(() => RS.w.trips.length) > n || (await p.locator('#m1 .msg').count()), '臨時列車'); assert(await p.evaluate(() => RS.w.trips.length) > n, '臨時列車が足されない'); await p.click('#m1 .list tr >> nth=3'); assert(await p.locator('#menu1').count(), '一覧のメニュー'); await p.keyboard.press('Escape');
  // 引継ぎ → 始めへ
  await p.click('#quitm2'); assert(await p.isVisible('#overs'), '引継ぎ'); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT }); await p.click('#stay'); await p.click('#quitm2'); await p.click('#back'); assert(await p.isVisible('#f'), '始めへ戻る');
  await p.click('#f button'); await p.waitForSelector('#m1 .bar', { timeout: 60000 }); const ms = await p.evaluate(() => { const t = performance.now(); for (let i = 0; i < 20; i++) RS.draw.now(); return (performance.now() - t) / 20; }); console.log('描く時間', ms.toFixed(1), 'ms'); assert(ms < 100, '描くのが遅い'); assert(!err.length, err.join()); console.log(process.exitCode ? '' : '操作 OK'); await b.close();
})().catch(e => { console.log('NG', e.message.slice(0, 600)); process.exit(1); });
