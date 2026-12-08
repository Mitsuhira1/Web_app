/* 盤の操作部品(案B。2026-12-08 ユーザーが採用「産業用の盤のボタンって横長いのあまりない」)。全号機で使う。
 * - PPCtl.sel(btns, opt)    回す切替スイッチ(棒形のつまみ)。位置を 1 つ選ぶ物(止める所・速さ・起動弁/主弁・棒群・負荷設定など)。
 * - PPCtl.mush(btn, opt)    キノコ形の非常停止(覆い付き)。TG 停止・トリップ・スクラム・MFT。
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

  // ---------- 回す切替スイッチ ----------
  function sel(btns, opt) {
    opt = opt || {}; btns = btns.filter(Boolean); if (btns.length < 2) return null;
    var n = btns.length, span = opt.span || (n === 2 ? 90 : n === 3 ? 110 : n === 4 ? 150 : 180);
    var ang = function (i) { return -span / 2 + span * i / (n - 1); };
    var labels = opt.labels || btns.map(src);
    var host = el("div", "pps-sel n" + n + (opt.cls ? " " + opt.cls : ""));
    if (opt.w) host.style.width = opt.w + "px";
    var id = "sk" + (uid++);
    var svg = '<svg class="sk" viewBox="-20 -20 40 40" width="36" height="36" aria-hidden="true"><defs>'
      + '<radialGradient id="' + id + 'b" cx="50%" cy="38%" r="62%"><stop offset="0" stop-color="#55584f"/><stop offset="1" stop-color="#111210"/></radialGradient>'
      + '<linearGradient id="' + id + 'h" x1="0" x2="1"><stop offset="0" stop-color="#17181a"/><stop offset=".45" stop-color="#52554f"/><stop offset="1" stop-color="#121311"/></linearGradient></defs>'
      + '<circle r="14" fill="url(#' + id + 'b)" stroke="#000" stroke-width=".8"/>'
      + '<g class="sk-h"><rect x="-4.6" y="-17.5" width="9.2" height="35" rx="3" fill="url(#' + id + 'h)" stroke="#000" stroke-width=".8"/><path d="M0 -15.5 V-6" stroke="#f2f0e6" stroke-width="1.9"/></g>'
      + labels.map(function (t, i) { var a = (ang(i) - 90) * Math.PI / 180; return '<path d="M' + (17.5 * Math.cos(a)).toFixed(2) + " " + (17.5 * Math.sin(a)).toFixed(2) + " L" + (20 * Math.cos(a)).toFixed(2) + " " + (20 * Math.sin(a)).toFixed(2) + '" stroke="#111" stroke-width="1.5"/>'; }).join("")
      + "</svg>";
    host.innerHTML = svg;
    var knob = host.querySelector(".sk-h");
    // 位置の名前(押すとそこへ回す)。名前の箱の縁が目盛の輪の外に来るように置く(字の幅は言葉で変わるので、見えた時・字が変わった時に置き直す)
    var hits = labels.map(function (t, i) {
      var hb = el("button", "pps-hit pl"); hb.type = "button";
      hb.appendChild(el("span", "", t));
      hb.addEventListener("click", function () { go(i); });
      host.appendChild(hb); return hb;
    });
    var CY = 42, RING = 24;
    function layout() {
      if (!host.offsetWidth) return;
      hits.forEach(function (hb, i) {
        var w = hb.offsetWidth, h = hb.offsetHeight, a = ang(i) * Math.PI / 180, ux = Math.sin(a), uy = -Math.cos(a);
        var d = RING + Math.abs(ux) * w / 2 + Math.abs(uy) * h / 2;
        hb.style.left = "calc(50% + " + (ux * d).toFixed(1) + "px)"; hb.style.top = (CY + uy * d).toFixed(1) + "px";
      });
    }
    // 盤の幅は日英露の一番広い名前で決める(言葉を変えても欄の中が動かないように)
    function fixWidth() {
      if (!host.offsetWidth) return;
      var probe = el("span", "pps-probe"); host.appendChild(probe);
      var need = 0;
      labels.forEach(function (t, i) {
        var a = ang(i) * Math.PI / 180, ux = Math.abs(Math.sin(a)), uy = Math.abs(Math.cos(a));
        ["ja", "en", "ru"].forEach(function (l) {
          probe.textContent = render(t, l);
          var w = probe.offsetWidth + 2, h = probe.offsetHeight + 4, d = RING + ux * w / 2 + uy * h / 2;
          need = Math.max(need, ux * d + w / 2);
        });
      });
      probe.remove();
      var W = Math.max(opt.w || 0, Math.ceil(2 * need + 8), 64, host.__w || 0);   // 字の形(読み込んだ字体)が後から変わっても、狭くはしない
      if (W !== host.__w) { host.__w = W; host.style.width = W + "px"; }
    }
    function relayout() { fixWidth(); layout(); }
    if (window.ResizeObserver) new ResizeObserver(relayout).observe(host);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout);
    new MutationObserver(function () { layout(); }).observe(host, { subtree: true, characterData: true, childList: true });
    // つまみ: 左半分を押すと左へ 1 段、右半分で右へ 1 段
    var kl = el("button", "pps-hit kl"), kr = el("button", "pps-hit kr"); kl.type = kr.type = "button";
    kl.addEventListener("click", function () { if (kl.__skip) { kl.__skip = false; return; } go(Math.max(0, pos - 1)); });
    kr.addEventListener("click", function () { if (kr.__skip) { kr.__skip = false; return; } go(Math.min(n - 1, pos + 1)); });
    // つまみをつかんで左右にドラッグしても回る(1 段 = 約 16px。2026-12-08)
    var drag = null;
    [kl, kr].forEach(function (k) {
      k.addEventListener("pointerdown", function (e) { if (e.button !== 0) return; drag = { x: e.clientX, p0: pos, moved: false }; try { k.setPointerCapture(e.pointerId); } catch (x) {} });
      k.addEventListener("pointermove", function (e) {
        if (!drag) return;
        var dx = e.clientX - drag.x; if (!drag.moved && Math.abs(dx) < 6) return;
        drag.moved = true;
        var i = Math.max(0, Math.min(n - 1, drag.p0 + Math.round(dx / 16)));
        if (i !== pos) go(i);
      });
      ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (ev) { k.addEventListener(ev, function () { if (drag && drag.moved) k.__skip = true; drag = null; }); });
    });
    host.appendChild(kl); host.appendChild(kr);
    var pos = -1;
    function show(i) { if (i === pos || i < 0) return; pos = i; knob.setAttribute("transform", "rotate(" + ang(i) + ")"); knob.style.transform = "rotate(" + ang(i) + "deg)"; }   // 回る動きは CSS(.sk-h の transition)
    function sync() { for (var i = 0; i < n; i++) if (lit(btns[i])) { show(i); return; } if (pos < 0) show(opt.def || 0); }
    function go(i) { if (i === pos || btns[i].disabled) return; show(i); btns[i].click(); }   // 使えない位置(鎖錠)へは回らない
    btns[0].parentNode.insertBefore(host, btns[0]);
    btns.forEach(hide);
    sync(); watch(btns, sync); relayout();
    return host;
  }

  // ---------- キノコ形の非常停止 ----------
  function mush(b, opt) {
    if (!b) return null; opt = opt || {};
    var host = el("button", "pps-mush" + (opt.cls ? " " + opt.cls : "")); host.type = "button";
    var id = "mk" + (uid++);
    // 実物の非常停止(キノコ形の押ボタン): 黄色の銘板(字は下の帯に刻む)・黒い樹脂の保護リング・赤いキノコ頭(縁の面取り・頭の丸み)。押すと頭だけが沈む(土台は動かない)
    host.innerHTML = '<svg viewBox="-29 -29 58 58" width="58" height="58" aria-hidden="true"><defs>'
      + '<linearGradient id="' + id + 'p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ecc935"/><stop offset="1" stop-color="#c9a312"/></linearGradient>'
      + '<radialGradient id="' + id + 'c" cx="50%" cy="35%" r="65%"><stop offset="0" stop-color="#4a4c49"/><stop offset=".7" stop-color="#1d1e1c"/><stop offset="1" stop-color="#080908"/></radialGradient>'
      + '<linearGradient id="' + id + 'e" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></linearGradient>'
      + '<radialGradient id="' + id + 'r" cx="48%" cy="40%" r="62%"><stop offset="0" class="m0"/><stop offset=".6" class="m1"/><stop offset="1" class="m2"/></radialGradient>'
      + '<linearGradient id="' + id + 't" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".13"/><stop offset="1" stop-color="#000" stop-opacity=".1"/></linearGradient>'
      + '<filter id="' + id + 'f" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.3"/></filter></defs>'
      + '<rect x="-28.5" y="-28.5" width="57" height="57" rx="2.5" fill="url(#' + id + 'p)" stroke="#3b3412"/>'
      + '<path d="M-27.5 -27.6 H27.5" stroke="#fff6c4" stroke-opacity=".6" stroke-width=".8"/>'
      + '<circle cy="-4" r="20.5" fill="url(#' + id + 'c)" stroke="#000" stroke-width=".6"/>'
      + '<circle cy="-4" r="20" fill="none" stroke="url(#' + id + 'e)" stroke-width=".9"/>'
      + '<circle cy="-4" r="17.2" fill="#050505"/>'
      + '<g class="dome"><ellipse class="msh" cx=".6" cy="-1.6" rx="16.2" ry="15.8" fill="#000" opacity=".75" filter="url(#' + id + 'f)"/>'
      + '<circle cy="-4" r="16.2" fill="url(#' + id + 'r)" stroke="#2a0503" stroke-width=".5"/>'
      + '<circle cy="-4" r="14.6" fill="none" stroke="#3d0603" stroke-opacity=".38" stroke-width="2.6"/>'
      + '<circle cy="-4" r="15.7" fill="none" stroke="url(#' + id + 'e)" stroke-width=".9"/>'
      + '<circle cy="-4" r="12.9" fill="url(#' + id + 't)" stroke="#000" stroke-opacity=".22" stroke-width=".5"/>'
      + '<circle cy="-4" r="12.4" fill="none" stroke="url(#' + id + 'e)" stroke-width=".5" opacity=".6"/></g>'
      + '<rect x="-25" y="17.3" width="50" height="9.6" rx="1" fill="#000" opacity=".07"/></svg>';
    host.appendChild(el("span", "ml", opt.label || src(b)));
    host.addEventListener("click", function () { b.click(); });
    pressFx(host, "dn");
    b.parentNode.insertBefore(host, b); hide(b);
    var sync = function () { host.classList.toggle("on", lit(b)); };
    sync(); watch([b], sync);
    return host;
  }

  // ---------- 遮断器の制御開閉器(ピストル形・ばねで戻る) ----------
  function pistol(off, on, opt) {
    if (!off || !on) return null; opt = opt || {};
    var host = el("div", "pps-pistol" + (opt.cls ? " " + opt.cls : ""));
    var id = "pg" + (uid++);
    host.innerHTML = '<i class="lp g"></i><i class="lp r"></i>'
      + '<svg class="pk" viewBox="-20 -24 40 40" width="40" height="40" aria-hidden="true"><defs><linearGradient id="' + id + '" x1="0" x2="1"><stop offset="0" stop-color="#1a1b19"/><stop offset=".5" stop-color="#565950"/><stop offset="1" stop-color="#141513"/></linearGradient></defs>'
      + '<path d="M-17 4 L-12 1.5 M17 4 L12 1.5 M0 -21 V-16.5" stroke="#111" stroke-width="1.5"/>'
      + '<circle r="11" fill="#151614" stroke="#000"/>'
      + '<g class="pk-h"><path d="M-5.5 9 L-3.8 -18 Q0 -22.5 3.8 -18 L5.5 9 Q0 12.5 -5.5 9 Z" fill="url(#' + id + ')" stroke="#000" stroke-width=".9"/><path d="M0 -16.5 V-6" stroke="#f2f0e6" stroke-width="1.8"/></g></svg>';
    host.appendChild(el("span", "pt l", opt.offLabel || src(off)));
    host.appendChild(el("span", "pt r", opt.onLabel || src(on)));
    var hl = el("button", "pps-hit kl"), hr = el("button", "pps-hit kr"); hl.type = hr.type = "button";
    host.appendChild(hl); host.appendChild(hr);
    // つまみの動き(2026-12-08 ユーザー「クリックでもドラッグでも反応するように。アニメーションも」): 押すと押した側へ回り(約 0.12 秒)、端で接点が入り、
    // 押している間は端に留まり、手を放すとばねで中へ戻る(少し行き過ぎて止まる)。
    // ドラッグ中は指に付いて回り、端まで回した時に接点が入る。角度は requestAnimationFrame で動かす(CSS の transition は使わない)
    var h = host.querySelector(".pk-h"), MAX = 45, ang = 0, vel = 0, goal = 0, raf = 0, last = 0, hold = false, fired = 0, drag = null, relT = 0;
    function draw() { h.setAttribute("transform", "rotate(" + ang.toFixed(2) + ")"); }
    function step(t) {
      var dt = Math.min(0.05, last ? (t - last) / 1000 : 0.016); last = t;
      if (!hold && !drag && relT && t >= relT) { goal = 0; relT = 0; }
      if (drag) { ang = goal; vel = 0; }
      else if (goal) { var df = goal - ang, mv = Math.max(Math.abs(df) * dt * 25, 300 * dt); ang = Math.abs(df) <= mv ? goal : ang + (df > 0 ? mv : -mv); vel = 0; }   // 手で回す: 約 0.12 秒で端へ、端で止まる
      else { var k = 520, c = 26; vel += (-k * ang - c * vel) * dt; ang += vel * dt; if (Math.abs(ang) < 0.15 && Math.abs(vel) < 2) { ang = 0; vel = 0; } }   // ばねで戻る(少し行き過ぎる)
      if (Math.abs(ang) >= MAX - 0.5 && !fired) { fired = ang < 0 ? -1 : 1; (fired < 0 ? off : on).click(); sync(); }   // 端まで回ると接点が入る
      if (!goal && !drag && Math.abs(ang) < MAX * 0.4) fired = 0;
      draw();
      if (ang || vel || goal || drag || relT) raf = requestAnimationFrame(step); else { raf = 0; last = 0; }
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
      if (!d.moved) { if (Math.abs(dx) < 3) return; d.moved = true; d.a0 = ang - dx * 1.8; }
      drag = d; goal = Math.max(-MAX, Math.min(MAX, d.a0 + dx * 1.8));   // 指に付いて回る(25px で端)
      run();
    });
    function release(e) {
      var d = host.__d; if (!d || (e && e.pointerId !== d.id)) return;
      host.__d = null; drag = null; hold = false;
      // 押しただけ(ドラッグしない)の時は、端まで回ってから戻す。ドラッグの時はすぐ戻す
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
    var sync = function () { var c = !!isOn(); host.classList.toggle("closed", c); host.classList.toggle("open", !c); };
    sync(); watch([off, on], sync);
    if (opt.poll) setInterval(sync, 500);
    return host;
  }

  window.PPCtl = { sel: sel, mush: mush, pistol: pistol, src: src };
})();
