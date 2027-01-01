/* 盤の操作部品(案B。2026-12-08 ユーザーが採用「産業用の盤のボタンって横長いのあまりない」)。全号機で使う。
 * - PPCtl.sel(btns, opt)    回す切替スイッチ(棒形のつまみ)。位置を 1 つ選ぶ物(止める所・速さ・起動弁/主弁・棒群・負荷設定など)。
 * - PPCtl.guard(btn, opt)   透明のカバー付きの角形押ボタン。TG 停止・MFT・GT トリップ(原子炉の停止は各号機の赤いカバー js/azcover.js)。
 * - PPCtl.mate(btn, opt)    guard の相方(銘板+同じ土台・同じ大きさ、カバー無し)。TG 復帰など、guard と対で並ぶ押ボタン用。
 * - PPCtl.pistol(off, on)   遮断器の制御開閉器(ピストル形のつまみ。左=開放・右=投入、手を放すとまん中に戻る。上に緑・赤のランプ)。
 * どれも各号機の今のボタンを隠して、そのボタンを押す(click)ことで動かす。号機の処理・ランプの点け方は変えない。
 * つまみの位置は、隠したボタンの点灯(.on/.sel)に合わせる。プラントが自動で切り替える物(自動/手動など)はつまみにしない(つまみは自分では回らないので)。
 * 文字は日本語の元の字で作り、置き換え(i18n.js の MutationObserver)に任せる。 */
(function () {
  "use strict";
  var SVGNS = "http://www.w3.org/2000/svg", uid = 0;
  // ボタンの日本語の元の字
  function src(b) {
    var out = "", w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      var n = w.currentNode, v = n.nodeValue;
      try { if (typeof _orig !== "undefined" && _orig.has(n)) v = _orig.get(n); else if (typeof LANG !== "undefined" && LANG !== "ja" && typeof I18N_REV !== "undefined") { var c = v.trim(), e = (window.PPS_RU_REV && PPS_RU_REV[c]) || c; if (I18N_REV[e]) v = I18N_REV[e]; } } catch (er) {}
      out += v;
    }
    return out.replace(/\s+/g, " ").trim();
  }
  // 字を、ある言葉で出した時の形(i18n.js の _render を、その言葉にして呼ぶ)
  function render(t, l) {
    if (typeof _render !== "function" || typeof LANG === "undefined") return t;
    var k = LANG; try { LANG = l; return _render(t); } catch (e) { return t; } finally { LANG = k; }
  }
  function lit(b) { return b.classList.contains("on") || b.classList.contains("sel"); }
  function hide(b) { b.hidden = true; b.setAttribute("data-ctl-hidden", ""); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function watch(btns, fn) { var mo = new MutationObserver(fn); btns.forEach(function (b) { mo.observe(b, { attributes: true, attributeFilter: ["class"] }); }); }
  // 押した時の沈み(音は sound.js が盤のボタンとして鳴らす)
  function pressFx(host, cls) { host.addEventListener("pointerdown", function () { host.classList.add(cls); }); ["pointerup", "pointerleave", "pointercancel"].forEach(function (ev) { host.addEventListener(ev, function () { host.classList.remove(cls); }); }); }

  /* 名前の字の大きさ(日英露)。1 つずつ入れて測ると、そのたびに盤全体の配置の計算が走って重い(タブを初めて開いた時の固まり。2026-12-26)。
   * 初めて要る時に、盤の切替スイッチの名前を全部まとめて 1 回で測って覚える。字の形が読み込まれた時・言葉やスマホ表示が変わった時は測り直す */
  var TW = {}, tk = "", ep = 0;
  if (document.fonts) { if (document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", function () { ep++; }); if (document.fonts.ready) document.fonts.ready.then(function () { ep++; }); }
  function fontOf(h) { var c = getComputedStyle(h); return [c.fontFamily, c.fontWeight, c.fontStretch, c.fontStyle, c.wordSpacing, c.textTransform].join("|"); }
  function sizesOf(host) {
    var d = document.documentElement, k = [ep, d.lang, d.getAttribute("data-plang"), d.getAttribute("data-fl"), document.body.className].join("|");
    if (k !== tk) { tk = k; TW = {}; }
    if (host.__tk !== k) {
      host.__tk = k; host.__fo = fontOf(host);
      if (host.__names.some(function (t) { return !TW[host.__fo + t]; })) {
        var T = TW, f = host.__fo, ps = [];
        document.querySelectorAll(".pps-sel").forEach(function (h) {
          if (!h.__names || (h !== host && fontOf(h) !== f)) return;
          h.__names.forEach(function (t) {
            if (T[f + t]) return; T[f + t] = [];
            ["ja", "en", "ru"].forEach(function (l) { ps.push([T[f + t], el("span", "pps-probe", render(t, l))]); });
          });
        });
        ps.forEach(function (p) { host.appendChild(p[1]); });
        ps.forEach(function (p) { p[0].push([p[1].offsetWidth + 2, p[1].offsetHeight + 4]); });
        ps.forEach(function (p) { p[1].remove(); });
      }
    }
    return function (t) { return TW[host.__fo + t]; };
  }

  // ---------- 回す切替スイッチ ----------
  // 断られた(注意音が鳴った)操作では回らない(2026-12-27 ユーザーの指摘「ピピピってなっても回せてしまう」)。元のボタンを先に押し、WAIT の間に断られなければ回す
  var denyAt = -1e9, WAIT = 25;
  window.addEventListener("pps-deny", function () { denyAt = performance.now(); });
  function shut(b) { return b.disabled || b.classList.contains("nogo") || b.getAttribute("aria-disabled") === "true"; }
  // ピストル形の取っ手(富士電機 SE-2258/2259 の形: 頭が丸く、軸の所が太くて平らな面があり、先へ細くなる)。運転のしかたを切り替えるスイッチに使う(2026-12-29 ユーザーの指示)。
  // 頭の白い三角が、選んだ位置を差す(遮断器の開閉器と同じ)
  function GRIP(id) {
    return '<defs><linearGradient id="' + id + 'g" x1="0" x2="1"><stop offset="0" stop-color="#020202"/><stop offset=".2" stop-color="#1b1c1b"/><stop offset=".36" stop-color="#6a6c69"/><stop offset=".46" stop-color="#2a2b2a"/><stop offset=".8" stop-color="#0d0d0d"/><stop offset="1" stop-color="#000"/></linearGradient>'
      + '<linearGradient id="' + id + 'p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a5c59"/><stop offset="1" stop-color="#2c2d2b"/></linearGradient>'
      + '<radialGradient id="' + id + 'c" cx="38%" cy="30%" r="75%"><stop offset="0" stop-color="#f4f4f1"/><stop offset=".55" stop-color="#a9aba7"/><stop offset="1" stop-color="#55574f"/></radialGradient></defs>'
      + '<circle r="13.5" fill="url(#' + id + 'c)" stroke="#111" stroke-width=".7"/>'
      + '<g transform="scale(1.12)"><g class="sk-h"><path d="M2 -12 C7 -12 9.6 -8 9.6 -2 C9.6 9 6.6 18 4.4 25.5 C3.6 28.6 -0.2 28.6 -1 25.5 C-3.6 18 -6.4 9 -6.4 -2 C-6.4 -8 -3 -12 2 -12 Z" transform="translate(.4 2.6)" fill="rgba(0,0,0,.38)"/>'
      + '<path d="M0 -14.5 C5.4 -14.5 8.2 -10.5 8.2 -4.5 C8.2 7 5.2 17 2.9 25 C2.1 28 -2.1 28 -2.9 25 C-5.2 17 -8.2 7 -8.2 -4.5 C-8.2 -10.5 -5.4 -14.5 0 -14.5 Z" fill="url(#' + id + 'g)" stroke="#000" stroke-width=".7"/>'
      + '<path d="M-5 -5 H5 L4.6 4.5 H-4.6 Z" fill="url(#' + id + 'p)" stroke="rgba(0,0,0,.55)" stroke-width=".4"/>'
      + '<path d="M-2.4 7 C-2.2 13 -1.4 19 -.8 23" fill="none" stroke="rgba(255,255,255,.34)" stroke-width="1" stroke-linecap="round"/>'
      + '<path d="M0 -14 L-3.6 -6.4 H3.6 Z" fill="#fffdf4"/></g></g>';
  }
  function sel(btns, opt) {
    opt = opt || {}; btns = btns.filter(Boolean); if (btns.length < 2) return null;
    var n = btns.length, span = opt.span || (n === 2 ? 90 : n === 3 ? 110 : n === 4 ? 150 : 180);
    var ang = function (i) { return -span / 2 + span * i / (n - 1); };
    var labels = opt.labels || btns.map(src), spr = opt.spring || null;   // spring: 制御棒の挿入・保持・引抜(手を離すとばねで真ん中の保持へ戻る。下の「ばねで戻る」)
    var host = el("div", "pps-sel n" + n + (opt.grip ? " grip" : "") + (spr ? " spring" : "") + (opt.cls ? " " + opt.cls : ""));
    if (opt.w) host.style.width = opt.w + "px";
    host.__names = labels;
    var id = "sk" + (uid++);
    var svg = '<svg class="sk" viewBox="' + "-20 -20 40 40" + '" width="36" height="36" aria-hidden="true"><defs>'
      + '<radialGradient id="' + id + 'b" cx="50%" cy="38%" r="62%"><stop offset="0" stop-color="#55584f"/><stop offset="1" stop-color="#111210"/></radialGradient>'
      + '<linearGradient id="' + id + 'h" x1="0" x2="1"><stop offset="0" stop-color="#17181a"/><stop offset=".45" stop-color="#52554f"/><stop offset="1" stop-color="#121311"/></linearGradient></defs>'
      + '<circle r="14" fill="url(#' + id + 'b)" stroke="#000" stroke-width=".8"/>'
      + (opt.grip ? GRIP(id) : '<g class="sk-h"><rect x="-4.6" y="-17.5" width="9.2" height="35" rx="3" fill="url(#' + id + 'h)" stroke="#000" stroke-width=".8"/><path d="M0 -15.5 V-6" stroke="#f2f0e6" stroke-width="1.9"/></g>')
      + labels.map(function (t, i) { var a = (ang(i) - 90) * Math.PI / 180; return '<path d="M' + ((opt.grip ? 18 : 17.5) * Math.cos(a)).toFixed(2) + " " + ((opt.grip ? 18 : 17.5) * Math.sin(a)).toFixed(2) + " L" + ((opt.grip ? 24 : 20) * Math.cos(a)).toFixed(2) + " " + ((opt.grip ? 24 : 20) * Math.sin(a)).toFixed(2) + '" stroke="#111" stroke-width="1.5"/>'; }).join("")
      + "</svg>";
    host.innerHTML = svg;
    var knob = host.querySelector(".sk-h");
    // 位置の名前(押すとそこへ回す)。名前の箱の縁が目盛の輪の外に来るように置く(字の幅は言葉で変わるので、見えた時・字が変わった時に置き直す)
    var hits = labels.map(function (t, i) {
      var hb = el("button", "pps-hit pl"); hb.type = "button";
      hb.appendChild(el("span", "", t));
      if (!spr) hb.addEventListener("click", function () { go(i); });   // 押した名前の位置へ回す(2026-12-27 ユーザー「動作が怪しい」。前は名前を押しても次へ巡回していた)
      host.appendChild(hb); return hb;
    });
    var CY = opt.grip ? 47 : 42, RING = opt.grip ? 26 : 24;   // 取っ手は、上の名前が銘板に付かないように 5px 下げる(2026-12-29)
    function layout(seen) {
      if (seen !== true && !host.offsetWidth) return;
      // 名前の大きさと幅が前と同じなら、置き場所も同じ
      if (hits[0].__wh) { var key = hits.map(function (hb) { return hb.__wh.join(); }).join() + "|" + (host.__w || 0) + "|" + (opt.grip ? host.offsetWidth : 0); if (host.__lk === key) return; host.__lk = key; }
      if (n === 2) {   // 2 位置は名前をつまみの左右の肩に並べる(目盛の外へ放射状に置くと、つまみの両脇が空いて幅を取る。2026-12-24)
        var w2 = Math.max.apply(null, hits.map(function (hb) { return hb.__wh ? hb.__wh[0] : hb.offsetWidth; }));
        if (opt.grip) {   // 長い取っ手は、名前を目盛の線の先(左右)へ離して置く(どちらを差しているか分かるように。2026-12-29 ユーザーの指摘)
          var dx = Math.min(host.offsetWidth / 2 - w2 / 2 - 2, 17 + w2 / 2);
          hits.forEach(function (hb, i) { hb.style.left = "calc(50% " + (i ? "+ " : "- ") + dx + "px)"; hb.style.top = "20px"; }); return;
        }
        hits.forEach(function (hb, i) { var e2 = (hb.firstChild.offsetWidth || 0) / 2 + 3; hb.style.left = "clamp(" + e2 + "px, calc(50% " + (i ? "+ " : "- ") + (w2 / 2 + 1) + "px), calc(100% - " + e2 + "px))"; hb.style.top = "11px"; });
        return;
      }
      // 左右で対になる名前は同じ半径に置く(左右の名前の高さと振れをそろえる。2026-12-16「横のラベルもきれいに並べる」)
      var dd = hits.map(function (hb, i) {
        var m = hb.__wh, w = m ? m[0] : hb.offsetWidth, h = m ? m[1] : hb.offsetHeight, a = ang(i) * Math.PI / 180;
        return RING + Math.abs(Math.sin(a)) * w / 2 + Math.abs(Math.cos(a)) * h / 2;
      });
      for (var i0 = 0; i0 < n; i0++) dd[i0] = Math.max(dd[i0], dd[n - 1 - i0]);
      // となりの名前と重なる時は、外側の対を外へずらす(3 位置で真ん中の長い名前と両脇が重なっていた)
      var ex = dd.map(function () { return 0; });
      var box = function (i) { var m = hits[i].__wh || [hits[i].offsetWidth, hits[i].offsetHeight], a = ang(i) * Math.PI / 180, sx = Math.sin(a); return [sx * dd[i] + (sx < 0 ? -ex[i] : sx > 0 ? ex[i] : 0), -Math.cos(a) * dd[i], m[0] / 2, m[1] / 2]; };
      for (var it = 0; it < 40; it++) {
        var hit = -1;
        for (var k = 0; k + 1 < n && hit < 0; k++) { var A = box(k), B = box(k + 1); if (Math.abs(A[0] - B[0]) < A[2] + B[2] + 2 && Math.abs(A[1] - B[1]) < A[3] + B[3]) hit = (k + 1 <= (n - 1) / 2) ? k : k + 1; }
        if (hit < 0) break;
        ex[hit] += 1; ex[n - 1 - hit] = ex[hit];   // 高さはそのまま、外へ横にずらす
      }
      var needW = 0; for (var q = 0; q < n; q++) { var Q = box(q); needW = Math.max(needW, Math.abs(Q[0]) + Q[2]); }
      needW = Math.ceil(2 * needW + 8);
      if (needW > (host.__w || 0)) { host.__w = needW; host.style.width = needW + "px"; }
      hits.forEach(function (hb, i) {
        // 置き場所は日英露の一番広い字で決める(言葉を変えても名前の中心が動かない。2026-12-12「切り替えで微動」)
        var a = ang(i) * Math.PI / 180, ux = Math.sin(a), uy = -Math.cos(a);
        var d = dd[i], bx = box(i)[0];
        var e2 = (hb.firstChild.offsetWidth || 0) / 2 + 4;   // 名前は板の端から 4px 以上離す
        hb.style.left = "clamp(" + e2 + "px, calc(50% + " + bx.toFixed(1) + "px), calc(100% - " + e2 + "px))"; hb.style.top = (CY + uy * d).toFixed(1) + "px";
      });
    }
    // 盤の幅は日英露の一番広い名前で決める(言葉を変えても欄の中が動かないように)
    function fixWidth() {
      var size = sizesOf(host), need = 0;
      labels.forEach(function (t, i) {
        var a = ang(i) * Math.PI / 180, ux = Math.abs(Math.sin(a)), uy = Math.abs(Math.cos(a));
        var mw = 0, mh = 0;
        size(t).forEach(function (m) {
          var w = m[0], h = m[1], d = RING + ux * w / 2 + uy * h / 2;
          need = Math.max(need, ux * d + w / 2); mw = Math.max(mw, w); mh = Math.max(mh, h);
        });
        hits[i].__wh = [mw, mh];
      });
      if (n === 2) need = Math.max(hits[0].__wh[0], hits[1].__wh[0]) + 1;
      else labels.forEach(function (t, i) {   // 対の名前を同じ半径に置いた時の幅
        var j = n - 1 - i, a = ang(i) * Math.PI / 180, ux = Math.abs(Math.sin(a)), uy = Math.abs(Math.cos(a));
        var d = Math.max(RING + ux * hits[i].__wh[0] / 2 + uy * hits[i].__wh[1] / 2, RING + ux * hits[j].__wh[0] / 2 + uy * hits[j].__wh[1] / 2);
        need = Math.max(need, ux * d + hits[i].__wh[0] / 2);
      });
      var W = Math.max(opt.w || 0, Math.ceil(2 * need + 8), 64, host.__w || 0);   // 字の形(読み込んだ字体)が後から変わっても、狭くはしない
      if (W !== host.__w) { host.__w = W; host.style.width = W + "px"; }
    }
    function relayout(seen) { if (seen !== true && !host.offsetWidth) return; fixWidth(); layout(true); }   // seen === true: 見えていることを確かめ済み(js/board4.js)
    host.__fix = relayout;   // 盤を詰めて並べる時(js/board4.js)に、先に幅を決める
    if (window.ResizeObserver) new ResizeObserver(relayout).observe(host);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout);
    new MutationObserver(function () { layout(); }).observe(host, { subtree: true, characterData: true, childList: true });
    // つまみ: 左半分を押すと左へ 1 つ、右半分を押すと右へ 1 つ回る。端で止まり、反対の端へは回らない(実物の切替スイッチと同じ。2026-12-27)
    var swTitle = opt.label || (btns[0] && btns[0].parentElement && btns[0].parentElement.previousElementSibling && btns[0].parentElement.previousElementSibling.textContent ? btns[0].parentElement.previousElementSibling.textContent.trim() : labels.join("/"));
    var kl = el("button", "pps-hit kl"), kr = el("button", "pps-hit kr"); kl.type = kr.type = "button";
    kl.setAttribute("aria-label", swTitle + " 左へ"); kr.setAttribute("aria-label", swTitle + " 右へ");
    if (!spr) {
    kl.addEventListener("click", function () { if (kl.__skip) { kl.__skip = false; return; } turn(-1); });
    kr.addEventListener("click", function () { if (kr.__skip) { kr.__skip = false; return; } turn(1); });
    // つまみをつかんで左右にドラッグしても回る(1 目 = 44px)。実物の切替スイッチと同じく、ドラッグ中も
    // つまみは目盛の位置にピタッと留まり続け、隣の目盛へ移るのは目盛間の 85% まで明確に引いた時だけ
    // (戻る時も同じだけ引かないと戻らない)。離した時は、目に見えている目盛そのものに止まる。
    // (旧方式は 1 目=10px・中点ちょうどで離した先が決まり、真ん中の位置では「離しても留まれる幅」が
    //  実質 1px しかなく、真ん中で止めにくかった。倍率(44px)と移行しきい値(85%)は、真ん中の位置で
    //  止めやすくするため、ユーザーが操作サンプルで確認して決定した値。2026-12-09)
    var drag = null;
    [kl, kr].forEach(function (k) {
      k.addEventListener("pointerdown", function (e) { if (e.button !== 0) return; drag = { x: e.clientX, p0: pos < 0 ? 0 : pos, moved: false, shown: pos < 0 ? 0 : pos }; try { k.setPointerCapture(e.pointerId); } catch (x) {} });
      k.addEventListener("pointermove", function (e) {
        if (!drag) return;
        var dx = e.clientX - drag.x;
        if (!drag.moved && Math.abs(dx) < 3) return;   // 3px まではクリックとして扱う
        drag.moved = true;
        var stepA = span / (n - 1), gain = stepA / 44;
        var a = Math.max(ang(0), Math.min(ang(n - 1), ang(drag.p0) + dx * gain));
        var cand = Math.max(0, Math.min(n - 1, Math.round((a + span / 2) / stepA)));
        var was = drag.shown;
        if (cand > drag.shown && a > ang(drag.shown) + stepA * 0.85 && !shut(btns[cand])) drag.shown = cand;        // 目盛間の 85% を越えたら隣へ
        else if (cand < drag.shown && a < ang(drag.shown) - stepA * 0.85 && !shut(btns[cand])) drag.shown = cand;   // 戻る時も同じだけ越えないと戻らない(境目で震えない)
        // 目盛の手前までは、つまみは指より少し遅れて(目盛の戻す力に逆らって)回り、越えると次の目盛へ勝手に入る(加速して「ガチャッ」)
        drag.bad = cand !== drag.shown && shut(btns[cand]);
        if (drag.shown !== was) animTo(ang(drag.shown), true);
        else tug(a);
      });
      ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (ev) { k.addEventListener(ev, function () {
        if (!drag) return;
        var wasMoved = drag.moved, ni = drag.shown, bad = drag.bad; drag = null; if (wasMoved) tugEnd(ang(ni));
        if (wasMoved) { k.__skip = true; if (ni !== pos && !shut(btns[ni])) press(ni, true); else { animTo(ang(pos), false); if (bad) deny(); } }   // 目盛へはドラッグ中に入って鳴っている
      }); });
    });
    }
    host.appendChild(kl); host.appendChild(kr);
    var pos = -1;
    // 目盛から少し引いた所: 指より遅れて付いてくる(目盛の戻す力)。引いてから目盛へ戻った時も「ガチッ」と鳴らす(2026-12-31 ユーザーの指示「安定位置についたらガチッって鳴らして」)
    var pulled = false;
    function tug(a) {
      if (raf) return;
      var st = span / (n - 1), g = path.length ? path[path.length - 1] : tgt, off = Math.max(-st * 0.3, Math.min(st * 0.3, (a - g) * 0.3));
      if (Math.abs(off) > st * 0.12) pulled = true;
      if (pulled && Math.abs(off) < st * 0.04) { off = 0; pulled = false; if (window.PPSSound && PPSSound.sw) PPSSound.sw(0.8); }
      cur = g + off; draw();
    }
    function tugEnd(a) { var was = pulled; pulled = false; if (was || cur !== a) animTo(a, was); }
    // つまみの動き(2026-12-12 ユーザーの指示): 手で回している間はふつうの速さ、止まる目盛に近づくと目盛の力で勝手に加速して入り、
    // 入った所でぱっと止まって「ガチャッ」と鳴る(行き過ぎて振れない)。
    // 速さは手の速さでなく「目盛からの遠さ」だけで決める(2026-12-26 ユーザー「速く回したら見えなく意味ない」): 目盛の山に近づくと重くなって遅くなり(約 0.12 秒)、
    // 山を越えた残り 4 割を一気に入る(約 0.045 秒)。速く回しても・押しただけでも、1 目盛ごとに必ずこの順に動く。角度は requestAnimationFrame で動かす(CSS の transition は使わない)
    var cur = null, tgt = 0, vel = 0, raf = 0, last = 0, snd = false, path = [], pauseTo = 0, arrive = null;   // arrive: 止まる所へ入った時に 1 回だけ呼ぶ
    function draw() { knob.setAttribute("transform", "rotate(" + cur.toFixed(2) + ")"); knob.style.transform = "rotate(" + cur.toFixed(2) + "deg)"; }
    // 途中の目盛(例: 濃縮→希釈の時の「停止」)も、一度吸い込まれて「カチッ」と鳴り、一瞬止まってから次へ進む(2026-12-12 ユーザーの指示)
    function tick(t) {
      var dt = Math.min(0.05, last ? (t - last) / 1000 : 0.016); last = t;
      if (pauseTo) { if (t < pauseTo) { raf = requestAnimationFrame(tick); return; } pauseTo = 0; }
      var d = tgt - cur, dist = Math.abs(d), st = span / (n - 1), f = dist / st, v;
      if (f > 0.4) { v = st * (2.4 + 10 * (Math.min(f, 1) - 0.4)); vel = 0; dt = Math.min(dt, 0.02); if (v * dt > dist - 0.39 * st) v = (dist - 0.39 * st) / dt; }   // 手で回している所。目盛の山へ近づくほど重い
      else { vel = Math.max(vel, 2.4 * st) + 290 * st * dt; v = vel; dt = Math.min(dt, 0.02); }   // 山を越えて、目盛の力で吸い込まれる(加速)
      if (v * dt >= dist) {
        cur = tgt; vel = 0; draw();
        if (snd && window.PPSSound && PPSSound.sw) PPSSound.sw(0.8);
        if (path.length) { tgt = path.shift(); pauseTo = t + 70; raf = requestAnimationFrame(tick); return; }   // 次の目盛へ
        snd = false; raf = 0; last = 0;
        if (arrive) { var ar = arrive; arrive = null; ar(); }
        return;
      }
      cur += d > 0 ? v * dt : -v * dt; draw(); raf = requestAnimationFrame(tick);
    }
    function animTo(a, sound) {
      if (cur === null) { cur = a; tgt = a; draw(); return; }  // 最初の表示は動かさない
      if (sound) { snd = true; pulled = false; }
      var fin = path.length ? path[path.length - 1] : tgt;
      if (a === fin && (raf || cur === a)) return;
      // 今の角度から a までの間にある目盛を、順に通る
      path = []; var lo = Math.min(cur, a), hi = Math.max(cur, a), stops = [];
      for (var k = 0; k < n; k++) { var g = ang(k); if (g > lo + 0.5 && g < hi - 0.5) stops.push(g); }
      stops.sort(function (x, y) { return a > cur ? x - y : y - x; });
      path = stops.concat([a]); tgt = path.shift();
      if (!raf) { last = 0; vel = 0; pauseTo = 0; raf = requestAnimationFrame(tick); }
    }
    function deny() { if (window.PPSSound && PPSSound.caution) PPSSound.caution(); }   // どの位置へも回せない時は注意音(2026-12-26)
    function show(i, sound) { if (i === pos || i < 0) return; pos = i; animTo(ang(i), sound); }
    // 元のボタンを押し、断られたら今の位置のまま(手で回した後なら元の位置へ戻る)。参加者(マルチ)はホストの盤で決まるので、しばらく待っても点く所が変わらなければ戻る
    var pend = null;
    function press(i, dragged) {
      var p = pend = { i: i, was: pos }, t0 = performance.now(), l0 = litAt(); btns[i].click();
      setTimeout(function () {
        if (denyAt >= t0) { pend = null; animTo(ang(pos), dragged); return; }
        if (pend === p) { pend = null; if (dragged) { pos = i; animTo(ang(i), false); } else show(i, true); }
        if (window.PPSHooks && PPSHooks.isGuest && PPSHooks.isGuest()) setTimeout(function () { if (pos === i && l0 >= 0 && l0 !== i && litAt() === l0 && !bl(btns[i])) show(l0, true); }, 2500);
      }, WAIT);
    }
    function litAt() { for (var i = 0; i < n; i++) if (lit(btns[i])) return i; return -1; }
    function sync() { if (spr) { if (pos < 0) show(1); return; } if (pend) { if (litAt() !== pend.i) return; var pi = pend.i; pend = null; show(pi, true); return; } for (var i = 0; i < n; i++) if (lit(btns[i])) { show(i); return; } if (pos < 0) show(opt.def || 0); }
    function go(i) { if (i === pos) return; if (shut(btns[i])) { deny(); return; } press(i, false); }   // 使えない位置(鎖錠)へは回らない
    function turn(d) { for (var i = pos + d; i >= 0 && i < n; i += d) if (!shut(btns[i])) { go(i); return; } if (pos + d >= 0 && pos + d < n) deny(); }   // 使えない位置は飛ばす。端では動かない。回せる位置が無ければ注意音

    // ---------- ばねで戻る(制御棒の挿入・保持・引抜。2026-12-30 ユーザーの指示「制御棒をひねりスイッチに」) ----------
    // 左右を押す(名前を押す・キーを押す)と、その側へ回って接点が入り、押している間はそこに留まる。手を離すとばねで真ん中の「保持」へ戻り、棒は止まる。
    // 元のボタン(隠してある)には、押した・離したを、ボタンを押し続けた時と同じ形で伝える(spr.mode "ptr")。3号機 BWR は 1 回 = 1 ノッチなので、回した時に 1 回押す("click")。
    // 押せない時(スクラム中・引抜阻止など)も同じように回って「ガチッ」と入り、そのあと注意音が鳴る。棒は動かない(2027-01-01 ユーザーの指示「強制的にとめるんじゃなくてガチってなってピピピってなるように」)。マルチの参加者の操作は、ホストの盤でこの部品を押した形で届く(js/mp-plant.js)
    if (spr) (function () {
      var sp = null, keyAt = -1e9, MIN = 320, dg = null;
      function hid(s) { if (host.__mp && host.__mp()) return hits[s < 0 ? 0 : n - 1]; return (spr.fwd && spr.fwd[s < 0 ? 0 : 1]) || btns[s < 0 ? 0 : n - 1]; }
      function pev(t, type) { t.dispatchEvent(new PointerEvent(type, { bubbles: type !== "pointerleave", cancelable: true, composed: true, view: window, pointerId: 9, pointerType: "mouse", isPrimary: true, button: 0, buttons: type === "pointerdown" ? 1 : 0 })); }
      function blocked(s) { try { return !!spr.no && !guestHere() && !!spr.no(s); } catch (x) { return false; } }   // 計算の側が黙って断る状態(スクラム中・引抜阻止・自動中。js/ctl-plants.js の no)
      function back() { pos = 1; animTo(ang(1), true); }
      function start(s) {
        if (sp) return;
        var i = s < 0 ? 0 : n - 1, t = hid(s), ck = spr.mode === "click" && !(host.__mp && host.__mp());
        var t0 = performance.now(), me = sp = { t: t, t0: t0, ck: ck }, S = window.PPSSound;
        if (S && S.holdCaution) S.holdCaution(true);   // 注意音は、端へ入って「ガチッ」と鳴ってから
        pos = i; animTo(ang(i), true); arrive = function () { if (S && S.holdCaution) S.holdCaution(false); };
        if (shut(btns[i]) || shut(t) || blocked(s)) { me.ck = true; deny(); return; }   // 接点は入れない(me.ck: 離した時に何も伝えない)
        if (ck) t.click(); else pev(t, "pointerdown");
        setTimeout(function () { if (sp === me && denyAt >= t0 && !me.ck) { me.ck = true; pev(t, "pointercancel"); } }, WAIT);   // 断られたら接点だけ切る。つまみは手を離すまで端に留まる
      }
      function cut() { var me = sp; sp = null; if (me && !me.ck) pev(me.t, "pointerup"); }   // 接点を切る
      // つまみをつかんだ時は、ほかの切替スイッチと同じ手ごたえのドラッグで回す(1 目 = 44px、目盛間の 85% で隣へ入る。2026-12-31 ユーザーの指示)。
      // つかんだだけでは回らない。端に入れている間だけ接点が入り、手を離すとばねで「保持」へ戻る。動かさずに離した時は、押した側へちょんと回す
      function grab(e, s) { dg = { x: e.clientX, id: e.pointerId, s: s, shown: 1, moved: false }; }
      function move(e) {
        if (!dg || e.pointerId !== dg.id) return;
        var dx = e.clientX - dg.x; if (!dg.moved && Math.abs(dx) < 3) return; dg.moved = true;
        var stepA = span / (n - 1), a = Math.max(ang(0), Math.min(ang(n - 1), dx * stepA / 44)), f = a / stepA, k = dg.shown, to = k;
        if (f > 0.85) to = 2; else if (f < -0.85) to = 0; else if (k === 2 && f < 0.15 || k === 0 && f > -0.15) to = 1;
        if (to !== k) {
          if (sp) cut();
          dg.shown = to;
          if (to === 1) back(); else start(to - 1);
        } else tug(a);
      }
      function drop(e) {
        if (!dg || (e && e.pointerId !== dg.id)) return;
        var d = dg; dg = null;
        if (!d.moved) { if (!e || e.type === "pointerup") { start(d.s); stop(); } return; }
        if (sp) stop(); else tugEnd(ang(1));
      }
      function stop() {
        var me = sp; if (!me || me.rel) return; me.rel = true;
        setTimeout(function () { if (sp !== me) return; cut(); back(); }, Math.max(0, me.t0 + MIN - performance.now()));   // ちょんと押しても、接点が入って戻るまでは回っている
      }
      var side = function (e) { var h = e.target.closest && e.target.closest(".pps-hit"); if (!h || h.parentNode !== host) return 0; if (h === kl) return -1; if (h === kr) return 1; var k = hits.indexOf(h); return k === 0 ? -1 : k === n - 1 ? 1 : 0; };
      host.addEventListener("pointerdown", function (e) { if (e.button > 0) return; var s = side(e); if (!s) return; e.preventDefault(); if (e.isTrusted) try { e.target.closest(".pps-hit").setPointerCapture(e.pointerId); } catch (x) {} if (e.isTrusted && hits.indexOf(e.target.closest(".pps-hit")) < 0) { if (!dg && !sp) grab(e, s); return; } start(s); });
      host.addEventListener("pointermove", move);
      ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (ev) { host.addEventListener(ev, function (e) { if (dg) drop(e); else stop(); }); });
      host.addEventListener("pointerleave", function (e) { if (!e.isTrusted) stop(); }, true);   // 参加者が押したまま外へ出た時(ホストの盤で起こした物)
      window.addEventListener("blur", function () { if (dg) { dg.moved = true; drop(); } else stop(); });
      function guestHere() { return !!(window.PPSHooks && PPSHooks.isGuest && PPSHooks.isGuest()); }
      // キーボード: 左右の所で Enter・Space(押している間)、どこでも ← →
      host.addEventListener("keydown", function (e) {
        if (e.repeat || guestHere()) return;
        var s = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : (e.key === "Enter" || e.key === " ") ? side(e) : 0;
        if (!s) return; e.preventDefault(); keyAt = performance.now(); start(s);
      });
      host.addEventListener("keyup", function (e) { if (/^(ArrowLeft|ArrowRight|Enter| )$/.test(e.key)) { keyAt = performance.now(); stop(); } });
      // キーで押した時の click(detail 0)。参加者の画面のキー操作は、この click だけがホストへ届くので、ちょんと回して戻す
      host.addEventListener("click", function (e) { if (e.detail || performance.now() - keyAt < 1000) return; var s = side(e); if (s) { start(s); stop(); } });
    })();
    btns[0].parentNode.insertBefore(host, btns[0]);
    btns.forEach(hide);
    sync(); watch(btns, sync); relayout();
    return host;
  }

  // ---------- 透明のカバー付きの角形押ボタン(TG 停止・MFT・GT トリップ。2026-12-08 ユーザーが案A に決めた) ----------
  // 上の銘板に名前、赤い角形の押ボタン(40×40)に透明な跳ね上げカバー。カバーを押すと上のちょうつがいで開き(js/azcover.js の動き)、
  // 開いている間だけボタンに指が届く。もう一度カバーを押すと閉じる。押すとボタンの面だけが沈む(土台・枠は動かない)
  function guard(b, opt) {
    if (!b) return null; opt = opt || {};
    var host = el("div", "pps-guard" + (opt.cls ? " " + opt.cls : ""));
    if (opt.npl !== false) host.appendChild(el("span", "pps-npl", opt.label || src(b)));   // 欄の高さが足りない所(火力の MFT)は銘板を付けず、名前を面に書く
    var g = el("div", "azguard clear"); host.appendChild(g);
    var well = el("div", "azwell"); g.appendChild(well);
    var pb = el("button", "pps-hit gb"); pb.type = "button"; pb.appendChild(el("span", "", opt.face || "停止"));
    pb.setAttribute("aria-label", (opt.label || src(b)) + " " + (opt.face || "停止"));
    well.appendChild(pb);
    var cv = el("div", "azcover"); cv.setAttribute("role", "button"); cv.tabIndex = 0; cv.setAttribute("aria-label", "カバー");
    cv.innerHTML = '<div class="azc-face"><span class="azc-tab"></span></div><div class="azc-top"></div><div class="azc-l"></div><div class="azc-r"></div><div class="azc-in"></div>';
    g.appendChild(cv);
    var hg = el("div", "azhinge"); hg.innerHTML = "<i></i><i></i>"; g.appendChild(hg);
    var open = false, ctl = null;
    function show() { g.classList.toggle("is-open", open); if (ctl) ctl.set(open); else g.classList.toggle("open", open); }
    if (window.PPCover) ctl = PPCover(g, function () { open = !open; show(); });
    else cv.addEventListener("click", function () { open = !open; show(); });
    show();
    pb.addEventListener("click", function () { if (open) b.click(); });
    pressFx(pb, "dn");
    b.parentNode.insertBefore(host, b); hide(b);
    var sync = function () { pb.classList.toggle("on", lit(b)); };
    sync(); watch([b], sync);
    return host;
  }

  // ---------- カバー付き押ボタンの相方(銘板+同じ土台・同じ大きさの押ボタン。カバーは無い。TG 復帰など) ----------
  // guard と並べた時に、銘板の段と押ボタンの位置・大きさが guard と完全にそろうようにする
  function mate(b, opt) {
    if (!b) return null; opt = opt || {};
    var host = el("div", "pps-guard pps-mate" + (opt.cls ? " " + opt.cls : ""));
    if (opt.npl !== false) host.appendChild(el("span", "pps-npl", opt.label || src(b)));
    var g = el("div", "azguard plain"); host.appendChild(g);
    var well = el("div", "azwell"); g.appendChild(well);
    var pb = el("button", "pps-hit gb2"); pb.type = "button"; pb.appendChild(el("span", "", opt.face || src(b)));
    pb.setAttribute("aria-label", opt.label || src(b));
    well.appendChild(pb);
    pb.addEventListener("click", function () { b.click(); });
    pressFx(pb, "dn");
    b.parentNode.insertBefore(host, b); hide(b);
    var sync = function () { pb.classList.toggle("on", lit(b)); pb.classList.toggle("nogo", b.classList.contains("nogo")); };
    sync(); watch([b], sync);
    return host;
  }

  // ---------- guard と同じ行にある素の部品を、guard の押ボタンの高さにそろえる ----------
  // 銘板付き guard が縦中央そろえの行に入ると、行の他の部品が銘板の分だけ浮いて押ボタンと段違いになる
  // (GTCC の手動トリップ箱が該当)。他の部品を「guard と同じ高さ・上余白が押ボタンの位置」の受けに包み、上端を押ボタンに一致させる
  function riser(host) {
    if (!host || !host.parentElement) return;
    var btn = host.querySelector("button.gb, button.gb2"); if (!btn) return;
    var hr = host.getBoundingClientRect(), br = btn.getBoundingClientRect();
    if (!hr.height || !host.offsetHeight) return;
    var z = host.offsetHeight / hr.height;                    // 盤の拡大・縮小を CSS px へ戻す
    var H = host.offsetHeight, off = (br.top - hr.top) * z;
    [].slice.call(host.parentElement.children).forEach(function (ch) {
      if (ch === host || !ch.offsetHeight) return;             // 非表示の元ボタンや高さ0の間隔は包まない
      var w = el("span", "pps-riser"); w.style.height = H + "px"; w.style.paddingTop = off.toFixed(1) + "px";
      ch.parentNode.insertBefore(w, ch); w.appendChild(ch);
    });
  }

  // ---------- 遮断器の制御開閉器(ピストル形・ばねで戻る) ----------
  var PT_SHORT = { "開放": { en: "OFF", ru: "ОТКЛ" }, "投入": { en: "ON", ru: "ВКЛ" } };
  function bl(b) { return b.classList.contains("blink") || b.classList.contains("mv"); }   // 点滅(mv は js/drive.js の、動いている途中)
  function pistol(off, on, opt) {
    if (!off || !on) return null; opt = opt || {};
    var host = el("div", "pps-pistol" + (opt.cls ? " " + opt.cls : ""));
    var id = "pg" + (uid++);
    // 見た目は 2026-12-12 ユーザーが選んだ見本(壬生電機 K-1 形カムスイッチの写真): 黒い枠にステンレスの銘板を 4 本のねじで留め、持ち手は黒い樹脂の太いしずく形。上の白い三角が向き
    // 2026-12-12 見本の写真に寄せて作り直し: 角の丸い黒い樹脂の枠・無地のステンレスの板(縦縞はやめた)・板の縁の細い黒線(左の小ねじは 2026-12-28 ユーザーの指示「よく分からない◯も消して」で外した)。
    // 持ち手は黒い樹脂の平たい棒で、上の頭が広く面取りしてあり、頭の白い三角が向きを差す。影は SVG のフィルター(feDropShadow)で付ける
    // (svg の中の要素に CSS の filter を付けない: Edge が固まる。CLAUDE.md)。影は回さない(外側の g に付ける)
    host.innerHTML = '<span class="esc"><b></b></span>'
      + '<i class="lp g"></i><i class="lp r"></i>'
      + '<svg class="pps-pk" viewBox="-40 -40 80 80" width="48" height="48" aria-hidden="true"><defs>'
      + '<linearGradient id="' + id + '" x1="0" x2="1"><stop offset="0" stop-color="#030303"/><stop offset=".18" stop-color="#232422"/><stop offset=".3" stop-color="#5d5f5b"/><stop offset=".4" stop-color="#262725"/><stop offset=".78" stop-color="#0c0c0c"/><stop offset="1" stop-color="#000"/></linearGradient>'
      + '<linearGradient id="' + id + 't" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b6d69"/><stop offset="1" stop-color="#2a2b29"/></linearGradient>'
      + '<filter id="' + id + 'f" x="-60%" y="-40%" width="220%" height="180%"><feDropShadow dx="1.6" dy="3.4" stdDeviation="2.2" flood-color="#000" flood-opacity=".6"/></filter></defs>'
      + '<g filter="url(#' + id + 'f)"><g class="pk-h">'
      + '<path d="M-7.5 -16.5 H7.5 L12.5 -11 V-1 C12.5 4 9 7 8.5 12 V40 Q8.5 45 4 45 H-4 Q-8.5 45 -8.5 40 V12 C-9 7 -12.5 4 -12.5 -1 V-11 Z" fill="url(#' + id + ')" stroke="#000" stroke-width=".8"/>'
      + '<path d="M-7.5 -16.5 H7.5 L12.5 -11 H-12.5 Z" fill="url(#' + id + 't)" stroke="#000" stroke-width=".5"/>'
      + '<path d="M-11 -9.5 V-1 C-11 3.5 -7.6 7 -7 12 V39" fill="none" stroke="rgba(255,255,255,.28)" stroke-width="1.2" stroke-linecap="round"/>'
      + '<path d="M0 -10 L-2.7 -4 H2.7 Z" fill="#f4f2ea"/></g></g></svg>';
    var offL = opt.offLabel || src(off), onL = opt.onLabel || src(on);
    // 板の字は、言葉ごとにここで入れる(data-nolang: i18n の置き換えに任せない)。「開放/投入」は英露だと板に入らないので OFF/ON にする(英語の字を小さくしない決まり)
    var ptL = el("span", "pt l"), ptR = el("span", "pt r"); ptL.setAttribute("data-nolang", ""); ptR.setAttribute("data-nolang", "");
    host.appendChild(ptL); host.appendChild(ptR);
    function ptText(t) {
      var l = document.documentElement.getAttribute("data-plang") || (typeof LANG !== "undefined" ? LANG : "ja");
      if (l === "ja") return t;
      var sh = PT_SHORT[t]; if (sh) return sh[l] || sh.en;
      return render(t, l);
    }
    function ptSet() { ptL.textContent = ptText(offL); ptR.textContent = ptText(onL); }
    ptSet(); new MutationObserver(ptSet).observe(document.documentElement, { attributes: true, attributeFilter: ["data-plang", "lang"] });
    var hl = el("button", "pps-hit kl"), hr = el("button", "pps-hit kr"); hl.type = hr.type = "button";
    hl.setAttribute("aria-label", (opt.label ? opt.label + " " : "") + offL);
    hr.setAttribute("aria-label", (opt.label ? opt.label + " " : "") + onL);
    host.appendChild(hl); host.appendChild(hr);
    // つまみの動き(2026-12-08 ユーザー「クリックでもドラッグでも反応するように。アニメーションも」): 押すと押した側へ回り(約 0.12 秒)、端で接点が入り、
    // 押している間は端に留まり、手を放すとばねで中へ戻る(まん中でぱっと止まる)。止まる所の手前では加速して入る(下の moveTo)。
    // ドラッグ中は指に付いて回り、端まで回した時に接点が入る。角度は requestAnimationFrame で動かす(CSS の transition は使わない)
    var h = host.querySelector(".pk-h"), MAX = 45, ang = 0, vel = 0, goal = 0, raf = 0, last = 0, hold = false, fired = 0, drag = null, relT = 0, was = 0;
    function draw() { h.setAttribute("transform", "rotate(" + ang.toFixed(2) + ")"); }
    // 止まる所(両端の接点・まん中)に近づくと、カムとばねの力で勝手に加速して入り、ぱっと止まる(行き過ぎて振れない)。
    // 端に入った時は「ガチャッ」、ばねでまん中へ戻った時は小さく「カチッ」と鳴る(2026-12-12 ユーザーの指示)
    // 速さは切替スイッチと同じ考え: 接点の山へ近づくほど重くて遅く、越えた残り(SNAP)は一気に入る。速く回しても必ずこの順に動く(2026-12-26 ユーザーの指示)
    var snapE = 0, armC = false, ZONE = 12, SNAP = 18, mid = false;
    function snd(g) { if (window.PPSSound && PPSSound.sw) PPSSound.sw(g); }
    function moveTo(t2, dt) {
      var d = t2 - ang, dist = Math.abs(d), v;
      if (dist < 0.01) { ang = t2; vel = 0; return true; }
      if (t2 === 0) { vel = vel + 7000 * dt; v = Math.max(vel, 60); }             // ばねで戻る: 端から加速して、まん中で止まる
      else if (dist > SNAP) { dt = Math.min(dt, 0.02); v = 110 + 10 * Math.min(dist - SNAP, 27); vel = 0; if (v * dt > dist - SNAP + 0.3) v = (dist - SNAP + 0.3) / dt; }   // 手で回している所
      else { dt = Math.min(dt, 0.02); vel = Math.max(vel, 110) + 14000 * dt; v = vel; }   // 接点の手前で吸い込まれる
      if (v * dt >= dist) { ang = t2; vel = 0; return true; }
      ang += d > 0 ? v * dt : -v * dt; return false;
    }
    function step(t) {
      var dt = Math.min(0.05, last ? (t - last) / 1000 : 0.016); last = t;
      if (!hold && !drag && relT && t >= relT && (fired || !goal || t >= relT + 500)) {   // 接点が入る前には戻さない(速く払っても・連打しても、必ず端まで回る)
         goal = 0; relT = 0; }
      var arrived;
      if (drag) {
        // 指の角度(goal)が端の手前 12° を越えたら、つまみは端へ入って留まる。指を 20° 戻すまで端から出ない
        if (snapE && (Math.abs(goal) < MAX - 20 || (goal < 0 ? -1 : 1) !== snapE)) snapE = 0;
        else if (!snapE && Math.abs(goal) >= MAX - ZONE) snapE = goal < 0 ? -1 : 1;
        mid = !snapE && Math.abs(goal) < (mid ? 14 : 9);   // つかんだまま真ん中へ戻した時も、真ん中へ入って止まる
        if (snapE) arrived = moveTo(snapE * MAX, dt); else if (mid) arrived = moveTo(0, dt);
        else { ang += (goal - ang) * Math.min(1, dt * 30); vel = 0; arrived = Math.abs(goal - ang) < 0.05; if (arrived) ang = goal; }
      } else { snapE = 0; mid = false; arrived = moveTo(goal, dt); }
      // つかんだまま左右へ動かした時も、真ん中・両端へ入るたびに鳴り、端では接点が入る(2026-12-31 ユーザーの指摘「ドラッグしたまま動かすと音が鳴らない」)
      if (drag && armC && (mid ? ang === 0 : ang * was < 0)) { armC = false; fired = 0; snd(0.8); }
      if (drag && Math.abs(ang) < MAX * 0.4) fired = 0;
      if (Math.abs(ang) > 15) armC = true;
      if (ang) was = ang;
      if (Math.abs(ang) >= MAX - 0.5 && !fired) { fired = ang < 0 ? -1 : 1; snd(0.8); (fired < 0 ? off : on).click(); sync(); }   // 端まで回ると接点が入る
      if (!goal && !drag && ang === 0 && armC) { armC = false; snd(0.6); }      // まん中へ戻って止まった
      if (!goal && !drag && Math.abs(ang) < MAX * 0.4) fired = 0;
      draw();
      if (!arrived || drag || relT || hold) raf = requestAnimationFrame(step); else { raf = 0; last = 0; }
    }
    function run() { if (!raf) { last = 0; raf = requestAnimationFrame(step); } }
    host.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return;
      e.preventDefault();
      try { host.setPointerCapture(e.pointerId); } catch (er) {}
      var r = host.getBoundingClientRect(), z = r.width / host.offsetWidth || 1;   // 盤の拡大・縮小
      var off0 = (e.clientX - (r.left + r.width / 2)) / z;
      // つまみ(まん中)をつかんだ時は回さずに待つ(ドラッグで回す)。左右を押した時は、その側へすぐ回す
      host.__d = { x: e.clientX, id: e.pointerId, z: z, s: Math.abs(off0) < 13 ? 0 : off0 < 0 ? -1 : 1, moved: false };
      hold = true; relT = 0; vel = 0; drag = null;
      if (host.__d.s) { goal = host.__d.s * MAX; run(); }
    });
    host.addEventListener("pointermove", function (e) {
      var d = host.__d; if (!d || e.pointerId !== d.id) return;
      var dx = (e.clientX - d.x) / d.z;
      if (!d.moved) { if (Math.abs(dx) < 3) return; d.moved = true; d.a0 = d.s ? ang - dx * 1.8 : 0; }
      drag = d; goal = Math.max(-MAX, Math.min(MAX, d.a0 + dx * 1.8));   // 指に付いて回る(25px で端)
      run();
    });
    function release(e) {
      var d = host.__d; if (!d || (e && e.pointerId !== d.id)) return;
      host.__d = null; drag = null; hold = false;
      // 押しただけ(ドラッグしない)の時は、端まで回ってから戻す。ドラッグの時はすぐ戻す
      if (d.moved && !fired && Math.abs(goal) >= MAX - ZONE) d = { s: goal < 0 ? -1 : 1 };   // 速く払って、つまみが端へ着く前に放した時
      if (!d.moved && d.s) { goal = d.s * MAX; relT = performance.now() + (Math.abs(ang) >= MAX - 0.5 ? 90 : 200); }
      else goal = 0;
      run();
    }
    host.addEventListener("pointerup", release);
    host.addEventListener("pointercancel", release);
    host.addEventListener("lostpointercapture", release);
    // キーボード(Enter・Space)で押した時
    function key(s) { return function (e) { if (e.detail) return; hold = false; relT = performance.now() + 260; goal = s * MAX; run(); }; }
    hl.addEventListener("click", key(-1)); hr.addEventListener("click", key(1));
    off.parentNode.insertBefore(host, off); hide(off); hide(on);
    var isOn = opt.isOn || function () { return lit(on); };
    // ポンプ(opt.pump): 赤 = 運転(起動の押ボタンが光っている)、緑 = 停止(停止の押ボタンが光っている)。遷移中は光っている方が点滅(js/pump-am.js が押ボタンに写す)
    var sync = opt.pump ? function () {
      var r = on.classList.contains("on"), g = off.classList.contains("on") || (!r && !bl(on));
      host.classList.toggle("closed", r); host.classList.toggle("open", g);
      host.classList.toggle("rbl", r && bl(on)); host.classList.toggle("gbl", g && bl(off));
    } : function () { var c = !!isOn(); host.classList.toggle("closed", c); host.classList.toggle("open", !c); host.classList.toggle("gbl", !c && bl(on)); };   // 投入を待つ間(自動同期)は、緑が点滅
    sync(); watch([off, on].concat(opt.lamp && document.querySelector(opt.lamp) || []), sync);   // opt.lamp: 状態を持つ灯。変わったらすぐ写す
    if (opt.poll) setInterval(sync, 500);
    return host;
  }

  window.PPCtl = { sel: sel, guard: guard, mate: mate, riser: riser, pistol: pistol, src: src };
})();
