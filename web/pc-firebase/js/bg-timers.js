/* 別のタブを開いている間(このタブが裏にある間)も、ゲームの進行と動きを止めずに、ふだんと同じ速さで進める。
 * ブラウザは裏のタブの setTimeout を 1 秒〜1 分に 1 回まで間引き、requestAnimationFrame は呼ばない。
 * そのため、戻った時に溜まった CPU の手・動きが一気に(高速に)進んでいた(ユーザーの指摘 2026-12-03)。
 * 裏にある間だけ、タイマーを Worker(間引かれない)で数え、requestAnimationFrame は 1/60 秒ごとのタイマーで代わりに呼ぶ。
 * 表にある時はブラウザのものをそのまま使う。modal-pause.js より先に読む(あちらが rAF と時計をさらに包む)。 */
'use strict';
(() => {
  let worker = null;
  try {
    const src = 'const m=new Map();onmessage=(e)=>{const d=e.data;if(d.c==="s"){m.set(d.id,setTimeout(()=>{m.delete(d.id);postMessage(d.id);},d.ms));}else{clearTimeout(m.get(d.id));m.delete(d.id);}};';
    worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  } catch (e) { return; }

  const nST = window.setTimeout.bind(window), nCT = window.clearTimeout.bind(window), nCI = window.clearInterval.bind(window);
  const nRAF = window.requestAnimationFrame.bind(window), nCAF = window.cancelAnimationFrame.bind(window);
  const realNow = performance.now.bind(performance);
  // 自分の番号(ブラウザの番号と重ならない大きな数から)→ { fn, args, due, native, inWorker, every }
  const timers = new Map();
  let seq = 1e9;

  const fire = (id) => {
    const t = timers.get(id); if (!t) return;
    t.native = null; t.inWorker = false;
    if (t.every != null) { t.due = realNow() + t.every; arm(id, t); }
    else timers.delete(id);
    try { if (typeof t.fn === 'function') t.fn(...t.args); } catch (e) { nST(() => { throw e; }, 0); }
  };
  worker.onmessage = (e) => fire(e.data);
  const arm = (id, t) => {
    const ms = Math.max(0, t.due - realNow());
    if (document.hidden) { t.inWorker = true; worker.postMessage({ c: 's', id, ms }); }
    else t.native = nST(() => fire(id), ms);
  };
  const disarm = (id, t) => {
    if (t.native != null) { nCT(t.native); t.native = null; }
    if (t.inWorker) { worker.postMessage({ c: 'c', id }); t.inWorker = false; }
  };
  window.setTimeout = (fn, ms = 0, ...args) => { const id = ++seq, t = { fn, args, due: realNow() + (+ms || 0), native: null, inWorker: false, every: null }; timers.set(id, t); arm(id, t); return id; };
  window.setInterval = (fn, ms = 0, ...args) => { const id = ++seq, every = Math.max(4, +ms || 0), t = { fn, args, due: realNow() + every, native: null, inWorker: false, every }; timers.set(id, t); arm(id, t); return id; };
  window.clearTimeout = window.clearInterval = (id) => {
    const t = timers.get(id);
    if (t) { disarm(id, t); timers.delete(id); } else if (id != null) { nCT(id); nCI(id); }
  };

  // 裏にある間の requestAnimationFrame: 1/60 秒ごとのタイマーで呼ぶ(表に戻ればブラウザのもの)
  const frames = new Map(); let fseq = 2e9;
  window.requestAnimationFrame = (cb) => {
    if (!document.hidden) return nRAF(cb);
    const id = ++fseq;
    frames.set(id, window.setTimeout(() => { frames.delete(id); cb(realNow()); }, 16));
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    if (frames.has(id)) { window.clearTimeout(frames.get(id)); frames.delete(id); } else nCAF(id);
  };

  // 表/裏が変わった時、待っているタイマーを移し替える
  document.addEventListener('visibilitychange', () => {
    for (const [id, t] of timers) { disarm(id, t); arm(id, t); }
  });
})();
