/* 駒を置く・動かすゲームの盤(2026-11-14 (2)): 置く時は上から置き、動かす時は滑らせ、着地で音。
 * 五目ならべ・碁・ナインメンズモリス・チェッカー・チェス・チャイニーズチェッカー・バックギャモン・ルドー。規則は持たない。 */
(() => {
  const { pair } = window.BOARDKIT;
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const GOLD = '#E0AD4A', LINE = '#22180c';
  // 最新の手の印(石の色によらず見える赤)
  const lastMark = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#c9543c" stroke="#f6efe0" stroke-width="${r * .35}"/>`;
  // カーソルを合わせたマスに、薄く石を出す
  const tapQ = (pts, i, can, ghost) => can ? `<g class="tapg"><g class="gh">${ghost}</g><polygon points="${pts}" fill="transparent" data-i="${i}" class="tapc"/></g>` : `<polygon points="${pts}" fill="transparent" data-i="${i}"/>`;
  const DEFS = `<radialGradient id="kR" cx=".33" cy=".28" r=".85"><stop offset="0" stop-color="#FFC2B4"/><stop offset=".3" stop-color="#E25A42"/><stop offset=".85" stop-color="#9A2414"/><stop offset="1" stop-color="#6E180C"/></radialGradient>
<radialGradient id="kU" cx=".33" cy=".28" r=".85"><stop offset="0" stop-color="#CFE2FF"/><stop offset=".3" stop-color="#4F86D6"/><stop offset=".85" stop-color="#1E4789"/><stop offset="1" stop-color="#132F5E"/></radialGradient>
<radialGradient id="kG" cx=".33" cy=".28" r=".85"><stop offset="0" stop-color="#C9F0D2"/><stop offset=".3" stop-color="#43A86B"/><stop offset=".85" stop-color="#1B5E37"/><stop offset="1" stop-color="#103C23"/></radialGradient>
<radialGradient id="kY" cx=".33" cy=".28" r=".85"><stop offset="0" stop-color="#FFF6C8"/><stop offset=".3" stop-color="#EDBE2E"/><stop offset=".85" stop-color="#A47A06"/><stop offset="1" stop-color="#6E5203"/></radialGradient>`;
  const prev = {};
  const tr = (el) => el.style.transformBox = 'fill-box';

  // 前の局面と比べて、動いた駒・置いた駒・取られた駒を出す
  function diff(A, key, cells, same = (a, b) => a === b) {
    const o = prev[key] && prev[key].h === A.handle ? prev[key].cells : null;
    prev[key] = { h: A.handle, cells: cells.slice() };
    if (!o || o.length !== cells.length) return { moves: [], adds: [], gone: [] };
    const added = [], removed = [];
    cells.forEach((v, i) => { if (v && o[i] !== v) added.push(i); if (o[i] && o[i] !== v) removed.push(i); });
    const used = new Set(), moves = [], adds = [];
    for (const i of added) { const j = removed.find((j) => !used.has(j) && !cells[j] && same(o[j], cells[i])); if (j != null) { used.add(j); moves.push([j, i]); } else adds.push(i); }
    const gone = removed.filter((j) => !used.has(j)).map((j) => [j, o[j]]);
    return { moves, adds, gone };
  }
  // 置く(上から)・滑らせる・消える
  function animSlide(el, pts, ms, lift = 0, delay = 0, up = 0, origin = 'center') {
    if (!el || pts.length < 2) return; const [ex, ey] = pts[pts.length - 1];
    const fr = []; const n = pts.length - 1;
    // 立体の盤では、点の 3 つ目に遠近の倍率(着く所を 1 とする)、up に持ち上げる高さを入れる
    pts.forEach(([x, y, z = 1], k) => { fr.push({ transform: `translate(${x - ex}px,${y - ey - (k > 0 && k < n ? up * .4 : 0)}px) scale(${z * (k > 0 && k < n ? 1 + lift : k === 0 ? 1 + lift * .6 : 1)})`, offset: k / n }); if (k < n && (lift || up)) { const [x2, y2, z2 = 1] = pts[k + 1]; fr.push({ transform: `translate(${(x + x2) / 2 - ex}px,${(y + y2) / 2 - ey - up}px) scale(${(z + z2) / 2 * (1 + lift * 1.6)})`, offset: (k + .5) / n }); } });
    fr.sort((a, b) => a.offset - b.offset); el.style.transformOrigin = origin; tr(el);
    el.animate(fr, { duration: ms, delay, fill: delay ? 'backwards' : 'none', easing: 'cubic-bezier(.45,.05,.3,1)' });
  }
  function animHop(el, pts, ms, h) {
    if (!el || pts.length < 2) return; const [ex, ey] = pts[pts.length - 1], n = pts.length - 1, fr = [];
    pts.forEach(([x, y], k) => { fr.push({ transform: `translate(${x - ex}px,${y - ey}px)`, offset: k / n, easing: 'ease-out' }); if (k < n) { const [x2, y2] = pts[k + 1]; fr.push({ transform: `translate(${(x + x2) / 2 - ex}px,${(y + y2) / 2 - ey - h}px)`, offset: (k + .5) / n, easing: 'ease-in' }); } });
    el.style.transformOrigin = 'center'; tr(el); el.animate(fr, { duration: ms });
  }
  // ↑ 消える駒の絵(data-gh)は、動きが止まっても(画面が隠れていた等)盤に残さない(QA 第2ラウンド: モリスで取られた駒が残り、同じ点に CPU が置いたように見えた)
  const q = (sel) => document.querySelector('#boardwrap ' + sel);
  // 立体の盤(絵は assets/board、位置の計算は board-art.js)。座標は 1 マス = 1、画面の SVG では 1 マス = 10
  const B3 = window.BOARDART, CHB = B3.stage(B3.CAMS.chess), KAYA = B3.stage(B3.CAMS.kaya);
  // 線を引いた榧の盤(五目ならべ・碁)。N = 線の数、turned = 向こう側から見る。at(i) = 交点、sq(i) = 押せる四角、lines = 線と星
  function kayaGrid(N, stars, turned) {
    const S = N === 9 ? 8.1 : N === 13 ? 8.6 : 9, V = S * 1.087, g = S / (N - 1), gy = V / (N - 1), hx = S / 2, hy = V / 2; // 端の石が盤からはみ出さない広さ
    const C = (i) => { const c = i % N, r = Math.floor(i / N), k = turned ? N - 1 - c : c, m = turned ? N - 1 - r : r; return [k * g - hx, hy - m * gy]; };
    let d = ''; for (let i = 0; i < N; i++) d += KAYA.line(i * g - hx, hy, i * g - hx, -hy) + KAYA.line(-hx, hy - i * gy, hx, hy - i * gy);
    const lines = `<path d="${d}" fill="none" stroke="#35261a" stroke-width=".18" stroke-linecap="square"/>` + stars.map((i) => KAYA.disc(...C(i), .062 + g * .035, 'fill="#35261a"')).join('');
    return { g, lines, at: (i) => KAYA.at(...C(i)), sq: (i) => { const [x, y] = C(i); return KAYA.quad(x - g / 2, y + gy / 2, x + g / 2, y - gy / 2); },
      stone: (black, i, attr = '') => KAYA.img('go', black ? 'go-b' : 'go-w', KAYA.at(...C(i)), g, attr), top: (i) => KAYA.at(...C(i), .36 * g) };
  }
  const path3 = (ids, C) => { const e = C(ids[ids.length - 1]); return ids.map((i) => { const p = C(i); return [p.x, p.y, p.s / e.s]; }); };

  // ---------------------------------------------------------------- 五目ならべ
  const lineSeen = {};
  // 碁石の動き(五目ならべ・碁)。立体の盤(js/boards/t3-stones.mjs)と同じ手順・同じ長さ。手つきは js/boards/hand2d.js
  // 手元から 1 つ持って来て、打つ人から遠い縁を先に当ててパチッと打つ。取った石・死に石は 1 つずつつまんで、取った人の手元へ。待ったは、打った石を下げてから、取られていた石を戻す
  // cells = 盤の石(死に石は除く)、ended = 終局の片付け。返り値 { one 1 手進んだ, put 打ち終わる時刻, end 全部終わる時刻, old 前の盤 }
  const prevSt = {};
  function stonePlay(A, hs, key, K, cells, last, ended) {
    const HD = window.HAND2D, O = B3.SPR.go, old = prevSt[key] && prevSt[key].h === A.handle ? prevSt[key] : null, me = !A.turned && typeof mode !== 'undefined' && mode === 'pass' ? 0 : A.mySeat, own = (c) => (c - 1 === me ? 1 : -1), svg = document.querySelector('#boardwrap svg'), m = svg.getScreenCTM(), box = svg.getBoundingClientRect(), idx = (sl) => +sl.slice(1);
    const spot = (i) => { const q = K.at(i), k = q.s * K.g; return { x: m.e + m.a * (q.x + (O.w / 2 - O.ax) * k), y: m.f + m.d * (q.y + (O.h / 2 - O.ay) * k), w: m.a * O.w * k, h: m.d * O.h * k }; }, offAt = (c, P, x = .3) => HD.outside(own(c), box.left + box.width / 2 + (P.x - box.left - box.width / 2) * x, P), img = (c) => `<img src="${B3.DIR}go-${+c === 1 ? 'b' : 'w'}.webp" alt="" draggable="false" style="position:absolute;left:0;top:0;width:100%;height:100%">`;
    if (old && old.turned !== A.turned) for (const k of [...hs.was.keys()]) hs.was.set(k, spot(idx(k))); // 盤の向きが変わった時は、今の向きで始める
    const trip = (P, R, up = .3) => { const d = Math.hypot(P.x - R.x, P.y - R.y) / (box.width / 10); return { ms: 150 + 84 * Math.sqrt(d) + 6 * Math.max(0, d - 5), h: R.w * up, lift: 80, lag: .3, brake: .04, hit: .7, grow: .07 }; };
    const added = old ? cells.map((v, i) => (v && !old.cells[i] ? i : -1)).filter((i) => i >= 0) : [], lost = old ? cells.map((v, i) => (!v && old.cells[i] ? i : -1)).filter((i) => i >= 0) : [], one = added.length === 1 && added[0] === last, P1 = one ? spot(last) : null, put = one ? trip(offAt(cells[last], P1), P1) : null, caps = one ? lost.slice().sort((p, q) => { const a = spot(p), c = spot(q); return Math.hypot(a.x - P1.x, a.y - P1.y) - Math.hypot(c.x - P1.x, c.y - P1.y); }) : lost, step = Math.min(one ? 92 : 105, (one ? 640 : 900) / Math.max(1, caps.length)); let n = 0;
    const style = (q) => {
      if (q.to) { const c = +q.b, back = !one && !(old && old.cells[idx(q.to)]), R = spot(idx(q.to)); return { ...(one ? put : trip(offAt(back ? 3 - c : c, R), R)), lift: 40, lag: 0, now: one ? 0 : (lost.length ? 190 : 0) + n++ * 80, tip: own(c) > 0 ? 'top' : 'bottom', html: img(c), wait: false, sound: ['GO', one ? 1 : .6] }; } // 写しで運ぶ(盤の下の「パス」の下をくぐらない)
      const i = idx(q.from), c = +q.a, k = caps.indexOf(i), P = hs.was.get(q.from) || spot(i), take = one || ended; return { ...trip(P, offAt(take ? 3 - c : c, P), .5), lift: 110, lag: .5, now: (one ? put.ms + 130 : ended ? 240 : 0) + k * step, html: img(c) };
    };
    const want = new Map(); cells.forEach((v, i) => { if (v) want.set('c' + i, '' + v); });
    const res = hs.end(want, { style, from: (q) => offAt(one ? +q.b : 3 - q.b, spot(idx(q.to))), to: (q) => { const P = hs.was.get(q.from); return P && offAt(one || ended ? 3 - q.a : +q.a, P); } });
    if (res.ms) { A.anim(res.ms + 40); A.land(-1); } res.late('.h2dot'); prevSt[key] = { h: A.handle, cells: cells.slice(), turned: A.turned }; return { one, put: one && hs.fresh && res.ms ? put.ms : 0, end: hs.fresh ? res.ms : 0, old, els: res.els };
  }
  // そろった列(五目ならべ・モリス)の見せ方。ユーザーが選んだ形(2026-11-15。2027-01-02 に「残して」): 石が順にはね、金の線が伸び、線の上を光が流れ続ける(流れる動きは css/app.css の .wfx.run .wsh)
  const SHEEN = (p, q, w) => `<path class="wsh" pathLength="1" d="M${p.join(' ')}L${q.join(' ')}" stroke="#FFF6D0" stroke-width="${w}" stroke-linecap="round" fill="none"/>`;
  /** 金の線を wait(実際のミリ秒)後から伸ばし、伸び終わってから光を流す */
  const drawLine = (A, wait, grow) => { const g = grow * A.speed; if (wait < -g) return; document.querySelectorAll('#boardwrap .wfx .wl').forEach((e) => e.animate([{ strokeDashoffset: 1, visibility: 'hidden' }, { strokeDashoffset: 1, visibility: 'visible', offset: .001 }, { strokeDashoffset: 0, visibility: 'visible' }], { duration: g, delay: wait, fill: 'backwards' })); document.querySelectorAll('#boardwrap .wfx .wsh').forEach((e) => e.animate([{ visibility: 'hidden' }, { visibility: 'hidden' }], { duration: Math.max(1, wait + g) })); };
  /** その場ではねる(重さのある落ち方。下りた後に小さくもう一度)。h = 絵の高さに対する %、T1 = 初めに触れるまで */
  const hopUp = (A, e, h, at, T1) => { if (!e) return; const fr = []; for (let q = 0; q <= 26; q++) { const k = q / 26, c = 1 / 1.3, u = k < c ? k / c : (k - c) / (1 - c); fr.push({ transform: `translateY(${(-4 * u * (1 - u) * h * (k < c ? 1 : .09)).toFixed(2)}%)` }); } e.style.transformBox = 'fill-box'; e.animate(fr, { duration: T1 * 1.3 * A.speed, delay: at * A.speed }); };
  function gomoku(b, A) {
    pair(A, '黒', '#15151A', '白', '#F6F2E8;border:1px solid #B9AC8C');
    const legal = new Set(A.view.human ? A.view.legal : []);
    const N = 15, K = kayaGrid(N, [48, 52, 56, 108, 112, 116, 168, 172, 176], A.turned);
    B3.preload(['kaya', 'go-b', 'go-w']);
    const s = KAYA.open('kaya', '五目ならべの盤') + K.lines;
    let st = '', taps = '';
    for (let k = 0; k < N * N; k++) { // 奥の石から順に(手前の石の影が、後ろの石にかからないように)
      const i = A.turned ? N * N - 1 - k : k, v = b.cells[i], t = K.top(i);
      if (v) st += `<g data-h2="c${i}">${K.stone(v === 1, i)}${b.last === i ? `<g class="h2dot">${lastMark(t.x, t.y, .85)}</g>` : ''}</g>`;
      taps += tapQ(K.sq(i), i, legal.has(i), K.stone(A.view.toMove === 0, i));
    }
    // そろった 5 つ: 端から順に石がはね、下りた所まで金の線が伸び、線の上を光が流れ続ける(立体の盤と同じ)
    const P = (i) => { const t = K.top(i); return [t.x, t.y]; }, w = b.win && b.win.length >= 2 ? b.win.slice().sort((x, y) => P(x)[0] - P(y)[0] || P(x)[1] - P(y)[1]) : []; if (w.length && b.last === w[0]) w.reverse();
    const wl = w.length ? `<g class="wfx run" pointer-events="none"><path class="wl" pathLength="1" d="M${P(w[0]).join(' ')}L${P(w[w.length - 1]).join(' ')}" stroke="#F5B83D" stroke-width="1.46" stroke-linecap="round" fill="none"/>${SHEEN(P(w[0]), P(w[w.length - 1]), .67)}</g>` : '', hs = window.HAND2D.begin(A);
    A.board(s + `<g>${st}</g>` + wl + taps + '</svg>', (e) => { if (e.i != null && legal.has(+e.i)) A.play(+e.i); });
    const r = stonePlay(A, hs, 'gomoku', K, b.cells, b.last, false);
    if (w.length) {
      const k = A.handle + ':' + w.join(','), now = performance.now(), sp = A.speed, n1 = w.length - 1; if (r.put) lineSeen.gomoku = { k, t0: now + (r.put + 200) * sp }; const g = lineSeen.gomoku; drawLine(A, g && g.k === k && !A.reduce ? g.t0 + 300 * sp - now : -1e9, n1 * 95);
      if (r.put) { w.forEach((i, j) => { const at = r.put + 200 + j * 95; hopUp(A, r.els.get('c' + i), 52, at, 300); A.sfx('STONE', at + 300, { volume: .34, rate: 1.06 + j * .03 }); }); A.anim(r.put + 200 + n1 * 95 + 300 + 720); }
    }
  }

  // ---------------------------------------------------------------- 碁
  function go(b, A) {
    const n = b.n, legal = new Set(A.view.human ? A.view.legal : []), cells = b.board.map((v, i) => (b.dead && b.dead[i] ? 0 : v)), caps = [0, 1].map((s) => b.captures[s] + (b.dead ? b.board.filter((v, i) => v === 2 - s && b.dead[i]).length : 0)); // 終局: 死に石は取り上げて、アゲハマに加える
    pair(A, '黒', '#15151A', '白', '#F6F2E8;border:1px solid #B9AC8C', caps);
    const sp = n === 19 ? [3, 9, 15] : n === 13 ? [3, 6, 9] : [2, 4, 6], K = kayaGrid(n, sp.flatMap((r) => sp.map((c) => r * n + c)), A.turned), G = K.g * 9.6;
    B3.preload(['kaya', 'go-b', 'go-w']);
    const s = KAYA.open('kaya', '碁盤') + K.lines;
    let st = '', taps = '', own = '';
    for (let k = 0; k < n * n; k++) { // 奥の石から順に
      const i = A.turned ? n * n - 1 - k : k, v = cells[i], t = v ? K.top(i) : K.at(i);
      if (v) st += `<g data-h2="c${i}">${K.stone(v === 1, i)}${b.last === i ? `<g class="h2dot">${lastMark(t.x, t.y, G * .15)}</g>` : ''}</g>`;
      if (b.owner && b.owner[i] > 0 && !v) own += `<rect class="gown" data-o="${b.owner[i]}" x="${t.x - G * .17}" y="${t.y - G * .17}" width="${G * .34}" height="${G * .34}" fill="${b.owner[i] === 1 ? '#232529' : '#f3efe3'}" stroke="#7a5a2a" stroke-width=".2"/>`;
      taps += tapQ(K.sq(i), i, legal.has(i) && !v, K.stone(A.view.toMove === 0, i));
    }
    const hs = window.HAND2D.begin(A), ended = !!b.owner;
    A.board(s + own + `<g>${st}</g>` + taps + '</svg>', (e) => { if (e.i != null && legal.has(+e.i)) A.play(+e.i); });
    // 降参は右の共通の「降参」(確認あり)だけにする。前は盤の下の金色の「降参」が確認なしで負けになった(QA 2026-12-04)
    A.acts([{ label: 'パス', move: n * n, enabled: legal.has(n * n) }]);
    const r = stonePlay(A, hs, 'go' + n, K, cells, b.last, ended);
    if (ended) { // 地の印は、石を片付けてから、黒白とも奥から順に
      const k = A.handle + ':' + A.view.moves, now = performance.now(), L = ['1', '2'].map((o) => [...document.querySelectorAll(`#boardwrap .gown[data-o="${o}"]`)]), m = Math.max(1, L[0].length, L[1].length); if (r.old && lineSeen.goEnd !== k && hs.fresh) lineSeen.terr = { k, t0: now + Math.max(200, r.end + 90) * A.speed, step: Math.min(26, 520 / m) * A.speed }; lineSeen.goEnd = k; const g = lineSeen.terr;
      if (g && g.k === k && !A.reduce) { L.forEach((l) => l.forEach((e, j) => window.HAND2D.hide(A, e, (g.t0 + j * g.step - now) / A.speed))); A.anim(Math.max(0, g.t0 + m * g.step - now) / A.speed + 40); }
    } else lineSeen.goEnd = null;
  }

  // ---------------------------------------------------------------- ナインメンズモリス
  const MP = [[0, 0], [3, 0], [6, 0], [1, 1], [3, 1], [5, 1], [2, 2], [3, 2], [4, 2], [0, 3], [1, 3], [2, 3], [4, 3], [5, 3], [6, 3], [2, 4], [3, 4], [4, 4], [1, 5], [3, 5], [5, 5], [0, 6], [3, 6], [6, 6]];
  const ML = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11], [12, 13, 14], [15, 16, 17], [18, 19, 20], [21, 22, 23], [0, 9, 21], [3, 10, 18], [6, 11, 15], [1, 4, 7], [16, 19, 22], [8, 12, 17], [5, 13, 20], [2, 14, 23]];
  // 動きは立体の盤(js/boards/t3-stones.mjs)と同じ手順・同じ長さ: 手元から持って来て置く、隣へは線の上を滑らせる、飛ぶ時は持ち上げて運ぶ、取った駒はつまんで取った人の手元へ。手つきは js/boards/hand2d.js
  let prevMo = null;
  function morris(b, A) {
    pair(A, '白', '#F6F2E8;border:1px solid #B9AC8C', '黒', '#15151A', [b.inHand[0] + b.board.filter((v) => v === 1).length, b.inHand[1] + b.board.filter((v) => v === 2).length]);
    const legal = new Set(A.view.human ? A.view.legal : []), HD = window.HAND2D, moves = A.view.moves, hand = b.inHand.join();
    const K = 13.4, SZ = 1.06, T = A.turned ? -1 : 1, C = (i) => [(MP[i][0] - 3) * 1.4 * T, (3 - MP[i][1]) * 1.52 * T], at = (i) => KAYA.at(...C(i)), top = (i) => KAYA.at(...C(i), b.board[i] ? .36 * SZ : 0), X = (i) => top(i).x, Y = (i) => top(i).y;
    B3.preload(['kaya', 'go-b', 'go-w']);
    const stone = (i, v) => KAYA.img('go', v === 1 ? 'go-w' : 'go-b', at(i), SZ), ring = (i, attr) => KAYA.disc(...C(i), .58, `fill="none" ${attr}`);
    let s = KAYA.open('kaya', 'ナインメンズモリスの盤');
    s += `<path d="${ML.map(([a, , c]) => KAYA.line(...C(a), ...C(c))).join('')}" fill="none" stroke="#4a3522" stroke-width=".55" stroke-linecap="round"/>`;
    const selFrom = A.sel != null ? A.sel : -1, targets = new Set(), dest = b.last >= 0 && b.last < 24 ? b.last : b.last >= 100 && b.last < 1000 ? (b.last - 100) % 24 : -1;
    if (selFrom >= 0) for (let t = 0; t < 24; t++) if (legal.has(100 + selFrom * 24 + t)) targets.add(t);
    let st = '', marks = '', taps = '';
    for (let k = 0; k < 24; k++) { // 奥の駒から順に
      const i = A.turned ? 23 - k : k, v = b.board[i];
      s += KAYA.disc(...C(i), .13, 'fill="#4a3522"');
      if (v) st += `<g data-h2="c${i}">${stone(i, v)}${dest === i ? `<g class="h2dot">${lastMark(X(i), Y(i), 1.15)}</g>` : ''}</g>`;
      if (selFrom === i) s += ring(i, 'stroke="#B98318" stroke-width="1.1"');
      if (targets.has(i) || (legal.has(i) && !v)) marks += `<g class="h2dot">${KAYA.disc(...C(i), .19, 'fill="#B98318"')}</g>`;
      if (legal.has(1000 + i)) marks += `<g class="h2dot">${ring(i, 'stroke="#b5503f" stroke-width="1" stroke-dasharray="1.6 1.2"')}</g>`;
      taps += KAYA.disc(...C(i), .66, `fill="transparent" data-i="${i}"`);
    }
    // 3 つそろった(ミル): 最後に置いた・動かした駒を含む列(盤の状態から描くので、通信対戦の描き直しでも消えない)。取る駒を選んだら、列の印はゆっくり消す(1 回だけ)
    const u = K * .38, P = (i) => [X(i), Y(i)], rings = (l) => l.map((i) => `<circle class="mrg" data-n="${i}" cx="${X(i)}" cy="${Y(i)}" r="${u * .98}" fill="none" stroke="#F5B83D" stroke-width="${u * .17}"/>`).join(''), wl = (l) => `<path class="wl" pathLength="1" d="M${P(l[0]).join(' ')}L${P(l[2]).join(' ')}" stroke="#F5B83D" stroke-width="${u * .36}" stroke-linecap="round" fill="none"/>${SHEEN(P(l[0]), P(l[2]), u * .17)}`;
    let ml = ''; const tris = dest >= 0 && b.board[dest] ? ML.filter((l) => l.includes(dest) && l.every((j) => b.board[j] === b.board[dest])).map((l) => (l[0] === dest ? l.slice().reverse() : l)) : [], all = [...new Set(tris.flat())], mt = lineSeen.morrisTri;
    if (tris.length) { lineSeen.morrisTri = { h: A.handle, tris, v: b.board[dest] }; ml = `<g class="wfx run" pointer-events="none">${rings(all)}${tris.map(wl).join('')}</g>`; } else if (b.last >= 1000 && mt && mt.h === A.handle && mt.tris.flat().every((j) => b.board[j] === mt.v)) { const k = A.handle + ':out:' + b.last; if (lineSeen.morrisOut !== k) { lineSeen.morrisOut = k; ml = `<g class="wfx run wout" pointer-events="none">${rings([...new Set(mt.tris.flat())])}${mt.tris.map(wl).join('')}</g>`; } } else lineSeen.morrisTri = null;
    const hs = HD.begin(A);
    A.board(s + `<g>${st}</g>` + marks + ml + taps + '</svg>', (e) => {
      if (e.i == null) return; const i = +e.i;
      if (legal.has(1000 + i)) return A.play(1000 + i);
      if (legal.has(i)) return A.play(i);
      if (selFrom >= 0 && legal.has(100 + selFrom * 24 + i)) { A.sel = null; return A.play(100 + selFrom * 24 + i); }
      const has = [...legal].some((m) => m >= 100 && m < 1000 && Math.floor((m - 100) / 24) === i);
      A.sel = b.board[i] === A.mySeat + 1 && has && selFrom !== i ? i : null; A.redraw();
    });
    // ---- 動き
    const old = prevMo && prevMo.h === A.handle ? prevMo : null, ahead = !!old && moves > old.moves, me = !A.turned && typeof mode !== 'undefined' && mode === 'pass' ? 0 : A.mySeat, own = (v) => (v - 1 === me ? 1 : -1), O = B3.SPR.go, svg = document.querySelector('#boardwrap svg'), m = svg.getScreenCTM(), box = svg.getBoundingClientRect(), idx = (sl) => +sl.slice(1);
    const spot = (i) => { const q = at(i), k = q.s * SZ; return { x: m.e + m.a * (q.x + (O.w / 2 - O.ax) * k), y: m.f + m.d * (q.y + (O.h / 2 - O.ay) * k), w: m.a * O.w * k, h: m.d * O.h * k }; }, unit = Math.abs(spot(9).x - spot(14).x) / 6, off = (v, Q) => HD.outside(own(v), box.left + box.width / 2 + (Q.x - box.left - box.width / 2) * .5, Q), next = (a, c) => ML.some((l) => { const i = l.indexOf(a), j = l.indexOf(c); return i >= 0 && j >= 0 && Math.abs(i - j) === 1; }), img = (v) => `<img src="${B3.DIR}go-${+v === 1 ? 'w' : 'b'}.webp" alt="" draggable="false" style="position:absolute;left:0;top:0;width:100%;height:100%">`;
    if (old && old.turned !== A.turned) for (const k of [...hs.was.keys()]) hs.was.set(k, spot(idx(k))); // 盤の向きが変わった時は、今の向きで始める
    const want = new Map(); b.board.forEach((v, i) => { if (v) want.set('c' + i, '' + v); }); let n = 0;
    const trip = (Q, R, up, slow = 0) => { const d = Math.hypot(Q.x - R.x, Q.y - R.y) / unit; return { ms: 176 + 106 * Math.sqrt(d) + 14 * Math.max(0, d - 5) + slow, h: R.w * up, lift: 110, lag: .34, brake: .05, hit: .6, grow: .07, tip: R.y < Q.y ? 'bottom' : 'top' }; };
    const style = (q, px, P1) => {
      const now = ahead ? 0 : n++ * 80; if (!q.to) { const P0 = hs.was.get(q.from); return { ...trip(P0, P1, .5, A.view.outcome ? 110 : 20), lag: .5, tip: null, now, html: img(q.a) }; }
      if (q.from) { const a = idx(q.from), c = idx(q.to); return next(a, c) ? { ms: 176 + 88 * px / unit, h: 0, lift: 1, lag: 0, brake: 0, grow: 0, now, sound: ['WOOD', .5, 1.1] } : { ...trip(hs.was.get(q.from) || P1, P1, .42), now, sound: ['WOOD', 1] }; }
      return { ...trip(off(ahead ? +q.b : 3 - q.b, P1), P1, .34), now, html: img(q.b), wait: false, sound: ['WOOD', ahead ? 1 : .7] };
    };
    const res = hs.end(want, { style, cost: (s0, a, s1, c) => (a !== c || !old || old.hand !== hand ? 1e9 : Math.hypot(C(idx(s0))[0] - C(idx(s1))[0], C(idx(s0))[1] - C(idx(s1))[1]) + (next(idx(s0), idx(s1)) ? 0 : 50)), from: (q) => off(ahead ? +q.b : 3 - q.b, spot(idx(q.to))), to: (q) => { const Q = hs.was.get(q.from); return Q && off(ahead ? 3 - q.a : +q.a, Q); } });
    let end = res.ms; res.late('.h2dot');
    if (tris.length) { // 端から順にはね、下りた駒から輪がポンと付く。最後に金の線が伸びて、光が流れる(立体の盤と同じ)
      const k = A.handle + ':' + all.join(), now = performance.now(), sp = A.speed, go = ahead && hs.fresh && res.ms > 0, t1 = (all.length - 1) * 115 + 320; if (go) lineSeen.morris = { k, t0: now + (res.ms + 130) * sp }; const g = lineSeen.morris, t0 = g && g.k === k && !A.reduce ? g.t0 - now : -1e9;
      document.querySelectorAll('#boardwrap .mrg').forEach((e) => { const d = t0 + (all.indexOf(+e.dataset.n) * 115 + 270) * sp; if (d < -190 * sp) return; e.style.transformBox = 'fill-box'; e.style.transformOrigin = 'center'; e.animate([{ visibility: 'hidden', transform: 'scale(.74)' }, { visibility: 'visible', transform: 'scale(.74)', offset: .001 }, { visibility: 'visible', transform: 'scale(1.18)', offset: .5 }, { visibility: 'visible', transform: 'scale(1)' }], { duration: 190 * sp, delay: d, fill: 'backwards' }); }); drawLine(A, t0 + t1 * sp, 240);
      if (go) {
        all.forEach((i, j) => { const a = res.ms + 130 + j * 115; hopUp(A, res.els.get('c' + i), 40, a, 270); A.sfx('WOOD', a + 270, { volume: .46, rate: 1.16 + j * .03 }); }); end = res.ms + 130 + t1 + 240;
        document.querySelectorAll('#boardwrap .h2dot').forEach((e) => { if (!e.closest('[data-h2]')) HD.hide(A, e, end); });
      }
    }
    if (res.ms) { A.anim(end + 40); A.land(-1); } prevMo = { h: A.handle, moves, hand, turned: A.turned };
  }

  // ---------------------------------------------------------------- チェッカー(跳んだ道筋どおりに動かす)
  // 動きは立体の盤(js/boards/t3-chess.mjs)と同じ手順・同じ長さ。跳ぶ時はマスを 1 つずつ打ち、取った駒は跳び終えてから順に集める。手つきは js/boards/hand2d.js
  let prevCk = null;
  function checkers(b, A) {
    pair(A, '黒', '#15151A', '白', '#F6F2E8;border:1px solid #B9AC8C');
    const me = A.mySeat, flip = me === 1, HD = window.HAND2D, moves = A.view.moves, human = A.view.human, lp = b.lastPath || [], old = prevCk && prevCk.h === A.handle ? prevCk : null, moved = !!old && old.moves !== moves, ahead = moved && moves > old.moves, one = ahead && moves === old.moves + 1 && lp.length > 1;
    const D = (i) => { const r = Math.floor(i / 8), c = i % 8; return flip ? [7 - r, 7 - c] : [r, c]; };
    B3.preload(['chess', 'man-w', 'man-b', 'man-wk', 'man-bk']);
    const C = (i, z = 0) => { const [r, c] = D(i); return CHB.at(c - 3.5, 3.5 - r, z); }, Q = (i, e = 0) => { const [r, c] = D(i); return CHB.quad(c - 4 + e, 4 - r - e, c - 3 - e, 3 - r + e); };
    const paths = human ? b.paths : [];
    // 選んだ道が今の合法手に無い(相手の手・時間切れの手の後)なら、選択を捨てる
    const prefix = Array.isArray(A.sel) && paths.some((p) => A.sel.every((v, j) => p[j] === v)) ? A.sel : null;
    const cand = prefix ? paths.filter((p) => prefix.every((v, j) => p[j] === v)) : [], next = new Set(cand.filter((p) => p.length > prefix.length).map((p) => p[prefix.length])), starts = new Set(paths.map((p) => p[0]));
    const side = (v) => (v >= 3 ? 1 : 0), king = (v) => v === 2 || v === 4, own = (o) => (o === me ? 1 : -1), name = (v, k = king(v)) => `man-${side(v) ? 'w' : 'b'}${k ? 'k' : ''}`;
    // 選んだ駒は少し持ち上げる。途中のマスまで進めた駒は、そのマスにいる
    const where = (i) => (prefix && prefix[0] === i ? (prefix.length > 1 ? C(prefix[prefix.length - 1]) : C(i, .2)) : C(i));
    let s = CHB.open('chess', 'チェッカーの盤'), st = '', taps = '';
    new Set(lp).forEach((i) => { s += `<polygon class="q-last" points="${Q(i, .03)}"/>`; });
    for (let k = 0; k < 64; k++) { // 奥の段から順に
      const i = flip ? 63 - k : k, v = b.cells[i], here = prefix && prefix[prefix.length - 1] === i;
      if (here || (v && !prefix && starts.has(i))) s += `<polygon class="${prefix ? 'q-from' : 'q-able'}" points="${Q(i, .05)}"/>`;
      if (v) st += `<g data-h2="c${i}">${CHB.img('man', name(v), where(i))}</g>`;
      if (next.has(i)) { const [r, c] = D(i); s += `<polygon class="q-to" points="${Q(i, .03)}"/>` + CHB.disc(c - 3.5, 3.5 - r, .15, 'class="q-dot"'); }
      taps += `<polygon points="${Q(i)}" fill="transparent" data-i="${i}"/>`;
    }
    const hs = HD.begin(A);
    A.board(s + `<g>${st}</g>` + taps + '</svg>', (e) => {
      if (e.i == null || !human) return; const i = +e.i;
      if (prefix && next.has(i)) {
        const np = prefix.concat(i), done = paths.findIndex((p) => p.length === np.length && p.every((v, j) => v === np[j])), longer = paths.some((p) => p.length > np.length && np.every((v, j) => p[j] === v));
        if (done >= 0 && !longer) { A.sel = null; return A.play(done); }
        A.sel = np; return A.redraw();
      }
      A.sel = starts.has(i) && !(prefix && prefix[0] === i && prefix.length === 1) ? [i] : null; A.redraw();
    });
    // ---- 動き
    const svg = document.querySelector('#boardwrap svg[aria-label="チェッカーの盤"]'), m = svg.getScreenCTM(), box = svg.getBoundingClientRect(), cell = m.a * CHB.at(0, 0).s, O = B3.SPR.man, UP = .0756 * O.h * cell; // UP = キングの上の 1 枚の高さ
    const spot = (i, z = 0) => { const q = C(i, z), k = q.s; return { x: m.e + m.a * (q.x + (O.w / 2 - O.ax) * k), y: m.f + m.d * (q.y + (O.h / 2 - O.ay) * k), w: m.a * O.w * k, h: m.d * O.h * k }; }, upper = (P) => ({ ...P, y: P.y - UP * P.w / (O.w * cell) });
    const img = (v, k) => `<img src="${B3.DIR}${name(+v, k)}.webp" alt="" draggable="false" style="position:absolute;left:0;top:0;width:100%;height:100%">`, offAt = (sd, P, x = .3) => HD.outside(sd, box.left + box.width / 2 + (P.x - box.left - box.width / 2) * x, P), idx = (sl) => +sl.slice(1), snd = (v, r = 1) => ['WOOD', v, r];
    const far = (P, R) => Math.hypot(P.x - R.x, P.y - R.y) / cell, tip = (P, R) => (R.y < P.y - 2 ? 'bottom' : 'top'); // 進む側と反対の縁から先に触れる
    const trip = (P, R, { jump = false, slow = 0, held = false } = {}) => { const d = far(P, R); return { ms: Math.max(150, 178 + 108 * Math.sqrt(d) + 15 * Math.max(0, d - 5) - (held ? 40 : 0) + slow), h: cell * (jump ? .34 : .1), lift: 110, lag: .34, hit: .6, grow: .05, tip: tip(P, R) }; };
    if (moved && old.flip !== flip) for (const k of [...hs.was.keys()]) hs.was.set(k, spot(idx(k))); // 盤の向きが変わった時は、今の向きで始める
    // 指した駒: 途中のマスを 1 つずつ打つ。自分で途中まで進めてあれば、その続きから
    const f = lp[0], to = lp[lp.length - 1], v1 = one ? b.cells[to] : 0, v0 = one ? old.cells[f] : 0, crown = one && king(v1) && !king(v0), pre = one && old.sel && old.sel.length > 1 && old.sel.every((v, j) => lp[j] === v) ? old.sel.length - 1 : 0, caps = [], hops = [];
    if (one) for (let k = 0; k < lp.length - 1; k++) {
      const jump = Math.abs(lp[k + 1] - lp[k]) > 9, last = k === lp.length - 2; if (jump) caps.push((lp[k] + lp[k + 1]) / 2); if (k < pre) continue;
      const P = (hops.length ? null : hs.was.get('c' + f)) || spot(lp[k]), R = spot(lp[k + 1]); hops.push({ P0: P, P1: R, ...trip(P, R, { jump, held: !hops.length && !!old.sel, slow: king(v0) ? 20 : 0 }), sound: snd(last ? 1 : .8, king(v0) ? .88 : 1) });
    }
    const main = hops.reduce((a, q) => a + q.ms, 0), HX = (o) => ({ ...o, hops, ms: main, now: 0 });
    // キングの上の 1 枚(相手が重ねる。待ったでは外す)
    const P1 = one && spot(to), top = crown ? (() => { const R = upper(P1), P = offAt(-own(side(v1)), P1, .6); return { ...trip(P, R, { jump: true, slow: 30 }), P0: P, P1: R, at: main + 70, h: cell * .3, lift: 40, lag: 0, html: img(v1, false), wait: false, sound: snd(.9, 1.16) }; })() : null;
    let n = 0; const style = (q, px) => {
      const i0 = q.from ? idx(q.from) : -1, i1 = q.to ? idx(q.to) : -1, P = q.from ? hs.was.get(q.from) : offAt(own(side(+q.b)), spot(i1)), R = q.to ? spot(i1) : P;
      if (one && i0 === f && i1 === to) return crown ? HX({ html: img(q.a), stay: top.at + top.ms - main, and: top }) : HX({});
      if (!q.to) { // 取られた駒は、跳び終えてから、取った人が順に集める。キングは上の 1 枚から
        const k = one ? caps.indexOf(i0) : -1, sd = one ? own(1 - side(+q.a)) : own(side(+q.a)), E = offAt(sd, P), o = { ...trip(P, E), h: cell * .36, lag: .5, html: img(q.a, false), tip: null }, w = (j) => (one ? main + 20 : 0) + 112 * (caps.slice(0, Math.max(0, k)).reduce((a, c) => a + (king(old.cells[c]) ? 2 : 1), 0) + (one ? 0 : n) + j);
        if (!king(+q.a)) { const at = w(0); n++; return { ...o, now: at }; } const a0 = w(0), a1 = w(1); n += 2; return { ...o, now: a1, and: { ...o, P0: upper(P), P1: upper(E), at: a0 } };
      }
      const o = { ...trip(P, R, { jump: true }), sound: snd(.7), at: n++ * 70 }; if (!q.from) return { ...o, lift: 40, lag: 0, wait: false };
      if (king(+q.a) && !king(+q.b)) { const E = offAt(-own(side(+q.a)), P, .6); o.at += 150; o.and = { ...trip(P, E), P0: upper(P), P1: upper(E), at: o.at - 150, h: cell * .36, html: img(q.a, false), tip: null }; }
      return o;
    };
    const want = new Map(); b.cells.forEach((v, i) => { if (v) want.set('c' + i, '' + v); });
    const cost = (s0, a, s1, c) => { const [r0, c0] = D(idx(s0)), [r1, c1] = D(idx(s1)); return side(+a) !== side(+c) || (one && (idx(s0) === f) !== (idx(s1) === to)) ? 1e9 : Math.hypot(r0 - r1, c0 - c1) + (king(+a) !== king(+c) ? 2 : 0); };
    // 始まり: 両者が、前の列から順に、端から端へ折り返しながら 1 枚ずつ並べる
    const start = (sl, k, P) => { const [r, c] = D(idx(sl)), mine = own(side(+k)) > 0, row = mine ? r - 5 : 2 - r, x = (c - (c & 1)) / 2, j = row * 4 + (row % 2 ? 3 - x : x), from = offAt(mine ? 1 : -1, P, .9); return { from, ...trip(from, P), at: 80 + j * 66 + (mine ? 0 : 20), h: cell * .26, lift: 40, lag: 0, wait: false, sound: mine ? snd(j % 2 ? .3 : .42) : null }; };
    const res = hs.end(want, { cost, style, wait: 60, start: !old && !moves ? start : null, from: (q) => offAt(moved && !ahead ? -own(side(+q.b)) : own(side(+q.b)), spot(idx(q.to))), to: (q) => { const P = hs.was.get(q.from); return P && offAt(one ? own(1 - side(+q.a)) : own(side(+q.a)), P); } });
    let end = Math.max(res.ms, 0); if (crown && res.ms) end = Math.max(end, top.at + top.ms);
    if (one && f === to && hs.fresh) { const e = res.els.get('c' + to); HD.move(A, 'c' + to, '' + v1, e, hops[0].P0, HX({})); end = Math.max(end, main); } // 一回りして元のマスへ戻る手
    // 選んで持ち上げる・やめて下ろす・途中のマスまで跳ぶ
    if (old && !moved && hs.fresh) for (const i of new Set([old.sel && old.sel[0], prefix && prefix[0]])) {
      const e = i != null && res.els.get('c' + i), P = e && hs.was.get('c' + i); if (!P) continue; const R = HD.at(e), d = far(P, R); if (d < .02) continue; const near = d < .35, K = king(b.cells[i]);
      HD.move(A, 'c' + i, '' + b.cells[i], e, P, near ? { ms: 120, h: 0, lift: 60, lag: 0, hit: .3, sound: prefix && prefix[0] === i ? null : snd(.3) } : { ...trip(P, R, { jump: true, held: old.sel && old.sel.length === 1 }), sound: snd(.8, K ? .88 : 1) });
    }
    if (end) A.anim(end + 30); if (end && moved) A.land(-1); res.late('.q-last'); res.late('.q-able');
    prevCk = { h: A.handle, moves, cells: b.cells.slice(), sel: prefix, flip };
  }

  // ---------------------------------------------------------------- チェス
  // 動きは立体の盤(js/boards/t3-chess.mjs)と同じ手順・同じ長さ。重い駒ほどゆっくり、低く運ぶ。手つきは js/boards/hand2d.js
  const CHK = { 1: 'P', 2: 'N', 3: 'B', 4: 'R', 5: 'Q', 6: 'K' }, CH_NAME = { 5: 'クイーン', 4: 'ルーク', 3: 'ビショップ', 2: 'ナイト' }, CH_MASS = { 1: .6, 2: .86, 3: .84, 4: .98, 5: 1.12, 6: 1.25 }, CH_RATE = { 1: 1.14, 2: 1, 3: 1.05, 4: .94, 5: .9, 6: .84 };
  const cFrom = (m) => m & 63, cTo = (m) => (m >> 6) & 63, cPro = (m) => (m >> 12) & 15;
  let prevCh = null;
  function chess(b, A) {
    pair(A, '白', '#F6F2E8;border:1px solid #B9AC8C', '黒', '#15151A');
    const me = A.mySeat, flip = me === 1, HD = window.HAND2D, moves = A.view.moves, legal = A.view.legal, human = A.view.human, out = A.view.outcome;
    const D = (i) => { const r = Math.floor(i / 8), c = i % 8; return flip ? [7 - r, 7 - c] : [r, c]; };
    const old = prevCh && prevCh.h === A.handle ? prevCh : null, moved = !!old && old.moves !== moves, ahead = moved && moves > old.moves, ask = old && !moved && old.ask && human ? old.ask : null; // ask = 「何に変えますか」の窓が出ている間。歩を行き先まで運んで、つまんだまま待つ
    const sel = A.sel, targets = new Map();
    if (sel != null && human) for (const m of legal) if (cFrom(m) === sel) { const t = cTo(m); (targets.get(t) || targets.set(t, []).get(t)).push(m); }
    const movable = new Set(human ? legal.map(cFrom) : []);
    B3.preload(['chess', ...[...'PNBRQK'].flatMap((k) => ['chess-w' + k, 'chess-b' + k])]);
    const C = (i, z = 0) => { const [r, c] = D(i); return CHB.at(c - 3.5, 3.5 - r, z); }, Q = (i, e = 0) => { const [r, c] = D(i); return CHB.quad(c - 4 + e, 4 - r - e, c - 3 - e, 3 - r + e); };
    // 詰み・降参で負けた側のキングは、空いている側へ倒れている(絵に付いている影は切り取り、倒れた向きの影を下に置く)
    const lie = out && out.winner >= 0 && /チェックメイト|降参/.test(out.reason || '') ? b.board.indexOf(out.winner === 0 ? -6 : 6) : -1, lieD = (() => { if (lie < 0) return 0; const [r, c] = D(lie), free = (q) => c + q >= 0 && c + q < 8 && !b.board[flip ? (7 - r) * 8 + 7 - c - q : r * 8 + c + q]; return free(1) ? 1 : free(-1) ? -1 : c > 3 ? -1 : 1; })();
    let s = CHB.open('chess', 'チェスの盤'); if (lie >= 0) { const q = C(lie); s += `<defs><radialGradient id="chLie"><stop offset=".25" stop-color="#1c0f06" stop-opacity=".46"/><stop offset="1" stop-color="#1c0f06" stop-opacity="0"/></radialGradient></defs>`; }
    const lastF = b.last >= 0 ? cFrom(b.last) : -1, lastT = b.last >= 0 ? cTo(b.last) : -1, name = (v) => `chess-${v > 0 ? 'w' : 'b'}${CHK[Math.abs(v)]}`;
    const where = (i) => { if (ask && ask.from === i) { const [r, c] = D(i), [r1, c1] = D(ask.to), n = Math.hypot(r - r1, c - c1) || 1, e = b.board[ask.to] ? .66 / n : 0; return CHB.at(c1 + (c - c1) * e - 3.5, 3.5 - r1 - (r - r1) * e, b.board[ask.to] ? .34 : .24); } return C(i, sel === i && human ? .2 : 0); };
    // 駒の胴も押せるように、マスの四角に駒の胴の四角を足す(手前の駒が上。行き先に選べるマスは、マスの四角を一番上に置く)
    const TALL = { 1: 5, 2: 6.6, 3: 6.6, 4: 5.6, 5: 7.4, 6: 9 };
    let st = '', taps = '', tapsTo = '';
    for (let k = 0; k < 64; k++) { // 奥の段から順に(手前の駒が、奥の駒の前に重なる)
      const i = flip ? 63 - k : k, v = b.board[i], [r, c] = D(i), at = C(i);
      if (i === lastF || i === lastT) s += `<polygon class="q-last" points="${Q(i, .03)}"/>`;
      if (b.check && v === 6 * (b.turn === 0 ? 1 : -1) && !out) s += `<polygon class="q-chk" points="${Q(i)}"/>`;
      if (v && sel === i) s += `<polygon class="q-from" points="${Q(i, .03)}"/>`;
      if (targets.has(i) && (!ask || ask.to === i)) { const cap = v && (v > 0) !== (me === 0) && A.caps; s += `<polygon class="${cap ? 'q-cap' : 'q-to'}" points="${Q(i, cap ? .05 : .03)}"/>`; if (!cap) s += CHB.disc(c - 3.5, 3.5 - r, .15, 'class="q-dot"'); }
      if (i === lie) s += `<ellipse class="q-lie" cx="${at.x + (lieD * .62 + .1) * at.s}" cy="${at.y + .1 * at.s}" rx="${.86 * at.s}" ry="${.36 * at.s}" fill="url(#chLie)"/>`;
      if (v) st += `<g data-h2="c${i}">${CHB.img('chess', name(v), where(i), 1, i === lie ? 'class="ck-lie"' : '')}</g>`;
      const quad = 'M' + Q(i).split(' ').join('L') + 'Z', h = v ? TALL[Math.abs(v)] * at.s / 10 : 0, w = 2.7 * at.s / 10;
      if (targets.has(i)) tapsTo += `<path d="${quad}" fill="transparent" data-i="${i}"/>`;
      else taps += `<path d="${quad}${v ? `M${at.x - w} ${at.y - h}h${2 * w}v${h}h${-2 * w}Z` : ''}" fill="transparent" data-i="${i}"/>`;
    }
    taps += tapsTo; const hs = HD.begin(A);
    // from の駒を i へ動かす(1 つなら打つ。昇格の候補が複数なら、歩を行き先まで運んでから選ぶ)。動かせなければ false
    const moveTo = (from, i) => {
      const ms = from != null ? legal.filter((m) => cFrom(m) === from && cTo(m) === i) : []; if (!ms.length) return false;
      if (ms.length === 1) { A.sel = null; const was = humanMoving; A.play(ms[0]); return !was && humanMoving; } // 受け付けられなかった手(前の人の駒がまだ動いている間など)は、駒を元のマスへ戻す
      const a0 = prevCh.ask; if (a0 && a0.from === from && a0.to === i) return true; const q = prevCh.ask = { from, to: i, ms: 0 }, mine = () => prevCh && prevCh.ask === q; A.sel = from; A.redraw();
      const open = () => { if (mine()) A.sheet(`<h2>何に変えますか</h2><div class="btns promo">${ms.map((m) => `<button class="btn" data-m="${m}">${CH_NAME[cPro(m)] || '成らない'}</button>`).join('')}</div>`, (el) => {
        if (!mine()) return A.closeSheet(); el.querySelectorAll('button[data-m]').forEach((x) => (x.onclick = () => { q.done = true; A.closeSheet(); A.sel = null; (A.playSoon || A.play)(+x.dataset.m); }));
        const look = () => { if (q.done || !mine()) return; if (A.sheetOpen()) return void setTimeout(look, 120); prevCh.ask = null; A.sel = null; A.redraw(); }; setTimeout(look, 200); // 選ばずに閉じたら、歩を元のマスへ戻す
      }); };
      if (q.ms > 8 && !A.reduce) A.later(q.ms, open); else open(); return true;
    };
    A.board(s + `<g>${st}</g>` + taps + '</svg>', (e) => {
      if (e.i == null || !human) return; const i = +e.i;
      if (moveTo(sel, i)) return; prevCh.ask = null;
      A.sel = movable.has(i) && sel !== i ? i : null; A.redraw();
    });
    // 設定「駒の動かし方」がドラッグ・両方の時は、駒を押したまま行き先へ動かして放しても指せる(QA PC-IN-04)
    const svgEl = document.querySelector('#boardwrap svg[aria-label="チェスの盤"]');
    if (svgEl && human && !(typeof S !== 'undefined' && S.set && S.set.drag === 'クリック')) svgEl.onpointerdown = (e) => {
      if (e.button !== 0) return;
      const t = e.target.closest && e.target.closest('[data-i]'); if (!t) return;
      const from = +t.dataset.i; if (!movable.has(from)) return;
      const pc = svgEl.querySelector(`[data-h2="c${from}"]`), ctm = svgEl.getScreenCTM(); if (!pc || !ctm) return;
      const sx = e.clientX, sy = e.clientY, z0 = C(from).y - C(from, .28).y; let moved = false;
      const mv = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        const dx = ev.clientX - sx, dy = ev.clientY - sy;
        if (!moved && Math.hypot(dx, dy) < 6) return;
        if (!moved) { pc.parentNode.append(pc); pc.getAnimations().forEach((a) => a.cancel()); } // 動かす間は、ほかの駒より手前に出す
        moved = true; pc.setAttribute('transform', `translate(${dx / ctm.a},${dy / ctm.d - z0 * Math.min(1, Math.hypot(dx, dy) / 20)})`); pc.style.pointerEvents = 'none';
      };
      const up = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
        if (!moved) return;
        if (typeof dragJust !== 'undefined') { dragJust = true; setTimeout(() => { dragJust = false; }, 0); }
        // 駒は放した所に置いたまま(次に描く時、そこから行き先へ下ろす・元のマスへ戻す)
        pc.style.pointerEvents = ''; prevCh.ask = null; prevCh.drag = from; if (ev.type === 'pointercancel') return A.redraw();
        // 放した所は、駒の足元のマスで決める(駒の頭をつかんで動かした時も、見た目どおりに置ける)。そこへ行けない時は、指した所のマス
        const base = C(from), g = CHB.cam.inv((base.x + (ev.clientX - sx) / ctm.a) / B3.U, (base.y + (ev.clientY - sy) / ctm.d) / B3.U), c1 = Math.floor(g.x + 4), r1 = Math.floor(4 - g.y);
        const under = c1 >= 0 && c1 < 8 && r1 >= 0 && r1 < 8 ? (flip ? (7 - r1) * 8 + 7 - c1 : r1 * 8 + c1) : -1;
        const hit = under === from ? null : document.elementsFromPoint(ev.clientX, ev.clientY).find((x) => x.dataset && x.dataset.i != null && svgEl.contains(x));
        if (!(under >= 0 && under !== from && moveTo(from, under)) && !(hit && moveTo(from, +hit.dataset.i))) { A.sel = null; A.redraw(); }
      };
      addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    };

    // ---- 動き
    const want = new Map(); b.board.forEach((v, i) => { if (v) want.set('c' + i, '' + v); });
    const box = svgEl.getBoundingClientRect(), cell = box.width / CHB.W * CHB.at(0, 0).s, rc = (sl) => D(+sl.slice(1)), kind = (k) => Math.abs(+k), side = (k) => ((+k > 0 ? 0 : 1) === me ? 1 : -1), img = (k) => `<img src="${B3.DIR}${name(+k)}.webp" alt="" draggable="false" style="position:absolute;left:0;top:0;width:100%;height:100%">`;
    const time = (k, d, held) => Math.max(150, (206 + 116 * Math.sqrt(d) + 15 * Math.max(0, d - 5)) * (.85 + .2 * CH_MASS[k]) - (held ? 46 : 0)), snd = (k, v) => ['CHESS', v * (.72 + .26 * CH_MASS[k]), CH_RATE[k]], spot = (sl) => { const e = document.querySelector(`#boardwrap [data-h2="${sl}"]`); return e && HD.at(e); };
    const offAt = (sd, P) => HD.outside(sd, box.left + box.width / 2 + (P.x - box.left - box.width / 2) * .4, P); // その人の手元(画面の外)
    const v0 = ahead ? old.cells[lastF] : 0, v1 = ahead ? b.board[lastT] : 0, pro = ahead && !!v0 && kind(v0) !== kind(v1), ep = ahead && kind(v0) === 1 && !old.cells[lastT] && (lastF & 7) !== (lastT & 7) ? (lastF & 56) | (lastT & 7) : -1, capAt = ep >= 0 ? ep : lastT, one = ahead && moves === old.moves + 1, castle = one && kind(v1) === 6 && Math.abs((lastF & 7) - (lastT & 7)) === 2;
    if (moved && old.flip !== flip) { const m = svgEl.getScreenCTM(), O = B3.SPR.chess; for (const k of [...hs.was.keys()]) { const q = C(+k.slice(1)); hs.was.set(k, { x: m.e + m.a * (q.x + (O.w / 2 - O.ax) * q.s), y: m.f + m.d * (q.y + (O.h / 2 - O.ay) * q.s), w: m.a * O.w * q.s, h: m.d * O.h * q.s }); } } // 盤の向きが変わった時は、今の向きで始める
    const P0 = ahead && hs.was.get('c' + lastF), P1 = ahead && spot('c' + lastT), held = !!P0 && old.sel === lastF && old.flip === flip, near = !!P0 && !!P1 && Math.hypot(P0.x - P1.x, P0.y - P1.y) < cell * .8 && Math.hypot(rc('c' + lastF)[0] - rc('c' + lastT)[0], rc('c' + lastF)[1] - rc('c' + lastT)[1]) > .8, main = P0 && P1 ? time(kind(v0), Math.hypot(P0.x - P1.x, P0.y - P1.y) / cell, held || near) * (near ? .8 : 1) : 0, wait = near && ahead && old.cells[capAt] ? 150 : 0;
    let n = 0; const mover = ahead ? side(v1) : 0;
    const style = (m, px) => {
      const k = kind(m.a || m.b), d = px / cell, i0 = m.from ? +m.from.slice(1) : -1, i1 = m.to ? +m.to.slice(1) : -1, hv = CH_MASS[k], lean = (dx) => (Math.abs(dx) > cell * .3 ? -Math.sign(dx) * Math.min(5, 1.6 * Math.abs(dx) / cell) : 0), o = { lift: 120, lag: .34, hit: .6 - .2 * hv, grow: .06, h: cell * (.1 + Math.min(7, d) * .012) };
      if (one && i0 === lastF && (i1 === lastT || (pro && !m.to))) { // 指した駒
        Object.assign(o, { ms: main, now: wait, sound: snd(k, 1), lean: lean(P1.x - P0.x) }); if (k === 2) o.h = cell * .55; if (pro) { o.html = img(m.a); o.stay = 75; } return o;
      }
      if (one && i0 === capAt && !m.to) return { ...o, ms: time(k, d), now: ep >= 0 ? main - 60 : near ? 0 : Math.max(0, main - 250), h: cell * .7, lag: .5, html: img(m.a) }; // 取られた駒は、上へ抜いて、取った人の手元へ
      if (castle && m.from && m.to) return { ...o, ms: time(4, d + 1.2), now: main - 90, h: cell * .2, bow: [0, mover * cell * .8], sound: snd(4, 1) }; // ルークは、キングの手前から回す
      if (pro && one && i1 === lastT) return { ...o, ms: time(k, d), now: main + 130, h: cell * .5, wait: false, sound: snd(k, 1) }; // 新しい駒
      o.ms = time(k, d); o.at = n++ * 60; o.h = cell * (k === 2 || !m.from || !m.to ? .6 : .22); if (!m.to) o.html = img(m.a); else o.sound = snd(k, .7); if (!m.from) o.wait = false; const kg = moved && !ahead && k === 4 && m.from && m.to && rc(m.from)[0] === rc(m.to)[0] ? want.get(m.from === 'c61' || m.from === 'c59' ? 'c60' : 'c4') : null;
      if (kg && kind(kg) === 6 && Math.abs(old.cells.indexOf(+kg) - b.board.indexOf(+kg)) === 2) { o.bow = [0, side(kg) * cell * .8]; o.at = 0; } return o; // 待ったでキャスリングを戻す
    };
    const cost = (s0, a, s1, c) => (a !== c ? 1e9 : Math.hypot(rc(s0)[0] - rc(s1)[0], rc(s0)[1] - rc(s1)[1]) - (s0 === 'c' + lastF && s1 === 'c' + lastT ? 20 : 0));
    const start = (sl, k, P) => { const i = kind(k), [, c] = rc(sl), x = c - 3.5, mine = side(k) > 0; return { from: offAt(side(k), P), ms: time(i, 4) - 60, at: 80 + ((i === 1 ? 0 : 4) + Math.round(Math.abs(x) - .5)) * 84 + (x > 0 ? 30 : 0) + (mine ? 0 : 12), lift: 40, lag: 0, h: cell * .36, hit: .4, wait: false, sound: mine ? snd(i, x > 0 ? .3 : .42) : null }; };
    const res = hs.end(want, { cost, style, wait: 60, start: !old && !moves ? start : null, from: (m) => { const e = spot(m.to); return e && offAt(moved && !ahead ? -side(m.b) : side(m.b), e); }, to: (m) => { const P = hs.was.get(m.from), i0 = +m.from.slice(1); return pro && one && i0 === lastF ? P1 : P && offAt(one && i0 === capAt ? mover : side(m.a), P); } });
    if (pro && one && P1 && hs.fresh) { const e = offAt(mover, P1); HD.fly(A, P1, e, { ms: time(1, 4), at: main + 75, h: cell * .6, lag: .5, html: img(v0), wait: false }); }
    let end = res.ms;
    if (lie >= 0) { // 負けた側のキングが倒れる
      const e = svgEl.querySelector(`[data-h2="c${lie}"]`), im = e.firstElementChild, sh = svgEl.querySelector('.q-lie'), o = B3.SPR.chess, q = C(lie).s;
      e.style.transformBox = 'fill-box'; e.style.transformOrigin = `${((o.ax + lieD * .3) / o.w * 100).toFixed(1)}% ${((o.ay + .1) / o.h * 100).toFixed(1)}%`; const at = (a) => `translate(${(-lieD * .3 * q * Math.sin(Math.abs(a) * Math.PI / 180)).toFixed(2)}px,0) rotate(${(lieD * a).toFixed(1)}deg)`; e.style.transform = at(84);
      if (old && old.lie !== lie && !A.reduce) {
        const T1 = 520, T2 = 190, fr = [], at0 = end + 230, tm = { duration: (T1 + T2) * A.speed, delay: at0 * A.speed, fill: 'backwards' }; for (let i = 0; i <= 30; i++) { const x = i / 30 * (T1 + T2), y = x - T1; fr.push({ transform: at(y < 0 ? 84 * Math.pow(x / T1, 2.5) : 84 - 4 * (y / T2) * (1 - y / T2) * 4 * (1 - y / T2)), offset: i / 30 }); }
        e.animate(fr, tm); const up = im.cloneNode(); up.removeAttribute('class'); e.prepend(up); up.style.opacity = 0; up.animate([{ opacity: 1 }, { opacity: 0 }], { ...tm, duration: 300 * A.speed }); sh.animate([{ opacity: 0 }, { opacity: .2, offset: .4 }, { opacity: 1, offset: T1 / (T1 + T2) }, { opacity: 1 }], tm);
        A.sfx('CHESS', at0 + T1, { volume: 1, rate: .76 }); end = at0 + T1 + T2;
      }
    }
    // 選んで持ち上げる・やめて下ろす・放した所から戻す
    if (old && !moved && !A.reduce) for (const i of new Set([old.sel, sel, ask && ask.from, old.ask0, old.drag])) { const e = i != null && res.els.get('c' + i), P = e && hs.was.get('c' + i); if (!P || (HD.busy() > 0 && !ask)) continue; const q = HD.at(e), d = Math.hypot(P.x - q.x, P.y - q.y) / cell; if (d < .02) continue; const ms = d < .35 ? 125 : time(kind(b.board[i]), d, true); HD.slide(A, e, P, ms, '', d < .35 ? 0 : cell * .12); if (ask && ask.from === i && !ask.ms) ask.ms = ms; }
    if (end) { A.anim(end + 30); if (moved || (old && old.lie !== lie)) A.land(-1); } res.late('.q-last'); res.late('.q-chk');
    prevCh = { h: A.handle, moves, cells: b.board.slice(), sel: human ? sel : null, ask, ask0: ask ? ask.from : null, lie, flip };
  }

  // ---------------------------------------------------------------- チャイニーズチェッカー(木の盤・くぼみ・ガラス玉)
  const CC_COL = ['#b5463a', '#3f6fa9', '#46905f', '#cf9f3a', '#7a60a8', '#3a3a40'];
  function chinese(b, A) {
    const me = A.mySeat, players = b.camps.length;
    A.strip(Array.from({ length: players }, (_, k) => `<div class="pl${A.view.toMove === k ? ' turn' : ''}"><span class="dot" style="background:${CC_COL[k]}"></span><span class="who"><span class="nm">${esc(A.name(k))}</span><span class="nt">${A.note(k) || ''}</span></span></div>`).join(''));
    const legal = A.view.human ? A.view.legal : [], sel = A.sel;
    const tg = new Set(sel != null ? legal.filter((m) => Math.floor(m / 128) === sel).map((m) => m % 128) : []);
    const movable = new Set(legal.map((m) => Math.floor(m / 128)));
    const Dd = 5.2, X0 = 52, Y0 = 50;
    const P = (i) => { const [qq, r] = b.pts[i]; return [X0 + (qq + r / 2) * Dd, Y0 + r * Dd * 0.866]; };
    const d = diff(A, 'cc', b.board);
    B3.preload(['chinese', ...'rugypk'].map((k) => (k.length === 1 ? 'marble-' + k : k)));
    let s = `<svg class="b3d" viewBox="0 0 104 100" role="img" aria-label="チャイニーズチェッカーの盤">${B3.flat('chinese', 104, 100, 4.875)}`;
    // 陣地の色(うすく)
    const triOf = (i) => { const [qq, r] = b.pts[i], ss = -qq - r; return r < -4 ? 'a' : r > 4 ? 'b' : qq > 4 ? 'c' : qq < -4 ? 'd' : ss > 4 ? 'e' : ss < -4 ? 'f' : ''; };
    if (!prev.ccTri || prev.ccTri.h !== A.handle) { const m = {}; b.board.forEach((v, i) => { const t = triOf(i); if (v && t) m[t] = v - 1; }); prev.ccTri = { h: A.handle, m }; }
    for (let i = 0; i < b.pts.length; i++) { const t = triOf(i), k = prev.ccTri.m[t]; if (t && k != null) { const [x, y] = P(i); s += `<circle cx="${x}" cy="${y}" r="2.55" fill="${CC_COL[k]}" opacity=".22"/>`; } }
    let st = '', taps = '';
    for (let i = 0; i < b.pts.length; i++) {
      const [x, y] = P(i), v = b.board[i];
      if (v) st += `<g data-pc="${i}">${B3.top('marble-' + 'rugypk'[v - 1], x, y, 1.95)}</g>`;
      if (sel === i) st += `<circle cx="${x}" cy="${y}" r="2.6" fill="none" stroke="#FFF6D8" stroke-width=".55"/>`;
      else if (!sel && A.view.human && movable.has(i) && A.hints) st += `<circle cx="${x}" cy="${y}" r="2.45" fill="none" stroke="rgba(255,246,216,.55)" stroke-width=".3"/>`;
      if (tg.has(i)) st += `<circle cx="${x}" cy="${y}" r=".85" fill="#FFF6D8"/>`;
      if (b.last >= 0 && b.last % 128 === i && v) st += lastMark(x, y, .62);
      taps += `<circle cx="${x}" cy="${y}" r="2.6" fill="transparent" data-i="${i}"/>`;
    }
    A.board(s + st + taps + '</svg>', (e) => {
      if (e.i == null || !A.view.human) return; const i = +e.i;
      if (sel != null && legal.includes(sel * 128 + i)) { A.sel = null; return A.play(sel * 128 + i); }
      A.sel = movable.has(i) && sel !== i ? i : null; A.redraw();
    });
    if (d.moves.length) {
      const [f, t] = d.moves[0], path = ccJumpPath(b, f, t), pts = path.map(P);
      let dist = 0; for (let k = 1; k < pts.length; k++) dist += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
      // 隣へは持ち上げて置く。飛び越える時は 1 つずつ弾んで進む
      if (pts.length === 2 && dist < Dd * 1.5) A.land(FLY.svg(q(`[data-pc="${t}"]`), pts[0], pts[1], A, { ms: 340, h: 2.4, grow: .2, bounce: .08 }) - 10);
      else { const ms = Math.min(300 * (pts.length - 1) + 60, 2200); animHop(q(`[data-pc="${t}"]`), pts, ms * A.speed, 5); for (let k = 1; k < pts.length - 1; k++) A.sfx('MARBLE', ms * k / (pts.length - 1), { volume: .5 }); A.land(ms - 10); A.anim(ms + 50); }
    }
  }
  // 連続ジャンプの道筋(記録には始めと終わりしか無いので、跳べる穴をたどって探す。折れる跳び方も、その通りに動かす)
  function ccJumpPath(b, f, t) {
    const at = new Map(b.pts.map(([qq, r], i) => [qq + ',' + r, i]));
    const occ = (i) => i !== t && i !== f && b.board[i];
    const [fq, fr] = b.pts[f], [tq, tr2] = b.pts[t];
    const near = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]];
    if (near.some(([a, c]) => fq + a === tq && fr + c === tr2)) return [f, t];
    const back = new Map([[f, -1]]), queue = [f];
    while (queue.length) {
      const i = queue.shift(); if (i === t) break;
      const [qq, r] = b.pts[i];
      for (const [a, c] of near) {
        const mid = at.get((qq + a) + ',' + (r + c)), land = at.get((qq + 2 * a) + ',' + (r + 2 * c));
        if (mid == null || land == null || !occ(mid) || occ(land) || back.has(land)) continue;
        back.set(land, i); queue.push(land);
      }
    }
    if (!back.has(t)) return [f, t];
    const path = []; for (let i = t; i !== -1; i = back.get(i)) path.unshift(i);
    return path;
  }

  // ---------------------------------------------------------------- サイコロ(SVG。振ると「ふるふる」)
  const PIP = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
  const pips = (v, s, gray) => (PIP[v] || PIP[5]).map(([a, c]) => `<circle cx="${a * s * .27}" cy="${c * s * .27}" r="${s * (v === 1 ? .13 : .085)}" fill="${gray ? '#C9C2B0' : v === 1 ? '#C8362E' : '#15151A'}"/>`).join('');
  const dieSvg = (x, y, s, v, o = {}) => `<g class="sdie ${o.cls || ''}" data-dv="${v}" data-ds="${s}" transform="translate(${x},${y})" ${o.attr || ''} opacity="${o.dim ? .45 : 1}"><rect x="${-s / 2 + s * .04}" y="${-s / 2 + s * .1}" width="${s}" height="${s}" rx="${s * .2}" fill="#000" opacity=".3"/><rect x="${-s / 2}" y="${-s / 2}" width="${s}" height="${s}" rx="${s * .2}" fill="#FFFDF5" stroke="#B9AC8C" stroke-width="${s * .03}"/><g class="pp">${pips(v || 5, s, !v)}</g></g>`;
  function shakeDice(A, sel) {
    document.querySelectorAll(sel).forEach((g, i) => {
      const s = +g.dataset.ds, v = +g.dataset.dv, pp = g.querySelector('.pp'), inner = g;
      const wrap = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.parentNode.insertBefore(wrap, g); wrap.appendChild(g); wrap.setAttribute('transform', g.getAttribute('transform')); g.removeAttribute('transform');
      g.style.transformBox = 'fill-box'; g.style.transformOrigin = 'center';
      g.animate([{ transform: 'rotate(-16deg)' }, { transform: 'rotate(16deg)' }, { transform: 'rotate(-12deg)' }, { transform: 'rotate(12deg)' }, { transform: 'rotate(-7deg)' }, { transform: 'rotate(5deg)' }, { transform: 'scale(1.2)' }, { transform: 'none' }], { duration: 700 * A.speed, delay: i * 70 * A.speed });
      const iv = setInterval(() => (pp.innerHTML = pips(1 + Math.floor(Math.random() * 6), s)), 70);
      setTimeout(() => { clearInterval(iv); pp.innerHTML = pips(v, s); }, (520 + i * 70) * A.speed); void inner;
    });
    A.anim(900);
  }

  // ---------------------------------------------------------------- バックギャモン(実物に近い盤。文字は使わない)
  function backgammon(b, A) {
    const me = A.mySeat;
    pair(A, '白(先手)', '#F6F2E8;border:1px solid #B9AC8C', '黒(後手)', '#15151A', [b.off[0], b.off[1]]);
    const legal = A.view.human ? A.view.legal : [], mv = legal.filter((m) => m >= 1000), sel = A.sel, turnSeat = A.view.toMove;
    const white = (turnSeat >= 0 ? turnSeat : me) === 0;
    const dest = (from, die) => { if (white) { const t = from === 24 ? 24 - die : from - die; return t < 0 ? -1 : t; } const t = from === 24 ? die - 1 : from + die; return t > 23 ? -1 : t; };
    const moves = mv.map((m) => ({ m, from: Math.floor((m - 1000) / 10), die: (m - 1000) % 10 }));
    const tg = new Map(); if (sel != null) for (const x of moves) if (x.from === sel) tg.set(dest(x.from, x.die), x.m);
    const fromSet = new Set(moves.map((x) => x.from));
    const W = 200, H = 140, F = 6, TW = 13, BAR = 12, OFFW = 16, R = 5.6;
    const left0 = F, right0 = F + 6 * TW + BAR, field = F + 12 * TW + BAR;
    const X = (i) => { const col = i >= 12 ? i - 12 : 11 - i; return (col < 6 ? left0 + col * TW : right0 + (col - 6) * TW) + TW / 2; };
    const top = (i) => i >= 12, SY = (i, k, n) => { const step = n > 5 ? Math.min(2 * R, (H / 2 - F - R - 6) / (n - 1)) : 2 * R; return top(i) ? F + R + k * step : H - F - R - k * step; };
    const BX = F + 6 * TW + BAR / 2, OX = field + OFFW / 2 + 2;
    // 動いた駒を見つける(前のポイントの数と比べる)
    const key = 'bg', o = prev[key] && prev[key].h === A.handle ? prev[key] : null;
    const cnt = (pts, bar, off) => [...pts.map((v) => v), bar[0], -bar[1], off[0], -off[1]];
    const now = cnt(b.points, b.bar, b.off);
    prev[key] = { h: A.handle, c: now, dice: b.dice.join(','), shown: b.shown.join(',') };
    B3.preload([MOBUI.upright() ? 'backgammon-v' : 'backgammon', 'disc-w', 'disc-b']);
    let s = `<svg class="b3d" viewBox="${MOBUI.upright() ? `0 0 ${H} ${W}` : `0 0 ${W} ${H}`}" role="img" aria-label="バックギャモンの盤"><defs><radialGradient id="bgGlowB"><stop offset=".5" stop-color="#2E86FF" stop-opacity="0"/><stop offset=".74" stop-color="#5b93cf" stop-opacity=".95"/><stop offset="1" stop-color="#5b93cf" stop-opacity="0"/></radialGradient><radialGradient id="bgGlowR"><stop offset=".5" stop-color="#d9573f" stop-opacity="0"/><stop offset=".74" stop-color="#d9573f" stop-opacity=".95"/><stop offset="1" stop-color="#d9573f" stop-opacity="0"/></radialGradient></defs>${MOBUI.upright() ? `${B3.flat('backgammon-v', H, W, 14)}<g transform="translate(${H} 0) rotate(90)">` : `${B3.flat('backgammon', W, H, 14)}<g>`}`;
    const pt = (x, t, len, attr) => `<polygon points="${x - TW / 2 + .5},${t ? F : H - F} ${x + TW / 2 - .5},${t ? F : H - F} ${x},${t ? F + len : H - F - len}" ${attr}/>`;
    for (let i = 0; i < 24; i++) if (tg.has(i)) s += pt(X(i), top(i), 52, 'fill="#e3b85c" opacity=".5"');
    let st = '';
    // 縦持ちのスマホは、盤を時計回りに 90 度回して縦長に置く(マスが 1.4 倍)。駒とサイコロは、光の向きが変わらないよう元の向きに戻す
    const up = MOBUI.upright(), keep = (x, y, t) => (up ? `<g transform="rotate(-90 ${x} ${y})">${t}</g>` : t);
    const chk = (x, y, side, attr = '') => `<g ${attr}>${keep(x, y, B3.top(side === 0 ? 'disc-w' : 'disc-b', x, y, R))}</g>`;
    for (let i = 0; i < 24; i++) {
      const n = Math.abs(b.points[i]), side = b.points[i] > 0 ? 0 : 1, x = X(i);
      for (let k = 0; k < n; k++) st += chk(x, SY(i, k, n), side, k === n - 1 ? `data-top="${i}"` : '');
      if (sel === i && n) { const t = top(i); st = pt(x, t, 58, 'fill="#d9573f" opacity=".25"') + st; st += `<circle cx="${x}" cy="${SY(i, n - 1, n)}" r="${R + 4.2}" fill="url(#bgGlowR)" class="bgpulse"/>`; }
      else if (sel == null && A.view.human && fromSet.has(i) && n && A.hints) st += `<circle cx="${x}" cy="${SY(i, n - 1, n)}" r="${R + 4}" fill="url(#bgGlowB)" class="bgpulse"/>`;
    }
    for (const side of [0, 1]) for (let k = 0; k < b.bar[side]; k++) st += chk(BX, side === 0 ? H / 2 + 14 + k * 2 * R * .8 : H / 2 - 14 - k * 2 * R * .8, side, k === b.bar[side] - 1 ? `data-top="bar${side}"` : '');
    if (sel === 24) st += `<rect x="${F + 6 * TW}" y="${F}" width="${BAR}" height="${H - 2 * F}" fill="none" stroke="#FFC65C" stroke-width="1.2"/>`;
    // 上がった駒(横から見た薄い板)
    for (const side of [0, 1]) for (let k = 0; k < b.off[side]; k++) { const y = side === 0 ? H - F - 3 - k * 3.6 : F + 3 + k * 3.6; st += `<rect x="${field + 3.5}" y="${y - 1.5}" width="${OFFW - 3}" height="3" rx="1.2" fill="${side === 0 ? '#e6d8b8' : '#4a3a31'}" stroke="${side === 0 ? '#a8946a' : '#1f1712'}" stroke-width=".4"/>`; }
    // サイコロ(自分の側の盤の真ん中)
    const dv = b.dice.length ? b.dice : b.shown, rolledNow = o && b.dice.length && (o.dice !== b.dice.join(',') || o.shown !== b.shown.join(',')) && b.dice.length >= 2 && (o.dice === '' || b.dice.length >= (o.dice.split(',').length));
    const canRoll = legal.includes(0);
    const dxc = (turnSeat === me ? right0 + 3 * TW : left0 + 3 * TW), dyc = H / 2;
    let dice = '';
    if (canRoll) dice = `<g data-roll="1" class="bgroll">${keep(dxc - 9, dyc, dieSvg(dxc - 9, dyc, 14, 0))}${keep(dxc + 9, dyc, dieSvg(dxc + 9, dyc, 14, 0))}<rect x="${dxc - 22}" y="${dyc - 12}" width="44" height="24" fill="transparent"/></g>`;
    else if (dv.length) dice = dv.slice(0, 4).map((v, k, l) => keep(dxc + (k - (l.length - 1) / 2) * 17, dyc, dieSvg(dxc + (k - (l.length - 1) / 2) * 17, dyc, 14, v, { cls: 'bgd', dim: !b.dice.length }))).join('');
    const mySide = white ? 0 : 1;
    const ghostAt = (i) => { const n = b.points[i] === 0 || (b.points[i] > 0) === (mySide === 0) ? Math.abs(b.points[i]) : 0; return chk(X(i), SY(i, n, n + 1), mySide); };
    const taps = Array.from({ length: 24 }, (_, i) => { const r = `<rect x="${X(i) - TW / 2}" y="${top(i) ? F : H / 2}" width="${TW}" height="${H / 2 - F}" fill="transparent" data-p="${i}"/>`; return tg.has(i) ? `<g class="tapg"><g class="gh">${ghostAt(i)}</g>${r}</g>` : r; }).join('')
      + `<rect x="${F + 6 * TW}" y="${F}" width="${BAR}" height="${H - 2 * F}" fill="transparent" data-p="24"/>`
      + (tg.has(-1) ? `<g class="tapg"><rect x="${field + 2}" y="${F}" width="${OFFW}" height="${H - 2 * F}" fill="rgba(255,217,79,.25)"/><g class="gh"><rect x="${field + 3.5}" y="${mySide === 0 ? H - F - 3 - b.off[0] * 3.6 - 1.5 : F + 3 + b.off[1] * 3.6 - 1.5}" width="${OFFW - 3}" height="3" rx="1.2" fill="${mySide === 0 ? '#e6d8b8' : '#4a3a31'}"/></g><rect x="${field + 2}" y="${F}" width="${OFFW}" height="${H - 2 * F}" fill="transparent" data-off="1"/></g>` : `<rect x="${field + 2}" y="${F}" width="${OFFW}" height="${H - 2 * F}" fill="transparent" data-off="1"/>`);
    A.board(s + st + taps + dice + '</g></svg>', (e) => {
      if (!A.view.human) return;
      if (e.roll != null && canRoll) return A.play(0);
      let to = null; if (e.off != null) to = -1; else if (e.p != null) to = +e.p;
      if (to != null && sel != null && tg.has(to)) { A.sel = null; return A.play(tg.get(to)); }
      if (e.p != null) { const i = +e.p; A.sel = moves.some((x) => x.from === i) && sel !== i ? i : null; A.redraw(); }
    });
    A.acts([{ label: 'サイコロを振る', move: 0, enabled: canRoll }]);
    if (rolledNow) { shakeDice(A, '#boardwrap .sdie.bgd'); A.land(0); }
    // 動いた駒: 減ったポイントから増えたポイントへ滑らせる
    if (o) {
      const pos = (idx, side) => idx < 24 ? [X(idx), SY(idx, Math.max(0, Math.abs(b.points[idx]) - 1), Math.abs(b.points[idx]))] : idx < 26 ? [BX, H / 2] : [OX, side === 0 ? H - F - 6 : F + 6];
      const from = [], to = [];
      for (const side of [0, 1]) {
        const sg = side === 0 ? 1 : -1, cnt2 = (arr, k) => k < 24 ? Math.max(0, sg * arr[k]) : k === 24 + side ? Math.abs(arr[k]) : k === 26 + side ? Math.abs(arr[k]) : 0;
        for (let k = 0; k < 28; k++) { const dd = cnt2(now, k) - cnt2(o.c, k); if (dd < 0) from.push([k, side]); if (dd > 0) to.push([k, side]); }
      }
      to.forEach(([k, side]) => { const f = from.find(([fk, fs]) => fs === side); if (!f) return; from.splice(from.indexOf(f), 1);
        const el = k < 24 ? q(`[data-top="${k}"]`) : k < 26 ? q(`[data-top="bar${side}"]`) : null; if (!el) return;
        animSlide(el, [pos(f[0], side), pos(k, side)], 380 * A.speed, .1); A.land(360); A.anim(420); });
    }
  }

  // ---------------------------------------------------------------- ルドー(実物に近い盤。駒は人形の形)
  const RING = (() => { const r = []; for (let c = 1; c <= 5; c++) r.push([c, 6]); for (let y = 5; y >= 0; y--) r.push([6, y]); r.push([7, 0], [8, 0]); for (let y = 1; y <= 5; y++) r.push([8, y]); for (let c = 9; c <= 14; c++) r.push([c, 6]); r.push([14, 7], [14, 8]); for (let c = 13; c >= 9; c--) r.push([c, 8]); for (let y = 9; y <= 14; y++) r.push([8, y]); r.push([7, 14], [6, 14]); for (let y = 13; y >= 9; y--) r.push([6, y]); for (let c = 5; c >= 0; c--) r.push([c, 8]); r.push([0, 7], [0, 6]); return r; })();
  const LC = ['#D8443A', '#3E9B63', '#E8B52C', '#3F78C4'], LG = ['kR', 'kG', 'kY', 'kU'], LL = ['#F6C9C3', '#C6E6D1', '#F8E5AE', '#C7D8F0'];
  const HOMEC = [(i) => [1 + i, 7], (i) => [7, 1 + i], (i) => [13 - i, 7], (i) => [7, 13 - i]];
  const YARD = [[0, 0], [9, 0], [9, 9], [0, 9]];
  const BASEP = (slot, t) => { const [bx, by] = YARD[slot]; return [bx + 1.75 + (t % 2) * 2.5, by + 1.75 + Math.floor(t / 2) * 2.5]; };
  const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
  const xyOf = (p, slot, t) => p < 0 ? BASEP(slot, t) : p <= 50 ? RING[(slot * 13 + p) % 52] : p <= 55 ? HOMEC[slot](p - 51) : [6.2 + (t % 2) * 1.6 + (slot === 1 || slot === 2 ? 0 : 0), 6.2 + Math.floor(t / 2) * 1.6];
  const disc = (x, y, U, col, g) => `<circle cx="${x + U * .05}" cy="${y + U * .1}" r="${U * .38}" fill="#000" opacity=".3"/><circle cx="${x}" cy="${y}" r="${U * .38}" fill="url(#${g})" stroke="#FFFDF7" stroke-width="${U * .07}"/><circle cx="${x}" cy="${y}" r="${U * .2}" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="${U * .04}"/>`;
  const pawn = (x, y, U, col, g) => `<ellipse cx="${x}" cy="${y + U * .34}" rx="${U * .34}" ry="${U * .12}" fill="#000" opacity=".3"/><path d="M${x - U * .3} ${y + U * .3}Q${x - U * .28} ${y - U * .02} ${x - U * .11} ${y - U * .1}A${U * .2} ${U * .2} 0 1 1 ${x + U * .11} ${y - U * .1}Q${x + U * .28} ${y - U * .02} ${x + U * .3} ${y + U * .3}Z" fill="url(#${g})" stroke="${col}" stroke-width="${U * .04}" stroke-linejoin="round"/><ellipse cx="${x - U * .07}" cy="${y - U * .3}" rx="${U * .06}" ry="${U * .04}" fill="#fff" opacity=".7"/>`;
  const ludoStrip = (b, A) => {
    A.strip(Array.from({ length: b.n }, (_, k) => `<div class="pl${A.view.toMove === k ? ' turn' : ''}"><span class="dot" style="background:${LC[b.slots[k]]}"></span><span class="who"><span class="nm">${esc(A.name(k))}</span></span><span class="lbadge" title="家の駒"><i class="hm" style="--c:${LC[b.slots[k]]}"></i>${b.pos[k].filter((p) => p < 0).length}</span><span class="lbadge" title="ゴールした駒"><i class="gl"></i>${b.pos[k].filter((p) => p === 56).length}</span></div>`).join(''));
  };
  const ludoDie = (b, A) => {
    // 次の人の番になっても、直前に出た目をそのまま(濃い色で)出しておく。まだ誰も振っていない時だけ薄い 5
    const ld = prev.ludoDie && prev.ludoDie.h === A.handle ? prev.ludoDie : { h: A.handle, v: 0 };
    if (b.die > 0) ld.v = b.die;
    // 続きから・読み込み直しでも、直前に出た目を出す(QA B2-LUDO-01: 薄い 5 に戻った)。目は盤の記録に残らないので、記録ごとに覚えておく
    const rec = typeof lastRecord === 'string' && !A.isOnline ? lastRecord : '';
    try {
      if (rec && ld.v > 0) localStorage.setItem('asobi-ldie', JSON.stringify({ r: rec, v: ld.v }));
      else if (rec && !ld.v) { const sv = JSON.parse(localStorage.getItem('asobi-ldie') || 'null'); if (sv && sv.r === rec) ld.v = sv.v; }
    } catch (e) {}
    prev.ludoDie = ld;
    return ld.v;
  };
  window.LUDO = { RING, YARD, BASEP, HOMEC, SAFE, LC, xyOf, strip: ludoStrip, die: ludoDie };   // 立体の盤(t3-ludo.mjs)も使う
  function ludo(b, A) {
    const me = A.mySeat, U = 10, Wd = 15 * U;
    ludoStrip(b, A);
    const legal = new Set(A.view.human ? A.view.legal : []), C = ([x, y]) => [x * U + U / 2, y * U + U / 2];
    const used = new Set(b.slots);
    let s = `<svg viewBox="-4 -4 ${Wd + 8} ${Wd + 8}" role="img" aria-label="ルドーの盤"><defs>${DEFS}<clipPath id="ludoClip"><rect x="0" y="0" width="${Wd}" height="${Wd}" rx="6"/></clipPath></defs><rect x="-4" y="-4" width="${Wd + 8}" height="${Wd + 8}" rx="10" fill="#6a4429"/><g clip-path="url(#ludoClip)">`;
    for (let k = 0; k < 4; k++) {
      const [bx, by] = YARD[k], on = used.has(k);
      s += `<rect x="${bx * U}" y="${by * U}" width="${6 * U}" height="${6 * U}" fill="${on ? LC[k] : LL[k]}"/><rect x="${bx * U + U}" y="${by * U + U}" width="${4 * U}" height="${4 * U}" rx="${U * .6}" fill="#FFFDF7"/>`;
      for (let t = 0; t < 4; t++) { const [x, y] = C(BASEP(k, t).map((v) => v - .5)); s += `<circle cx="${x}" cy="${y}" r="${U * .58}" fill="#EFE9DA" stroke="${on ? LC[k] : LL[k]}" stroke-width="${U * .12}"/><circle cx="${x}" cy="${y}" r="${U * .44}" fill="rgba(0,0,0,.07)"/>`; }
    }
    RING.forEach(([x, y], i) => { const start = [0, 13, 26, 39].indexOf(i); s += `<rect x="${x * U}" y="${y * U}" width="${U}" height="${U}" fill="${start >= 0 ? LC[start] : '#FFFDF7'}" stroke="#9A9184" stroke-width=".5"/>`; if (SAFE.has(i)) s += `<path d="${starPath(x * U + U / 2, y * U + U / 2, U * .34)}" fill="${start >= 0 ? '#FFFDF7' : '#C9C2B0'}"/>`; });
    for (let k = 0; k < 4; k++) for (let i = 0; i < 5; i++) { const [x, y] = HOMEC[k](i); s += `<rect x="${x * U}" y="${y * U}" width="${U}" height="${U}" fill="${LC[k]}" stroke="#9A9184" stroke-width=".5"/>`; }
    const c0 = 6 * U, c1 = 9 * U, cm = 7.5 * U;
    s += `<polygon points="${c0},${c0} ${c1},${c0} ${cm},${cm}" fill="${LC[1]}"/><polygon points="${c1},${c0} ${c1},${c1} ${cm},${cm}" fill="${LC[2]}"/><polygon points="${c1},${c1} ${c0},${c1} ${cm},${cm}" fill="${LC[3]}"/><polygon points="${c0},${c1} ${c0},${c0} ${cm},${cm}" fill="${LC[0]}"/>`;
    s += '</g>';
    // 駒(重なる時は少しずらす)
    const key = 'ludo', o = prev[key] && prev[key].h === A.handle ? prev[key] : null;
    prev[key] = { h: A.handle, pos: b.pos.map((p) => p.slice()), die: b.die, last: b.last };
    // 同じマスの駒: 同じ人なら 1 つにまとめて数を出す。ちがう人なら少しずらす
    const spots = new Map(); let pcs = '', badges = '';
    for (let k = 0; k < b.n; k++) for (let t = 0; t < 4; t++) { const p = b.pos[k][t]; if (p < 0 || p > 55) continue; const id = xyOf(p, b.slots[k], t).join(','); if (!spots.has(id)) spots.set(id, []); spots.get(id).push([k, t]); }
    for (let k = 0; k < b.n; k++) for (let t = 0; t < 4; t++) {
      const p = b.pos[k][t], slot = b.slots[k], xy = xyOf(p, slot, t), id = xy.join(',');
      let [x, y] = C(p < 0 ? xy.map((v) => v - .5) : xy);
      const here = spots.get(id) || [], owners = [...new Set(here.map(([kk]) => kk))], oi = owners.indexOf(k), mineHere = here.filter(([kk]) => kk === k);
      if (owners.length > 1) { x += (oi - (owners.length - 1) / 2) * U * .42; y += (oi - (owners.length - 1) / 2) * U * .2; }
      const can = k === A.view.toMove && legal.has(t + 1), first = mineHere.length && mineHere[0][1] === t;
      if (p >= 0 && p <= 55 && mineHere.length > 1 && !first && !can) continue;
      pcs += `<g data-tok="${k}-${t}" class="${can ? 'tokcan' : ''}">${disc(x, y, U, LC[slot], LG[slot])}${can ? `<circle cx="${x}" cy="${y}" r="${U * .55}" fill="transparent" data-t="${t + 1}"/>` : ''}</g>`;
      if (mineHere.length > 1 && first) badges += `<g pointer-events="none"><circle cx="${x + U * .36}" cy="${y - U * .34}" r="${U * .24}" fill="#15151A" stroke="#fff" stroke-width="${U * .05}"/><text x="${x + U * .36}" y="${y - U * .25}" font-size="${U * .3}" font-weight="900" text-anchor="middle" fill="#fff">${mineHere.length}</text></g>`;
    }
    pcs += badges;
    // サイコロ(真ん中)。振れる時はクリックで振る
    const canRoll = legal.has(0), rolledNow = o && b.die > 0 && (o.die !== b.die || o.last !== b.last) && b.last === 0;
    const ld = { v: ludoDie(b, A) };
    const die = `<g data-roll="1" class="${canRoll ? 'bgroll' : ''}"><rect x="${cm - 15}" y="${cm - 15}" width="30" height="30" rx="7" fill="rgba(255,253,247,.85)"/>${dieSvg(cm, cm, 20, b.die || ld.v, { cls: 'ldie' })}</g>`;
    A.board(s + pcs + die + '</svg>', (e) => { if (e.roll != null && canRoll) return A.play(0); if (e.t != null && legal.has(+e.t)) A.play(+e.t); });
    A.acts([{ label: 'サイコロを振る', move: 0, enabled: canRoll }]);
    if (rolledNow) { shakeDice(A, '#boardwrap .ldie'); }
    // 動いた駒: 1 マスずつ跳ねて進む。取られた駒は家に戻る
    // はじかれた駒は、はじいた駒が着いてから家に戻る(前は着く前から動き出していた)
    let arriveMs = 0;
    if (o) for (let k = 0; k < b.n; k++) for (let t = 0; t < 4; t++) {
      const a = o.pos[k][t], z = b.pos[k][t]; if (!(z > a)) continue;
      arriveMs = Math.max(arriveMs, Math.min(2400, 230 * (z - Math.max(a, -1)) + 60) * A.speed);
    }
    if (o) for (let k = 0; k < b.n; k++) for (let t = 0; t < 4; t++) {
      const a = o.pos[k][t], z = b.pos[k][t]; if (a === z) continue;
      const slot = b.slots[k], el = q(`[data-tok="${k}-${t}"]`); if (!el) continue;
      const P0 = (p) => C(p < 0 ? xyOf(p, slot, t).map((v) => v - .5) : xyOf(p, slot, t));
      let pts;
      if (z > a) { pts = []; for (let p = Math.max(a, -1); p <= z; p++) { if (p === -1 && a >= 0) continue; pts.push(P0(p)); } } else pts = [P0(a), P0(z)];
      const ms = Math.min(2400, 230 * (pts.length - 1) + 60) * A.speed;
      if (z > a) { animHop(el, pts, ms, U * .9); for (let k2 = 1; k2 < pts.length - 1; k2++) A.sfx('WOOD', (ms * k2 / (pts.length - 1)) / A.speed, { volume: .45, rate: 1.2 }); A.land(ms / A.speed - 20); A.anim(ms / A.speed + 80); }
      else {   // はじかれた駒: 押し出されて高く飛び、家に落ちて弾む
        const at = arriveMs / A.speed - 40, far = Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]), fly = 460 + far * 2.2;
        el.parentNode.appendChild(el); A.sfx('MARBLE', at, { volume: .8, rate: .8 }); A.sfx('WOOD', FLY.svg(el, pts[0], pts[1], A, { ms: fly, h: 16 + far * .16, grow: .55, bounce: .13, delay: at }), { volume: .7 });
      }
    }
  }
  function starPath(x, y, r) { let d = ''; for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q2 = i % 2 ? r * .45 : r; d += (i ? 'L' : 'M') + (x + Math.cos(a) * q2).toFixed(1) + ' ' + (y + Math.sin(a) * q2).toFixed(1); } return d + 'Z'; }

  window.CHINESE = { path: ccJumpPath };
  Object.assign(window.RENDER, { gomoku, go, morris, checkers, chess, chinese, backgammon, ludo });
  window.SVGDIE = { dieSvg, shakeDice };
})();
