/* リバーシと将棋(見本 docs/ui-sample-pc.html の盤・駒・動きをそのまま使う) */
(() => {
  // ---------------------------------------------------------------- リバーシ
  let prevRev = null;
  function reversi(b, A) {
    const { pair } = window.BOARDKIT;
    const tags = (cnt) => pair(A, '黒', 'radial-gradient(circle at 34% 26%,#7d7d7d,#262626 36%,#060606 78%)', '白', 'radial-gradient(circle at 34% 26%,#fff,#f3efe3 48%,#bdb5a0)', cnt);
    // 石の数は、裏返しが終わってから新しい数にする(QA 2026-12-04: 反転の途中で数だけ先に変わっていた)
    const old0 = prevRev && prevRev.h === A.handle ? prevRev.cells : null;
    const flipping = old0 && old0.some((v, i) => v !== b.cells[i]) && !A.reduce;
    if (flipping) {
      tags([old0.filter((v) => v === 1).length, old0.filter((v) => v === 2).length]);
      const mv = A.view.moves, hd = A.handle;
      const upd = () => { if (typeof view !== 'undefined' && view && view.moves === mv && typeof h !== 'undefined' && h === hd) tags([b.black, b.white]); };
      // 決まった時間ではなく、画面の裏返しが本当に終わった時に数を変える(QA REV-01: 「速い」や設定で止めた時に数だけ先に変わった)
      setTimeout(() => {
        const st = [...document.querySelectorAll('#boardwrap .stone.flip, #boardwrap .stone.drop')];
        const an = st.flatMap((e) => (e.getAnimations ? e.getAnimations() : []));
        if (!an.length) return void setTimeout(upd, 650 * (A.speed || 1));
        Promise.all(an.map((a) => a.finished.catch(() => {}))).then(upd);
      }, 0);
    } else tags([b.black, b.white]);
    const hints = new Set(A.view.human && A.hints ? A.view.legal : []);
    const can = new Set(A.view.human ? A.view.legal : []);
    const old = prevRev && prevRev.h === A.handle ? prevRev.cells : null;
    let order = 0;
    const lr = b.last >= 0 ? [b.last % 8, b.last >> 3] : null;
    const cells = b.cells.map((v, i) => {
      let cls = '';
      if (old && v && old[i] === 0 && i === b.last) cls = 'drop';
      else if (old && v && old[i] && old[i] !== v) {
        const d = lr ? Math.max(Math.abs(i % 8 - lr[0]), Math.abs((i >> 3) - lr[1])) : order++;
        cls = `flip" style="--d:${((0.1 + (d - 1) * 0.05) * A.speed).toFixed(2)}s`;
      }
      const stone = v ? `<span class="stone ${v === 1 ? 'b' : 'w'} ${cls}"></span>` : '';
      return `<button class="cell ${hints.has(i) ? 'can' : ''} ${i === b.last ? 'last' : ''}" data-i="${i}" ${can.has(i) ? '' : 'disabled'} aria-label="${'abcdefgh'[i % 8]}${(i >> 3) + 1}">${stone}</button>`;
    }).join('');
    if (old && old.some((v, i) => v !== b.cells[i])) { A.anim(700); A.land(170); }
    prevRev = { h: A.handle, cells: b.cells.slice() };
    A.board(`<div class="board" style="--ghost:${A.view.toMove === 0 ? '#111' : '#f3efe3'}"><div class="cells">${cells}</div></div>`, (d) => {
      if (d.i != null && can.has(+d.i)) A.play(+d.i);
    });
  }

  // ---------------------------------------------------------------- 将棋・5五将棋
  const KN = { 1: '歩兵', 2: '香車', 3: '桂馬', 4: '銀将', 5: '金将', 6: '角行', 7: '飛車', 8: '王将', 9: 'と', 10: '成香', 11: '成桂', 12: '成銀', 13: '竜馬', 14: '竜王' };
  const HAND_ORDER = [7, 6, 5, 4, 3, 2, 1];
  const mFrom = (m) => (m >> 1) >> 7, mTo = (m) => (m >> 1) & 127, mPromo = (m) => m & 1;
  // 駒は、前もって 3D で描いた画像(assets/board/koma-*.webp。相手の駒は末尾 r = 向こう向き)。盤と同じ角度から見た形なので、180° 回して使わない
  const B3 = window.BOARDART, KAYA = B3.stage(B3.CAMS.kaya);
  const komaName = (kind, owner, away) => `koma-${kind === 8 && owner === 1 ? 15 : kind}${away ? 'r' : ''}`;
  const komaImg = (kind, owner, away) => `<img class="kimg" src="${B3.DIR}${komaName(kind, owner, away)}.webp" alt="" decoding="sync" draggable="false">`;
  const KU = 1.14; // 駒台の 1 枚の枠の幅に対する、1 マス分の大きさ(css/board3d.css の .hk .kimg と同じ)
  const komaSvg = (kind, owner) => komaImg(kind, owner, false);
  window.KOMA_SVG = komaSvg; // ルールの「駒の一覧」(js/rules.js)でも、盤と同じ駒の絵を使う
  let prevSh = null;
  const escH = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function shogi(b, A) {
    const W = b.w, N = W * W;
    const me = A.mySeat, flip = me === 1;
    const disp = (i) => { const r = Math.floor(i / W), c = i % W; return flip ? [W - 1 - r, W - 1 - c] : [r, c]; };
    const tag = (seat) => { const note = A.note(seat); return `<div class="pl${A.view.toMove === seat && !A.view.outcome ? ' turn' : ''}"><span class="dot koma-dot"></span><span class="who"><span class="nm">${escH(A.name(seat))}</span><span class="nt">${seat === 0 ? '先手' : '後手'}${note && !/先手|後手/.test(note) ? '・' + escH(note) : ''}</span></span></div>`; };
    A.strip(tag(me) + tag(1 - me));
    const sel = A.sel;
    const targets = new Map();
    if (sel && A.view.human) for (const m of A.view.legal) if (mFrom(m) === sel.from) { const t = mTo(m); (targets.get(t) || targets.set(t, []).get(t)).push(m); }
    const movable = new Set(A.view.human ? A.view.legal.map(mFrom) : []);
    const lastTo = b.last >= 0 ? mTo(b.last) : -1, lastFrom = b.last >= 0 ? mFrom(b.last) : -1;
    // 盤は榧の厚い板を手前から見た絵。線・マス・駒は、絵と同じカメラの計算で台形に並べる
    B3.preload(['kaya', 'komadai', ...Array.from({ length: 15 }, (_, k) => [`koma-${k + 1}`, `koma-${k + 1}r`]).flat()]);
    const CW = 9 / W, CH = 1.09 * CW, X = (c) => (c - W / 2) * CW, Y = (r) => (W / 2 - r) * CH; // c・r = 画面での列・段(マスの左上)
    const px = (x) => (x / KAYA.W * 100).toFixed(3) + '%', py = (y) => (y / KAYA.H * 100).toFixed(3) + '%';
    const quad = (r, c, e = 0) => KAYA.quad(X(c) + e, Y(r) - e, X(c + 1) - e, Y(r + 1) + e);
    // 盤の線と星
    const lines = `<path d="${Array.from({ length: W + 1 }, (_, i) => KAYA.line(X(i), Y(0), X(i), Y(W)) + KAYA.line(X(0), Y(i), X(W), Y(i))).join('')}" fill="none" stroke="#35261a" stroke-width=".2" stroke-linecap="square"/><path d="M${KAYA.quad(X(0), Y(0), X(W), Y(W)).split(' ').join('L')}Z" fill="none" stroke="#35261a" stroke-width=".34"/>`;
    const stars = W === 9 ? [[3, 3], [6, 3], [3, 6], [6, 6]].map(([c, r]) => KAYA.disc(X(c), Y(r), .075, 'fill="#35261a"')).join('') : '';
    let marks = '';
    let cells = '';
    for (let r = 0; r < W; r++) for (let c = 0; c < W; c++) {
      const i = flip ? (W - 1 - r) * W + (W - 1 - c) : r * W + c;
      const v = b.cells[i];
      const ok = targets.has(i);
      const cap = ok && v && (v > 0 ? 0 : 1) !== me && A.caps;
      const own = v && (v > 0 ? 0 : 1) === me;
      const tap = ok || (own && movable.has(i));
      const cs = [KAYA.at(X(c), Y(r)), KAYA.at(X(c + 1), Y(r)), KAYA.at(X(c + 1), Y(r + 1)), KAYA.at(X(c), Y(r + 1))], x0 = Math.min(cs[0].x, cs[3].x), x1 = Math.max(cs[1].x, cs[2].x), y0 = cs[0].y, y1 = cs[2].y;
      const clip = cs.map((p) => `${((p.x - x0) / (x1 - x0) * 100).toFixed(1)}% ${((p.y - y0) / (y1 - y0) * 100).toFixed(1)}%`).join(',');
      cells += `<button class="scell" style="left:${px(x0)};top:${py(y0)};width:${px(x1 - x0)};height:${py(y1 - y0)};clip-path:polygon(${clip})" data-i="${i}" ${tap && A.view.human ? '' : 'disabled'} aria-label="${W - (i % W)}${'一二三四五六七八九'[Math.floor(i / W)]}"></button>`;
      if (i === lastTo) marks += `<polygon class="q-last" points="${quad(r, c, .02)}"/>`;
      if (sel && sel.from === i) marks += `<polygon class="q-from" points="${quad(r, c, .02)}"/>`;
      if (cap) marks += `<polygon class="q-cap" points="${quad(r, c, .06 * CW)}"/>`;
      else if (ok) marks += KAYA.disc(X(c + .5), Y(r + .5), .15 * CW, 'class="q-can"');
    }
    let pieces = '';
    const old = prevSh && prevSh.h === A.handle ? prevSh : null;
    const mid = (r, c, away) => KAYA.at(X(c + .5), Y(r + .5) - (away ? .07 : 0) * CW), KS = B3.SPR.koma;
    // 奥の段から順に置く(手前の駒が、奥の駒の影の上に来る)
    for (let k = 0; k < N; k++) {
      const i = flip ? N - 1 - k : k, v = b.cells[i]; if (!v) continue;
      const kind = Math.abs(v), owner = v > 0 ? 0 : 1;
      const [r, c] = disp(i), away = owner !== me, q = mid(r, c, away), u = q.s * CW;
      let from = '';
      if (old && i === lastTo && b.last !== old.last) {
        if (lastFrom < N) { const q0 = mid(...disp(lastFrom), away); from = ` data-fx="${((q0.x - q.x) / (KS.w * u) * 100).toFixed(2)}" data-fy="${((q0.y - q.y) / (KS.h * u) * 100).toFixed(2)}" data-fs="${(q0.s / q.s).toFixed(4)}"`; }
        else from = ' data-drop="1"';
      }
      pieces += `<span class="koma ${sel && sel.from === i ? 'sel' : ''}"${from} style="left:${px(q.x - KS.ax * u)};top:${py(q.y - KS.ay * u)};width:${px(KS.w * u)};height:${py(KS.h * u)}">${komaImg(kind, owner, away)}</span>`;
    }
    const hand = (side) => {
      let out = '';
      for (const k of HAND_ORDER) {
        const n = b.hands[side * 8 + k]; if (!n) continue;
        const mine = side === me, isSel = sel && sel.from === N + k && mine;
        const can = mine && A.view.human && movable.has(N + k);
        out += `<button class="hk ${side !== me ? 'op' : ''} ${isSel ? 'sel' : ''}" data-hand="${k}" ${can ? '' : 'disabled'} aria-label="${KN[k]} ${n}枚">${komaImg(k, side, side !== me)}${n > 1 ? `<b>${n}</b>` : ''}</button>`;
      }
      return `<div class="komadai ${side !== me ? 'top' : 'bottom'}">${out}</div>`;
    };
    let capFly = null;
    if (old && b.last !== old.last && lastFrom < N && old.cells && old.cells[lastTo]) {
      for (const side of [0, 1]) for (const k of HAND_ORDER) if ((b.hands[side * 8 + k] || 0) > (old.hands[side * 8 + k] || 0)) capFly = { side, k, v: old.cells[lastTo] };
    }
    // 前の手で飛ばした駒が(止められた・取り消された動きで)残っていたら消す(QA 2026-12-04: 取った駒が盤に残って見える)
    if (!old || b.last !== old.last) document.querySelectorAll('.kfly').forEach((e) => e.remove());
    if (old && b.last !== old.last) { A.anim(capFly ? 900 : 420); A.land(lastFrom < N ? 340 : 280); if (capFly) A.sfx('KOMA', 760, { volume: .55, rate: .9 }); }
    prevSh = { h: A.handle, last: b.last, cells: b.cells.slice(), hands: b.hands.slice() };
    const s3 = (inner) => {
      if (!A.mob) return `<div class="shwrap s3d">${hand(1 - me)}${inner}${hand(me)}</div>`;
      // スマホ: 相手の札 → 盤 → 自分の札。持ち駒は札の中(js/mob-play.js)
      const pl = (seat) => { const note = A.note(seat); return { seat, sub: (seat === 0 ? '先手' : '後手') + (note && !/先手|後手|考えて/.test(note) ? '・' + escH(note) : ''), tag: b.check && A.view.toMove === seat && !A.view.outcome ? '王手' : '', body: hand(seat) }; };
      return A.mob.layout({ opps: [pl(1 - me)], me: pl(me), board: inner });
    };
    A.board(s3(`<div class="s3board"><svg class="smarks" viewBox="0 0 ${KAYA.W} ${KAYA.H}" aria-hidden="true">${marks}${lines}${stars}</svg>${cells}${pieces}</div>`), (d) => {
      if (!A.view.human) return;
      if (d.hand != null) {
        const k = +d.hand;
        A.sel = sel && sel.from === N + k ? null : movable.has(N + k) ? { from: N + k } : null;
        return A.redraw();
      }
      if (d.i == null) return;
      const i = +d.i;
      const ms = sel ? A.view.legal.filter((m) => mFrom(m) === sel.from && mTo(m) === i) : [];
      if (ms.length === 1) { A.sel = null; return A.play(ms[0]); }
      if (ms.length === 2) {
        const pro = ms.find((m) => mPromo(m)), no = ms.find((m) => !mPromo(m));
        A.sheet('<h2>成りますか</h2><div class="btns"><button class="btn gold" data-y>成る</button><button class="btn" data-n>成らない</button></div>', (box) => {
          box.querySelector('[data-y]').onclick = () => { A.closeSheet(); A.sel = null; (A.playSoon || A.play)(pro); };
          box.querySelector('[data-n]').onclick = () => { A.closeSheet(); A.sel = null; (A.playSoon || A.play)(no); };
        });
        return;
      }
      const v = b.cells[i];
      const own = v !== 0 && (v > 0 ? 0 : 1) === me;
      A.sel = own && movable.has(i) && !(sel && sel.from === i) ? { from: i } : null;
      A.redraw();
    });
    // 動いた駒: 元の場所から、少し持ち上げて運ぶ。打った駒は上から置く
    requestAnimationFrame(() => {
      document.querySelectorAll('.koma[data-fx]').forEach((e) => {
        const fx = +e.dataset.fx, fy = +e.dataset.fy, fs = +e.dataset.fs;
        e.classList.add('mv');
        e.animate([{ transform: `translate(${fx}%,${fy}%) scale(${fs})` }, { transform: `translate(${fx * .5}%,${fy * .5 - 7}%) scale(${(1 + fs) / 2 * 1.07})`, offset: .45 }, { transform: 'none' }], { duration: 360 * A.speed, easing: 'cubic-bezier(.3,.6,.35,1)' }).onfinish = () => e.classList.remove('mv');
      });
      document.querySelectorAll('.koma[data-drop]').forEach((e) => e.animate([{ transform: 'translateY(-30%) scale(1.25)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300 * A.speed, easing: 'cubic-bezier(.3,1.4,.5,1)' }));
      if (capFly) {
        const cell = document.querySelector(`.scell[data-i="${lastTo}"]`), hk = document.querySelector(`.komadai.${capFly.side === me ? 'bottom' : 'top'} [data-hand="${capFly.k}"]`);
        if (cell && hk) {
          // 取った駒は、飛ぶ間に向きが入れ替わる(向こう向きの絵とこちら向きの絵を、回しながら入れ替える)
          const a = cell.getBoundingClientRect(), z = hk.getBoundingClientRect(), owner = capFly.v > 0 ? 0 : 1, away = owner !== me;
          const g = document.createElement('div'); g.className = 'kfly'; g.innerHTML = komaImg(Math.abs(capFly.v), owner, away) + `<span class="kback">${komaImg(capFly.k, capFly.side, !away)}</span>`;
          Object.assign(g.style, { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px' });
          document.body.appendChild(g);
          hk.animate([{ opacity: 0 }, { opacity: 0, offset: .99 }, { opacity: 1 }], { duration: 760 * A.speed });
          const dx = z.left + z.width / 2 - (a.left + a.width / 2), dy = z.top + z.height / 2 - (a.top + a.height / 2), sc = z.width * KU / a.width, dur = 780 * A.speed;
          const [f0, f1] = g.children; f0.animate([{ opacity: 1 }, { opacity: 1, offset: .52 }, { opacity: 0, offset: .66 }, { opacity: 0 }], { duration: dur, fill: 'both' }); f1.animate([{ opacity: 0 }, { opacity: 0, offset: .52 }, { opacity: 1, offset: .66 }, { opacity: 1 }], { duration: dur, fill: 'both' });
          const ga = g.animate([{ transform: 'none' }, { transform: 'none', offset: .42 }, { transform: `translate(${dx * .5}px,${dy * .5 - 40}px) rotate(110deg) scale(1.15)`, offset: .66 }, { transform: `translate(${dx}px,${dy}px) rotate(180deg) scale(${sc})` }], { duration: dur, easing: 'cubic-bezier(.4,0,.3,1)' });
          ga.oncancel = ga.onfinish = () => g.remove(); setTimeout(() => g.remove(), dur + 500); // 動きが止められた時(画面が隠れていた等)も、取った駒の絵を盤に残さない
        }
      }
    });
  }


  // ---------------------------------------------------------------- コネクトフォー(見本: 木の板と台、仮置き → 決定で落ちる)
  let prevC4 = null, c4pre = null;
  let c4WinSeen = '';
  function c4(b, A) {
    const { pair } = window.BOARDKIT;
    pair(A, '赤', '#C8362E', '青', '#2F5FAE');
    const legal = new Set(A.view.human ? A.view.legal : []);
    const col = (v) => (v === 1 ? 'r' : 'u');
    const lowest = (c) => { for (let r = 0; r < 6; r++) if (!b.cells[r * 7 + c]) return r; return -1; };
    const samePosition = prevC4?.h === A.handle && prevC4.cells.every((v, i) => v === b.cells[i]);
    if (!samePosition || !A.pre || !legal.has(c4pre)) c4pre = null;
    const turnCol = col(b.turn + 1);
    const old = prevC4 && prevC4.h === A.handle ? prevC4.cells : null;
    const win = new Set(b.win || []);
    let discs = '';
    b.cells.forEach((v, i) => {
      if (!v) return;
      const r = Math.floor(i / 7), c = i % 7, dr = 5 - r;
      const fresh = old && !old[i] && i === b.last;
      discs += `<span class="c4d ${col(v)} ${fresh ? 'fresh' : ''} ${win.has(i) ? 'win' : ''}" data-ci="${i}" data-r="${dr}" style="left:${c * 100 / 7}%;top:${dr * 100 / 6}%"></span>`;
    });
    const top = Array.from({ length: 7 }, (_, c) => `<div class="c4slot${c4pre === c ? ' pre' : ''}" data-col="${c}">${legal.has(c) ? `<span class="c4d ${turnCol} hov"></span>` : ''}</div>`).join('');
    const front = Array.from({ length: 42 }, (_, k) => { const dr = Math.floor(k / 7), c = k % 7, i = (5 - dr) * 7 + c; return `<button class="c4cell ${i === b.last ? 'lastc' : ''}" data-col="${c}" ${legal.has(c) && lowest(c) * 7 + c === i ? `data-land="${c}"` : ''} ${legal.has(c) ? '' : 'disabled'} aria-label="${c + 1}列"></button>`; }).join('');
    const ghostDiscs = Array.from({ length: 7 }, (_, c) => { if (!legal.has(c)) return ''; const r = lowest(c); return `<span class="c4d ${turnCol} c4gh" data-gc="${c}" style="left:${c * 100 / 7}%;top:${(5 - r) * 100 / 6}%"></span>`; }).join('');
    if (old && old.some((v, i) => v !== b.cells[i])) { A.anim(900); const fr = b.last >= 0 ? 5 - Math.floor(b.last / 7) : 3; A.land((430 + fr * 70) * 0.5); }
    // 4 つそろった所(ユーザーが見本から選んだ A): 端から順に金の輪がポンと広がって残り、最後に線が端から端へ。札(円盤)も順にふくらむ
    let wl = '', winOrder = [], winFill = null;
    if (b.win && b.win.length >= 2) {
      winOrder = b.win.slice().sort((x, y) => (x % 7) - (y % 7) || Math.floor(y / 7) - Math.floor(x / 7));
      const k = A.handle + ':' + b.win.join(','), fresh = c4WinSeen !== k; c4WinSeen = k;
      const delay = (old && old.some((v, i) => v !== b.cells[i]) ? 900 : 0) * A.speed, gap = 160;
      wl = `<svg class="c4wl"></svg>`;
      // 円盤の本当の位置(落ちる動きの途中でも動かない offset)から、輪と線を px で描く(ずれないように)
      winFill = () => {
        const bd = document.querySelector('#boardwrap .c4board'), svg = bd && bd.querySelector('.c4wl'), dz = bd && bd.querySelector('.c4discs'); if (!svg || !dz) return;
        const pts = winOrder.map((i) => { const e = dz.querySelector(`.c4d[data-ci="${i}"]`); return e ? [dz.offsetLeft + e.offsetLeft + e.offsetWidth / 2, dz.offsetTop + e.offsetTop + e.offsetHeight / 2, e.offsetWidth / 2] : null; }).filter(Boolean);
        if (pts.length < 2) return;
        const rad = pts[0][2];
        svg.setAttribute('viewBox', `0 0 ${bd.clientWidth} ${bd.clientHeight}`);
        const rings = pts.map(([x, y], n) => `<circle class="wpop" cx="${x}" cy="${y}" r="${rad * .5}" fill="none" stroke="#FFD94F" stroke-width="${rad * .24}" style="--k:${n * gap}ms"/><circle class="wrg" cx="${x}" cy="${y}" r="${rad * 1.18}" fill="none" stroke="#FFF3B0" stroke-width="${rad * .2}" style="--k:${n * gap}ms"/>`).join('');
        svg.innerHTML = `<g class="wfx pop c4 ${fresh ? 'go' : ''}" style="--wd:${delay}ms;--wl:${(pts.length - 1) * gap + 300}ms">${rings}<path class="wl" pathLength="1" d="M${pts[0][0]} ${pts[0][1]}L${pts[pts.length - 1][0]} ${pts[pts.length - 1][1]}" stroke="#FFF3B0" stroke-width="${rad * .32}" stroke-linecap="round" fill="none"/></g>`;
      };
      if (fresh) {
        A.anim(delay + 1400);
        requestAnimationFrame(() => winOrder.forEach((i, n) => { const e = document.querySelector(`#boardwrap .c4d[data-ci="${i}"]`); if (e) e.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.28)', offset: .4 }, { transform: 'scale(.94)', offset: .7 }, { transform: 'scale(1)' }], { duration: 450, delay: delay + n * gap, easing: 'ease-out' }); }));
      }
    }
    prevC4 = { h: A.handle, cells: b.cells.slice() };
    A.board(`<div class="c4"><div class="c4top">${top}</div><div class="c4board"><div class="c4discs">${discs}${ghostDiscs}</div><div class="c4wood"></div><div class="c4front">${front}</div>${wl}</div><div class="c4base"></div><div class="c4floor"></div></div>`, (d) => {
      if (d.col == null || !A.view.human) return;
      const c = +d.col; if (!legal.has(c)) return;
      if (A.pre && c4pre !== c) { c4pre = c; A.redraw(); return; }
      c4pre = null; A.play(c);
    });
    if (winFill) winFill();
    const root = document.querySelector('#boardwrap .c4');
    if (root && A.view.human) {
      // カーソルを合わせた列: 上に薄く浮かせる。クリックした列(仮置き): 普通の色で止めて置き、別の列をクリックするまで動かさない
      const hov = (c) => { root.querySelectorAll('.c4slot.h').forEach((e) => e.classList.remove('h')); if (c == null || !legal.has(c) || c4pre != null) return;
        const sl = root.querySelector(`.c4slot[data-col="${c}"]`); if (sl) sl.classList.add('h'); };
      root.querySelectorAll('.c4cell.land').forEach((e) => e.classList.remove('land'));
      if (c4pre != null) { const ld = root.querySelector(`[data-land="${c4pre}"]`); if (ld) ld.classList.add('land'); }
      root.onmouseover = (e) => { const t = e.target.closest('[data-col]'); hov(t ? +t.dataset.col : null); };
      root.onmouseleave = () => hov(null);
    }
    requestAnimationFrame(() => {
      const d = document.querySelector('.c4d.fresh'); if (!d) return;
      const dr = +d.dataset.r, h = d.offsetHeight / 0.94, dist = (dr + 1.15) * h, K = (o, y, e) => ({ offset: o, transform: `translateY(${-y}px)`, easing: e });
      d.animate([K(0, dist, 'cubic-bezier(.5,0,1,.7)'), K(.5, 0, 'cubic-bezier(0,.5,.5,1)'), K(.66, h * .42, 'cubic-bezier(.5,0,1,.5)'), K(.8, 0, 'cubic-bezier(0,.5,.5,1)'), K(.88, h * .14, 'cubic-bezier(.5,0,1,.5)'), K(.95, 0, 'ease-out'), K(.975, h * .035, 'ease-in'), K(1, 0)], { duration: (430 + dr * 70) * A.speed });
    });
  }

  Object.assign(window.RENDER, { reversi, shogi, c4 });
})();
