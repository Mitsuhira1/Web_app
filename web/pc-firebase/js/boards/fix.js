/* 描き直した盤(2026-11-14): ヘックス・ドット＆ボックス・ウサギと猟犬・ヒット＆ブロー・ヨット。規則は持たない。 */
(() => {
  const { pair } = window.BOARDKIT;
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const prev = {};
  const B3 = window.BOARDART; // 盤・駒の絵(assets/board)

  // ---------------------------------------------------------------- ヘックス(線をくっきり。影の重ね描きをしない)
  function hex(b, A) {
    pair(A, '赤(上下)', '#C8463C', '青(左右)', '#3F78C4');
    const legal = new Set(A.view.human ? A.view.legal : []);
    const win = new Set(b.win);
    const n = b.n, R = 20, W = Math.sqrt(3) * R, H = 1.5 * R, M = 22;
    // 縦持ちのスマホは、縦長の盤(x と y を入れ替えた形)にして、マスを大きくする。赤 = 上と下、青 = 左と右 は同じ
    const v = MOBUI.upright(), nm = 'hex-' + n + (v ? '-v' : '');
    const X0 = (r, c) => M + W / 2 + c * W + r * W / 2, Y0 = (r) => M + R + r * H, w0 = X0(n - 1, n - 1) + W / 2 + M, h0 = Y0(n - 1) + R + M;
    const X = (r, c) => v ? Y0(c) : X0(r, c), Y = (r, c) => v ? X0(c, r) : Y0(r);
    const width = v ? h0 : w0, height = v ? w0 : h0;
    const pts = (cx, cy, k) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 180 * (60 * i - (v ? 0 : 30)); return `${(cx + k * Math.cos(a)).toFixed(1)},${(cy + k * Math.sin(a)).toFixed(1)}`; }).join(' ');
    const old = prev.hex && prev.hex.h === A.handle ? prev.hex.cells : null;
    // 盤・六角のマス・4 つの辺の帯(赤 = 上と下、青 = 左と右)は画像に入っている(tools/board_art/items.mjs)
    B3.preload([nm, 'dome-r', 'dome-u']);
    const s = `<svg class="b3d" viewBox="0 0 ${width.toFixed(0)} ${height.toFixed(0)}" role="img" aria-label="ヘックスの盤">${B3.flat(nm, Math.round(width), Math.round(height), 31)}`;
    let cells = '', stones = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const i = r * n + c, cx = X(r, c), cy = Y(r, c), who = b.cells[i];
      cells += `<polygon points="${pts(cx, cy, R)}" class="hx ${legal.has(i) ? 'can' : ''} ${win.has(i) ? 'won' : ''}" data-i="${i}"/>`;
      if (who) stones += `<g class="${old && !old[i] ? 'hxnew' : ''}" style="transform-origin:${cx}px ${cy}px" pointer-events="none">${B3.top(who === 1 ? 'dome-r' : 'dome-u', cx, cy, R * .66)}${b.last === i ? `<circle cx="${cx}" cy="${cy}" r="3" fill="#f6efe0"/>` : ''}</g>`;
    }
    prev.hex = { h: A.handle, cells: b.cells.slice() };
    A.board(s + cells + stones + '</svg>', (d) => { if (d.i != null && legal.has(+d.i)) A.play(+d.i); });
    A.anim(260);
  }

  // ---------------------------------------------------------------- ドット＆ボックス(白い紙。線は片側から伸びる)
  function dots(b, A) {
    pair(A, '赤(先手)', '#D8452E', '青(後手)', '#2F6FD0', b.score);
    const legal = new Set(A.view.human ? A.view.legal : []);
    const n = b.n, K = 100, M = 70, size = M * 2 + n * K;
    const old = prev.dots && prev.dots.h === A.handle ? prev.dots : null;
    const hEdge = (r, c) => r * n + c, vEdge = (r, c) => n * (n + 1) + r * (n + 1) + c;
    let boxes = '', lines = '', taps = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const i = r * n + c, o = b.owner[i]; if (o >= 0) boxes += `<g class="${old && old.owner[i] < 0 ? 'dbox new' : 'dbox'}"><rect x="${M + c * K + 7}" y="${M + r * K + 7}" width="${K - 14}" height="${K - 14}" rx="6" class="p${o}"/><text x="${M + c * K + K / 2}" y="${M + r * K + K / 2 + 13}" text-anchor="middle" font-size="38" font-weight="900" class="t${o}">${esc(A.name(o)[0])}</text></g>`; }
    const line = (e, x1, y1, x2, y2) => {
      const by = b.edgeBy[e];
      if (by >= 0) { const fresh = old && old.edgeBy[e] < 0; lines += `<path d="M${x1} ${y1}L${x2} ${y2}" class="dl p${by} ${fresh ? 'draw' : ''} ${b.last === e ? 'dlast' : ''}" pathLength="100"/>`; }
      else { lines += `<path d="M${x1} ${y1}L${x2} ${y2}" class="dg" data-edge="${e}"/>`; if (legal.has(e)) taps += `<g class="dtg"><path d="M${x1} ${y1}L${x2} ${y2}" class="dgh p${A.view.toMove}"/><path d="M${x1} ${y1}L${x2} ${y2}" class="dt" data-e="${e}"/></g>`; }
    };
    for (let r = 0; r <= n; r++) for (let c = 0; c < n; c++) line(hEdge(r, c), M + c * K, M + r * K, M + (c + 1) * K, M + r * K);
    for (let r = 0; r < n; r++) for (let c = 0; c <= n; c++) line(vEdge(r, c), M + c * K, M + r * K, M + c * K, M + (r + 1) * K);
    let dotsS = ''; for (let r = 0; r <= n; r++) for (let c = 0; c <= n; c++) dotsS += `<circle cx="${M + c * K}" cy="${M + r * K}" r="9" class="dd"/>`;
    prev.dots = { h: A.handle, edgeBy: b.edgeBy.slice(), owner: b.owner.slice() };
    A.board(`<div class="paper ${['light', 'auto', 'dark'].includes(A.cfg.paper) ? A.cfg.paper : 'light'}"><svg viewBox="0 0 ${size} ${size}" role="img" aria-label="ドット＆ボックスの紙">${boxes}${lines}${taps}${dotsS}</svg></div>`, (d) => { if (d.e != null && legal.has(+d.e)) A.play(+d.e); });
    A.anim(380); A.land(0);
  }

  // ---------------------------------------------------------------- ウサギと猟犬(駒は犬とウサギの絵)
  const dog = (x, y, r) => `<g transform="translate(${x},${y}) scale(${r / 20})" pointer-events="none"><ellipse cx="1.5" cy="20" rx="17" ry="4" fill="#000" opacity=".28"/>
    <path d="M-15 -8q-9 4-7 18 6 3 9-6z" fill="#5A3A22"/><path d="M15 -8q9 4 7 18-6 3-9-6z" fill="#5A3A22"/>
    <path d="M0 -17c11 0 16 8 16 17 0 10-7 18-16 18s-16-8-16-18c0-9 5-17 16-17z" fill="#B98048" stroke="#5A3A22" stroke-width="1.6"/>
    <path d="M0 0c6 0 9 4 9 9s-4 9-9 9-9-4-9-9 3-9 9-9z" fill="#F3DDBB"/><ellipse cx="0" cy="5" rx="3.6" ry="2.6" fill="#2A1A10"/><path d="M0 7.500v4M-4 12q4 3 8 0" stroke="#2A1A10" stroke-width="1.4" fill="none" stroke-linecap="round"/>
    <circle cx="-6.500" cy="-4.500" r="2.2" fill="#2A1A10"/><circle cx="6.500" cy="-4.500" r="2.2" fill="#2A1A10"/><circle cx="-5.800" cy="-5.200" r=".7" fill="#fff"/><circle cx="7.200" cy="-5.200" r=".7" fill="#fff"/></g>`;
  const rabbit = (x, y, r) => `<g transform="translate(${x},${y}) scale(${r / 20})" pointer-events="none"><ellipse cx="1.5" cy="20" rx="15" ry="4" fill="#000" opacity=".28"/>
    <path d="M-9 -4c-5-12-4-24 0-26s7 10 6 24z" fill="#FFFDF7" stroke="#8C8272" stroke-width="1.4"/><path d="M9 -4c5-12 4-24 0-26s-7 10-6 24z" fill="#FFFDF7" stroke="#8C8272" stroke-width="1.4"/>
    <path d="M-8 -8c-2-8-2-15 0-18s3 6 3 15z" fill="#F4A6B4"/><path d="M8 -8c2-8 2-15 0-18s-3 6-3 15z" fill="#F4A6B4"/>
    <ellipse cx="0" cy="5" rx="15" ry="13.500" fill="#FFFDF7" stroke="#8C8272" stroke-width="1.5"/>
    <circle cx="-6" cy="2" r="2.2" fill="#2A1A10"/><circle cx="6" cy="2" r="2.2" fill="#2A1A10"/><circle cx="-5.300" cy="1.300" r=".7" fill="#fff"/><circle cx="6.700" cy="1.300" r=".7" fill="#fff"/>
    <path d="M-1.800 7h3.600l-1.800 2z" fill="#E77F93"/><path d="M0 9v2M-3.500 12q3.500 2.500 7 0" stroke="#8C8272" stroke-width="1.2" fill="none" stroke-linecap="round"/><circle cx="-10" cy="8" r="2.4" fill="#F9C9D2" opacity=".8"/><circle cx="10" cy="8" r="2.4" fill="#F9C9D2" opacity=".8"/></g>`;
  // アイコンと同じ駒: 猟犬は黒い石、ウサギは耳と目のある白い石
  const HDEF = (p) => `<defs><radialGradient id="${p}B" cx=".34" cy=".26" r=".8"><stop offset="0" stop-color="#7d7d7d"/><stop offset=".4" stop-color="#262626"/><stop offset="1" stop-color="#060606"/></radialGradient><radialGradient id="${p}W" cx=".34" cy=".26" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#f3efe3"/><stop offset="1" stop-color="#bdb5a0"/></radialGradient><filter id="${p}Sh" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="2.5" stdDeviation="1.8" flood-opacity=".5"/></filter></defs>`;
  const hBall = (x, y, r, g, p) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${p}${g})"/><ellipse cx="${x - r * .3}" cy="${y - r * .45}" rx="${r * .36}" ry="${r * .2}" fill="#fff" opacity=".55" transform="rotate(-28 ${x - r * .3} ${y - r * .45})"/>`;
  const hHound = (x, y, r, p = 'hg') => `<g pointer-events="none"><g filter="url(#${p}Sh)">${hBall(x, y, r, 'B', p)}</g></g>`;
  const hHare = (x, y, r, p = 'hg') => { const k = r / 8.4, ear = (dx, a) => `<ellipse cx="${x + dx * k}" cy="${y - 12 * k}" rx="${3 * k}" ry="${8 * k}" fill="#f3efe3" stroke="#bdb5a0" stroke-width="${.8 * k}" transform="rotate(${a} ${x + dx * k} ${y - 12 * k})"/>`;
    return `<g pointer-events="none"><g filter="url(#${p}Sh)">${ear(-4, -14)}${ear(4, 14)}</g><g filter="url(#${p}Sh)">${hBall(x, y, r, 'W', p)}</g><circle cx="${x - 3 * k}" cy="${y - k}" r="${1.1 * k}" fill="#15151A"/><circle cx="${x + 3 * k}" cy="${y - k}" r="${1.1 * k}" fill="#15151A"/></g>`; };
  function hare(b, A) {
    A.strip([0, 1].map((seat) => `<div class="pl${A.view.toMove === seat && !A.view.outcome ? ' turn' : ''}"><span class="dot pic"><svg viewBox="-24 -32 48 56">${HDEF('hs' + seat)}${seat === 0 ? hHound(0, -2, 17, 'hs' + seat) : hHare(0, 4, 15, 'hs' + seat)}</svg></span><span class="who"><span class="nm">${esc(A.name(seat))}</span><span class="nt">${seat === 0 ? '猟犬(先手)' : 'ウサギ(後手)'}</span></span></div>`).join(''));
    const legal = A.view.human ? A.view.legal : [];
    const YY = [1, 0, 1, 2, 0, 1, 2, 0, 1, 2, 1];
    const px = (i) => 100 + b.x[i] * 150, py = (i) => 90 + YY[i] * 130;
    const sel = A.sel;
    const tg = new Set(sel != null ? legal.filter((m) => Math.floor(m / 11) === sel).map((m) => m % 11) : []);
    const movable = new Set(legal.map((m) => Math.floor(m / 11)));
    const old = prev.hare && prev.hare.h === A.handle ? prev.hare : null;
    B3.preload(['hare', 'dome-b', 'dome-hare']);
    let s = `<svg class="b3d" viewBox="0 0 800 440" role="img" aria-label="ウサギと猟犬の盤">${B3.flat('hare', 800, 440, 75)}`; // 盤・線・くぼみは画像
    const hp = (v, x, y) => (v === 1 ? B3.top('dome-b', x, y, 32) : B3.top('dome-hare', x, y, 32, '', 'hare'));
    let pieces = '';
    for (let i = 0; i < 11; i++) {
      const v = b.board[i], x = px(i), y = py(i);
      // 置ける所: 黒い小さな点と、うすい輪(ユーザーが見本から選んだ B)
      if (tg.has(i)) s += `<circle cx="${x}" cy="${y}" r="16" fill="none" stroke="rgba(43,30,18,.45)" stroke-width="3"/><circle cx="${x}" cy="${y}" r="6.5" fill="#2b1e12"/>`;
      if (sel === i) s += `<circle cx="${x}" cy="${y}" r="46" fill="rgba(255,198,92,.3)" stroke="#B98318" stroke-width="4"/>`;
      if (v) { const from = old && b.last >= 0 && b.last % 11 === i && b.last !== old.last ? Math.floor(b.last / 11) : -1; pieces += `<g class="hpiece" data-hp="${i}" ${from >= 0 ? `data-dx="${px(from) - x}" data-dy="${py(from) - y}"` : ''}>${hp(v, x, y)}${b.last >= 0 && b.last % 11 === i ? `<circle cx="${x + 23}" cy="${y + (v === 1 ? -23 : -17)}" r="8" fill="#c9543c" stroke="#f6efe0" stroke-width="2.8" pointer-events="none"/>` : ''}</g>`; }
    }
    for (let i = 0; i < 11; i++) s += `<circle cx="${px(i)}" cy="${py(i)}" r="52" fill="transparent" data-i="${i}" class="${movable.has(i) || tg.has(i) ? 'mtap' : ''}"/>`;
    prev.hare = { h: A.handle, last: b.last };
    A.board(s.replace('</svg>', '') + pieces + s.slice(s.length) + '</svg>', (d) => {
      if (d.i == null || !A.view.human) return; const i = +d.i;
      if (sel != null && legal.includes(sel * 11 + i)) { A.sel = null; return A.play(sel * 11 + i); }
      A.sel = movable.has(i) && sel !== i ? i : null; A.redraw();
    });
    // 駒をドラッグしても動かせる(QA 第2ラウンド: 設定が「両方」でもドラッグでは動かなかった)
    if (A.view.human && typeof svgPieceDrag === 'function') svgPieceDrag(document.querySelector('#boardwrap svg[aria-label="ウサギと猟犬の盤"]'), { movable, piece: (i) => document.querySelector(`#boardwrap .hpiece[data-hp="${i}"]`), tryMove: (f, t) => { if (!legal.includes(f * 11 + t)) return false; A.sel = null; A.play(f * 11 + t); return true; } });
document.querySelectorAll('.hpiece[data-dx]').forEach((e) => A.land(FLY.svg(e, [+e.dataset.dx, +e.dataset.dy], [0, 0], A, { ms: 430, h: 34, grow: .16, bounce: .07 }) - 10)); // 持ち上げて置く
    // 動きの待ちは、駒が動いた時だけ(前は選んだだけでも 0.36 秒待ちになり、すぐ行き先を押すと手が捨てられた)
    if (old && b.last !== old.last) A.anim(470);
  }

  // ---------------------------------------------------------------- ヒット＆ブロー(数字の札・履歴・数字のボタン)
// 名札(平面の盤と、立体の盤 t3-hit.mjs で共通)
  function hbStrip(b, A) {
    const me = A.mySeat, turn = A.view.toMove;
    A.strip(b.solo ? `<div class="pl turn">${A.face(24)}<span class="who"><span class="nm">${esc(A.name(0))}</span><span class="nt">ひとりで挑戦</span></span><span class="num">${(b.guesses[0] || []).length}<small>回</small></span></div>`
      : [me, 1 - me].map((p) => `<div class="pl${turn === p ? ' turn' : ''}">${p === me ? A.face(24) : `<span class="dot face">${esc(A.name(p)[0])}</span>`}<span class="who"><span class="nm">${esc(A.name(p))}</span><span class="nt">${p === 0 ? '先手' : '後手'}</span></span><span class="num">${(b.guesses[p] || []).length}<small>回</small></span></div>`).join(''));
  }
  window.HITBLOW = { strip: hbStrip };
  function hitblow(b, A) {
    const me = A.mySeat, human = A.view.human, turn = A.view.toMove;
    const pad0 = (v) => String(v).padStart(b.digits, '0');
    hbStrip(b, A);
    const tiles = (t, cls = '') => `<span class="hbt ${cls}">${[...t].map((ch) => `<i>${ch}</i>`).join('')}</span>`;
    const old = prev.hb && prev.hb.h === A.handle ? prev.hb.n : null;
    const list = (seat, title, k) => { const g = b.guesses[seat] || []; const isNew = old && g.length > old[k];
      return `<div class="hbcol"><h4>${title}</h4><div class="hbrows">${g.map(([code, h, bl], i) => `<div class="hbrow ${isNew && i === g.length - 1 ? 'new' : ''}"><span class="hbn">${i + 1}</span>${tiles(pad0(code))}<span class="hbr"><b class="hit">${h}<small>ヒット</small></b><b class="blow">${bl}<small>ブロー</small></b></span></div>`).join('') || '<div class="hbe">まだありません</div>'}</div></div>`; };
    const entered = typeof A.sel === 'string' ? A.sel : '';
    const used = new Set(entered.split(''));
    const label = MOBUI.on() && !b.setting ? '' : b.setting && !human && !b.solo && b.secrets[me] >= 0 ? '相手の数を当ててください' : b.setting ? 'あなたの秘密の数を決めてください' : b.solo ? 'CPU が決めた数を当ててください' : human ? '相手の数を当ててください' : `${esc(A.name(turn >= 0 ? turn : 0))} が考えています`;
    const secret = !b.solo && b.secrets[me] >= 0 ? `<div class="hbs"><small>あなたの数</small>${tiles(pad0(b.secrets[me]), 'mine')}</div>` : '';
    // 決着した後は、両方の秘密の数を見せ、「考えています」と押せない数字のボタンは出さない(QA5)
    const over = !!A.view.outcome;
    const reveal = over ? (b.solo ? [0] : [me, 1 - me]).filter((p) => b.secrets[p] >= 0).map((p) => `<div class="hbs"><small>${b.solo ? '答え' : p === me ? 'あなたの数' : esc(A.name(p)) + ' の数'}</small>${tiles(pad0(b.secrets[p]), p === me && !b.solo ? 'mine' : '')}</div>`).join('') : '';
    const full = entered.length === b.digits;
    const padHtml = `<div class="hbpad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d) => `<button data-d="${d}" ${!human || used.has(String(d)) || entered.length >= b.digits ? 'disabled' : ''}>${d}</button>`).join('')}<button data-d="clr" class="clr" ${!human || !entered ? 'disabled' : ''}>取り消し</button><button data-d="ok" class="ok" ${full && human ? '' : 'disabled'}>決定</button></div>`;
    const decide = () => { if (!(entered.length === b.digits && human)) return; const m = parseInt(entered, 10); A.sel = null; A.play(m); };
    const input = (v) => { if (!human) return false; if (v === 'clr') A.sel = ''; else if (v === 'del') A.sel = entered.slice(0, -1); else if (v === 'ok') { decide(); return true; } else if (entered.length < b.digits && !used.has(v)) A.sel = entered + v; else return true; A.redraw(); return true; };
    // 数字キーで入れる・Backspace で 1 つ消す・Enter で決定
    A.key((e) => { if (/^[0-9]$/.test(e.key)) return input(e.key); if (e.key === 'Backspace') return input('del'); if (e.key === 'Enter' && entered.length === b.digits) return input('ok'); if (e.key === 'Delete') return input('clr'); return false; });
    prev.hb = { h: A.handle, n: b.solo ? [(b.guesses[0] || []).length, 0] : [(b.guesses[me] || []).length, (b.guesses[1 - me] || []).length] };
    A.board(`<div class="hb2"><div class="hbleft">${b.solo ? list(0, 'あなたの答え', 0) : list(me, 'あなたの答え', 0) + list(1 - me, '相手の答え', 1)}</div>
      <div class="hbright">${over ? reveal : `${secret}${label ? `<div class="hbl">${label}</div>` : ''}<div class="hbentry">${Array.from({ length: b.digits }, (_, i) => `<span class="${entered[i] != null ? 'f' : ''} ${i === entered.length && human ? 'cur' : ''}">${entered[i] ?? ''}</span>`).join('')}</div>${padHtml}`}</div></div>`, (d) => { if (d.d != null) input(d.d); });
    requestAnimationFrame(() => document.querySelectorAll('.hbrows').forEach((e) => (e.scrollTop = e.scrollHeight)));
  }

  // ---------------------------------------------------------------- ヨット(Android 版 YachtBoard 準拠)
  const YN = ['1の目', '2の目', '3の目', '4の目', '5の目', '6の目', 'チョイス', 'フォーダイス<small class="ydesc">同じ目４個で、５個の合計</small>', 'フルハウス', 'Sストレート', 'Bストレート', 'ヨット'];
  function ysc(dice, cat) {
    const cnt = [0, 0, 0, 0, 0, 0, 0]; dice.forEach((v) => cnt[v]++); const sum = dice.reduce((a, c) => a + c, 0);
    if (cat <= 5) return cnt[cat + 1] * (cat + 1); if (cat === 6) return sum; if (cat === 7) return cnt.some((c) => c >= 4) ? sum : 0;
    if (cat === 8) { const v = cnt.slice(1).filter((c) => c); return v.length === 2 && v.includes(3) ? sum : 0; }
    const has = (a) => a.every((x) => cnt[x] > 0);
    if (cat === 9) return has([1, 2, 3, 4]) || has([2, 3, 4, 5]) || has([3, 4, 5, 6]) ? 15 : 0;
    if (cat === 10) return has([1, 2, 3, 4, 5]) || has([2, 3, 4, 5, 6]) ? 30 : 0;
    return cnt.some((c) => c === 5) ? 50 : 0;
  }
  let yKeep = 0, yRolling = false, yRollUntil = 0, yLastCell = '', yPen = null;
  // 鉛筆で書く: 数字を 1 字ずつ、左から書く。盤を描き直しても書き直しにならないように、始めた時刻から遅れを決める(もう書き終わっていれば、ただの字)
  const YCH = 130, pen = (v, at, sp) => { const el = (performance.now() - yPen.t0) / sp, t = String(v); return el > at + t.length * YCH ? t : [...t].map((c, i) => `<i class="yw" style="animation-delay:${Math.round((at + i * YCH - el) * sp)}ms;animation-duration:${Math.round(YCH * .9 * sp)}ms">${c}</i>`).join(''); };
  /** 合計など、消して書き直す数字 */
  const repen = (old, v, at, sp) => { const el = (performance.now() - yPen.t0) / sp; return String(old) === String(v) || el > at + 90 + String(v).length * YCH ? String(v) : `<span class="yov"><i class="yrub" style="animation-delay:${Math.round((at - el) * sp)}ms;animation-duration:${Math.round(90 * sp)}ms">${old}</i><b>${pen(v, at + 90, sp)}</b></span>`; };
  // 手番・点の表・押せる物。平面の盤(下の yacht)と、立体の盤(t3-yacht.mjs)が同じ物を使う。o.ms = 振ってから出目を見せるまでのミリ秒
  function yachtPrep(b, A, o = {}) {
    const me = A.mySeat, legal = new Set(A.view.human ? A.view.legal : []), turn = A.view.toMove;
    const over = !!A.view.outcome;
    const tot = (k) => b.sheets[k].reduce((a, c) => a + Math.max(c, 0), 0) + (b.sheets[k].slice(0, 6).reduce((a, c) => a + Math.max(c, 0), 0) >= 63 ? 35 : 0);
    A.strip(Array.from({ length: b.players }, (_, k) => `<div class="pl${turn === k && !over ? ' turn' : ''}">${k === me ? A.face(24) : `<span class="dot face">${esc(A.name(k)[0])}</span>`}<span class="who"><span class="nm">${esc(A.name(k))}</span><span class="nt">合計</span></span><span class="num">${tot(k)}</span></div>`).join(''));
    const old = prev.ya && prev.ya.h === A.handle ? prev.ya : null, seat = window.T3D && window.T3D.away ? window.T3D.away() : 0;
    if (!old && prev.ya && prev.ya.seat === seat && !A.view.moves && !A.reduce && !document.hidden && prev.ya.sheets.some((r) => r.some((v) => v >= 0))) peelOff(A);
    const rolled = b.rollsLeft < 3, mine = A.view.human && !over;
    // 残すサイコロは、読み込み直し・「続きから」でも同じ対局・同じ手なら戻す(QA PC-YACHT-01: 再開するとキープが消え、残したはずの目まで振り直した)
    const rec = typeof lastRecord === 'string' ? lastRecord : '';
    let saved = null; try { saved = JSON.parse(localStorage.getItem('asobi-ykeep') || 'null'); } catch (e) {}
    if (!old && rolled && mine && !A.isOnline && saved && rec && saved.r === rec) yKeep = saved.k | 0;
    else if (!old || old.turn !== b.turn || !rolled) {
      yKeep = 0;
      if (A.isOnline && mine && typeof window.syncOnlineYachtKeep === 'function') window.syncOnlineYachtKeep(b.turn, b.rollsLeft, 0);
    }
    // キープは、同じ番の間は残す(通信相手や CPU の手番でも、残したサイコロをリアルタイムで黄枠表示)
    const remoteKeep = !mine && rolled && A.isOnline && typeof window.getOnlineYachtKeep === 'function' ? window.getOnlineYachtKeep(b.turn, b.rollsLeft) : 0;
    const cpuMask = !mine && rolled && old && old.turn === b.turn && A.lastMove >= 0 && A.lastMove < 32 ? A.lastMove : 0;
    const mask = mine ? yKeep : (remoteKeep || cpuMask);
    const rolledNow = old && (old.left !== b.rollsLeft || old.turn !== b.turn) && rolled;
    if (!old || old.left !== b.rollsLeft || old.turn !== b.turn) yRolling = false;
    // 振っている間(サイコロが止まるまで)は、もう一度押せず、点数の候補も出さない(ネタバレ防止)
    if (rolledNow) yRollUntil = performance.now() + (o.ms ? o.ms({ mask, old }) : 1000) * A.speed;
    const shaking = performance.now() < yRollUntil;
    if (shaking) setTimeout(() => { if (document.querySelector('.yacht2,.yacht3')) A.redraw(); }, yRollUntil - performance.now() + 20);
    if (old && old.sheets) for (let k = 0; k < b.players; k++) for (let c2 = 0; c2 < b.sheets[k].length; c2++) if (old.sheets[k][c2] < 0 && b.sheets[k][c2] >= 0) { yLastCell = `${k}-${c2}`; if (!A.reduce) yPen = { h: A.handle, seat: k, cat: c2, t0: performance.now(), sheet: old.sheets[k], n: String(b.sheets[k][c2]).length }; }
    if (!old || (yPen && yPen.h !== A.handle)) yPen = null;
    if (!old) yLastCell = '';
    // 点を書き終わってから、小計・合計を書き直す。終わった対局は、勝った人の合計を赤鉛筆で囲む
    const wr = (k) => (yPen && yPen.seat === k ? yPen : null), T1 = yPen ? yPen.n * YCH + 110 : 0, tot0 = (r) => r.reduce((a, c) => a + Math.max(c, 0), 0) + (r.slice(0, 6).reduce((a, c) => a + Math.max(c, 0), 0) >= 63 ? 35 : 0), T2 = T1 + 90 + 3 * YCH + 120;
    const full = over && b.sheets.every((r) => r.every((v) => v >= 0)), best = Math.max(...b.sheets.map((_, k) => tot(k))), ring = (k) => { if (!full || b.players < 2 || tot(k) !== best) return ''; const el = yPen ? (performance.now() - yPen.t0) / A.speed : 1e9; return `<svg class="yring" viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M74 9C52 1 14 5 7 27c-6 20 24 29 48 27 25-2 42-15 38-32C89 7 62 3 40 8" ${el < T2 + 420 ? `style="animation:yring ${Math.round(420 * A.speed)}ms ${Math.round((T2 - el) * A.speed)}ms cubic-bezier(.4,.1,.5,1) both"` : ''}/></svg>`; };
    if (full && yPen && (performance.now() - yPen.t0) < 60) A.anim(T2 + 620);
    const canCat = (cat) => mine && rolled && legal.has(100 + cat);
    const cell = (k, cat) => {
      const v = b.sheets[k][cat], at = `data-ycell="${k}-${cat}"`;
      const last = yLastCell === `${k}-${cat}` ? ' ylast' : '';
      if (v >= 0) return `<td class="ys${last}" ${at}><span class="ycell-in">${last && yPen ? pen(v, 0, A.speed) : v}</span></td>`;
      const isTurnHuman = k === turn && !over && rolled && A.view.seats[k] && A.view.seats[k].human;
      // 押して書き込めるのは自分の列の欄だけ(QA B2-YACHT-CELL: 同じ行の相手の記入済みの欄を押しても、自分の点が書き込まれた)
      if (!shaking && ((k === me && canCat(cat)) || isTurnHuman)) return `<td class="yp" ${at}${k === me && canCat(cat) ? ` data-cat="${cat}"` : ''}><span class="ycell-in">${ysc(b.dice, cat)}</span></td>`;
      return `<td ${at}><span class="ycell-in"></span></td>`;
    };
    const rows = YN.map((nm, cat) => {
      // 出目と候補の点が見えるまでは、欄を押せない(QA 2026-12-04: 回っている間に押して 0 点で確定できた)
      const can = canCat(cat) && !shaking;
      const row = `<tr class="yrow${can ? ' can' : ''}"><th${can ? ` data-cat="${cat}"` : ''}>${can ? `<button type="button" class="ycat" data-cat="${cat}" aria-label="${nm.replace(/<small[\s\S]*$/, '')}に書き込む">${nm}</button>` : nm}</th>${Array.from({ length: b.players }, (_, k) => cell(k, cat)).join('')}</tr>`;
      if (cat !== 5) return row;
      const bonusRow = `<tr class="bonus"><th>小計 / ボーナス</th>${Array.from({ length: b.players }, (_, k) => {
        const t = b.sheets[k].slice(0, 6).reduce((a, c) => a + Math.max(c, 0), 0);
        const w = wr(k), sub = (x) => (x >= 63 ? `${x} +35` : `${x}/63`);
        return `<td class="ys${t >= 63 ? ' bon' : ''}">${w && w.cat < 6 ? repen(sub(w.sheet.slice(0, 6).reduce((a, c) => a + Math.max(c, 0), 0)), sub(t), T1, A.speed) : sub(t)}</td>`;
      }).join('')}</tr>`;
      return row + bonusRow;
    }).join('');
    const head = Array.from({ length: b.players }, (_, k) => `<th class="${turn === k && !over ? 'on' : ''}">${esc(A.name(k))}</th>`).join('');
    prev.ya = { h: A.handle, seat, left: b.rollsLeft, turn: b.turn, dice: b.dice.slice(), keepSent: prev.yaSent || 0, sheets: b.sheets.map((r) => r.slice()) }; prev.yaSent = 0;
    const rollMove = rolled ? mask : 0;
    const canRoll = mine && legal.has(rollMove) && b.rollsLeft > 0 && (!rolled || mask !== 31) && !yRolling && !shaking;
    const turnName = turn >= 0 ? A.name(turn) : '';
    let heldCount = 0; for (let i = 0; i < 5; i++) if ((mask >> i) & 1) heldCount++;
    const turnText = over ? '終了' : o.keep ? (b.rollsLeft === 3 ? '' : `振り直し あと${b.rollsLeft}回`) : `${esc(turnName)}・${b.rollsLeft === 3 ? '初回の振り待ち(振り直し2回)' : `振り直し あと${b.rollsLeft}回`}`;
    const guideText = over ? ''
      : o.keep ? (!mine || !rolled || shaking ? '' : b.rollsLeft === 0 ? '書き込む欄を選ぶ' : o.keep) // 立体の盤は、見て分かることを書かない
      : mine && !rolled ? 'サイコロを振ってください'
      : mine && b.rollsLeft === 0 ? '書き込む欄を選んでください'
      : mine ? '残すサイコロをタップ(黄の枠)'
      : !rolled ? `${esc(turnName)}の番`
      : b.rollsLeft === 2 ? `${esc(turnName)}が振りました`
      : heldCount === 0 ? `${esc(turnName)}が全部を振り直しました`
      : `${esc(turnName)}が${heldCount}個残して振り直しました(黄の枠)`;
    const roll = () => { if (!canRoll || yRolling) return; yRolling = true; document.querySelectorAll('.yroll,#acts .btn').forEach((e) => { e.disabled = true; }); prev.yaSent = rolled ? mask : 0; if (A.isOnline && typeof window.syncOnlineYachtKeep === 'function') window.syncOnlineYachtKeep(b.turn, b.rollsLeft, mask); A.play(rollMove); };
    const sheet = `<div class="ysheet"><table><thead><tr><th>役</th>${head}</tr></thead><tbody>${rows}<tr class="total"><th>合計</th>${Array.from({ length: b.players }, (_, k) => `<td class="ys${over ? ' yend' : ''}">${wr(k) ? repen(tot0(wr(k).sheet), tot(k), T1, A.speed) : tot(k)}${ring(k)}</td>`).join('')}</tr></tbody></table></div>`;
    const btn = MOBUI.on() ? '' : `<button class="yroll ${A.remoteTurn && b.rollsLeft > 0 ? 'waiting' : ''}" data-roll="1" ${canRoll || (A.remoteTurn && b.rollsLeft > 0) ? '' : 'disabled'} ${!mine ? 'tabindex="-1"' : ''}>${rolled ? '振り直す' : '振る'}</button>`;
    const tap = (d) => {
      if (d.roll != null) return roll();
      if (d.die != null && mine && rolled && b.rollsLeft > 0) { yKeep = mask ^ (1 << +d.die); try { if (rec && !A.isOnline) localStorage.setItem('asobi-ykeep', JSON.stringify({ r: rec, k: yKeep })); } catch (e) {} if (A.isOnline && typeof window.syncOnlineYachtKeep === 'function') window.syncOnlineYachtKeep(b.turn, b.rollsLeft, yKeep); return A.redraw(); }
      if (d.cat != null && mine && rolled && legal.has(100 + +d.cat) && performance.now() >= yRollUntil && !yRolling) { yKeep = 0; if (A.isOnline && typeof window.syncOnlineYachtKeep === 'function') window.syncOnlineYachtKeep(b.turn, b.rollsLeft, 0); A.play(100 + +d.cat); }
    };
    if (MOBUI.on()) A.acts([{ label: rolled ? '振り直す' : '振る', fn: roll, enabled: canRoll }]);
    return { old, mask, mine, rolled, rolledNow, shaking, canRoll, over, turn, sheet, btn, tap, info: `<div class="yturn-line">${turnText}</div><div class="yguide">${guideText}</div>` };
  }
  /** もう一度: 書き終わった点の紙を、下の端をつまんではがし、手前へ引き取る(下から、次の白い紙が出る)。盤を描き直しても、時計のとおりの所から続く */
  let yPeel = null, yEl = null; // yEl = 最後に描いた点の紙(もう一度では、盤が作り直された後に呼ばれるので、覚えておく)
  function peelOff(A) {
    const e = yEl; if (!e) return; const g = e.cloneNode(true); g.setAttribute('aria-hidden', 'true'); g.inert = true; g.querySelectorAll('.yrub').forEach((x) => x.remove()); g.querySelectorAll('*').forEach((x) => { for (const a of [...x.attributes]) if (a.name.startsWith('data-')) x.removeAttribute(a.name); if (x.matches('.yw,.yring path')) x.style.animation = 'none'; });
    yPeel = { h: A.handle, g, y: e._top || 0, t0: performance.now() + 130 * A.speed, ms: 560 * A.speed }; A.anim(720); A.sfx('CARD', 290, { volume: .7 });
  }
  function peelShow(A) {
    const P = yPeel, e = document.querySelector('#boardwrap .ysheet'); if (e && e !== yEl) { yEl = e; e.addEventListener('scroll', () => { e._top = e.scrollTop; }, { passive: true }); } if (!P) return; const t = performance.now() - P.t0, w = e && e.parentElement; if (!w || P.h !== A.handle || t >= P.ms) { yPeel = null; return; } const b = document.createElement('div'), m = 30;
    w.style.position = 'relative'; b.style.cssText = `position:absolute;inset:-${m}px -${m}px ${MOBUI.on() ? -4 : Math.min(0, Math.floor(w.getBoundingClientRect().bottom - innerHeight))}px;overflow:hidden;pointer-events:none;z-index:7`; P.g.style.cssText = `position:absolute;box-sizing:border-box;margin:0;left:${e.offsetLeft + m}px;top:${e.offsetTop + m}px;width:${e.offsetWidth}px;height:${e.offsetHeight}px;transform-origin:50% 0;overflow:hidden;box-shadow:0 -1px 9px rgba(40,26,10,.3),0 16px 28px rgba(40,26,10,.34)`; b.append(P.g); w.append(b); P.g.scrollTop = P.y;
    const a = P.g.animate([{ transform: 'perspective(1100px)', easing: 'cubic-bezier(.3,0,.4,1)' }, { transform: 'perspective(1100px) rotateX(10deg)', offset: .32, easing: 'cubic-bezier(.45,.05,.8,.7)' }, { transform: `perspective(1100px) translateY(${e.offsetHeight + (MOBUI.on() ? 50 : 110)}px) rotateX(20deg) rotateZ(-2.5deg)` }], { duration: P.ms, delay: -t, fill: 'both' }); a.onfinish = () => { b.remove(); if (yPeel === P) yPeel = null; };
  }
  window.YACHT = { prep: yachtPrep, peel: peelShow };
  function yacht(b, A) {
    flatDice(); const was = prev.ya && prev.ya.h === A.handle ? { dice: prev.ya.dice, left: prev.ya.left, mask: prev.yaMask || 0 } : null; let plan = null;
    const Y = yachtPrep(b, A, { ms: ({ mask, old }) => { const fresh = old.turn !== b.turn || old.left === 3, l = [0, 1, 2, 3, 4].filter((i) => fresh || !((mask >> i) & 1)); if (A.reduce || !window.FLATDICE) return 0; plan = { l, ms: FLATDICE.plan('yacht', { vals: l.map((i) => b.dice[i]), from: !A.view.human && b.turn !== A.mySeat ? -Math.PI / 2 : Math.PI / 2, seed: A.view.moves * 7 + 3, clip: '.ytray-in' }) }; return plan.ms; } }), { mask, mine, rolled } = Y;
    const dice = b.dice.map((v, i) => { const held = (mask >> i) & 1; return `<button class="yd${held ? ' held' : ''}" data-die="${i}" data-v="${v}" ${mine && rolled ? '' : 'disabled'} aria-pressed="${held ? 'true' : 'false'}" aria-label="サイコロ ${v > 0 ? v : '未振り'}"><span class="d2 ${v > 0 ? '' : 'zero'}">${dface(v > 0 ? v : 1)}</span></button>`; }).join('');
    A.board(`<div class="yacht2"><div class="ytray"><div class="ytray-in"><div class="ydice">${dice}</div>${Y.info}${Y.btn}</div></div>${Y.sheet}</div>`, Y.tap); peelShow(A); prev.yaMask = rolled ? mask : 0;
    const el = [...document.querySelectorAll('#boardwrap .yd')];
    if (plan) { prev.yaRoll = plan.l; A.anim(plan.ms); A.land(-1); }
    if (window.FLATDICE && FLATDICE.rolling('yacht')) FLATDICE.attach('yacht', (prev.yaRoll || []).map((i) => el[i].querySelector('.d2')));
    if (A.reduce || !was) return;
    // 残す・戻す: 指で押して、上へ寄せる・元へ戻す
    el.forEach((e, i) => { const a1 = (was.mask >> i) & 1, b1 = rolled ? (mask >> i) & 1 : 0; if (a1 !== b1 && !plan && rolled) e.animate([{ transform: a1 ? 'translateY(-22%)' : 'none' }, { transform: b1 ? 'translateY(-22%)' : 'none' }], { duration: 170 * A.speed, easing: 'cubic-bezier(.3,.1,.3,1)' }); });
    // 点を書き込んだ: 前の目のまま手前へ集めて片づけ、まだ振っていない目に戻る
    if (!rolled && was.left < 3) { const box = document.querySelector('.ytray-in').getBoundingClientRect(), R = el.map((e) => e.getBoundingClientRect()); el.forEach((e, i) => { const d2 = e.querySelector('.d2'), g = d2.cloneNode(), w = R[i].width, dx = (2 - i) * (R[4].left - R[0].left - w * 3.6) / 4, dy = box.bottom - R[i].top + 12, up = (was.mask >> i) & 1 ? -.22 * w : 0, a = (i - 2) * 4; g.className = 'd2'; g.innerHTML = dface(was.dice[i]); g.style.cssText = 'position:absolute;inset:0'; e.append(g);
      d2.animate([{ opacity: 0 }, { opacity: 0, offset: .74 }, { opacity: 1 }], { duration: 700 * A.speed }); g.animate([{ transform: `translateY(${up}px)`, easing: 'cubic-bezier(.45,0,.7,.6)' }, { transform: `translate(${dx}px,${dy * .28}px) rotate(${a}deg)`, offset: .5, easing: 'cubic-bezier(.3,.35,.8,1)' }, { transform: `translate(${dx}px,${dy}px) rotate(${a * 1.5}deg)` }], { duration: 440 * A.speed, fill: 'forwards' }).onfinish = () => g.remove(); }); }
  }
  /** 平らな盤のサイコロの部品を読んでおく */
  let fdLoad = null; const flatDice = window.flatDice = () => fdLoad || (fdLoad = import('./flat-dice.mjs').catch(() => { fdLoad = null; }));

  Object.assign(window.RENDER, { hex, dots, hare, hitblow, yacht });
})();
