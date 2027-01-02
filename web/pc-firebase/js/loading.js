/* 読み込み画面(2027-01-02 ユーザーの指示「真っ黒な画面で急に出てきたりはだめ」。全ゲームで同じ 1 枚)。
 * 見た目は index.html の <style> にある。ほかの js より先に読む(時計とタイマーは、包まれる前の物を使う)。
 *  - 起動: 部品(js・css)を読んだ数で棒が進み、メニューと、見えている絵がそろったら、消えて切り替わる
 *  - ゲームを始める時: app.js の startMatch・resume・render が LD.start() を呼ぶ。盤が描けて絵がそろったら消える
 * 出ている間(LD.on)は、app.js の modalPause() が真になり、ひとりの対局の時計・CPU・配る動きは止まっている(通信対戦は止めない)。 */
'use strict';
const LD = (() => {
  const el = document.getElementById('ld'), root = document.documentElement;
  const later = window.setTimeout.bind(window), now = performance.now.bind(performance);
  const none = { on: false, start() {}, end() {}, booted() {}, after(f) { f(); } };
  if (!el || /[?&]demo=1(?:&|$)/.test(location.search)) { if (el) el.remove(); root.classList.remove('ld'); return none; } // ルール説明の中の盤では出さない
  { const n = document.title.match(/\d+/); if (n) el.querySelector('i').textContent = n[0]; }
  const MIN = 600, CAP = 12000, PLAY = /^(play|slidePlay|minePlay|extraPlay|wolfPlay|bunyoPlay|pakurisPlay)$/;
  let t0 = 0, boot = true, up = false, run = 0, prog = 0, waits = [], urls = null, faces = null;
  const bar = (p) => { prog = Math.max(prog, Math.min(1, p)); el.style.setProperty('--p', prog.toFixed(3)); };

  // ---- 起動: js と css を読んだ数
  let got = 0;
  const count = (e) => { if (/^(SCRIPT|LINK)$/.test(e.target.tagName)) { got++; const n = document.querySelectorAll('script[src],link[rel=stylesheet]').length; if (boot) bar(.9 * got / Math.max(n, 40)); } };
  document.addEventListener('load', count, true); document.addEventListener('error', count, true);

  // ---- 見えている絵(img と背景)がそろったか
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth; };
  function pictures() {
    const app = document.getElementById('app'); if (!app) return { n: 0, left: 0 };
    let n = 0, left = 0;
    for (const i of app.querySelectorAll('img')) if (seen(i)) { n++; if (!i.complete) left++; }
    if (!urls) {
      urls = new Map();
      for (const e of [...app.querySelectorAll('*')].slice(0, 900)) {
        for (const m of getComputedStyle(e).backgroundImage.matchAll(/url\("(?!data:)([^"]+)"\)/g)) if (!urls.has(m[1])) { const i = new Image(); urls.set(m[1], i); i.src = m[1]; }
      }
    }
    for (const i of urls.values()) { n++; if (!i.complete) left++; }
    return { n, left };
  }
  // 盤が描けたか。立体の盤は、場面の用意(t.ok)ができて 2 コマ目から
  let frames = 0;
  function board() {
    if (S.screen !== 'play') return true;
    const w = document.getElementById('boardwrap'); if (!view || !w || !w.firstElementChild || w.querySelector('.t3view.wait')) return false;
    if (!w.querySelector('.t3view')) return true;
    const t = window.T3D && T3D.core && T3D.core.current(); return !t || t.ok;
  }
  const ready = () => {
    try {
      if (boot && !up) return false;
      if (!boot && !PLAY.test(S.screen)) return false;
      if (!board()) { frames = 0; return false; }
      if (!boot) bar(.6);
      const p = pictures(); bar(.6 + .35 * (p.n ? 1 - p.left / p.n : 1)); if (p.left) { frames = 0; return false; }
      // 今の画面が使う字だけを待つ(後から先読みする字は待たない)
      if (!faces) faces = [...document.fonts].filter((f) => f.status === 'loading');
      if (faces.some((f) => f.status === 'loading')) return false;
      return ++frames >= 3;
    } catch (e) { return false; }
  };
  function watch(id) {
    if (id !== run || !api.on) return;
    const t = now() - t0;
    if ((t >= MIN && ready()) || t > (boot && !up ? 60000 : CAP)) return end();
    later(() => watch(id), 40);
  }
  function end() {
    if (!api.on) return;
    bar(1); run++; const id = run;
    later(() => { if (id !== run) return;
      api.on = false; boot = false; root.classList.remove('ld'); el.classList.remove('in'); el.classList.add('out');
      later(() => { if (id === run) el.classList.remove('on', 'out'); }, 320);
      const w = waits; waits = []; for (const f of w) try { f(); } catch (e) { console.error(e); }
    }, 180);
  }
  // 前の画面の写しを下に敷いて、その上にふわっと出す(中身が先に変わっても、切り替わりが見えない)
  function ghost() {
    const app = document.getElementById('app'); if (!app || !app.firstElementChild) return;
    const g = app.cloneNode(true); g.id = 'ldghost'; g.setAttribute('aria-hidden', 'true'); g.inert = true;
    g.style.cssText = 'position:fixed;inset:0;z-index:2147482999;pointer-events:none';
    for (const e of g.querySelectorAll('[id]')) e.removeAttribute('id');
    const a = app.querySelectorAll('.main,.setupbody'), b = g.querySelectorAll('.main,.setupbody');
    document.body.append(g); a.forEach((e, i) => { if (b[i]) b[i].scrollTop = e.scrollTop; });
    later(() => g.remove(), 200);
  }
  const api = {
    on: true,
    start() {
      if (api.on) return;
      api.on = true; boot = false; run++; prog = 0; frames = 0; urls = faces = null; t0 = now();
      el.style.setProperty('--p', '0'); ghost(); el.classList.remove('out'); el.classList.add('on', 'in');
      later(() => bar(.25), 60); watch(run);
    },
    end,
    /** 起動が済んだ(app.js)。見えている絵を待ってから消す */
    booted() { up = true; },
    /** 読み込み画面が消え始めてから f を呼ぶ。出ていなければすぐ */
    after(f) { if (api.on) waits.push(f); else f(); },
  };
  // 出ている間は、後ろのボタンをキーで押させない
  for (const k of ['keydown', 'keyup', 'keypress']) addEventListener(k, (e) => { if (api.on && !/^F\d+$/.test(e.key)) { e.stopImmediatePropagation(); if (!e.ctrlKey && !e.metaKey) e.preventDefault(); } }, true);
  watch(run);
  return api;
})();
