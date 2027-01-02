// 場面の切り替わりを 1 コマで終わらせない(2027-01-02 ユーザーの指示「ワンフレームで場面が変わることがないか」)。
// 前の画面を上に残して、薄れさせながら次の画面を見せる。
//   SOFT.hold()      … 次の画面を作る前に呼ぶ。立体の盤などの絵(canvas)を写しに替えて、片付けられても消えないようにする
//   SOFT.leave(app)  … app の中身を「去る画面」へ移す(この後 app.innerHTML を入れ替える)。SOFT.ready() … 次の盤が描けた
//   SOFT.bye(el)     … 窓など 1 つの物を、その場で薄れさせてから外す。SOFT.ghost(el) … 隠す前に、写しを置いて薄れさせる
//   SOFT.before(el) / SOFT.after(k) … 盤を描き直す前と後。前と比べて、消えた物・現れた物・場所の変わった物を、1 コマで替えずに薄れ・滑りでつなぐ
// 「動きを減らす」「軽量」・ルール説明の動画では、何もしない(今までどおりすぐ替わる)。
(() => {
  const MS = 240, MS_BYE = 150;
  const on = () => { const c = document.documentElement.classList; return !c.contains('reduce') && !c.contains('lite') && !window.__DEMO__ && !document.hidden; };
  let held = false, n = 0;
  // 去る画面が残っている間は、探し物(querySelector など)に引っかからないようにする(同じ id の部品が 2 つあるため)
  const gone = (e) => e.closest('.sgone');
  const hide = () => {
    if (n++) return; const P = Document.prototype;
    document.querySelectorAll = (s) => { const L = P.querySelectorAll.call(document, s); for (const e of L) if (gone(e)) return [...L].filter((x) => !gone(x)); return L; };
    document.querySelector = (s) => { const e = P.querySelector.call(document, s); return !e || !gone(e) ? e : [...P.querySelectorAll.call(document, s)].find((x) => !gone(x)) || null; };
    document.getElementById = (s) => { const e = P.getElementById.call(document, s); return !e || !gone(e) ? e : document.querySelector('#' + CSS.escape(s)); };
  };
  const show = () => { if (--n > 0) return; n = 0; delete document.querySelectorAll; delete document.querySelector; delete document.getElementById; };
  const copy = (c) => { // 絵の写し(大きさ・class はそのまま)
    const r = c.getBoundingClientRect(); if (!c.width || !c.height || !r.width || !r.height || !c.isConnected) return;
    const k = Math.min(1, 1600 / c.width), d = document.createElement('canvas'); d.width = Math.round(c.width * k); d.height = Math.round(c.height * k); d.className = c.className; d.style.cssText = c.style.cssText; d.dataset.copy = '1';
    try { d.getContext('2d').drawImage(c, 0, 0, d.width, d.height); } catch (e) { return; } c.before(d); c.remove();
  };
  const scrolls = (root) => [...root.querySelectorAll('*')].filter((e) => e.scrollTop || e.scrollLeft).map((e) => [e, e.scrollTop, e.scrollLeft]);
  /** g を薄れさせてから外す。wait = true の間は薄れ始めない(次の盤ができるまで前の画面を見せておく) */
  const fade = (g, ms, end, wait, from = 1) => {
    hide(); let t = 0, a = null, off = false;
    const fin = () => { if (off) return; off = true; clearTimeout(t); g.remove(); show(); if (end) end(); };
    const go = () => { if (off || a) return; clearTimeout(t); a = g.animate([{ opacity: from }, { opacity: 0 }], { id: 'soft', duration: ms, easing: 'ease-in-out', fill: 'forwards' }); a.onfinish = fin; t = setTimeout(fin, ms * 3 + 400); };
    // コマが滑らかに出るようになってから始める(立体の盤の最初の 1 枚は用意に時間がかかり、その間に薄れ終わって 1 コマで替わって見えた)
    let prev = 0, ok = 0, c = 0, run = false; const look = (now) => { if (off || a) return; ok = prev && now - prev < 45 ? ok + 1 : 0; prev = now; if (ok >= 2 || ++c > 14) go(); else requestAnimationFrame(look); };
    const soon = () => { if (run || off) return; run = true; clearTimeout(t); requestAnimationFrame(look); };
    if (wait === 'page') soon(); else if (wait) t = setTimeout(soon, 5000); else go();
    return { fin, soon };
  };
  const keep = (el, f) => { const sc = scrolls(el); f(); for (const [e, x, y] of sc) { e.scrollTop = x; e.scrollLeft = y; } };
  // カットインの帯は、移すと動きが最初からになるので、今の姿のまま止めてから移す
  const still = (o) => { if (!o || !o.firstElementChild) return; const L = [...o.querySelectorAll('*')].map((e) => { const c = getComputedStyle(e); return [e, c.transform, c.translate, c.scale, c.rotate, c.opacity, c.clipPath]; }); for (const [e, t, l, s, r, a, c] of L) { e.getAnimations().forEach((x) => x.cancel()); Object.assign(e.style, { animation: 'none', transition: 'none', transform: t, translate: l, scale: s, rotate: r, opacity: a, clipPath: c }); } };
  const mark = (g) => { g.classList.add('sgone'); g.setAttribute('aria-hidden', 'true'); g.inert = true; return g; };
  // 見比べる部品: いちばん外の「小さい物」(札・名札・数など)。大きい入れ物は、中へ入って見る
  const units = (root, R) => { const o = [], box = o.box = [], lim = R.width * R.height * .05; let n = 0; const walk = (p) => { for (const e of p.children) { if (e.classList.contains('t3b') || e.classList.contains('pl') || e.classList.contains('mp-pl')) continue; /* プレイヤーの札は plates の方で。ここでも動かすと、色が跳ぶ */ if (++n > 700) return false; const r = e.getBoundingClientRect(); if (!r.width || !r.height) { if (e.firstElementChild && !(e instanceof SVGElement) && walk(e) === false) return false; continue; } if (!e.firstElementChild || e instanceof SVGElement || r.width * r.height < lim || e.matches('button,[data-cc]')) { const c = getComputedStyle(e); o.push({ e, x: r.left, y: r.top, w: r.width, h: r.height, o: +c.opacity, f: c.filter, no: c.visibility === 'hidden', so: solidC(e, c), ab: c.position === 'absolute' }); } else { const c = getComputedStyle(e); box.push({ e, x: r.left, y: r.top, w: r.width, h: r.height, o: +c.opacity, f: c.filter, b: c.borderTopColor, s: c.boxShadow, g: c.backgroundColor, bw: parseFloat(c.borderTopWidth), ab: c.position === 'absolute' }); if (walk(e) === false) return false; } } return true; }; return walk(root) === false ? null : o; };
  // 同じ物かどうかの印: 札は番号、ほかは形の名前と番号の印(data-…)
  const ident = (e) => { if (e.dataset.cc != null) return 'c' + e.dataset.cc; let s = e.tagName + '.' + (e.classList[0] || ''); for (const k in e.dataset) s += `|${k}=${e.dataset[k]}`; return s; };
  const same = (e) => (e.dataset.cc != null ? 'c' + e.dataset.cc : e.tagName + '|' + e.className + '|' + e.textContent.trim().slice(0, 60)); // 場所が変わった物を見つける時は、字と状態まで見る
  // 見た目が同じか。空白・動きの途中の印・見た目に出ない属性(番号・読み上げの名前など)の違いは、同じとみなす(同じ物を薄れさせて入れ替えると、重いだけで何も変わらない)
  const PASSING = /^(|cj|turning-card|new|tap)$/, HIDDEN = /^(class|style|id|data-.*|aria-(label|hidden|disabled)|tabindex|title)$/;
  const cls = (e) => (e.getAttribute('class') || '').split(/\s+/).filter((c) => !PASSING.test(c)).sort().join(' ');
  const css = (e) => (e.getAttribute('style') || '').split(';').map((x) => x.replace(/\s/g, '')).filter((x) => x && !/^(will-change|z-index|visibility|animation)/.test(x)).sort().join(';');
  const alike = (a, b) => {
    if (a.isEqualNode(b)) return true; if (a.nodeType !== 1 || b.nodeType !== 1 || a.tagName !== b.tagName || a.childNodes.length !== b.childNodes.length || cls(a) !== cls(b) || css(a) !== css(b)) return false;
    for (const x of a.attributes) if (!HIDDEN.test(x.name) && b.getAttribute(x.name) !== x.value) return false; for (const x of b.attributes) if (!HIDDEN.test(x.name) && !a.hasAttribute(x.name)) return false;
    for (let i = 0; i < a.childNodes.length; i++) if (!alike(a.childNodes[i], b.childNodes[i])) return false; return true;
  };
  const solidC = (e, c) => c.backgroundImage !== 'none' || !/^(transparent|rgba\(.*, 0(\.\d+)?\))$/.test(c.backgroundColor) || /^(IMG|SVG|CANVAS)$/i.test(e.tagName);
  const LOOK = [['o', 'opacity'], ['f', 'filter'], ['b', 'borderColor'], ['s', 'boxShadow'], ['g', 'backgroundColor']];
  /** 前の見た目 a から今の見た目 b(b.e がその物)へ。変わっていなければ何もしない */
  const tint = (a, b, ms) => { const p = {}, q = {}; let d = 0; for (const [k, n] of LOOK) if (a[k] !== b[k]) { p[n] = a[k]; q[n] = b[k]; d = 1; } if (d) b.e.animate([p, q], { id: 'soft', duration: ms, easing: 'ease-out' }); };
  let last = null; const todo = []; // 去っている途中の画面 / 替わり終わったらすること
  const SOFT = {
    on,
    hold(root = document.getElementById('app')) { if (held || !root || !root.firstChild || !on()) return; held = true; root.querySelectorAll('.t3on').forEach((e) => { e.dataset.keep3 = e.dataset.t3 || ''; }); root.querySelectorAll('canvas').forEach(copy); },
    held: () => held,
    /** wait = true: SOFT.ready() が来るまで薄れ始めない。cut = true: 出ているカットインは次の画面へ移る(止めない) */
    leave(app, wait = false, cut = false) {
      if (!held) return; held = false; if (last) last.fin(); const g = mark(document.createElement('div')), y = window.scrollY; g.style.willChange = 'opacity'; g.className = app.className + ' sgone spage'; if (y) g.style.top = -y + 'px';
      if (!cut) still(app.querySelector('#cutlayer'));
      keep(app, () => { g.append(...app.childNodes); app.after(g); g.querySelectorAll('[data-keep3]').forEach((e) => { e.classList.add('t3on'); if (e.dataset.keep3) e.dataset.t3 = e.dataset.keep3; }); });
      last = fade(g, MS, () => { last = null; const q = todo.splice(0); q.forEach((f) => f()); }, wait || 'page');
    },
    /** 次の盤が描けた: 次のコマから薄れさせる */
    ready() { if (last) last.soon(); },
    /** 画面が替わり終わってから f をする(替わっている途中でなければ、すぐ) */
    then(f) { if (last) todo.push(f); else f(); },
    /** 窓を閉じる時: el をその場で薄れさせてから外す(すぐ外したのと同じに扱えるように、探し物からは外れる) */
    bye(el, ms = MS_BYE) { if (!el) return; if (!on()) { el.remove(); return; } const o = +getComputedStyle(el).opacity; mark(el); el.classList.remove('pop', 'enter'); keep(el, () => document.body.append(el)); fade(el, ms, null, false, o); } /* 出ている途中で閉じた時は、その濃さから */,
    /** 隠す前に呼ぶ: 同じ所に写しを置いて薄れさせる */
    ghost(el, ms = MS_BYE) { if (!on() || !el || !el.isConnected || el.hidden) return; const g = mark(el.cloneNode(true)); el.after(g); fade(g, ms); },
      /** 盤をまるごと隠す時(交代の幕): 前の盤を上に残して薄れさせる */
    board(wrap, ms = MS) {
      if (!on() || !wrap || !wrap.firstChild || last) return; const g = mark(wrap.cloneNode(false)); g.classList.add('sgboard'); Object.assign(g.style, { position: 'absolute', left: wrap.offsetLeft + 'px', top: wrap.offsetTop + 'px', width: wrap.offsetWidth + 'px', height: wrap.offsetHeight + 'px', margin: 0 });
      keep(wrap, () => { g.append(...wrap.childNodes); wrap.after(g); }); fade(g, ms);
    },
    /** プレイヤーの札(番の人の色・枠): 描き直しの前に呼び、返ってきた関数を描いた後に呼ぶ。色と枠を、前から今へなめらかに変える */
    plates() {
      if (!on() || held) return null; const look = () => { const m = new Map(); for (const e of document.querySelectorAll('#app .pl,#app .mp-pl,#poetScores .seat')) { const c = getComputedStyle(e), nm = e.querySelector('.nm'); let k = e.dataset.mpseat ?? (nm && nm.firstChild ? nm.firstChild.textContent : ''); while (m.has(k)) k += '+'; m.set(k, { e, o: +c.opacity, f: c.filter, b: c.borderTopColor, s: c.boxShadow, g: c.backgroundColor }); } return m; }, A = look();
      return () => { if (held) return; for (const [k, b] of look()) { const a = A.get(k); if (a) tint(a, b, 200); } };
    },
    /** ボタンの列の物 els が、描き直しで消えたり大きさが変わったりする時: 呼んだ後に描き直し、返ってきた関数を呼ぶ */
    spots(els, box) {
      if (!on() || last || held || !box) return null; const B = box.getBoundingClientRect(), L = els.filter((e) => e.offsetWidth).map((e) => { const r = e.getBoundingClientRect(); return { e, x: r.left - B.left, y: r.top, w: r.width, h: r.height, c: e.cloneNode(true), d: getComputedStyle(e).display, o: +getComputedStyle(e).opacity }; });
      for (const u of L) { const c = getComputedStyle(u.e); u.c.style.padding = c.padding; u.c.style.fontSize = c.fontSize; [...u.c.children].forEach((x, i) => { x.style.display = getComputedStyle(u.e.children[i]).display; }); } // 列の形が変わると、写しの字が出たり消えたりするのを防ぐ
      return () => {
        if (last || !box.isConnected) return; const Q = box.getBoundingClientRect(), z = Q.width / box.offsetWidth || 1, same2 = (u, r) => Math.abs(u.x - r.left + Q.left) < 2 && Math.abs(u.y - r.top) < 2 && Math.abs(u.w - r.width) < 2;
        // 先に全部読んでから、まとめて書く(交互にすると、そのたびに配置を計算し直して重い)
        const show1 = (e, o) => e.animate([{ opacity: 0 }, { opacity: o }], { id: 'soft', duration: 170, easing: 'ease-out' }), W = [];
        for (const u of L) { const r = u.e.getBoundingClientRect(), sz = u.e.offsetWidth, o = sz ? +getComputedStyle(u.e).opacity : 0; if (sz && same2(u, r)) { if (o !== u.o) W.push(() => u.e.animate([{ opacity: u.o }, { opacity: o }], { id: 'soft', duration: 170, easing: 'ease-out' })); continue; }
          W.push(() => { const g = mark(u.c); g.removeAttribute('id'); Object.assign(g.style, { position: 'absolute', left: u.x / z + 'px', top: (u.y - Q.top) / z + 'px', width: u.w / z + 'px', height: u.h / z + 'px', margin: 0, zIndex: 1 }); g.style.setProperty('display', u.d, 'important'); box.append(g); fade(g, 150); if (sz) show1(u.e, o); }); }
        for (const e of els) if (e.offsetWidth && !L.some((u) => u.e === e)) { const o = +getComputedStyle(e).opacity; W.push(() => show1(e, o)); }
        W.forEach((f) => f());
      };
    },
    /** 描き直しの前に呼ぶ: 今の部品の場所を覚え、前の部品を(見えない形で)残しておく。欄が display:contents の時(スマホのボタン)は、部品を今の場所に固定する */
    before(root) {
      if (!on() || last || held || !root || root.closest('.sgone')) return null;
      const pin = getComputedStyle(root).display === 'contents', box = pin ? root.parentElement : root, R = box.getBoundingClientRect(); if (!R.width || !R.height) return null; const z = R.width / box.offsetWidth || 1, U = units(root, R); if (!U) return null;
      if (!root.firstElementChild) return { root, g: null, U, box }; // 何も無い所に現れる時
      const g = mark(root.cloneNode(false)); g.classList.add('sgboard'); g.style.cssText += `;position:absolute;display:${pin ? 'block' : ''};visibility:hidden;margin:0;left:${pin ? 0 : root.offsetLeft}px;top:${pin ? 0 : root.offsetTop}px;width:${box.offsetWidth}px;height:${box.offsetHeight}px`;
      const sc = scrolls(root); if (pin) for (const u of U) { u.cp = u.e.cloneNode(true); Object.assign(u.e.style, { position: 'absolute', left: (u.x - R.left) / z + 'px', top: (u.y - R.top) / z + 'px', width: u.w / z + 'px', height: u.h / z + 'px', margin: 0, flex: 'none', minWidth: 0 }); }
      g.append(...root.childNodes); return { root, g, U, box, sc };
    },
    /** 描き直した後に呼ぶ: 前と比べて、消えた物は薄れさせ、現れた物はふわっと出し、場所だけ変わった物は滑らせる。ゲームの側が動かしている物には触らない */
    after(k) {
      if (!k) return; const { root, g, U, box, sc } = k; if (!root.isConnected) return;
      queueMicrotask(() => { // 描き直しの処理が終わった直後(次のコマまで待つと、その前に 1 コマだけ、替わった後の姿が出ることがある)
        if (!root.isConnected || last) return; const R = box.getBoundingClientRect(), V = units(root, R); if (!V) return; const fix = !!g && box !== root && getComputedStyle(box).position === 'static';
        const A = new Set(); for (const a of root.getAnimations({ subtree: true })) if (a.effect && a.effect.target && a.playState !== 'finished') A.add(a.effect.target);
        const moving = (e) => { if (!A.size) return false; for (let n = e; n && n !== root; n = n.parentElement) if (A.has(n)) return true; for (const q of A) if (e.contains(q)) return true; return false; };
        const near = (a, b) => Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2 && Math.abs(a.w - b.w) < 2 && Math.abs(a.h - b.h) < 2, by = new Map(), bs = new Map(), add = (m, k, v) => { const L = m.get(k); if (L) L.push(v); else m.set(k, [v]); }; for (const L of [U, V, U.box, V.box]) for (const q of L) q.id = ident(q.e); for (const v of V) add(by, v.id, v);
        // 中に物が乗ったり消えたりして「入れ物」になった・ならなくなった物は、同じ物(スカルの布など)
        const held2 = (L, a) => L.some((q) => near(q, a) && q.id === a.id);
        const rest = [], tone = []; for (const u of U) { const v = (by.get(u.id) || []).find((q) => !q.u && near(u, q)); if (v) { v.u = u; if (u.no !== v.no || u.o !== v.o || u.f !== v.f || !alike(u.cp || u.e, v.e)) u.v = v; } else if (!held2(V.box, u)) rest.push(u); } // u.v = 同じ場所で、中身・状態だけ変わった
        // 入れ物の濃さ・枠の色・影・地の色が変わる時(降りた人の手札・番の人の札など)
        for (const b of V.box) { const a = U.box.find((q) => near(q, b) && q.id === b.id); if (a && !A.has(b.e)) tone.push(() => tint(a, b, 200)); }
        if (rest.length) for (const v of V) if (!v.u) add(bs, same(v.e), v);
        const jobs = tone, outs = []; // outs = 消えていく物の動き
        // 枠・地の色のある入れ物(賭ける所の枠など)が無くなる・現れる時は、その枠だけを薄れさせる
        const deco = (q) => q.s !== 'none' || !/^(transparent|rgba\(.*, 0\))$/.test(q.g) || q.bw > 0, twin = (L, a) => held2(L, a);
        for (const a of U.box) if (!twin(V.box, a) && !twin(V, a) && deco(a)) jobs.push(() => { for (const c of a.e.children) if (!c.style.visibility) c.style.visibility = 'hidden'; a.e.style.visibility = 'visible'; outs.push(a); });
        for (const b of V.box) if (!twin(U.box, b) && !twin(U, b) && deco(b) && !A.has(b.e)) jobs.push(() => b.e.animate([{ borderColor: 'transparent', backgroundColor: 'transparent', boxShadow: 'none' }, { borderColor: b.b, backgroundColor: b.g, boxShadow: b.s }], { id: 'soft', duration: 170, easing: 'ease-out' }));
        const out = (u) => u.no || jobs.push(() => { u.e.style.visibility = 'visible'; if (u.o < 1) u.e.style.setProperty('opacity', u.o, 'important'); /* 出ている途中だった物は、その濃さから薄れる */ outs.push(u); }), inn = (v) => { const o = v.o; if (!o) return; jobs.push(() => v.e.animate([{ opacity: 0 }, { opacity: o }], { id: 'soft', duration: 170, easing: 'ease-out' })); };
        for (const u of U) if (u.v && !moving(u.v.e)) {
          if (u.no) { if (!u.v.no) inn(u.v); continue; } const e = u.v.e, a = u.o, b = u.v.o; // u.o = 前の濃さ(押せないボタンなどは薄い)
          if ((a !== b || u.f !== u.v.f) && u.e.textContent === e.textContent) jobs.push(() => e.animate([{ opacity: a, filter: u.f }, { opacity: b, filter: u.v.f }], { id: 'soft', duration: 170, easing: 'ease-out' })); else { out(u); if (!u.v.so || !u.so || a < 1) inn(u.v); }
        }
        for (const u of rest) { // 場所が変わった・消えた
          const L = bs.get(same(u.e)) || [], w = L.find((q) => !q.u && moving(q.e)), v = L.find((q) => !q.u && !moving(q.e)); if (w) { w.u = u; continue; } // ゲームの側が動かしている物 1 つにつき、前の物 1 つ
          if (v) { v.u = u; const s = v.w ? u.w / v.w : 1, zz = R.width / box.offsetWidth || 1; if (Math.abs(s - 1) < (u.e.dataset.cc != null ? .35 : .08) && getComputedStyle(v.e).transform === 'none') { jobs.push(() => v.e.animate([{ transform: `translate(${(u.x + u.w / 2 - v.x - v.w / 2) / zz}px,${(u.y + u.h / 2 - v.y - v.h / 2) / zz}px) scale(${s})` }, { transform: 'none' }], { id: 'soft', duration: 230, easing: 'cubic-bezier(.25,.8,.3,1)' })); continue; } inn(v); }
          out(u);
        }
        for (const v of V) if (!v.u && !moving(v.e) && !held2(U.box, v)) inn(v);
        jobs.forEach((f) => f()); if (!outs.length || !g) return;
        // 消えていく物は、前の盤の写しごと 1 つの動きで薄れさせる(1 つずつ動かすと、その数だけ重くなる)。消える物が無い時は、写しを画面に足さない
        // 写しの中で、薄れる物と関係の無い物は外す(場所に影響しない物だけ。配置と塗りの計算を減らす)
        const need = new Set(); for (const o of outs) for (let n = o.e; n && n !== g; n = n.parentElement) need.add(n);
        const all = [...U, ...U.box]; for (const o of outs) for (const q of all) if (!need.has(q.e) && o.e.contains(q.e)) need.add(q.e); for (const q of all) if (q.ab && !need.has(q.e)) q.e.remove();
        if (fix) box.style.position = 'relative'; if (box === root) root.after(g); else box.append(g); hide(); for (const [e, y, x] of sc) { e.scrollTop = y; e.scrollLeft = x; }
        let t = 0; const end = () => { if (!t) return; clearTimeout(t); t = 0; g.remove(); show(); }; t = setTimeout(end, 1500);
        g.animate([{ opacity: 1 }, { opacity: 0 }], { id: 'soft', duration: 170, easing: 'ease-in', fill: 'forwards' }).finished.then(end, end); // 時間で外すと、処理が重くてコマが出なかった時に、薄れる前に外れて 1 コマで替わる
      });
    },
  };
  window.SOFT = SOFT;
})();
