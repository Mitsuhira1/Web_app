/* 2・3・8〜10号機の「系統盤」(系統図 + 配管操作)。案B(上=ワイド高密度ミミック盤 / 下=丸計器4連・紙記録計・弁状態/条件灯・調節計コンソール) + 区画ボタン列。
 * - 上の帯(#sysBar)に 全体監視 / 配管操作 / 状態灯付き区画ボタン列 を置く(#sysSec は互換用に非表示保持)。
 * - 盤の弁の四角を押すと「ピッ」と鳴り、弁が決まった時間をかけて動く(js/plants/pipe-valves.js)。調節弁(傘付き)は下段右の調節計で動かす。
 * 号機ごとの中身は window.PPPipeDef(js/<号機>-pipe.js):
 *   { W, H, digCls, legend:[[色の名, "名前"]…], pages:[{ name, short, plate, grp, dialTitle, build(m),
 *       dials:[[key, 名前, 目盛, 単位, 桁, 小数]],
 *       rec:{ title, plate, series:[[key, 名前, lo, hi, color]…] },
 *       ma:[調節計の id…],
 *       valves:[[id, 名前]…], lamps:[[key, 名前, lens]…], rightTitle, rightPlate, secValves:[id…] }],
 *     values(st, sim, n) → { d, m, s, v, p, dial:{key:値}, rec:{key:値}, ind:{key:bool|{on,blink}} },
 *     tap(id, sim)(無ければ sim.valveToggle(id)) } */
(function () {
  "use strict";
  var DEF = window.PPPipeDef;
  if (!DEF || !window.PPMimic) return;
  var getSim = new Function("return typeof sim==='undefined'?null:sim");
  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }
  var dwrap = $("diaWrap") || $("diagWrap") || $("diagbox"), tab = dwrap && dwrap.parentElement, tbtn = $("tabDiaBtn") || $("tabDiag") || $("tabDia");
  if (!tab || !dwrap) return;
  dwrap.classList.add("pp-dwrap");
  if (tbtn) tbtn.textContent = "系統盤";
  tab.classList.add("has-sysbar");
  var C = PPMimic.C, W = DEF.W || 1264, H = DEF.H || 400;
  var mode = "mon", sec = 0, M = null, seq = 0, N = PPMimic.Noise(), recs = [];

  // 各区画のトレンド記録計を裏で常時保持(区画切替時も連続した記録線を表示)
  DEF.pages.forEach(function (P, i) {
    recs[i] = P.rec && P.rec.series && PPMimic.Recorder ? PPMimic.Recorder(P.rec.series) : null;
  });

  var bar = document.createElement("div");
  bar.id = "sysBar";
  bar.innerHTML = '<button data-sysmode="mon" class="sel" aria-pressed="true">全体監視</button><button data-sysmode="op" aria-pressed="false">配管操作</button>'
    + '<label class="sysSecL"><span>区画</span><select id="sysSec">'
    + DEF.pages.map(function (P, i) { return '<option value="' + i + '">' + esc(P.name) + "</option>"; }).join("") + "</select></label>"
    + '<div class="sec-tabs">' + DEF.pages.map(function (P, i) {
      return '<button type="button" class="sec-btn" data-sec="' + i + '"><i class="sdot" data-sdot="' + i + '"></i><span>' + esc(P.short || P.name) + "</span></button>";
    }).join("") + "</div>";

  var view = document.createElement("section");
  view.id = "view-pipe"; view.className = "pps-scope";
  view.innerHTML = '<div class="pp-top"><div class="pp-pages"></div><div class="pp-leg">'
    + (DEF.legend || []).map(function (a) { return '<span><i style="background:' + C[a[0]] + '"></i>' + esc(a[1]) + "</span>"; }).join("") + "</div></div>"
    + '<div class="pp-body"><div class="pp-mwrap"><div class="mm op" id="ppMimic"></div></div><div class="pp-console"></div></div>';
  tab.insertBefore(bar, tab.firstChild); tab.appendChild(view);
  var wrap = view.querySelector(".pp-mwrap"), inner = view.querySelector("#ppMimic"), cons = view.querySelector(".pp-console");

  function snapView() {
    if (window.PPEdgeMeter) PPEdgeMeter.scan(view);
    if (window.PPNeedle && PPNeedle.snap) PPNeedle.snap(view);
    if (window.PPDial && PPDial.snap) PPDial.snap(view);
    if (window.PPSMA && PPSMA.snap) PPSMA.snap(cons);
    if (window.PPBezel) PPBezel.run();
  }
  function sync() {
    [].forEach.call(bar.querySelectorAll("[data-sysmode]"), function (b) {
      var on = b.dataset.sysmode === mode; b.classList.toggle("sel", on); b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    var s = $("sysSec"); s.disabled = false; s.value = String(sec);
    [].forEach.call(bar.querySelectorAll("[data-sec]"), function (b) {
      var on = mode === "op" && +b.dataset.sec === sec;
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    var showPipe = mode === "op";
    view.classList.toggle("act", showPipe); dwrap.style.display = showPipe ? "none" : "";
    if (!showPipe && window.PwrSysDiag) try { window.PwrSysDiag.fit(); } catch (e) {}
    if (!showPipe) ["BwrSysDiag", "SteamSysDiag", "GtccSysDiag", "HydroSysDiag"].forEach(function (n) { if (window[n] && window[n].fit) try { window[n].fit(); } catch (e) {} });
    if (showPipe) { fit(); tick(); snapView(); }
    else if (window.PPNeedle && PPNeedle.snap) { PPNeedle.snap(dwrap); }
  }
  bar.addEventListener("click", function (e) {
    var sb = e.target.closest("[data-sec]");
    if (sb) {
      var idx = +sb.dataset.sec;
      if (mode === "op" && sec === idx) return;
      sec = idx; mode = "op"; show(sec); sync(); return;
    }
    var b = e.target.closest("[data-sysmode]"); if (!b) return;
    if (b.dataset.sysmode === mode) return;
    mode = b.dataset.sysmode; if (mode === "op") show(sec); sync();
  });
  $("sysSec").addEventListener("change", function (e) { sec = +e.target.value; mode = "op"; if (sec >= 0) show(sec); sync(); });

  function buildRight(P) {
    var ma = P.ma || [], vs = P.valves || [], lps = P.lamps || [];
    var rTitle = P.rightTitle || (ma.length ? (lps.length || vs.length ? "調節弁・条件" : "調節弁") : "弁 状態・条件");
    var rPlate = P.rightPlate || P.plate.replace(/1$/, "5");
    var dCls = DEF.digCls || "dwin num";
    var col1 = !!(ma.length || P.vlistCol1);
    var vHtml = vs.length ? '<div class="pp-vlist' + (col1 ? " col1" : "") + '">' + vs.map(function (v, idx) {
      var sp = !col1 && (v[2] === "span2" || (vs.length % 2 === 1 && idx === 0)) ? " span2" : "";
      return '<div class="pp-vitem' + sp + '"><span class="vdot is-c" data-ppvd="' + v[0] + '"></span><span class="vnm">' + esc(v[1]) + '</span>'
        + '<span class="' + dCls + ' vdig" data-nolang data-cells="3"><span data-ppvp="' + v[0] + '">0</span><small>%</small></span></div>';
    }).join("") + "</div>" : "";
    var lHtml = lps.length ? '<div class="pp-indrow indp' + (!vs.length && !ma.length ? " no-top" : "") + '">' + lps.map(function (l) {
      return '<span class="ind sq' + (/[^ -~]{4}/.test(l[1]) ? " lw" : "") + '" data-lens="' + (l[2] || "gn") + '" data-ppi="' + l[0] + '">' + esc(l[1]) + "</span>";
    }).join("") + "</div>" : "";
    var bodyHtml = "";
    if (ma.length && (vs.length || lps.length)) {
      bodyHtml = '<div class="pp-rbody split"><div class="ma-bank" style="flex:none">' + ma.map(function (k) { return '<div class="ma" data-ma="' + k + '"></div>'; }).join("") + '</div>'
        + '<div class="pp-rcol">' + vHtml + lHtml + "</div></div>";
    } else if (ma.length) {
      bodyHtml = '<div class="ma-bank">' + ma.map(function (k) { return '<div class="ma" data-ma="' + k + '"></div>'; }).join("") + "</div>";
    } else {
      bodyHtml = '<div class="pp-rbody">' + vHtml + lHtml + "</div>";
    }
    return '<div class="panel"><div class="pttl"><span class="mp">' + esc(rTitle) + '</span> <span class="tagplate">' + esc(rPlate) + "</span></div>" + bodyHtml + "</div>";
  }

  function show(i) {
    var P = DEF.pages[i], pw = P.W || W, ph = P.H || H;
    var seams = P.seams || [Math.round(pw / 3), Math.round(pw * 2 / 3)];
    M = PPMimic(pw, ph, { seams: seams }); P.build(M); inner.innerHTML = M.html(); M.bind(inner);
    inner.style.width = pw + "px"; inner.style.height = ph + "px";
    [].forEach.call(inner.querySelectorAll(".vt"), function (g) {
      g.id = "pv-" + g.dataset.vt;
      if (g.hasAttribute("data-ctl")) return;
      g.setAttribute("role", "button"); g.setAttribute("tabindex", "0");
      g.setAttribute("aria-label", g.dataset.vt);
    });
    view.setAttribute("data-mp-grp", P.grp || "T");
    var ids = [], dCls = DEF.digCls || "dwin num";
    var nMa = (P.ma || []).length;
    cons.className = "pp-console" + (nMa >= 5 ? " has-ma7" : nMa === 3 ? " has-ma3" : nMa > 0 ? " has-ma1" : "");

    var dialPanel = '<div class="panel"><div class="pttl"><span class="mp">' + esc(P.dialTitle || "系統 主要計器") + '</span> <span class="tagplate">' + esc(P.plate) + '</span></div><div class="pp-dials">'
      + P.dials.map(function (d) {
        var id = "ppD" + (++seq); ids.push([id, d[2]]); d.dom = id;
        return '<div class="pp-dl"><span class="lab">' + esc(d[1]) + '</span><svg id="' + id + '"></svg><span class="' + dCls + ' pp-dw" data-nolang data-cells="' + d[4] + '"><span data-ppv="' + d[0] + '">' + (0).toFixed(d[5] || 0) + '</span><small>' + esc(d[3]) + "</small></span></div>";
      }).join("") + "</div></div>";

    var recPanel = "";
    if (P.rec && P.rec.series && nMa < 5) {
      recPanel = '<div class="panel"><div class="pttl"><span class="mp">' + esc(P.rec.title || "系統 記録計") + '</span> <span class="tagplate">' + esc(P.rec.plate || P.plate.replace(/1$/, "9")) + '</span></div>'
        + '<div class="pp-rleg">' + P.rec.series.map(function (s) { return '<span><i style="background:' + s[4] + '"></i>' + esc(s[1]) + "</span>"; }).join("") + '</div>'
        + '<div class="pp-rbox"><canvas class="pp-rec-cv"></canvas></div></div>';
    }

    cons.innerHTML = dialPanel + recPanel + buildRight(P);
    ids.forEach(function (a) { PPDial.fill(a[0], a[1]); });
    if (window.PPSMA) PPSMA.scan(cons);
    if (typeof applyLang === "function" && typeof LANG !== "undefined") try { applyLang(LANG); } catch (e) {}
    fit();
    tick();
    snapView();
  }

  function fit() {
    if (!view.classList.contains("act") || sec < 0) return;
    var P = DEF.pages[sec], pw = P.W || W, ph = P.H || H;
    var rw = wrap.clientWidth, rh = wrap.clientHeight; if (!rw || !rh) return;
    var k = Math.min(rw / pw, rh / ph);
    inner.style.width = pw + "px"; inner.style.height = ph + "px";
    inner.style.left = ((rw - pw * k) / 2).toFixed(1) + "px";
    inner.style.top = ((rh - ph * k) / 2).toFixed(1) + "px";
    inner.style.transform = "scale(" + k.toFixed(4) + ")";
    var rcv = cons.querySelector(".pp-rec-cv");
    if (rcv && recs[sec]) recs[sec].draw(rcv);
  }
  addEventListener("resize", fit);

  function tap(t) { if (t && !t.hasAttribute("data-ctl")) tapId(t.dataset.vt); }
  function tapId(id) {
    var sim = getSim(); if (!sim || !id) return;
    if (window.RbmkSound && RbmkSound.beep) RbmkSound.beep();
    if (DEF.tap && DEF.tap(id, sim)) { tick(); return; }
    if (sim.pv && sim.pv[id] && sim.valveToggle) sim.valveToggle(id);
    tick();
  }
  inner.addEventListener("click", function (e) { var t = e.target.closest(".vt"); if (t && !t.hasAttribute("data-ctl")) tap(t); });
  inner.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    var t = e.target.closest && e.target.closest(".vt"); if (!t || t.hasAttribute("data-ctl")) return;
    e.preventDefault(); t.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });

  function vClass(v) {
    if (typeof v !== "object" || v == null) v = { pos: v ? 1 : 0 };
    return v.go != null ? (v.go ? "go-o" : "go-c") : (v.pos > 0.98 ? "is-o" : (v.pos < 0.02 ? "is-c" : "is-m"));
  }
  function vPct(v) {
    if (typeof v !== "object" || v == null) return v ? 100 : 0;
    return Math.round(Math.max(0, Math.min(1, v.pos || 0)) * 100);
  }

  function tick() {
    var sim = getSim(); if (!sim) return;
    var st = sim.getState ? sim.getState() : null; if (!st) return;
    N.step(st.t || 0);
    var o = DEF.values(st, sim, N.n);
    // 全区画の記録計にサンプルを蓄積(非表示の区画も連続記録)
    var rvals = Object.assign({}, o.dial || {}, o.rec || {});
    for (var ri = 0; ri < recs.length; ri++) if (recs[ri]) recs[ri].push(st.t || 0, rvals);
    // 上部区画ボタンの状態灯(移動中=橙、いずれかの弁が開=赤、全閉=緑)
    var V = o.v || {};
    DEF.pages.forEach(function (P, pi) {
      var dot = bar.querySelector('[data-sdot="' + pi + '"]'); if (!dot) return;
      var list = P.secValves || (P.valves || []).map(function (a) { return a[0]; });
      var mv = false, op = false;
      list.forEach(function (id) {
        var q = V[id]; if (q == null) return;
        if (typeof q === "object") { if (q.go != null) mv = true; if ((q.pos || 0) > 0.05) op = true; }
        else if (q) op = true;
      });
      var cls = "sdot" + (mv ? " mv" : op ? " op" : "");
      if (dot.className !== cls) dot.className = cls;
    });
    if (sec < 0 || !M || !view.classList.contains("act")) return;
    M.set(o);
    var P = DEF.pages[sec];
    P.dials.forEach(function (d) {
      var v = (o.dial && o.dial[d[0]]) || 0; PPDial.set(d.dom, v);
      var el = cons.querySelector('[data-ppv="' + d[0] + '"]'), t = d[5] ? v.toFixed(d[5]) : String(Math.round(v));
      if (el && el.textContent !== t) el.textContent = t;
    });
    (P.valves || []).forEach(function (vr) {
      var q = V[vr[0]];
      var dot = cons.querySelector('[data-ppvd="' + vr[0] + '"]');
      if (dot) { var c = "vdot " + vClass(q); if (dot.className !== c) dot.className = c; }
      var el = cons.querySelector('[data-ppvp="' + vr[0] + '"]');
      if (el) { var t = String(vPct(q)); if (el.textContent !== t) el.textContent = t; }
    });
    var ind = o.ind || {};
    (P.lamps || []).forEach(function (lr) {
      var el = cons.querySelector('[data-ppi="' + lr[0] + '"]'); if (!el) return;
      var q = ind[lr[0]], on = q && typeof q === "object" ? !!q.on : !!q, bl = !!(q && typeof q === "object" && q.blink);
      if (el.classList.contains("on") !== on) el.classList.toggle("on", on);
      if (el.classList.contains("blink") !== bl) el.classList.toggle("blink", bl);
    });
    var rcv = cons.querySelector(".pp-rec-cv");
    if (rcv && recs[sec]) recs[sec].draw(rcv);
  }
  setInterval(function () {
    var sim = getSim(); if (!sim) return;
    // 系統盤タブ表示中は 200ms で更新、他タブ表示中も 1s 間隔で記録計サンプルだけ蓄積
    if (tab.style.display !== "none" && tab.offsetParent !== null) tick();
    else {
      var st = sim.getState ? sim.getState() : null;
      if (st && (st.t || 0) !== (tick._bgT == null ? -1 : tick._bgT)) {
        tick._bgT = st.t || 0;
        N.step(st.t || 0);
        var o = DEF.values(st, sim, N.n);
        var rv = Object.assign({}, o.dial || {}, o.rec || {});
        for (var ri = 0; ri < recs.length; ri++) if (recs[ri]) recs[ri].push(st.t || 0, rv);
      }
    }
  }, 200);
  window.PPPipe = {
    v: function (sim, id) { return { pos: sim.pvPos(id), go: sim.pvGo(id) }; },
    lamp: function (on, moving) { return { on: !!on, blink: !!moving }; },
    fit: fit, tick: tick,
    tap: tapId
  };
  sync();
})();
