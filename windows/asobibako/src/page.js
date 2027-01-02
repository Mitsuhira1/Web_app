/* 画面の側に足す js(src/serve.js が index.html に入れる)。Web 版のファイルは変えない。
 * Web 版には、exe の時の動き(終了・× の確認・窓の大きさ・全画面・保存の場所)が window.__TAURI__ を呼ぶ形で
 * 初めから入っているので、同じ名前・同じ形の物をここで用意して、Electron の本体につなぐ。 */
(() => {
  'use strict';
  // 中身は exe に入っているので、ブラウザ用の保存(Service Worker)は使わない
  try { delete Navigator.prototype.serviceWorker; } catch (e) {}
  const A = window.asobiShell; if (!A) return;   // ルール説明の中の盤

  class LogicalSize { constructor(width, height) { this.width = width; this.height = height; } }
  const win = {
    setFullscreen: (on) => A.call('fullscreen', !!on),
    setSize: (s) => A.call('size', [s.width, s.height]),
    center: () => A.call('center')
  };
  window.__TAURI__ = {
    core: { invoke: (name) => A.call(name) },
    window: { getCurrentWindow: () => win, LogicalSize: LogicalSize },
    event: { listen: async (name, fn) => { if (name === 'asobi-close') { A.onClose(fn); A.call('ready'); } } }
  };

  // 設定の「テーマ」に、窓の題の帯の明るさもそろえる
  const theme = () => { try { return JSON.parse(localStorage.getItem('asobi30pc') || '{}').theme || 'auto'; } catch (e) { return 'auto'; } };
  let sent = null;
  const tell = () => { const t = theme(); if (t !== sent) { sent = t; A.call('theme', t); } };
  tell();
  new MutationObserver(tell).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
})();
