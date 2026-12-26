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
  /* 写しで字の幅を測る。1 つ入れるたびに測ると、そのたびに盤全体の配置の計算が走り、タブを初めて開いた時に画面が数秒止まっていた(2026-12-26)。
   * measure(仕事の配列) で、写しを全部入れてから 1 回でまとめて読む。読んだ幅は要素に覚え、widthIn はそれを返す */
  function measure(jobs) {
    jobs = jobs.filter(function (j) { return widthOf(j[0], j[1], j[2]) == null; });
    var cs = jobs.map(function (j) { return copyOf(j[0], j[1], j[2]); });
    jobs.forEach(function (j, i) { j[0].parentNode.insertBefore(cs[i], j[0].nextSibling); });
    var ws = cs.map(readW);
    cs.forEach(function (c) { c.remove(); });
    jobs.forEach(function (j, i) { (j[0].__wi || (j[0].__wi = {}))[j[2]] = [j[1].join('\u0001'), ws[i]]; });
  }
  function widthOf(el, src, lang) { var m = el.__wi && el.__wi[lang]; return m && m[0] === src.join('\u0001') ? m[1] : null; }
  function widthIn(el, src, lang) { if (widthOf(el, src, lang) == null) measure([[el, src, lang]]); return widthOf(el, src, lang); }
  function copyOf(el, src, lang) {
    var c = el.cloneNode(true);
    c.setAttribute('data-nolang', ''); c.setAttribute('aria-hidden', 'true'); c.setAttribute('tabindex', '-1');
    c.setAttribute('lang', lang === 'ja' ? 'ja' : 'en');   // 言葉によって字の形(代わりのフォント)が変わるので、その言葉として測る
    texts(c).forEach(function (n, i) { n.nodeValue = renderAs(src[i], lang); });
    // 写しは置き場所が違う(:first-child などの決まりが外れる)ので、字の幅に関わる見た目は本物から写す
    // 字の大きさ・余白は、その言葉の時の物を使う(英語・ロシア語の時だけ字の大きさが違う札がある。下の probe で測っておく)
    var cs = (el.__fs && el.__fs[lang]) || getComputedStyle(el);
    PROPS.forEach(function (k) { c.style[k] = cs[k]; });
    c.style.position = 'absolute'; c.style.visibility = 'hidden'; c.style.pointerEvents = 'none';
    c.style.width = 'max-content'; c.style.minWidth = '0'; c.style.maxWidth = 'none'; c.style.flex = 'none'; c.style.left = '0'; c.style.top = '0';
    return c;
  }
  function readW(c) {
    // offsetWidth は整数に丸めるので、小数まで読む(切り捨てると、字の幅が 0.3px ほど足りない言葉の時だけ箱が広がり、少し動く)
    var ccs = getComputedStyle(c), w = parseFloat(ccs.width);
    if (ccs.boxSizing !== 'border-box') w += (parseFloat(ccs.paddingLeft) || 0) + (parseFloat(ccs.paddingRight) || 0) + (parseFloat(ccs.borderLeftWidth) || 0) + (parseFloat(ccs.borderRightWidth) || 0);
    if (!(w > 0)) w = c.offsetWidth;
    return w;
  }
  var PROPS = ['fontSize', 'fontFamily', 'fontWeight', 'fontStretch', 'letterSpacing', 'wordSpacing', 'textTransform', 'paddingLeft', 'paddingRight',
    'borderLeftWidth', 'borderRightWidth', 'borderLeftStyle', 'borderRightStyle', 'boxSizing'];
  /* 各言葉の時の見た目を先に読んでおく(2026-12-12)。英語・ロシア語の時だけ字が小さい札・ボタンがあり(css の html:is([lang="en"]…) の決まり)、
   * 今の言葉の字の大きさで別の言葉の幅を測ると、日本語で開いた時と英語で開いた時で決まる幅が違って、切り替えで札・ボタンが動いていた。
   * それらの決まりには [data-fl="…"] も付けてあるので、<html> の data-fl を一時だけ替えて読む(lang は替えないので、言葉の切り替えの処理は動かない。描き直しも起きない) */
  function probe(els) {
    if (!els.length) return;
    var h = document.documentElement, prev = h.getAttribute('data-fl');
    ['ja', 'en', 'ru'].forEach(function (L) {
      h.setAttribute('data-fl', L);
      els.forEach(function (el) { var cs = getComputedStyle(el), o = {}; PROPS.forEach(function (k) { o[k] = cs[k]; }); (el.__fs || (el.__fs = {}))[L] = o; });
    });
    if (prev == null) h.removeAttribute('data-fl'); else h.setAttribute('data-fl', prev);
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
  // 盤の「測る→書く」を 1 つずつ交互にすると、書くたびに配置の計算がやり直しになる。先に全部測り(…Read)、その後でまとめて書く(2026-12-26)
  function padOf(cs) { return (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) + (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0); }
  function lockRead(el) {
    done.add(el);
    // 正方形の押ボタン(css/ctlsw.css。大きさが決まっていて字は折り返す)と、切替スイッチ・キノコ形・ピストル形の中は測らない
    if ((el.closest && el.closest('.pps-sel,.pps-pistol,.pps-guard')) || getComputedStyle(el).getPropertyValue('--sqbtn').trim() === '1') return;
    if (!el.parentNode || (el.closest && el.closest('[data-nolang]'))) return;
    var src = texts(el).map(srcOf);
    if (!src.some(function (t) { return /\S/.test(t); })) return;
    var cs = getComputedStyle(el), par = el.parentElement;
    return { el: el, src: src, h: el.offsetHeight, abs: cs.position === 'absolute', grid: !!par && /grid/.test(getComputedStyle(par).display), base: baseOf(el),
      padX: (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0), pad: cs.boxSizing !== 'border-box' ? padOf(cs) : 0, min: parseFloat(cs.minWidth) || 0 };
  }
  function lock(q) {
    var el = q.el, w = Math.max(widthIn(el, q.src, 'ja'), widthIn(el, q.src, 'en'));
    if (stepBtn(q, w)) return;
    // 測った幅は枠・余白込み。content-box の時は、最小の幅から枠・余白を引く
    w = Math.max(w - q.pad, q.min);
    if (w > 0) el.style.minWidth = Math.ceil(w) + 'px';
  }
  // 盤の押ボタンの幅をそろえる(2026-12-07 ユーザーの指示「すべてのボタンは例外なく、可能な限りそろえること」)。
  // 幅は 44・88・132・176px の段だけにし、日本語・英語の字が入る一番狭い段にする。行がはみ出す時だけ、元の幅(字に合わせた最小の幅)に戻す(check)。
  // 画面の切り替え・記録計のデータ・初期条件・緊急停止の大きいボタン、格子のます(並びで幅が決まる)は対象外
  var STEPS = [44, 88, 132, 176], PAD = 4;
  var NOSTEP = '.tabbtn,.tab,[role="tab"],.rec-data-btn,.icbtn,.langbtn,.setbtn,#azBtnC,#tripBtn,#scramBtnA,#scramBtnB,[data-ui]';   // ボタン自身
  var NOSTEP_IN = '.azwell,#simbar,.w7,#w7host,[role="tablist"],[data-ui]';                                                // 入れ物
  function stepBtn(q, full) {
    var el = q.el;
    var board = document.querySelector('#simStage > #app, #simStage > #panel, #simStage > #board');
    if (!board || !board.contains(el) || el.matches(NOSTEP) || el.closest(NOSTEP_IN) || document.body.classList.contains('sim-mobile')) return false;
    if (q.h > 28 || q.abs || q.grid) return false;
    // 左右の余白は 4px にそろえる(余白の違いで START などが 1 段広くならないように)
    full = full - q.padX + 2 * PAD;
    // 入れ物に data-btnstep="88" があれば、その段より狭くしない(同じ欄のボタンをすべて同じ幅にそろえる。2026-12-08 ユーザーの指示「ボタンのサイズが全然揃ってない」)
    var bs = el.closest('[data-btnstep]'), mn = bs ? (+bs.getAttribute('data-btnstep') || 0) : 0;
    var t = 0; for (var i = 0; i < STEPS.length; i++) if (STEPS[i] >= full - 0.5 && STEPS[i] >= mn) { t = STEPS[i]; break; }
    if (!t) return false;
    el.__lb = { w: el.style.width, min: el.style.minWidth, max: el.style.maxWidth, flex: el.style.flex, box: el.style.boxSizing, full: full, base: q.base, t: t, css0: el.style.cssText };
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
  // 銘板(css/ctlsw.css の .pps-npl)は min-width:0 !important なので、ふつうに書いても効かない。効かない時だけ !important で書く
  function setMin(el, v) {
    el.style.minWidth = v;
    if (v && getComputedStyle(el).minWidth !== v) el.style.setProperty('min-width', v, 'important');
  }
  function textRead(el) {
    done.add(el);
    if (el.closest(SKIP)) return;
    var ns = texts(el); if (!ns.length) return;
    var src = ns.map(srcOf);
    if (!src.some(function (t) { return /\S/.test(t); })) return;
    var ja = src.map(function (t) { return renderAs(t, 'ja'); }).join(''), en = src.map(function (t) { return renderAs(t, 'en'); }).join(''),
      ru = src.map(function (t) { return renderAs(t, 'ru'); }).join('');
    var fs = el.__fs, sameFs = !fs || (fs.ja.fontSize === fs.en.fontSize && fs.ja.fontSize === fs.ru.fontSize && fs.ja.letterSpacing === fs.en.letterSpacing && fs.ja.letterSpacing === fs.ru.letterSpacing);
    if (ja === en && ja === ru && sameFs) return;            // 数字など、言葉で変わらない物(字が同じでも、英語の時だけ字が小さい札は測る)
    var cs = getComputedStyle(el);
    if (cs.position === 'absolute' || cs.position === 'fixed') return;   // 置き場所が決まっている物は、まわりを押さない
    if (/pre-wrap|normal/.test(cs.whiteSpace) && el.getClientRects().length > 1) return;   // 折り返している文
    // 親より広くなる物も、まず広げてみる(親が字に合わせて伸びる時は、それで日英がそろう)。はみ出したら下の check で戻す。
    // 前はここで止めていて、日本語の時だけ親(つまみの銘板など)が狭く、英語の時は伸びた親で測るので、言葉で並びが動いていた(2026-12-12)
    // 格子のます(警報の窓など)は、ますの大きさで決まる。ただし名札の列が字に合わせて決まる格子(炉心・燃料・局所出力の .fz)は fzCols で決める(2026-12-12)
    var par = el.parentElement; if (par && /grid/.test(getComputedStyle(par).display)) return;
    return { el: el, src: src, ru: ru !== en, ow: el.offsetWidth, rw: el.getBoundingClientRect().width, disp: cs.display, base: baseOf(el), pad: cs.boxSizing !== 'border-box' ? padOf(cs) : 0, min: parseFloat(cs.minWidth) || 0 };
  }
  function lockText(q) {
    // 札・見出しはロシア語も測る(ボタンと違い、広げても行がはみ出さない時だけ。下の check)
    if (/^T[HD]$/.test(q.el.tagName)) { q.ow = q.el.offsetWidth; q.rw = q.el.getBoundingClientRect().width; }   // 表のますは、左の列を広げた後の幅で決める
    var el = q.el, wje = Math.max(widthIn(el, q.src, 'ja'), widthIn(el, q.src, 'en')), w = Math.max(wje, q.ru ? widthIn(el, q.src, 'ru') : 0);
    if (w < q.ow - 0.5) return;                    // どの言葉の字より箱が広い(大きさが決まっている箱)
    if (q.disp === 'block' && (q.ow || q.rw) > w + 0.5) return;     // 親の幅いっぱいの行は、もう動かない
    // 幅の候補: 日英露の広い方 → 日英の広い方。行がはみ出したら次の候補に下げる(下の check)
    var cands = [w, wje].map(function (x) { return Math.ceil(Math.max(x - q.pad, q.min)); }).filter(function (x, i, a) { return x > 0 && a.indexOf(x) === i; });
    if (!cands.length) return;
    el.__ll = { c: cands, i: 0, disp: el.style.display, min: el.style.minWidth, base: q.base, css0: el.style.cssText };
    if (q.disp === 'inline') { el.style.display = 'inline-block'; el.__ll.disp0 = true; }
    el.style.minWidth = cands[0] + 'px';
    locked.push(el);
    return el;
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
  // はみ出しが増えて見えた時は、この要素の幅を外した時のはみ出しを今の盤で測り直して比べる(2026-12-12)。
  // 前は最初に測った時の量とだけ比べていて、後で別の物(数字の窓など)が親をはみ出させると、関係の無い札まで元に戻し、日英で動いていた
  function rebase(el, L) {
    var cur = el.style.cssText; el.style.cssText = L.css0; L.base = baseOf(el); el.style.cssText = cur;
  }
  function spillsNow(el, L, lv) {
    if (!spills(el, L.base, lv)) return false;
    rebase(el, L);
    return spills(el, L.base, lv);
  }
  function check() {
    lockedBtn = lockedBtn.filter(function (el) { return el.isConnected && el.__lb; });
    [0, 1, 2].forEach(function (lv) {
      lockedBtn.forEach(function (el) {
        var L = el.__lb; if (!L || !spillsNow(el, L, lv)) return;
        var x = anc(el, lv), o1 = x ? over(x) : 0;
        unstep(el);
        // 遠い親のはみ出しは、戻して減った時だけ戻したままにする(別の物のはみ出しで、関係の無いボタンまで戻さない)
        if (lv > 0 && x && over(x) >= o1) { el.__lb = L; L.min0 = el.style.minWidth; el.style.minWidth = L.min; apply(el, L.t); }
      });
    });
    locked = locked.filter(function (el) { return el.isConnected && el.__ll; });
    function setI(el, L, i) {
      L.i = i;
      if (i < L.c.length) { setMin(el, L.c[i] + 'px'); if (L.disp0) el.style.display = 'inline-block'; }
      else { el.style.minWidth = L.min; el.style.display = L.disp; }
    }
    // 近い親から順に。遠い親のはみ出しは、下げて減った時だけ下げたままにする(ボタンと同じ)
    [0, 1, 2].forEach(function (lv) {
      locked.forEach(function (el) {
        var L = el.__ll;
        while (L && L.i < L.c.length && spillsNow(el, L, lv)) {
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
  function jobsOf(q, ls) { var a = []; q.forEach(function (x) { ls.forEach(function (l) { a.push([x.el, x.src, l]); }); }); return a; }
  function scan() {
    var bs = [], ts = [];
    document.querySelectorAll(SEL).forEach(function (el) { if (!done.has(el) && el.getClientRects().length) bs.push(el); });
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
      ts.push(el);
    });
    probe(bs.concat(ts));
    var bq = bs.map(lockRead).filter(Boolean), je = ['ja', 'en'];
    measure(jobsOf(bq, je)); bq.forEach(lock);
    var tq = ts.map(function (el) { return done.has(el) ? null : textRead(el); }).filter(Boolean);
    measure(jobsOf(tq, je).concat(jobsOf(tq.filter(function (q) { return q.ru; }), ['ru'])));
    var wr = tq.map(lockText).filter(Boolean);
    wr.filter(function (el) { return getComputedStyle(el).minWidth !== el.style.minWidth; }).forEach(function (el) { el.style.setProperty('min-width', el.style.minWidth, 'important'); });   // setMin と同じ
    eqLabels();
    fzCols(); npCols();
    check();
  }
  /* 炉心・燃料・局所出力の「名札|窓」の格子(.fz)は、名札の列の幅を日英露の一番広い名札に決める(2026-12-12)。
   * 列を字の幅で決めると、言葉を替えた時に列の幅が変わり、真ん中にそろえた窓が左右に動いていた。
   * 露語まで入れると欄からはみ出す格子は、日英の広い方にする(露語は欄の中で縮む) */
  function fzCols() {
    var root = document.querySelector(ROOT) || document.body;
    root.querySelectorAll('#view-fuel .fz, #view-lfd .fz').forEach(function (fz) {
      if (!fz.getClientRects().length) return;   // 見えていないタブは測れない(測ろうとして入れた写しで見回りがまた動き、毎秒何度も測り直し続けていた)。開いた時に測る
      var labs = fz.querySelectorAll(':scope>.lab'); if (!labs.length) return;
      if (fz.__fzW == null) {
        var wje = 0, wr = 0;
        measure(jobsOf([].map.call(labs, function (l) { return { el: l, src: texts(l).map(srcOf) }; }), ['ja', 'en', 'ru']));
        labs.forEach(function (l) {
          var src = texts(l).map(srcOf);
          wje = Math.max(wje, widthIn(l, src, 'ja'), widthIn(l, src, 'en'));
          wr = Math.max(wr, widthIn(l, src, 'ru'));
        });
        if (!(wje > 0)) return;
        fz.__fzW = [Math.ceil(Math.max(wje, wr)), Math.ceil(wje)];
      }
      var dig = fz.querySelector(':scope>.dig'), dw = dig ? dig.offsetWidth : 140, gap = parseFloat(getComputedStyle(fz).columnGap) || 0;
      var cw = fz.clientWidth, w = fz.__fzW[0] + dw + 3 * gap <= cw ? fz.__fzW[0] : fz.__fzW[1];
      fz.style.setProperty('grid-template-columns', 'minmax(0,1fr) ' + w + 'px ' + dw + 'px minmax(0,1fr)', 'important');
    });
  }
  /* 4〜7号機の「名札|窓」の格子(.fz)と、ループごとの表(.lp3・.lp4)も同じ(2026-12-23)。名札の列ごとに、日英露の一番広い名札の幅に決める。
   * 窓(96px 以上)が入らなくなる格子は、日英の広い方にする */
  function npCols() {
    var root = document.querySelector(ROOT) || document.body;
    var gs = [].filter.call(root.querySelectorAll('.b7v .fz,.b7v .lp3,.c8v .fz,.c8v .lp3,.c8v .lp4'), function (g) { return !g.__npW && g.getClientRects().length; }), all3 = ['ja', 'en', 'ru'];
    var lab3 = function (l) { return { el: l, src: texts(l).map(srcOf) }; };
    measure(jobsOf([].concat.apply([], gs.map(function (g) { return [].filter.call(g.children, function (l) { return l.classList.contains('lab'); }).map(lab3); })), all3));
    root.querySelectorAll('.b7v .fz,.b7v .lp3,.c8v .fz,.c8v .lp3,.c8v .lp4').forEach(function (g) {
      if (!g.getClientRects().length) return;
      var fz = g.classList.contains('fz'), n = fz ? 4 : g.classList.contains('lp4') ? 5 : 4;
      if (!g.__npW) {
        var all = [], je = [];
        [].forEach.call(g.children, function (l, i) {
          var c = i % n; if (!l.classList.contains('lab') || !(fz ? c % 2 === 0 : c === 0)) return;
          var src = texts(l).map(srcOf), a = Math.max(widthIn(l, src, 'ja'), widthIn(l, src, 'en'));
          je[c] = Math.max(je[c] || 0, a); all[c] = Math.max(all[c] || 0, a, widthIn(l, src, 'ru'));
        });
        if (!(je[0] > 0)) return;
        g.__npW = [all, je];
      }
      var gap = parseFloat(getComputedStyle(g).columnGap) || 0;
      function tot(w) { return (w[0] || 0) + (w[2] || 0) + (fz ? 2 * 96 : (n - 1) * 60) + (n - 1) * gap; }
      var w = tot(g.__npW[0]) <= g.clientWidth ? g.__npW[0] : g.__npW[1];
      g.style.gridTemplateColumns = fz ? Math.ceil(w[0]) + 'px minmax(0,1fr) ' + (w[2] ? Math.ceil(w[2]) + 'px' : 'auto') + ' minmax(0,1fr)' : Math.ceil(w[0]) + 'px repeat(' + (n - 1) + ',minmax(0,1fr))';
    });
    // 横に並ぶ 名札+窓・名札+灯・名札+ボタン の名札も、日英露の一番広い幅を空けておく
    var ls = [];
    root.querySelectorAll('.b7v .kv4>.lab,.b7v .kvc .kv>.lab,.b7v .grow,.c8v .kv4>.lab,.c8v .kvc .kv>.lab,.c8v .lab:has(+.brow.b3)').forEach(function (l) {
      if (l.__npW || !l.getClientRects().length) return; l.__npW = 1;
      if (l.classList.contains('grow')) { l = l.previousElementSibling; if (!l || !l.classList.contains('lab')) return; }
      var q = lab3(l); if (q.src.length) ls.push(q);
    });
    measure(jobsOf(ls, all3));
    ls.forEach(function (q) { q.el.style.minWidth = Math.ceil(Math.max(widthIn(q.el, q.src, 'ja'), widthIn(q.el, q.src, 'en'), widthIn(q.el, q.src, 'ru'))) + 'px'; });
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
    var gs = []; groups.forEach(function (ls) { if (ls.length > 1) gs.push(ls); });
    // 前にそろえた後で lockText が書き換えていたら、それを元の幅として覚え直す
    gs.forEach(function (ls) { ls.forEach(function (l) { if (l.__eq0 == null || l.style.minWidth !== l.__eqSet) l.__eq0 = l.style.minWidth; l.style.minWidth = l.__eq0; }); });
    var R = gs.map(function (ls) {
      var m = 0; ls.forEach(function (l) { m = Math.max(m, l.offsetWidth); });
      return ls.map(function (l) { var cs = getComputedStyle(l); return m - (cs.boxSizing !== 'border-box' ? padOf(cs) : 0); });
    });
    gs.forEach(function (ls, k) { ls.forEach(function (l, i) { l.style.minWidth = R[k][i] + 'px'; l.__eqSet = l.style.minWidth; l.style.flexShrink = '0'; }); });
  }
  var t = 0;
  function soon(ms) { if (!t) t = setTimeout(function () { t = 0; scan(); }, ms); }   // 盤は毎回書き換わるので、待ち続けにならないよう間引くだけにする
  /* 字の形(フォント)が全部読み込まれてから測る(2026-12-12)。前は、今の言葉で使っていない字の形(英語の画面の時の日本語の太字など)が
   * まだ読み込まれていないまま代わりの字体で測っていて、日本語で開いた時と英語で開いた時で決まる幅が違い、札・ボタンが動いていた。
   * ページで使う字の形をすべて先に読み込み、その後で 1 回目を測る(読み込めない時も 2.5 秒で測る) */
  var ready = false;
  function begin() { if (ready) return; ready = true; scan(); setTimeout(scan, 1200); }
  var scan0 = scan;
  scan = function () { if (ready) scan0(); };
  try {
    var faces = document.fonts ? Array.prototype.slice.call(document.fonts) : [];
    Promise.all(faces.map(function (f) { return f.load().catch(function () {}); })).then(function () { return document.fonts.ready; }).then(begin, begin);
  } catch (e) { begin(); }
  setTimeout(begin, 2500);
  document.addEventListener('click', function () { soon(60); }, true);   // 画面・窓を開いた時に、出てきたボタンを測る
  PPPut.watch('*:not(br)', 200, function () { scan(); });   // 数字の書き換えだけの時は 1 秒に 1 回(js/put.js)
  window.PPSLangLock = { scan: function () { scan(); } };
})();
