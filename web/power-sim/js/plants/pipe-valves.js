/* 2〜10号機の電動弁・空気弁(配管操作の盤で動かす弁)の硬派物理・インターロック計算エンジン。
 * - 全難易度で冷態停止(cold / cold_shutdown / standby)開始時は主要弁を初期閉止(sp.cold ?? 0)にする。
 * - 3 指令操作: 開(valveCmd true) / 閉(valveCmd false) / 停止(valveStop: 中間開度保持・暖管微開対応)。
 * - 駆動電源・計装空気連動: AC 電動弁(MOV)は AC 喪失時に現在位置固定(Fail-As-Is)、DC 電動弁は DC 喪失時に固定、
 *   空気作動弁(AOV, pwr:'IA')は計装空気/電源喪失時にフェイルセーフ開度(fail:0 閉 / fail:1 開)へ移行。
 * - 共通物理ヘルパー: stepWarm(主蒸気管の暖管・前後差圧 ΔP・水撃検出)、stepPumpGuard(吸込弁閉キャビテーション・吐出弁閉締切過熱＋ミニマムフロー保護)。
 * - 状態は号機の計算の中(sim.pv / sim._pw / sim._pg)に JSON 保存可能な形で保持(保存・マルチ同期対応)。 */
(function (global) {
  "use strict";
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function VF(p) { p = clamp(p, 0, 1); return 1 - Math.pow(1 - p, 3); }
  function isCold(ic) {
    if (!ic) return false;
    return !!(ic.cold || ic.id === "cold" || ic.id === "cold_shutdown" || ic.id === "standby" || ic.mode === "standby");
  }

  /* 計装空気 (2026-12-24)。圧縮機 A(常用)・B(予備) → 除湿器 → 空気槽 → 空気作動弁(AOV)。
   * 空気槽の圧力は、圧縮機が送る量と使う量・漏れの差で決まる: dP/dt = (送る量 − 使う量 − 漏れ) × 大気圧 / 空気槽の容積。
   * 常用機は 0.66 MPa で負荷、0.72 MPa で無負荷。0.60 MPa で予備機が自動起動、0.55 MPa で「計装空気圧 低」。
   * 0.40 MPa を切ると空気作動弁はばねの力で安全側 (fail) へ動き、0.45 MPa に戻るまで操作できない。
   * 圧縮機は交流で回るので、全交流電源喪失では空気槽の残りだけになる (約 18 分で 0.40 MPa)。
   * 圧力の段と容積・流量は推定 (公称 0.7 MPa の計装空気設備の一般的な値にならう)。 */
  var IA = { VOL: 40, CAP: 20, USE: 8, STROKE: 0.6, LOAD: 0.66, UNLOAD: 0.72, STBY: 0.60, LOW: 0.55, FAIL: 0.40, RECOVER: 0.45, RATED: 0.70 };
  function airInit() { return { p: 0.69, on: [1, 0], ld: 0, bad: [0, 0], leak: 0, use: IA.USE, sup: 0, low: false, lost: false, stby: false }; }
  // a = airInit() の状態、o = { power: 所内交流があるか, moving: 動いている空気作動弁の数, leak: 漏れ [Nm3/min], bad: [A,B 故障], event: fn(code, 文) }
  function stepAir(a, h, o) {
    var ev = o.event || function () {}, i, n = 0;
    for (i = 0; i < 2; i++) {
      a.bad[i] = o.bad && o.bad[i] ? 1 : 0;
      if (a.on[i] && (!o.power || a.bad[i])) { a.on[i] = 0; ev('IA_COMP', '計装空気圧縮機 ' + 'AB'[i] + (o.power ? ' 故障停止' : ' 停止 (交流電源 喪失)')); }
      if (a.on[i]) n++;
    }
    if (a.p < IA.STBY && o.power && a.auto !== false) {
      for (i = 0; i < 2; i++) if (!a.on[i] && !a.bad[i]) { a.on[i] = 1; n++; ev('IA_COMP', '計装空気圧縮機 ' + 'AB'[i] + ' 自動起動 (空気槽 圧力 低)'); }
    }
    if (a.p <= IA.LOAD) a.ld = 1; else if (a.p >= IA.UNLOAD) a.ld = 0;
    a.sup = n && a.ld ? n * IA.CAP : 0;
    a.leak = Math.max(0, +o.leak || 0) * a.p / IA.RATED;
    a.use = IA.USE * a.p / IA.RATED + (o.moving || 0) * IA.STROKE;
    a.p = clamp(a.p + (a.sup - a.use - a.leak) / 60 * 0.1013 / IA.VOL * h, 0, 0.8);
    if (!a.low && a.p < IA.LOW) { a.low = true; ev('IA_LOW', '計装空気圧 低'); }
    else if (a.low && a.p > IA.LOW + 0.03) a.low = false;
    if (!a.lost && a.p < IA.FAIL) { a.lost = true; ev('IA_LOST', '計装空気 喪失: 空気作動弁 フェイルセーフ動作'); }
    else if (a.lost && a.p > IA.RECOVER) { a.lost = false; ev('IA_OK', '計装空気 復旧'); }
    return a;
  }
  // 圧縮機の起動・停止。断った時は理由の文
  function airCmd(a, i, on, power) {
    var nm = '計装空気圧縮機 ' + 'AB'[i];
    if (on && !power) return nm + ': AC 電源喪失 (操作不能)';
    if (on && a.bad[i]) return nm + ': 故障中 (修理要)';
    a.on[i] = on ? 1 : 0;
    return null;
  }

  /* 現場員による手動ハンドル操作 (2026-12-24)。現場員は 1 組。弁を選んで派遣し、着いたらその弁の 開/停止/閉 が手動ハンドルになる。
   * 電源が無くても・駆動部が壊れていても動かせるが、電動より長くかかる。固着した弁は手でも動かない (修理が要る)。
   * 主蒸気隔離弁・加圧器逃がし弁など、空気や油圧だけで動く弁には手動ハンドルが無い。時間は推定 */
  var HAND = { GO: 300, MOVE: 180, K: 12, MIN: 240 };   // 制御室から / 別の弁へ [s]、手回しの時間 = 電動の K 倍 (MIN 秒より短くしない)
  var NO_HAND = /^(msiv|fiv|porv|bzok|erv|iv\d)/i;   // iv = 10 号機の入口弁 (油圧サーボモータ)
  function handTime(sec) { return Math.max(HAND.MIN, (sec || 20) * HAND.K); }
  function crewStep(c, h, ev, label) {
    if (!c || !c.v || c.at) return;
    c.left = Math.max(0, c.left - h);
    if (c.left <= 0) { c.at = true; if (ev) ev("CREW", "現場員 到着: " + label(c.v)); }
  }
  // 派遣・引き揚げ。c = { v: 弁, left: 着くまで [s], at: 着いたか }
  function crewCmd(c, id, ev, label) {
    if (c.v === id) { c.v = null; c.at = false; c.left = 0; if (ev) ev("CREW", "現場員 引き揚げ: " + label(id)); return null; }
    if (NO_HAND.test(id)) return label(id) + ": 手動ハンドル なし";
    c.left = c.v && c.at ? HAND.MOVE : HAND.GO; c.v = id; c.at = false;
    if (ev) ev("CREW", "現場員 派遣: " + label(id));
    return null;
  }
  // 弁の故障の現場報告 (各号機の保守の仕組みへつなぐ)。m = { broken, reports, report(eq, 名前, 内容, 修理の秒) }
  var FIX_T = { stk: 5400, act: 3600, pump: 10800, leak: 7200, chk: 7200 };   // 修理の時間 (推定): 固着 = 分解・手入れ 90 分、駆動部 = 60 分、ポンプ = 羽根車・軸封の交換 3 時間、弁座の摺合せ・逆止弁 = 2 時間
  var FIX_NM = { stk: "弁 固着", act: "弁 駆動部 故障", pump: "ポンプ 損傷", leak: "弁座 漏れ", chk: "逆止弁 不良" };
  var PUMP_ARR = { fwp: "fwpBroken", rrp: "loopTrip", htp: "htpBroken", cw: "cwBroken", mfw: "mfwBroken", bfp: "bfpBroken", gcn: "gcnBroken" };   // ポンプの名前 → 壊れた印の置き場所
  function linkMaint(sim, m) {
    if (!sim.pvFaults) return;
    var now = {}, k = sim._pvRep || (sim._pvRep = {});
    sim.pvFaults().forEach(function (f) {
      var eq = ({ pump: "p-", chk: "c-" }[f.kind] || "v-") + f.id; now[eq] = 1;
      if (k[eq] && !m.broken[eq]) { sim.pvRepair(f.id); delete k[eq]; delete now[eq]; return; }   // 修理が終わった
      if (!m.reports.some(function (r) { return r.eq === eq && r.st !== "done"; })) m.report(eq, f.label, FIX_NM[f.kind], FIX_T[f.kind]);
      k[eq] = 1;
    });
    for (var eq in k) if (!now[eq]) {   // 修理以外で直った (故障の注入を解除した)
      delete k[eq]; delete m.broken[eq];
      m.reports.forEach(function (r) { if (r.eq === eq && r.st !== "done") { r.st = "done"; r.left = 0; } });
    }
  }

  /* 開けっ放しの損失・絞りの摩耗・弁座の漏れ・逆止弁の不良 (2026-12-24。量と時間は推定)
   *  - 主蒸気管のドレン弁: 全開・定格圧で定格蒸気の 1.5 % が抜ける。戻らないので、その分の補給水も要る
   *  - ミニマムフロー弁: 全開でポンプ 1 台の能力の 30 % が脱気器へ戻り、その分だけ給水の能力が減る
   *  - 絞って使えない弁 (仕切弁) を中間の開度で使い続けると、弁座が流れで削れる。定格の流量で 6 時間 (q.w = 1) を超えると漏れ始め、固着もしやすくなる
   *  - 弁座の漏れ (q.lk = 全開に対する割合): 全閉でも下流の圧力がじわじわ上がる。水撃・摩耗・経年で増える
   *  - 逆止弁の不良 (sim._chk): 止まったポンプの前後の弁が開いていると、動いているポンプの水が逆に流れる。給水の能力がポンプ 0.4 台分減り、90 秒で逆転したポンプが壊れる */
  var LOSS = { DRN: 0.015, MFV: 0.30, REV: 0.4, REV_WARN: 5, REV_BREAK: 90, WEAR_H: 6, LEAK_MAX: 0.05, FIND: 1800 };
  var FEED_P = /^(mfw|fwp|bfp)\d/;   // 給水ポンプの鍵
  var MAIN_V = /^(msiv|msv$|bzok|bsv\d|hpSV|msByp|bsvByp|hpBypW)/, THROTTLE = /(byp|drn|mfv|vnt|vent|spray|^vb$)/i, CHECK_P = /^(fwp|mfw|bfp)\d$/;
  // 主蒸気管のドレンから抜ける蒸気 (定格蒸気に対する割合)。pr = 定格の主蒸気圧
  function drnFrac(sim, id, pr) {
    var w = sim._pw && sim._pw.ms; if (!w || !sim.pvF) return 0;
    return LOSS.DRN * sim.pvF(id) * clamp(w.pDn / pr, 0, 1.2);
  }
  function mfvF(sim, id) { return (1 - LOSS.MFV * (sim.pvF ? sim.pvF(id) : 0)) * fillF(sim._fill); }
  /* 給水系の満水 (水張り・空気抜き。2026-12-24)。f = { a: 管に残った空気 0〜1, ph: 脈動の位相, bind: 空気噛み中 }
   *  - 冷態は、長い停止で高い所に空気が残った所から始まる (管内の水 65 %)。吸込弁を開け、高所のベント弁を開けておくと、脱気器の水頭で空気が抜けて満水になる (約 3 分)
   *  - 残したままポンプを回すと、送れる水が減り、流量と吐出圧が脈動する。残った空気は水に巻き込まれて少しずつ抜ける (約 10 分)。半分以上が空気なら、ポンプはキャビテーションで壊れる
   *  - 吸込弁が閉じている間は水の入り口も出口も無いので、ベント弁を開けても水位は変わらない。開けたまま運転すると、2 % が逃げる (時間・量は推定) */
  var FILL = { A0: 0.35, VENT: 480, SWEEP: 1700, ON: 0.03, BAD: 0.5 };
  function fillInit(cold) { return { a: cold ? FILL.A0 : 0, ph: 0, bind: false, vent: 0 }; }
  function stepFill(f, h, o) {
    var v = VF(o.vent || 0); f.vent = v;
    if (o.wet && v > 0.02) f.a = Math.max(0, f.a - h / FILL.VENT * v);
    if (o.run && o.wet && f.a > 0) f.a = Math.max(0, f.a - h / FILL.SWEEP);
    f.ph = (f.ph + h / 6) % 1;
    var b = !!o.run && f.a > (f.bind ? 0.005 : FILL.ON);
    if (b && !f.bind && o.event) o.event("AIR_BIND", "給水ポンプ 空気噛み (給水管 満水未完了)");
    f.bind = b;
    return f;
  }
  function fillF(f) { return !f ? 1 : Math.max(0.05, 1 - 1.3 * f.a + (f.bind ? 0.35 * f.a * Math.sin(f.ph * 2 * Math.PI) : 0)) * (1 - 0.02 * f.vent); }
  // 逆流している台数 × 0.4 (給水の能力から引く台数)
  function revN(sim, pre) {
    var n = 0, k, g = sim._pg || {}; for (k in g) if (k.indexOf(pre) === 0 && g[k].rev) n++;
    return n * LOSS.REV;
  }
  function revStep(sim, key, h, g, o, nm) {
    var run = !!o.run && !g.broken, on = false, k, G = sim._pg;
    g.run = run;
    if (CHECK_P.test(key) && !run && sim._chk && sim._chk[key]) {
      var pre = key.slice(0, -1);
      for (k in G) if (k !== key && k.indexOf(pre) === 0 && G[k].run) on = true;
      on = on && (o.suct == null ? 1 : o.suct) > 0.1 && (o.disch == null ? 1 : o.disch) > 0.1;
    }
    g.rev = on;
    if (!on) { g.revT = 0; return; }
    g.revT = (g.revT || 0) + h; sim._chk[key] = 2;   // 2 = 見つかった
    if (g.revT >= LOSS.REV_WARN && g.revT - h < LOSS.REV_WARN && sim._event) sim._event("PUMP_REV", nm + " 逆流・逆転 (逆止弁 不良)");
    if (!g.broken && g.revT >= LOSS.REV_BREAK) {
      g.broken = true;
      if (sim._event) sim._event("PUMP_DAMAGE", nm + " 逆転により破損");
      if (o.onBreak) o.onBreak("reverse", g);
    }
  }
  function flowOf(sim, id) {   // その弁を流れる量 (定格に対する割合)
    var m = /^([a-z]+)[SD](\d)$/.exec(id), g = sim._pg || {}, q;
    if (m) { q = g[m[1] + m[2]] || (m[1] === "fwp" ? g["mfw" + m[2]] : null); if (q && !q.run) return 0; }
    return clamp(sim.n != null ? sim.n : sim.steamFlowKgS != null ? sim.steamFlowKgS / 530 : sim.hpFlow != null ? sim.hpFlow / 128 : 0, 0, 1);
  }
  function addLeak(q, d) { q.lk = Math.min(LOSS.LEAK_MAX, (q.lk || 0) + d); if (q.lkT == null) q.lkT = 0; }

  /* 電動弁 (MOV) の過トルク保護 (2026-12-24)。q.tq = 過大なトルクが続いた秒、q.ot = トルクスイッチが働いて電動機が切れた、q.tv = 動き出してからの動いた量
   *  - 固着した弁を電動で動かそうとすると、3 秒でトリップ
   *  - 固着気味の弁 (中間開度で摩耗した弁・故障の注入 valve.sticky) は、全行程の 1/4 動くごとにトリップ
   *  - 弁座の近く (開度 20 % 以下) で前後差圧が 1 MPa を超えたまま動かすと、3 秒でトリップ (暖管バイパスは全差圧で開けられる弁なので除く)
   *  - 復帰するまで電動では動かない。前後差圧が 0.5 MPa より高い間は復帰できない。手動ハンドルでは動かせる (値は推定) */
  var TQ = { SEC: 3, STROKE: 0.25, SEAT: 0.2, DP: 1.0, RESET_DP: 0.5 };
  function isMov(sp) { var p = (sp && sp.pwr) || "AC"; return p === "AC" || p === "DC"; }
  function install(proto, spec, opts) {
    opts = opts || {};
    var keys = Object.keys(spec), nKeys = keys.length;
    proto.PV_SPEC = spec;
    proto.PV_OPTS = opts;
    // 計装空気が使えないか: 空気槽の圧力 (_ia) か、試験用の旗 (iaLost)
    var hasIA = keys.some(function (k) { return spec[k].pwr === "IA"; });
    proto.PV_HAS_IA = hasIA;
    function iaGone(sim) { return !!(sim.iaLost || (opts.iaLost && opts.iaLost.call(sim)) || (sim._ia && sim._ia.lost)); }
    function acGone(sim) { return opts.acLost ? !!opts.acLost.call(sim) : !!(sim.acLost || sim.loopLost || (sim._fhas && (sim._fhas("sbo") || sim._fhas("grid.loss") && sim.edgFailed))); }
    // 圧縮機の故障 (ia.comp): 値 1 = A、2 = B、3 = 両方。漏れ (ia.leak): 値 = 漏れる量 [Nm3/min]
    proto._iaStep = function (h) {
      if (!hasIA) return;
      if (!this._ia) this._ia = airInit();
      var self = this, mv = 0, cb = this._fv ? (+this._fv("ia.comp") || 0) : 0;
      for (var i = 0; i < nKeys; i++) if (spec[keys[i]].pwr === "IA" && this.pv[keys[i]] && this.pv[keys[i]].t != null) mv++;
      stepAir(this._ia, h, { power: !acGone(this), moving: mv, leak: this._fsum ? this._fsum("ia.leak") : 0, bad: [cb & 1 || this._ia.brkA, cb & 2 || this._ia.brkB],
        event: function (c, t) { if (self._event) self._event(c, t); } });
      if (this._alarm) { this._alarm("IA_LO", this._ia.low, "計装空気圧 低"); this._alarm("IA_LOST", this._ia.lost, "計装空気 喪失"); }
    };
    proto.iaCmd = function (i, on) {
      if (!hasIA) return "no valve";
      if (!this._ia) this._ia = airInit();
      var why = airCmd(this._ia, i, on, !acGone(this));
      if (why && this._event) this._event("VALVE_BLOCK", why);
      return why;
    };
    // 4〜7号機: 警報の表 (名前 → 真偽) に、弁と計装空気の警報を足す
    proto.pvAlarmMap = function (a) {
      var pv = this.pv || {}, stk = false, id;
      for (id in pv) if (pv[id].stk != null || pv[id].act || pv[id].ot) stk = true;
      a.IA_LO = !!(this._ia && this._ia.low);
      a.VLV_FAULT = stk;
      var g = this._pg || {}, w = false;
      for (id in g) if (g[id].broken || g[id].cavWarn || g[id].deadWarn || g[id].rev) w = true;
      if (this._fill && this._fill.bind) w = true;
      a.PUMP_GUARD = w;
      // 4〜7号機: 外部電源・非常用ディーゼル (edg47.js) と排気 HEPA (hepa47.js)
      if (this.edg && this.EDG) { var me = this; a.GRID_LOST = !!this.loopLost; a.DG_FAIL = !!this.loopLost && this.t - (this._lostT || 0) > this.EDG.up + 5 && this.edg.some(function (g) { return !g.brk; }); }
      if (this.vent) { a.VE_DP = this.vent.dp > 2.0; a.VE_RAD = this.vent.rad > 1; }
      var b = this.bopA; if (b) { a.CP_STOP = b.cp; a.HW_LO = b.hw; a.DA_LO = b.da; }   // 復水系(号機の *-tabs.js が毎回入れる)
    };

    function lab(id) { return (spec[id] && spec[id].label) || id; }
    // 弁の故障の一覧。stk = 固着、act = 駆動部 (電動機・空気シリンダ) の故障
    proto.pvFaults = function () {
      var o = [], pv = this.pv || {};
      for (var i = 0; i < nKeys; i++) {
        var q = pv[keys[i]]; if (!q) continue;
        if (q.stk != null) o.push({ id: keys[i], label: lab(keys[i]), kind: "stk" });
        else if (q.act) o.push({ id: keys[i], label: lab(keys[i]), kind: "act" });
        else if (q.lk > 0 && q.lkT >= LOSS.FIND) o.push({ id: keys[i], label: lab(keys[i]), kind: "leak" });   // 巡視で見つかる (30 分)
      }
      for (var c in this._chk) if (this._chk[c] === 2) o.push({ id: "chk-" + c, label: String((this._pg[c] && this._pg[c].nm) || c).replace(/^(主)?給水ポンプ /, "") + " 逆止弁", kind: "chk" });
      for (var k in this._pg) if (this._pg[k].broken) o.push({ id: k, label: this._pg[k].nm || k, kind: "pump" });
      return o;
    };
    proto.pvRepair = function (id) {
      if (/^chk-/.test(id)) {   // 逆止弁
        var ck = id.slice(4), me = this; delete this._chk[ck];
        (this._fl || []).slice().forEach(function (e) { if (e.type === "check.stuck" && String(e.value) === ck) me.clearFault(e.id); });
        return true;
      }
      if (this._pg && this._pg[id] && this._pg[id].broken) {   // ポンプ
        var mm = /^([a-z]+\d?_|[a-z]+)(\d)$/.exec(id), arr = mm && this[PUMP_ARR[mm[1]]];
        if (arr) arr[+mm[2] - 1] = false;
        delete this._pg[id];
        return true;
      }
      var q = this.pv && this.pv[id], self = this; if (!q) return false;
      q.stk = null; q.act = false; q.ot = false; q.tq = 0; q.tw = false; q.w = 0; q.wW = false; q.lk = 0; q.lkT = null; q.t = null;
      (this._fl || []).slice().forEach(function (e) { if ((e.type === "valve.stuck" || e.type === "valve.actuator" || e.type === "valve.leak" || e.type === "valve.sticky") && String(e.value) === id && self.clearFault) self.clearFault(e.id); });
      return true;
    };
    proto.crewCmd = function (id) {
      if (!spec[id]) return "no valve";
      if (!this._crew) this._crew = { v: null, left: 0, at: false };
      var self = this, was = this._crew.v, why = crewCmd(this._crew, id, function (c, t) { if (self._event) self._event(c, t); }, lab);
      if (!why && was && this.pv && this.pv[was]) this.pv[was].t = null;   // 離れた弁は、その開度で止まる
      return why;
    };
    /* 保守の仕組みを持たない号機 (4〜7号機) の現場報告と修理。sim._mt に置く (保存・マルチプレイは sim ごと運ばれる) */
    proto._mtStep = function (h) {
      var m = this._mt, sim = this;
      if (!m) return;
      m.reports.forEach(function (r) {
        if (r.st !== "fixing") return;
        r.left = Math.max(0, r.left - h);
        if (r.left <= 0) { r.st = "done"; r.msg = "復旧"; delete m.broken[r.eq]; if (sim._event) sim._event("MAINT", r.name + ": 復旧"); }
      });
      linkMaint(this, { broken: m.broken, reports: m.reports, report: function (eq, nm, msg, dur) {
        m.broken[eq] = true;
        m.reports.unshift({ id: ++m.seq, t: sim.t, eq: eq, name: nm, msg: msg, st: "new", left: 0, dur: dur });
        if (m.reports.length > 12) m.reports.pop();
        if (sim._event) sim._event("MAINT", nm + ": " + msg);
      } });
    };
    proto.workReq = function (id) {
      var m = this._mt, r = null; if (!m) return null;
      m.reports.forEach(function (x) { if (x.id === id && x.st === "new") r = x; });
      if (!r) return null;
      r.st = "fixing"; r.left = r.dur || 5400;
      if (this._event) this._event("MAINT", r.name + ": 作業依頼");
      return true;
    };
    // 弁の偶発故障 (偶発故障 = 入 の時だけ)。運転中の弁のどれか 1 つが、固着か駆動部の故障を起こす。平均 10 時間に 1 件 (推定)
    proto._pvRandom = function (h) {
      if (!this.pvMalf) return;
      if (!this._pvR) this._pvR = { rng: 20261224, t: 0 };
      var R = this._pvR, rnd = function () { var x = Math.imul((R.rng = (R.rng + 0x6D2B79F5) | 0) ^ (R.rng >>> 15), 1 | R.rng); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
      if (!R.t) R.t = 36000 * (0.3 + 1.4 * rnd());
      R.t -= h;
      if (R.t > 0) return;
      R.t = 0;
      var id = keys[Math.floor(rnd() * nKeys)], q = this.pv[id];
      if (!q || q.stk != null || q.act) return;
      var u = rnd(), pk = Object.keys(this._pg || {}).filter(function (k) { return CHECK_P.test(k); });
      if (u < 0.35) { q.stk = q.p; q.t = null; } else if (u < 0.65) q.act = true;
      else if (u < 0.85 || !pk.length) { addLeak(q, 0.02); q.lkT = LOSS.FIND; } else { var ck = pk[Math.floor(rnd() * pk.length)]; if (!this._chk[ck]) this._chk[ck] = 1; }
    };
    // 弁座の漏れ・絞りの摩耗。1 時間に 1 回、摩耗した弁が固着しないかを引く
    proto._pvWear = function (h) {
      var lkF = this._fv ? this._fv("valve.leak") : null, chF = this._fv ? this._fv("check.stuck") : null, pv = this.pv, hour = false;
      if (lkF && pv[lkF] && !(pv[lkF].lk > 0)) addLeak(pv[lkF], 0.03);
      if (chF && !this._chk[chF]) this._chk[chF] = 1;
      this._wrT = (this._wrT || 0) + h; if (this._wrT >= 3600) { this._wrT -= 3600; hour = true; }
      for (var i = 0; i < nKeys; i++) {
        var id = keys[i], q = pv[id]; if (!q) continue;
        if (q.lk > 0) q.lkT = (q.lkT || 0) + h;
        if (q.p <= 0.05 || q.p >= 0.9 || THROTTLE.test(id)) continue;
        var f = flowOf(this, id); if (f < 0.05) continue;
        q.w = (q.w || 0) + h / 3600 / LOSS.WEAR_H * f * f * (q.p < 0.5 ? 1 : 0.4);
        if (q.w >= 0.5 && !q.wW) { q.wW = true; if (this._event) this._event("VALVE_WEAR", lab(id) + ": 中間開度の連続使用 (振動・摩耗)"); }
        if (q.w >= 1 && !(q.lk >= 0.01 * q.w)) addLeak(q, 0.01 * q.w - (q.lk || 0));
        if (hour && q.w >= 1 && q.stk == null) {
          if (!this._pvR) this._pvR = { rng: 20261224, t: 0 };
          var x = Math.imul((this._pvR.rng = (this._pvR.rng + 0x6D2B79F5) | 0) ^ (this._pvR.rng >>> 15), 1 | this._pvR.rng);
          if (((x ^ (x >>> 14)) >>> 0) / 4294967296 < 0.15) { q.stk = q.p; q.t = null; }
        }
      }
    };

    function dpOf(sim, id) { var sp = spec[id], d = null; if (sp && typeof sp.dp === "function" && (sp.dpUnit || "MPa") === "MPa" && !/byp/i.test(id)) { try { d = sp.dp.call(sim); } catch (e) { d = null; } } return d || 0; }
    function tqTrip(sim, id, q) { q.ot = true; q.t = null; q.tq = 0; q.tv = 0; q.tw = false; if (sim._event) sim._event("MOV_OT", lab(id) + ": 過トルク トリップ"); }
    proto.tqReset = function (id) {
      var q = this.pv && this.pv[id]; if (!q || !q.ot) return null;
      if (dpOf(this, id) > TQ.RESET_DP) return "過トルク 復帰不可 (前後差圧 高)";
      q.ot = false; q.tq = 0; q.tv = 0;
      if (this._event) this._event("MOV_OT", lab(id) + ": 過トルク 復帰");
      return null;
    };
    proto._pvPowerLost = function (sp) {
      var pwr = (sp && sp.pwr) || "AC";
      if (pwr === "MAN") return null;
      if (pwr === "AC") {
        var ac = opts.acLost ? !!opts.acLost.call(this) : !!(this.acLost || this.loopLost || (this._fhas && (this._fhas("sbo") || this._fhas("grid.loss") && this.edgFailed)));
        return ac ? "AC 電源喪失 (操作不能)" : null;
      }
      if (pwr === "DC") {
        var dc = opts.dcLost ? !!opts.dcLost.call(this) : !!this.dcLost;
        return dc ? "DC 電源喪失 (操作不能)" : null;
      }
      if (pwr === "IA") {
        return iaGone(this) ? "計装空気 喪失 (フェイルセーフ動作)" : null;
      }
      return null;
    };

    proto._pvInit = function () {
      var ic = this.ic, cold = isCold(ic), pv = {};
      for (var i = 0; i < nKeys; i++) {
        var id = keys[i], sp = spec[id], o;
        if (sp.init) o = sp.init.call(this, ic, cold);
        else if (cold) o = sp.cold != null ? sp.cold : 0;
        else o = sp.def != null ? sp.def : 1;
        pv[id] = { p: clamp(+o || 0, 0, 1), t: null, stk: null };
      }
      this.pv = pv;
      this._pw = {};
      this._pg = {};
      this._fill = spec.fwVent ? fillInit(cold) : null;
      if (hasIA) this._ia = airInit();
      this._crew = { v: null, left: 0, at: false };
      this._pvRep = {};
      this._chk = {};
      if (this.pvMalf == null) this.pvMalf = false;
      if (opts.maint) this._mt = { broken: {}, reports: [], seq: 0 };
    };

    proto.pvSnap = function () {
      var pv = this.pv, o = {};
      if (!pv) return o;
      for (var i = 0; i < nKeys; i++) {
        var id = keys[i], q = pv[id];
        if (q) o[id] = { p: q.p, t: q.t, stk: q.stk };
      }
      return o;
    };

    proto._pvStep = function (h) {
      var pv = this.pv; if (!pv) return;
      this._iaStep(h);
      this._mtStep(h);
      this._pvRandom(h);
      if (!this._chk) this._chk = {};
      this._pvWear(h);
      if (spec.fwVent) {
        if (!this._fill) this._fill = fillInit(false);
        var gF = this._pg || {}, rF = false, wF = false, kF, me = this;
        for (kF in gF) if (FEED_P.test(kF)) { if (gF[kF].run) rF = true; }
        for (kF = 0; kF < nKeys; kF++) if (/^(fwp|bfp)S\d$/.test(keys[kF]) && this.pvPos(keys[kF]) > 0.12) wF = true;
        stepFill(this._fill, h, { vent: this.pvPos("fwVent"), wet: wF, run: rF, event: function (c, t) { if (me._event) me._event(c, t); } });
        if (this._alarm) this._alarm("AIR_BIND", this._fill.bind, "給水ポンプ 空気噛み");
      }
      if (this._alarm) { var otA = false, oi; for (oi in pv) if (pv[oi].ot) otA = true; this._alarm("MOV_OT", otA, "電動弁 過トルク"); }
      if (this._alarm) { var gR = this._pg || {}, rv = false, gk; for (gk in gR) if (gR[gk].rev) rv = true; this._alarm("PUMP_REV", rv, "ポンプ 逆流"); }
      var cw = this._crew, self = this;
      if (cw && cw.v && !cw.at) { crewStep(cw, h, function (c, t) { if (self._event) self._event(c, t); }, lab); if (cw.at && pv[cw.v]) pv[cw.v].t = null; }
      var actF = this._fv ? this._fv("valve.actuator") : null, actId = actF ? String(actF) : null;
      if (actId && pv[actId]) pv[actId].act = pv[actId].af = true;
      var stkId = this._fv ? this._fv("valve.stuck") : null;
      var stkStr = stkId ? String(stkId) : null, sty = this._fv && this._fv("valve.sticky") ? String(this._fv("valve.sticky")) : null;
      var acL = opts.acLost ? !!opts.acLost.call(this) : !!(this.acLost || this.loopLost || (this._fhas && (this._fhas("sbo") || this._fhas("grid.loss") && this.edgFailed)));
      var dcL = opts.dcLost ? !!opts.dcLost.call(this) : !!this.dcLost;
      var iaL = iaGone(this);
      for (var i = 0; i < nKeys; i++) {
        var id = keys[i], q = pv[id]; if (!q) continue;
        var sp = spec[id];
        if (q.af && actId !== id) { q.af = false; q.act = false; }   // 注入した故障が解除された
        if (cw && cw.at && cw.v === id && q.stk == null && stkStr !== id) {   // 現場の手動ハンドル
          if (sp.pwr === "IA") q.hj = true;
          if (q.t == null) continue;
          var hd = h / handTime(q.t > q.p ? sp.open : (sp.close || sp.open));
          if (Math.abs(q.t - q.p) <= hd) { q.p = q.t; q.t = null; } else q.p += q.t > q.p ? hd : -hd;
          continue;
        }
        if (q.stk != null || (stkStr && stkStr === id)) {
          if (q.stk == null) q.stk = q.p;
          q.t = null;
          if (q.tw && isMov(sp)) { q.tq = (q.tq || 0) + h; if (q.tq >= TQ.SEC) tqTrip(this, id, q); }   // 動かない弁を電動機が押し続けている
          continue;
        }
        var pwr = sp.pwr || "AC";
        var lost = (pwr === "AC" && acL) || (pwr === "DC" && dcL) || (pwr === "IA" && iaL) || q.act;
        if (!lost) q.hj = false;
        if (lost) {
          if (pwr === "IA" && q.hj) { q.t = null; }   // 手動ハンドルで動かした開度のまま (ばねで戻らない)
          else if (pwr === "IA") {
            var ft = sp.fail != null ? sp.fail : 0;
            if (q.p === ft && q.t == null) continue;
            var ftr = ft > q.p ? (sp.open || 10) : (sp.close || sp.open || 10);
            var fd = h / Math.max(ftr, 0.5);
            if (Math.abs(ft - q.p) <= fd) { q.p = ft; q.t = null; }
            else { q.p += ft > q.p ? fd : -fd; q.t = ft; }
          } else {
            q.t = null;
          }
          continue;
        }
        if (q.t == null) { q.tq = 0; q.tv = 0; continue; }
        if (isMov(sp)) {
          if (q.p < TQ.SEAT && dpOf(this, id) > TQ.DP) { q.tq = (q.tq || 0) + h; if (q.tq >= TQ.SEC) tqTrip(this, id, q); continue; }   // 差圧に負けて動けない
          q.tq = 0;
          if (q.w >= 1 || sty === id) { q.tv = (q.tv || 0) + h / Math.max(q.t > q.p ? (sp.open || 20) : (sp.close || sp.open || 20), 0.2); if (q.tv >= TQ.STROKE) { tqTrip(this, id, q); continue; } }
        }
        var tr = q.t > q.p ? (sp.open || 20) : (sp.close || sp.open || 20);
        var d = h / Math.max(tr, 0.2);
        if (Math.abs(q.t - q.p) <= d) { q.p = q.t; q.t = null; }
        else q.p += q.t > q.p ? d : -d;
      }
    };

    proto.pvPos = function (id) {
      var q = this.pv && this.pv[id];
      return q ? q.p : (spec[id] && spec[id].def != null ? spec[id].def : 1);
    };
    proto.pvF = function (id) { var q = this.pv && this.pv[id], f = VF(this.pvPos(id)); return q && q.lk > 0 && f < q.lk * 0.2 ? q.lk * 0.2 : f; };   // 弁座の漏れ (流量は全開の 0.2～1 %)
    proto.pvGo = function (id) { var q = this.pv && this.pv[id]; return q ? q.t : null; };

    // 開(open=true)/閉(open=false)。電源喪失・固着・インターロックで阻止時は理由文を返す
    proto.valveCmd = function (id, open) {
      if (!this.pv) this._pvInit();
      var q = this.pv[id], sp = spec[id]; if (!q || !sp) return "no valve";
      if (q.stk != null || (this._fv && String(this._fv("valve.stuck")) === id)) {
        var sm = (sp.label || id) + ": 弁 固着故障 (動作不能)";
        if (isMov(sp) && !q.ot && !(this._crew && this._crew.at && this._crew.v === id) && !this._pvPowerLost(sp)) q.tw = true;
        if (this._event) this._event("VALVE_BLOCK", sm);
        return sm;
      }
      var hand = !!(this._crew && this._crew.at && this._crew.v === id);
      var lost = hand ? null : (this._pvPowerLost(sp) || (q.act ? "駆動部 故障 (操作不能)" : null));
      if (lost) {
        var pm = (sp.label || id) + ": " + lost;
        if (this._event) this._event("VALVE_BLOCK", pm);
        return pm;
      }
      if (q.ot && !hand) {
        var om = (sp.label || id) + ": 過トルク トリップ中 (復帰要)";
        if (this._event) this._event("VALVE_BLOCK", om);
        return om;
      }
      var why = sp.lock ? sp.lock.call(this, open) : null;
      if (why) {
        if (this._event) this._event("VALVE_BLOCK", why);
        return why;
      }
      var to = open ? 1 : 0;
      q.t = Math.abs(q.p - to) < 1e-4 ? null : to;
      if (q.t == null) q.p = to;
      return null;
    };

    // 途中停止(任意の中間開度で保持)
    proto.valveStop = function (id) {
      if (!this.pv) this._pvInit();
      var q = this.pv[id]; if (!q) return "no valve";
      q.t = null; q.tw = false;
      return null;
    };

    // 互換用トグル
    proto.valveToggle = function (id) {
      if (!this.pv) this._pvInit();
      var q = this.pv[id]; if (!q) return "no valve";
      var cur = q.t != null ? q.t : q.p;
      return this.valveCmd(id, cur < 0.5);
    };

    // 2 段階操作コンソール用の詳細情報取得
    proto.pvInfo = function (id) {
      if (!this.pv) this._pvInit();
      var q = this.pv[id], sp = spec[id];
      if (!q || !sp) return null;
      var lost = this._pvPowerLost(sp) || (q.act ? "駆動部 故障 (操作不能)" : null);
      var cw = this._crew && this._crew.v === id ? this._crew : null;
      var stuck = q.stk != null || (this._fv && String(this._fv("valve.stuck")) === id);
      var dpVal = null;
      if (typeof sp.dp === "function") {
        try { dpVal = sp.dp.call(this); } catch (e) { dpVal = null; }
      }
      return {
        id: id,
        label: sp.label || id,
        pos: q.p,
        go: q.t,
        pwr: sp.pwr || "AC",
        fail: sp.fail != null ? sp.fail : (sp.pwr === "IA" ? 0 : null),
        dp: dpVal,
        dpUnit: sp.dpUnit || "MPa",
        lockOpen: sp.lock ? sp.lock.call(this, true) : null,
        lockClose: sp.lock ? sp.lock.call(this, false) : null,
        powerLost: lost,
        ot: !!q.ot,
        crew: cw ? (cw.at ? "at" : "go") : null,
        stuck: !!stuck
      };
    };

    // テスト・シナリオ用の弁固着注入/解除
    proto.pvStick = function (id, pos) {
      if (!this.pv) this._pvInit();
      var q = this.pv[id]; if (!q) return false;
      if (pos != null) q.p = clamp(pos, 0, 1);
      q.stk = q.p; q.t = null;
      return true;
    };
    proto.pvUnstick = function (id) {
      if (!this.pv || !this.pv[id]) return false;
      this.pv[id].stk = null;
      return true;
    };
  }

  // 主蒸気配管の暖管・前後差圧 ΔP・ウォーターハンマー物理モデル
  // sim._pw[key] = { warm: 0..1, pDn: MPa, dp: MPa, hammer: 0..1, tempC: ℃, _wEvt: bool }
  /* 主蒸気管の管壁 (メタル) の温度・昇温率・ドレン温度 (2026-12-24)。w = { tempC, rate [℃/min], tDrn, warm 0〜1, therm }
   *  - 管壁は蒸気の温度へ一次遅れで近づく。速さは流れる蒸気の量で決まる: 暖管バイパスは開度と圧力の平方根、主弁は圧力に比例 (係数は推定)
   *  - 昇温率 (1 分のならし) が 5 ℃/min を超え、管壁と蒸気の差が 30 ℃ より大きい間は熱応力が高い。高温高圧ではバイパスを 10〜30 % で保ち、差が縮まってから開け足す
   *  - 蒸気が来なければ、保温された管として約 6 時間の時定数で冷める */
  var HEAT = { BYP: 0.15, MAIN: 0.6, LIM: 5, DT: 30, COOL: 21600 };
  function tsat(p) { return 100 * Math.pow(Math.max(p, 0.1013) / 0.1013, 0.25); }   // 近似 (7 MPa までの誤差 3 ℃ 以内)
  function heatPipe(w, h, o, ev) {
    var T0 = w.tempC, k = 0, d = Math.max(h, 1e-6), r;
    if (o.pUp > 0.15) {
      if (o.byp > 0.02) k += HEAT.BYP * Math.min(1, o.byp) * (0.4 + 0.6 * o.drn) * Math.sqrt(Math.min(1, o.pUp / 7));
      if (o.main > 0.05) k += HEAT.MAIN * Math.min(1, o.pUp / 7);
    }
    if (k > 0) w.tempC += (o.tStm - w.tempC) * (1 - Math.exp(-k * h / 60));
    else w.tempC += (35 - w.tempC) * (1 - Math.exp(-h / HEAT.COOL));
    r = (w.tempC - T0) / d * 60;
    w.rate = (w.rate || 0) + (r - (w.rate || 0)) * (1 - Math.exp(-h / 60));
    // ドレン: 管壁か、下流の圧力の飽和温度の低い方。流れが無ければ冷める
    var tD = o.drn > 0.02 && o.pDn > 0.11 ? Math.min(w.tempC, tsat(o.pDn)) : 35;
    if (w.tDrn == null) w.tDrn = tD;
    w.tDrn += (tD - w.tDrn) * (1 - Math.exp(-h / (tD > w.tDrn ? 40 : 900)));
    w.warm = clamp((w.tempC - 35) / Math.max(1, o.tStm - 35), 0, 1);
    var hi = w.rate > (w.therm ? HEAT.LIM * 0.8 : HEAT.LIM) && (w.therm || o.tStm - w.tempC > HEAT.DT);
    if (hi && !w.therm && ev) ev();
    w.therm = hi;
    return w;
  }
  // 配管操作の監視枠: メタル温度・昇温率・ドレン温度。pos = [[x, y] ×3] (y は名前の高さ)
  function warmDraw(m, pos) {
    [["メタル温度", "tmt", "℃", 76, 3, 0], ["昇温率", "tmr", "℃/min", 100, 3, 1], ["ドレン温度", "tmd", "℃", 76, 3, 0]].forEach(function (r, i) {
      m.note(r[0], pos[i][0], pos[i][1]); m.dig(r[1], r[2], pos[i][0], pos[i][1] + 13, r[3], r[4], r[5]);
    });
  }
  function warmVals(D, w, n) {
    if (!w) { D.tmt = D.tmd = "35"; D.tmr = "0.0"; return; }
    D.tmt = String(Math.round(clamp(w.tempC + (n ? n("tmt", 0.4, 4) : 0), 0, 999)));
    D.tmd = String(Math.round(clamp((w.tDrn == null ? 35 : w.tDrn) + (n ? n("tmd", 0.4, 4) : 0), 0, 999)));
    var r = clamp(w.rate || 0, -9.9, 99.9); D.tmr = (Math.abs(r) < 0.05 ? 0 : r).toFixed(1);
  }

  function stepWarm(sim, key, h, o) {
    if (!sim._pw) sim._pw = {};
    var cold = isCold(sim.ic);
    var pUp = Math.max(0, o.pUp || 0);
    var tStm = o.tSteam != null ? o.tSteam : (100 + pUp * 25);
    var w = sim._pw[key];
    if (!w) {
      w = sim._pw[key] = {
        warm: cold ? 0 : 1,
        pDn: cold ? 0 : pUp,
        dp: cold ? pUp : 0,
        hammer: 0,
        tempC: cold ? 35 : tStm,
        _hEvt: false
      };
    }
    var byp = clamp(o.byp || 0, 0, 1);
    var drn = clamp(o.drn || 0, 0, 1);
    var main = clamp(o.main || 0, 0, 1);
    var condOk = o.condOk !== false;
    var flowPass = Math.max(main, byp * 0.25);

    // 下流圧力: 主弁または均圧バイパスが開くと上流圧へ均圧。両方閉なら徐々に減圧(ドレン開で速く抜ける)
    var pTarget = flowPass > 0.01 ? pUp : 0;
    var tauP = main > 0.05 ? 4 : (byp > 0.02 ? Math.max(12, 30 / Math.max(byp, 0.1)) : (drn > 0.1 ? 35 : 240));
    w.pDn += (pTarget - w.pDn) * (1 - Math.exp(-h / tauP));
    if (flowPass <= 0.01) {   // 弁座の漏れ: 全閉でも下流へ少しずつ回り込む
      var lk = 0, pv = sim.pv || {}, id;
      for (id in pv) if (MAIN_V.test(id) && pv[id].lk > lk) lk = pv[id].lk;
      if (lk > 0) {
        var pl = pUp * lk / (lk + 0.05 * drn);
        if (w.pDn < pl) w.pDn = Math.min(pl, w.pDn + pUp * lk / 18 * h);
      }
    }
    if (w.pDn < 0.005) w.pDn = 0;
    w.dp = Math.max(0, pUp - w.pDn);

    heatPipe(w, h, { pUp: pUp, pDn: w.pDn, tStm: tStm, byp: byp, drn: drn, main: main }, function () { if (sim._event) sim._event("MS_THERM", (o.name || "主蒸気管") + " 昇温率 高 (熱応力)"); });
    if (sim._alarm) sim._alarm("MS_THERM", !!w.therm, "主蒸気管 昇温率 高");

    // ウォーターハンマー検出: 高圧(>=0.8MPa)かつ暖管不十分(warm<0.65)かつドレン閉(drn<0.2)の状態で主弁を開く(>0.15)と発生
    if (main > 0.15 && pUp >= 0.8 && w.warm < 0.65 && drn < 0.2) {
      w.hammer = clamp(w.hammer + h * 0.35, 0, 1);
      if (!w._hEvt) {
        w._hEvt = true;
        if (sim._event) sim._event("WATER_HAMMER", (o.name || "主蒸気管") + " ウォーターハンマー発生 (暖管・ドレン抜き不足)");
        for (var hid in sim.pv || {}) if (MAIN_V.test(hid)) addLeak(sim.pv[hid], 0.01);   // 衝撃で弁座が傷む
        if (o.onHammer) o.onHammer(w);
      }
    } else {
      w.hammer = clamp(w.hammer - h * 0.1, 0, 1);
      if (w.hammer < 0.05) w._hEvt = false;
    }
    return w;
  }

  // ポンプ保護(吸込弁閉キャビテーション・吐出弁閉締切過熱＋ミニマムフロー回避)
  // sim._pg[key] = { cavT, deadT, broken, cavWarn, deadWarn }
  function stepPumpGuard(sim, key, h, o) {
    if (!sim._pg) sim._pg = {};
    var g = sim._pg[key];
    if (!g) g = sim._pg[key] = { cavT: 0, deadT: 0, broken: false, cavWarn: false, deadWarn: false };
    revStep(sim, key, h, g, o, o.name || key);
    if (g.broken) return g;
    var run = !!o.run;
    g.run = run;
    var suct = clamp(o.suct != null ? o.suct : 1, 0, 1);
    var disch = clamp(o.disch != null ? o.disch : 1, 0, 1);
    var minF = clamp(o.minFlow != null ? o.minFlow : 0, 0, 1);
    var headOk = o.headOk !== false && !(sim._fill && sim._fill.a > FILL.BAD && FEED_P.test(key));   // 管の半分以上が空気なら吸い込めない
    var cavLim = o.cavSec || 18;
    var deadLim = o.deadSec || 90;
    var nm = o.name || key;
    g.nm = nm;

    // 1. 吸込弁閉または吸込水頭不足 → キャビテーション
    if (run && (suct < 0.12 || !headOk)) {
      g.cavT += h;
      if (g.cavT >= 5 && !g.cavWarn) {
        g.cavWarn = true;
        if (sim._event) sim._event("CAVITATION", nm + " キャビテーション警報 (吸込弁閉/吸込水頭低)");
      }
      if (g.cavT >= cavLim) {
        g.broken = true;
        if (sim._event) sim._event("PUMP_DAMAGE", nm + " キャビテーション破損・トリップ");
        if (o.onBreak) o.onBreak("cavitation", g);
      }
    } else {
      g.cavT = Math.max(0, g.cavT - h * 2);
      if (g.cavT < 1) g.cavWarn = false;
    }

    // 2. 吐出弁閉かつミニマムフロー再循環弁も閉 → 締切運転過熱
    if (!g.broken && run && suct >= 0.12 && disch < 0.08 && minF < 0.15) {
      g.deadT += h;
      if (g.deadT >= deadLim * 0.35 && !g.deadWarn) {
        g.deadWarn = true;
        if (sim._event) sim._event("DEADHEAD", nm + " 締切運転 温度上昇 (吐出弁/ミニマムフロー閉)");
      }
      if (g.deadT >= deadLim) {
        g.broken = true;
        if (sim._event) sim._event("PUMP_DAMAGE", nm + " 締切運転過熱により破損・トリップ");
        if (o.onBreak) o.onBreak("deadhead", g);
      }
    } else {
      g.deadT = Math.max(0, g.deadT - h * 1.5);
      if (g.deadT < 2) g.deadWarn = false;
    }
    return g;
  }

  // 全10号機の 2段階弁操作コンソール (#ppVNm / #ppVIl) の動的テキスト翻訳 (日/英/露)
  var TR_EX = {
    "故障中 (修理要)": ["OUT OF ORDER (REPAIR REQ)", "НЕИСПРАВЕН (РЕМОНТ)"],
    "復帰": ["RESET", "СБРОС"], "過トルク トリップ中 (復帰要)": ["TORQUE TRIP (RESET REQ)", "ОТКЛ. ПО МОМЕНТУ (СБРОС)"], "過トルク 復帰不可 (前後差圧 高)": ["TORQUE TRIP: RESET BLOCKED (HIGH ΔP)", "СБРОС ЗАПРЕЩЁН (ΔP ВЫС.)"], "電動弁 過トルク": ["MOV TORQUE TRIP", "МОМЕНТ ЗАДВИЖКИ"],
    "ベント弁": ["VENT V", "ВОЗДУШН."], "管内水位": ["PIPE FILL", "ЗАПОЛН. ТРУБ"], "給水母管 ベント弁": ["FW HDR VENT V", "ВОЗДУШНИК КОЛЛ. ПВ"], "給水ポンプ 空気噛み": ["FW PUMP AIR BOUND", "ПЭН ВОЗДУХ"],
    "給水ポンプ 空気噛み (給水管 満水未完了)": ["FW PUMP AIR BOUND (LINE NOT FILLED)", "ПЭН: ВОЗДУХ В ТРУБЕ (НЕ ЗАПОЛНЕНО)"],
    "メタル温度": ["METAL TEMP", "T МЕТАЛЛА"], "昇温率": ["HEAT-UP RATE", "СКОР. НАГР."], "ドレン温度": ["DRAIN TEMP", "T ДРЕНАЖА"],
    "熱応力 警報": ["THERM STRESS", "ТЕРМО НАПР."], "主蒸気管 昇温率 高": ["MS LINE HEAT-UP HI", "СКОР. НАГР. ПАРОПР."], "主蒸気管 熱応力": ["MS LINE TH STRESS", "ПАРОПР. ТЕРМОНАПР."],
    "主蒸気管 昇温率 高 (熱応力)": ["MS LINE HEAT-UP RATE HI (THERMAL STRESS)", "СКОРОСТЬ НАГРЕВА ПАРОПРОВОДА ВЫСОКА (ТЕРМОНАПР.)"],
    "ポンプ 異常": ["PUMP TRBL", "НАСОС НЕИСПР."], "主蒸気管 水撃": ["STEAM HAMMER", "ГИДРОУДАР"], "SDC 過圧": ["SDC OVERPR", "SDC ДАВЛ. В"],
    "余熱除去 過圧": ["RHR OVERPR", "РАСХ. ДАВЛ. В"], "同期外れ": ["OUT OF STEP", "АСИНХР. ХОД"], "SCS 逆流": ["SCS REVFLOW", "SCS ОБР. ТОК"], "VCS ダンパ 閉": ["VCS CLOSED", "VCS ЗАКР"],
    "計装空気": ["INSTR AIR", "ВОЗДУХ КИП"],
    "計装空気圧 低": ["INSTR AIR PRESS LOW", "НИЗК. ДАВЛ. ВОЗД. КИП"],
    "計装空気 喪失": ["INSTR AIR LOST", "ПОТЕРЯ ВОЗД. КИП"],
    "計装空気 喪失: 空気作動弁 フェイルセーフ動作": ["INSTR AIR LOST: AOVs TO FAIL-SAFE POSITION", "ПОТЕРЯ ВОЗД. КИП: ПНЕВМОКЛАПАНЫ В БЕЗОП. ПОЛОЖ."],
    "計装空気 復旧": ["INSTR AIR RESTORED", "ВОЗДУХ КИП ВОССТАНОВЛЕН"],
    "計装空気 圧縮機・空気槽": ["INSTR AIR COMPRESSORS / RECEIVER", "КОМПРЕССОРЫ / РЕСИВЕР КИП"],
    "空気作動弁 (AOV)": ["AIR-OPERATED VALVES (AOV)", "ПНЕВМОКЛАПАНЫ (AOV)"],
    "圧縮機 A": ["COMP A", "КОМПР. A"], "圧縮機 B": ["COMP B", "КОМПР. B"],
    "圧縮機 A (常用)": ["COMP A (DUTY)", "КОМПР. A (РАБ.)"], "圧縮機 B (予備)": ["COMP B (STBY)", "КОМПР. B (РЕЗ.)"],
    "除湿器": ["DRYER", "ОСУШИТ."], "空気槽": ["RECEIVER", "РЕСИВЕР"], "空気槽 圧力": ["RECEIVER PRESS", "ДАВЛ. РЕСИВ."],
    "圧縮機 送気": ["COMP FLOW", "ПОДАЧА"], "空気 使用量": ["AIR USED", "РАСХОД"], "母管": ["HEADER", "МАГИСТР."], "母管 圧力": ["HEADER PRESS", "ДАВЛ. МАГ."],
    "計装空気 計器": ["INSTR AIR INST", "ПРИБОРЫ КИП"], "計装空気 記録計": ["INSTR AIR RECORDER", "САМОПИСЕЦ КИП"],
    "圧縮機・空気作動弁": ["COMPRESSORS / AOV", "КОМПРЕССОРЫ / AOV"],
    "計装空気 低": ["AIR LOW", "КИП НИЗК."], "予備機 運転": ["STBY RUN", "РЕЗ. В РАБ."],
    "逆転により破損": ["REVERSE ROT. DAMAGE", "ПОВР. ОБР. ВРАЩ."], "弁座 漏れ": ["SEAT LEAK", "ТЕЧЬ СЕДЛА"], "逆止弁 不良": ["CHECK V FAIL", "ОБР. КЛ. НЕИСПР."], "ポンプ 逆流": ["PUMP REVERSE FLOW", "ОБР. ТОК НАСОСА"],
    "ポンプ 損傷": ["PUMP DAMAGE", "ПОВРЕЖД. НАСОСА"], "弁 駆動部 故障": ["ACTUATOR FAIL", "ОТКАЗ ПРИВОДА"], "駆動部 故障 (操作不能)": ["ACTUATOR FAILED (NO REMOTE CTRL)", "ОТКАЗ ПРИВОДА (НЕТ УПР.)"], "手動ハンドル なし": ["NO HANDWHEEL", "НЕТ ШТУРВАЛА"],
    "現場報告": ["REPORTS", "ЗАЯВКИ"], "修理": ["REPAIR", "РЕМОНТ"], "作業 依頼": ["WORK REQ", "НАРЯД"], "作業": ["WORK", "НАРЯД"], "依頼": ["REQ", "ВЫДАТЬ"], "偶発故障": ["FAULTS", "ОТКАЗЫ"], "対象:": ["TARGET:", "ОБЪЕКТ:"], "未対応報告なし": ["NO OPEN REPORT", "НЕТ ЗАЯВОК"],
    "現場機器異常連絡票（運転日誌）": ["FIELD EQUIPMENT TROUBLE LOG", "ЖУРНАЛ ДЕФЕКТОВ"], "様式 保-61-01": ["FORM M-61-01", "ФОРМА 61-01"], "号機:": ["UNIT:", "БЛОК:"], "担当直:": ["SHIFT:", "СМЕНА:"], "第2直 保修班": ["SHIFT 2 MAINT", "СМ. 2 РЕМОНТ"], "件数:": ["COUNT:", "КОЛ-ВО:"],
    "機器": ["EQUIPMENT", "ОБОРУД."], "状態・故障内容": ["STATUS / FAULT", "СОСТОЯНИЕ / ДЕФЕКТ"], "検印": ["SIGN", "ВИЗА"],
    "4号機 BN-800": ["UNIT 4 BN-800", "№ 4 БН-800"], "5号機 CANDU 6": ["UNIT 5 CANDU 6", "№ 5 CANDU 6"], "6号機 VVER-1200": ["UNIT 6 VVER-1200", "№ 6 ВВЭР-1200"], "7号機 GTHTR300": ["UNIT 7 GTHTR300", "№ 7 GTHTR300"],
    "現場": ["LOCAL", "МЕСТ."], "作業依頼": ["WORK ORDER", "НАРЯД ВЫДАН"], "復旧": ["RESTORED", "ВОССТ."], "派遣": ["SENT TO", "ВЫСЛАН"], "到着": ["AT", "НА МЕСТЕ"], "引き揚げ": ["RECALLED", "ОТОЗВАН"], "現場員 移動中": ["FIELD OP EN ROUTE", "ОБХОДЧИК В ПУТИ"], "現場 手動ハンドル 操作可": ["LOCAL HANDWHEEL READY", "ШТУРВАЛ ГОТОВ"],
    "弁 固着": ["VALVE STUCK", "ЗАКЛИНИВАНИЕ"],
    "締切運転": ["DEADHEADED", "РАБОТА НА ЗАКР. НАПОР"],
    "キャビテーション": ["CAVITATION", "КАВИТАЦИЯ"],
    "主蒸気管": ["MS LINE", "ПАРОПРОВОД"],
    "主蒸気母管": ["MS HEADER", "ГПК"],
    "HRSG 高圧主蒸気管": ["HRSG HP MS LINE", "ПАРОПРОВОД ВД КУ"],
    "操作許可": ["PERMIT", "РАЗРЕШЕНО"],
    "許可": ["PERMIT", "РАЗР."],
    "故障: 弁固着": ["FAULT: VALVE STUCK", "ОТКАЗ: ЗАКЛИНИВ."],
    "AC 電源喪失 (操作不能)": ["AC POWER LOST (INOP)", "ПОТЕРЯ AC (НЕТ ПИТ.)"],
    "DC 電源喪失 (操作不能)": ["DC POWER LOST (INOP)", "ПОТЕРЯ DC (НЕТ ПИТ.)"],
    "計装空気 喪失 (フェイルセーフ動作)": ["IA LOST (FAIL-SAFE)", "ПОТЕРЯ КИП-ВОЗД. (Ф/С)"],
    "主蒸気隔離弁": ["MSIV", "БЗОК"],
    "主蒸気 暖管バイパス弁": ["MS WARMUP BYPASS V", "БАЙПАС ПРОГР. ПАРА"],
    "主蒸気 ドレン弁": ["MS DRAIN V", "ДРЕНАЖ ПАРА"],
    "主蒸気管 ドレン弁": ["MS LINE DRAIN V", "ДРЕНАЖ ПАРОПР."],
    "給水 ミニマムフロー弁": ["FW MIN FLOW V", "РЕЦИРК. ПЭН"],
    "BFP ミニマムフロー弁": ["BFP MIN FLOW V", "РЕЦИРК. ПЭН"],
    "FWP ミニマムフロー弁": ["FWP MIN FLOW V", "РЕЦИРК. ПЭН"],
    "FWP ミニマムフロー弁": ["FWP MIN FLOW V", "РЕЦИРК. ПЭН"],
    "MFP-1 ミニマムフロー弁": ["MFP-1 MIN FLOW V", "РЕЦИРК. ПЭН-1"],
    "MFP-2 ミニマムフロー弁": ["MFP-2 MIN FLOW V", "РЕЦИРК. ПЭН-2"],
    "真空破壊弁": ["VACUUM BREAKER", "СРЫВ ВАКУУМА"],
    "復水器 真空破壊弁": ["COND VACUUM BREAKER", "СРЫВ ВАКУУМА КОНД."],
    "給水隔離弁": ["FEED ISOL V", "ОТСЕЧ. ПВ"],
    "ECCS 注入弁": ["ECCS INJ V", "КЛ. ВПРЫСКА САОР"],
    "TDAFP 蒸気入口弁": ["TDAFP STEAM INLET V", "ПАР НА ТПН АПВ"],
    "RCIC 蒸気入口弁": ["RCIC STEAM INLET V", "ПАР НА RCIC"],
    "RCIC 注入弁": ["RCIC INJ V", "ВПРЫСК RCIC"],
    "主蒸気元弁": ["MAIN STEAM STOP V", "ГПЗ ОСТР. ПАРА"],
    "主蒸気元弁 A": ["MAIN STEAM STOP V A", "ГПЗ-A ОСТР. ПАРА"],
    "主蒸気元弁 B": ["MAIN STEAM STOP V B", "ГПЗ-B ОСТР. ПАРА"],
    "給水元弁": ["FEEDWATER ROOT V", "ГЗ ПИТ. ВОДЫ"],
    "充てん隔離弁": ["CHARGING ISOL V", "ОТСЕЧ. ПОДПИТКИ"],
    "抽出隔離弁": ["LETDOWN ISOL V", "ОТСЕЧ. ПРОДУВКИ"],
    "P-14 SG 水位異常高 隔離信号中": ["P-14 SG HI-HI LEVEL ISOL ACTIVE", "P-14 ВЫС. УРОВЕНЬ ПГ (ИЗОЛ.)"],
    "MSIV 隔離信号 継続中": ["MSIV ISOLATION SIGNAL ACTIVE", "СИГНАЛ ЗАКРЫТИЯ БЗОК"],
    "燃料ベント弁: 燃焼中かつ元弁開のため開阻止 (DBB 保護)": ["FUEL VENT: BLOCKED WHILE FIRED & ISOL OPEN (DBB)", "СБРОС ГАЗА: ЗАПРЕТ ПРИ ГОРЕНИИ И ОТКР. ГЗ (DBB)"],
    "SDS2 隔離弁: 運転中の閉止阻止 (安全停止系保護)": ["SDS2 ISOL V: CLOSE BLOCKED WHILE OPERATING", "ОТСЕЧ. SDS2: ЗАПРЕТ ЗАКР. ПРИ РАБОТЕ"],
    "主循環": ["MAIN CIRCULATION", "ГЦК"],
    "主蒸気・タービン": ["MAIN STEAM / TURBINE", "ОСТРЫЙ ПАР / ТУРБИНА"],
    "復水・給水": ["CONDENSATE / FEEDWATER", "КОНДЕНСАТ / ПИТ. ВОДА"],
    "ECCS・停止時冷却": ["ECCS / SHUTDOWN COOLING", "САОР / РАСХОЛАЖИВ."],
    "電磁逃がし弁 ERV-1": ["ELECTROMATIC RELIEF ERV-1", "ИПУ ERV-1"],
    "電磁逃がし弁 ERV-2": ["ELECTROMATIC RELIEF ERV-2", "ИПУ ERV-2"],
    "燃料ガス元弁": ["FUEL GAS ISOL V", "ГЗ ТОПЛ. ГАЗА"],
    "燃料ガス遮断弁": ["FUEL GAS STOP V", "СК ТОПЛ. ГАЗА"],
    "燃料ベント弁 (DBB)": ["FUEL VENT V (DBB)", "СБРОС ГАЗА (DBB)"],
    "燃料ベント弁": ["FUEL VENT V", "СБРОС ГАЗА"],
    "HP 主蒸気止め弁": ["HP STEAM STOP V", "СК ПАРА ВД"],
    "IP 主蒸気止め弁": ["IP STEAM STOP V", "СК ПАРА СД"],
    "LP 主蒸気止め弁": ["LP STEAM STOP V", "СК ПАРА НД"],
    "HP 暖管バイパス弁": ["HP WARMUP BYPASS V", "БАЙПАС ПРОГР. ВД"],
    "PORV-1 元弁": ["PORV-1 BLOCK V", "ОТСЕЧ. ПК КД-1"],
    "PORV-2 元弁": ["PORV-2 BLOCK V", "ОТСЕЧ. ПК КД-2"],
    "PORV-1 加圧器逃がし弁": ["PORV-1 RELIEF V", "ПК КД-1"],
    "PORV-2 加圧器逃がし弁": ["PORV-2 RELIEF V", "ПК КД-2"],
    "給水 A 系 出口弁": ["FEED LINE A OUTLET V", "ВЫХ. ПВ ЛИНИЯ A"],
    "給水 B 系 出口弁": ["FEED LINE B OUTLET V", "ВЫХ. ПВ ЛИНИЯ B"],
    "Ar カバーガス補給弁": ["Ar COVER GAS SUPPLY V", "ПОДАЧА Ar ГАЗА"],
    "Ar カバーガス放出弁": ["Ar COVER GAS VENT V", "СБРОС Ar ГАЗА"],
    "2次 Na ドレン弁": ["2ND Na DRAIN V", "СЛИВ Na 2К"],
    "AHX-1 隔離弁": ["AHX-1 ISOL V", "ОТСЕЧ. САОТ-1"],
    "AHX-2 隔離弁": ["AHX-2 ISOL V", "ОТСЕЧ. САОТ-2"],
    "加圧器 隔離弁": ["PZR ISOL V", "ОТСЕЧ. КД"],
    "抽出ブリード 隔離弁": ["BLEED ISOL V", "ОТСЕЧ. ПРОДУВКИ"],
    "SDC 入口隔離弁": ["SDC INLET ISOL V", "ВХ. ОТСЕЧ. SDC"],
    "SDC 出口隔離弁": ["SDC OUTLET ISOL V", "ВЫХ. ОТСЕЧ. SDC"],
    "減速材浄化 隔離弁": ["MOD PURIF ISOL V", "ОЧИСТКА ЗАМЕДЛ."],
    "SDS2 He 加圧弁": ["SDS2 He PRESS V", "НАДДУВ He SDS2"],
    "SDS2 毒物注入隔離弁": ["SDS2 POISON ISOL V", "ОТСЕЧ. ЯДА SDS2"],
    "加圧器スプレイ 元弁": ["PZR SPRAY ROOT V", "ГЗ ВПРЫСКА КД"],
    "PSV PRZ 逃し元弁": ["PSV PRZ BLOCK V", "ОТСЕЧ. ИПУ КД"],
    "ホウ酸注入弁": ["BORON INJ V", "ВВОД БОРА"],
    "純水希釈弁": ["DILUTION V", "РАЗБАВЛЕНИЕ"],
    "RHR 入口隔離弁": ["RHR INLET ISOL V", "ВХ. ОТСЕЧ. САОЗ/RHR"],
    "RHR 出口隔離弁": ["RHR OUTLET ISOL V", "ВЫХ. ОТСЕЧ. RHR"],
    "高圧注入 HPI 隔離弁": ["HPI ISOL V", "ОТСЕЧ. САОЗ ВД"],
    "PHRS 受動熱除去弁": ["PHRS PASSIVE COOL V", "КЛАПАН СПОТ"],
    "主 He 隔離弁": ["MAIN He ISOL V", "ГЗ КОНТУРА He"],
    "バイパス隔離弁": ["BYPASS ISOL V", "ОТСЕЧ. БАЙПАСА"],
    "He 充填弁": ["He CHARGE V", "ПОДАЧА He"],
    "He 抜出弁": ["He DISCHARGE V", "ОТБОР He"],
    "高圧タンク隔離弁": ["HP TANK ISOL V", "КЛ. БАКА ВД"],
    "低圧タンク隔離弁": ["LP TANK ISOL V", "КЛ. БАКА НД"],
    "He 精製入口弁": ["He PURIF INLET V", "ВХ. ОЧИСТКИ He"],
    "He 精製出口弁": ["He PURIF OUTLET V", "ВЫХ. ОЧИСТКИ He"],
    "SCS 入口隔離弁": ["SCS INLET ISOL V", "ВХ. ОТСЕЧ. SCS"],
    "SCS 出口隔離弁": ["SCS OUTLET ISOL V", "ВЫХ. ОТСЕЧ. SCS"],
    "前置冷却器バイパス弁": ["PRECOOLER BYPASS V", "БАЙПАС ОХЛАДИТ."],
    "VCS 吸気ダンパ A": ["VCS INTAKE DAMPER A", "ШИБЕР ВХ. VCS A"],
    "VCS 排気ダンパ B": ["VCS EXHAUST DAMPER B", "ШИБЕР ВЫХ. VCS B"],
    "RWST 吸込弁と格納容器サンプ再循環弁は同時開不可": ["RWST SUCT & SUMP RECIRC INTERLOCK", "БЛОКИР. RWST / ПРИЯМОК"],
    "サンプ水位不足 (格納容器サンプ再循環不可)": ["CV SUMP LEVEL TOO LOW", "НИЗК. УРОВЕНЬ ПРИЯМКА ГО"],
    "燃料ベント弁: 燃焼中または燃料元弁開中は開放不可 (DBB)": ["FUEL VENT: BLOCKED WHILE FIRED / ISOL OPEN (DBB)", "СБРОС ГАЗА: ЗАПРЕТ ПРИ ГОРЕНИИ / ОТКР. ГЗ (DBB)"]
  };
  var JA = /[\u3040-\u30ff\u4e00-\u9fff]/;
  var TR_EV = [
    [/^(.+) \/ (復旧|弁 固着|弁 駆動部 故障|ポンプ 損傷|弁座 漏れ|逆止弁 不良)$/, "$1 / $2", "$1 / $2"],
    [/^(.+): (手動ハンドル なし|駆動部 故障 \(操作不能\))$/, "$1: $2", "$1: $2"],
    [/^(.+): (復旧|作業依頼|弁 固着|弁 駆動部 故障|ポンプ 損傷|弁座 漏れ|逆止弁 不良)$/, "$1: $2", "$1: $2"],
    [/^現場員 (派遣|到着|引き揚げ): (.+)$/, "FIELD OP $1: $2", "ОБХОДЧИК $1: $2"],
    [/^手動 開動作中 \((\d+)%\)$/, "HANDWHEEL OPENING ($1%)", "ШТУРВАЛ ОТКР. ($1%)"],
    [/^手動 閉動作中 \((\d+)%\)$/, "HANDWHEEL CLOSING ($1%)", "ШТУРВАЛ ЗАКР. ($1%)"],
    [/^計装空気圧縮機 ([AB]) 自動起動 \(空気槽 圧力 低\)$/, "IA COMP $1 AUTO START (RECEIVER LOW)", "КОМПР. КИП $1 АВТОПУСК (НИЗК. ДАВЛ.)"],
    [/^計装空気圧縮機 ([AB]) 停止 \(交流電源 喪失\)$/, "IA COMP $1 STOP (AC LOST)", "КОМПР. КИП $1 ОТКЛ. (НЕТ AC)"],
    [/^計装空気圧縮機 ([AB]) 故障停止$/, "IA COMP $1 FAILED: TRIP", "КОМПР. КИП $1 ОТКАЗ: ОТКЛ."],
    [/^計装空気圧縮機 ([AB]): 故障中 \(修理要\)$/, "IA COMP $1 FAILED (REPAIR)", "КОМПР. КИП $1 ОТКАЗ (РЕМОНТ)"],
    [/^計装空気圧縮機 ([AB])$/, "IA COMP $1", "КОМПР. КИП $1"],
    [/^(.+?) キャビテーション警報 \(.*\)$/, "$1 CAVITATION (LOW SUCTION)", "$1 КАВИТАЦИЯ (НИЗК. ВСАС)"],
    [/^(.+?) キャビテーション \(入口弁 閉\)$/, "$1 CAVITATION (SUCT V CLOSED)", "$1 КАВИТАЦИЯ (ВСАС ЗАКР.)"],
    [/^(.+?): 過トルク トリップ$/, "$1: MOV TORQUE TRIP", "$1: ОТКЛ. ПО МОМЕНТУ"],
    [/^(.+?): 過トルク 復帰$/, "$1: TORQUE TRIP RESET", "$1: СБРОС МОМЕНТА"],
    [/^(.+?): 過トルク トリップ中 \(復帰要\)$/, "$1: TORQUE TRIP (RESET REQ)", "$1: ОТКЛ. ПО МОМЕНТУ (СБРОС)"],
    [/^(.+?) 昇温率 高 \(熱応力\)$/, "$1 HEAT-UP RATE HI (THERMAL STRESS)", "$1 СКОР. НАГРЕВА ВЫСОКА (ТЕРМОНАПР.)"],
    [/^(.+?) 逆流・逆転 \(逆止弁 不良\)$/, "$1 REVERSE FLOW (CHECK V FAIL)", "$1 ОБРАТНЫЙ ТОК (ОБР. КЛАПАН)"], [/^(.+?) 逆転により破損$/, "$1 DAMAGED BY REVERSE ROTATION", "$1 ПОВРЕЖД. ОТ ОБР. ВРАЩЕНИЯ"],
    [/^(.+): 中間開度の連続使用 \(振動・摩耗\)$/, "$1: LONG THROTTLING (VIBRATION / WEAR)", "$1: ДЛИТ. ДРОССЕЛИР. (ВИБР. / ИЗНОС)"], [/^(.+) 逆止弁$/, "$1 CHECK V", "$1 ОБР. КЛ."],
    [/^(.+?) キャビテーション破損・トリップ$/, "$1 DAMAGED BY CAVITATION: TRIP", "$1 РАЗРУШЕН КАВИТАЦИЕЙ: ОТКЛ."],
    [/^(.+?) 締切運転 温度上昇 \(.*\)$/, "$1 DEADHEADED: OVERHEATING", "$1 РАБОТА НА ЗАКР. НАПОР: НАГРЕВ"],
    [/^(.+?) 締切運転過熱により破損・トリップ$/, "$1 DAMAGED BY DEADHEAD: TRIP", "$1 ПОВРЕЖД. ОТ ПЕРЕГРЕВА: ОТКЛ."],
    [/^(.+?) ウォーターハンマー発生 \(.*\)$/, "$1 WATER HAMMER (NOT WARMED / DRAINED)", "$1 ГИДРОУДАР (НЕТ ПРОГРЕВА / ДРЕНАЖА)"],
    [/^[^:。]*ポンプ ([A-Za-zА-Яа-я0-9-]+)$/, "$1", "$1"],
    [/^(.+?) 過熱 \(出口弁 閉\)$/, "$1 OVERHEATED (DISCH V CLOSED)", "$1 ПЕРЕГРЕВ (НАПОР ЗАКР.)"]
  ];
  function tr(s, lang) {
    if (s == null) return "";
    var str = String(s);
    var l = lang || (typeof global.LANG === "string" ? global.LANG : (typeof document !== "undefined" && document.documentElement ? document.documentElement.lang : "ja"));
    if (!l || l === "ja") return str;
    var ru = l === "ru", idx = ru ? 1 : 0;
    if (TR_EX[str]) return TR_EX[str][idx];
    // Prefix wrappers (阻止/開阻止/閉阻止)
    var pm;
    if ((pm = /^(.+?)\s+(開阻止|閉阻止|阻止):\s*(.+)$/.exec(str))) {
      var pre0 = pm[2] === "開阻止" ? (ru ? "ЗАПРЕТ ОТКР.: " : "OPEN BLOCK: ") : (pm[2] === "閉阻止" ? (ru ? "ЗАПРЕТ ЗАКР.: " : "CLOSE BLOCK: ") : (ru ? "ЗАПРЕТ: " : "BLOCKED: "));
      return tr(pm[1], l) + " " + pre0 + tr(pm[3], l);
    }
    if ((pm = /^(開阻止|閉阻止|阻止):\s*(.+)$/.exec(str))) {
      var pre = pm[1] === "開阻止" ? (ru ? "ЗАПРЕТ ОТКР.: " : "OPEN BLOCK: ") : (pm[1] === "閉阻止" ? (ru ? "ЗАПРЕТ ЗАКР.: " : "CLOSE BLOCK: ") : (ru ? "ЗАПРЕТ: " : "BLOCKED: "));
      return pre + tr(pm[2], l);
    }
    if ((pm = /^(開動作中|閉動作中|中間保持)\s*\((\d+%)\)$/.exec(str))) {
      var act = pm[1] === "開動作中" ? (ru ? "ОТКРЫТИЕ" : "OPENING") : (pm[1] === "閉動作中" ? (ru ? "ЗАКРЫТИЕ" : "CLOSING") : (ru ? "ПРОМЕЖ." : "HOLD"));
      return act + " (" + pm[2] + ")";
    }
    // Dynamic interlocks
    if ((pm = /^(.+?):\s*前後差圧過大\s*\(([\d.]+)\s*MPa\s*>\s*([\d.]+)\s*MPa\)\s*[—-]\s*暖管バイパス弁で均圧要$/.exec(str))) {
      return ru ? (tr(pm[1], l) + ": ΔP ВЫС. (" + pm[2] + " MPa) — ПРОГРЕВ БАЙПАСОМ") : (tr(pm[1], l) + ": HIGH ΔP (" + pm[2] + " MPa > " + pm[3] + ") — EQUALIZE VIA BYP");
    }
    if ((pm = /^前後差圧 高\s*\(ΔP\s*([\d.]+)\s*MPa\s*[—-]\s*暖管バイパスで均圧\)$/.exec(str))) {
      return ru ? ("ΔP ВЫС. (" + pm[1] + " MPa) — ВЫРОВНЯТЬ БАЙПАСОМ") : ("HIGH ΔP (" + pm[1] + " MPa — EQUALIZE VIA BYP)");
    }
    if ((pm = /^MSIV 隔離信号 継続中\s*(\(.+\))$/.exec(str))) {
      return (ru ? "СИГНАЛ ЗАКРЫТИЯ БЗОК " : "MSIV ISOL SIGNAL ACTIVE ") + pm[1];
    }
    if ((pm = /^(.+?):\s*Na 凍結域\s*\(([\d.-]+)℃\s*<\s*150℃\)(?:\s*のため操作阻止)?$/.exec(str))) {
      return ru ? (tr(pm[1], l) + ": ЗАМЕРЗ. Na (" + pm[2] + "℃ < 150℃)") : (tr(pm[1], l) + ": Na FREEZE ZONE (" + pm[2] + "℃ < 150℃)");
    }
    if ((pm = /^2次 Na ドレン弁:\s*MCP-2-(\d)\s*運転中のため開阻止$/.exec(str))) {
      return ru ? ("СЛИВ Na 2К: ГЦН-2-" + pm[1] + " В РАБОТЕ (ЗАПРЕТ)") : ("2ND Na DRAIN: MCP-2-" + pm[1] + " RUNNING (BLOCKED)");
    }
    if ((pm = /^(SDC|RHR) 隔離弁:\s*過圧保護阻止\s*\(1次圧\s*([\d.]+)\s*MPa\s*\/\s*([\d.-]+)℃\s*>\s*([\d.]+)\s*MPa・(\d+)℃\)$/.exec(str))) {
      return ru ? (pm[1] + ": ЗАЩИТА ОТ ДАВЛ. (" + pm[2] + " MPa / " + pm[3] + "℃)") : (pm[1] + " OVERPRESS LOCK (" + pm[2] + " MPa / " + pm[3] + "℃ > " + pm[4] + " MPa)");
    }
    if ((pm = /^SCS 隔離弁:\s*逆流・過圧阻止\s*\(.+?(\d+)\s*rpm.*$/.exec(str))) {
      return ru ? ("SCS: ЗАПРЕТ ОБР. ПОТОКА (" + pm[1] + " rpm)") : ("SCS REV-FLOW LOCK (" + pm[1] + " rpm)");
    }
    if ((pm = /^(\d+)号 入口弁:\s*バイパス弁が全開でない.*$/.exec(str))) {
      return ru ? ("АГР. " + pm[1] + " ЗАТВ.: БАЙПАС НЕ ОТКР.") : ("UNIT " + pm[1] + " IV: BYPASS NOT OPEN");
    }
    if ((pm = /^(\d+)号 入口弁:\s*吸出し管ゲートが全開でない.*$/.exec(str))) {
      return ru ? ("АГР. " + pm[1] + " ЗАТВ.: ЩИТ НБ НЕ ОТКР.") : ("UNIT " + pm[1] + " IV: DRAFT GATE NOT OPEN");
    }
    if ((pm = /^(\d+)号 吸出し管ゲート:\s*入口弁が全閉でない.*$/.exec(str))) {
      return ru ? ("АГР. " + pm[1] + " ЩИТ НБ: ЗАТВОР НЕ ЗАКР.") : ("UNIT " + pm[1] + " DRAFT GATE: IV NOT CLOSED");
    }
    if ((pm = /^(.+?):\s*弁 固着故障.*$/.exec(str))) {
      return ru ? (tr(pm[1], l) + ": ЗАКЛИНИВАНИЕ") : (tr(pm[1], l) + ": VALVE STUCK");
    }
    if ((pm = /^(.+?):\s*(AC 電源喪失.*|DC 電源喪失.*|計装空気 喪失.*)$/.exec(str))) {
      return tr(pm[1], l) + ": " + tr(pm[2], l);
    }
    // 事象・警報の文: 「<機器> <できごと>」。$1 の機器名は、この表と号機の訳で訳す
    for (var ei = 0; ei < TR_EV.length; ei++) {
      if ((pm = TR_EV[ei][0].exec(str))) {
        return TR_EV[ei][ru ? 2 : 1].replace(/\$(\d)/g, function (_, k) { var g = pm[+k] || ""; return JA.test(g) ? tr(g, l) : g; });
      }
    }
    // Parameterized valve labels
    var reps = [
      [/^主循環ポンプ P-(\d) (入口弁|出口弁)$/, function (_, n, io) { return ru ? ("ГЦН-" + n + (io === "入口弁" ? " ВСАС" : " НАП.")) : ("MCP-" + n + (io === "入口弁" ? " SUCT V" : " DISCH V")); }],
      [/^復水ポンプ CP-(\d)$/, ru ? "КЭН-$1" : "CEP CP-$1"],
      [/^循環水ポンプ CWP?-(\d)$/, ru ? "ЦН-$1" : "CW PUMP CW-$1"],
      [/^復水ポンプ КЭН-(\d) 吐出弁$/, ru ? "КЭН-$1 НАП." : "CEP-$1 DISCH V"],
      [/^循環水ポンプ CW-(\d) 吐出弁$/, ru ? "ЦН-$1 НАП." : "CW-$1 DISCH V"],
      [/^КЭН-(\d) 吐出$/, ru ? "КЭН-$1 НАП." : "CEP-$1 DISCH"],
      [/^給水ポンプ (\d) (入口弁|出口弁)$/, function (_, n, io) { return ru ? ("ПЭН-" + n + (io === "入口弁" ? " ВСАС" : " НАП.")) : ("FWP-" + n + (io === "入口弁" ? " SUCT V" : " DISCH V")); }],
      [/^ECCS ポンプ P-(\d) (吸込弁|吐出弁)$/, function (_, n, io) { return ru ? ("САОР-" + n + (io === "吸込弁" ? " ВСАС" : " НАП.")) : ("ECCS-" + n + (io === "吸込弁" ? " SUCT V" : " DISCH V")); }],
      [/^停止時冷却 ループ (\d) (入口弁|出口弁)$/, function (_, n, io) { return ru ? ("РАСХ. П" + n + (io === "入口弁" ? " ВХ." : " ВЫХ.")) : ("SDC LOOP " + n + (io === "入口弁" ? " IN V" : " OUT V")); }],
      [/^脱塩器 ([AB]) 入口弁$/, function (_, ab) { return ru ? ("БОУ-" + ab + " ВХ.") : ("POLISHER " + ab + " IN V"); }],
      [/^2次 Na ループ(\d) 隔離弁$/, function (_, k) { return ru ? ("ОТСЕЧ. Na 2К-" + k) : ("2ND Na LOOP " + k + " ISOL V"); }],
      [/^2次 Na ループ(\d) ドレン弁$/, function (_, k) { return ru ? ("СЛИВ Na 2К-" + k) : ("2ND Na LOOP " + k + " DRAIN V"); }],
      [/^2次ループ(\d) Na ドレン弁$/, function (_, k) { return ru ? ("СЛИВ Na 2К-" + k) : ("2ND LOOP " + k + " Na DRAIN V"); }],
      [/^SG-(\d) (主蒸気隔離弁|主給水隔離弁|蒸気隔離弁|給水隔離弁)$/, function (_, k, t) {
        var st = t.indexOf("蒸気") >= 0;
        return ru ? ("ПГ-" + k + (st ? " MSIV" : " ОТСЕЧ. ПВ")) : ("SG-" + k + (st ? " MSIV" : " MFIV"));
      }],
      [/^FIV-(\d) 主給水隔離弁$/, function (_, k) { return ru ? ("ПГ-" + k + " ОТСЕЧ. ПВ") : ("FIV-" + k + " MFIV"); }],
      [/^ARV-(\d) 元弁$/, function (_, k) { return ru ? ("БРУ-А-" + k + " ГЗ") : ("ARV-" + k + " BLOCK V"); }],
      [/^AFW-D(\d) 出口弁$/, function (_, k) { return ru ? ("АПВ-D" + k + " ВЫХ.") : ("AFW-D" + k + " OUT V"); }],
      [/^MSIV-(\d) (内側|外側)弁?$/, function (_, k, s2) { return ru ? ("БЗОК-" + k + (s2 === "内側" ? " ВНУТР." : " НАРУЖ.")) : ("MSIV-" + k + (s2 === "内側" ? " IN" : " OUT")); }],
      [/^SRV-(\d) 逃し安全弁$/, function (_, k) { return ru ? ("ПК SRV-" + k) : ("SRV-" + k + " RELIEF V"); }],
      [/^主蒸気隔離弁 (MSIV|MSIV)-(\d)$/, function (_, pfx, k) { return ru ? ("БЗОК-" + k) : (pfx + "-" + k); }],
      [/^再循環 ([AB])系? (吸込弁|吐出弁)$/, function (_, ab, io) { return ru ? ("РЕЦИРК. " + ab + (io === "吸込弁" ? " ВСАС" : " НАП.")) : ("RECIRC " + ab + (io === "吸込弁" ? " SUCT V" : " DISCH V")); }],
      [/^(BFP|FWP|MFP|HTP|FWP)-([A-C1-4]) (吸込弁|吐出弁)$/, function (_, pfx, id2, io) {
        var rp = (pfx === "BFP" || pfx === "FWP" || pfx === "MFP") ? "FWP" : pfx;
        return ru ? (rp + "-" + id2 + (io === "吸込弁" ? " ВСАС" : " НАП.")) : (pfx + "-" + id2 + (io === "吸込弁" ? " SUCT V" : " DISCH V"));
      }],
      [/^1次重水ポンプ HTP-(\d) (吸込弁|吐出弁)$/, function (_, k, io) { return ru ? ("HTP-" + k + (io === "吸込弁" ? " ВСАС" : " НАП.")) : ("HTP-" + k + (io === "吸込弁" ? " SUCT V" : " DISCH V")); }],
      [/^(?:循環水ポンプ |循環水 )?CW-(\d) 吐出弁$/, function (_, k) { return ru ? ("ЦН-" + k + " НАП.") : ("CW-" + k + " DISCH V"); }],
      [/^(?:復水ポンプ )?CP-(\d) 吐出弁$/, function (_, k) { return ru ? ("КЭН-" + k + " НАП.") : ("CP-" + k + " DISCH V"); }],
      [/^主ループ (\d) 隔離弁 MGV$/, function (_, k) { return ru ? ("ГЗЗ ПЕТЛИ " + k) : ("LOOP " + k + " ISOL MGV"); }],
      [/^蓄圧注入 HA-(\d) 隔離弁$/, function (_, k) { return ru ? ("ОТСЕЧ. ГЕ-" + k) : ("ACC HA-" + k + " ISOL V"); }],
      [/^SG-(\d) 給水隔離弁$/, function (_, k) { return ru ? ("ПГ-" + k + " ОТСЕЧ. ПВ") : ("SG-" + k + " FIV"); }],
      [/^空冷送風機-(\d) 入口ダンパ$/, function (_, k) { return ru ? ("ВЕНТ.-" + k + " ШИБЕР") : ("FAN-" + k + " INLET DAMPER"); }],
      [/^水圧管 (\d) (入口弁|バイパス弁)$/, function (_, k, t) { return ru ? ("ВОДОВОД " + k + (t === "入口弁" ? " ЗАТВОР" : " БАЙПАС")) : ("PENSTOCK " + k + (t === "入口弁" ? " INLET V" : " BYPASS V")); }],
      [/^(\d)号 (入口弁|バイパス(?:均圧)?弁|吸出し管ゲート).*$/, function (_, k, t) {
        if (t === "入口弁") return ru ? ("АГР. " + k + " ЗАТВОР") : ("UNIT " + k + " INLET V");
        if (t.indexOf("バイパス") === 0) return ru ? ("АГР. " + k + " БАЙПАС") : ("UNIT " + k + " EQ BYP V");
        return ru ? ("АГР. " + k + " ЩИТ НБ") : ("UNIT " + k + " DRAFT GATE");
      }]
    ];
    for (var ri = 0; ri < reps.length; ri++) {
      if (reps[ri][0].test(str)) return str.replace(reps[ri][0], reps[ri][1]);
    }
    // Page-level dictionary fallback
    var pageDict = global.PPS_PAGE_LANG && global.PPS_PAGE_LANG.t;
    if (pageDict && pageDict[str]) return pageDict[str][idx];
    if (global.I18N && global.I18N[str]) {
      var en = global.I18N[str];
      if (!ru) return en;
      if (global.I18N_RU && global.I18N_RU[str]) return global.I18N_RU[str];
      return (global.PPS_ru && global.PPS_ru(en)) || en;
    }
    if (global.PPS_EN_TABS && global.PPS_EN_TABS[str]) {
      var en2 = global.PPS_EN_TABS[str];
      if (!ru) return en2;
      return (global.PPS_ru && global.PPS_ru(en2)) || en2;
    }
    if (typeof global._word === "function") {
      var w = global._word(str);
      if (w) return w;
    }
    // Token fallback so zero Japanese leaks into #ppVNm / #ppVIl
    var out = str;
    var toks = [
      ["暖管バイパス弁", ru ? "БАЙПАС ПРОГР." : "WARMUP BYP"],
      ["ミニマムフロー弁", ru ? "РЕЦИРК." : "MIN FLOW V"],
      ["主蒸気隔離弁", ru ? "БЗОК" : "MSIV"],
      ["給水隔離弁", ru ? "ОТСЕЧ. ПВ" : "FIV"],
      ["蒸気隔離弁", ru ? "ОТСЕЧ. ПАРА" : "STM ISOL V"],
      ["真空破壊弁", ru ? "СРЫВ ВАК." : "VAC BRKR"],
      ["隔離弁", ru ? "ОТСЕЧ. КЛ." : "ISOL V"],
      ["吸込弁", ru ? "КЛ. ВСАС." : "SUCT V"],
      ["吐出弁", ru ? "КЛ. НАП." : "DISCH V"],
      ["入口弁", ru ? "ВХ. КЛ." : "INLET V"],
      ["出口弁", ru ? "ВЫХ. КЛ." : "OUTLET V"],
      ["ドレン弁", ru ? "ДРЕНАЖ" : "DRAIN V"],
      ["元弁", ru ? "ГЗ" : "ROOT V"],
      ["ダンパ", ru ? "ШИБЕР" : "DAMPER"],
      ["開阻止", ru ? "ЗАПРЕТ ОТКР." : "OPEN BLOCK"],
      ["閉阻止", ru ? "ЗАПРЕТ ЗАКР." : "CLOSE BLOCK"],
      ["阻止", ru ? "ЗАПРЕТ" : "BLOCKED"],
      ["運転中", ru ? "В РАБОТЕ" : "RUNNING"],
      ["閉鎖不可", ru ? "НЕЛЬЗЯ ЗАКР." : "CANNOT CLOSE"],
      ["開放不可", ru ? "НЕЛЬЗЯ ОТКР." : "CANNOT OPEN"],
      ["弁", ru ? "КЛ." : "V"]
    ];
    for (var ti = 0; ti < toks.length; ti++) {
      if (out.indexOf(toks[ti][0]) >= 0) out = out.split(toks[ti][0]).join(toks[ti][1]);
    }
    return out;
  }

  /* 号機のページの翻訳 (_render) に、弁と配管の事象・警報の文の訳を足す。ページの表で訳せなかった日本語の文だけを受け持つ */
  function hookRender() {
    var o = global._render;
    if (typeof o !== "function" || o._pv) return;
    var f = function (orig) {
      var out = o.apply(this, arguments);
      if (out !== orig || typeof orig !== "string" || !JA.test(orig)) return out;
      var l = (typeof LANG !== "undefined") ? LANG : "ja";
      if (l !== "en" && l !== "ru") return out;
      var core = orig.replace(/\s+/g, " ").trim(), t = tr(core, l);
      if (t === core || JA.test(t)) return out;
      var m = /^(\s*)[\s\S]*?(\s*)$/.exec(orig);
      return m[1] + t + m[2];
    };
    f._pv = 1; global._render = f;
  }
  if (typeof document !== "undefined") {
    hookRender();
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", hookRender);
  }

  var api = { install: install, VF: VF, isCold: isCold, stepWarm: stepWarm, stepPumpGuard: stepPumpGuard, stepAir: stepAir, airInit: airInit, airCmd: airCmd, IA: IA, LOSS: LOSS, drnFrac: drnFrac, mfvF: mfvF, revN: revN, TQ: TQ, FILL: FILL, fillInit: fillInit, stepFill: stepFill, fillF: fillF, heatPipe: heatPipe, HEAT: HEAT, warmDraw: warmDraw, warmVals: warmVals, HAND: HAND, handTime: handTime, crewCmd: crewCmd, crewStep: crewStep, linkMaint: linkMaint, FIX_T: FIX_T, tr: tr };
  global.PPValves = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);

