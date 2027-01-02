/* あそび箱 Windows アプリ版の本体。
 * ゲーム・画面・音は、Web 版(web/pc-firebase/)のファイルを変えずにそのまま動かす。
 * ここに書くのは、ブラウザの代わりになる部分(窓・キー・外のリンク)だけ。中身の動きを変える時は、Web 版を直す。 */
'use strict';
const path = require('path');
const fs = require('fs');
const { app, BrowserWindow, Menu, dialog, ipcMain, nativeTheme, net, protocol, screen, session, shell } = require('electron');
const { SCHEME, ORIGIN, createHandler } = require('./serve');
const windowState = require('./window-state');

// 組み立てた後はアプリの中の web/、開発中はリポジトリの Web 版を読む
const ROOT = app.isPackaged ? path.join(app.getAppPath(), 'web') : path.resolve(__dirname, '../../../web/pc-firebase');
const GROUND = '#f6c65b';   // Web 版の読み込み画面(#ld)と同じ色

app.setPath('userData', process.env.ASOBIBAKO_USER_DATA || path.join(app.getPath('appData'), 'Asobibako'));
app.setAppUserModelId('io.github.mitsuhira1.asobibako');

protocol.registerSchemesAsPrivileged([{
  scheme: SCHEME,
  privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true }
}]);

// ブラウザの名前(User-Agent)は普通の Chrome と同じにする(日本語のアプリ名が入ると、通信の相手が受け付けないことがある)
app.userAgentFallback = app.userAgentFallback.replace(/ \S+\/\S+(?= Chrome\/)/, '').replace(/ Electron\/\S+/, '');

const isApp = (url) => url === 'about:blank' || url.startsWith(ORIGIN + '/');
const openOutside = (url) => { if (/^https?:/i.test(url)) shell.openExternal(url); };

let win = null;
let listening = false;   // 画面の側が、× の確認を出せる状態か
let waiting = 0;         // × を押した後、画面の返事を待つ時計

function createWindow() {
  const state = windowState.load();
  win = new BrowserWindow({
    x: state.x, y: state.y, width: state.width, height: state.height,
    minWidth: 720,      // これより狭いと、Web 版がスマホの形になる
    minHeight: 560,
    show: false,
    backgroundColor: GROUND,
    icon: path.join(ROOT, 'icons/icon-round-512.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false, contextIsolation: true, sandbox: true, spellcheck: false,
      autoplayPolicy: 'no-user-gesture-required'   // BGM を、クリックを待たずに鳴らす
    }
  });
  win.setMenuBarVisibility(false);   // 帯は出さない(キーだけ使う)
  win.once('ready-to-show', () => { if (state.maximized) win.maximize(); win.show(); });
  win.on('app-command', (e, cmd) => { if (cmd === 'browser-backward') goBack(); });   // マウスの「戻る」ボタン
  win.on('close', (e) => {
    windowState.save(win);
    if (!listening) { e.preventDefault(); quit(); return; }
    // ゲームの中の「アプリを終了しますか」を出す。画面が止まっていて返事が無い時は、そのまま閉じる
    e.preventDefault();
    clearTimeout(waiting);
    waiting = setTimeout(quit, 1500);
    win.webContents.send('asobi-close');
  });
  win.on('closed', () => { win = null; });
  const wc = win.webContents;
  wc.on('did-start-navigation', (e) => { if (e.isMainFrame && !e.isSameDocument) listening = false; });
  win.loadURL(ORIGIN + '/');
}

function quit() { clearTimeout(waiting); if (win) { windowState.save(win); win.destroy(); } app.quit(); }
function goBack() { const h = win && win.webContents.navigationHistory; if (h && h.canGoBack()) h.goBack(); }

/* 画面の側(src/page.js)から頼まれる事 */
const CALLS = {
  quit_app: () => { setImmediate(quit); },
  close_ack: () => { clearTimeout(waiting); },
  ready: () => { listening = true; },
  data_folder_path: () => app.getPath('userData'),
  open_data_folder: async () => { const bad = await shell.openPath(app.getPath('userData')); if (bad) throw new Error(bad); },
  fullscreen: (on) => { win.setFullScreen(on === true); },
  size: (v) => {
    const [w, h] = Array.isArray(v) ? v.map(Number) : [];
    if (!(w >= 200 && h >= 200)) throw new Error('大きさが正しくありません');
    if (win.isMaximized()) win.unmaximize();
    const { workAreaSize: a } = screen.getDisplayMatching(win.getBounds());
    win.setContentSize(Math.min(w, a.width), Math.min(h, a.height));
  },
  center: () => { win.center(); },
  theme: (t) => { nativeTheme.themeSource = t === 'light' || t === 'dark' ? t : 'system'; }
};
ipcMain.handle('asobi', (e, name, value) => {
  if (!win || e.sender !== win.webContents || !e.senderFrame || !isApp(e.senderFrame.url)) throw new Error('使えません');
  if (!Object.hasOwn(CALLS, name)) throw new Error('知らない命令です: ' + name);
  return CALLS[name](value);
});

/* キー。F11(全画面)・Esc(戻る)・Ctrl+M などは、Web 版の設定のキーがそのまま効くので、ここには置かない */
function buildMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([{
    label: app.getName(),
    submenu: [
      { label: '戻る', accelerator: 'Alt+Left', click: () => goBack() },
      { label: '開発者ツール', accelerator: 'F12', role: 'toggleDevTools' },
      { label: '終了', accelerator: 'Alt+F4', role: 'close' }
    ]
  }]));
}

app.on('web-contents-created', (event, wc) => {
  // アプリの外の URL は、いつものブラウザで開く
  wc.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: 'deny' }; });
  wc.on('will-frame-navigate', (e) => { if (!isApp(e.url)) { e.preventDefault(); openOutside(e.url); } });
  // 入力欄・字を選んだ時の右クリック
  wc.on('context-menu', (e, p) => {
    const items = [];
    if (p.isEditable) items.push({ label: '切り取り', role: 'cut', enabled: p.editFlags.canCut });
    if (p.isEditable || p.selectionText) items.push({ label: 'コピー', role: 'copy', enabled: p.editFlags.canCopy });
    if (p.isEditable) items.push({ label: '貼り付け', role: 'paste', enabled: p.editFlags.canPaste });
    if (items.length) Menu.buildFromTemplate(items).popup();
  });
  wc.on('render-process-gone', (e, d) => {
    if (d.reason === 'clean-exit' || !win) return;
    listening = false;
    const n = dialog.showMessageBoxSync(win, {
      type: 'error', title: app.getName(), message: '画面が止まりました。', detail: '理由: ' + d.reason,
      buttons: ['読み直す', '閉じる'], defaultId: 0, cancelId: 1, noLink: true
    });
    if (n === 0) wc.reload(); else quit();
  });
});

// もう一度起動した時は、開いている窓を前に出す(2 つ開くと、途中の対局の保存がぶつかる)
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    if (!fs.existsSync(path.join(ROOT, 'index.html'))) {
      dialog.showErrorBox(app.getName(), '画面のファイルが見つかりません:\n' + ROOT);
      app.quit();
      return;
    }
    const ses = session.defaultSession;
    const page = fs.readFileSync(path.join(__dirname, 'page.js'));
    ses.protocol.handle(SCHEME, createHandler(ROOT, page, (url, opt) => net.fetch(url, opt)));
    ses.setSpellCheckerEnabled(false);   // つづりの辞書を取りに行かない
    // カメラ・位置などは使わないので許さない
    const allowed = ['fullscreen', 'clipboard-sanitized-write'];
    ses.setPermissionRequestHandler((wc, name, cb) => cb(allowed.includes(name)));
    ses.setPermissionCheckHandler((wc, name) => allowed.includes(name));
    buildMenu();
    createWindow();
  });
}
