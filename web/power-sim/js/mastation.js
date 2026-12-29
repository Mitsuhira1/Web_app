/* 調節計(M/A ステーション)と設定器。全号機の、開き具合を変える弁の操作と、設定値(−/＋ で変えていた物)の操作に使う。
 * 2026-12-07 ユーザーが案2「縦形の調節計」に決めた。2026-12-08 ユーザーの指示「弁以外にも、プラスマイナスのボタンはダサいので調節弁のスタイルに合わせて」で設定器も同じ形にした。
 * 2026-12-26 ユーザーが見本の B 案に決めた(「こういう計器も不自然」「日本の原発（youtubeの訓練映像）を参考に作り直して」)。川内1号の縦形の調節計にならい、
 * 黒い本体の上に白い名札、左に縦の計器、右の列に自動・手動の灯と △▽ のキー。計器はほかの指示計と同じ黒い窓・LED の棒。箱の幅は 96px のまま:
 *   弁(自動にできる物): 名札 / 計器 + 右に 自動・手動・開・閉
 *   弁(手動だけの物):   名札 / 計器 + 右に 開・閉 / 開度の数字の窓
 *   設定器(kind:"sp"):   名札 / 計器 + 右に 上げ・下げ / 設定値の数字の窓
 *   計器: LED の棒 = 実際の弁の開度(設定器は今の値。無ければ棒なし)、右の橙の三角 = 指令(設定器は設定値)。1号機(js/mcr.js を読まない)だけは、ほかの指示計に合わせて白い目盛板・黒い指針・赤い三角。目盛の上の端が「開」、下の端が「閉」。
 *   自動・手動: 照光押ボタン。選んでいる方が点く。
 *   閉・開: 手動の時、押している間だけ指令が動く(ランプ速度 ramp 秒で全域)。離すと止まる。自動の時に押すと手動に替わって動く(1号機と同じ)。
 *   下げ・上げ: 1 回押すと 1 目(号機の計算の刻み)だけ設定値が動く(前の −/＋ と同じ)。押し続けると 0.45 秒後から 0.1 秒ごとに続けて動く(離すと即止まる)。
 * 計器の縦の長さは、置いた所の高さに合わせて伸びる(並べた調節計の箱は同じ高さになる。2026-12-08 ユーザーの指示「下にスペースが空きすぎ」)。
 * 物理: 弁は動く速さの限り(stroke 秒で全開⇔全閉)で指令を追う。tripClose(秒)を付けた弁は、blocked(トリップ)の間その速さで全閉へ。弁が固着・トリップで閉じた時などは、号機の計算の方が勝つ
 *   (動かす値を step の前に入れ、号機の step が固着・トリップを後から当てる)。
 *   自動の時は号機の制御が弁を動かし、手動の指令はその開度を追う(自動→手動に切り替えても弁がはねない)。
 * 指令・手動のランプ速度は号機の計算の中(sim.__ma)に持つので、保存・マルチプレイの同期にも乗る。
 * 使い方(号機のページ): <div class="ma" data-ma="fw"></div> を置き、
 *   PPSMA.sim(function(){ return sim; });  PPSMA.opt({ dig:"win num" })(数字の窓の class。号機の 7 セグ・枠が付く class)
 *   PPSMA.add({ id:"fw", name:"給水弁", tag:"FCV-37", auto:true, stroke:15, ramp:40,
 *     get:function(s){…0〜1}, set:function(s,v){…}, isAuto:function(s){…}, setAuto:function(s,on){…}, blocked:function(s){…},
 *     act:function(s){…0〜1}(棒に出す実際の値。動かす物(get)が目標で、実際の値が遅れて追う時に付ける。7号機の在庫量),
 *     tripClose:0.5(トリップで全閉する秒), grp:"T"(マルチプレイで操作できる役割),
 *     stroke は数か関数(s→秒)、demand(s→0〜1)は自動の時に橙の三角で出す制御の出力(無ければ開度) });
 *   設定器: PPSMA.add({ id:"pset", kind:"sp", name:"出力設定", tag:"33-01", lo:0, hi:120, labels:[0,60,120], unit:"%", dec:1, cells:4,
 *     sp:function(s){…設定値}, pv:function(s){…今の値(無ければ針なし)}, dn:function(s){…}, up:function(s){…} });
 * このファイルは号機の計算(engine)の後、js/scenwin.js の前に読む(弁を動かす呼び出しを「運転員の操作」に数えないため)。
 * 1号機(js/app.js)は acts:{a,m,c,o}(設定器は acts:{dn,up})に操作の名前(data-act)を書く。ボタンにその data-act を付けるだけで、押した時の処理・
 *   長押し(CV_HOLD)・マルチプレイ・訓練の記録は 1号機の仕組みのまま。弁を動かすのも 1号機の計算(rbmk-bop.js など)。 */
(function () {
  "use strict";
  var DEFS = {}, getSim = function () { return null; }, hold = {}, wrapped = [], OPT = { dig: "win num" };
  var WN = 6.0, ZETA = 0.55;                       // 針の動き(js/needle.js と同じ式)

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function deny() { if (window.PPSHooks && PPSHooks.isGuest && PPSHooks.isGuest()) return; if (window.RbmkSound && RbmkSound.caution) RbmkSound.caution(); }   // 効かない操作の注意音(2026-12-26)
  function strokeOf(d, s) { var v = typeof d.stroke === "function" ? d.stroke(s) : d.stroke; return v > 0 ? v : 15; }
  function st(s, d) {
    var m = s.__ma || (s.__ma = {});
    if (!m[d.id]) { var p = clamp(d.get(s), 0, 1); m[d.id] = { cmd: p }; }
    return m[d.id];
  }

  /* ---------- 弁の動き(号機の step の前に、前の step の時間ぶん動かす) ---------- */
  function move(s, dt) {
    Object.keys(DEFS).forEach(function (id) {
      var d = DEFS[id];
      if (d.acts || d.jog || d.kind === "sp") return;             // 1号機: 弁は号機のページの操作(data-act)で動く。設定器は押した時だけ
      var m = st(s, d), pos = clamp(d.get(s), 0, 1);
      var auto = d.auto && d.isAuto(s), blk = d.blocked && d.blocked(s);
      if (blk && d.tripClose && pos > 0) {               // トリップ: 弁は油圧が抜けて速く全閉する(復帰しても閉のまま。運転員が開けていく)
        pos = Math.max(0, pos - dt / d.tripClose); d.set(s, pos);
      }
      if (auto || blk) { m.cmd = pos; return; }          // 自動・トリップ中: 指令は開度を追う
      var dir = hold[id] || 0;
      if (d.follow && d.follow(s) && !dir && (m.fol == null || m.cmd === m.fol)) { m.cmd = m.fol = pos; return; }   // 調速が弁を動かしている間: 人が指令を変えるまで、指令は開度を追う
      m.fol = null;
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
  [window.PowerPlantSim, window.PowerPlantSimPWR, window.PowerPlantSimBWR, window.PowerPlantSimSteam, window.PowerPlantSimGTCC, window.PowerPlantSimHydro,
   window.PowerPlantSimBN800, window.PowerPlantSimCANDU6, window.PowerPlantSimVVER1200, window.PowerPlantSimGTHTR]   // 4〜7号機も弁を動かす
    .forEach(function (a) { if (a) wrap(a.Simulator && a.Simulator.prototype || a.SteamSim && a.SteamSim.prototype || a.GTCCSim && a.GTCCSim.prototype || a.HydroSim && a.HydroSim.prototype); });

  /* ---------- 見た目 ---------- */
  var MW = 47, MH0 = 66, UID = 0, TB = 28.5, SEG = 2.90625;   // 計器の幅 / 一番低い高さ / 目盛の基線 / LED の素子 1 個の高さ(3号機の原子炉水位と同じ)
  // 目盛の範囲(y0 = 100、y1 = 0)。上下の帯に「開」「閉」・単位を書く。棒は素子の整数倍の長さ
  function geo(h) { var n = Math.max(6, Math.floor((h - 35) / SEG)), y0 = Math.round((h - n * SEG) / 2 * 2) / 2; return { h: h, n: n, y0: y0, y1: y0 + n * SEG }; }
  function Yg(g, v) { return g.y1 - (g.y1 - g.y0) * v / 100; }   // v: 目盛の 0〜100
  function Yn(g, v) { return !window.PPMCR ? Yg(g, v) : g.y1 - Math.round(g.n * Math.max(0, Math.min(100, v)) / 100) * SEG; }   // LED の棒の上の端(素子が 1 個ずつ点く)
  function frac(d, v) { return d.kind === "sp" ? (v - d.lo) / (d.hi - d.lo) * 100 : v; }
  function lbl(d, n) {
    if (d.kind !== "sp") return String(n);
    var a = Math.abs(n), t = a >= 1000 ? a.toLocaleString("en-US") : String(a);
    return (n < 0 ? "−" : n > 0 && d.sgn ? "+" : "") + t;
  }
  function meterSvg(d, h) {
    var g = geo(h), sp = d.kind === "sp", span = g.y1 - g.y0, led = !!window.PPMCR, INK = led ? "#e6e4d8" : "#171714", u = "ma" + (++UID), a = "", b = "", e = "", t, v;
    var F = ' font-family="Power Panel Maru,Arial,sans-serif" fill="' + INK + '"';
    t = '<rect width="' + MW + '" height="' + h + '" fill="' + (led ? "#0b0e0b" : "#efece1") + '"/><rect x="1.2" y="1.2" width="' + (MW - 2.4) + '" height="' + (h - 2.4) + '" fill="none" stroke="#3e413d" stroke-width="2.4"/>';
    // 目盛: 主 = 名前の数字の所、中 = 10 おき、小 = 2 おき(詰まる時は 5・10 おき)
    var minor = span / 50 >= 1.9 ? 2 : span / 20 >= 2.4 ? 5 : 10, labs = sp ? (d.labels || [d.lo, (d.lo + d.hi) / 2, d.hi]) : [0, 50, 100];
    for (v = 0; v <= 100; v += minor) { var y = Yg(g, v).toFixed(2); if (v % 10 === 0) b += "M" + TB + " " + y + "h-6"; else a += "M" + TB + " " + y + "h-3.6"; }
    t += '<path d="' + a + "M" + TB + " " + g.y0 + "V" + g.y1 + '" stroke="' + INK + '" stroke-width=".55" fill="none"/><path d="' + b + '" stroke="' + INK + '" stroke-width=".9"/>';
    labs.forEach(function (n) {
      var q = lbl(d, n), fs = q.length > 4 ? 6.2 : q.length > 3 ? 6.8 : 8, yy = Yg(g, frac(d, n));
      t += '<path d="M' + TB + " " + yy.toFixed(2) + 'h-8" stroke="' + INK + '" stroke-width="1.3"/><text x="' + (TB - 9.5) + '" y="' + (yy + fs * .36).toFixed(2) + '" font-size="' + fs + '" text-anchor="end"' + F + ">" + q + "</text>";
    });
    if (!sp) t += '<text x="' + TB + '" y="' + (g.y0 - 5.5) + '" font-size="7.5" text-anchor="middle"' + F + '>開</text><text x="' + TB + '" y="' + (g.y1 + 11.5) + '" font-size="7.5" text-anchor="middle"' + F + ">閉</text>";
    t += '<text x="5" y="' + (g.y1 + 12) + '" font-size="7"' + F + ">" + (sp ? (d.unit || "") : "%") + "</text>";
    if (!led) {   // 1号機: ほかの指示計(js/needle.js)と同じ白い目盛板・黒い指針。指令・設定値は赤い三角
      return '<svg class="ma-m" width="' + MW + '" height="' + h + '" viewBox="0 0 ' + MW + " " + h + '">' + t + '<g class="ma-n"' + (sp && !d.pv ? ' display="none"' : "") + '><path d="M' + (TB - 8) + ' 0L' + (MW - 2.4) + ' -1.7V1.7Z" fill="#0d0e0d"/></g><g class="ma-cmd"><path d="M' + (TB + 6) + ' 0l7.5 -3.6v7.2Z" fill="#c8281c" stroke="#7a130b" stroke-width=".3"/></g></svg>';
    }
    // LED の棒(.ma-n)と、指令・設定値の三角(.ma-cmd)
    for (v = 1; v < g.n; v++) e += "M" + (TB + 1.5) + " " + (g.y0 + v * SEG).toFixed(2) + "h8";
    var R = '<rect x="' + (TB + 1.5) + '" y="' + g.y0 + '" width="8" height="' + span + '"';
    t += R + ' fill="#1b2821"/><clipPath id="' + u + '">' + R + '/></clipPath><g clip-path="url(#' + u + ')"><g class="ma-n"' + (sp && !d.pv ? ' display="none"' : "") + '><rect x="' + (TB + 1.5) + '" width="8" height="' + (span + 40) + '" fill="#86ffc8"/></g></g>' +
      '<path d="' + e + '" stroke="#0b0e0b" stroke-width=".85"/><g class="ma-cmd"><path d="M' + (TB + 10.2) + ' 0l5.6 -3.2v6.4Z" fill="#ffb13d"/></g>';
    return '<svg class="ma-m" width="' + MW + '" height="' + h + '" viewBox="0 0 ' + MW + " " + h + '">' + t + "</svg>";
  }
  function fmtv(d, v) {
    var dec = d.kind === "sp" ? (d.dec || 0) : 0, a = Math.abs(v), t = a.toFixed(dec);
    if (a >= 1000) { var p = t.split("."); t = (+p[0]).toLocaleString("en-US") + (p[1] ? "." + p[1] : ""); }
    if (+t === 0) return t;
    return (v < 0 ? "-" : d.sgn ? "+" : "") + t;
  }
  function applyNeedle(q) {
    if (!q.g) return;
    if (q.needle && q.nx != null) {
      var ny = Yn(q.g, q.nx).toFixed(2);
      q.needle.setAttribute("transform", "translate(0 " + ny + ")");
    }
    if (q.cmdEl && q.cx != null) {
      var cy = Yg(q.g, q.cx).toFixed(2);
      q.cmdEl.setAttribute("transform", "translate(0 " + cy + ")");
    }
  }
  function drawMeter(q, d, force) {
    var h = Math.max(MH0, Math.round(q.mw.clientHeight || MH0));
    if (!force && q.g && q.g.h === h) return;
    q.g = geo(h); q.mw.innerHTML = meterSvg(d, h);
    q.needle = q.mw.querySelector(".ma-n"); q.cmdEl = q.mw.querySelector(".ma-cmd");
    // V-03: SVG 再生成直後に直前の指針・設定マーカー位置を即反映する
    applyNeedle(q);
  }
  var ro = window.ResizeObserver ? new ResizeObserver(function (es) {
    es.forEach(function (e) { var q = e.target.__maQ; if (q) drawMeter(q, q.d); });
  }) : null;
  function build(el, d) {
    el.innerHTML = ""; el.setAttribute("data-ma-built", "1");
    var inst = { el: el, nx: null, nv: 0, cx: null, cv: 0, lastCmd: null, d: d }; d.inst = d.inst || []; d.inst.push(inst);   // 同じ弁の調節計を何か所にも置ける(1号機の主操作盤とタブ)
    if (!el.id) el.id = "ma-" + d.id + (d.inst.length > 1 ? "-" + d.inst.length : "");                    // マルチプレイ: ゲストの押す操作をこの名前でホストへ送る(js/mp-plant.js)
    if (d.grp) el.setAttribute("data-mp-grp", d.grp);    // 誰が操作できるか(R=1 人目 T=2 人目の操作員)
    el.classList.toggle("ma-sp", d.kind === "sp");
    var plate = document.createElement("div"); plate.className = "ma-tag";
    var nm = document.createElement("b"); nm.textContent = d.name; plate.appendChild(nm);
    var tg = document.createElement("span"); tg.textContent = d.tag || " "; plate.appendChild(tg);
    el.appendChild(plate);
    var bd = document.createElement("div"), mw = document.createElement("div"), kc = document.createElement("div");   // 左 = 計器、右 = 灯とキー
    bd.className = "ma-bd"; mw.className = "ma-mw"; kc.className = "ma-kc"; bd.appendChild(mw); bd.appendChild(kc); el.appendChild(bd); mw.__maQ = inst; inst.mw = mw;
    function row(cls, keys) {
      var r = document.createElement("div"); r.className = cls;
      keys.forEach(function (k) {
        var b = document.createElement("button"); b.type = "button"; b.setAttribute("data-ma-k", k[0]); b.textContent = k[1];
        b.setAttribute("aria-label", (d.name || "") + (d.tag ? " " + d.tag : "") + " " + k[1]);
        if (d.acts && d.acts[k[0]]) b.setAttribute("data-act", d.acts[k[0]]);
        if (k[2]) b.insertAdjacentHTML(k[2] > 0 ? "afterbegin" : "beforeend", '<svg viewBox="0 0 12 7" aria-hidden="true"><path d="' + (k[2] > 0 ? "M1.5 6h9L6 .8Z" : "M1.5 1h9L6 6.2Z") + '"/></svg>');
        r.appendChild(b);
      });
      kc.appendChild(r); return r;
    }
    if (d.kind !== "sp" && d.auto) row("ma-am", [["a", "自動"], ["m", "手動"]]);
    else {   // 数字の窓(設定器は設定値、手動だけの弁は開度)
      var w = document.createElement("div"); w.className = "ma-dig " + (d.dig || OPT.dig);
      w.setAttribute("data-cells", String(d.cells || 3));
      var v = document.createElement("span"); v.className = "ma-v"; v.textContent = "0"; w.appendChild(v);
      var u = document.createElement("small"); u.className = "unit"; u.textContent = d.kind === "sp" ? (d.unit || "") : "%"; w.appendChild(u);
      el.appendChild(w); inst.vEl = v;
    }
    if (d.kind === "sp") {
      var B1 = d.btn || ["下げ", "上げ"], B2 = d.btn2 || B1, K = [["up", B1[1], 1], ["dn", B1[0], -1]];
      row("ma-ud", d.acts && d.acts.dn2 ? [["up2", B2[1], 1]].concat(K, [["dn2", B2[0], -1]]) : K);   // 1号機 出力設定: 大きい刻みを外側に(原作の 5% と 0.5%)
    } else row("ma-ud", [["o", "開", 1], ["c", "閉", -1]]);
    inst.ba = el.querySelector('[data-ma-k="a"]'); inst.bm = el.querySelector('[data-ma-k="m"]');
    drawMeter(inst, d, true);
    if (ro) ro.observe(mw);
    if (d.kind === "sp") installSpHold(el, d);           // 設定器の下げ・上げ: 長押しで連続(下の installSpHold)
    if (d.acts && d.kind !== "sp") installActDeny(el, d);
    if (d.acts) return;                                  // 1号機: 押した時の処理・マルチプレイは号機のページ(js/app.js)の data-act のまま(長押しの繰り返しだけここで足す)
    if (d.kind === "sp") {                               // 設定器: 1 回押すと 1 目
      el.addEventListener("click", function (e) {
        var b = e.target.closest && e.target.closest("[data-ma-k]"); if (!b) return;
        var k = b.getAttribute("data-ma-k"), s = getSim(); if (!s) return;
        if (d.blocked && d.blocked(s)) return;
        if (k === "dn") { d.dn(s); log(d, "dn"); } else if (k === "up") { d.up(s); log(d, "up"); }
        if (d.after) d.after(s);
      });
      return;
    }
    // 押す: 自動・手動は押した時、閉・開は押している間
    el.addEventListener("pointerdown", function (e) {
      var b = e.target.closest && e.target.closest("[data-ma-k]"); if (!b) return;
      var k = b.getAttribute("data-ma-k");
      if (d.jog) { hold[d.id] = k === "o" ? 1 : -1; d.holdBtn = b; d.jog(hold[d.id]); log(d, k === "o" ? "open" : "close"); return; }
      var s = getSim(); if (!s) return;
      if ((k === "a" || k === "m") && d.blocked && d.blocked(s)) { deny(); return; }   // トリップ・待機中は切り替えられない
      if (d.auto && ((k === "a" && d.isAuto(s)) || (k === "m" && !d.isAuto(s)))) { deny(); return; }   // もうその状態
      if (k === "a" && d.auto) { d.setAuto(s, true); log(d, "auto"); }
      else if (k === "m" && d.auto) { st(s, d).cmd = clamp(d.get(s), 0, 1); d.setAuto(s, false); log(d, "man"); }
      else if (k === "o" || k === "c") {
        if (d.blocked && d.blocked(s)) { deny(); return; }   // トリップ・待機中は動かない
        var c0 = d.auto && d.isAuto(s) ? clamp(d.get(s), 0, 1) : st(s, d).cmd; if (k === "o" ? c0 >= 1 : c0 <= 0) deny();   // もう端まで動いている
        // 自動の時に押すと手動に替わって動き出す(1号機と同じ。2026-12-08 ユーザーの指示「1号機に揃えて」)
        if (d.auto && d.isAuto(s)) { st(s, d).cmd = clamp(d.get(s), 0, 1); d.setAuto(s, false); log(d, "man"); }
        hold[d.id] = k === "o" ? 1 : -1; d.holdBtn = b; log(d, k === "o" ? "open" : "close");
      }
    });
    function off() { hold[d.id] = 0; d.holdBtn = null; if (d.jog) d.jog(0); }   // jog: 電動弁。押している間だけ動き、離した所で止まる(動かすのは号機の弁の計算)
    function release(e) { var b = e.target.closest && e.target.closest("[data-ma-k]"); if (b && b === d.holdBtn) off(); }
    ["pointerup", "pointercancel", "pointerleave", "pointerout"].forEach(function (ev) { el.addEventListener(ev, release, true); });
    document.addEventListener("pointerup", function () { if (d.holdBtn) off(); });
  }
  // 訓練の記録(js/scenwin.js が PPSOpLog を受ける)
  function log(d, what) { try { if (window.PPSOpLog) window.PPSOpLog({ kind: "act", act: "mv-" + d.id + "-" + what }); } catch (e) {} }

  /* 設定器の下げ・上げの長押し: 押した瞬間に 1 目、0.45 秒押し続けたら以後 0.1 秒ごとに 1 目ずつ続ける
   * (キーボードのリピートと同じ初回ディレイ+一定レート)。離す・外れる・画面が隠れると即止まる。
   * 1号機(acts)は元のボタン(data-act)をプログラムから押して号機の処理に任せ、2・3・8〜10号機は dn/up を直接呼ぶ。
   * 離した時の本物の click では二重に動かさない(押し始めの 1 目で消費済みにする)。 */
  // 1号機: 弁は号機の処理(data-act)が押している間だけ動かす。離した後も開度が動いていなければ注意音
  function installActDeny(el, d) {
    var p0 = null, at = function (s) { return d.get(s) + 7 * (d.demand ? d.demand(s) : 0); };   // 開度か指令が動いたか
    el.addEventListener("pointerdown", function (e) { var b = e.target.closest && e.target.closest('[data-ma-k="o"],[data-ma-k="c"]'), s = getSim(); p0 = b && s && !b.disabled && !b.classList.contains("nogo") ? at(s) : null; }, true);
    el.addEventListener("pointerup", function () { var v = p0; p0 = null; if (v === null) return; setTimeout(function () { var s = getSim(); if (s && Math.abs(at(s) - v) < 1e-6) deny(); }, 80); }, true);
  }
  function installSpHold(el, d) {
    var timer = null, iv = null, curBtn = null, consumedAt = 0, inStep = false;
    function stepBtn(b) {
      var k = b.getAttribute("data-ma-k"); if (k !== "dn" && k !== "up" && k !== "dn2" && k !== "up2") return;
      if (d.acts) { inStep = true; b.__rep = !!iv; try { b.click(); } finally { inStep = false; b.__rep = false; } return; }
      var s = getSim(); if (!s) return;
      if (d.blocked && d.blocked(s)) { if (!iv) deny(); return; }
      var v0 = d.sp ? d.sp(s) : null;
      if (k === "dn") { d.dn(s); log(d, "dn"); } else { d.up(s); log(d, "up"); }
      if (!iv && d.sp && d.sp(s) === v0) deny();   // 設定の端・効かない状態
      if (d.after) d.after(s);
    }
    function stop() {
      if (timer) { clearTimeout(timer); timer = null; }
      if (iv) { clearInterval(iv); iv = null; }
      curBtn = null;
      var ca = consumedAt;   // 離した直後の click だけを止め、少し後の無関係な click は止めない
      if (ca) setTimeout(function () { if (consumedAt === ca) consumedAt = 0; }, 120);
    }
    el.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return;
      var b = e.target.closest && e.target.closest("[data-ma-k]"); if (!b || b.disabled) return;
      var k = b.getAttribute("data-ma-k"); if (k !== "dn" && k !== "up" && k !== "dn2" && k !== "up2") return;
      stop(); consumedAt = Date.now(); curBtn = b;
      try { b.setPointerCapture(e.pointerId); } catch (x) {}
      stepBtn(b);
      timer = setTimeout(function () { timer = null; iv = setInterval(function () { if (curBtn) stepBtn(curBtn); }, 100); }, 450);
    });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (ev) { el.addEventListener(ev, stop, true); });
    document.addEventListener("pointerup", stop);
    window.addEventListener("blur", stop);
    document.addEventListener("visibilitychange", function () { if (document.hidden) stop(); });
    el.addEventListener("click", function (e) {
      if (inStep) return;   // 長押しの繰り返しで自分が出した click は通す(号機の処理が動く)
      var b = e.target.closest && e.target.closest("[data-ma-k]"); if (!b) return;
      var k = b.getAttribute("data-ma-k"); if (k !== "dn" && k !== "up" && k !== "dn2" && k !== "up2") return;
      if (consumedAt && Date.now() - consumedAt < 600) { consumedAt = 0; e.stopPropagation(); e.preventDefault(); }
    }, true);
  }

  function syncOne(d, s, q, immediate) {
    if (!q.g || !q.needle) return;
    var pos, cmd, auto = false, txt;
    if (d.kind === "sp") {
      var spv = +d.sp(s) || 0, pv = d.pv ? +d.pv(s) : NaN;
      pos = isFinite(pv) ? frac(d, pv) : 0; cmd = clamp(frac(d, spv), -2, 102); txt = fmtv(d, spv);
    } else {
      pos = clamp((d.act || d.get)(s), 0, 1) * 100; auto = !!(d.auto && d.isAuto(s));
      if (d.acts) cmd = (d.demand ? clamp(d.demand(s), 0, 1) : pos / 100) * 100;
      else cmd = (auto || (d.blocked && d.blocked(s)) ? (d.demand ? clamp(d.demand(s), 0, 1) : pos / 100) : st(s, d).cmd) * 100;
      txt = String(Math.round(pos));
    }
    if (immediate) { q.nx = pos; q.nv = 0; q.cx = cmd; q.cv = 0; }
    q.lastCmd = cmd;
    var ny = Yn(q.g, q.nx).toFixed(2), cy = Yg(q.g, q.cx).toFixed(2);
    if (q.needle.getAttribute("transform") !== "translate(0 " + ny + ")") q.needle.setAttribute("transform", "translate(0 " + ny + ")");
    if (q.cmdEl.getAttribute("transform") !== "translate(0 " + cy + ")") q.cmdEl.setAttribute("transform", "translate(0 " + cy + ")");
    if (q.ba && q.ba.classList.contains("on") !== auto) q.ba.classList.toggle("on", auto);
    if (q.bm && q.bm.classList.contains("on") === auto) q.bm.classList.toggle("on", !auto);
    if (q.vEl && q.vEl.__t !== txt) { q.vEl.__t = txt; q.vEl.textContent = txt; }
  }
  function snap(root) {
    var s = getSim(); if (!s) return;
    var r = root || document;
    Object.keys(DEFS).forEach(function (id) {
      var d = DEFS[id]; if (!d || !d.inst) return;
      d.inst.forEach(function (q) {
        if (!q.el.isConnected) return;
        if (r !== document && !r.contains(q.el)) return;
        if (q.mw && q.el.offsetParent !== null) drawMeter(q, d, false);
        syncOne(d, s, q, true);
      });
    });
  }
  function scan(root) {
    Array.prototype.forEach.call(root.querySelectorAll("[data-ma]:not([data-ma-built])"), function (el) {
      var d = DEFS[el.getAttribute("data-ma")]; if (d) build(el, d);
    });
    snap(root);
    if (!raf && Object.keys(DEFS).length) raf = requestAnimationFrame(frame);
  }
  var raf = 0, lastT = 0;
  function frame(t) {
    var dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 0.016; lastT = t;
    var s = getSim();
    // 見えているかは、針を動かす前に全部まとめて読む(読む・書くを交互にすると、そのたびに画面の配置を計算し直させて重い。軽量化。読む値は同じ)
    Object.keys(DEFS).forEach(function (id) { (DEFS[id].inst || []).forEach(function (q) { q.seen = PPPut.seen(q.el); }); });
    Object.keys(DEFS).forEach(function (id) {
      var d = DEFS[id]; if (!s || !d.inst) return;
      var vis = d.inst.filter(function (q) { return q.el.isConnected; });
      if (!vis.length) return;
      var pos, cmd, auto = false, txt;
      if (d.kind === "sp") {
        var spv = +d.sp(s) || 0, pv = d.pv ? +d.pv(s) : NaN;
        pos = isFinite(pv) ? frac(d, pv) : 0; cmd = clamp(frac(d, spv), -2, 102); txt = fmtv(d, spv);
      } else {
        pos = clamp((d.act || d.get)(s), 0, 1) * 100; auto = !!(d.auto && d.isAuto(s));
        if (d.acts) cmd = (d.demand ? clamp(d.demand(s), 0, 1) : pos / 100) * 100;
        else cmd = (auto || (d.blocked && d.blocked(s)) ? (d.demand ? clamp(d.demand(s), 0, 1) : pos / 100) : st(s, d).cmd) * 100;
        txt = String(Math.round(pos));
      }
      vis.forEach(function (q) {
        if (!q.g || !q.needle) return;
        // 見えていない所(ほかのタブ)の調節計は、針を今の値に置くだけ(見せた時に針が飛んでこない)
        if (!q.seen || document.hidden) { q.nx = pos; q.nv = 0; q.cx = cmd; q.cv = 0; }
        else {
          if (q.nx == null) { q.nx = pos; q.nv = 0; }
          if (q.cx == null) { q.cx = cmd; q.cv = 0; }
          // 針も設定指針も、慣性のある 2 次の系で目標を追う(行き過ぎて戻る実物の動き)
          var n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
          for (var i = 0; i < n; i++) {
            q.nv += (WN * WN * (pos - q.nx) - 2 * ZETA * WN * q.nv) * h; q.nx += q.nv * h;
            if (q.nx < -1.5) { q.nx = -1.5; q.nv = -q.nv * 0.3; } else if (q.nx > 101.5) { q.nx = 101.5; q.nv = -q.nv * 0.3; }   // 止めピン
            q.cv += (WN * WN * (cmd - q.cx) - 2 * ZETA * WN * q.cv) * h; q.cx += q.cv * h;
            if (q.cx < -1.5) { q.cx = -1.5; q.cv = -q.cv * 0.3; } else if (q.cx > 101.5) { q.cx = 101.5; q.cv = -q.cv * 0.3; }   // 止めピン
          }
        }
        q.lastCmd = cmd;
        var ny = Yn(q.g, q.nx).toFixed(2), cy = Yg(q.g, q.cx).toFixed(2);
        if (q.needle.getAttribute("transform") !== "translate(0 " + ny + ")") q.needle.setAttribute("transform", "translate(0 " + ny + ")");
        if (q.cmdEl.getAttribute("transform") !== "translate(0 " + cy + ")") q.cmdEl.setAttribute("transform", "translate(0 " + cy + ")");
        if (q.ba && q.ba.classList.contains("on") !== auto) q.ba.classList.toggle("on", auto);
        if (q.bm && q.bm.classList.contains("on") === auto) q.bm.classList.toggle("on", !auto);
        if (q.vEl && q.vEl.__t !== txt) { q.vEl.__t = txt; q.vEl.textContent = txt; }
      });
    });
    raf = requestAnimationFrame(frame);
  }

  window.PPSMA = {
    sim: function (f) { getSim = f; },
    opt: function (o) { for (var k in o) OPT[k] = o[k]; },
    add: function (d) {
      d.ramp = d.ramp || 50; DEFS[d.id] = d;
      var go = function () { scan(document); };
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
    },
    // 後から作った所(1号機の配管操作のタブなど)にある <div class="ma" data-ma="…"> を組み立てる
    scan: function (root) { scan(root || document); },
    snap: function (root) { snap(root || document); },
    cur: function () { return getSim(); },
    defs: DEFS,
    _move: move, _hold: hold
  };
})();
