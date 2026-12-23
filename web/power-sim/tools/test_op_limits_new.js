// 5号機 CANDU 6・6号機 VVER-1200: 負荷変化率と昇温・降温率の監視 (js/op-limits.js)
const fs = require('fs'), vm = require('vm'), B = __dirname + '/../js/';
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok ' : 'NG ') + m); if (!c) bad++; };
const mk = (f, n) => { const sb = { console, Math, Date, JSON }; sb.window = sb; sb.globalThis = sb; vm.createContext(sb);
  ['plants/faults.js', 'plants/holdpoint.js', 'plants/engine-' + f + '.js', 'op-limits.js'].forEach(x => vm.runInContext(fs.readFileSync(B + x, 'utf8'), sb, { filename: x })); return sb[n]; };
const V = mk('vver1200', 'PowerPlantSimVVER1200'), C = mk('candu6', 'PowerPlantSimCANDU6');
const n = s => s.events.filter(e => e.code === 'OPLIM').map(e => e.msg);
const run = (s, t) => { for (let i = 0; i < t; i++) s.step(1); return s; };
for (const [nm, E, slow, tgt] of [['6号機', V, 0.8, 900], ['5号機', C, 1.0, 550]]) {
  let s = run(E.createSimulator('rated'), 900); ok(n(s).length === 0, nm + ' 定格のままでは出ない');
  s = run(E.createSimulator('rated'), 100); s.setLoadRate(20); s.tgTrip('試験'); run(s, 300); ok(n(s).length === 0, nm + ' タービントリップでは出ない');
}
// 監視の中身は、決まった動きの偽の炉で確かめる
const fake = (key, f) => { const sb = mk('vver1200', 'PPOpLimits'); void sb; const g = { console, Math }; g.window = g; vm.createContext(g);
  function S() { this.t = 0; this.events = []; } S.prototype._event = function (c, m) { this.events.push({ code: c, msg: m }); }; S.prototype.step = function (h) { this.t += h; return f(this.t); };
  g[key] = { Simulator: S }; vm.runInContext(fs.readFileSync(B + 'op-limits.js', 'utf8'), g); return new S(); };
const on = mw => ({ brk: true, elecMW: mw, powerFrac: 1, tIn: 300 }), off = T => ({ brk: false, elecMW: 0, powerFrac: 0, tIn: T });
const VK = 'PowerPlantSimVVER1200', CK = 'PowerPlantSimCANDU6';
const N = (k, f, t) => n(run(fake(k, f), t));
const ramp = (r, a) => t => on(a - Math.min(400, Math.max(0, t - 120) * r / 60));
ok(N(VK, ramp(55, 1200), 900).length === 0 && /超過/.test(N(VK, ramp(120, 1200), 300)[0]), '6号機 55 MW/分は可、120 MW/分は超過');
ok(N(CK, ramp(75, 728), 600).length === 0 && /超過/.test(N(CK, ramp(160, 728), 300)[0]), '5号機 75 MW/分は可、160 MW/分は超過');
ok(N(VK, t => off(60 + t * 19 / 3600), 7200).length === 0 && /昇温/.test(N(VK, t => off(60 + t * 25 / 3600), 7200)[0]), '6号機 昇温 19 ℃/h は可、25 ℃/h は逸脱');
ok(N(VK, t => off(290 - t * 29 / 3600), 7200).length === 0 && /降温/.test(N(VK, t => off(290 - t * 40 / 3600), 7200)[0]), '6号機 降温 29 ℃/h は可、40 ℃/h は逸脱');
ok(N(CK, t => off(60 + t * 2.7 / 60), 3000).length === 0 && /昇温/.test(N(CK, t => off(60 + t * 3.2 / 60), 3000)[0]), '5号機 昇温 2.7 ℃/分は可、3.2 ℃/分は逸脱');
ok(N(VK, t => Object.assign(off(290 - t * 60 / 3600), { sgtrKgS: 20 }), 3600).length === 0, '漏えい中の冷却は数えない');
process.exit(bad ? 1 : 0);
