/* 5号機 CANDU 6: 2026-12-23 に直した不具合(通し番号 75〜87)の試験。画面の試験はサーバー(web を 8400)が要る。
 * node tools/test_candu6_faults.js [calc1|calc2|ui1|ui2] (無しで全部。4 つは別々に同時に動かせる) */
const path = require('path'), R = path.join(__dirname, '..');
let ng = 0; const ok = (c, m, v) => { if (!c) ng++; console.log((c ? 'ok ' : 'NG ') + m + (v !== undefined ? ' … ' + v : '')); };
const mode = process.argv[2] || 'all';
globalThis.window = globalThis; globalThis.PPSFaults = require(R + '/js/plants/faults.js');
const E = require(R + '/js/plants/engine-candu6.js'), mk = ic => E.createSimulator(ic || 'rated');
const run = (s, sec, f) => { for (let i = 0; i < sec; i++) { if (f) f(s, i); s.step(1, 1); } };
const cnt = (s, re) => s.events.filter(e => re.test(e.msg)).length;
function calc1() {
  let s, a, b, m;
  // 75 崩壊熱
  s = mk(); run(s, 60); s.tripSDS1('手動'); run(s, 3600); ok(s.decayFrac > 0.012 && s.decayFrac < 0.0155, '75 崩壊熱 停止 1 時間後 1.2〜1.55 %', (s.decayFrac * 100).toFixed(2));
  // 80 停止時冷却
  s.setCsdv(0.15); run(s, 7200, x => { if (x.tCool < 175) x.setCsdv(0); if (x.tCool < 190 && x.htPAuto) x.setHtPAuto(false); if (x.htP < 2.45 && x.tCool <= 176 && !x.sdcOn) { x.valveCmd('sdcIn', true); x.valveCmd('sdcOut', true); x.setSdc(true); } });
  a = s.tCool; ok(s.sdcOn && a < 150, '80 停止時冷却で下がる', a.toFixed(0) + ' ℃'); run(s, 14400); ok(s.tCool < 75, '80 6 時間あまりで 75 ℃ より下', s.tCool.toFixed(1)); 
  s.resetSDS1(); s.gssApply(); ok(s.poisonOn, '80 保証停止 投入で毒物の添加が始まる'); run(s, 4900); ok(s.gss && !s.poisonOn && s.modPoison >= 1, '80 保証停止に戻せる'); a = s.tCool; ok(a < 68, '80 約 65 ℃ まで下がる', a.toFixed(1));
  s = mk('cold'); run(s, 7200); ok(Math.abs(s.tCool - 60) < 1.5, '80 冷態のまま 2 時間置いても 60 ℃ のまま', s.tCool.toFixed(1));
  s = mk(); run(s, 10); s.gssApply(); ok(!s.poisonOn, '80 運転中は保証停止にできない');
  // 78 セットバック
  s = mk(); run(s, 60); a = s.injectFault({ type: 'feed.capacity', value: 0.5 }); run(s, 2400); ok(cnt(s, /^セットバック: /) === 1 && cnt(s, /セットバック 終了/) === 1, '78 SG 水位 低が続いてもセットバックは 1 回');
  s.setPowerSet(0.9); run(s, 300); ok(s.n < 0.62, '78 原因が残る間は 60 % より上げられない', (s.n * 100).toFixed(0) + ' %'); s.setMode('normal'); ok(s.mode === 'alternate', '78 通常モードにも戻せない');
  s.clearFault(a); run(s, 900); s.setMode('normal'); ok(s.mode === 'normal', '78 水位が戻ると通常モードにできる'); s.setLoad(700); run(s, 1200); ok(s.elec > 650, '78 出力を戻せる', s.elec.toFixed(0) + ' MW');
  // 85 タービントリップ・負荷遮断の回転数
  for (const [n, f] of [['タービントリップ', x => x.tgTrip('試験')], ['負荷遮断', x => x.breaker(false)]]) { s = mk(); run(s, 60); f(s); m = 0; for (let i = 0; i < 600; i++) { s.step(0.1, 1); m = Math.max(m, s.rpm); } ok(m < 1980 && m > 1805 && cnt(s, /過速度/) === 0, '85 ' + n + 'の最高回転数が 1,980 rpm より下', m.toFixed(0)); }
  // 83 ASDV
  s = mk('hotStandby'); run(s, 5); s.setAsdv(1); s.setCsdvAuto(false); s.csdv = 0; run(s, 5); a = s.asdvFlow / s.steamP; run(s, 600); b = s.asdvFlow / s.steamP; ok(s.steamP < 3 && Math.abs(a / b - 1) < 0.05, '83 ASDV の流量が主蒸気圧に比例', a.toFixed(1) + ' / ' + b.toFixed(1));
  // 87
  s = mk(); run(s, 60); s.setFeedAuto(false); s.setFeedPumps(3); for (let i = 0; i < 4; i++) s.setFeedValve(i, 1); m = -9; run(s, 600, x => { m = Math.max(m, ...x.sgLevel); }); ok(s.tgTripped && m < 1.4 && s.feedValve[0] === 0, '87 SG 水位 高高でタービントリップと給水遮断', m.toFixed(2) + ' m');
  s = mk(); run(s, 60); s.injectFault({ type: 'mod.cooling', value: 1 }); run(s, 600); ok(s.sds1Tripped && /減速材 温度 高/.test(s.sds1Cause), '87 減速材の冷却喪失 → セットバック → SDS1', s.sds1Cause);
  s = mk(); run(s, 60); s.injectFault({ type: 'mod.cooling', value: 0.6 }); run(s, 240); ok(s.setback || cnt(s, /減速材 温度 高/), '87 冷却の低下でセットバック'); s.setPowerSet(0.4); run(s, 1500); ok(!s.sds1Tripped && s.tMod < 75, '87 出力を下げれば減速材の温度が戻る', s.tMod.toFixed(1));
}
function calc2() {
  let s, a, m;
  s = mk(); run(s, 60); s.injectFault({ type: 'pht.leak', value: 26 }); run(s, 900); a = s.pzrLevel; ok(a < 0.4 && !s.sds1Tripped && Math.abs(s.tCool - 287) < 3, '87 漏えいで加圧器水位だけが下がる', (a * 100).toFixed(0) + ' %'); run(s, 1500); ok(s.sds1Tripped, '87 放置すると SDS1', s.sds1Cause);
  // 82 真空・復水
  s = mk(); run(s, 900); a = s.elec; s.cwN = 1; run(s, 900); ok(s.elec < a - 12 && s.elec > a - 30, '82 循環水 1 台では出力が下がる', a.toFixed(0) + '→' + s.elec.toFixed(0)); s.setCW(false); run(s, 120); ok(s.tgTripped, '82 循環水が全部止まると真空 低でトリップ');
  s = mk(); run(s, 60); s.condAir = 45; run(s, 120); ok(s.tgTripped && cnt(s, /真空 低/), '82 空気がたまるとトリップ'); s = mk(); run(s, 60); s.oilOk = false; run(s, 2); ok(s.tgTripped && cnt(s, /軸受油圧 低/), '82 潤滑油が切れるとトリップ'); s.tgReset(); ok(s.tgTripped, '82 油圧が無いと復帰できない');
  s = mk(); run(s, 60); s.daLevel = 0.2; run(s, 2); ok(s.feedPumps === 0, '82 脱気器の水位 低で給水ポンプが止まる'); s.setFeedPumps(1); ok(s.feedPumps === 0, '82 水位が低い間は起動できない');
  // 84 並列
  s = mk('hotStandby'); s.setPowerSet(0.15); run(s, 1500); s.tgReset(); s.setSpeedTarget(1800); s.setAccel(6); run(s, 900); ok(Math.abs(s.rpm - 1800) < 4, '85 定格回転数で落ち着く', s.rpm.toFixed(1));
  s.syncOn = true; s.avrOk = false; s.breaker(true); ok(!s.brk, '84 励磁 AVR なしでは並列できない'); s.avrOk = true; s.breaker(true); ok(s.brk, '84 並列'); run(s, 600); a = s.elec; ok(Math.abs(s.loadSet - a) < 1, '84 代替モードの間、負荷設定が出力に追従', a.toFixed(0)); s.setMode('normal'); m = 1e9; run(s, 600, x => { m = Math.min(m, x.elec); }); ok(m > a - 8, '84 通常に切り替えても出力が落ちない', a.toFixed(0) + '→最低 ' + m.toFixed(0));
  // 81
  s = mk('cold'); s.valveCmd('modPur', true); run(s, 20); s.resetSDS1(); run(s, 200); s.gssRemove(); s.setPowerSet(0.001); m = 0; run(s, 6000, x => { m = Math.max(m, x.logRate); }); ok(m < 5 && !s.sds1Tripped && Math.abs(s.n - 0.001) < 0.0002, '81 深い未臨界で出力目標を上げておいても、対数率高にならずに臨界', '最大 ' + m.toFixed(1) + ' %/s');
  s = mk(); run(s, 60); s.tripSDS1('手動'); run(s, 1800); s.resetSDS1(); s.addPoison(true); run(s, 2500); s.addPoison(false); a = s.modPoison; ok(a > 0.45 && a < 0.6, '81 毒物を約 40 分で 30 mk 分足せる', (a * 60).toFixed(0) + ' mk'); s.Xe = 0; s.I = 0; run(s, 1800); ok(s.n < 1e-6, '81 Xe が全部無くなっても未臨界');
}
async function ui(part) {
  const { chromium } = require('playwright'), U = 'http://127.0.0.1:8400/power-sim/candu6/index.html?ic=';
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.on('pageerror', e => ok(false, 'ページのエラー ' + e.message));
  const open = async ic => { await p.goto(U + ic); await p.waitForTimeout(1300); await p.evaluate(() => document.querySelectorAll('.ppf-ov').forEach(e => e.remove())); };
  const act = a => p.evaluate(a => window.__c8bop.act(a), a), tab = v => p.evaluate(v => document.querySelector('#tabs [data-view="' + PPBoard4.tabFor(v) + '"]').click(), v);
  // 補機の盤も一緒に進める (盤は 250 ms ごとに最大 30 秒分を計算する)
  const adv = async (sec, st = 25) => { for (let t = 0; t < sec; t += st) { await p.evaluate(st => { for (let i = 0; i < st; i++) candu6Sim().step(1, 1); }, st); await p.waitForTimeout(260); } };
  const g = k => p.evaluate(k => candu6Sim().getState()[k], k), on = (t, k) => p.evaluate(([t, k]) => document.querySelector('#' + t + 'Tab [data-bo="' + k + '"]').className, [t, k]);
  if (part !== 2) {
  await open('rated');
  // 76・86
  ok(await p.evaluate(() => { const e = document.querySelector('#azBtn'), r = e.getBoundingClientRect(); e.click(); return e.disabled && !e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) && !candu6Sim().sds1Tripped; }), '76 カバーが閉じている間は SDS1 を押せない');
  // 77
  ok(await p.evaluate(() => { const o = {}; document.querySelectorAll('.tagno,.tagplate,.tg,.tno').forEach(e => { const t = e.textContent.trim(); if (/^\d\d-\d\d$/.test(t)) (o[t] = o[t] || []).push(1); }); return Object.keys(o).filter(k => o[k].length > 1).sort().join(); }) === '31-01,33-01,34-01,37-01', '77 同じ番号は、主操作盤と系統の盤にある同じ機器だけ');
  // 82・83
  await adv(200); ok(Math.abs(await g('vacuum') - 96.3) < 1, '82 定格の真空 約 96 kPa', (await g('vacuum')).toFixed(1));
  ok(await p.evaluate(() => { const e = document.querySelector('#tbTab [data-bv="dwTank"]'); return +e.textContent; }) !== null, '83 純水タンクの窓がある'); await tab('tb'); await p.waitForTimeout(400); ok(await p.evaluate(() => +document.querySelector('#tbTab [data-bv="dwTank"]').textContent) > 50, '83 純水タンクの表示が % になっている');
  await act('gland-stop'); await adv(300); ok(await g('tgTripped') && await p.evaluate(() => /真空 低/.test(candu6Sim().events.map(e => e.msg).join())), '82 グランド蒸気を止めると真空が下がりトリップ', (await g('vacuum')).toFixed(0) + ' kPa');
  ok(await p.evaluate(() => [...document.querySelectorAll('#alarms .atile')].some(e => /復水器/.test(e.textContent) && /\by\b/.test(e.className))), '82 復水器真空 低の窓が点く');
  ok(await p.evaluate(() => [...document.querySelectorAll('#alarms .atile')].some(e => /blink/.test(e.className))), '86 確認前の警報の窓に点滅の印がある');
  await open('rated'); await adv(50); await act('cp-stop-1'); await act('cp-stop-2'); await adv(1000); ok(await g('feedPumps') === 0 && await g('sds1Tripped'), '82 復水ポンプを全部止めると、脱気器が下がって給水が止まり SDS1', await g('sds1Cause'));
  // 79
  await tab('nis'); await p.waitForTimeout(400); const lit = await p.evaluate(() => ['a0L', 'a1L', 'a2L', 'a4L', 'a5L', 'a6L', 'a7L'].filter(k => document.querySelector('#safTab [data-bo="' + k + '"]').classList.contains('on')).join()); ok(lit === 'a5L', '79 作動させた信号だけが点く', lit);
  }
  if (part !== 1) {
  // 84
  await open('hotStandby'); await p.evaluate(() => { const s = candu6Sim(); s.setPowerSet(0.12); }); await act('avr-off'); await act('sync-on'); await adv(1500, 90); await p.evaluate(() => { const s = candu6Sim(); s.tgReset(); s.setSpeedTarget(1800); s.setAccel(10); }); await adv(900, 90); ok(Math.abs(await g('rpm') - 1800) < 9, '84 1,800 rpm に着いた', (await g('rpm')).toFixed(0)); await p.evaluate(() => { const s = candu6Sim(); if (Math.abs(s.rpm - 1800) < 9) document.querySelector('#cbOn').click(); }); ok(!await g('brk') && await p.evaluate(() => /励磁/.test(candu6Sim().events.slice(-1)[0].msg)), '84 主操作盤の遮断器も AVR なしでは入らない'); await act('avr-on'); await p.waitForTimeout(400); await p.evaluate(() => candu6Act.cbOn(candu6Sim())); ok(await g('brk'), '84 AVR を入れると入る');
  // 86 保存・初期条件
  await open('rated'); await act('mu-start-1'); await act('gland-stop'); await p.evaluate(() => { document.querySelector('#saveOpenBtn').click(); document.querySelector('#saveModal [data-sw="save"][data-i="2"]').click(); document.querySelector('#saveCloseBtn').click(); }); await p.evaluate(() => document.querySelector('.icbtn[data-ic="cold"]').click()); await p.waitForTimeout(700);
  ok(await p.evaluate(() => { const m = __c8bop.M; return !m.lube.run && !m.avr && !__c8bop.fc.state.cond.cw.some(c => c.run) && !candu6Sim().cwOn && candu6Sim().avrOk === false; }), '86 冷態を選ぶと補機も止まった状態');
  await p.evaluate(() => { document.querySelector('#saveOpenBtn').click(); document.querySelector('#saveModal [data-sw="load"][data-i="2"]').click(); }); await p.waitForTimeout(400); ok(await p.evaluate(() => { const m = __c8bop.M; return m.lube.run && !m.gland.run && __c8bop.fc.state.mu[0].run && candu6Sim().n > 0.3; }), '86 読込で補機の状態も戻る');
  // 80・81 ボタン
  await open('cold'); await tab('pri'); await p.waitForTimeout(300); ok(/\bon\b/.test(await on('saf', 'gssS')), '80 冷態は「投入」が点く'); await p.click('#safTab [data-bact="gss-rel"]'); await p.waitForTimeout(400); ok(/blink/.test(await on('saf', 'gssR')), '80 解除の途中は「解除」が点滅');
  await p.evaluate(() => { candu6Sim().modPoison = 0.5; });   // 解除の途中。1 に近いままだと、確かめる前に投入が終わることがある
  await p.click('#safTab [data-bact="gss-set"]'); await p.waitForTimeout(400); ok(/blink/.test(await on('saf', 'gssS')) && /\bon\b/.test(await on('saf', 'poiOn')), '80 投入の途中は「投入」が点滅し、毒物の添加が入る'); await p.click('#safTab [data-bact="poi-off"]'); await p.waitForTimeout(400); ok(/\bon\b/.test(await on('saf', 'poiOff')), '81 毒物の添加を止められる');
  // 冷態からの復水系: 復水ポンプが空引きで止まらない
  await p.evaluate(() => ['cwD1', 'cwD2', 'cwD3'].forEach(v => candu6Sim().valveCmd(v, true)));   // 冷態は循環水ポンプの吐出弁も閉まっている (配管操作で開ける)
  for (const a of ['auxst-open', 'vb-close', 'cw-start-1', 'cw-start-2', 'cp-start-1', 'lube-start', 'ehc-start']) await act(a); await adv(60); await act('vp-start'); await act('gland-start'); await adv(1500, 30);
  const h = await p.evaluate(() => { const f = __c8bop.fc.state; return [f.cp[0].run, f.hw.level, f.da.level, candu6Sim().vacuum]; }); ok(h[0] && h[3] > 90, '82 冷態から復水ポンプが動き続け、真空が上がる', h.map(x => typeof x === 'number' ? x.toFixed(1) : x).join(' '));
  }
  await b.close();
}
(async () => { if (mode === 'calc1' || mode === 'all' || mode === 'calc') calc1(); if (mode === 'calc2' || mode === 'all' || mode === 'calc') calc2(); if (mode === 'ui' || mode === 'all') await ui(); if (mode === 'ui1') await ui(1); if (mode === 'ui2') await ui(2); console.log(ng ? 'NG ' + ng : 'すべて ok'); process.exit(ng ? 1 : 0); })();
