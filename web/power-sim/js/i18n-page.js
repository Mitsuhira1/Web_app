/* 操作盤の表記の日本語・英語・ロシア語(4〜7号機用。2026-12-23)。
 * 1〜3・8〜10号機はページの中に同じ仕組みと表を持っている。4〜7号機はこのファイルを読み、表は号機のファイル(gthtr300/gthtr300-i18n.js など)に置く。
 *   window.PPS_PAGE_LANG = { t: { "日本語": ["ENGLISH", "РУССКИЙ"] }, re: [[正規表現, 英語, ロシア語]] }   (英語・ロシア語は文字か、(一致した全体, 1, 2…) を受ける関数)
 * js/lang-lock.js・js/ctlsw.js・js/seg.js が _render / _orig / LANG / I18N_REV を使うので、名前は 1〜3・8〜10号機と同じにする。
 * 読む順: 号機の画面(*-ui.js・*-tabs.js)の後、js/lang-lock.js の前。 */
var PPS_PL = window.PPS_PAGE_LANG || { t: {}, re: [] };
const I18N = {}, I18N_RU = {}, I18N_REV = {}, I18N_BIDIR = false;
for (const k in PPS_PL.t) { I18N[k] = PPS_PL.t[k][0]; I18N_RU[k] = PPS_PL.t[k][1]; }
for (const T of [window.PPS_EN_TABS, window.PPS_EN_MP]) for (const k in T || {}) if (!(k in I18N)) I18N[k] = T[k];
for (const k in I18N) if (!(I18N[k] in I18N_REV)) I18N_REV[I18N[k]] = k;
const I18N_RE = PPS_PL.re.concat(window.PPS_EN_MP_RE || []);
let LANG = "ja"; try { LANG = localStorage.getItem("pps-lang") || "ja"; } catch (e) {}
const _orig = new WeakMap(), _self = new WeakMap(), _attrOrig = new WeakMap();
function _norm(s) { return s.replace(/\s+/g, " ").trim(); }
let _inTr = false;   // 弁の表はこの表を引き返すことがある。行き来が続かないように
// 日本語・英語の盤は英語の略称(MCP・SG・EP など。2026-12-31)。ロシア語の盤では、4・6号機だけ元の略称で出す
const _RUAB = /\/(bn800|vver1200)\//.test(location.pathname) ? { MCP: "ГЦН", SG: "ПГ", MSIV: "БЗОК", TBV: "БРУ-К", ADV: "БРУ-А", EP: "АЗ", PP: "ПЗ", APP: "УПЗ", APC: "АРМ", FWP: "ПЭН", PHRS: "СПОТ", HA: "ГЕ", HSR: "ПАЗ", SHR: "КС", RR: "РС", RB: "АП", MSR: "СПП", CPS: "СУЗ", NFM: "АКНП", SRD: "ИД", SPND: "ДПЗ", ICIS: "СВРК", MGV: "ГЗЗ", PSV: "ИПУ", PRZ: "КД" } : null;
const _RUABRE = _RUAB && new RegExp("(^|[^A-Za-zА-Яа-я])(" + Object.keys(_RUAB).join("|") + ")(?![A-Za-zА-Яа-я])", "g");
function _word(core) {
  let v = _word0(core); if (!_RUAB || LANG !== "ru" || _inTr) return v;
  if (v == null) { if (/[ぁ-んァ-ヶ一-龠]/.test(core)) return v; v = core; }
  const o = v.replace(_RUABRE, (m, a, b) => a + _RUAB[b]); return o === core ? null : o;
}
function _word0(core) {   // 1 つの言葉。表に無ければ null
  if (core in I18N) return LANG === "ru" ? (I18N_RU[core] != null ? I18N_RU[core] : (window.PPS_ru && PPS_ru(I18N[core])) || I18N[core]) : I18N[core];
  for (const r of I18N_RE) if (r[0].test(core)) { const v = LANG === "ru" && r[2] != null ? r[2] : r[1]; return core.replace(r[0], v); }
  if (!_inTr && window.PPValves && PPValves.tr && /[ぁ-んァ-ヶ一-龠]/.test(core)) { let v; _inTr = true; try { v = PPValves.tr(core, LANG); } finally { _inTr = false; } if (v !== core && !/[ぁ-んァ-ヶ一-龠]/.test(v)) return v; }   // 弁・計装空気・現場報告の言葉は共通の表
  return null;
}
function _render(orig) {
  const core = _norm(orig); if (!core || LANG === "ja") return orig;
  const rep = _word(core);
  if (rep == null || rep === core) return orig;
  const m = orig.match(/^(\s*)[\s\S]*?(\s*)$/); return (m ? m[1] : "") + rep + (m ? m[2] : "");
}
function _skip(n) { const p = n.parentElement; return !p || p.tagName === "SCRIPT" || p.tagName === "STYLE" || !!(p.closest && p.closest("[data-nolang]")); }
function _trNode(n) {
  if (!_orig.has(n)) _orig.set(n, n.nodeValue);
  const out = _render(_orig.get(n));
  if (out !== n.nodeValue) { _self.set(n, out); n.nodeValue = out; }
}
function _trAttrs(el) {
  if (!el || el.nodeType !== 1 || (el.closest && el.closest("[data-nolang]"))) return;
  let rec = _attrOrig.get(el);
  for (const attr of ["title", "aria-label"]) {
    const cur = el.getAttribute(attr); if (cur == null) continue;
    if (!rec) { rec = {}; _attrOrig.set(el, rec); }
    if (!(attr in rec)) rec[attr] = cur;
    const out = _render(rec[attr]); if (out !== cur) el.setAttribute(attr, out);
  }
}
function _walk(root) {
  if (!root) return;
  if (root.nodeType === 1) { _trAttrs(root); root.querySelectorAll("[title],[aria-label]").forEach(_trAttrs); }
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), ns = [];
  while (tw.nextNode()) if (!_skip(tw.currentNode)) ns.push(tw.currentNode);
  ns.forEach(_trNode);
}
const _titleOrig = document.title;
function applyLang(l) {
  LANG = l; try { localStorage.setItem("pps-lang", l); } catch (e) {}
  document.documentElement.lang = l; document.documentElement.setAttribute("data-plang", l);
  document.title = _render(_titleOrig);
  _walk(document.body);
  document.querySelectorAll(".langbtn").forEach(b => b.classList.toggle("on", b.dataset.lang === l));
}
new MutationObserver(ms => {
  for (const m of ms) {
    if (m.type === "characterData") {
      const n = m.target; if (_skip(n)) continue;
      if (_self.get(n) === n.nodeValue) { _self.delete(n); continue; }
      _orig.set(n, n.nodeValue); _trNode(n);
    } else m.addedNodes.forEach(n => {
      if (n.nodeType === 3) { if (_skip(n)) return; _orig.set(n, n.nodeValue); _trNode(n); }
      else if (n.nodeType === 1) _walk(n);
    });
  }
}).observe(document.body, { subtree: true, childList: true, characterData: true });
document.querySelectorAll(".langbtn").forEach(b => b.addEventListener("click", () => applyLang(b.dataset.lang)));
applyLang(LANG);
