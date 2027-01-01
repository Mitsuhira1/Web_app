// Web 版(アプリとしてインストール)だけで使う。exe・動く見本には入らない(tools/sync_pc.py が足す)
// オフライン用の保存(約 25MB)は、画面が出て落ち着いてから始める(前は開いた瞬間に始め、最初の表示と通信を取り合っていた)
if (!window.__DEMO__ && 'serviceWorker' in navigator) {
  const reg = () => setTimeout(() => navigator.serviceWorker.register('./sw.js', { scope: './' }).then((r) => r.update()).catch(() => {}), 4000);
  if (document.readyState === 'complete') reg(); else addEventListener('load', reg, { once: true });
}
// 対局中・部屋にいる時に閉じようとしたら、ブラウザの確認を出す(自分で作った窓は出せない)
if (!window.__DEMO__) addEventListener('beforeunload', (e) => {
  // 保存しないゲーム(マインスイーパー・スライドパズル・落ち物・坊主めくりなど)も、遊んでいる途中なら確かめる(QA NAV-01)
  try { if ((S.screen === 'play' && view && !view.outcome) || (ost && ost.role !== 'none') || (typeof unsavedPlay === 'function' && unsavedPlay())) { e.preventDefault(); e.returnValue = ''; } } catch (er) {}
});
// ウィンドウの大きさ: アプリとして開いた時は、その大きさにする(ブラウザのタブでは変えられない)
async function setWinSize(v) {
  const [w, h] = String(v).split('×').map(Number); if (!w) return;
  const app = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches;
  if (!app) { toast({ w: 'お知らせ', t: 'ブラウザのタブで開いている時は、ウィンドウの大きさは変えられません(アプリとしてインストールすると変わります)' }); return; }
  try {
    const fw = w + (outerWidth - innerWidth), fh = h + (outerHeight - innerHeight);
    resizeTo(fw, fh); moveTo(Math.max(0, (screen.availWidth - fw) / 2), Math.max(0, (screen.availHeight - fh) / 2));
  } catch (e) { toast({ w: 'お知らせ', t: '大きさを変えられませんでした' }); }
}
