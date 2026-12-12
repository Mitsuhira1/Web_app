/* 2〜6号機の「系統盤」(系統図 + 配管操作)。1号機(rbmk.html・js/rbmk-pipe.js・app.js の系統盤)と同じ作り・同じ操作。2026-12-09 ユーザーの指示。
 * - 上のタブ「系統図」を「系統盤」と呼び、その中の上に固定の帯(全体監視 / 配管操作 / 区画)を置く。
 * - 初めは全体監視(今の系統図)。配管操作を押すと、一番上の区画が選ばれた状態で、その区画の配管の盤(js/mimic.js)と右の計器・調節計の欄を出す(2026-12-09 ユーザーの指示「最初から一番上を選択」)。
 *   区画は欄で切り替えられる。全体監視に戻っても区画の選択は消さない(最初から一番上が選ばれた状態を保つ)。
 * - 盤の弁の四角を押すと「ピッ」と鳴り、弁が決まった時間をかけて動く(js/plants/pipe-valves.js)。調節弁(傘付き)は右の調節計で動かす。
 * 号機ごとの中身は window.PPPipeDef(js/<号機>-pipe.js):
 *   { W, H, legend:[[色の名, "名前"]…], pages:[{ name, plate, grp, build(m), dials:[[key, 名前, 目盛, 単位, 桁, 小数]], ma:[調節計の id…] }],
 *     values(st, sim, n) → { d, m, s, v, dial:{key:値} }, tap(id, sim)(無ければ sim.valveToggle(id)) }
 * 計算(sim)は各号機のページの変数 sim を読む(mp-plant.js と同じ読み方)。 */
(function () {
  "use strict";
  var DEF = window.PPPipeDef;
  if (!DEF || !window.PPMimic) return;
  var getSim = new Function("return typeof sim==='undefined'?null:sim");
  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }
  // 号機ごとに系統図の入れ物の名前が違う(PWR: diaTab/diaWrap、BWR・GTCC: diagView/diagWrap、火力: diag/diagbox、揚水: viewDiagram/diaWrap)
  var dwrap = $("diaWrap") || $("diagWrap") || $("diagbox"), tab = dwrap && dwrap.parentElement, tbtn = $("tabDiaBtn") || $("tabDiag") || $("tabDia");
  if (!tab || !dwrap) return;
  dwrap.classList.add("pp-dwrap");
  if (tbtn) tbtn.textContent = "系統盤";
  tab.classList.add("has-sysbar");
  var C = PPMimic.C, W = DEF.W || 940, H = DEF.H || 644;
  var mode = "mon", sec = 0, M = null, seq = 0, N = PPMimic.Noise();

  // 帯の字の英語(2〜6号機は i18n.js を読まないので、ここで足す。1号機は i18n.js にある)
  if (typeof I18N !== "undefined") [["系統盤", "SYSTEMS"], ["全体監視", "MONITOR"], ["配管操作", "PIPING"], ["区画", "SECTION"]].forEach(function (a) {
    if (I18N[a[0]] == null) I18N[a[0]] = a[1]; if (typeof I18N_REV !== "undefined" && I18N_REV[a[1]] == null) I18N_REV[a[1]] = a[0];
  });
  var bar = document.createElement("div");
  bar.id = "sysBar"; bar.setAttribute("data-ui", "");   // 画面の切り替え(盤の外の UI。lang-lock の段そろえ・盤の押ボタンの音の対象外)
  bar.innerHTML = '<button data-sysmode="mon" class="sel" aria-pressed="true">全体監視</button><button data-sysmode="op" aria-pressed="false">配管操作</button>'
    // 区画が 1 つしか無い号機(6号機)は、区画の押ボタンは「配管操作」と同じなので出さない
    + (DEF.pages.length < 2 ? "" : '<span class="sysSecL">区画</span><span class="sysSecs">'
    // 英語・露語が押ボタンに入らない区画は、ページの定義に短い名前(en・ru)を書く(i18n.js の data-en・data-ru)
    + DEF.pages.map(function (P, i) { return '<button data-syssec="' + i + '" aria-pressed="false"' + (P.en ? ' data-en="' + esc(P.en) + '"' : "") + (P.ru ? ' data-ru="' + esc(P.ru) + '"' : "") + ">" + esc(P.name) + "</button>"; }).join("") + "</span>");   // 区画は押ボタン(A案。2026-12-12 ユーザーが決めた)
  var view = document.createElement("section");
  view.id = "view-pipe"; view.className = "pps-scope";
  view.innerHTML = '<div class="pp-top"><div class="pp-pages"></div><div class="pp-leg">'
    + (DEF.legend || []).map(function (a) { return '<span><i style="background:' + C[a[0]] + '"></i>' + esc(a[1]) + "</span>"; }).join("") + "</div></div>"
    + '<div class="pp-body"><div class="pp-mwrap"><div class="mm op" id="ppMimic"></div></div><div class="pp-side"></div></div>';
  tab.insertBefore(bar, tab.firstChild); tab.appendChild(view);
  var wrap = view.querySelector(".pp-mwrap"), inner = view.querySelector("#ppMimic"), side = view.querySelector(".pp-side");

  function sync() {
    [].forEach.call(bar.querySelectorAll("[data-sysmode]"), function (b) { var on = b.dataset.sysmode === mode; b.classList.toggle("sel", on); b.setAttribute("aria-pressed", on ? "true" : "false"); });
    [].forEach.call(bar.querySelectorAll("[data-syssec]"), function (b) { var on = mode === "op" && +b.dataset.syssec === sec; b.classList.toggle("sel", on); b.setAttribute("aria-pressed", on ? "true" : "false"); });   // 光るのは配管操作で出している区画
    var showPipe = mode === "op";
    view.classList.toggle("act", showPipe); dwrap.style.display = showPipe ? "none" : "";
    if (!showPipe && window.PwrSysDiag) try { window.PwrSysDiag.fit(); } catch (e) {}
    if (!showPipe) ["BwrSysDiag", "SteamSysDiag", "GtccSysDiag", "HydroSysDiag"].forEach(function (n) { if (window[n] && window[n].fit) try { window[n].fit(); } catch (e) {} });
    // 幅そろえ(lang-lock)と窓の枠合わせは、描く前にここで済ませる。後から(0.06〜0.2 秒後)走ると、札・計器の名前・数字が
    // ずれた並びが一瞬写り、別の盤のように見えた(2026-12-12 ユーザーの指摘「切り替えた時、一瞬他のタブの計器が写る」)
    if (showPipe) { fit(); tick(); if (window.PPSLangLock) PPSLangLock.scan(); if (window.PPBezel) PPBezel.run(view); }
  }
  bar.addEventListener("click", function (e) {
    var c = e.target.closest("[data-syssec]");
    if (c) {   // 区画を押すと、全体監視を出していてもその区画の配管操作に替わる(2026-12-12 ユーザーの指示)
      var i = +c.dataset.syssec; if (mode === "op" && i === sec) return;
      sec = i; mode = "op"; show(sec); sync(); return;
    }
    var b = e.target.closest("[data-sysmode]"); if (!b) return;
    if (b.dataset.sysmode === mode) return;          // 同じボタンの押し直しは表示を変えない
    mode = b.dataset.sysmode; if (mode === "op") show(sec); sync();   // 区画の選択は全体監視に戻っても消さない
  });

  function show(i) {
    var P = DEF.pages[i];
    M = PPMimic(W, H, { seams: [W / 2] }); P.build(M); inner.innerHTML = M.html(); M.bind(inner);
    [].forEach.call(inner.querySelectorAll(".vt"), function (g) {
      g.setAttribute("role", "button"); g.setAttribute("tabindex", "0");
      g.setAttribute("aria-label", g.dataset.vt);
      g.id = "pv-" + g.dataset.vt;
    });
    view.setAttribute("data-mp-grp", P.grp || "T");
    var ids = [];
    side.innerHTML = '<div class="panel"><div class="pttl"><span class="mp">' + esc(P.dialTitle || "流量") + '</span> <span class="tagplate">' + P.plate + '</span></div><div class="pp-dials">'
      + P.dials.map(function (d) {
        var id = "ppD" + (++seq); ids.push([id, d[2]]); d.dom = id;
        return '<div class="pp-dl"><span class="lab">' + esc(d[1]) + '</span><svg id="' + id + '"></svg><span class="' + (DEF.digCls || "dwin num") + ' pp-dw" data-nolang data-cells="' + d[4] + '"><span data-ppv="' + d[0] + '">' + (0).toFixed(d[5] || 0) + '</span><small>' + esc(d[3]) + "</small></span></div>";
      }).join("") + "</div></div>"
      + ((P.ma || []).length ? '<div class="panel" style="flex:1 1 auto;display:flex;flex-direction:column;min-height:0"><div class="pttl"><span class="mp">調節弁</span> <span class="tagplate">' + P.plate.replace(/1$/, "5") + '</span></div>'
        + '<div class="ma-bank" style="flex:1 1 auto;min-height:0;justify-content:space-evenly;margin-top:6px">' + P.ma.map(function (k) { return '<div class="ma" data-ma="' + k + '"></div>'; }).join("") + "</div></div>" : "");
    ids.forEach(function (a) { PPDial.fill(a[0], a[1]); });
    if (window.PPSMA) PPSMA.scan(side);
    if (typeof applyLang === "function" && typeof LANG !== "undefined") try { applyLang(LANG); } catch (e) {}
  }
  function fit() {
    if (!view.classList.contains("act") || sec < 0) return;
    var body = view.querySelector(".pp-body"), bw = body.clientWidth, bh = body.clientHeight; if (!bw || !bh) return;
    var nMa = (DEF.pages[sec].ma || []).length, sideW = nMa >= 3 ? nMa * 102 + 14 : 300;
    var k = Math.min(bh / H, (bw - 8 - sideW) / W);
    wrap.style.width = (W * k).toFixed(1) + "px"; wrap.style.height = (H * k).toFixed(1) + "px";
    inner.style.transform = "scale(" + k.toFixed(4) + ")";
  }
  addEventListener("resize", fit);

  // 弁の四角を押す(マウス・キーボード)
  function tap(t) { if (t) tapId(t.dataset.vt); }
  function tapId(id) {
    var sim = getSim(); if (!sim || !id) return;
    // 動かせた時は「ピッ」、動かせない所(調節弁の四角・インターロックで止められた時)は注意ビープ「ピピピ」(2026-12-12 ユーザーの指示)
    var ok = false;
    if (DEF.tap && DEF.tap(id, sim)) ok = true;
    else if (sim.pv && sim.pv[id] && sim.valveToggle) ok = sim.valveToggle(id) == null;   // 調節弁(傘付き)は四角では動かない
    if (window.RbmkSound) { if (ok) { if (RbmkSound.beep) RbmkSound.beep(); } else if (RbmkSound.caution) RbmkSound.caution(); }
    tick();
  }
  inner.addEventListener("click", function (e) { var t = e.target.closest(".vt"); if (t) tap(t); });
  inner.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    var t = e.target.closest && e.target.closest(".vt"); if (!t) return;
    e.preventDefault(); t.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });

  // 値(弁の開度・ポンプのランプ・7 セグ・指示計・丸い計器)
  function tick() {
    if (sec < 0 || !M) return;
    var sim = getSim(); if (!sim) return;
    var st = sim.getState ? sim.getState() : null; if (!st) return;
    N.step(st.t || 0);
    var o = DEF.values(st, sim, N.n);
    M.set(o);
    DEF.pages[sec].dials.forEach(function (d) {
      var v = (o.dial && o.dial[d[0]]) || 0; PPDial.set(d.dom, v);
      var el = side.querySelector('[data-ppv="' + d[0] + '"]'), t = d[5] ? v.toFixed(d[5]) : String(Math.round(v));
      if (el && el.textContent !== t) el.textContent = t;
    });
  }
  setInterval(function () { if (tab.style.display !== "none" && tab.offsetParent !== null) tick(); }, 200);
  // 弁の状態の決まった形(1号機と同じ): 動いている間は行き先、止まっていれば開度
  window.PPPipe = {
    v: function (sim, id) { return { pos: sim.pvPos(id), go: sim.pvGo(id) }; },
    lamp: function (on, moving) { return { on: !!on, blink: !!moving }; },
    fit: fit, tick: tick,
    tap: tapId   // マルチプレイ: ホストがその区画を出していない時も、ゲストの弁の操作を通す(js/mp-plant.js)
  };
  sync();
})();
