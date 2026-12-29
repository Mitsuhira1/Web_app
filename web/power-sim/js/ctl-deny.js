/* 押しても何も変わらない盤のボタンで、操作不能の音(注意音)を鳴らす。全号機共通(2026-12-26 ユーザーの指摘「押しても反応しないし、操作不能の音もならないボタンが多い」)。
 * 押した所(click)の前と後で、号機の計算(sim・補機)の中身と、盤の灯・ボタンの点き方を比べる。どちらも同じで、注意音もまだ鳴っていなければ鳴らす。
 * 押せないと分かっているボタン(nogo・disabled)の音は js/sound.js が、弁の調節計の「開・閉」は js/mastation.js が受け持つ。
 * ゲスト(マルチプレイ)の操作はホストの盤で決まるので、ここでは鳴らさない。 */
(function () {
  "use strict";
  // 押しても盤が変わらないのが正しい物: 警報の確認・試験・ブザー止、灯の試験、記録計の送りと選択、ページの切り替え
  var OUT = '#simbar,.w7,.w7menu,.w7-task,#mpRoot,#w7host,#w7Tasks,#tabs,.tabs,.tabbar,#settings,#setPop,#mpPanel,[data-ui],.modal,.w7m,[role="dialog"],.dcs-top,.dcs-tab,#sysBar,.vt,.azcover,.pps-guard>.cv,[data-quiet]';
OUT += /\/(pwr|bwr|steam|gtcc|hydro|bn800|candu6|vver1200|gthtr300)\//.test(location.pathname) ? ",.ma" : ',[data-ma-k="o"],[data-ma-k="c"]';   // 弁の調節計は js/mastation.js が受け持つ。1号機の自動・手動と設定は元のボタン(data-act)を押すので、ここで見る
  var FREE = /^(確認|試験|警報試験|灯試験|ランプ試験|ランプ 試験|照明|盤照明 切替|盤照明|ブザー止|ブザー 止|警報 確認|ACK|TEST|LAMP TEST|BUZZ(ER)? ?(OFF|STOP)?|SILENCE)$/i;
  var SKIP = /^(sim|parent|events|msgs|msg|log|hist|history|trend|_pvEv|__ma|rng|seed)$/;
  function digest(o) {
    var seen = new Set();
    try { return JSON.stringify(o, function (k, v) { if (SKIP.test(k) || typeof v === "function") return undefined; if (v && typeof v === "object") { if (seen.has(v) || v.nodeType || v === window) return undefined; seen.add(v); if (Array.isArray(v) && v.length > 200) return v.length; } return v; }); } catch (e) { return ""; }
  }
  function sims() { var a = [], s = window.PPSMA && PPSMA.cur && PPSMA.cur(), m = /\/(\w+)\/(?:index\.html)?$/.exec(location.pathname), b = window["__" + (m ? m[1] : "") + "Bop"] || (window.__rbmkBop && window.__rbmkBop()); if (s) a.push(s); if (b && b !== s) a.push(b); return a; }
  function guest() { var h = window.PPSHooks; return document.body.classList.contains("mp-guest") || !!(h && h.isGuest && h.isGuest()); }
  // 盤の灯・ボタンの点き方
  function look(root, skip) { var s = "", e = root.querySelectorAll("button,.ind,.lamp,.rl,.tile,.atile,[aria-checked],input,select"), i; for (i = 0; i < e.length; i++) if (e[i] !== skip) s += e[i].className + "|" + (e[i].disabled ? 1 : 0) + (e[i].value || "") + (e[i].getAttribute("aria-pressed") || "") + ";"; return s; }
  var cur = null, lastC = -1e9;
  function hook() { var S = window.RbmkSound; if (!S || !S.caution || S.caution.__d) return; var f = S.caution; S.caution = function () { lastC = performance.now(); return f.apply(this, arguments); }; S.caution.__d = 1; if (window.PPSSound && PPSSound !== S && PPSSound.caution) { var g = PPSSound.caution; PPSSound.caution = function () { lastC = performance.now(); return g.apply(this, arguments); }; } }
  // 押した瞬間・離した瞬間に動く部品(押している間だけ動く引抜・挿入など)は、その場で前後を比べておく
  var P = null;
  ["pointerdown", "pointerup"].forEach(function (ev) {
    window.addEventListener(ev, function (e) {
      var b = e.target.closest && e.target.closest("button"), dn = ev === "pointerdown";
      if (dn) P = b && b.closest("#views,#board,#panel,#app") && !b.closest(OUT) ? { b: b, at: performance.now(), hit: false } : null;
      if (P) { P.s = digest(sims()); P.l = look(document.querySelector("#views") || document.body, P.b); P.on = 1; }
    }, true);
    window.addEventListener(ev, function () { if (P && P.on) { P.on = 0; if (digest(sims()) !== P.s || look(document.querySelector("#views") || document.body, P.b) !== P.l) P.hit = true; } });
  });
  function pressed(b) { var p = P; return !!p && p.b === b && (p.hit || (b.matches("[data-hold],[data-act^='rod-'],#rodOut,#rodIn") && performance.now() - p.at > 200)); }
  window.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("button");
    if (cur) { if (b) cur.b.push(b); return; }   // 部品の中から隠れた元のボタンを押した時
    if (!e.target.closest) return;
    var sel = e.target.closest(".pps-sel,.pps-pistol");
    if (!b && !sel) return;
    var t = b || sel; hook();
    if (!t.closest("#simStage,#app,#panel,#board,#views") || t.closest(OUT) || (b && (b.disabled || b.classList.contains("nogo") || b.getAttribute("aria-disabled") === "true" || b.matches("[data-ic],.icbtn,.tab,.setbtn,.langbtn,.rec-data-btn")))) return;
    if (b && (FREE.test(b.textContent.replace(/\s+/g, " ").trim()) || b.matches(".pg,.mtpick *,.lcd *,#trend9 *,.pensel *,#rewNext,#btnRewind,#saveOpenBtn,#almReset,[data-bact^=\"slot-save\"],.azguard .azwell>button,#sds2Btn,#upzBtn,#rssBtn"))) return;
    if (guest()) return;
    var root = document.querySelector("#views") || document.body, c = cur = { t: t, b: [], s: digest(sims()), l: look(root), at: performance.now() };
    c.end = function () {
      if (cur !== c) return; cur = null;
      var ch = digest(sims()) !== c.s ? "計算" : look(root) !== c.l ? "灯" : b && pressed(b) ? "押した時" : "";
      setTimeout(function () {
        var snd = lastC >= c.at - 400;
        if (!ch && !snd && !(sel && !c.b.length)) { if (window.RbmkSound && RbmkSound.caution) RbmkSound.caution(); }
        if (window.__denyLog) window.__denyLog.push({ t: t, ch: ch, snd: snd, sel: !!sel, n: c.b.length });
      }, 5);
    };
    setTimeout(function () { if (cur !== c) return; cur = null;   // 離した時の click が止められる部品は、押した時・離した時の動きだけで決める
      var ch = b && pressed(b) ? "押した時" : "", snd = lastC >= c.at - 400;
      if (b && !ch && !snd && P && P.b === b && window.RbmkSound && RbmkSound.caution) RbmkSound.caution();
      if (window.__denyLog) window.__denyLog.push({ t: t, ch: ch, snd: snd, stop: true }); }, 0);
  }, true);
  window.addEventListener("click", function (e) { if (cur && e.eventPhase && cur.t.contains && (cur.t === e.target || cur.t.contains(e.target))) cur.end(); });
})();
