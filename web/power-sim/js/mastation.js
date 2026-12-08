/* 調節計(M/A ステーション)。全号機の、開き具合を変える弁の操作に使う(2026-12-07 ユーザーが案2「縦形の調節計」に決めた)。
 * 実物の縦形の調節計(縦長の計器)にならう: 上から 名札 / 縦形の開度計 / 自動・手動 / 閉・開。
 *   開度計: 赤い針 = 実際の弁の開度(弁の位置の発信器)、右の黒い三角 = 指令(調節計の出力)。目盛の上の端が「開」、下の端が「閉」。
 *   自動・手動: 照光押ボタン。選んでいる方が点く。自動にできない弁(手動操作器)はこの段が無い。
 *   閉・開: 手動の時、押している間だけ指令が動く(ランプ速度 ramp 秒で全域)。離すと止まる。自動の時は押しても何も起きない。
 * 物理: 弁は動く速さの限り(stroke 秒で全開⇔全閉)で指令を追う。tripClose(秒)を付けた弁は、blocked(トリップ)の間その速さで全閉へ。弁が固着・トリップで閉じた時などは、号機の計算の方が勝つ
 *   (動かす値を step の前に入れ、号機の step が固着・トリップを後から当てる)。
 *   自動の時は号機の制御が弁を動かし、手動の指令はその開度を追う(自動→手動に切り替えても弁がはねない)。
 * 指令・手動のランプ速度は号機の計算の中(sim.__ma)に持つので、保存・マルチプレイの同期にも乗る。
 * 使い方(号機のページ): <div class="ma" data-ma="fw"></div> を置き、
 *   PPSMA.sim(function(){ return sim; });
 *   PPSMA.add({ id:"fw", name:"給水弁", tag:"FCV-37", auto:true, stroke:15, ramp:40,
 *     get:function(s){…0〜1}, set:function(s,v){…}, isAuto:function(s){…}, setAuto:function(s,on){…}, blocked:function(s){…},
 *     tripClose:0.5(トリップで全閉する秒), grp:"T"(マルチプレイで操作できる役割),
 *     stroke は数か関数(s→秒)、demand(s→0〜1)は自動の時に黒い三角で出す制御の出力(無ければ開度) });
 * このファイルは号機の計算(engine)の後、js/scenwin.js の前に読む(弁を動かす呼び出しを「運転員の操作」に数えないため)。
 * 1号機(js/app.js)は acts:{a,m,c,o} に操作の名前(data-act)を書く。ボタンにその data-act を付けるだけで、押した時の処理・
 *   長押し(CV_HOLD)・マルチプレイ・訓練の記録は 1号機の仕組みのまま。弁を動かすのも 1号機の計算(rbmk-bop.js など)。 */
(function () {
  "use strict";
  var DEFS = {}, getSim = function () { return null; }, hold = {}, wrapped = [];
  var WN = 6.0, ZETA = 0.55;                       // 針の動き(js/needle.js と同じ式)
  var MB = "'Power Panel Meiban','Power Panel Maru',sans-serif";

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function strokeOf(d, s) { var v = typeof d.stroke === "function" ? d.stroke(s) : d.stroke; return v > 0 ? v : 15; }
  function st(s, d) {
    var m = s.__ma || (s.__ma = {});
    if (!m[d.id]) { var p = clamp(d.get(s), 0, 1); m[d.id] = { cmd: p }; }
    return m[d.id];
  }

  /* ---------- 弁の動き(号機の step の前に、前の step の時間ぶん動かす) ---------- */
  function move(s, dt) {
    Object.keys(DEFS).forEach(function (id) {
      if (DEFS[id].acts) return;                         // 1号機: 弁は号機のページの操作(data-act)で動く
      var d = DEFS[id], m = st(s, d), pos = clamp(d.get(s), 0, 1);
      var auto = d.auto && d.isAuto(s), blk = d.blocked && d.blocked(s);
      if (blk && d.tripClose && pos > 0) {               // トリップ: 弁は油圧が抜けて速く全閉する(復帰しても閉のまま。運転員が開けていく)
        pos = Math.max(0, pos - dt / d.tripClose); d.set(s, pos);
      }
      if (auto || blk) { m.cmd = pos; return; }          // 自動・トリップ中: 指令は開度を追う
      var dir = hold[id] || 0;
      if (dir) m.cmd = clamp(m.cmd + dir * dt / d.ramp, 0, 1);
      var sk = strokeOf(d, s);
      var np = pos + clamp(m.cmd - pos, -dt / sk, dt / sk);
      if (np !== pos) d.set(s, np);
    });
  }
  function wrap(P) {
    if (!P || !P.step || P.step.__ma) return;
    var f = P.step;
    P.step = function () {
      if (this.__maDt > 0) move(this, this.__maDt);
      var t0 = this.t, r = f.apply(this, arguments);
      this.__maDt = typeof this.t === "number" && typeof t0 === "number" ? Math.max(0, this.t - t0) : 0;
      return r;
    };
    P.step.__ma = true; wrapped.push(P);
  }
  [window.PowerPlantSim, window.PowerPlantSimPWR, window.PowerPlantSimBWR, window.PowerPlantSimSteam, window.PowerPlantSimGTCC, window.PowerPlantSimHydro]
    .forEach(function (a) { if (a) wrap(a.Simulator && a.Simulator.prototype || a.SteamSim && a.SteamSim.prototype || a.GTCCSim && a.GTCCSim.prototype || a.HydroSim && a.HydroSim.prototype); });

  /* ---------- 見た目 ---------- */
  var MW = 88, MH = 66, Y0 = 12, Y1 = MH - 12;
  function Y(v) { return Y1 - (Y1 - Y0) * v / 100; }
  function meterSvg() {
    var t = "";
    for (var i = 0; i <= 20; i++) {
      var y = Y(i * 5), big = i % 10 === 0, mid = i % 2 === 0;
      t += '<line x1="' + (big ? 33 : mid ? 36 : 38) + '" y1="' + y + '" x2="43" y2="' + y + '" stroke="#1b1b18" stroke-width="' + (big ? 1.1 : 0.6) + '"/>';
    }
    t += '<line x1="43" y1="' + Y(0) + '" x2="43" y2="' + Y(100) + '" stroke="#1b1b18" stroke-width=".6"/>';
    [0, 50, 100].forEach(function (n) { t += '<text x="31" y="' + (Y(n) + 2.3) + '" font-size="6.4" text-anchor="end" fill="#1b1b18">' + n + '</text>'; });
    return '<svg class="ma-m" width="' + MW + '" height="' + MH + '" viewBox="0 0 ' + MW + ' ' + MH + '">' +
      '<rect x="10.5" y=".5" width="' + (MW - 21) + '" height="' + (MH - 1) + '" rx="1.5" fill="#121311" stroke="#4b4e48"/>' +
      '<rect x="13" y="3" width="' + (MW - 26) + '" height="' + (MH - 6) + '" fill="#efeee6"/>' + t +
      '<text class="ma-o" x="' + (MW / 2) + '" y="9" font-size="6.4" text-anchor="middle" fill="#1b1b18" style="font-family:' + MB + '">開</text>' +
      '<text class="ma-c" x="' + (MW / 2) + '" y="' + (MH - 3.6) + '" font-size="6.4" text-anchor="middle" fill="#1b1b18" style="font-family:' + MB + '">閉</text>' +
      '<text x="' + (MW - 17) + '" y="' + (MH - 3.6) + '" font-size="5.4" text-anchor="end" fill="#555">%</text>' +
      '<path class="ma-cmd" d="M' + (MW - 15) + ',0 l-5.5,-3.3 v6.6 z" fill="#111"/>' +
      '<rect class="ma-n" x="32" y="-0.9" width="' + (MW - 56) + '" height="1.8" fill="#d22"/></svg>';
  }
  function build(el, d) {
    el.innerHTML = ""; el.setAttribute("data-ma-built", "1");
    var inst = { el: el, nx: null, nv: 0 }; d.inst = d.inst || []; d.inst.push(inst);   // 同じ弁の調節計を何か所にも置ける(1号機の主操作盤とタブ)
    if (!el.id) el.id = "ma-" + d.id + (d.inst.length > 1 ? "-" + d.inst.length : "");                    // マルチプレイ: ゲストの押す操作をこの名前でホストへ送る(js/mp-plant.js)
    if (d.grp) el.setAttribute("data-mp-grp", d.grp);    // 誰が操作できるか(R=1 人目 T=2 人目の操作員)
    var plate = document.createElement("div"); plate.className = "ma-tag";
    var nm = document.createElement("b"); nm.textContent = d.name; plate.appendChild(nm);
    if (d.tag) { var tg = document.createElement("span"); tg.textContent = d.tag; plate.appendChild(tg); }
    el.appendChild(plate);
    el.insertAdjacentHTML("beforeend", meterSvg());
    function row(keys) {
      var r = document.createElement("div"); r.className = "ma-row";
      keys.forEach(function (k) {
        var b = document.createElement("button"); b.type = "button"; b.setAttribute("data-ma-k", k[0]); b.textContent = k[1];
        if (d.acts && d.acts[k[0]]) b.setAttribute("data-act", d.acts[k[0]]);
        r.appendChild(b);
      });
      el.appendChild(r); return r;
    }
    if (d.auto) row([["a", "自動"], ["m", "手動"]]);
    row([["c", "閉"], ["o", "開"]]);
    inst.needle = el.querySelector(".ma-n"); inst.cmdEl = el.querySelector(".ma-cmd");
    inst.ba = el.querySelector('[data-ma-k="a"]'); inst.bm = el.querySelector('[data-ma-k="m"]');
    if (d.acts) return;                                  // 1号機: 押した時の処理・長押し・マルチプレイは号機のページ(js/app.js)の data-act のまま
    // 押す: 自動・手動は押した時、閉・開は押している間
    el.addEventListener("pointerdown", function (e) {
      var b = e.target.closest && e.target.closest("[data-ma-k]"); if (!b) return;
      var k = b.getAttribute("data-ma-k"), s = getSim(); if (!s) return;
      if ((k === "a" || k === "m") && d.blocked && d.blocked(s)) return;   // トリップ・待機中は切り替えられない
      if (k === "a" && d.auto) { d.setAuto(s, true); log(d, "auto"); }
      else if (k === "m" && d.auto) { st(s, d).cmd = clamp(d.get(s), 0, 1); d.setAuto(s, false); log(d, "man"); }
      else if (k === "o" || k === "c") {
        if (d.auto && d.isAuto(s)) return;                 // 自動の時は効かない(押すと沈むだけ)
        hold[d.id] = k === "o" ? 1 : -1; d.holdBtn = b; log(d, k === "o" ? "open" : "close");
      }
    });
    function release(e) { var b = e.target.closest && e.target.closest("[data-ma-k]"); if (b && b === d.holdBtn) { hold[d.id] = 0; d.holdBtn = null; } }
    ["pointerup", "pointercancel", "pointerleave", "pointerout"].forEach(function (ev) { el.addEventListener(ev, release, true); });
    document.addEventListener("pointerup", function () { if (d.holdBtn) { hold[d.id] = 0; d.holdBtn = null; } });
  }
  // 訓練の記録(js/scenwin.js が PPSOpLog を受ける)
  function log(d, what) { try { if (window.PPSOpLog) window.PPSOpLog({ kind: "act", act: "mv-" + d.id + "-" + what }); } catch (e) {} }

  function scan(root) {
    Array.prototype.forEach.call(root.querySelectorAll("[data-ma]:not([data-ma-built])"), function (el) {
      var d = DEFS[el.getAttribute("data-ma")]; if (d) build(el, d);
    });
    if (!raf && Object.keys(DEFS).length) raf = requestAnimationFrame(frame);
  }
  var raf = 0, lastT = 0;
  function frame(t) {
    var dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 0.016; lastT = t;
    var s = getSim();
    Object.keys(DEFS).forEach(function (id) {
      var d = DEFS[id]; if (!s || !d.inst) return;
      var vis = d.inst.filter(function (q) { return q.el.isConnected; });
      if (!vis.length) return;
      var pos = clamp(d.get(s), 0, 1) * 100, auto = !!(d.auto && d.isAuto(s)), cmd;
      if (d.acts) cmd = (d.demand ? clamp(d.demand(s), 0, 1) : pos / 100) * 100;
      else cmd = (auto || (d.blocked && d.blocked(s)) ? (d.demand ? clamp(d.demand(s), 0, 1) : pos / 100) : st(s, d).cmd) * 100;
      vis.forEach(function (q) {
        // 見えていない所(ほかのタブ)の調節計は、針を今の値に置くだけ(見せた時に針が飛んでこない)
        if (q.el.offsetParent === null || document.hidden) { q.nx = pos; q.nv = 0; }
        else if (q.nx == null) { q.nx = pos; q.nv = 0; }
        else {   // 針: 慣性のある 2 次の系
          var n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
          for (var i = 0; i < n; i++) {
            q.nv += (WN * WN * (pos - q.nx) - 2 * ZETA * WN * q.nv) * h; q.nx += q.nv * h;
            if (q.nx < -1.5) { q.nx = -1.5; q.nv = -q.nv * 0.3; } else if (q.nx > 101.5) { q.nx = 101.5; q.nv = -q.nv * 0.3; }   // 止めピン
          }
        }
        var ny = Y(q.nx).toFixed(2), cy = Y(cmd).toFixed(2);
        if (q.needle.getAttribute("transform") !== "translate(0 " + ny + ")") q.needle.setAttribute("transform", "translate(0 " + ny + ")");
        if (q.cmdEl.getAttribute("transform") !== "translate(0 " + cy + ")") q.cmdEl.setAttribute("transform", "translate(0 " + cy + ")");
        if (q.ba && q.ba.classList.contains("on") !== auto) q.ba.classList.toggle("on", auto);
        if (q.bm && q.bm.classList.contains("on") === auto) q.bm.classList.toggle("on", !auto);
      });
    });
    raf = requestAnimationFrame(frame);
  }

  window.PPSMA = {
    sim: function (f) { getSim = f; },
    add: function (d) {
      d.ramp = d.ramp || 50; DEFS[d.id] = d;
      var go = function () { scan(document); };
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
    },
    // 後から作った所(1号機の配管操作のタブなど)にある <div class="ma" data-ma="…"> を組み立てる
    scan: function (root) { scan(root || document); },
    cur: function () { return getSim(); },
    defs: DEFS,
    _move: move, _hold: hold
  };
})();
