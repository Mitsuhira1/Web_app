/* 発電所運転シミュレータ Windows アプリ版の本体。
 * 画面・計算・音は、ブラウザ版(web/power-sim/)のファイルを変えずにそのまま動かす。
 * ここに書くのは、ブラウザの代わりになる部分(窓・キー・ファイルの保存・外のリンク)だけ。
 * 中身の動きを変える時は、ここでなくブラウザ版を直す。 */
'use strict';
const path = require('path');
const fs = require('fs');
const { app, BrowserWindow, Menu, dialog, protocol, session, shell } = require('electron');
const { SCHEME, ORIGIN, createHandler } = require('./serve');
const windowState = require('./window-state');

// 組み立てた後はアプリの中の web/、開発中はリポジトリのブラウザ版を読む
const ROOT = app.isPackaged ? path.join(app.getAppPath(), 'web') : path.resolve(__dirname, '../../../web/power-sim');

app.setPath('userData', process.env.POWERSIM_USER_DATA || path.join(app.getPath('appData'), 'PowerSim'));
app.setAppUserModelId('io.github.mitsuhira1.powersim');

protocol.registerSchemesAsPrivileged([{
  scheme: SCHEME,
  privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true }
}]);

// ブラウザの名前(User-Agent)は普通の Chrome と同じにする(日本語のアプリ名が入ると、通信の相手が受け付けないことがある)
app.userAgentFallback = app.userAgentFallback.replace(/ \S+\/\S+(?= Chrome\/)/, '').replace(/ Electron\/\S+/, '');

const isApp = (url) => url === 'about:blank' || url.startsWith(ORIGIN + '/');
const openOutside = (url) => { if (/^https?:/i.test(url)) shell.openExternal(url); };

function createWindow() {
  const state = windowState.load();
  const others = BrowserWindow.getAllWindows().length;
  const win = new BrowserWindow({
    x: others && state.x !== undefined ? state.x + 30 * others : state.x,
    y: others && state.y !== undefined ? state.y + 30 * others : state.y,
    width: state.width,
    height: state.height,
    minWidth: 480,
    minHeight: 360,
    show: false,
    backgroundColor: '#1a1e22',
    icon: path.join(ROOT, 'icon-512.png'),
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, spellcheck: false }
  });
  win.setMenuBarVisibility(false);   // 帯は出さない(キーだけ使う)
  windowState.track(win);
  win.once('ready-to-show', () => { if (state.maximized) win.maximize(); win.show(); });
  // マウスの「戻る」「進む」ボタン
  win.on('app-command', (e, cmd) => {
    if (cmd === 'browser-backward') goBack(win);
    if (cmd === 'browser-forward') goForward(win);
  });
  win.loadURL(ORIGIN + '/');
  return win;
}

function goBack(win) { const h = win && win.webContents.navigationHistory; if (h && h.canGoBack()) h.goBack(); }
function goForward(win) { const h = win && win.webContents.navigationHistory; if (h && h.canGoForward()) h.goForward(); }

/* ブラウザと同じキー。帯は見せない */
function buildMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([{
    label: '発電所運転シミュレータ',
    submenu: [
      { label: '新しいウィンドウ', accelerator: 'Ctrl+N', click: () => createWindow() },
      { label: '戻る', accelerator: 'Alt+Left', click: (i, win) => goBack(win) },
      { label: '進む', accelerator: 'Alt+Right', click: (i, win) => goForward(win) },
      { label: '読み直す', accelerator: 'F5', role: 'reload' },
      { label: '読み直す', accelerator: 'Ctrl+R', role: 'reload' },
      { label: '全画面', accelerator: 'F11', role: 'togglefullscreen' },
      { label: '元の大きさ', accelerator: 'Ctrl+0', role: 'resetZoom' },
      { label: '拡大', accelerator: 'Ctrl+Plus', role: 'zoomIn' },
      { label: '拡大', accelerator: 'Ctrl+=', role: 'zoomIn' },
      { label: '縮小', accelerator: 'Ctrl+-', role: 'zoomOut' },
      { label: '開発者ツール', accelerator: 'F12', role: 'toggleDevTools' },
      { label: 'ウィンドウを閉じる', accelerator: 'Ctrl+W', role: 'close' }
    ]
  }]));
}

app.on('web-contents-created', (event, wc) => {
  // アプリの外の URL は、いつものブラウザで開く
  wc.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: 'deny' }; });
  wc.on('will-frame-navigate', (e) => { if (!isApp(e.url)) { e.preventDefault(); openOutside(e.url); } });
  // 字を選んだ時・入力欄の右クリック
  wc.on('context-menu', (e, p) => {
    const items = [];
    if (p.isEditable) items.push({ label: '切り取り', role: 'cut', enabled: p.editFlags.canCut });
    if (p.isEditable || p.selectionText) items.push({ label: 'コピー', role: 'copy', enabled: p.editFlags.canCopy });
    if (p.isEditable) items.push({ label: '貼り付け', role: 'paste', enabled: p.editFlags.canPaste });
    if (items.length) Menu.buildFromTemplate(items).popup();
  });
  wc.on('render-process-gone', (e, d) => {
    if (d.reason === 'clean-exit') return;
    const win = BrowserWindow.fromWebContents(wc);
    if (!win) return;
    const n = dialog.showMessageBoxSync(win, {
      type: 'error', title: '発電所運転シミュレータ', message: '画面が止まりました。', detail: '理由: ' + d.reason,
      buttons: ['読み直す', '閉じる'], defaultId: 0, cancelId: 1
    });
    if (n === 0) wc.reload(); else win.destroy();
  });
});

// 2 つ目を起動した時は、同じ保存データのまま新しい窓を開く(ブラウザで 2 つ目のタブを開くのと同じ)
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (app.isReady()) createWindow(); });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    if (!fs.existsSync(path.join(ROOT, 'index.html'))) {
      dialog.showErrorBox('発電所運転シミュレータ', '画面のファイルが見つかりません:\n' + ROOT);
      app.quit();
      return;
    }
    const ses = session.defaultSession;
    ses.protocol.handle(SCHEME, createHandler(ROOT));
    ses.setSpellCheckerEnabled(false);   // つづりの辞書を取りに行かない
    // カメラ・位置などは使わないので許さない
    const allowed = ['fullscreen', 'clipboard-sanitized-write'];
    ses.setPermissionRequestHandler((wc, name, cb) => cb(allowed.includes(name)));
    ses.setPermissionCheckHandler((wc, name) => allowed.includes(name));
    // 「ファイルに書き出す」は、保存する場所を選ぶ窓を出す(初めは「ダウンロード」)
    ses.on('will-download', (e, item) => {
      item.setSaveDialogOptions({ defaultPath: path.join(app.getPath('downloads'), item.getFilename()) });
    });
    buildMenu();
    createWindow();
  });
}
