// 2・3・8〜10号機のトラブル (ランダム故障) の試験 (node tools/test_trouble_plants.js)
// 号機ごとの定義が全部入れられ、ランダムではその号機の物だけが、安定した運転中に出ることを確かめる。
'use strict';
var path = require('path');
var TS = require(path.join(__dirname, '../js/trouble.js'));
var J = function (f) { return require(path.join(__dirname, '../js/plants', f)); };
var MK = {
  pwr: function () { return J('engine-pwr.js').createSimulator('rated'); },
  bwr: function () { return J('engine-bwr.js').createSimulator('rated'); },
  steam: function () { return J('engine-steam.js').createSteamSimulator('rated'); },
  gtcc: function () { return J('engine-gtcc.js').createSimulator('rated'); },
  hydro: function () { return J('engine-hydro.js').createHydroSimulator('rated'); }
};
var fails = 0;
function check(name, ok, info) { console.log((ok ? 'ok ' : 'NG ') + name + (info ? ' (' + info + ')' : '')); if (!ok) fails++; }

Object.keys(MK).forEach(function (plant) {
  var defs = TS.TROUBLES.filter(function (t) { return t.plants.indexOf(plant) >= 0; });
  check(plant + ' 定義がある', defs.length >= 4, defs.length + ' 件');
  // 1 つずつ入れて、号機が知っている故障か・計算が壊れないか
  defs.forEach(function (d) {
    var sim = MK[plant](), types = sim.faultTypes(), okT = d.faults.every(function (f) { return types.indexOf(f.type) >= 0; });
    var m = TS.createManager(sim, { plant: plant, mode: 'manual', seed: 1 }), err = null, st;
    try { m.injectNow(d.id); for (var i = 0; i < 300; i++) { st = sim.step(1, 1); m.tick(1); } } catch (e) { err = e.message; }
    var finite = st && Object.keys(st).every(function (k) { return typeof st[k] !== 'number' || isFinite(st[k]); });
    check(plant + ' ' + d.id + ' ' + d.name, okT && !err && finite && sim.getFaults().length >= 1, err || (okT ? '' : '号機に無い故障'));
  });
  // ランダム: 4 つの難易度で、その号機の物だけが出る
  [1, 2, 3, 4].forEach(function (d) {
    var sim = MK[plant](), m = TS.createManager(sim, { plant: plant, mode: 'random', difficulty: d, seed: 7 + d }), i;
    for (i = 0; i < 4000; i++) { sim.step(1, 1); m.tick(1); if (m.instances.length) break; }
    var inst = m.instances[0];
    check(plant + ' 難易度' + d + ' でランダムに出る', !!inst && inst.def.plants.indexOf(plant) >= 0, inst ? inst.id + ' ' + inst.def.name + ' t=' + i : '出ない');
  });
});
// 1号機は今までどおり、1号機の物だけ
(function () {
  var E = require(path.join(__dirname, '../js/engine.js')), sim = E.createSimulator('rbmk1000', 'rated');
  var m = TS.createManager(sim, { mode: 'manual', seed: 3 }), ids = {};
  for (var k = 0; k < 400; k++) ids[m._randomTroubleId()] = 1;
  check('1号機 ランダムは1号機の物だけ', Object.keys(ids).every(function (id) { return TS.TROUBLE_BY_ID[id].plants.indexOf('rbmk1000') >= 0; }), Object.keys(ids).join(','));
})();
console.log(fails ? ('NG ' + fails + ' 件') : 'すべて ok');
process.exit(fails ? 1 : 0);
