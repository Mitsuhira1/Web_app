#!/usr/bin/env node
'use strict';
// 起動・停止の途中(js/drive.js): ボタンを連打しても、位置が飛ばない・二重に数えない・値が壊れない・指令が残る(2026-12-26)
// 使い方: node tools/test_drive.js [号機…]
const fs = require('fs'), path = require('path'), vm = require('vm'), BASE = path.resolve(__dirname, '..');
const sb = { console, Math, Number, String, Array, Object, Boolean, Date, JSON, isFinite, isNaN, parseFloat, parseInt, Intl, Set, Map, WeakMap };
sb.window = sb; sb.globalThis = sb;
['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/plants/holdpoint.js', 'js/nuke-inst.js', 'js/bop-common.js', 'js/plants/engine-pwr.js', 'js/plants/engine-bwr.js', 'js/plants/engine-steam.js', 'js/plants/engine-gtcc.js', 'js/plants/engine-hydro.js',
  'js/plants/engine-bn800.js', 'js/plants/engine-candu6.js', 'js/plants/engine-vver1200.js', 'js/plants/engine-gthtr300.js', 'js/pwr-bop.js', 'js/bwr-bop.js', 'js/steam-bop.js', 'js/gtcc-bop.js', 'js/hydro-bop.js', 'js/drive.js', 'js/motor-bus.js']
  .filter(f => fs.existsSync(path.join(BASE, f))).forEach(rel => vm.runInNewContext(fs.readFileSync(path.join(BASE, rel), 'utf8'), sb, { filename: rel }));
let ng = 0; const ok = (c, m) => { if (!c) { console.log('NG ' + m); ng++; } return c; };
const DR = sb.PPDrive;
const PL = { pwr: ['PowerPlantSimPWR', 'PwrBOP'], bwr: ['PowerPlantSimBWR', 'BwrBOP'], steam: ['PowerPlantSimSteam', 'SteamBOP'], gtcc: ['PowerPlantSimGTCC', 'GtccBOP'], hydro: ['PowerPlantSimHydro', 'HydroBOP'],
  bn800: ['PowerPlantSimBN800'], candu6: ['PowerPlantSimCANDU6'], vver1200: ['PowerPlantSimVVER1200'], gthtr300: ['PowerPlantSimGTHTR'] };
function mk(k) {
  const E = sb[PL[k][0]], sim = (E.createSimulator || E.createSteamSimulator || E.createHydroSimulator)('rated');
  return PL[k][1] ? new sb[PL[k][1]][PL[k][1]](sim, 'rated') : sim;
}
// 数でなくなった値(NaN・無限大)を探す
function bad(o, p, seen, d) {
  if (typeof o === 'number') return o !== o ? p : null;
  if (!o || typeof o !== 'object' || seen.has(o) || d > 7) return null; seen.add(o);
  for (const i of Object.keys(o)) { const r = bad(o[i], p + '.' + i, seen, d + 1); if (r) return r; } return null;
}
// 号機の側が指令を戻してよい物: ターニング(回転中は外れる)・排水ポンプ(水位で自動)・余熱除去(1 次圧が高いと入らない)
const AUTO = /^(tgear|sump\d|rhr)$/;
const only = process.argv.slice(2);
Object.keys(PL).filter(k => !only.length || only.includes(k)).forEach(k => {
  const list = DR.DEV[k].filter(d => 'mvc'.includes(d.kind)); let n = 0, n0 = ng;
  list.forEach(d => {
    const b = mk(k); let r; b.step(0.1, 1);
    try { r = d.r(b); } catch (e) { r = null; }
    if (!ok(r, `${k} ${d.k}: 指令の場所が見つからない`)) return;
    n++;
    const on0 = r[0][r[1]], set = v => { const q = d.r(b); q[0][q[1]] = d.kind === 'c' ? (v ? Math.max(1, on0 | 0) : 0) : typeof on0 === 'number' ? +v : v; };
    const get = () => { const q = d.r(b), p = Object.getOwnPropertyDescriptor(q[0], q[1]); if (p && p.get) return 'getter'; return q[0][q[1]]; };
    let kept = 0, tot = 0;
    // 0.1 秒ごとに 200 回(20 秒)押し続ける
    for (let i = 0; i < 200; i++) {
      const v = i % 2 === 0 ? !on0 : !!on0; set(v); b.step(0.1, 1);
      const g = get(); if (g === 'getter') { ok(false, `${k} ${d.k}: 計算に見せる値が残ったまま`); return; }
      tot++; if (!!g === v) kept++;
    }
    ok(AUTO.test(d.k) || kept === tot || kept <= tot / 2 + 1, `${k} ${d.k}: 連打の途中で指令が消える ${kept}/${tot}`);   // 半分以下 = 起動の条件が無くて入らない
    // 止めて(閉めて)落ち着かせる → 入れてすぐは途中、時間が過ぎたら終わる
    set(false); for (let i = 0; i < 400; i++) b.step(0.5, 1);
    if (!get()) {
      ok(DR.look(b, d)[1] === false, `${k} ${d.k}: 止めて 200 秒たっても途中のまま`);
      set(true); b.step(0.1, 1); if (get()) { ok(DR.look(b, d)[1] === true, `${k} ${d.k}: 入れた直後に途中にならない(一瞬で変わる)`);
        for (let i = 0; i < 160; i++) b.step(0.5, 1); if (get()) ok(DR.look(b, d)[1] === false, `${k} ${d.k}: 入れて 80 秒たっても途中のまま`); }
    }
    const w = bad(b, '', new Set(), 0); ok(!w, `${k} ${d.k}: 数でない値 ${w}`);
  });
  console.log(`${ng === n0 ? 'ok' : 'NG'} ${k}: ${n} 台`);
});
// 途中の計算そのもの(道具だけで): 位置は 1 刻みで決まった量しか動かない・85% まで「止まっている」と見せる・押し直しても続きから動く
{
  let seen = []; const o = { run: false, t: 0 }, L = [{ k: 'x', r: b => [b, 'run'], kind: 'm', t: 10 }];
  const st = dt => { const T = DR.begin(o, L); seen.push(o.run); o.t += dt; DR.end(o, L, T, dt); };
  st(0.1); o.run = true; for (let i = 0; i < 80; i++) st(0.1); ok(!seen.some(x => x), '8 秒(80%)まで、計算には停止に見える'); for (let i = 0; i < 8; i++) st(0.1); ok(seen[seen.length - 1] === true, '85% を過ぎると計算でも運転になる');
  o.run = false; st(0.1); ok(seen[seen.length - 1] === false, '止めたらすぐ流れが切れる'); o.run = true; st(0.1); ok(DR.look(o, L[0])[1] === true && o.run === true, '押し直すと、続きから回り上がる');
  o.run = false; st(0.1); o.run = true; o.run = false; o.run = true; o.run = false; st(0.1); ok(o.run === false, '同じ刻みの間に何度押しても、最後の指令だけが残る');
  console.log('道具の計算 済み');
}
console.log(ng ? 'NG ' + ng + ' 件' : 'すべて ok'); process.exit(ng ? 1 : 0);
