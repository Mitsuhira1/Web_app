/* アプリを本当に動かして、ブラウザの代わりの部分と主な機能を確かめる: node test/app.test.js [--packaged=実行ファイル]
 * Firebase の部屋は作らない(マルチは「ローカル」で、2 つの窓の間だけ)。playwright が要る。 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process');
const { _electron } = require('playwright');
const APP = path.resolve(__dirname, '..');
const pk = (process.argv.find((a) => a.startsWith('--packaged=')) || '').slice(11);
const EXE = pk || require('electron');
const ARGS = [...(process.getuid && process.getuid() === 0 ? ['--no-sandbox'] : []), ...(pk ? [] : [APP])];
const UD = fs.mkdtempSync(path.join(os.tmpdir(), 'powersim-'));
const ENV = { ...process.env, POWERSIM_USER_DATA: UD };
let ng = 0;
const ok = (c, m) => { console.log((c ? 'ok ' : 'NG ') + m); if (!c) ng++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(f, ms = 10000) { const t = Date.now(); while (Date.now() - t < ms) { try { if (await f()) return true; } catch (e) {} await wait(100); } return false; }
const errs = [], outside = [];
function watch(p) {
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('response', (r) => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
  p.on('request', (r) => { if (/^(https?|wss?):/.test(r.url())) outside.push(r.url()); });
}
const launch = async () => { const a = await _electron.launch({ executablePath: EXE, args: ARGS, env: ENV }); a.on('window', watch); const p = await a.firstWindow(); watch(p); await p.waitForLoadState('load'); return [a, p]; };

(async () => {
  let [app, p] = await launch();
  const play = () => p.frames().find((f) => f !== p.mainFrame() && f.url().startsWith('app:'));
  const menuKey = (label) => app.evaluate(({ Menu, BrowserWindow }, l) => { const w = BrowserWindow.getAllWindows()[0]; Menu.getApplicationMenu().items[0].submenu.items.find((i) => i.label === l).click(undefined, w, w.webContents); }, label);

  ok(await until(async () => (await p.title()).includes('発電所')), 'メニューが開く');
  ok(await p.evaluate(() => isSecureContext && location.origin === 'app://power-sim' && typeof require === 'undefined' && !/Electron|[^\x20-\x7e]/.test(navigator.userAgent)), '画面の側はブラウザと同じ立場(Node は使えない・名前は普通の Chrome)');
  ok(await app.evaluate(({ BrowserWindow }) => !BrowserWindow.getAllWindows()[0].isMenuBarVisible()), 'メニューの帯は出ない');
  await p.getByText('スキップ', { exact: true }).click();

  await until(() => play() && play().evaluate(() => document.readyState === 'complete'));
  await p.click('#btnLaunchMain');
  ok(await until(() => p.evaluate(() => PPSPlayHost.isShown()) && play().isVisible('#menuBtn')), '「この条件で運転開始」で盤が開く');
  const simT = () => play().evaluate(() => PPSHooks.getSnapshot().state.t);
  const t0 = await simT(); ok(await until(async () => (await simT()) > t0), '模擬が進む');
  const sounds = ['sound', 'sound/alarm'].flatMap((d) => fs.readdirSync(path.join(APP, '../../web/power-sim', d)).filter((f) => /\.(flac|wav|mp3)$/.test(f)).map((f) => d + '/' + f));
  const snd = await play().evaluate(async (list) => {
    const c = new AudioContext(); await new Promise((r) => setTimeout(r, 300)); const bad = [];
    for (const u of list) { try { const b = await c.decodeAudioData(await (await fetch(u)).arrayBuffer()); if (!(b.duration > 0)) bad.push(u); } catch (e) { bad.push(u); } }
    const s = c.state; c.close(); return { s, bad };
  }, sounds);
  ok(snd.s === 'running' && !snd.bad.length, '音が鳴らせる状態になり、音のファイル ' + sounds.length + ' 個が全部読める ' + snd.bad.join(' '));
  ok(await play().evaluate(async () => { const i = await (await fetch('scenarios/index.json')).json(); return JSON.stringify(i).length > 10; }), 'シナリオが読める');

  // 保存(1号機)・書き出し・読み込み
  await play().click('#saveBtn'); await play().locator('[data-slot-save]').first().click();
  const file = path.join(UD, 'export.json');
  await app.evaluate(({ session }, f) => { session.defaultSession.once('will-download', (e, item) => item.setSavePath(f)); }, file);
  await play().click('#saveExport');
  ok(await until(() => JSON.parse(fs.readFileSync(file, 'utf8'))), 'ファイルに書き出せる');
  await play().setInputFiles('#saveFile', file);
  ok(await until(async () => !(await play().isVisible('#saveModal'))), '書き出したファイルを読み込める');

  // マニュアル
  await p.evaluate(() => PPSPlayHost.back());
  await p.click('#tabManual'); await p.click('[data-man-doc="emergency"]');
  ok(await until(() => p.frames().some((f) => f.url().includes('/docs/html/'))), 'マニュアル(手順書)が出る');
  ok(await p.evaluate(async () => (await fetch('docs/manual-pwr.pdf')).ok), 'PDF も入っている');
  await p.click('#tabPlants');

  // 戻る・F5
  await until(() => play()); await p.click('#btnLaunchMain'); await until(() => play().isVisible('#menuBtn'));
  await menuKey('戻る'); ok(await until(() => p.evaluate(() => !PPSPlayHost.isShown())), '「戻る」でメニューへ戻る');
  await menuKey('進む'); ok(await until(() => p.evaluate(() => PPSPlayHost.isShown())), '「進む」で盤へ');
  await p.reload(); ok(await until(() => p.evaluate(() => PPSPlayHost.isShown())), 'F5 で同じ号機を開き直す');

  // 外のリンク
  await app.evaluate(({ shell }) => { global.opened = []; shell.openExternal = (u) => { global.opened.push(u); return Promise.resolve(); }; });
  await p.evaluate(() => { window.open('https://example.com/a'); location.href = 'https://example.com/b'; });
  ok(await until(async () => (await app.evaluate(() => global.opened.length)) === 2) && p.url().startsWith('app:'), '外のリンクは、いつものブラウザで開く');

  // 2 つ目の起動 → 新しい窓。ローカルのマルチ
  spawn(EXE, ARGS, { env: ENV, stdio: 'ignore' });
  ok(await until(() => app.windows().length === 2), '2 つ目を起動すると、新しい窓が開く');
  const b = app.windows().find((w) => w !== p); await b.waitForLoadState('load');
  await p.goto('app://power-sim/?noprofile=1'); await b.goto('app://power-sim/?noprofile=1');
  const lobby = (w, n) => w.evaluate((n) => { document.getElementById('tabMp').click(); document.getElementById('mpNameIn').value = n; document.getElementById('mpTransSel').value = 'local'; }, n);
  await lobby(p, 'A'); await p.click('#mpCreateGo'); await until(() => p.evaluate(() => PPSMP.info().active));
  const code = await p.evaluate(() => PPSMP.info().code);
  await lobby(b, 'B'); await b.fill('#mpCodeIn', code); await b.click('#mpJoinGo');
  ok(await until(() => p.evaluate(() => Object.keys(PPSMP.info().players).length === 2)), 'ローカルのマルチ: 2 つの窓で同じ部屋に入れる');
  await p.selectOption('#mpPlantSel', 'pwr'); await wait(500); await p.click('#mpStart');
  ok(await until(() => p.url().includes('/pwr/') && b.url().includes('/pwr/')), 'ローカルのマルチ: 2 つの窓が 2号機の盤へ移る');
  ok(await until(() => b.evaluate(() => PPSMPNet().lastSeq > 0), 15000), 'ローカルのマルチ: 盤の値が届く');

  // 閉じて開き直す
  await b.close(); await until(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length === 1));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 40, y: 40, width: 1300, height: 820 }));
  await wait(1500); await app.close();
  [app, p] = await launch();
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('pps-profile')).done && Object.keys(localStorage).some((k) => /save/i.test(k))), '閉じても、設定とセーブが残る');
  const wb = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBounds());
  ok(Math.abs(wb.width - 1300) < 5 && Math.abs(wb.height - 820) < 5, '窓の大きさを覚えている ' + wb.width + '×' + wb.height);
  await app.close();

  ok(!outside.length, 'ひとりとローカルのマルチでは、外へ通信しない' + (outside.length ? ' ' + [...new Set(outside)].join(' ') : ''));
  ok(!errs.length, '画面のエラーなし' + (errs.length ? ' ' + [...new Set(errs)].join(' / ') : ''));
  fs.rmSync(UD, { recursive: true, force: true });
  console.log(ng ? 'NG ' + ng + ' 件' : 'すべて ok'); process.exit(ng ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
