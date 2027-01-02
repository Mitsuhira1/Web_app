# あそび箱 Windows アプリ版(exe)

Web 版(`web/pc-firebase/`)を、Windows のソフトとして動かすもの(Electron)。
ゲーム・画面・音のファイルは**Web 版をそのまま読む**。写しは持たないので、Web 版を直せば、次に起動・組み立てした時に exe も同じになる。名前と版の番号も Web 版から取る。

## Windows で動かす
1. [Node.js](https://nodejs.org/) の LTS を入れる(22 以上)。
2. このリポジトリをフォルダごと置く(`windows/` だけでは動かない。`web/pc-firebase/` も要る)。
3. コマンドプロンプトなどで `windows\asobibako` を開き、次を順に実行する。初めの 1 つは Electron を取りに行くので、ネットが要る。

```bash
npm install
```

```bash
npm start
```

exe を作る時(`dist` に、インストーラーの `Asobibako-Setup-1.0.0.exe` と、入れずに使える `Asobibako-Portable-1.0.0.exe` ができる):

```bash
npm run build
```

署名をしていないので、初めて開く時に Windows の警告(SmartScreen)が出ることがある。

## ブラウザの代わりの部分(`src/`)
| ファイル | すること |
|---|---|
| `main.js` | 窓・× の確認・キー・外のリンク |
| `serve.js` | Web 版のファイルを `app://asobibako/` で画面に渡す。`index.html` に `page.js` を足し、ブラウザ用の `pwa.js` を外す |
| `page.js` | 画面の側に足す js。Web 版に初めからある exe 用の呼び出し(`window.__TAURI__`)を、Electron の本体につなぐ |
| `preload.js` | 画面の側から本体に頼める事の入口 |
| `window-state.js` | 窓の大きさ・位置を覚える |

- キーは Web 版の設定のまま(F11 全画面・Esc 戻る など)。ほかに Alt+← 戻る / F12 開発者ツール。
- 設定・途中の対局・成績は `%APPDATA%\Asobibako` に残る。ブラウザで遊んだ分とは別。
- もう一度起動すると、開いている窓が前に出る。
- ネットが要るのは、通信対戦と、ルールの動画(`assets/rule-steps/*.mp4`、約 320MB。exe に入れず、見る時に公開ページから読む)。

## 試験
| コマンド | 確かめること |
|---|---|
| `npm test` | ファイルを渡す所 |
| `npm run test:app` | 起動・設定・全画面・対局・× の確認・開き直し(`npm install --no-save playwright` が要る) |

中身の動き・見た目を変える時は、ここでなく Web 版を直す。
