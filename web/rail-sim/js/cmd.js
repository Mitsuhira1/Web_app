/* 指令員の操作。盤と卓の操作は、全部ここの表を通して計算(world)へ入れる。
 * 1人の時はその場で行う。マルチプレイの時は、同じ操作を同じ時刻に全員の計算へ入れる(js/mp.js)。
 * 渡す物は文字・数・真偽だけ。列車の予定(trip)は番号 u で渡す(列車番号は、入換で重なることがある)。画面には触らない */
(function (root) {
  'use strict';
  var node = typeof module === 'object' && module.exports, own = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  /* 担当。lead=指令長は全部できる。watch=見学は何もできない */
  var ROLES = { lead: '指令長', train: '列車指令', route: '進路担当', gear: '設備担当', watch: '見学' };
  var T = {   // 渡す物の種類ごとの確かめ
    trip: function (w, v) { var p = Number.isInteger(v) && byU(w, v); return !!p && p.type !== '入換'; }, sig: function (w, v) { return typeof v === 'string' && own(w.g.signals, v); }, exit: function (w, v) { return typeof v === 'string' && own(w.g.exits, v); },
    pt: function (w, v) { return typeof v === 'string' && own(w.il.pt, v) && own(w.mode, +v.slice(0, 2) - 1); }, st: function (w, v) { return Number.isInteger(v) && v >= 0 && v < w.L.stations.length; }, ist: function (w, v) { return T.st(w, v) && own(w.mode, v); }, gap: function (w, v) { return Number.isInteger(v) && v >= 0 && v < w.L.stations.length - 1; },
    feed: function (w, v) { return !!w.feed && Number.isInteger(v) && !!w.feed[v]; }, bool: function (w, v) { return typeof v === 'boolean'; }, trk: function (w, v) { return typeof v === 'string' && v.length < 12; }, time: function (w, v) { return Number.isInteger(v) && v > w.il.now - 60 && v < w.il.now + 10800; }, no: function (w, v) { return typeof v === 'string' && v.length < 24; }
  };
  var of = function () { var a = [].slice.call(arguments); return function (w, v) { return a.indexOf(v) >= 0; }; };
  function byU(w, u) { return w.trips.filter(function (p) { return p.u === u; })[0]; }
  /* 名前: [担当, 渡す物, すること, 記録の文] */
  var C = {
    setRoute: ['route', [T.sig, T.exit], function (w, a) { return w.setRoute(a[0], a[1]); }, function (w, a) { return w.sigName(a[0]) + ' › ' + w.g.exits[a[1]].label + ' 設定'; }],
    clearRoute: ['route', [T.sig], function (w, a) { return w.clearRoute(a[0]); }, function (w, a) { return w.sigName(a[0]) + ' 解除'; }],
    setMode: ['route', [T.ist, of('PRC', 'C', '駅')], function (w, a) { return w.setMode(a[0], a[1]); }, function (w, a) { return w.L.stations[a[0]].name + ' ' + (a[1] === 'C' ? '中央' : a[1]) + '扱い'; }],
    pointCmd: ['route gear', [T.pt, of('N', 'R', 'C')], function (w, a) { return w.pointCmd(a[0], a[1]); }, function (w, a) { return w.ptName(a[0]) + ' ' + { N: '定位', R: '反位', C: '単独解除' }[a[1]]; }],
    crank: ['gear', [T.pt, of('N', 'R', 'off')], function (w, a) { return w.crank(a[0], a[1]); }, function (w, a) { return w.ptName(a[0]) + ' 手回し ' + { N: '定位', R: '反位', off: '終了' }[a[1]]; }],
    dispatch: ['gear', [of('pt', 'lamp', 'tc'), T.no], function (w, a) { return w.dispatch(a[0], a[1]); }, function (w, a) { return (a[0] === 'pt' ? w.ptName(a[1]) : a[0] === 'tc' ? w.tcName(a[1]) : w.sigName(a[1])) + ' 保守出動'; }, function (w, a) { return own(a[0] === 'pt' ? w.il.pt : a[0] === 'tc' ? w.il.tc : w.il.sig, a[1]); }],
    inspect: ['gear', [T.feed], function (w, a) { return w.inspect(a[0]); }, function (w, a) { return w.L.feed[a[0]].name + ' 点検手配'; }],
    powerOn: ['gear', [T.feed], function (w, a) { return w.powerOn(a[0]); }, function (w, a) { return w.L.feed[a[0]].name + ' 送電'; }],
    powerOff: ['gear', [T.feed], function (w, a) { return w.powerOff(a[0]); }, function (w, a) { return w.L.feed[a[0]].name + ' 停電'; }],
    cmd: ['train', [T.no, of('resume', 'pass', 'stop')], function (w, a) { return w.cmd(a[0], a[1]); }, function (w, a) { return a[0] + ' ' + { resume: '運転再開', pass: w.L.atc ? '確認扱い' : '停止信号越え', stop: '直ちに停止' }[a[1]]; }],
    resumeAll: ['train', [], function (w) { return w.resumeAll(); }, function () { return '一斉 運転再開'; }, function (w) { return !!w.resumeAll; }],
    allStop: ['train route gear', [T.bool], function (w, a) { w.allStop(a[0]); return null; }, function (w, a) { return '全列車 停止手配' + (a[0] ? '' : ' 解除'); }],
    tsr: ['train', [T.gap, T.no, T.no], function (w, a) { var r = a[1].split('').map(function (d) { return w.setTsr(a[0], d, +a[2]); }); return r.every(Boolean) ? r[0] : null; }, function (w, a) { return w.L.stations[a[0]].name + '—' + w.L.stations[a[0] + 1].name + ' ' + w.lkName(a[0], a[1], 3) + ' 徐行' + (+a[2] ? ' ' + a[2] + 'km/h' : ' 解除'); }, function (w, a) { return a[1].length > 0 && a[1].split('').every(function (d, i, l) { return l.indexOf(d) === i && w.lkAll(a[0]).indexOf(d) >= 0; }) && [0].concat(w.L.rule.tsr || [45, 25, 70]).map(String).indexOf(a[2]) >= 0; }],
    hold: ['train', [function (w, v) { return v === -1 || T.st(w, v); }, of('R', 'L', 'RL'), T.bool], function (w, a) { // 駅の -1 は全駅
      var n = 0; a[1].split('').forEach(function (d) { (a[0] < 0 ? w.L.stations.map(function (s) { return s.i; }) : [a[0]]).forEach(function (i) { if (!!w.holds[i + d] !== a[2]) { w.setHold(i, d, a[2]); n++; } }); }); return n ? null : a[2] ? '抑止中です' : '抑止していません';
    }, function (w, a) { return (a[0] < 0 ? '全駅' : w.L.stations[a[0]].name) + ' ' + { R: '下り', L: '上り', RL: '上下' }[a[1]] + ' 抑止' + (a[2] ? '' : ' 解除'); }],
    opTrack: ['train', [T.trip, T.st, T.trk], function (w, a) { return w.opTrack(byU(w, a[0]), a[1], a[2]); }, function (w, a) { return no(w, a[0]) + ' ' + st(w, a[1]) + ' ' + w.tk(a[2]) + ' へ変更'; }],
    opOrder: ['train', [T.trip, T.st, T.trip], function (w, a) { return w.opOrder(byU(w, a[0]), a[1], byU(w, a[2])); }, function (w, a) { return st(w, a[1]) + ' ' + no(w, a[0]) + ' を ' + no(w, a[2]) + ' より先発'; }],
    opHold: ['train', [T.trip, T.st, T.bool], function (w, a) { return w.opHold(byU(w, a[0]), a[1], a[2]); }, function (w, a) { return no(w, a[0]) + ' ' + st(w, a[1]) + ' 抑止' + (a[2] ? '' : '解除'); }],
    opSwap: ['train', [T.trip, T.trip], function (w, a) { return w.opSwap(byU(w, a[0]), byU(w, a[1])); }, function (w, a) { return no(w, a[0]) + ' の車両を ' + no(w, a[1]) + ' に振替'; }],
    opNext: ['train', [T.trip, T.trip], function (w, a) { return w.opNext(byU(w, a[0]), byU(w, a[1])); }, function (w, a) { return no(w, a[0]) + ' の折返しを ' + no(w, a[1]) + ' に変更'; }],
    opTurn: ['train', [T.trip, T.st], function (w, a) { return w.opTurn(byU(w, a[0]), a[1]); }, function (w, a) { return no(w, a[0]) + ' ' + st(w, a[1]) + ' 折返し'; }],
    opCancel: ['train', [T.trip], function (w, a) { return w.opCancel(byU(w, a[0])); }, function (w, a) { return no(w, a[0]) + ' 運休'; }],
    opExtra: ['train', [T.no, T.ist, T.ist, T.time], function (w, a) { return w.opExtra(a[0], a[1], a[2], a[3]); }, function (w, a) { return '臨時 ' + a[0] + ' ' + st(w, a[1]) + '→' + st(w, a[2]); }, function (w, a) { return w.L.rule.kinds.indexOf(a[0]) >= 0; }],
    ack: ['train route gear', [], function (w) { w.ack(); return null; }, function () { return '警報確認'; }],
    off: ['', [of('equip', 'train', 'sick', 'intrude', 'body', 'wind', 'quake'), T.bool], function (w, a) { w.opt.off = Object.assign({}, w.opt.off); if (a[1]) w.opt.off[a[0]] = 1; else delete w.opt.off[a[0]]; return null; }, null]   // 起きる障害の設定。ホストだけ
  };
  function no(w, u) { var p = byU(w, u); return p ? p.no : ''; } function st(w, i) { return w.L.stations[i].name; }
  var cmd = {
    ROLES: ROLES, names: Object.keys(C),
    can: function (role, c) { return own(C, c) && (role === 'lead' || C[c][0].split(' ').indexOf(role) >= 0); },
    ok: function (w, c, a) { if (!own(C, c) || !Array.isArray(a) || a.length !== C[c][1].length) return false; return C[c][1].every(function (f, i) { return f(w, a[i]); }) && (!C[c][4] || C[c][4](w, a)); },
    /* 操作を計算に入れる。できない時は理由の文、できた時は null */
    run: function (w, c, a) { if (!cmd.ok(w, c, a)) return 'その操作は今はできません'; var r = C[c][2](w, a); return typeof r === 'string' ? r : null; },
    text: function (w, c, a) { return cmd.ok(w, c, a) && C[c][3] ? C[c][3](w, a) : ''; },
    /* 計算の中身の要約。マルチプレイで、全員の計算が同じかを確かめる */
    hash: function (w) {
      var h = 2166136261, add = function (s) { s += '|'; for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); }, k;
      add(w.il.now + '/' + w.seed() + '/' + w.trips.length + '/' + w.nu + '/' + w.calls.length + '/' + w.changes.length + '/' + w.jobs.length + '/' + w.alarms.length + '/' + w.stats.mid + '/' + w.stats.max + '/' + w.wind + '/' + w.stop);
      w.trains.forEach(function (t) { add(t.trip.u + ',' + t.i + ',' + t.state + ',' + t.v + ',' + t.head() + ',' + t.late + ',' + t.pos); });
      for (k in w.il.pt) add(w.il.pt[k].pos + (w.il.pt[k].hand ? 'h' : '') + (w.il.pt[k].jam || '')); for (k in w.il.sig) add(w.il.sig[k].aspect + (w.il.sig[k].route || '')); for (k in w.il.tc) add((w.il.tc[k].down ? 1 : 0) + '' + (w.il.tc[k].lock ? 1 : 0)); for (k in w.mode) add(w.mode[k] + (w.ctc[k] ? 1 : 0)); add(Object.keys(w.tsr).join() + Object.keys(w.holds).join());
      return (h >>> 0).toString(36);
    }
  };
  if (node) module.exports = cmd; else root.RS.cmd = cmd;
})(typeof window !== 'undefined' ? window : globalThis);
