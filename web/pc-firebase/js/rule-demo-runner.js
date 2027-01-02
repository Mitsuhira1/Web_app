/* ルール説明のライブ描画ランナー(index.html?demo=1 の iframe 内でのみ読み込む)。
 * 親画面(rule-demo-host.js)と postMessage で通信し、アプリ本体の盤面描画＋注釈オーバーレイで
 * ステップ単位の再生・一時停止・再開・再再生・クリーン解放を行う。 */
'use strict';
(() => {
  if (!window.__DEMO__) return;

  const AC = '#1F9BFF', AC_DARK = '#0B6FC2', NG = '#E8432E';
  const ABORT = Symbol('demo-abort');
  let runId = 0;
  let capMode = 'side'; // 'side' (PC: 側板内に表示) | 'external' (スマホ: 親画面の下欄にネイティブ文字で表示)
  let currentCapHtml = null;
  let cpuQ = [], hold = true, one = false;
  let progTimer = 0, progStart = 0, progEst = 12000;

  const post = (msg) => {
    try { if (window.parent && window.parent !== window) window.parent.postMessage(msg, location.origin); } catch (e) {}
  };

  // ---- 注釈オーバーレイ (#tut)
  const css = `
  #tut{position:fixed;inset:0;pointer-events:none;z-index:2147483000;font-family:"Zen Maru Gothic",sans-serif;transition:opacity 240ms ease}
  #tut.hide{opacity:0}
  #tut svg{position:absolute;left:0;top:0;overflow:visible}
  .tut-fade{opacity:0;transition:opacity 360ms ease,transform 360ms cubic-bezier(.2,.9,.3,1)}
  .tut-fade.on{opacity:1}
  .tut-ring{transform-box:fill-box;transform-origin:center;transform:scale(1.12)}
  .tut-ring.on{transform:scale(1)}
  .tut-ring.on .tut-pulse{animation:tutPulse 1600ms ease-in-out infinite}
  @keyframes tutPulse{0%,100%{opacity:1}50%{opacity:.55}}
  .tut-cap{position:absolute;left:50%;bottom:52px;max-width:820px;transform:translate(-50%,10px);box-sizing:border-box;
    background:rgba(255,253,247,.97);color:#2A1C0C;border-radius:18px;padding:14px 26px 15px 22px;border-left:8px solid ${AC};
    font-size:28px;line-height:1.42;font-weight:700;letter-spacing:.02em;box-shadow:0 10px 30px rgba(40,25,10,.28);white-space:nowrap;text-align:left}
  .tut-cap.on{transform:translate(-50%,0)}
  .tut-cap.tut-side{left:auto;bottom:auto;transform:translateY(8px);white-space:normal;word-break:auto-phrase;line-break:strict;font-size:22px;line-height:1.48;padding:11px 16px 12px 16px;max-width:none}
  .tut-cap.tut-side.on{transform:none}
  .tut-cap em{font-style:normal;color:#D9541A;font-weight:900;display:inline;font-size:inherit;margin:0;padding:0}
  .tut-cur{position:absolute;left:0;top:0;width:44px;height:44px;transition:transform 720ms cubic-bezier(.45,.05,.25,1),opacity 260ms ease;opacity:0}
  .tut-cur.on{opacity:1}
  .tut-cur svg{position:static;transition:transform 110ms ease;transform-origin:6px 4px}
  .tut-cur.down svg{transform:scale(.82)}
  .tut-rip{position:absolute;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;border:4px solid ${AC};box-sizing:border-box;animation:tutRip 560ms ease-out forwards}
  @keyframes tutRip{from{transform:scale(.4);opacity:1}to{transform:scale(3.4);opacity:0}}
  `;
  const root = document.createElement('div');
  root.id = 'tut';
  root.innerHTML = `<style>${css}</style><svg width="1280" height="720" viewBox="0 0 1280 720"><defs>
    <filter id="tutGlow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#000" flood-opacity=".45"/></filter>
  </defs><g id="tutG"></g></svg>`;
  document.body.appendChild(root);
  const G = root.querySelector('#tutG');
  const items = new Map();
  let capEl = null, capBox = null;

  const curEl = document.createElement('div');
  curEl.className = 'tut-cur';
  curEl.innerHTML = `<svg width="44" height="44" viewBox="0 0 44 44"><path d="M6 4 L6 34 L13.5 27 L18.5 39 L24 36.6 L19 25 L29.5 25 Z" fill="#fff" stroke="#1d1d1d" stroke-width="2.6" stroke-linejoin="round" filter="url(#tutGlow)"/></svg>`;
  root.appendChild(curEl);
  let cx = 560, cy = 650;
  const placeCur = (x, y, instant) => {
    if (instant) curEl.style.transition = 'none';
    curEl.style.transform = `translate(${x - 6}px,${y - 4}px)`;
    if (instant) { curEl.getBoundingClientRect(); curEl.style.transition = ''; }
    cx = x; cy = y;
  };
  placeCur(560, 650, true);

  // カットイン・結果画面が出ている間は注釈を隠す
  let watchRaf = 0;
  const blocked = () => !!document.querySelector('#cutlayer .cutin') || (document.querySelector('#result') && !document.querySelector('#result').hidden);
  function watch() {
    root.classList.toggle('hide', blocked());
    watchRaf = requestAnimationFrame(watch);
  }
  watchRaf = requestAnimationFrame(watch);

  const on = (el) => { el.getBoundingClientRect(); el.classList.add('on'); };
  const fadeOut = (el) => { el.classList.remove('on'); setTimeout(() => el.remove(), 420); };

  // modal-pause.js が止める performance.now() ベースで待つため、一時停止中は自動で完全に止まる
  const sleep = (ms, myRun) => new Promise((resolve, reject) => {
    const end = performance.now() + ms;
    const tick = () => {
      if (myRun !== runId) return reject(ABORT);
      if (performance.now() >= end) return resolve();
      setTimeout(tick, 32);
    };
    tick();
  });

  const until = (fn, myRun, maxMs = 25000) => new Promise((resolve, reject) => {
    const t0 = performance.now();
    const tick = () => {
      if (myRun !== runId) return reject(ABORT);
      try { if (fn()) return resolve(); } catch (e) {}
      if (performance.now() - t0 > maxMs) return reject(new Error('demo-timeout'));
      setTimeout(tick, 35);
    };
    tick();
  });

  const calm = async (myRun, holdMs = 300) => {
    let okAt = 0;
    await until(() => {
      const q = typeof cutQ !== 'undefined' && cutQ.length > 0;
      const busyNow = q || !!document.querySelector('#cutlayer .cutin') || performance.now() <= animUntil || (typeof turnPending !== 'undefined' && performance.now() <= turnPending);
      if (busyNow) { okAt = 0; return false; }
      if (!okAt) okAt = performance.now();
      return performance.now() - okAt >= holdMs;
    }, myRun, 25000);
  };

  const resetOverlay = () => {
    for (const e of items.values()) e.remove();
    items.clear();
    if (capEl) { capEl.remove(); capEl = null; }
    currentCapHtml = null;
    post({ type: 'demo-cap', html: null });
    curEl.classList.remove('on', 'down');
    root.querySelectorAll('.tut-rip').forEach((r) => r.remove());
    placeCur(560, 650, true);
  };

  const setupCapBox = () => {
    const side = document.querySelector('.play-screen .side, .side');
    if (!side) { capBox = null; return; }
    const sr = side.getBoundingClientRect();
    let last = sr.top;
    for (const e of side.children) {
      if (e.id === 'sidenote') {
        for (const c of e.children) {
          if (c.classList.contains('lf-side')) {
            const hand = c.querySelector('.lf-hand');
            if (hand) {
              for (const hc of hand.children) {
                const hr = hc.getBoundingClientRect();
                if (hr.height > 0 && hr.width > 0) last = Math.max(last, hr.bottom);
              }
            }
          } else {
            const r = c.getBoundingClientRect();
            if (r.height > 0 && r.width > 0) last = Math.max(last, r.bottom);
          }
        }
      } else {
        const r = e.getBoundingClientRect();
        if (r.height > 0 && r.width > 0) last = Math.max(last, r.bottom);
      }
    }
    const top = Math.min(last + 10, Math.max(sr.top + 10, sr.bottom - 148));
    capBox = { left: sr.left + 12, top, width: sr.width - 24, maxH: sr.bottom - top - 10 };
  };

  const renderInFrameCap = (html) => {
    if (capEl) { fadeOut(capEl); capEl = null; }
    if (!html || capMode === 'external') return;
    setupCapBox();
    const d = document.createElement('div');
    d.className = 'tut-fade tut-cap';
    if (capBox) {
      d.classList.add('tut-side');
      d.innerHTML = html.replace(/<br\s*\/?>/g, '');
      Object.assign(d.style, { left: capBox.left + 'px', top: capBox.top + 'px', width: capBox.width + 'px' });
    } else {
      const wrap = document.querySelector('#boardwrap');
      const r = wrap ? wrap.getBoundingClientRect() : { left: 0, width: 1280 };
      d.innerHTML = html;
      d.style.left = (r.left + r.width / 2) + 'px';
    }
    root.appendChild(d);
    on(d);
    capEl = d;
  };

  const setCap = async (html, myRun) => {
    if (currentCapHtml && capEl && capMode !== 'external') {
      fadeOut(capEl); capEl = null;
      await sleep(300, myRun);
    }
    currentCapHtml = html || null;
    post({ type: 'demo-cap', html: currentCapHtml });
    if (currentCapHtml && capMode !== 'external') renderInFrameCap(currentCapHtml);
  };

  const clearIds = (...ids) => {
    for (const id of ids) {
      const e = items.get(id);
      if (e) { items.delete(id); fadeOut(e); }
    }
  };
  const clearPrefix = (pre) => clearIds(...[...items.keys()].filter((k) => k.startsWith(pre)));
  const clearAll = () => clearIds(...items.keys());
  const dropIds = (...ids) => {
    for (const id of ids) {
      const e = items.get(id);
      if (e) { items.delete(id); e.remove(); }
    }
  };
  const dropPrefix = (pre) => dropIds(...[...items.keys()].filter((k) => k.startsWith(pre)));
  const dropAll = () => dropIds(...items.keys());

  const shapeSvg = (p, attrs) => p.r != null
    ? `<circle cx="${p.cx}" cy="${p.cy}" r="${p.r}" ${attrs}/>`
    : `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="${p.rr}" ${attrs}/>`;

  const addRingShape = (id, p, o = {}) => {
    clearIds(id);
    const col = o.ng ? NG : AC;
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('class', 'tut-fade tut-ring');
    g.innerHTML = shapeSvg(p, `fill="none" stroke="#fff" stroke-width="${o.thin ? 7.5 : 11}" filter="url(#tutGlow)"`)
      + `<g class="tut-pulse">${shapeSvg(p, `fill="none" stroke="${col}" stroke-width="${o.thin ? 4 : 6}" ${o.dash ? 'stroke-dasharray="14 9"' : ''}`)}</g>`;
    G.appendChild(g);
    on(g);
    items.set(id, g);
  };

  const findCardEl = (id, prefix) => document.querySelector(`#boardwrap [data-m="${id}"]`)
    || (prefix ? document.querySelector(`#boardwrap [data-piece="${prefix}${id}"]`) : null);
  const findPieceEl = (id, prefix) => (prefix ? document.querySelector(`#boardwrap [data-piece="${prefix}${id}"]`) : null)
    || document.querySelector(`#boardwrap [data-m="${id}"]`);
  const findBtnEl = (text) => [...document.querySelectorAll('#acts button')].find((b) => b.textContent.includes(text));
  const midOf = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

  const addRing = (id, target, o = {}) => {
    if (!target) return;
    if (target.stones != null) {
      const cells = view && view.board && view.board.cells;
      if (!cells) return;
      let k = 0;
      cells.forEach((c, i) => {
        if (c !== target.stones) return;
        const el = document.querySelector(`#boardwrap [data-i="${i}"]`);
        if (!el) return;
        const r = el.getBoundingClientRect();
        addRingShape(id + k++, { cx: r.left + r.width / 2, cy: r.top + r.height / 2, r: Math.min(r.width, r.height) * 0.48 }, o);
      });
      return;
    }
    if (target.cell != null) {
      const el = document.querySelector(`#boardwrap [data-i="${target.cell}"]`);
      if (!el) return;
      const r = el.getBoundingClientRect();
      addRingShape(id, { cx: r.left + r.width / 2, cy: r.top + r.height / 2, r: Math.min(r.width, r.height) * 0.48 }, o);
      return;
    }
    if (target.sels) {
      const els = target.sels.map((s) => document.querySelector(s)).filter(Boolean);
      if (!els.length) return;
      if (target.each) {
        els.forEach((el, k) => {
          const r = el.getBoundingClientRect(), px = target.padX ?? target.pad ?? 4, py = target.padY ?? target.pad ?? 4;
          if (target.shape === 'circle') {
            addRingShape(id + k, { cx: r.left + r.width / 2, cy: r.top + r.height / 2, r: Math.min(r.width, r.height) * (target.scale || 0.52) }, o);
          } else {
            addRingShape(id + k, { x: r.left - px, y: r.top - py, w: r.width + px * 2, h: r.height + py * 2, rr: target.rr ?? 10 }, o);
          }
        });
        return;
      }
      const rs = els.map((e) => e.getBoundingClientRect()), px = target.padX ?? target.pad ?? 5, py = target.padY ?? target.pad ?? 5;
      const l = Math.min(...rs.map((r) => r.left)), t = Math.min(...rs.map((r) => r.top));
      const r2 = Math.max(...rs.map((r) => r.right)), b = Math.max(...rs.map((r) => r.bottom));
      addRingShape(id, { x: l - px, y: t - py, w: r2 - l + px * 2, h: b - t + py * 2, rr: target.rr ?? 10 }, o);
      return;
    }
    if (target.pieces) {
      const els = target.pieces.map((pid) => findPieceEl(pid, target.prefix)).filter(Boolean);
      if (!els.length) return;
      const rs = els.map((e) => e.getBoundingClientRect()), p = target.pad ?? 4;
      const l = Math.min(...rs.map((r) => r.left)), t = Math.min(...rs.map((r) => r.top));
      const r2 = Math.max(...rs.map((r) => r.right)), b = Math.max(...rs.map((r) => r.bottom));
      addRingShape(id, { x: l - p, y: t - p, w: r2 - l + p * 2, h: b - t + p * 2, rr: target.rr ?? 10 }, o);
      return;
    }
    if (target.rect) {
      const [x, y, w, h] = target.rect;
      if (target.shape === 'circle') {
        addRingShape(id, { cx: x + w / 2, cy: y + h / 2, r: Math.min(w, h) * 0.5 }, o);
      } else {
        addRingShape(id, { x, y, w, h, rr: target.rr ?? 10 }, o);
      }
      return;
    }
    let el = null;
    if (target.el) el = document.querySelector(target.el);
    else if (target.piece != null) el = findPieceEl(target.piece, target.prefix);
    else if (target.card != null) el = findCardEl(target.card, target.prefix);
    else if (target.strip != null) el = document.querySelectorAll('#strip .pl')[target.strip] || null;
    else if (target.btn) el = findBtnEl(target.btn);
    if (!el) return;
    const r = el.getBoundingClientRect(), px = target.padX ?? target.pad ?? 6, py = target.padY ?? target.pad ?? 6;
    if (target.shape === 'circle') {
      addRingShape(id, { cx: r.left + r.width / 2, cy: r.top + r.height / 2, r: Math.min(r.width, r.height) * (target.scale || 0.52) }, o);
    } else {
      addRingShape(id, { x: r.left - px, y: r.top - py, w: r.width + px * 2, h: r.height + py * 2, rr: target.rr ?? 12 }, o);
    }
  };

  const cursorTo = async (pt, ms, myRun) => {
    curEl.style.transitionDuration = `${ms}ms, 260ms`;
    placeCur(pt[0], pt[1], false);
    await sleep(ms + 50, myRun);
  };

  const pressEl = async (elFn, myRun, evtName = 'click') => {
    curEl.classList.add('down');
    const r = document.createElement('div');
    r.className = 'tut-rip';
    r.style.left = cx + 'px';
    r.style.top = cy + 'px';
    root.appendChild(r);
    setTimeout(() => r.remove(), 650);
    await sleep(120, myRun);
    const el = typeof elFn === 'function' ? elFn() : elFn;
    if (el) el.dispatchEvent(new MouseEvent(evtName, { bubbles: true, cancelable: true, clientX: cx, clientY: cy }));
    await sleep(110, myRun);
    curEl.classList.remove('down');
  };

  const tapTarget = async (elFn, ms, myRun, evtName = 'click') => {
    const el = elFn();
    if (!el) return;
    on(curEl);
    await cursorTo(midOf(el), ms, myRun);
    await sleep(150, myRun);
    await pressEl(elFn, myRun, evtName);
  };

  // ---- CPU 手の差し替えフック (app.js の callT が参照)
  window.__demoCpuChoose = () => {
    const myRun = runId;
    return new Promise((resolve, reject) => {
      const give = () => {
        if (myRun !== runId) return reject(ABORT);
        if (window.__demoPaused || hold) { setTimeout(give, 35); return; }
        if (one) { one = false; hold = true; }
        if (cpuQ.length) resolve(cpuQ.shift());
        else resolve(view && view.legal && view.legal.length ? view.legal[0] : 0);
      };
      setTimeout(give, 0);
    });
  };

  const stopProgress = () => { if (progTimer) { clearInterval(progTimer); progTimer = 0; } };
  const startProgress = (myRun, totalMs, offsetMs = 0) => {
    stopProgress();
    progEst = Math.max(1000, totalMs || 12000);
    const off = Math.max(0, Math.min(progEst, offsetMs || 0));
    progStart = performance.now() - off;
    post({ type: 'demo-progress', p: Math.min(0.99, off / progEst) });
    progTimer = setInterval(() => {
      if (myRun !== runId) { stopProgress(); return; }
      const p = Math.min(0.99, Math.max(0, (performance.now() - progStart) / progEst));
      post({ type: 'demo-progress', p });
    }, 100);
  };

  const setPaused = (p) => {
    window.__demoPaused = !!p;
    if (typeof window.__demoSyncPause === 'function') window.__demoSyncPause();
  };

  const opDuration = (op) => {
    if (op.durMs) return op.durMs;
    switch (op.a) {
      case 'sleep': return Math.max(0, op.ms || 0);
      case 'cap': return 160;
      case 'moveCell': return (op.ms || 720) + 520;
      case 'tapSel': return (op.ms || 560) + (op.calmMs ?? 280) + 240;
      case 'movePair': return (op.ms || 520) * 2 + (op.calmMs ?? 280) + 380;
      case 'playCard': return (op.ms || 540) + 520;
      case 'tapCard': return (op.ms || 460) + 180;
      case 'tapBtn': return (op.ms || 520) + 220;
      case 'calm': return op.ms || 260;
      case 'cpu': return 580;
      case 'runUntil': return 1200;
      case 'showResult': return 1800;
      case 'end': return 400;
      default: return 0;
    }
  };

  const buildTimeline = (ops) => {
    const entries = [];
    let acc = 0;
    for (const op of (ops || [])) {
      const d = opDuration(op);
      entries.push({ op, t0: acc, t1: acc + d });
      acc += d;
    }
    return { entries, totalMs: Math.max(1000, acc) };
  };

  const fastOp = async (op, myRun, st) => {
    switch (op.a) {
      case 'sleep': break;
      case 'cap': st.pendingCap = op.html || null; break;
      case 'ring': addRing(op.id, op.target, op.opts || {}); break;
      case 'clear': dropIds(op.id); break;
      case 'clearPrefix': dropPrefix(op.prefix); break;
      case 'clearAll': dropAll(); break;
      case 'moveCell': {
        await until(() => view && view.human && !busy && !!document.querySelector(`#boardwrap [data-i="${op.i}"]`), myRun);
        const n = view.moves;
        const el = document.querySelector(`#boardwrap [data-i="${op.i}"]`);
        if (el) el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await until(() => view && view.moves > n, myRun);
        break;
      }
      case 'tapSel': {
        await until(() => {
          if (!view || busy || (!op.allowResult && !view.human)) return false;
          const el = document.querySelector(op.sel);
          return !!el && !el.disabled && el.getAttribute('aria-disabled') !== 'true';
        }, myRun);
        const n = view.moves;
        const el = document.querySelector(op.sel);
        if (el) {
          const [ex, ey] = midOf(el);
          el.dispatchEvent(new MouseEvent(op.event || 'click', { bubbles: true, cancelable: true, clientX: ex, clientY: ey }));
        }
        if (op.repeatIfNoMove) {
          await sleep(60, myRun);
          if (view && view.moves === n) {
            const el2 = document.querySelector(op.sel);
            if (el2 && !el2.disabled && el2.getAttribute('aria-disabled') !== 'true') el2.dispatchEvent(new MouseEvent(op.event || 'click', { bubbles: true, cancelable: true }));
          }
        }
        if (op.waitMove !== false) await until(() => view && view.moves !== n, myRun);
        else await sleep(40, myRun);
        break;
      }
      case 'movePair': {
        await until(() => {
          if (!view || !view.human || busy) return false;
          const e1 = document.querySelector(op.fromSel);
          return !!e1 && !e1.disabled && e1.getAttribute('aria-disabled') !== 'true';
        }, myRun);
        const n = view.moves;
        const e1 = document.querySelector(op.fromSel);
        if (e1) e1.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await sleep(60, myRun);
        await until(() => { const e2 = document.querySelector(op.toSel); return !!e2 && !e2.disabled && e2.getAttribute('aria-disabled') !== 'true'; }, myRun);
        const e2 = document.querySelector(op.toSel);
        if (e2) e2.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        if (op.waitMove !== false) await until(() => view && view.moves !== n, myRun);
        break;
      }
      case 'playCard':
      case 'tapCard': {
        await until(() => view && !busy && !!findCardEl(op.id, op.prefix), myRun);
        const n = view.moves;
        const el = findCardEl(op.id, op.prefix);
        if (el) el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await until(() => view && view.moves > n, myRun);
        break;
      }
      case 'tapBtn': {
        await until(() => {
          const el = findBtnEl(op.text);
          return view && !busy && !!el && !el.disabled && el.getAttribute('aria-disabled') !== 'true';
        }, myRun);
        const n = view.moves;
        const el = findBtnEl(op.text);
        if (el) el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        if (op.waitMove !== false) await until(() => view && view.moves !== n, myRun);
        else await sleep(40, myRun);
        break;
      }
      case 'cpu': {
        const n = view.moves;
        one = true; hold = false;
        await until(() => view && view.moves > n, myRun);
        break;
      }
      case 'runUntil': {
        const oldLen = S.set.cpuLen;
        S.set.cpuLen = '短い';
        hold = false;
        try {
          await until(() => {
            if (!view) return false;
            if (op.cond === 'moves') return view.moves >= op.val;
            if (op.cond === 'phase') return view.board && view.board.phase === op.val;
            if (op.cond === 'roundNo') return view.board && view.board.roundNo >= op.val;
            return true;
          }, myRun, 25000);
        } finally {
          hold = true;
          S.set.cpuLen = oldLen;
        }
        break;
      }
      case 'showResult': {
        window.__demoHoldResult = false;
        if (typeof window.__demoResultPending === 'function') {
          const fn = window.__demoResultPending;
          window.__demoResultPending = null;
          fn();
        }
        await until(() => { const p = document.querySelector('#result'); return !!p && !p.hidden; }, myRun, 6000).catch(() => {});
        break;
      }
      case 'end': {
        st.pendingCap = null;
        dropAll();
        break;
      }
    }
  };

  const runOp = async (op, myRun) => {
    switch (op.a) {
      case 'sleep': await sleep(op.ms, myRun); break;
      case 'cap': await setCap(op.html, myRun); break;
      case 'ring': addRing(op.id, op.target, op.opts || {}); break;
      case 'clear': clearIds(op.id); break;
      case 'clearPrefix': clearPrefix(op.prefix); break;
      case 'clearAll': clearAll(); break;
      case 'moveCell': {
        await until(() => view && view.human && !busy && !document.querySelector('#cutlayer .cutin') && performance.now() > animUntil, myRun);
        const n = view.moves;
        await tapTarget(() => document.querySelector(`#boardwrap [data-i="${op.i}"]`), op.ms || 720, myRun);
        await until(() => view && view.moves > n, myRun);
        curEl.classList.remove('on');
        await calm(myRun, 260);
        break;
      }
      case 'tapSel': {
        await until(() => {
          if (!view || busy || (!op.allowResult && (!view.human || !!document.querySelector('#cutlayer .cutin') || performance.now() <= animUntil))) return false;
          const el = document.querySelector(op.sel);
          return !!el && !el.disabled && el.getAttribute('aria-disabled') !== 'true';
        }, myRun);
        const n = view.moves;
        const el0 = document.querySelector(op.sel);
        if (el0 && el0.scrollIntoView) el0.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        await tapTarget(() => document.querySelector(op.sel), op.ms || 560, myRun, op.event || 'click');
        if (op.repeatIfNoMove) {
          await sleep(220, myRun);
          if (view && view.moves === n) await pressEl(() => document.querySelector(op.sel), myRun, op.event || 'click');
        }
        if (op.waitMove !== false) await until(() => view && view.moves !== n, myRun);
        curEl.classList.remove('on');
        if (!op.noCalm) await calm(myRun, op.calmMs ?? 280);
        break;
      }
      case 'movePair': {
        await until(() => {
          if (!view || !view.human || busy || !!document.querySelector('#cutlayer .cutin') || performance.now() <= animUntil) return false;
          const e1 = document.querySelector(op.fromSel);
          return !!e1 && !e1.disabled && e1.getAttribute('aria-disabled') !== 'true';
        }, myRun);
        const n = view.moves;
        await tapTarget(() => document.querySelector(op.fromSel), op.ms || 520, myRun);
        await sleep(240, myRun);
        await until(() => { const e2 = document.querySelector(op.toSel); return !!e2 && !e2.disabled && e2.getAttribute('aria-disabled') !== 'true'; }, myRun);
        await tapTarget(() => document.querySelector(op.toSel), Math.round((op.ms || 520) * 0.85), myRun);
        if (op.waitMove !== false) await until(() => view && view.moves !== n, myRun);
        curEl.classList.remove('on');
        await calm(myRun, op.calmMs ?? 280);
        break;
      }
      case 'playCard': {
        const n = view.moves;
        await tapTarget(() => findCardEl(op.id, op.prefix), op.ms || 540, myRun);
        await until(() => view && view.moves > n, myRun);
        curEl.classList.remove('on');
        await calm(myRun, 300);
        break;
      }
      case 'tapCard': {
        const n = view.moves;
        await tapTarget(() => findCardEl(op.id, op.prefix), op.ms || 460, myRun);
        await until(() => view && view.moves > n, myRun);
        break;
      }
      case 'tapBtn': {
        await until(() => {
          if (!view || busy || (!op.allowResult && (!!document.querySelector('#cutlayer .cutin') || performance.now() <= animUntil))) return false;
          const el = findBtnEl(op.text);
          return !!el && !el.disabled && el.getAttribute('aria-disabled') !== 'true';
        }, myRun);
        const n = view.moves;
        await tapTarget(() => findBtnEl(op.text), op.ms || 520, myRun);
        if (op.waitMove !== false) await until(() => view && view.moves !== n, myRun);
        curEl.classList.remove('on');
        if (!op.noCalm) await calm(myRun, op.calmMs ?? 240);
        break;
      }
      case 'calm': {
        await calm(myRun, op.ms ?? 260);
        break;
      }
      case 'cpu': {
        const n = view.moves;
        one = true; hold = false;
        await until(() => view && view.moves > n, myRun);
        await calm(myRun, 300);
        break;
      }
      case 'runUntil': {
        const oldLen = S.set.cpuLen;
        if (op.fastCpu) S.set.cpuLen = '短い';
        hold = false;
        try {
          await until(() => {
            if (!view) return false;
            if (op.cond === 'moves') return view.moves >= op.val;
            if (op.cond === 'phase') return view.board && view.board.phase === op.val;
            if (op.cond === 'roundNo') return view.board && view.board.roundNo >= op.val;
            return true;
          }, myRun, 25000);
        } finally {
          hold = true;
          if (op.fastCpu) S.set.cpuLen = oldLen;
        }
        await calm(myRun, 300);
        break;
      }
      case 'showResult': {
        window.__demoHoldResult = false;
        if (typeof window.__demoResultPending === 'function') {
          const fn = window.__demoResultPending;
          window.__demoResultPending = null;
          fn();
        }
        await until(() => { const p = document.querySelector('#result'); return !!p && !p.hidden; }, myRun, 9000).catch(() => {});
        break;
      }
      case 'end': {
        await setCap(null, myRun);
        clearAll();
        curEl.classList.remove('on');
        await sleep(380, myRun);
        break;
      }
    }
  };

  async function playStep(gameId, stepIndex, startPaused, seekFrac = 0) {
    const myRun = ++runId;
    stopProgress();
    setPaused(false);
    resetOverlay();

    const gdata = window.RULE_DEMO_DATA && window.RULE_DEMO_DATA[gameId];
    const step = gdata && gdata.steps && gdata.steps[stepIndex];
    if (!step) { post({ type: 'demo-error', msg: 'missing-step' }); return; }

    const frac = Math.max(0, Math.min(1, Number(seekFrac) || 0));
    const { entries, totalMs } = buildTimeline(step.ops);
    const targetMs = frac > 0 ? frac * totalMs : 0;

    try {
      hold = true;
      one = false;
      cpuQ = (step.cpuQ || []).slice();
      window.__demoHoldResult = !!step.holdResult;
      window.__demoResultPending = null;

      if (typeof leavePlay === 'function' && S.screen === 'play') leavePlay();
      await resume({ id: gameId, rec: step.rec, cfg: cfg(gameId), mode: 'cpu' });

      await until(() => {
        if (S.screen !== 'play' || !view) return false;
        if (gdata.t3 && !(window.T3D && T3D.on(gdata.t3))) return false;
        return !gdata.readySel || !!document.querySelector(gdata.readySel);
      }, myRun, 30000);

      let startIdx = 0;
      let remSleep = 0;
      let offsetMs = 0;

      if (targetMs > 0) {
        const origReduce = S.set.reduce;
        const origCutin = S.set.cutin;
        const origCpuLen = S.set.cpuLen;
        S.set.reduce = true;
        S.set.cutin = false;
        S.set.cpuLen = '短い';
        const st = { pendingCap: null };
        try {
          await calm(myRun, 60);
          if (myRun !== runId) return;
          setupCapBox();

          while (startIdx < entries.length && entries[startIdx].t1 <= targetMs) {
            if (myRun !== runId) return;
            await fastOp(entries[startIdx].op, myRun, st);
            startIdx++;
          }
          if (startIdx < entries.length && entries[startIdx].t0 < targetMs && entries[startIdx].t1 > targetMs) {
            const cur = entries[startIdx];
            if (cur.op.a === 'sleep') {
              remSleep = Math.max(0, cur.t1 - targetMs);
              startIdx++;
            } else {
              await fastOp(cur.op, myRun, st);
              startIdx++;
            }
          }
          await calm(myRun, 80);
        } finally {
          S.set.reduce = origReduce;
          S.set.cutin = origCutin;
          S.set.cpuLen = origCpuLen;
        }
        if (myRun !== runId) return;

        if (st.pendingCap) {
          currentCapHtml = st.pendingCap;
          post({ type: 'demo-cap', html: currentCapHtml });
          if (capMode !== 'external') renderInFrameCap(currentCapHtml);
        }
        offsetMs = targetMs;

        if (frac >= 0.995 && startIdx >= entries.length) {
          post({ type: 'demo-ready', stepIndex });
          post({ type: 'demo-progress', p: 1 });
          post({ type: 'demo-ended', stepIndex });
          return;
        }
      } else {
        // 初回表示の盤面が落ち着くまで待つ
        await calm(myRun, 240);
        if (myRun !== runId) return;
        setupCapBox();
      }

      post({ type: 'demo-ready', stepIndex });
      startProgress(myRun, totalMs, offsetMs);

      if (startPaused) {
        setPaused(true);
        post({ type: 'demo-paused', paused: true });
      }

      if (remSleep > 0) {
        await sleep(remSleep, myRun);
      }

      for (let i = startIdx; i < entries.length; i++) {
        if (myRun !== runId) return;
        await runOp(entries[i].op, myRun);
      }
      if (myRun !== runId) return;
      stopProgress();
      post({ type: 'demo-progress', p: 1 });
      post({ type: 'demo-ended', stepIndex });
    } catch (e) {
      if (e === ABORT || myRun !== runId) return;
      stopProgress();
      console.warn('[rule-demo]', e);
      post({ type: 'demo-error', msg: String(e && e.message || e) });
    }
  }

  function destroyDemo() {
    runId++;
    stopProgress();
    setPaused(false);
    resetOverlay();
    if (watchRaf) { cancelAnimationFrame(watchRaf); watchRaf = 0; }
    try { if (typeof leavePlay === 'function') leavePlay(); } catch (e) {}
    try { window.T3D?.core?.destroy?.(); } catch (e) {}
    try { if (typeof worker !== 'undefined' && worker) worker.terminate(); } catch (e) {}
  }

  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || e.origin !== location.origin) return;
    const m = e.data;
    if (!m || typeof m !== 'object') return;
    switch (m.type) {
      case 'demo-play':
        if (m.capMode) capMode = m.capMode;
        playStep(m.gameId, m.stepIndex, !!m.startPaused, 0);
        break;
      case 'demo-seek':
        if (m.capMode) capMode = m.capMode;
        playStep(m.gameId, m.stepIndex, !!m.keepPaused, m.p);
        break;
      case 'demo-pause':
        setPaused(true);
        break;
      case 'demo-resume':
        setPaused(false);
        break;
      case 'demo-capmode':
        if (m.capMode && m.capMode !== capMode) {
          capMode = m.capMode;
          if (capMode === 'external') { if (capEl) { capEl.remove(); capEl = null; } }
          else if (currentCapHtml) renderInFrameCap(currentCapHtml);
        }
        break;
      case 'demo-px':
        if (m.px > 0 && Math.abs((window.__t3px || 1) - m.px) > 0.08) {
          window.__t3px = m.px;
          try { window.T3D?.core?.relayout?.(); } catch (er) {}
        }
        break;
      case 'demo-destroy':
        destroyDemo();
        break;
    }
  });

  // キャプション用書体を先読みしてから親へ準備完了を通知
  Promise.all([
    document.fonts.load('700 28px "Zen Maru Gothic"', 'あ黒白点札'),
    document.fonts.load('900 28px "Zen Maru Gothic"', 'あ黒白点札'),
  ]).catch(() => {}).then(() => {
    post({ type: 'demo-booted' });
  });
})();
