/* 駒・札が取られる/集まる動きの共通部品(2026-12-28)。どのゲームも同じ考え方で動かす:
   持ち上がる → 弧を描いて飛ぶ → 着いて 1 回小さく弾む。途中で止まらず、着いた所の大きさ・場所にぴったり合う(戻る・飛ぶが無い) */
window.FLY = (() => {
  const N = 20, W = 'cubic-bezier(.33,0,.4,1)';
  const holdWC = (el, a, v = 'transform') => {
    if (!el._wc) { el._wc0 = el.style.willChange; el.style.willChange = v; }
    el._wc = (el._wc || 0) + 1;
    const off = () => { if (--el._wc <= 0) { el._wc = 0; el.style.willChange = el._wc0 || ''; } };
    a.finished.then(off, off);
  };
  // t = 0〜1 の間の (進み 0〜1, 高さ 0〜1)。終わりの 24% は、着いてからの小さい弾み
  const step = (t, bounce) => { const e = bounce ? .76 : 1; if (t < e) { const k = t / e, s = k * k * (3 - 2 * k) * .5 + k * .5; return [s, 4 * k * (1 - k)]; } const k = (t - e) / (1 - e); return [1, bounce * 4 * k * (1 - k)]; };
  // el(着いた所に置いてある HTML の物)を、from(画面の四角)から飛ばす。h = 弧の高さ(画面 px)
  function arc(el, from, A, o = {}) {
    if (!el || !from || A.reduce) return 0;
    const { ms = 420, h = null, delay = 0, spin = 0, bounce = .1, grow = .16, size = true, org = '50% 50%' } = o;
    const to = o.to || el.getBoundingClientRect(), z = o.z || to.width / (el.offsetWidth || el.clientWidth || to.width) || 1;
    const dx = (from.left + from.width / 2 - to.left - to.width / 2) / z, dy = (from.top + from.height / 2 - to.top - to.height / 2) / z, s0 = size && from.width ? from.width / to.width : 1;
    const H = (h == null ? Math.min(120, 26 + Math.hypot(dx, dy) * z * .28) : h) / z, fr = [];
    for (let k = 0; k <= N; k++) { const t = k / N, [p, u] = step(t, bounce); fr.push({ transform: `translate3d(${(dx * (1 - p)).toFixed(2)}px,${(dy * (1 - p) - H * u).toFixed(2)}px,0) rotate(${(spin * (1 - p)).toFixed(1)}deg) scale(${((s0 + (1 - s0) * p) * (1 + grow * u)).toFixed(4)})`, offset: t }); }
    el.style.transformOrigin = org;
    const a = el.animate(fr, { duration: ms * A.speed, delay: delay * A.speed, fill: 'backwards' });
    holdWC(el, a);
    const zi = el.style.zIndex; el.style.zIndex = 9; a.finished.then(() => { el.style.zIndex = zi; }, () => {});
    A.anim(delay + ms + 40); return delay + ms * (bounce ? .76 : 1);
  }
  // SVG の駒 el(着いた所に描いてある)を、from [x, y] から to [x, y] へ飛ばす。長さは SVG の単位
  function svg(el, from, to, A, o = {}) {
    if (!el || A.reduce) return 0;
    const { ms = 420, h = 8, delay = 0, bounce = .1, grow = .3 } = o, dx = from[0] - to[0], dy = from[1] - to[1], fr = [];
    for (let k = 0; k <= N; k++) { const t = k / N, [p, u] = step(t, bounce); fr.push({ transform: `translate(${(dx * (1 - p)).toFixed(3)}px,${(dy * (1 - p) - h * u).toFixed(3)}px) scale(${(1 + grow * u).toFixed(3)})`, offset: t }); }
    el.style.transformBox = 'fill-box'; el.style.transformOrigin = 'center';
    el.animate(fr, { duration: ms * A.speed, delay: delay * A.speed, fill: 'backwards' });
    A.anim(delay + ms + 40); return delay + ms * (bounce ? .76 : 1);
  }
  // 今ある札 els を 1 つにそろえてから、to(画面の四角)へ持って行く。done は全部着いた後
  function gather(els, to, A, o = {}) {
    els = els.filter(Boolean); if (!els.length || !to) return 0;
    const { delay = 0, meet = 200, ms = 300, small = .42, stay = false } = o;
    // 飛んでいる途中の札の場所を測らないように、集まり始める時に測る
    if (delay) { setTimeout(() => gather(els.filter((e) => e.isConnected), to, A, { ...o, delay: 0 }), delay * A.speed); A.anim(delay + meet + ms + 40); return delay + meet + ms; }
    // 先に全要素を測ってからスタイルを書く(ループ内の強制レイアウトを防ぐ)
    const info = els.map((el) => {
      const r = el.getBoundingClientRect(), z = (el._fly && el._fly.z) || r.width / (el.offsetWidth || r.width) || 1;
      const needRel = !el.style.position && getComputedStyle(el).position === 'static';
      return { el, r, z, needRel };
    });
    const cx = info.reduce((s, q) => s + q.r.left + q.r.width / 2, 0) / info.length, cy = info.reduce((s, q) => s + q.r.top + q.r.height / 2, 0) / info.length, T = meet + ms;
    info.forEach(({ el, r, z, needRel }, k) => {
      const mx = (cx - r.left - r.width / 2 + (k - (info.length - 1) / 2) * r.width * .16) / z, my = (cy - r.top - r.height / 2) / z;
      const tx = (to.left + to.width / 2 - r.left - r.width / 2) / z, ty = (to.top + to.height / 2 - r.top - r.height / 2) / z;
      el.style.zIndex = 8 + k; if (needRel) el.style.position = 'relative';
      const a = el.animate([{ transform: 'translate3d(0,0,0)', opacity: 1, easing: W }, { transform: `translate3d(${mx.toFixed(2)}px,${my.toFixed(2)}px,0) rotate(${(k - (info.length - 1) / 2) * 5}deg)`, opacity: 1, offset: meet / T, easing: 'cubic-bezier(.5,0,.75,.6)' }, { opacity: 1, offset: .9 }, { transform: `translate3d(${tx.toFixed(2)}px,${ty.toFixed(2)}px,0) scale(${small})`, opacity: stay ? 1 : 0 }], { duration: T * A.speed, fill: 'both' });
      holdWC(el, a, 'transform, opacity');
    });
    A.anim(T + 40); return T;
  }
  // 写し d を、画面の四角 stops[0].r から順に運ぶ。stops = [{ r, t: その場所に着く時刻(ms) }]。同じ場所が続く間は止まっている
  function route(d, stops, A, { delay = 0, fade = false } = {}) {
    const cached = d._fly && !d.getAnimations().length ? d._fly : null;
    const b = cached ? cached.r : d.getBoundingClientRect(), z = cached ? cached.z : (b.width / (d.offsetWidth || b.width) || 1), T = stops[stops.length - 1].t || 1, cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    const at = (r) => ({ x: (r.left + r.width / 2 - cx) / z, y: (r.top + r.height / 2 - cy) / z, s: r.width ? r.width / b.width : 1 });
    const tf = (q, up = 0) => `translate3d(${q.x.toFixed(2)}px,${(q.y - up).toFixed(2)}px,0) scale(${q.s.toFixed(4)})`, fr = [];
    stops.forEach((s, k) => {
      const q = at(s.r); fr.push({ transform: tf(q), offset: s.t / T, easing: W });
      const n = stops[k + 1]; if (!n) return; const w = at(n.r), L = Math.hypot(w.x - q.x, w.y - q.y);
      if (L > 2) fr[fr.length - 1].easing = 'cubic-bezier(.35,0,.25,1)';
    });
    if (fade) { fr[fr.length - 1].opacity = 0; fr[fr.length - 2].opacity = 1; }
    const a = d.animate(fr, { duration: T * A.speed, delay: delay * A.speed, fill: 'both' }); holdWC(d, a, fade ? 'transform, opacity' : 'transform'); A.anim(delay + T + 40); return a;
  }
  // 写しの札を、裏(back)から表へ返す(ms の間に)。front は写しの中の表の札
  function open(d, back, A, { delay = 0, ms = 300 } = {}) {
    const f = d.firstElementChild, k = document.createElement('div'); k.innerHTML = back; const e = k.firstElementChild; e.style.position = 'absolute'; e.style.inset = '0'; d.append(e);
    f.animate([{ transform: 'scaleX(0) translateZ(0)' }, { transform: 'scaleX(0) translateZ(0)', offset: .5, easing: 'ease-out' }, { transform: 'scaleX(1) translateZ(0)' }], { duration: ms * A.speed, delay: delay * A.speed, fill: 'both' });
    e.animate([{ transform: 'scaleX(1) translateZ(0)', easing: 'ease-in' }, { transform: 'scaleX(0) translateZ(0)', offset: .5 }, { transform: 'scaleX(0) translateZ(0)' }], { duration: ms * A.speed, delay: delay * A.speed, fill: 'both' });
  }
  // 画面の四角 r の所に、el の写しを置く(もとの物は描き直しで消えるため)。置く先は scene(拡大縮小があってもよい)
  function copy(scene, html, r, scBox = null) {
    const s = scBox ? scBox.s : scene.getBoundingClientRect(), z = scBox ? scBox.z : (s.width / (scene.offsetWidth || s.width) || 1), d = document.createElement('div');
    d.className = 'fly-copy'; d.style.cssText = `--cw:${r.width / z}px;position:absolute;left:${(r.left - s.left) / z}px;top:${(r.top - s.top) / z}px;width:${r.width / z}px;height:${r.height / z}px;z-index:7;pointer-events:none`; d.innerHTML = html; d._fly = { r, z }; scene.append(d); return d;
  }
  return { arc, svg, gather, route, open, copy };
})();
