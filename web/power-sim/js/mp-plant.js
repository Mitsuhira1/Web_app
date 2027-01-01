/* =====================================================================
 * 2〜10号機のマルチプレイのつなぎ口 (mp-plant.js)
 * js/multiplayer.js(1号機で作った部屋・ロビー・チャット・カーソル共有)が使う window.PPSHooks を、
 * 2〜10号機の画面に作る。号機の画面の中身(計算・盤の作り)はそのまま使う。
 *
 * しくみ(ホストが計算を回し、ほかの人はその様子を受け取る):
 * - ホスト: 号機の計算(Simulator)の中身を JSON の文字列にして送る(SNAP_MS ごと)。画面の変数(警報の確認・カバーの開閉など)と、
 *   盤のボタンの点灯(on/sel)も一緒に送る。
 * - ゲスト: 計算を進めない(step は今の状態を返すだけ)。受け取った中身を自分の計算に入れ、画面はいつもどおり描く。
 *   盤のボタンを押すと、その押した・離した・クリックをホストへ送り、ホストの画面で同じボタンに同じ操作を起こす。
 * - 誰がどのボタンを押せるかは、盤の欄の見出し(「制御棒」「給水」など)で決める(号機ごとの表 CFG)。
 * 受け取ったデータは文字列のまま実行しない(eval しない)。計算に入れるのは、自分の計算に元からある名前で、型が同じ値だけ。
 * - 補機のタブの中身(各号機の *-bop.js)も同じく送る。ゲストの間は、こちらの計算も進めない。
 * このファイルは号機の計算(engine-*.js)の直後に読む(scenwin.js・sound.js より先に step を包むため)。
 * ===================================================================== */
(function () {
  "use strict";
  var m = /\/(pwr|bwr|steam|gtcc|hydro|bn800|candu6|vver1200|gthtr300)\//.exec(location.pathname);
  if (!m) return;
  var PLANT = m[1];

  /* ---------- 号機ごとの表 ----------
   * ns: 計算の入れ物 / ic: 初期条件の変数 / init: 初期条件を読み直す関数
   * vars: 一緒に送る画面の変数(名前・取り出し方・入れ方は、ここに書いた決まった物だけ)
   * local: 各自の画面だけで効くボタン(盤の照明・ランプ試験・記録計の送り・消去)
   * R/T/A: 見出しで分ける。R=1 人目の操作員(原子炉・ボイラ・GT・水車) T=2 人目(タービン・HRSG・系統) A=警報(見学以外の全員)
   * views: 補機のタブの既定(見出しが R/T/A に合わない欄は、タブの役割にする)。インターロックと異常試験・巻き戻しは当直長だけ
   * ids: ボタンごとの例外。X=トリップ(操作員なら誰でも) C=当直長だけ */
  var CFG = {
    pwr: { ns: "PowerPlantSimPWR", ic: "currentIc", init: "resetSim",
      vars: ["timeScale", "rcpOn", "feedAuto", "coverOpen", "buzzerSilenced"],
      local: ["almTest", "lampBtn"],
      R: /一次冷却材|制御棒|化学体積|加圧器|安全系/, T: /給水|タービン/, A: /警報|操作キー/,
      ids: { tripBtn: "X", tripCover: "X", tripReset: "R" },
      views: { nis: "R", core: "R", safe: "R", feed: "T", turb: "T" },
      roles: { reactor: ["原子炉操作員", "原子炉"], turbine: ["タービン操作員", "タービン"] } },
    bwr: { ns: "PowerPlantSimBWR", ic: "currentIc", init: "initSim",
      vars: ["rate", "coverOpen", "buzzerSilenced", "rcStarting", "rcWasOn", "savedRecircCmd", "manualFeedValve"],
      local: ["lampTestBtn"],
      R: /再循環|制御棒|非常系/, T: /給水|タービン/, A: /警報/,
      ids: { scramBtnA: "X", scramBtnB: "X", scramCover: "X", scramResetBtn: "R" },
      views: { nis: "R", core: "R", safe: "R", feed: "T", turb: "T" },
      roles: { reactor: ["原子炉操作員", "原子炉"], turbine: ["タービン操作員", "タービン"] } },
    steam: { ns: "PowerPlantSimSteam", ic: "currentIcId", init: "initSim",
      vars: ["timeScale", "mftLatched", "buzzerSilenced"],
      local: ["bLamp"],
      R: /起動|燃焼/, T: /給水|タービン/, A: /警報/,
      ids: { bAck: "A", bBuzz: "A", tripbtn: "X", bReset: "R" },
      views: { coal: "R", boil: "R", aqcs: "R", feed: "T", turb: "T" },
      roles: { reactor: ["ボイラ操作員", "ボイラ"], turbine: ["タービン操作員", "タービン"] } },
    gtcc: { ns: "PowerPlantSimGTCC", ic: "currentIc", init: "initSim",
      vars: ["rate", "buzzerSilenced", "autoStartPending"],
      local: ["btnAlmTest", "btnLight"],
      R: /吸気|GT操作/, T: /HRSG|ST・発電機/, A: /警報/, X: /GTトリップ/,
      ids: { tripBtn: "X", btnReset: "R", btnBuzzer: "A" },
      views: { air: "R", comb: "R", safe: "R", hrsg: "T", turb: "T" },
      roles: { reactor: ["GT操作員", "GT"], turbine: ["ST・HRSG操作員", "ST"] } },
    hydro: { ns: "PowerPlantSimHydro", ic: "currentIcId", init: "initSim",
      vars: ["ui.speed", "ui.gvRatePct", "ui.buzzerSilenced"],
      local: ["almTest", "lampBtn"],
      R: /ポンプ水車|GV速度|GV 開閉時間/, T: /負荷配分|指令/, A: /警報/,
      ids: { rejBtn: "X" },
      views: { waterway: "R", units: "R", grid: "T" },
      roles: { reactor: ["水車操作員", "水車"], turbine: ["系統操作員", "系統"] } },
    // 7号機は画面の変数が関数の中にあるので、gthtr300-ui.js の window.gthtrMp から出し入れする
    gthtr300: { ns: "PowerPlantSimGTHTR", sim: "gthtrMp.sim()", ic: "gthtrMp.ic()", init: "gthtrMp.init",
      vars: ["rate", "azOpen"].map(function (k) { return { n: k, get: "return gthtrMp.get('" + k + "')", set: "gthtrMp.set('" + k + "',v)" }; }),
      local: ["almTest"], late: ["setback", "stepOut", "rssLift"],
      R: /起動 保持点|炉心|制御棒|RSS|炉出口温度|スクラム|停止時冷却|炉容器冷却|崩壊熱|前置冷却器/, T: /インベントリ|バイパス|ヘリウム 1 次系|ガスタービン|起動・負荷|発電機|圧縮機/, A: /警報/,
      ids: { azBtn: "X", azCover: "X", rssBtn: "X" },
      views: {},
      roles: { reactor: ["原子炉操作員", "原子炉"], turbine: ["ガスタービン操作員", "GT"] } }
  };
  // 4〜6号機も同じ形(<号機>-ui.js の window.<号機>Mp)。2 人目は 2 次系とタービン。
  // 最後の列: 運転の途中で初めてできる計算の名前(読み込んだ直後のゲストにはまだ無いので、ここに書いた物だけ足して入れる)
  [["bn800", "BN800", /起動 保持点|制御棒|1 次|崩壊熱除去|カバーガス|EP/, /2 次|MCP-2|SG|給水|タービン|ホットウェル|昇速|発電機|復水|漏えい監視/, ["_rod0", "setback", "apRef", "apRate", "azReason"]],
   ["candu6", "CANDU6", /起動 保持点|RRS|1 次ポンプ|加圧器|停止時冷却|調整棒|MCA|減速材|SDS/, /給水|蒸気|タービン|ホットウェル|昇速|発電機|復水/, ["lzcManual", "purifyOn", "_gssIn", "_gssTo", "_adjBusy", "daP"]],
   ["vver1200", "VVER1200", /起動 保持点|APC|制御棒|冷却材ポンプ|加圧器|余熱除去|ホウ酸|EP|APP|蓄圧注入/, /給水|蒸気|MSIV|TBV|ADV|タービン|ホットウェル|昇速|発電機|復水/, ["_seq", "_armI", "upzDrop", "_gcnT", "sgtrKg", "sgtrSG", "_sgtrAtm", "_sgtrFull", "_hpiHold", "_hpiSig", "_locaOn", "aux", "__mkr"]]].forEach(function (p) {
    var v = p[0] + "Mp";
    CFG[p[0]] = { ns: "PowerPlantSim" + p[1], sim: v + ".sim()", ic: v + ".ic()", init: v + ".init",
      vars: ["rate", "azOpen"].map(function (k) { return { n: k, get: "return " + v + ".get('" + k + "')", set: v + ".set('" + k + "',v)" }; }),
      local: ["almTest"], R: p[2], T: p[3], A: /警報/, ids: { azBtn: "X", azCover: "X" }, views: {}, late: p[4],
      roles: { reactor: ["原子炉操作員", "原子炉"], turbine: ["タービン操作員", "タービン"] } };
  });
  var C = CFG[PLANT];
  var GROUP_ROLES = {
    R: ["chief", "reactor"], T: ["chief", "turbine"], A: ["chief", "reactor", "turbine", "instructor"],
    X: ["chief", "reactor", "turbine"], C: ["chief"]
  };

  /* ---------- 画面の変数を読む・入れる(決まった名前だけ。関数はここで一度だけ作る) ---------- */
  function fn(args, body) { try { return new Function(args, body); } catch (e) { return null; } }   // eslint-disable-line no-new-func
  var getSim = fn("", C.sim ? "return " + C.sim : "return typeof sim==='undefined'?null:sim");
  var getIc = fn("", "return " + C.ic);
  var callInit = fn("ic", C.init + "(ic)");
  var VARS = C.vars.map(function (v) {
    var n = typeof v === "string" ? v : v.n;
    return { n: n, get: fn("", typeof v === "string" ? "return " + n : v.get), set: fn("v", typeof v === "string" ? n + "=v" : v.set) };
  });
  function getBop() { return window["__" + PLANT + "Bop"] || null; }   // 補機のタブの計算(js/<号機>-bop.js)
  function safeCall(f, a) { try { return f ? f(a) : undefined; } catch (e) { return undefined; } }

  /* ---------- 計算を包む: ゲストの間は進めない ---------- */
  var guest = false;
  (function wrap() {
    var A = window[C.ns], K = A && (A.Simulator || A.SteamSim || A.HydroSim), P = K && K.prototype;
    if (!P || P.__ppsMp) return;
    P.__ppsMp = true;
    var step = P.step;
    P.step = function () { return guest ? this.getState() : step.apply(this, arguments); };
  })();
  function wrapBop() {   // 補機の計算は後から読むので、部屋に入る時に包む
    var b = getBop(), P = b && Object.getPrototypeOf(b);
    if (!P || P.__ppsMp || !P.step) return;
    P.__ppsMp = true;
    var step = P.step;
    P.step = function () { return guest ? this.getState() : step.apply(this, arguments); };
  }

  /* ---------- 盤のボタン ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function stage() { return document.getElementById("simStage"); }
  var LOCAL = {}; C.local.forEach(function (id) { LOCAL[id] = 1; });
  var RATE_ATTR = ["data-r", "data-rate", "data-t", "data-spd"];   // 号機ごとに名前が違う
  function isRateBtn(el) { return !!(el.closest("#simbar") && RATE_ATTR.some(function (a) { return el.hasAttribute(a); })); }
  // 押した物から、送る相手のボタンを探す(各自の画面だけの物・盤の外の物は null)
  function control(t) {
    if (!t || !t.closest) return null;
    if (t.closest("#manualBtn,.w7menu,.w7-task")) return null;   // マニュアルは役割に関わらず誰でも開ける(2026-12-26 ユーザーの指示)
    if (t.closest("#mpRoot,.w7,#w7host,.setwin,#sysBar,.cntpan,.vt:not([data-vcmd]),.pp-arm:not([data-vcmd])")) return null;   // 系統盤の表示・弁の選択・計数音は人ごと(送らない)
    var el = t.closest("button,[role=button]");
    if (!el) return null;
    if (el.hasAttribute("data-ic") && !el.closest("#mpRoot")) return el;
    if (isRateBtn(el)) return el;
    var st = stage(); if (!st || !st.contains(el)) return null;
    if (el.id && (LOCAL[el.id] || /^tab/i.test(el.id))) return null;
    if (el.classList.contains("tabbtn") || el.classList.contains("rec-data-btn") || el.hasAttribute("data-lang") || el.hasAttribute("data-plant")) return null;
    if (el.getAttribute("role") === "tab") return null;
    return el;
  }
  function controls() {
    var st = stage(); if (!st) return [];
    return $$("button,[role=button]", st).concat($$(RATE_ATTR.map(function (a) { return "#simbar button[" + a + "]"; }).join(","))).filter(function (el) { return control(el) === el; });
  }
  // 見出し(盤の欄の名前)
  function jaText(el) {   // 英語・ロシア語で表示していても、見出しは日本語の元の字で決める
    if (typeof _orig === "undefined") return el.textContent;
    var s = "", w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); while (w.nextNode()) s += _orig.has(w.currentNode) ? _orig.get(w.currentNode) : w.currentNode.nodeValue; return s;
  }
  var headCache = new WeakMap(), heads = null;
  function headOf(el) {
    if (headCache.has(el)) return headCache.get(el);
    if (!heads) heads = $$("#simStage .phead, #simStage .secthead, #simStage .pttl, #simStage .ptitle");
    var best = null;
    for (var i = 0; i < heads.length; i++) if (heads[i].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) best = heads[i];
    var tEl = best && (best.querySelector(".t") || best.querySelector(".nm") || best.querySelector(".tag") || best);
    var t = tEl ? jaText(tEl).replace(/\s+/g, " ").trim() : "";
    headCache.set(el, t);
    return t;
  }
  function groupOf(el) {
    if (el.hasAttribute("data-ic") || isRateBtn(el)) return "C";
    if (el.id && C.ids[el.id]) return C.ids[el.id];
    var gEl = el.closest("[data-mp-grp]"), g = gEl && gEl.getAttribute("data-mp-grp");   // 調節計など、見出しの下に無い物は印で決める
    if (g && /^[RTAXC]$/.test(g)) return g;
    var h = headOf(el);
    if (C.A.test(h)) return "A";
    if (C.X && C.X.test(h)) return "X";
    if (C.R.test(h)) return "R";
    if (C.T.test(h)) return "T";
    if (/インターロック|異常試験|偶発故障/.test(h)) return "C";
    if (/物理起動/.test(h)) return "R";
    if (/主蒸気・TBV/.test(h)) return "T";
    // 欄をまとめた画面(css/pack.css)では、欄に付けた元の画面の印(v-<元の画面>)で決める。印が無い欄は今の画面
    var pn = el.closest(".panel"), pv = pn && /(?:^|\s)v-([a-z]+)/.exec(pn.className), v = el.closest("[id^=view-]"), vg = pv ? C.views[pv[1]] : v && C.views[v.id.slice(5)];
    if (vg) return vg;
    if (/現場報告|修理|SGTS|アニュラス/.test(h)) return "R";   // 記録・保守のタブ: 修理の依頼と換気の系統
    return "C";
  }
  // ボタンの道すじ: id があれば #id、無ければ id のある親から子の番号をたどる
  function pathOf(el) {
    if (el.id) return "#" + el.id;
    var idx = [], cur = el;
    while (cur && !cur.id && cur.parentElement && idx.length < 16) {   // 回す切替スイッチ・遮断器などは深い所にある
      idx.unshift(Array.prototype.indexOf.call(cur.parentElement.children, cur));
      cur = cur.parentElement;
    }
    if (!cur || !cur.id) return null;
    return "#" + cur.id + ">" + idx.join(">");
  }
  var PATH_RE = /^#([A-Za-z][\w-]{0,40})((?:>\d{1,3}){0,16})$/;
  function resolve(path) {
    var mm = PATH_RE.exec(String(path || "")); if (!mm) return null;
    var el = document.getElementById(mm[1]);
    if (mm[2]) mm[2].slice(1).split(">").forEach(function (n) { el = el && el.children[+n]; });
    return el ? control(el) === el ? el : null : null;
  }
  // 操作の名前(操作の記録用): 欄の見出し・行の名前・ボタンの文字
  function nameOf(el) {
    var btn = (el.textContent || el.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim().slice(0, 16);
    if (el.hasAttribute("data-ic")) return "初期条件 " + btn;
    if (isRateBtn(el)) return "模擬速度 " + btn;
    var row = el.parentElement, rn = "";
    var lab = row && Array.prototype.filter.call(row.children, function (c) {
      return c !== el && !c.matches("button,[role=button],.lamp,.num,.dwin,.win,.ind,.indp,small") && !c.querySelector("button") && c.textContent.trim();
    })[0];
    if (lab) rn = lab.textContent.replace(/\s+/g, " ").trim().slice(0, 14);
    var h = headOf(el).replace(/\s*\d{2}-\d{2}.*$/, "").trim();
    if (h && btn.indexOf(h) === 0) h = "";
    return [h, rn, btn].filter(Boolean).join(" ");
  }

  /* ---------- 盤のボタンの点灯(on/sel)を送る・そろえる ---------- */
  function clsString() {
    return controls().map(function (el) { return (el.classList.contains("on") ? 1 : 0) + (el.classList.contains("sel") ? 2 : 0); }).join("");
  }
  function applyCls(s) {
    if (typeof s !== "string" || !/^[0-3]*$/.test(s)) return;
    var list = controls(); if (list.length !== s.length) return;
    list.forEach(function (el, i) { var v = +s[i]; el.classList.toggle("on", !!(v & 1)); el.classList.toggle("sel", !!(v & 2)); });
  }

  /* ---------- 計算の中身 ---------- */
  var BAD_KEY = { __proto__: 1, constructor: 1, prototype: 1 };
  function simJson(sim) {
    var o = {};
    Object.keys(sim).forEach(function (k) { o[k] = sim[k]; });
    if (o._ppfl) o._ppfl = JSON.parse(JSON.stringify(o._ppfl, function (k, v) { return typeof v === "number" ? +v.toPrecision(4) : v; }));   // 計器の揺らぎは粗くてよい
    if (Array.isArray(o.events)) o.events = o.events.slice(-20);   // 出来事の記録は新しい物だけ(送る量を減らす)
    return JSON.stringify(o, function (k, v) { return typeof v === "number" && !isFinite(v) ? undefined : v; });
  }
  function sameKind(a, b) {
    if (a === null || b === null) return true;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    return typeof a === typeof b;
  }
  function applySim(sim, json) {
    var o; try { o = JSON.parse(json); } catch (e) { return; }
    if (!o || typeof o !== "object") return;
    if (guest) (C.late || []).forEach(function (k) { if (k in sim && !(k in o)) sim[k] = null; });   // ホストが読み込んで消えた途中の項目
    else if (window.PPBopCommon && PPBopCommon.dropLate) PPBopCommon.dropLate(sim, o);
    Object.keys(o).forEach(function (k) {
      if (C.late && C.late.indexOf(k) >= 0 && !(k in sim)) sim[k] = null;
      if (BAD_KEY[k] || !Object.prototype.hasOwnProperty.call(sim, k)) return;
      var v = o[k];
      if (typeof sim[k] === "function" || !sameKind(sim[k], v)) return;
      sim[k] = v;
    });
  }
  /* 補機のタブの中身: serialize() の bop だけを送り、ゲストは自分の今の値に重ねて restore する(計算の本体は上の sim で送る) */
  var HIST_MAX = 30;
  function bopJson() {
    var b = getBop(); if (!b || !b.serialize) return undefined;
    var o = JSON.parse(b.serialize()).bop; if (!o) return undefined;
    if (Array.isArray(o.alarmHist)) o.alarmHist = o.alarmHist.slice(-HIST_MAX);
    // 表示に足りる 5 桁に丸める(毎回少しずつ変わる値が多く、そのままだと差分が大きい)
    return JSON.stringify(o, function (k, v) { return typeof v !== "number" || v === Math.floor(v) ? v : Math.abs(v) >= 1e4 ? Math.round(v) : +v.toPrecision(5); });
  }
  function clean(v) {   // 文字に入ったタグの印を外し、使ってはいけない名前を落とす
    if (typeof v === "string") return v.replace(/[<>]/g, "");
    if (Array.isArray(v)) return v.map(clean);
    if (v && typeof v === "object") { var o = {}; Object.keys(v).forEach(function (k) { if (!BAD_KEY[k]) o[k] = clean(v[k]); }); return o; }
    return v;
  }
  function applyBop(json) {
    var b = getBop(); if (!b || !b.restore) return;
    var x, own; try { x = clean(JSON.parse(json)); own = JSON.parse(b.serialize()); } catch (e) { return; }
    if (!x || typeof x !== "object" || !own || !own.bop) return;
    Object.keys(x).forEach(function (k) {
      if (Object.prototype.hasOwnProperty.call(own.bop, k) && sameKind(own.bop[k], x[k])) own.bop[k] = x[k];
    });
    b.restore(JSON.stringify(own));
  }
  function icIds() { var seen = {}; return $$("button[data-ic]").map(function (b) { return b.dataset.ic; }).filter(function (id) { if (seen[id]) return false; seen[id] = 1; return true; }); }
  function icList() {
    var seen = {};
    return $$("button[data-ic]").filter(function (b) { if (seen[b.dataset.ic]) return false; seen[b.dataset.ic] = 1; return true; })
      .map(function (b) { return { id: b.dataset.ic, name: (b.textContent || b.dataset.ic).replace(/\s+/g, " ").trim() }; });
  }
  function icName(id) { var l = icList().filter(function (x) { return x.id === id; })[0]; return l ? l.name : id; }

  var ackedBy = {};
  function getSnapshot() {
    var sim = safeCall(getSim) || {};
    var vars = {};
    VARS.forEach(function (v) { var x = safeCall(v.get); if (x !== undefined) vars[v.n] = x; });
    if (window.PPPut && !guest) vars._un = safeCall(PPPut.packUn);   // 確認していない警報窓(js/put.js)
    if (window.PPDrive && !guest) { vars._drv = safeCall(PPDrive.pack); vars._fr = safeCall(PPDrive.packF); }   // 電動機・弁の動き始めと途中(js/drive.js)
    return {
      state: { t: typeof sim.t === "number" ? sim.t : 0, icId: safeCall(getIc) },
      plant: PLANT, sim: simJson(sim), bop: safeCall(bopJson), vars: JSON.stringify(vars), cls: clsString(), ackedBy: ackedBy
    };
  }
  function applySnapshot(snap) {
    if (!snap || snap.plant !== PLANT) return;
    var ic = snap.state && snap.state.icId;
    if (typeof ic === "string" && ic !== safeCall(getIc) && icIds().indexOf(ic) >= 0) safeCall(callInit, ic);
    var sim = safeCall(getSim);
    if (sim && typeof snap.sim === "string") applySim(sim, snap.sim);
    if (typeof snap.bop === "string") { wrapBop(); safeCall(applyBop, snap.bop); }
    var vars; try { vars = JSON.parse(snap.vars || "{}"); } catch (e) { vars = {}; }
    VARS.forEach(function (v) {
      if (!vars || !Object.prototype.hasOwnProperty.call(vars, v.n)) return;
      var cur = safeCall(v.get), x = vars[v.n];
      if (cur !== undefined && !sameKind(cur, x)) return;
      safeCall(v.set, x);
    });
    if (guest && window.PPPut && vars && vars._un) { PPPut.remoteUn(true); PPPut.loadUn(vars._un); }
    if (guest && window.PPDrive && vars && typeof vars._drv === "string") { PPDrive.remote(vars._drv, (snap.state && snap.state.t) || 0); PPDrive.remoteF(vars._fr); }
    if (!guest && window.PPDrive) { if (sim && sim._mb) delete sim._mb; PPDrive.restore(vars && vars._drv); }   // 前の運転の途中のポンプ・弁・電動機を残さない
    applyCls(snap.cls);
    ackedBy = snap.ackedBy && typeof snap.ackedBy === "object" ? snap.ackedBy : {};
  }

  /* ---------- 操作を起こす(ホスト) ---------- */
  var EV = { click: 1, pd: 1, pu: 1, pl: 1, pc: 1, tap: 1 };   // tap = 設定器の 1 回押し(押す+離すを 1 度に起こす。通信の遅れで押しっぱなしにならない)
  var VOP = { open: 1, stop: 1, close: 1, crew: 1, reset: 1 };
  function cmdFor(el, ev, detail) {
    if (el && el.hasAttribute("data-vcmd")) {
      if (ev !== "click" || !window.PPPipe || !PPPipe.sel) return null;
      var vid = el.dataset.vid || PPPipe.sel(), op = el.dataset.vcmd;
      if (op === "tgl") op = PPPipe.opFor(vid);
      if (!vid || !VOP[op]) return null;
      return { kind: "vcmd", id: String(vid).slice(0, 32), op: op };
    }
    var p = pathOf(el); if (!p || !EV[ev]) return null;
    var c = { kind: "ev", ev: ev, path: p };
    if (ev === "click") c.d = Math.max(0, Math.min(3, detail | 0));
    return c;
  }
  function rolesFor(cmd) {
    if (!cmd) return ["chief"];
    if (cmd.kind === "ic" || cmd.kind === "scale") return ["chief"];
    if (cmd.kind === "vcmd") {
      var g = window.PPPipe && PPPipe.groupOfValve ? PPPipe.groupOfValve(cmd.id) : "T";
      return GROUP_ROLES[g] || ["chief"];
    }
    if (cmd.kind !== "ev") return ["chief"];
    var el = resolve(cmd.path);
    return el ? GROUP_ROLES[groupOf(el)] : ["chief"];
  }
  function isAckBtn(el) { return groupOf(el) === "A" && /確認|ACK/i.test(el.textContent || ""); }
  function noteAck(el, name) {
    if (!el || !isAckBtn(el)) return;
    var t = 0; var sim = safeCall(getSim); if (sim && typeof sim.t === "number") t = sim.t;
    ackedBy = { "警報": { name: String(name || "").slice(0, 24), t: t } };
  }
  function execCommand(cmd, meta) {
    if (!cmd) return false;
    if (cmd.kind === "ic") {
      if (icIds().indexOf(cmd.ic) < 0) return false;
      var b = $("button[data-ic=\"" + cmd.ic + "\"]"); if (b) b.click(); else safeCall(callInit, cmd.ic);
      return true;
    }
    if (cmd.kind === "vcmd") {
      if (!VOP[cmd.op] || !/^[A-Za-z][\w-]{0,30}$/.test(String(cmd.id || ""))) return false;
      if (window.PPPipe && PPPipe.exec) { PPPipe.exec(cmd.id, cmd.op); return true; }
      return false;
    }
    if (cmd.kind !== "ev" || !EV[cmd.ev]) return false;
    var el = resolve(cmd.path);
    if (!el) return false;
    var opt = { bubbles: cmd.ev !== "pl", cancelable: true, composed: true, view: window, pointerId: 7, pointerType: "mouse", isPrimary: true, button: 0 };
    if (cmd.ev === "tap") { opt.buttons = 1; el.dispatchEvent(new PointerEvent("pointerdown", opt)); opt.buttons = 0; el.dispatchEvent(new PointerEvent("pointerup", opt)); return !el.disabled; }
    if (cmd.ev === "pd") { opt.buttons = 1; el.dispatchEvent(new PointerEvent("pointerdown", opt)); return false; }
    if (cmd.ev === "pu") { opt.buttons = 0; el.dispatchEvent(new PointerEvent("pointerup", opt)); return false; }
    if (cmd.ev === "pl") { el.dispatchEvent(new PointerEvent("pointerleave", opt)); return false; }
    if (cmd.ev === "pc") { el.dispatchEvent(new PointerEvent("pointercancel", opt)); return false; }
    if (el.disabled) return false;
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, composed: true, view: window, detail: cmd.d | 0, button: 0 }));
    noteAck(el, meta && meta.name);
    return true;
  }
  function describe(cmd) {
    if (!cmd) return "";
    if (cmd.kind === "ic") return "初期条件 " + icName(cmd.ic);
    if (cmd.kind === "vcmd") {
      var opLbl = cmd.op === "open" ? "開" : cmd.op === "close" ? "閉" : cmd.op === "crew" ? "現場員" : cmd.op === "reset" ? "過トルク 復帰" : "停止";
      var ic = /^iac([AB])$/.exec(cmd.id);
      if (ic) return "計装空気圧縮機 " + ic[1] + (cmd.op === "open" ? " 起動" : " 停止");
      if (cmd.id === "ALL") return opLbl;
      return "弁 " + cmd.id + " " + opLbl;
    }
    if (cmd.kind !== "ev") return "";
    var el = resolve(cmd.path);
    return el ? nameOf(el) : "";
  }

  window.PPSHooks = {
    plant: PLANT,
    getSnapshot: getSnapshot,
    applySnapshot: applySnapshot,
    execCommand: execCommand,
    setGuestMode: function (on) { guest = !!on; if (window.PPPut) PPPut.remoteUn(false); if (window.PPDrive) PPDrive.remote(null); wrapBop(); document.documentElement.classList.toggle("mp-guest", guest); },
    isGuest: function () { return guest; },
    saveState: getSnapshot, loadState: applySnapshot,   // ホストが替わった時・開き直した時の続き(ゲストは全体の写しを持つので、ホストになってもそのまま続く)
    noteAck: function () {}, noteAckAll: function () {},
    noteAckEl: noteAck,
    // multiplayer.js が盤のボタンの操作を送る時に使う
    control: control, controls: controls, cmdFor: cmdFor, rolesFor: rolesFor, describe: describe, elOf: function (c) { return resolve(c.path); },
    icList: icList, icName: icName,
    roleName: function (r, short) { var n = C.roles[r]; return n ? n[short ? 1 : 0] : null; }
  };
})();
