/* 調節計(M/A ステーション)と設定器。全号機の、開き具合を変える弁の操作と、設定値(−/＋ で変えていた物)の操作に使う。
 * 2026-12-07 ユーザーが案2「縦形の調節計」に決めた。2026-12-08 ユーザーの指示「弁以外にも、プラスマイナスのボタンはダサいので調節弁のスタイルに合わせて」で設定器も同じ形にした。
 * 実物の縦形の調節計(縦長の計器)にならう。どれも同じ大きさの箱(幅 96px)で、上から 名札 / 縦形の計器 / 2 段のキー:
 *   弁(自動にできる物): 名札 / 開度計 / 自動・手動 / 閉・開
 *   弁(手動だけの物):   名札 / 開度計 / 開度の数字の窓 / 閉・開     … 自動の段の代わりに数字の窓(箱の大きさをそろえるため)
 *   設定器(kind:"sp"):   名札 / 計器(赤い針 = 今の値、緑の指針 = 設定値) / 設定値の数字の窓 / 下げ・上げ
 *   開度計: 赤い針 = 実際の弁の開度(弁の位置の発信器)、右の緑の指針 = 指令(調節計の出力)。目盛の上の端が「開」、下の端が「閉」。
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
 *     tripClose:0.5(トリップで全閉する秒), grp:"T"(マルチプレイで操作できる役割),
 *     stroke は数か関数(s→秒)、demand(s→0〜1)は自動の時に緑の指針で出す制御の出力(無ければ開度) });
 *   設定器: PPSMA.add({ id:"pset", kind:"sp", name:"出力設定", tag:"33-01", lo:0, hi:120, labels:[0,60,120], unit:"%", dec:1, cells:4,
 *     sp:function(s){…設定値}, pv:function(s){…今の値(無ければ針なし)}, dn:function(s){…}, up:function(s){…} });
 * このファイルは号機の計算(engine)の後、js/scenwin.js の前に読む(弁を動かす呼び出しを「運転員の操作」に数えないため)。
 * 1号機(js/app.js)は acts:{a,m,c,o}(設定器は acts:{dn,up})に操作の名前(data-act)を書く。ボタンにその data-act を付けるだけで、押した時の処理・
 *   長押し(CV_HOLD)・マルチプレイ・訓練の記録は 1号機の仕組みのまま。弁を動かすのも 1号機の計算(rbmk-bop.js など)。 */
(function () {
  "use strict";
  var DEFS = {}, getSim = function () { return null; }, hold = {}, wrapped = [], OPT = { dig: "win num" };
  var WN = 6.0, ZETA = 0.55;                       // 針の動き(js/needle.js と同じ式)
  var MB = "'Power Panel Meiban','Power Panel Maru',sans-serif";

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
  var MW = 88, MH0 = 66, UID = 0;
  // 目盛の範囲(y0 = 100、y1 = 0)。上下の帯に「開」「閉」・単位・精度の印を書く
  function geo(h) { return { h: h, y0: 18, y1: h - 18 }; }
  function Yg(g, v) { return g.y1 - (g.y1 - g.y0) * v / 100; }   // v: 目盛の 0〜100
  function frac(d, v) { return d.kind === "sp" ? (v - d.lo) / (d.hi - d.lo) * 100 : v; }
  function lbl(d, n) {
    if (d.kind !== "sp") return String(n);
    var a = Math.abs(n), t = a >= 1000 ? a.toLocaleString("en-US") : String(a);
    return (n < 0 ? "−" : n > 0 && d.sgn ? "+" : "") + t;
  }
  function decs(n) { var m = String(n).split(".")[1]; return m ? m.length : 0; }
  /* 縦形の計器(エッジワイズ形)。2026-12-08 ユーザーの指示「調節弁のメータをもっとディテールを深く作り込んで」で作り直した。
   *   鋼の枠(上が明るい・四隅のねじ)/ 黒い奥まり / 円筒の目盛板(左右の端が暗い)/ 目盛(主・中・小の 3 段。間が詰まる時は小を 5 おき)/
   *   視差をなくす鏡の帯 / 赤い指針(ランス形)/ 設定指針(緑の対向指針)/ 2 本の溝とそれぞれの軸 / ガラス(斜めの映り込み)/ 精度の階級「1.5」
   *   影・映り込みはグラデーションだけで描く(CSS・SVG の filter は使わない。CLAUDE.md の Edge の記録)
   *   2026-12-09 実物調査(横河 Clearline / 東洋 DEf / Foxboro 43AP / 山武 KGPA ほか)とユーザーの指摘に基づき作り直し:
   *   実物の指針は目盛板に密着して動くため、ずれ落ちる影は付けない。設定側は溝の中の三角ではなく目盛に対向する第 2 の指針で、
   *   色も測定(赤)と区別する(山武式に緑)。溝と軸は測定・設定で別々に持ち、1 本の溝の上で重ならないようにする
   *   (共用すると軸同士が重なって浮いて見えるため)。 */
  /* 2〜10号機(js/mcr.js): 枠と窓の黒を 7 セグの窓(css/bezel.css)と同じにし、目盛を白、測定の指針を黄緑、設定の指針を橙にする */
  var DARK = { "#c9c7b8": "#0b0e0b", "#ebe9df": "#0b0e0b", "#f5f4ec": "#0b0e0b", "#e8e6da": "#0b0e0b", "#c3c1b2": "#0b0e0b", "#171714": "#e6e4d8", "#4a4a44": "#e6e4d8", "#72756e": "#3e413d", "#4c4f49": "#3e413d", "#30322e": "#3e413d", "#1d1e1b": "#3e413d",
    "#a7aeb1": "#1b2821", "#dde3e5": "#1b2821", "#bcc3c6": "#1b2821", "#9aa1a4": "#1b2821", "#6f7477": "#0b0e0b", "#5a5a52": "#0b0e0b", "#b9b7aa": "#0b0e0b", "#6a6a60": "#0b0e0b", "#55554c": "#0b0e0b",
    "#ff5a45": "#c4ffe4", "#d81e12": "#86ffc8", "#8e0f08": "#4fc79a", "#6e0a05": "#2f7a4d", "#7d0d06": "#2f7a4d", "#ffb3a6": "#e6ffdc",
    "#3fae62": "#ffcf7a", "#1d7a3a": "#ffb13d", "#0f5525": "#b87a1c", "#0d3d1c": "#6b4510", "#0a3d1e": "#6b4510", "#7ed492": "#ffe3b0" };
  var DARKX = new RegExp(Object.keys(DARK).join("|"), "g");
  function darkMeter(t) { return t.replace(/<rect[^>]*fill="url\(#ma\d+g\)"\/>(<rect[^>]*fill="#fff" opacity=".35"\/>)?/, "").replace(/<circle[^>]*r="1.5"[^>]*\/><line[^>]*\/>/, "").replace(DARKX, function (c) { return DARK[c]; }); }   // 0 点ねじは「閉」の字にかぶるので付けない。 7 セグの窓と同じ枠・黒(ガラスの映り込みは付けない)
  function meterSvg(d, h) {
    var g = geo(h), t = "", sp = d.kind === "sp", u = "ma" + (++UID), span = g.y1 - g.y0;
    var X0 = 6.5, XW = MW - 13, PX = 11, PW = MW - 22, TB = 44;            // 枠 / 目盛板 / 目盛の基線
    // 枠・奥まり・目盛板
    t += '<defs>' +
      '<linearGradient id="' + u + 'f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#72756e"/><stop offset=".08" stop-color="#4c4f49"/><stop offset=".92" stop-color="#30322e"/><stop offset="1" stop-color="#1d1e1b"/></linearGradient>' +
      '<linearGradient id="' + u + 'p" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#c9c7b8"/><stop offset=".18" stop-color="#ebe9df"/><stop offset=".5" stop-color="#f5f4ec"/><stop offset=".82" stop-color="#e8e6da"/><stop offset="1" stop-color="#c3c1b2"/></linearGradient>' +
      '<linearGradient id="' + u + 's" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".42"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="' + u + 'm" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#a7aeb1"/><stop offset=".4" stop-color="#dde3e5"/><stop offset=".65" stop-color="#bcc3c6"/><stop offset="1" stop-color="#9aa1a4"/></linearGradient>' +
      '<linearGradient id="' + u + 'n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5a45"/><stop offset=".5" stop-color="#d81e12"/><stop offset="1" stop-color="#8e0f08"/></linearGradient>' +
      '<linearGradient id="' + u + 'e" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3fae62"/><stop offset=".5" stop-color="#1d7a3a"/><stop offset="1" stop-color="#0f5525"/></linearGradient>' +
      '<linearGradient id="' + u + 'a" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#555850"/><stop offset=".3" stop-color="#8b8e84"/><stop offset=".55" stop-color="#4a4c46"/><stop offset="1" stop-color="#23241f"/></linearGradient>' +
      '<linearGradient id="' + u + 'c" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2c5c3c"/><stop offset=".3" stop-color="#57a06c"/><stop offset=".55" stop-color="#1e5c33"/><stop offset="1" stop-color="#0d3520"/></linearGradient>' +
      '<linearGradient id="' + u + 'g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".28" stop-color="#fff" stop-opacity=".06"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/><stop offset=".7" stop-color="#fff" stop-opacity="0"/><stop offset=".78" stop-color="#fff" stop-opacity=".07"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="' + u + 'v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".07"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/><stop offset=".85" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".05"/></linearGradient>' +
      '</defs>';
    t += '<rect x="' + X0 + '" y=".5" width="' + XW + '" height="' + (h - 1) + '" rx="2.2" fill="url(#' + u + 'f)" stroke="#0a0b0a"/>' +
      '<rect x="' + (X0 + .8) + '" y="1.2" width="' + (XW - 1.6) + '" height=".7" fill="#9a9d96" opacity=".55"/>' +
      '<rect x="' + (PX - 1.5) + '" y="3.5" width="' + (PW + 3) + '" height="' + (h - 7) + '" rx="1" fill="#0c0d0c"/>' +
      '<rect x="' + PX + '" y="5" width="' + PW + '" height="' + (h - 10) + '" fill="url(#' + u + 'p)"/>' +
      '<rect x="' + PX + '" y="5" width="' + PW + '" height="' + (h - 10) + '" fill="url(#' + u + 'v)"/>';
    // 四隅のねじ(十字でなくすりわり)
    // 枠の幅(3px)の中に収める。前は半径 1.45 で黒い奥まり(目盛板の縁)にかかっていた(2026-12-12 ユーザーの指示「ねじ装飾と文字盤が被らないように」)
    [[X0 + 1.55, 2], [X0 + XW - 1.55, 2], [X0 + 1.55, h - 2], [X0 + XW - 1.55, h - 2]].forEach(function (c, k) {
      t += '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="1.05" fill="#8b8e86" stroke="#1a1b19" stroke-width=".3"/>' +
        '<line x1="' + (c[0] - .7) + '" y1="' + (c[1] + (k % 2 ? .35 : -.35)) + '" x2="' + (c[0] + .7) + '" y2="' + (c[1] + (k % 2 ? -.35 : .35)) + '" stroke="#2a2b28" stroke-width=".35"/>' +
        '<circle cx="' + (c[0] - .32) + '" cy="' + (c[1] - .32) + '" r=".27" fill="#e8eae2" opacity=".65"/>';
    });
    // 鏡の帯(指針の反射を重ねて読む所。目盛の右、指針先端の通り道の真下)
    t += '<rect x="' + (TB + 2.4) + '" y="' + (g.y0 - 2) + '" width="3.2" height="' + (span + 4) + '" fill="url(#' + u + 'm)" stroke="#6f7477" stroke-width=".3"/>';
    // 目盛: 主 = 名前の数字の所、中 = 10 おき、小 = 2 おき(詰まる時は 5 おき)
    var minor = span / 50 >= 2.1 ? 2 : span / 20 >= 2.6 ? 5 : 10, labs = sp ? (d.labels || [d.lo, (d.lo + d.hi) / 2, d.hi]) : [0, 50, 100];
    var maj = labs.map(function (n) { return Math.round(frac(d, n) * 10) / 10; });
    for (var v = 0; v <= 100; v += minor) {
      var y = Yg(g, v).toFixed(2), isMaj = maj.indexOf(v) >= 0, isMid = v % 10 === 0, isHalf = v % 5 === 0;
      var x1 = isMaj ? TB - 11 : isMid ? TB - 7.5 : isHalf && minor === 2 ? TB - 5.5 : TB - 3.8;
      t += '<line x1="' + x1 + '" y1="' + y + '" x2="' + TB + '" y2="' + y + '" stroke="#171714" stroke-width="' + (isMaj ? 1.15 : isMid ? .75 : .45) + '"/>';
    }
    t += '<line x1="' + TB + '" y1="' + (g.y0 - .4) + '" x2="' + TB + '" y2="' + (g.y1 + .4) + '" stroke="#171714" stroke-width=".7"/>';
    // 数字: 名前の数字。高さに余裕があれば 1/4・3/4 も小さく(きりのよい数の時だけ)
    var nums = labs.map(function (n) { return [n, 1]; });
    if (span >= 120) {
      var dd = Math.max.apply(null, labs.map(decs));
      [0.25, 0.75].forEach(function (k) {
        var n = sp ? d.lo + (d.hi - d.lo) * k : k * 100; n = Math.round(n * 1e6) / 1e6;
        if (decs(n) <= dd) nums.push([n, 0]);
      });
    }
    // V-02: 補助数字(30・90 / 25・75 など)にも中目盛より少し長い対応線を引き、主目盛とは太さで区別する
    nums.forEach(function (a) {
      if (a[1]) return;
      var yAux = Yg(g, frac(d, a[0])).toFixed(2);
      t += '<line x1="' + (TB - 8.5) + '" y1="' + yAux + '" x2="' + TB + '" y2="' + yAux + '" stroke="#171714" stroke-width=".85"/>';
    });
    nums.forEach(function (a) {
      var s = lbl(d, a[0]), fs = (s.length > 4 ? 5.2 : 6.4) * (a[1] ? 1 : .82);
      t += '<text x="' + (TB - 12.5) + '" y="' + (Yg(g, frac(d, a[0])) + fs * .36).toFixed(2) + '" font-size="' + fs + '" text-anchor="end" fill="#171714"' + (a[1] ? '' : ' opacity=".85"') + '>' + s + '</text>';
    });
    // 上下の帯: 開・閉(弁)、単位、精度の階級
    if (!sp) {
      t += '<text x="' + TB + '" y="13" font-size="8" text-anchor="middle" fill="#171714" style="font-family:' + MB + '">開</text>' +
        '<text x="' + TB + '" y="' + (h - 8) + '" font-size="8" text-anchor="middle" fill="#171714" style="font-family:' + MB + '">閉</text>';
    }
    t += '<text x="' + (PX + PW - 2.5) + '" y="' + (h - 6.8) + '" font-size="5.4" text-anchor="end" fill="#4a4a44">' + (sp ? (d.unit || "") : "%") + '</text>' +
      '<g transform="translate(' + (PX + 3.2) + ' ' + (h - 9.2) + ')"><circle r="2.6" fill="none" stroke="#5a5a52" stroke-width=".35"/><text y="1.2" font-size="3.4" text-anchor="middle" fill="#5a5a52">1.5</text></g>';
    // 溝は2本。左が設定(緑)の軸の溝、右が測定(赤)の軸の溝。1本を共用すると軸同士が重なって浮いて見えるため、必ず分ける。
    // 測定の腕が長く、設定は短い従のマーカーになる並び(実物の調節計の通例。設定の腕が測定より長い実物は無い)
    [[59.5], [69.0]].forEach(function (gx) {
      t += '<rect x="' + gx[0] + '" y="' + (g.y0 - 4) + '" width="4.2" height="' + (span + 8) + '" rx="1" fill="#6a675c"/>' +
        '<rect x="' + (gx[0] + .6) + '" y="' + (g.y0 - 3.4) + '" width="3" height="' + (span + 6.8) + '" rx=".6" fill="#2e2d28"/>' +
        '<rect x="' + (gx[0] + 1.2) + '" y="' + (g.y0 - 3) + '" width="1.8" height="' + (span + 6) + '" fill="#141412"/>' +
        '<rect x="' + (gx[0] + 1.2) + '" y="' + (g.y0 - 3) + '" width=".35" height="' + (span + 6) + '" fill="#8a887c" opacity=".5"/>' +
        '<rect x="' + (gx[0] + 2.7) + '" y="' + (g.y0 - 3) + '" width=".35" height="' + (span + 6) + '" fill="#000" opacity=".4"/>' +
        '<rect x="' + (gx[0] + 1.2) + '" y="' + (g.y0 - 3) + '" width="1.8" height="2.2" fill="#000" opacity=".22"/>' +
        '<rect x="' + (gx[0] + 1.2) + '" y="' + (g.y1 + .8) + '" width="1.8" height="2.2" fill="#000" opacity=".22"/>';
    });
    // 目盛板の上の端の陰(枠の奥にあるように)
    t += '<rect x="' + PX + '" y="5" width="' + PW + '" height="5" fill="url(#' + u + 's)"/>';
    // 設定指針(緑。先端は目盛の読み取り位置まで届く短い腕で、左の自分の溝の中の軸につながる)
    t += '<g class="ma-cmd"><path d="M' + (TB + 1) + ',0 L61.6,-2.2 L61.6,2.2 Z" fill="url(#' + u + 'e)" stroke="#0d3d1c" stroke-width=".3"/>' +
      '<path d="M' + (TB + 1.5) + ',.05 L61.6,2.2 L61.6,3 L' + (TB + 1.5) + ',.75 Z" fill="#0a3d1e" opacity=".85"/>' +
      '<path d="M54,-1.1 L61.2,-2.05" stroke="#7ed492" stroke-width=".35" opacity=".8" fill="none"/>' +
      '<rect x="60.5" y="-4.4" width="2.6" height="10" rx="1" fill="#000" opacity=".30"/>' +
      '<rect x="60.3" y="-5" width="2.6" height="10" rx="1" fill="url(#' + u + 'c)" stroke="#0a2413" stroke-width=".3"/>' +
      '<rect x="60.3" y="-5" width="2.6" height=".9" fill="#000" opacity=".25"/>' +
      '<rect x="60.3" y="4.1" width="2.6" height=".9" fill="#000" opacity=".25"/>' +
      '<rect x="61" y="-3.8" width=".5" height="7.6" fill="#cfe6d4" opacity=".5"/></g>';
    // 指針(ランス形の赤い指針。先端が細く根元が太い。腕は設定の溝を横切って、右の自分の溝の中の軸につながる。目盛板に密着して動くので影は付けない)
    var NX = TB + .6;
    t += '<g class="ma-n"' + (sp && !d.pv ? ' display="none"' : '') + '>' +
      '<path d="M' + NX + ',0 Q' + (NX + 10) + ',-1.6 71.1,-2.5 L71.1,2.5 Q' + (NX + 10) + ',1.6 ' + NX + ',0 Z" fill="url(#' + u + 'n)" stroke="#6e0a05" stroke-width=".3"/>' +
      '<path d="M' + (NX + 1) + ',.9 Q' + (NX + 9) + ',1.6 71.1,2.5 L71.1,3.3 Q' + (NX + 9) + ',2.3 ' + (NX + 1) + ',1.6 Z" fill="#7d0d06" opacity=".9"/>' +
      '<path d="M' + (NX + 1.5) + ',-.7 Q' + (NX + 9) + ',-1.6 70.6,-2.4" stroke="#ffb3a6" stroke-width=".35" opacity=".75" fill="none"/>' +
      '<rect x="' + (TB + 2.4) + '" y="-1.1" width="3.2" height="2.2" fill="#d81e12" opacity=".30"/>' +
      '<rect x="70.1" y="-4.4" width="2.6" height="10" rx="1" fill="#000" opacity=".30"/>' +
      '<rect x="69.9" y="-5" width="2.6" height="10" rx="1" fill="url(#' + u + 'a)" stroke="#101010" stroke-width=".3"/>' +
      '<rect x="69.9" y="-5" width="2.6" height=".9" fill="#000" opacity=".25"/>' +
      '<rect x="69.9" y="4.1" width="2.6" height=".9" fill="#000" opacity=".25"/>' +
      '<rect x="70.6" y="-3.8" width=".5" height="7.6" fill="#d7d9cf" opacity=".55"/></g>';
    // ゼロ調整ねじ(目盛板の下端中央。実物では前面から回せる位置にある)
    t += '<circle cx="' + (PX + PW / 2) + '" cy="' + (h - 9.5) + '" r="1.5" fill="#b9b7aa" stroke="#6a6a60" stroke-width=".3"/>' +
      '<line x1="' + (PX + PW / 2 - 1) + '" y1="' + (h - 9.9) + '" x2="' + (PX + PW / 2 + 1) + '" y2="' + (h - 9.1) + '" stroke="#55554c" stroke-width=".4"/>';
    // ガラス(斜めの映り込みと、上の縁の光)
    t += '<rect x="' + PX + '" y="5" width="' + PW + '" height="' + (h - 10) + '" fill="url(#' + u + 'g)"/>' +
      '<rect x="' + PX + '" y="5" width="' + PW + '" height=".6" fill="#fff" opacity=".35"/>';
    if (window.PPMCR) t = darkMeter(t);
    return '<svg class="ma-m" width="' + MW + '" height="' + h + '" viewBox="0 0 ' + MW + ' ' + h + '">' + t + '</svg>';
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
      var ny = Yg(q.g, q.nx).toFixed(2);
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
    var mw = document.createElement("div"); mw.className = "ma-mw"; el.appendChild(mw); mw.__maQ = inst; inst.mw = mw;
    function row(keys) {
      var r = document.createElement("div"); r.className = "ma-row";
      keys.forEach(function (k) {
        var b = document.createElement("button"); b.type = "button"; b.setAttribute("data-ma-k", k[0]); b.textContent = k[1];
        b.setAttribute("aria-label", (d.name || "") + (d.tag ? " " + d.tag : "") + " " + k[1]);
        if (d.acts && d.acts[k[0]]) b.setAttribute("data-act", d.acts[k[0]]);
        r.appendChild(b);
      });
      el.appendChild(r); return r;
    }
    if (d.kind !== "sp" && d.auto) row([["a", "自動"], ["m", "手動"]]);
    else {   // 数字の窓(設定器は設定値、手動だけの弁は開度)
      var w = document.createElement("div"); w.className = "ma-dig " + (d.dig || OPT.dig);
      w.setAttribute("data-cells", String(d.cells || 3));
      var v = document.createElement("span"); v.className = "ma-v"; v.textContent = "0"; w.appendChild(v);
      var u = document.createElement("small"); u.className = "unit"; u.textContent = d.kind === "sp" ? (d.unit || "") : "%"; w.appendChild(u);
      el.appendChild(w); inst.vEl = v;
    }
    if (d.kind === "sp") row([["dn", d.btn ? d.btn[0] : "下げ"], ["up", d.btn ? d.btn[1] : "上げ"]]);
    if (d.kind === "sp") { if (d.acts && d.acts.dn2) row([["dn2", d.btn2 ? d.btn2[0] : "下げ"], ["up2", d.btn2 ? d.btn2[1] : "上げ"]]); }   // 1号機 出力設定: 大きい刻み(原作の 5% と 0.5%)
    else row([["c", "閉"], ["o", "開"]]);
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
      if (d.acts) { inStep = true; try { b.click(); } finally { inStep = false; } return; }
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
      pos = clamp(d.get(s), 0, 1) * 100; auto = !!(d.auto && d.isAuto(s));
      if (d.acts) cmd = (d.demand ? clamp(d.demand(s), 0, 1) : pos / 100) * 100;
      else cmd = (auto || (d.blocked && d.blocked(s)) ? (d.demand ? clamp(d.demand(s), 0, 1) : pos / 100) : st(s, d).cmd) * 100;
      txt = String(Math.round(pos));
    }
    if (immediate) { q.nx = pos; q.nv = 0; q.cx = cmd; q.cv = 0; }
    q.lastCmd = cmd;
    var ny = Yg(q.g, q.nx).toFixed(2), cy = Yg(q.g, q.cx).toFixed(2);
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
    Object.keys(DEFS).forEach(function (id) { (DEFS[id].inst || []).forEach(function (q) { q.seen = q.el.offsetParent !== null; }); });
    Object.keys(DEFS).forEach(function (id) {
      var d = DEFS[id]; if (!s || !d.inst) return;
      var vis = d.inst.filter(function (q) { return q.el.isConnected; });
      if (!vis.length) return;
      var pos, cmd, auto = false, txt;
      if (d.kind === "sp") {
        var spv = +d.sp(s) || 0, pv = d.pv ? +d.pv(s) : NaN;
        pos = isFinite(pv) ? frac(d, pv) : 0; cmd = clamp(frac(d, spv), -2, 102); txt = fmtv(d, spv);
      } else {
        pos = clamp(d.get(s), 0, 1) * 100; auto = !!(d.auto && d.isAuto(s));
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
        var ny = Yg(q.g, q.nx).toFixed(2), cy = Yg(q.g, q.cx).toFixed(2);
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
