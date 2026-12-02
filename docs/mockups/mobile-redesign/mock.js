// スマホ版の盤面の見本(2026-11-30)。アプリの画面を開いた後に読み込み、アプリの札・駒・盤の絵を使って、見本の画面を上に重ねる。
// 使い方: MZ.show('daifugo' | 'hanafuda' | 'shogi' | 'ludo')
(() => {
  const IC = {
    back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
    undo: '<svg viewBox="0 0 24 24"><path d="M9 7H4V2"/><path d="M4.5 7.5A8 8 0 1 1 6 18"/></svg>',
    book: '<svg viewBox="0 0 24 24"><path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5z"/><path d="M12 6.5v13"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    arrow: '<svg viewBox="0 0 9 12"><path d="M0 0l9 6-9 6z"/></svg>',
    loop: '<svg viewBox="0 0 13 30"><path d="M2 6h5a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H2"/><path d="M5 21l-3 3 3 3"/></svg>',
  };
  const top = (name, sub, o = {}) => `<header class="mz-top"><button class="ib">${IC.back}</button><div class="ttl"><b>${name}</b><small>${sub}</small></div>
    <button class="ib ${o.undo === false ? 'off' : ''}" aria-label="待った">${IC.undo}</button><button class="ib" aria-label="ルール">${IC.book}</button><button class="ib" aria-label="設定">${IC.gear}</button></header>`;
  const av = (t, c) => `<span class="zav" style="--c:${c}">${t}</span>`;
  // 順番の列。ps: [{nm, av, c, info, st}]、cur: いまの人、nx: 次の人
  const queue = (ps, cur, nx) => {
    let s = '<div class="ztq">';
    ps.forEach((p, i) => {
      const cls = i === cur ? 'cur' : i === nx ? 'nx' : '';
      s += `<div class="ztc ${cls} ${p.dim ? 'dim' : ''}">${i === cur ? '<i class="ztag">いま</i>' : i === nx ? '<i class="ztag">つぎ</i>' : p.tag ? `<i class="ztag">${p.tag}</i>` : ''}<span class="zl1">${av(p.av, p.c)}<span class="zct">${p.info}</span></span><span class="znm">${p.nm}</span></div>`;
      if (i < ps.length - 1) s += `<span class="zar ${i === cur && i + 1 === nx ? 'on' : ''}">${IC.arrow}</span>`;
    });
    s += `<span class="zloop ${cur === ps.length - 1 && nx === 0 ? 'on' : ''}">${IC.loop}</span></div>`;
    return s;
  };
  const C = { me: '#D9822B', c1: '#3F78C4', c2: '#7A5AC0', c3: '#2E9E5B' };

  // ---------------------------------------------------------------- 大富豪
  // トランプの番号: スート s(0♠ 1♥ 2♦ 3♣)×13 + (数 - 2)。52 = ジョーカー
  const T = (s, r) => s * 13 + (r - 2);
  function pc(id, cls = '') {
    const SU = ['♠', '♥', '♦', '♣'], RK = (c) => { const r = c % 13 + 2; return r === 11 ? 'J' : r === 12 ? 'Q' : r === 13 ? 'K' : r === 14 ? 'A' : String(r); };
    if (id === 52) return `<span class="pc joker ${cls}"><i class="ix">JO<br>KER</i><b>★</b></span>`;
    const s = Math.floor(id / 13), red = s === 1 || s === 2;
    return `<span class="pc ${red ? 'r' : ''} ${cls}"><i class="ix">${RK(id)}<br>${SU[s]}</i><b>${SU[s]}</b></span>`;
  }
  function daifugo() {
    const cnt = (n) => `<b class="num">${n}</b>`;
    const ps = [
      { nm: 'あなた', av: 'あ', c: C.me, info: cnt(13) },
      { nm: 'CPU 1', av: '1', c: C.c1, info: cnt(9) },
      { nm: 'CPU 2', av: '2', c: C.c2, info: cnt(11) },
      { nm: 'CPU 3', av: '3', c: C.c3, info: cnt(12), dim: true, tag: 'パス' },
    ];
    const hand = [[3, 3], [1, 4], [0, 5], [3, 5], [0, 8], [2, 8], [1, 10], [3, 10], [2, 11], [0, 11], [1, 12], [0, 14]].map(([s, r]) => T(s, r)).concat([52]);
    const no = new Set([0, 1, 2, 3, 4, 5]), on = new Set([8, 9]);
    return top('大富豪', 'CPU 中級・1回戦') + queue(ps, 0, 1) +
      `<main class="zfelt zdf"><div class="zfld"><div class="zhist"><span>${pc(T(1, 4))}${pc(T(3, 4))}</span><span class="zar2">▶</span><span>${pc(T(0, 7))}${pc(T(1, 7))}</span><span class="zar2">▶</span></div><div class="zcards">${pc(T(2, 9))}${pc(T(3, 9))}</div><div class="zwho">${av('2', C.c2)}CPU 2</div></div>
       <div class="zhand">${[hand.slice(0, 7), hand.slice(7)].map((row, j) => `<div class="zhr">${row.map((id, i) => { const k = j * 7 + i; return pc(id, `${no.has(k) ? 'no' : ''} ${on.has(k) ? 'on' : ''}`); }).join('')}</div>`).join('')}</div></main>
       <nav class="mz-acts"><button>パス</button><button class="go">出す<small>2枚</small></button></nav>`;
  }

  // ---------------------------------------------------------------- 花札(こいこい)
  const LIGHTS = new Set([0, 8, 28, 40, 44]), ANIMALS = new Set([4, 12, 16, 20, 24, 32, 36, 41, 29]), RIBBONS = new Set([1, 5, 9, 13, 17, 21, 25, 33, 37, 42]);
  const kindOf = (c) => LIGHTS.has(c) ? 0 : ANIMALS.has(c) ? 1 : RIBBONS.has(c) ? 2 : 3;
  const hc = (id, cls = '') => `<span class="pc svgc hana ${cls}">${window.HANA(id)}</span>`;
  const caps = (ids) => { const g = [[], [], [], []]; ids.forEach((c) => g[kindOf(c)].push(c));
    return `<div class="hf-cap">${['光', 'タネ', '短冊', 'カス'].map((n, k) => `<div class="zg"><small>${n}<b class="num">${g[k].length}</b></small><div class="zrow">${g[k].map((c) => hc(c)).join('')}</div></div>`).join('')}</div>`; };
  function hanafuda() {
    const field = [9, 13, 18, 28, 33, 38, 41, 14], hand = [8, 12, 20, 30, 35, 43, 44];
    const opp = `<section class="zpb hf op"><div class="ztop"><span class="zwho">${av('C', C.c1)}<span><span class="znm">CPU</span><small>子</small></span></span>
        <span class="zbacks"><i></i><b class="num">7</b></span><span class="zscore"><b class="num">0</b><small>文</small></span></div>${caps([24, 26, 47])}</section>`;
    const me = `<section class="zpb hf cur"><i class="ztag">いま</i>${caps([0, 5, 2, 7])}<div class="ztop"><span class="zwho">${av('あ', C.me)}<span><span class="znm">あなた</span><small>親</small></span></span>
        <span class="zscore"><b class="num">0</b><small>文</small></span></div></section>`;
    return top('花札', 'CPU 中級・1局目') + opp +
      `<main class="zfelt zhfm"><div class="zstock"><span class="pc hback"></span><small>22</small></div><div class="zfield">${field.map((c) => hc(c, c === 9 ? 'can' : '')).join('')}</div></main>` +
      me + `<div class="hf-hand">${hand.map((c) => hc(c, c === 8 ? 'on' : '')).join('')}</div>`;
  }

  // ---------------------------------------------------------------- 将棋
  function shogi() {
    // 盤: [列 0..8(左=9筋), 段 0..8(上=一段)] = [種類, 持ち主(0=先手・自分 1=後手)]
    const B = {};
    const back = [2, 3, 4, 5, 8, 5, 4, 3, 2];
    back.forEach((k, c) => { B[c + ',0'] = [k, 1]; B[c + ',8'] = [k, 0]; });
    for (let c = 0; c < 9; c++) { B[c + ',2'] = [1, 1]; B[c + ',6'] = [1, 0]; }
    B['1,1'] = [7, 1]; B['7,7'] = [7, 0];         // 飛車(角は交換済み)
    delete B['2,6']; B['2,5'] = [1, 0];             // ▲7六歩
    delete B['6,2']; B['6,3'] = [1, 1];             // △3四歩
    delete B['6,0']; B['7,1'] = [4, 1];             // △同銀(2二)
    const sel = '2,8', cans = new Set(['1,7', '2,7', '3,7']), last = '7,1';
    let cells = '', ks = '';
    for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) { const id = c + ',' + r; cells += `<i class="${id === last ? 'last' : ''} ${id === sel ? 'from' : ''} ${cans.has(id) ? 'can' : ''}"></i>`; }
    for (const [id, [k, o]] of Object.entries(B)) { const [c, r] = id.split(',').map(Number); ks += `<span class="zk ${o ? 'op' : ''} ${id === sel ? 'sel' : ''}" style="left:${c * 100 / 9}%;top:${r * 100 / 9}%;width:${100 / 9}%;height:${100 / 9}%">${window.KOMA_SVG(k, o)}</span>`; }
    const dots = [[3, 3], [6, 3], [3, 6], [6, 6]].map(([x, y]) => `<span class="zdot" style="left:${x * 100 / 9}%;top:${y * 100 / 9}%"></span>`).join('');
    const dai = (pcs, side) => `<div class="zdai">${pcs.length ? pcs.map(([k, n]) => `<span class="zhk">${window.KOMA_SVG(k, side)}${n > 1 ? `<b>${n}</b>` : ''}</span>`).join('') : '<span class="znone"></span>'}</div>`;
    return top('将棋', 'CPU 中級・5手目') +
      `<div class="zsg"><div class="zkifu"><span>▲7六歩</span><span>△3四歩</span><span>▲2二角成</span><b>△同銀</b></div>
       <section class="zpb op"><span class="zwho">${av('C', C.c1)}<span><span class="znm">CPU</span><small>後手</small></span></span>${dai([[6, 1]], 1)}</section>
       <div class="zsbd"><div class="zg">${cells}${dots}${ks}</div></div>
       <section class="zpb cur"><i class="ztag">いま</i><span class="zwho">${av('あ', C.me)}<span><span class="znm">あなた</span><small>先手</small></span></span>${dai([[6, 1]], 0)}</section></div>`;
  }

  // ---------------------------------------------------------------- ルドー
  const LC = ['#D8443A', '#3E9B63', '#E8B52C', '#3F78C4'];
  function ludo() {
    const b = { n: 4, slots: [0, 1, 2, 3], pos: [[-1, 9, 22, -1], [56, 30, -1, -1], [4, -1, -1, -1], [-1, -1, -1, -1]], die: 0, last: 0, zones: [], scores: [] };
    let svg = '';
    const A = { mySeat: 0, handle: 'mz', speed: 1, view: { toMove: 0, human: true, legal: [0], outcome: null }, name: (i) => ['あなた', 'CPU 1', 'CPU 2', 'CPU 3'][i],
      strip() {}, board(h) { svg = h; }, acts() {}, sfx() {}, land() {}, anim() {}, note: () => '' };
    window.RENDER.ludo(b, A);
    svg = svg.replace(/<g data-roll="1"[\s\S]*?<\/g><\/g>/, '');   // 真ん中のサイコロは下の皿へ移す
    const g4 = (pos, c) => `<span class="goal4" style="--c:${c}">${pos.map((p) => `<i class="${p > 55 ? 'on' : p >= 0 ? 'out' : ''}"></i>`).join('')}</span>`;
    const ps = ['あなた', 'CPU 1', 'CPU 2', 'CPU 3'].map((nm, i) => ({ nm, av: i ? String(i) : 'あ', c: LC[i], info: g4(b.pos[i], LC[i]) }));
    const pip = (v) => { const P = { 1: [[2, 2]], 2: [[1, 1], [3, 3]], 3: [[1, 1], [2, 2], [3, 3]], 4: [[1, 1], [3, 1], [1, 3], [3, 3]], 5: [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]], 6: [[1, 1], [3, 1], [1, 2], [3, 2], [1, 3], [3, 3]] }[v];
      return `<svg viewBox="0 0 4 4">${P.map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".42" fill="${v === 1 ? '#C8362E' : '#2A2118'}"/>`).join('')}</svg>`; };
    return top('ルドー', 'CPU 中級・12手目') + queue(ps, 0, 1) +
      `<div class="zld"><div class="zbd">${svg}</div><div class="ztray"><div class="zdie" style="--c:${LC[0]}">${pip(5)}</div></div></div>`;
  }

  const ALL = { daifugo, hanafuda, shogi, ludo };
  window.MZ = {
    show(name, theme) {
      if (theme) document.documentElement.dataset.theme = theme;
      let el = document.querySelector('.mz'); if (!el) { el = document.createElement('div'); el.className = 'mz'; document.body.appendChild(el); }
      el.className = 'mz mz-' + name; el.innerHTML = ALL[name]();
    },
  };
})();
