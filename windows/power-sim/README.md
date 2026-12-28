# 発電所運転シミュレータ Windows アプリ版

ブラウザ版(`web/power-sim/`)の全10基とメニューを、Windows のソフトとして動かすもの(Electron)。
画面・計算・音のファイルは**ブラウザ版をそのまま読む**。写しは持たないので、ブラウザ版を直せば、次に起動・組み立てした時にアプリも同じになる。

## Windows で動かす
1. [Node.js](https://nodejs.org/) の LTS を入れる(22 以上)。
2. このリポジトリをフォルダごと置く(`windows/` だけでは動かない。`web/power-sim/` も要る)。
3. コマンドプロンプトなどで `windows\power-sim` を開き、次を順に実行する。初めの 1 つは Electron を取りに行くので、ネットが要る。

```bash
npm install
```

```bash
npm start
```

exe を作る時(`dist` に、インストーラーの `PowerSim-Setup-1.1.0.exe` と、入れずに使える `PowerSim-Portable-1.1.0.exe` ができる):

```bash
npm run build
```

Linux でも、wine(32bit も)があれば同じ exe を作れる。wine が `free(): invalid pointer` で落ちる時は、環境変数を空にして動かす(`env -i HOME=… PATH=… DISPLAY=… wine "$@"` と書いた `wine` という名前のファイルを PATH の先頭に置く)。画面が要るので `xvfb-run -a npx electron-builder --win --x64 --publish never`。

署名をしていないので、初めて開く時に Windows の警告(SmartScreen)が出ることがある。

## ブラウザの代わりの部分(`src/`)
| ファイル | すること |
|---|---|
| `main.js` | 窓・キー・外のリンク・ファイルの保存 |
| `serve.js` | ブラウザ版のファイルを `app://power-sim/` で画面に渡す |
| `window-state.js` | 窓の大きさ・位置を覚える |

- キー: F5 読み直す / F11 全画面 / Alt+← Alt+→ 戻る・進む / Ctrl と +・−・0 拡大・縮小・元の大きさ / Ctrl+N 新しい窓 / F12 開発者ツール
- 設定・セーブは `%APPDATA%\PowerSim` に残る。ブラウザ版の設定・セーブとは別(1号機のセーブは「ファイルに書き出す」「ファイルから読む」で移せる)。
- もう一度起動すると、同じ設定のまま 2 つ目の窓が開く。
- ネットが要るのはマルチプレイの「Firebase」だけ(部品も Google から読む。ブラウザ版と同じ部屋につながる作り)。

## 試験
`npm test` 以外は Playwright が要る(`npm install --no-save playwright`)。

| コマンド | 確かめること |
|---|---|
| `npm test` | ファイルを渡す所 |
| `npm run test:app` | 起動・運転・音・保存・書き出し・マニュアル・戻る・2 つの窓のマルチ(ローカル) |
| `npm run compare` | メニューと全10基の全部のタブが、ブラウザ版と同じか |
| `node test/perf.js` | 待ち時間と重さ |

`compare` で、5号機の数字の符号と、6号機のペリオドの「∞」が NG になることがある。値が境目で揺れているためで、ブラウザ版どうし(`--self`)でも同じ所が出る。NG が出たら `--self` でも出るかを見る。

中身の動き・見た目を変える時は、ここでなくブラウザ版を直す。
