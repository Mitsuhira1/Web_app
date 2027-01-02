/* アプリを本当に動かして、ブラウザの代わりの部分を確かめる: node test/app.test.js [--packaged=実行ファイル] [--shot=フォルダ]
 * playwright が要る(npm install --no-save playwright)。通信対戦の部屋は作らない。 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { _electron } = require('playwright');
const arg = (n) => (process.argv.find((a) => a.startsWith('--' + n + '=')) || '').slice(n.length + 3);
const pk = arg('packaged'), shot = arg('shot');
const EXE = pk || require('electron');
const ARGS = [...(process.getuid && process.getuid() === 0 ? ['--no-sandbox'] : []), ...(pk ? [] : [path.resolve(__dirname, '..')])];
const UD = fs.mkdtempSync(path.join(os.tmpdir(), 'asobibako-'));
const ENV = { ...process.env, ASOBIBAKO_USER_DATA: UD };
let ng = 0; const errs = [];
const ok = (c, m) => { console.log((c ? 'ok ' : 'NG ') + m); if (!c) ng++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(f, ms = 15000) { const t = Date.now(); while (Date.now() - t < ms) { try { if (await f()) return true; } catch (e) {} await wait(100); } return false; }
const launch = async () => {
  const a = await _electron.launch({ executablePath: EXE, args: ARGS, env: ENV }), p = await a.firstWindow();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('response', (r) => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
  await until(() => p.evaluate(() => typeof LD !== 'undefined' && !LD.on), 30000);
  return [a, p];
};
const W = (app, f, v) => app.evaluate(({ BrowserWindow, nativeTheme }, [s, x]) => new Function('win', 'nativeTheme', 'x', 'return ' + s)(BrowserWindow.getAllWindows()[0], nativeTheme, x), [f, v]);
const pic = async (p, n) => { if (shot) await p.screenshot({ path: path.join(shot, n + '.png') }); };

(async () => {
  let [app, p] = await launch();
  ok(await p.evaluate(() => S.screen === 'first' || S.screen === 'menu'), '開く');
  ok(await p.evaluate(() => isSecureContext && location.origin === 'app://asobibako' && typeof require === 'undefined' && !('serviceWorker' in navigator) && !/Electron|[^\x20-\x7e]/.test(navigator.userAgent)), '画面の側はブラウザと同じ立場');
  ok(!(await W(app, 'win.isMenuBarVisible()')), 'メニューの帯は出ない');
  await p.evaluate(() => { store.set('firstDone', true); go('menu'); }); await wait(600); await pic(p, '1');
  const size = await W(app, 'win.getContentSize()'); ok(size[0] >= 1300 || size[0] === 0, '初めの大きさ ' + size);

  // 設定: テーマ・大きさ・保存の場所
  await p.evaluate(() => { S.scat = 'view'; go('settings'); }); await wait(300);
  await p.getByRole('button', { name: 'ダーク', exact: true }).click();
  ok(await until(() => W(app, 'nativeTheme.themeSource === "dark"')), '「ダーク」で窓の帯も暗くなる');
  await pic(p, '2');
  await p.evaluate(() => { S.set.res = '1280×720'; return setWinSize('1280×720'); });
  ok(await until(async () => (await W(app, 'win.getContentSize()')).join() === '1280,720'), 'ウィンドウの大きさが変わる');
  await p.evaluate(() => { S.scat = 'data'; render(); });
  ok(await until(() => p.evaluate((d) => document.body.textContent.includes(d), UD)), '保存の場所が出る');
  await p.evaluate(() => go('menu')); await p.keyboard.press('F11');
  ok(await until(() => W(app, 'win.isFullScreen()')), 'F11 で全画面');
  await p.keyboard.press('F11'); ok(await until(async () => !(await W(app, 'win.isFullScreen()'))), 'もう一度 F11 で戻る');

  // 遊ぶ・戻る
  await p.evaluate(() => openLocalSetup('chess')); await wait(300); await p.locator('[data-start]').click();
  ok(await until(() => p.evaluate(() => S.screen === 'play' && !LD.on && !!view)), 'チェスが始まる'); await wait(2500); await pic(p, '3');
  ok(await p.evaluate(async () => { const c = new AudioContext(); await new Promise((r) => setTimeout(r, 300)); const b = await c.decodeAudioData(await (await fetch('audio/go_stone_1.mp3')).arrayBuffer()); return b.duration > 0; }), '音のファイルが読める');

  // × の確認
  await W(app, 'void win.close()');
  ok(await until(() => p.evaluate(() => !!document.querySelector('#qaYes'))), '× で「アプリを終了しますか」が出る'); await pic(p, '4');
  await wait(1800); ok(await p.evaluate(() => !!document.querySelector('#qaYes')), '答えるまで閉じない');
  await p.locator('[data-sheetback]').last().click(); ok(await until(() => p.evaluate(() => !document.querySelector('#qaYes'))), 'キャンセルで続けられる');
  await W(app, 'void win.close()'); await until(() => p.evaluate(() => !!document.querySelector('#qaYes')));
  const closed = new Promise((r) => app.on('close', () => r(true)));
  await p.locator('#qaYes').click().catch(() => {});
  ok(await Promise.race([closed, wait(8000)]), '「終了する」で閉じる');

  // 開き直し
  [app, p] = await launch();
  ok(await p.evaluate(() => document.documentElement.dataset.theme === 'dark' && store.get('firstDone')), '設定が残っている');
  ok((await W(app, 'win.getContentSize()')).join() === '1280,720', '窓の大きさも残っている');
  ok(!errs.length, 'ページのエラーなし ' + [...new Set(errs)].join(' / '));
  await W(app, 'void win.destroy()').catch(() => {});
  fs.rmSync(UD, { recursive: true, force: true });
  console.log(ng ? 'NG ' + ng + ' 件' : '全部 ok'); process.exit(ng ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
