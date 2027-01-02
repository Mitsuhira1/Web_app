/* 号機の画面を、メニューのページの中で開く(2026-12-12 ユーザーの指示「あそび箱みたいに、読み込みを挟まずにスムーズに遊べるようにしたい」)。
 * 前は「起動」でページごと移っていたので、毎回 60 ほどのファイルの読み込みと、盤を組み立てる間の白い画面があった。
 * いまは、メニューで選んでいる号機・初期条件・難易度の画面を、裏の見えない枠(iframe)に先に読み込んでおき、
 * 「起動」ではその枠を見せるだけにする。先読みの間は、模擬を止めておく(js/reveal.js が requestAnimationFrame・setInterval を預かる)ので、
 * 模擬は見せるまで進まない(模擬時間・故障・シナリオは見せた時から始まる)。
 * - 盤の「メニュー」(#menuBtn)は、枠を閉じてメニューに戻す(ページは読み直さない)。
 * - ブラウザの「戻る」でもメニューに戻る。読み直し(F5)では同じ号機を開き直す(?play=)。
 * - マルチプレイで起動する時は、今までどおりページごと移る(メニューの部屋の接続と二重にならないように)。
 * - 号機のページを直接開いた時(枠の外)は、今までどおり動く。メニューの外で使う物は無い。 */
(function () {
  'use strict';
  var host = null;        // 枠を入れる箱
  var frame = null;       // いまの枠(先読み・表示中)
  var frameUrl = '';      // 枠に読ませた URL(メニューの選択から作った物)
  var shown = false;      // 「起動」を押した後(読み込みの窓を出している間も true)
  var live = false;       // 盤を見せて、模擬を動かしている
  var preT = 0;
  var app = null;
  var menuTitle = '';

  function abs(u) { try { return new URL(u, location.href).href; } catch (e) { return u; } }

  function ensureHost() {
    if (host) return host;
    host = document.createElement('div');
    host.id = 'playHost';
    document.body.appendChild(host);
    app = document.getElementById('app');
    return host;
  }

  function dropFrame() {
    if (!frame) return;
    try { frame.src = 'about:blank'; } catch (e) {}
    if (frame.parentNode) frame.parentNode.removeChild(frame);
    frame = null; frameUrl = '';
  }

  // 枠の中の盤の「メニュー」は、枠を閉じるだけにする(枠の中でメニューのページを開かない)
  function hookFrame(f) {
    f.addEventListener('load', function () {
      var w, d;
      try { w = f.contentWindow; d = f.contentDocument; } catch (e) { return; }
      if (!d || !w || w.location.href === 'about:blank') return;
      d.addEventListener('click', function (ev) {
        var b = ev.target && ev.target.closest && ev.target.closest('#menuBtn');
        if (!b) return;
        ev.preventDefault(); ev.stopImmediatePropagation();
        back();
      }, true);
      if (shown && f === frame && d.title) document.title = d.title;
    });
  }

  function makeFrame(url) {
    ensureHost();
    var f = document.createElement('iframe');
    f.className = 'play-frame';
    f.setAttribute('title', '');
    f.setAttribute('allow', 'fullscreen; autoplay');
    f.setAttribute('allowfullscreen', '');
    // src は枠を置く前に入れる(置いた後に変えると、ブラウザの「戻る」の履歴が増える)
    f.src = url;
    hookFrame(f);
    host.appendChild(f);
    return f;
  }

  /* メニューの選択が変わった時に呼ぶ。少し待ってから、裏の枠に先読みする */
  function preload(url) {
    if (shown) return;
    clearTimeout(preT);
    if (!url) return;
    try { if (navigator.connection && navigator.connection.saveData) return; } catch (e) {}
    url = abs(url);
    if (frame && frameUrl === url) return;
    preT = setTimeout(function () {
      if (shown || document.hidden) return;
      if (frame && frameUrl === url) return;
      dropFrame();
      frame = makeFrame(url);
      frameUrl = url;
    }, 700);
  }

  function show(pushHist) {
    shown = true;
    clearTimeout(preT);
    ensureHost();
    menuTitle = document.title;
    try { if (frame.contentDocument && frame.contentDocument.title) document.title = frame.contentDocument.title; } catch (e) {}
    if (pushHist) {
      try { history.pushState({ ppsPlay: frameUrl }, '', location.pathname + '?play=' + encodeURIComponent(frameUrl)); } catch (e) {}
    }
    try {
      var w = frame.contentWindow;
      // 音は、ブラウザの決まりで、押した操作の中でしか始められない。「起動」を押したこの時に、盤の音を用意する
      // (前は盤の中を一度クリックするまで鳴らなかった。2026-12-12 ユーザーの指摘)
      if (w.PPSSound && w.PPSSound.unlock) w.PPSSound.unlock();
    } catch (e) {}
    waitFrame(frame);
  }

  /* 盤ができるまで、メニューを残したまま読み込みの窓(js/loadwin.js)を出し、できたらなめらかに盤へ切り替える(2027-01-02)。
   * 模擬は、盤を見せる時に動かし始める */
  var MIN = 700, CAP = 35000;
  function waitFrame(f) {
    var PL = window.PPSLoad, a = (window.PPSMenu && window.PPSMenu.describe && window.PPSMenu.describe(frameUrl)) || ['', ''];
    try { document.activeElement.blur(); } catch (e) {}
    if (PL) PL.open(a[0], a[1], function () { return f.contentWindow; }, frameUrl);
    var t0 = performance.now();
    (function poll() {
      if (!shown || f !== frame || live) return;
      var w = null, d = null, ok = false, t = performance.now() - t0;
      try { w = f.contentWindow; d = f.contentDocument; ok = w.location.href !== 'about:blank' && d.readyState !== 'loading' && !!d.body && !d.documentElement.classList.contains('pps-loading'); } catch (e) { ok = true; }
      if (!(ok && t >= MIN) && t < CAP) { setTimeout(poll, 40); return; }
      live = true;
      try {
        if (w.__ppsRelease) w.__ppsRelease();
        if (w.PPSSound && w.PPSSound.unlock) w.PPSSound.unlock();
        w.dispatchEvent(new Event('resize'));
      } catch (e) {}
      // 動き始めの数コマ(数字・記録計の最初の描き)が済んでから見せる
      setTimeout(function () {
        if (!shown || f !== frame) return;
        host.classList.add('on');
        if (PL) PL.close();
        try { w.focus(); } catch (e) {}
        setTimeout(function () { if (shown && f === frame && app) app.style.display = 'none'; }, 320);
      }, 120);
    })();
  }

  /* 「起動」: 先読みしてあればそれを見せる。無ければ今読み込んで見せる */
  function launch(url, pushHist) {
    url = abs(url);
    if (!frame || frameUrl !== url) {
      dropFrame();
      frame = makeFrame(url);
      frameUrl = url;
    }
    show(pushHist !== false);
  }

  /* メニューへ戻る: 枠を消して(模擬・音も止まる)、メニューを見せる */
  function back(fromPop) {
    if (!shown) return;
    shown = live = false;
    dropFrame();
    if (window.PPSLoad) window.PPSLoad.close();
    if (host) host.classList.remove('on');
    if (app) app.style.display = '';
    if (menuTitle) document.title = menuTitle;
    if (!fromPop) {
      try { history.replaceState(null, '', location.pathname); } catch (e) {}
    }
    if (window.PPSMenu && window.PPSMenu.onReturn) window.PPSMenu.onReturn();
  }

  window.addEventListener('popstate', function (e) {
    var st = e.state;
    if (st && st.ppsPlay) { if (!shown) launch(st.ppsPlay, false); }
    else if (shown) back(true);
  });

  // 読み直し(F5)で号機の画面だった時は、そのまま開き直す
  function resume() {
    var p = null;
    try { p = new URLSearchParams(location.search).get('play'); } catch (e) {}
    if (!p) return false;
    var u;
    try { u = new URL(p, location.href); } catch (e) { return false; }
    if (u.origin !== location.origin) return false;   // ほかのサイトは開かない
    try { history.replaceState({ ppsPlay: u.href }, '', location.href); } catch (e) {}
    launch(u.href, false);
    return true;
  }

  // 枠の中のページが「止めておくか」を聞く(js/reveal.js)。見せていない先読みの枠だけ止める
  function isHeld(w) { return !!frame && !live && frame.contentWindow === w; }

  window.PPSPlayHost = { isHeld: isHeld, preload: preload, launch: launch, back: back, resume: resume, isShown: function () { return shown; } };
})();
