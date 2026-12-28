#!/usr/bin/env node
'use strict';
/* 押した機器が一瞬で変わらないかの検査(計算だけ・速い。2026-12-27 ユーザーの指示「瞬間で起動するのは例外なく絶対NG」)
 *   node tools/test_ramp.js [号機…] [--ic rated] [--only 名前] [--part 0/4]
 * 2・3・8〜10号機の補機盤のボタンと js/drive.js の表の機器を 1 つずつ動かし、0.1 秒ごとに計算の全部の値を見る。
 * 60 秒の間の変わりの 4 割より多くが 1 回(0.1 秒)で変わった値を「一瞬」とする。主操作盤・1・4〜7号機は tools/test_ramp_browser.js。 */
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

const arg = process.argv.slice(2), opt = n => arg.includes(n) ? arg[arg.indexOf(n) + 1] : null, IC = opt('--ic') || 'rated', ONLY = opt('--only'), PART = opt('--part') && opt('--part').split('/');
const mkic = k => { const E = sb[PL[k][0]], sim = (E.createSimulator || E.createSteamSimulator || E.createHydroSimulator)(IC); return PL[k][1] ? new sb[PL[k][1]][PL[k][1]](sim, IC) : sim; };
const flat = (o, p, out, d, seen) => { if (typeof o === 'number') { if (isFinite(o)) out[p] = o; } else if (o && typeof o === 'object' && d < 8 && !seen.has(o)) { seen.add(o); for (const k in o) if (!SKIP.test(k)) flat(o[k], p ? p + '.' + k : k, out, d + 1, seen); } return out; };
// 量でない物: 時刻・数える値・位相・設定(目標・指令)・記録
const SKIP = /^(kin|apRate|apRef|az1Ref|scrP|_bnWarm|_pw|bypQ|csdvQ|bruKQ|setback|revPowerS|msivLinesOpen|_fseq|srv|xvT|countTime|irmRange|pctScale|orifice|bpvMan|recircLoopsRunning|msivTripN|msivShut|pumpsCommanded|pumpsRunning|pumpsRunningEff|precoolFans|bw|repS|mfwSetFrac|maxPowerFrac|core|alarms|alarmHist|trueValues|regen|chem|cycle|limitS|sweepT|fd|repSeq|envS|loadRateMWmin|millsRunning|millsCommanded|fansRunning|feedPumpsRunning|prevGrossMW|period|logRate|_fill|_ia|_mb|_dn|feedPumps|feedOn|cleanV|effV|t|tt|time|simT|seq|rng|seed|phase|genPhaseDeg|_mb|_hist|_pvEv|events|hist|log|def|DEF|ic|snaps|rpmRef|hold|rate|yen|spent|_.*(T|S|Age|age|Prev|Cmd)|.*(Timer|_ts|Cmd|Set|Tgt|Target|SP|Ref|Count))$/;
const bacts = u => [...new Set((fs.readFileSync(path.join(BASE, u, 'index.html'), 'utf8').match(/data-bact="[a-z0-9-]+"/g) || []).map(x => x.slice(11, -1)))].filter(x => !/^(ack|alm|hist|snap|rep|fix|byp|rate|hold|alarm|repair|page|pg|undo|rewind|maint|order|flt|all-)/.test(x));
const PAIR = [['start', 'stop'], ['open', 'close'], ['on', 'off'], ['in', 'out']];
const opp = k => { for (const [a, b] of PAIR) for (const [f, t] of [[a, b], [b, a]]) { const r = new RegExp('(^|-)' + f + '(?=-|$)'); if (r.test(k)) return k.replace(r, '$1' + t); } return null; };
let bad = 0;
Object.keys(PL).filter(k => !arg.some(a => PL[a]) || arg.includes(k)).forEach(k => {
  const jobs = [];
  if (PL[k][1]) bacts(k).forEach(a => jobs.push([a, b => b.act(a), b => { const o = opp(a); if (o) b.act(o); }]));
  DR.DEV[k].filter(d => 'mvc'.includes(d.kind)).forEach(d => [1, 0].forEach(v => { const set = v => b => { const q = d.r(b); if (!q) return; const c = q[0][q[1]]; q[0][q[1]] = d.kind === 'c' ? (v ? (c | 0) + 1 : Math.max(0, (c | 0) - 1)) : typeof c === 'number' ? v : !!v; }; jobs.push([d.k + (v ? ' 入' : ' 切'), set(v), set(1 - v)]); }));
  let n = 0;
  jobs.filter((j, i) => (!ONLY || j[0].includes(ONLY)) && (!PART || i % +PART[1] === +PART[0])).forEach(([nm, go, pre]) => {
    const b = mkic(k), rd = () => flat(PL[k][1] ? { b, s: b.sim.getState ? b.sim.getState() : 0, g: b.getState ? b.getState() : 0 } : { s: b, g: b.getState() }, '', {}, 0, new Set());
    let r; try { b.step(0.1, 1); pre(b); for (let i = 0; i < 90; i++) b.step(0.5, 1); for (let i = 0; i < 5; i++) b.step(0.1, 1); } catch (e) { console.log(k + ' ' + nm + ' 誤り ' + e.message); return; }
    const mx = rd(), mn = { ...mx }, first = { ...mx }, mv = {}, at = {}, base = {}; let a = { ...mx };
    for (let i = 0; i < 10; i++) { b.step(0.1, 1); const c = rd(); for (const q in c) base[q] = Math.max(base[q] || 0, Math.abs(c[q] - a[q]) || 0); a = c; }
    const scr = () => { const e = b.sim || b; return !!(e.scramActive || e.scram === true || e.azActive || e.sds1Tripped || e.sds2Tripped); }; let sc = scr(), sct = 0; const syn = () => !!b.sim ? !!b.sim.synchronized || !!b.sim.breakerClosed || !!(b._tb && b._tb.state.brk) : !!(b.synchronized || b.brk); let sy = syn(), brk = 0; r = go(b); n++;
    for (let i = 0; i < 600; i++) { b.step(0.1, 1); if (syn() !== sy) { sy = !sy; brk = i || 0.1; } if (scr() !== sc) { sc = !sc; sct = i || 0.1; } const c = rd(); for (const q in c) { if (a[q] === undefined) { mx[q] = mn[q] = c[q]; continue; } const d = Math.abs(c[q] - a[q]); if (d > (mv[q] || 0)) { mv[q] = d; at[q] = i; } if (c[q] > mx[q]) mx[q] = c[q]; if (c[q] < mn[q]) mn[q] = c[q]; } a = c; }
    const L = Object.keys(mv).filter(q => { if (/sim\._?hrsg/.test(q)) return false;
      // スクラムの中性子束は、棒が入る間に即発の分がすぐ下がる(物理どおり)
      if (sct && Math.abs(at[q] - sct) < 25 && /(^|\.)(n|powerFrac|(nis|ranges)\..*|thermalFrac|(pr|ir|sr|aprm)\w*(\..*)?|totalPcm|\w*Pcm|logFlux|cps)$/.test(q)) return false;
      // 遮断器が開いた・閉じた時の電気の出力と、それだけで決まる値(所内電力・効率)は、実物でも一瞬
      if (/(MW|elec|[eE]fficiency|Eta\w*)$/.test(q) && brk && Math.abs(at[q] - brk) < 2) return false; const w = mx[q] - mn[q]; return w > 1e-6 + 0.02 * Math.max(Math.abs(mx[q]), Math.abs(mn[q])) && mv[q] > 0.4 * w && mv[q] > 3 * (base[q] || 0); });
    if (L.length) { bad++; const g = new Map(); L.forEach(q => { const w = q.replace(/^(b\.sim|b|s|g)\./, ''); if (!g.has(w)) g.set(w, `${w} ${+(+first[q] || 0).toPrecision(3)}→${+(first[q] === mn[q] ? mx[q] : mn[q]).toPrecision(3)}@${(at[q] / 10).toFixed(1)}`); });
      console.log(`${k}\t${nm}\t${typeof r === 'string' ? '(' + r + ')' : ''}\t${[...g.values()].slice(0, 14).join(' | ')}${g.size > 14 ? ' …他 ' + (g.size - 14) : ''}`); }
  });
  console.log(`== ${k}: ${n} 件を見た`);
});
console.log(bad ? '一瞬で変わる物がある操作 ' + bad : 'すべて ok'); process.exit(bad ? 1 : 0);
