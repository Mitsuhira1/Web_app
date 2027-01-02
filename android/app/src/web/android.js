/* Android アプリの時だけ足す js(app/build.gradle.kts の copyWeb が index.html に入れる)。Web 版のファイルは変えない。
 * アプリ側は MainActivity.kt の Bridge(window.AsobiApp)。 */
(() => {
  'use strict';
  const A = window.AsobiApp; if (!A) return;
  const root = document.documentElement;

  // 中身はアプリに入っているので、ブラウザ用の保存(Service Worker)は使わない
  try { delete Navigator.prototype.serviceWorker; } catch (e) {}

  // ---- テーマ。「端末に合わせる」の時は、端末の今のライト/ダークを入れる
  const saved = () => { try { return JSON.parse(localStorage.getItem('asobi30pc') || '{}').theme || 'auto'; } catch (e) { return 'auto'; } };
  const top = window.parent === window;
  let sent = null;
  const theme = () => {
    if (!top) { // ルール説明の中の盤は、外の画面に合わせる
      if (!root.dataset.theme) root.dataset.theme = window.parent.document.documentElement.dataset.theme || 'light';
      return;
    }
    const t = saved();
    if (t !== sent) { sent = t; A.setTheme(t); }   // 次に開く時の起動画面にも使う
    const now = t === 'auto' ? (A.systemDark() ? 'dark' : 'light') : t;
    if (root.dataset.theme !== now) root.dataset.theme = now;
  };
  theme();
  new MutationObserver(theme).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  if (!top) return;

  const css = document.createElement('style');
  css.textContent = 'html[data-theme="dark"] #ld{filter:brightness(.66)}html.ld[data-theme="dark"]{background:#a2833c}' +
    // スマホのアプリには無い物
    '.row:has(.ddbtn[aria-label="ウィンドウの大きさ"]),.row:has([data-openfolder]){display:none!important}';
  document.head.append(css);

  // ---- 全画面(設定の「画面」)。時刻・戻るの帯を隠す
  let full = false;
  const setFull = (on) => { full = on; A.setFullscreen(on); document.dispatchEvent(new Event('fullscreenchange')); return Promise.resolve(); };
  Element.prototype.requestFullscreen = () => setFull(true);
  document.exitFullscreen = () => setFull(false);
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => (full ? root : null) });

  window.close = () => A.quit();

  // ---- 画面が変わったことを知らせる。アプリは、画面のいちばん上・いちばん下の色を見て、時刻・戻るの帯を同じ色にする
  let t1 = 0, t2 = 0;
  const soon = (a, b) => { clearTimeout(t1); clearTimeout(t2); t1 = setTimeout(() => A.screenChanged(), a); t2 = setTimeout(() => A.screenChanged(), b); };
  addEventListener('DOMContentLoaded', () => {
    const app = document.getElementById('app'), ld = document.getElementById('ld');
    if (app) new MutationObserver(() => soon(60, 500)).observe(app, { childList: true });
    if (ld) new MutationObserver(() => soon(200, 420)).observe(ld, { attributes: true, attributeFilter: ['class'] }); // 読み込み画面がふわっと変わり終わってから
    new MutationObserver(() => soon(60, 500)).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    addEventListener('resize', () => soon(100, 500)); soon(200, 500);
  });

  // 端末のライト/ダークが変わった時に、アプリが呼ぶ
  window.__asobiSystemTheme = theme;
})();
