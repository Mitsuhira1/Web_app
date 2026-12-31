/* 配管操作・記録計で足した札の英語・ロシア語(全号機共通。2026-12-24)。4〜7号機は i18n-page.js が読む表へ、ほかはページの表へ入れる */
(function () {
  "use strict";
  var T = {
    "核計装・Na系": ["NIS / SODIUM", "НФК / Na"], "タービン・Na系・安全系": ["TURBINE / Na / SAFETY", "ТУРБ. / Na / БЕЗОП."], "核計装・停止系・1次系": ["NIS / SDS / PRIMARY", "НФК / SDS / 1 КОНТ."], "核計装・保護・1次系": ["NIS / PROT / PRIMARY", "НФК / ЗАЩ. / 1 КОНТ."],
    "外部電源 喪失": ["OFFSITE PWR LOST", "ПОТЕРЯ ВНЕШ. ПИТ."], "ディーゼル 故障": ["DIESEL FAIL", "ОТКАЗ ДГ"], "排気HEPA 差圧高": ["EXH HEPA DP HI", "ΔP HEPA ВЫС."], "排気 放射線高": ["EXH RAD HI", "РАД. ВЫТЯЖ. В"], "非常用ディーゼル": ["EMERGENCY DIESELS", "АВАРИЙНЫЕ ДГ"], "排気 HEPA": ["EXHAUST HEPA", "HEPA ВЫТЯЖКИ"], "遮断器": ["BREAKER", "ВЫКЛ."], "速度設定": ["SPEED SET", "УСТ. ОБОР."], "負荷": ["LOAD", "НАГР."], "運転": ["RUN", "РАБ."], "受電": ["ON BUS", "НА ШИНЕ"], "差圧": ["DP", "ΔP"], "放射線": ["RADIATION", "РАД."], "排気ダンパ": ["EXH DAMPER", "ШИБЕР"], "バイパス弁": ["BYPASS V", "БАЙПАС"], "フィルタ": ["FILTER", "ФИЛЬТР"], "取替": ["CHG", "ЗАМ."],
    "外部電源喪失": ["OFFSITE POWER LOST", "ПОТЕРЯ ВНЕШН. ПИТАНИЯ"], "外部電源 復旧": ["OFFSITE POWER RESTORED", "ВНЕШН. ПИТАНИЕ ВОССТ."], "安全系 順次起動 完了": ["SAFETY LOAD SEQUENCE DONE", "СТУПЕНЧАТЫЙ ПУСК ЗАВЕРШЁН"],
    "排気 HEPA フィルタ 取替 開始": ["EXH HEPA FILTER CHANGE STARTED", "ЗАМЕНА ФИЛЬТРА HEPA НАЧАТА"], "排気 HEPA フィルタ 取替 完了": ["EXH HEPA FILTER CHANGED", "ФИЛЬТР HEPA ЗАМЕНЁН"], "排気 HEPA バイパス弁 自動 開 (差圧 高)": ["EXH HEPA BYPASS AUTO OPEN (DP HI)", "БАЙПАС HEPA АВТО ОТКР. (ΔP ВЫС.)"], "排気 HEPA フィルタ 目詰まり": ["EXH HEPA FILTER CLOGGED", "ФИЛЬТР HEPA ЗАБИТ"],
    "復水器 水位設定": ["HOTWELL LEVEL SET", "УР. КОНД. УСТ."], "脱気器 水位設定": ["DEAER LEVEL SET", "УР. ДЕАЭР. УСТ."], "脱気器 圧力設定": ["DEAER PRESS SET", "ДАВЛ. ДЕАЭР. УСТ."], "設定器・条件": ["SETTERS / CONDITIONS", "УСТАВКИ / УСЛОВИЯ"],
    "MSIV 開": ["MSIV OPEN", "БЗОК ОТКР."],
    "流量": ["FLOW", "РАСХОД"], "第1〜9群 引抜": ["GR 1-9 OUT", "ГР. 1-9 ВЫВОД"], "第10群 引抜": ["GR 10 OUT", "ГР. 10 ВЫВОД"], "第11・12群 引抜": ["GR 11/12 OUT", "ГР. 11/12 ВЫВОД"],
    "1次系・タービン発電機": ["PRIMARY / TURBINE GEN", "1 КОНТ. / ТУРБОГЕН."], "1次系・タービン": ["PRIMARY / TURBINE", "1 КОНТ. / ТУРБИНА"], "1次・2次系・安全系": ["PRI / SEC / SAFETY", "1/2 КОНТ. / БЕЗОП."], "運炭・燃焼・排煙処理": ["COAL / COMBUSTION / AQCS", "ТОПЛИВО / ГОРЕНИЕ / ГАЗООЧ."], "ボイラ・給水・タービン": ["BOILER / FEED / TURBINE", "КОТЁЛ / ПВ / ТУРБИНА"], "核計装・炉心": ["NIS / CORE", "НФК / А.З."], "核計装・炉心・給水": ["NIS / CORE / FEED", "НФК / А.З. / ПВ"], "タービン・復水・安全系": ["TURBINE / COND / SAFETY", "ТУРБ. / КОНД. / БЕЗОП."], "HRSG・ST・電源": ["HRSG / ST / POWER", "КУ / ПТ / ПИТАНИЕ"], "水路・ポンプ水車": ["WATERWAY / PUMP-TURBINE", "ВОДОВОД / НАСОС-ТУРБ."], "固定子電流": ["STATOR CURR", "ТОК СТАТОРА"], "無効電力": ["REACTIVE PWR", "РЕАКТ. МОЩН."], "力率": ["PWR FACTOR", "COS φ"], "運転台数": ["RUNNING", "В РАБОТЕ"], "動作": ["TRIP", "СРАБ."], "反射体側 挿入": ["REFL ROD INS", "СТ. ОТРАЖ. ВВОД"], "RSS 注入": ["RSS INJ", "ВВОД RSS"], "Xe 相対値": ["Xe REL", "Xe ОТН."], "HSR 挿入": ["HSR INS", "ПАЗ ВВОД"], "LZC 水位": ["LZC LVL", "УР. LZC"], "調整棒 挿入": ["ADJ ROD INS", "РЕГ. СТ. ВВОД"], "MCA 挿入": ["MCA INS", "MCA ВВОД"], "SDS1 挿入": ["SDS1 INS", "SDS1 ВВОД"], "SDS2 挿入": ["SDS2 INS", "SDS2 ВВОД"], "SG水位": ["SG LVL", "УР. ПГ"], "サプレッションプールから": ["FROM S/P", "ИЗ ББ"], "案内羽根 開度": ["GUIDE VANE", "НАПР. АППАРАТ"], "放水路": ["TAILRACE", "ОТВОД. КАНАЛ"],
    "復水器へ": ["TO COND", "В КОНД."], "大気": ["ATM", "АТМ."], "大気へ": ["TO ATM", "В АТМ."], "タンクへ": ["TO TANK", "В БАК"], "タンクから": ["FROM TANK", "ИЗ БАКА"], "逃しタンクへ": ["TO RELIEF TANK", "В ББ"], "低温配管から": ["FROM COLD LEG", "ОТ ХОЛ. НИТКИ"], "熱交換器へ": ["TO HX", "К ТО"], "HPI": ["HPI", "ВД"], "精製系へ": ["TO PURIF", "К ОЧИСТКЕ"], "減速材へ": ["TO MODERATOR", "В ЗАМЕДЛ."], "CCW 冷却器から": ["FROM CCW HX", "ОТ ТО CCW"], "補機へ": ["TO AUX", "К ПОТРЕБ."], "取水": ["INTAKE", "ЗАБОР"], "放水": ["DISCHARGE", "СБРОС"], "復水・給水 記録計": ["COND / FEED REC", "САМОПИСЕЦ К/ПВ"], "油タンク": ["OIL TANK", "БАК"], "軸受": ["BEARINGS", "ПОДШИПН."], "微粉炭機": ["MILLS", "МЕЛЬНИЦЫ"],
    "台": ["", ""], "過トルク": ["OVERTORQUE", "ПЕРЕГР."], "現場員": ["FIELD CREW", "ПЕРСОНАЛ"], "出動": ["SEND", "ПОСЛ."], "空気圧縮機": ["AIR COMPRESSORS", "КОМПРЕССОРЫ"], "選択": ["SEL", "ВЫБ."], "運転条件": ["CONDITIONS", "УСЛОВИЯ"], "調節弁・条件": ["CTRL VLV / COND", "РЕГ. КЛ. / УСЛ."], "調節弁": ["CTRL VALVES", "РЕГ. КЛАП."],
    "2次 Na": ["SEC Na", "Na 2 КОНТ."], "復水器から": ["FROM COND", "ОТ КОНД."], "MSR へ": ["TO MSR", "К СПП"], "SG へ": ["TO SG", "К ПГ"], "SG から": ["FROM SG", "ОТ ПГ"], "HTP から": ["FROM HTP", "ОТ ГЦН"],
    "SG へ": ["TO SG", "К ПГ"], "SG から": ["FROM SG", "ОТ ПГ"], "MCP から": ["FROM MCP", "ОТ ГЦН"], "炉心へ": ["TO CORE", "К А.З."], "炉心から": ["FROM CORE", "ОТ А.З."], "GT へ": ["TO GT", "К ГТ"],
    "再生器から": ["FROM RECUP", "ОТ РЕКУП."], "1次系へ": ["TO PRIMARY", "К 1 КОНТ."], "1次系から": ["FROM PRIMARY", "ОТ 1 КОНТ."], "炉容器冷却パネル": ["VCS PANEL", "ПАНЕЛЬ VCS"]
  };
  window.PPPipeLang = function () {
    // 非常用ディーゼル・排気 HEPA の事象記録 (js/plants/edg47.js・hepa47.js)
    if (window.PPS_PAGE_LANG && PPS_PAGE_LANG.re && !PPS_PAGE_LANG._dg) { PPS_PAGE_LANG._dg = 1; PPS_PAGE_LANG.re.push(
      [/^非常用ディーゼル DG-(\d) (自動起動|起動失敗|起動|停止)$/, function (m, n, k) { return 'DIESEL DG-' + n + ' ' + { '自動起動': 'AUTO START', '起動失敗': 'FAILED TO START', '起動': 'START', '停止': 'STOP' }[k]; }, function (m, n, k) { return 'ДГ-' + n + ' ' + { '自動起動': 'АВТОПУСК', '起動失敗': 'ОТКАЗ ПУСКА', '起動': 'ПУСК', '停止': 'СТОП' }[k]; }],
      [/^非常用母線 受電 \(ディーゼル (\d) 台\)$/, function (m, n) { return 'SAFETY BUS ON DIESELS (' + n + ')'; }, function (m, n) { return 'СЕКЦИИ НАДЁЖН. ПИТ. ОТ ДГ (' + n + ')'; }]); }
    if (window.PPS_PAGE_LANG) Object.keys(T).forEach(function (k) { if (!PPS_PAGE_LANG.t[k]) PPS_PAGE_LANG.t[k] = T[k]; });
    else if (typeof I18N !== "undefined") Object.keys(T).forEach(function (k) {
      if (I18N[k] == null) I18N[k] = T[k][0];
      if (typeof I18N_RU !== "undefined" && I18N_RU[k] == null) I18N_RU[k] = T[k][1];
      if (T[k][0] && typeof I18N_REV !== "undefined" && I18N_REV[T[k][0]] == null) I18N_REV[T[k][0]] = k;
    });
  };
  PPPipeLang();
})();
/* 2〜10号機の「系統盤」(系統図 + 硬派配管操作)。
 * 上 = 配管図 1264×400 / 下 = 丸計器 4 連・トレンド表示・右の盤(調節弁の操作器・条件の灯・過トルク 復帰・現場員) + 区画ボタン列。
 * - 隔離弁は図の弁を押すと開閉する。途中の開度で使う弁(調節弁・暖管バイパス)だけ操作器がある。阻止の理由は事象記録に残る。
 * - 4〜7号機は DEF.getSim 経由で sim を取得し、2・3・8〜10号機と完全同一フレームワークで動作する。 */
(function () {
  "use strict";
  var DEF = window.PPPipeDef;
  if (!DEF || !window.PPMimic) return;
  var defaultGetSim = new Function("return typeof sim==='undefined'?null:sim");
  function getSim() {
    if (typeof DEF.getSim === "function") return DEF.getSim();
    return defaultGetSim();
  }
  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }
  var dwrap = $("diaWrap") || $("diagWrap") || $("diagbox"), tab = dwrap && dwrap.parentElement, tbtn = $("tabDiaBtn") || $("tabDiag") || $("tabDia");
  if (!tab || !dwrap) return;
  dwrap.classList.add("pp-dwrap");
  if (tbtn) tbtn.textContent = "系統盤";
  tab.classList.add("has-sysbar");
  var C = PPMimic.C, W = DEF.W || 1264, H = DEF.H || 400;
  var mode = "mon", sec = 0, selV = null, M = null, seq = 0, N = PPMimic.Noise(), recs = [], lastV = {}, armed = false;

  // 計装空気の区画 (js/ia-page.js)。空気作動弁のある号機だけ (10 号機は自分の圧縮空気設備を持つ)
  function aovs() {
    var sim = getSim(), sp = sim && sim.PV_SPEC, out = [];
    if (!sp || !sim.PV_HAS_IA) return out;
    Object.keys(sp).forEach(function (id) {
      if (sp[id].pwr !== "IA") return;
      var nm = "";
      DEF.pages.forEach(function (P) { (P.valves || []).forEach(function (v) { if (v[0] === id) nm = v[1]; }); });
      out.push([id, nm || (window.PPValves && PPValves.AOV_NM && PPValves.AOV_NM[id]) || String(sp[id].label || id).replace(/^(MSIV-\d) ([内外])側$/, "$1 $2"), sp[id].fail ? 1 : 0]);
    });
    var grp = [];   // 同じ種類の弁を並べる (MSIV-1〜4 → FIV-1〜4 → …)
    out.forEach(function (v) { v[3] = v[0].replace(/\d+$/, ""); if (grp.indexOf(v[3]) < 0) grp.push(v[3]); });
    out.sort(function (a, b) { return grp.indexOf(a[3]) - grp.indexOf(b[3]); });
    return out;
  }
  if (window.PPIaPage && !/\/hydro\//.test(location.pathname)) DEF.pages.push(PPIaPage.page(aovs));
  function values(st, sim) {
    var o = DEF.values(st, sim, N.n);
    if (window.PPIaPage && sim._ia) PPIaPage.fill(o, sim._ia, aovs(), N.n, function (id) { return { pos: sim.pvPos(id), go: sim.pvGo(id) }; });
    return o;
  }

  DEF.pages.forEach(function (P, i) {
    recs[i] = P.rec && P.rec.series && PPMimic.Recorder ? PPMimic.Recorder(P.rec.series) : null;
  });

  var bar = document.createElement("div");
  bar.id = "sysBar";
  bar.innerHTML = '<button data-sysmode="mon" class="sel" aria-pressed="true">全体監視</button><button data-sysmode="op" aria-pressed="false">配管操作</button>'
    + '<label class="sysSecL"><span>区画</span><select id="sysSec">'
    + DEF.pages.map(function (P, i) { return '<option value="' + i + '">' + esc(P.name) + "</option>"; }).join("") + "</select></label>"
    + '<div class="sec-tabs">' + DEF.pages.map(function (P, i) {
      return '<button type="button" class="sec-btn" data-sec="' + i + '"><span>' + esc(P.short || P.name) + "</span></button>";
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
  function reapplyLang() {
    if (typeof applyLang === "function" && typeof LANG !== "undefined") try { applyLang(LANG); } catch (e) {}
    if (window.PPSPageLang && typeof PPSPageLang.apply === "function") try { PPSPageLang.apply(); } catch (e) {}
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
    if (!showPipe) ["BwrSysDiag", "SteamSysDiag", "GtccSysDiag", "HydroSysDiag", "NPSysDiag"].forEach(function (n) { if (window[n] && window[n].fit) try { window[n].fit(); } catch (e) {} });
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

  // 主蒸気管の暖管バイパス弁は、途中の開度で止めて少しずつ暖めるので、調節弁の操作器を付ける
  function warmOf(P) { var w = (P.valves || []).filter(function (v) { return v[1] === "暖管バイパス"; })[0]; return w ? w[0] : null; }
  function maOf(P) {
    var w = window.PPSMA && warmOf(P); if (!w) return P.ma || [];
    PPSMA.add({ id: "warm-" + w, name: "暖管バイパス", tag: "MOV", grp: P.grp || "T", get: function (s) { return s.pvPos(w); }, jog: function (d) { execCmd(d > 0 ? "open" : d < 0 ? "close" : "stop", w); } });
    return (P.ma || []).concat("warm-" + w);
  }
  function hasMov() { var s = getSim(); return !!(s && s.tqReset && s.crewCmd); }
  // 右の盤: 途中の開度で使う調節弁の操作器と、条件の灯だけ。隔離弁(全開か全閉で使う)は図の弁を押して開閉する。操作器も一覧も置かない
  // (2026-12-24 ユーザーの指示「途中で制御する必要あんの？その弁」)
  function buildRight(P) {
    if (P.right) return '<div class="panel"><div class="pttl"><span class="mp">' + esc(P.rightTitle) + '</span> <span class="tagplate">' + esc(P.rightPlate) + "</span></div>" + P.right(DEF.digCls || "dwin num", function (u) { return "<small>" + u + "</small>"; }) + "</div>";
    var ma = maOf(P), lps = P.lamps || [];
    var rTitle = P.maTitle ? P.maTitle : ma.length ? (lps.length ? "調節弁・条件" : "調節弁") : "運転条件";
    var rPlate = P.rightPlate || P.plate.replace(/1$/, "5");
    var lHtml = lps.length ? '<div class="pp-indrow indp">' + lps.map(function (l) {
      return '<span class="ind sq' + (/[^ -~]{4}/.test(l[1]) ? " lw" : "") + '" data-lens="' + (l[2] || "gn") + '" data-ppi="' + l[0] + '">' + esc(l[1]) + "</span>";
    }).join("") + "</div>" : "";
    var mHtml = ma.length ? '<div class="ma-bank" style="flex:none">' + ma.map(function (k) { return '<div class="ma" data-ma="' + k + '"></div>'; }).join("") + "</div>" : "";
    return '<div class="panel"><div class="pttl"><span class="mp">' + esc(rTitle) + '</span> <span class="tagplate">' + esc(rPlate) + '</span></div><div class="pp-rbody">' + mHtml + '<div class="pp-lside">' + lHtml + (hasMov() ? PPMimic.vsv.html() : "") + "</div></div></div>";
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
      g.setAttribute("aria-label", g.dataset.vt); g.setAttribute("data-vcmd", "tgl"); g.setAttribute("data-vid", g.dataset.vt);   // マルチプレイ: ゲストの操作は op に直して送る(mp-plant.js)
    });
    selV = null; armed = false;
    view.setAttribute("data-mp-grp", P.grp || "T");
    var ids = [], dCls = DEF.digCls || "dwin num";
    var nMa = maOf(P).length;
    cons.className = "pp-console" + (nMa ? " ma-n" + nMa : "") + ((P.lamps || []).length ? " has-lp" : "");

    var dialPanel = '<div class="panel"><div class="pttl"><span class="mp">' + esc(P.dialTitle || "系統 主要計器") + '</span> <span class="tagplate">' + esc(P.plate) + '</span></div><div class="pp-dials">'
      + P.dials.map(function (d) {
        var id = "ppD" + (++seq); ids.push([id, d[2]]); d.dom = id;
        return '<div class="pp-dl"><span class="lab">' + esc(d[1]) + '</span><svg id="' + id + '"></svg><span class="' + dCls + ' pp-dw" data-nolang data-cells="' + d[4] + '"><span data-ppv="' + d[0] + '">' + (0).toFixed(d[5] || 0) + '</span><small>' + esc(d[3]) + "</small></span></div>";
      }).join("") + "</div></div>";

    var recPanel = "";
    if (P.rec && P.rec.series && nMa < (P.recN || 5)) {
      recPanel = '<div class="panel"><div class="pttl"><span class="mp">' + esc(P.rec.title || "系統 記録計") + '</span> <span class="tagplate">' + esc(P.rec.plate || P.plate.replace(/1$/, "9")) + '</span></div>'
        + '<div class="pp-rleg">' + P.rec.series.map(function (s, si) { return '<span><i style="background:' + s[4] + '">' + (si + 1) + "</i>" + esc(s[1]) + "</span>"; }).join("") + '</div>'
        + '<div class="pp-rbox"><canvas class="pp-rec-cv"></canvas></div></div>';
    }

    cons.innerHTML = dialPanel + recPanel + buildRight(P);
    ids.forEach(function (a) { PPDial.fill(a[0], a[1]); });
    if (window.PPSMA) PPSMA.scan(cons);
    reapplyLang();
    fit();
    tick();
    snapView();
  }

  function fit() {
    if (!view.classList.contains("act") || sec < 0) return;
    var P = DEF.pages[sec], pw = P.W || W, ph = P.H || H;
    var rw = wrap.clientWidth, rh = wrap.clientHeight; if (!rw || !rh) return;
    var k = PPMimic.fitK(rw, rh, pw, ph);
    inner.style.width = pw + "px"; inner.style.height = ph + "px";
    inner.style.left = Math.max(0, (rw - pw * k) / 2).toFixed(1) + "px";
    inner.style.top = ((rh - ph * k) / 2).toFixed(1) + "px";
    inner.style.transform = "scale(" + k.toFixed(4) + ")";
    var rcv = cons.querySelector(".pp-rec-cv");
    if (rcv && recs[sec]) recs[sec].draw(rcv);
  }
  addEventListener("resize", fit);

  function selectValve(id) {
    if (!id) return false;
    var el = inner.querySelector('.vt[data-vt="' + id + '"]');
    if (!el || el.hasAttribute("data-ctl")) return false;
    selV = id;
    return true;
  }
  // 図の弁を押した時: 閉まっている(閉まりつつある)弁は開き、開いている(開きつつある)弁は閉まる
  function opFor(id) {
    if (armed) { setTimeout(function () { armed = false; tick(); }, 0); return "crew"; }
    var sim = getSim(), info = sim && ((DEF.valveInfo && DEF.valveInfo(id, sim.getState ? sim.getState() : null, sim)) || (sim.pvInfo && sim.pvInfo(id))), q = info || lastV[id];
    var go = q && typeof q === "object" ? q.go : null, pos = q && typeof q === "object" ? q.pos || 0 : (q ? 1 : 0);
    return (go != null ? go : (pos > 0.5 ? 1 : 0)) ? "close" : "open";
  }
  function pressValve(id) { if (selectValve(id)) execCmd(opFor(id)); }
  function resetAll(sim) {
    var err = null;
    if (sim.tqReset && sim.pv) Object.keys(sim.pv).forEach(function (id) { if (sim.pv[id].ot) err = sim.tqReset(id) || err; });
    return err;
  }

  function execCmd(op, vid) {
    var sim = getSim(), target = vid || selV;
    if (!sim || !target) return;
    if (!vid && window.RbmkSound && RbmkSound.beep) RbmkSound.beep();
    var err = null, iac = /^iac([AB])$/.exec(target);
    if (iac) {
      if (op !== "stop" && sim.iaCmd) sim.iaCmd(iac[1] === "B" ? 1 : 0, op === "open");
    } else if (op === "crew") {
      err = sim.crewCmd ? sim.crewCmd(target) : null;
    } else if (op === "reset") {
      err = target === "ALL" ? resetAll(sim) : sim.tqReset ? sim.tqReset(target) : null;
    } else if (DEF.cmd) {
      err = DEF.cmd(target, op, sim);
    } else if (sim.pv && sim.pv[target]) {
      if (op === "open") err = sim.valveCmd(target, true);
      else if (op === "close") err = sim.valveCmd(target, false);
      else if (op === "stop" && sim.valveStop) err = sim.valveStop(target);
    } else if (DEF.tap && op !== "stop") {
      DEF.tap(target, sim, op);
    }
    {
      if (typeof err === "string" && err && window.RbmkSound && RbmkSound.caution) RbmkSound.caution();   // 阻止の理由は 記録・保守 の事象記録に残る
    }
    tick();
  }

  function groupOfValve(id) {
    for (var i = 0; i < DEF.pages.length; i++) {
      var P = DEF.pages[i];
      if ((P.secValves && P.secValves.indexOf(id) >= 0) || (P.valves && P.valves.some(function (v) { return v[0] === id; }))) {
        return P.grp || "T";
      }
    }
    return (DEF.pages[sec] && DEF.pages[sec].grp) || "T";
  }

  inner.addEventListener("click", function (e) {
    var t = e.target.closest(".vt");
    if (t && !t.hasAttribute("data-ctl")) pressValve(t.dataset.vt);
  });
  inner.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    var t = e.target.closest && e.target.closest(".vt"); if (!t || t.hasAttribute("data-ctl")) return;
    e.preventDefault(); pressValve(t.dataset.vt);
  });
  cons.addEventListener("click", function (e) {
    var b = e.target.closest("[data-vcmd]");
    if (b) { execCmd(b.dataset.vcmd, b.dataset.vid); return; }
    if (e.target.closest(".pp-arm")) { armed = !armed; tick(); }
  });
  document.addEventListener("click", function (e) {
    if (e.target && e.target.closest && e.target.closest(".langbtn,[data-lang]")) setTimeout(tick, 0);
  });

  function tick() {
    var sim = getSim(); if (!sim) return;
    var st = sim.getState ? sim.getState() : null; if (!st) return;
    N.step(st.t || 0);
    var o = values(st, sim);
    var rvals = Object.assign({}, o.dial || {}, o.rec || {});
    for (var ri = 0; ri < recs.length; ri++) if (recs[ri]) recs[ri].push(st.t || 0, rvals);
    var V = o.v || {};
    lastV = V;
    if (sec < 0 || !M || !view.classList.contains("act")) return;
    M.set(o);
    var P = DEF.pages[sec];
    P.dials.forEach(function (d) {
      var v = (o.dial && o.dial[d[0]]) || 0; PPDial.set(d.dom, v);
      var el = cons.querySelector('[data-ppv="' + d[0] + '"]'), t = d[5] ? v.toFixed(d[5]) : String(Math.round(v));
      if (el && el.textContent !== t) el.textContent = t;
    });
    if (P.ia) PPIaPage.buttons(cons, sim._ia);
    var ot = false, pk; for (pk in sim.pv || {}) if (sim.pv[pk].ot) ot = true;
    PPMimic.vsv.lit(cons, ot, sim._crew && sim._crew.v ? sim._crew : null, armed);
    var ind = o.ind || {};
    (P.ia ? [["iaLow"], ["iaLost"], ["iaStby"]] : P.lamps || []).forEach(function (lr) {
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
    if (tab.style.display !== "none" && tab.offsetParent !== null) tick();
    else {
      var st = sim.getState ? sim.getState() : null;
      if (st && (st.t || 0) !== (tick._bgT == null ? -1 : tick._bgT)) {
        tick._bgT = st.t || 0;
        N.step(st.t || 0);
        var o = values(st, sim);
        var rv = Object.assign({}, o.dial || {}, o.rec || {});
        for (var ri = 0; ri < recs.length; ri++) if (recs[ri]) recs[ri].push(st.t || 0, rv);
      }
    }
  }, 200);
  window.PPPipe = {
    v: function (sim, id) { return { pos: sim.pvPos(id), go: sim.pvGo(id) }; },
    fit: fit, tick: tick, show: show, select: selectValve, cmd: execCmd,
    sel: function () { return selV; },
    exec: function (id, op) { execCmd(op, id); }, opFor: opFor,
    groupOfValve: groupOfValve,
    mode: function (m, s) { if (s != null) sec = s; mode = m || mode; if (mode === "op") show(sec); sync(); }
  };
})();
