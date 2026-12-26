/* 画面の操作の検査。web/ を 8400 番で出しておく。node tools/test_ui.js [幅 高さ] */
const { chromium } = require('playwright'), assert = (c, s) => { if (!c) { console.log('NG', s); process.exitCode = 1; } };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: +process.argv[2] || 1920, height: +process.argv[3] || 1080 } }), err = []; p.on('pageerror', e => err.push(e.message)); p.on('console', m => m.type() === 'error' && err.push(m.text()));
  await p.goto('http://localhost:8400/rail-sim/'); await p.selectOption('[name=fault]', '0'); await p.click('#f button'); await p.waitForSelector('#m1 .bar', { timeout: 60000 });
  const T0 = await p.evaluate(() => RS.w.il.now); await p.waitForTimeout(3000); const T1 = await p.evaluate(() => RS.w.il.now); assert(Math.abs(T1 - T0 - 3) < 0.8, '時計が現実と同じ速さでない ' + (T1 - T0)); await p.evaluate(() => RS.hold(true));
  // 盤の駅名 → 詳細在線
  await p.click('#board .hit:has(text:text-is("園田"))'); assert(await p.textContent('#m1 .tt .on') === '園田', '駅が開かない');
  // 中央扱い → 1R › 1号線 を設定 → 解除
  await p.evaluate(() => { const w = RS.w; w.run(1); }); await p.click('#m1 .detail .hit:has(text:text-is("中央"))'); assert(await p.evaluate(() => RS.w.mode[4]) === 'C', '中央扱い');
  await p.evaluate(() => { const w = RS.w; Object.keys(w.il.act).filter(k => /^05/.test(k)).forEach(k => w.clearRoute(w.il.act[k].r.sig)); let n = 0; while (n++ < 900 && Object.values(w.il.tc).some(t => /^05/.test(t.id) && (t.down || t.lock))) w.run(1); });
  await p.click('#m1 .mb:has(text:text-is("1R"))'); await p.click('#m1 .mb:has(text:text-is("1号"))'); assert(await p.textContent('#m1 .mbox output >> nth=2') === '下り場内', '信号機名称'); await p.click('#m1 .keys button:text-is("実行")'); assert(await p.evaluate(() => !!RS.w.il.act['05.1R-05.1']), '進路が設定されない');
  await p.click('#m1 .keys button:text-is("解除")'); await p.click('#m1 .mb:has(text:text-is("1R"))'); await p.click('#m1 .keys button:text-is("実行")'); assert(await p.evaluate(() => !RS.w.il.sig['05.1R'].lever), '解除されない'); await p.click('#m1 .detail .hit:has(text:text-is("PRC"))');
  // ダイヤの右クリック → 抑止
  const box = await p.locator('#m2 canvas').boundingBox(); let hit = 0; for (let x = 0.5; x < 0.95 && !hit; x += 0.01) { await p.mouse.click(box.x + box.width * x, box.y + box.height * 0.42, { button: 'right' }); hit = await p.locator('#menu1').count(); } assert(hit, 'ダイヤのメニュー');
  if (hit) { await p.click('#menu1 button:text-is("抑止")'); assert(await p.evaluate(() => RS.w.changes.length) === 1 || await p.locator('#menu1 .mm').textContent(), '抑止の結果'); await p.keyboard.press('Escape'); }
  // 盤の列車 → 番線変更の子メニュー
  await p.evaluate(() => { const t = RS.w.trains.find(t => t.dir === 'R' && t.i < 5 && t.trip.type === '普通'); RS.sel = t.trip.no; window.no = t.trip.no; RS.draw.now(); }); const no = await p.evaluate(() => no); await p.locator('#board .hit', { hasText: no }).filter({ visible: true }).last().click(); assert(await p.textContent('#menu1 .mh b') === no, '列車のメニュー'); await p.selectOption('#menu1 select', '4'); await p.click('#menu1 button:text-is("番線変更")'); const sm = await p.locator('.smenu button').count(); if (sm) { const c0 = await p.evaluate(() => RS.w.changes.length); await p.click('.smenu button >> nth=0'); assert(await p.evaluate(() => RS.w.changes.length) === c0 + 1, '番線変更'); } else await p.keyboard.press('Escape');
  // 通告
  await p.click('#m2 .bar button:text-is("通告")'); await p.selectOption('#m2 [aria-label="区間"]', '2'); await p.click('#m2 button:text-is("手配")'); assert(await p.evaluate(() => RS.w.tsr['2R'] === 45 && RS.w.tsr['2L'] === 45), '徐行'); await p.click('#m2 button:text-is("全列車 停止手配")'); assert(await p.evaluate(() => RS.w.stop), '全停止'); await p.click('#m2 button:text-is("全列車 停止手配 解除")');
  // 設備
  await p.click('#m1 .bar button:text-is("設備状態")'); await p.click('#m1 .equip tr:has-text("11号")'); await p.click('#m1 .bar button:text-is("通告")'); assert((await p.locator('#m1 [aria-label="設備"]').inputValue()).slice(0, 3) === 'pt|', '選んだ設備が電話の欄に入る'); await p.click('#m1 .tel button:text-is("保守出動")'); assert(await p.evaluate(() => RS.w.jobs.length) > 0, '保守出動');
  // 運転整理・臨時
  await p.click('#m1 .bar button:text-is("運転整理")'); const n = await p.evaluate(() => RS.w.trips.length); await p.click('#m1 button:text-is("運転")'); assert(await p.evaluate(() => RS.w.trips.length) > n, '臨時列車'); await p.click('#m1 .list tr >> nth=3'); assert(await p.locator('#menu1').count(), '一覧のメニュー'); await p.keyboard.press('Escape');
  await p.click('#quitm2'); assert(await p.isVisible('#overs'), '引継ぎ'); await p.click('#stay'); await p.click('#quitm2'); await p.click('#back'); assert(await p.isVisible('#f'), '始めへ戻る');
  // 描く速さ
  await p.click('#f button'); await p.waitForSelector('#m1 .bar', { timeout: 60000 }); const ms = await p.evaluate(() => { const t = performance.now(); for (let i = 0; i < 20; i++) RS.draw.now(); return (performance.now() - t) / 20; }); console.log('描く時間', ms.toFixed(1), 'ms'); assert(ms < 60, '描くのが遅い'); assert(!err.length, err.join()); console.log(process.exitCode ? '' : '操作 OK'); await b.close();
})();
