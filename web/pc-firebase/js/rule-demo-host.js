/* ルール説明のライブ描画ホスト(親ウィンドウ側)。
 * .rs-stage 内に 1280×720 のサンドボックス iframe(?demo=1) を 16:9 比率で縮小配置し、
 * ステップ切替・一時停止/再開・最初から・自動送り・スマホ向け外部字幕・安全な後片付けを担う。 */
'use strict';
(() => {
  let active = null;

  const IC_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5.2v13.6L18.6 12z" fill="currentColor"/></svg>';
  const IC_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4.4" height="14" rx="1.2" fill="currentColor"/><rect x="13.6" y="5" width="4.4" height="14" rx="1.2" fill="currentColor"/></svg>';
  const IC_REPLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5a7 7 0 1 1-6.2 3.8" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/><path d="M4.5 4.2v4.8h4.8" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const calcPx = (cssW) => {
    const rawDpr = window.devicePixelRatio || 1;
    const baseDpr = Math.min(rawDpr, 2);
    const targetK = Math.min(1.05, Math.max(0.7, ((cssW || 640) * rawDpr) / 1280));
    return +(targetK / baseDpr).toFixed(3);
  };

  function destroy() {
    if (!active) return;
    const a = active;
    active = null;
    clearTimeout(a.bootTimer);
    if (a.ro) { try { a.ro.disconnect(); } catch (e) {} }
    window.removeEventListener('message', a.onMsg);
    try {
      if (a.frame && a.frame.contentWindow) a.frame.contentWindow.postMessage({ type: 'demo-destroy' }, location.origin);
    } catch (e) {}
    if (a.frame) {
      try { a.frame.src = 'about:blank'; } catch (e) {}
      a.frame.remove();
    }
  }

  function mount(stageEl, opts) {
    destroy();
    const { gameId, steps, btns, reduce, onFallback } = opts;
    const initW = Math.max(280, stageEl.clientWidth || 640);
    const initPx = calcPx(initW);
    const theme = (typeof S !== 'undefined' && S.theme) ? S.theme : 'auto';
    const src = `index.html?demo=1&theme=${encodeURIComponent(theme)}&px=${initPx}`;

    stageEl.innerHTML = `<div class="rs-live is-loading" tabindex="0">
      <iframe class="rs-live-frame" src="${src}" title="ルール説明の再生" tabindex="-1" sandbox="allow-scripts allow-same-origin"></iframe>
      <div class="rs-live-veil"><span class="rs-live-spin"></span><span>盤面を準備しています…</span></div>
      <div class="rs-live-bigplay" aria-hidden="true">${IC_PLAY}</div>
      <div class="rs-live-bar">
        <button type="button" class="rs-ctl" data-dplay aria-label="一時停止">${IC_PAUSE}</button>
        <button type="button" class="rs-ctl" data-dreplay aria-label="最初から">${IC_REPLAY}</button>
        <div class="rs-prog" role="slider" tabindex="0" aria-label="再生位置" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
          <div class="rs-prog-track"><i class="rs-prog-fill"></i><i class="rs-prog-thumb"></i></div>
        </div>
      </div>
    </div><div class="rs-live-cap" aria-live="polite"></div>`;

    const wrap = stageEl.querySelector('.rs-live');
    const frame = stageEl.querySelector('.rs-live-frame');
    const playBtn = stageEl.querySelector('[data-dplay]');
    const replayBtn = stageEl.querySelector('[data-dreplay]');
    const progBar = stageEl.querySelector('.rs-prog');
    const progFill = stageEl.querySelector('.rs-prog-fill');
    const progThumb = stageEl.querySelector('.rs-prog-thumb');
    const extCap = stageEl.querySelector('.rs-live-cap');

    const st = {
      frame,
      ro: null,
      booted: false,
      bootTimer: 0,
      step: 0,
      paused: false,
      ended: false,
      progress: 0,
      scrubbing: false,
      capMode: initW < 520 ? 'external' : 'side',
      pending: null,
      onMsg: null,
    };
    active = st;

    const post = (msg) => {
      if (active !== st || !frame.contentWindow) return;
      try { frame.contentWindow.postMessage(msg, location.origin); } catch (e) {}
    };

    const setBar = (p) => {
      const clamped = Math.min(1, Math.max(0, Number(p) || 0));
      st.progress = clamped;
      const pct = `${Math.round(clamped * 1000) / 10}%`;
      progFill.style.width = pct;
      progThumb.style.left = pct;
      progBar.setAttribute('aria-valuenow', String(Math.round(clamped * 100)));
    };

    const syncButtons = () => {
      playBtn.innerHTML = (st.paused || st.ended) ? IC_PLAY : IC_PAUSE;
      playBtn.setAttribute('aria-label', (st.paused || st.ended) ? '再生' : '一時停止');
      wrap.classList.toggle('is-paused', st.paused || st.ended);
    };

    const syncScale = () => {
      if (active !== st) return;
      const w = wrap.clientWidth;
      if (!w) return;
      frame.style.transform = `scale(${(w / 1280).toFixed(5)})`;
      const nextCap = w < 520 ? 'external' : 'side';
      stageEl.classList.toggle('rs-extcap', nextCap === 'external');
      if (nextCap !== st.capMode) {
        st.capMode = nextCap;
        if (st.booted) post({ type: 'demo-capmode', capMode: nextCap });
      }
      if (st.booted) post({ type: 'demo-px', px: calcPx(w) });
    };

    syncScale();
    if (typeof ResizeObserver !== 'undefined') {
      st.ro = new ResizeObserver(syncScale);
      st.ro.observe(wrap);
    }

    const playStep = (i, auto = true, seekP = 0) => {
      if (active !== st) return;
      st.step = i;
      st.ended = false;
      st.seeking = false;
      st.paused = !auto || (seekP === 0 && !!reduce);
      btns.forEach((x, k) => x.setAttribute('aria-pressed', String(k === i)));
      setBar(seekP);
      wrap.classList.remove('is-seeking');
      if (seekP === 0) {
        extCap.innerHTML = '';
        extCap.classList.remove('on');
        wrap.classList.add('is-loading');
      }
      syncButtons();
      const cmd = { type: 'demo-play', gameId, stepIndex: i, startPaused: st.paused, capMode: st.capMode, seekP };
      if (st.booted) post(cmd);
      else st.pending = cmd;
    };

    const seekTo = (p) => {
      if (active !== st || !st.booted) return;
      const clamped = Math.min(0.98, Math.max(0, Number(p) || 0));
      const keepPaused = st.paused && !st.ended;
      st.ended = false;
      st.seeking = true;
      st.paused = keepPaused;
      wrap.classList.add('is-seeking');
      setBar(clamped);
      syncButtons();
      post({ type: 'demo-seek', gameId, stepIndex: st.step, p: clamped, keepPaused, capMode: st.capMode });
    };

    const fracFromClientX = (clientX) => {
      const r = progBar.getBoundingClientRect();
      if (!r.width) return 0;
      return Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    };

    progBar.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (!st.booted) return;
      st.scrubbing = true;
      progBar.classList.add('is-scrub');
      try { progBar.setPointerCapture(e.pointerId); } catch (er) {}
      setBar(fracFromClientX(e.clientX));
    });
    progBar.addEventListener('pointermove', (e) => {
      if (!st.scrubbing) return;
      e.stopPropagation();
      setBar(fracFromClientX(e.clientX));
    });
    const endScrub = (e) => {
      if (!st.scrubbing) return;
      e.stopPropagation();
      st.scrubbing = false;
      progBar.classList.remove('is-scrub');
      try { progBar.releasePointerCapture(e.pointerId); } catch (er) {}
      seekTo(fracFromClientX(e.clientX));
    };
    progBar.addEventListener('pointerup', endScrub);
    progBar.addEventListener('pointercancel', endScrub);
    progBar.addEventListener('click', (e) => e.stopPropagation());
    progBar.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        const delta = e.key === 'ArrowRight' ? 0.1 : -0.1;
        seekTo(st.progress + delta);
      } else if (e.key === 'Home') {
        e.preventDefault(); e.stopPropagation(); seekTo(0);
      } else if (e.key === 'End') {
        e.preventDefault(); e.stopPropagation(); seekTo(0.95);
      }
    });

    const togglePause = () => {
      if (active !== st || !st.booted) return;
      if (st.ended) { playStep(st.step, true); return; }
      st.paused = !st.paused;
      syncButtons();
      post({ type: st.paused ? 'demo-pause' : 'demo-resume' });
    };

    playBtn.onclick = (e) => { e.stopPropagation(); togglePause(); };
    replayBtn.onclick = (e) => { e.stopPropagation(); playStep(st.step, true); };
    wrap.onclick = (e) => { if (e.target.closest('.rs-live-bar')) return; togglePause(); };
    wrap.onkeydown = (e) => {
      if (e.target === progBar) return;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); togglePause(); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        seekTo(st.progress + (e.key === 'ArrowRight' ? 0.1 : -0.1));
      }
    };
    btns.forEach((x, i) => { x.onclick = () => playStep(i, true); });

    const fallback = () => {
      if (active !== st) return;
      destroy();
      if (typeof onFallback === 'function') onFallback();
    };

    st.bootTimer = setTimeout(fallback, 22000);

    st.onMsg = (e) => {
      if (active !== st || e.source !== frame.contentWindow || e.origin !== location.origin) return;
      const m = e.data;
      if (!m || typeof m !== 'object') return;
      if (m.type === 'demo-booted') {
        clearTimeout(st.bootTimer);
        st.booted = true;
        syncScale();
        if (st.pending) { const c = st.pending; st.pending = null; c.capMode = st.capMode; post(c); }
      } else if (m.type === 'demo-ready') {
        if (m.stepIndex === st.step) { st.seeking = false; wrap.classList.remove('is-loading', 'is-seeking'); }
      } else if (m.type === 'demo-paused') {
        st.paused = !!m.paused;
        syncButtons();
      } else if (m.type === 'demo-progress') {
        if (!st.scrubbing && !st.seeking) setBar(m.p);
      } else if (m.type === 'demo-cap') {
        if (m.html) { extCap.innerHTML = m.html; extCap.classList.add('on'); }
        else { extCap.classList.remove('on'); }
      } else if (m.type === 'demo-ended') {
        if (m.stepIndex !== st.step) return;
        const next = st.step + 1;
        if (next < steps.length) {
          playStep(next, true);
        } else {
          st.ended = true;
          st.paused = false;
          setBar(1);
          syncButtons();
        }
      } else if (m.type === 'demo-error') {
        fallback();
      }
    };
    window.addEventListener('message', st.onMsg);

    playStep(0, !reduce);
  }

  window.RULE_DEMO_HOST = { mount, destroy };
})();
