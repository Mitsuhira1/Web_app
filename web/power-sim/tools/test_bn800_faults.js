/* 4号機 BN-800: 2026-12-23 に直した不具合 10 件の試験。画面の試験はサーバー(web を 8400)が要る。
 * node tools/test_bn800_faults.js [calc|ui] */
const path = require('path'), R = path.join(__dirname, '..');
let ng = 0; const ok = (c, m, v) => { if (!c) ng++; console.log((c ? 'ok ' : 'NG ') + m + (v !== undefined ? ' … ' + v : '')); };
const mode = process.argv[2] || 'all';
function calc() {
  require(R + '/js/plants/faults.js');
  const B = require(R + '/js/plants/engine-bn800.js');
  const hold = s => { if (!s._mv && (s.rs > 0.6 || s.rs < 0.4)) s._mv = s.rs > 0.6 ? 1 : -1; if (s._mv) { if ((s.rs - 0.5) * s._mv <= 0) { s._mv = 0; s.commandKS(s.ks); } else s.commandKS(s._mv > 0 ? 1 : 0); } };
  const run = (s, sec, f) => { for (let i = 0; i < sec; i++) { if (f) f(s); s.step(1, 1); } };
  const mk = ic => B.createSimulator(ic || 'rated');
  let s, a, b;
  // 崩壊熱
  s = mk(); run(s, 60); s.scram('x'); run(s, 3600); ok(s.decayFrac > 0.010 && s.decayFrac < 0.016, '崩壊熱 停止 1 時間後 1.0〜1.6 %', (s.decayFrac * 100).toFixed(2));
  // 2 停止後の給水・炉入口 Na
  ok(s.feedFlow > 5 && s.tCold < 380, '停止 1 時間後、給水「自動」が崩壊熱の分を送り、炉入口 Na が 380 ℃ より下', s.feedFlow.toFixed(0) + ' kg/s ' + s.tCold.toFixed(0) + ' ℃');
  a = s.tCold; run(s, 7200); ok(Math.abs(s.tCold - 370) < 6, '停止 3 時間後の炉入口 Na は約 370 ℃ で落ち着く', s.tCold.toFixed(1));
  // 9 部分負荷
  s = mk(); let l = 880, lo = 99, hi = 0, al = 0;
  while (l > 280) { l -= 50; if (l < 430 && s.feedOn > 1) s.feedPumps(1); s.setLoad(l); run(s, 600, hold); }
  run(s, 5400, x => { hold(x); lo = Math.min(lo, x.steamP); hi = Math.max(hi, x.steamP); if (x.alarms.STEAM_P_LO) al++; });
  ok(lo > 12.6 && hi < 14.4 && !al, '280 MW 保持で主蒸気圧が 12.6〜14.4 MPa', lo.toFixed(2) + '〜' + hi.toFixed(2)); ok(Math.abs(s.elec - s.loadSet) < 10, '出力が負荷設定に合う', s.elec.toFixed(0) + '/' + s.loadSet);
  // 3 RB
  [['MCP-2 1 台停止', x => x.pump2Stop(2), 0.62], ['給水ポンプ 1 台停止', x => x.feedPumps(1), 0.6], ['MCP-1 1 台停止', x => x.pumpStop(0), 0.68]].forEach(q => {
    s = mk(); run(s, 60); q[1](s); run(s, 1800, hold);
    ok(!s.azActive && s.n < q[2] && s.events.some(e => e.code === 'AP'), q[0] + ' で RB が働き、EP にならない', (s.n * 100).toFixed(0) + ' %');
  });
  // 4 MCP 停止の警報
  s = mk(); run(s, 10); s.pumpStop(1); run(s, 1500, hold); ok(s.alarms.PUMP_TRIP && s.pumpRpm[1] < 50, 'MCP が止まりきっても警報が点いたまま', s.pumpRpm[1].toFixed(0) + ' rpm');
  s.pumpStart(1); run(s, 5); ok(!s.alarms.PUMP_TRIP, '起動すると警報が消える'); s = mk('cold'); run(s, 5); ok(!s.alarms.PUMP_TRIP, '冷態 (起動前) では点かない');
  // 5 ドレン・充填・隔離の復旧
  s = mk('cold'); run(s, 5); ok(s.loop2Drain(1), 'ドレンできる'); run(s, 1300); ok(s.loop2Drain_[1] >= 1, 'ドレン完了');
  s.pump2Start(1); ok(!s.pump2On[1], '空のループの MCP-2 は起動できない'); s.loop2Fill(1); run(s, 1300); ok(s.loop2Drain_[1] === 0, '充填で満水に戻る'); s.pump2Start(1); ok(s.pump2On[1], '充填の後は MCP-2 を起動できる');
  s = mk(); run(s, 30); s.sgIsolate(0); run(s, 1800, hold); s.sgRestore(0); s.pump2Start(0); s.pump2Speed(0, 1000); run(s, 3600, hold); ok(!s.sgIsolated[0] && s.qSgLoop[0] > 200, '隔離した SG を戻せる', s.qSgLoop[0].toFixed(0) + ' MW');
  s = mk(); s.injectFault({ type: 'sg.leak', target: 0, value: 1 }); run(s, 900, hold); s.sgIsolate(0); s.h2Sg[0] = Math.max(s.h2Sg[0], 0.5); s.sgRestore(0); ok(s.sgIsolated[0], '水素が 0.3 ppm を超えている間は戻せない');
  // 6 カバーガス
  s = mk(); run(s, 10); a = s.coverGas; s.arVent = true; run(s, 600); b = s.coverGas; ok(b < a - 0.009 && b > a - 0.015, 'Ar 放出 10 分で約 12 kPa 下がる', (a * 1000).toFixed(1) + '→' + (b * 1000).toFixed(1));
  s.arVent = false; run(s, 60); ok(Math.abs(s.coverGas - b) < 0.0005, '閉めると止まる'); s.arSup = true; run(s, 3000); ok(s.coverGas > 0.078 && s.coverGas < 0.083, '補給は約 80 kPa まで', (s.coverGas * 1000).toFixed(1));
  s = mk(); s.arVent = true; run(s, 6000); ok(s.coverGas > -0.002, '大気圧より下がらない', (s.coverGas * 1000).toFixed(1));
  // 7 温度計のずれ
  s = mk(); s.injectFault({ type: 'sensor', channel: 'tout', mode: 'bias', value: 40 }); run(s, 120); ok(s.alarms.T_OUT_HI && s.alarms.T_OUT_HIHI && !s.azActive, '温度計が +40 ℃ ずれると警報が出る。EP は出ない (3 つの検出器の 2 つ以上)', s.getState().tOut.toFixed(0));
  // 10 冷態の最初の記録
  s = mk('cold'); run(s, 30); ok(!s.events.some(e => /浮遊棒/.test(e.msg)), '冷態の始めに「浮遊棒 落下」が出ない');
  // 給水全停止
  { let hi = 0; s = mk(); run(s, 60); s.setCW(false); for (let i = 0; i < 3600; i++) { s.step(1, 1); hi = Math.max(hi, s.steamP); } ok(hi < 16.3 && s.steamP > 14.5 && s.vacuum < 5, '循環水が切れたままでも、安全弁で 16 MPa 付近に収まる', hi); }
  s = mk(); run(s, 60); s.feedPumps(0); run(s, 900, hold); ok(s.azActive, '給水全停止を放置すると EP で止まる');
}
async function ui() {
  const { chromium } = require('playwright'), U = 'http://127.0.0.1:8400/power-sim/bn800/index.html?ic=';
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.on('pageerror', e => ok(false, 'ページのエラー ' + e.message));
  const open = async ic => { await p.goto(U + ic); await p.waitForTimeout(1500); await p.evaluate(() => document.querySelectorAll('.ppf-ov').forEach(e => e.remove())); };
  const act = a => p.evaluate(a => window.__b7bop.act(a), a);
  const tab = v => p.evaluate(v0 => { const v = PPBoard4.tabFor(v0), e = [...document.querySelectorAll('#tabs [data-view],.dcs-tab,[data-tab]')].find(e => (e.dataset.view || e.dataset.tab) === v || e.textContent.trim() === v); e.click(); }, v);
  await open('rated');
  const lit = sel => p.evaluate(s => [...document.querySelectorAll(s + ' :is(.pps-row,.npr),' + s + '.npumps>div')].map(r => [...r.querySelectorAll('button')].map(b => b.classList.contains('on') ? (b.classList.contains('blink') ? 'B' : '1') : '0').join('')).join(), sel);
  ok(await lit('#ahxOps') === '01,01', '停止中の AHX は「停止」が光る', await lit('#ahxOps'));
  await p.click('#ahxOps button'); await p.waitForTimeout(400); ok(/^1/.test(await lit('#ahxOps')), '起動すると「起動」が光る', await lit('#ahxOps'));
  await p.evaluate(() => bn800Sim().pumpStop(0)); await p.waitForTimeout(700); ok(/^0B/.test(await lit('#p1Ops')), '惰性で回っている間は「停止」が点滅', await lit('#p1Ops'));
  await p.evaluate(() => { for (let i = 0; i < 1500; i++) bn800Sim().step(1, 1); }); await p.waitForTimeout(500); ok(/^01,1/.test(await lit('#p1Ops')), '止まりきると「停止」が光る', await lit('#p1Ops'));
  ok(await p.evaluate(() => { const e = document.querySelector('#azBtn'), r = e.getBoundingClientRect(); e.click(); return e.disabled && !e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) && !bn800Sim().azActive; }), 'カバーを開ける前は EP のボタンが押せない');
  const y0 = await p.evaluate(() => document.querySelector('#azReset').getBoundingClientRect().left);
  await p.click('#azCover'); await p.waitForTimeout(200); ok(await p.isEnabled('#azBtn'), 'カバーを開けると押せる'); ok(Math.abs(await p.evaluate(() => document.querySelector('#azReset').getBoundingClientRect().left) - y0) < 1, '「EP 復帰」の位置は動かない');
  // 点滅の間も印が残る
  const seen = await p.evaluate(async () => { const s = new Set(); for (let i = 0; i < 30; i++) { s.add([...document.querySelectorAll('#alarms>.atile')].find(e => /MCP/.test(e.textContent)).className); await new Promise(r => setTimeout(r, 50)); } return [...s]; });
  ok(seen.length === 1 && /blink/.test(seen[0]), '確認前の警報の印は消えない', seen.join('/')); await p.click('#almAck'); await p.waitForTimeout(800);
  ok(!/blink/.test(await p.evaluate(() => [...document.querySelectorAll('#alarms>.atile')].find(e => /MCP/.test(e.textContent)).className)), '「確認」で点滅が止まる');
  // 保存・初期条件
  await act('gland-stop'); await act('ct-off-1'); await act('ar-vent-open'); await p.evaluate(() => { document.querySelector('#saveOpenBtn').click(); document.querySelector('#saveModal [data-sw="save"][data-i="2"]').click(); document.querySelector('#saveCloseBtn').click(); });
  await p.evaluate(() => document.querySelector('.icbtn[data-ic="cold"]').click()); await p.waitForTimeout(700);
  ok(await p.evaluate(() => { const m = __b7bop.M; return !m.lube.run && !m.avr && m.drainOpen && !m.ct[0].on && !__b7bop.fc.state.cond.cw.some(c => c.run) && !bn800Sim().cwOn; }), '初期条件「冷態」で補機も止まった状態になる');
  await p.evaluate(() => { document.querySelector('#saveOpenBtn').click(); document.querySelector('#saveModal [data-sw="load"][data-i="2"]').click(); }); await p.waitForTimeout(400);
  ok(await p.evaluate(() => { const m = __b7bop.M; return m.lube.run && !m.gland.run && m.ct[0].on && !m.ct[1].on && (bn800Sim().arVent || bn800Sim().pvGo('arVntV') === 1) && __b7bop.fc.state.cond.cw.some(c => c.run) && bn800Sim().n > 0.3; }), '読込で補機の状態も戻る');
  // ドレン・充填のボタン
  await open('cold'); await tab('saf'); await act('sec-drain-0'); await p.waitForTimeout(500);
  const bl = k => p.evaluate(k => { const e = document.querySelector('#priTab [data-bo="' + k + '"]'); return (e.classList.contains('on') ? 'on' : '') + (e.classList.contains('blink') ? ' blink' : ''); }, k);
  ok(await bl('sdr0') === 'on blink', 'ドレンの途中は「ドレン」が点滅', await bl('sdr0')); await p.evaluate(() => { for (let i = 0; i < 1300; i++) bn800Sim().step(1, 1); }); await p.waitForTimeout(400); ok(await bl('sdr0') === 'on' && await bl('sfl0') === '', 'ドレン完了で点灯');
  await p.evaluate(() => document.querySelector('[data-bact="sec-fill-0"]').click()); await p.waitForTimeout(400); ok(await bl('sfl0') === 'on blink' && await bl('sdr0') === '', '充填の途中は「充填」が点滅', await bl('sfl0'));
  await b.close();
}
(async () => { if (mode !== 'ui') calc(); if (mode !== 'calc') await ui(); console.log(ng ? 'NG ' + ng : 'すべて ok'); process.exit(ng ? 1 : 0); })();
