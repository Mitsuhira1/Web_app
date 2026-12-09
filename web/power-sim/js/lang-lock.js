/* 日本語と英語でボタンの大きさを変えない(ユーザーの指示 2026-12-06)。
 * ボタンが初めて見えた時に、日本語の文字と英語の文字の両方で幅を測り、広い方を最小の幅にする。
 * ロシア語(2026-12-07〜)は測りに入れない(入れると日本語・英語のボタンが広がり、盤の行がはみ出す)。ロシア語は短い言い方(js/i18n-ru.js)でこの幅に収める。
 * 言葉の置き換え(各ページの _render / _orig / LANG。js/i18n.js と各発電所のページの中の同じ仕組み)を使って、
 * 同じ所に見えない写しを置いて測る(本物の文字は触らない)。メニュー(menu.js)は別の作りなので対象外。
 * 2026-12-07 ユーザーの指示「言語設定を変えたらボタン以外の部分が動く」: 盤の上の札・見出しなど、文字だけの要素(子に要素が無い物)も同じように
 * 日本語・英語の広い方を最小の幅にする(インラインの要素は inline-block にする)。折り返している文・親より広くなる物は触らない。
 */
(function () {
  'use strict';
  if (typeof _render !== 'function' || typeof _orig === 'undefined') return;
  var SEL = 'button,[role="tab"]';
  var done = new WeakSet();
  function renderAs(t, l) { var k = LANG; LANG = l; try { return _render(t); } finally { LANG = k; } }
  function texts(el) { var a = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); while (w.nextNode()) a.push(w.currentNode); return a; }
  function widthIn(el, src, lang) {
    var c = el.cloneNode(true);
    c.setAttribute('data-nolang', ''); c.setAttribute('aria-hidden', 'true'); c.setAttribute('tabindex', '-1');
    c.setAttribute('lang', lang === 'ja' ? 'ja' : 'en');   // 言葉によって字の形(代わりのフォント)が変わるので、その言葉として測る
    texts(c).forEach(function (n, i) { n.nodeValue = renderAs(src[i], lang); });
    // 写しは置き場所が違う(:first-child などの決まりが外れる)ので、字の幅に関わる見た目は本物から写す
    var cs = getComputedStyle(el);
    ['fontSize', 'fontFamily', 'fontWeight', 'fontStretch', 'letterSpacing', 'wordSpacing', 'textTransform', 'paddingLeft', 'paddingRight',
      'borderLeftWidth', 'borderRightWidth', 'borderLeftStyle', 'borderRightStyle', 'boxSizing'].forEach(function (k) { c.style[k] = cs[k]; });
    c.style.position = 'absolute'; c.style.visibility = 'hidden'; c.style.pointerEvents = 'none';
    c.style.width = 'max-content'; c.style.minWidth = '0'; c.style.maxWidth = 'none'; c.style.flex = 'none'; c.style.left = '0'; c.style.top = '0';
    el.parentNode.insertBefore(c, el.nextSibling);
    var w = c.offsetWidth; c.remove(); return w;
  }
  function srcOf(n) {
    if (_orig.has(n)) return _orig.get(n);
    var v = n.nodeValue, core = v.trim();
    if ((LANG === 'en' || LANG === 'ru') && core && typeof I18N_REV !== 'undefined') {
      var e = (LANG === 'ru' && window.PPS_RU_REV && PPS_RU_REV[core]) || core;   // ロシア語の字は英語の字に戻してから
      if (I18N_REV[e]) return v.replace(core, I18N_REV[e]);
      if (e !== core) return v.replace(core, e);
    }
    return v;
  }
  function lock(el) {
    done.add(el);
    // 正方形の押ボタン(css/ctlsw.css。大きさが決まっていて字は折り返す)と、切替スイッチ・キノコ形・ピストル形の中は測らない
    if ((el.closest && el.closest('.pps-sel,.pps-pistol,.pps-guard')) || getComputedStyle(el).getPropertyValue('--sqbtn').trim() === '1') return;
    if (!el.parentNode || (el.closest && el.closest('[data-nolang]'))) return;
    var src = texts(el).map(srcOf);
    if (!src.some(function (t) { return /\S/.test(t); })) return;
    var cs = getComputedStyle(el), w = Math.max(widthIn(el, src, 'ja'), widthIn(el, src, 'en'));
    if (stepBtn(el, cs, w)) return;
    // 測った幅は枠・余白込み。content-box の時は、最小の幅から枠・余白を引く
    if (cs.boxSizing !== 'border-box') w -= (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) + (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
    w = Math.max(w, parseFloat(cs.minWidth) || 0);
    if (w > 0) el.style.minWidth = Math.ceil(w) + 'px';
  }
  // 盤の押ボタンの幅をそろえる(2026-12-07 ユーザーの指示「すべてのボタンは例外なく、可能な限りそろえること」)。
  // 幅は 44・88・132・176px の段だけにし、日本語・英語の字が入る一番狭い段にする。行がはみ出す時だけ、元の幅(字に合わせた最小の幅)に戻す(check)。
  // 画面の切り替え・記録計のデータ・初期条件・緊急停止の大きいボタン、格子のます(並びで幅が決まる)は対象外
  var STEPS = [44, 88, 132, 176], PAD = 4;
  var NOSTEP = '.tabbtn,.tab,[role="tab"],.rec-data-btn,.icbtn,.langbtn,.setbtn,#azBtnC,#tripBtn,#scramBtnA,#scramBtnB,[data-ui]';   // ボタン自身
  var NOSTEP_IN = '.azwell,#simbar,.w7,#w7host,[role="tablist"],[data-ui]';                                                // 入れ物
  function stepBtn(el, cs, full) {
    var board = document.querySelector('#simStage > #app, #simStage > #panel, #simStage > #board');
    if (!board || !board.contains(el) || el.matches(NOSTEP) || el.closest(NOSTEP_IN) || document.body.classList.contains('sim-mobile')) return false;
    if (el.offsetHeight > 28 || cs.position === 'absolute') return false;
    var par = el.parentElement; if (par && /grid/.test(getComputedStyle(par).display)) return false;
    // 左右の余白は 4px にそろえる(余白の違いで START などが 1 段広くならないように)
    full = full - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0) + 2 * PAD;
    // 入れ物に data-btnstep="88" があれば、その段より狭くしない(同じ欄のボタンをすべて同じ幅にそろえる。2026-12-08 ユーザーの指示「ボタンのサイズが全然揃ってない」)
    var bs = el.closest('[data-btnstep]'), mn = bs ? (+bs.getAttribute('data-btnstep') || 0) : 0;
    var t = 0; for (var i = 0; i < STEPS.length; i++) if (STEPS[i] >= full - 0.5 && STEPS[i] >= mn) { t = STEPS[i]; break; }
    if (!t) return false;
    el.__lb = { w: el.style.width, min: el.style.minWidth, max: el.style.maxWidth, flex: el.style.flex, box: el.style.boxSizing, full: full, base: baseOf(el), t: t };
    apply(el, t);
    lockedBtn.push(el);
    return true;
  }
  function apply(el, t) {
    [['box-sizing', 'border-box'], ['width', t + 'px'], ['min-width', t + 'px'], ['max-width', t + 'px'], ['flex', 'none'], ['padding-left', PAD + 'px'], ['padding-right', PAD + 'px']].forEach(function (kv) { el.style.setProperty(kv[0], kv[1], 'important'); });
  }
  function anc(el, lv) { var x = el.parentElement; while (x && lv-- > 0) x = x.parentElement; return x; }
  var lockedBtn = [];
  function unstep(el) {
    var L = el.__lb; el.__lb = null;
    if (window.__lldbg) { var o = []; for (var x = el.parentElement, k = 0; x && k < 3; x = x.parentElement, k++) o.push((x.id || x.className) + ':' + over(x) + '>' + L.base[k]); console.log('unstep', el.textContent, o.join(' ')); }
    ['box-sizing', 'width', 'min-width', 'max-width', 'flex', 'padding-left', 'padding-right'].forEach(function (k) { el.style.removeProperty(k); });
    el.style.width = L.w; el.style.maxWidth = L.max; el.style.flex = L.flex; el.style.boxSizing = L.box;
    var cs = getComputedStyle(el), w = L.full;
    if (cs.boxSizing !== 'border-box') w -= (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) + (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
    el.style.minWidth = Math.ceil(Math.max(w, parseFloat(cs.minWidth) || 0)) + 'px';
  }
  // 盤の上の、文字だけの要素(札・見出し・単位など)
  var SKIP = 'button,[role="tab"],svg,script,style,option,select,textarea,input,.w7,#w7host,[data-nolang],.strip .nm,.strip .val';   // .strip の名前・数値欄は並びで幅が決まる(棒グラフの両端をそろえるため、言葉の幅で広げない)
  function lockText(el) {
    done.add(el);
    if (el.closest(SKIP)) return;
    var ns = texts(el); if (!ns.length) return;
    var src = ns.map(srcOf);
    if (!src.some(function (t) { return /\S/.test(t); })) return;
    var ja = src.map(function (t) { return renderAs(t, 'ja'); }).join(''), en = src.map(function (t) { return renderAs(t, 'en'); }).join(''),
      ru = src.map(function (t) { return renderAs(t, 'ru'); }).join('');
    if (ja === en && ja === ru) return;                      // 数字など、言葉で変わらない物
    var cs = getComputedStyle(el);
    if (cs.position === 'absolute' || cs.position === 'fixed') return;   // 置き場所が決まっている物は、まわりを押さない
    if (/pre-wrap|normal/.test(cs.whiteSpace) && el.getClientRects().length > 1) return;   // 折り返している文
    // 札・見出しはロシア語も測る(ボタンと違い、広げても行がはみ出さない時だけ。下の親の幅の確かめ)
    var wje = Math.max(widthIn(el, src, 'ja'), widthIn(el, src, 'en')), w = Math.max(wje, ru !== en ? widthIn(el, src, 'ru') : 0);
    var cur = el.getBoundingClientRect().width / (el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1);
    var par = el.parentElement, pw = par ? par.clientWidth : 0;
    if (pw && w > pw + 0.5) return;                          // 親より広くなる(はみ出す)物は触らない
    if (par && /grid/.test(getComputedStyle(par).display)) return;   // 格子のます(警報の窓など)は、ますの大きさで決まる
    if (w < el.offsetWidth - 0.5) return;                    // どの言葉の字より箱が広い(大きさが決まっている箱)
    if (cs.display === 'block' && cur > w + 0.5) return;     // 親の幅いっぱいの行は、もう動かない
    var pad = cs.boxSizing !== 'border-box' ? (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) + (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0) : 0;
    var mw = parseFloat(cs.minWidth) || 0;
    // 幅の候補: 日英露の広い方 → 日英の広い方。行がはみ出したら次の候補に下げる(下の check)
    var cands = [w, wje].map(function (x) { return Math.ceil(Math.max(x - pad, mw)); }).filter(function (x, i, a) { return x > 0 && a.indexOf(x) === i; });
    if (!cands.length) return;
    el.__ll = { c: cands, i: 0, disp: el.style.display, min: el.style.minWidth, base: baseOf(el) };
    if (cs.display === 'inline') { el.style.display = 'inline-block'; el.__ll.disp0 = true; }
    el.style.minWidth = cands[0] + 'px';
    locked.push(el);
  }
  // 幅を決めた札で、親(とその親)の行がはみ出したら、候補を 1 つ下げる。候補が無くなったら元に戻す。
  // 盤の幅は画面の縦横比で変わる(1280〜1600)ので、画面の大きさが変わった時も確かめる
  var locked = [];
  // はみ出しの量は、幅を決める前の量(base)と比べる(もとから少しはみ出している親で、関係の無い物まで戻さないため)
  function over(x) { return Math.max(0, x.scrollWidth - x.clientWidth); }
  function baseOf(el) { var b = []; for (var x = el.parentElement, k = 0; x && k < 3; x = x.parentElement, k++) b.push(over(x)); return b; }
  // lv を渡すと、その段の親だけを見る(近い親から順に確かめ、はみ出させた行のボタンだけを戻すため)
  function spills(el, base, lv) {
    for (var x = el.parentElement, k = 0; x && k < 3; x = x.parentElement, k++) {
      if (lv != null && k !== lv) continue;
      if (over(x) > ((base && base[k]) || 0) + 1 && getComputedStyle(x).display !== 'inline') return true;
    }
    return false;
  }
  function check() {
    lockedBtn = lockedBtn.filter(function (el) { return el.isConnected && el.__lb; });
    [0, 1, 2].forEach(function (lv) {
      lockedBtn.forEach(function (el) {
        var L = el.__lb; if (!L || !spills(el, L.base, lv)) return;
        var x = anc(el, lv), o1 = x ? over(x) : 0;
        unstep(el);
        // 遠い親のはみ出しは、戻して減った時だけ戻したままにする(別の物のはみ出しで、関係の無いボタンまで戻さない)
        if (lv > 0 && x && over(x) >= o1) { el.__lb = L; L.min0 = el.style.minWidth; el.style.minWidth = L.min; apply(el, L.t); }
      });
    });
    locked = locked.filter(function (el) { return el.isConnected && el.__ll; });
    function setI(el, L, i) {
      L.i = i;
      if (i < L.c.length) { el.style.minWidth = L.c[i] + 'px'; if (L.disp0) el.style.display = 'inline-block'; }
      else { el.style.minWidth = L.min; el.style.display = L.disp; }
    }
    // 近い親から順に。遠い親のはみ出しは、下げて減った時だけ下げたままにする(ボタンと同じ)
    [0, 1, 2].forEach(function (lv) {
      locked.forEach(function (el) {
        var L = el.__ll;
        while (L && L.i < L.c.length && spills(el, L.base, lv)) {
          var x = anc(el, lv), o1 = x ? over(x) : 0, was = L.i;
          setI(el, L, L.i + 1);
          if (lv > 0 && x && over(x) >= o1) { setI(el, L, was); break; }
        }
      });
    });
    locked = locked.filter(function (el) { return el.__ll && el.__ll.i < el.__ll.c.length; });
  }
  var rt = 0;
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(check, 400); });
  var ROOT = '#simStage';
  function scan() {
    document.querySelectorAll(SEL).forEach(function (el) { if (!done.has(el) && el.getClientRects().length) lock(el); });
    var root = document.querySelector(ROOT) || document.body;
    root.querySelectorAll('*').forEach(function (el) {
      if (done.has(el) || !el.firstChild) return;
      // 文字だけの要素か、自分の文字と中の小さな要素(span・i・small など)だけの要素
      if (el.childElementCount) {
        var own = false;
        for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && /\S/.test(n.nodeValue)) { own = true; break; }
        if (!own || el.querySelector('button,svg,div,table,canvas,img,input,select')) return;
      }
      if (el.namespaceURI !== 'http://www.w3.org/1999/xhtml' || !el.getClientRects().length) return;
      lockText(el);
    });
    eqLabels();
    check();
  }
  // 行の頭の名札は、同じ欄の中で同じ幅にそろえる(名札の字の長さでボタン・窓の列がずれないように。2026-12-08 ユーザーの指示「ズレてる」)
  var ROWLAB = '.strip>.slab,.brow>.tag:first-child,.row>.lb2:first-child,.prow>.pn:first-child,.btnrow>.tag:first-child';
  function eqLabels() {
    var root = document.querySelector(ROOT) || document.body, groups = new Map();
    root.querySelectorAll(ROWLAB).forEach(function (l) {
      if (!l.getClientRects().length || l.closest('.ma')) return;
      var p = l.closest('.sect,.panel,.pnl') || l.parentElement.parentElement;
      if (!groups.has(p)) groups.set(p, []); groups.get(p).push(l);
    });
    groups.forEach(function (ls) {
      if (ls.length < 2) return;
      // 前にそろえた後で lockText が書き換えていたら、それを元の幅として覚え直す
      ls.forEach(function (l) { if (l.__eq0 == null || l.style.minWidth !== l.__eqSet) l.__eq0 = l.style.minWidth; l.style.minWidth = l.__eq0; });
      var m = 0; ls.forEach(function (l) { m = Math.max(m, l.offsetWidth); });
      ls.forEach(function (l) {
        var cs = getComputedStyle(l), pad = cs.boxSizing !== 'border-box' ? (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) + (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0) : 0;
        l.style.minWidth = (m - pad) + 'px'; l.__eqSet = l.style.minWidth; l.style.flexShrink = '0';
      });
    });
  }
  var t = 0;
  function soon(ms) { if (!t) t = setTimeout(function () { t = 0; scan(); }, ms); }   // 盤は毎回書き換わるので、待ち続けにならないよう間引くだけにする
  // 字の形(フォント)が読み込まれる前に測った幅は狭いので、読み込まれたら測り直す
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { done = new WeakSet(); scan(); });
  setTimeout(scan, 300); setTimeout(scan, 1500);
  document.addEventListener('click', function () { soon(60); }, true);   // 画面・窓を開いた時に、出てきたボタンを測る
  new MutationObserver(function (ms) {
    for (var i = 0; i < ms.length; i++) if (ms[i].addedNodes.length) { soon(200); return; }
  }).observe(document.body, { childList: true, subtree: true });
  window.PPSLangLock = { scan: scan };
})();
