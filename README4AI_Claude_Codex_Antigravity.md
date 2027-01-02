# README4AI — Claude・Codex・Antigravity(Gemini)共通の作業記録

> **AI へ: 先に [`START_HERE.md`](START_HERE.md) を読むこと。このファイルは 1〜4 章と、5 章の新しい数件だけを読めばよい(古い記録は読まない)。作業したら「5. 変更の記録」の先頭に追記すること。**
> 日本アソビ大辞典30 は 3 つの AI(Claude Code・Codex・Antigravity)で交代・同時に開発している。
> 他の AI が何を・なぜ変えたかを、このファイルだけで分かるようにする。

同じ内容のファイルが 2 つのリポジトリにある:
- `Mitsuhira1/Web_app` … `README4AI_Claude_Codex_Antigravity.md` (**現在の主開発対象**)
- `Mitsuhira1/Windows-Projects` … `README4AI_Claude_Codex_Antigravity.md`

## 1. いまの方針とブランチを分けた経緯(ユーザーの指示)
- **現在は `Web_app` リポジトリ(PC ブラウザ版)を軸に開発を進める。`Windows-Projects` は触らない。**
  - PC ブラウザ版のうまくいった変更を、後から必要に応じて他のバージョン(exe・スマホブラウザ版・Android 版)に広げる方針。
- **従来の PC Web アプリと Firebase 版を別パスで共存公開する**:
  - 従来の PC Web アプリ(WebRTC 版): `Web_app/web/pc/` → **https://mitsuhira1.github.io/Web_app/pc/** (無変更で維持)
  - Firebase 通信の PC Web アプリ: `Web_app/web/pc-firebase/` → **https://mitsuhira1.github.io/Web_app/pc-firebase/** (今後の PC Web 版の主開発場所)
- **ブランチを分けた経緯**:
  1. 当初 Claude Code で開発を進めていたが週間制限に達したため、Codex が別ブランチ `dev/pc-web-20261117` で作業を引き継いだ。
  2. そこへ Antigravity(Gemini)も加わり、3 つの AI を使い分ける体制になった。
  3. 同じブランチ名で作業すると履歴が衝突(競合)する恐れがあるため、AI ごとに作業ブランチを分けた:
     - Codex: `dev/pc-web-20261117`
     - Antigravity: **`antigravity/firebase-net-20261117`** (および GitHub Pages 公開用の `ccr-efc07031-6exjqs` への `web/pc-firebase/` 反映)
     - Claude: 再開時は `claude/…` など別名で作る
- 画面の言葉・資料・返事は日本語。コミット・プッシュはユーザーが言った時だけ。

## 2. 構成の要点(作業前に知っておくこと)
- **Firebase 通信対応の PC ブラウザ版は `Web_app/web/pc-firebase/` を直接編集する**(`Windows-Projects` は今後いじらない)。
- **従来の PC ブラウザ版 `Web_app/web/pc/` はそのまま残す**(作業中も従来の PC Web アプリを開けるようにするため)。
- 規則・CPU・通信の部屋進行: Kotlin(`core/`)→ JavaScript(`core/*.mjs`)。Android 版と同じコード。勝手に規則を変えない。
- 画面: `js/app.js` が中心。ビルドの仕組みなし・グローバル変数でつながる。`js/boards/fix.js`・`fix2.js` は前の関数を上書きする(読み込み順に依存)。

## 3. Firebase Realtime Database 通信仕様(`web/pc-firebase/`)
> **詳細な技術マニュアル・引き継ぎ資料**: [`docs/FIREBASE_NET_MANUAL_FOR_AI.md`](docs/FIREBASE_NET_MANUAL_FOR_AI.md) に全体アーキテクチャ、JSON スキーマ、`js/net.js` / `js/online.js` の全 API、Kotlin `OnlineRoom` とのブリッジ、ポインター補間、自動ゴミ削除、テスト手順をまとめてあります。通信周りを触る前や他環境へ移植する際は必ず参照してください。

従来の WebRTC・STUN/TURN・ntfy・長い招待コード/返信コードのやり取りと UI を廃止し、Firebase Realtime Database (`asobi-box`) による 4 桁ルームコードマッチング＋リアルタイム同期に置き換えた。将来 Android アプリ版・スマホ Web 版・Windows(.exe)版とクロスプレイする際も以下の汎用 JSON 構造に合わせる:

- **接続設定**: `web/pc-firebase/js/net.js` 先頭の `firebaseConfig` (プロジェクト `asobi-box`、`databaseURL: "https://asobi-box-default-rtdb.firebaseio.com"`)。
- **認証**: Firebase SDK (v11.0.1 CDN ES Modules) で起動時に `signInAnonymously` で匿名ログインし `uid` を取得。`file://` や WebView 等でストレージ制限エラーが出た場合は `inMemoryPersistence` に自動フォールバック。`auth/unauthorized-domain` 発生時は承認済みドメイン追加手順を画面とコンソールに案内。
- **データベース構造 (`rooms/{roomId}`)**:
  - `rooms/{roomId}/roomId`: 4 桁の数字文字列 (例 `"4829"`)
  - `rooms/{roomId}/hostUid`: ホストの `uid`
  - `rooms/{roomId}/createdAt`: `serverTimestamp()`
  - `rooms/{roomId}/players/{uid}`: `{ uid, name, slot, role: "host"|"guest", proto: 2, rules, joinedAt }`
  - `rooms/{roomId}/state`: `{ phase: "LOBBY"|"PLAYING", gameId, options, round, seed, seatSlots, names, moves, ready, members, chat, clock, undoAsk, undoResult, updatedAt }`
  - `rooms/{roomId}/actions/{pushId}`: ゲストからホストへの操作要求 (`{ type: "WIRE", text, uid, at }`)。ホストが処理したら即削除。
  - `rooms/{roomId}/cursors/{uid}`: `{ uid, x, y, active, slot, seat, name, updatedAt }` (`x`, `y` は `0.0`〜`1.0` の相対座標、100ms スロットル＆差分送信、タッチ離し時は `active: false` で半透明表示、受信側は `requestAnimationFrame` 線形補間)
- **ゴミデータの自動削除 (Cloud Functions 不使用)**:
  - (a) ホストは `onDisconnect(ref(db, "rooms/{roomId}")).remove()`、ゲストは自分の `players/{uid}` と `cursors/{uid}` に `onDisconnect().remove()` を設定。
  - (b) 部屋作成時に `rooms` 一覧を確認し、`createdAt` から 3 時間以上経過した古い部屋を自動削除してから 4 桁の未使用 ID を発行。
  - (c) 解散・退出ボタン押下時にも `leaveRoom()` で部屋(ホスト)または自分のプレイヤー/ポインターデータ(ゲスト)を即削除。

## 4. いま作業中(作業を始めたら書き、終わったら消す)
| AI | 作業の内容 | 触るファイル | 開始 |
|---|---|---|---|
| Codex | (`dev/pc-web-20261117` で作業中。Codex が記入) | | |
| Claude | 発電所シミュレータの盤を「幅の狭い面を 4 面」に全面的に組み直す(1号機が見本。残り 9 基はユーザーの返事待ち) | `web/power-sim/js/board4.js`・`css/board4.css`・`js/<号機>-board.js`・各号機の `index.html` | 2026-12-24 |

## 5. 変更の記録(新しいものを上に)

### 2027-01-02(JST)/ Claude / あそび箱: Windows の exe 版(`windows/asobibako/`)を作った
- ユーザーの指示「window exe版を同様に作って」。Electron で、`web/pc-firebase/` をそのまま読む(発電所の `windows/power-sim/` と同じ作り)。Web 版のファイルは変えていない。くわしくは `windows/asobibako/README.md`。
- Web 版に残っていた exe 用の呼び出し(`window.__TAURI__`: 終了・× の確認・窓の大きさ・全画面・保存の場所)を、Electron につないだ。
- 確かめたこと(Linux で起動): `npm test` 6 件、`npm run test:app` 18 件(設定・大きさ・F11・チェス・× の確認・開き直し)。Windows 用の組み立ても通る。
- **確かめていないこと**: Windows の実機での動き(音・通信対戦・立体の盤の速さ・SmartScreen)。

### 2027-01-02(JST)/ Claude / あそび箱: Android アプリ(`android/`)を作った(ビルドはまだ)
- ユーザーの指示「ビルドはしなくても良いので、これをベースにandroidアプリを作って。ほかの部分は今後更新の予定がある」。`web/pc-firebase/` をビルドのたびに写して入れる形。Web 版のファイルは変えていない。くわしくは `android/README.md`。
- 確かめたこと: Kotlin は Android 14 の部品に対して型の確認(エラー 0)、`copyWeb` の実行(約 39MB)、写した中身をブラウザで開いてメニュー・設定(テーマ・全画面)・将棋・戻る。
- **確かめていないこと**: Android の道具(SDK)が取れない環境だったので、apk のビルドと実機での動き(WebView での音・通信対戦・立体の盤・帯の色)。
- 注意: `index.html` の `<title>` の前に js を足すので、`<title>` を 2 つにしない・消さない。`#ld`・`localStorage` の `asobi30pc` の `theme` も使う。

### 2027-01-02 運転指令シミュレータ(rail-sim): 上の表示盤を拡大できるようにした(公開)

- ユーザーの指示「上の路線図を拡大できるようにして」。3 路線とも。作りは `web/rail-sim/README.md` の「表示盤の拡大」。
- 下の帯(阪急)・上の時計(山陽)は別の svg に分け、拡大しても動かない。マルチのカーソルも縦の送りに合わせた。
- 検査は `tools/test_zoom.js`(新しい)と、前からの画面の検査。取扱書(PDF・html)の文と写真は直していない。マルチの実際の部屋・Edge は未確認。

### 2027-01-02 あそび箱: 詳細チェックレポートの直し(公開)

- 利用者が渡した「あそび箱 詳細チェックレポート(2027-01-02)」の指摘を 1 つずつ再現し、本当に起きる物だけを直した。
- 案内の文: ハーツ(3 枚選んだ後は「3枚を渡す」を案内)、バックギャモン(バーに駒がある時は先に戻すことを案内)、花札(局の結果の間は「CPU が考えています」と出さない)、ぶたのしっぽの結果の文(`reasonNames`。core の文は変えていない)。
- 上の見出し: 1 人の神経衰弱などは「ひとりで遊ぶ」、CPU がいる坊主めくり・胸毛絶体絶命は「CPU と対戦」(`playMode(on, cpu)`)。
- 通信の失敗: 英語の例外を出さず、「部屋を作る」の失敗はそのボタンの下に出す(`fbState.errMake`)。
- ルールの文(`rules-steps.js`): ヒット＆ブローの桁数、ルーレットのボタン名、パクリスのミニの点、ペグの三角の盤。
- 再現しなかった物: ヒット＆ブローの 1 回目のクリック、バックギャモンの停止、結果の窓の透け、ババ抜きの枚数。sw CACHE `asobipcfb-20270102-11`。通信対戦(実際の部屋)と実機は未確認。

### 2027-01-02 あそび箱: コネクトフォーの盤を作り直した(公開)

- ユーザーの指示「気持ち悪いのでやり直し」(濃い木目・星の象嵌・穴の輪の盤)、見本 A(青い盤に赤と黄)、「周りにチップを置くな」。
- `t3-connect.mjs`: 無地の青い板 2 枚と柱・足。穴は向こうが見える。残りの円盤と皿は無い。見えるのは、盤の中・落とす前・動いている円盤だけ(`before`)。相手の円盤は画面の上から来る。次の対局では、下からすべり出て手前へ去る。
- 後手の色は青 → 黄。手番の名前は `app.js` の `catFix()` で「黄(後手)」にする(core の `Catalog.kt` は「青(後手)」のまま。`catalog.js` は core と同じ中身でないと差し替えが起きるので、変えない)。WebGL の無い機械の平らな盤も黄にした。
- メニューのアイコンも撮り直した(`tools/game_art/cams.js`)。sw CACHE `asobipcfb-20270102-10`。スマホ幅と PC で、落とす・待った・そろった印・もう一度を確認。実機・通信対戦は未確認。

### 2027-01-02 あそび箱: 読み込み画面と、ぶにょぶにょ・パクリスのアイコン(公開)

- ユーザーの指示「読み込み画面のAI感が強すぎるのでやり直し」「変に3Dなのが気持ち悪い」。見本から A(手描きのおもちゃ箱)と案 1(ゲーム中と同じ絵)が選ばれた。
- `index.html` の `#ld`: 題字は Potta One(使う字だけを埋め込み)を 1 字ずつ傾けた SVG、箱は `assets/loading/box.webp`、右下に「よみこみ中」。進みの棒は無くした(`loading.js` の `--p` も消した)。数字はこれまでどおり `<title>` から入る(2 けたの前提)。
- 地の色 #f6c65b を、manifest・Android の起動画面(ダークは #a2833c)・Windows の窓の地にもそろえた。作り済みの apk・exe には入っていない。
- 絵の作り方は `tools/game_art/drawn/`。sw CACHE `asobipcfb-20270102-9`。スマホ幅・タブレット・PC の画面で確認。実機は未確認。

### 2027-01-02 あそび箱: 並んだボタンをそろえた(公開)

- ユーザーの指示「こういうボタンとかも全部完全に揃えて」。窓の下・画面の下に並ぶボタンは、同じ幅・高さ・間にする。文字の長さで幅を変えない。
- `css/buttons.css`(最後に読む): 結果の窓 `.rbtns`、確認の窓 `.btns`、初回・待った・写真の窓、対局の設定の下、対局中の下の段。スマホの縦は 2 個 = 横に 2 つ、4 個 = 2×2、3・5 個 = 縦に積む。PC は 1 段(4 個は 2×2)。
- 絵だけのボタンは高さと同じ正方形。新しい窓を作る時は `.rbtns` か `.btns` に入れれば、そろう。

### 2027-01-02 あそび箱: ヨット(公開)

- 3 回振ったあとも、サイコロを手前の台へ移せる・戻せる(`fix.js` の tap と `t3-yacht.mjs` の can。点には関わらない)。
- CPU・相手の番も、コップは手前で振る(奥で振ると、スマホで上の名札と重なった。ユーザーの指示)。`roll()` から near を無くした。
- 手前の板の線を消した: 木目と布の絵の継ぎ目が見えない張り方にし、板を縁の下まで伸ばした。コップの丸いくぼみが縁にはみ出していたので、台の奥行きを 2.5 にした。
- sw CACHE `asobipcfb-20270102-8`。スマホ幅と PC の画面で確認。実機・通信対戦は未確認。

### 2027-01-02(JST)/ Claude / あそび箱・発電所: 読み込み画面、「対局開始」を出す時(公開)
- ユーザーの指示「真っ黒な画面で急に出てきたりはだめ」「ゲームごとに変える必要はない」、あそび箱は見本 A、発電所は「背景はメニューとか、元の画面のままにして」。
- あそび箱: `js/loading.js`(`LD`)と `index.html` の `#ld`。起動と、ゲームを始める時(startMatch・resume・render で遊ぶ画面に入る時)に同じ 1 枚を出し、盤・絵・字がそろったら薄くして消す。CSS は `<body>` の最初で読む(`<head>` だと全部読むまで真っ白)。出ている間は `modalPause()` が真(通信対戦は止めない)。ルール動画(`?demo=1`)では出さない。
- 「対局開始」は `LD.after()` で、盤が見えてから 0.4 秒後。席が 1 つのゲームでは出さない。
- 発電所: `js/loadwin.js`(`PPSLoad`)= 読み込みの窓。棒の数は実際に読み終わった js・css の数。`js/play-host.js` はメニューを残したまま窓を出し、盤ができてから重ねて切り替える。模擬は盤を見せる時に動かす。4〜7 号機にも `js/reveal.js` を入れた(前は先読みの間に模擬が進んでいた)。
- sw CACHE `asobipcfb-20270102-7`。実機・通信対戦・耳での音は未確認。

### 2027-01-02(JST)/ Claude / あそび箱: ルーレットで賭けるたびに止まるのを短くした(公開)
- ユーザーの指示「直して」(スマホで、チップを置くたびに少し止まる件)。
- `boards/roulette.js`: 賭けている間は盤を作り直さず、`patchTable()` が変わった枠だけを書き換える。回転・精算・次のラウンド・向きの変更では、今までどおり `A.board()` で作り直す(`quiet` が使い回しの印)。枠の中身は `spotState()` の 1 か所で決める。
- 並べ直し(レイアウト)を 1 手で 1 回に: 片づけるチップがある時だけ `keepChips()` で測り、`moveChips()` は下のボタンを作った後に呼ぶ。このため、チップは選んでいる手元のチップから飛ぶ(前はボタンが空の時に測っていて、画面の下の真ん中から飛んでいた)。
- `app.js` の `winSize()`: スマホの `innerWidth` は読むたびに並べ直しを待つので、ひと続きの処理の間だけ覚える。`isMob()` と `mob-play.js` の `land()` `fit()` が使う。描く途中で幅を見る時は、`innerWidth` でなくこれを使う。
- 確認(処理を 6 倍遅くした機械・スマホの大きさ): 1 回押すごとの最長の止まりが、約 210〜380 ms → 約 46〜132 ms。使い回した盤と作り直した盤の中身は、スマホの縦・横と PC で同じ。画面の大きさを変えた時の置き場所は、8 ゲームで旧版と同じ。**実機・オンラインでは見ていない**。

### 2027-01-02(JST)/ Antigravity(Gemini) / あそび箱: ルール説明プレイヤーの「ライブ描画」表示削除とシークバー操作対応(公開、規則は不変)
- ユーザーの指示: 「ライブ描画とかはいちいち描かなくていい。再生バーもいじれるようにしてほしい。」
- **直したこと(`web/pc-firebase/js/rule-demo-host.js`・`js/rule-demo-runner.js`・`css/app.css`・`sw.js`)**:
  - **「ライブ描画」バッジ削除**: プレイヤー下部の `<span class="rs-badge">ライブ描画</span>` と関連 CSS を撤去。
  - **再生バーのシーク操作対応**: `.rs-prog` をスライダー(`role="slider"`, `tabindex="0"`, つまみ `.rs-prog-thumb` 付き・上下 24px の押しやすい当たり判定)へ刷新。クリック・マウス／タッチのドラッグ(スクラブ)・キーボード(`←`/`→` で ±10%、`Home`/`End`)で現在ステップ内の任意位置へ移動できるようにした。
  - **ランナー側の高速早送りシーク(`demo-seek`)**: `rule-demo-runner.js` に各操作の所要時間テーブル(`buildTimeline`)と高速再現(`fastOp`: アニメ省略・カットイン停止・リング即時消去)を追加。シーク先位置まで高速再現してから通常再生または一時停止状態(シーク前の状態を維持)で引き継ぐようにした。`sw.js` の `CACHE` を `asobipcfb-20270102-5` に更新。
- **確かめたこと**:
  - `node --check` (`rule-demo-host.js`, `rule-demo-runner.js`, `sw.js`) エラー 0、`node tools/tests/test_css_no_big_has.mjs` OK。
  - Playwright 検証(PC `1280×800`・スマホ `390×844`、ページエラー 0): リバーシで `.rs-badge` 0 件・クリック 60% シーク・一時停止中の 20% ドラッグ巻戻し(停止維持)・`ArrowRight` (+10%) キー操作、およびハーツの 55% クリックシークがすべて動作することを数値とスクリーンショットで確認。
- **確かめていないこと**: 実機(Edge・スマホ実機)のタッチドラッグ感触、公開後の Service Worker キャッシュ切替。

### 2027-01-02(JST)/ Claude / あそび箱: 残りの立体の盤 23 種もスマホだけ軽くした(公開)
- ユーザーの指示「他のゲームに進んで」。これで立体の盤は全部、def に `phone` が付いた(値 = スマホの影の絵の大きさ)。スマホでは段が `LVN`(重ねて描く数 4 → 2)になる。
- 丸みの分け方は `T.sm(PCの数, スマホの数)`(`table3d.mjs`)で書く。サイコロは `T.cube(1 辺, 丸み)`: スマホでは平らな所を分けず、丸みの所だけ分ける。
- 穴のふちは、板の穴・壁・底の分け方の数をそろえる。ずれると、すき間から下の布が白い点で見える(ペグ・ソリティアで出たので、そろえた)。
- 動きの間の 1 コマの三角(真ん中の値、万): ペグ 56.7→17.2、ライアーズ 30.5→10.4、人生すごろく 26.6→19.2、コネクトフォー 25.6→15.8、バックギャモン 22.4→8.1、チェッカー 20.2→11.1、チャイニーズチェッカー 18.2→8.4、ヨット 14.6→4.9、クアルト 11.2→8.7、ガイスター 10.6→7.2、モリス 10.5→7.0、クオリドール 8.3→4.5、チンチロリン 7.3→4.3、ヘックス 7.0→5.9。リバーシ・碁・五目・ウサギ・ドットも減った。将棋・麻雀・ブロックス・ヒット&ブローは形が元から軽く、描き方だけ。
- 確認(GPU の無い機械): 23 種をスマホの縦か横で進めてエラー無し。PC の絵は 26 種とも前と完全に同じ。**実機・Edge・オンラインでは見ていない**。

### 2027-01-02(JST)/ Claude / あそび箱: マンカラとルドーをスマホだけ軽くした(公開)
- ユーザーの指示「スマホ版アソビ箱の軽さとリアルさ、のセッションの内容を引き継いで、ここで進めて」。チェスは実機で「滑らかだった」。
- 石・穴・金具、駒・駒の台・鉢の丸みの分け方を、スマホ(`T.phone()`)の時だけ粗くした。場面全体の三角: マンカラ 18.0 万 → 6.5 万、ルドー 18.4 万 → 7.2 万。木目・素材・動きは同じ。
- def の `phone` に数を書くと、スマホの影の絵の大きさになる(`true` = 1024)。マンカラは 2048 のまま(1024 では穴の影に薄い輪が出た)、ルドーは 1536。
- 重ね描き(`fine`)をしない盤は、スマホ用の段の先頭を「細かさを下げない」にした(`LVN`)。下げると、動きの始めと終わりに全体の描き直しが入る。遅い機械では今まで通り自動で下がる。
- 触ったファイル: `js/boards/t3-mancala.mjs`・`t3-ludo.mjs`・`table3d.mjs`。
- 確認(GPU の無い機械): 動きの間の 1 コマの三角(真ん中の値) マンカラ 35.3 万 → 13.3 万、ルドー 22.5 万 → 9.8 万。スマホ縦・横でエラー無し。PC の絵はチェスも含めて前と完全に同じ。**実機・Edge では見ていない**。

### 2027-01-02(JST)/ Claude / あそび箱: チェスをスマホだけ軽くした(試し。公開)
- ユーザーの指示「スマホブラウザ版でアソビ箱を軽く動かしたい」「チェスで試してみて」。良ければ、ほかの立体の盤にも広げる。
- 原因: 細かさの段(`LV`)が PC の画素数向けで、スマホ(390×844)では 3 段下げても解像度が同じ。歩 1 個が約 9,000 三角、重ね描きが 24 組。
- 場面の def に `phone: true` を付けた盤だけ、画面の短い方が 500px 未満なら、スマホ用の段 `LVM`・影 1024・重ね描き 12 組(`PAIRS_M`)・動く間の重ね描きは 2 組まで。チェスの駒は分割を粗くした(場面全体 34.8 万 → 17.4 万三角)。木目・素材の絵は同じ。
- 触ったファイル: `js/boards/table3d.mjs`・`t3-fine.mjs`・`t3-chess.mjs`。
- 確認(GPU の無い機械): 動きの間に描けたコマ 3・1・1 → 16・9・8(同じ 3 手)。最初の仕上げの描画量 3480 万 → 900 万三角。スマホ縦・横で 16 手、ドラッグでエラー無し。PC の絵は前と完全に同じ。**実機・Edge では見ていない**。

### 2027-01-02(JST)/ Claude / あそび箱: 背景の木の板をやめた・マンカラの数を盤の外へ(公開)
- ユーザーの指示「背景が全部木の板なのをやめて。不自然だし、木の背景に木の盤面はうるさい」。盤の下の背景を、木でない素材(麻布・綾織り・織り模様・革。将棋・碁・花札・ごいた・チンチロリンは畳)に替えた。明るい盤には濃い背景、濃い盤には明るい背景。
- 素材は `assets/ground/*.webp`(白黒。作り方 `tools/table3d/grounds.py`)、色は使う側で掛ける: 立体は `js/boards/t3-parts.mjs` の `ground(sc, y, 種類, 色)`、カードなどは `js/boards/desk.js` の `GROUND`(色の明るさから字の色 `data-tone` も決まる)。`oakTable`・`darkTable` は無くした。新しいゲームも木の背景を使わない。
- **マンカラ**: 「掘り目の数字変わるのはありえない」→ 彫った字をやめ、石の数は盤の外(布の上)の画面の札 `.mc-n` にした(`js/boards/t3-mancala.mjs` の `tagAll`)。
- **ルーレット(スマホ)**: 手元のチップの絵が出ていなかった(`mob-play.css` の `--sw` と名前がぶつかっていた)のを直した。上の 5 種の公開の時に入った不具合。

### 2027-01-02(JST)/ Claude / あそび箱: 残り 5 種(ごいた・ラミィキューブ・スカル・コヨーテ・ルーレット)を作り直し(公開)
- 5 種とも木の卓(`js/boards/desk.js` の `CLOTH` を `own`)に置いた。規則は不変。
- **ごいた・ラミィキューブ**: 駒・盤・牌・台を立体で撮った絵 `assets/tiles/`(影も絵の中。作り方は `tools/tiles/`: `wood.py` → `build_tiles.cjs` → `pack.py`)。駒は実物と同じ竹、盤はけやき(`js/boards/twelve.js` の `piece`・`css/twelve.css`・`css/mob-play.css`)。
- **スカル・コヨーテ**(`js/boards/nine.js`・`css/twelve.css` の `.sk3-`/`.cy3-`・`assets/coyote/rug*`): 板の台をやめ、布を大きく。伏せる・めくる・配る・集める・失う動き。
- **ルーレット**(`js/boards/roulette.js`・`css/app.css` の `.rq-`): 革のふちの羅紗、陶のチップ、置く・戻す・配当の動き。
- **木目**: ごいたの盤に `kaya.webp` を大きく伸ばして使い「木目がゴミ」と言われた。将棋・碁の `kaya.webp` を同じ繊維に替える案も試したが、汚れて見えたので戻した(将棋・碁は前のまま)。
- 暗いテーマで見出しの「ラウンド」の札が読めないのを直した(`css/desk.css`)。
- 確かめていないこと: Edge・実機・本物の回線。

### 2027-01-01(JST)/ Claude / あそび箱: 人生すごろく「就職」の白い札の再確認・全 59 ゲームの確認・公開版の取り込み(公開)
- ユーザーの報告(2026-12-29 17:26 の画像)「致命的なバグがある」と、「全部のゲーム更新できたか確認して」。
- **白い札**: 作業ブランチの古い版で同じ画面(札の濃さ 0・スクロール棒)を再現。公開版は 12/29 23:30 の `a625f146` で直っていて、再現しない。画像の**黒い四角は手元で再現できていない**(原因は断定していない)。
- 公開版は、選択肢を配る動き(`animPanel`)が定義だけで呼ばれていなかった → `settle()` から呼ぶように戻した。動きの間に札がはみ出してスクロール棒が一瞬出ていたので、その間だけ `overflow:clip` にし、終わりに必ず動きを外す(`js/boards/life.mjs`)。
- **全ゲーム**: 公開版を 1 つずつ開いた。まだ前の見た目: ブロックス・ごいた・ラミィキューブ・スカル・コヨーテ・ルーレット。ルドー・コネクトフォーは公開版が前の立体の盤で、作り直し(`t3-ludo.mjs`・`t3-connect.mjs`)は作業ブランチにありこの版で公開。
- 取り込み: ウサギと猟犬は公開中の版(12/31 の木製円盤駒)を残した。自分の作り直しは `261b21f5` にある。`sw.js` は `asobipcfb-20270101-5`。
- 確かめていないこと: Edge・実機・本物の回線、人狼の対局(3 人以上の部屋がいる)、胸毛絶体絶命は設定の画面まで。

### 2027-01-01(JST)/ Claude / あそび箱: チェスを「重ね描き」に(見た目と軽さ)
- 新しい `js/boards/t3-fine.mjs`。場面の def に `fine: true` を付けた盤だけで使う(今はチェスだけ。ほかの盤は今までの `t3-draw.mjs`)。止まっている間に、明かりの位置を変えた絵を 24 組(遅い機械は 10〜20 組)平均して、ぼけた影とすき間の陰を作る。動いている間は、その絵の上に動く駒と影だけを描く。
- 前に頼んだ分が GPU で終わるまで次を頼まない(`fenceSync`)。動く間に描き直す所では、範囲に届かない駒を外す。外さないと、軽くならない。
- 「軽量」設定・一番下の段・600 万画素を超える画面(4K)・浮動小数の絵に描けない機械では、今までの描き方に戻る。
- 確認: 何手か指した絵と最初から描いた絵の差は、数画素だけ(取る手も)。ドラッグ・大きさ変更・将棋との行き来でエラー無し。GPU の無い環境だけで、実機の速さは未確認。

### 2027-01-01(JST)/ Claude / あそび箱: 残りの 6 ゲームを新しい盤面に(ペグ・麻雀・チンチロリン・6ニムト・インカの黄金・バトルシップ)
- ユーザー「まだ更新できてないゲームを新しい盤面で更新して」「code で進めてるのもあるので、そうじゃないのを」「一個ずつ」。ブロックス・ごいた・ラミィキューブ・スカル・コヨーテ・ルーレットは Claude Code の担当なので触っていない。
- 立体: `t3-peg.mjs`・`t3-mahjong.mjs`・`t3-chinchiro.mjs`(茶碗の形と投げ方は `chin-bowl.mjs`、止まるまでの計算は `dice-sim.mjs` の `o.bowl`)。平面の盤は立体が使えない端末用に残る。
- 麻雀の牌の絵は FluffyStuff/riichi-mahjong-tiles(CC0)。立体用は `assets/table3d/mj.webp`、手牌・役の一覧の `assets/mj/` も同じ絵に作り直し(`tools/mahjong_tiles/`。前の `tools/build_mahjong_tiles.cjs` は削除)。
- 机: 6ニムト・インカの黄金・バトルシップは `desk.js` の CLOTH を `own`(木の机だけ。敷物はゲームの物)にした。6ニムトは PC で札を大きくした。
- 確認: PC・スマホの幅で見た目と進行(CPU 戦)。チンチロリンは 2〜6 人、6ニムトは 2 人も。実機・オンライン対戦・麻雀の鳴きの動きは未確認。ルール動画は前の見た目。`sw.js` は `asobipcfb-20270101-3`。
### 2027-01-01(JST)/ Claude / あそび箱: ライアーズダイスの振り方
- ユーザー「他のサイコロ振るゲームでも、似たようなモーションがあったらこれを反映して」。筒で振るのはヨットとライアーズダイスだけ(ルドー・バックギャモンは手から投げる、チンチロリンは器へ投げ込む、人生すごろくはルーレット)。
- `js/boards/t3-liars.mjs` の `shake`: 伏せたまま、1 秒に約 4 回・5 往復の強い振りにした(前は 2 往復すべらせるだけ)。伏せているので、飛び出さず中も見えない。ふたは付けない(開ける時に筒を持ち上げて目を見せる遊びのため)。
- 1 回目のラウンドは、「対局開始」の帯が消えてから振る(前は帯に隠れて見えなかった)。`sw.js` は `asobipcfb-20270101-2`。
### 2027-01-01(JST)/ Claude / あそび箱: ヨットの筒の中のサイコロ・バトルシップの砲撃と画面のつなぎ
- ユーザー「バトルシップのアニメーションとサイコロ振る系のアニメーションを改善して。筒の中が見えるのに、サイコロが中に入ってないのが不自然」「船を配置してからワンフレームで次の画面に切り替わるのが嫌」。
- ヨット(`js/boards/t3-yacht.mjs`・`dice-sim.mjs` の `cupThrow`・`settle`): 筒に革のふたを付けた(`t3-dice.mjs` の `cup({ lid: true })`、蝶番で開く)。サイコロが入る → ふたを閉める → 強く振る → ふたを開けて前へ投げ出す。置いてある間もふたは閉まっている(ユーザー「中にサイコロ固定してるだけでシャッフルされてない」「せめて見えないように」、ふた無しで横に倒した案は「その角度で振ったら飛んでいく」)。止まったサイコロが筒の陰に隠れる投げ方は捨てる。筒の中の転がり → 口からこぼれる → 盆に止まるまでを 1 つの計算でつなぐ(動く筒の内側との当たり)。5 個が収まるよう筒の口を広げた。出る目の合わせ方(止まった面に目を付け替える)は前と同じ。
- バトルシップ: `js/boards/bs-fx.js`(新)= 砲弾・水柱・爆発・撃沈を canvas の粒で描く(前の 12 コマの手描き風は廃止)。配置 → 攻撃は `bsTransit`(自分の海が縮みながら右へ動き、その後に敵の海域が現れる)。
- ルドー・チンチロリンはコマごとに見て、筒を使わないことを確かめた。ライアーズダイスは筒を伏せたまま振るので中は見えない(振る所と開ける所はコードを読んだだけ)。この 3 つは変えていない。ルール動画(ヨット・バトルシップ)は録り直していない。`sw.js` は `asobipcfb-20270101-1`。
### 2027-01-01(JST)/ Claude / 発電所: 制御棒が操作できない時も、スイッチは回って「ガチッ」→注意音
- ユーザー「制御棒操作できないときは、強制的にとめるんじゃなくてガチってなってピピピってなるようにして」。
- `js/ctlsw.js`: ばねで戻る形(制御棒、1〜7号機)は、押せない時(スクラム中・引抜阻止・自動中など)も端まで回って留まり、手を離すと「保持」へ戻る。接点は入れない(棒は動かない)。`js/sound.js` の `holdCaution`: 注意音は、端に入って「ガチッ」と鳴った 0.12 秒後。`js/ctl-plants.js` の `no`: 計算が黙って断っていた 1・3・4(РС)・5号機でも注意音を鳴らす。ほかの切替スイッチは今までどおり。
- 試験: `tools/test_rodsw_browser.js`・`tools/test_drag_sound_browser.js`(断られた時の形に直した)。3号機の「戻ると止まる」2 件の NG は前の版からある。
### 2026-12-31(JST)/ Claude / 発電所: 制御棒のスイッチをドラッグで回す・灯を外す・ドラッグ中の「ガチッ」
- ユーザー「下のランプはいらない」「他と合わせてドラッグでの操作に」「レバーの操作感も合わせて」「ドラッグしたまま動かすと音が鳴らない。安定位置についたらガチッって鳴らして」。
- `js/ctlsw.js`: ばねで戻る形(制御棒、1〜7号機)のつまみは、つかんだだけでは回らず、ほかの切替スイッチと同じ手ごたえ(1 目 44px・85% で隣へ)のドラッグで回る。端に入れている間だけ接点が入る。名前の長押し・つまみのクリック・キーは今までどおり。左右の灯(`.lp`)は廃止。ピストル形は、つかんだまま往復しても真ん中・両端のたびに鳴り、端で接点が入る(前は 2 回目から無音で接点も入らなかった)。切替スイッチは、少し引いて元の目盛へ戻った時も鳴る。
- `js/multiplayer.js`: 参加者のドラッグは参加者の画面で回し、端に入った・戻ったをホストへ送る。試験 `tools/test_drag_sound_browser.js`(新)、`tools/test_mp_setter_browser.js`。
### 2026-12-31(JST)/ Claude / あそび箱: アイコンの木目を板目に描き直し(27 個)
- ユーザー「アイコンの中の木目がだめ」。縦の線を細くしただけの案は「そもそも縦線にひいてるだけやろ」と却下。年輪が山形に流れる板目の見本に「これで全部直して」。
- 木が写るアイコン 27 個を撮り直し(`assets/game-icons/`)。木目は `tools/game_art/wood.py` が作る(かや・つげ・楓・クルミ・紫檀。オークはアプリの元の絵のまま)。**対局画面の木の絵(`assets/table3d/`)は変えていない**。
- ウサギと猟犬は、案A の新しい盤と `cams.js` の位置のまま、木目だけ変えて撮り直した。
- `sw.js` は `asobipcfb-20261231-6`。
- 確認: メニュー(PC 幅・スマホ幅)で 60 個の画像が全部読めること、エラー 0。実機では見ていない。

### 2026-12-31(JST)/ Antigravity(Gemini) / あそび箱: ガイスター(`t3-geister.mjs`)・ドット＆ボックス(`t3-dots.mjs` 案B)の立体盤面を本実装・公開(規則は不変)
- ユーザーの指示: 「まだ更新前のゲーム盤面を更新して」→ 第 1 弾としてガイスター・ドット＆ボックスの見本を提示し、「ガイスターはそれでok」「ペンはいらない」「案B さっさと公開しろ」の指示に沿って本実装・公開。
- **直したこと(`web/pc-firebase/js/boards/t3-geister.mjs`・`t3-dots.mjs`・`t3-ui.js`・`sw.js`)**:
  - **ガイスター(`t3-geister.mjs`)**: オーク机(`P.oakTable`)の上に、紫檀額縁＋真ちゅう細線の 6×6 木製市松盤(明楓・燻しクルミ)、四隅に黒檀＋真ちゅう縁の脱出矢印、左右(スマホ縦は上下)に藍灰フェルト敷きの捕獲トレイ、磁器調立体オバケ駒(正面＝黒い目、背中＝真ちゅう台座の青/赤宝石)を実装。初期配置のクリック/ドラッグ 2 駒入替(交差弧アニメ＋入替候補リング)・通常移動/ドラッグ移動・捕獲時の色公開＆トレイ飛行(`capSeq` で順保持)・脱出可能角の金リング＆脱出アニメ・終局時公開に対応。
  - **ドット＆ボックス(`t3-dots.mjs`・案B)**: オーク机の上に置いたリング綴じ 5mm 方眼ノート(左端に金属ツインリングと綴じ穴・筆記具なし・3×3/4×4/5×5 全サイズ対応)を実装。空き辺ホバーで手番色の下書き点線、線を引くと端からすっと伸びるインク線アニメ＋直前の手の淡い黄色マーカー跡、4 辺囲ったマスに斜線塗り＋頭文字が浮かぶ演出に対応。
  - **登録・キャッシュ**: `t3-ui.js` へ `geister`/`dots` を追加(`?no3d` 時は従来の 2D 盤へフォールバック)、`sw.js` へ `./js/boards/t3-geister.mjs`・`./js/boards/t3-dots.mjs` を追加し `CACHE` を `asobipcfb-20261231-5` に更新。
- **確かめたこと**:
  - `node --check` (`t3-geister.mjs`, `t3-dots.mjs`, `t3-ui.js`, `sw.js`) エラー 0。
  - `tools/table3d/check_partial.cjs`: `geister` **`frames: 32, bad: 0`**、`dots` **`frames: 2, bad: 0`**。
  - Playwright 検証(ページエラー 0): ガイスター(PC Retina 2× 配置入替・配置決定・クリック/ドラッグ移動・捕獲飛行・退出再入場、スマホ縦 `390×844` 上下トレイ)、ドット＆ボックス(PC 4×4 ホバー＆クリック線引き・3×3/5×5 切替、スマホ縦 `390×844`)をスクリーンショット目視確認。
- **確かめていないこと**: 実機(Edge・スマホ実機)での操作感、オンライン対戦／2 人交代(`b.me === 1` 盤反転)での手番切替、公開後の Service Worker キャッシュ切替、`dots.webp` メニューアイコンの方眼ノート化、およびルール動画の差し替え。

### 2026-12-31(JST)/ Antigravity(Gemini) / あそび箱: ウサギと猟犬の立体盤・駒・メニューアイコンを実物木製ボード(案A)へ全面刷新(公開)
- ユーザーの指示: 「ウサギと猟犬のデザインやり直し。気持ち悪いし、重いだけ。本物に合わせろよ。」→ PC実対局画面内の比較見本(案A 紋章入り木製円盤駒 / 案B ろくろ挽き木製ポーン駒)を提示し、「案Aで」→「公開して アイコンもそろえて.2dはまだ・」の指示に沿って本実装・公開。
- **直したこと(`web/pc-firebase/js/boards/t3-hare.mjs`・`assets/game-icons/hare.webp`・`js/art.js`・`sw.js`・`tools/game_art/cams.js`)**:
  - **盤面**: 球体つなぎ人形と四隅の足あと焼印を廃止し、ナインメンズモリスと同格の実物欧州木製ボード仕様へ刷新(オークの机 `P.oakTable`＋紫檀の額縁と真ちゅう細線＋横木目の楓盤＋黒檀/楓の象嵌線＋11 交点の真ちゅう輪＆黒檀皿)。
  - **駒と軽量化**: 猟犬 3 個＝黒檀の木製円盤(真ちゅう輪＋金色の駆ける猟犬シルエット)、ウサギ 1 個＝楓の木製円盤(真ちゅう輪＋濃い焼印調の野ウサギシルエット)へ変更。紋章テクスチャは `T.fineness()` 連動(最大 512px・異方性 16 倍)かつ `Table` インスタンス(`sc.pG`/`sc.pM`)に紐づけて破棄漏れを防止。シーン全体は **93,385 三角 / 44 メッシュ → 9,632 三角 / 25 メッシュ(約 90% 削減)**。
  - **動き・UI・アイコン**: 毎手の首振り・耳揺れ・ぐにゃぐにゃ拡縮・入場ジャンプを廃止し、チェス／モリス同様の持ち上げ置き(`hand`)＋決着時の勝利リングへ簡素化。黒檀の交点皿でも見やすい水色リング＋中心点へ移動候補マークを合わせ、右側プレイヤー欄アイコン(`FACE`)も紋章メダルに統一。あわせて `13286b3` の新3Dスタジオ撮影方式(`tools/game_art/shoot_boards.cjs`＋`cams.js` の `hare` カメラ位置調整＋`pack.py`)で新盤面の `assets/game-icons/hare.webp` を撮り直して全60種と光・質感を揃え、フォールバック SVG(`js/art.js` の `AR.hare`)も新盤面へ統一。`sw.js` の `CACHE` を `asobipcfb-20261231-4` に更新(`?no3d` 2D 盤の `fix.js`・`assets/board/hare.webp` はユーザー指示により未変更)。
- **確かめたこと**:
  - `node --check` (`t3-hare.mjs`, `art.js`, `sw.js`, `tools/game_art/cams.js`) エラー 0、`node tools/table3d/check_partial.cjs hare 4 25 1000x700` **`frames: 46, bad: 0`**。
  - Playwright 検証(ページエラー 0): PC Retina 2× での `9,632` 三角・`437×437:aniso=16` 紋章テクスチャ・クリック選択＆移動＋CPU 応手・ドラッグ移動・対局退出＆再入場・スマホ縦(390×844 DPR2)の描画、および `13286b3` 同期後のメニュー画面(150×150px 表示)で他の新3Dアイコンと並んだ `hare.webp` をスクリーンショット目視確認。
- **確かめていないこと**: 実機(Edge・スマホ実機)での操作感・フレームレート、公開後の Service Worker キャッシュ切替、`?no3d` 2D 盤(`fix.js`・`assets/board/hare.webp`)の差し替え(未着手)、およびルール動画の新盤面への差し替え。

### 2026-12-31(JST)/ Claude / あそび箱: ゲームのアイコン 60 個とスタンプ 28 個を作り直し
- ユーザー「アイコンとスタンプを作り直して。」「ゲームごとのアイコン」。見本(アイコン 12・スタンプ 6)に「この形で全部作って」。
- アイコン: 平らな絵をやめ、アプリの立体の駒・札・盤を同じ光で撮った絵に統一。`assets/game-icons/*.webp`(320px、合計約 1.1MB。前は約 2MB)。
- スタンプ: 丸・ギザギザの地をやめ、筆の線で内容ごとにポーズを描き分けた。`assets/stamps/00〜27.webp`(288px、計約 0.35MB)。`js/art.js` の `STAMPS` は名前だけになった。**名前・順番は前と同じ**(オンラインの番号・《名前》が変わらない)。
- 作り方: `tools/game_art/`(README.md)。古い `tools/build_game_icons.cjs` は、動かすと昔の絵で上書きするので消した。
- `sw.js` は `asobipcfb-20261231-3`(スタンプ 28 枚を FILES に追加)。
- 確認: メニュー(PC 幅・スマホ幅)、60 個と 28 個の画像が全部読めること、エラー 0。オンラインのチャットで実際に送り合う確認はしていない。

### 2026-12-31(JST)/ Antigravity(Gemini) / あそび箱: 立体盤の画質劣化修正・自動段階低下バグ修正・人生すごろく高精細化・`@2x`オフラインフォールバック補完(公開)
- ユーザーの指示: 「本編画質が悪すぎて論外」に対し、Claude の `bed0eea`(4K `sharp()`・`fineness()`・`setStill()`・`@2x.webp`)を 100% 維持した上で、残っていた画質劣化・誤降格・オフラインフォールバック漏れ 4 点を修正。
- **直したこと**:
  1. **自動段階低下 `pace()` の誤判定修正と静止時 SSAO 維持(`js/boards/table3d.mjs`)**: 従来の `pace()` はホバーや単発クリックなど静止中の離散再描画でも `drew && d < 200` をフレーム間隔として記録してしまい、マウスで盤面をなぞるだけで数秒で `lv=4`(`ao: false`・低解像度)へ急落し 3 日間固定されるバグがあった。`wasMore` による連続アニメーション中(`prevMore && more && drew`)のみ計測・しきい値 `gaps >= 30` / `mid > 28ms` / `probe = 12` / `a > b * 1.65`・1 段階ずつ降格へ修正し、`show()`/`leave()` で計測状態をリセット。`KEY` を `asobi-t3lv3` へ更新し旧キー(`asobi-t3lv`/`asobi-t3lv2`)を起動時に自動削除。さらに `lv=4` でも静止時(`cur.still`)は SSAO を有効化し、ズーム用 `snapBase` の撮影も `fast: false` に変更。
  2. **`e730072` で削られていた立体シェーダ・SSAO・17 盤面ジオメトリの品質復元**: `table3d.mjs`(`skin()` の有限差分バンプ法線)・`t3-post.mjs`(20 タップ SSAO と 5×5 2D バイラテラルブラー)・`t3-draw.mjs`(`MAX_SAMPLES` クランプと `cullRect` への SSAO 半径 `aoR` 余白追加)・`t3-parts.mjs`・`life-models.mjs`・ほか立体盤 15 ファイル(`t3-backgammon`/`chess`/`chinese`/`connect`/`dice`/`hare`/`hex`/`hit`/`liars`/`life`/`ludo`/`mancala`/`quarto`/`quoridor`/`stones`)の分割数・`HalfFloatType` 屈折・革の丸縫い目・飾り石影を復元。無劣化の最適化(静的影マップキャッシュ・画面空間カリング・マンカラ差分 `glows()`・人生すごろく紙吹雪キャッシュ・ヒット＆ブロー初期クリック修正 `59cedbf`)はすべて維持。
  3. **人生すごろく盤面・ルーレットの高精細化(`js/boards/t3-life.mjs`)**: `print()` の盤面テクスチャを `T.fineness()` に連動(最大 4096px・Retina 2×で `4096×3087`)・異方性フィルタ 16 倍へ引き上げ、ルーレット盤(`faceCanvas` 最大 1600px)・当たり扇(`drawWedge` 最大 840px)も `T.fineness()` 連動・異方性 16 倍化。
  4. **2D `@2x.webp` オフラインフォールバック補完(`js/boards/nine.js`・`sw.js`)**: `desk.css`/`twelve.css` と同様に、スカルの布(`renderSkull`)を 2 層 `background-image`、バトルシップの海(`bsBoardSvg`)を 1 倍 `<image>`＋`@2x` `<image>` 重ねに変更し、オフラインで `@2x` が取れない場合も SW キャッシュ済みの 1 倍絵が出るようにした。`sw.js` の `CACHE` を `asobipcfb-20261231-2` へ更新。
- **確かめたこと**:
  - 変更した全 22 `.js`/`.mjs` ファイルの `node --check` と `node tools/tests/test_css_no_big_has.mjs` エラー 0。
  - `pace()` ユニットテスト 4 件(60 回ホバー・30 回単発バースト・実低速 GPU 80ms/frame 1 段降格・30Hz 画面誤降格なし)すべて PASS。
  - Playwright 検証(ページエラー 0): 旧キー(`asobi-t3lv`/`asobi-t3lv2`)自動削除と Retina 2×(`1608×1800`)・WQHD(`2220×1440`)・FHD+150%(`1410×1080`)の物理画素一致、35 回ホバー後も `asobi-t3lv3: null`・解像度維持、`lv=4` 静止時 SSAO 動作(`lite` との平均差分 7.80)、人生すごろく `4096×3087` / `1600×1600` (`aniso=16`) と拡大目視、ヒット＆ブロー初期クリック札 10/10 有効、スカル＆バトルシップの `@2x` 遮断オフラインフォールバック目視(`net2x=0` で 1 倍表示)、ライブ描画ルールデモ(リバーシ)起動・閉鎖、および立体 8 ゲーム(`reversi`/`go`/`chess`/`mancala`/`backgammon`/`yacht`/`life`/`shogi`)の `tools/table3d/check_partial.cjs` 全件 `bad: 0`。
- **確かめていないこと**: 実機 GPU(Edge・Mac Retina・スマホ実機)でのフレームレート体感、公開後の Service Worker キャッシュ切替と実オフライン挙動。

### 2026-12-31(JST)/ Claude / あそび箱: 盤面の画質(大きい画面・細かい画面でぼやける)
- ユーザーの指示: 「アソビ箱の盤面全体の画質が悪すぎる」。
- **原因**: 立体の盤(`js/boards/table3d.mjs`)は 1 枚 260 万画素が上限で、WQHD で 9 割、4K(150%)で 6 割の細かさを引き伸ばしていた。「文字と部品の大きさ」125%・150% の広がりも数えていなかった(8 割・7 割弱)。遅いと判定されると最大 80 万画素まで下がり、止まっている間もそのまま 3 日続いた。平らな盤の下地(海図・遺跡・敷物・布)と札は 1800px・240px の絵を引き伸ばしていた。
- **直し**: 立体は画面の画素と同じ細かさ(`sharp()`)で描く。遅い機械で下げるのは**動いている間だけ**で、止まって 0.26 秒後に本来の細かさで描き直す(`setStill`・`rest`)。段の控えは `asobi-t3lv2`(前の控えは使わない)。盤の線・字(`drawn`)も画面に合わせて細かくする(`fineness()`)。
- 2 倍の絵 `*@2x.webp`: 札・海図・遺跡・敷物・デニム・スカルの布(スカルの木の卓は 1 倍のまま。ソフトの描画では時間がかかりすぎた)。道具は `SCALE=2` を付けて動かす(1 倍の出力は前と同じ)。幅 2200px 以上、または幅 1400px 以上で 1.2 倍以上の画面だけで読む(`css/twelve.css`・`css/desk.css` の最後の `@media` と `BOARDART.FINE`)。`sw.js` の FILES には入れない(後ろに 1 倍の絵を重ねてあるので、読めなくても出る)。
- チンチロの器・マンカラの 2D の canvas も、画面での大きさに合わせた。

### 2026-12-31(JST)/ Antigravity(Gemini) / あそび箱: ルール説明のライブ描画化 試作(リバーシ3D・ハーツカード机、公開)
- ユーザーの指示: 「ルール動画を、動画でなく、描画の仕組みを使って容量を大幅に削減することは可能？」「まずは試作してみて。上手く行けばスマホ版でも行けるよね」。
- **方式(本編と完全分離された `?demo=1` iframe 再生 + 宣言的JSON台本、CSP完全準拠・eval不使用)**:
  - 3D代表「リバーシ(6ステップ)」とカード机代表「ハーツ(6ステップ)」を、MP4動画ではなくアプリ本体の盤面描画＋注釈オーバーレイでリアルタイム再生する試作を実装(既存のMP4は試作段階のため未削除。失敗時は自動でMP4 `<video>` へフォールバック)。
  - **容量比較**: 2ゲーム分のMP4 `10.8 MB`(リバーシ 4.1MB + ハーツ 6.7MB)に対し、宣言的データ `js/rule-demo-data.js` は **`14 KB`**(共通再生エンジン `rule-demo-host.js` 7.5KB + `rule-demo-runner.js` 20KB を含めても計 41.5KB、データ単体で約 **99.9%削減**)。
  - **スマホ対応**: `1280×720` の仮想盤面を16:9枠へ滑らか縮小表示しつつ、`window.__t3px` で3D解像度を実機物理画素に自動制限(スマホDPR2で `658×503` 程度に抑えGPU負荷を軽減)。さらに幅520px未満のスマホでは、iframe内の小さい側板字幕を隠して盤面直下にネイティブ文字サイズの字幕欄(`.rs-live-cap`)を表示し、MP4動画以上に読みやすくした。対局中の下引き出しドロワー(`.modal.mp-sheet`)でも動作確認済み。
  - **隔離・安全解放**: `?demo=1` 内では `localStorage`/`sessionStorage`・音・SW登録・`beforeunload`・Firebaseに一切触れず、`modal-pause.js` 連動で一時停止/再開を実現。モーダル閉鎖・ステップ切替・画面遷移時に `T3D.core.destroy()`(WebGL解放)と `worker.terminate()` を確実に実行しリークを防止。
- **変更・追加ファイル**:
  - 新規: `web/pc-firebase/js/rule-demo-data.js`・`rule-demo-runner.js`・`rule-demo-host.js`
  - 変更: `web/pc-firebase/js/boot.js`・`state.js`・`modal-pause.js`・`pwa.js`・`mob-play.js`・`boards/table3d.mjs`・`app.js`・`css/app.css`・`sw.js`(`CACHE` → `asobipcfb-20261230-4`)
- **確かめたこと**:
  - 変更・追加した全11ファイルの `node --check` と `node tools/tests/test_css_no_big_has.mjs` エラー0。
  - Playwright(PC 1280×800・スマホ 390×844 DPR2、ページエラー0):
    - ハーツ全6ステップ(`ended: [0,1,2,3,4,5]`・100.3s)およびリバーシ全6ステップ(`ended: [0,1,2,3,4,5]`・85.2s)の自動送り通し完走・エラー0・MP4フォールバック未発生。
    - 一時停止/再開で進捗バー・盤面アニメが完全停止・復帰すること、ステップ任意切替が高速に動くこと。
    - リバーシ実対局中にルールを開き閉じた後、iframe数0・親対局の `sessionStorage`/`view.moves` が無傷で次の一手をそのまま打てること。
    - スマホ(390×844)のメニュー内ルール(リバーシ)と対局中下ドロワー(ハーツ)で横はみ出し0・外部字幕表示・閉鎖後iframe0、およびPC/スマホ計8枚のスクリーンショット目視確認。
    - 非対象ゲーム(将棋)は従来通り `<video>` で再生されること。
- **確かめていないこと**: 実機(Edge・iPhone Safari・Android Chrome・Android WebView)での初回表示待ち時間と発熱/メモリ体感、公開後のSWキャッシュ切替。

### 2026-12-31 / Antigravity / 発電所シミュレータ(power-sim): Firebase 接続タイムアウトの根本原因(CSP による Long-Polling 遮断＋`previous_websocket_failure` 固着)を修正(公開 2026-12-31)
- なぜ: `141974f` 公開後もユーザー環境で「接続がタイムアウトしました（通信環境を確認してください）」が出る指摘を受け、実 Firebase (`elecsim-921c5`) に対して CSP 有効のまま実機相当検証を実施して根本原因を特定。
- **根本原因**:
  - `index.html`・`rbmk.html`・`manual/index.html` の CSP が `default-src 'self'; script-src 'self' https://www.gstatic.com` となっており、Firebase RTDB SDK の Long-Polling フォールバック(`BrowserPollConnection` が挿入する `https://*.firebasedatabase.app/.lp?...` の `<script>` と切断検知 `<iframe>`)を遮断していた。
  - Firebase SDK は WebSocket 接続開始時に `localStorage["firebase:previous_websocket_failure"] = "true"` を書き込み、正常応答 2 回で消す仕様のため、過去に一度でも WSS が途切れた環境や `localStorage` 制限環境・WSS 制限回線では次回以降 Long-Polling 優先となり、CSP 遮断→再試行ループ→`previous_websocket_failure` が永遠に消えないデッドロック(15秒でタイムアウト)が発生していた。
- **直したこと**:
  - `web/power-sim/index.html`・`web/power-sim/rbmk.html`・`web/power-sim/manual/index.html`: CSP の `script-src` と新設 `frame-src` に `https://*.firebasedatabase.app https://*.firebaseio.com` を追加(`manual/index.html` の `connect-src` も他画面と統一)。
  - `web/power-sim/js/multiplayer.js`:
    - `FirebaseTransport` に `dbOp()` を導入し、RTDB 操作前に `goOnline(db)` で再接続バックオフを即時解除、6.5 秒接続できない場合は `firebase:previous_websocket_failure` を反転して `goOffline`/`goOnline` で WebSocket ↔ Long-Polling を自動切替(旧 CSP キャッシュ残存や拡張機能による片系遮断でも 1 クリックで自己回復)。
    - `connect()` の `authStateReady()` 待機上限を 5 秒化、タイムアウト・ネットワーク・API キー Referer 制限エラー時は `inMemoryPersistence` 再試行へ落とさず即座に日本語エラー化、`setPlayer` にもタイムアウト適用、各段階のタイムアウト文言を操作別に明示、`connectWith` でトランスポート種別不一致を再生成。
  - `web/power-sim/manual/app.js`: `join()` に `goOnline` と 6.5 秒時の経路自動切替を追加。
- **確かめた**:
  - `node -c` で `multiplayer.js`・`menu.js`・`manual/app.js` 構文 OK。
  - Local 2タブ E2E(`test_mp_fixes.py`) 全 12 項目 PASS(0 failures)。
  - 実 Firebase(`elecsim-921c5`)に対する Playwright 検証(CSP 有効・全 15 項目 PASS・テスト部屋残存 0):
    1. `firebase:previous_websocket_failure="true"` 固着状態で公開一覧取得成功(2.99s)・CSP 違反 0・フラグ自動解消を確認。
    2. `WebSocket` 完全遮断(Long-Polling のみ)で公開部屋作成→別コンテキスト公開一覧取得→参加→スマホマニュアル(`manual/`)入室→解散まで CSP 違反 0 で完走。
    3. 旧 CSP＋`previous_websocket_failure="true"` 状態でも 6.5 秒自動切替により初回クリックで WSS 回復(8.74s)。
    4. 通常 WSS でメニュー公開作成→参加→ロール変更→運転開始→`rbmk.html` 遷移前後で匿名 `uid` 維持→スナップショット同期エラー 0→ゲスト操作(`rod-auto`)のホスト操作ログ反映→解散まで完走。
- **確かめていない**: ユーザー実環境(公開後のブラウザ・Windows 版 Electron 等)での最終確認。
### 2026-12-31(JST)/ Claude Code / 発電所シミュレータ: ひとりの運転から部屋への引き継ぎ・マニュアルサイトの部屋番号
- 号機の画面の「マルチ」→「ルームを作成」で、ひとりで運転していた状態と手順書のチェックのまま運転中の部屋になる(ロビーを通らない。`js/multiplayer.js` の `MP.carry`)。
- `manual/`: 部屋番号を端末に残さない(タブの間だけ `sessionStorage`。読み込み直した時だけ使う)。「番号を消す」「部屋番号を消す」を追加。ひとり用の上の帯に「部屋番号」。入ると、読んでいた文書・位置のまま、チェックは部屋の物に加わる。
- 試験: `tools/test_mp_carry_browser.js`(新。Firebase の試験用サーバーと本物の規則)。`database-rules.json` は変えていない。

### 2026-12-31(JST)/ Claude Code / 発電所シミュレータ: 4・6号機のロシア文字の略称を英語の略称に
- なぜ: ユーザーの選択「MCP 式にする」。盤・系統盤・警報・シナリオ・手順書(日英)・手順書の写真。ロシア語の表示は元のまま(js/i18n-page.js の _RUAB が戻す)。
- 対応: ГЦН=MCP、ПГ=SG、БЗОК=MSIV、БРУ-К=TBV、БРУ-А=ADV、АЗ=EP、ПЗ=PP、УПЗ=APP、АРМ=APC、АП=RB、КС=SHR、РС=RR、ПАЗ=HSR、ПЭН・ТПН=FWP、СПОТ=PHRS、ГЕ=HA、СУЗ=CPS、АКНП=NFM、ИД=SRD、ДПЗ=SPND、СВРК=ICIS、ГЗЗ=MGV、СПП=MSR、ТК=MU。新しい文でもこの略称を使う。
- 注意: シナリオの台詞の文が変わったので、声のファイル名(文から決まる)も変わる。録音の前に tools/export_voice_script.js で台本を作り直す(今は hydro.upper-level-sensor の場面が未定で止まる)。1号機の РЗМ・БРУ-К は変えていない。

### 2026-12-31(JST)/ Claude Code / 発電所シミュレータ: 「詳細バグ検出レポート(2026-12-30)」の修正と、4〜7号機の警報手順書 4 枚の追加
- なぜ: ユーザーの指示「これを直して公開して」。
- 計算: 4号機 給水ポンプ全台停止・脱気器/ホットウェル水位の保護。7号機 タービントリップ後の過速度と出口温度。8号機 MFT 後に主蒸気温度が上がり続ける誤り。2号機 燃料の熱容量。4〜7号機は落ち着いた定格の値から始まる(新規 js/plants/rated0.js)。
- 画面: 3号機「APRM 高」の誤点灯、同期検定器の針、周期の ∞、10号機の組ごとの運転台数・貯水の単位(万m³)・「ラフ」→「振動/脈動」、「この条件で始める」で設定窓を閉じる。収支(71-01)の欄を外した(1・2・3・8・9・10号機)。1号機の制御棒引抜阻止は最初から「使用」。
- 音: 4号機 КС を遅く動かした時の駆動音の途切れ(js/sound.js rods。РС の自動の小さい動きでは鳴らさない)。
- 手順書: 「◯秒ごとに◯回押す」を目標値と変化率の書き方に改めた(4・9・10号機)。4〜7号機に GRID_LOST・DG_FAIL・VE_DP・VE_RAD の文書(tools/manual/arpvalve.js grid)。日英とも作り直し。
- 試験: 新規 tools/test_rated0.js。既知の NG(前の版でも同じ): test_mimic_overlap の 5号機「クロスオーバー」、test_rodsw の 3号機 2 件、test_mp_room。test_ramp は時間切れで未完。

### 2026-12-30(JST)/ Antigravity(Gemini) / あそび箱: 再チェック後半レポート対応(バックギャモン・チャイニーズチェッカー初級CPU改善＋人生すごろく再戦検証、公開)
- ユーザーの指示: 直前の3件修正を公開(`59cedbf`)した上で、再チェック後半レポートの未確認・所見項目を調査・修正した(ルドーの `isReady` エラーは `59cedbf` で修正済み、スピードの終了検出はテストドライバ側の要因)。
- **1. バックギャモン初級CPU(`lv === 0`)のバー往復ループ修正(`web/pc-firebase/core/asobi-pc-core.mjs` L3946。規則は不変・Kotlin未再ビルド)**:
  - `Backgammon$brain$lambda` の `case 0` が `simple = true`(`value_0(..., true)`)＋温度 `6.0` を使用していたため、ブロット(孤立駒)のペナルティを一切評価せずヒットばかり優先して両者バー往復・500手超でもベアオフ0(完走 `0/8`)になっていた。
  - `Backgammon$brain$lambda$lambda_0(seat)`(ブロット考慮あり)＋初級向け温度 `4.5`(中級は `2.0`)へ変更し、初級らしいミスを残しつつ自然にベアオフ・決着するように改善。
- **2. チャイニーズチェッカー初級CPU(`lv === 0`)の後退・迷走抑制(`web/pc-firebase/core/asobi-pc-core.mjs` L7384。規則は不変・Kotlin未再ビルド)**:
  - `ChineseCheckers$Companion$brain$lambda` の `case 0` の `softPick` 温度が `1.6`(1マス移動スコア差に対して過大)だったため後退・横移動が頻発し平均331手かかっていたのを、温度 `0.95`(中級は `0.6`)へ調整。
- **3. 他の後半レポート項目**:
  - **チェス・ルドー**: コアAIベンチマークでチェス `lv=0` は `8/8` 完走(`1.17ms/手`)、ルドーは全レベル `375〜386手`(1ターン=サイコロ+移動の2手、`0.01ms/手`)で異常なし。ルドーの `isReady` は `59cedbf` で修正済み。
  - **人生すごろく再戦**: 未確認だった「決着→『もう一度』で再戦→再決着」を実ブラウザで完走検証。
- **キャッシュ・文書**: `web/pc-firebase/sw.js` の `CACHE` を `asobipcfb-20261230-3` に更新、`docs/PORTING_TODO.md`・`docs/CHECKLIST_PENDING.md` を更新。
- **確かめたこと**:
  - `node --check web/pc-firebase/core/asobi-pc-core.mjs` エラー0。
  - コアAIベンチマーク(CPU同士): バックギャモン `lv=0` が完走 `0/8 (500手未完) → 12/12 (平均225.8手・最大328手・0.16ms/手)`、チャイニーズチェッカー `lv=0` が平均 `331.4手 → 175.1手 (最大218手・完走12/12・0.10ms/手)`。
  - Playwright実ブラウザ検証(1280×800・黒い四角監視＋エラー0):
    - 人生すごろく4人CPU: 1戦目完走(86手・46クリック) → 結果モーダル「もう一度」クリック → 2戦目再戦完走(77手・40クリック)、黒い四角0・ページエラー0。
    - バックギャモン(10手)・チャイニーズチェッカー(11手)・ルドー(9手)・チェス(8手): いずれも正常進行・黒い四角0・ページエラー0。
- **確かめていないこと**: 実機(Edge・スマホ実機)での体感確認、公開後のSWキャッシュ切替、および実Firebase接続が必須なマインスイーパー対戦・人狼の実対局。

### 2026-12-30(JST)/ Antigravity(Gemini) / あそび箱: 再チェック所見3件の修正(`isReady`エラー・ヒット＆ブロー開始時クリック不能・コリドール初級遅延、公開)
- ユーザーの指示: 全60ゲーム再チェック中間結果で挙がった3件(`Cannot read properties of undefined (reading 'isReady')`・ヒット＆ブロー開始直後の `SPAN.veil` 残留と実カーソルクリック不能・コリドールの初級CPU遅延)を修正(人生すごろくの黒い四角は更新前データのため直前の公開で修正済み)。
- **1. Three.js `compileAsync` の `isReady` ページエラー修正**:
  - `web/pc-firebase/js/vendor/three.module.js`: `KHR_parallel_shader_compile` 対応ブラウザでの `compileAsync()` 内 `checkMaterialsReady()` に `! program ||` ガードを追加し、`currentProgram` 未生成・破棄済み材質で `undefined.isReady()` が投げられないように修正。
  - `web/pc-firebase/js/boards/table3d.mjs`: `disposeTable(t)` が `prime(t)`(`compileAsync`) 完了前に材質・ジオメトリを破棄すると非同期ポーリングと競合するため、`t.disposed` フラグ＋`t.priming.finally(finishDispose)` で破棄を遅延させ、`prime(t)` 完了時に破棄済みなら `t.ok = true; redraw();` をスキップするよう修正。
- **2. ヒット＆ブロー開始直後のクリック不能(`SPAN.veil` 残留＋3D数字札の `p.cell` 未設定)修正**:
  - `web/pc-firebase/js/app.js`: 対局開始の「対局開始」カットインに `soft: true, _tok: myTok` を付与し(`pointer-events: none`＋最初の手で即消去)、`enterPlay()`/`leavePlay()` で `cut._t`・`.cutting`・`#cutlayer` を確実に掃除。さらに `cut()` の `end()` でフェードアウト開始と同時に `.cutting` を外し、`render()` の `keepCut` 判定から `.out`(退場中)を除外。
  - `web/pc-firebase/js/boards/t3-hit.mjs`: もう一つの根本原因として、`render()` 内の `if (fresh)` 早期 `continue` が手前(123行)で `p.cell = null` にしたまま3D数字札(`tl0..tl9`)のクリック当たり判定 `p.cell = w.cell` を代入せずに抜けていた不具合を修正(初回描画および「アニメーションの省略」ON時の毎描画で実カーソルクリックが一切効かずキーボード入力だけ通る状態だった)。他の全 `t3-*.mjs` 盤面に同パターンが無いことも確認。
- **3. コリドールの進行遅延修正(規則・合法手は100%不変)**:
  - `web/pc-firebase/core/games/quoridor.mjs`:
    - `lv === 0`(初級CPU)が全合法手(壁最大128手 vs コマ移動2〜4手)から一様ランダムに選んでいたため、最初に壁を10枚使い切った上で数百手のランダムウォークになっていた原因を修正(壁15%、コマ移動時は65%で最短前進 `bestAdvance()`・35%でランダム移動)。
    - `legalMovesFor(s)` で各席の基準最短経路 `bfsPath` を1回求め、その経路を遮らない壁候補はBFSを省略する枝刈り(`wallBlocksPath`)を追加し、中級/上級も含め合法手生成を約4倍高速化。
- **キャッシュ・文書**: `web/pc-firebase/sw.js` の `CACHE` を `asobipcfb-20261230-2` に更新、`docs/PORTING_TODO.md`・`docs/CHECKLIST_PENDING.md` を更新。
- **確かめたこと**:
  - 変更した全6 JS/MJSファイルの `node --check` と `node tools/tests/test_css_no_big_has.mjs` がエラー0で通過。
  - `tools/table3d/check_partial.cjs`: `hitblow`(42f)・`quoridor`(30f) とも `bad: 0`。
  - コリドール合法手一致検証(2人/4人・12シード・429局面): 枝刈り版 `legalMoves` と全探索ブルートフォースの壁合法手集合が `mismatches: 0`(100%一致)。AIベンチマーク(各20局): 初級 `平均249.3手(400手上限未完2局)→24.4手(最大44手・未完0)`・中級/上級とも約4.0〜4.1倍高速化(平均手数不変)。
  - Playwright検証(エラー0): ヒット＆ブロー(カットインON 2回＋アニメ省略ON)で開始直後の実カーソルクリック(`1234` 入力→「決定」有効化→手進行)全合格、6ゲーム(`life`/`gogo`/`morris`/`go`/`liarsdice`/`quoridor`)の高速切替で `pageerror: 0`、コリドール初級(CPU手番「短い」)が14手・6.7秒で自然終了。
- **確かめていないこと**: 実機(Edge・Chrome等 `KHR_parallel_shader_compile` 対応GPU・スマホ実機)での最終体感確認、公開後のSWキャッシュ切替。

### 2026-12-30 / Antigravity / 発電所シミュレータ(power-sim): マルチプレイ調査で確定した Firebase・Local 欠陥の全面修正(公開 2026-12-30)
- なぜ: 2026-12-30 マルチプレイ調査報告に対するユーザーの指示「これを直して」。
- **Firebase 経路の信頼性・エラー可視化・共通化(`web/power-sim/js/multiplayer.js`・`web/power-sim/js/menu.js`)**:
  - `FirebaseTransport.connect()` で `authStateReady()` を待ってから `currentUser` 判定・匿名ログインを行うよう修正(画面遷移時の匿名 uid 変化による `resumeSession` 失敗を防止)。
  - `withTimeout`(15秒)を SDK 読み込み・認証・部屋作成/参加/取得・公開一覧取得に適用し、到達不能時に `mpBusy` や「取得中…」で無言固着する欠陥を解消。
  - 公開ルーム登録(`publicRooms`)の無言失敗を廃止し、登録失敗時はロビーへ警告表示＋以後の `syncPublicRoom` で未登録/更新失敗時に必須項目(`roomId`/`hostUid`/`createdAt`)付き `set` で自動再試行。
  - `window.PPSMP.listPublic(trans)` を新設し、メニュー(`js/menu.js`)の重複 `loadFb()`／公開一覧取得を撤去して単一実装へ統一(フォールバック・タイムアウト・連打競合防止 `pubReqSeq`・日本語整形エラー `friendlyNetErr` を共通化)。
  - `watch` / `watchActions` の空エラーコールバック、およびゲスト `pushAction`(`sendActionSafe`)・チャット・引き継ぎメモ・ロール変更・退出/解散/aliveAt の無言失敗を解消し、ログ記録と UI 通知(スロットル付き)を追加。
  - ホストによるゲストのロール変更は 2026-12-28 ユーザー指示の正規機能のため維持。
- **Local 方式の不安定さ・同期エラー修正(`web/power-sim/js/multiplayer.js`・`web/power-sim/js/rbmk-ui.js`)**:
  - `fillSnapFromTemplate` の疎な数値キー配列復元を修正し、`rbmk-ui.js` の `bs.pol[k]` をガードしてゲスト開始直後の `applySnapshot failed: ... reading 'regen'` を解消。
  - `LocalTransport` の公開一覧鮮度判定を `8000ms → 30000ms`、生存判定を `7000ms → 15000ms` に緩和し、`apply` 受信時も `lastHostSeen` を更新して背景タブ遅延による部屋消失・誤引き継ぎ競合を抑制。
  - タブ単位の `sessionStorage`(`pps-mp-sess`)に `name` を保存し、盤面遷移後の `resumeSession` で共有 `localStorage` によるホスト名/ゲスト名の上書き重複を防止。
- **確かめた**:
  - `node -c` で `multiplayer.js`・`menu.js`・`rbmk-ui.js` 構文 OK。
  - Chromium(Playwright)で Firebase 遮断時のエラー日本語整形＆`mpBusy` 復帰、および Local 2タブ E2E(公開ルーム作成→一覧更新→参加→ロール変更→運転開始→盤面遷移後の名前保持→同期エラー0件→時刻同期→解散)全 12 項目 PASS(0 failures)。
- **確かめていない**: 実 Firebase 環境での匿名認証・RTDB Rules 疎通・実機 2 端末同期(この VM 環境は gstatic/Firebase へブラウザ到達不可)。

### 2026-12-30(JST)/ Antigravity(Gemini) / あそび箱: 拡大縮小の滑らか化(3D/2D)と人生すごろく進行不能バグ修正(公開)
- ユーザーの指示: 「拡大縮小も滑らかにしてほしいのと、人生すごろくで進行不能のバグがある」。
- **拡大縮小・移動の滑らか化**:
  - 3D盤面(`js/boards/table3d.mjs`・`t3-draw.mjs`・`t3-post.mjs`・`css/board3d.css`):
    - 拡大・移動中に毎フレーム2048×2048影マップと画面全体SSAOを再描画していたボトルネックを解消(`camOnly` で静的影を再利用＋画面外カリング、`finish(..., fast)` で操作中のSSAOを省略)。
    - さらに操作中(アニメーション非稼働時)は2層GPU合成プレビュー(`.t3bg` と1倍背景 `.t3base` への `translate3d`/`scale`、`.stage.t3on.t3zlive` でクリップ)で60fps描画し、操作停止の約95ms後に1回だけ鮮明な4×MSAA＋フルSSAOのWebGL描画へ無段切替する方式を導入。
    - マウスホイールは指数減衰補間(`stepZoom`、カーソル位置を数学的に無ズレ固定)で滑らかに拡大縮小、`ctrlKey` トラックパッドピンチ・1本指パン・2本指ピンチは1:1追従を維持しつつ `rAF` 集約(`QM9` 準拠)。
  - マインスイーパー(`js/mines.js`): ホイール拡大の指数減衰補間(`stepZoom`・`deltaMode` 正規化)とピンチ/パンの `rAF` 集約を追加(`S.set.reduce`・`ctrlKey` ピンチは即時追従)。
- **人生すごろくの進行不能バグ修正**:
  - `js/boards/life.mjs`:
    1. アニメーション(`st.run`)が次の手(`!same`)で中断された際、特にイベント配列が空(`b.ev = []`：「買わない」「転職しない」「かけない」「やめておく」の5種)の手で `st.pending = true` と `animUntil`(+200秒)が解除されず全ボタンが永久無効化する致命的デッドロックを修正(`!same`・新規対局・`!running && !fresh` 時に必ず解除、`leaveLife` を `window.RENDER.life.leave` に登録)。
    2. 通信対戦のPC画面で `#sidenote` が存在せず「回す」「借用書を返す」「おたすけカード」UIが丸ごと出なくなる進行不能を修正(`A.mob || !document.getElementById('sidenote')` で `#acts` へ描画し `handSheet` でカード使用可能に)。
    3. 「アニメーションの省略」設定時に `SPEED()` が `0.006〜0.015` になることで `Math.max(.2, A.speed)` が `animUntil` を6〜10秒に縮めてしまい、CPUが手番途中で割り込んで進行不能を誘発する不具合を `Math.max(.001, A.speed)` で修正。
    4. `fresh` 判定を `moves === st.moves + 1` に厳密化、`start()` 終了処理の `curA` 参照と `stage.finish/sync` の `try/catch` 保護、`sleep()` の `NaN` ガード、`perk`・`leavePanel` の null ガード、クリック捕捉の重複登録防止と `.lf-panel` 通過対応を追加。
  - `js/app.js`: `enterPlay()`/`leavePlay()`/`render()` 退出時に `animUntil = 0`・`cutBusy = 0` と `window.RENDER.life?.leave?.()` を実行して200秒タイマー残留を防止。`cpuTurn()` 待機ループで `modalPause()` 中に上限カウントを消費しないようにし(非一時停止上限200→600)、`cpuChoose` 例外時は合法手先頭へフォールバックしてCPU停止を防止。
  - `core/games/life.mjs`: 防御的ガード(`job` 候補空時の全プールフォールバックと `jobchange` AIの `p.job >= 0` ガード。通常ルールの挙動は不変)。
- **キャッシュ・文書**: `web/pc-firebase/sw.js` の `CACHE` を `asobipcfb-20261230-1` に更新、`docs/PORTING_TODO.md`・`docs/CHECKLIST_PENDING.md` を更新。
- **確かめたこと**:
  - 変更した全8 JS/MJSファイルの `node --check`、`node tools/tests/test_css_no_big_has.mjs`、`node tools/tests/test_life_core.mjs`(300局・25,758手)すべてエラー0。
  - `tools/table3d/check_partial.cjs`: `life`・`mancala`・`chess`・`reversi`(DPR1)および `life`・`mancala`(DPR2)すべて `bad: 0`。
  - Playwright 検証(エラー0):
    - 3D PC 拡大/移動(`life` 1280×800): ホイール34段階の滑らか補間(カーソルズレ 0.0049)・拡大中/パン中WebGL再描画0回(停止後1回鮮明描画)・`panAvgMs: 208.8→16.5ms`・`panMaxMs: 2051.2→16.8ms`(60fps固定)・拡大中のルーレット当たり判定OK・操作中/停止後の画面比較スクリーンショット目視確認(ズレ・継ぎ目・サイドバーはみ出し無し)。
    - 3D スマホ 2本指ピンチ(`life` 390×844): 倍率 `2.500` の1:1追従・`pinchAvgMs: 14.9ms`・`max 19.0ms`。
    - 2D マインスイーパー: ホイール26段階の滑らか補間＋停止後鮮明レイアウト反映。
    - 人生すごろく回帰テスト: `ev: []` 中断(`Bug #1`)・モーダル中設定変更＋退出後再開始(`Bug #2/#4`)・通信PC `#sidenote` 無しフォールバック(`Bug #3`)すべて合格。
    - 人生すごろく完走テスト: PC 4人CPU＋15手目リロード再開(76手完走)・スマホ 390×844 4人CPU(80手完走)・PC 6人交代(78手完走)・標準設定(カットイン＋カーソル＋アニメ有効 16手連続進行)すべて停止・エラー0。
- **確かめていないこと**: 実機(Edge・iPhone/Android実機)でのピンチ/ホイール操作感、実Firebase上の2端末通信対戦での人生すごろく完走、公開後のキャッシュ切替。


### 2026-12-30(JST)/ Antigravity(Gemini) / あそび箱: 更新済み全ゲーム(3D盤面21種・カード机17種)の動作アニメーション滑らか化(公開・規則は不変)
- ユーザーの指示: 「更新済みのゲームについて、動作時のアニメーションがギガギガなので、めっちゃ滑らかに動くようにして」。見た目(木目・石・ガラス屈折・影・AO・トランプ絵柄)を落とさず、3D描画エンジン・各3D盤面のジオメトリ/CPU処理・カード机のDOMアニメーションを全面的に最適化した(`core/` の規則は一切変更なし)。
- **3D描画エンジン(`t3-draw.mjs`・`t3-post.mjs`・`table3d.mjs`・`t3-parts.mjs`)**:
  - `t3-draw.mjs`: 静的影マップキャッシュ(`updateShadow`・`renderShadowList`・`dropCache`)を導入。静的影キャスターが2.5万三角以上の重い盤面では初回だけ静的影を `sc.rt` に焼き、移動中は `blitFramebuffer`＋動的駒(`sc.dyn`)のみ上書き描画して毎フレームの全盤面影再描画を回避(時間差アニメーションの駒も初回から動的組に含め途中再焼きを防止、2.5万三角未満の軽量盤面は余計な2048×2048転送を省く)。併せて描画矩形(`rects`)外のメッシュをレイヤー0から一時除外する画面空間カリング(`cullRect`/`uncull`)を追加。
  - `t3-post.mjs`: SSAOスパイラルを20→12サンプル化、2D 5×5(25タップ)のブラーを1D水平＋1D垂直の2パス分離バイラテラルブラー(5+5=10タップ、中間 `S.C` ターゲット)に置換、`S.hid` 走査が `cullRect` の非表示メッシュを誤復帰させないようガード追加。
  - `table3d.mjs`・`t3-parts.mjs`: `skin()` 木目シェーダの冗長な `rgrain(rp + dFdx/dFdy)` 2回を `dFdx(rb)/dFdy(rb)` に置換(1pxあたり48回の3Dハッシュ削減)、`marble()` シェーダのオクターブ調整、HiDPI(`k >= 1.45`)時のMSAAを2x化・`LV` 画素上限と自動段階調整(`pace`)の応答改善、`stoneGeo`/`discGeo`/`bowl` の分割数を見た目維持の範囲で軽量化。
- **各3D盤面の軽量化(`t3-mancala`・`t3-dice`・`t3-backgammon`・`t3-chess`・`t3-chinese`・`t3-stones`・`life-models`・`t3-life`・`t3-quarto`・`t3-quoridor`・`t3-hex`・`t3-hare`・`t3-ludo`・`t3-liars`・`t3-connect`・`t3-hit`)**:
  - マンカラ(`t3-mancala.mjs`): `glows()` のCPUレイマーチ・GPU転送を石ごとの差分検知(`vis/x/y/z/flip`)で変化分のみ更新化、`BACK` レンダーターゲットを `UnsignedByteType` 化、石球体・ボウル・リム分割を軽量化。
  - サイコロ/革カップ(`t3-dice.mjs`・`t3-backgammon.mjs`・`t3-liars.mjs`): 176個の `CapsuleGeometry` 縫い目(1カップ約2.7万三角)を見た目同等の `BoxGeometry` に置換、ダイス/カップ分割を軽量化。
  - 碁・五目・リバーシ・モリス・ヘックス(`t3-stones.mjs`・`t3-hex.mjs`): 碁笥・くぼみ内の静止飾り石を低分割ジオメトリ＋`castShadow = false` 化(碁の総三角358K→69K / 影キャスター354K→9.9K、-97%)。
  - その他全3D盤面: チェス/チャイニーズ/人生すごろく(ルーレットブラー20→10タップ＋`fest()`紙吹雪ジオメトリ/材質キャッシュ共有)/クアルト/コリドール/ウサギと猟犬/ルドー/コネクトフォー/ヒット＆ブローの過剰分割を整理(全体で40〜85%三角削減)。
- **カード机・DOMアニメーション(`desk.js`・`fly.js`・`table.js`・`twelve.js`・`extra.js`・`css/desk.css`・`css/app.css`)**:
  - `desk.js` にレイアウト計測キャッシュ(`poseCtx`/`measure`)と読取り先行→書込み一括のバッチ化(`before`/`settle`/`put`/`deal`、`deal` の `DocumentFragment` 一括挿入)、`translate3d`＋参照カウント付き一時 `will-change: transform`(`holdWC`)、キーフレーム補間の緻密化(`N = 14→20`・`deal 10→14`)を導入。
  - `fly.js`・`table.js`・`twelve.js`・`extra.js`: `gather`/`arc`/`route`/`sweep`/`fly`/`flyFromStock`/花札/ブラックジャック/スピード/ソリティアのループ内レイアウト読書き混在(強制同期リフロー)を読取り一括化で解消、`FLY.copy`→`FLY.route` の矩形キャッシュ(`_fly`)と `translate3d` GPU合成を適用。`css/desk.css`・`css/app.css` の一時オーバーレイ(`.lift`/`.deal-card`/`.fly-copy`/`.card-turn`)へ `will-change`・`contain: layout style` を付与(`:has()` 追加なし)。
- **キャッシュ・文書**: `web/pc-firebase/sw.js` の `CACHE` を `asobipcfb-20261229-9` に更新、`docs/PORTING_TODO.md`・`docs/CHECKLIST_PENDING.md` を更新。
- **確かめたこと**:
  - 変更した全25 JS/MJSファイルの `node --check` と `node tools/tests/test_css_no_big_has.mjs` がエラー0で通過。
  - 全21種の3D盤面(`mancala`・`chess`・`checkers`・`reversi`・`go`・`gomoku`・`morris`・`shogi`・`gogo`・`backgammon`・`chinese`・`hex`・`quarto`・`quoridor`・`hitblow`・`liarsdice`・`yacht`・`life`・`ludo`・`hare`・`connect4`)およびHiDPI(`DPR=1.5`/`2` の4盤面8ケース)すべてで `tools/table3d/check_partial.cjs` が `bad: 0`(画素差なし)を通過。
  - HEAD(最適化前) vs 最適化後の同一環境Playwright比較ベンチマーク(PC 1280×800・スマホ 390×844、全38計測でページエラー0):
    - 3D代表値(PC・SwiftShader): 碁 `900→350ms`(2.57×、三角 `-81%`・影 `-97%`)、リバーシ `302→136ms`(2.21×、三角 `-56%`)、ライアーズダイス `395→239ms`(1.65×、三角 `-85%`)、チェス `504→320ms`(1.58×、三角 `-50%`)、マンカラ `847→546ms`(1.55×、三角 `-63%`)、コネクトフォー `573→406ms`(1.41×、三角 `-40%`)、バックギャモン `294→222ms`(1.32×、三角 `-60%`)、ヨット `293→232ms`(1.26×、三角 `-79%`)、クアルト `169→141ms`(1.20×、三角 `-41%`)。スマホ(`390×844` DPR2)もチェス `587→470ms`・リバーシ `133→106ms`・碁 `265→212ms`・人生すごろく `217→192ms` など改善。
    - カード机(PC 11種＋スマホ 6種): `getComputedStyle`・強制リフロー回数を大富豪 `playGcs 902→206 / forced 18→4`(-78%)、スピード `forced 30→4`(-87%)、7ならべ `playGcs 568→129 / forced 21→6`(-71%)、花札 `forced 15→4`(-73%)、ブラックジャック `forced 18→6`(-67%)、ポーカー `playGcs 795→266`(-67%) など大幅削減し、全種で中央値 16.7ms(60fps)を維持。
  - 3D 18盤面＋カード机4盤面のスクリーンショット目視確認で質感・影・ガラス屈折・カード絵柄の劣化や崩れが無いことを確認。
- **確かめていないこと**: 実機GPU(Windows Edge・iPhone/Android実機)でのフレームレート体感とバッテリー消費、公開後のSWキャッシュ切替。

### 2026-12-30(JST)/ Antigravity(Gemini) / あそび箱: ルール動画の更新 第3弾B-1(カード机5ゲーム・28本、公開)
- ユーザーの指示: バッチ3A-2の承認(`OK 進めて`)を受け、`docs/UPDATED_GAMES.md` の ○ ゲームのうちカード机の最初の5種(`hearts`・`war`・`sevens`・`uno`・`oldmaid`)を新カード机・本物トランプ絵柄に合わせて簡潔・分かりやすく録り直した。
- **ルール動画(計28本、すべて 1280×720・実画面録画・`resume()` で指定手数から即時起動・カットインキュー `cutQ` + `turnPending` 完了待ち・コンタクトシート全本目視確認済み)**:
  - ハーツ(`hearts`): `ht-v3-step1..6.mp4`(6本、新カード机・3枚交換の個別3札囲み・♣2開始の0点トリック・♠Q押しつけ+13点・ハートブレイクとハート先出し・13トリック目のラウンド精算)。旧個別札名入りの説明文を汎用・簡潔に刷新、見本 `hearts-rules.html` の旧タイトル「6ニムト」誤記も修正。台本 `tools/rule_video/hearts.cjs`・局面 `hearts-plan.mjs` / `hearts-steps.json`。旧 `ht-step1-v3`・`ht-step2..3`・`ht-v2-step1..6` 削除。
  - 戦争(`war`): `war-v4-step1..5.mp4`(5本、新カード机・山札クリックと獲得札・1段戦争で6枚総取り・山札0枚から獲得札26枚が自動で山札へ戻る実演・52枚全取りの完全勝利)。見本 `war-rules.html` の旧タイトル「6ニムト」誤記も修正。台本 `tools/rule_video/war.cjs`・局面 `war-plan.mjs` / `war-steps.json`。旧 `war-step1-v3`・`war-step2`・`war-step3-v2`・`war-v2-step1..5`・`war-v3-step3` 削除。
  - 7ならべ(`sevens`): `sv-v4-step1..5.mp4`(5本、旧6本のうち「7のとなり」と「列の両はし」をstep2へ統合して簡潔化・パスボタンの回数表示 `0/3→1/3`・CPU 4回目パス失格で8枚が場へ展開・最後の1枚で1位上がり)。台本 `tools/rule_video/sevens.cjs`・局面 `sevens-plan.mjs` / `sevens-steps.json`、見本 `sevens-rules.html`。旧 `sv-step1..3`・`sv-v2-step1,2,4,5,6`・`sv-v3-step3` 削除。
  - Oh, No!(`uno`): `oh-v3-step1..7.mp4`(7本、旧9本のうちスキップ+リバースをstep4、ワイルド+色選択シート++4をstep6に統合して簡潔化・同色→同数字の色変化・引いてPASS・+2で2枚引き＆1回休み・残り2枚「Oh, No!」宣言→余計なCPUカットイン無しで最後の数字札を出し切り勝利)。step1 タイトルの半角 `?` を全角 `？` へ統一。台本 `tools/rule_video/uno.cjs`・局面 `uno-plan.mjs` / `uno-steps.json`、見本 `ohno-rules.html`。旧 `ohno-step1`・`ohno-step2-v2`・`ohno-step3`・`oh-v2-step1..9` 削除。
  - ババ抜き(`oldmaid`): `om-v3-step1..5.mp4`(5本、新カード机・ペア自動捨て・step3 に「手札を混ぜる」シャッフル実演とペア不成立・CPU の最後の1枚を引いて1位上がり・最後の2人でペア上がり＆相手の手札がジョーカーに表返る決着)。見本 `oldmaid-rules.html` の旧タイトル「6ニムト」誤記も修正。台本 `tools/rule_video/oldmaid.cjs`・局面 `oldmaid-plan.mjs` / `oldmaid-steps.json`。旧 `om-step1-v2`・`om-step2..3`・`om-v2-step1..5` 削除。
- **アプリ反映・ツール・文書**: `web/pc-firebase/js/rules-steps.js` を直接更新、`tools/build_rule_steps.cjs` の `REMADE` に5ゲーム追加(および `DOC_FILE` 逆引きで `uno`→`ohno-rules.html` 等の見本ファイル名ズレを修正)、`web/pc-firebase/sw.js` の `CACHE` を `asobipcfb-20261229-8` に更新、`UPDATED_GAMES.md`・`RULE_VIDEO_STATUS.md`・`RULE_VIDEO_GUIDE_FOR_AI.md`・`CHECKLIST_PENDING.md`・`PORTING_TODO.md` を更新。
- **確かめたこと**: 全5台本の `node --check`・`T.cap` 欠字チェック(`ZenMaruGothic-Bold/Black` とも全69文で欠字0)、ドライラン全28ステップと本番録画全28本のコンタクトシート目視確認、`rules-steps.js` 全61ゲーム344本の動画存在確認(欠け0、旧動画47本削除)、ローカルサーバー＋Playwright(PC 1280×800・スマホ 390×844)で上記5ゲームのルール画面・全28本の読込(1280×720)・文面/構成更新・横はみ出し無し・PC自動送り・コンソールエラー0を確認。
- **確かめていないこと**: 実機(Edge・スマホ実機)での動画再生とテンポ感、公開後のキャッシュ切替、およびカード机残り10ゲーム(11項目: バッチ3B-2 `butanoshippo`・`ginrummy`・`vulture`・`takoyaki`・`speed`、バッチ3B-3 `solitaire`/`spider`・`poker`・`holdem`・`blackjack`・`hanafuda`)。

### 2026-12-30(JST)/ Antigravity(Gemini) / あそび箱: ルール動画の更新 第3弾A-2(3D盤面残り5ゲーム・26本、公開)
- ユーザーの指示: バッチ3A-1公開後の継続指示(`一旦公開した上で進んで`)を受け、`docs/UPDATED_GAMES.md` の ○ ゲームのうち残る3D盤面5種(`hex`・`quarto`・`quoridor`・`hitblow`・`liarsdice`)を新3D盤面に合わせて簡潔・分かりやすく録り直した(これで3D盤面の ○ ゲームはすべて完了)。
- **ルール動画(計26本、すべて 1280×720・実画面録画・`resume()` で指定手数から即時起動・コンタクトシート全本目視確認済み)**:
  - ヘックス(`hex`): `hx-v3-step1..5.mp4`(5本、標準 `size=9` の3D寄せ木盤・6近傍つながり・相手の道ふさぎ・曲がった9石チェーンの金枠勝利)。補足文の「動画は7×7の盤」を「標準の9×9の盤」に更新。台本 `tools/rule_video/hex.cjs`・局面 `hex-plan.mjs` / `hex-steps.json`、見本 `hex-rules.html`。旧 `hx-step1..3`・`hx-v2-step1..5` 削除。
  - クアルト(`quarto`): `qt-v3-step1..5.mp4`(5本、新3D寄せ木盤＋藍フェルトくぼみ・手前の丸い台・高い駒3連の危険駒回避・斜め濃い木4連の金枠勝利)。見本 `quarto-rules.html` の旧タイトル「6ニムト」誤記も修正。台本 `tools/rule_video/quarto.cjs`・局面 `quarto-plan.mjs` / `quarto-steps.json`。旧 `qt-step1..3`・`qt-v2-step1..5` 削除。
  - コリドール(`quoridor`): `qd-v3-step1..6.mp4`(6本、旧7本のうち「壁を置く」と「壁で回り道」をstep3に統合して整理・交差NG＋角封鎖NGの赤表示・正面ジャンプ2マス・赤い辺到達の金枠勝利)。step2 文面を「進めるマスに点が出ます」に更新。台本 `tools/rule_video/quoridor.cjs`・局面 `quoridor-plan.mjs` / `quoridor-steps.json`、見本 `quoridor-rules.html`。旧 `qd-step1..3`・`qd-v2-step1..7` 削除。
  - ヒット＆ブロー(`hitblow`): `hb-v3-step1..5.mp4`(5本、新3D木製数字札＋赤白ピン・秘密の数設定・2H1Bヒント・記録からの絞り込み・4ヒット正解→後手最後の1回→秘密の札の3D表返しと勝利カットイン)。step2 文面を「数字の札で4桁をならべ」に更新。台本 `tools/rule_video/hitblow.cjs`・局面 `hitblow-plan.mjs` / `hitblow-steps.json`、見本 `hitblow-rules.html`。旧 `hb-step1..3`・`hb-v2-step1..5` 削除。
  - ライアーズダイス(`liarsdice`): `ld-v3-step1..5.mp4`(5本、新3D革カップ＋ダイス卓・右端の空き木卓への説明配置で宣言履歴と重なり回避・ダウトカットイン後のカップ開封・一致ダイスとワイルド「1」の金色点灯・敗者のダイス転がり落ち演出)。step2 文面を「宣言はふきだしと右の欄に出て」に更新。台本 `tools/rule_video/liarsdice.cjs`・局面 `liarsdice-plan.mjs` / `liarsdice-steps.json`、見本 `liarsdice-rules.html`。旧 `ld-step1..3`・`ld-v2-step1..5` 削除。
- **アプリ反映・文書**: `web/pc-firebase/js/rules-steps.js` を直接更新、`tools/build_rule_steps.cjs` の `REMADE` に5ゲーム追加、`web/pc-firebase/sw.js` の `CACHE` を `asobipcfb-20261229-7` に更新、`UPDATED_GAMES.md`・`RULE_VIDEO_STATUS.md`・`RULE_VIDEO_GUIDE_FOR_AI.md`・`CHECKLIST_PENDING.md`・`PORTING_TODO.md` を更新。
- **確かめたこと**: 全5台本の `node --check`・`T.cap` 欠字チェック(`ZenMaruGothic-Bold/Black` とも欠字0、`曲`・`丸`・`溝` 欠字を事前検出して修正)、ドライラン全26ステップと本番録画全26本のコンタクトシート目視確認、`rules-steps.js` 全61ゲーム347本の動画存在確認(欠け0、旧動画42本削除)、ローカルサーバー＋Playwright(PC 1280×800・スマホ 390×844)で上記5ゲームのルール画面・全26本の読込(1280×720)・文面/構成更新・横はみ出し無し・PC自動送り・コンソールエラー0を確認。
- **確かめていないこと**: 実機(Edge・スマホ実機)での動画再生とテンポ感、公開後のキャッシュ切替、および優先度3Bのカード机15ゲーム(16項目)。

### 2026-12-30(JST)/ Claude Code / 発電所シミュレータ: 4〜7号機の設定器・非常用ディーゼル・排気 HEPA(途中。まだ公開していない時点の記録)
- ユーザーの指示「2.3とその計算と実装を今から始めて。途中までで良い」。
  1. 4〜6号機の配管操作「復水・循環水」に 復水器水位・脱気器水位・脱気器圧力 の設定器、「SG・主蒸気・給水」に 圧力設定(`js/ops47.js` の `condSp`)。計算は `js/bop-common.js`(`hw.set`・`da.set`・`da.pset`、4〜6号機は `daFF`・`hwCtl`)。
  2. 計算だけ(**盤の操作部はまだ無い**): `js/plants/edg47.js`(外部電源喪失 `grid.loss` と ディーゼル `sim.edg`・`edgCmd`・`edgSet`)、`js/plants/hepa47.js`(`sim.vent`・`ventCmd`)。台数・時間のうち推定の物はファイルの頭に書いた。
  3. 試験: `tools/test_edg47.js`、`tools/test_hepa47.js`。
- **残り**: ディーゼルと HEPA の操作部(先に見本の画像を見せる)、警報窓、8号機のディーゼル、マルチ、マニュアル、検査報告書の残りの照合。

### 2026-12-30(JST)/ Claude Code / 発電所シミュレータ: マニュアル(全号機・日英)を今の盤に合わせた(まだ公開していない時点の記録)
- ユーザーの指示「僕の承認が取れたらマニュアルの更新作業を始めるように」(承認「公開してよい」の後)。HTML だけ。**PDF(`docs/*.pdf`)は作っていない**(規則どおり。古いままなので、別の AI が作る時は `tools/manual/build.js <号機>`)。
  1. 制御棒のひねりスイッチ、同期検定の入切、まとめ直したタブの名前に、全部の手順を合わせた。場所の表は `node tools/manual/places-now.js`(盤のタブを変えたら回す)。
  2. 警報処置手順書: 窓の場所を「何番目の窓」で書く(`tools/manual/arppos.js`)。増えた窓の文書を足し、番号を今の並びに振り直した。盤から無くなった窓の説明は外した。
  3. 4〜7号機の運転技術規程に、65-01 と 物理起動・1/M(`tools/manual/ops47.js`。項目は計算側の `BYP_DEF` から取る)。
  4. 操作説明に、保存・読込の窓、起動成功と対処完了の窓、シナリオの選び方。
  5. 盤の写真を全部撮り直した(日英)。使わなくなった番号の写真は消した。
- 試験(`tools/test_manual_*.js`)の窓の枚数・番号を今の盤に合わせた。
- 6号機 核計装の「計数音」の欄が消えていたのを直した(盤の直し。別のコミット)。

### 2026-12-30(JST)/ Antigravity(Gemini) / あそび箱: ルール動画の更新 第3弾A-1(3D盤面5ゲーム・31本、公開)
- ユーザーの指示: 優先度1・2の公開後の継続指示(`すすんでよい`・`一旦公開した上で進んで`)を受け、`docs/UPDATED_GAMES.md` の ○ ゲームのうち3D盤面5種(`gogo`・`gomoku`・`morris`・`chess`・`checkers`)を新3D盤面に合わせて簡潔・分かりやすく録り直した。
- **ルール動画(計31本、すべて 1280×720・実画面録画・`resume()` で指定手数から即時起動・コンタクトシート全本目視確認済み)**:
  - 5五将棋(`gogo`): `gg-v3-step1..6.mp4`(6本、3D 5×5盤＋`STAND[5]` 駒台囲み・二歩の可視化・敵陣1段の成りシート・王手/詰み3手)。step2 文面「行けるマスが光ります」に更新。台本 `tools/rule_video/gogo.cjs`・局面 `gogo-plan.mjs` / `gogo-steps.json`、見本 `gogo-rules.html`。旧 `gg-v2-step1..6` 削除。
  - 五目ならべ(`gomoku`): `gm-v3-step1..5.mp4`(5本、旧6本のうち縦/斜め5並びを統合して簡潔化・四止め・斜め5並びの勝ち・6連「長連」で終わらない実演)。台本 `tools/rule_video/gomoku.cjs`・局面 `gomoku-plan.mjs` / `gomoku-steps.json`、見本 `gomoku-rules.html`。旧 `gm-v2-step1..6` 削除。
  - ナインメンズモリス(`morris`): `mr-v3-step1..7.mp4`(7本、新3D寄せ木盤・手元9個囲み・ミル作成と除去・移動ミル・ミル保護の破線対比・残り3つのジャンプ移動・残り2つ以下で勝利)。台本 `tools/rule_video/morris.cjs`・局面 `morris-plan.mjs` / `morris-steps.json`、見本 `morris-rules.html`。旧 `mr-v2-step1..7` 削除。
  - チェス(`chess`): `ch-v4-step1..7.mp4`(7本、新3D木盤・チェックとチェックメイトを最終7本目へ並べ替え・キャスリング/アンパッサン/プロモーション選択シート＋CHECK/CHECKMATEカットイン回避)。台本 `tools/rule_video/chess.cjs`・局面 `chess-plan.mjs` / `chess-steps.json`、見本 `chess-rules.html`。旧 `ch-v2-step1..7`・`ch-v3-step7` 削除。
  - チェッカー(`checkers`): `ck-v3-step1..6.mp4`(6本、旧7本のうちキングになる・キングの動きをstep5に統合し2枚重ねの成りと後ろ向き連続ジャンプを実演・最後の1つを取って勝利)。台本 `tools/rule_video/checkers.cjs`・局面 `checkers-plan.mjs` / `checkers-steps.json`、見本 `checkers-rules.html`。旧 `ck-v2-step1..7` 削除。
- **アプリ反映・文書**: `web/pc-firebase/js/rules-steps.js` を直接更新、`tools/build_rule_steps.cjs` の `REMADE` に5ゲーム追加、`web/pc-firebase/sw.js` の `CACHE` を `asobipcfb-20261229-6` に更新、`UPDATED_GAMES.md`・`RULE_VIDEO_STATUS.md`・`RULE_VIDEO_GUIDE_FOR_AI.md`・`CHECKLIST_PENDING.md`・`PORTING_TODO.md` を更新。
- **確かめたこと**: 全5台本の `node --check`・`T.cap` 欠字チェック(`ZenMaruGothic-Bold/Black` とも欠字0、`gogo` の `×` 欠字を事前検出して修正)、ドライラン全31ステップと本番録画全31本のコンタクトシート目視確認、`rules-steps.js` 全61ゲーム348本の動画存在確認(欠け0)、ローカルサーバー＋Playwright(PC 1280×800・スマホ 390×844)で上記5ゲームのルール画面・全31本の読込(1280×720)・文面/構成更新・横はみ出し無し・PC自動送り・コンソールエラー0を確認。
- **確かめていないこと**: 実機(Edge・スマホ実機)での動画再生とテンポ感、公開後のキャッシュ切替、および優先度3の残り20ゲーム(21項目: 3D盤面残り5種 `hex`・`quarto`・`quoridor`・`hitblow`・`liarsdice` とカード机15種/16項目)。

### 2026-12-30(JST)/ Claude Code / 発電所シミュレータ: 制御棒をひねりスイッチに・検査報告書の修正(まだ公開していない時点の記録)
- ユーザーの指示「すべての号機で制御棒をひねりスイッチにする」「これの内容も加えて」(検査報告書)。
  1. **制御棒**(1〜7号機): 挿入|保持|引抜 の取っ手つきスイッチ。手を離すとばねで保持へ戻り、棒は止まる(`js/ctlsw.js` の `opt.spring`、場所は `js/ctl-plants.js` の `ROD`)。3号機は 1 回 = 1 ノッチ。元のボタンは隠して残してある(マルチ・試験から押せる)。
  2. **足した操作**: 4〜7号機に 同期検定の入切・励磁の上げ下げ・計数時間・保護回路の除外・1/M の基準と記録・非常用ディーゼルの速度(`js/ops47.js`、`js/genpanel.js`)。全号機に「ブザー止」。保存と読込は番号を選ぶ共通の窓(`js/savewin.js`)。
  3. **直した動き**: 同期検定が切のままでは遮断器が入らない(4〜7号機)。3号機 IRM は運転モードで検出器を引き抜き、定格で 0 %。8号機 給水流量低は火が無くても出る。4・5・6号機に 復水ポンプ停止・ホットウェル水位低・脱気器水位低 の警報窓。10号機は止まっている間 同期検定器の針が動かない。1号機 系統盤の発生蒸気は冷態で 0。
  4. **表示**: 循環水は m³/s、ターニング中の回転数は小数 1 桁、周期 999 s 以上は ∞。
  5. 部品が増えたので、2〜10号機の盤を並べ直した(`*-board.js`)。
- 新しい試験: `tools/test_rodsw_browser.js`(全号機・全部の場所で、回す・戻る・止まる・押せない時)。
- **確かめていないこと**: 音の聴き心地、スマホ実機、マニュアルの更新(ユーザーの承認後に行う)。

### 2026-12-29(JST)/ Antigravity(Gemini) / あそび箱: ルール動画の更新 第2弾(優先度2の6ゲーム・40本、公開)
- ユーザーの指示: 優先度1の承認(`ok`)を受け、`docs/UPDATED_GAMES.md` の ○ ゲームのうち既存台本がある優先度2の6種(新3D盤面4種・新トランプ机2種)を最新盤面に合わせてテンポ良く録り直す。
- **録画基盤の改善**(`tools/rule_video/engine.cjs`・`overlay.js`):
  - `openGame()` で `window.__t3fix = 1` を自動設定し、全3D盤面を最高品質(`lv = 0`)で録画できるようにした。
  - `overlay.js` の `#tut` に `class="padcfg"` を付与し、「駒の一覧」や確認シート表示中に `js/modal-pause.js` が注釈・カーソルの CSS トランジションを一時停止してしまう問題(将棋 step3 で発覚)を解消した。
- **ルール動画(計40本、すべて 1280×720・実画面録画・コンタクトシート確認済み)**:
  - マンカラ(`mancala`): `mc-v4-step1..6.mp4`(6本、3D木盤＋ガラス石・`T3D.core.toRegion` で倉と穴を囲み)、台本 `tools/rule_video/mancala.cjs`、見本 `mancala-rules.html`。旧 `mc-v3-step1`・`mc-v2-step2..6` 削除。
  - ヨット(`yacht`): `ya-v3-step1..7.mp4`(7本、3D革ダイスカップ＋手前のくぼみ対応)、台本 `tools/rule_video/yacht.cjs`、見本 `yacht-rules.html`。step3 文面も「手前のくぼみに移ります」に更新。旧 `ya-v2-step1..7` 削除。
  - リバーシ(`reversi`): `rv-v5-step1..6.mp4`(6本、3D盤面・`resume()`＋`C.matchRecord()` で指定手数から即時再開し step5 の黒自動パスを正確に再現)、台本 `tools/rule_video/reversi.cjs`、見本 `reversi-rules.html`。旧 `rv-v2-step1,2,4,5,6`・`rv-v4-step3` 削除。
  - 将棋(`shogi`): `sh-v3-step1..7.mp4`(7本、3D盤面＋駒台を `T3D.core.toRegion` で囲み、step3「駒の一覧」モーダル上の注釈表示とテンポ短縮)、台本 `tools/rule_video/shogi.cjs`、見本 `shogi-rules.html`。step2 文面も「行けるマスが光ります」に更新。旧 `sh-v2-step1..7` 削除。
  - 大富豪(`daifugo`): `df-v4-step1..8.mp4`(8本、新ワイン色のトランプ机・step3 のカットイン回避・step8 の「札の交換」確認ダイアログ `#dfExOk` 操作対応)、台本 `tools/rule_video/daifugo.cjs`、見本 `daifugo-rules.html`。旧 `df-v2-step1..5,7,8`・`df-v3-step6` 削除。
  - 神経衰弱(`memory`): `mm-v4-step1..6.mp4`(6本、新ネイビーのトランプ机・テンポ改善)、台本 `tools/rule_video/memory.cjs`、見本 `memory-rules.html`。旧 `mm-v3-step1..6`・`mm-step1..3` 削除。
- **アプリ反映・文書**: `web/pc-firebase/js/rules-steps.js` を直接更新、`web/pc-firebase/sw.js` の `CACHE` を `asobipcfb-20261229-5` に更新、`UPDATED_GAMES.md`・`RULE_VIDEO_STATUS.md`・`RULE_VIDEO_GUIDE_FOR_AI.md`・`CHECKLIST_PENDING.md`・`PORTING_TODO.md` を更新。
- **確かめたこと**: 全6台本の `T.cap` / `T.tag` 欠字チェック(`ZenMaruGothic-Bold/Black` とも欠字0)、録画後全40本のコンタクトシート目視確認、`node --check`(`rules-steps.js`・`sw.js`)、`rules-steps.js` 全61ゲーム350本の動画存在確認(欠け0)、ローカルサーバー＋Playwright(PC 1280×800・スマホ 390×844)で上記6ゲームのルール画面・全40本の読込(1280×720)・文面更新・横はみ出し無し・PC自動送り・コンソールエラー0を確認。
- **確かめていないこと**: 実機(Edge・スマホ実機)での動画再生とテンポ感、公開後のキャッシュ切替、および優先度3の残り25ゲーム(26項目)。

### 2026-12-29(JST)/ Antigravity(Gemini) / あそび箱: ルール動画の更新 第1弾(優先度1の5ゲーム・27本)と人生すごろく選択パネル白紙バグ修正(公開)
- ユーザーの指示: `docs/UPDATED_GAMES.md` の ○ ゲームのみ対象に、最新の盤面・操作でルール動画を分かりやすく・無駄に長くならないように作り直す(優先度1から順に)。あわせて、録画中に見つかった人生すごろくの選択パネル白紙バグの修正も承認済み。
- **人生すごろく選択パネル修正**(`web/pc-firebase/js/boards/life.mjs`): `el()` が `<template>` 内の要素をそのまま返し、DOM 挿入前に `o.animate(..., { fill: 'backwards' })` を掛けていたため就職・転職・家購入の `.lf-opt` カードが非表示のまま残っていた。`document.adoptNode` で取り出し、`st.ov.append(e); pop(e);` の後に `animPanel(e, b)` でアニメを掛けるように直した。
- **ルール動画(計27本、すべて 1280×720・実画面録画・コンタクトシート確認済み)**:
  - 人生すごろく(`life`): `lf-v3-step1..7.mp4`(7本)、台本 `tools/rule_video/life.cjs`・局面 `life-plan.mjs` / `life-steps.json`、見本 `docs/mockups/rules-video/life-rules.html`。旧 `lf-step1..3`・`lf-v2-step1..9` 削除。
  - バトルシップ(`battleship`): `bs-v5-step1..5.mp4`(5本、新配置・単発クリック攻撃に対応)、台本 `tools/rule_video/battleship.cjs`、見本 `battleship-rules.html`(旧タイトル「6ニムト」誤記も修正)。旧 `bs-v4-step1..5` 削除。
  - チャイニーズチェッカー(`chinese`): `chx-v2-step1..5.mp4`(5本、新3D盤面)、台本 `tools/rule_video/chinese.cjs`・局面 `chinese-plan.mjs` / `chinese-steps.json`、見本 `chinese-rules.html`。旧 `chx-step1..3` 削除。
  - 碁(`go`): `go-v2-step1..5.mp4`(5本、新3D 9路盤・呼吸点・かたまり取り・着手禁止点・両方パス終局の地表示)、台本 `tools/rule_video/go.cjs`・局面 `go-plan.mjs` / `go-steps.json`、見本 `go-rules.html`。旧 `go-step1..3` 削除。
  - バックギャモン(`backgammon`): `bg-v2-step1..5.mp4`(5本、新3D革ケース盤・振って進む・ヒット/壁・バー復帰・ベアオフ勝利)、台本 `tools/rule_video/backgammon.cjs`・局面 `backgammon-plan.mjs` / `backgammon-steps.json`、見本 `backgammon-rules.html`。旧 `bg-step1..3` 削除。
- **アプリ反映・文書**: `web/pc-firebase/js/rules-steps.js` を直接更新(`battleship` 補足の旧操作文・`backgammon` 補足のボタン表記も最新化)、`tools/build_rule_steps.cjs` の `REMADE` に `life`・`chinese`・`go`・`backgammon` を追加、`web/pc-firebase/sw.js` の `CACHE` を `asobipcfb-20261229-4` に更新、`UPDATED_GAMES.md`・`RULE_VIDEO_STATUS.md`・`RULE_VIDEO_GUIDE_FOR_AI.md`・`CHECKLIST_PENDING.md`・`PORTING_TODO.md` を更新。
- **確かめたこと**: 全27本の欠字チェック(`ZenMaruGothic-Bold/Black` とも欠字0)・録画後の全本コンタクトシート目視、`node --check`(3本)、`node tools/tests/test_life_core.mjs`(300局 OK)、`rules-steps.js` 全61ゲーム350本の存在確認(欠け0)、ローカルサーバー＋Playwright(PC 1280×800・スマホ 390×844)で上記5ゲームのルール画面・全27本の読込(1280×720)・横はみ出し無し・PC自動送り・コンソールエラー0を確認。
- **確かめていないこと**: 実機(Edge・スマホ実機)での動画再生とテンポ感、公開後のキャッシュ切替、および優先度2以降の残り31ゲーム(32項目)。

### 2026-12-29(JST)/ Antigravity(Gemini) / 発電所シミュレータ: 警報音の不具合 3 件修正・同時鳴動制限撤廃・重要警報窓の追加・履歴通知音(⑤ピポッ)の実装
- ユーザーの指示(警報音検証最終レポート 1〜3 修正、4 制限撤廃、5c 重要警報窓の追加、5b 通知音⑤「ピポッ」採用):
  1. **BWR ブザー止→解除→再発生で鳴らない**(`web/power-sim/bwr/index.html`): `ANN.forEach` の直後に `if (almLat.fresh()) buzzerSilenced = false;` を追加し、再発生時にブザー消音を解除するようにした(PWR・汽力・GTCC・水力・RBMK と同じ)。
  2. **駆動ボタン `.mv` 誤警報で実警報が止まる**(`web/power-sim/js/sound.js`): `blinking()` で `e.tagName === 'BUTTON'` を除外し、`drive.js` が駆動中ボタンに付ける `.mv` を警報窓として拾わないようにした。
  3. **4〜7号機 保存→読込で未確認警報が無音のまま**(`web/power-sim/js/put.js`・`bn800`/`candu6`/`vver1200`/`gthtr300` の `*-tabs.js`): `PPPut` に `packSnap` / `loadSnap`（`un` と `prev` の保存・復元）を追加し、スロット保存・読込時に未確認／確認済みの状態を復元するようにした。
  4. **同時鳴動の上限(最大 2 音)と高さ比制限の撤廃**(`web/power-sim/js/sound.js`): `limitAlarms()` を素通しにし、未確認で点滅している警報がすべて同時に鳴るようにした(割れ止めは `almBus` の `limit` が受け持つ)。
  5. **タイル無し重要警報の主操作盤窓追加(5c)**:
     - 2号機 PWR(`web/power-sim/js/pwr-bop.js`): `FUEL_TEMP_HIGH`・`MFP_DAMAGE`・`WATER_HAMMER`・`XE_HIGH`（4 件）
     - 3号機 BWR(`web/power-sim/bwr/index.html`): `ann_vacLo`・`ann_tgTrip`・`ann_msivCl`・`ann_fwpDmg`（4 件）
     - 4〜7号機(`bn800`/`candu6`/`vver1200`/`gthtr300` の `*-ui.js`): `FWP_DAMAGE`（4・5・6号機）、`HTP_DAMAGE`（5号機）、`GCN_DAMAGE`（6号機）、`AMB_HI`（7号機）
     - 8号機 汽力(`web/power-sim/steam/index.html`): `al-tgTrip`・`al-mftTrip`・`al-pmpDmg`・`al-wHam`（4 件）
     - 9号機 GTCC(`web/power-sim/gtcc/index.html`): `alOvsp`・`alSurge`・`alCwpDmg`・`alWHam`（4 件）
     - 10号機 水力(`web/power-sim/hydro/index.html`): `alm-overtop`・`alm-unitTrip`・`alm-emerStop`・`alm-opuLo`（4 件）
     - すべての追加窓に `web/power-sim/js/sound.js` の `ALM_TABLE` で専用警報音を割当。
  6. **履歴のみの軽警報向け DCS 通知音(5b)**(`web/power-sim/js/sound.js`): ⑤「ピポッ」(1046.5Hz 65ms → 1567.98Hz 95ms、`notice()`・350ms クールダウン)を実装。タイル警報が新規に増えていない場面で警報履歴(`#almHistBody` / `.almBody`)またはタイル無しの `SIM710` 警報が増えた時だけ単発で鳴らす。
- **確かめたこと**: 変更 JS 全 11 ファイルの `node --check`、`put.js` の `packSnap`/`loadSnap` 動作試験、ローカルサーバー(`http://localhost:8766/`)＋ブラウザ(1280×800)で PWR・BWR・BN-800・汽力・GTCC・水力の 6 画面について JS/コンソールエラー 0・追加タイルの DOM 存在と盤面収まり(はみ出し・見切れなし)を確認。
- **確かめていないこと**: 実機ブラウザで音を鳴らしての BWR ブザー止再発生・汽力 BFP/IDF 停止・BN-800 保存読込・多重同時鳴動・⑤「ピポッ」通知音の聴感確認、5・6・7号機のブラウザ表示確認。

### 2026-12-29(JST)/ Claude Code / あそび箱: ルドー・ウサギと猟犬・コネクトフォーを作り直した(公開はまだ)
- ユーザーの指示「安っぽくなってきた 手抜くな」「AI独特のプラスチック感を消す方向で」「ルドーから続けて」。これで 8 種(コリドール・クアルト・ヘックス・チャイニーズチェッカー・モリス・ルドー・ウサギ・コネクトフォー)の作り直しが終わり。規則は変えていない。
- **ルドー** `js/boards/t3-ludo.mjs`: 寄せ木と象嵌の盤、ろくろ挽きの木の駒。駒の伸び縮みをやめ、かしいで跳ぶ・着いて揺れる動きに。1 台を渡して遊ぶ時は盤が駒ごと回る(`table3d.mjs` の `piece` に入れ物 `into` を足した)。
- **ウサギと猟犬** `t3-hare.mjs`: 三角 12 枚の寄せ木、四隅に走る猟犬・跳ぶウサギの象嵌、駒は一木彫り。駒は新しい道具 `tools/table3d/carve.py`(形を計算で作り、丸のみの跡を付ける)で作った `assets/table3d/hound.bin`・`hare.bin`。小走り・跳躍・向き直り・決着で倒れる動き。
- **コネクトフォー** `t3-connect.mjs`: 柱・受け皿・背板のある木の台、穴のまわりの線と星の象嵌、真ちゅうの取っ手、円盤の皿。片付けは、底の板が開いて受け皿へすべり出る。
- **確かめたこと**: 3 種とも PC(1280×800)・スマホ縦(390×844)・横(844×390)の画面、動きをコマで、通しの試験(動きあり・なし・軽量・手番交代・スマホ)でエラー無し、通信 2 台で盤が同じ(通信はメモリの中の代わり)、`check_partial.cjs` で違い 0。重さ(4 倍遅くした時の、コマの間の真ん中): ルドー 150 → 133、ウサギ 117 → 133、コネクトフォー 200〜233 → 117 ミリ秒。
- **確かめていないこと**: Edge・実際のスマホ・本物の GPU。

### 2026-12-29(JST)/ Claude Code / あそび箱: 動きの重さを直した(立体の盤・カード。公開)
- ユーザーの指示「アニメーションが重すぎて論外」(立体の盤と作り直したカードの動きを公開した直後)。見た目は変えずに、1 コマごとの仕事を減らした。
- **原因(測って確かめた物)**: (1) 立体の盤は、駒が 1 つ動くだけで、毎コマ 盤・机・影・陰 を画面全体で描き直していた (2) 動きの途中で計算式(シェーダー)と字の絵を作っていて、そこで止まった (3) CSS で大きい入れ物(`.stage`・`.play-screen`・`body` など)に `:has()` を付けていて、札 1 枚・絵の線 1 本が変わるたびに画面全体を計算・塗り直していた (4) 飛ぶ札の影の形を毎コマ動かしていた。
- **直し方**: (1) `js/boards/t3-draw.mjs`(新規): 前のコマから変わった所の四角だけ描く。それでも遅い機械では、動きが終わった時に細かさを 1 段ずつ下げる(`table3d.mjs` の `LV`・`pace`。3 日たつと 1 段戻して試す) (2) `table3d.mjs` の `prime`・`ready`: 設定の画面のうちに用意する。マンカラの彫り字は手の空いた時に先に作る (3) `js/marks.js`(新規): 画面の様子を `h-…` の印で付け、大きい入れ物の `:has()` をやめた (4) `desk.js` の影は濃さだけを変える。
- ついでに直した間違い: Oh, No! などで、相手が引いた札が、山札からでなく手札の中で動いていた(`desk.js` の `settle`)。
- **守ること**: 大きい入れ物に CSS の `:has()` を付けない(試験 `tools/tests/test_css_no_big_has.mjs`)。立体の盤を足す・直したら `node tools/table3d/check_partial.cjs <id>` で、変わった所だけ描いた絵が全部描いた絵と同じかを確かめる。
- **確かめたこと**: 全ゲームを PC(1280×800)とスマホ(390×844)で 14 手ほど進めてエラー無し、立体の盤は軽量・手番交代でも、2 人の通信対戦 17 種で盤がそろうこと(通信はメモリの中の代わり)、規則の試験 `tools/tests/test_*.mjs` 17 本、CSS を前の版に替えても部品の大きさ・色が同じこと(対局の画面と設定・一覧・記録・部屋)、描く機械が下書きを使えない時の戻り道 3 通り。`check_partial.cjs` で立体の盤 21 件とも違い 0(拡大率 125%・150%・175%・3 倍でも 1 件ずつ)
- **確かめていないこと**: Edge・実際のスマホ・本物の GPU での速さ(手元は絵を CPU で描く機械なので、前後を同じ機械で比べた数だけ)。

### 2026-12-29(JST)/ Antigravity(Gemini) / 発電所シミュレータ: スクラム作動中にスクラムボタンを押しても拒否音(ピピピ)が鳴らないように修正
- ユーザーの指示「スクラム操作がピピピってなって受け付けないのはおかしくない？」「スクラム起動中のスクラム操作」。
- `web/power-sim/js/app.js`: 1号機 RBMK で `s.azActive` 中に AZ-5 ボタン(`.azBtnB,.azBtnE,#azBtnC`)へ `setNogo` を付けていたのを外した。
- `web/power-sim/js/ctl-deny.js`: 全号機共通の操作不能音判定から、カバー付き緊急停止・スクラムボタン(`.azguard .azwell>button`)および `#sds2Btn,#upzBtn,#rssBtn` を除外し、スクラム作動中に重ねて押しても注意ビープ(ピピピ)が鳴らないようにした。
- **確かめたこと**: `node --check web/power-sim/js/app.js`・`web/power-sim/js/ctl-deny.js`、全号機のスクラムボタンの `disabled`/`nogo` 条件の確認。
- **確かめていないこと**: 実機ブラウザで音を鳴らしての確認。

### 2026-12-29(JST)/ Antigravity(Gemini) / 発電所シミュレータ: 7セグ窓の「∞」見切れと LED 帯指示計の切れ端・連続変化を修正
- ユーザーの指示「見切れるのを修正して」(周期窓の `∞` が右ベゼルに見切れ)、「また、これが右に切れ端残ってるのがおかしい。セグメントの中で連続的に変化するのもおかしい・」(2〜10号機の LED 帯指示計)。
- **`∞` 見切れ**(`web/power-sim/js/bezel.js`・`web/power-sim/css/bezel.css`): `box()` が `svg.seg7` だけを見ていたため、`∞` など非 7 セグ文字では `--bz-dx` / `--bz-dy` が効かず右の枠に被っていた。非 7 セグ要素の外形も `Range` で測って `.bz-txt` に `--bz-dx` / `--bz-dy` を当て、数字 ⇔ テキスト切替時にも測り直すようにした。
- **LED 帯指示計**(`web/power-sim/js/edgemeter.js`・`web/power-sim/js/needle.js`): 全号機で `needle.js` が `edgemeter.js` より先に読まれるため `st.led` が `false` に固定され、素子スナップが効かず連続変化していた。毎回 `.em` を見て LED 判定するようにし、`edgemeter.js` で 0〜100% を整数個の素子 `nSeg` に等分して `t._sgp`(%) を保存、`needle.js` 側で `%` 単位で素子境界にスナップ(`calc(X% - 1px)` の固定 1px ずれも相殺)＋描画後に即スナップするようにした。
- **確かめたこと**: `node --check` 3 本、ローカルサーバー＋ブラウザで 2号機 PWR・4号機 BN-800 の `∞` 表示（1280×800・1920×1080 で見切れなし）、`.em` 全計器の `0%〜100%` 整数等分と制御棒操作時の素子単位スナップ(コンソールエラー 0)。
- **確かめていないこと**: 3・5〜10号機の全タブ実機確認、Edge・Windows アプリ版(Electron)。

### 2026-12-29(JST)/ Antigravity(Gemini) / 発電所シミュレータ: メニューでトラブルが「なし」「ランダム」の時もシナリオを選べるように修正
- ユーザーの指示「発電所シミュレータについて、メニューからシナリオを選択できないバグがあるので修正して」「シナリオが選択できない状態を選択してる時もシナリオは選べ、決定でそれの状態を選択するようにして」。
- `web/power-sim/js/menu.js`: トラブルが「なし」や「ランダム」の状態でもシナリオ欄(`#cfgScen`)を無効にせず、先頭に未選択表示(`シナリオを選択...` / `Select scenario...`)と全号機共通・この号機のみの候補を常に出すようにした。シナリオを選んで決定(`change`)すると自動でトラブルが「シナリオ」(`state.rbmkTrouble = 'scenario'`)に切り替わり、選んだシナリオとその初期条件が反映される。
- `web/power-sim/css/menu.css`: 未選択表示の文字色(`.cfg-sel-idle`)と、長いシナリオ名で起動設定パネルが横に広がらないように `.dpanel`・`.cfg-gs` に `min-width:0` を足した。
- **確かめたこと**: `node --check web/power-sim/js/menu.js`、`node web/power-sim/tools/test_scenario.js`(すべて ok)、ローカルサーバー(`http://localhost:8766/`)＋ブラウザで「なし」「ランダム」からのシナリオ選択→自動切替(1号機・10号機の揚水初期条件含む)・EN 表示・1280×800 の横幅安定(コンソールエラー 0)。
- **確かめていないこと**: Edge・実機ブラウザ・Windows アプリ版(Electron)での操作。

### 2026-12-29(JST)/ Claude Code / あそび箱: 人生すごろくの作り直し・トランプの机・立体の盤を 11 種追加・机の板(公開)
- ユーザーの指示「マンカラ・人生すごろくの順に直して。人生すごろくは最初から作り直し」「アニメーションもアソビ大全と同じくらい」「安っぽくなってきた 手抜くな」「AI独特のプラスチック感を消す方向で」「背景フローリングだと床に直置きしてるみたい」「節はもっと凝って。ちゃんと資料調べて」「一旦、今終わった部分を公開して」。
- **更新したゲームの一覧は [`docs/UPDATED_GAMES.md`](docs/UPDATED_GAMES.md)**(説明書・ルール動画を作る AI はこれを見る)。
- **人生すごろく**: 規則から作り直した(`core/games/life.mjs`・`life-data.mjs`、画面は `js/boards/life.mjs`・`t3-life.mjs` ほか)。試験 `tools/tests/test_life_core.mjs`。ルールの動画はまだ無く、文だけの説明が出る。
- **立体の盤**: マンカラ・人生すごろく・ヨット・ルドー・ライアーズダイス・ヒット＆ブロー・コネクトフォー・ヘックス・チャイニーズチェッカー・ウサギと猟犬・コリドールを足し、クアルトとモリスを作り直した。サイコロは物理の計算で転がる(`dice-sim.mjs`)。
- **木の見た目**: `table3d.mjs` の `skin` が、木と塗り物の表面(弱いつや・導管のざらつき・色のむら)を全部の盤に付ける。色だけのつるつるの材質を新しく作らない。接する所の陰は `t3-post.mjs`(軽量の設定では無し)。
- **机の板**(`P.oakTable`・`P.darkTable`、素材は `tools/table3d/textures.py` の `slab`): 継ぎ目の無い一枚板。節は絵で描かず、幹と枝の年輪の計算で出す。木目の大きさは `layout` がどの盤でもそろえるので、場面ごとに倍率を書かない。節が字の裏に来る時は `off` でずらす。
- **カードの机**: `js/boards/desk.js`・`css/desk.css`。札の絵は Adrian Kennard(CC0)、木の写真は ambientCG の Wood027・Wood048(CC0)。
- **続き(まだ)**: ルドー・ウサギと猟犬・コネクトフォーの盤をもう一段作り直す → ブロックス・ガイスター・ごいた・ドット＆ボックス・ラミィキューブ・スカル・コヨーテ・ルーレットの動き → 人生すごろくのルール動画 7 本。
- **確かめたこと**: 立体の盤 20 種を PC(1280×800)とスマホ(390×844)で進めてエラー無し(うち 5 種は 省略・軽量・手番交代 でも)、カードのゲーム 17 種も PC とスマホで進めてエラー無し、2 人の通信対戦で盤がそろうこと 15 種(通信はメモリの中の代わり)、人生すごろくを画面で決算まで 1 局と規則の試験 300 局、規則の試験 `tools/tests/test_*.mjs` 16 本
- **確かめていないこと**: Edge・実際のスマホ・本物の回線・パッドの実機。

### 2026-12-29(JST)/ Claude Code / あそび箱: 新しく始める時の「途中の対局があります」などの確認の窓をやめた
- ユーザーの指示「途中のゲームが10個以上あるとき、新しいゲーム開くときに消しますか、の確認は不要」。最初は 10 件の時の窓だけ外し、同じゲームの途中がある時の窓を残したら「消えて無いやん」と言われた。両方とも外した(`js/app.js` の `startGame`)。
- 新しく始めて 1 手指すと、同じゲームの前の続き(無ければ 10 件をこえた、いちばん古い続き)が消える(前と同じ)。続きはメニューの「続きから」で開く。
### 2026-12-29(JST)/ Claude(Duet)/ 発電所シミュレータ: スクラムのカバーの作り直し、全号機の盤・系統盤の並べ直し

- **カバー**(`css/azcover.css`・`css/ctlsw.css`): 黒い角枠に平たい透明の蓋(EAO 61 シリーズのフリップガードの形)。開いても枠の外へ出ない。点灯中も字が読める。
- **盤の詰め方**(`js/board4.js`): 部品の種類ごとに寄せる・余った高さと幅は盤を切り詰める(高さを受け持つのは記録紙と水位計の欄だけ)・押ボタンの面はどこでも 40×40・広い欄のボタンは銘板の真ん中に寄せる。幅いっぱいの表(`.azt` など)がある列は幅を切らない。
- **系統盤**(`js/mimic.js`): 管は全部 6(煙道・風道だけ 10)。`alignValves()` が 1 枚の図の弁の縦横をそろえ、弁か札がほかの字・窓・管に重なる時は動かさない。向きの三角は管の中。下の盤は灯・ボタンを同じ升に並べ、名は銘板に入れる。
- **字を盤の面に直に書かない**(保存枠の日時・凡例・「未対応報告なし」・ペンの名前)。凡例は線図の画面の中へ。
- 7 セグの窓に単位、タブの順は 系統盤 → 記録・保守、水位計は欄の高さに合わせて描く(`js/levels.js`)、8号機の冷態でも換気の音(`js/sound.js`)、2号機の RCP 電流が 0 だったのを直した(`js/fillinst.js`)。

### 2026-12-29(JST)/ Claude(Duet)/ 発電所シミュレータ: 押ボタン・灯・切替スイッチの並びをそろえる、運転モードの切替をピストル形の取っ手に
- `js/board4.js`: `squares()` が押ボタンと灯の組を 2 升の幅で並べる。同じ欄の切替スイッチは同じ幅(`span()`)、調節計どうし・切替スイッチどうしは上の端をそろえる(`arrange()`)。`data-col="k"` の部品は縦 1 列。盤が高さに入りきらない時の 1px の許容を外した(右の盤が画面の外へ出ていた)。
- `js/ctlsw.js`: `PPCtl.sel` の `opt.grip` = ピストル形の取っ手(富士電機 SE-2258 の写真による)。回る動きは丸いつまみと同じ。使う所: 2号機 吸込切替、3号機 原子炉モード・RHR、5・6号機 運転モード、9号機 燃焼モード・SSS、10号機 個別制御・揚水始動方式。ポンプは押ボタンのまま(ユーザーの指示)。
- 10号機 31-10 は黒い表をやめて盤面に置き、1 台 1 列。5・6号機の変化率は単位を銘板へ。3号機 指示計の「主蒸気 流量」「給水 温度」の重なりを直した。
- 残り: ロシア語の 1号機 35-01「ОСН. КЛ.」が板の端に付く。マニュアルの画面写真は古い盤のまま。

### 2026-12-28(JST)/ Claude Code / 発電所シミュレータ: 公開後に来た指摘 18 件(暴れ・音・マルチ・マニュアル・制御棒・盤の部品)を全 10 号機で直した
- **表・針・7 セグの暴れ**: 諸元一覧などの表は `PPPut.tbl` と列の幅を決めた `colgroup`、同期検定器は `PPDial.sync`。7 セグは値の 0.8 % までの往復をすぐには描かない(`js/seg.js` の `show`)。4〜6号機の周期・対数率は時定数 2 秒のろ波。測る試験: `test_steady_all_browser`・`test_needles_browser`・`test_table_steady_browser`・`test_meter_digit_browser`(針と 7 セグの値)。隠れた読み上げの字 `.seg7sr` でなく、描いてある桁を見ること。
- **運転音**: 電動機ごとに回っている間ずっと鳴る(`js/sound.js` の `motors`、回っている物は `PPDrive.runs`)。7号機の送風機は「起動」1 回で 4 台が順に(`_fanSeq`)、4〜6号機の給水ポンプは 1 台ずつ(`fwOn[3]`)。`step` の中では、回り上がりの途中の台は `js/drive.js` の仕掛けで「停止」に見える。
- **読込**: 前の運転の途中のポンプ・弁・電動機が残ってトリップしていた → `PPDrive.restore` と `sim._mb` を捨てる(`test_load_clean`)。
- **マルチの初期状態**: 部屋の初期条件(`mpIc`)で始まる。4〜7号機の参加者は `init` がボタンの `click()` で止められていた → `onclick()` を直に呼ぶ。
- **制御棒**: 押している間だけ動く(`js/rodhold.js`)。動作音を全号機に。**警報**: 確認するまで窓と音を残す(`PPPut.latch`)。**トリップの押ボタン**は作動中に点く。
- **盤**: 調節計と同じ物を切り替えるつまみ・ボタンを消した(`test_dup_auto_browser`。10号機の AFC も)。意味の無い灯を消した。遮断器の持ち手が 13px 下がっていたのは、部品の class `.pk` が `css/pack.css` とぶつかったため → `.pps-pk`。
- **公開前の試験で見つけて直した物**(2026-12-29): 4号機の主蒸気安全弁が全開/全閉だけで 15〜16 MPa を 1 秒ごとに往復(圧力に応じた開きに)、6号機の ГЦН を 1 台止めた瞬間に流量が 78 % へ飛ぶ・ГЕ 隔離弁が一瞬で動く、マルチの参加者の盤で確認済みの警報がまた鳴る(`PPPut.remoteUn`)、部屋を作った直後に号機を選ぶと誤りになる、5号機「1次系・タービン」の右の欄が画面の外へ出る(`test_board_right_browser`)、4・6号機の表の 7 セグが小さい。
- **マニュアル**: 「確かめる」だけの曖昧な行を無くした(`tools/manual/say.js`・`test_manual_vague`)。マニュアルサイトに「次のページ」と、部屋番号なしのひとり用。

### 2026-12-29(JST)/ Claude(予定の作業)/ 発電所シミュレータ: 起動成功・対処完了のウィンドウと、メニューでシナリオを選ぶ(公開はまだ)
- ユーザーの指示(12/28 21:12)「定格出力に達したら起動成功のダイアログを出して、メニューに戻るか継続するかの選択を」「メニューでシナリオを選択できるように。その場合定格運転状態でスタート。全号機共通のやつと、その号機のみのもの」「対処完了で同様にダイアログを」。
- **起動成功**(`js/startok.js`、全 10 号機のページで scenwin.js の後に読む): 出力の無い初期条件(`START`: 冷態・高温待機・高温零出力・揚水の待機)から始め、発電機出力が表 `GOAL` 以上を 60 秒(模擬時間)保ったら 1 回だけ出す。`GOAL` は起動・停止手順書の終わりの出力(2号機 約 1,050、3号機 約 1,060、4号機 約 850、10号機 1,800 MW など、定格より低い号機がある)より少し下。手順書の出力を変えたら `GOAL` も直す(`tools/test_startok.js`)。定格・部分負荷・揚水から始めた時、シナリオの最中、マルチプレイのゲストでは出さない。選ぶのは「メニューに戻る」(`#menuBtn` を押す)と「継続する」。設定と同じ `PPSWin` の窓。
- **対処完了**: `js/scenwin.js` で結果が成功の時、振り返りの窓の上に同じ形で出す(`PPSStartOK.done(題)`)。
- **メニュー**(`js/menu.js`): トラブルの下に「シナリオ」の選ぶ欄を常に置き(トラブルが「シナリオ」の時だけ選べる)、「全号機共通」「この号機のみ」に分けて名前で選ぶ。URL は `trouble=scenario&scen=<id>&ic=<シナリオの初期条件>`。初期条件の表はシナリオの初期条件の行だけ選ばれ、ほかは選べない。号機のページは `scen` があれば設定の窓を開かずにすぐ始める(1号機の `trouble-ui.js` の決め打ちのシナリオは、`scen` がある時は動かさない)。
- **シナリオ**: 共通 `common.load-follow`(給電指令で 80% に下げて戻す。出典 OECD/NEA 2011・IAEA NP-T-3.23。指令は盤で運転員が入れる)、10号機 `hydro.upper-level-sensor`(Taum Sauk 2005 型。上池 96% の定格揚水から、水位計が 15% 低く指示)。`scenario.js`: `demand` に `frac`・`rampPctMin`、信号 `gen.frac`、揚水の `hyd.pumping`・`hyd.overtop`・`hyd.damBreach`・初めの水位 `env.upperLevelPct`。JSON に `sources`(出典)。試験は `tools/test_scenario.js` の終わり。
- **確かめたこと**: node の試験、ブラウザ(Chromium)でメニューの欄・URL・自動で始まる・3 号機の起動成功(出力を書き換えて)・定格では出ない・対処完了の窓。**確かめていないこと**: マルチプレイ、保存・読込、英露の窓の見た目、実際に冷態から定格まで運転しての確認。

### 2026-12-28(JST)/ Claude Code / あそび箱: 将棋・チェス・リバーシ・クアルトなど 10 種を立体の盤に、取られる動き・被り・バトルシップの操作を作り直し(作業ブランチ。公開はまだ)
- ユーザーの指示「リバーシをリアルに・将棋を綺麗な3Dに・駒がとられる動きを作り直す・被りの修正(画像以外も)・クアルトの3Dをやり直し・バトルシップの操作を全面見直し・チェスもブラッシュアップ」「妙にリアルな3D調でなく、アソビ大全を見て、一切妥協せず本格的に」。
- **立体の盤**(`js/boards/table3d.mjs`・`t3-*.mjs`。START_HERE の表): 1 枚の canvas(`.stage` の一番後ろ)を使い回し、卓・畳・布まで画面いっぱいに描く。置く・取る・成る・裏返る動きは 1 つの駒が本当に動く(消えて出直さない)。押す所は透明なボタン `T.hit`(鍵盤・読み上げ・通信のカーソル用。`pointer-events:none`)で、実際の押し・運びは盤が場所から決める。使えない時は自動で前の平らな盤(`?no3d` でも出せる)。
- **守ること**: 動く長さは `A.anim(ms)` で知らせる(中で速さが掛かるので、掛ける前の値を渡す)。立体の入れ物のクラスは `t3view`(`t3` はラミィキューブの札の色と同じ名前で、ずれた)。向き・大きさが変わると `turned()` が描き直す。
- **取られる動き**: 平らな盤とカードは共通の `js/boards/fly.js`(`FLY`)。持ち上がる → 弧で飛ぶ → 着いて小さく弾む。
- **バトルシップの操作**(`js/boards/nine.js`): 配置は 5 隻を並べた状態から始まり、運ぶと動く・押すとその場で回る・「並べ直す」・「決定」。運んでいる間は置かれるマスに枠が出て、置けない所では近くの置ける所に付く。攻撃は、マウスは乗せると照準・1 回押すと撃つ。指はなぞって狙い、「発射」か同じマスをもう一度押して撃つ。相手の番の間も狙っておける。鍵盤(矢印・Enter・R)とパッドでも同じ。
- **被り**: 全 52 ゲーム × PC 5 種・スマホ 4 種の大きさで、字と字・字とボタン・枠からのはみ出しを機械で調べ、絵で確かめて直した。機械で残る物は、札の重ね並べ・枠の測り方による見かけだけの物。
- **将棋の駒の絵**(`assets/board/koma-*.webp`。スマホの持ち駒・駒の一覧): 立体の駒と同じ形で作り直した(`tools/board_art/items.mjs` が `t3-shogi.mjs` を読む)。
- **確かめたこと**: 立体の盤の操作(5五将棋を除く 9 種。押す・運ぶ・待った・鍵盤・大きさの変更・別のゲームへ)、2 人の通信対戦で盤がそろうこと(9 種+バトルシップ。通信はメモリの中の代わり)、クアルトの試験 5 つ、規則の試験 18 本。
- **確かめていないこと**: Edge・実際のスマホ・本物の回線・パッドの実機。古い試験 `check_firebase_ui.py`・`check_records_ui.py` と `test_security_hardening.py` の人狼(2 人で始めるので、今の 3 人以上の決まりで止まる)は、この変更の前から止まっている。
- **ルール動画が古くなった**: 立体の 10 種、バトルシップの操作(2・3 本目)、取られる動きを変えたゲーム。録り直していない。

### 2026-12-28(JST)/ Claude Code / 発電所シミュレータ: 操作 1 つで出力が急に落ちるのを直し、Windows アプリ版に今までの修正を入れた
- ほかの AI の「出力急変チェック」(確定 14 件・候補 7 件)を 1 件ずつ計算で再現して直した。原因は、①保護が棒を一気に入れていた(4号機 АП・1号機 AZ-1 → 目標を決めた速さで下げる)②盤の「熱出力」が中性子の出力そのものだった(4〜7・2号機 → 燃料から冷却材へ移る熱)③蒸気が炉と同時に減っていた(4・5号機 → SG の水の熱容量の遅れ)④真空破壊弁で 10 秒ほどで真空が無くなっていた(全号機 → 時定数 120 秒)⑤弁・速度の動きが速すぎた(4号機 主蒸気元弁・3号機 再循環と棒 1 ノッチ 約 10 秒、8号機 バイパス弁 手動 40 秒、7号機 主 He 隔離弁 30 秒)。
- 1号機は AZ-1 の後、制御棒が自動に替わって 60 % を保つ(手動のままだと 0 % まで沈んだ)。`sim.autoReq` を `js/app.js` が見る。
- 急なのが正しいので残した物: トリップ・緊急停止・遮断器の開放、2・6号機の主蒸気隔離弁(5 秒で閉まる弁)、3号機 ADS、5号機のステップバックと 6号機の УПЗ(棒を落とす保護)、9号機の燃料ガス元弁(1 軸なので ST も一緒に止まる)。
- 見張りの試験 `tools/test_power_step.js`(操作から 2 秒・10 秒の落ち方)。直す前の計算では 18 件 NG になる。
- ほかに直した物: 4〜7号機の保存の枠で、日付が隣の枠にかぶって「読込」が押せなかった。初めて開いた人に、名前を聞く窓がメニューと盤で 2 回出ていた。手順書(日英の HTML)の秒数。PDF は作り直していない(古い所は `docs/CHECKLIST_PENDING.md`)。
- **Windows アプリ版 `windows/power-sim/`**(Electron。2026-12-24 に作業ブランチで作った物を取り込んだ)。`web/power-sim/` をそのまま読むので、ブラウザ版を直して組み立て直せば同じになる。版は 1.1.0。Linux では wine があれば exe まで作れる(README)。本物の Windows ではまだ動かしていない。

### 2026-12-28(JST)/ Claude Code / あそび箱 `web/pc-firebase/`: 軽量化(規則・見た目・操作は変えない)
- ユーザーの指示「あそび箱が重いから軽量化して」。10Mbps・往復 80ms・CPU 1/4 の条件で、開いてメニューが出るまで 9.97 秒 → 1.52 秒。
- **一番の原因**: `index.html` に CSP の meta があると Chromium は先読みをせず、60 個の `<script>` を 1 つずつ順番に読んでいた。`defer` を付けて同時に読む(実行は書いた順)。**`defer` を外さない。新しい `<script>` にも付ける**。`type="module"` は最後に置く(前と同じく、ほかが全部動いた後に動く)。
- メニューの一覧は `js/catalog.js`(`node tools/build_catalog.mjs`。core の `catalogJson` を変えたら動かす。`--check` でずれを調べる)。core の読み込み(1.7MB)を待たない。core が読めたら比べて、違えば差し替える。
- 画面側の core(`mainCore`)・Firebase・ルールの文(`rules-steps.js`)・飾りの書体は、画面が出て手が空いてから読む(`app.js` の `whenIdle`・`coreReady`)。`mainCore` を通信以外で使う時は、先に `await coreReady`。`index.html` に `rules-steps.js` を戻さない。
- 書体: 画面で使う字だけの `fonts/*-Core.woff2`・`css/fonts-split.css`(`tools/build_split_fonts.py`)。無い漢字はもとの書体から読む。字の形・幅・行の高さは同じ。
- アイコン 4 つ(人狼・クアルト・ペグ・坊主めくり)が 512〜823px で最大 554KB だった → ほかと同じ 320px(12〜27KB)。
- 毎フレーム回っていた処理(`bunyo.js`・`falling-fx.js`)は、使う時だけ回す。人生すごろくの光・胸毛の体と汗は、約 11〜20 回/秒の細かい段で動かす(CPU 時間 約 1/4)。
- オフライン用の保存(`sw.js`): 公開の時に `tools/build_hashes.cjs` が中身の一覧 `hashes.json` を作り(コミットしない)、開くたびに一覧だけを確かめて、変わったファイルだけを取る。保存の版を替えた時の取り直しは 19MB → 変わった分だけ。一覧が無い時は前と同じ動き。
- 確かめたこと(Chromium): 主な画面と全ゲームを、乱数をそろえて前の版と画素で比べて同じ(動きが続くスライド・ぶにょぶにょ・パクリス・ルーレットは、前の版どうしでも違うので動作で確認。縮めたアイコンは細部だけ違う)。規則などの試験 20 本、オフライン、直した物がすぐ出るか、2 人の部屋(通信は代わりの部品)。**Edge・本物の Firebase・実際のスマホでは見ていない**。`check_firebase_ui.py`・`check_records_ui.py` は、直す前の版でも同じ行で止まる(今の画面と合っていない)。

### 2026-12-28(JST)/ Claude Code / 発電所シミュレータ: 運転員の声の台本に、声の指定・状況・雰囲気・手順を入れた。録音の切り分けの道具
- ユーザーの指示「computer use で AI Studio を動かして音声生成したいので、声の指定とか、状況、雰囲気も台本に詳細に組み込んで」。台本は `web/power-sim/docs/voice/script.html`(同じ中身の表が `jobs.json`。どちらも `node web/power-sim/tools/export_voice_script.js` が作る)。1 枚のカード = 1 つの録音 = シナリオ 1 つ。「保存した名前」を書くと緑になり、途中から続けられる。運転指令の運転士の台本は別のセッションが同じ日に作った物を使う。
- 場面・雰囲気・話し方・日英露の読みは `web/power-sim/tools/voice_direct.js`。シナリオ・文を足して場面や読みが無いと、書き出しが止まる。
- AI Studio(Gemini 3.8 TTS)の決まり: 読む文はそのまま声になるので指示を入れない。**話し方(Style)は短い 1 行**(Google の説明: 人物・場面・演出の注意を並べた長い指示は、声が途中で変わる一番多い原因。初めは長い文にしていて、公開の前に直した)。間は `<long pause>`。AI Studio の実際の画面・声は見ていない。
- 録音の切り分け(運転指令も同じ道具): `python3 tools/voice/split.py <jobs.json か batches.json> 録音のフォルダ 出すフォルダ [記録.tsv]`(行の数だけ切れない録音は「作り直す」に出る)。試験 `tools/voice/test_split.py`。本物の録音ではまだ試していない。
- computer use はブラウザを見るだけで、押す・打つができない。AI Studio は Claude in Chrome などブラウザ用の道具で動かす。

### 2026-12-28(JST)/ Claude Code / 運転指令シミュレータ: 運転士の声の台本に、声・場面・雰囲気を入れた
- ユーザーは computer use で AI Studio を動かして作る。`web/rail-sim/docs/voice/operator.txt`(操作する AI に渡す手順と全文)を足し、`script.html` も組ごとに 声・場面・雰囲気・話し方・読む文 にした。どちらも `tools/voice_script.js` が作る(直に書き換えない)。
- 本番 15 組(A は場面ごとに 5 組)+試し 3 組。部品 249 個は前と同じ。文を足したら `SCENE` にも場面を足す(無いと止まる)。
- 今の型(Gemini 3.8 Flash TTS)は本文をそのまま読むので、指示は本文に書かず Style の欄へ短く入れる。間は `<long pause>`(Google の説明による。AI Studio の実際の画面・音ではまだ確かめていない)。

### 2026-12-28(JST)/ Claude Code / 発電所シミュレータ: マルチのホストが、ほかの人のロールを替えられるようにした
- ユーザーの指示「ホストはほかプレイヤーのロール変えれるように」。ロビーの枠と、盤の上の「MP 番号」の引き出しの一覧で選ぶ。運転中も替えられる(途中で参加した見学の人を操作員にできる)。Firebase の規則の貼り直しは要らない。仕組みは `web/power-sim/docs/DESIGN-multiplayer.md` §6。
- 運転中は `state.phase` が一瞬 `lobby` になる。`phase` を直接見る所を足す時は、`roleSet.p` がある間は運転中として扱う(`js/multiplayer.js` の `onState`)。
- 一緒に直した物: 参加者が盤を押すたびにホストの引き出しが閉じ、その操作が盤に届かなかった(画面で起こした操作を「外を押した」と数えていた)。
- 試験: `tools/test_mp_role_browser.js`(本物の規則を試験用サーバーに入れる)。

### 2026-12-28(JST)/ Claude Code / 運転指令シミュレータ: マルチの画面を作り直した
- 前の画面は「UI として論外」と言われた。1 画面に用事は 1 つ(「部屋を作る」/「部屋に入る」)、進む所はいつも下の大きいボタン 1 つ(作る・入る・着任)にした。
- **名前の欄はマルチの画面に置かない**(ユーザーの指示)。「設定」に 1 回だけ入れる。入れていない人は「指令員」「指令員2」。
- 一覧は 8 秒ごとに自分で読み直す(「更新」のボタンは無い)。行を押すと番号の欄に入る。

### 2026-12-28(JST)/ Claude Code / 運転指令シミュレータ: Firebase を鉄道だけの新しいプロジェクトに分けた
- 接続先を `railwaysim-6d61f` にした(`web/rail-sim/js/firebase-config.js`)。発電所(`elecsim-921c5`)には触らない。規則も railsim の節だけで、**発電所のコンソールには貼らない**(発電所の規則が消える)。
- 規則は貼ってもらい済み。本番のデータベースで、断るべき書き込み・読み取りの 20 項目と、2 人のマルチ(作る・入る・操作・伝言・時計・ホストの引き継ぎ)を確かめた。
- 規則で守れない所: 部屋の番号は 4 桁なので、番号を当てれば「一覧に出さない」部屋にも入れる。名前は自分で付けるだけなので、なりすませる。大量に書いて無料の枠を使い切るいたずらは止められない(料金は Spark なのでかからない)。
- 名札や盤の字が選択できて、ブラウザの検索の小窓がかぶさっていた → 選択できないようにした(打つ欄・部屋の番号・伝言は選べる。`test_misc.js` で確かめる)。
- `test_mp.js cut` は約 105 秒かかる。100 秒の時間切れを付けると「引き継ぎ」で落ちたように見える。

### 2026-12-27(JST)/ Claude Code / 運転指令シミュレータ: 再チェックのレポート(265 単位)で挙がった所を直した
- 直した: 新大阪の軌道回路「undefined右T」→「引4左T」。折返し専用の番線(その向きの出発信号機が無い。西明石・姫路の上本線など)に手動の進路で入れた列車が、信号機の無いまま発車・通過していた → 必ず止まり、運転士が指示を求め、「進路なし」の警報が出る(途中打切りで折返せる)。手回しが終わる前に PRC に戻せた → 「〇号 手回し中です」と断る。列車メニューの見出しの折返し、JR・山陽の信号機名の見切れ、Esc で設定・引継書が閉じない、運転中の読み直しの確かめ、警報の「他」を押すと次の 7 件。
- 確かめて不具合でなかった: `RailNo.woff2`・山陽の OM の画像 7 枚の 404(公開ページで全部 200)。EOP-KB-04 の割出し(手順どおりにそろえれば 3 路線とも出ない。転てつ器の向きが 1 つでも違うと出る)。EOP-KB-01 の「西宮北口 折返し」が出ない(1 号線からは大阪方へ出られない。手順書に注記を足した)。
- 足した検査: `test_crank.js`(EOP-04 の手順)・`test_noexit.js`・`test_misc.js`。

### 2026-12-27(JST)/ Claude Code / 発電所シミュレータ: 外部の再チェックの指摘を 1 件ずつ確かめ、本当に起きる物を直した
- 始めの状態: 2号機は、定格で始めた直後に蒸気ダンプが開いて中性子束 103.7%・引抜阻止の警報が出ていた(基準温度が決まる前の 1 刻み。`js/pwr-bop.js`)。4〜6号機は、加減弁・給水弁の初期の開度が定格とずれていて出力が一度跳ねた(`js/plants/engine-*.js`)。弁の動きを遅くすると初期値のずれが表に出る。動く時間を変えたら、各初期条件で始めて数分の出力と警報を見る。
- 9号機「可能出力」: 気温ごとに計算を回して測った最大出力の表(`gtcc/index.html` の `AVAIL`)から出す。エンジンの出力・制限を変えたら測り直す。
- スマホの系統盤: 図を幅でなく高さに合わせ、横は指で送る(倍率は `js/mimic.js` の `PPMimic.fitK`、高さは `css/mimic.css` の終わり)。新しい図も `fitK` を使う。
- マニュアルのサイト: 7 列の警報窓の表(1・5号機)がスマホの幅に入る(`.t.am8`)。
- ほか: 4〜7号機のメニューの「マルチプレイ対応」、書体のライセンス、空きの枠の「読込」、盤に無い欄 72-01 の誤り(2・3・8〜10号機)、音のファイルが取れない時の誤り。
- 不具合ではなかった物: 10号機の入口弁(吸出し管ゲートが全開になるまで開かない)、5号機 SDC(1 次系の圧力・温度が下がるまで開かない)、4号機の加減弁(タービンを復帰するまで開かない)、7号機 SCS・遮断器。

### 2026-12-27(JST)/ Claude Code / 発電所シミュレータ: 一瞬で起動・停止・開閉する機器を全 10 号機で無くした。7 セグの一番下の桁の往復を抑えた
- 指摘「ポンプの起動音が、ほぼ止まっているときから流量が動き始めるのは不自然。音に合わせて」「瞬間で起動するのは例外なく絶対NG」「全部見直せ」。流量・圧力・真空・負荷は、台数(運転 1/停止 0)でなく回転・開きの割合で計算する。計算は `RF(入れ物, 名前)`(`js/drive.js` の `PPDrive.f`、0〜1)、表に無い物は `go(今, 行き先, 1刻み, 上がる秒, 下がる秒)`。1号機は `js/rbmk-bop.js` の `_spdF`。停止した後も惰性の間は流れが残る。
- 画面の式も同じ。「運転 ? 値 : 0」と書かず `値 * fr('cw1', 運転)`(`PPDrive.fr`。`getState().fr`、4〜6号機は `PPDrive.fr(M)`)。マルチの参加者には、ホストが途中の割合を `vars._fr` で送る。ポンプごとの流量は、全体を回転の割合で分ける。
- 一瞬のままでよい物: 遮断器を開いた時の発電機出力・電動機の電流、設定値・指令・残り時間・台数の表示。
- 一緒に直した物: 2・3号機のスクラムで、落ち始めの 0.1 秒で制御棒の価値の半分が入っていた(棒の先が炉心の端にある間は効きが小さい曲線に)/8号機の所内消費が発電停止で 0 になっていた/10号機の水撃/9号機で GT 並列後に保持回転数 2100 が「並列中」と断られ、手順書どおり進めなかった。
- 7 セグ: 1.2 秒たたないうちに一番下の桁が 1 つだけ逆へ戻る変化は描かない(`js/seg.js` の `show`。読み上げ用の字は今の値)。
- 試験: `tools/test_ramp.js`(計算だけ・速い)、`tools/test_ramp_browser.js 号機 [--screen] [--part 1/4]`(全部のボタンを押し、0.1 秒ごとに見る。`--screen` は画面に出ている数字)。機器・窓を足したら両方を回す。

### 2026-12-27(JST)/ Claude Code / 運転指令シミュレータ: Firebase のマルチプレイ、警報のチャタリングと音を直した
- ユーザーの指示「発電所シミュレータと同様にfirebaseでのマルチプレイを実装して」「警報が短時間でついたりなったり、チャタリングみたいなのはやめて」「警報音の組み合わせは、最初送った資料を参考にして。今は不協和音みたい」。
- 警報: 待ちの警報は 60 秒続いてから出し、なくなって 60 秒続いてから消す。風の規制は、基準未満が 10 分続いてから解除。音は録音の 2 音(2400・1960Hz)とその 1 オクターブ下だけにし、呼出音と警報は重ねず順番に鳴らす(鳴らす長さと繰り返しは推測)。
- マルチ: 始めの画面の「マルチ」と、盤の「連絡」。同じ Firebase プロジェクトの `railsim/`。状態は配らず、時刻と操作の順番だけをホストが配り、全員が同じ計算をする(種と操作で完全に決まる)。計算に乱数や時計を足す時は `w.rnd` と `w.il.now` だけを使い、`Math.random`・`Date` を使わない。新しい操作は `js/cmd.js` の表に足す。
- **規則はコンソールに `web/rail-sim/database-rules.json` の全文を貼るまで効かない**(貼るまでマルチは「通信の規則で断られました」)。発電所側の規則を変えた時は `python3 web/rail-sim/tools/build_rules.py` で作り直して、こちらの全文を貼る(発電所の規則だけを貼ると railsim が消える)。
- 確かめた物: 本物の規則を入れたエミュレータと 2〜3 人のブラウザで `test_mp.js` の 6 種、`test_mp_look.js` 3 路線、計算の検査 71・56・47 件。本番の Firebase ではまだ試していない。


### 2026-12-27(JST)/ Claude Code / 発電所シミュレータ: 手順書(全 10 号機)の場所を「タブ › 欄」の名前に、抜けていた弁の操作と熱い車室の昇速を加えた
- 指摘「53-01の弁、とあるが非常に分かりにくい」「弁の番号書いてるけど意味なくね？」。原稿は番号(53-01)のまま、組む時に `tools/manual/places.js` が `places.json`(番号 → タブ・欄、日英)で「給水・タービン › 昇速制御」に替える。盤の番号・欄の名前を変えたら `places.json` も直す。試験は `places.back` で番号に戻して今までどおり盤と比べる。
- 指摘「別タブなのにまとめられても」→ 1 行 1 か所の操作に分けた。「КЭН・ПЭН の入口弁・出口弁の記述が無い」→ 1号機の ПЭН-1〜3、КЭН-1・2、P-1〜8 の入口弁・出口弁、2号機の MFP-B の弁を加えた。名前だけの行は「を確かめる。」で終える(`build.js` の `chk`)。
- 指摘「280℃くらいあったので温度を待つ意味が無い」→ 車室がもう熱い時(止めて間もない熱間の起動)は、保持回転数で待つ行を省く分岐を 1・2・3・9号機に入れた(8号機は前からある)。冷態からは約 40 ℃ で始まり、待つ意味がある。計算は変えていない。
- 試験 `tools/test_manual_places.js`(番号の残り・場所の表・日英の数・1 行 1 か所)。組み直しは `node tools/manual/build.js <号機> --html` と `--en`(付けないと PDF も作る)。

### 2026-12-27(JST)/ Claude Code / 発電所シミュレータ: 記録計をマルチの全員で同じに、系統盤の記録計に線が出ないのを直した
- 依頼「記録計で出してる表示も全プレイヤー共通で同期して」。選んだ項目は部屋の `state/rec`(ホストだけが書く。操作員は `kind:"rec"` で頼む、見学は見るだけ)。線は `state/recH` でホストの記録を配り、全員が入れ替える(運転の開始・人の出入り・初期条件の変更の時だけ。約 3〜80 KB)。作りは `js/multiplayer.js` の `recTick` の上の説明。Firebase の規則の貼り直しは要らない。新しい記録計は、記録の配列を `window.PPRecs` に名前を付けて置き、選択の印は `data-mtrend`・`data-trend`・`data-atrend`・`data-pen` のどれかを付ければ共有される。
- 指摘「みきれて意味ない」(31-29)。系統盤の記録計(`js/mimic.js` の `Recorder`、全 10 号機)は、間隔を最後の点から測っていて、その点を毎回書き替えるので、いつまでも 1 点のままで線が出なかった。1 つ前の点から測る。
- 試験 `tools/test_mp_recorder_browser.js`(全 10 号機)。

### 2026-12-27(JST)/ Claude Code / 発電所シミュレータ: 盤の書体で「束」などの線の集まる所が黒くつぶれるのを直した
- 指摘「このフォントおかしくね」(束)。盤面フォント Power Panel Maru の内角の丸め(半径 42)が、払いと縦線の間まで埋めていた。`tools/font/open_inner.py` で漢字・かな 3,100 字の内角だけを小さい丸みで作り直し、v3 にした(線端・外角・字幅・英数字は同じ。ファイルは約半分)。`css/font.css` の頭の説明文は、直すと Meiban に変わるので触らない。

### 2026-12-27(JST)/ Claude Code / 発電所シミュレータ: 1号機の LOG FLUX などの目盛の数字のずれを直した
- 指摘「ここおかしくない？気持ち悪い」(LOG FLUX)。帯の下に別に並べた数字が、帯の目盛の線と最大 5px ずれていた。核計装の起動・中間・出力レンジも同じ。`js/edgemeter.js` で、数字を帯の中の大目盛の真上に描く(`.logsc`・`.nsc` は数字の元としてだけ使い、見せない)。

### 2026-12-27(JST)/ Claude Code / 発電所シミュレータ: マルチの参加者が設定器を押すと 2 倍動くのを直した
- 依頼「参加者が出力設定をいじるとバグる」。1号機: 設定器は押した瞬間に送る(`mastation.js`)のに、離した時の click でもう 1 回送っていた(0.5% が 1%、5% が 10%)。`multiplayer.js` の `setupIntercept` で離した時の分を送らない。
- 2〜10号機: 「押した」「離した」を別々に送っていたので、離した知らせが遅れるとホストで押しっぱなしになった。参加者の側で 1 目ずつ数えて送る(`spDown`、`mp-plant.js` の `tap`)。
- 1号機の「押している間だけ動く」弁・制御棒は、参加者では動いていなかった(離した時の 1 回分だけ)。`RbmkAct` で送る。押したまま参加者が切れた時は、ホストが離した事にする(`MP.holdBy`)。
- 試験 `tools/test_mp_setter_browser.js`(全 10 号機)。

### 2026-12-27(JST)/ Claude Duet / 発電所シミュレータ 全10基: 欄を番号順に、×100、マルチの音とカーソル、環境音、1号機の起動の手順
- 盤の欄を計器番号の順に並べ直した(js/*-board.js。スマホの order は前のまま)。配管操作の横メーターを主操作盤と同じ形に(js/mimic.js `strip` → `.mm-em`)。調節弁の並びも番号順。
- 模擬速度 ×100。1 こまを ceil(倍率/20) に分けて計算するので、刻みは ×20 と同じ。
- マルチ: カーソルは画面の大きさが違っても同じ計器の上に出る(`anchorOf` が盤の地でも一番近い計器を基準にする)。
- 環境音(機械室・発電機)は回転数と動いているポンプに合わせる。冷態でタービンの音が鳴り続けていた。
- 切替スイッチ(js/ctlsw.js): 名前を押すとその位置へ、つまみは左右へ 1 つずつ。端で止まる(前は巡回)。
- 1号機: 主蒸気隔離弁が開き切った後に開度が上下して灯が高速で点滅していた(rbmk-bop.js `_msStep`)。「保持」は棒が止まっている間点く。出力設定は 上げ・下げ の 2 個。物理起動は 1〜3号機とも「切」で始まる。
- 「作業 依頼」「警報 確認」は見出しの列から出し、銘板付きの押ボタンにした。
- 手順書: OP-RBMK-03 は「自動」を中性子束 0.5 % で先に押す(4 % から 45 秒遅れると AZ-5 になっていた。tools/test_rbmk_op03.js)。起動率 0.4 dpm・保持点の待ち方、計数時間の番号 11-24。初めから済んでいる操作は「確かめる」。×100。日英の HTML と PDF。盤の写真は撮り直していない。

### 2026-12-27(JST)/ Claude Code / 発電所シミュレータ: 断られた(ピピピ)時は、回す切替スイッチを回さない
- 依頼「ロータリスイッチ、ピピピってなっても回せてしまう」。先につまみを回してから元のボタンを押していた。元のボタンを先に押し、注意音(`pps-deny`)が鳴ったら回さない(手で回した後なら元の位置へ戻る)。参加者(マルチ)はホストに断られたら 2.5 秒で戻る。`js/ctlsw.js` の `press`。並列中の保持回転数は、音も無く勝手に戻っていたので断るようにした(`bop-common.js`)。試験 `tools/test_ctlsw_deny_browser.js`(全 10 号機・162 個)。

### 2026-12-27(JST)/ Claude Code / 発電所シミュレータ: スマホのマニュアルで「戻る」と目次の一番下へ飛ぶのを直した
- 指を離した後の惰性の送りが、目次に替わった後も続いて一番下まで送っていた。替えた直後の 1 秒は、指が触れるまで元の位置に留める(`manual/app.js` の `hold`)。読み直した後など位置を覚えていない時は、読んでいた文書の所を出す。試験は `test_manual_phone_browser.js` の「戻る」(惰性はまね。iPhone の実機では未確認)。

### 2026-12-27(JST)/ Claude Code / 発電所シミュレータ: 周期のグラフ、計数音、ほかの人の操作の音
- 依頼「ここのグラフ欠陥じゃない？」(1号機の記録計の「周期」)。周期は無限大をまたぐので、±200 s の直線の目盛では線が端から飛び出して途切れていた。**周期計と同じ逆数の目盛**(まん中が ∞、上の縁 +20 s、下の縁 −20 s)にした。4号機も同じ(`inv`。`js/mimic.js`・`js/app.js`・`js/rbmk-ui.js`・`bn800-tabs.js`)。
- 依頼「中性子束 0.1% を超えたあたりから音がやんだ」。計数音を範囲の上限で切っていた。検出器が生きている間は上限の速さで鳴り続け、運転員が「検出器」を切にするまで止まらない(高圧を切る・引き抜く物は今までどおり止まる)。範囲を超えた出力から始めた時は、はじめから切。
- 依頼「ほかプレイヤーの音がくぐもって聞こえる」。押ボタンの「カチッ」が押した本人にしか鳴らず、ほかの人には低い音だけが届いていた。操作の記録の `uid` に `~p`・`~r`・`~b` を付け、受け取った人の所でも同じ音を鳴らす(`multiplayer.js` の `sndKind`・`opSounds`)。

### 2026-12-27(JST)/ Claude Code / 発電所シミュレータ: 手順書のチェックの共有を作り直した(運転を始める前も共有)
- 依頼「マニュアル全然共有、同期されない」「他の同時に開いてるプレイヤーと同期という意味」。前の直しは**運転中の盤だけ**で、部屋のロビー(メニューの「マニュアル」)で付けた印は誰にも届いていなかった。人ごとに別の号機の手順書が開いていたのも原因。
- 置き場を部屋の `state/man` の 1 か所にし、ロビー・運転中・PC・スマホで同じ道を通す(`js/multiplayer.js`・`js/manuals.js`・`manual/app.js`)。規則の貼り直しは要らない。メニューの「マニュアル」は部屋の号機を開く。タブを閉じたホストが番号で入り直すと盤へ戻る。公開の直後に古い部品のまま動く人を無くす `js/fresh.js`。
- 試験: `tools/test_manual_pc_browser.js`(`SCN=lobby・reload・reopen・takeover・late・english`)・`test_manual_phone_browser.js`・`test_fresh_browser.js`。手元の試験用サーバーでの確認で、本物の Firebase では未確認。
### 2026-12-27(JST)/ Claude Code / 運転指令シミュレータ: 運転士の声の台本(AI Studio 用)
- ユーザーの希望「今後は AI studio で運転士の音声を追加したい」→「運転士の台本を作る」。文を部品(249 個)に分けて録り、つないで鳴らす。`js/voice.js`(文 → 部品の並び・読み)、`tools/voice_script.js`(台本を作る。読めない言葉があれば止まる)、`docs/voice/script.html`(貼る文。1 人 12 組+試し 1 組)、`docs/voice/batches.json`(録音を切り分ける時の順番)。
- まだ画面からは鳴らない(`index.html` に `js/voice.js` を入れていない)。次は、試しの音声をもらって切り分け・つなぎを確かめ、`js/sound.js` につなぐ。声の無い文は今のブラウザの声のまま。信号機の番号(1R など)と「了解」の返事は読まない。

### 2026-12-27(JST)/ Claude Code / 運転指令シミュレータ: 音を増やし、路線は一覧で選ぶ形に。JRの盤の途切れを直した
- `js/sound.js` を書き直した: 指令電話・防災情報・システムの呼出音、警報の重さで違う音、警報の発生・消滅、受け付けない操作、室内の音、無線・電話の読み上げ(ブラウザの日本語の声。「了解」で終わる返事は読まない。時計が 2 倍以下の時だけ)。設定に「指令電話の呼出音」「無線・電話の読み上げ」「室内の音」。指令所の実物の音の資料は無く、列車無線のほかは推測。
- `js/menu.js`: 路線は右の「説明」の一覧で選ぶ(地図は押せない)。地図は約 1.1 秒かけて動く。
- `js/board-jr.js`・`layout-jrkobe.js`: 西明石で本線の段が変わり、線が切れていた(3 段の折り返しをやめた時の残り)。上り内側の高さを全駅でそろえ、西明石の先もまっすぐ続くようにした。新しい検査 `tools/check_wall.js`(ほかの線・枠につながらない線の端を探す)。
- 長い警報の文が欄の端で切れていたのを直した(3 路線の全信号機 1062 件で切れ 0)。字を足したので `tools/build_font.py` で書体を作り直した。
- 山陽新幹線の転てつ器の不転換: 残り 32 台を朝夕 64 件で通し、53 台すべて済み。初めに NG が 2 件出たが、どちらも検査の側の誤り(手回しの返事を待つ間に列車を通した/その転てつ器を通る列車が来ない時の判定)で、計算と手順書は直していない。


### 2026-12-27(JST)/ Claude Code / 発電所シミュレータ: 手順書のチェックが、見学・途中参加の人から共有されないのを直した
- なぜ: ユーザーの報告「マニュアルのチェックが他プレイヤーと共有されない」。見学の人(途中から入った人・役を選んでいない人は全員)が付けたチェックは、権限外として送っていなかった。前の試験は PC 1 台とスマホだけで、PC どうしを見ていなかった。
- 直し方(`js/multiplayer.js` の `manPress`・`manSend`・`manBack`): だれでも付けられる。届くまで送り直す。部屋につながり終わる前に付けた分も後で届く。Firebase の規則はそのまま。
- 試験: 新規 `tools/test_manual_pc_browser.js`(PC 4 台。1・2・4・5・8・9号機)。本物の Firebase では未確認。
### 2026-12-27(JST)/ Claude Code / 運転指令シミュレータ: 山陽新幹線の異常時の手順を朝夕ラッシュで通した
- 新しい検査 `tools/test_manual_sanyo.js`(EOP 01〜13 を、計算の中で手順書どおりに操作する。`HOUR=17 node tools/test_manual_sanyo.js body 1`)。朝(7・7時半・8時)60 件、夕(17・17時半・18時)60 件とも NG 0。転てつ器の不転換は、朝夕と乱数を替えて、53 台のうち 21 台で通した(残り 32 台は次の版で通した)。`test_all_sanyo.sh` に 11 件足した。
- 手順書の直し: 03(支障)は途中で打ち切らず待たせる(打ち切ると帰りの列車まで番線をふさぎ、夕は最大 119〜143 分 → 直した後 54〜63 分)。08(車両故障)は下りを岡山で打ち切らない。13 は引上線の車両の受持ちを変えない。07 は、落ちた軌道回路の転てつ器が動かない時の番線変更と、越えて止まった列車を先に動かすことを足した。
- 計算の直し: `js/world.js` 8 両の列車は停止限界の約 200 m 手前に止まるので、ホームから「確認扱い」で出られなかった(車内信号の路線だけ 320 m まで認める)。`js/ops.js` 番線変更で、次に入る引上線へ行けない番線を選べないようにした。

### 2026-12-27(JST)/ Claude Code / 発電所シミュレータ: スマホ用マニュアルのチェックが付かないのを直した。1号機の手順書の誤り
- なぜ: ユーザーの報告「マニュアルサイトが使い物にならない。チェックが通らない。」。前の作りは `manreq` という新しい置き場に書くので、Firebase の規則を貼り直すまで全部断られ、付けた印が消えていた。
- 直し方: 規則が前から認めている書き方だけを使う(見学者の席を借りて、カーソルで頼む)。**規則の貼り直しは要らない**。`database-rules.json` は 12/23 の版と同じ中身に戻した。印は届く前でも端末に残り、運転前でも付けられる。詳しくは `web/power-sim/docs/DESIGN-multiplayer.md` の「スマホのマニュアル」。
- 1号機 OP-RBMK-01 の「脱塩器 A の入口弁を開く」の期待する状態を「使用」→「開」(日英。HTML だけ)。全号機の手順書で、弁の開閉と期待する状態の食い違いを見て、ほかには無かった。
- 試験: `tools/test_manual_phone_browser.js`(運転前・連打・PC が閉じている時を足した)。本物の Firebase・実機のスマホでは未確認。`tools/test_mp_delta_browser.js` は、カーソルの `.vw` が無くなっていて前の版でも途中で止まる(未修正)。

### 2026-12-27(JST)/ Claude Code / 運転指令シミュレータ: JRの盤を1本にして横に送る、盤に「設定」「メニュー」、時計の速さ、夕ラッシュ
- `js/board-jr.js`: 3 段の折り返しをやめ、大阪—姫路を 1 本の長い盤(約 1.8 倍の大きさ)に。引く・ホイール・下の全線の縮小図で送る。警報を押すと、その駅へ動く。`board.at` を持つ盤だけ `#room.long`(盤が低く、下の 2 画面が広い)。阪急・山陽新幹線の盤は元のまま。
- 画面 2 の帯の右端に「設定」「メニュー」(`#set`・`#quit`)。メニューは引継書を出してから戻る(「続ける」「メニューへ」)。通告の「次の指令員」の欄は消した。
- 時計の速さ(停止・1・2・5・10 倍)は設定の中だけ(ユーザーの指示)。盤の画面には置かない。着任のたびに停止は 1 倍に戻し、ブラウザには残さない。設定の欄は `js/conf.js` の `RS.confPanel` を始めの画面と共用。
- JRの異常時の手順を夕ラッシュ(17時・17時半・18時)の 32 件で通し、NG 0。`tools/test_all_jr.sh` に 4 件足した。取扱書(3 路線の OM・OP)と遊び方の絵を作り直した。

### 2026-12-27(JST)/ Claude / 運転指令シミュレータ `web/rail-sim/`: 3 つ目の路線、山陽新幹線(新大阪—岡山)を足した
- ユーザーの指示「新幹線の路線を実装したい」「この形で実装して」(盤の見本を見せた後)。盤は、ユーザーが送った総合指令所の写真 3 枚に合わせた。
- 新しい物: `js/net-sanyo.js`・`plan-sanyo.js`・`board-sanyo.js`、`docs/sanyo/`(取扱書 5 冊・遊び方の絵)、`tools/manual/sanyo/`、`tools/test_sanyo.js`・`test_ui_sanyo.js`・`test_all_sanyo.sh`。
- 共通の計算に足した物: 車内信号(`L.atc`)、き電・停電・地震(`L.feed`)、徐行の速さなどを路線ごとに変える `L.rule`。阪急・JR神戸線は今までどおり(検査で確かめた)。詳しくは `web/rail-sim/README.md`。
- 推測で置いた値と略した所は `web/rail-sim/REFERENCES.md`。夜の保守間合いと確認車は入れていない。
- 地図 `js/map-kansai.js` は岡山まで広げた。路線ごとの範囲は `js/lines.js` の `view`。

### 2026-12-27(JST)/ Claude Code / 運転指令シミュレータ: JRの異常時の手順を朝ラッシュで通し、01・06 を直した
- 01 人身事故: 打ち切る駅は大阪—西明石に限る(加古川で打ち切ると帰りの発車まで約2時間、本線をふさいだ)。帰りの列車がその駅を出るのが、着いてから 1 時間半より後の列車は打ち切らない(芦屋・灘で番線を 2 時間以上ふさいだ)。60 分に縮めると別の 1 件が詰まり、「折返し変更」で早い列車に替えると、その列車のもとの車両が余って多くの件が詰まった。
- 06 車両故障: 姫路より先へ行く列車はそのまま運転、姫路の番線は 7・8 のうち後に着く列車が少ない方。
- 検査: `test_manual_jr.js`・`test_manual_jr2.js` は `HOUR=7.5` で始まる時刻を変えられる。`test_all_jr.sh` に朝 4 件を足した。

### 2026-12-27(JST)/ Claude Code / 運転指令シミュレータ: 知らせの文が出てもまわりを動かさない・地図の始点と終点
- ユーザーの指示「メッセージが出て動くのは絶対NG。最初から場所を確保して。他のところも」。知らせの文は、欄の題の右(通告・臨時列車)、メニューの一番下(2 行分)に、最初から場所を取っておく。
- 同じ種類の直し: 設備状態の定位・反位・単独解除はいつも置いて押せるかだけを替える(名前の幅も決め打ち)、列車のメニューの「車両振替」はいつも置く、JR の徐行の「線」の幅を固定、一覧の表は列の幅を固定しスクロールの棒の場所も空けておく、始めの画面は路線を替えても上の帯の高さが変わらない。
- 検査 `node tools/test_still.js 0|1`(新): 全部のボタンを押す・選ぶ・時間を進めて、部品の位置と大きさが 1px も変わらないこと、文が切れないことを見る。画面に文・ボタンを足したらこれを通す。
- 地図: 線を始点・終点の駅の所で切り(`tools/build_map.py` の `ENDS`)、端を丸くし、両端の駅を大きい丸にした。系統図は、区間の外へ続く列車の端を矢印にした。

### 2026-12-27(JST)/ Claude Code / 運転指令シミュレータ: JRの取扱書(異常時)の残り 04〜08・10 を計算で通し、手順と計算を直した
- 検査: `tools/test_manual_jr2.js`(転てつ器の手回し・割出し、信号と軌道回路、車両故障、急病人、伝送断、全列車停止)。中央扱いの駅を 1 本ずつ扱う指令員も入っている。`test_all_jr.sh` に 16 件足した。
- 手順: 04=もう止まっている列車の向きを先に手回しする。06=下りは芦屋・灘・須磨で打ち切って西明石へ回送、西明石を過ぎた列車は終点の空いた番線(姫路は 8)に置き、後の列車の番線を変える(6 番線に置くと後続が駅間で止まった)。07=救護する列車が手前の駅を出てから抑止する(先に抑止すると、通過する本人が止まる。阪急も同じ)。
- 計算: 「直ちに停止」で停止信号越えの通告が消える(前は残り、後で動き出せた)。運休にした列車に付いた入換(入庫・引上げ)も消える(前は「充当車両なし」が残り続けた)。

### 2026-12-27(JST)/ Claude Code / 運転指令シミュレータ: 阪急の盤を、阪急の指令所の写真の色に合わせた
- 変えた所: `js/board.js`・`js/yard.js`・`js/dia.js`(阪急だけ黒い地。JR は白のまま)・`js/draw.js` の `halls`(ホームの位置と名前)。写真で読めた所と推測は `REFERENCES.md`。
- 取扱書の画面写真・遊び方の絵・色の名前(阪急は進路=黄緑、JR は黄のまま)も直した。`build.js` は書体を共有するので、阪急と `--jr` を同時に走らせない。
- 公開はユーザーの「この盤で全部公開」で 2026-12-27(始めの画面・遊び方・設定も一緒)。

### 2026-12-27(JST)/ Claude Code / 運転指令シミュレータ: 始めの画面を作り直し(関西の地図・系統・説明)、遊び方と設定を足した
- ユーザーの指示「メニューは上側で関西の日本地図で路線表示して、下に系統、右に説明」「設定も追加(中の項目は提案して)」「画像付きで簡単に」。
- 地図: `js/map-kansai.js`(`tools/build_map.py` で作る。出典は `web/rail-sim/REFERENCES.md`、画面の右下にも出す)。路線を足す時は、`build_map.py` の `OWN` に路線番号、`js/lines.js` に色・札の位置・駅名の位置・説明の文を足す。
- 系統: 選んだ着任時刻から 1 時間の計画ダイヤを、種別と区間でまとめて描く(手で書いた表ではない)。
- 遊び方の絵: `node tools/play_shots.js [--jr]`(`docs/play/`・`docs/jr/play/`)。盤やメニューの見た目を変えたら作り直す。
- 設定: `js/conf.js`(音量・音の種類・着任時の画面・全画面・起こさない障害)。時計の速さや一時停止は入れない。障害の入切は `js/world.js` の `faults` で効かせ、検査は `tools/test_conf.js`。
- 検査用の `.lines tr:nth-child(3)` は `[data-line="1"]`、`#f button` は `#f .go` に替えた。

### 2026-12-26(JST)/ Claude Code / 運転指令シミュレータ: JRの取扱書(異常時)を計算で通し、見つかった列車の計算の不具合を直した
- 数字の位置はユーザーが「この位置でよい」と決めた。
- 直した不具合(両路線共通の計算): (1) 進路がもう取れた列車に、別の番線での打切り・番線変更を手配できた(`ops.js` の `fixed`)。(2) 反対向きの出発信号機が無い番線から折返して発車し、転てつ器を割り出した(`train.js`)。(3) 場内進路の途中にある入換信号機で列車が止まった(西明石の上り場内→6番線だけ。`track.js` の `sigIn`)。(4) JR は打切りの帰りを同じ種別の列車から選ぶ(`rule.same`)。
- 手順: 大阪—西明石の人身事故は、快速・普通を 1 駅 1 本ずつ打切り。西明石—姫路は複線なので打ち切らず抑止。須磨の折返しは後の列車へ送らない(2番線を 37 分ふさいだ)。`tools/test_manual_jr.js` で人身事故 6 か所、強風、軌道回路、立入り 2 か所が通った。「通った」は、事故・冒進・25 分以上進まない列車が無いこと。支障で付いた遅れは最後まで残る。EOP-JK の 04〜08・10 は JR では通していない。
- 検査: `sh tools/test_all_jr.sh`(30 件、約 4 分)を足した。`tools/build_single.py` に JR の取扱書も入れた。`check_layout.js` は 60 秒で打ち切るので、ほかの検査と同時に流すと見る画面が減る。

### 2026-12-26(JST)/ Claude Code / 運転指令シミュレータ: JRの盤の、枠の中の数字を写真の位置に合わせた。JRの取扱書(作業中)
- ユーザーの指摘「枠の中の数字の位置がおかしい。資料を見直して」。写真 4〜6 枚目を測ると、列車番号は桁数によらず右の端が枠の幅の約 63%、遅延時分は右の端で固定、番線の欄は約 13%。中央寄せと、遅延が付くと番号が動く作りをやめた(`js/board-jr.js` の `NR`・`LR`)。在線・進路も同じ(`js/yard-jr.js`)。
- 数字が横に広かった原因: 書体を属性 `font-family` で指定していて、`css/rail.css` の `svg text` に負けていた。SVG の字の書体は `style` で指定する。書体は送りを 0.84 倍に縮めた(`tools/build_font_no.py`)。
- JR の取扱書: `node tools/manual/build.js --jr`、画面写真は `node tools/manual/shots.js --jr`(`docs/jr/`)。公開はユーザーの「JR神戸線を公開」で 2026-12-26。

### 2026-12-26(JST)/ Claude Code / 運転指令シミュレータ: JR神戸線を姫路まで。盤の見本を指令所の写真のとおりに描き直し(ゲームからはまだ読まない)
- ユーザーの指示「区間は姫路まで」と、指令所の盤が写った写真 6 枚。「列車番号の後の黄色い数字は遅延時分」。橙の丸・太い赤枠は番組の編集で、盤には無い。
- `js/layout-jrkobe.js`: 39 駅。本線 A・B・C・D は段 1・4・7・10、西明石から先は複線で C・D が段 2・5。分岐の無い駅は `H()`(線の上の黄色い枠)。`node js/layout-jrkobe.js` で配線を検査。
- `js/board-jr.js`: `RS.WallJR(host, L, st, {h, name, tiers, seam})`。1920×650・3 段。番号の字は等幅の `fonts/RailNo.woff2`(`tools/build_font_no.py` で作る)。
- 西明石—姫路の番線の番号は Wikipedia の各駅の記事、配線は配線略図.net と突き合わせた。線の区切り(約 600 m ごと)と見本の列車は仮。摩耶の通過線と鷹取の番号は未確認なので空けてある。
- まだ無い物: 4 線に対応した連動・閉塞・運用・ダイヤ・取扱書。

### 2026-12-26(JST)/ Claude Code / 運転指令シミュレータ: JR神戸線の配線データと盤の見本(ゲームからはまだ読まない)
- `js/layout-jrkobe.js`: 大阪—西明石 28 駅の配線(複々線。段 1・3・5・7 が本線)。`node js/layout-jrkobe.js` で両側分岐・行き止まりを検査。`js/board-jr.js`: JR西日本の指令所の盤の形(黒地・白い線・積んだ枠・2 段)。
- まだ無い物: 4 線に対応した連動・閉塞・運用・ダイヤ・取扱書。今のエンジンは複線(段 0・1)だけの決まりで書いてある。見本の列車番号は仮。
- 着任前のメニューと列車無線の音は公開済み(7290364)。

### 2026-12-26(JST)/ Claude / 発電所シミュレータ 全10基: ブラウザ版を軽くした
- なぜ: ユーザーの報告「ブラウザ版が非常に重い」。計算・見た目・操作は変えない。
- 原因と直し方:
  - 7 セグの窓を、値が変わるたびに 100 個以上の部品で作り直していた(CSS の `:has()` のため、そのたびに盤全体の見た目が計算し直される)。`js/seg.js`: 1 つの値を path 2 本で描き、数字だけ変わる時は path だけ直す。8〜10号機のページの中の写しをやめ、`js/seg.js` と `window.PPSegCfg` にした。
  - 盤への書き写しを毎フレームから 1 秒約 30 回に(`PPPut.due`。計算は今までどおり毎フレーム)。針・棒・灯・記録計・炉心図は、変わった時だけ書く・描く。
  - タブを初めて開いた時に 2〜6 秒固まっていた。字の幅(`js/lang-lock.js`)・切替スイッチの名前(`js/ctlsw.js`)・盤の並べ方(`js/board4.js`)が「1 つ書いて 1 つ測る」をくり返していたので、まとめて測ってからまとめて書くようにした。結果が同じ並べ直しを 6 回くり返していたのも止めた(5・6・9号機のタービン)。
- 結果(手元の Chromium 1440×900): 主操作盤の CPU の使い方 1号 96→37%、2号 84→27%、3号 98→32%、4号 55→18%、5号 72→14%、6号 77→23%、7号 19→7%、8号 89→24%、9号 13→8%、10号 37→17%。タブを初めて開いた時に止まる時間 0.8〜6.3 秒 → 0.1〜0.6 秒。
- 確かめたこと: 前の版と全タブの部品の位置・大きさ(3 言語・切り替え・4 つの大きさ。PC は同じ。スマホ幅は 2・4〜7号機で 5px ほどの差)、ボタン 747 回の後の灯(違い 0)、7 セグの画素、計算の試験 87 本、ブラウザの試験。Edge・実際のスマホでは確かめていない。
- 前からの物(直していない): `test_mp_delta_browser.js` は、もう無いカーソルの札(`.vw`)を読んで止まる。英語の画面に「受電」「停電」「外部系統」が残る(2・3・9・10号機)。

### 2026-12-26(JST)/ Claude Code / 発電所シミュレータ: 荒ぶる表を直した。2号機の系統図・水位計・調節計を作り直した
- なぜ: ユーザーの報告「この計器が荒ぶる」(2号機 4ループ個別監視 25-11)。毎コマ書き直していて、丸めの境目(59.9⇔60.0)で往復していた。`js/put.js` に `PPPut.tbl` を足し(1 秒ごと・表示から 0.8 目より離れた時だけ替える)、2・3・8・10号機の表(4ループ・再循環・ミル・水圧管)に使った。試験: 新規 `tools/test_table_steady_browser.js`。
- まだ: 7 セグの窓も、下の桁が短い間に往復する(全号機。共通の `js/seg.js` と各ページの写し)。直していない。
- 調節計・設定器(全号機。ユーザーが「B案」に決めた): 川内1号の縦形の調節計にならい、左に縦の目盛、右に自動・手動の灯と △▽ のキー。黒い窓+LED の棒+橙の三角(指令・設定値)。1号機だけは、ほかの計器に合わせて白い目盛板+黒い指針(`js/mastation.js`・`css/mastation.css`)。試験 `tools/test_mastation_browser.js`。
- 水位計(2・5・6・8・9号機の主操作盤): 加圧器・SG・ドラムを、3号機と同じ「容器の輪郭+LED の棒+目盛」に(新規 `js/levels.js` の `PPLev`)。計器の数は同じ。タンク・脱気器など容器の形でない水位は横の指示計のまま。背が伸びた分、各号機の `*-board.js` の形の高さ `h` を実測に直した(足りないと、右の列が画面の外へ出る)。試験 `tools/test_levels_browser.js`。
- 系統図: 2号機「全体監視」を引き直した(`js/pwr-sysdiag.js`)。ほかの号機も、管に乗っていた札・窓・ランプ、切れていた管を直した。試験 `tools/test_mimic_overlap_browser.js`(号機と言語を分けて回す。全部を 1 本で回すと 2 分を超える)。
- 見本を作った時の物は `tools/power_sim_sample/2026-12-26-pwr/`。

### 2026-12-26(JST)/ Claude Duet / 発電所シミュレータ 7号機: 遮断器の速い切・入で NaN になる不具合、3号機: OP-BWR-03 の昇温が途中で止まる手順
- 7号機: 0 秒の計算(同じ瞬間に続けて押した時)で在庫量の速さを 0 で割り、出力・温度・圧力が NaN になっていた。`engine-gthtr300.js` の `step()` は 0 秒なら進めない。ほかの号機は 0 秒でも NaN にならないことを確かめた(新規 `tools/test_zero_step.js`)。
- 3号機: APRM 0.1〜0.7 % だけで動かすと約 170〜220 ℃ で釣り合って止まる。OP-BWR-03 に、10 分の温度の上がり方(4 ℃ 未満で引抜、9 ℃ 超で挿入)と、1.05 MPa 以上の上限 3 % を加えた。約 8 時間 10 分で 6.8 MPa(新規 `tools/test_bwr_heatup.js`)。計算は変えていない。

### 2026-12-26(JST)/ Claude Code / 運転指令シミュレータ: 着任前のメニューと、ブザーの音を測る道具
- なぜ: ユーザーの指示「メニュー画面を作って、サンプルを見せて。今後は違う路線も実装したい」。次の路線は JR神戸線。
- `js/lines.js`(路線の一覧。路線を足す時はここに 1 つ)と `js/menu.js`(盤=選んだ路線の配線、左=路線と計画ダイヤ、右=着任時刻・障害・取扱書・着任)。`World` の `opt.look` は列車を置かず盤とダイヤだけ描く。盤・ダイヤ・運用・取扱書には阪急神戸線だけの決まりがまだ直に書いてある。
- 列車無線の呼出音: ユーザーの録音(三菱デジタル列車無線 標準喚起音)を新しい道具 `tools/tone.py` で測り、2400 Hz 1 秒 → 切れ目なく 1960 Hz 1 秒の純音を `js/sound.js` の `radio` で作った(録音は入れていない)。列車からの通告だけに使い、駅・現地・保守などの連絡は「ピピッ」のまま。

### 2026-12-26(JST)/ Claude Duet / 発電所シミュレータ: 1号機の主操作盤の崩れと、押しても無反応・無音のボタンを直した
- 1号機の主操作盤: 左の列が高さに入りきらず、51-01 が隣の列へこぼれて右の盤が画面の外へ出ていた(縦横比 約 2:1 の画面)。`js/rbmk-board.js` の割り付けを直し、`js/board4.js` に、入りきらない時は盤の高さを足して並べ直す仕組みを入れた(全号機)。
- 無反応・無音のボタン(全10号機): 新しい `js/ctl-deny.js` が、押した前後で計算と灯を比べ、何も変わらなければ操作不能の音を鳴らす。警報の確認・試験・ブザー止、盤照明、記録計の選択、保存は対象外。調節計(`js/mastation.js`)は、動かせない時・端・もうその状態の時に鳴らす。10号機の 31-10 の表のボタンは、押した音も出ていなかった(data-ui を外した)。
- 試験: 新規 `tools/test_deny_browser.js`・`tools/test_board_fit_browser.js`。

### 2026-12-26(JST)/ Claude Duet / 発電所シミュレータ 5号機: OP-05 の手順どおりに低温停止まで冷やせるようにした
- なぜ: ユーザーの報告。12-25 に入れた SDC 隔離弁の阻止(2.5 MPa・177 ℃)に手順書が合っておらず、200 ℃ で減圧へ進み、弁を開く操作も無かったので、約 198 ℃ から冷えなかった。
- 計算は変えず、手順書を直した: OP-CANDU6-05 は CSDV で 175 ℃ まで冷やし、SDC 入口・出口弁を開いてから「入」。EOP-CANDU6-11 も同じ。OP-CANDU6-01 に、昇圧の前に両方の弁を閉じる操作を入れた(閉じないと 2.8 MPa で自動閉になる)。運転技術規程の条件と、操作説明の時間も直した(日英、HTML・PDF)。試験: 新規 `tools/test_candu6_op05.js`。

### 2026-12-26(JST)/ Claude Duet / 発電所シミュレータ 10号機: 待機から手順書どおりに起動できるようにした
- なぜ: ユーザーの報告。待機では弁が全部閉じている(全10号機「冷態閉」の決まり)のに、OP-HYDRO-01 は「開」を確かめるだけで、発電も揚水も起動が断られた。
- 計算は変えず、手順書を直した: OP-HYDRO-01 の手順 3 に、吸出し管ゲートを開く → 主操作盤の「入口弁 開」を入れた。操作説明の待機の説明と訓練の時間も直した(日英、HTML・PDF)。試験: 新規 `tools/test_hydro_standby.js`。

### 2026-12-26(JST)/ Claude Duet / 発電所シミュレータ 3号機・8号機: 手順書どおりに進めない所を直した
- なぜ: ユーザーの報告 2 件。(1) 3号機 IC-03 から OP-BWR-04 のとおりに引き抜くと、1 回目でスクラム。(2) 8号機 MFT の後の再起動で、負荷が約 284 MW で止まり、負荷設定も下がる。
- (1) `js/bwr-bop.js`: 高温ゼロ出力の IRM のレンジ切替を自動に(手動のままで IRM 高高になっていた)。`js/plants/engine-bwr.js` の `hot_zero`: 制御棒 約 11 ノッチ・再循環ポンプ低速・給水は FWP-A だけ(OP-BWR-03 を終えた時と同じ)。
- (2) `js/steam-bop.js`: 消火中に押したミルの「停止」を「手で止めた」と数えない。点火した時に、故障でないミルのトリップを消す。運転中に手で止めたミルは、前と同じで自動では起動しない。
- 手順書(日英、HTML・PDF): 起動・停止手順書 3・8号機、操作説明 3号機。試験: 新規 `tools/test_bwr_hotzero.js`、`tools/test_steam_mills.js` に追加。

### 2026-12-26 rail-sim: 取扱書の残り58頁を目で見て直した(Claude Code)
- 手順書・警報処置・異常時取扱の全頁と、規程の残り10頁を拡大して見た。手順書どうしの参照(文書番号と手順番号)も、相手の手順の題と突き合わせた。
- 直した物: ARP-KB-09 の参照(「手順 5 で解除」→ 6。5 は止める手順)、ARP-KB-16 の最初の文が題の枠に接していた、図の題と下の文の間、図4(列車のメニュー)の下端で後ろの表の行が切れて写っていた、1 字だけ次の行に落ちる所(`text-wrap:pretty`。「― 期待する状態」が続く行には付けない。付けると「押/す。― …」と切れる)。
- 実績ダイヤ(`js/dia.js`): 列車番号どうしの重なりを傾きまで入れて判定。走った下り列車の番号は計画線の下側(遅れた実績線と重ならない側)。選んだ列車の太い線には、ほかの番号を掛けない。番号は広い駅間から置き、駅の横線に乗せない。右端で切れる時刻の字は出さない。

### 2026-12-26 / Claude / 運転指令シミュレータ `web/rail-sim/`: 途切れ・ずれ・重なりの検証と修正
- 全画面と 8 駅の図を 3 つの大きさで拡大して目で見た。自動の検査を通り抜けていた物を直した。
- 盤: 徐行の札が渡り線を消していた(帯は枠から枠まで・数字だけにし、渡り線をよける)。列車番号の札が支線・渡り線に重なっていた。軌道回路の境の印は線に直角。開通していない側の線はほかの線の下。行き止まりの線の端に車止めの印。発車順の表の字の間を広げた。
- 在線・進路: 十三の 9号と 6R、西宮北口の 21L・2R・3R、塚口・夙川のホームの札、番号と軌道回路名のくっつき。ダイヤの現在時刻の線が列車番号を貫く物。
- 取扱書: 配線図の信号機の丸と番号、次の頁へ続く表と題の枠の間。
- `tools/check_layout.js` に、札と線・札と札・灯と線・字のくっつきの検査を足した。

### 2026-12-26 / Claude / 運転指令シミュレータ `web/rail-sim/`: 実物の指令所に無い物の見直し
- 実物の写真(日立評論のつくばエクスプレス・沖縄都市モノレール)と全画面を見比べた。電話・無線は運行管理の画面とは別の機械で、人に頼む仕事の口は電話だけ。
- 「手回し」「保守出動」を設備状態のボタンから外し、通告の「電話」の欄へ移した(駅と設備を選ぶ。警報の出ている設備が先頭。設備状態で押した行は選んだ状態で入る)。設備状態に残したのは、指令所から動かせる 定位・反位・単独解除 だけ。
- 「退任」と成績の窓 → 「引継ぎ」と引継書(残っている警報・徐行・抑止・PRC 以外の駅も載せる)。引継書の項目は推測で、実物は見ていない。
- 残した物: 駅番号と、盤の下の計器の枠(写真にも似た物がある)。「最大遅れ」の枠と、取扱書を画面で読む所は、実物にあるか確かめられていない。
- 故障中の行を選ぶと字が読めなかったのを直した。

### 2026-12-26 / Claude / 運転指令シミュレータ `web/rail-sim/`: 厳重試験の報告にあった不具合を直した
- 「折返し運用なし」: 計算では充当できるのに、画面が着いた列車を運転整理の一覧とメニューから外していた。一覧に出し、「折返し変更」を使えるようにした。
- 着任直後の最大遅れ 3 分: 終点に着いた列車の遅れを、折返しを待つ間も数え続け、次の列車にも引き継いでいた(`js/train.js`)。着任前の慣らし運転も 15 分 → 1 時間にし、始めに列車を駅に置いたことによる遅れを消した(7・10・17 時は約 30 秒、21 時は約 2 分)。列車を「次の駅」に置く案は、順序が入れ替わって詰まる時刻があったのでやめた。
- 「進路なし」は、西宮北口の下り列車を手動で 3 号線へ入れると出る。前の取扱書の処置では消えなかったので、止まっている駅でそのまま途中打切りにできるようにした(`js/ops.js` の `here`)。車庫へ入る列車は車庫 2 へ入る。
- 通告の断りの文は、押したボタンの欄に出す(前は画面の一番下)。手配していない徐行の解除・同じ手配の繰り返しは、記録を残さず文で断る。進路の「設定済み」は、どこへ設定済みかを出す。列車のメニューは、外のどこを押しても閉じる。成績の最大の遅れに、止まったままの列車も数える。
- 詳細在線の札で、遅れが 10 分以上だと列車番号と重なっていたのを直した。
- 検査に idle・noroute・late を足した(`tools/test_all.sh` は 63 件)。`test_day.js` は、客を乗せない入換を遅れの判定から外した。

### 2026-12-26 / Claude / 発電所シミュレータ: スマホのブラウザで開くマニュアル `web/power-sim/manual/`(部屋番号で開き、チェックが部屋で同じになる)
- なぜ: ユーザーの指示「スマホのブラウザで開くマニュアル専用webアプリを作ってほしい。部屋番号を入力したら、その部屋で同期された（チェックボックスをタップで使えるように）マニュアルを開ける」。
- `manual/app.js`: PC の窓と同じ `docs/html/*.html` を読み、スマホの幅に組み直す(原稿は 1 つだけ)。部屋の人数(6 人)には入らず、`hostUid` と `state` の `plant`・`phase`・`snap/man` だけを読む。
- チェックは同じ日に入った `PPSManChk`(ホストが持ち、`snap/man` で配る)に合わせた。スマホの付け外しは `rooms/{番号}/manreq` に頼みを書き、ホストの PC が受ける(`js/multiplayer.js` の `watchActions`)。運転中だけ使える。PC の窓には、その文書の分をまとめて消す「チェックを消す」を足した(`docs/html/proc.js`)。
- (12/27 にやめた)`database-rules.json` に `manreq` を足した → ユーザーが Firebase の画面に全文を貼り直すまで、スマホからはチェックを付けられない(マニュアルを読む・PC で付けたチェックを見ることはできる)。
- 手順書に増えた「到」の字が紙面の書体に無かったので足した(`docs/html/font/`・`proc-chars.txt`。ほかの字は同じ)。
- 試験 `tools/test_manual_phone_browser.js`: 本物の規則を Firebase の試験用サーバーに入れて、PC・スマホ 2 台・全 10 号機の日英の全文書を見る。実機のスマホ・本物の Firebase では未確認。

### 2026-12-26 / Claude / 発電所シミュレータ マルチプレイの不具合・盤に無い操作を設定の窓へ・3号機の冷態の給水
- カーソル(`js/multiplayer.js`): 別のタブ・区画にいる人は出さない(`curView`)。届いた時刻は自分の時計で控える(相手の時計とのずれで消えたり出たりしていた)。指針・文字など動く部品には付けない。
- 起動音(`js/drive.js` の `pack`/`remote`): 参加者は計算を進めないので、電動機・弁の始動と停止が分からず無音だった。ホストが様子を 1 字ずつ送り、参加者は変わった時に鳴らし、途中のランプも点滅させる。
- ロールの一覧がすぐ閉じる → 席は変わった所だけ描き直す(`drawSlots`)。権限外の帯は 6 秒出す。
- マニュアル: 一覧を押しても盤の音は鳴らさない(`js/sound.js` の `UI_IN`)。見ていた頁を覚える(`docs/html/proc.js`・`overview.html`)。頁へ送った時に盤ごと上へずれて操作できなくなるのを止めた(`js/viewport.js`・`js/manwin.js`)。
- 盤に無い操作(偶発故障・外部電源の喪失・自動記録・現場員の出動)は「設定」の「訓練」の欄へ(`js/train-ctl.js`)。元のボタンは画面に出さずに残し、窓から押す。盤のボタンの黄色い枠もやめた。10号機の「保存・読込」は上の帯へ。
- 3号機: 冷態で水位計が低くても自動の給水弁が閉じたままだった → 水位計の 0 まで張る(`tools/test_bwr_coldfeed.js`)。7号機の全体監視: 炉容器冷却の管の継ぎ目。
- 手順書の「確認」の欄を押すとチェックが付く(`js/manwin.js` の `PPSManChk`・`docs/html/proc.js`)。マルチではホストが持ち、写しの `man` で全員に配る。見学は見るだけ。運転を始め直すと消える。
- 1号機の故障模擬は、ほかの号機と同じく初めは「切」(`js/app.js` の `malfOn`)。初めから「入」で、手順どおりでもポンプや弁が勝手に壊れていた。
- 1号機 主蒸気隔離弁: 全行程 45 秒(推定値。`js/rbmk-bop.js` の `_msStep`)。ミニマムフロー弁を開けると 1 台 450 t/h が脱気器へ戻る(`f.rec`)。2・3号機のポンプ流量も戻りを含める。電動弁は 10〜60 秒、逃がし弁は 1〜2 秒。
- 1号機の警報盤: 窓の無い警報は系統ごとの窓に出す(`js/app.js` の `TILE_GRP`。14 枚追加、計 35 枚)。HOLD だけ・全棒挿入中は引抜阻止の警報を出さない(阻止は効く)。
- 満水の計算(`js/plants/pipe-valves.js`): 入口弁が閉じていれば水は減らない。ベント弁だけでは満ちない(入口弁も開ける)。
- 初期条件を選んだ直後・読込・参加の時は針を止まった位置から始める(`js/needle.js` の `PPSettle`)。模擬速度の選択は 3 秒間、届いた値で戻さない(`MP.scaleHold`)。
- 権限: 修理の作業依頼・過トルク復帰・現場員は当直長・原子炉・タービンのどれでも、給水と主蒸気の弁はタービンでも押せる(`js/multiplayer.js` の `actRoles`)。
- 重さ: `js/drive.js` は盤のボタンの索引を 1 秒ごとに作る(毎回探さない)。マニュアルの窓の位置と大きさも覚える(`js/manwin.js`)。
- 銘板とランプは語の途中で折らない(`css/board4.css`)。
- だれがどのタブを見ているか(`js/multiplayer.js` の `drawWhere`): カーソルと一緒に送る `view` から求め、タブの角の印(カーソルと同じ色・名前の 1 文字目)と、マルチの一覧の行に出す。タブを替えた時はマウスを動かさなくても送る。Firebase の規則は変えていない。
- 手順書(html)の言葉は合わせた。PDF と盤の写真は作り直していない。

### 2026-12-26 / Claude / 発電所シミュレータ 全10号機: 7 セグの数字の大きさをそろえた・欄の角の金具を消した(公開 2026-12-26)
- なぜ: ユーザーの指示「表示部のセグメントの大きさが違う」「この装飾いらない」。測ると、同じ段の窓でも数字の高さが 8.2〜14.8px とばらついていた。
- 原因と直し方(`js/bezel.js`): ①窓に入らない数字だけを 0.6 倍まで縮めていた → 縮めずに、すき間(2.5px まで)→ 単位の面の余白、の順に詰める。②図(`.mm`)の倍率が号機ごとに違った → 図の倍率を打ち消す(`mimicK`)。横長で低い画面(1536×730 など)の図では、窓の高さに入る 0.97 倍までなので盤より少し小さい(1 枚の図の中では同じ)。
- 桁が増えて窓に入らなくなった時も測り直す(`js/seg.js` の `padCells` → `PPBezel.soon`。7・9・10号機のページの写しも)。「∞」など数字の無い窓は、数字が出た時に測り直す(`waitDigit`)。10号機の回転速度は単位「min⁻¹」の幅が揺れて数字が横に動いていたので幅を決めた。2・3号機のバイパス流量・4号機の Na 液位(系統盤)は窓を広げた。
- 欄の角の丸い金具(3・9・10号機の `.sect::before/::after`)を消した。
- 試験 `web/power-sim/tools/test_seg_size_browser.js`(全号機・全タブ・系統盤の中の切替)。確かめたこと: 1920×1080・1280×800(日)、1280×1024(英)、1536×730(露・冷態)、`test_layout47_browser`・`test_pack_mobile_browser`・`test_english_browser`。Edge では見ていない。

### 2026-12-26 / Claude / 運転指令シミュレータ `web/rail-sim/`: 時計の停止・早送りと音の入切をなくした
- ユーザーの指摘「ありえなさすぎる」「現実の時間の流れを制御できるってことなんだ」。運行表示盤にあった 停止・×1〜×10・音・退任 を全部消した。時計は現実と同じ速さで進むだけ(裏のタブで遅れた分は、戻った時に 10 分まで追いつく)。
- 退任は「通告」の画面の「指令員」の欄。警報の欄は空いた所まで広げ、5 件 → 8 件。取扱書(OM-KB-07、OP-KB-01・02・13)も直し、画面の写真を撮り直した。
- 検査・撮影で時計を止める時は `RS.hold(true)`(画面には出さない)。

### 2026-12-26 / Claude / 運転指令シミュレータ `web/rail-sim/`: 大阪寄りの人身事故で遅れが戻らない原因と手順
- 原因は手順の抜け 3 つ: (1) 終点で、発車時刻を 1 時間過ぎた列車に着いた車両をつなぎ、遅れを引き継いでいた。(2) 神戸三宮の普通の折返しは 2 号線だけなので、固まって着くと後ろの特急まで止まる。(3) 車両の無い途中駅始発の列車を運休にせず、六甲などの PRC が待ち続けていた。
- 「車両振替」を足した(`js/ops.js` の `swapsFor`・`opSwap`、`js/train.js` の `take`)。始発駅で発車を待つ車両を、同じ向きの別の列車にする。前は、着いて 100 秒で次の列車に替わった後は変えられなかった。出発の進路が設定された後は不可。
- 取扱書 EOP-KB-11・ARP-KB-10・OP-KB-06 に反映。六甲での間引きは、支障が西宮北口より大阪梅田方の時だけ(神戸方の支障では逆効果だった)。
- 復旧 90 分後の最大遅れ(6 種): 中津—十三 23〜44 分(放置 51〜70)、神崎川—園田 17〜49 分(同 45〜66)。0 にはならない。

### 2026-12-26(JST)/ Claude Duet / 発電所シミュレータ(power-sim) マルチプレイ: マニュアルは誰でも・当直長は何人でも
- なぜ: ユーザーの指示「マニュアルは権限に関わらずだれでも見れるように」「当直長を複数人設定できるように」。
- `js/mp-plant.js`: 2〜10号機で、マニュアルのメニュー(`.w7menu`)を当直長だけの操作と見なして止めていたのを、対象から外した。
- `js/multiplayer.js`: 当直長を 1 人に限る確認をなくした。`database-rules.json` は人数を見ていないので変更なし。
- 試験: `tools/test_mp_nuc456_browser.js` に両方を足した。

### 2026-12-26 / Claude / 運転指令シミュレータ `web/rail-sim/`: 異常時の手順を通して試し、詰まる不具合を直した
- `tools/test_manual.js` を作った: 人身事故・立入り・停止信号冒進・急病・強風を、取扱書のとおりに自動で操作し、放置(`none`)と比べる。`test_all.sh` に 12 件入れた(全部で 59 件)。
- **PRC が前の列車を飛び越して、後ろの通過列車の場内進路を先に設定していた**(前の列車が「次の駅に止まるので、その先を見ない」ため)。前の普通が「進路が違います」で止まり全線が詰まる。`js/train.js` の `ctl` で、信号機までの間に別の列車がいれば進路を求めないようにした。
- 途中打切り(`js/ops.js`): 折返し線を 2 本が取り合って動けなくなる → 使用中なら空いた番線で待たせる。折返し変更で早い列車にすると引き上げをやめる。西宮北口で帰りが無ければ入庫、十三で帰りが無ければ断る(前は本線の番線をふさいだまま、充当もできなかった)。
- 取扱書 EOP-KB-01・03・09、OP-KB-07 を結果に合わせて直した。

### 2026-12-28 / Claude / 発電所シミュレータ: 盤の空きに計器を追加・非常停止の地の色・警報窓の統合
- `js/fillinst.js`: 盤の空いている所に入れる計器の表(号機 → 欄の番号 → 名前・英・露・単位・範囲・式)。値はすべて計算(sim)から。`js/board4.js` の `fill()` が、盤の高さを変えずに入る物だけ出す。同じ画面に同じ名前の計器は出さない(`names()`)。主循環ポンプの電流は各号機の `*-tabs.js` の表と同じ式(片方を変えたら両方直す)
- 枚数の少ない警報窓の帯(4・6・7号機の核計装)は、主操作盤の警報窓にまとめた(`*-board.js` の `topIn`・`topSkip`)
- 非常停止の欄の地は黄(IEC 60204-1 の赤いボタンと黄の下地)。赤い地はユーザーの指示でやめた
- 4号機の模式図は 12〜14 升の幅にした(小さくて字が読めなかった)。2・4号機はタブを 1 枚統合(`moved`)

### 2026-12-28 / Claude / 発電所シミュレータ: 全10台の盤を詰め直し・計器・警報窓・配管図

- 欄の並びは番号順(左の列から下へ)。部品は広げず、欄の移動とタブの統合で余白を減らした(3・4・5・6・7・8・9・10号機のタブが減った。隠したタブの欄は `*-board.js` の `src` と `forms` で別のタブに出る)
- 警報窓は盤の上の 1 か所だけ。発電機の計器は `js/genpanel.js` で 1〜9号機をそろえた。流量・電流などは計算値
- 配管図: 端に行き先の札、管の角に弁を置かない、調節弁の灯は点滅しない。1号機の細い計器は針が数字にかからず、倍率は外
- 警報音は同時に 2 つまで(`js/sound.js` の `limitAlarms`)。マニュアルのチェックの速い入/切を修正(`manual/app.js`)
- 試験: 重なりの機械検査は日英露とも済み。`test_candu6_faults` の 82 の 1 件は、この変更の前からの NG

### 2026-12-27 / Claude / 発電所シミュレータ: 警報試験の音・調節弁の灯・マルチの居場所・給水管の水張りの手順
- 警報試験(全号機): 窓が点いている 3 秒の間、本番と同じ大きさで音が鳴る(js/sound.js の almTest)。「ブザー止」「確認」で止まる。1号機は鳴り始めてすぐ消され、2〜10号機は音の処理が無かった。1号機のマルチでは、ほかの号機と同じで押した人の画面だけ。
- 系統の図の調節弁(data-ctl): 途中の開度で止まっている間は赤の点灯、動いている間だけ点滅(js/mimic.js の moving、css/mimic.css)。遮断弁は今までどおり途中なら点滅。
- マルチ: だれが見ているかの印を、系統盤の「全体監視」と配管操作の区画のボタンにも出し、参加者の一覧に区画の名前も出す(js/multiplayer.js の secBtn)。
- 手順書: 給水ポンプの起動前の水張りに、弁の名札と「管内水位 100 %」の確かめ方を書いた(1〜6・8号機の起動手順、1号機の警報処置。日本語・英語・PDF)。

### 2026-12-27 / Claude / 発電所シミュレータ: 厳重チェック(2026-12-26)の指摘の修正
- 4号機: 保持回転数・昇速率のつまみで調速が回転数を保つ。3,300 rpm で過速度トリップ。加減弁の操作器(`js/mastation.js` の `follow`)が調速の指令を打ち消していたのも直した。止まっている循環水ポンプの吐出弁は真空に効かない(4〜6号機 `_cwOpen`)。
- 2号機: ターニングは TG トリップ中も軸を回す。「一次圧力 高」は 16.0 MPa(逃がし弁 16.1 MPa より前)。6号機: 定格の第10群は 65 %。7号機: SCS の弁を閉じると「SCS 逆流」が消える。10号機: 入口弁が 2 台とも開けられない時は開いたことにしない。
- 数でない設定値と、出力・回転数などが空の保存を受け付けない。2・3・8・9号機の警報の試験は 3 秒点灯。
- 手順書: 4号機 OP・EOP、5号機 OP、6号機 OP・OM、7号機 OP・EOP、2号機 ARP・EOP・OM、9号機 OP(日英・PDF とも作り直し)。
- 確認: ブラウザ以外の試験 89 本(PDF 5 冊の確認は、PDF を一部しか取り出していない環境のため 7 本で未確認)。新規 `tools/test_turbine_speed.js`・`tools/test_bad_input.js`。
- 再現しなかった指摘: 5号機 387 MWe の頭打ち(60 % の保持点。解除すると 728 MWe)、2号機 45 % のトリップ、遮断器が画面から開かない、9号機の指令つまみのずれ、8号機の除外。

### 2026-12-26 / Claude / 発電所シミュレータ 全10号機: 警報窓・配色・起動中の動き・弁・音・書体・つまみ(公開 2026-12-26)
- **起動・停止の途中**: 新規 `js/drive.js`(全号機。`motor-bus.js` の直前に読む)。機器の表 `DEV` に、指令の場所・秒・ボタンを書く。号機の `step` の間だけ指令を途中の値に置き換え、終わったら戻す。画面は `.mv`(行き先が点滅)・`.mvo`(もう一方は消灯)。音は `PPSSound.dev`。試験 `tools/test_drive.js`(0.1 秒ごとに 200 回押す)。
- **弁**: 配管操作で動かせる弁は、盤では押せない開・閉の灯(`.ind.sq.vl`)にした(2・4・5・6・10号機)。開き具合を変える弁の調節計は、配管操作の画面にも出した(`*-pipe.js` の `ma:`)。4号機 БРУ-К の調節計を足した。手順書(HTML)の操作場所の文も直した。
- **見た目**: 警報窓を 1号機と同じにした(`css/ind.css`)。2〜10号機は灰緑の盤・黒いモニター(`css/mcr.css`)、ぼけた光と影は無し。`js/lampfit.js` が灯・ボタンの字を縁から離す。モニターの字は `PP Screen`(BIZ UDGothic、`css/screen.css`)。
- **音・裏のタブ**: 盤の外の UI は無音(`js/sound.js` の `press`)。新規 `js/bgrun.js`: 裏のタブでも計算と音が続く(2〜10号機)。
- **つまみ**: 1 目盛ごとに「重く遅い → 一気に入る」を必ず見せる(`js/ctlsw.js`)。**マニュアル**: 概要を足し、最小化してもページの位置を保つ。
- 見つけて直した前からの不具合: 4号機のタービンのタブで、1600×900 の時に「発電機」の欄が画面の外へ出ていた。7号機の送風機は、1 台止めると別の台が回り下がって見えた。

### 2026-12-26 / Claude / 発電所シミュレータ: Windows 7 風の窓枠を作り直した(全10基・全部の窓。公開 2026-12-26)
- なぜ: ユーザーの指示「win7風窓枠を自然に作り直して」。前は不透明な水色の板で、盤の押ボタンの厚みの影が窓のボタンに漏れ、保存・マルチの窓は左右と下の枠が無く、2・3・8〜10号機の保存は窓の形でもなかった。
- 枠・題名の字・右上のボタンは新しい `css/win7frame.css` だけに書く(設定・手順書・訓練 `.w7`、保存・マルチ `.w7m`、プロフィール `.ppf-win`)。保存・マルチの箱は `js/win7win.js` が題名の帯と中身に組み直す(全10基で読む。id と動きは前のまま)。
- すりガラスのぼかしは 4 辺の帯 `.w7-g` だけ(窓全体をぼかすと、GPU の無い描画で 4 割ほど遅くなった)。帯は外へ 26px 広げて切り抜く・手順書の iframe は `opacity:.999`: どちらも、Chromium で枠の縁に後ろの字が残るのを防ぐため。外さない。
- `css/simshell.css` の盤のボタンの影・黄色い枠は、窓の中のボタンには付けない。`js/sound.js`: 保存・マルチの窓のボタンは全号機でマウスのクリック音。
- 確かめたこと: 全10基で設定・保存・マルチの枠の寸法・はみ出し・×で閉じる、移動・最大化・最小化、日英露、スマホの幅、描画の速さ、`test_mp_room_browser`・`test_english_browser`(1・2号機)・`test_save_check`・`test_layout47_browser`(4号機)。`test_pack_mobile_browser` は 7・10号機で NG 2 件(変更前の版でも同じ)。**Edge・GPU のある実機では見ていない**。

### 2026-12-26 / Claude / 運転指令シミュレータ `web/rail-sim/`: 取扱書 5 冊
- `docs/{om,st,op,arp,eop}.pdf` と `docs/html/`(57 文書)。原稿は `tools/manual/*.js`、組む道具は power-sim の `tools/manual/build.js` を鉄道用に写した物(power-sim 側は変えていない)。
- 駅の配線図・進路表・競合表は連動装置の計算から作る(`facts.js`)。転てつ器・信号機・軌道回路・伝送断・車両の取替え・全列車停止の手順は計算の中で障害を入れて通した。残りの手順も次の記録で通した。
- 画面の「取扱」は短い説明文をやめて取扱書を開く形に。警報の欄を押すと、その警報の処置が開く。着任の画面に PDF へのつなぎ。1 ファイル版(`build_single.py`)にも取扱書が入る(PDF は入らない)。
- 決まりと組み方は `web/rail-sim/README.md` の「取扱書」。

### 2026-12-26 / Claude / 発電所シミュレータ: 原子炉水位の盤・LED の指示計・自動で動く弁の形・効かないボタンの音
- 手本は YouTube の公式の画像(東京電力「発電所の一員として」「6・7号機中央制御室」ほか。URL は `web/power-sim/bwr/REFERENCES.md`)。本編は見ていない。
- 1 回目は水位の所だけ明るい板にして「張り付けた感・そこだけ配色が違う」と言われ、全部やり直した。**指示計だけの色・板を作らない**: 縦の棒(`js/dial.js`)・横の帯と小さい棒(`css/mcr.css` の終わり)・調節計(`js/mastation.js` の `DARK`)・水位を、7 セグの窓(`css/bezel.css`)と同じ枠 #3e413d・窓の黒 #0b0e0b・目盛 #e6e4d8・棒 #86ffc8(消えている素子 #1b2821)にそろえた。
- 3号機 64-01: 原子炉水位(72-15)は、同じ枠の中に原子炉の輪郭・広帯域の棒 2 本・L8〜L1・燃料域の棒 2 本(`js/rpvlevel.js`・`css/rpvlevel.css`)。狭帯域・圧力・炉心流量・温度は前からの横の帯のまま。欄の並び(`bwr/bwr-board.js` の main)を組み直した。
- 棒は LED の素子を 1 個ずつ区切り、素子ごとに点く。針ではないので行き過ぎて振れない(`js/needle.js`)。1号機は前の針の計器のまま。
- 配管図で押しても動かない弁(調節弁)は、四角の無い蝶形+傘だけの絵(`js/mimic.js`・`css/mimic.css`)。
- 効かないボタン・無効のボタンも、押すと「押した音+注意音」が鳴る(`js/sound.js`・`js/ctlsw.js`)。rail-sim も同じ(`js/main.js`)。

### 2026-12-26 / Claude / 運転指令シミュレータ `web/rail-sim/`: 運行表示盤の番線を枠に・音をピッに・遅れの数え方(公開 2026-12-26)
- なぜ: ユーザーが JR西日本の指令所の動画を「これも参考にして」。公式の画像 4 枚に写っている盤にならい、番線を枠(左に番号・中に列車番号・出口の角に信号の灯)で描いた。本編は YouTube が自動アクセスを断るので見ていない。
- ユーザーの指示「被り、見キレがないかチェックしたうえで公開して」: `tools/check_layout.js` を作り、画面の大きさ・時刻・画面・駅を変えて約 60 画面ずつ調べた。列車番号の札は空いた所を探して置き、札の下になる番号は消す。
- ユーザーの指示「ボタン音はなしで、全てピッって音にして」: 音は全部「ピッ」(`js/sound.js`)。録音の音は消した。
- 直した間違い: 駅間で止まっている列車の遅れが増えていなかった(`js/train.js`)。西宮北口で下りを打切り、折返しまで長く待つ時に 4 号線をふさいで後ろが詰まった → 折返し線へ引き上げる(`js/ops.js`)。
- 確かめたこと: `test_all.sh`(47 件)・`test_ui.js`・`check_layout.js`(10 通り)。

### 2026-12-25 / Claude Duet / 発電所シミュレータ: 点検報告 (12-25) の不具合を修正
- (1) 65-01 の「除外」が効かないつまみ(3・8・9号機、2号機 流量低)、試験 `tools/test_bypass_switch.js`。(2) 9号機 ランバックは負荷だけを下げ、負荷設定は残す(制限が消えると戻る)。(3) 定格出力 4・5・6号機 = 880・728・1200 MW に合わせた。7号機は起動後も 275 MW まで上がり、負荷を一度に 0 へ下げてもスクラムしない。(4) 壊れた保存・別の号機の保存は読まない(`PPBopCommon.checkSave`、試験 `tools/test_save_check.js`)。(5) 4〜7号機: `?ic=` の名前違いで止まらない、断られた操作に注意音(`PPPut.blockSound`)、6号機 БЗОК の阻止は盤のボタンでも同じ。(6) 設定の号機一覧に全10機。(7) 9号機 警報履歴の「確認」・IGV の灯、1号機 定格の送電指令 1000、振り返りに自動の動作を出さない。(8) ロシア語の未翻訳 約 640 件(`js/i18n-ru.js` の EX2)。手順書と 1・4〜6号機の盤の写真も更新。

### 2026-12-25 / Claude Duet / 手順書の盤の写真を撮り直した(全 10 号機、日英、HTML・PDF)
- `docs/html/img/<号機>-N.webp`・`-pipe.webp`(1600×862、定格運転中)を今の盤で全部撮り直した。1号機は 5 枚、5・6号機は 6 枚になった(タブの数)。使わなくなった番号の画像は消した。
- 運転技術規程の盤の構成の表・図の題と、文中のタブの名前(1・5・6号機)、インターロックの番号(9号機、ST 65-01 → 吸気 65-01)を今の盤に合わせた。操作の順序と数値は変えていない。
- 組み直しは `node tools/manual/build.js <号機>`(英語は `--en`)。共通の書体に無い漢字を使うと `docs/html/font` が変わるので、改訂履歴の文もなるべく今ある字で書く。

### 2026-12-25 / Claude Duet / 発電所シミュレータ 2〜10号機: 盤の仕上げと計器を現代の中央制御室に合わせた
- 手本は東京電力 柏崎刈羽6・7号機の中央制御室。盤の並び・配管図の中身・押ボタンは変えず、色と指示計だけを替えた(ユーザーが見本で決めた)。1号機は古い炉なのでそのまま。
- 新規 `js/mcr.js`(2〜10号機の index.html だけが、ほかの js より先に読む)と `css/mcr.css`(最後に読む)。`window.PPMCR` がある時だけ、`js/mimic.js`(配管図の色)・`js/dial.js`(丸い計器→縦の棒)・`js/mastation.js`(調節計の目盛)が暗い盤の色で描く。各号機の図(canvas)の色は `js/mcr.js` の表で読み替える。新しい図を明るい紙の色で描いたら、この表に色を足す。
- あわせて直した不具合: 開いた直後の主操作盤が、タブを押すまで古い並びのままだった(`js/board4.js` の load)。警報窓が確認前に点滅していなかった(`!important` の色にはアニメーションが効かない)。4号機の 1 次系模式図で配管が容器の下に隠れていた。10号機のサブタブの指示計に目盛の数字が無かった(`data-range`)。3号機の再循環の表が 1280×800 で右端が切れていた。

### 2026-12-25 / Claude / 発電所シミュレータ 2〜10号機: 盤を 1号機と同じ組み方にした(公開 2026-12-25)
- なぜ: 1号機の 2 回目の見本に「それでよい」。窓・計器・ボタン・灯・番号の札は増やさず減らさず、並べ方だけを変えた。系統盤(配管操作)のタブは変えていない。
- 割り付けは `<号機>/<号機>-board.js`(書き方は `js/rbmk-board.js` と同じ)。部品の幅は HTML の `data-u`(升の数。`*`=全幅)で決める。欄の名の後の `+` は、余った高さを受け持つ欄(記録計・用紙)。伸ばす物の無い欄に付けても、普通の欄として余りを行の間に配る。
- `h`(要る高さ)は実際に測った数。**欄の部品・字・`css/board4.css` を変えたら、日英露・5 つの形で高さを測り直す**。足りないと、あふれた欄が右の外へ出る(`#views` の `__need` が `h` より大きいとこうなる)。
- 記録計は、大きさが変わった時に描き直す(`js/mimic.js` の `trend()` が `cv._re` に関数を置き、`board4.js` の `redraw` が呼ぶ)。
- 2・3号機の核計装の帯は、欄の目盛板(`.nsc`)の数字を帯の中に書く(`js/edgemeter.js` の `nsc`)。
- 8号機: MFT のトリップ・復帰は起動操作 01-01 の欄へ移した(部品は同じ)。
- 9号機: インターロック 65-01 は、HTML では ST・電源(`view-turb`)に書いてあるが、画面では 吸気・燃焼 のタブに並ぶ(`gtcc-board.js` の `src` と割り付け)。つまみは `gtcc-ext-ui.js` が後から作るので、作った直後に `PPBoard4.fit()` を呼ぶ(呼ばないと、次の並べ直しまで数秒出ない)。
- 盤の幅は、**列の一番多いタブ**の列の数で決める(`board4.js`)。主操作盤だけで決めると、列の多いタブが 1366×768 などで右へはみ出す。
- **手順書は直していない**(ユーザー「手順書いらんからはよ公開して」2026-12-25)。盤の写真・1・5・6号機のタブの名前・9号機のインターロックの番号(今は吸気・燃焼のタブ)は、前の盤のまま。→ 2026-12-25 に直した(上の項)。

### 2026-12-24 / Claude / 発電所シミュレータ 1号機: 盤を実物にならって全面的に組み直した(公開 2026-12-25)
- なぜ: ユーザー「スカスカの解消をさせたが意味がない。まったく直っていない。全面的に見直してやり直し。実際の盤・制御室を見て、十分似ているか・クオリティが同じかを基準に」。1 回目の見本(4 面に並べただけ)も「スッカスカやん」で不合格。その時に足した計器は「不要な計器は増やすな」と言われ、全部取り消した。
- 組み方: 欄の中の部品(銘板+窓・指示計・押ボタンの組・灯の組・切替スイッチ・調節計…)を約 24.5px の升で隙間なく詰める。途中の箱は `display:contents` にするだけで、部品は元の画面(`#view-xxx`)の中に置いたまま(マルチの担当・押した時の処理はそのまま)。同じ欄の窓は同じ割合で広げるので幅がそろう。
- 共通の部品 `js/board4.js`(詰め方)・`css/board4.css`(部品 1 つの形)、1号機の割り付け `js/rbmk-board.js`。割り付けは画面の縦横比ごとに 5 つの形(n=横の升の数、h=要る高さ)を持ち、列の下が全部そろう組み合わせを計算して決めた。`js/viewport.js` が `PPBoard4.size` で形を選ぶ。スマホは `order` の順に縦に積む。`PPBoard4.form = n`(形を固定)・`V.__need`(要る高さ)・`PPBoard4.probe` は調べる道具用。
- 並べた結果はタブごとに覚えておき(`KEEP`)、同じ大きさ・同じ言葉なら計算せずに戻す。後から部品の高さが変わったら `ResizeObserver` が並べ直す。
- 1号機のタブは 8 → 5(主操作盤/炉心・核計装/給水・タービン/系統盤/記録・保守)。インターロック 65-01 は記録・保守へ、停止時冷却 36-01・炉ドレン 36-11・給水ポンプ・脱気器は主操作盤へ、カバーガス 63-01・出力調整 33-11 は給水・タービンへ。窓・計器・ボタン・灯・札の数は、直す前と同じ 728 個(PC・スマホとも。番号の札 4 枚の種類だけ違う)。
- 定格で始めた時だけ、記録紙に始める前 20 分の線(定常+揺らぎ)を入れる(`app.js` の `seedPast`、`fluct.js` の `past`)。データの表には t≥0 だけ出す。
- 何も無い面(1920×970 で、部品にも記録紙にも覆われていない面): 主操作盤 43→30%、核計装 56・局所出力 42・炉心燃料 49→30%、給水復水 47・タービン 44→30%、記録・保守 66→55%(連絡票と履歴の空欄の用紙が大きい)。
- `css/base.css`・`css/field-report.css`: 書体が `"Power Panel Meiban"` だけで代わりの書体が無く、修理・交換の札が明朝で出ていた 3 か所を盤面フォント(Power Panel Maru)にした。
- 了承: ユーザー「それでよい」(2026-12-25)。残り 9 基も同じ組み方にした(下の記録)。

### 2026-12-24 / Claude / 新規: 鉄道の運転指令シミュレータ `web/rail-sim/`(公開 2026-12-25)
- なぜ: ユーザーの指示「鉄道の中央制御室、信号制御所の非常に硬派なシミュレータを作りたい」。まず Web、その後 Windows ソフトへ。最初に作った古い制御盤の版は「何もリアルじゃない」「古くせえのはいらねんだよ」で捨てた。今の指令所の写真を見て描き直した見本が「いいが、駅名、路線の形は関西のもので」で通り、阪急神戸本線で作った。
- 作った物: 運行表示盤(全線)+下の 2 画面(在線・手動進路制御/ダイヤ/運転整理/通告/設備状態/取扱)。PRC・連動・閉塞・1 日のダイヤ・運転整理・障害。計算は画面に触らず Node でも動く。
- **守ること**: 見た目は今の指令所の画面。古いてこ・モザイク盤にしない。列車の絵・3D は作らない。斜めの線の傾きは 1 種類。
- 資料と、確かめていない値は `web/rail-sim/REFERENCES.md`。作り・試験・まだ無い物は `web/rail-sim/README.md`。
- 確かめたこと: `tools/test_all.sh`(47 件)・`tools/test_ui.js`・`tools/shot.js`(1280×800〜2560×1080)。Edge は未確認。
- **スマホは対象外**(2026-12-25 ユーザーの指示「スマホでの動作の検討は一切不要」)。
- 公開先: https://mitsuhira1.github.io/Web_app/rail-sim/

### 2026-12-25(JST)/ Claude Duet / 手順書を新しい盤に合わせた
- 全 10 号機の手順書(日英 HTML・PDF)。OP: 弁が閉じた冷態から始める(弁の並べ・水張り・暖管)。OM: 配管操作の説明と写真。ARP: 1・4〜7号機の新しい警報窓。
- 共通の文は tools/manual/ompipe.js と arpvalve.js。build.js は号機を並べて組めるように _build-<号機>.html に分け、頁の下に 30px の余りを取った。
- 盤の並びを変えたら、docs/html/img/<号機>-N.webp(1600x862)と <号機>-pipe.webp を撮り直す。

### 2026-12-25 / Claude / 発電所シミュレータ(power-sim) 全10号機: 配管操作の作り直し・トレンド表示・警報音
- ユーザーの指示「実物の盤にない物はいらない」。**浮き出る通知・開く一覧・選択の黄色い枠・区画ボタンのランプ・絵のような塗りは置かない**(足し直さない)。阻止の理由は事象記録に残し、注意音を鳴らす(`js/put.js` の `PPPut.blocked`)。
- 弁は配管図の弁を押すだけで開閉する(2 段階操作はやめた)。右の盤は調節弁の操作器と条件の灯だけ。例外は途中の開度で使う「暖管バイパス」で、調節計(`js/mastation.js` の `jog`: 押している間だけ動く)を付けた。
- 「過トルク 復帰」と「現場員 出動」は右の盤の押ボタン(`js/mimic.js` の `PPMimic.vsv`)。復帰はトリップ中の弁を全部戻す。出動は押して点いている間に図の弁を押すとその弁へ向かい、もう一度押すと引き揚げる。マルチプレイは弁の `data-vcmd="tgl"` を `PPPipe.opFor` で開・閉・現場員に直して送る(`js/mp-plant.js`)。
- 記録計は全部、盤にはまった黒い画面のトレンド表示(`js/mimic.js` の `paper()`。東北電力 女川2号機の中央制御盤の資料 2015-02-19 図12 にならう)。紙・ペン・白い画面の物はユーザーが却下した。
- 配管図 28 面の切れ・浮き・かぶりを直した。警報音を大きくし、こもらせる加工をなくした(`js/sound.js`)。
- 手順書の画面写真と、弁の操作(選んでから開・停止・閉)の説明は古いまま。

### 2026-12-24 / Claude / 発電所シミュレータ(power-sim): 配管の実装メモ 8 項目(手順書 1-5 を除く)
- なぜ: ユーザーの指示「その順番で」。手順書は「別でやるので置いといて」と言われたので触っていない(新しい警報窓が手順書に無いため、`test_manual_{rbmk,bn800,candu6,vver1200,gthtr300}` は落ちる)。
- 入れた物と数字・対象外は `web/power-sim/docs/PIPING_REALISM_TODO.md` の各項の「入れた物」。1号機の弁固着・ポンプ保護、現場報告と修理・手動ハンドル、計装空気、開けっ放し/漏れ/逆流、暖管の温度、給水の満水、電動弁の過トルクと「復帰」、復水・循環水ポンプの保護。
- 計算は共用の `js/plants/pipe-valves.js`(`stepAir`・`heatPipe`・`stepFill`・`tqReset`・`stepPumpGuard`)、復水側は `js/bop-common.js`、1号機は `js/rbmk-bop.js`・`js/rbmk-pipe.js`。`js/lang-lock.js` は細い弁操作欄のボタンを幅固定の対象から外した。
- 試験: `tools/test_{warmup,fill,torque,cpcw_guard,piping_loss,hardcore_piping}.js`。

### 2026-12-24 / Antigravity / 発電所シミュレータ(power-sim): 配管操作リアル化の今後実装メモを保存(公開 2026-12-24)
- なぜ: ユーザーの指示「ダグアウト/LOTO以外を今後実装する要素としてメモして。メモをリポジトリに保存しといてを」。
- 変えたファイル: `web/power-sim/docs/PIPING_REALISM_TODO.md` を新設(案4補完の1号機弁固着/ポンプ保護・現場報告/修理連動＆手動ハンドル・計装空気独立系統・開けっ放し実損/中間絞り/シートリーク/逆流・手順書改訂、および拡張の暖管温度勾配/熱応力・フィル＆ベント・MOV過トルク保護・CP/CWポンプ保護横展開を整理。タグアウト/LOTOは対象外として明記)。

### 2026-12-24 / Antigravity / 発電所シミュレータ(power-sim) 全10号機: 配管操作の硬派化全面実装(案4: 2段階操作・実機インターロック・全難易度冷態閉・4〜7号機配管タブ新設、公開 2026-12-24)
- なぜ: ユーザーの指示「配管操作が簡単、単純すぎないか検討して。本物よりの硬派なシミュレータを目指している。」→「案4で」→「すべての難易度で、冷態では弁をはじめ閉じておく。」。
- **共通基盤・2段階弁操作UI(`js/plants/pipe-valves.js`・`js/mimic.js`・`js/plant-pipe.js`・`js/rbmk-pipe.js`・`css/mimic.css`・`js/mp-plant.js`・`js/app.js`)**:
  - `PPValves` を拡張し、MOV(AC/DC)・AOV(IA/FC/FO)・MAN の電源/計装空気フェイルセーフ(AC/DC 喪失で Fail-As-Is・IA 喪失で `fail` 側へ自動駆動)、途中停止(`stop`)・中間開度保持、弁固着故障(`valve.stuck`/`pvStick`)、共通物理ヘルパー(`stepWarm` 暖管/前後差圧ΔP/ウォーターハンマー、`stepPumpGuard` 吸込閉キャビテーション/吐出閉締切過熱＋ミニマムフロー回避)および日英露翻訳(`PPValves.tr`)を統合。
  - 配管操作タブを「ミミック盤/弁一覧で選択 → `#ppVctl` で `開`/`停止`/`閉`」の 2 段階操作に統一(駆動源バッジ・リアルタイム ΔP・開度%・インターロック/故障理由を表示、マルチプレイ弁操作同期も追従)。スマホ表示時の分割コンソール縦積み対応も追加。
- **既存 6 号機(1・2・3・8・9・10号機)の配管物理・冷態全閉化(`js/rbmk-bop.js`・`js/pwr-bop.js`・`js/bwr-bop.js`・`js/gtcc-bop.js`・`js/plants/engine-{pwr,bwr,steam,gtcc,hydro}.js`・`js/*-pipe.js`・`pwr/pwr-pipe-ext.js`・`rbmk.html`)**:
  - 全難易度で冷態/待機初期状態の主系統ラインアップ弁を全閉化(RBMK 待機 ECCS ポンプ弁等の安全待機弁は従来仕様維持)。
  - 1〜3・8・9号機に主蒸気暖管バイパス/ドレン弁(ΔP > 0.5 MPa 開阻止・未暖管/未ドレンで水撃)と給水ポンプミニマムフロー弁(締切過熱保護)を追加。2号機 PWR は RWST/格納容器サンプ吸込の相互排他・低サンプ開阻止、9号機 GTCC は燃料ガス DBB ベント弁(`fgVent` IA FO・燃焼中開阻止)、10号機揚水式水力は静水頭 ΔP(m) 表示＋バイパス均圧・吸出し管ゲート開確認インターロックを実装。
- **4〜7号機(BN-800・CANDU 6・VVER-1200・GTHTR300)の配管操作タブ新設＆炉型固有インターロック(`js/plants/engine-{bn800,candu6,vver1200,gthtr300}.js`・`{bn800,candu6,vver1200,gthtr300}/*-pipe.js`・`*-i18n.js`・`index.html`・`js/np-sysdiag.js`・`js/i18n-en-tabs.js`・`js/i18n-ru.js`)**:
  - 4号機 BN-800(3区画): Na 凍結域 `<150℃` での2次 Na 隔離弁開阻止/`NA_FREEZE` 警報、主蒸気暖管・給水保護。
  - 5号機 CANDU 6(3区画): SDC 高圧/高温(`>2.5MPa`/`177℃`)開阻止＋`2.8MPa` 自動閉鎖、出力中(`n>1%`)の SDS2 隔離弁閉阻止、HTP/FWP 保護・主蒸気暖管。
  - 6号機 VVER-1200(3区画): RHR 高圧/高温(`>3.0MPa`/`180℃`)開阻止＋`3.2MPa` 自動閉鎖、БЗОК 暖管・ПЭН 保護・СПОТ 弁。
  - 7号機 GTHTR300(2区画): 主 GT 駆動中(`brk || (!tgTripped && rpm>600)`)の SCS 逆流防止開阻止＋自動閉鎖(`SCS_REVFLOW`)、受動 VCS ダンパ閉警報(`VCS_CLOSED`)、He 在庫充填/排出弁インターロック。
- **テスト更新＆新規テスト追加(`tools/test_hardcore_piping.js`・既存 12 テストの冷態弁ラインアップ追記)**:
  - 全 10 号機の硬派配管仕様を網羅する専用テスト `tools/test_hardcore_piping.js`(85項目)を新設。冷態閉開始に伴い既存冷態起動テスト 12 本へ始動前弁開操作を追記(物理判定の緩和なし)。
- **確かめた**:
  - 変更/新設 JS 全本の `node -c` 構文チェック OK。
  - `node web/power-sim/tools/test_hardcore_piping.js`: **85 passed, 0 failed**、`node web/power-sim/tools/test_plant_lang.js`: **全部 ok**、関連既存 Node テスト 15 本(`test_manual_hydro`・`test_steam_drum`・`test_realism_fixes`・`test_op_limits_bwr`・`test_candu6_faults calc`・`test_bwr_recirc_speed`・`test_gthtr300_faults`・`test_gtcc_aux`・`test_original_rbmk`・`test_steam_vacuum`・`test_holdpoint`・`test_vver1200_faults`・`test_all_bop`・`test_rbmk_startup`・`test_op_limits`)全 PASS。
  - Chromium(Playwright)で全 10 号機×全区画(デスクトップ `1440×900` 日＋2段階クリック実操作、`1280×800` 英・露、`390×844` モバイル日)を自動監査し **AUDIT TOTAL ISSUES: 0**(エラー 0・SVG 重なり/枠外/継ぎ目またぎ/filter 0・日英露日本語漏れ 0・ボタン/コンソール崩れ 0)、主要画面スクリーンショットを目視確認。
- **確かめていない**: Edge・Safari・実機スマホ、マルチプレイ 2 端末実機同期、各号機冷態から全出力までの手動フル起動通しプレイ。

### 2026-12-24 / Claude / 発電所シミュレータ: 空きの多い画面を詰める(号機を足すたびにここを直す)
- ユーザーの指示「記録計が多すぎない？」「広く並べ直したらスカスカになるだけ」→ 大きな記録計を外し、関係の近い画面の欄をまとめてタブを減らす。欄・ボタンの間は広げない。部品は減らさない(欄の番号もそのまま)。
- 済み: 2号機(タブ 8→7。炉心・給水/タービン・復水/安全系・CVCS)、9号機(タブ 8→6。吸気・燃焼/HRSG・復水/ST・電源)、3号機(8→7)、8号機(8→7)、4号機(8→7。1次・2次 Na系/安全系・Na補機)、5号機(8→7。1次系・SG/停止系・減速材)、6号機(8→7。1次系・SG)、7号機(8→6。核計装・保護/タービン・再生器)、10号機(6→5。水路・ポンプ水車/6台機・補機・GIS。揚水裁定単価は記録・保守へ)。
- 1号機(タブは 8 のまま。`rbmk.html` と `css/panel-c.css` の終わり): 記録計 12-21・46-11・55-21 を小さくし、カバーガス 63-01 を局所出力へ移し、給水・復水とタービン・復水器の欄を配り直した(計器の間隔は広げない)。昇速制御の「TG 停止」が発電機の欄に重なり、発電機の欄の下が切れていたのと、スマホで 3 列のまま重なっていたのを直した。これで 10 基とも済み。
- 2 回目(同じ日の後半。残りの空き): 8号機のボイラ・給水/タービン・復水は 3 列の高さをそろえ、記録計を下に横長に置く形(`.pkw`)。4号機 タービン・復水器、5号機 核計装、6号機 保護、3号機 核計装は欄の割り付けを替えて列の高さをそろえた。1号機 核計装は記録計を中・右の列の下へ(中の列の下に下地が見えていた)。計数音の欄は `js/instr-sound.js` が後から差し込むので、列の割り付けを替える時は差し込む場所も直す(5号機は 13-91 の下、3号機は 11-51 の下)。
- 3 回目(「残り全ての空きも詰めて」。系統盤=配管操作は触らず、位置と大きさが前の版と同じことを全 10 基で確かめた):
  - 小さい欄は横に並べる: 計数音は 3号機=モードスイッチの右、5号機=RRS の右、6・7号機=警報窓の右。`js/pack.js` の `LAYOUT` で番号を `[ ]` に入れると横並び(`.pkr`)になる。9号機 ST・電源の 63-01 と 63-21 も横に並べ、記録計 56-11 が余りを受け持つ。
  - 8号機 排煙処理は 65-01 を 1 段に、記録計を下に横長に。主操作盤の起動操作・給水は並べ方を直した。2号機 主操作盤はガバナ弁の調節計を 51-01 の欄へ入れ、右の列を下まで伸ばした。10号機 主操作盤は 24-01・01-22・01-07 を下の段に並べ、記録計 42-11 を縦に伸ばした(盤照明 切替は 01-11 へ)。9号機の IGV 開度 22-08 は 22-11 の欄へ、導電率は 43-11 の欄へ移した。
  - 伸ばせる物が無い欄は、下に余る高さを行の間へ同じだけ分ける(`css/pack.css`・`css/panel-c.css`・`pwr/pwr-bop.css` の終わり)。1 行あたり数 px。大きく余る時はこれに頼らず、欄を並べ替える。
  - 警報履歴 12-02 は、記録が無い行にも用紙の罫線を引いた。
- マルチプレイの担当(`js/mp-plant.js`)は、欄の `v-<元の画面>` の印で決める。まとめる前の版と、2〜10号機の全ボタンの担当が同じことを確かめた。欄をほかの画面へ移す時も、この印を残す。
- 4〜7号機は、各画面の欄を `js/pack.js` が番号の札で探し、`*-tabs.js` の `LAYOUT`(画面ごとの列と欄の番号)のとおりに並べる。並べ替えは `LAYOUT` だけ直す。Antigravity が空きを埋めるために足した記録計(7 台)も、記録計を減らす指示に合わせて外した。
- スマホ(390px)では列を縦に積む(`css/pack.css` の終わり)。**欄を詰めた画面を足したら `tools/test_pack_mobile_browser.js` に号機を足して確かめる**(最初の公開 d13558c では、これが漏れて 2・3・8・9号機のスマホの画面がつぶれていた)。
- 残した記録計は小さい物だけ(2号機 55-21・63-21、9号機 46-11・56-11)。外した値は「記録・保守」の自由選択記録計で選べる(2号機 23 項目、9号機 19 項目)。どれを残すかは一般的な知識による判断で、出典は無い。
- 並べ方の共通の CSS は `web/power-sim/css/pack.css`(`.pk` 画面・`.pkc` 列・`.pkl` 2 列+下に幅いっぱいの欄・`.mrec` 小さい記録計)。まとめた欄には元の画面の印 `v-<元の画面>` が付き、号機の CSS は `:is(#_,.v-<元の画面>)` で当てる。
- 手順書の盤の名(「補機 65-01」→「ST 65-01」など)・運転技術規程の表と図・写真も日英で直した。

### 2026-12-24 / Antigravity / 発電所シミュレータ(power-sim) 4〜7号機: 全盤面・系統盤・モバイル・表示ロジックの詳細監査と全面修正(公開 2026-12-24)
- なぜ: ユーザーの指示「4-7もやって。」→ 監査報告 →「全部直して」→「公開して」。先行コミット(`47feb60` 5号機停止系定期試験・`99fa7ce` 4〜7号機起動保持点・`ce49838` 英語手順書)を取り込んだ上で、物理計算規則や手順書番号・警報題名・PDF を変えず表示バグ・重なり・はみ出し・空き・モバイル崩れを全件解消。
- **エンジン・冷態初期値・目盛・表示バグ修正(`js/plants/engine-bn800.js`・`js/plants/engine-candu6.js`・`js/edgemeter.js`・`{bn800,candu6,vver1200,gthtr300}/*-ui.js`・`*-tabs.js`)**:
  - `engine-bn800.js`: `getState()` に `feedT` を公開し冷態給水温度 `210℃` 固定を解消。`engine-candu6.js`: 冷態/高温待機開始時の `mode` を `'alternate'` 初期化に修正。
  - `edgemeter.js`: 標準刻み候補が合わない範囲(4号機 IR `[-11,-3]`・7号機 `13-14` `[400,950]`)でも中間目盛を描くフォールバックを追加。
  - 全 4 号機の `fmt()` で `-0` / `-0.0` を抑制。`*-tabs.js` の冷態初期値(`vib`・`dexp`・`brgT`・7号機 `resetAux`)、単位なし `kv()` での空 `<span class="unit">` 除去(`原因`・`停止棒 番号` 窓の継ぎ目解消)、`daLv` の 2 桁小数化誤マッチ修正(`daL$` アンカー)、56-01 `cpF` の見出し移設＋`CP-1..3` の 3 列均等化を実施。4号機 `#mainTab` 非表示時の `drawCore`/`drawRec` 無駄描画を抑止。開度窓は先行の `wByN`/`wCdN`/`wBkN`/`wPN`/`wWN`/`wTankN`/`wVcsN` 実装に統合し幅拡張・動的更新を確認。
- **主操作盤・多言語(`css/np-main.css`・`{bn800,candu6,vver1200,gthtr300}/index.html`・`vver1200-i18n.js`・`gthtr300-i18n.js`)**:
  - `#mainTab .strip` の数値窓幅・バイパス窓幅・各数値窓幅(`#wFp`・`#wVac`・`#wHtP`・`#wP1`・`#wFan` 等)を拡張。4号機 `31-01`/`32-01` は見出しへ `rpm` を移し 2 列並列のまま `1,000` 左桁切れと `51-01` 下端見切れを両立解消、`63-01` `SG-1..3` のはみ出しも解消。
  - 4〜7号機 `13-01` に反応度/制御棒/Xe 数値窓を追加して下部の空きを解消。5号機 `ステップバック` 折り返し・`#wRho` 字寸、7号機初期プレースホルダ(`1,200/3,212→275/600`)・重複 `挿入 %`・英訳短縮(`CORE (90 COLS)`)、6号機 `"11・12"` 訳を追加。全 4 号機 `#sysTab > .panel` に `id="diaWrap"` を付与。
- **系統盤・Na 模式図(`js/np-sysdiag.js`・`bn800/bn800-namimic.js`)**:
  - 全 4 号機の系統盤と 4号機 1次/2次 Na 模式図・タービン模式図について、要素重なり・近接・枠外・継ぎ目またぎ・配管かぶり・冷態 `ft` 固定値をすべて解消(日・英・露すべて重なり 0・はみ出し 0・近接 0・継ぎ目またぎ 0)。
- **サブタブ再配置・空き解消(`{bn800,candu6,vver1200,gthtr300}/*-tabs.{js,css}`)**:
  - 4号機 `pri`/`sg` のポンプ/MA 整列と `SG-1..3 隔離` 1 行化。
  - 5・6・7号機の `nis`/`pri`/`sg`/`tb`/`saf` で動的挿入される `計数音` 枠・新設の `起動 保持点 13-91`・5号機チャネル試験/部分落下試験も含めて 3 列配分を再均衡し、既存の定義済み記録計やダイヤル寸法調整で全タブの列空き・縦はみ出し・警報窓の孤立改行を解消。
- **モバイル対応(`css/simshell.css`)**:
  - `body.sim-page.sim-mobile` に 4〜7号機サブタブ(`.b7v`/`.c8v`・`.vgrid`・`.tbox`・`.evlog`・`.anng`・`.strip .nm` 118px・`.kv2col`・`.fz`・`.pensel`・`.pps-cells.c4`・`#sysTab > #diaWrap` `aspect-ratio:1264/686`)の縦積みスタイルを追加し、390×844 全 32 画面の横はみ出し・潰れ・文字見切れを解消。
- **確かめた**:
  - 変更 JS 全本の構文チェック(`node -c`) OK。
  - 関連 Node テスト全 19 本(`test_plant_lang.js`・`test_pr_lamps.js`・`test_holdpoint.js`・`test_candu_sdstest.js`・`test_manual_en.js`・`test_bn800_armmin.js`・`test_bn800_naleak.js`・`test_candu_refuel.js`・`test_vver_sgtr.js`・`test_gthtr_airingress.js`・`test_gthtr_precool.js`・`test_manual_{bn800,candu6,vver1200,gthtr300}.js`・`test_sbo47.js`・`test_vver1200_faults.js`・`test_gthtr300_faults.js`・`test_units_permissives.js`) 全 PASS。
  - Chromium(Playwright)で 3 解像度(`1440×900`・`1280×1024`・`1280×800`)×4号機×8タブ(日)＋日英露(`1440×900`)＋モバイル(`390×844` 全 32 画面)＋冷態 IC・固着窓の動的更新を自動監査＆主要スクリーンショット目視確認: 実行時エラー 0・パネルはみ出し 0・7セグ切れ 0・文字見切れ 0・列空き(>110px) 0・日本語漏れ 0・負ゼロ 0・ミミック重なり/枠外/近接/継ぎ目またぎ 0・モバイル横はみ出し 0。
- **確かめていない**: Edge・Safari・実機スマホ、マルチプレイ 2 端末同期。

### 2026-12-24 / Claude / 発電所シミュレータ: 英語の手順書(依頼書 C-12。号機を足すたびにここを直す)
- 済み: 1・2・3・4・5・6・7・8・9・10号機(各 5 冊)。画面を英語にすると手順書も英語版が開く。ロシア語の画面でも英語版(ロシア語版は作らない=ユーザーの指示)。
- 原稿は日本語のまま。訳は `tools/manual/en/<号機>.json` と共通の `en/common.json` の対応表(`fig:`=系統図の短い字、`win:`=警報窓、`th:`=表の見出し)。**日本語の原稿を直したら訳も直す**: `node tools/manual/en.js <号機>` で訳の無い文が番号つきで出る → 「番号<TAB>英語」のファイルを作り `node tools/manual/en.js <号機> <ファイル>` → `node tools/manual/build.js <号機> [文書名] --en`(HTML だけ。PDF は作らない)。訳の無い文が残ると組めない。
- 写真は `docs/html/img/<号機>-N-en.webp`(英語の盤)。号機を足す時は `js/manuals.js` の `EN_KEYS` に足す。
- 試験: `node tools/test_manual_en.js`(訳の抜け・数字・日本語の残り・文書番号と改訂・英語の写真)。

### 2026-12-24 / Claude / 発電所シミュレータ 4〜7号機: 起動の保持点(依頼書 B-9)
- 新しい共用の部品 `js/plants/holdpoint.js`(`PPSHold`)。起動して初めて出力を上げる時、4号機 40・70 %、5号機 60・80 %、6号機 40・75 %、7号機 50・75 % で負荷と出力の上昇が止まる。5 分平均の出力 ±2 %・炉出口温度 ±5 ℃ に 30 分収まると条件成立、「解除」(13-91)で次へ。出力・幅・時間・負荷を合わせる速さは推定。中身は `sim.hold`(保存・マルチで送る)。定格から下げて戻す時は止めない。
- 手順書: OP-04 と OM-05 に保持点。起動の時間は画面の操作で通して測り直した(OP-04 は 4号機 約4時間50分、5号機 約1時間30分、6号機 約2時間20分、7号機 約3時間55分)。
- 4〜7号機の開度などの窓が最初の値のまま動かない不具合を直した(`wBy`・`wCd`・`wBk`・`wP`・`wW`・`wTank`・`wVcs`。数字だけの `…N` の id を `PPPut.T` で書く。窓の id には np-main.css の幅が付いているので変えない)。
- 試験: `tools/test_holdpoint.js`(4 基を並列、約1分。LOG=1 で経過)。

### 2026-12-24 / Claude / 発電所シミュレータ 5号機: 停止系の運転中の試験(依頼書 B-6)
- `engine-candu6.js`: SDS1 を D・E・F、SDS2 を G・H・J の 3 チャネルに分けた(`_chan1`・`_chan2`・`testChannel`)。2 out of 3 で作動。1 つを試験にすると残り 1 つで落ちる。検出器のずれ ±0.3 % は推定。まん中のチャネルはずれ無しなので、ふだんの作動の値は変わらない。
- 停止棒の部分落下(`selectRod`・`testRod`)。1 本だけ 10 % 落として約 12 秒で引き戻す(10 % は推定)。反応度は 80 mk の 28 分の 1。
- 盤 63-12・63-14・63-22、手順書 OP-CANDU6-07(新)・OM・ARP、試験 `tools/test_candu_sdstest.js`。

### 2026-12-24 / Claude / 発電所シミュレータ: 2号機 ΔI の時間の窓、8号機 ドラムの上下の壁温(依頼書 B-4 の足し・B-7 後半)
- 2号機 12-11「ΔI 逸脱 連続」「ΔI 逸脱 24h」: `js/pwr-bop.js` にもうあった `afdOutMin`・`afdPenMin` を出すだけ。OM-PWR・ARP-PWR を、この窓を読む形に。
- 8号機 35-21「ドラム上部 壁温・下部 壁温・上下温度差」、差 50 ℃ 超で警報履歴 `DRUM_DT`(ARP-STEAM-24)。計算は `engine-steam.js` の `drumTopC`・`drumBotC`(時定数は推定: 上は熱くなる時 3 分・冷める時 60 分、下は循環しだいで 7〜25 分)。圧力・出力の計算には戻していない。
- 今までの起動(燃料 16 %)では差が約 60 ℃、「BPV 開」での減圧では約 55 ℃ になる。OP-STEAM を、昇圧はボイラマスタ 9 %(点火から約 48 分)、減圧は高圧・低圧バイパス 20 %(約 2 時間 35 分)に直し、画面のボタンで通して測り直した。試験 `tools/test_steam_drum.js`。

### 2026-12-24 / Claude / 発電所シミュレータ: 軽量化(全10基。公開 2026-12-24)
- なぜ: ユーザーの指示(夜中に承認なしで軽量化し、終わった部分は公開してよい)。物理の計算・盤の見た目・PDF のマニュアルは変えていない。
- **原因**: 4〜7号機の `render()` が、値の変わらない窓・ランプも毎フレーム書き直していた。そのたびに 7 セグの絵の作り直し・配置の計算・翻訳・各部品の見回りが動き、これだけで CPU をほぼ使い切っていた。
- **`js/put.js`(新。`PPPut`)**: `T`/`H`/`C`(前に書いた物と同じなら書かない)、`F`(数字の書式の使い回し)、`same`/`sameTrend`(記録計: 前と同じ記録・ペン・言葉なら描かない)、`watch`(盤の見回りを、関係する部品が足された時だけすぐに、数字の書き換えだけなら 1 秒後に)。全号機のページで `seg.js` などより先に読む。**毎フレーム動く所で窓・灯を書く時は、`textContent=` でなくこれを使う**。1 つの要素を `PPPut.T`/`H` とほかの書き方の両方で書かない(前の字を覚えて比べているので、書き漏れになる)。
- `js/needle.js`・`js/edgemeter.js`・`js/panel-std.js`・`js/lang-lock.js` の見回りを `PPPut.watch` に。`js/mastation.js` は、見えているかを全部まとめて読んでから針を動かす。`js/domq.js`・`js/difficulty.js` は同じ物を何度も探さない。
- 音: 使っている WAV 39 個を FLAC に(可逆。中身のサンプルは同じ。18.8MB→6.5MB)。`js/sound.js` の `file()` が `.flac` を読む。音を足す時も FLAC にする。
- 図: `docs/html/img` の SVG 15 枚を圧縮(28MB→14MB。3 倍に拡大して元と比べた)。
- 1〜3・8〜10号機: 灯の class を、同じ値でも毎フレーム書いていた所を `PPPut.C` に(2号機は炉心の図だけで毎秒 1 万回)。`js/lang-lock.js` は、1号機の見えていないタブの札を毎秒 4 回測り直し続けていた(測るための写しが、見回りをまた動かしていた)のを直した。
- **重さ**(手元の Chromium・1440×900。画面の処理に使った時間の割合。同じ時に前後を測った 1 回の値で、測るたびに数 % 動く): 4〜6号機 約 99%→47〜52%、7号機 99%→17%、1〜3・8・10号機は 1〜2 割ほど減(スクリプトだけなら 3〜4 割減)、9号機はもともと軽い。残りはほぼ、本当に動いている針・数字の描画。
- **軽くなって表に出た不具合を 2 つ直した**: (1) 4〜7号機のタブは中身が 0.25 秒ごとに書かれるので、開いて 0.06 秒後の窓の位置合わせ(`js/bezel.js`)が空の表示を測り、数字が 1px ほどずれた → 開いたらすぐ書く・0.4 秒後にもう一度測る。(2) 言葉を替えた後、値の変わらない窓が前の言葉のまま残った → 替えた時は `PPPut` が 1 回書き直す。
- 確かめた: `tools/test_*.js`(計算・手順書とブラウザの試験。4〜6号機のマルチ・英露の変更を取り込んだ後に流し直した)、直す前の版との全タブの比較(画素・部品の位置・灯)、日英露の切り替え、記録計の伸び・ペンの選び直し、WAV と FLAC の波形の一致。Edge・実機のスマホ・耳での確認はしていない。
- 見つけたが直していない物: `docs/CHECKLIST_PENDING.md` の先頭の節。

### 2026-12-23 / Claude / 発電所シミュレータ: 計器の音を全10基に足した(公開 2026-12-23)

### 2026-12-23 / Antigravity / 発電所シミュレータ(power-sim): 全6号機の配管操作タブ・モバイル・多言語・表示ロジックを詳細監査のうえ全面修正(公開 2026-12-23)
- ユーザーの指示「全体をみて、不自然にスペースが空いているところ、かぶっているところ、近すぎて違和感があるところ、バグのあるところがないか非常に詳細にチェックして」→ 監査報告 →「1で(全件まとめて修正して再検証・公開)」。
- **バグ修正(`js/app.js`・`js/rbmk-pipe.js`・`js/bwr-pipe.js`・`js/pwr-pipe.js`・`pwr/pwr-pipe-ext.js`・`js/mimic.js`・`js/plant-pipe.js`・`css/mimic.css`・`css/simshell.css`)**:
  - 1号機 RBMK: 冷態停止時の崩壊熱(約 1.1%)で上部モード灯が「高温 待機」点灯になる誤判定を `powerFrac`・圧力・冷却材温度基準へ修正(`js/app.js`)。`主操作盤` 表示中も `RbmkPipe.update` を常時回して `#sysBar` の `.sdot` とトレンド記録計を裏で生かすよう修正。`sec3` `ECCS 吸込弁 全開`/`吐出弁 閉` の `.some()` を `.every()` へ修正、DG 待機灯の故障参照を `!bs.broken.dg` → `!bs.broken.eccsd` へ修正。
  - 2号機 PWR: `sec0` `D.vac` フォールバックを `5.0 → 95.0` に修正。`sec2` `吐出母管` に実流量 `afwt t/h` を表示。`sec4` `CST 補給` 配管を右→左(復水器向き)に統一。
  - 3号機 BWR: `sec1` 停止中/吐出弁閉止中の給水ポンプが流量と赤ランプを表示していた問題を `st.feedPumpOn[k]` と実流量 `qk > 1` 判定へ修正。
  - 共通操作性・描画規約: 調節弁(傘付き)に `data-ctl="1"` を付与してポインタ・`role="button"`・誤クリックのビープ音を除去し、SVG 内 CSS `filter:brightness(.86)` を廃止(`opacity:.82` へ変更)。`Recorder.push` の時間逆行リセット閾値を `1s → 0.01s` に短縮、`plant-pipe.js` の `tick._bgT` falsy-0 判定を修正。
  - モバイル(`css/simshell.css`・`css/mimic.css`): `sim-mobile` で `#main`/`#mainView`/`#viewMain`/`#desk`/`#deskRow` に `display:flex !important` が無条件にかかり他タブ切替時に主盤面が隠れず重なっていた不具合を `:not([style*="display: none"]):not([style*="display:none"])` で解消。`#sysBar` 上部配置・折り返し・`.pp-mwrap` の `aspect-ratio:1264/400` 密着化で全 6 号機のスマホ縦積み表示を統一。
- **空きスペース・かぶり・継ぎ目線またぎ・近接の全面解消(全 6 号機 17 区画)**:
  - 全 17 区画にレイアウト実寸に合わせた専用 `seams` を設定し、分離器・弁・7セグ・銘板の継ぎ目線またぎと配管かぶりを解消(先行コミット `ecb4be2` の赤=開/運転条件灯・PWR 低温側 CVCS 分離・GTCC 三重圧独立配管・RBMK 炉心出口温度もすべて統合)。
  - 1号機 RBMK: `sec1` 左下に `主蒸気・タービン監視` 枠新設・MSR 縦管調整・`発生蒸気`/`タービン蒸気` 名称分離、`sec2` 脱気器幅拡大・`脱気器設定` 枠新設・`給水ポンプ ПЭН 1〜5` 統一、`sec3` `起動インターロック条件` 枠新設・`非常用母線` 実灯＋`kV` 追加・`熱交換器` 銘板退避・`61-25` インライン注入弁バー＋2×2 弁一覧化・全区画の丸計器枠題名を固有化。
  - 2号機 PWR: `sec0` 銘板/傘の離隔拡大と欠落ラベル補完、`sec1` `脱気器圧力`/`給水温度` 追加と脱気器幅拡大、`sec2` `自動起動条件` 枠新設・`TDAFP` 右側退避・`23-25` `蒸気入口弁` 全幅 1 行化、`sec3` スプレイ管下げ・`抽出`/`隔離弁` 左側配置・`低温側から` 退避、`sec4` `脱気器へ` 配管外退避と欠落ラベル補完。
  - 3号機 BWR: 弁/系統銘板の近接解消・欠落ラベル(`主蒸気`/`バイパス流量`/`真空`)補完・`給水温度` 配置均整化・`TG 運転` の英語表記を `TG RUN` に短縮(`bwr/index.html`)。
  - 8号機 石炭火力: `sec0` 左下 `ボイラ・再熱監視` 枠新設・`加減弁`/`HP バイパス弁`/取水縦管/循環水表示調整、`sec1` ドラム水位/圧力の独立ストリップ化と脱気器幅拡大。
  - 9号機 GTCC: `sec0` 右上 `GT 性能・監視` 枠新設・`燃料遮断弁` を加えた 1 列 4 行弁一覧(`vlistCol1`)で `51-25` 空隙解消、`sec1` バイパス弁銘板を弁下側へ移動・`ST 出力` 退避・右上 `HRSG・ST 監視` 枠新設・`蒸気バイパス` 追加で `53-21` を 6 弁対称化。
  - 10号機 揚水: `seams:[392,916]` 設定・`1号〜6号` 銘板を配管上側へ配置・上下池 `水位` ラベル追加。
- **多言語(日/英/露 `js/i18n-en-tabs.js`・`js/i18n-ru.js`)**:
  - `放水` の英訳を `OUT → OUTFALL` へ修正し、新設ラベルの英訳を `PPS_EN_TABS` へ追加。
  - `i18n-ru.js` に全 6 号機配管タブの露語訳を完全整備(`PPS_EN_TABS` の exact 照合で英語が残っていた全語・`SHAFT 3000 rpm` の小文字単位混在キー・`BYPASS`→`ВЫВЕД.` 誤訳・末尾の英語 `V`・40×40 条件灯はみ出しをすべて解消)。
- **確かめた**:
  - 変更 JS 全 12 本の構文チェック(`node -c`) OK。
  - 全 16 本の Node 手順書・物理・補機・故障テスト群(`test_manual_rbmk/proc/steam/gtcc/hydro`・`test_all_bop`・`test_bop_ops/coldstart/rated`・`test_rbmk_startup/faults`・`test_pwr_sglevel`・`test_bwr_feedpump/msiv`・`test_steam_vacuum`・`test_gtcc_aux`) 全 PASS。
  - Chromium(Playwright)で全 6 号機×全 17 区画×3 言語(計 51 画面)＋モバイル(`390×844`) 6 号機を自動監査＋目視確認: ページエラー 0、SVG 内 CSS `filter` 0、要素重なり 0、近接(<1.8px) 0、継ぎ目線またぎ 0、40×40 条件灯はみ出し 0、英露の日本語残り 0、露語の英語漏れ 0、モバイル崩れ/主盤面残留 0。ランタイム 6 項目(RBMK 冷態停止灯・裏 `.sdot`・`suctOk` `.every()`・BWR FWP 停止時 0 t/h＆緑灯・調節弁非クリック化・PWR 吐出母管 `t/h`＆CST 矢印向き)すべて動作検証済み。
- **確かめていない**: Edge・Safari、実機スマホ、マルチプレイ 2 端末同期。

### 2026-12-23 / Claude / 発電所シミュレータ 4〜6号機: マルチプレイ(C-11)、4〜7号機: 言語で窓が動かないように
- `js/mp-plant.js` に 4〜6号機の表。画面の変数は `window.<号機>Mp`、補機(M と fc)は `window.__<号機>Bop`(`js/bop-common.js` の `mpAux`)から出し入れする。運転の途中で初めてできる計算の名前は表の最後の列(`late`)に書く。
- **`web/power-sim/database-rules.json` の `pg` に bn800・candu6・vver1200 を足した → ユーザーが Firebase の画面に貼り直すまで、4〜6号機はオンラインの部屋で動かない**(同じブラウザの「ローカル」は動く)。
- `js/lang-lock.js` の `npCols`: 4〜7号機の名札の列を日英露の一番広い幅に決め、数字の窓の位置が言語で動かないようにした。試験 `tools/test_mp_nuc456_browser.js`(新)。

### 2026-12-23 / Claude / 発電所シミュレータ 4・5号機: 盤の英語・ロシア語(C-10)
- 表は `bn800/bn800-i18n.js`(431 語)・`candu6/candu6-i18n.js`(380 語)。仕組みは 6・7号機と同じ `js/i18n-page.js`。設定に「表示言語」。盤の札・記録の文を足したら、この表にも足す。
- 6号機のロシア語の右上「1К」は、1 が 7 セグの数字になるので「ПЕРВ.」にした。試験 `tools/test_plant_lang.js`(新。4〜7号機の訳もれ)。

### 2026-12-23 / Claude / 発電所シミュレータ 8号機: ミルの切り替え(B-7 の前半)
- ミルは、起動すると出口が 60 ℃ になるまで温めてから給炭し(冷えた時は約 3 分)、止めると約 2 分 残った石炭を払い出す(`js/steam-bop.js` の `warm`・`sweepT`)。前は押した瞬間に全量の石炭が出た。暖機中は「起動」、払い出し中は「停止」が点滅。60 ℃・3 分・2 分は推定。点火の時の A・B は前と同じ(すぐ運転)。
- 手順書 OP-STEAM-05 に切り替えの手順、EOP-STEAM-04、OM-STEAM-03。試験 `tools/test_steam_mills.js`(新)。ドラム上下の温度差は、盤に窓が増えるので見本を見せてから。

### 2026-12-23 / Claude / 発電所シミュレータ 9号機: 点火の失敗・失火と、パージのやり直し(B-8)
- **不具合**: トリップの後、惰性で回転数が点火帯(12〜35 %)を通る間に、前のパージの完了が残っていてパージなしで点火できた。トリップ・停止でパージの完了を消すようにした。
- 点火は、点火器を入れて約 3 秒で火炎を検出する。10 秒で検出しなければ燃料を止めて GT トリップになり、パージからやり直す(`js/plants/engine-gtcc.js` の `_stepIgnite`)。やり直しは NFPA 85 の考え方。3 秒・10 秒・点火の燃料 2 kg/s は推定。
- 故障 `fuel.press`(燃料ガスの供給圧力の低下。値 0〜1)と `ign.fail`(点火に失敗する回数)、訓練 G-L3。共用の js: `trouble.js`・`scenwin.js`。試験 `tools/test_gtcc_flameout.js`(新)。EOP-GTCC-10、OM-GTCC-05。盤の見た目は変えていない。

### 2026-12-23 / Claude / 発電所シミュレータ 4号機: 出力の自動(АРМ)の下限 17 %(B-5)
- 前は、17 % 未満では入らないのに、入れた後は 2 % まで自動のまま下がった。自動の目標の下限を 17 % にし(余った蒸気は БРУ-К へ)、КС の挿入などで 16 % を切ると手動に切り替わるようにした(`js/plants/engine-bn800.js` の `ARM_MIN`・`ARM_OUT`)。17 % と 16 % は推定(BN-800 の実機の値は見つからなかった)。試験 `tools/test_bn800_armmin.js`(新)、OM-BN800-04。

### 2026-12-23 / Claude / 発電所シミュレータ 2号機: AFD の時間制限と、推定臨界点 ECP の確認(B-4)
- **AFD の時間制限**(`js/pwr-bop.js` の `afdPenMin`・`afdOutMin`): 目標 ΔI ±5 % の外にいる時間を、出力 50 % 以上は 1 分を 1 分、15〜50 % は 0.5 分と数え、24 時間の合計が 1 時間まで。90 % 以上では 15 分以内。超えると警報窓「AFD 逸脱」が赤。数え方は NRC が公開している許認可文書の技術仕様書による(15 分と 90 % は号機で違うので、代表の値)。黄は、数え始めと同じ ±5 % にそろえた(前は ±5.5 %)。
- **ECP**: 前は今の状態で臨界になる濃度を毎回計算し直していて、実際の臨界と必ず合った。1/M の「基準」を押した時の値を控えて動かさないようにした。トリップの後はキセノンの分だけずれる。許容 ±50 ppm(±500 pcm)は 1号機と同じ値で、2号機としては出典を確かめられていない(推定)。
- 炉心の上下のキセノンの計算が 8 倍速だった。炉心全体のキセノンと合わないので、同じ速さに直した。
- 手順書 OP-PWR-03・OM-PWR-02・ARP・EOP-PWR-05。試験 `tools/test_pwr_afd_ecp.js`(新)。手順書の書体に 2 字を足した(全号機の共用)。

### 2026-12-23 / Claude / 発電所シミュレータ 2号機: 加圧器逃がし弁の開固着(TMI 型。B-3)と、盤の管の角のずれ(公開 2026-12-23)
- **故障 `valve.porvStuck`(値 = 弁の番号)**を `js/plants/engine-pwr.js` に足した。弁は開いたままだが、灯と開度は指令で点くので「閉」。見抜く手がかりは逃がしタンク PRT の圧力・温度・水位。訓練 P-L4、シナリオ `scenarios/pwr.porv-stuck-open.json`(使えるようにした)、EOP-PWR-02 の注意 2 件。
- **一次系の沸騰の計算**(`rcsVoidM3`・`rvLevelPct`・`subcoolK`・`coreCover`・`fuelDryC`)を足した。圧力が高温側の飽和圧力まで下がると止まり、蒸気が押しのけた水で加圧器の水位が上がる。安全注入を止めると、水が減っているのに水位が上がる。推定の値: 満水になった後の水の流量(蒸気の 1.8 倍)、蒸気の割合と原子炉容器の水位の対応、露出した燃料の蒸気冷却(水の 0.3 %)。
- 配管操作の逃がしタンクの窓は、流量(実機に無い計器で、答えが見えてしまう)から**タンクの圧力**に替えた。
- **管の角のずれ**: `js/mimic.js`(全号機共通)で、管の端を、直角に合う同じ色の管の外側の面にそろえる。太さの違う管でも角がはみ出さない。
- 試験 `tools/test_pwr_porv.js`(新)・`tools/test_scenario.js`。

### 2026-12-23 / Claude / 発電所シミュレータ: 配管操作タブの検査と直し(6 基)、計数音のマルチプレイ(公開 2026-12-23)
- 配管操作タブ(`js/*-pipe.js`・`js/plant-pipe.js`・`css/mimic.css`・`pwr/pwr-pipe-ext.js`)を全区画・日英・4 つの画面の大きさで検査して直した。**値の間違い**: 2号機の「吐出母管」の窓が実は SG 水位だった(外した)、PORV の流量の換算(1 弁 全開 210,000 lb/h = 約 95 t/h、圧力に比例)、破損した SG の水位の上がり(`sgtrBias`)が出ていなかった、1号機の「炉心出口」が入口側の温度だった(系統図と同じ式に)。**管のつなぎ方**: 9号機の中圧・低圧の蒸気が高圧と混ざって高圧車室へ入っていた、2号機の抽出と充てんが 1 本につながっていた、1号機の降水管と吸込母管が離れていた など。
- 条件灯の色を決まり(赤=開・運転、緑=閉・停止)にそろえた。4 字以上の語の灯は `.lw` で字を詰める。
- 計数音の切替スイッチ(`.cntpan`)は、マルチプレイで送らない(`js/mp-plant.js`。音は人ごと。前はゲストが押すとホストの音が変わった)。
- 残り: 配管操作タブのロシア語は、英語のままの札が多い(`js/i18n-ru.js` に無い)。

### 2026-12-23 / Claude / 発電所シミュレータ: マルチプレイの「運転開始」が効かない不具合(A-1)と、5号機の遅い試験(A-2)(公開 2026-12-23)
- A-1 は試験でなく**本体の不具合**だった: メニューが裏で先読みしている号機の枠(`js/play-host.js`)が、タブの覚え(sessionStorage)を見て同じ人としてルームに入り直し、「運転開始」で画面を移る時に古い「ロビー」の中身で部屋を上書きしていた。号機を選んですぐに部屋を作ると起きる。`js/multiplayer.js` の `init` で、見せていない先読みの枠はルームに戻らないようにした。試験は `tools/test_mp_room_browser.js`。
- A-2: `tools/test_candu_refuel.js` は 8 分 14 秒 → 30 秒。原因は飽和温度の計算(60 回の二分法)。`js/plants/engine-candu6.js`・`engine-vver1200.js`・`engine-bn800.js` の `tsat` をニュートン法に替えた(差は 0.000001 ℃ 以下、試験の値は同じ)。
- `tools/test_candu6_faults.js` の「投入の途中」は、確かめる前に投入が終わることがあったので、途中の状態を作ってから確かめる形にした。

### 2026-12-23 / Claude / 発電所シミュレータ: メニューの「運転マニュアル」タブを DCS 風に作り直した(公開 2026-12-23)
- 概要を 10 基とも書き直した(原理・系統と設備・特徴・役割と運用・長所・短所・実際の使用例・歴史・**事故とトラブルの記録**・主要仕様・制限・自動停止・タービントリップ・初期条件、日英)。中身は新しい `js/overview-data.js`(メニューだけが読む)。数値の表は `tools/manual/<号機>/om.js` と同じ値なので、**片方を変えたら両方直す**。事故・歴史は出典を確かめた事だけを書く(出典名はファイルの先頭)。
- 日英を替えても動かない: `js/manuals.js` の `bi("日本語|English")` が両方の字を同じマスに重ねて置き、使わない方を隠す。替える時は `.man-doc` の `data-l` だけ(開いている文書と送った位置も残る)。
- `js/manuals.js` から古い本文と使っていないモーダルを外した(`openModal` は `js/manwin.js` のメニューを開くだけ)。`js/manwin.js`・`css/setwin.css` の使っていない所と、号機の画面の `css/manual.css` の読み込みも外した。

### 2026-12-23 / Claude / 発電所シミュレータ 1・2・4〜7号機: 出力領域の計器 1 台ごとの灯と、手順書への書き足し(公開 2026-12-23)
- ユーザーの指示「他の号機にもつけてね」「マニュアルも書き足すこと」。核計装のタブに、計器 1 台ごとの **高高・高・ダウンスケール** の灯を足した。部品は `js/pr-lamps.js`(`PPPrLamps`)、CSS は `css/ctlsw.css` の終わり。設定値(高/高高 %): 1号機 PR 105/110、2号機 N-41〜44 103/118(P-10 の低設定を阻止するまで 25)、4号機 PR 105/110、5号機 ROP 104/122、6号機 АКНП 104/107、7号機 PRM 105/110。ダウンスケールは全部 3 % 未満。高高はスクラムの復帰まで残る。
- バイパスの灯は 3号機だけ(ほかの号機には計器を外す仕組みが無い)。2号機の出力領域の「超過」(103 %)は、同じ値の「高」に置き換えた。8〜10号機は原子炉が無いので対象外。
- 手順書: 1〜7号機の運転技術規程(OM の 04)に「出力領域の灯」の表を足し、核計装の写真を撮り直した。**`tools/manual/build.js` は作業ファイル `docs/html/_build.html` を共有するので、号機を並べて同時に組まない**(混ざる)。
- 試験: `tools/test_pr_lamps.js`(新)。

### 2026-12-23 / Claude / 発電所シミュレータ 3号機: APRM の灯と、スクラム後の出力の直し(公開 2026-12-23)
- **核計装の記録計(11-61)の右に、APRM 1 台ごとの灯 4 個 × 4 台**を足した(高高=赤・高=橙・ダウンスケール=白・バイパス=白。`bwr/index.html` の `.aplamps`、判定は `js/bwr-bop.js` の `c.hh`・`c.hi`・`c.dn`)。高高・高は保護と同じ設定値(起動モードは 15%・12%)。高高はスクラムの復帰まで点いたまま。ダウンスケールは 3% 未満。バイパスは操作がまだ無いので点かない。並びと色は米国の BWR の訓練教材(NRC の公開資料。検索結果の引用で確認)を参考にした。
- **スクラム後の出力が画面では約 0.7 秒で 0 に落ちていた不具合を直した**(`js/plants/engine-bwr.js`。炉動特性の刻みが固定 0.0025 秒で、反応度が深いと発散していた。1 秒刻みの試験では出なかった)。今は 2 秒で約 6%、約 25 秒で 3% 未満。1・2・4〜7号機に同じ不具合は無い。試験は `tools/test_bwr_protect.js`。
- `test_bn800_faults.js`・`test_candu6_faults.js` は前から落ちる。`test_candu_refuel.js` は 280 秒で終わらず未確認。

### 2026-12-23 / Claude / 発電所シミュレータ: 中性子の計数音・停止中の警報の始まり方(公開 2026-12-23)
- なぜ: 川内1号機の起動の動画の「ピッピッ」(中性子の計数音)を入れたい、火力・水力にも計器の音がほしい、というユーザーの指示。音どうしが似て分からなくなるのは避ける。
- 何を: `js/instr-sound.js`(新)。計数音(原子力7基。計数率と分周でガンマ分布の間隔。1720 Hz)。記録計の打点と記録プリンタの音は一度入れたがユーザーの指示で廃止(入れない)。核計装のタブに「計数音」の枠(検出器・分周の切替スイッチ)。2・3号機は全幅の記録計を 2 列に縮めて左下に置いた。
- つなぎ: `js/sound.js` の api に `bus`・`simState` を足した。警報音は 500〜1400 Hz、弁の「ピッ」は 2350 Hz なので、計数音の高さはその間から動かさない。継電器の「カチッ」は押ボタンと紛らわしいので入れない。
- 停止・待機の状態で始めた時に、もう出ている警報(TGトリップ・復水器真空低など)は確認済みから始める(点灯だけ。模擬時間 2 秒まで。1・4〜9号機。1号機は低出力も)。4〜7号機は初期条件を選び直すと音だけ前の計算を見続けていたので直した(`js/sound.js`)。
- 触ったファイル: 上のほか `js/ctl-plants.js`・各号機の html・`js/manuals.js`・翻訳の表・`CREDITS.md`。

### 2026-12-23 / Antigravity / 発電所シミュレータ(power-sim): 全6号機の配管操作タブを案B+C統合(高密度2段構成)へ刷新(公開 2026-12-23)
- ユーザーの指示「配管操作の部分のタブ内がスカスカなので改善案を出して」→ 案A〜Dを実機画像付きで提示 →「案Bを採用。どうしてもスカスカな部分は案C(複数タブ統合)も取り入れる」→「OK。公開して」。
- **レイアウト刷新(`css/mimic.css`・`js/mimic.js`・`js/plant-pipe.js`・`js/app.js`)**:
  - 上段: ワイド高密度ミミック盤(`1264×400`)に統一(建屋・格納容器の破線区画、SG U字管・冷却管束・熱交コイル・タンク水位塗り・先細りタービン車室・可逆流路表示灯など)。
  - 下段: 全号機を 1号機と同じ金属系 `.panel`＋白銘板 `.mp`＋黄 `.tagplate` に統一したコンソール帯(`214px`)。左=丸形アナログ計器 4 連、中央=20 分履歴の紙トレンド記録計(`PPMimic.Recorder`、裏で全区画を常時記録)、右=調節計(`PPSMA`)・弁開度 `%` 一覧・40×40 正方形条件灯 `.ind.sq`(1号機 `復水・給水` のみ調節計 7 本全高 1 列の `has-ma7`)。
  - 上部 `#sysBar`: プルダウン `#sysSec` は互換用として隠して同期維持しつつ、状態灯付き区画ボタン列 `.sec-tabs` を常設。モバイル縦積み(`body.sim-mobile`)対応。`.pp-dl > svg` の子セレクタ徹底(7 セグ `svg.seg7` 保護)。
- **全6号機の盤刷新・案C統合**:
  - 1号機 RBMK(`js/rbmk-pipe.js`): 4区画維持(手順書準拠のポンプ銘板 `P-1..8` / `КЭН-1..3` / `ПЭН-1..5` / `ループ 1..2` も統合)。
  - 2号機 PWR(`js/pwr-pipe.js`・`pwr/pwr-pipe-ext.js`): 5区画(`21-21`〜`25-21`)維持(ARV 元弁 `arvB1..4`・SG個別圧力 `sgP4` 反映・手順書 5 冊との整合を完全維持)。
  - 3号機 BWR(`js/bwr-pipe.js`): 4→3区画(`再循環`＋`RCIC` を `再循環・RCIC` に統合)。
  - 8号機 石炭火力(`js/steam-pipe.js`): 3→2区画(`主蒸気`＋`循環水` を `主蒸気・循環水` に統合。右パネル札を `43-21` にして手順書と完全整合)。
  - 9号機 GTCC(`js/gtcc-pipe.js`): 3→2区画(`HRSG 蒸気`＋`循環水` を `HRSG・循環水` に統合。右パネル札を `53-21` にして手順書と完全整合)。
  - 10号機 揚水(`js/hydro-pipe.js`): 1区画をワイド高密度化(上下池水位塗り＋可逆流路方向灯＋バイパス弁/入口弁分離＋個別機流量 `unitShare`/`unitRun` 反映)。
- **多言語(`js/i18n-en-tabs.js`・`js/i18n-ru.js`)**: 新設した見出し・計器名・条件灯・弁一覧の英語訳を `PPS_EN_TABS` へ追加、ロシア語訳を `i18n-ru.js` へ追加。
- **確かめた**:
  - 全 12 本の JS 構文チェック(`node -c`) OK。
  - 全号機手順書テスト(`test_manual_proc.js` / `test_manual_rbmk.js` / `test_manual_steam.js` / `test_manual_gtcc.js` / `test_manual_hydro.js`)および物理・補機回帰テスト全 PASS。
  - Chromium(Playwright)で全 6 号機×全 17 区画を 4 解像度(`1280×1024`・`1280×800`・`1440×900`・`1920×1080`)＋モバイル縦積み(`390×844`)＋日/英/露で確認: ページエラー 0、はみ出し/衝突 0、英語モードの日本語残り 0、全 6 号機の実弁クリック(`arvB1` 含む)で `is-o → go-c` 動作を確認、全区画スクリーンショット目視確認済み。
- **確かめていない**: Edge・Safari、実機スマホ、マルチプレイ 2 端末同期での弁操作。

### 2026-12-23 / Claude(Duet) / 発電所シミュレータ: 6号機の不具合 88〜105 を直した(公開 2026-12-23)
- 計算 `js/plants/engine-vver1200.js`: 崩壊熱 5 群、SG ごとの圧力(隔離した 1 基だけ上がる)、SG 水位 高 +0.7 m のトリップ、ГЦН 2 台停止の АЗ、高圧注入の信号と止まる条件、真空の無い時の БРУ-К 閉止、補給の隔離、1 次冷却材の漏えい(`loca`)、余熱除去で 70 ℃ まで。設定値で資料の無い物は式の横に「推定」と書いた。
- 盤: 第 10 群・順送りの「停止」、警報窓の 25 枚目「復水器真空 低」、札の番号の重なりを無くした、63-11 の行は作動した原因だけ点く、タービン補機と真空・給水・トリップをつないだ。
- 英語・ロシア語: `vver1200/vver1200-i18n.js`(仕組みは `js/i18n-page.js`)。手順書の訳は全号機とも無い。
- 共通の物: `js/bop-common.js`(hwCtl。会話A の枝と同じ文)、`js/trouble.js`(N6-L4 を足し、N6-M2 は盤の「停止」で止まる)、`js/sound.js`(VAC_LO)、`js/np-sysdiag.js`(給水温度)。
- 手順書 5 冊は、直した計算で測り直した値。昇温 20 ℃/h・降温 30 ℃/h に合わせて起動と冷却を作り直し、EOP-VVER1200-11(漏えい)・12(SG 伝熱管の破断)・13(全交流電源喪失)を足した。試験は `tools/test_vver1200_faults.js`、`tools/test_manual_vver1200.js`。

### 2026-12-23 / Claude(Duet) / 発電所シミュレータ: 7号機の不具合 106〜123 を直した(公開 2026-12-23)
- 計算: 崩壊熱 5 群、制御棒価値と冷態の余裕、中性子源、送風機 1 台ごと、外気温、停止時冷却系を別の流路に、低流量の再生器、GT トリップ中のバイパス弁 全開保持、系統電圧・同期外れ、RSS の復旧、圧力低の設定値の可変。`js/plants/engine-gthtr300.js`。
- 盤: 札の番号の重なりを無くした(63-01、22-10 ほか)、送風機 1〜4 のボタン、RSS 復旧、信号の灯は働いた物だけ。
- 訓練: 外気温度の上昇、系統電圧低下・同期外れ。ランダム訓練に 7号機を足した。
- 共通の物: `js/op-limits.js`(7号機の負荷変化率 5 %/分。起動直後の最初の変化を超過と数える誤りも直した。5・6号機にも効く)、`js/trouble.js`、`js/np-sysdiag.js`、`scenarios/common.training-random.json`、`sound/voice/lines.tsv`。
- 英語・ロシア語: 仕組みは新しい `js/i18n-page.js`(4〜6号機に入れる時もこれを使う)、表は `gthtr300/gthtr300-i18n.js`。
- マルチ: `js/mp-plant.js` に 7号機の表を足した。見出しは表示の言葉によらず日本語の元の字で役割を決める(全号機に効く)。`js/multiplayer.js` の号機の名前、`database-rules.json` の号機の名前も足した。**Firebase の規則は、公開の時にコンソールで貼り直すまで 7号機のルームの位置表示が書けない。**
- 手順書 5 冊は、直した計算で冷態→定格→停止→処置を通し直して測った値。試験は `tools/test_gthtr300_faults.js [a|b|c]`、`tools/test_manual_gthtr300.js`、`tools/test_mp_gthtr300_browser.js`。

### 2026-12-23 / Claude / 発電所シミュレータ: 不具合の一覧(123件)を順に直している(123件 全部済み・公開)
- **5号機(75〜87)を直した**。計算は `js/plants/engine-candu6.js`、盤は `candu6/candu6-tabs.js` の `feedEngine`(補機の状態を計算へ渡す。6号機の 95 も同じ作りが使える)、復水の `hwCtl` は `js/bop-common.js`(指定した号機だけ)。足した操作: 毒物 添加・保証停止「投入」・急速冷却 MSSV。足した故障: N5-M2 重水の漏えい・N5-M3 減速材の冷却喪失。手順書は OP-05(保証停止まで)・OP-06(毒物の添加で再起動)を書き直し、EOP-11・12、ARP-25 を足した(前の ARP-25・26 は 26・27)。試験 `tools/test_candu6_faults.js`(`calc1|calc2|ui1|ui2`)。
- 5号機の全交流電源喪失は ASDV だけでは SG の圧力が 0.35 MPa まで下がらず落差の給水が入らない(83 で流量を圧力に比例させたため)。実機と同じく MSSV を開ける。
- 一覧に通し番号を付けた(済み 1〜74、残り 75〜123)。**2 つの会話で同時に進める**: 会話A は 75 から、Claude Duet は 123 から後ろ向き。決まりは `docs/handover-20261223-power/不具合の一覧.md` と `Duetへの引き継ぎ.md`。
- 公開側で作り直された 4〜7号機の盤(`css/np-main.css`・`js/np-sysdiag.js`)を取り込んだ。ポンプの「起動」「停止」は回り上がり・惰性の間、光っている方が点滅する(`pumpBtns`)。手順書の盤の写真 32 枚も撮り直した。
- 一覧と済んだ号機は `docs/handover-20261223-power/不具合の一覧.md`。手順書の数字・文も同じ時に直す(組んだ後は全冊の書体を確かめる)。
- 共通の部品で変わった所: `js/bop-common.js` のタービン(振動 7.1 mm/s・軸受 110 ℃ で止まる。伸び差は `dexpTrip`、制御油は `ehcTrip` を渡した号機だけ)/`js/ctlsw.js` の切替スイッチの `step`(左半分・右半分で 1 つずつ、端で止まる)/マルチ(`js/mp-plant.js`)で 2・3・8〜10号機の補機の状態も配る(`snapshot.bop`。5 桁に丸める)。試験 `tools/test_mp_bop_browser.js`・`tools/test_bwr_protect.js`。
- 伸び差のトリップは、冷えた軸へ熱い蒸気を入れる 8号機では起動のたびに働くので付けていない。
- 1号機の計算(`js/engine.js`): 棒は 1 本ずつ動く時は入れれば必ず反応度が減る(`rodStaticPcm`)。黒鉛の先端の正の効果は、全部を一度に入れた時(AZ-5・AZ-1)だけ(`tipScramFrac`)。古い保存は `rodModel` が無いので読込の時に差を相殺する。`js/rbmk-bop.js` に所内電源・配管・棒駆動装置の修理、振動、警報窓 19〜21。試験 `tools/test_rbmk_faults.js`。
- 4号機の計算(`js/plants/engine-bn800.js`): 崩壊熱は 2号機と同じ 5 群(`DECAY_GROUPS`)。АП は ГЦН-1・ГЦН-2・給水ポンプ・タービンの停止で働く(`_ap`)。給水の自動は炉入口 Na を保つ(停止中 約 370 ℃)。БРУ-К は超えた分だけ開き、真空 40 未満で閉じる。安全弁は 16.0 で開き 15.2 MPa で閉じる。ドレンしたループは「充填」、隔離した SG は「通常」で戻せる。試験 `tools/test_bn800_faults.js`。
- 4〜7号機に共通: 警報窓の点滅は CSS の `blink`、保存に補機の状態(`aux`)が入る、初期条件を選び直すと補機も戻る。ランプの `lamp g` は `js/panel-std.js` が「点灯」と読むので、停止中は色の印を付けない。
- 手順書を組んでも、新しい字が無ければ共通の書体は書き直さない(使っている字は `tools/manual/proc-chars.txt`)。

### 2026-12-23 / Claude / 発電所シミュレータ: 1・4〜10号機の手順書 各 5 冊(引き継ぎの取り込み+9・10号機の仕上げ。公開 2026-12-23)
- 1・4〜8号機は別の会話からの引き継ぎ(`docs/handover-20261223-power/README.md`)。1号機は画面のボタンで通し、違う所だけ直した。9号機は画面で通して仕上げ、10号機は新しく作った(OP 7・EOP 15・ARP 21・OM 7・SIM 2 文書)。原稿 `tools/manual/<号機>/`、試験 `tools/test_manual_<号機>.js`(2・3号機は `test_manual_proc.js`)。
- 組むと共通の書体 `docs/html/font/proc-*.woff2` が変わる。どれかを組んだら、使う字が全冊ぶん入っているかを確かめる(今回は全号機を組み直した)。
- 見つけた不具合は直さず `docs/handover-20261223-power/不具合の一覧.md` に書いた(A〜D は直す順のおすすめ)。直したら手順書の数字・文も合わせる。
- 鉄管の圧力の最大値は 0.02〜0.05 秒の刻みで測る(0.25 秒だと低く出る)。

### 2026-12-23 / Claude / 発電所シミュレータ: 3号機の手順書 5 冊を実物の書式で作り直した(公開 2026-12-23)
- 2号機と同じ形: EOP-BWR-00〜11・ARP-BWR-01〜12(警報窓 1 枚に 1 文書)・OP-BWR-01〜05・OM-BWR-01〜07・SIM-BWR-01〜03。原稿は `tools/manual/bwr/`、組むのは `node tools/manual/build.js bwr`。EOP・OP は盤のボタンで最後まで通し、数字はその結果。
- **次の号機を足す時**: `js/manwin.js` の `PROC_UNITS`、`js/manuals.js` の `PROC_KEYS`(日本語の概要は `controls` から `tips` までを消す。英語は残す)、`tools/test_manual_proc.js` の `UNITS`。警報窓 → ARP の番号は、窓の並び順(`js/difficulty.js`)。2号機の文を写さず、その号機のコードで値とトリップの有無を確かめる。
- 通して見つけ、直した物: 信号で閉じた MSIV が盤(69-01・系統盤)では開のままだった → 弁そのものが閉じ、信号が消えても運転員が開けるまで閉じたまま(`engine-bwr.js`、試験 `tools/test_bwr_msiv.js`)/給水加熱器を失っても給水温度の指示が 216 ℃ のままだった/2・3号機は止まった後にスクラム(トリップ)のボタンを押せなかった/2・3号機の概要(英語)の古い設定値/2号機の操作説明のマルチの役割の表。
- `tools/test_manual_pwr.js` は `tools/test_manual_proc.js` に名前を変えて号機共通にした。

### 2026-12-22 / Claude / 発電所シミュレータ: 3号機の停止時冷却・低圧注水・バイパス弁・水位高 L8 の計算を直した(公開 2026-12-23)
- 停止時冷却(RHR の SDC)にしても炉水が冷えなかった → 除熱 = 弁 × 1 台 0.67 MW/K × (炉水 − 補機冷却水) を `js/plants/engine-bwr.js` の熱と圧力の収支に入れた。降温 50 ℃/h までに自動で絞る。0.95 MPa 超・水位低 L3 で自動隔離(`js/bwr-bop.js`)。
- 低圧注水(LPCI)は S/P の水が減るだけで炉に入っていなかった → 1 台 117 kg/s が 2 MPa 未満で入る。
- タービンバイパス弁: 停止中に 18 % と全閉を繰り返していた → 開度(`bpvPos`)で動かし、手動は主操作盤 5 %・設定器 53-12 は 1 % 刻み。圧力設定の下限を 1.0 MPa に(68-11・53-11 の目盛は 0〜8)。
- 水位高 L8(+0.85 m)でタービンと給水ポンプが一緒に止まる(前はポンプだけ +1.5 m まで回っていた)。
- 試験 `tools/test_bwr_sdc.js`(約 15 秒)。定格 → 0.95 MPa 2.3 時間 → 93 ℃ 4.0 時間 → 60 ℃ 5.0 時間、降温は最大 51 ℃/h。

### 2026-12-22 / Claude / 発電所シミュレータ: 2号機の余熱除去の計算を直し、手順書を低温停止まで延ばした(公開 2026-12-23)
- 前は温度を 45 ℃ へ直に引き下げていて、熱の収支・加圧器の水位に入っていなかった(142 ℃ で振れ、148 ℃ から下がらない)。`js/plants/engine-pwr.js`: 除熱 = 弁 × 1.06 MW/K × (一次系 − 補機冷却水)。冷却器の出口弁は降温 50 ℃/h までに自動で絞る。起動の条件に一次圧力 2.8 MPa 以下を足し、4.7 MPa を超えると自動で止まる(`js/pwr-bop.js`)。
- 一緒に直した物: SG 二次側の熱容量を温度あたり一定に(低い圧力で小さすぎた)、SG の水が 0.2 MPa の飽和温度より下まで冷える、崩壊熱を ANS-5.1 に合わせた(1 日後が 2 倍あった)、加圧器水位が 55% より低いと充てん流量が増える(最大 4 L/s)。前の保存も読み込める。
- 画面のボタンで定格 → 低温停止(60 ℃)まで通した: 約 7 時間、降温は最大 50 ℃/h、加圧器水位 50〜55 %。昇温は約 11.5 時間に伸びた。OP-PWR-05・02、OM-PWR-02・05、SIM-PWR-03 を書き直した。
- 試験 `tools/test_pwr_rhr.js`(約 20 秒)を足した。2号機の試験は全部合格。崩壊熱が大きすぎるのは 4〜7号機も同じ(直していない。CHECKLIST)。

### 2026-12-23 / Claude / あそび箱(pc-firebase): ヨットのルール動画 7 本と、動画の一覧の直し(作業ブランチだけ。公開はまだ)
- 旧版 3 本 → `ya-v2-step1〜7`(何をするゲームか・振る・残して振り直す・書く・ボーナス・役ができない時・おしまい)。台本 `tools/rule_video/yacht.cjs`・局面 `yacht-plan.mjs`。文面(`js/rules-steps.js`)も直した。`sw.js` は `asobipcfb-20261223-yacht-1`。
- `docs/RULE_VIDEO_STATUS.md` は、ほとんどのゲームが「旧版」のままになっていたが、公開中の `js/rules-steps.js` ではもう新しい動画になっていた → 実際に合わせて直した。旧版のままなのは chinese・ludo・backgammon・go・mahjong の 5 つ。**作業の前は、一覧でなく `js/rules-steps.js` の `src` を見る**。
- **確かめていない**: 実機、Edge・Safari。

### 2026-12-23 / Claude / あそび箱(pc-firebase): 神経衰弱のルール動画 6 本を録り直した(公開 2026-12-23)
- 前の `mm-v2`(公開ページに載っていた)は、取った札が表のまま残る・外れは相手がめくると裏に戻る、という古い動きの説明だった。今は、取った 2 枚は約 1 秒後に消え、外れは約 1.2 秒後に裏へ戻る。
- `mm-v3-step1〜6`。台本 `tools/rule_video/memory.cjs`・局面 `memory-plan.mjs`。`nine.cjs` の `run` に `o.setup`(設定の画面で選ぶ物。ここでは 26 枚)を足した。文面(`js/rules-steps.js`)も直した。`sw.js` は `asobipcfb-20261223-mem-1`。
- 見た目の動きを変えた時は、ルール動画の説明も古くならないか確かめる。**確かめていない**: 実機、Edge・Safari。

### 2026-12-23 / Claude / あそび箱(pc-firebase): ババ抜きのババの場所と、ごいたの設定の言葉を直した(公開 2026-12-23)
- ユーザーの指示「ババ抜きとごいたも直して」(QM33・QM34)。
- ババ抜き(`core/games/oldmaid.mjs`): 引くたびに並べ直して、ババが必ず左端に来ていた(「手札を混ぜる」も次に引くと元に戻った)→ 引いた札は手札のばらばらな場所に入り、残りの並びは変わらない。「手札を混ぜる」は本当に混ぜる。乱数の種は対局の始めに決めて状態に持つ(再生・続きから・通信対戦で同じ並びになる。画面のデータには出さない)。
- 設定の名前を `shuffleHand` → `mixHand` に変えた。**`shuffleHand` が書いてある記録(前の版で保存した対局)は、前の並べ方のまま動かす**ので、遊びかけの対局も正しく続けられる。規則を変えて保存した対局がずれる時は、この形が使える。手札シャッフルを「なし」にしていた人の設定は、標準の「あり」に戻る。
- 通信対戦で、片方だけが古い版だと並びが食い違う(両方が新しい版なら同じ)。
- ごいた: 設定の「6枚以上勝ち」→「6枚以上は加点」、説明も「6枚か7枚は50点、8枚は100点が入って、配り直します。」(動きは変えていない)。
- `sw.js` は `asobipcfb-20261223-maid-1`。
- 確かめた: 6000 局でババの場所が均等。前の版で作った記録 210 局(全種別・2〜6 人)が、今の版で同じ盤面から再開できる。`tools/tests/test_extra_12_games.mjs` に試験を足した(直す前の版では落ちる)。20 本○、起動してエラー無し、画面は 1280×800・390×844・360×740。**確かめていない**: 実機、Edge・Safari、2 台での通信対戦。

### 2026-12-23 / Claude / あそび箱(pc-firebase): 引き継ぎの取り込みと、6ニムト・インカの黄金のルール動画 11 本(公開 2026-12-23)
- 別の会話の引き継ぎ(`docs/handover-20261223/README.md`。60 ゲームのルール説明とコツ、コヨーテ・スカル・バトルシップの動画 15 本)を作業ブランチにマージした。`tools/rule_video` の `engine.cjs`・`overlay.js` は重なったので、こちらの版を残し、向こうの良い所(コマをすぐファイルに書く・コマ抜けの検知・字の先読み・`__one`)だけ後から足した。15 本はコマを見て問題が無かったので録り直していない。
- 新しい盤面で録った: 6ニムト `t6-v3-step1〜6`、インカの黄金 `ig-v3-step1〜5`。台本 `tools/rule_video/five.cjs`、局面 `five-plan.mjs` → `five-steps.json`。前の動画(`t6-v2`・`ig-v2` と、それより古い物)は消した。
- 文面: `js/rules-steps.js` を直接直した(6ニムトの `steps`・補足・ローカルルール・コツ、インカの `steps`)。6ニムトのコツの数字は、中級の CPU どうし 6000 局で数えて確かめた(3 枚の列に置く時、最後のカードとの差が 3 以内なら引き取り 0.3%、21 以上なら 33%)。
- **`tools/build_rule_steps.cjs --text-only` は使わない**(新しい文が消える)。手引きと道具の README もそう直した。
- バトルシップ: 設定の速さが「ゆっくり」の時、撃った演出が途中で切れるのを直した(`js/boards/nine.js`。演出の長さは速さの設定で変わらないのに、描き直しだけ早く来ていた)。
- スマホ: ローカルルールの表の長い見出しが折り返さず、幅 390 以下で右の説明がはみ出していた(戦争・ハーツ・ジンラミー・たこやきなど)→ 幅 480 以下だけ折り返す(`css/app.css` の `.rs-body th`)。
- 録画の道具: 小さい物用の細い囲み `T.ring(…, { thin: 1 })`。`five.cjs` は何も書かなければ 6ニムト・インカだけを録る(受け取った 15 本を上書きしない)。
- `sw.js` は `asobipcfb-20261223-rules-2`。
- 確かめた(手元の Chromium): 録った 11 本はコマを 2 秒ごとと原寸で見た。5 ゲーム 26 本は、ルール画面(1280×800・390×844)で全部読み込めて次へ進む。全 60 ゲームのルール画面は、幅 1280・844・390・360・320 で横のはみ出し無し・動画の参照切れ無し。起動してエラー無し、`tools/tests` の mjs・cjs 20 本○。 **確かめていない**: 実機のスマホ、Edge・Safari、2 台での通信対戦、`tools/tests` の py。

### 2026-12-23 / Claude / あそび箱(pc-firebase): 全ゲームのルール説明の補足とコツを書き直した(公開 2026-12-23)
- 6ニムト以外の 60 ゲーム。補足は「目的 → 自分の番にすること → 勝ち負け」の順、コツは序盤・中盤・終盤・よくある失敗。core と設定に合わせ、違っていた説明を直した。動画は変えていない。
- `js/rules-steps.js` は直接直す。`tools/build_rule_steps.cjs --text-only` は古い見本の文で上書きするので使わない。
- 見つけた不具合(ババ抜き・ごいた)は直さず `docs/CHECKLIST_PENDING.md` QM33・QM34 に書いた。

### 2026-12-22 / Claude / あそび箱(pc-firebase): 作り直した盤面のルール動画 15 本(コヨーテ・スカル・バトルシップ)(公開 2026-12-23)
- 盤面を作り直した 3 つのゲームのルール動画を、`docs/RULE_VIDEO_GUIDE_FOR_AI.md` の決まりで録り直した: スカル `sk-v3-step1〜5`、コヨーテ `cy-v3-step1〜5`、バトルシップ `bs-v4-step1〜5`。前の動画は消した。ユーザーが見てから公開する。
- 文面は `js/rules-steps.js` の 3 ゲームの `steps`(題・文・動画の名前)だけを直した。同じ物を見本 `docs/mockups/rules-video/<id>-rules.html` の `STEPS` にも入れた。**見本の補足・コツは古いので、`tools/build_rule_steps.cjs --text-only` は使わない**(js の新しい文が消える)。スカルの補足は、もう無い「金色のコイン」を今の点の印に直した。
- 台本: `tools/rule_video/{skull,coyote,battleship}.cjs`、共通 `nine.cjs`、局面 `*-plan.mjs` → `*-steps.json`(規則どおりか core で確かめてある)。道具 `engine.cjs` に、下見(`RV_DRY=1`)・時計の速さ(`RV_R`)・コマ抜けの検知を足した。
- 確かめた(手元の Chromium): 全部の動画を 1.5 秒ごとのコマで見た。ルール画面(1280×800・390×844)で全部の動画が読み込めて、終わりまで自動で進む・横はみ出しなし。**確かめていない**: Edge・Safari・実機。

### 2026-12-22 / Claude / 発電所シミュレータ: ロシア語の略号も盤面フォントに(フォントに 54 字を足した)
- ユーザーの指示「ロシア語の略号も盤面フォントにそろえて」。Power Panel Maru(Regular・Bold)に無かったロシア文字 54 字を足し、А〜я・Ё・ё の 66 字がそろった。前からの 3348 字の輪郭・幅は 1 字も変わっていない。
- 道具は `tools/font/add_cyrillic.py`(使い方はファイルの頭)。下書きは Noto Sans JP、角の丸め方の決まりは今の字の輪郭から読み取った(`--check` で今ある 105 字を作り直して比べる。離れは太字の 6・9 を除き 1000 分の 4 以下)。足した後に `split_maru.py`。
- ファイル名を `-v2` に上げた(古いキャッシュで字が欠けないように)。AZ-5 の銘板(`css/azcover.css`)と 1号機 局所出力の図(`js/app.js`)は、盤面フォントが指定に無く Arial 系で出ていたので直した。6号機 核計装の「АКНП-1 対数出力」は幅が 1px 足りなくなったので、番号札との間を 4→2px に。
- 確かめたこと: 全 10 号機の全タブで、ロシア文字の入った字のはみ出しを直す前と比べた(1280×1024 日、1〜3・8〜10号機は露も 1280×1024・1920×1080)。日本語表示は 0 件。ロシア語表示は前からはみ出している所が残る(数は同じか減った。同じ所で最大 1.6px 広がった物が数件)。ページのエラー無し。Edge は未確認。

### 2026-12-22 / Claude / あそび箱(pc-firebase): スカル・バトルシップ・6ニムト・インカの黄金を作り直した(公開)
- ユーザーの指示「全部OK、公開して、スカルから順に作り直して」→ 画像で見て 4 つとも「よい」(2026-12-23)。コヨーテと同じ考え(そのゲームの実物を考えて描く。光る枠・ぼかし変わりの色・黒い丸札をやめる)。規則(core)は変えていない。盤の外枠の大きさ・共通の部品もそのまま。
- **スカル**: 木のテーブル(`assets/board/table(-v).webp`)に、色の違う布の敷物と刷った円い札。絵は `js/boards/skull-cards.js`、布は `tools/build_skull_cloth.py`、CSS は `.sk3-`。
- **バトルシップ**: 海図の紙(`tools/build_chart.py` → `assets/battleship/`)に、3D で描いた軍艦とピン(`tools/board_art/items.mjs` の `ship-*`・`pin-*`)。盤に残っていた炎はやめ、赤と白のピンだけに(命中・水柱・沈没の動きは残した)。CSS は `.bs-`。
- **6ニムト**: 牛の頭を 1 色で刷った札(失点で色が違う。`js/boards/take6-cards.js`)と藍の綾織りの敷物(`tools/build_denim.py`)。伏せて出す → いっせいにめくる → 小さい順に列へ動く → 6 枚目は 5 枚を引き取る、を目で追える。CSS は `.t63-`。
- **インカの黄金**: 石積みの遺跡の盤(`tools/build_ruin.py` → `assets/incangold/`。道は 21 マス=1 ラウンドで出る一番多い枚数)、アンデスの織物の文様のタイル(`js/boards/inca-tiles.js`)、木の探検家・テント・宝石(`items.mjs` の `meeple-*`・`tent-*`・`gem-*`。金 = 10、黒 = 5、青緑 = 1)。帰る人が道の宝石を分けてテントへ → 残った人が 1 マス進む → タイルをめくる → 宝石を分ける、を動きで見せ、「新しいタイル: …」「帰還: …」の文の帯はやめた(動きの省略の時だけ出す)。道のマスの位置を変えたら `igGeo`(nine.js)と `build_ruin.py` を両方直す。CSS は `.ig3-`。
- **動きの作り方の型**(6ニムト・インカ): 前の盤を `stage` で描いて WAAPI で動かし、`A.anim(ms)` で長さを知らせ、`A.after(()=>A.redraw())` で本当の盤に替える。動きが終わった場面と描き直した盤を同じにする(違うと物が消えたり戻ったりして見える)。
- メニューの絵 4 つも作り直した(`tools/build_game_icons.cjs`)。`sw.js` は `nine-1`。
- 確かめた(手元の Chromium): PC(1280×800・1280×1024・1440×900)・スマホ縦横、動きのコマ、動きの後の画面が描き直した画面と同じか(CPU・交代・動きの省略)、偽の部屋で 2 人の対戦、`sw.js` の一覧、`tools/tests` の mjs・cjs 20 本。**確かめていない**: 実機のスマホ、Edge・Safari、2 台での通信対戦、`tools/tests` の py。**4 ゲームのルールの動画は前の見た目のまま**(見た目が決まったら録り直す)。

### 2026-12-23 / Claude / 発電所シミュレータ: 4・5・6・7・8号機の手順書を 2号機と同じ書式で作り直した(公開 2026-12-23)
- 各 5 冊(非常時運転・警報処置・起動・停止・運転技術規程・シミュレータの操作説明)。原稿 `web/power-sim/tools/manual/<bn800|candu6|vver1200|gthtr300|steam>/`、組み直しは `node tools/manual/build.js <号機>`、試験は `node tools/test_manual_<号機>.js`。
- 組むと共通の書体 `docs/html/font/proc-*.woff2` が変わる。複数の号機を直した時は最後に 1 回組み直す。警報窓の並び・盤の番号・設定値を変えたら原稿も直す。
- 4・6・7号機の `index.html` に `manuals.js`・`manwin.js` の読み込みを足した。上の帯に「マニュアル」ボタンが増える(ユーザーの確認待ち)。5号機には足していない(盤から手順書は開けない)。
- 手順書は今のシミュレータの動きに合わせてある。不具合は直していない。直した時は手順書も直す。

### 2026-12-22 / Claude / 発電所シミュレータ: 1号機の手順書を 2号機と同じ書式で作り直した(公開 2026-12-23)
- 5 冊: EOP-RBMK-00〜11・ARP-RBMK-01〜19(警報窓 18 枚+警報履歴だけの警報)・OP-RBMK-01〜06・OM-RBMK-01〜07・SIM-RBMK-01〜03。原稿 `tools/manual/rbmk/*.js`、組み直しは `build.js rbmk`、試験は `node tools/test_manual_rbmk.js`(警報窓・盤の番号・履歴だけの警報・文書番号・「手順 N」の数)。
- 手順は計算だけで通した(画面のボタンで通したのは OP-RBMK-01 だけ): 冷態→定格→停止→40 ℃、燃料交換、故障 S1〜S5・M1〜M4・L1〜L4、ポンプ 1 台の故障、燃料チャンネル破損。効いた事: ORM 12 本未満で AZ-5 を押すと損傷(IC-02)、ECCS は冷却材 150 ℃ 超で 116 t/h を超えると約 7 分でチャンネル破損、棒の固着(M3)は約 55 時間後に再臨界。
- 組むと共通の書体 `docs/html/font/proc-*.woff2` が変わる(全号機の字の合計)。

### 2026-12-22 / Claude / 発電所シミュレータ: 2号機の手順書を実物の書式で作り直した(公開)
- ユーザーの指示「この書き方で2号機を1基分仕上げて」。5 冊: 非常時運転手順書(EOP-PWR-00〜10)・警報処置手順書(ARP-PWR-01〜20、警報窓 1 枚に 1 文書)・起動・停止手順書(OP-PWR-01〜05)・運転技術規程(OM-PWR-01〜07)・シミュレータの操作説明(SIM-PWR-01〜03)。
- **HTML と PDF は手で直さない**。原稿 `tools/manual/pwr/*.js` を直して、`cd web/power-sim && NODE_PATH=$(npm root -g) node tools/manual/build.js pwr` で組み直す(和文フォントが要る: `apt-get install fonts-noto-cjk`)。図の値は `figdata.js` がエンジンで計算する。直したら `node tools/test_manual_proc.js`(警報窓の題と並び・盤の番号・文書番号のつなぎ)。
- 画面: `js/manwin.js` の `PROC_UNITS`、`js/manuals.js` の `PROC_KEYS` に入れた号機だけが 5 冊になる(ほかは今までの 3 冊)。文書番号を押すとその文書へ移る。見習いで警報窓を押すと、その窓の ARP が開く。
- 起動・停止・200 ℃までの冷却と、停電の復旧後の手順は、盤のボタンか計算で最後まで通して確かめた。余熱除去から先は計算が乱れる(CHECKLIST_PENDING の QP80 の節)ので、手順書は 200 ℃まで。

### 2026-12-22 / Claude / 発電所シミュレータ: マニュアルの書式の見直し(見本 1 頁だけ。公開中の文書は変えていない)
- ユーザーの指示「マニュアルのスタイルがリアルかどうか、見直して」→ 評価を報告 → 「君がやって」。**この書き直しは Claude の担当**(CLAUDE.md の「マニュアルの PDF は別の AI が作る」の、今回だけの例外)。
- 見本: `docs/mockups/power-sim-manual/`(`proc.css`・`eop-pwr-09.html`)。白黒と罫線だけ、左右 2 列(操作と期待する状態/ならない時の処置)、注意は手順の前、1 手順 1 操作。**ユーザーの返事を待ってから広げる**。
- 広げる時に効くこと:
  - 画面の窓は `docs/html/*.html` をそのまま出す。警報の窓から手順書を開く機能(`js/difficulty.js` の `hitRows`)は、表の行の 1 列目の警報名で探す → 症状の索引の表は残す。
  - 2号機 EOP-09 の今の手順 4 は「安全注入を止めてから減圧」で、実機の順(減圧して漏えいが止まってから止める)と逆。実機の順でも漏えいは 0 になる(盤のボタンだけで確かめた: 隔離 → ダンプ制御「蒸気圧」・設定 4.4 MPa → 平均温度 258 ℃ → PORV-1 で 6.9 MPa へ → 安全注入 停止)。
  - 和文フォントはこの環境に入っていない: `apt-get install fonts-noto-cjk`。

### 2026-12-22 / Claude / あそび箱(pc-firebase): コヨーテを作り直し、全ゲームの字を直した(公開)
- ユーザーの指示「だめ。コヨーテとかAI臭すぎる。」「フォントとか特に」→ 画像で見て「全部OK、公開して、スカルから順に作り直して」(札の数字の字は案 A の Bevan。次はスカル → バトルシップ → 6ニムト → インカの黄金)。規則(core)は変えていない。
- **コヨーテ**: 織物の敷物の上に、印刷した札を並べた形に。札・吹き出し・メニューの絵は `js/boards/coyote-cards.js`(`CoyoteArt.face/back/balloon`、`AR.coyote`)、敷物の絵は `tools/build_coyote_rug.py` → `assets/coyote/`、見た目は `css/twelve.css` の `.cy3-`。数字の字は CSS の `--cy-num`(今は Bevan。必要な字だけの `fonts/Bevan-Num.woff2`)。やめた物: 緑の楕円の台・黒い板に金の縁・♥・頭文字の丸・黒い丸札の名前・光る金の枠。
- **字がおかしかった原因 2 つ**: ① 入っていない書体(Noto Sans/Serif CJK JP・Georgia・system-ui)や、数字の入っていない Yuji Boku を指定していて、ブラウザの間に合わせの字が出ていた → `var(--font)` と、同梱の Zen Antique・Barlow Condensed・Zen Maru Gothic 900 に。② `ZenMaruGothic-Medium/Bold` は 1347 字だけで、使っている漢字など約 400 字が無く、別の書体が混ざっていた → 残りの字を `*-Extra.woff2`・記号を `*-Sign.woff2` に入れ、`css/fonts-extra.css` の unicode-range で要る時だけ読む(`tools/build_extra_fonts.py` が書き出す。**新しい字・書体を使ったら動かし直す**)。Zen Kaku Gothic New・Yuji Boku の足りない字も同じ。
- **新しい画面では、同梱していない書体の名前を書かない**。書体に字が入っているかは fontTools の `getBestCmap()` で確かめる(画面で気づきにくい)。残っている抜けは、わざと次の書体に落とす「〜」(ルーレットの Cinzel)だけ。
- メニューの絵(コヨーテ・6ニムト・ハゲタカ・ラミィキューブ・ババ抜き)も作り直した。ガイスターの出口の斜めの矢印は書体に無いので「←」を回す。
- 確かめた(手元の Chromium): コヨーテ 2〜6 人・PC(1280×800・1440×900)・スマホ縦横、動きの後の画面が描き直した画面と同じか、偽の部屋で 2 人の対戦、約 50 の画面(メニューと各ゲーム)で書体に無い字が残っていないか、`tools/tests` の mjs・cjs 20 本。**確かめていない**: 実機のスマホ、Edge・Safari、2 台での通信対戦。**コヨーテのルールの動画(`cy-v2-step1〜5.mp4`)は前の見た目のまま**(見た目が決まったら録り直す)。

### 2026-12-22 / Claude / あそび箱(pc-firebase): 動きが終わってから結果を出す(全ゲーム。PC・スマホ。公開)
- ユーザーの指示「直して / 他のゲームでも進めて」(チンチロリンの PC で、サイコロが止まる前に「目なし」と出る件)。サイコロ・札・弾・ピースが動いている間に、結果・点・枚数・次の人・案内の文が先に出ていた所を直した。規則(core)は変えていない。
- **共通の仕組み(`js/app.js`)**: 手が進んだら、名前の札・右の欄・ラウンドの札・案内の文・ボタンを前のまま写しておき(`infoSnap`→`infoWait`)、`animUntil` を過ぎたら新しい物に替える(`infoRelease`)。だから**盤を描く時は、動きの長さを必ず `A.anim(ms)` で知らせる**(知らせない動きは待ってもらえない)。自分で待つゲームは `OWN_INFO`・`OWN_STRIP` に書く。
- ゲームから使う道具: `A.info(ms)`(名札などだけ先に戻す)、`A.after(fn)`(今の手の動きが全部終わったら。次の手が来たら呼ばない)、`A.later(ms, fn)`(設定を開いている間は止まる)、`A.swap(el, html, ms)`(盤の中の物を ms の間だけ前の物に)、`A.result(html, init)`(局の結果の窓。最後の動き・カットインの後に出す。出るまで次の手は打てない)。**局の結果の窓は `openSheet` を直接呼ばず `A.result` を使う**。
- `js/boards/nine.js` の `stageReveal`: 公開の札(コヨーテ・スカル・6ニムト・インカのバースト)を見せている間、後ろの盤を動く前のままにする。交代で遊ぶ時は、前の人の手札が入った盤を見せない(`baseMe`)。
- チンチロリン: 振っている間は案内の文を空に・席の光る枠は振っている人のまま・ラウンド最後の一振りはチップ・親を精算の後に替える。ブラックジャック: 札が 1 枚ずつ着いてから合計・勝ち負け・持ち点。坊主めくり・胸毛・スライドパズル・人狼(襲撃の映像・追放の間は、人数・生死・勝ち負け・記録の文を前のまま。`newsWait`)は自分のページなのでそれぞれの中で待つ。
- **見つけて直した前からの不具合**: 場面を縮めて見せるゲーム(nine.js の 9 つ。スマホはいつも)で、1 手ごとに動いていない札まで外側から滑ってきた。札の場所を、動きを始めた後に画面の座標で測っていたため。動きを始める前に、場面の中の座標で測る(`pieceSpot`)。
- 確かめた(手元の Chromium): PC・スマホ縦横で動きの間に変わる文字の記録、終わった後の画面が描き直した画面と同じか(CPU・交代・動きの省略・待った・もう一度)、偽の部屋で 2 人の対戦 5 ゲームと人狼 3 人、指で打つ試験 20 ゲーム、止まった画面が公開中の版と同じか(50 ゲーム)、`tools/tests` の mjs・cjs 20 本。**確かめていない**: 実機のスマホ、Edge・Safari、2 台での通信対戦、`tools/tests` の py 5 本(この環境に Python の playwright が無い)。

### 2026-12-22 / Claude / 発電所シミュレータ: 計器の文字板の字を盤面フォントにそろえた
- ユーザーの指示「盤面フォントにそろえる」。1・3・8・9・10号機の丸い計器の数字・単位が Arial 系、1号機 LOG FLUX の目盛りが等幅、1号機の丸い計器の番号札だけ太字だった → 盤面フォント(Power Panel Maru)と、ほかの札と同じ太さに。字の大きさは変えていない。
- **盤の字は今の盤面フォントのまま**(ユーザー「むしろ今の盤面フォントが良い」)。`css/font.css` の先頭の説明文がコメントを途中で閉じていて銘板フォント(Meiban)の @font-face が無視されており、Meiban を指定した所も盤面フォントで出ている。**この書き間違いだけを直すと字が Meiban に変わるので、直さない**。盤の字を大きく・太くする案も「今のまま」。
- 触ったファイル: `web/power-sim/js/dial.js`・`js/app.js`・`css/panel-c.css`。
- 確かめたこと: 全 10 号機の丸い計器の字体の指定、1〜3・8〜10号機は 1280×1024(日)・1920×1080(英)の全タブで字が文字板の外へ出ない・重ならない(2号機 一次圧力の 12 と 14 は字の枠が触れるが、2号機は前から盤面フォントで見た目は変わっていない)、ページのエラー無し。Edge は未確認。
- (この後に直した。上の項) 残り: 盤面フォントに Г・Д・Е・Ж・К・Л・М・О・П・С・Ф・Х・Ц・Ч・Ш などのロシア文字が無く、「РС」「БРУ-К」などはその字だけ端末の別の字体になる。

### 2026-12-22 / Claude / あそび箱(pc-firebase): スマホの対局画面の新しい形を全ゲームに(公開)
- ユーザーの指示「すぐ始めて」→ 画像で確認して「全て合格。公開してよい」(将棋・ハーツ・麻雀の次に、残りの全ゲームへ同じ形を)。縦=細い見出し・相手の札・盤・自分の札・大きいボタン、横=札のゲームは画面全体が卓/盤のゲームは盤を真ん中いっぱい。**PC の画面と規則(core)は変えていない**(公開中の版と 1440×900 で見比べ、差は最大 3/255 の丸めだけ)。
- `mob-play.js` の `GAMES` の種類: `board`(将棋・5五将棋。`A.mob.layout`)、`table`(ハーツ・麻雀・たこやき・ババ抜きなど。`A.mob.layout`)、`col`(盤のゲーム。まわりだけを新しい形にし、盤は前の描き方のまま)、`felt`(`js/boards/table.js` の札の卓。まわりだけ)。`col`・`felt` は `A.strip`・`A.side`・案内の文を札の中へ自動で移す(`place`・`side`・`note`)ので、**新しいゲームは `GAMES` に 1 語足せば出る**。`#acts` のボタンの数(`data-acts`)で並びが変わる。
- 自分のページを持つゲーム(スライドパズル・マインスイーパー・坊主めくり・胸毛・ぶにょぶにょ・パクリス・人狼)は `MOBUI.page({…})` で見出しと引き出しだけ同じ物を使う。マインスイーパーは前の指示どおり下の側板なし。落ち物の「WIN」の札は、スマホでは名前の横の星にした。
- 小さい画面(幅 360・高さ 640 より小さい時、横は高さ 372 より低い時)は `MOBUI.fit()` で対局の画面全体を 84% まで縮める(`body` の zoom)。**`html` には zoom がかからない**ので、`html` の高さに `var(--dvh)` を使うとページが縦に送れてしまう(直した。`app.css` の `html:has(.play-screen)`)。
- 縦長の絵を足した: ヘックス `hex-{7,9,11}-v.webp`、バックギャモン `backgammon-v.webp`(`tools/build_board_art.cjs`)。クアルト(3D)は、スマホの横向きだけ上から見て置き場の間を広げる(`quarto-scene.mjs` の `phone()`)。
- 人数が多い時(5〜6 人)の札は、点があれば絵をしまう・ルーレットは 1 列・神経衰弱の横向きは左右の列。確かめる時は `cfg.opts.players` に**文字列**(`'6'`)を入れて `saveCfg` してから始める(数で入れると 4 人になる)。
- 待ったが使えないゲームでは「待った」のボタンを出さない(PC は薄く出したまま)。
- 見せる前の見直しで直した物: 大富豪・Oh, No!・7ならべの縦の手札が 7 枚以下の時に小さかった(1 枚の幅 49→61px)、ウサギと猟犬・マンカラの横向きの盤が小さかった(左右の列を細くした)、坊主めくりの名札(空の黒い部分・「坊主」が場札の字にかぶる。4 人からは役の字を持ち札が無い時だけ札の場所に出す)。
- 直した不具合: 花札で山の札を選ぶ時の文がボタンからはみ出す・めくった札が隠れる、チンチロリンでサイコロが止まる前に「目なし…」と出る(この時はスマホだけ。PC とほかのゲームは、上の「動きが終わってから結果を出す」で直した)、「CPU操作を解除」のはみ出し、人生すごろくで倍率がかかった時に指と地図の動きがずれる。
- 確かめた(手元の Chromium): 51 ゲーム×縦横で、指で打つ試験(エラー 0)・引き出し・一覧・•••・回転・PC の幅、320×568〜844×390 の 4 つの大きさの測定、2〜6 人、暗い色、通信中の見た目(偽の部屋)、`tools/tests` 20 本。**確かめていない**: 実機のスマホ、Edge・Safari、2 台での通信対戦。

### 2026-12-22 / Claude / 発電所シミュレータ: 保存の読込・4号機の記録計・4〜7号機の盤のはみ出し
- ユーザーの指示「公開してよい、保存の読込と4号機の記録計も直して」。
- **保存の読込**: 開いた時と違う初期条件の保存(例: 冷態で開いて定格の保存)を読み込むと運転が崩れた(2・3・8号機。前の記録に「2・3号機」と書いたのは不足で、8号機でも起きていた)。原因は 3 つ。
  - 電動機の状態 `_mb`(`js/motor-bus.js`)が前の画面のまま残り、運転中の電動機を「一斉に起動した」と数えた → 読込の時に捨てて、読み込んだ運転状態から作り直す。
  - 反応度・中性子源の基準は初期条件 `sim.ic` にあり、読込で替わっていなかった → 保存した時の初期条件に合わせる(2・3号機)。2号機は保存する値も足りなかった(制御棒の基準位置など)→ 炉心の側を全部保存する。**前の形の保存も読める**(無い値は、その保存の初期条件の値で補う)。
  - 3号機は飽和温度の控え(`_satCache`)が前の圧力のまま残り、出力が 850 MW に下がった → 読込で作り直す。
  - 号機に値を足す時は `serialize`/`restore` に入るか確かめる。試験 `tools/test_save_load_motors.js`。
- **4号機の記録計 42-11**: 警報 12-01 を 4 列×7 段 → 6 列×5 段にして、下の段に隠れないようにした。`.lamp` は `hidden` でも出ていた(`display:inline-block` が勝つ)ので直した(4〜7号機)。
- **4〜7号機のはみ出し**: 4号機「2次系・SG」のループ Na のドレン/充填のボタンが横長の画面で下に切れて押せなかった → SG 隔離を「主給水」37-01 の給水調節弁の右へ移した。ほかに 4号機「1次系・IHX」「タービン・復水器」、5号機「タービン・復水器」、6号機「SG・給水」と番号札 11-11、7号機の主操作盤の下の段。試験 `tools/test_layout47_browser.js`(全タブ×3 サイズ)。
- **遮断器の灯(4・5・6号機の主操作盤)**: 遮断器が開いても赤(入)のままだった。`js/ctl-plants.js` の `lampOn` は「何かの色が付いているか」を見るが、4〜7号機の灯は切でも緑が付く → `lampR` を使う。試験 `tools/test_breaker_lamp_browser.js`。
- 試験 `tools/test_english_browser.js` の 8・9号機の冷態の名前を直した(正しくは `cold`。違う名前だと定格で開く)。本当の冷態でも、残った日本語は 0。

### 2026-12-22 / Claude / 発電所シミュレータ: 3号機の給水ポンプの起動条件と、英語の画面の訳(2・3・8〜10号機)
- ユーザーの指示「残りの3件もおすすめ通り直して」。
- 3号機: 蒸気タービン駆動の給水ポンプ A・B は、原子炉圧力 1.0 MPa 未満・主蒸気隔離弁 閉では起動できない(理由の文が盤に出る)。運転中に 0.7 MPa を下回ると止まる。冷態の起動は電動の C で始める。**1.0・0.7 MPa は推定**(資料に数値が見つからず、RCIC の下限と 8号機の起動条件に合わせた)。`engine-bwr.js` の `feedPumpBlock`、試験 `tools/test_bwr_feedpump.js`。
- 英語の画面: 全タブの札・警報・記録・断る文・保存の窓・マルチプレイの窓の訳を `js/i18n-en-tabs.js`(各号機)・`js/i18n-en-mp.js`(1号機も)・`js/i18n-canvas.js`(canvas の字)に足した。新しい札・文を足したら、ここに英語も足す。`node tools/test_english_browser.js` が、全タブのボタンを押して残った日本語を見つける。
  - ロシア語は、決まった訳(`PPS_RU.exact`)がある語だけロシア語、ほかは英語のまま(単語ごとの置き換えは文が崩れる)。
  - 4〜7号機には英語の表示の仕組みが無い(そのまま)。
- `docs/STARTUP-PROCEDURES-AI.md` 3号機: 抜けていた手順を足した(再循環の速度指令を 45% まで上げてから高速へ・出力 45〜50% で復水ポンプ 2 台目・制御棒を引く間隔)。冷態から並列までと、並列から 98% までを画面のボタンで確かめた。前の手順では出力 約 57% で給水が足りず、水位低でスクラムした。
- 2号機の「主給水を入れたまま昇温すると約 287℃ で止まる」は、別の作業でもう直っていた(290.6℃ まで上がるのを確かめた)。
- この時に見つけた「保存の読込で運転中の電動機が止まる」「4号機の記録計が隠れる」は、上の記録で直した。

### 2026-12-22 / Claude / 発電所シミュレータ: 物理のおかしい所 4 件(2・3・7・9号機)と 8号機の起動手順書
- ユーザーの指示「物理のおかしい所4件と4号機の起動手順書を直して」(番号を付け直す前の 4号機 = 今の 8号機 汽力)。
- 3号機: 隔離弁が閉じるとタービン駆動の FWP-A/B は止まり、復水が無いと給水できない。スクラム失敗と重なると S/P が温まり続け、格納容器が 620 kPa[gage](2Pd)を超えると破損して ECCS を失う(`bwr-bop.js`・`engine-bwr.js`)。S/P から破損・ベントで出る蒸気の流量は推定。
- 9号機: 復水器の圧力で ST の出力が変わる。真空・EHC・潤滑油・給水が無いと ST は回らない(補機なしの 3 操作では GT の約 575 MW だけ)。低真空の運転を続けると ST の翼・軸受の故障(修理一覧 13 件目)。
- 7号機: 前置冷却器の送風機が減ると圧縮機入口温度が上がり、60 ℃ でトリップ(0 台なら 1 分以内)。
- 2号機: SG の満水を計算(主蒸気管へ水が入る・タービン動補助給水が止まる・CST が減る)、水位高の警報と P-14(135% でタービントリップ・給水隔離。65-01 の自動トリップで除外)。警報窓 16 → 20 枚(盤の大きさは同じ)。警報音は並び順でなく窓の id で割り当て(前は一部の窓の音がずれていた)。
- 8号機: 冷態の復水器を大気圧にし、真空・グランド蒸気・EHC をタービンにつないだ。**タービン出力の較正 `turbineCal` は定格の真空で計算する**(冷態の圧力で計算すると出力が大きく出て、主蒸気温度が 70 ℃ 低いままになる)。復水ポンプ 1 台では約 480 MW から先でホットウェルがあふれ、真空が落ちる。
- `docs/STARTUP-PROCEDURES-AI.md`: 8号機・9号機の節を、画面のボタンだけで冷態から 600 MW / 840 MW まで通して書き直した。3号機の節に復水・真空の準備と `hold-1800` を足した(準備は画面で、昇速は node で確認。3号機の並列から先は今回は通していない)。
- 試験を 5 本足した: `test_bwr_atws`・`test_gtcc_aux`・`test_gthtr_precool`・`test_pwr_sglevel`・`test_steam_vacuum`。`test_all_bop` の ADS の S/P 昇温の下限を 30 → 29 ℃ に、`test_pwr_sbo` は運転員が補助給水を絞る形に変えた。
- 直していない: 3号機は冷態で蒸気が無くても FWP-A が起動できる。英語の画面でタブ名などが日本語のまま(2・3・8号機で 8〜15 か所。前から)。

### 2026-12-21 / Claude / 発電所シミュレータ: 全10基の点検(足りない要素・簡単すぎないか。コードは変えていない)
- (この節の号機の番号は、付け直す前のもの)
- ユーザーの依頼「足りない要素・簡単すぎないかのチェック。マニュアルを見ながら進める硬派なシミュレータが目標」。直すかどうかは返事待ち。
- 計算と補機を node で動かした結果: `js/trouble.js` の故障 79 種を定格で入れて 60 分無操作 → 損傷 0 件(自動停止 31・自動で出力低下 11・警報だけ 7・ほぼ変化なし 30)。定格の放置(3〜24 時間)で操作が要る号機は無い。
- 物理の穴(未修正): 3号機 `B-L1`(隔離弁全閉+スクラム失敗)は蒸気の無いタービン駆動給水ポンプが回り続け、S/P 140 ℃・D/W 520 kPa で頭打ちのまま出力 約 80% で安定。5号機は補機なしの 3 操作で 840 MW、復水器 60 kPa でも ST がトリップしない。10号機は前置冷却器の送風機 0 台でも約 86 MWe で運転が続く。2号機は SG 水位が 150% で頭打ちになり、水位高の警報・保護が無い。
- 7〜10号機: マニュアル・保存(上段)・マルチの各ボタン、`fluct.js`・`op-limits.js` を読んでいない。損傷の判定が無い。7〜9号機のタービン補機(潤滑油・グランド)は表示だけで、止めても `sim` に影響しない。
- シナリオは 15 本(設計は 51 本)。`STARTUP-PROCEDURES-AI.md` の 4号機の手順は、真空・グランドの準備が抜けていて古い(node ではこの順だとロールできず、53 分でドラム過圧 MFT)。

### 2026-12-22 / Claude / あそび箱(pc-firebase): スマホの対局画面の新しい形(将棋・ハーツ・麻雀だけ先に)
- ユーザーの指示「スマホでの盤面構成を1から考え直して。共通UI部分も作り直し」→ 5 案のうち「案A を基本、ルールと駒の一覧は案D の引き出し、横向きは案E」に決まり、「まず将棋・ハーツ・麻雀を作って」→「全部OK、PCの麻雀も直して、公開して」で公開。残りのゲームにも同じ形を当てはめる(これから)。
- 共通の部品 `js/mob-play.js`(`window.MOBUI`)と `css/mob-play.css`。**対象のゲームは `mob-play.js` の `GAMES` に書いた物だけ**。ほかのゲームと PC の画面は前のまま。
  - 縦: 細い見出し(戻る・名前・•••)→ 相手の札 → 盤 → 自分の札 → 手札 → 大きいボタン(待った・ルール・一覧)。大事な操作(3枚を渡す・チー・ロンなど)がある時は、ほかのボタンを絵だけにして横に金色で出す。残り時間は手番の人の札の中。
  - 横: 将棋は盤を真ん中いっぱい、札は左右。ハーツ・麻雀は画面全体が卓で、札は席の場所。
  - ルール・一覧は下(横向きは右)から出る引き出し。つまみで閉じる・広げる。開いている間も盤が小さく見える。•••=チャット・メンバー・CPU に任せる・設定・降参(降参が無いゲームでは出さない。設定しか無い時は設定を直接開く)。
- ゲームを足す手順: ① `GAMES` に `id: 'board'`(盤が主役)か `'table'`(札の卓)を足す ② 描く関数で `A.mob` がある時は `A.mob.layout({opps, me, board, hand})` を `A.board` に渡す(札は `{seat, sub, body, tag, num}`) ③ 手札から場へ札が飛ぶ時は `A.mob.lift(ms)`。大きさは CSS の cqw・cqh で決める。
- 麻雀: 「打牌」のボタンは無く、牌を 2 回押して切る。ツモった牌は右端に離して置く。役の一覧を新しく作った(`js/mahjong-yaku.js`。名前と翻数は `MahjongScoring.kt` に合わせた)。ほかの人の番の間は、その人の「チー・ポン・ロン・カン・ツモ」などを出さない(PC もスマホも。前は PC で薄く見えて、その人の手のヒントになっていた。「次の局」だけは残す)。「〇〇の捨て牌に応答」の文と手番の印は残るので、誰かが鳴けること自体は分かる。
- 直した不具合: 麻雀のリーチの横向きの牌が、右の側板と同じクラス名 `side` で側板の見た目(線・白い背景・幅)を受けていた → `yoko` に変えた(PC のリーチの牌の白い背景も消える)。
- 確かめた(手元の Chromium): 3 ゲーム×縦横を指の操作で通し、引き出し・待った・降参・回転・時間制限・暗い色・文字 125/150%・BGM の帯・320〜844px の 6 つの大きさ、PC 3 ゲームとほかの 7 ゲームのスマホ画面が前と同じこと、`tools/tests` 12 本。**確かめていない**: 実機のスマホ、Edge、2 台での通信対戦(偽の部屋の状態で見ただけ)。

### 2026-12-22 / Claude / あそび箱(pc-firebase): 盤面の全体の見直し(立体の盤・自然な木目・目に優しい色・小さい字や札)
- ユーザーの指示「将棋、チェスは平面感が強く、コネクトフォーは盤面のぼんやり感がつよい」「目に優しい色合いにしたい」「コネクトフォーは木目が不自然。自然な木目を目指して」。
- **盤と駒は、前もって three.js で描いた画像 `assets/board/*.webp`**(画面では 3D を計算しない)。`tools/build_board_art.cjs` で作る(形 `tools/board_art/items.mjs`、明かり・木目 `scene.mjs`)。画面のマス・駒・当たり判定は、同じカメラの式 `js/boards/board-art.js`(`BOARDART`)で並べる。見た目は `css/board3d.css`。**カメラの数字を変えたら画像も作り直す**。
- 斜めから見る立体の盤: 将棋・5五将棋・五目・碁・モリス(榧の厚い盤)、チェス・チェッカー。真上から: リバーシ・ヘックス・ウサギと猟犬・チャイニーズチェッカー・バックギャモン。コネクトフォーは正面のまま(後ろの板 → コマ → 前の板)。
- 木目 `plank()`: 丸太の芯を少しずつ動かして板に挽いた形で計算し、年輪の間隔・板目の山形・細い導管を出す(オーク・ウォールナット・メープル・桜)。榧と駒は柾目の `wood()`。
- 手番ごとに交代の「上下反対に表示」は、立体の盤では CSS で回さず `A.turned` で座標を反対にする(`SOLID_BOARDS`)。通信対戦の相手のカーソルも `online.js` の `flipPoint` で盤の座標に直してから反対にする。
- 見にくい所: 麻雀(捨て牌・ほかの人の牌・真ん中の表示を大きく)、神経衰弱(横長の画面は列を増やして札を大きく)、ヒット&ブロー・花札の取り札(大きく)、コヨーテの「MAX→0」(札からはみ出していた)。規則(core)は変えていない。
- 画面の大きさごとの直し: ヒット&ブローの 1280×1024 などで「ブロー」の札が切れていた、スマホ縦の将棋は駒台を盤の上下の横長の板に、スマホの花札は相手の手札と取り札の重なりを解消、ヘックスは縦がはみ出さないよう高さで止める。
- チェスのビショップは、ポーンと見分けられるよう頭を大きくし、切れ込みの下のふちを明るくした。
- 確かめた: 51 ゲームの対局画面(1600×900)、13 の盤を本物のマウスで打つ試験(手番の上下反対を含む)、7 つの画面の大きさ、`tools/tests` の 8 本。**確かめていない**: Edge、実機のスマホ、2 台での通信対戦。
- `assets/connect4/` は使わなくなったので消した。ルール説明の動画は前の見た目のまま。

### 2026-12-21 / Claude / 発電所シミュレータ メニュー: 構造図のクレーンの作り直し
- ユーザーの指示「クレーンは説明がなく、見た目もリアルじゃない」。`js/menu-graphics.js` に部品 `craneX`(桁が左右)・`craneZ`(桁が奥行き)・`fuelBridge`(燃料を扱う橋形)を作り、10 基の全部のクレーンを置き換えて名札を付けた。箱だけのクレーンは描かない。
- 復水器は「そのままでよい」との指示なので変えていない(`condenserSec` は前と同じ)。
- 走行レールを通すため、脱気器のあるタービン建屋(2・7・8・9号機)と 3号機は屋根を 16〜20 上げた。レールは脱気器の右から始まる。1号機の中央ホールには、燃料交換機とは別のホールのクレーンを足した。10号機は上の階の天井を 12 上げた。
- `tools/test_menu_graphics.js` にクレーンの名札の数の検査を足した。確かめた: この試験(10 基×日英)、メニュー画面 4 サイズ×日英(エラー無し。手元の Chromium)。Edge は未確認。

### 2026-12-21 / Claude / 発電所シミュレータ メニュー: 構造図 10 基の描き直し
- ユーザーの指示「誤り・つながっていない配管・浮いている物・立体のおかしさ。今のスタイルのまま作り直し」。`js/menu-graphics.js` を全面描き直し(色・縁・札・数値の見た目と viewBox 1000×330 は前と同じ)。
- 描き方: 全部 (x, y, z) の座標で置き、手前 z=0 を切断面にそろえた。配管は機器の接続口から接続口へ引く。決まりはファイルの頭に書いた。
- 中身の直し: BN-800 = 高圧1+低圧3、VVER-1200 = 低圧2+高圧+低圧2、VVER の СПОТ は空冷(水タンクではない)、4号機 538℃、5号機 燃焼器 22 缶、6号機「総落差」・サージタンクの上端は上池の水面より上・水車は下池の水面より下。数値はメニューの仕様と同じ。
- 新規 `tools/test_menu_graphics.js`: 配管の端の浮き・札の重なり/はみ出し・filter 不使用・出力の数字を 10 基×日英で調べる。図を直したら必ず流す。
- 確かめた: 上の試験、メニュー画面(1920×1080・1280×1024・1280×800・390×844、日英、拡大・移動・戻す、エラー無し。手元の Chromium)。Edge は未確認。
- 推定で描いた所: RBMK の K-500-65/3000 の並び(低圧2+高圧+低圧2)は出典で確かめていない。RBMK のタービン軸は実機では紙面に直角なので、題に「タービン棟 縦断面」と書いた。

### 2026-12-14 / Claude / 発電所シミュレータ: マニュアル18冊の差し替えと不具合4件の修正
- `web/power-sim/docs/`: 運転技術規程 `manual-*.pdf`(12頁)を最新版の画面・手順・仕様で作り直し(DCS・産業マニュアル様式)。新たに `quickstart-*.pdf`(2頁)・`emergency-*.pdf`(4頁)を追加。
  `js/manuals.js` の PDF ボタンの横に、クイックスタートと緊急時対応手順書のボタンを追加(同じ `man-pdf` の見た目)。作成元データは Duet 側に保存(リポジトリには入れていない)。
- 5号機 `js/gtcc-bop.js`: `act()` が ST 補機の操作を `_tb.act` に渡しておらず、ST・復水器タブの 52-01(潤滑油・EHC・ドレン・補助蒸気・グランド・ターニング)・53-01(保持回転数・昇速率)・54-01(AVR)が効かなかった。最後に `_tb.act` へ渡す(tg-reset/tg-trip は除く)。
- 4号機 `js/steam-bop.js`: 給水・復水タブ 45-11 の 3要素/1要素 が `setFeedMode('3e'/'1e')` を呼んでいたがエンジンは `'3element'/'1element'` しか受けず無効だった。正しい名前で呼び、自動にする(主操作盤の bFw3/bFw1 と同じ)。
- 6号機 `js/plants/engine-hydro.js`: 発電並列直後に出力が約10秒 1,400 MW 近くまで行き過ぎていた(ガバナの積分の巻き上がり)。出力指令を定格の 1%/s で目標へ近づけ、ガイドベーン指令は実開度の 3% 先までに抑えた。
- 6号機 `js/hydro-bop.js`: 揚水中ずっと押下げ空気を消費して「圧縮空気 圧力低」の注意が点いたままだった。空気を消費するのは始動中・調相運転中だけにし、揚水を始めて約30秒(呼水完了)で消費しない(`u.pumpT`)。給気のランプ表示は変えていない。

### 2026-12-14 / Claude / 発電所シミュレータ 全号機: ターニングの立ち上がりと、高圧電動機の起動による所内母線の電圧低下
- ターニング: 0→4 rpm が一瞬だったのを、約 40 秒かけて上がり、切ると約 1 分で止まるようにした(`js/bop-common.js` 2〜6号機、`js/rbmk-bop.js` 1号機)。
  ターニング中の回転表示は実際の rpm を出す(`js/rbmk-ui.js`, `bwr/bwr-ui.js`, `pwr/pwr-ui.js`, `steam/steam-ui.js`, `js/gtcc-ext-ui.js`。以前は 4 や 3 の固定値)。
- 新規 `js/motor-bus.js` (PPMotorBus): 各号機の BOP の step に後から掛ける。画面は何も変えない(ユーザー指示「画面に出すものは作りたくない」)。
  - 高圧電動機の直入れ起動: 起動電流 定格の約6倍、母線区分ごとの電圧降下 ΔV≒ΣS/短絡容量、加速 ∝ V²、AVR は並列中のみ最大 +5%。
  - 母線区分: 1号機 A〜D(主循環ポンプは左ループ A/B、右ループ C/D)、2〜6号機 A/B、非常用は SA/SB…。同じ区分で重なった起動だけ足し合わさる。
  - 起動が長引くと 51 でその電動機を停止、区分の電圧が 78% を 3 秒下回ると 27 でその区分の高圧電動機(300 kW 以上)を停止。結果は各号機のメッセージ欄に出る。
  - 定格出力・起動時間・短絡容量は概算値。運転中のポンプの流量は電圧で変わらない(起動の可否と継電器の動作だけ)。
  - 各 HTML(rbmk.html, pwr/bwr/steam/gtcc/hydro の index.html)で bop の script の直後に読み込む。pwr/index.html は RCP が継電器で止まった時に盤の運転指令も切る `bop._motorTripHook`。
- `tools/test_bop_coldstart.js`: 大型ポンプを1台ずつ、回り切ってから起動する手順に変更(motor-bus 込みでも冷態→定格が通る)。

### 2026-12-14 / Claude / 発電所シミュレータ 5号機: 拡張画面を直接開いたときのつまみ表示を修正
- `web/power-sim/js/gtcc-ext-ui.js`: PPCtl (つまみ・カバー付き停止・遮断器ハンドル) の組み立てを `buildCtl()` に分けた。
  拡張画面を `&view=` で直接開くと `buildOnce()` が `js/ctlsw.js` の読み込み前に動き、つまみが普通のボタンのままだった。
  PPCtl が無いときは DOMContentLoaded を待って組み立てる。

### 2026-12-14 / Claude / 発電所シミュレータ 5号機: 拡張6画面の英語名を短縮
- gtcc/index.html の I18N で、英語表示時に欄からはみ出していた26語を略語に変更(例: FILTER FOULING→FLTR FOUL, BEARING TEMP→BRG TEMP, EQUIV OP HOURS→EOH, DIFFUSION→DIFFUS, ENGAGE/DISENGAGE→ENG/DISENG, NORMAL→NORM)。
- ロシア語表示は従来の訳を保つため、I18N_RU_SRC(短縮前の英語名)を経由して PPS_ru に渡すようにした。
### 2026-12-14 / Claude / 発電所シミュレータ 5号機: 保存・読込ボタン追加と拡張6画面の英語・ロシア語表示
- 5号機(gtcc/)に 2〜4号機・6号機と同じ「保存・読込」ボタン(#saveOpenBtn)と 5 枠のモーダル(#saveModal, localStorage `pps_gtcc_slot_`)を追加。GtccBOP の serialize/restore で主操作盤と拡張6画面の状態をまとめて保存する(js/gtcc-ext-ui.js, css/gtcc-ext.css)。
- 拡張6画面・通知・警報履歴・保存画面の日本語に英語訳 約280 語句を gtcc/index.html の I18N に追加。組み立て文(「〜 発生」「作業依頼発行: 〜」など)は I18N_RE に関数で書けるようにし、中の語句も訳す(_render を関数対応)。ロシア語は js/i18n-ru.js の変換で出し、表に無い単語は英語のまま。
- 記録計の時間軸「分」を言語に合わせて min/мин にした。
### 2026-12-14 / Antigravity / 発電所シミュレータ: 1・2・3・4・6号機にも現実的な回転数・系統周波数の揺らぎを実装 (全6号機統一＋5号機SSS同期補正)
- ユーザー指示（「他の号機にも揺らぎを実装。終わったらそれも公開して。」）に基づき、5号機 GTCC と同じ落ち着いた OU 過程（`τ = 6 秒 / 30 秒`、チラつきなし）の回転数・系統周波数揺らぎを残り全号機へ展開した。
- 主な変更:
  - **`web/power-sim/js/fluct.js`**:
    - `bop`（1号機 RBMK・50Hz 2極 3000rpm、`rbmk-bop.js` 既存の正弦揺らぎを考慮し合成 `1σ ≈ 0.9 rpm` に校正）、`steam`（4号機 汽力・50Hz 2極 3000rpm、`1σ ≈ 0.9 rpm`）、`hydro`（6号機 揚水・60Hz 20極 360 min⁻¹、`1σ ≈ 0.6 rpm`）の `speedRpm` / `tb.rpm` / `gridHz` を相対 OU 過程へ更新（停止・待機時 `0 rpm` は厳密に `0`）。
    - `wrapProto` を追加して `PwrBOP` (`pwrBop`, 60Hz 4極 1800rpm `1σ ≈ 0.65 rpm` / `gridHz 1σ ≈ 0.022 Hz`)・`BwrBOP` (`bwrBop`, 同)・`SteamBOP` (`steamBop`, 50Hz 2極)・`HydroBOP` (`hydroBop`, `grid.gridHz 1σ ≈ 0.022 Hz`) の `prototype.getState` をラップ。
    - 系統並列中は `N = 120f/P` で回転数 (`tb.rpm`)・発電機周波数 (`tb.genHz`)・系統周波数 (`gridHz`) を厳密同期し、未並列 FSNL（ガバナ単独運転）時は 1.6 倍の揺らぎ幅とした。
  - **BOP / UI 結線**: `js/pwr-bop.js`・`js/bwr-bop.js`・`js/steam-bop.js` の `getState()` に `gridHz` を公開し、`pwr/pwr-ui.js`・`bwr/bwr-ui.js`・`steam/steam-ui.js` のハードコード `'60.00'`/`'50.00'` を `bs.gridHz` 参照へ変更。`js/gtcc-bop.js` の `getState()` で並列中/SSS 結合中の `tb.rpm`/`tb.genHz`/`sss.stRpm` を実 `st.speedRpm` と厳密一致させた。
- 確かめたこと: 非ブラウザ Node テスト 14 本全通過。Playwright で全 6 号機の 600 秒統計（1号機 `sd=0.78 rpm [2998,3002]`、2号機 `sd=0.57 rpm [1798,1801]`、3号機 `sd=0.60 rpm [1799,1801]`、4号機 `sd=1.03 rpm [2997,3003]`、5号機 `sd=0.72 rpm [2997,3002]`、6号機 `sd=0.55 rpm [359,362] / gridHz sd=0.018 Hz [59.96,60.05]`）、全号機の並列時同期誤差 0.0・未並列 FSNL 拡大・冷態/待機厳密 0 rpm・実画面 DOM ライブ更新・誤警報 0 件・コンソール/ページエラー 0 件、さらに既存タブ 0ms スナップ検証＆全 6 号機 QA/EN 回帰 49 項目すべて通過。未検証: 実ブラウザ目視での質感・Edge 実機・マルチプレイ実通信。

### 2026-12-13 / Antigravity / 発電所シミュレータ: タブ切替時の計器動き出し解消(全6号機) & 5号機GTCC回転数の現実的な揺らぎ実装
- **タブ切替時の計器動き出し解消 (全 6 号機・系統盤配管操作を含む)**:
  - 原因: (1) 2〜5号機のタブ切替で `setTimeout(..., 50)` により 50ms 遅れて初回描画・目盛生成していたこと、(2) `js/plant-pipe.js` の区画切替が 200ms の `setInterval` 待ちだったこと、(3) 非表示タブでは `render()` が走らず `js/needle.js` / `js/dial.js` の `hid` フラグが `false` のまま残り、再表示時に前回値から 2 次バネ振動（オーバーシュート）が発動していたこと、(4) `js/edgemeter.js` が既登録の非表示帯を再描画せず次フレームの `ResizeObserver` 待ちだったこと、(5) `gtcc/index.html` の `.strip .ptr` に CSS `transition: left .15s linear` が残っていたこと。
  - 修正: `js/needle.js`・`js/dial.js` に `ResizeObserver` による非表示検知と同期 `snap(root)` を追加し、`js/edgemeter.js` `scan(root)` と `js/mastation.js` `snap(root)` も同期化。全 6 号機のタブ切替（`js/app.js`, `pwr/index.html`, `bwr/index.html`, `steam/index.html`, `gtcc/index.html`, `js/gtcc-ext-ui.js`, `hydro/index.html`）および系統盤切替（`js/plant-pipe.js`, `js/rbmk-pipe.js`）で「可視化 → 同期描画 → 目盛・針・丸計器・M/A 同期スナップ」を同一フレーム内で完結させた（表示中にプラント状態が急変した際の自然な 2 次バネ慣性はそのまま維持）。
- **5号機 GTCC ガスタービン回転数の現実的な揺らぎ**:
  - 既存の `js/fluct.js` は全体縮小後の合成 `1σ = 0.218 rpm` だったため約 98% の時間 `3000 rpm` に張り付き、かつ絶対値加算だった。実機 50 Hz 系統並列時の周波数変動（±0.02〜±0.05 Hz ≒ ±1.2〜±3.0 rpm）に合わせ、相対 OU 過程（`τ = 6 秒 / 30 秒`、並列時 `1σ ≈ 0.92 rpm` で主に `2999〜3001 rpm`・まれに `2998/3002 rpm`、未並列 FSNL ガバナ単独時は 1.6 倍の `1σ ≈ 1.48 rpm`、停止時 `0 rpm` は完全 0）に調整した。あわせて `js/gtcc-ext-ui.js` の系統周波数表示 (`gridHz`) も並列中は `speedRpm / 60` に連動させた。
- 確かめたこと: 非ブラウザ Node テスト 14 本全通過。Playwright で全 6 号機の全タブ＋配管操作切替直後（0ms）の針・丸計器・エッジメータ目盛スナップ、裏でのトリップ後復帰時の動き出し 0 件、GTCC 回転数分布（並列 `sd=0.81 rpm, [2998,3002]` / FSNL `sd=1.32 rpm, [2996,3003]` / 停止 `0 rpm`）、および全 6 号機回帰＋EN 見切れ 0 件（49 項目）を全通過確認。未検証: 実機目視での質感・Edge 実機・マルチプレイ実通信。

### 2026-12-13 / Antigravity / 発電所シミュレータ: 全号機試験レポート指摘の実不具合を一括修正 (1〜6号機)
- 全号機試験レポート（2026-12-13 公開版検証）で指摘された項目のうち、実不具合として再現・特定したものを 1〜6 号機横断で修正した（物理挙動・実機仕様による項目は変更せず報告書で切り分けて説明）。
- 主な修正内容:
  - **全号機共通 系統盤区画セレクタ (`#sysSec`)**: `js/plant-pipe.js` / `js/app.js` / `rbmk.html` で `全体監視` 中の `disabled` 付与を廃止し、`change` 時に自動で `配管操作` へ切替（マウスで直接区画選択可能に）。
  - **1号機 RBMK**: `rbmk.html` `.dcs-r3` と `css/dcstop.css` に `#bopNotice` を追加し、`js/app.js` `flash()`・`js/rbmk-bop.js` `lastReject` を結線して MCP/給水ポンプ起動阻止理由を表示。`js/rbmk-pipe.js` の MCP 流量窓を 5 桁・上限 `19999`・帯 `0..15 ×10³` に拡張し `9999` 張り付きを解消。
  - **2号機 PWR / 3号機 BWR / 4号機 汽力 M/A ステーション**: `pwr/index.html` の `gov`/`tv2` 重複登録（弁開度が競合し CLOSE が動かない/99%止まり）と `bwr/index.html` の `fw`/`fw2` 重複登録を解消し単一 `id` に統合。`steam/index.html` の `fw2` を `fw` に揃えて `steam-pipe.js` 給水区画の調節弁 M/A を正常マウント。
  - **3号機 BWR**: `js/bwr-bop.js` の `aprmBlk` に 3% リセットヒステリシスと 8 秒保持を追加し、MELLLA+ 密度波振動域での `ROD_BLK` 警報 60 回連続チャタリングを解消。主盤 `負荷設定` を `給電指令` (`GRID DEMAND`) へ改称し、主盤 `tgStart`/`brIn` の拒否理由を `#bopNotice` に表示。
  - **4号機 汽力**: `js/steam-bop.js` で MFT/消火時に全 5 ミルの `run` を自動停止・再起動拒否（理由表示）し、送風機/パージ/点火/BFP のエンジン `IL_FAIL` を `steam/index.html` 主盤・サブ盤双方で `#bopNotice` に表示。
  - **5号機 GTCC**: `gtcc/index.html` で未結線 (`na` / `---`) だった主盤 `wOilP`/`wOilSt`/`wFuelP`/`wAvail`/`sv-lvl`（HPドラム水位帯）と 6 警報窓・3 許容灯を実状態に結線、`wInlet` に冷却後吸気温度 `tInC` を反映。`js/plants/engine-gtcc.js` `tripGT()` で `fuelFlowKgS = 0` を即時反映。
  - **6号機 揚水**: `hydro/index.html` `42-01` 計器銘板を実信号 (`genHz`) に合わせ `発電機周波数` (`GEN FREQ`) へ変更。
  - **EN ラベル見切れ解消**: 2〜6 号機の EN 翻訳短縮と `steam/steam-bop.css` `.fcv-left .strip .nm` 80→86px 調整により、全 6 号機全タブで EN 見切れ 0 件。
- 確かめたこと: 非ブラウザ Node テスト 14 本 (`web/power-sim/tools/test_*.js`) 全通過。Playwright による全 6 号機修正項目検証＋全タブ EN 見切れスキャン 49 項目全通過・コンソール/ページエラー 0 件。未検証: 音声の実聴、実ブラウザ手動での全 ~1,500 ボタン・全 70 インターロック両方向全数、マルチプレイ実通信、Edge 実機。

### 2026-12-13 / Antigravity / 発電所シミュレータ: 6号機 揚水式水力 (奥多々良木型 1,932MW) 6タブ拡張UIを本番公開 (hydro/)
- ユーザー了承（「公開して」）に基づき、6号機 揚水式水力の 6タブ拡張 UI（主操作盤 / 調整池・水路 / 6台機・可変速 / 補機・500kV GIS / 系統盤 / 記録・保守）を本番 `web/power-sim/hydro/` へ昇格し、作業用 `web/power-sim/preview/hydro/` を削除した。
- 既存の主操作盤（未配線だった周波数・軸受最大温度・ランナ負荷・全12警報窓を `HydroBOP` に実結線）・系統盤（`hydro-sysdiag.js` / `hydro-pipe.js` / `plant-pipe.js`）・`#setPop` プラント/言語切替・マルチプレイ (`firebase-config.js` / `mp-plant.js` / `multiplayer.js`)・シナリオ (`scenario.js` / `scenwin.js`)・トラブル (`trouble.js` / `trouble-plant.js`) を保持したまま、`js/bop-common.js` + `js/hydro-bop.js` および全号機共通現場報告 (`css/field-report.css` + `css/kaisho.css`) に結線した。
- 追加・更新した本番ファイル: `hydro/index.html`, `hydro/hydro-bop.css`, `hydro/hydro-ui.js`, `hydro/hydro-mimic.js`。
- 確かめたこと: Playwright で本番 `hydro/index.html`（`standby` / `rated` / `pumping` × 全6タブ × `1280×840`・`1920×1080`）を検査し、エラー 0 件・はみ出し/崩れ 0 件・`PPSHooks` マルチプレイ接続 OK を確認。Node 試験 (`test_all_bop.js` 30項目・`test_faults.js`・`test_realism_fixes.js`・`test_trouble_plants.js`) 全通過。未検証: 実ブラウザでのマルチプレイ同期・新規サブタブの英露翻訳完全網羅・Edge 実機。

### 2026-12-13 / Antigravity / 発電所シミュレータ: 2・3・4号機の8タブ拡張UIを本番公開 (pwr/・bwr/・steam/)
- ユーザー了承（「それで公開して」）に基づき、承認済みの 2号機 PWR 412型 (`web/power-sim/pwr/`)・3号機 BWR-5 Mark-II (`web/power-sim/bwr/`)・4号機 石炭火力 N600 600MW (`web/power-sim/steam/`) の 8タブ拡張 UI を本番ディレクトリへ昇格し、作業用 `web/power-sim/preview/pwr/` を削除した。
- 各号機とも既存の主操作盤・系統盤（`*-sysdiag.js` / `*-pipe.js` / `plant-pipe.js`）・`#setPop` プラント/言語切替・マルチプレイ (`firebase-config.js` / `mp-plant.js` / `multiplayer.js`)・シナリオ (`scenario.js` / `scenwin.js`)・トラブル (`trouble.js` / `trouble-plant.js`) を保持したまま、本番バックエンド (`js/bop-common.js` + `js/pwr-bop.js` / `js/bwr-bop.js` / `js/steam-bop.js`) と全号機共通現場報告 (`css/field-report.css` + `css/kaisho.css`) に結線した。
- 追加・更新した本番ファイル:
  - 2号機: `pwr/index.html`, `pwr/pwr-bop.css`, `pwr/pwr-ui.js`, `pwr/pwr-turbmimic.js`, `pwr/pwr-pipe-ext.js`
  - 3号機: `bwr/index.html`, `bwr/bwr-bop.css`, `bwr/bwr-ui.js`, `bwr/bwr-turbmimic.js`
  - 4号機: `steam/index.html`, `steam/steam-bop.css`, `steam/steam-ui.js`, `steam/steam-turbmimic.js`
- 確かめたこと: Playwright で本番 3 号機（計 24 タブ）を `1280×840`・`1920×1080` で自動検査し、コンソール/ページエラー 0 件・はみ出し/重なり/崩れ 0 件を確認。Node 試験 (`test_all_bop.js` 30項目 + 既存非ブラウザ `test_*.js` 一式) 全通過。未検証: 実ブラウザでのマルチプレイ同期・新規サブタブの英露翻訳完全網羅・Edge 実機。

### 2026-12-13 / Claude / ヨットの役の名前の崩れ・通信対戦の「もう一度」で準備できていない人の確認
- 「同じ目４個で、５個の合計に書き込む">フォーダイス」と出ていた。`js/boards/fix.js` の役の名前に説明の `<small>` を入れてあり、それが押せる時のボタンの `aria-label="…"` に入って属性が切れていた → `aria-label` には `<small>` より前だけを入れる。`sw.js` の `CACHE` を `asobipcfb-20261213-yacht-1` に。
- 通信対戦の「もう一度」: ホストが押した時の窓が「準備ができた人: …/この人たちで始める」だけで、準備できていない人がいるのに確かめにならなかった(押すとその人は観戦になり、空いた席を CPU が打つ=ユーザーの言う「CPU に乗っ取られる」)。`js/online.js` の `readyInfo()` で、まだの人の名前と「今始めると、まだの人は観戦になり、空いた席は CPU が打ちます。」を出し、ボタンを「待たずに始める」に。全員そろえば「始める」(相手が準備すると窓がその場で書き換わる)。試験の通信(`tools/tests/firebase-memory-net.js`)で確かめた。

### 2026-12-13 / Antigravity / 発電所シミュレータ: 2〜6号機の拡張バックエンド(BOP/安全系/環境対策/現場報告/インターロック)を全号機先行実装＋他AI引継ぎ仕様書作成
- ユーザー指示（「見本より先に中身の仕組みづくりを全号機終わらせて」「一部他のAIに委託する」「現場報告スタイルは全号機共通」「独自計器は作らず既存標準部品に統一」）に基づき、2号機 UI 見本（`web/power-sim/preview/pwr/`、承認済み）に続き、2〜6号機すべての拡張バックエンドを本番 `web/power-sim/` へ先行整備した（既存の 1〜6号機本番 HTML・コアエンジン `engine-*.js` は無変更）。
- 作成した共通基盤・各号機バックエンド（詳細 API・アクション一覧・UI 厳守事項は `web/power-sim/docs/BOP-BACKEND-SPEC.md` に集約）:
  - `web/power-sim/css/field-report.css`: 1号機 `css/base.css` から抽出した全号機共通の現場報告(`61-01`)・修理交換(`61-11`) CSS。
  - `web/power-sim/js/bop-common.js` (`PPBopCommon`): 現場報告/修理・収支(千円)・警報履歴/5分自動巻戻し・インターロック除外盤・蒸気系給復水/復水器・タービン昇速同期・シリアライズ補助の共通ライブラリ。
  - `web/power-sim/js/pwr-bop.js` (`PwrBOP`, 2号機 PWR 412型): Excore NIS(SR/IR/PR・P-6/P-10/P-7・1/M)・制御棒5群重なり・AFD(ΔI)/軸方向Xe/DNBR・4ループ・CVCS詳細/RCPシール・加圧器PRT/PORV・給復水/SGBD・1800rpmタービン/MSR/ダンプ・ECCS(RWST/サンプ/ACC/CCW/EDG/6.9kV LOOP)・アニュラスHEPA/N-16・12インターロック。
  - `web/power-sim/js/bwr-bop.js` (`BwrBOP`, 3号機 BWR-5 Mark-II): 4位置モードスイッチ・SRM/10レンジIRM/流量バイアスAPRM/SDV/1/M・出力流量マップ(MELLLA+密度波振動)/MCPR/MLHGR・再循環高低速・RWCU・直接サイクル給復水(脱気器なし)・MSR/SJAE/オフガス再結合/HWC・Mark-II PCV(D/W・S/P・N2イナーティング)・RHR 5モード・3区分EDG(A/B/HPCS専用H)・SGTS・12インターロック。
  - `web/power-sim/js/steam-bop.js` (`SteamBOP`, 4号機 汽力火力 N600 600MW): 運炭/微粉炭ミル5基/PAF・FDF・IDFバランスドラフト(-50Pa)/GAH・減温スプレイ/スートブロワ(`sim.fouling`直接低減)/水質(PO4・AVT・CBD)・給復水/脱気器/M-BFP・3000rpmタービン/高低圧バイパス・排煙処理AQCS(SCR脱硝・ESP 4区画・湿式石灰石FGD・CEMS)・12インターロック。
  - `web/power-sim/js/gtcc-bop.js` (`GtccBOP`, 5号機 GTCC M701JAC 840MW): 吸気フィルタ/フォギング(`sim.setAmbient`連動)/着氷防止/圧縮機水洗浄/抽気サージ余裕・燃料ガス加熱FGH・DLN予混合燃焼/燃焼振動LBO・M701JAC固有TCA動翼冷却/1段動翼温度/EOH・3圧再熱HRSG/SCR/煙突ダンパ・一軸SSSクラッチ/SFC/CCW/ブラックスタートDG・12インターロック。
  - `web/power-sim/js/hydro-bop.js` (`HydroBOP`, 6号機 揚水式水力 奥多々良木型 1,932MW): 上下調整池/自然流入/洪水吐/除塵差圧・3条水圧鉄管/上部サージタンク2次質量振動・定速4台(303MW)+可変速DFIM 2台(360MW, ±8%すべり揚水調整)・入口弁均圧/水面押下げ給気/SFC・同期始動・地下発電所OPU(4.0MPa)/圧縮空気/湧水排水サンプ/500kV GIS/時間帯別揚水裁定収支・10インターロック。
- 確かめたこと: `node web/power-sim/tools/test_all_bop.js` で 2〜6号機 30 項目すべて合格（定格600秒安定・警報0・各号機固有物理・インターロック・現場報告→作業依頼→修理復旧・serialize/restore 往復）。既存の `tools/test_*.js` 13 本も全合格（無影響）。未検証: 2号機本番画面および 3〜6号機の UI 見本・画面結線・日英露翻訳・マルチプレイ同期。

### 2026-12-13 / Claude / 発電所シミュレータ: 3号機 流量制御の位置・2号機 原子炉トリップの欄
- 3号機 再循環: 流量制御は 4 列目・A の行(上の端をそろえる。ユーザー「高さをそろえろ。横にずらすな」)。4:3・5:4 の画面では 4 列+設定器が横に入らないので、`fitRecirc()` が `#recircSect.rc-narrow` を付け、設定器を流量制御の下に置く(盤の列の幅の配分では足りなかった: 真ん中の列は警報窓 92px×4 で縮まない)。
- 2号機 原子炉トリップ: 名前は上の段(安全系の見出しと同じ高さ)、トリップと復帰は `.tripops` で欄の真ん中に並べ、復帰は押ボタンと同じ 34px。
- 2026-12-13 ユーザーが 1・5・6 を了承(3・7・8 は前に了承)。12-12 の見本の件はすべて決着。
### 2026-12-12 / Claude / 発電所シミュレータ: 見本の本番入れと、ユーザーの指摘の直し
- 3号機 再循環: 「速度 A/B」→「速度切替 A/B」(英 SPD SEL、露 ВЫБ. ОБ.。manuals・起動手順も)。流量制御 自動/手動は右の列の再循環速度の設定器の上(`.rcctl`)。
- 弁の四角: 途中の開度は赤が点滅(ユーザーが決めた。`css/mimic.css` の is-m)。
- 1号機 ECCS(本番): 窓の下に地を残す。注入弁・注入の名札は窓の上(`.eccpanel` の container query 600px。1280 幅ではみ出したため)。
- 2号機 下の段: `#desk` を `#cols` と同じ 3 列の grid にして上の列と区切りをそろえた。余熱除去・安全注入の窓は安全系の各ボタンの右(`.sfwin`)。
- 1号機 給水・復水: 純水製造を左の列(復水浄化の下)、記録計は右の列いっぱい。欄が 500px 以下の時だけ名札を窓の上(container query)。
- 1号機 核計装: `.g3n` を grid にして(`.col{display:contents}`)3 列の欄の継ぎ目をそろえた。
- 露: "COOL TEMP" を「Т ТЕПЛ.」に短縮(主操作盤で切れていた)。
- 確かめた: 給水・核計装・主操作盤を日英露 × 1920×970・1280×800・1280×1024・1920×1080 ではみ出し・字切れ無し。Edge は未確認(フィルターは足していない)。
### 2026-12-12 / Claude / 発電所シミュレータ: かぶりの修正・弁の中間表示・系統図のタービンの色・スカスカの盤の見本
- 3号機 主操作盤: 棒位置の欄の下の 2 行(SDV 水位・Xe-135)が下のタービンの区画に隠れていた → 窓 4 つを丸い計器の右に縦に並べた。再循環の「流量制御 自動/手動」が速度 B のボタンにかぶっていた → 流量弁の右・再循環速度の設定器の左に、A・B の行の真ん中で置いた(`bwr/index.html` の #recircRows・#selSect)。
- 2号機 主操作盤: 窓の上の名札(圧力 kPa など)が窓の枠にくっついていた → `.lbl:has(+.dwin)` に 3px の空き。左の列が元から下の原子炉トリップの段に 2〜3px かぶっていたので、炉心図(#coreMap)を 236→220px にした。1280×800・1280×1024・1920×970・1920×1080 でかぶりが無いことを測った。
- 配管の盤の弁の四角: 中間開度で赤と緑の三角が同時に点き「表示がバグる」と言われた → 途中で止まっている時は赤だけ(`css/mimic.css`)。盤のランプ(開/閉の灯の両方点灯)はそのまま。
- 系統図・配管操作のタービン(全号機): 盤の地と同じ色で分かりにくい → `PPMimic` の `m.TURB`(#9fb3bd)で塗る。
- スカスカの盤(1号機 主操作盤の ECCS・給水/復水・核計装、2号機の下の段)は見本だけ作った(本番は未変更)。見本の CSS/JS は `tools/power_sim_sample/dense/`(README)。了承を得たら本番へ。
### 2026-12-13 / Claude / 発電所シミュレータ: freesound の 2 つを軽い警報 6 つに切り分け、1号機の核計装の警報へ
- ユーザーがチャットに添付した 2 つ(freesound からはこのセッションでは取れない)を切り分けた。`web/power-sim/sound/`:
  - `beep_alarm_01.mp3`: "Alarm 04.wav" by michael_kur95(https://freesound.org/people/michael_kur95/sounds/255192/、**CC BY 3.0。作者名の表示が要る**)。中は全部同じ断続ビープなので 3 回分の 1 つだけ。
  - `pc_beep_01〜05.mp3`: "Computer Beeps and Signals" by Kinoton(https://freesound.org/people/Kinoton/sounds/351257/、CC0)。うなる連続音・2 回のビープ・短いさえずり・2 音の和音・上がるうねり×3 の 5 つ。
  - クレジットは `web/power-sim/CREDITS.md`(sound/ の外に前からある書類)とメニューの「ライセンス」(`js/menu.js` の `LIC_SOUNDS`)に足した。
- `js/sound.js` の `ALM`(1号機)に足した(前は `ALM_OTHER` で全部同じ音): FLUX_HIGH 中性子束高=beep_alarm_01、SUR_HIGH 起動率高=pc_beep_01、LOCAL_HIGH 局所出力高=pc_beep_02、DET_FAIL 検出器故障=pc_beep_03、ROD_BLOCK 引抜阻止=pc_beep_04、PERIOD_SHORT 周期短=pc_beep_05。
- まだ足りない(未解決):
  - 1号機の軽い警報 15: 高さ(r)だけ変えて使い回し 8(COND_HI・HEPA_DP・HW_HI・FUEL_PEAK・CST_LO・BURN_LIM・TB_DEXP・TB_BRG)、ALM_OTHER のまま 6(DET_DEV・ECP_DEV・DW_LO・DW_COND・GR_TEMP・CG_MOIST。音は DA_LO の高さ違い)、機器故障 EQ_* 1(TB_VIB の bell_01 の高さ違い)。
  - 4号機の重い警報 1(「火炎消失」は alarm_clock_loop のまま)。リングハルスの録音は 4〜6号機に使わない。
  - 2号機の見本で警報窓を増やす時の軽い警報 約 20(前の記録のとおり)。
- 確かめたこと: `node -e "new Function(...)"` で sound.js・menu.js の構文 ok。Chromium で 6 つとも読み込み・デコードできる。

### 2026-12-13 / Claude / 発電所シミュレータ: 警報音の割り当て(公開)と、音が足りない所のメモ
- ユーザーの指示(2026-12-13): リングハルス原発の警報音(`sound/npp_alarm_01〜04`。リングハルスの録音を切った物)は原子力の号機(1号機 RBMK・2号機 PWR・3号機 BWR)だけで鳴らす。汽力・GTCC・揚水では別の音。「号機ごとに違う音である必要はない。まったく違う警報に同じ音が使われてるのは問題」。
- した事(公開済み d7aebfe・1bca4df): `js/sound.js` の `WIN_SND` で、2〜6号機の警報窓ごとに [赤の時の音, 黄の時の音] を決めた。同じ号機の中で違う警報窓が同じ音にならない。4〜6号機の重い警報は `pp_alarm_01〜03`。キーは窓の id(2号機は id が無いので並び順 a0〜a11)。
- 足りない音(未解決):
  - 4号機: 重い警報が 4 窓(水位高高・水位低低・ドラム圧高・火炎消失)あるのに、原子力以外の重い音は `pp_alarm_01〜03` の 3 つだけ。いまは「火炎消失」に `alarm_clock_loop`(設定の警報試験の音)を仮に当てている。重い音をあと 1 つ以上。
  - 1号機: 警報が約 39 種類に対し音は 19 種類。`ALM` に無い 12 種類(DET_DEV・DET_FAIL・ECP_DEV・FLUX_HIGH・LOCAL_HIGH・PERIOD_SHORT・ROD_BLOCK・SUR_HIGH・DW_LO・DW_COND・GR_TEMP・CG_MOIST)は全部 `ALM_OTHER`(warning_beep_03)で同じ音。ほかにも `warning_beep_01〜03`・`bell_01` を高さ(r)だけ変えて使い回している所がある。約 20 種類足りない。機器故障 EQ_* は 1 つの「機器故障」として同じ音でよいかは未確認。
  - 2号機の見本で警報窓を増やすと、軽い警報(断続)の音がさらに約 20 種類要る。
- 音の候補(ユーザーが選んだ freesound の 2 つ。このセッションのネットワークでは freesound.org・cdn.freesound.org に繋がらず取れていない。チャットにも添付できない):
  - https://freesound.org/people/michael_kur95/sounds/255192/ (Alarm 04.wav、断続ビープ 15 秒、CC BY 3.0。使うなら作者名の表示が要る)
  - https://freesound.org/people/Kinoton/sounds/351257/ (Computer Beeps and Signals、8.4 秒、CC0。切り分ければ数種類取れる)
  - 取れたら `sound/` に入れ、軽い警報として 1号機の使い回し・2号機の増やす窓へ割り当てる。

### 2026-12-13 / Claude / 発電所シミュレータ: 拡大縮小を盤の中身だけに(公開)
- `js/viewport.js`: 盤全体に transform を掛け、上部の帯 `.dcs-top`・`#w7host`・`.modal`・`#mpCursors`・`.w7menu` には逆の transform を掛けて拡大しない。盤の中身は clip-path で拡大前の盤の四角の中だけに見える。`css/simshell.css`・`js/setwin.js`・`js/manwin.js`・`js/multiplayer.js`(カーソルは部品を基準に置く)も合わせた。
- 公開用ブランチ ccr-efc07031-6exjqs に入れた。tools の node の試験(ブラウザ不要の 13 本)すべて ok。

### 2026-12-12 / Claude / 発電所シミュレータ: 1号機 局所自動制御の並べ直し・3号機 棒位置と 5号機 起動シーケンスのはみ出し
- 1号機 局所出力タブの「局所自動制御 12-11」(ユーザーが案を採用): 1 列 9 行 → 左に 偏り・最大局所・Xe(名前の列は 120px 固定で日英露とも窓が動かない)、右に「局所棒 位置」(左の図の .lfq と同じ II I / III IV)。欄は中身の高さ、残りは記録計。真ん中に寄せない(ユーザーの指示)。辞書に「局所棒 位置」(英 LOCAL ROD POS・露 ПОЛОЖ. ЛАР)。`rbmk.html`・`css/panel-c.css`・`js/i18n.js`・`js/i18n-ru.js`。
- 3号機の左の列が 31px 長く、「棒位置」の下の段(SDV 水位・Xe-135)が下のタービンの段に隠れていた → APRM・周期・ボイドを炉心図の下の行から図の右(空いていた所)へ。計器の番号札の上下を詰めた。`bwr/index.html`。
- 5号機の「起動シーケンス」の 3 段目の灯が欄の下に 6〜8px はみ出していた → 欄の高さ 158→170px(下の 吸気・燃料・潤滑油 が縮む。中身は入っている)。
- 試験の道具: 欄どうしの重なり・欄の下からのはみ出しを全号機・全タブで調べた(1280×800・1920×1080・日英)。直した後は 0 件。tools の試験 4 本 すべて ok。

### 2026-12-12 / Claude / 発電所シミュレータ: 7 セグの見た目を全号機 1号機にそろえた・ねじのかぶり・警報窓・記録計の消去を撤去
- 7 セグの窓の地と字の色を 1号機(地 #0b0e0b・字 #dce8c8)にそろえた: 3号機 `.win`、4号機 `.hwin`/`.dwin`、6号機 `.win`(緑だった)。4号機の「評価 51-01」は灰色の箱の独自の窓だったのを、1号機と同じ「名前|窓」の 2 列 3 行に。
- 6号機のポンプ水車の窓(台数・MW・GV・流量)が 7 セグにならず文字のままだった: 欄が `div.sect.unit` で、7 セグの変換が `.unit`(単位の札)の中を飛ばしていたため。hydro の seg の写しを `span.unit` に絞った。
- 4号機のボイラマスタ・負荷設定(調節計)を左寄せ(`space-evenly` → `flex-start`)。
- ねじ: 5・6号機の欄の四隅のねじが見出しの札にかぶっていた → `.sect>.secthead` に左右 7px。調節計(`js/mastation.js`)の四隅のねじを小さくして枠(3px)の中に収めた(前は黒い奥まりにかかっていた)。
- 6号機の警報窓の下の縁が欄の端にかぶっていた(すき間 1px)→ 見出しの上下を詰めて約 7px(ほかの号機と同じ)。
- 記録計の「消去」「初期 状態」(6号機)と「記録計 送り」(5号機。履歴を 30 点消していた)を撤去(ユーザーの指示「消去とか初期化は不要」)。`js/mp-plant.js`・`js/manuals.js`・`docs/MANUAL.md` も直した。
- 1号機「局所自動制御 12-11」のスカスカの改善案は見本だけ(`.preview/ps-lfd-proposal.png`。採否待ち。まだ変えていない)。
- 確かめたこと: 全 6 号機・全タブの 7 セグの色と地を自動で集計(1号機と違うのは、盤に直に書いた台数などの数字=1号機にも同じ物がある、だけ)。欄のねじと中の部品のかぶりを 1600×1000・1280×1024・1920×1080・日英で自動検査(直す前は検出、直した後は 0)。tools の test_scenario・test_trouble_plants・test_faults は すべて ok。
### 2026-12-12 / Claude / 発電所シミュレータ: ピストル形の開閉器を見本の写真どおりに作り直し、切替スイッチと一緒に「止まる所で吸い込まれてガチャッ」
- ユーザーの指摘: 6号機の開閉器の「開放」の「開」が崩れる・字が枠からはみ出す。原因は銘板フォントを太字(font-weight:700)にしていたこと(合成の太字で「開」の重なった輪郭が白く抜ける)。細字(400)・`font-synthesis:none` にした。
- 見た目(見本: カムスイッチの写真): 角の丸い黒い枠を 60×56 に広げ(部品の外形 84×76 は同じ)、板は無地のステンレス(縦縞をやめた)・縁の細い黒線・左の小ねじ。持ち手は頭を面取りした黒い平たい棒、白い三角。影は `<feDropShadow>`(前は svg の中の g に CSS の drop-shadow を付けていた。Edge が固まる決まりに反していた)。
- 動き: 手を放した後の行き過ぎ・揺れをやめ、まん中でぱっと止まる。ピストル形・切替スイッチ(`PPCtl.sel`)とも、止まる所の手前(ピストル形は端の 12°・切替スイッチは目盛間の 4 割)で加速して入り、入った所で `PPSSound.sw`(押ボタンの音)を鳴らす。押した瞬間の音は止めた(`sound.js` の press)。ドラッグ中の切替スイッチは目盛の力に逆らって指の 3 割だけ回る。切替スイッチの CSS の transition はやめ、毎コマ JS で角度を入れる。
- 追加(ユーザー「停止のところで一回カチッてならないと不自然」): 切替スイッチが途中の目盛(濃縮→希釈の時の「停止」など)を通る時も、一度吸い込まれて鳴り、0.07 秒止まってから次へ進む(`ctlsw.js` の `path`)。ピストル形がまん中へ戻った時の音を 0.35→0.6 に。
- 追加(ユーザーが聞いて選んだ): 切替スイッチ・ピストル形の音は `switch_01`・`switch_06` だけ(`sound.js` の `SWR`。02・07 は軽く聞こえて違和感)。押ボタンは 4 つのまま。
- 板の字: 4号機も「開放/投入」(解列/並列では英露が重なった)。「開放/投入」は英露だと板に入らないので、開閉器の中だけ OFF/ON・ОТКЛ/ВКЛ(`ctlsw.js` の `PT_SHORT`、言葉を変えた時も入れ直す)。
- 触ったファイル: `web/power-sim/js/ctlsw.js`・`css/ctlsw.css`・`js/sound.js`・`js/ctl-plants.js`。
- 確かめたこと: 1・2・3・4・5・6号機で開閉器の見た目(日英露)、2・3・4・5・6号機で押す・ドラッグの角度の動き(行き過ぎなし)と音の回数、ページのエラー無し。Edge では未確認。

### 2026-12-12 / Claude / 発電所シミュレータ: 盤面フォントを軽くした(最初に読む分 3.7MB → 1.3MB)
- ユーザーの指示「字体ファイルを軽くして」。Power Panel Maru(Regular・Bold)を、画面(html・js・json・css)に出る字+ASCII・かな・記号・キリルの「主」(`-core`、1333 字)と、それ以外の「残り」(`-rest`、2015 字)に分けた。字の形は元のまま(3348 字すべて輪郭・幅が同じことを確かめた。行の高さの値も同じ)。
- `css/font.css` は `tools/font/split_maru.py` が作る(`/*@maru-begin*/`〜`/*@maru-end*/`)。残りを先に「元のフォントにある字全部」の範囲で、主を後に字ごとの範囲で書く(ブラウザは後の方から探す)。U+0-FFFF のように広く取ると、元のフォントに無い字(お・キリル文字など)でも残りを読みに行ったのでやめた。font.css は 107KB(gzip で 11KB)。
- 元のフォントは `tools/font/src/` へ移した。画面の文に新しい字を足したら split_maru.py を動かし直す(しなくても残りから読まれて字は出る)。
- 確かめたこと: メニュー・6 号機とも、読む字体は主の 2 つだけ。残りにしかない字(瀧・灘)を出すと残りを読み、盤面の字体で出る。10Mbps・80ms の初回でメニューの読み込みが 3.8 秒 → 2.1 秒。

### 2026-12-12 / Claude / 発電所シミュレータ: メニューの中で開いた盤の音が、盤をクリックするまで鳴らなかった
- ユーザーの指摘「表示盤が出てからどこかクリックしないと音が始まらない」。音(`js/sound.js`)は盤の中の最初のクリックで用意する作りで、「起動」はメニュー側で押すため。
- 直し方: `PPSSound.unlock` を出し、`js/play-host.js` が「起動」を押した操作の中(枠を見せる時)で呼ぶ。枠の読み込みが間に合わなかった時は読み込み後にも呼ぶ。
- 確かめたこと: 音の自動再生を許さない設定の Chromium で、直す前は音の準備が無し、直した後は 2・1・4号機で「鳴らせる」状態。読み直し(F5)で開いた時は、ブラウザの決まりで今までどおり一度クリックが要る。

### 2026-12-12 / Claude / 発電所シミュレータ: 号機の画面を読み込みなしで開く(メニューの中で先読み)
- ユーザーの指示「号機を選んで起動するとサイトの読み込みが始まって時間がかかる。あそび箱みたいに読み込みを挟まずに」。前は「起動」でページごと移り、60 ほどのファイルと盤の組み立ての間、白い画面だった(手元で 0.4 秒、10Mbps で初回 4〜5 秒)。
- 入れたこと: `js/play-host.js`(新)。メニューで選んでいる号機・初期条件・難易度の画面を、見えない全面の枠(iframe、`#playHost`、`css/menu.css` の終わり)に 0.7 秒後に先読みし、「起動」ではその枠を見せるだけ。盤の「メニュー」(#menuBtn)は枠を消してメニューへ(ページは読み直さない)。ブラウザの戻る・読み直し(`?play=`)にも対応。
- 先読みの間は模擬を止める: `js/reveal.js`(各号機の <head>)が、枠の中で見せる前なら requestAnimationFrame を預かり、setInterval を飛ばす(5号機は setInterval で模擬)。見せる時に `__ppsRelease()`。
- マルチプレイで起動する時・部屋に入っている時は先読みせず、今までどおりページごと移る。号機の画面から ?tab=mp のメニューへ移る時は外のメニューごと読み直す(`js/embed-guard.js`、メニューの <head> の最初)。号機のページを直接開いた時は前と同じ。
- `js/menu.js`: 起動の URL を作る所を、保存しない `launchURL` と分けた。`launchPlant`・`schedulePreload`(render の後)・`PPSMenu.onReturn`(号機の画面で変えた言語・難易度を映す)。
- 確かめたこと(Playwright・手元のサーバー): 6 号機とも、先読みしてあれば「起動」から盤が見えるまで 0.07〜0.37 秒(1号機が一番重い)。先読み中 6 秒たっても模擬の時計は 00:00:00、見せて 3 秒で 00:00:03。メニューへ戻る・戻る・進む・読み直し、エラーなし。先読みの時、メニューに 0.2 秒ほどの重い処理が 1 回ある(号機を選んだ 0.7 秒後)。Edge・実機では未確認。

### 2026-12-12 / Claude / 発電所シミュレータ: メニューの号機の一覧がタブで動くのを直した
- ユーザーの指摘「マニュアル画面とメニュー画面を行き来すると、出力表示の有無の問題で号機選択の部分がずれる」。マニュアルの一覧だけ出力の数字と系/故/通の札が無く、1 行 1px 低かった(下ほどずれ、最大 5px)。`js/menu.js` の `itemBody` で両方の一覧を同じ中身にした。選んだ行の単位・札の色もマニュアルの一覧に当てた(`css/menu.css`)。1280×1024・1920×1080・1280×800、日英で、2 つの一覧の行の位置と高さが一致することを確かめた。

### 2026-12-12 / Claude / 発電所シミュレータ: マルチプレイの部屋の後片付け
- 発電所の Firebase はアソビ箱と別のプロジェクト `elecsim-921c5`(`js/firebase-config.js`)。ルールは `web/power-sim/database-rules.json` の全文をそのまま貼る。設計の文書の「アソビ箱と同じプロジェクト」は古かったので直した。
- ユーザーの指摘「20kb 保存されてるけどゴミデータ消す処理入れてる？」。前は、全員が画面を閉じただけの部屋は Firebase に残り続けた(消えるのは、だれかが同じ番号を引いた時だけ)。1号機の運転の保存は 34KB、操作の記録・チャットも増え続けていた。
- 入れたこと(`js/multiplayer.js`、`database-rules.json`、設計は `docs/DESIGN-multiplayer.md` §9): 部屋にいる人が 1 分ごとに `aliveAt` を書き、10 分書かれていない部屋はだれでも消せる。入った部屋の番号を `pps-mp-mine-v1` に覚え、次にマルチプレイを使う時・メニューを開いた時に使われていない部屋を消す。ロビーに戻すと `snap`・`save` を消す。保存の小数を 9 桁に丸める(34KB → 25KB)。チャット・操作の記録は画面に出す分 + 20 件を超えたらホストが古い方を消す。ローカルの通信の localStorage の残りも消す。
- 規則の変更(**公開はユーザー**): 部屋を消せる条件に「`aliveAt` が 10 分以上前」を足した。`aliveAt` は部屋にいる人だけが、サーバーの今の時刻だけを書ける(見直しで直した: 前は古い時刻も書けて、部屋に入った人が使用中の部屋を消せた)。チャット・操作の記録はホストが消せる。規則が古いままでも動く(書けない所は黙って飛ばす)。
- 試験: `tools/test_mp_room_browser.js` に、ロビーで save・snap が消える・操作の記録が減る・保存が小さくなる・ローカルの古い部屋が消える、を足した(すべて ok)。`test_mp_delta_browser.js` も ok。Firebase の部屋を消す所は手元から Firebase につながらないので未確認。

### 2026-12-12 / Claude / 発電所シミュレータ: マルチプレイのルームの作り直し・盤の拡大縮小・日英の微動・名前の直し ほか
- **マルチプレイ(アソビ箱と同じ仕様に)**: ルームはメニューで「ルームを作成」「ルームに参加」。入るとメニューのタブがロビーに替わり、メニュー・号機の画面を行き来してもルームは続く(sessionStorage `pps-mp-sess`、開くたびに `resumeSession`)。対象号機は `state/plant` でホストがロビーの間に替えられる。「運転開始」で全員が号機の画面へ。ホストの引き継ぎ: 切れて 40 秒で残った人(号機の画面にいる人を先に・入った順)がホスト。「ホストを渡す」「外す」。ホストは 5 秒ごとに `state/save` を書き、新しいホスト・開き直したホストは続きから。運転中にホストが「メニュー」を押すと「全員でロビーへ/ホストを渡す/キャンセル」。メニューは `<script data-mp-menu>` で multiplayer.js を読む(CSP でページ内のスクリプトは動かない)。ローカルの通信は中身を localStorage `pps-mp-store-<code>` に写す。`database-rules.json` の hostUid をアソビ箱の式に、players に `pg` を足した(**公開はユーザー**)。設計は `docs/DESIGN-multiplayer.md` §4・§9、試験は `tools/test_mp_room_browser.js`。
- **盤の拡大縮小**(`js/viewport.js` の `wireZoom`): Ctrl+ホイール/ピンチでカーソル中心に 1〜4 倍、拡大中はホイール・Shift+ホイール・つかんで移動、ダブルクリック・Ctrl+0 で戻す。盤の transform だけで動かす。カーソルは部品基準なので倍率が違っても同じ所(`test_mp_delta_browser.js` に試験を足した)。カーソルの矢印は画面上で同じ大きさ。
- **日英の微動**: lang-lock が英露の時だけの字の大きさを測れるよう、CSS の `html[lang=en]` の決まりに `[data-fl]` を足し、`probe` で各言葉の見た目を読む。燃料・局所出力の .fz の名札の列は `fzCols` で決める。燃料の箱は名札が伸び縮み・窓は決まった幅。記録・保守の注意書きは 2 行分で固定。
- ポンプのピストル形をやめて押ボタンへ戻した。2号機の盤の下の見切れ・名札の色。1号機 ECCS ディーゼルは押して 0.5 秒後に回り始め、約 10 秒で遮断器(音も合わせた)。上の帯の時刻の重複を消した。盤の外のボタンがボタン音になる所を直した(`sound.js` の UI_IN)。Win7 風の窓の濃い/薄いを「最後に触った窓だけ濃い」に統一。
- 名前: インタロック「使用/除外」(IN SVC/BYPASS)、「空気の流れ」→「排気 ダンパ」、「燃焼度 余裕」。
- 公開ブランチに先に入っていた「修理を作業依頼に」の作業と合わせた(修理の名前・ボタン・一覧はそちらを採った。英露の字の決まりは `[data-fl]` 付きの形に直した。「排気 ダンパ」「使用/除外」「燃焼度 余裕」はこちら)。

### 2026-12-12 / Claude / 発電所シミュレータ: 盤の上のタブの字・1号機 現場報告の連絡票
- タブ: `css/dcstop.css` の `.dcs-tab`・`.dcs-btn` の `font:400 12px/1 inherit` は無効な書き方(font の一括指定に inherit は書けない)で、行ごと無視されていた。号機ごとに丸文字の太字 12〜13.5px・行の高さが残り、字が下に寄っていた。盤外の帯(#simbar)と同じ Meiryo UI 12px(初期条件のボタン 11px)・選択中だけ太字にし、`inline-flex` で上下の真ん中に。全 6 号機で字の上下の空きの差 0.5px 以内、1280×1024・1920×1080・日英で切れ・はみ出しなし。
- 中国語の字体が混じる(ユーザーの指摘「論外」): Meiryo UI・MS Gothic などが無い端末では、ブラウザが中国語の字体(文泉驛など)を選んでいた(確認に使った環境でもそうで、送った画像が中国語の字形だった)。`css/font.css` に日本語の受け皿 "PP JP"(盤面フォントの漢字・かなだけ。unicode-range)を足し、DCS の帯・タブ・#simbar・メニュー(`css/dcstop.css`・`css/simshell.css`・`css/menu.css` の --f-sans/--f-mono)の字体の一覧の最後(sans-serif/monospace の手前)に置いた。日本語の字体が無い時は漢字・かなが盤面フォントに落ちることを DevTools(CSS.getPlatformFontsForNode)で確かめた。**画面の確認の前に `apt-get install -y fonts-noto-cjk` を入れる**(入れないと中国語の字体で撮れてしまう)。
- 連絡票(1号機 記録・保守): 題・項目名は銘板フォントだけを指定していて、銘板フォントに無い字(票・誌・班)と太字が混ざっていた → 盤面フォント(Power Panel Maru)に(`css/base.css`)。記入した所は楷書のまま。下の「※行未選択時は…」「記入：楷書」と、修理・交換の下の「※各機器の操作は業者手配…」を消した(ユーザーの指示「※の注意書きは不要」「記入時のフォントは示さなくていい」)。
- 修理(ユーザーの指示「直営修理・外注修理はナンセンス」「明らかにゲーム」「いちいち修理手配のボタンはダサい」): 安い・遅い・失敗あり/高い・速いの 2 択と値段の帯をやめた。運転員は連絡票の上の押ボタン「作業 依頼」(`work-req-<id>`)を出すだけで、保修が機器ごとの時間(`rbmk-bop.js` の `REPAIR_T`)で直す(失敗なし)。修理・交換の一覧はボタンの無い状態の一覧(3 列×4 段)にし、窓を押すと連絡票でその機器の報告を選ぶ(報告が 12 件を超えて消えていれば `rep-open-<eq>` で作り直す)。HEPA の取替は HEPA の盤(62-01)の「取替」へ。状態の文は「修理中」「復旧」。`fix-self/fix-con` は古い保存・マルチのために残した。英露: WORK REQ/НАРЯД、RENEW/СМЕНА。試験 `tools/test_bop_ops.js` に作業依頼・報告の作り直しを足した(39 件 通過)。**マニュアル(`js/manuals.js`)は触っていない(別の作業)**。

### 2026-12-12 / Claude / 発電所シミュレータ: 盤の上の操作帯(#simbar)を DCS 運転員画面の作りに
- ユーザーの指示「上部のメニュー、保存・読込、マルチ、設定とかが雰囲気と合ってない」。`css/simshell.css` の終わりで、メニュー画面の上の帯(`css/menu.css` の `#hdr`・`.hbtn`)と同じ作りにした: 帯 #28323c、ボタンは角・灰 #b4bcc4・浮き出しの縁 2px・黒い字 12px(Meiryo UI)。押している間は押し込み、選択中(模擬速度・マルチ接続中・マニュアルのメニューを開いている間)は黄 #ffff80。マウスを乗せても変えない。帯の高さ 38px は前のまま(盤の大きさを変えない)。メニュー・マニュアル・マルチ接続中の専用の色はやめた。
- 開くウィンドウ(設定・マニュアル・保存・読込・マルチ)は前に決めた Windows 7 風のまま(変えていない)。

### 2026-12-12 / Claude / 発電所シミュレータ: 読み込み中の作りかけの盤を隠す・3号機 再循環ポンプの低速/高速
- 読み込み中に「古い版の画面」が見えていたのは、HTML に書いた元の形の盤(後から `ctl-plants.js` などがピストル形の開閉器・DCS の上の帯に作り替える前の物)だった。全 6 ページの `<html>` に `pps-loading` を付け、head の `<style>` で body を隠し、`js/reveal.js`(head で読む。1号機は CSP で inline のスクリプトが使えないので外のファイル)が DOMContentLoaded・フォント(最長 2.5 秒)・2 フレームの後に外す。reveal.js が読めない時のために CSS だけで 30 秒後に出す。
- 3号機 BWR-5: 再循環ポンプは低周波の MG セットで低速(25%)起動、給水流量 20% 以上で高速へ(`engine-bwr.js` の `setRecircPumpFast`、`pumpFast`、`recircLowSpeed`・`recircFastFeedPermit`)。盤は「速度 A/B」(低速/高速の押ボタン。今の方が光り、切り替え中は点滅)。区画は 3 列(RCP / 速度・流量制御 / 流量弁)。音は `sound/fan_to_high.mp3`(高速へ切り替えた時)。古い保存データは運転中のポンプを高速とみなす。試験 `tools/test_bwr_recirc_speed.js`。
- `tools/inventory_switches.js`・`tools/test_mp_delta_browser.js` は `noprofile=1` で開く(初めての時のプロフィールの画面がクリックを横取りしていた)。

### 2026-12-12 / Claude / ほかの AI の監査「あそび箱59 第2ラウンド」(PC 版・全59ゲーム。重大を中心に)
- 報告の項目のうち、確かめて本当に不具合だった物を直した(`web/pc-firebase/`)。規則は変えていない。`sw.js` の `CACHE` を `asobipcfb-20261212-qa59c-1` に。
- 共通: 1 手の制限時間だけ(時計なし)の時、上の帯に「制限時間なし」と出ていた → `1手 N秒`。交代の幕の箱が暗い配色で白地に薄い字だった → `--surface`/`--ink`/`--sub` を使う。手数が降参・時間切れで 1 増えていた(本体は降参も 1 手に数える)→ 右の欄の表示だけ 1 引く(`drawSide` の `#sidenote`)。
- 盤: SVG の駒をドラッグで動かす共通の関数 `svgPieceDrag`(`js/app.js`)を足し、ウサギと猟犬に使った。ウサギと猟犬は描くたびに `A.anim(360)` を呼んでいて、駒を選んですぐ行き先を押すと手が捨てられていた → 手が進んだ時だけ。将棋の取った駒・モリスの消える駒・ノックの絵が残ることがあった → 時間で必ず消す。
- スライドパズル: 札をドラッグで空きへ滑らせる(設定「ドラッグ」「両方」)。完成の画面に手数。
- ジンラミー: ジンの形(デッドウッド 0)になる札をふつうに捨てても、ジンで上がる(山札が尽きる番だと流局になって得点が入らなかった)。`core/games/ginrummy.mjs`。
- テキサスポーカー(`core/asobi-pc-core.mjs` と Kotlin `Holdem.kt`・`TimeoutPolicy.kt`): 初級の CPU がチェックできるのに 5 回に 1 回降りていた → 払う額がある時だけ。時間切れはでたらめな手(大きなレイズもあり)だった → チェックできなければ降りる。
- 不具合でなかった物: 終局後の待った(仕様。M6)、ライアーズダイスの「4が3個→1が2個」(1 はワイルドで半分の規則)、インカの山の数(遺物を含む)、人生ゲームの精算(家の強制売却と自動の借金)、6 ニムト(40 局の自己対戦で牛の数が一致)、ダイアログ中の時計(15 秒の制限で測り、止まっていた)、チンチロリンの精算の食い違い(再現せず)。
- 確かめた: `tools/tests/test_*.mjs` 15 本、Playwright でウサギと猟犬のドラッグ・すぐのクリック、スライドのドラッグ(両方/クリック)、ジンラミー 20 局・テキサス 18 局の自己対戦(違反の手なし、初級のチェックでの降り 107→0)。
- 確かめていない: Edge・Windows 実機、スマホ、Kotlin の作り直し、報告の残りの重大(下の CHECKLIST の QJ 節に一覧)。

### 2026-12-12 / Claude / 発電所シミュレータ: 軽量化(仕様・表示・動きは変えず、無駄な処理を削った)
- ユーザーの指示「バグを増やさずに、仕様や中身、表示、アニメーションは変えずに、可能な限り軽量化。無駄を削る」。Chromium で各号機を 8 秒ずつ計測して、重い所だけを直した。
- メインスレッドの使用率(直す前 → 後): 1号機 100%(使い切り)→ 58%、2号機 38→32%、3号機 26→22%、4号機 34→29%、5号機 15→15%、6号機 24→19%。
- `css/mimic.css`: `#views:has(#sysBar) …` → `#views:is(#views) …`(同じ強さ)。`:has()` のせいで、盤の数字が変わるたびに #views の中 約 5,000 要素のスタイルを計算し直していた(1 回 約 19ms、1 秒に 10 回ほど)。#sysBar は rbmk.html に直に書いてあり、いつもある。
- 新しい `js/domq.js`(`PPQ.all/one`): 探した結果を覚え、MutationObserver で結果が変わり得る時だけ忘れる。`js/app.js`・`js/rbmk-ui.js` の `$`・`$$`(document から探す時だけ)が使う。返す配列は読むだけにすること。`rbmk.html` で rbmk-ui.js の前に読む。
- 数字の書式: `toLocaleString(…, 桁の指定)` は呼ぶたびに書式の物を作り直して重い → 桁数ごとに `Intl.NumberFormat` を使い回す(仕様上 同じ文字。20 万通りで一致を確かめた)。`app.js`・`rbmk-ui.js`・2〜4・6号機の index.html の `fmt`。
- 針: `js/dial.js` の `PPDial.set` は、見えているかの確かめを呼ばれた順に覚えて、処理の終わりにまとめて行う(同じ順で当てはめる)。`js/needle.js` は、変わった針の「見えているか」と枠の幅を先に全部読んでから当てはめる。読む・書くを交互にして、画面の配置を何度も計算し直させていた。
- 確かめたこと: 直す前と後を、時間を止め・乱数を固定して全号機の全タブを撮って比べた(違いは、直す前どうしで比べた時と同じ程度の時計・点滅の揺れだけ)。系統図の上の空き 44px・配管操作の頁の隠し方も同じ値。domq の結果は、全タブ・ボタン操作・英語切替の後も querySelectorAll と全部一致。針・丸い計器の動き(行き過ぎの最大・隠れている間に合わせる・見えた後の最初の変化)は前と同じ。tools/ の試験はすべて ok。`test_mp_delta_browser.js` は、初回のプロフィールの窓が押すのを邪魔して直す前の版でも止まるので、`noprofile=1` を足した写しで流して全号機 ok。
- しなかったこと: 音(WAV のループ)の圧縮・フォントの削り込み・楷書フォントの外出しは、音や字が変わる/配信の都合があるので触らない。`sound/fan_to_high.mp3`(99KB)はどこからも使われていないが消していない。

### 2026-12-12 / Claude / 発電所シミュレータ 1号機: 系統盤(全体監視)の右の区画を整理
- ユーザーの指示「原作の要素を追加して、系統図がゴチャゴチャになったので見直して」。`js/rbmk-sysdiag.js` だけ(計算は触っていない)。
- 補給の流れを計算(`rbmk-bop.js`)と同じに描き直した: 純水製造 → 純水タンク(%)→ 補給ポンプ MU-1/2 → 復水貯蔵タンク A/B → 補給弁(`hw.valve`)→ ホットウェル。前は「復水貯蔵タンク → 補給ポンプ → ホットウェルへ」で、ポンプが止まっていても補給の流量が出ていた。補給の管はホットウェルの右へ実際につなぎ、復水の 2 本の管とは渡り(hop)で交わる。
- 循環水の流量は 2 台分を 1 つの窓(「循環水 流量」/CW FLOW)にして取水の線の下へ(前は発電機の MWe の横にあって発電機の値に見えた)。放水の矢印を復水ポンプの名札から離した。給水調節弁を名札・開度の窓の横へ(前は名札から 100px 下)。加熱蒸気の名札は蒸気の線の左へ。真空・脱気器水位の窓を少し右へ(露語の名札とかぶっていた)。
- 露語: `CW FLOW`=РАСХ. ЦВ を足し、INTAKE を ВОДОЗАБ. に短くした(全号機の INTAKE が短くなる)。
- 確かめたこと: 1280×800・1280×1024・1920×1080 × 日英露で、系統図の名札・窓・灯どうしのかぶりと枠の外へのはみ出しが 0。test_bop_ops・test_demin は ok。`test_mp_delta_browser.js` は、別の作業で入ったプロフィールの初回の窓が自動の試験でも出て押せず止まる(この変更とは関係ない)。
### 2026-12-12 / Claude / 発電所シミュレータ: 全号機のリアルでない動きを調べて直した(2 回目)
- 調べ方: 各号機のエンジンを node で、定格放置・トリップ・遮断器 開・ポンプ停止・給水喪失・負荷変化で動かし、値の動きを見た。
- 共通: 遮断器が開けば電気出力はすぐ 0、タービントリップで電気出力は 1〜2 秒で 0(前は 3〜4 秒の遅れで遮断後も数百 MW 出ていた)。
- 1号機 `engine.js`: TG 停止(出力 10% 超)で自動 AZ(65-01 の「自動 AZ」除外で止まる)。定格の初めの電気出力 980→1000 MW(落ち着く値)。
- 2号機 `engine-pwr.js`: スクラム後 10 秒で逆電力で遮断器 開(前は入ったまま)。RCP の惰性をはずみ車の形(約 12 秒で半分)に。
- 3号機 `engine-bwr.js`: 主蒸気止め弁 閉 スクラム(出力 30% 超)。水位高 L8 の保護(タービン・給水ポンプ・RCIC・HPCS)。給水の冷たさが炉心へ届く遅れ 8 秒。
- 4号機 `engine-steam.js`: タービントリップ → MFT。MFT で燃料は数秒で 0(前は 20 秒の遅れ)。タービンの惰性 約 10 分→約 17 分、止め弁が閉じたまま回転数が保たれていたのも直した。
- 5号機 `engine-gtcc.js`: GT トリップで燃料はすぐ 0、空気は回転数に比例(前は空気が先に減って入口温度 2,300 ℃)。GT トリップで ST もトリップ(一軸)。ST トリップの出力の残り 30 秒→1〜2 秒。HP 蒸気圧力に 60 秒の遅れ(前は 1 秒で 6 MPa 飛んだ)。負荷遮断で燃料をすぐ無負荷へ、回転数は一時 +7%。
- 6号機 `engine-hydro.js`: 揚水中の負荷遮断で、電動機が切れても揚水を続けていた(回転 0 で 1,400 MW・−300 m³/s)→ ガイドベーン全閉で待機へ。
- 試験 `tools/test_realism_fixes.js` に足した。`docs/STARTUP-PROCEDURES-AI.md` の終わりに「トリップ・保護の連動」。

### 2026-12-12 / Claude / 発電所シミュレータ: リアルでない動きを直した(QP26〜29)
- 2号機 PWR `engine-pwr.js`: 制御棒の自動は、系統の需要でなく、平均温度を基準温度(タービン負荷で 291.7〜304.5 ℃。`tRefC`)へ合わせる方式に(不感帯 ±0.8 ℃、8〜72 ステップ/分)。C-2(中性子束 103% で自動・手動とも引抜阻止)、C-5(タービン負荷 15% 未満は自動で引き抜かない)。
- 5号機 GTCC `engine-gtcc.js`: 並列前は ST に蒸気を入れない(全部バイパス)。合計出力は並列している時だけ。
- 6号機 揚水 `engine-hydro.js`: 発電起動は調速機(PI)で昇速して ±0.5% に 5 秒で自動並列(約 1.5 分)。揚水は止まっている時だけ、SFC で 4 分かけて昇速 → 並列 → 呼び水 30 秒。回っている向きと逆の起動は断る(`rotDir`)。停止は惰性+25% 以下でブレーキ(約 5 分)。出力指令でモードを替えない。`hydro/index.html` の給気・入口弁を 入/切・開/閉 の 2 つの押ボタンに(名前が変わらない)。ロシア語の「No.」→「Нет.」の誤訳も直した。
- 試験 `tools/test_realism_fixes.js`。`docs/STARTUP-PROCEDURES-AI.md`・`docs/SWITCH-INITIAL-STATES.md` も直した。

### 2026-12-12 / Claude / 発電所シミュレータ: スイッチの初期状態の一覧と、AI 向けの起動手順(マニュアルを作る AI 用)
- ユーザーの指示「すべての号機のすべてのスイッチの初期状態をプッシュしといて。マニュアル作る AI がわかるように。起動手順も簡単に(人間じゃなくて AI)」。あわせて「インターロックはコールドスタートの初期状態はすべてオフ」→ 1号機の冷態停止は 12 個すべて除外(自動 AZ も)で始まる(`rbmk-bop.js` の constructor。`test_bop_coldstart.js`・`test_bop_ops.js` は最初に正常へ戻す)。
- `web/power-sim/docs/SWITCH-INITIAL-STATES.md`: 全 6 号機 × 全 IC の押ボタン(光っている物)・調節計/設定器の値と自動/手動・配管操作の弁の開度。画面から自動で読んだ物。作り直しは `tools/inventory_switches.js` → `tools/inventory_switches_md.js`(サーバー 8400 を動かしてから)。ボタンや IC を足したら作り直す。
- `web/power-sim/docs/STARTUP-PROCEDURES-AI.md`: 各号機の冷態(揚水は待機)から定格までの手順。ボタンの id・data-act と待つ条件(getState の値)。全部、画面のボタンだけで動かして最後まで上がるのを確かめた(RBMK 840 MWe・PWR 約 93%・BWR 約 95%・汽力 600 MW・GTCC 840 MW・揚水 約 1,830 MW)。
- 見つけた問題(直していない。`docs/CHECKLIST_PENDING.md` の QP26〜29): PWR の制御棒自動が需要 0 のまま、GTCC の並列前に ST 出力が出る、揚水の発電→揚水の向きの切り替えが一瞬、揚水の給気・入口弁のボタンの名前が変わる。
### 2026-12-12 / Claude / 発電所シミュレータ: 1号機 インターロック(65-01)を作った
- ユーザーの指示「安全装置を解除できるようにして。じゃないと壊れる意味がない。1 か所に集約」。見本 v1(新しいタブ・除外中の灯)は「除外中とかは不要・空いているタブに」で却下 → v2(局所出力タブの左下)で OK。名前は「保護除外はダサい」→「インターロック」(英 INTERLOCKS・露 БЛОКИРОВКИ)。
- 盤: `rbmk.html` の局所出力タブ左下 `.ilkp`(銘板=名前+止める条件、正常/除外の切替スイッチ。`ctl-plants.js` の sel)。CSS は `panel-c.css` の終わり。炉心・燃料タブ 33-01 にあった「自動 SCRAM 入/切」は、ここ(自動 AZ)へ移した。
- 処理: `rbmk-bop.js` の `BYPASS`/`byp`/`_byp(k)`。操作 `byp-<k>-on`(除外)/`-off`(正常)は当直長だけ(`multiplayer.js`)。自動 AZ は `rx.ascram`、引抜阻止は `ext.rodBlockByp`(engine.js)。
- 新しいインターロック: 主蒸気ダンプ(真空 低・循環水なしで開かない。手動の開も断る)・主循環ポンプ(分離器水位 −300 mm 未満で起動しない)。
- 除外した時の壊れ方(物理): 低水位で起動した主循環ポンプ・空の脱気器/ホットウェルで回る給水/復水ポンプ→キャビテーション、真空なしで蒸気→破裂板、回転中のターニング投入→ターニング装置(新しい修理対象)、油なし→軸受焼損(新しい修理対象 `brg`)、低回転の投入→非同期投入で発電機。循環水なしで蒸気が入ると真空が無くなるよう直した(前は 8 kPa で止まっていた)。
- 除外できない物: 制御油なし(弁が開かない)・所内蒸気なし・故障中・出口弁が開いたままの起動。
- 試験 `tools/test_interlocks.js`(42 件)。ほかの試験は直す前と出力が同じ。露語で局所出力の象限の「IV」が ЗАСЛ. ЦНД に、局所自動の灯の字がはみ出していたのも直した。
### 2026-12-11 / Claude / 発電所シミュレータ: 安全装置(インターロック)除外の見本
- ユーザーの決定: PDF は別の AI(Claude は作らない)・立場は作らない(CLAUDE.md に記録)。主蒸気ダンプ・主循環ポンプのインターロックは入れるが「安全装置を解除できるようにして。じゃないと壊れる意味がない。1 か所に集約」。
- 見本 `docs/mockups/power-sim-ilk/ilk-mock-v1.png`(作り方 `mock-v1.js`。実際の 1号機の画面に新しいタブ「保護装置」を差し込んで撮った)。原子炉(自動 AZ・引抜阻止・MCP 起動阻止)/タービン 7 件/給水・復水 3 件。各: 銘板(名前+条件)・正常/除外の切替(PPCtl.sel)・除外中の灯・除外の記録(65-02)。まだ本体には入れていない(見本の返事待ち)。
### 2026-12-12 / Claude / 発電所シミュレータ: ロシア語で番号の一部が 7 セグに化けていた(全号機)
- 1号機 記録・保守の警報履歴で、MCP-101 が露語で ГЦН-101 になると「-101」が 7 セグに変わっていた。`seg.js` の runsOf は「英字の直後の -数字は番号」として字のままにするが、キリル文字を英字と見ていなかった。`[A-Za-zА-Яа-яЁё]` にした。写し 5 つ(pwr・bwr・steam・gtcc・hydro の index.html)も同じに。
- 確かめたこと: 全 6 号機で、日本語と露語の 7 セグの数が同じ(1号機 239、2〜6号機 49〜58)。
### 2026-12-12 / Claude / 発電所シミュレータ: 決めてほしいことの案(マニュアル PDF・立場別 IC・インターロック)
- ユーザーの指示「次にやることをすべて進めておいて。案が要る物は案を、それ以外は完成に。確認が要る所だけ置いておく」。
- マニュアル PDF: 元の HTML が無く PDF だけ。1号機は IC の番号・冷態起動の手順・画面の呼び名(補助タブ・主盤面・Skin B)が古い。作り直し方 A/B/C の案と、1号機 10 頁目の見本(`docs/mockups/power-sim-manual/rbmk-p10-v1.html`・`.png`、Noto Serif JP)。
- 立場別の初期条件: 2026-12-06 にユーザーの指示で立場を消した経緯があるので「作らない」をおすすめに。インターロック 3 件(ダンプ・遮断器・MCP)の案。
- 案は `web/power-sim/docs/PROPOSAL-2026-12-12.md`。確認してほしい項目は `docs/CHECKLIST_PENDING.md` の QP20〜25。公開ブランチへのプッシュは自動の許可の判定で止められたので、公開はしていない。
### 2026-12-11 / Claude / 発電所シミュレータ 1号機: 記録・保守タブ(カバーガスの盤・ロシア語)
- カバーガスの He 調整が −/＋ のボタンだった(決まりに反する)ので、設定器 `cghe`(`js/app.js` の spDef、63-04、30〜90%、下げ/上げは前の cg-he-minus/plus)にした。He 割合の数字の窓は設定器の窓に。
- 設定器を右の列に置くと警報履歴が 3.5 行→1 行未満になったので、カバーガスの盤を左の列の記録計の下へ移した(記録計が残りを使う)。警報履歴は 12 行ほど入る。
- 英語の「63-02 GRAPHITE TEMP」が 2px 切れていた → data-en「GRAPH. TEMP」。ロシア語で現場報告の欄に英語が混じって欄の外まで続いていた → `i18n-ru.js` の PH に 6 件(費用の文・注意書き 2 つ・SHIFT:・修理中 2 つ)、「未対応報告なし」を НЕТ ОТКР. СООБЩ. に。1号機の全タブのロシア語に、型の名前(RBMK・SKALA・LOG FLUX・HEPA)のほかの英語は残っていない。
- 確かめたこと: 1280×1024・1280×800・1600×1000・1920×1080 と日英露で、記録・保守タブにはみ出し・字の切れなし。test_covergas・test_bop_ops ok。
### 2026-12-11 / Claude / 発電所シミュレータ: マルチプレイの通信を減らした(差分のみ・正誤チェック・カーソルは部品で)
- ユーザーの指示「カーソル位置は常に更新(画面サイズが違っても同じ計器の位置)・それ以外は差分のみ・一定周期で正誤チェック」。カーソル以外は任された。
- 新しい `js/snap-delta.js`(`PPSDelta`): Firebase に置いた時の形で前回と比べ、変わったパスだけを `update` の複数パスで書く。小数は 8 桁に丸める(整数は丸めない)。2〜6号機の `sim` 文字列は送る時だけ項目ごとに分ける。要約(hash)は並び・配列の化けに依らない。6 ページで multiplayer.js の前に読む。
- `js/multiplayer.js`: `publishSnap` を差分に(全量は初回・再接続・書き込み失敗の後・ゲストの頼み・60 秒ごと)。5 秒ごとに `snap/chk`、ゲストの `checkSnap` が違いを見つけると `actions` に `resync`(観戦者は規則で書けないので 60 秒の全量で直る)。`writeSnapOps` を Firebase・ローカルの両方に。`PPSMPNet()` で通信の様子。
- カーソル: 指先の下の部品(`a`=いちばん近い id の親からの子の番号と名前)とその中の位置(`ax`,`ay`)を送り、受け手は同じ部品の矩形から毎フレーム位置を出す。見つからない・別のタブなら従来の割合。動かさなくても 3 秒ごとに送り直す。`database-rules.json` の cursors に a・ax・ay。**規則は Firebase の管理画面で入れ直しが要る**。それまでは断られた時に自動で割合だけの送り方に戻る。
- 量(定格運転・1 回あたり): 1号機 11KB→約 4.6KB(物理の値の多くが毎回変わる)、2〜6号機 3〜5KB→0.3〜1KB。
- 試験: `tools/test_snap_delta.js`(単体)、`tools/test_mp_delta_browser.js`(ブラウザ 2 枚・ローカル通信・全号機: チェックが合う・食い違いから直る・1920×1080 のホストと 1280×1024 のゲストでカーソルが同じ部品の同じ所)すべて ok。test_faults・test_scenario も ok。**本物の Firebase での確認はしていない**(この環境から Firebase の部品を読めない)。
### 2026-12-11 / Claude / 発電所シミュレータ 1号機: 純水製造の盤を給水・復水タブの右の列へ(7520006 の続き)
- 別のセッションが途中で止めた作業(7520006「(途中)」)を引き継いだ。盤は真ん中の列から右の列の記録計 46-11 の下へ(真ん中の列が窮屈だったため。記録計が残りの高さを使う)。
- 英露で名前が計器にかかって切れていた(`.strip .nm` は 118px)ので、`rbmk.html` の 40-02〜04 の名前に `data-en`/`data-ru` を付けて短くした: DM TANK/БАК ХОВ、RESIN LEFT/СМОЛА、CONDUCT./ЭЛ.ПРОВ.(警報・辞書の長い訳はそのまま)。
- 確かめたこと: 1280×1024・1280×800・1600×1000・1920×1080 と日英露で、3 列の下の端がそろう・全タブの帯の名前が切れない(Playwright)。単位の字が盤の右へ 4px 出るのはこのタブのどの盤も同じで、前から。
### 2026-12-11 / Claude / 発電所シミュレータ 1号機: 純水製造
- ユーザーの指示(「次に進んで」、原作にあってまだ無い要素から)。`js/rbmk-bop.js` に `dw`(run・純水タンク tank 2000 t・樹脂 cap・再生 regen・出口導電率 cond)。80 t/h で作り、樹脂は 3 万 t で尽きる(残り 1 割で導電率上昇、尽きると自動停止)。再生 1 時間・費用 PRICE.regen。補給ポンプは純水タンクから送り、空なら流量 0(補給水の費用も流れた分だけ)。警報 DW_LO・DW_COND。操作 `dw-start`/`dw-stop`/`dw-regen`。給水・復水タブに盤(40-01〜04)。古い保存データは既定値で読める。試験 `tools/test_demin.js`。i18n・露語・MANUAL・manuals。ブラウザでは未確認。
### 2026-12-11 / Claude / 発電所シミュレータ 1号機: カバーガス系(黒鉛のヘリウム・窒素)
- ユーザーが任せた(「公開して次進んで」「任せる」、原作にあってまだ無い要素から)。`js/rbmk-bop.js` に `cg`(循環機 run・ヘリウム割合 he 0.3〜0.9・黒鉛温度 tgr・湿分 moist)。黒鉛温度は冷却材温度＋熱出力×380×(1.25−0.5×He)(循環機停止で×1.15)へ時定数 30 分で近づく。700 ℃で警報 GR_TEMP、750 ℃超が 10 分続くと燃料チャンネル破損。チャンネル破損で湿分が上がり CG_MOIST。循環機は偶然の故障・修理の一覧に追加(`cg`)。操作 `cg-start`/`cg-stop`/`cg-he-plus`/`cg-he-minus`。記録・保守タブに盤(63-01〜03)。古い保存データは既定値で読める。試験 `tools/test_covergas.js`。i18n・露語・MANUAL・manuals。ブラウザでは未確認。
### 2026-12-11 / Claude / 発電所シミュレータ 1号機: 巻き戻し(原作のバックトラック)
- ユーザーが任せた(2026-12-11「任せる」、原作にあってまだ無い要素から)。模擬時間 5 分ごとに `saveData()` を自動で取り、直近 1 時間(12 点)をメモリに持つ(`app.js` の `btRecord`/`btClear`、`BT_EVERY`/`BT_MAX`)。保存・読込の窓の「巻き戻し」表から「戻る」で読み込み、その点より後は捨てる。初期条件の選び直し・枠やファイルからの読込・マルチのゲスト解除で空にする。ゲストは記録しない。`rbmk.html`・`css/setwin.css`・i18n(BACKTRACK / GO BACK、露語)・MANUAL。
### 2026-12-11 / Claude / 発電所シミュレータ 1号機: 空気抽出器とグランド蒸気に所内蒸気の条件
- ユーザーが決めた(2026-12-11「空気抽出器の蒸気条件」)。原作との差の残り。実機の蒸気噴射式の抽出器と軸封は所内蒸気(発電所共通の母管)で動く。主蒸気を条件にすると、冷態起動で真空より先に圧力が要り、真空が要る主蒸気ダンプと矛盾するので、他号機から来る共通母管の受入弁にした。
- `js/rbmk-bop.js`: `tb.auxSt`(冷態は閉、高温待機・定格は開)。`auxst-open/close`。閉だと `vp-start`・`gland-start` は「所内蒸気が来ていない」で断る。運転中に閉めると抽出器は空気を引けず、グランドも効かない(真空の上限 0)。古い保存は undefined を開として読む。
- 盤: `rbmk.html` タービン補機 52-01 のグランド蒸気の上に「所内蒸気 開/閉 ・ MPa(開 1.3)」の行。`rbmk-ui.js`・`multiplayer.js`(立場の振り分けに `auxst-`)・英語辞書2件。マニュアル(`manuals.js` 日英・`docs/MANUAL.md`)の冷態起動に「所内蒸気 開」。`docs/manual-rbmk.pdf` は作り直していない。
- 試験: test_bop_ops に 7 件(断る・開ける・運転中に閉めると真空 96→35・保存読込)、test_bop_coldstart に所内蒸気 開を足して定格まで。他の試験も全部 ok。

### 2026-12-11 / Claude / 発電所シミュレータ: 1号機 主操作盤の横スクロールバー、たまに失敗する試験
- 1号機 主操作盤の左列(棒位置セルシン・SKALA の欄)に横のスクロールバーが出ていた。帯指示計を入れる前(8372f80)からある。中身は数 px はみ出すだけで見える物は欠けていないので、その欄を `overflow-x:hidden;overflow-y:auto` にした(`rbmk.html`)。
- `tools/test_bop_ops.js` の「壊れていない物は修理に出せない」がたまに失敗していた(直す前 40 回に 1 回)。原因: 試験の盤(立場 chief)で偶然の故障(`_randomFault`)が動いていて、900 秒回す間に空気抽出器などが壊れることがある。試験の盤を `malfunctions:false` で作るようにした(他の試験 test_bop_rated / test_bop_coldstart と同じ)。直した後 60 回続けて全部 ok。

### 2026-12-11 / Claude / 発電所シミュレータ: 帯指示計をアナログの縦形計器(エッジワイズ計)に作り直した(1〜6号機)
- ユーザーが決めた(2026-12-11 見本 v7 に「この見本で作る」「7セグが従来のものと変わってしまっているので、そこだけ統一して」)。7 セグの窓は今までのまま。見本の画像はリポジトリ外。
- 新しい `css/edgemeter.css` と `js/edgemeter.js`(全号機共通)。黒い枠と両端のねじ・クリーム色の目盛板・大中小の目盛と数字・目盛の下の細い赤帯(警報域)・黒いナイフ形の針と影・ガラスの映り込み。LED 風にしない・目盛板に単位を刻まない(README の決まりごと)。
- 針の left の % は各号機のコードのまま。0〜100% が目盛の端から端になるよう、枠と板の余白は border の中に背景で描く(子要素の % は border の内側が基準)。
- 目盛の範囲は `data-range="最小,最大"`、無ければ各号機が帯に置いている最小・最大の数字(.tk/.sc/.scl/.tv)。刻みは幅に合わせて選ぶ(`pick`)。1号機は rbmk.html の帯と app.js の 21-xx に data-range を足し、前の LED 風の 0/25/50/75/100(bnums)をやめた。対数の帯(LOG FLUX・核計装)は刻みだけで数字は下の目盛板。目盛板(.nsc・.logsc)を枠の内側にそろえた。
- 6 ページ(rbmk.html と pwr・bwr・steam・gtcc・hydro の index.html)に css と js を足した。系統図の小さい指示計(.mm-sm)は対象外。
- 公開後に公開ページで見て直した: 2号機・6号機は帯を包む枠(.scwrap・.swrap)の上の余白を詰めた(2号機は指示盤が伸びて下の盤が記録計に重なり、6号機は6本目が負荷配分の盤へはみ出していた)。どの間でも数字が入らない狭い帯は両端と 0 だけに数字(6号機の全流量が -600/25/650 になっていた)。1号機の LOG FLUX は前の帯と同じ高さにした(左列の盤に横の巻き取りが出ていた)。数字が入るかの判定を少しゆるめた(cw×4.9+7)。2号機はそれでも記録計の下端が安全系の盤に隠れたので、.scwrap・.swrap の中の計器の上下の外余白(1px)も 0 にした(1 行 2px × 9 行)。

### 2026-12-11 / Claude / 発電所シミュレータ: 1号機の起動手順を実機に近づけた(暖機の保持点・高温待機・張り込み・インターロック)
- ユーザーが決めた(2026-12-11「おすすめで進める」「リアルにできるだけ合わせて作ってね」)。README「未完の区切り」の6項目を見直した結果。
- `js/rbmk-bop.js`: 保持点は 50 Hz の 750/1500/2250/3000 rpm のまま、上げる時に車室温度(`HOLD_TMIN`)と伸び差(`HOLD_DEXP_MAX` 2.0)を見る `holdBlock`。冷態の IC は hold 750 から(暖機 約33分)。真空ポンプは復水ポンプが要る。入口弁が閉じた MCP は起動しない(壊れない)。冷態はホットウェル -350・脱気器 0.4 m から始まり、補給弁で張る(約2分・約14分)。脱気器の水位調節(自動)はホットウェルの水位を優先する。
- 高温待機 IC `hot_standby` を追加(engine.js `_hotStandby`: 停止後48時間の崩壊熱・Xe・6.4 MPa、BOP はターニング・真空あり)。1号機の IC は IC-03 高温待機・IC-04 冷態停止に番号を変えた(rbmk.html・menu.js・i18n・manuals・MANUAL.md)。
- 見送り: 中性子束による棒の速度の切り替えと 25% の熱出力補正は、実機の RBMK に無い(周期・起動率の引抜阻止は既にある)ので作らない。
- 試験: test_rbmk_startup は高温待機からも 4% へ、test_bop_coldstart は張り込みと暖機を通って定格、test_bop_ops にインターロックと保持点の試験。

### 2026-12-11 / Claude / 発電所シミュレータ: 2〜6号機のランダム故障、1号機のタービン復帰とグランド蒸気の条件、燃焼音の軽量化
- ユーザーが決めた(2026-12-11「ランダム故障も作る」「この案で作る」): `js/trouble.js` に 2〜6号機の定義 36 件(PWR P- 8・BWR B- 8・汽力 T- 11・GTCC G- 5・揚水 H- 4)。`createManager(sim,{plant})` でランダムの候補を号機で絞り、安定運転の判定は号機ごとの `STABLE`。`_applyFaults` が `target` を渡すよう直した。
- 画面側は新しい `js/trouble-plant.js`(URL `?trouble=random|scenario`・`tdiff`・`tseed`、1号機の trouble-ui.js と同じ)。ランダムはエンジンの `step` を包む。シナリオは設定のウィンドウ(scenwin.js)を開く。5号機の index.html に trouble.js と trouble-plant.js を追加。
- `js/menu.js`: 2〜6号機 `trouble:true`。揚水はシナリオが無いので `scenario:false`(シナリオのボタンを使えなくし、effectiveTrouble で off に)。シナリオの注記は号機用の文 `trbScenNotePlant`。
- 1号機 `rbmk-bop.js`: タービンのリセットは復水器の真空 70 未満だと断る。グランド蒸気はターニングが止まっている(rpm<30)と入れられない。英語辞書に2件、test_bop_ops に2件。
- `sound/boiler_burn.wav`: ステレオ48kHz→モノラル24kHz(約2.1MB→0.5MB、長さ同じ)。
- README・docs/DESIGN-trouble.md §6 を更新。試験は新しい `tools/test_trouble_plants.js`。
- 確認: test_faults・test_scenario・test_trouble_plants・test_rbmk_startup すべて ok、test_bop_ops は前からある乱数の1件以外 ok。

### 2026-12-11 / Claude / 発電所シミュレータ 1号機: 保存・読込の知らせ、給水ポンプの起動条件
- ユーザーが決めた(2026-12-11「おすすめですすめて」): ゲストの時の保存ボタンは nogo(`setGuestMode` で `setNogo('#saveBtn')`、`openSave` は何もしない)。保存・読込の失敗は `flash()` ではなく保存・読込の窓の中の `#saveMsg` に1行(`saveErr()`、注意音つき)。`rbmk.html`・`css/setwin.css`。
- 盤のインターロックで断られた時(入口弁が閉まっている など)は、実機の盤と同じく注意音だけのまま。
- `rbmk-bop.js`: 給水ポンプは脱気器の水位が 0.5 m 未満だと起動できない(運転中は同じ水位でトリップ)。英語辞書に DEAERATOR LEVEL TOO LOW。test_bop_ops に起動を断る・許す の2件。
- 確認: test_faults・test_scenario・test_bop_*・test_rbmk_startup すべて ok。

### 2026-12-11 / Claude / 発電所シミュレータ 4号機 汽力: ランバックが効かなくなっていたのを直した・ボイラマスタ手動でタービン追従
- 前提: Muse が 2026-12-09〜12-10 に入れた改良(`web/power-sim/improvements-summary-v1.md`)の確認で、44bdc49(2〜6号機ボタン実働化)から汽力の故障試験 3 件・シナリオ試験 1 件が失敗していた。
- 原因: 新しい負荷変化率のスルー(`loadSlewMW`、盤の 3/5/10 MW/min)が、ランバックが下げた負荷指令(50%/分)まで遅らせていた。`engine-steam.js`: ランバック中はスルーを指令へそろえる。
- ユーザーが決めた(2026-12-11「変化率をかける」): 手で負荷設定を下げた時は変化率をかけたまま(実機寄り)。ランバック不動作の時は負荷設定では間に合わない。
- 盤にはガバナ弁の手動操作が無く、ボイラマスタを手動にするとガバナ弁が固まっていた。ボイラマスタ手動の間はタービン追従(弁 = 燃料に見合う開度 + 主蒸気圧力のゆっくりした補正)にした。燃料を下げると圧力を保ったまま出力が下がる。
- シナリオ `steam.bfp-trip-runback-fail.json` の説明・振り返り(日英露)を「ボイラマスタを手動にして燃料を下げる」に。試験: test_faults の手動の場合を燃料に、test_scenario に「負荷設定だけでは MFT」「燃料を下げると成功」。
- 汽力の盤の「負荷変化率 実効」は熱応力からの許容値なので「負荷変化率 許容」(ALLOWABLE RAMP)に。
- 確認: test_faults・test_scenario・test_bop_*・test_rbmk_startup すべて ok。

### 2026-12-09 / Antigravity / 発電所シミュレータ: マルチプレイ Firebase 状態同期不具合を修正
- 作業指示「power-sim マルチプレイの状態同期不具合の修正」に対応(`web/power-sim/js/multiplayer.js`):
  1. **送信境界サニタイズ**: `sanitizeForFirebase()` を追加し、`FirebaseTransport.writeSnap` 直前で再帰走査して `Infinity` → `999999`、`-Infinity` → `-999999`、`NaN` → `0`、`undefined` 除外を実施(全号機共通で Firebase RTDB の非有限数拒否を防止。`fmtPeriod(999999)` は従来どおり `----` 表示)。
  2. **失敗の可視化**: `publishSnap` で `writeSnap` の Promise 失敗を握りつぶさず `console.error("[MP] writeSnap failed:", err)` に出力し、`MP-03`(`#mpConnInfo`)に `同期エラー` を表示(復旧時に自動クリア)。
  3. **再接続時 seq 対策**: スナップショットに `epoch` を付与し、ホスト開始・再接続時に新 `epoch` を発行して `seq` を 0 から再開。ゲスト `receiveSnap` は `ep > lastEpoch` で `lastSeq` をリセットして受理。途中参加時も `startSession` で既存の最新スナップショットを即適用。
  4. **プレゼンス自己修復**: `onPlayers` で接続中(`MP.connected`)に自身の `offline` フラグが残っている場合、3 秒間隔で `offline: null` と `onDisconnect` を再設定。
- 確認: `node --check` OK、実エンジン `rated`/`cold_shutdown` スナップショットで `badBefore=19/17 → badAfter=0`・`fmtPeriod='----'` 確認、Playwright 2 タブでローカル接続の同期・チャット・解散・エラー 0 を確認(Firebase 実機 2 ブラウザ試験は公開後に確認)。

### 2026-12-09 / Antigravity / 発電所シミュレータ PC版: 第一弾 検証報告の優先1・2不具合をまとめて修正
- 添付 `発電所運転シミュレータ_第一弾_検証報告.md.txt` の優先 1・2 項目を修正(系統盤統合仕様・既存外観は維持、ファイル削除なし):
  - **窓・フォーカス・Esc・画面外はみ出し** (`js/setwin.js`, `css/setwin.css`, `js/manwin.js`, `js/scenwin.js`, `js/viewport.js`, `js/app.js`, `js/i18n.js`, `js/manuals.js`, 2〜6号機 HTML, `css/panel-std.css`, `css/panel-c.css`, `css/ind.css`):
    - `R1-06`: RBMK `#saveModal` に Tab/Shift+Tab 循環・背面入力遮断・Esc/×/読込閉鎖時の `#saveBtn` へのフォーカス復帰を追加。
    - `U1-04`/`R1-14`: 設定窓の再構築前後でフォーカス対象(`data-w7key`)を復元、最小化復帰時の前面化+フォーカス、Tab 循環、`aria-expanded` 同期、露語時の `document.documentElement.lang = "ru"`(関連 CSS `html:is([lang="en"],[lang="ru"])` 追従)。
    - `W-01`: `PPSWin` に前面レイヤー管理(`raiseLayer`/`removeLayer`)と単一 capture-phase Escape ハンドラを導入し、設定窓・マニュアル窓・記録データ窓のどれが開いていても最前面の 1 窓だけ閉じて起点へフォーカス復帰。
    - `U1-09`: `.w7sel`/select を縮小可能にし全文 `title` と折返し対応を追加。日英露・全 6 機で開始ボタンが窓内・画面内に収まることを確認。
    - `W-02`/`R1-15`: タイトル帯の最小化/最大化/閉じるを `<button>` + `aria-label` 化、ドラッグ・最大化解除・リサイズ(`861→860×620`)でタイトル帯と × が盤内に残るよう `clampWin()` を適用。マニュアル窓の起動時フォーカス・Esc 閉鎖・木構造キーボード操作を追加。
  - **音声・警報状態管理** (`js/sound.js`):
    - `R1-12`/`A-01`: 断続警報の再生中ハンドルと取得待ち世代 ID を管理し、消音・解除で即停止＋遅延取得の再生を阻止。
    - `A-02`: 音量「切」の間は `almNext` を進めず、復帰時に未確認・未消音の有効な断続警報を即再評価。
    - `A-03`: 取得失敗キャッシュを永続させず指数バックオフ付き再試行に変更。
    - `A-04`: 2〜6号機のブザー止判定を固定 ID (`buzOff`/`buzzerBtn`/`bBuzz`/`btnBuzzer`/`buzBtn`) で統一。
    - `A-05`/`A-06`/`R1-16`: ループの `gain <= 0` を差分しきい値より先に処理＋読込待ちへ最新 `rate` 反映、制御棒・DG 駆動に世代 ID を導入し始動→停止順を保証、同一音源の重複予約を抑止。
  - **保存一覧・記録計・警報試験・微動・銘板・アクセシビリティ・目盛/指針** (`js/app.js`, `js/viewport.js`, `bwr/index.html`, `steam/index.html`, `hydro/index.html`, `js/mastation.js`, `js/ctlsw.js`, `js/rbmk-pipe.js`, `css/simshell.css`, `css/panel-c.css`, `css/panel-std.css`, `css/mimic.css`, `css/menu.css`, `gtcc/index.html`):
    - `U1-05`: 保存一覧の参照先を `d.sim.s.t` / `d.sim.s.electricMW` に修正(0 と欠落を区別)。
    - `R1-08`/`D-01`/`D-02`: RBMK の記録計(主盤 42-11・記録保守 42-11・タービン 55-21)に `データ` 表を追加。共通 `attachRecData` に「直近20件 / 全件」切替・件数表示・スクロール位置保持・ダイアログ名(`aria-labelledby`)・表の `tabindex="0"` を追加。汽力・揚水のグラフと表を同一配列(`recLog`)に統一。
    - `R1-07`/`V-04`: RBMK「試験」で 12 窓全点灯＋固定帯 `LAMP TEST`(900ms 実経過・警報履歴を汚さない)、BWR ランプ試験をフレーム数から `performance.now()` 900ms 基準へ修正。
    - `U1-07`/`U1-06`: 全ボタン・タブ・閉じるボタンの `:active` 沈み込み(`translateY`/`padding-top`)を削除し色・陰影のみで押下表示。RBMK 上段タブ幅を固定し日露切替の横ずれ 0.0px。
    - `U1-02`/`U1-03`/`U1-01`/`U1-08`/`R1-21`/`V-02`/`V-03`: BWR `.cw` 名札幅と RBMK `rodworth`/`skala`/`#view-nis .dig` 単位列を修正、回転/ピストル開閉器・配管弁・調節計・設定選択欄に `aria-label`/`role="button"`/`tabindex="0"`/矢印キー移動を追加、調節計の補助数字目盛線追加と SVG 再生成時の指針即反映を実施。
- 確認: 全 JS 構文チェック OK、既存 Node 試験 6 本(`test_bop_*`/`test_faults`/`test_rbmk_startup`/`test_scenario`)全 PASS、`sound.js` 単体試験 6 項目全 PASS、Playwright 実画面(1363×936・861→860×620・全 6 機・日英露)エラー 0＋スクショ目視確認済み。

### 2026-12-09 / Claude / 2〜6号機にも「系統盤」(全体監視/配管操作/区画)と、弁の物理を入れた ※公開ブランチに入っている(2026-12-11 確認)
- ユーザーの指示「実際の発電所の資料があれば参照したうえで、リアルに RBMK と同様の雰囲気(操作方法)で実装して」。
- 共通: `js/plants/pipe-valves.js`(電動弁。動く時間・開度で流れ・インターロック `lock`・状態は `sim.pv`)、`js/plant-pipe.js`(系統図のタブを「系統盤」にし、区画を選ぶと配管の盤+右の計器)。号機ごとの盤は `js/{pwr,bwr,steam,gtcc,hydro}-pipe.js`(`window.PPPipeDef`)。
- 号機の計算: engine-pwr(MSIV・FIV・AFW・PORV・ARV・CVCS)、engine-bwr(MSIV で 3 系統閉スクラム・SRV 手動・RCIC と L2 自動起動・L3 スクラム・給水の上限 1.15)、engine-steam(主蒸気元弁・ERV・BFP 弁・給水元弁・循環水弁、給水不足でランバック)、engine-gtcc(燃料ガス元弁で失火トリップ・点火のインターロック、HRSG 主蒸気止め弁、循環水弁)、engine-hydro(入口弁・バイパス弁・吸出し管ゲート。手順のインターロック)。
- 主操作盤から、盤へ移した弁の調節計を外した(PWR・BWR・火力の給水調節弁は系統盤の給水の区画へ)。火力・揚水のページに `dial.js` を足した。
- 出典は各号機の `REFERENCES.md` の終わりに足した。試験(test_faults・test_scenario・test_bop_*・test_rbmk_startup)はすべて ok。

### 2026-12-09 / Claude / 1号機 RBMK: 「系統図」「配管操作」のタブを「系統盤」1 つにまとめた
- ユーザーの確定仕様による。上のタブを `data-view="sys"`(`#tabSys` 系統盤)1 つにした。その中の上に固定の帯 `#sysBar`(全体監視/配管操作のボタン、区画の `<select id="sysSec">`)を置いた。どの表示でも位置・大きさは変わらない。
- 状態は `js/app.js` の `sysMode`('mon'/'op')と `sysSec`(−1=未選択、0〜3)。区画を選んだ時だけ `view-pipe` を出す(`RbmkPipe.show(i)`)。それ以外は `view-diagram`。全体監視に戻すと区画の選択を消す。同じボタンの押し直しでは表示を変えない。URL の `view=diagram`/`pipe` は `sys` に読み替える。smp.html は `#tabSys` が無いので今のまま。
- 見た目は `css/mimic.css` の終わり。全体図は帯の分(上 44px)だけ下げた。配管操作の盤の中の区画ボタン(`.pp-pages`)は隠しただけで、仕組みは残している。訳は i18n.js・i18n-ru.js に足した。
- 試験: scratchpad の sys_test.js で、日英露 × 8 つの大きさ(1920×1080・1280×800・1366×768・1280×720・125%/150% 相当)を、マウスとキーボードの両方で確かめ、NG 0。
### 2026-12-09 / Claude / あそび箱の Service Worker が発電所シミュレータの古い CSS・JS を出していた件
- ユーザーの報告「7 セグの仕様が前のに戻っている(PC もスマホも)」。手元の最新ではベゼルが付く。`web/sw.js` はページ(HTML)はネットから取るが、ほかのファイルは**版(VERSION)が変わるまで端末に保存した物を先に使う**。版は長く変わっておらず、power-sim も同じ範囲なので、新しい rbmk.html と古い CSS・JS が混ざっていたと見られる(ユーザーの端末では確かめていない)。
- 直し: `web/sw.js` で `/power-sim/` を SPI と同じく別アプリとして素通しにし、版を変えた(古い保存は消える)。`tools/make_sw.py` にも同じ素通しと、power-sim・spi-app をファイルの一覧から外す行を足した。
- 今後: power-sim はあそび箱の保存に入らない。`sw.js` を手で直す時も版を変えること。

### 2026-12-09 / Claude / 発電所シミュレータ 1号機 RBMK-1000: 局所の Xe 振動と、主操作盤 11-05 の周期・SUR を検出器の値に
- 詳しくは `docs/RBMK_PHYSICAL_STARTUP_HANDOFF_20261208.md` の 8.4。
- 局所出力の 8 領域ごとに I-135・Xe-135 を持つ(`engine.js` の `_localStep`)。定格では径方向の振動がゆっくり育ち(周期約 1 日)、局所自動制御が抑える。軸方向は振れて減衰する。出力運転の初期状態は局所自動 入。局所出力タブ 12-11 に Xe 上部・下部(定格の釣り合い = 100)。
- 11-05 の周期・SUR・倍加時間は核計装(中間レンジ)の測った増え方から。中性子源と釣り合った冷態では ∞・0 dpm。反応度からの安定周期は `nuclear.stable` に残した。
- 試験 6 本すべて 0 NG。

### 2026-12-08 / Claude / 発電所シミュレータ 1号機 RBMK-1000: 物理起動 第3段階(ECP・1/M・保持点・自動は 4% から・局所中性子束 8 領域)と公開
- 詳しくは `docs/RBMK_PHYSICAL_STARTUP_HANDOFF_20261208.md` の 8 章。ユーザーの許可で `ccr-efc07031-6exjqs` へ取り込み、Pages に公開した。
- 冷態停止(IC-03)の初めの出力を、中性子源と釣り合う値(約 6 cps)にした。読み込んだ直後に出力が下がり続けることはもう無い。
- 核計装タブに「物理起動 11-71」(入/切・1/M の 基準/記録・保持点/ECP 偏差/自動 許可の灯)と「1/M 11-72」の図。新しいタブ「局所出力」(8 領域の図と窓・局所自動制御 12-11・記録計 12-21)。
- 制御棒の「自動」は中性子束 4% 以上でだけ入る(4% 未満で押しても何も起きない。ボタンは薄くしない)。
- マニュアル(`js/manuals.js`)は**さわらない**(ユーザーの指示。ユーザーが書き直す)。
- 試験: `tools/test_rbmk_startup.js` に受け入れ 4・保持点・自動・局所中性子束。6 本すべて 0 NG。

### 2026-12-08 / Claude / 発電所シミュレータ 1号機 RBMK-1000: 物理起動 第2段階(3 レンジ核計装・多チャンネル検出器・計数統計・引抜阻止) ※ブランチ `antigravity/rbmk-physical-startup-stage1-20261208`・Pages 未反映
- 詳しくは `docs/RBMK_PHYSICAL_STARTUP_HANDOFF_20261208.md` の 4.1・7 章。共通の部品は `js/nuke-inst.js` の `nis*`(どの号機でも使える形)。
- 新しいタブ「核計装」(起動 SR-A/B・中間 IR-A/B・出力 PR-A/B/C、各チャンネルの 故障/偏差/超過 の灯、計数時間 1/10/100 s の切替スイッチ、引抜阻止の条件の灯、記録計)。主操作盤 34-01 の駆動の右に「引抜 阻止」の灯、警報窓に 6 枚(6×3)。
- 引抜阻止の間も**ボタンは薄くしない**(CLAUDE.md の決まり。押しても棒が出ないだけ)。挿入・保持はいつでも効く。
- 11-05 の計数率・中性子束・LOG FLUX は核計装の値。周期・SUR・倍加時間は第1段階の安定周期のまま。
- 故障: `injectFault({type:'nis', channel:'PR-B', mode:'fail_low'|'fail_high'|'stuck'|'gain', value})`。故障 S5・訓練のランダム故障にも入れた。

### 2026-12-08 / Claude / 発電所シミュレータ 1号機 RBMK-1000: 物理起動 第1段階のブランチに公開ブランチを取り込んだ ※ブランチ `antigravity/rbmk-physical-startup-stage1-20261208`・Pages 未反映
- ユーザーが承認した案どおりに衝突を解いた。詳しくは `docs/RBMK_PHYSICAL_STARTUP_HANDOFF_20261208.md` の 0.1。
- 制御棒は第1段階の 3 群(C/A/B)・3 段速度を残し、公開ブランチの 2 群用 `rodGrpMove`・`rodSel` は外した(`selectRodGroup` の名前は残した)。選んだ群だけ動く・切り替えで止まる・動いている間だけ「引抜」「挿入」が光る、は守る(`engine.js` の `setRodGroup` が `holdRods`、`getState().rodTarget`)。
- 7 セグは全号機共通の 24px に戻した(第1段階の 20px をやめた)。はみ出した ECCS の欄は、タービン発電機の欄の主蒸気弁・遮断器の灯を銘板付きの組へ移して直した。
- 言語ごとに字を小さくする CSS(4 行)を消し、言葉を短くした。`i18n.js` に親の `data-en`/`data-ru` で場所ごとに短い言葉にする仕組みを足した。
- 露 `"FUEL TEMP": "Т ТОПЛ."`。記録・保守タブの記録計の高さを残りに合わせた。燃料交換機の状態の灯を 2 行に折り返す。
- 受け入れ 1 の試験 `web/power-sim/tools/test_rbmk_startup.js` を足した。冷態停止から主循環ポンプを起動してから引くと、t=796 s で 4%、最大 4.912%。ポンプ無しだと沸騰とボイドの正の反応度で AZ-5 になる(物理として正しい)。

### 2026-12-08 / Antigravity / 発電所シミュレータ 1号機 RBMK-1000: 物理起動 第1段階(中性子計 11-05・6群 inhour 安定周期・3段速度/中心群/微分棒価値) ※別ブランチ保存・Pages未反映
- ユーザーの引き継ぎ指示「RBMK-1000『中性子計を見ながらの物理起動』」の**第1段階**を実装(第1段階完了時点で報告・指示待ち。第2・第3段階は未着手)。
- **保存先**: ユーザー指示「ページには反映せずに引継ぎの成果物をまとめたファイルをコミット・プッシュ」により、Pages 対象外のブランチ `antigravity/rbmk-physical-startup-stage1-20261208`(基点 `3f810b1`)へコミット・プッシュ。`ccr-efc07031-6exjqs`/`main` には未反映(GitHub Pages 未更新)。引継ぎ資料は `docs/RBMK_PHYSICAL_STARTUP_HANDOFF_20261208.md`(変更一覧・API・受け入れ結果・第2/第3段階の設計方針・取り込み手順)。
- 共通核計装コア新設 `web/power-sim/js/nuke-inst.js`(`PPNukeInst` / Node・ブラウザ両対応、他号機へ展開可能):
  - 6群遅発中性子定数と現在反応度 $\rho$ から inhour 式 $\rho = \omega\Lambda + \sum \frac{\omega\beta_i}{\omega+\lambda_i}$ の主根 $\omega_0$ を解く `solveInhour()` と、起動チャンネル計数率(cps)・中性子束(%)・対数出力(LOG FLUX, `-7..+1 dec`)・安定周期 $T$(s)・倍加時間 $T_2$(s)・起動率 SUR(dpm)を一括算出する `computeMetrics()`、固定幅7セグ向けフォーマッタ(`fmtCps`/`fmtFluxPct`/`fmtLogFlux`/`fmtPeriod`/`fmtSur`/`fmtPcm`/`fmtWorth`)を実装。冷態停止初期(`powerFrac=1e-6`, `-3200 pcm`)でも有限値(`100 cps`, `T=-81.2 s`, `T2=-56.3 s`, `SUR=-0.32 dpm`)を返す。
- 物理エンジン `web/power-sim/js/engine.js`:
  - 制御棒を 3 群(`C`: 20% 起動用中心群 / `A`: 40% / `B`: 40%)の独立位置で管理し、3段駆動速度 `ROD_SPEEDS` (`slow`/`med`/`fast`)、`setRodGroup()`/`setRodSpeed()`/`stepRods()`/`holdRods()`、棒価値曲線+黒鉛先端曲線から現在位置の微分価値(pcm/cm)と次ステップの予測 $\Delta\rho$(pcm)を算出する `rodWorthInfo()` を追加。`getState()` に `nuclear`/`rodGroups`/`rodGroup`/`rodSpeed`/`rodWorth` を出力(旧セーブデータとも後方互換)。
- 主操作盤・UI・記録計(`rbmk.html`, `css/panel-c.css`, `js/app.js`, `js/rbmk-ui.js`, `js/ctl-plants.js`, `js/seg.js`, `js/needle.js`, `js/i18n.js`, `js/i18n-ru.js`, `js/manuals.js`):
  - 主操作盤左列の制御棒操作(34-01)の隣に**中性子計(11-05)**を新設(`LOG FLUX` 対数アナログ帯計器 `-7..+1`＋赤リミット帯＋デジタル値、計数率・中性子束・周期 T・起動率 SUR・反応度・倍加時間、反応度内訳 6 項目＝制御棒/Xe/ボイド/燃料温度/冷却材温度/黒鉛先端)。旧履歴差分 `periodEst()` は削除し、炉心図下段の周期表示を中性子計へ統合。
  - 制御棒(34-01)に `駆動速度`(遅/中/速)と `棒群`(全棒/中心/A群/B群)の 2 連切替スイッチ、および `微分価値`(pcm/cm)・`予測 Δρ`(pcm)表示を追加。棒位置セルシンを 4 連(`中心 34-60`/`A群 34-61`/`B群 34-63`/`全棒 34-65`)化。
  - 記録計(42-11・主操作盤および記録・保守タブ)に `LOG FLUX`・`周期`・`棒位置` チャンネルを追加(冷態停止時は起動 3 ペン既定、定格時は熱出力/圧力既定、`drawTrend` で臨界通過時の非有限値 `∞` を綺麗に線切り)。`seg.js` で `"----"` を 7 セグ横棒描画、`needle.js` に `.logstrip .mk` を追加。操作説明は `manuals.js`(日英)に追記。
- 受け入れ確認結果:
  - 項目1(手動のみで冷態停止→中性子束 4% 到達、オーバーシュート 5% 未満): 到達 `t=795 s`、最大 `4.804%`(定常 `3.928%`、最終反応度 `-6.2 pcm`、警報 0)で合格。
  - 項目3(出力 `1e-6` 表示): `cps=100`, `flux=0.0001%`, `LOG FLUX=-6.00`, `T=-81.2 s`, `T2=-56.3 s`, `SUR=-0.32 dpm`, `rho=-3200 pcm` で有効値を確認(`∞` にならない)。微分価値・予測 $\Delta\rho$ 全 12 組合せの実測誤差 `0.00〜0.39 pcm`。
  - 項目6(回帰確認): `tools/test_scenario.js`・`test_faults.js`・`test_bop_rated.js`・`test_bop_ops.js`・`test_bop_coldstart.js` 全 5 本 PASS、2〜6号機(PWR/BWR/汽力/GTCC/水力)エラー 0・はみ出し 0。
  - 項目7(1280×800 全 7 タブ＋定格＋日英露＋1280×1024/1920×1080 目視確認): コンソールエラー 0、はみ出し 0、桁跳ね 0(ZERO JITTER)、UI 見切れ 0(全枚目視済み)。

### 2026-12-08 / Claude / 発電所シミュレータ: BWR に制御棒引抜阻止(APRM 高)
- ユーザー「お勧めで」(1 ノッチ引いても定格からスクラムする件の案 1)。
- `js/plants/engine-bwr.js`: 実機の BWR の制御棒引抜阻止を足した。中性子束 `n` が `rodBlockFrac`(1.08)を越えている間は、引抜の向きの駆動を止め(`rodTarget = rodX`)、新しい引抜の指令も受けない。挿入・スクラムは止めない。警報 `ROD_BLOCK`「制御棒引抜阻止 (APRM 高)」、`getState().rodBlock`。物理の計算は変えていない。
- `bwr/index.html`: 警報窓「APRM 高」は 出力高(110%)か引抜阻止で点く。
- 結果: 定格で 1 ノッチ → 最大 101.9%、3 ノッチ → 105%、10 ノッチ → 109%(スクラムの 118% に届かない)。`tools/test_scenario.js` に試験を足した(引抜阻止・挿入はできる・手動スクラム A/B)。

### 2026-12-08 / Claude / 発電所シミュレータ: TG 停止を透明カバー付きの角形押ボタンに・BWR の手動スクラムを A 系・B 系の 2 つに
- ユーザー「案A で(カバー付きがタービン停止でリアルでないなら C)」「手動スクラムが二個押さないといけないなら他の原子炉もそうして」。
- 実機のタービンの手動トリップは保護カバー付きの押ボタンが一般的なので案A にした。`js/ctlsw.js` の `mush` をやめて `guard`(上の銘板・赤い角形 40×40 の押ボタン・透明な跳ね上げカバー。開け閉めの動きは `js/azcover.js` の PPCover、見た目は `css/ctlsw.css` の `.azguard.clear`)。カバーは真上(90°)まで立つので、正面からは縁だけが見え、上の銘板にかぶらない。押すと面だけが沈む。1号機 TG 停止・5号機(火力)MFT・GTCC の TRIP(銘板「手動トリップ」)。火力の下の欄は高さが足りないので銘板を付けず、面に「MFT」。steam・gtcc に azcover.css/js を足した。
- BWR: 手動スクラムを「スクラム A」「スクラム B」の 2 つに(同じ赤いカバーの中)。片方だけは片系トリップ(押した系が光り、棒は入らない。復帰で戻る)、両方でスクラム。エンジンに `manualScram('A'|'B')`・`rpsHalf`・`getState` の `rpsHalfA/B`。マルチ(`mp-plant.js`)・シナリオの操作名(`scenwin.js`)・`lang-lock.js` も直した。
- PWR(実機も 2 つのトリップスイッチのどちらか 1 つで落ちる)・RBMK(AZ-5 は 1 つ)は 1 つ押しのまま。
- 確かめた: 1号機・火力・GTCC・BWR を 1280×800/1280×1024/1920×1080 × 日英露ではみ出し 0。test_scenario・test_faults・test_bop すべて ok。

### 2026-12-08 / Claude / 発電所シミュレータ: BWR の制御棒 1 回押し = 1 ノッチ・TG 停止ボタンの案
- ユーザー「1 回押しで動く量を 1 ノッチに減らす」「(キノコ形の)ボタンのデザインはダメ。何個か提案して」。
- `bwr/index.html`: 単押しは `sim.moveRods(dir / 48)`(48 ノッチの 1 つ。前は 5%)。押し続けると離すまで動くのは同じ。
- 分かったこと(まだ直していない・ユーザーに相談中): 定格で 1 ノッチでも全棒を引くと約 1 秒でスクラムする(出力 >118%)。エンジンは全 185 本を 1 本の平均位置 `rodX` で動かすので、x=0.55 で 1 ノッチ ≈ 430 pcm、引く速さ 0.005/s で ≈ 100 pcm/s と、実機(棒を 1 本ずつ引く。1 ノッチ数 pcm)よりずっと大きい。即発跳躍で 1 秒で 118% を越える。
- TG 停止ボタンの案 4 つを画像で送った(A 透明カバー付き角形押ボタン・B 押し回しの操作スイッチ・C 保護筒に沈めたキノコ形・D A 系/B 系の 2 つの押ボタン)。見本は scratchpad の `mprop/designs.js`(リポジトリには入れていない)。選ばれるまで実装しない。

### 2026-12-08 / Claude / 発電所シミュレータ: TG 停止のキノコ形ボタン・制御棒の群の切替・制御棒の単押しの音と光り方
- ユーザー「TG 停止のボタンが安っぽい(おもちゃ・土台ごと動く)」「制御棒の選択の切替スイッチを動かせない」「単押しの音が不自然・光る光らないが号機で違う」。
- キノコ形(`js/ctlsw.js` の `mush`・`css/ctlsw.css`): 押すと盤のボタン全部に効く `:active` の translateY(1.5px) で黄色い銘板ごと沈んでいた → `.pps-mush`・`.pps-hit` は除いた。絵は つや消しの赤い頭(縁の面取り)・黒い保護リング・黄色い銘板、名前は頭でなく銘板の下の帯(黒い字)。押すと頭だけが縮んで沈む。1号機 TG 停止・4号機 MFT・6号機 TRIP。
- 制御棒の群: 2号機の「D群/全群」、3号機の「A群/B群」は元のボタンが作られていないまま使えない状態で、つまみが回らなかった。1号機は回るが、どの群でも全部の棒が動き、A群・B群の計器も同じ値だった。
  - 1号機(`js/engine.js`)・3号機(`engine-bwr.js`): A群・B群の位置 `rodGrp` を別々に持ち、炉に効く rodX は平均(`rodGrpMove`)。`selectRodGroup(0/1/2)` で選んだ群だけが動く(群 1 つの時、平均は半分の速さ・1 回押しは選んだ群が 5%)。スクラム・AZ は両方。計器も群ごと。
  - 2号機(`engine-pwr.js`): 切替を「S群(停止群)/D群」に。停止群 `sbX`(価値 3000 pcm。低温停止で全挿入、ほかは全引抜)を足し、`selectRodGroup('S'/'D')`・`stopRods()`。トリップで両方入る。停止群の計器が動くようにした。
  - 切替スイッチは押すほかに、つまみを左右にドラッグしても回る(1 段 16px)。回る時は 0.14 秒かけて回る(1 コマで飛ばない)。
- 「引抜」「挿入」は、その向きに棒が動いている間だけ光る(3号機だけだった → 1号機・2号機も)。
- 駆動音: 回り始めの音(1.6 秒)の途中で止まると、止まる音(ガチャッ)が大きく鳴っていた → 回った時間に応じて止まる音を小さく・低く、動く音も少し残して消す(`js/sound.js` の driveEnd)。
- 前から: 3号機の定格で「引抜」を 1 回押すと全部の棒が 5% 抜け、すぐスクラムになる(直していない。ユーザーに相談する)。

### 2026-12-08 / Claude / 発電所シミュレータ: 7 セグの窓・黄色い番号の札・丸い計器の大きさを全号機でそろえた
- ユーザー「お勧めで進めて」(号機ごとに違っていた大きさを、こちらの案の通りにそろえる)。
- 7 セグの窓は 2 段: ふつう 高さ 24px・字 14px、大(上の帯・`#clock`・`.big`・燃料タブの大きい窓)28px・字 16px。`---`・∞ の時も同じ高さ。単位の字は 1号機と同じ細い等幅 10px(`css/bezel.css` の終わり)。1号機の主操作盤の ECCS の欄が 6〜8px はみ出したので、タービンの欄の行の間を詰めた(`panel-c.css`)。
- 1号機 炉心図の下の ORM の窓: 英語の「RODS」・露語の「СТЕРЖНИ」で数字が単位の面に食い込んでいた → 窓の間を 6px→4px、露語は「RODS」だけの字を「СТ.」(стержней の略)に(`i18n-ru.js` の EX)。
- 黄色い番号の札は 2 段(新しい `css/sizes.css`。各号機のページは bezel.css の後に読む): 見出しの札(`.tagplate`・`.tagno`・`.secthead>.tag.y`)17px・字 11px、計器の下の札(`.dialtag`・`.tno`)11px・字 9px。1号機のセルシンの札・3号機の制御棒の計器の下の札(灰色だった)は `.dialtag` にした。札だけの行は札の高さ+上下 3px。
- 丸い計器(`PPDial`)は全号機 117px(1号機の大きさ。狭い欄では欄の幅まで縮む)。3号機の制御棒の欄は札の行を詰めて収め、6号機の GT 計器の欄は高さを 196→214px にした(下の窓が切れていた)。
- ついでに直した前からの不具合: 5号機(揚水)記録計の「データ」ボタンが 1280×1024 で縮んで字が切れていた → 縮めない・見出しの間を 4px に(`panel-std.css`)。6号機 HRSG の見出しの行が露語で 5px はみ出し → 「HP LEVEL」を「УР. ЦВД」に。
- 確かめ: 全号機 × 1280×800・1280×1024・1920×1080 × 日英露で、はみ出し・字の切れ(t_fit に 7 セグの窓・札も足して・t_clip)、数字とガラスの間 2.5px 以上(t_glass)が 0。

### 2026-12-08 / Claude / 発電所シミュレータ: ボタン・窓のずれを調べ直して直した(全号機)
- ユーザー「残りの2つの作業を調べ直して」。B案の後の盤で、全号機・1号機の全タブ・日英露を `t_align.js`(同じ欄で上下に並ぶ部品の左端、横に並ぶ部品の上端が 1〜8px 違う所)で調べた。
- 直した: 4号機 タービンの押ボタンの行と MFT の行が、名前の無い空の欄(`.lb2:empty`、B案の前の名前の列)で 100px 右へずれていた → 空の欄を出さない。3号機 タービンの BPV の開度の窓の左端が遮断器より 4px 左 → BPV の行の間を 8px に。2号機 炉心の欄の窓(ロシア語で Xe-135 だけ 1px 上)→ `.lbl` の行の高さを 12px に決めた(字体で名札の高さが変わっていた)。
- 直さなかった(ずれではない): 3号機 給水の見出しの窓と FWP-C の停止の 1px(関係の無い部品がたまたま近い)、6号機 上の帯の窓と画面の切り替えのボタンの上端 3px(高さが違うだけで、中心はそろっている)。
### 2026-12-08 / Antigravity / 発電所シミュレータ: 2〜6号機の系統図を 1号機 RBMK-1000 のミミック盤スタイルに統一
- ユーザーの指示「他の5号機の系統図、RBMK1000のスタイルに合わせて。公開前にできたものの画像を見せて」(本物の配管ではなくコントロールルームの表示盤・ミミック盤のスタイル)および追加指摘(BWR の `JP` 表記・形状、線の被り・はみ出し・詰まり、6号機ランナ形状、5号機 HRSG 内部表現、4・5号機の煙突まわりの制御盤記号化・計装/ダンパ充実)。
- 共通部品の拡張(1号機と後方互換): `js/mimic.js` に産業用配管色(`hot`/`boron`/`reheat`/`fuel`/`air`/`flue`/`water`)、`tag`/`note` の中央揃え(`ca`)、`strip` の低側赤帯(`redLo`)、単色パイロットランプ(`pilot`)、可逆流路の方向表示灯(`dirLamp`)、主変圧器記号(`xfmr`)、単色制御盤用の煙突図記号(`stack`: 外筒・開放頂部フランジ・破線内筒・基準底線・煙道フランジ記号・大気放出矢印。装飾イラスト不使用)、および `bind`/`set` の `p` 項目を追加。また `top=true` 配管を専用レイヤ `L.overPipe` に分離し `L.base → L.overPipe → L.gaps → L.over(機器枠)` 順で描くよう改善して、配管端の `linecap="square"` が復水器・貯水池・熱交換器の黒枠に食い込む被りを全号機で解消。`css/mimic.css` で 2〜6号機の既存 `.strip`/`.unit` 定義と衝突しないよう `.mm` 内を独立スタイル化(`.mm-wrap`/`.mm-pt`/`.dl` も追加)。
- 5号機分の系統図モジュールを新設(いずれも 1264×686・3面パネル継ぎ目+すりわりねじ・媒体別ソリッド配管+印刷流れ矢印+ホップ交差・埋込赤緑弁ランプ・丸形ポンプ+赤緑運転灯・金属枠7セグ・横長指示計・ResizeObserver フィット・日英露対応):
  - `js/pwr-sysdiag.js`(2号機 PWR 412型: `breakerClosed`/`tgSpeedFrac` に連動、ロシア語 `КОНД. НАСОСЫ` の矢印余白も確保)
  - `js/bwr-sysdiag.js`(3号機 BWR-5: ノズル＋ベンチュリスロート＋下向き拡大ディフューザ形状のジェットポンプ＋左右指示矢印付き名札、`breakerClosed`/`tgRoll`/`tgSpeedFrac` に連動)
  - `js/steam-sysdiag.js`(4号機 汽力 N600: MSV〜スプレイ〜加減弁まわりの余白確保、ECO→IDF 対称ヘッダ、IDF 出口ダンパ・煙突入口ダンパ・煙道計測タップ線・O2 実警報帯指示計・単色煙突記号 `STK-1`＋大気放出矢印)
  - `js/gtcc-sysdiag.js`(5号機 GTCC M701JAC: HRSG 内部の排ガス流路帯・3圧仕切・直交Uベンド伝熱管群＋上下管寄せヘッダ、単色煙突記号 `STK-101`＋頂部煙突ダンパ＋大気放出矢印＋煙突温度タップ線・帯指示計)
  - `js/hydro-sysdiag.js`(6号機 揚水 奥多々良木型: 6回回転対称の曲線羽根フランシスポンプ水車記号、鉄管・放水路マニホールド端の面合わせ)
- 5ページ(`pwr`/`bwr`/`steam`/`gtcc`/`hydro` の `index.html`)の旧ダークSVG系統図を置き換え、系統図タブでフルサイズのミミック盤を表示(6号機は系統図タブ表示時に `#desk` を隠して他号機と揃え、主操作盤へ戻すと復帰)。各ページのインライン SEG7 の `SEL` に `.dig` を追加し `padCells` を `closest("[data-cells]")` に修正。`js/i18n-ru.js` に不足していたロシア語盤表記と `No.<数字> → №<数字>` を追加。
- 確かめたこと: リベース後の最新コードに対し、Playwright で全 6号機 × 日英露(1280×800)、2〜6号機 × 4画面サイズ(1280×800・1280×1024・1600×1000・1920×1080)、運転状態別(定格・冷態停止・揚水・待機)、タブ往復、`?view=diagram` 直接起動、および配管-枠線/ホップ交差/文字被りの自動監査を最終検査し、2〜6号機すべてでエラー 0・はみ出し 0・重なり 0・配管の枠線食い込み 0・ホップ不整合 0・7セグ枠余白異常 0・未訳日本語 0・SVG filter 0 を確認(全号機を目視確認済み)。`tools/test_scenario.js`・`test_faults.js`・`test_bop_rated.js`・`test_bop_ops.js` すべて ok。ユーザー確認のうえコミット・プッシュして公開。

### 2026-12-08 / Claude / 発電所シミュレータ 2・3号機: 発電機の遮断器を入れて(並列して)から発電するように
- ユーザー「2・3号機の『入』も手で回せるようにして」。前は遮断器の部品が無く、ランプは「タービンが回っていれば入」、TG 起動で発電まで自動だった。
- `engine-pwr.js`・`engine-bwr.js` に `breakerClosed`(遮断器)・`tgSpeedFrac`(回転数の定格比)・`tgRoll`(速度制御で回している)を足した。
  - TG 起動(`resetTurbine`)= 速度制御で定格まで昇速(約 3 分。蒸気圧が定格の 40% 未満では昇速しない)。解列中は無負荷で回す蒸気(定格の 3〜5%)だけ通し、発電は 0。BWR は残りの蒸気をバイパスへ(圧力制御の積分は止める)。PWR はリセットで負荷の基準(ガバナ弁)を 0 に。
  - `closeBreaker()` = 並列。定格回転 ±0.5% でないと入らない(IL_FAIL)。PWR は並列後にガバナ弁を開けて負荷を取る(ガバナ弁の調節計は解列中は効かない)。BWR は圧力制御がバイパスの蒸気をタービンへ移す。
  - `openBreaker()` = 解列。定格の 5% を超える負荷で開くと負荷遮断で発電機の保護がタービンをトリップ(PWR は 10% 超で原子炉トリップも)。負荷を下げて開けば定格回転のまま回り続ける。
  - トリップ・停止の後は惰性で回り下がる(定格から約 17 分)。負荷運転の初期条件は並列中、零出力・停止の初期条件は止まった状態(TG 起動が押せる)。
- 画面: 回転数は実際の値(PWR 1,800 rpm・BWR 1,500 rpm。BWR は TG-1 の押ボタンの下に回転数の窓を足した。右に置くと遮断器と 1 行に並ばず 1280×1024 ではみ出したため)。TG-1 は昇速中に「起動」、惰性で回り下がる途中は「停止」が点滅。マニュアルの起動手順も直した。振り返りの操作名に遮断器 入/切・タービン リセットを足した。
- 確かめ: 定格から開閉器「切」→ トリップ → リセット → 昇速 → 「入」で並列(画面で)。早すぎる「入」は入らない。2・3号機 × 3 つの大きさ × 日英露ではみ出し 0。`test_scenario.js`・`test_faults.js` すべて ok。

### 2026-12-08 / Claude / 発電所シミュレータ: ピストル形の開閉器(遮断器)をクリックでもドラッグでも動くように・動きを付けた
- ユーザー「ピストル型のスイッチがうまく反応しなかった。ボタンクリックでも、ドラッグでも反応するように。アニメーションもつけて」。
- 原因: ①つまみは押した瞬間に 45° へ飛び、0.32 秒後に元へ飛ぶだけ(動きが無く、ドラッグも効かない)。②2号機 PWR・3号機 BWR は元の「切/入」ボタンがいつも disabled、5号機 GTCC の「切」は未実装(unimpl)で、押しても遮断器が動かなかった。
- `js/ctlsw.js` の `pistol()`: 左右を押すとその側へ約 0.12 秒で回り、端で接点が入る(その時にランプもすぐ替える)。押している間は端に留まり、放すとばねで戻る(少し行き過ぎて止まる)。つまみ(まん中)をつかんでドラッグすると指に付いて回り(25px で端)、端まで回した時だけ接点が入る。途中で放すと何も起きずに戻る。角度は requestAnimationFrame。キーボードの Enter/Space も可。`css/ctlsw.css` に touch-action:none(指で回す)。
- 2・3号機: 「切」= 発電機の遮断器を開く → 発電機の保護でタービントリップ(`tripTurbine`)。タービンが回っている間だけ効く。「入」は前のとおりタービン起動の自動同期で入る(手では入らない)。
- 5号機: `engine-gtcc.js` に `openBreaker()`(解列。負荷を持ったままなら GT は無負荷定格回転 FSNL へ、同じ軸の ST はトリップ)。FSNL で「入」を回すと再並列できる。
- 確かめ: 1・2・3・5号機でクリック・ドラッグとも反応、はみ出し 0、`tools/test_scenario.js` すべて ok。

### 2026-12-08 / Claude / 発電所シミュレータ 全号機: 取り消した B案(押ボタンが光る・銘板・電流計)を入れ直す
- ユーザーが比較画像を見て「取り消した B案で進めて」。fe803ce・f3f6a23(B案の取り消し)を取り消して B案に戻した。回る機器の「運転」の窓は出さず(`js/pump-am.js` が隠して押ボタンの光・点滅と電流計に写す)、名前は上の銘板。
- 角形の灯(モード・状態・弁・遮断器・起動の段階・揚水の運転モード・燃料交換機・脱塩器)は 40×40 のまま残した。`.pps-cells .ind.sq` も角形にした(脱塩器の「使用」)。
- ぶつかった所: 1号機の ECCS の見出し(注入弁の開度を見出しの横)は今の形。2号機の「操作キー」の欄は無いまま(ブザー止・盤照明は警報の欄)。5号機の「可能出力」(温度制限の灯と窓)を吸気・燃料・潤滑油の区画の右下へ入れた。4号機は起動操作の灯の段の間 4px・右の列の欄の間 4px にして収めた。
- 確かめ: 6 号機 × 3 つの大きさ × 日英露ではみ出し 0、字の余白 4.5px 以上、`tools/test_scenario.js` すべて ok。CLAUDE.md に「表示灯は 40×40 の角形」を足した。

### 2026-12-08 / Claude / 発電所シミュレータ: 残りの横長の灯(ポンプの「運転」・弁・遮断器・燃料交換機・脱塩器)も 40×40 の角形に(全号機)
- 回る機器の「運転」の窓 `.stat` は `css/ctlsw.css` の終わりで 40×40 に(1号機の全タブ・2〜6号機)。1号機の主蒸気弁 開/閉・遮断器 投入/開放、3号機の SRV 開/全閉、5号機の遮断器 入/切、1号機の燃料交換機「機内」(空/新燃料/使用 済み)・脱塩器「使用」は `ind sq` にした。横長の灯は全号機・全タブで 0(`span/div[data-lens]` を幅>高さ+6 で探して確かめた)。
- 収めるための並べ替え: 1号機 主操作盤の欄の上下の余白 6→4px・ECCS の注入弁の開度を見出しの横へ。2号機 下の安全系の欄を 3 列の区画にし、操作キーの欄をやめてブザー止・盤照明を警報の欄へ。3号機 名札が 40px より長い区画は名札の列を広げ(灯にもぐらせない)、給水の見出しの下を 2px 詰めた。5号機 遮断器の灯の入れ物を固定幅から外した。
- 字の余白: 英語 投入/開放 を CLOSE/OPEN、ロシア語 USE→РАБ.・SPENT→ОТРАБ。
- 確かめたこと: 6 号機 × 1280×800・1280×1024・1920×1080 × 日英露で t_fit 0 件、字の余白 4.5px 以上、`tools/test_scenario.js` すべて ok。

### 2026-12-08 / Claude / 発電所シミュレータ: 横長の表示灯を 40×40 の角形に(1〜3・5・6号機)
- 共通: `css/ind.css` に `.indp .ind.sq`(40×40・9px・空白の所でだけ折り返す)。名前は空白入りの日本語(「冷態 停止」など)にして辞書も足した。
- 1〜3号機: 右上の状態の灯(冷態停止・高温待機・出力運転・炉心損傷)。3号機は見出しの行の上下の余白を 2px にして高さを保った。
- 5号機: 起動シーケンス 9 個と条件 4 個(潤滑油圧など)を 5 列の格子に。「制限作動」は「温度 制限」の灯にして可能出力の行へ、TRIP の灯はトリップの欄の中へ。
- 6号機: 各ポンプ水車の運転モード(発電・揚水・待機・孤立)を、見出しから押ボタンの上の段へ。
- 英露は灯に入る長さに(PWR OP・РАБ.・ГОР. РЕЗ. など)。確かめ: 3 つの大きさ × 日英露ではみ出し 0、字は灯の内側、`tools/test_scenario.js` すべて ok。

### 2026-12-08 / Claude / 発電所シミュレータ: 4号機の起動の段階の灯を角形に・押ボタンの字の見切れを全号機で直す
- 4号機「起動」の段階の表示灯 9 個を、横長の窓から 40×40 の角形に(`steam/index.html` の `.stwin`)。下の押ボタン 3 つを同じ列(5 列・40px・間 6px)にそろえた。英露の名前を灯に入る長さに。
- 角形の押ボタンの字を 11px→9px、左右の内側の余白を 5px に(`css/ctlsw.css`)。表面は縁から 3px 内側なので、11px では 3 文字のカタカナや START が表面の端にかかって見切れていた。空白のある名前は空白で折り返る。調節計の下のキー(CLOSE・LOWER など)も 9px(`css/mastation.css`)。
- 2号機の 1920×1080 で右の列が下の欄に 3px かぶっていたので、`.opsec` の間を 2px に。
- 確かめ: 全号機・日英露で字が表面から出ていない(表面の端から 1.7px 以上内側)。3 つの大きさではみ出し 0。

### 2026-12-08 / Claude / 発電所シミュレータ: B案(押ボタンが光る・銘板・電流計)を取り消した
- ユーザーの意図は「横長の表示灯(4号機の起動操作の段階など)がおかしくないか」だった。読み違えて B案を全号機に入れたので、ユーザーの指示で元に戻した(git revert。中身は b2d3cf6 と同じ)。

### 2026-12-08 / Claude / 発電所シミュレータ 全号機: 盤の横長のボタンを産業用の部品に(案B)
- ユーザーの指示「産業用の盤のボタンって横長いのあまりない」で案A・案B を出し、ユーザーが「案Bで」。
- `css/ctlsw.css`・`js/ctlsw.js`(新): 押ボタンは正方形 40×40(表示面に 2 行まで)。位置を選ぶ物は回す切替スイッチ(`PPCtl.sel`)、非常停止はキノコ形(`PPCtl.mush`)、遮断器はピストル形の開閉器(左=開放・右=投入・ばねで戻る・上に緑/赤のランプ。`PPCtl.pistol`)。どれも元のボタンを隠して click するだけで、号機の処理は変えない。使えない(disabled)位置へは回らない。
- `js/ctl-plants.js`(新): 号機ごとの置き場所。1号機(棒群・負荷・止める所・速さ・起動弁/主弁・水位制御・ドレン、TG 停止、主遮断器)、2号機(D群/全群・CVCS、遮断器)、3号機(棒群、遮断器)、4号機(MFT)、5号機(気温・指令変更、TRIP、遮断器)、6号機(GV 速度)。原子炉トリップ・スクラム・AZ-5 は覆いの箱のまま。
- 元の名前に空白がある押ボタン(「パージ 開始」など)は空白の所でだけ折り返す(`data-kw`)。
- 各号機の並びを詰め直した(ポンプは [名前 運転]/[起動 停止] の区画を横に並べる `.pps-cells`、警報の確認・試験は警報窓の右、5号機の指令変更は調節計の横、3号機は右の列を少し広げた)。入らない英露の字は短くした(MUTE・OUT/IN・SYNC・LIGHT・СБР. など。「ブザー止」の英語は全号機 MUTE)。
- `js/panel-std.js`: ロシア語の時に「運転」の窓が出ず、ボタンの色も付かなかった(元からの不具合。ロシア語の字を日本語に戻せていなかった)のを、置き換える前の字(`_orig`)で決めるように直した。
- 6 号機 × 3 つの大きさ × 日英露ではみ出し・エラー 0、`tools/test_scenario.js` すべて ok。マニュアルの「BUZZER STOP」等の表記は今のボタンと違う(マニュアルは触っていない)。
### 2026-12-08 / Claude / 発電所シミュレータ 1号機: タービン図を系統図と同じ配管の盤で描き直す
- ユーザーの指示「まだタービン図が気にくわない、系統図みたいな色合いにして、実際の発電所のようにリアルにして」。
- `js/rbmk-turbmimic.js`(新): 振動・伸び差の欄のタービンの絵を `PPMimic`(js/mimic.js)で描く。K-500-65/3000 の並び(高圧 1・低圧 4 の複流車室、主止め弁→加減弁→高圧、高圧の排気→湿分分離加熱器→中間阻止弁→低圧、低圧の排気→復水器、循環水、軸受 1〜7、発電機)。弁のランプは本物の状態(主止め弁・中間阻止弁=トリップでない時に開、加減弁=s.turbineValve)。`app.js` の render() から turb のタブを開いている時だけ update。盤の幅に合わせて縮める(ResizeObserver)。黄色の札は下の指示計の番号。値の窓は置かない(下の指示計と重ねない)。
- `rbmk.html` の古いほうろうの絵(静的 svg)を消した。`i18n-ru.js` に IV→ЗАСЛ. ЦНД、TO COND PUMPS→К КОНД. НАСОСАМ。
- タービン・復水器のタブの横長の指示計の名札を 132px に固定(ロシア語の ПОДШИПНИК が欠けていた・言語で棒の位置がずれていた)。
### 2026-12-08 / Claude / 発電所シミュレータ 1号機: タービン・復水器タブを案C で作り直す・記録計に目盛
- ユーザーが案C を選び「タービン図に妙に現代味がある」「記録計は具体的な値が読めないと意味がない」と言った。
- 振動・伸び差の欄: 古い盤のほうろうの模式板(K-500-65/3000 の並び: 高圧 1・低圧 4・湿分分離加熱器・発電機・軸受 1〜7・主蒸気止め弁・復水器)。測っている所に下の指示計と同じ番号の札(52-22〜52-25)。値は今までの 4 つの指示計のまま(軸受ごとの値など計算に無い物は作らない)。
- 発電機の欄: 周波数・電圧・電力の丸い計器(`js/dial.js`)。同じ値の数字の窓(発電機 Hz・電圧・出力)は消し、系統 Hz と遮断器は残した。
- 右の列: 復水器・主蒸気ダンプを詰め、下に記録計 55-21(回転数・復水器 真空・振動・発電機 出力)。履歴に振動と電気出力を足した(`RbmkUI.histPoint`)。
- 記録計(全タブ。`js/app.js` の `drawTrend`): 記録紙を 10 目にし、左にペンの色で目盛の数字と単位を付けた。紙は一定の速さ(右の端が今、20 分、1 分おきの線と 5 分おきの数字)で送り、右の端にペンの今の位置の三角。系列は工学の単位の範囲(lo/hi/unit)で書く。
- 英露の名前(HP/ЦВД・LP1/ЦНД-1・СПП など)を足した。1号機 × 4 つの大きさ × 日英露ではみ出し・エラー 0。

### 2026-12-08 / Claude / 発電所シミュレータ: 制御棒の欄の並び・調節計のメータを作り込む
- ユーザーの指示「スペース空いてるから下にずらして熱出力補正が横に飛び出してるのを修正」: 1号機 主操作盤の制御棒の欄を、名前 | ボタン の格子(制御/駆動/棒群/熱出力補正。タービンの昇速制御と同じ形)にした。ボタンの左の端がそろい、欄は下へ 1 行伸びて ECCS の欄の空きを使う。英露の名前「DRIVE/ПРИВОД」「GROUP/ГРУППА」を足した。
- ユーザーの指示「調節弁所のメータをもっとディテールを深く作り込んで」: `js/mastation.js` の `meterSvg` を作り直した(全号機の調節計・設定器)。鋼の枠(上が明るい・四隅のすりわりのねじ)、黒い奥まり、円筒の目盛板(左右の端が暗い)、主・中・小の 3 段の目盛(高さで 2/5/10 おきに変える)、背が高い時は 1/4・3/4 の数字、視差をなくす鏡の帯、先のとがった赤い指針(影・根元の金具)、溝を動く設定指針、ガラスの映り込み、精度の階級「1.5」。影はグラデーションだけ(filter は使わない)。グラデーションの id は計器ごとに別(隠れたタブの id を参照すると描けないため)。
- 全号機 × 4 つの大きさ × 日英露ではみ出し・エラー 0(t_all)。

### 2026-12-08 / Claude / 発電所シミュレータ: 声の台本を計器・トラブルの読み上げだけに
- ユーザーの指示「声は計器の読み上げとか、トラブルの読み上げのみにして。了解〇〇しますとかは要らない」。
- シナリオから操作への返事(`readback`、「制御棒 挿入、了解」など 10 本)と、目標を果たした時の当直長の「了解。〜を確認」(5 本)を消した。`js/scenario.js`・`scenarios/schema.json`・`js/scenwin.js` から復唱の仕組みも外した(役は RO だけ)。
- AZ-5 は押した事への返事でなく、`core.scram` を見て「AZ-5 作動。全制御棒 挿入中」と読み上げる。2号機の逃がし弁のシナリオに「主給水 喪失」「原子炉 トリップ」「補助給水 自動起動」「1 次系圧力 13 MPa」「サブクール度 10 K」を足した(このシナリオは PWR の故障が未対応で、まだ始まらない)。
- 台本 `docs/VOICE-script.md` を作り直した(28 本 → 21 本)。`tools/test_scenario.js` に「了解・復唱・当直長が無い」「AZ-5 を 1 回読み上げる」の試験を足した(すべて ok)。CLAUDE.md に決まりを足した。

### 2026-12-08 / Claude / 発電所シミュレータ: 縦の短い画面でメニューの「運転開始」が押せなかった
- ユーザーのノート PC(画面の高さ 620px ほど)で、メニューの下(難易度と「この条件で運転開始」)が画面の外に出て、ページも送れず始められなかった。
- `css/menu.css`: 系統図の枠が決まった高さだったのを、画面が低い時は縮むように(`flex:0 1 clamp(...)`、最低 110px)。下の欄(初期条件・起動設定)は縮めない。`#app` に `min-height:560px`、`html,body` を `overflow:auto` にして、それより低い画面(拡大表示など)ではページごと縦に送れる。
- 1366×620・1366×560・1280×500・1920×1080 で開始ボタンが見える/送って届くことを確かめた。

### 2026-12-08 / Claude / 発電所シミュレータ: 調節計の自動中の開閉を1号機にそろえる・昇速制御/BWR の並び
- ユーザーが決めた「1号機に揃えて」: 2〜6号機の調節計(`js/mastation.js`)も、自動の時に 開/閉 を押すと手動に替わって動く(前は何も起きなかった)。
- 1号機 タービンタブの昇速制御を 名前|ボタン の格子に(ボタンは左の端をそろえ、88 の 2 つは 44 の 4 つと同じ幅に)。行の名前「タービン」を足した。
- 3号機: 指示計の名前を日英露で同じ 96px に(原子炉水位だけ棒が短かった)。ロシア語の「原子炉水位/圧力」を短く。制御棒の 6 つのボタンを 88px にそろえた。
- `js/lang-lock.js` の `eqLabels`: そろえた後で lockText が幅を書き換えても、次の時にそれを元の幅として覚え直す(そろわない名札が残っていた)。`.strip>.slab` も対象に。
- 給水・復水タブの「スカスカ」の案を 3 つ画像で見せ、ユーザーが案B を選んだ(「スマホ版はいらない」)。欄を左と真ん中の 2 列に詰め、右の列に記録計(46-11: 分離器水位・脱気器 水位・ホットウェル 水位・給水流量。`js/app.js` の drawTrend、ホットウェル水位を `RbmkUI.histPoint` に足した)。

### 2026-12-08 / Claude / 発電所シミュレータ: 配管操作と重なる操作を外す・7 セグの窓とボタンの位置をそろえる
- ユーザーの指示「配管操作で操作できる部分は不要(他の号機でも)」。1号機の給水・復水タブから、補給弁・脱塩器の使用・脱気器の 2 弁・給水ポンプの入口/出口弁・水位設定・給水調節弁・主循環ポンプの弁の欄を外し、ポンプ・制御の切替と計器(弁の開度の窓)だけにして 3 列に並べ直した。燃料タブの停止時冷却の入口/出口弁、タービンタブの真空破壊弁・ダンプ弁・ダンプ圧力設定、主操作盤の主蒸気弁・ECCS 注入弁のボタンも外した(灯・開度は残す)。2〜6号機の系統図のタブは操作できる物が無いので重なりなし。
- 燃料タブを 2 列の格子(名前|窓)で並べ直し、空きを詰めた。指示計の番号(13-24 など)を文字から札(`.tno`)に(全タブ。`js/i18n.js` で名前だけの訳も作る)。給水・タービンのタブは欄の中を `js/panel-body.js` で包んで行を均等に並べる。
- 7 セグの窓の位置: 1号機の給水・タービンのタブは窓の幅と単位の幅を 1 つに(右の端にそろえる)。3号機は名札+窓(`.cw`)の窓を決まった幅に、再循環の流量弁の行を RCP の行と同じ列に(ボタンの被りも直した)。4号機・5号機は行の頭の名札を欄ごとに同じ幅に(`js/lang-lock.js` の `eqLabels`)。2号機の格納容器を 3 列の格子に、6号機の指令差の窓を上の窓と同じ幅に。
- 全号機を 1280×800・1280×1024・1600×1000・1920×1080 と日英露で、エラー・はみ出し・字の切れを機械で確かめた。シナリオの試験はすべて ok。

### 2026-12-08 / Claude / 発電所シミュレータ: −/＋ の設定器を調節計の形に・盤の空き/ボタン幅の 11 か所
- ユーザーの指示「弁以外にも、プラスマイナスのボタンはダサいので調節弁のスタイルに」。`js/mastation.js` に設定器(`kind:"sp"`: 名札・目盛り(赤い針=今の値、黒い三角=設定値)・数字の窓・下げ/上げ)を足した。計器の高さは欄に合わせて伸びる(ResizeObserver で描き直す)。手動だけの弁は自動/手動の行の代わりに開度の数字の窓。
- 1号機: 出力設定(燃料タブ)・水位設定(給水タブ)・圧力設定/ダンプ圧力設定(タービンタブ・配管図)を設定器に(`acts` で今の data-act)。給水調節弁は配管図にあるので主操作盤から外した(「配管図で操作できる弁は主制御盤に置かなくていい」)。ECCS の「自動」の幅を上の窓と同じ 44px に。各タブの下の空きを調節計を伸ばして埋めた。
- 2号機: 数字の窓を `dwin num` に(暗かった)。3号機: 再循環速度・圧力設定・負荷設定を設定器に。タービンの欄の空きと格納容器の下の空きを詰め、記録計を大きく。
- 4号機: 指示の欄の下に 給水調節弁・ボイラマスタ(燃料。自動=ガバナ AUTO)・負荷設定。右の列のボタンを全部 88px に(`data-btnstep`)、欄を下まで均等に。燃料・負荷設定の −/＋ の行と、動かない空気の行を消した。
- 5号機: 調節計を初めて入れた(燃料調節弁 M/A・負荷設定)。負荷設定 −/＋・負荷制御 AUTO/MAN の行を置き換え。HRSG の動かない給水弁 −/＋ を外し、HP 水位の窓だけに。
- 6号機: 出力指令・運転台数を負荷配分の欄の設定器に(机の 指令 −50/＋50 を消した)。机のボタンを 88px にそろえた。
- `js/lang-lock.js`: 入れ物の `data-btnstep` を、ボタンの幅の段の下限にする。
- 全号機を 1280×800・1280×1024・1600×1000・1920×1080 と日英露で、エラー・調節計の欄はみ出し・ボタンの字の切れを機械で確かめた。設定器の 上げ/下げ、M/A の 手動→開 長押しが効くのも確かめた。

### 2026-12-08 / Claude / 発電所シミュレータ: 開き具合を変える弁を縦形の調節計(M/A ステーション)に
- ユーザーが案2「縦形の調節計」に決めた。部品は `js/mastation.js`・`css/mastation.css`(名札・縦形の開度計(赤い針=実開度、黒い三角=指令)・自動/手動・閉/開)。
- 閉/開は押している間だけ指令が動き、弁は stroke 秒の速さで追う(号機の step の前に入れるので、固着・トリップは号機の計算が勝つ)。自動→手動ではねない。`tripClose` でトリップ時に速く全閉。状態は `sim.__ma`(保存・2〜6号機のマルチに乗る)。マルチでは `data-mp-grp`(js/mp-plant.js)で担当を決める。
- 1号機: 主操作盤の記録計の右に給水調節弁・タービン弁。`acts` でボタンに今の data-act を付けるだけ(長押しは CV_HOLD。タービン弁も cv-tv で押している間だけ動くように)。
- 1号機のタブ(2026-12-08 追加): 給水・復水タブ(補給弁・水位調整弁・加熱蒸気弁)、タービン・復水器タブ(タービン弁・ダンプ弁。昇速制御の自動/手動はタービン弁の調節計へ)、配管操作タブの横の欄(ECCS 注入弁は開・閉で端まで動く弁なので今までの行)。同じ弁を何か所にも置ける(`PPSMA.scan` で後から作った所も組み立てる)。配管操作は調節計が 3 台以上の頁だけ横の欄を 1 列ぶん広げる(`rbmk-pipe.js` の fit)。
- 2号機: 記録計の右に給水弁・ガバナ弁(記録計の凡例は記録紙の下へ)。3号機: 指示の欄の右に給水弁。4号機: 指示の欄の下に給水調節弁。6号機: 指示の欄の右にガイドベーン(ユニットごとの GV ±・自動は外した。黒い三角は調速機の出力)。5号機の給水弁は計算に無い(押しても何も起きない作り)のでそのまま。
- 盤の欄の位置・大きさは前と同じ(4号機の右の列だけ、給水の欄が 1 行減った)。1280×800・1280×1024・1600×1000・1920×1080 と日英露で、はみ出し・字の切れが無いのを確かめた。

### 2026-12-07 / Claude / 発電所シミュレータ: 難易度 4 段(見習い/運転員/当直長/審査)
- ユーザーが案を見て決めた(「それでよい」)。新しい `js/difficulty.js`(`window.PPSDiff`)を全号機の画面で読む(`manwin.js` の後)。物理は変えず、故障の出方・手助け・判定だけを変える。中身は `docs/DESIGN-scenarios.md` の「難易度」。
- 訓練のランダム故障(`js/scenario.js`): 段ごとの間隔、`pool` の `sev`(重さ)と計器の故障の有無で選ぶ、2 つ同時(当直長 3 割・審査いつも)。審査は `limits` の余裕を 1 割小さく。`common.training-random.json` に `sev` を付けた。1号機の故障ランダム(`js/trouble.js`・`trouble-ui.js`)も 4 段に。
- 手助け: 見習い・運転員は、静かな所から最初に点いた警報の窓が速く点滅し(0.3 秒)、確認の後もゆっくり点滅(1.6 秒)。見習いは、点いた窓を押すと緊急マニュアルを開き、その警報の行を黄色にする(窓と行の呼び名を比べる。違う行を示すくらいなら示さない)。
- メニューの「難易度」を 4 つのボタン(日英で同じ幅 64px、パネルの大きさは前と同じ)にし、全号機で選べるように。設定のウィンドウの「訓練」にも「難易度」。
- 試験: `tools/test_scenario.js` に難易度の試験を足した(すべて ok)。全号機の画面で最初の警報の印・マニュアルの行(日英)、設定のウィンドウ、メニューの 1280×800・1920×1080 を確かめた。

### 2026-12-07 / Claude / 発電所シミュレータ: マルチプレイを 2〜6号機にも
- ユーザーの指示「マルチプレイはすべての号機に対して実装」。新しい `js/mp-plant.js`(2〜6号機の `PPSHooks`)と、`js/multiplayer.js` の号機ごとの分かれ道(`plantHooks()`)。仕組みは `docs/DESIGN-multiplayer.md` の 14 章。
- ホストが計算を回し、計算の中身(JSON の文字列)・画面の変数・ボタンの点灯を 5 回/秒送る。ゲストは盤のボタンの押す・離す・クリックをそのままホストへ送る(号機ごとの操作の一覧を作らずに済む)。役割は盤の欄の見出しで分ける。権限外は薄くせず、押すと帯を出す。
- 部屋に号機を入れ、別の号機の部屋なら号機の画面へ移って入り直す。メニューの「マルチ」を全号機で選べるように(`js/menu.js`)。ゲストは訓練を始められない(`js/scenwin.js`)。「マルチ」のボタンの英語 MULTI・ロシア語 СЕТЬ。
- 試験(同じブラウザの 2 つのページ・ローカル接続): 全号機で、ゲストの操作がホストの計算に入り、ゲストの画面に戻る・操作の記録に出る・権限外の帯が出る。PWR・BWR の制御棒の長押しも届く(BWR は定格で抜き続けるとスクラムが働くので低温停止で確かめた)。初期条件・模擬速度の変更もゲストにそろう。1号機の今までのマルチプレイも動く。Firebase の本番では未確認(この環境からつながらない)。

### 2026-12-07 / Claude / 発電所シミュレータ: 重い警報のサイレンが二重に鳴るのを直す
- ユーザーの指摘「メルトダウンしたらリングハルス原発の警告音が２重で鳴る」。原因: 重い警報(`npp_alarm_01〜04`。リングハルスの録音を切った物)を警報ごとに別々のループで鳴らしていた。1号機のメルトダウンでは AZ-5・炉心損傷・圧力高が同時に出て 3 本が重なっていた。PWR もトリップで赤い窓が 2 つ出ると 2 本重なっていた。
- `js/sound.js` の `oneSiren`: サイレンは同時に 1 本だけ。今鳴っている物を続け、無ければ 炉心損傷 > AZ-5 > 圧力高 > ORM 低 の順、2〜6号機は窓の名前順。ほかの警報(火災報知・ベルなど)は今までどおり。
- 試験: `?sndlog=1` で、直す前 3 本(1号機)・2 本(PWR)、直した後 1 本。全号機でトリップさせて 1 本を確かめた。

### 2026-12-07 / Claude / 発電所シミュレータ: 音を全号機に・ボタンの幅の段・言語で動かない・見切れ/台の被り・AZ-5 のカバーを皿の形に
- 音は `js/sound.js`(全号機。旧 `rbmk-sound.js`・`panel-click.js` は消した)。盤のボタン=押した音(連打は前の音を切る)、盤の外・ウィンドウ・タブ=マウスのクリック音。2〜6号機は各エンジンの `step` を包んで `getState()` と盤の窓・警報から鳴らす。制御棒の動作音は止まって 0.12 秒で切る(`drive_0X_stop.wav`)。DG は JeffWojo の元の WAV から 起動→運転(繰り返し)→停止。**DG は回っている間ずっと鳴らす**(読み込み・音が後から使えるようになった時も状態に合わせる)。
- 既定は停止状態・時間 1 倍(`menu.js` の `stopIdx`、各ページ)。タイトルから「教官卓」を消した。ライセンスは作者と使用条件だけの一般的なクレジット(記録は `CREDITS.md`)。揺らぎ(`fluct.js`)は小さく・周期を長く。
- 制御棒のボタンは長押しで連続(0.24 秒押し続けると動き続け、離すと止まる。短く押すと 1 段)。
- **ボタンの幅は 44・88・132・176px の段だけ**(`js/lang-lock.js` の `stepBtn`。日英の字が入る一番狭い段。行がはみ出す時だけ元の幅に戻す)。英語が長くて段が上がる物は英語を短くした(OUT/IN/MAN/GR D/FW AUTO/TURB GEN)。RBMK の主蒸気弁は「主蒸気弁」の札+閉/開に。格子のます(水力の号機ボタン)は 88px の列。
- 言語を変えても札・見出しが動かない: 文字だけの要素も日英露の広い方を最小の幅にする(`lang-lock.js`。行がはみ出したら下げる。画面の大きさが変わった時も確かめる)。英語の時だけ余白・字間を変える CSS はやめた(字の大きさだけ残す)。
- 見切れ・台の被り: PWR・汽力の記録計の高さを下げ、GTCC の記録計は枠に固定。アナログメータは盤の上で 100px 以上。
- AZ-5/トリップ/スクラムのカバー(`css/azcover.css`)は皿の形: 表(z=--azd)と上下左右の壁がつながる。開くと内側と左右の壁が見える。前は左右の壁が盤の奥にあって浮いて見えた。
- 確かめ方: `ovf.js`・`clipchk.js`(はみ出し・重なり)、`lm3.js`(言語を変えた時に動いた要素)、`bw.js`(ボタンの幅の種類)をスクラッチに置いて 1280×800・1280×1024・1920×1080 と日英露で動かした。

### 2026-12-07 / Claude / 発電所シミュレータ: 2〜6号機の故障・シナリオの画面・P1 シナリオ 5 本・声のつなぎ
- ユーザーの指示: シナリオの設計の続き(P0-2・P0-3・P1)。「声は google AI studio で作る。それ以外を進めて。」
- 故障の仕組み `web/power-sim/js/plants/faults.js`(1号機と同じ `injectFault`/`setFaultValue`/`clearFault`。計器故障は指示値と真値を分け、保護は真値・制御は指示値で動く)。各エンジンに号機ごとの故障を足した(PWR: RCP・給水ポンプ・希釈・弁固着 / BWR: 再循環ループ・給水加熱・MSIV 誤閉・スクラム失敗 / 汽力: ミル・送風機・給水ポンプ(予備の電動ポンプ自動起動)・ランバック・チューブリーク / GTCC: 吸気詰まり・IGV 固着・ST トリップ・排気温度計の誤差が TIT の計算値に乗る / 揚水: 1 台トリップの水撃・GV 固着)。
- 現実に合わせて変わった所: PWR は出力運転中に RCP を止めると流量低スクラム(本物と同じ)。汽力の FDF-B/IDF-B・BFP-B のランプが台数に従う。予備の電動給水ポンプは盤に出していない(残り)。
- 画面 `js/scenwin.js`: 設定 → 訓練 → シナリオを選んで始める。進み(目標・通話の記録)と振り返り(故障・報告・操作・限界の時刻順、最初の操作までの時間)の窓。2〜6号機の操作は関数の呼び出しを `call:<関数>:<値>` で記録。
- シナリオ(`scenarios/index.json` に載せる): `pwr.boron-dilution`・`pwr.mfw-pump-trip`・`bwr.feed-heater-loss`・`steam.bfp-trip-runback-fail`・`gtcc.exhaust-tc-low`。どれも放置すると物理の限界で失敗、正しい操作で成功することを `tools/test_scenario.js` で確かめた。
- 声: ファイル名は文から自動(`PPSScenario.voiceId`)。`node web/power-sim/tools/export_voice_script.js` が台本 `docs/VOICE-script.md` と `sound/voice/index.json`(置いた声の一覧)を作る。一覧にある声だけ鳴らす。同じ復唱は 20 秒繰り返さない。
- 試験: test_scenario・test_faults・test_bop_rated・test_bop_ops すべて ok。4 号機のページでシナリオが始まることをブラウザで確かめた。

### 2026-12-07 / Claude / 発電所シミュレータ: 全 6 号機のシナリオの設計と、共通の進め方(土台 P0-1)
- ユーザーの指示: 全機共通 5・号機ごと 46 のシナリオ(故障・事故・起動・系統)の設計とコード。「まずは実装優先度の整理と、共通のシナリオデータ構造(JSON 等)の設計から」。
- 設計書 `web/power-sim/docs/DESIGN-scenarios.md`: 今ある物と足りない物の表、優先度(P0 土台 7 つ・P1 今の物理でできる・P2 新しい式・P3 複合)、共通の信号の名前、JSON の形、物理の限界(時間切れを物理で決める)、声の報告・復唱、足す故障の種類、発電機・系統と所内電源の計算の案。
- 分かったこと: 故障を入れる仕組み(`injectFault`)は 1号機だけ。発電機・系統(無効電力・励磁・周波数)と所内電源(DG・蓄電池)はどの号機にも無い → 共通の 5 シナリオと FCB・ブラックスタートの前に P0-5・P0-6 が要る。
- コード: `js/scenario.js`(`PPSScenario`。号機ごとのつなぎ `ADAPTERS`・条件の式 all/any/not/sig/for/rate/dev/since/action・段・物理の限界・目標・復唱・訓練モードの乱数)。`scenarios/schema.json` と見本 3 本(1号機 MCP トリップ・訓練モード・PWR の PORV 開固着=未対応として止まる見本)。どのページからもまだ読んでいない(画面は P0-3)。
- 試験 `node web/power-sim/tools/test_scenario.js`: 放置すると出力 110% で失敗・棒を入れると成功・未対応の号機は始めない・同じ seed で同じ故障・圧力計のドリフトを食い違いで捉える。すべて ok。

### 2026-12-07 / Claude / 発電所シミュレータ: ロシア語の盤の表記・1号機の汽水分離器 4 基を別々に計算
- ユーザーの指示「細かい計算とロシアの表記のみをやって」(読み上げはしない)。
- **ロシア語**: 新しい `js/i18n-ru.js`(`window.PPS_ru`)。英語の訳(I18N)をさらにロシア語にする(ソ連の盤の呼び名: ГЦН・САОР・СУЗ・БЩУ・ПЭН・РПК・БРУ・ВПУ など。番号 MCP-1 → ГЦН-1、DS-1 → БС-1)。
  - 順番: `EX`(1 語だけの札)→ `PH`(言い回し。後に書いた方が勝つ)→ `W`(1 語ずつ)。単位(MW/min・30 s)と番号(LIC-101)は訳さない。
  - 全 6 ページ: 言語ボタンに「Русский」。ロシア語の時は `html lang="en"`(英語の作り・CSS のまま)+ `data-plang="ru"`。`_render` が ru の時に PPS_ru を通す。MutationObserver は `<script>` の中の字を訳さない(`_skip`。訳すとページが壊れた)。
  - **ボタンの幅は日本語・英語のまま**(lang-lock.js はロシア語を測りに入れない。入れると日本語の制御棒の行がはみ出した)。ロシア語は短い言い方で収める。キリル文字は幅が広いので、ВКЛ/ОТКЛ・СТОП など数 px 広がるボタンが残る(盤の外へは出ない)。
  - マニュアルの本文は英語のまま(メニューの名前・上の帯のボタン「СПРАВКА」・記録計の「ТАБЛ.」(表)だけロシア語)。
  - 確かめ方: 6 号機 × 4 つの大きさ × 日英露ではみ出し 0(`ovsize.js`)。配管タブのかぶり 0。
- **分離器 4 基**: `rbmk-bop.js` の `_drums`。平均は engine.js のまま、4 基の「平均からのずれ」を計算して `getState().drums`({lv, dp, q, loop})に出す。系統図・配管タブの DS-1〜4 の水位・圧力に足す。
  - ループ 1 = P-1〜4・DS-1/2(炉心の左半分)、ループ 2 = P-5〜8・DS-3/4(右半分)。ポンプを止めると、上昇管から戻る量(慣性 8 秒)と降水管で吸う量の食い違いで、そのループの水位が上がる(1 台止めで約 +40 mm)。流量あたりの発熱が多いループはスウェルで高い。連絡管でならす(同じループ 15 秒・ループどうし 120 秒)。圧力は蒸気配管の圧力損失(蒸気量の 2 乗・定格 0.05 MPa)。
  - **ループの流量**(公開の後に追加): ポンプの特性(揚程 = H0(1-(q/1.6)^2))とループの抵抗(流量の 2 乗)の釣り合い `loopQ`。定格 3 台 = 1 とすると、2 台でループ流量 0.82・4 台で 1.10(台数が少ないほど 1 台あたりは増える)。`getState().loopFlow`。系統図・配管タブの 1 台ごとの流量はこれで分ける。
    - 全体の流量(engine.js の新しい `setPumpFlowEquiv`)は、定格(6 台)まではこの和。定格より多い台数では今までどおり台数に寄せる。低出力試験の初期条件(8 台・133%)を和(110%)にすると、ボイドが増えて 100 秒で出力が暴走したため(試験で確かめた)。
  - 定格の初期条件の主循環ポンプを、本物の RBMK と同じ「各ループ 3 台運転・1 台予備」(P-4・P-8 予備)に直した(前は P-7・P-8 予備で左右 4 台と 2 台だった)。

### 2026-12-07 / Claude / 発電所シミュレータ: マニュアルを Windows 7 風のウィンドウに(3 種類・同時に開ける。本番の 5 番目)
- ユーザーの指示「マニュアルは設定と同じ見た目の浮いたウィンドウ・同時に複数・最小化はタブの空き場所・詳細説明/クイックスタート/緊急マニュアル」。
- 新しい `js/manwin.js`(全 6 号機のページで setwin.js の次に読む)。上の帯の「マニュアル」を押すと Windows 7 のメニュー(詳細説明・クイックスタート・緊急マニュアル)。選ぶとウィンドウ(`PPSWin.open`)が開く。同じ種類は 1 つだけ(もう一度選ぶと前へ)。種類が違えば同時に開ける。最小化はタブの列の右(setwin.js の仕組み)。
  - 詳細説明: 左の木で号機と章を選ぶ(中身は manuals.js の `renderUnitHTML`。PDF の運転技術規程へのリンクもそのまま)。
  - クイックスタート: 今の号機の概要・主な操作 5 つ・立ち上げの手順。緊急マニュアル: 緊急時の操作と警報・自動トリップの基準。
- 見た目は `css/setwin.css` の終わり(白い紙・Windows 7 の表の見出し。透けない)。言語を変えると開いているマニュアルの字を作り直す。前の黒い枠の画面(`openModal`)は、上の帯からは使わなくなった(メニューの画面では今も使う)。
- 確かめ方: 6 号機 × 日英でエラー 0・横のはみ出し 0。

### 2026-12-07 / Claude / 発電所シミュレータ: 1号機の AZ-5 に本物のカバー(本番の 4 番目)
- ユーザーの指示「AZ5 のカバーのディテール(もはやボタンでカバーじゃない)」「開く時もアニメーション」。見本(`tools/power_sim_sample`)のカバーを本番に入れた。
- `rbmk.html` の AZ-5 の箱: 「カバー」のボタンをやめ、AZ-5 のボタンの上に赤い透明なカバー(`#azGuard` > `.azwell`・`#azCover`(`data-act="az-cover"`)・`.azhinge`)。見た目と動きは新しい `css/azcover.css`(CSS の 3D。開く 0.7 秒=持ち上がって止めに当たり少し戻る、閉じる 0.5 秒=倒れて少し跳ねる)。箱の高さは前と同じ(69.5px @1280×800)。
- **AZ-5 はカバーが開いている時だけ効く**(`app.js` の `if(coverOpen||style!=='c'||true)` の抜け道をなくした)。カバーは押すと開き、開いたカバーを押すと閉じる。動いている途中は押せない。キーボード(Enter/Space)でも開け閉めできる。
- `app.js` の `azCoverShow()`: `coverOpen` が変わった時だけ動き(読み込み・マルチの最初は動かさずにその形)。音は `RbmkSound.cover(open)`(プラスチックの板が止まる音。音量の設定に従う)。
- **2号機(PWR)のトリップ・3号機(BWR)のスクラムも同じカバーにそろえた**(ユーザーの指示「揃えて」)。3号機の非常系の 4 つの起動ボタンは幅がばらばらだったので 82px にそろえた(ユーザーの指摘)。共通の動きは新しい `js/azcover.js`(`PPCover(guard,onClick)` → `set(open)`・`busy()`)。1号機の app.js もこれを使う。2号機は「原子炉トリップ」の箱を 左=名前と札・中=カバー・右=復帰 に(箱の高さは同じ)。3号機は非常系の欄の下の空きを使い、カバーの下に「リセット」(列の高さ 68.6 → 96.2px、欄の中に収まる)。古い「カバー」のボタン・黄色い板(#scramCover の旧型)・カバーのランプは消した。2・3号機は音の仕組みが無いので、カバーの音は 1号機だけ。

### 2026-12-07 / Claude / 発電所シミュレータ: 1号機に「配管操作」タブ(弁を盤の上で動かす・本番の 3 番目)
- ユーザーが採用した案C の配管の盤で、弁を直接動かすタブ。`js/rbmk-pipe.js`(940×644 の盤 4 枚: 主循環 / 主蒸気・タービン / 復水・給水 / ECCS・停止時冷却 + 右に丸い計器 4 つと調節弁の欄)。`rbmk.html` のタブ `data-view="pipe"`、`css/mimic.css` の `#view-pipe`、`css/panel-c.css` のボタンの仕様を `#view-pipe` にも付けた。
- 弁の四角を押すと「ピッ」(`RbmkSound.beep()`、音量の設定に従う)と鳴り、弁が動き出す。**弁は決まった時間をかけて動く**(`rbmk-bop.js` の `STROKE`: 主循環ポンプ 40 秒・給水ポンプ 25 秒・停止時冷却 20 秒・脱塩器の入口弁 20 秒・真空破壊弁 10 秒。位置 `inP/outP`・`pol[].vP`・`cond.vbP`)。流れは位置から `VF(pos)=1-(1-pos)^3` で決める(脱塩器は切り替えの途中は両方に分かれ、導電率はゆっくり変わる。真空破壊弁は開き具合で真空が落ちる)。
- 調節弁は押している間だけ動く: `cv-(fv|hw|dalv|dast|dump)-(open|close)` で動き始め、`cv-stop` で止まる(30 秒で全開 ⇔ 全閉、押すと手動へ)。app.js の CV_HOLD が、離す・ポインタが外れる・ウィンドウを離れる時に必ず `cv-stop` を送る。給水・復水のタブの ± も同じ動き。マルチは act の文字列のまま届く。
- `mimic.js` の名札に `"ra"`(x を右の端にする。英語で長くなっても右へはみ出さない)。
- 確かめ方: 盤 4 枚 × 日英 × 1280×800/1280×1024/1600×1200/1920×1080 のかぶり 0(scratchpad の sd/pov.js)、7 セグと枠のすき間 最小 3.0px、はみ出しの全体の検査 0。Playwright で弁を押す → 点滅しながら開く、真空破壊弁を開く → 真空が下がりタービンがトリップ、給水調節弁の「開」を押し続ける → 開度が上がり手動になる、を確かめた。
- 主蒸気隔離弁はもとの作りのまま(すぐ閉じる)。まだ: 4 番目(AZ-5 のカバー)、5 番目(説明書のウィンドウ)、系統ごとの細かい計算(分離器を別々に)。

### 2026-12-07 / Claude / 発電所シミュレータ: 1号機の系統図を配管の盤(案C)で作り直し・系統ごとの流量計(本番の 2 番目)
- ユーザーの指示「系統図を全面的に作り直す(平べったくて分かりにくい)・系統ごとに流量計」。見た目は採用された案C。
- 新しい共通部品 `web/power-sim/js/mimic.js`(`PPMimic(W,H)`: 媒体ごとの色の配管・交わり・弁の四角・逆止弁・ポンプ・分離器・箱・名札・7 セグ・横長の指示計・運転のランプ。`set({d,m,s,v})` で値を入れる。`PPMimic.Noise()` は計器ごとの揺らぎ)と `css/mimic.css`。3 番目の「配管の弁を操作するタブ」でも使う(`.mm.op` で弁を押せる見た目)。
- `js/rbmk-sysdiag.js`: 1264×686 の盤を、系統図のタブの大きさに合わせて縮めてまん中に置く。左=多重強制循環系(分離器 4 の水位・圧力、主循環ポンプ 8 の弁・ランプ・流量、ループの流量と指示計、RGK、炉心、ECCS、停止時冷却)、中=主蒸気・ダンプ・タービン・復水器・脱気器・給水ポンプ 5・給水調節弁、右=発電機・遮断器・系統の周波数・循環水・復水ポンプ・脱塩器・復水貯蔵タンク・補給ポンプ。値は app.js の `render()` から(系統図を開いている時だけ)。
- 古い系統図(SVG の線と名札・右下の値の窓 `#fpPanel`)と app.js の FPDEF/selectFP/updateFP は消した。
- 7 セグに「,」を使わない(桁の数を変えないため)。`data-cells` で桁の数を決める。
- 確かめ方: 部品どうし・部品と配管・盤の外へのかぶりを調べる道具(scratchpad の sd/ov.js)で日英・1280×800/1280×1024/1600×1200/1920×1080 とも 0。7 セグと枠のすき間は最小 3.2px。はみ出しの全体の検査(1号機)も 0。
- まだ: 3 番目(弁を操作するタブ)、4 番目(AZ-5 のカバー)、5 番目(説明書のウィンドウ)。

### 2026-12-07 / Claude / 発電所シミュレータ: 設定を Windows 7 風のウィンドウに・模擬速度は設定の中だけに(本番の 1 番目)
- ユーザーが案C を採用し「入れてよい」。決めてあった順(1 設定のウィンドウ → 2 計器・系統図 → 3 配管のタブ(案C) → 4 AZ-5 のカバー → 5 Windows 7 風のウィンドウ)で本番に入れる。
- 新しい `js/setwin.js`・`css/setwin.css`(全号機の html で読む)。上の帯の「設定」を押すと、元の引き出し(1号機 `#settings`)・ポップアップ(2〜6号機 `#setPop`)の代わりに Windows 7 風のウィンドウが開く(動かす・縁で大きさ・最小化はタブの列の右・最大化・閉じる。枠はマウスのクリック音)。ウィンドウの作りは見本から移した(`PPSWin.open` でほかのウィンドウも作れる。マニュアルは 5 番目で)。
- 上の帯の模擬速度は隠した(`html.pps-setwin #simbar .sb-center`)。元のボタンは消さずに残し、ウィンドウのラジオボタン・選択欄から押す(各号機の処理・保存・マルチの制限はそのまま)。元のボタンの on/sel を見て表示をそろえる。
- 中身: 模擬(模擬速度・燃焼計算・故障。燃焼・故障は 1号機だけにある)/言語(操作盤の表記)/音(1号機)/号機・初期条件(選んで「開く」「この条件で始める」を押した時だけ変わる)。
- まだ: ロシア語の表記と、読み上げ音声の言語(音声がまだ無いので、選ぶ欄は作っていない。押しても何も起きない物は置かない)。2〜6号機には故障の模擬が無い。
- 1号機の炉心図の下の ORM・Xe・周期の窓: 英語・基準の幅 1280 で周期「-2,328 s」が盤の外へ出た → 窓を縮められるようにした(数字は bezel.js が小さくする)。マニュアルの「盤外上部のバーで模擬速度」を「設定のウィンドウ」に。

### 2026-12-07 / Claude / 発電所シミュレータ: 水位の揺らぎを小さくした・配管の盤は案C に決定
- ユーザー「水位の揺らぎが大きいように見えるけど、現実的な範囲？」→ 1σ 約 8 mm(1 分の振れ幅 約 40 mm)は大きすぎた。実機の水位は発信器(差圧計)のダンピングで速い揺れがならされ、定常運転で振れ幅 10〜15 mm ほど。`js/fluct.js` の水位(1号機・2号機 SG・3号機・4号機)を 1σ 約 3 mm に(速い成分 τ 1.5 秒、ゆっくりした成分 τ 10 秒)。測った値: 1号機 σ 2.3 mm・振れ幅 11 mm、3号機 σ 2.4 mm・12 mm、2号機 SG 水位 σ 0.4 %。見本(smp.js)も同じに。
- 配管の盤の 3 案は **案C**(アイボリーの盤・ポンプは赤=運転/緑=停止の丸いランプ・流量は横長の指示計)に決まった。

### 2026-12-07 / Claude / 発電所シミュレータ: 計器の揺らぎ・警報窓を RBMK にそろえた・号機の名前を型番に・画面の大きさでのはみ出し
- **揺らぎ**(ユーザーの指示「流量とかは理想条件じゃなくて、多少の揺らぎを再現して、計器もそれに合わせて動かして」): 新しい `js/fluct.js`。各号機のエンジンの `create*`/`restore*` を包み、`getState()` が返す写しに揺らぎを足す(計算の中身は触らない)。
  - 揺らぎ = 速い成分(τ 1〜4 秒)+ゆっくりした成分(τ 8〜30 秒)のオルンシュタイン=ウーレンベック過程。模擬時間で進む(一時停止中は止まる)。BOP は炉の時刻で進める。
  - 大きさ(1σ): 流量 0.4〜0.6 %、圧力 0.005〜0.015 MPa、水位 数 mm(沸騰していない時は小さく)、出力 0.2〜0.3 %。指令・弁の開度・制御棒の位置には足さない。
  - 読み込み: 各号機の html でエンジンの直後(rbmk.html は rbmk-bop.js の後)。
- **警報窓**(「警告灯とかも、他の号機をRBMK1000に合わせて」): 2〜6号機の警報窓(`#alarms`・`#annunGrid`・`#almGrid`)を `css/panel-std.css` の終わりで 1号機の `#tilesC` と同じ見た目に(黒い桟・灰色の札・点くと黄/赤・点滅)。4 列 × 92×38px(6 列だと長い名前が 3 行になった)。
- **号機の名前**(「ベースにした発電機の型番(有名なやつ)を使って」): 2号機 PWR 412型(4 ループ・12 フィート炉心の型。会社の商標は使わない)/3号機 BWR-5/4号機 N600-16.7/538/538(600MW 亜臨界ドラム形の型の呼び名)/5号機 M701JAC/6号機 奥多々良木型(1932MW)。1号機は RBMK-1000 のまま。menu.js・manuals.js・各ページの title・英語の置き換えも直した。
- **画面の大きさでのはみ出し**(「画面サイズが変わってもないようにしてね」): 9 つの大きさ(1024×640〜2560×1440、4:3・5:4 を含む)× 全号機 × 全タブ × 日英で、部品が盤の外へ出る・字が切れる・重なるを調べて直した。
  - 盤の基準の幅が一番狭い 1280(4:3・5:4)で出ていた所: PWR の安全系の盤(すき間)、BWR の制御棒の速さの窓(幅を伸び縮みに)、BWR の上の帯(タブの左右の余白・すき間を詰めた)、揚水の号機の見出し(ランプ 36→32px・すき間 7→4px)、PWR の上の帯(英語の銘板「MODEL 412 4-LOOP」→「412 4-LOOP」)。スマホは見ない(ユーザーの指示「スマホは不要」)。
  - 窓が狭い時は bezel.js が数字をさらに小さくする(`--bz-s`、0.6 倍まで)。数字とガラスは上下左右 2.5px 以上のまま。
- 見本(`tools/power_sim_sample/`): 3 案の画像に「案A/案B/案C」の帯。案B の警報窓も黒い桟に。ポンプの止まる・動くは惰性で。流量・圧力・水位に揺らぎ。
- CLAUDE.md の発電所の決まりに、揺らぎ・警報窓・号機の名前・画面の大きさの確かめを足した。

### 2026-12-07 / Claude / 発電所シミュレータ: 7 セグの数字が切れて見える件(全号機)・配管の継ぎ目
- ユーザーの指示「全ての7セグの表示が見切れている」: 数字の絵がガラス(枠の内側)の上下に 1.3〜2px しかあかず、上の影に食われて切れて見えていた。右も 2.5px ほど。
  - 直し方(`css/bezel.css`・`js/bezel.js`。窓の大きさ・並びは変えない): 数字の絵を CSS の `scale:.85`(右端を基準)で小さくし、bezel.js がガラスの右の縁から 3.5px あける(`--bz-dx`。左があいていれば左へずらす)・上下をまん中にする(`--bz-dy`)。
  - bezel.js は画面の倍率(viewport.js の縮小)を考えずに測っていた → 倍率で割って CSS の px にした(右の面の幅・単位の位置も)。
  - 確かめ: 全号機・全タブ・日英で、数字とガラスのすき間が上下左右 2.5px 以上(最小 2.6px)。直す前と比べて窓・ボタン・盤の位置と大きさの違い 0。枠のかぶり 0。
  - seg.js の字の高さ(1.03em)を変えると、幅が中身で決まる窓が縮んでまわりが動いた → やめて、上の見た目だけの縮小にした。
- 配管の見本(`tools/power_sim_sample/smp.js`): 「配管の継ぎ目が途切れていたり輪郭が切れていたりする」→ 線の端を square にして L 字の角・T 字の段をなくし、縁(案 b)は全部の配管の縁を先に描いてから中身を描く(継ぎ目で縁が横切らない)。交わる所は下の配管を切らず、上を通る配管の両側に細い縁を引く形にした。
- 案は画像で見せる(ユーザーの指示)。

### 2026-12-07 / Claude / 発電所シミュレータ: 計器の針に慣性(行き過ぎて振れる)・弁の色を決定・配管の盤の 3 案
- **針の動き(本番に入れた・全号機)**: ユーザーの指示「急に動いた時、オーバーシュートして振れる感じも物理的に自然に再現して」。
  - 可動コイル形の計器と同じ 2 次の系 `x'' = ωn²(行き先−x) − 2ζωn x'`(ωn=6、ζ=0.55。急に変わると 1 割ほど行き過ぎ、1.5 秒ほどで落ち着く)。目盛りの両端は止めピン(跳ね返り 0.3)。
  - 横長の指示計(`.strip .mk`・`.bandbar .mk`・`.ptr`・`.needle`)は新しい `js/needle.js`。各号機は今までどおり `style.left` を書くだけで、needle.js がそれを行き先にして `translate` でずらす。丸い計器は `js/dial.js` の中で同じ式。全号機の html で bezel.js の後に needle.js を読む。
  - タブが隠れている時・最初の 1 回は飛ばして(すぐ行き先へ)置く。
- **弁のランプの色**: ユーザーが「お勧めで統一」→ **赤=開(運転・入)・緑=閉(停止・切)**(日本の発電所の盤の慣例)。CLAUDE.md の発電所の決まりに足した。
- **配管の盤の 3 案(見本)**: 案 1(従来型の盤)をもとに `smp.html?m=1&v=a|b|c`。共通: 流れの向きの矢印(盤に印刷)・盤の継ぎ目のねじ・弁のランプの受け。a=灰緑・7 セグ・運転の窓 / b=a+配管の黒い縁・警報窓(3×2)・丸い計器を小さく / c=アイボリーの盤・ポンプは赤(運転)・緑(停止)の丸いランプ・流量は横長の指示計。かぶり 0・枠 0 を確かめた。見本の流量は針を見せるため一気に変えている(本物のポンプは惰性で数秒かけて下がる。本番では慣性も計算する)。ユーザーの返事待ち。

### 2026-12-07 / Claude / 発電所シミュレータ: 制御盤の刷新の見本(サンプル)を作った・今後の予定
- 見本の元は `tools/power_sim_sample/`(本番には入れていない。ユーザーの返事を待っている)。
- ユーザーの指示(この順で本番に入れる。見本を見せてから):
  - 時間倍率・故障・言語などは、すべて設定のウィンドウの中だけに出す(上の帯の模擬速度は外す)。言語は「読み上げ音声」と「操作盤の表記」を別々に選べる。日・英・露。
  - 系統ごとの流量計など計器を増やす。系統図を全面的に作り直し、複雑にする(今はのっぺりして見にくい)。各系統の詳しい模擬。
  - 配管の弁を詳しくし、盤から操作できるようにする。配管の系統図の弁の四角をタップ → ピッと鳴って動く(専用のタブ)。流量はアナログ計器と 7 セグ。
  - AZ-5 のカバーを本物のカバーにする(今はカバーという名前のボタン)。なお今は、カバーが閉じていても AZ-5 が押せてしまう(`app.js` の `if(coverOpen||style!=='c'||true)`)。
  - 設定・マニュアルは Windows 7 のような浮いたウィンドウ。端のドラッグで大きさを変える。枠を押した時はボタンの音ではなくマウスのクリック音。最小化したタブは空き場所(タブの列の右)に見やすく。同時に複数開ける。マニュアルは今後「詳細説明・クイックスタート・緊急マニュアル」を作る。
- 今後の予定(まだ作らない): AI Studio で警報の音声を言語ごと(日英露)に作る / 計器の読み上げ音声(日英露) / CPU の運転員が役割に分かれて自動で働く。
- 見本で決めたこと・ユーザーに聞いていること: 弁の四角の色は A 案(開=赤・閉=緑、盤のほかの所と同じ)をすすめ、ユーザーの記憶の B 案(開=緑・閉=赤)と並べて見せた。調節弁は「開」「閉」を押している間だけ動く(開度を 7 セグで)。今の主循環ポンプは止まっている 2 台が右のループに寄っている(実機は各ループ 3 台運転・1 台予備)。

### 2026-12-07 / Antigravity / 発電所シミュレータ(`web/power-sim/`)全6号機・完全図解PDF運転技術規程(旧ソ連アーカイブ様式・各12頁)作成＆アプリ内結線
- **採用様式（案2・旧ソ連アーカイブ様式）による全6号機 PDF 規程整備**: ユーザーの採用指示を受け、1号機 RBMK-1000 を含む全6号機について、クリーム紙(`#f4efe2`)＋二重図面枠＋明朝/セリフ体＋朱色アクセント(`#9b221a`)＋承認欄/赤スタンプ＋実画面2倍解像度のセピア調アーカイブ盤面・系統図(引出線ピン配置)＋独自ベクター断面図/P&ID＋各号機実エンジン(`engine-*.js`)で直接数値計算した過渡応答/特性波形グラフを備えた各12頁・計72頁の完全版 PDF を作成し、`web/power-sim/docs/` へ保存(すべて1ファイル1ドット規則準拠):
  - `docs/manual-rbmk.pdf` (`ТР-РБМК-1000-01`・2,468.9 KB)
  - `docs/manual-pwr.pdf` (`TR-NUC02-PWR`・2,179.5 KB)
  - `docs/manual-bwr.pdf` (`TR-NUC03-BWR`・2,050.7 KB)
  - `docs/manual-steam.pdf` (`TR-THM01-STM`・2,046.1 KB)
  - `docs/manual-gtcc.pdf` (`TR-THM02-GTCC`・1,986.6 KB)
  - `docs/manual-hydro.pdf` (`TR-HYD01-PSH`・2,128.1 KB)
- **アプリ内マニュアル＆ドキュメント結線**:
  - `js/manuals.js`・`css/manual.css`: `BASE_PREFIX` によるルート／サブディレクトリ(`{pwr,bwr,steam,gtcc,hydro}/`)両対応の相対パス解決と、`LIST` 全6号機への `pdf` 定義、日英対応のアーカイブ調 `PDF 運転技術規程 PDF（全12頁・図解版）` リンクボタン(`.man-pdf`・`target="_blank" rel="noopener"`・モーダル Tab フォーカストラップ対応)を追加。
  - `docs/MANUAL.md`・`web/power-sim/README.md`: 全6号機 PDF へのリンク表・ディレクトリ構成・説明を追記。
- **検証**: 全 JS 構文検査・1ファイル1ドット規則・全6 PDF の `%PDF-` ヘッダおよび厳密 12 頁検証(72/72 頁オーバーフロー 0・目視確認済み)。Playwright でメニュー「運転マニュアル」タブ(日英切替・390×844 モバイル横はみ出し 0px)および全6プラント `#simbar` モーダルから全6 PDF への HTTP 200 取得・キーボード Tab フォーカス・Escape 閉鎖・コンソール/CSP エラー 0 を確認し、画面スクリーンショットを目視確認。

### 2026-12-07 / Claude / 発電所シミュレータ: 7 セグの表示窓に鋼板のベゼル(案 1)
- ユーザーが案 1(鋼板を曲げた枠・つや消しの濃い灰・四隅のねじ)を採用。「枠と数字がかぶっているので気をつけて」。
- 共通の `css/bezel.css` と `js/bezel.js` を全号機(rbmk.html と 2〜6号機)で読み込む。対象は `.win/.dwin/.hwin/.dig/#hdr .hval/#clock/.kpi .k .kv`(`bezel.js` が `.bz` を付ける)。
- 枠は窓の箱の中に描く(左 3px・上下 2.5px、外に 1px の黒い縁)。盤の部品の大きさ・並びは変えない。単位はガラスの外: 枠の右の面(単位の左 1px から窓の右端まで、`--bz-r`)に白で印刷し、面のまん中に置く(`--bz-ux`)。長い単位(MWd/kg など)は面に入る大きさに縮める(`--bz-uf`)。値が変わるたびに単位の要素を作り直す窓があるので、どれも窓の変数で付ける。
- 数字(消えている桁の 8 も)が枠にかかっていた窓を直した: 1号機 SKALA の列の幅(名前の列 74/72px、反応度の窓の右の余白 5px)、GTCC の気温(3 桁・単位の幅 16px)と効率(3 桁)、揚水の有効落差(4 桁)・運転台数(2 桁)・指令(幅 90px)、BWR の APRM(4 桁)、汽力の評価の窓・操作の窓(単位の前を 3px)。
- 試験: 全号機・1号機の全タブ・日英で、数字の箱が枠の内側から 1px 以上離れていること、単位の字が面の中にあることを数えて 0 件。

### 2026-12-06 / Claude / 発電所シミュレータ 2〜6号機: ボタン・文字・計器を 1号機の主操作盤と同じに・1号機の丸い計器も dial.js に
- ユーザーの指示「他全てのアナログメータも主操作盤のに統一する。今後追加する場合も同様(ボタン、文字、メータ全て)」「他の号機のボタン、メータも変えて」。CLAUDE.md に決まりを足した。
- 共通の `css/panel-std.css` と `js/panel-std.js`。各号機のページは `<body class="… ppstd">` と、盤の所に `class="pps-scope"`(PWR `#mainTab`、BWR `#mainView`・`#deskRow`、汽力 `#main`、GTCC `#mainView`、揚水 `#viewMain`・`#desk`)を付けて読み込むだけ。今後の号機・盤も同じ付け方にする。
  - ボタン = 1号機の `panel-c.css` と同じ角形の照光押ボタン。キャップの色は字から決める(`panel-std.js`。〜起動=緑、〜停止・トリップ・スクラム・MFT・負荷遮断=赤、カバー=橙、〜確認=黄、ほか白)。`.on` / `.sel` / 中のランプが点いている時に中から光り、遷移中(`.on.blink`)はキャップがゆっくり点滅。引き伸ばさない(字に合った大きさ、行の中は 44px)。
  - 「名前・小さいランプ・ボタン 2 つ」の行は、ランプを見せずに写して光らせる(回る機器は「運転」の窓 + 起動は運転中・停止は止まっている間に光る。弁・遮断器は開/入・閉/切が光る)。惰性で回り下がる途中はランプに `dn` を付けて回り上がりと分ける。
  - 横長の指示計は 1号機と同じ(クリーム色 13px・上限は赤・下限は赤の斜線・黒い針 3×19px・目盛りの数字なし)。揚水の `.zone`(ラフ運転の領域)は意味が違うので元の斜線のまま。見出しは白い銘板、タグ番号は黄色、設備名・ボタンは銘板フォント。GTCC の条件の札(`.perm`)は決まった文字の窓に。
- 実際の状態を出していなかった所を直した: BWR の遮断器・MSIV・BPV・給水ポンプ・CRD ポンプ(ランプが常に消え=止まっている表示だった。給水ポンプの窓に 1 台分の流量も出す。`engine-bwr.js` が `bypassKgS` を出す)、汽力の誘引通風機・給水ポンプ A・主蒸気止め弁・給水加熱器・点火・タービン起動、GTCC の起動(「起動できる」の印だった → 回っている間に光る。通常停止で負荷を下げる間と惰性で回り下がる間は止める途中)、揚水の発電・揚水の起動・停止・入口弁。
- PWR のタービン発電機の欄が 24px のボタンで入らなかった → TG-1・遮断器、主蒸気弁・バイパス弁を 2 列に(`.oppair`)。
- 1号機のセルシン計(`app.js` の `dialSVG`)を `PPDial` で描くように、同期検定器(`rbmk-ui.js`)を `PPDial.syncFill`(同じケース・縁・文字板・ガラスで 1 周の目盛り)に。丸い計器は `js/dial.js` だけで描く。
- 7 セグのベゼルは、ユーザーに無骨な案を 4 つ見せて返事待ち(まだ入れていない)。

### 2026-12-06 / Claude / 発電所シミュレータ 1号機: ほかのタブのボタンも主操作盤と同じ仕様に・「主盤面」→「主操作盤」
- ユーザーの指示「主盤面以外のボタンは失格。主盤面で指定した仕様に変えること(詳細な仕様も含めてすべて)。主盤面は『主操作盤』として」。
- `css/panel-c.css` の決まり(角形の照光押ボタン・銘板フォント・銘板の見出し・状態の窓・押した時に 1px 沈むだけ・効かない時も見た目を変えない)を、`:is(#main-c,#view-fuel,#view-feed,#view-turb,#aux-c)` で炉心・燃料/給水・復水/タービン・復水器/記録・保守にも当てた。
- 見出しは銘板(`.mp`)。回る機器の小さいランプ → 主操作盤と同じ「運転」の窓(`.stat[data-s]`、点灯=運転/点滅=遷移中/消灯=停止)。起動=緑・停止=赤のキャップで、起動は運転中、停止は止まっている間に光る(`data-sl`、`rbmk-ui.js` の `S`)。弁・遮断器・脱塩器のランプは無くした(開・閉などのボタンが状態で光る)。燃料交換機の 待機/接続/抜取/装荷 は決まった文字の窓。
- 開・閉・起動・停止などのボタンと「運転」の窓は 44px にそろえた。英語の「閉」は SHUT(OPEN と同じ 4 字)。給水・復水、炉心・燃料のタブは列の幅の割合を変えた(タブ全体の大きさは同じ)。
- 「主盤面」は全号機で「主操作盤」(英語 MAIN CONTROL)。
- 系統図の名札(`.dgEq`)と、設定・保存の画面のボタンはそのまま。2〜6号機はまだ(ユーザーに確認中)。

### 2026-12-06 / Claude / 発電所シミュレータ: 止める途中も点滅(遷移中は点滅)・計器の針をなめらかに
- ユーザーの指示「起動中は点滅だが、停止中も点滅として。ほかの部分も同様。遷移中は点滅のイメージ」。ランプは 点灯=運転 / 点滅=回り上がり・惰性で回り下がり・途中の段階 / 消灯=停止。色は機器ごとに 1 色で変えない(故障した時の赤・白への切り替えをやめた。故障は警報で知らせる)。
- 1号機: `js/rbmk-bop.js` の `_spin` が、回る機器ごとの回転(`spd`、シミュレータの時刻で進む。主循環ポンプは engine.js と同じ 5/9 秒)を持つ。主盤面の状態の窓(`app.js` の `setStat`)と各タブの小さいランプ(`rbmk-ui.js` の `rl`)がこれで点滅する。潤滑油・制御油の圧力と循環水の流量も回転に合わせて上がり下がりする。
- 2〜6号機: 共通の `js/spin.js`(`PPSpin.lamp`)。PWR の RCP、BWR の再循環ポンプ(エンジンの回転)、汽力の押込通風機・パージ・昇速、GTCC のパージ・昇速のタイル、揚水の待機(惰性で回っている間)。`.lamp.blink` は `css/ind.css`(消えた時の色は各ページの `--lamp-off`)。
- 動かせない機器のランプがいつも消えていた(PWR の遮断器・主蒸気弁・充填ポンプなど、GTCC の潤滑油圧・燃料ガス弁など)→ 実際の状態を出す。PWR の回転数(いつも「---」)も出す。PWR のエンジンが蒸気ダンプの開き(`steamDumpFrac`)を出すようにした。
- 計器の針(`js/dial.js`)は値へ一気に飛ばず、時定数 0.35 秒で追う。全号機の計器が動くことを確かめた。
- 7 セグのベゼルは見本を作ってユーザーに確認中(まだ入れていない)。見本は表示窓の上に疑似要素で枠を描く方法(窓・盤の大きさは変わらない)。

### 2026-12-06 / Claude / 発電所シミュレータ: 2〜6号機(PWR・BWR・汽力・GTCC・揚水)も同じ決まりで直した
- ユーザーに「他の号機でも同じ事チェックした？」と聞かれ、1号機で直したのと同じことを全号機で確かめて直した。確かめる道具(作業用、リポジトリの外): 全部のボタンを押しながら、①文字が変わる所 ②名札の中で数字が変わる所 ③色・薄さが変わる所 ④動いた部品 を書き出す。日英のボタンの幅の比較と、はみ出しの検出も全号機で。
- 文字を書き換えていた表示 → 決まった文字の窓(`css/ind.css` に移して全号機で共用。RBMK も読む): PWR の運転の状態(低温停止/高温零出力/出力運転/炉心損傷)、BWR の運転の状態と SRV(開/全閉)、GTCC の遮断器(入/切)、揚水の号機の状態(発電/揚水/待機/孤立)。見れば分かる札は消した(汽力の段階・AUTO/MAN・給水の方式、GTCC の「状態」・AUTO/MAN、PWR の制御棒「手動」、警報の件数など)。
- 名札の中の数字(「熱出力 100 %」「引抜 45 %」「67 %」「3000 rpm」など)→ 決まった名札 + 7 セグの窓。
- 名前が変わるボタン → 変えない: カバー(PWR・BWR は字を「カバー」にして開くと光る/ランプが点く)、GTCC の「− 10 / − 1」→「−」「＋」(窓も負荷設定 MW と燃料指令 kg/s に分けた)、揚水の「自動/手動」「AFC 入/切」→ 光るだけ、汽力の「指令 600→450」→「指令 切替」。
- 色が変わるランプ・数字 → 変えない: PWR の TG ランプ(緑↔赤 → 運転中だけ緑)、BWR の 7 セグの数字の色(黄・赤)、揚水の号機ランプ(4 色)と再並列ボタンの色(→ ボタンの中のランプ)。
- 薄くする指定を全部消した(つながっていない警報窓・指示計・評価の窓・計器・押せないボタン・確認した警報)。BWR の警報窓は、確認前=点滅、確認後=点きっぱなし(前は確認すると半透明になった)。ランプ試験ではつながっていない窓も点く。
- 7 セグ: 各ページの中の 7 セグ(seg.js の写し)にも桁数固定を入れた。「---」も文字ではなく真ん中の横棒の桁で出し、数字の時と同じ幅にした(seg.js も)。値が長くなる窓には `data-cells`(揚水の指令差、RBMK の反応度・LOG N)。
- 丸い計器: RBMK のセルシン計と同じ細かい作りを `js/dial.js`(`PPDial.fill` / `PPDial.set`)にして、PWR(制御群 D・停止群・一次圧力)、BWR(棒位置 3 個。canvas から置き換え)、GTCC(回転数・GT 出力・排ガス温度)に使った。PWR の停止群は薄い「---」だったのを、針で示す(トリップで 0)。
- 日英: 英語の時だけボタンの字を小さくする指定を消し、列・窓の幅は両方の言葉で同じ値にした(`html[lang=en]` → `html[lang]`)。盤の 3 列は `minmax(0,…fr)` にして、中身の長さで列の幅が変わらないようにした。`lang-lock.js` は、元の日本語が分からない文字を英→日の表(`I18N_REV`)で引く。「データ」ボタンは最小幅を決めた。入らない英語は短くした(COLD SD・HOT ZERO・STBY・ISOL・PUMP-TURB・PRESS SET・SEP PRESS など)。

### 2026-12-06 / Claude / 発電所シミュレータ: 実物どおりに動かす(文字・色を変えない、7 セグの幅を固定、日英でボタンの大きさを変えない)・警報の音を項目ごとに・計器を作り直し
- ユーザーの指示「物理的にあり得ない挙動はすべてダメ」「リアルなシミュレータ」: 
  - 状態の窓(ポンプ・ECCS)は文字を「運転」に固定。点灯=運転・ゆっくり点滅=始動中・消灯=停止。故障しても文字も色も変えない(止まるので消灯。故障は警報で出す)。`app.js` の `setStat`。
  - 主蒸気弁「開/閉」・遮断器「投入/開放」・燃料交換機の中身「空/新燃料/使用済み」・右上の運転の状態(冷態停止/高温待機/出力運転)は、決まった文字の窓(`.ind`、`base.css`)を並べ、点く窓で示す。文字を書き換えない。
  - 効かないボタン(インターロック)は薄くしない。`disabled` をやめ `.nogo`(`aria-disabled`)にして、押すと沈んで音もするが何も起きない(`setNogo`、`rbmk-ui.js` の `data-dis`)。ほかの発電所も `simshell.css` の最後で薄くする指定を打ち消した。
  - 押している間に黄色・赤に光る、マウスを乗せると明るくなる、を止めた(`simshell.css`)。押すと沈むだけ。
  - 7 セグは桁数を決める(`seg.js` の `padCells`): 最初の値の桁 + 1(少なくとも 4 桁。`data-cells` で指定も可)。使わない桁は消えた 8。値の桁が変わってもまわりが動かない。`tools` は無いが、`scratchpad` の `move.js` 相当(操作の前後で全部品の位置を比べる)で確かめた。
- 日本語と英語でボタンの大きさを変えない: `js/lang-lock.js`(全発電所のページで読む)が、ボタンが初めて見えた時に日本語・英語の両方の文字で幅を測り、広い方を `min-width` にする。英語の時だけボタンを小さくする CSS は消した。入らない所は英語を短くした(MAN・GR A・TV など)。メニューは `menu.css` で幅を決めた。
- 設定: 「系統図タブを開く」を外した。燃料の減り→「燃焼計算 入/切」、故障→「故障模擬 入/切」。初期条件は縦に並べる。設定の外を押すと閉じる(その押した操作は盤に伝えない)。メニューの「系統図から開始」も外した。
- マルチ: 「一人で運転する（閉じる）」→「閉じる」。窓の外を押しても閉じる(入口・終了の窓。接続中の引き出しも)。
- 音: 警報は項目ごとに決まった音(`rbmk-sound.js` の `ALM`)。確認するかブザー止まで鳴り続け、出ている数だけ重なる。音が割れないよう全体に圧縮器。ポンプの起動・停止の音を小さく、回っている音(台数の平方根)を大きくして、間が小さくならないように。ボタンは押した瞬間に鳴らし(先に読み込む)、離した時に軽い音(`switch_0N_up.wav`、押した音から 0.07 秒以上あける)。メニューに戻るボタンは鳴らさない。ほかのタブを見ている間も鳴らし、模擬も進める(`app.js` の `setInterval`)。初期条件を読み直した時に変化の音を鳴らさない。
- 確認した警報が消えて再び出た時、確認済みのままで鳴らなかった → 消えた時に確認済みを外す。
- 棒位置のセルシン計を作り直した(`dialSVG`): 角形のケース・四隅のねじ・金属の縁・0.1/0.5/1 の目盛り・単位と精度の等級・先の細い針とおもり・軸の頭・ガラスの映り込み・0 点合わせのねじ。影はグラデーションだけ(filter は使わない)。
- 数字の枠: SKALA に古い行が残っていたのを消した。系統図の値の窓(R-401 など)は値と単位を分け、枠の幅をそろえた。タービンの値は 2 列 × 3 段に。ECCS の行は列をそろえた。
### 2026-12-06 / Claude / 発電所シミュレータ 1号機: 音を入れた・数字の枠をそろえた・読み込み直後に小さく見える不具合・ボタンの字の選択
- 音(確定した 46 本、`web/power-sim/sound/`): `js/rbmk-sound.js` の `RbmkSound.update(s,bs,info)` を `app.js` の描画ごとに呼ぶ。鳴らす所: ボタンを押す(押しボタンの音)、遮断器・ポンプの入/切、ディーゼル起動、弁(ECCS・ダンプ・主蒸気弁)が開く、安全弁(8.3 MPa 超)、制御棒が動いている間だけ駆動の音(始め→伸ばす分→終わり。終わりは元の真ん中+止まる音)、AZ-5 中の重い警報、新しい警報(ピピ→確認かブザー止までベル)、断られた操作(`flash()`)、警報の試験。背景: 機械室・主循環ポンプの数・発電機の回転・変圧器の出力・見ている画面(給水=水の音、タービン=機械)。設定に「音 切/小/中/大」(`localStorage` の `pps-rbmk-snd`)。`?sndlog=1` で鳴らした記録が `window.__sndLog` に残る。
- 押しボタンの音 4 本は、最初の無音(63〜306 ms)を切って wav にした(押してから遅れて聞こえたため)。
- SKALA の数字と、タービンの行の数字を `.kvg`(表の形)にして、枠の幅をそろえた。炉心の図の下に出ている値(ORM・Xe・周期)は SKALA から外した。
- 読み込んだ直後の一瞬、盤が小さく見えた: `js/viewport.js` で読み込みの最初に `fit()` を呼び、合わせ終わるまで(`html.vp-ready` が付くまで、最長 1.5 秒)盤を隠す(`css/simshell.css`)。
- ボタンの字をドラッグで選べないように(`user-select:none`。`base.css`・`simshell.css`・`menu.css`)。
### 2026-12-06 / Claude / 発電所シミュレータ: メニューに「ライセンス」の見出しを足した(音 16 本・フォント 2 本の出どころと使用条件)
- ユーザーの指示(「参照元のリンクを貼るので、メニューにライセンスボタンを置いて、その中に表示しといて」)。
- `index.html` に `#tabLic`(4 つ目の見出し)と `#viewLic`(`#licBody`)。`js/menu.js` の `LIC`・`LIC_SOUNDS`・`LIC_FONTS` と `renderLicense()` で、日本語と英語の表を出す。`css/menu.css` に `.lic-t` など。スマホは見出し 4 つを 2 列 × 2 段に、表は 1 件ずつの箱にした。
- 使用条件は各ページで確かめた: CC0 が 10 本、CC BY 4.0 が 4 本(FreqMan・beerbelly38・Sounds of Changes の 2 録音者)、Sampling+ 1.0 が 2 本(Rfriend・jackstrebor)。CC BY と Sampling+ は作者名の表示が要るので、表を消さない。音を加工したこと(切り出し・雑音除去・音量調整)も表の下に書いた(CC BY の決まり)。
- ユーザーの指示「全部クレジット付けてね」: CC0 の音も含めて 16 本すべてに作者を書く(表示の決まりが無い音も省かない)。同じ内容を `web/power-sim/CREDITS.md` にも置いた。音を足す・外す時は、`LIC_SOUNDS` と `CREDITS.md` の両方を直す。
- 音そのものはまだアプリに入っていない(試聴用のページで選んでもらい、46 本で確定した。切り出しの道具は作業用の場所にあり、リポジトリには入れていない)。音を入れる時、表の「使う所」と合わせる。

### 2026-12-06 / Claude / 発電所シミュレータ: 押すとボタンが増える・名前が変わる所をなくした。初期倍率と立場を消した。メニューのボタンの字を銘板フォントに
- ユーザーの指示(「初期倍率は消す」「トラブルを押したらボタンが現れるのは NG。現実でボタンが湧いてくることはない。他にもないかチェック」「ボタンの中央から字がずれている」「フォントもダメ」「立場もダメ。マルチプレイのみで選べるように。ロールに」)。
- **決まり(今後も)**: 盤・メニューのボタンは、押しても**増えない・消えない・名前が変わらない**。使えない時は消灯・押せない(字を薄く)にする。状態は光るかどうかで出す。
- メニュー(`js/menu.js`):
  - 初期倍率の行を消した。起動はいつも ×5(`LAUNCH_SCALE`)で、速さは盤面の速さボタンで変える。
  - 難易度の行はいつも出し、ランダムの時だけ押せて光る。
  - 立場(運転員〜所長)の行を消した。役割を選ぶのはマルチプレイのロビーの「ロール」(当直長・原子炉操作員…)だけ。ロビーの選ぶ所に「ロール」の名前を付けた(`js/multiplayer.js`)。ひとりの時は `?role=` を付けない(いつも運転員。app.js は古い URL のために受け付けは残す)。マニュアル(`js/manuals.js`・`docs/MANUAL.md`)の立場の説明も消した。
  - 「マルチ (非対応)」と名前を変えていたのをやめ、いつも「マルチプレイ」(使えない号機では押せない)。
  - 説明の 1 行(`.cfg-note`)はいつも同じ所に置く(中身だけ変わる)。初期条件の表は空いた行を足していつも 4 行(号機で 3 と 4 がある)。
- 主盤面(`rbmk.html`・`js/app.js`): 「カバー 開/閉」→ 名前は「カバー」のまま、開いている間だけ光る。熱出力補正の「入/切」が 1 つのボタンで名前が変わっていた → 「入」「切」の 2 つ(今の方が光る。炉心・燃料のタブと同じ)。行に収めるため 1 字のボタン(出力設定の －＋ と 入 切)は幅 30px に。
- 字: メニューのボタンも主盤面と同じ銘板フォント(`Power Panel Meiban`・太字を作らせない)にした。字の上下のずれを画素で測ってボタンの余白を直した(メニューは下 1px、主盤面は下 1px・英語は 0)。今は日本語・英語とも、字の中心とキャップの中心の差は 1px 以内。
- 調べたこと: 全部のボタンを順に押して、増える・消える・名前が変わる物を探す道具で、メニュー(号機選択・マニュアル・マルチ)と 1号機の 6 つのタブを確かめた。
- 続き(ユーザーの指示「ずっと直せと言っている」。画面の上の物も例外にしない):
  - 系統図の設備詳細の窓(押すと開き、設備ごとに違う操作ボタンが出ていた)→ **右下にいつも出ている値だけの窓**にした(`js/app.js` の `selectFP`・`updateFP`、`rbmk.html` の `#fpPanel`、`css/base.css`)。開け閉め・× ボタン・操作ボタンは無し。名札を押すとその設備の値に替わり、押した名札が光る。行は 4 行にそろえる。操作は主盤面などのタブで行う。
  - 記録・保守の現場報告(行ごとに「自分で直す/業者に頼む」が出ていた)→ 2 つのボタンを**表の上にいつも置く**。選んだ行(選ばなければ一番新しい未対応の報告)に効き、相手が無ければ押せない(`js/rbmk-ui.js`)。表は高さを決めて中だけ送るので、下の「修理・交換」のボタンも動かない。
  - その後、同じ道具で 6 つのタブとも、増える・消える・名前が変わる物は 0。
- 故障: 立場を消すと、ひとりの時は運転員だけになり、運転員は故障 0 の決まりだったので、設定(歯車)の「故障 起きる」が効かなくなった → ユーザーの指示「いいように直して」で、`ROLES.op.faultsPerHour` を 0.5(模擬時間 2 時間に 1 回ほど)にした。「起きない」なら 0。マニュアルにも書いた。`tools/test_bop_rated.js`・`test_bop_coldstart.js` は結果が毎回同じになるよう `malfunctions:false` で作る(試すと 4 時間×5 回で、起きる 11 件・起きない 0 件)。
- 確かめたこと: はみ出し・重なり 0(主盤面とメニュー、日本語・英語、メニューはスマホ幅も)。`tools/test_bop_*.js` 3 本が通る。起動の URL(`?ic=rated&scale=5&trouble=random&tdiff=3`)。マルチのロビーに「ロール」が出る。Edge は未確認。

### 2026-12-06 / Claude / 発電所シミュレータの1号機 RBMK の主盤面とメニューで、押せる物(ボタン)と表示を一目で分けた
- ユーザーの指示(「警報装置も制御盤みたいに。ボタンと警報・表示が混ざるので一目で分かるように」)。見本を何回か作り直して決めた: 見本の道具と画像は `docs/mockups/power-sim-panel-style/`(`shoot.js`・`shoot-menu.js`)。
- 決まった形(ユーザーが写真で示した、照光式押しボタン): **ボタン = 盤から少し出っ張った黒い枠に、色の付いた四角いキャップ。字はキャップに書く(黒い字)。動いている/選んでいる時はキャップが光る**(消えている時はくすんだ色)。色は白(ふつう)・緑 gn(起動・運転開始)・赤 rd(停止・AZ-5)・橙 am(カバー)・黄 ye(確認・運転マニュアル)。**表示 = 盤に埋め込んだ窓・ランプ**(出っ張りも黒い枠の台も無い)。
  - ユーザーに断られた形: 丸いボタン(字は上の名札)・つまみの選択スイッチ(「つまみ系は消して」)・ボタンの上の表示ランプ(「上のランプいらない。ボタン光らせたらいい」)・横に伸ばした表示(「無駄に横長」)。
- 主盤面(`css/panel-c.css`): ボタンは全部 24px の高さ(AZ-5 の箱は 34px)で、伸ばさず間をあけて並べ、行の中は中央でそろえる。状態の窓(運転/始動中/停止/故障)も 24px の埋め込みの窓。警報窓は 6 列 × 2 段の 66×44px の乳白の窓で、字は空白で 2 行に分ける(`word-spacing` で。英語も同じ)。消えている時は灰色、出たら橙(AZ-5 作動・炉心損傷・出力高は赤)、確認までは速く点滅。
- **AZ-5 の箱を右の列から真ん中の列の警報の下へ移した**(`rbmk.html`)。右の列の部品に間をあけるため。その分、記録計が低くなった。記録計は高さが変わっても描き直すようにした(`js/app.js` の `drawTrend` は前は幅しか見ていなかった)。
- メニュー(`css/menu.css`): 上のタブ・言語・起動設定・運転開始・既定に戻す・運転マニュアル・マニュアルの「この号機を起動」を同じボタンに。「系統図・トラブル対応・マルチプレイ対応」はランプ + 字、号機の札・初期条件の左の丸は選んでいる物のランプにした(札・行を押して選ぶのは前と同じ)。マニュアルの中の `man-tab` などは変えていない。
- 英語とスマホ(縦に並べた表示)は、ボタンの左右の余白と間を少し詰めて行に収める。スマホでは警報窓を幅に合わせて 6 等分。それでも入らない所(英語・360px 幅の一部の行)だけ折り返す。
- 確かめたこと: 手元の Chromium で、主盤面(日本語・英語)とメニュー(号機選択・マルチプレイロビー・マニュアル、日本語・英語・スマホ幅)で、ボタン・窓・字の重なりと枠からのはみ出しを測って 0 件。スマホの主盤面のはみ出しは前より減った(英語の「CLOSED」は前からはみ出している)。キーボードの選択枠も出る。`tools/test_bop_*.js` は 3 本とも通る。Edge は未確認(`docs/CHECKLIST_PENDING.md` QP10)。

### 2026-12-06 / Claude / 発電所シミュレータの1号機 RBMK の主盤面を、実物の工業用制御盤に寄せた(自作の銘板フォント・角形の照光押ボタン)
- ユーザーの指示。設備の制御の仕組みと 7 セグの表示は変えていない。
- 銘板フォント `Power Panel Meiban v1`: Noto Sans JP Light(OFL)を下書きに、輪郭を起こし直した細い丸ゴシック(外角・内角・線端を丸める)。作る道具・原本(UFO を zip にした `.ufoz`)・OTF・見本の道具は `web/power-sim/tools/font/`(README あり)。Web 用は `fonts/PowerPanelMeiban-Regular-v1.woff2`。**主盤面(`#main-c`)の銘板・札・設備名・ボタン・警報の窓・状態の窓だけ**に使い、本文と 7 セグ(`.dig`・`.num`)には使わない。字の形を変えたら `-v1` を上げる。
- 照光押ボタン `css/panel-c.css`(`#main-c` の中だけ): 黒い細い枠の中に乳白のレンズ。点灯は `.on`、色は `data-lens`(gn/rd/am/ye、無しは白)。押している間はレンズの面と文字が 1px 沈むだけ。`simshell.css` の押下中のアンバー点灯・キーキャップの影はこの盤では打ち消してある。
- 点灯と状態の窓(運転/始動中/停止/故障)は `js/app.js` の `panelLamps` で、**押した時ではなくシミュレータの状態から毎フレーム**決める。主循環ポンプは `rbmk-bop.js` の `getState().mcp[i].run`(前の 1 歩で本当に回っていたか。表示用に足した)を使う。出口弁を開ける前は「始動中」、ディーゼルは回転数が上がるまで「始動中」。
- 押した時の音 `js/panel-click.js`: `#main-c` の `data-click-src` に**実物の押ボタンを録ったファイル**を書いた時だけ鳴る。今は空(入手できる実録の音が見つからなかったため。合成の音は使わない)。警報ブザーの音はもともと無い。
- 負荷設定の 500・1000 にも `demBtn` を付けた(前は 750 しか点灯しなかった)。英語で制御棒・タービン発電機の行がはみ出していたのも直した(英語の時だけ文字を少し小さく)。
- 確かめたこと: 手元の Chromium で、日本語・英語ともエラーなし・はみ出しなし。出口弁を開けたまま起動 → 失敗して「停止」のまま(運転は点かない)。出口弁を閉めて起動 → 始動中 → 出口弁を開けると運転。入口弁を閉めて壊す → 故障。キーボードの Enter/Space で押せて黄色の選択枠も出る。Edge・スマホは未確認(`docs/CHECKLIST_PENDING.md`)。

### 2026-12-06 / Claude / 発電所シミュレータの1号機 RBMK に、元のシミュレータに比べて足りなかった機能を全部足した
- ユーザーの指示「全部足して」。見本(`docs/mockups/power-sim-rbmk/`)の配置で本物の画面にした。タブは 主盤面 / 炉心・燃料 / 給水・復水 / タービン・復水器 / 系統図 / 記録・保守(前の「補助」)。
- 新しい `js/rbmk-bop.js`: 炉と分離器以外の系統(燃料の燃焼と運転中の交換・主循環ポンプの弁・給水と復水の流れ・脱気器・分離器水位の 1/3 要素と起動弁/主弁・ECCS の本当の注入・停止時冷却・炉ドレン・復水器の真空・主蒸気ダンプ・タービンの起動の手順・同期検定器と遮断器・HEPA・故障と修理・収支)。`engine.js` には `sim.ext` を通して効く所と `serialize()`/`restoreSimulator()` を足した。
- 新しい `js/rbmk-ui.js`: 増やした画面の表示(`data-v`・`data-l`・`data-o`・`data-m`・`data-dis` を付けた部品に値を入れる)、燃料の格子(押す・測定子を運ぶでチャンネルを選ぶ)、記録計の値を選ぶ所、同期検定器、現場報告。
- `js/app.js`: 毎回 `bop.step` → `sim.step`。制御棒の「自動」は `bop.rodAuto`(出力設定へ。反応度を見て引き抜く速さを抑える)。保存・読込(5 枠の localStorage `pps-rbmk-save-N` とファイル)。設定に「燃料の減り」「故障」。前の `ecc-toggle`・`scram-toggle` は消した(ECCS は主盤面の ECCS 盤、自動 SCRAM は炉心・燃料タブ)。
- メニュー(`js/menu.js`)の起動設定に「立場」(運転員/当直長/技師長/所長 → `?role=`)。最初のお金と故障の起きやすさが変わる。マルチプレイ(`js/multiplayer.js`)は新しい操作の権限(原子炉/タービン)と操作の名前を足し、スナップショットに `bop` を入れた。英語(`js/i18n.js`)・マニュアル(`js/manuals.js`・`docs/MANUAL.md`)も直した。
- 確かめたこと: `node tools/test_bop_rated.js`(定格と低出力で 1 時間安定)・`test_bop_coldstart.js`(冷態からボタンだけで定格まで。トリップなし)・`test_bop_ops.js`(修理・燃料交換・保存と読込)。手元の Chromium で全タブを開いてエラーなし、英語表示、ゲストの表示(スナップショットから)。Edge・スマホ・本当のマルチプレイは未確認(`docs/CHECKLIST_PENDING.md` に足した)。公開はしていない。

### 2026-12-06 / Claude / 発電所シミュレータの1号機 RBMK から盤面スタイル B(原作風)も削除
- ユーザーの指示。盤面は C 操作盤だけになり、メニューと設定のスタイルの選び方も消した。触ったファイル: `rbmk.html`・`js/app.js`・`js/menu.js`・`js/i18n.js`・`js/manuals.js`・`css/base.css`・`css/simshell.css`・`css/skin-b.css`(削除)・`README.md`。

### 2026-12-06 / Claude / 発電所シミュレータの1号機 RBMK を元のシミュレータ(SimGenics rxmodel)と比べた
- 足りない機能の一覧を `web/power-sim/docs/COMPARE-original-rbmk.md` に書いた(ECCS が画面だけ・燃料交換・復水器・タービン起動・発電機の並列・保存/読込など)。コードは変えていない。
- 資料: 移植版 github.com/gdzx/chernobyl-simulator の説明書と画面の部品。simgenics.com はこの作業場所から開けなかった。

### 2026-12-06 / Antigravity / 発電所シミュレータ(`web/power-sim/`)アプリアイコン(くすんだ緑グレー×黄色・シンプル版)＆PWAマニフェスト追加
- **アイコン作成**: 小サイズ視認性を優先して枠線・ボルト等の細部を排し、くすんだ緑寄りグレー(`#45554a`→`#313d36`)背景に大きめの黄色トレフォイル(`#efc12b`)のみを配したシンプルな [icon.svg](web/power-sim/icon.svg) を作成。あわせてホーム画面・PWA 用フルブリード PNG([icon-192.png](web/power-sim/icon-192.png) / [icon-512.png](web/power-sim/icon-512.png))と [manifest.json](web/power-sim/manifest.json)(`theme_color: #313d36`)を追加(すべて1ファイル1ドット規則準拠)。
- **全7ページ結線**: `index.html`・`rbmk.html`・`{pwr,bwr,steam,gtcc,hydro}/index.html` の仮 `data:,` favicon を実アイコン(`icon.svg`・`icon-192.png`・`apple-touch-icon`・`manifest.json`・`theme-color`)へ差し替え、`web/power-sim/README.md` へ追記。
- **検証**: JSON/SVG/PNG サイズ検証・1ファイル1ドット規則・全7ページでアイコンおよびマニフェストの HTTP 200 取得＆CSP/コンソールエラー 0 を確認、16px〜380px および iOS/Android マスクのプレビューを目視確認。

### 2026-12-06 / Claude / 発電所シミュレータ(`web/power-sim/`)の1号機 RBMK から E DCS 画面を削除
- ユーザーの指示で、盤面スタイル E(近代DCS風)を消した。残るのは C 操作盤と B 原作の 2 つ。
- 触ったファイル: `rbmk.html`(`#main-e`・`#aux-e`・E ボタン・skin-e.css の読み込み)・`js/app.js`(E 専用の部品・トレンド・スライダー・STYLEMETA.e)・`js/menu.js`(E ボタン・文言)・`js/multiplayer.js`(`#rodSliderE` の操作)・`css/base.css`・`css/skin-b.css`・`css/skin-e.css`(削除)・`README.md`・`docs/DESIGN-multiplayer.md`。
- 前に E を選んで保存していた人は C で開く(保存した値が C/B 以外なら C にする)。`?style=e` で開いた時は無視して、保存したスタイル(なければ C)で開く。
- 確かめたこと: 手元の Chromium でメニューのスタイルのボタンが 2 つになったこと、`?style=c/b/e` で開いて画面のエラーが無いこと。

### 2026-12-06 / Antigravity / 発電所シミュレータ(`web/power-sim/`)トラブル設定の初期モード選択専用化＆盤面ガタつきバグ修正
- **トラブル設定の盤面排除・初期モード選択専用化**:
  - `rbmk.html`・`js/app.js`・`js/trouble-ui.js`: RBMK 盤面から `#tabTrouble`(`トラブル` タブ)と `#view-trouble`(トラブル注入・ログ・評価画面)を完全削除し、`trouble-ui.js` を盤面内 UI ゼロの URL パラメータ(`?trouble=random|scenario&tdiff=1..3`)起動専用ドライバへ刷新。
  - `js/menu.js`・`css/menu.css`: 初期メニューの `起動設定` へ `トラブル`(`なし` / `ランダム` / `シナリオ`)と `ランダム` 選択時の `難易度`(`Lv.1 小` / `Lv.2 中` / `Lv.3 大`)を追加(非 RBMK 号機では無効化、`既定に戻す`・`sessionStorage` 連動)。あわせて `.btn:hover` が `.btn.on` の濃緑背景を上書きしていた詳細度バグも修正。
  - `js/manuals.js`・`docs/MANUAL.md`・`web/power-sim/README.md`: トラブル訓練の案内を初期モード選択経由へ更新。
- **盤面全体のガタガタ揺れ(レイアウト振動)バグ修正**:
  - **原因**: `js/seg.js` および 2〜6 号機 HTML 内のインライン 7 セグレンダラが `MutationObserver` 通知を `requestAnimationFrame` で次フレームへ遅延させていたため、数値更新のたびに「1 フレームだけ生テキスト描画(縦横サイズ大) → 次フレームで SVG 7 セグ描画(縦横サイズ小)」が 20〜30Hz で往復し、RBMK B 盤面(最大 9px・70 要素)や汽力(最大 7.4px・24 要素)・BWR(19 要素)等で盤面全体が振動していた。さらに `align-items: baseline` と `border-box` 未考慮の `min-height` により `∞`／`---` と 7 セグ SVG 間で高さ差が発生していた。
  - **対策**: `js/seg.js` と全 5 号機(`{pwr,bwr,steam,gtcc,hydro}/index.html`)の `MutationObserver` を同一フレーム描画前のマイクロタスク同期変換(`onMut`・変更対象ノード限定＋`obs.takeRecords()`)へ変更し、`css/seg.css`・`css/base.css`・`css/simshell.css` で `.seg7` 中央揃え・デジタル表示窓の `align-items: center`＋`min-height: calc(1.35em + 6px)`・時計窓固定幅・BWR `.cw` の `flex: 1 1 0; min-width: 0` を統一。
- **検証**: 全 16 JS＋全 7 HTML 構文検査・1ファイル1ドット規則・トラブルシナリオ Node スモークテスト PASS。Playwright + Chrome で全 6 号機(RBMK C/B/E＋系統図＋2〜6 号機、1440×900 および 390×844 の計 20 ケース×50 フレーム連続計測)すべて **移動要素 0 件(0.00px)** を確認。メニュー起動→RBMK トラブル自動適用＆盤面内トラブル文言ゼロ確認、既存 QA-5 29/29 PASS、マニュアル 11/11 PASS(エラー 0)、スクリーンショット目視確認済み。

### 2026-12-06 / Antigravity / 発電所シミュレータ(`web/power-sim/`)号機別運転マニュアル作成＆全6機(1号機〜6号機)採番統一
- **全6機・1〜6号機採番統一**:
  - メニュー(`index.html`・`js/menu.js`・`css/menu.css`): 設備一覧バッジを `6 号機` → 配列長連動の `全6機`(`6 UNITS`)へ変更し、区分件数も動的算出へ統一。全6機へ連番 `unitNo: 1..6`(`1号機 RBMK-1000` / `2号機 PWR 4ループ` / `3号機 BWR-5/6` / `4号機 汽力火力 600MW` / `5号機 GTCC M701JAC` / `6号機 揚水式水力 1932MW`)を割り振り、サイドバー・中央ヘッダ・フッター・ロビー対象表記を統一。
  - 全6プラント画面(`rbmk.html`・`{pwr,bwr,steam,gtcc,hydro}/index.html`・`js/i18n.js`): `#simbar` 号機表示と `<title>` および英語訳を `1号機`〜`6号機` に統一(汽力盤面内の旧 `汽力 3号機` も `汽力 4号機` へ整合)。
- **号機別運転マニュアル(アプリ内＋Markdown)**:
  - `js/manuals.js`・`css/manual.css` を新設: 全6機それぞれに 7 章(概要・定格仕様 / 初期条件一覧 / 主要操作パネル / 冷態・待機からの立ち上げ手順 / 警報・自動トリップ実設定値 / 緊急時対応・復帰 / 運転のポイント)＋共通操作を日英バイリンガルで収録。将来 7 号機以降を追加する際は `LIST` 配列末尾に 1 件追加するだけでメニュー・全号機モーダルへ自動反映される構造。
  - メニューに `運転マニュアル` タブ(`#tabManual`・`#viewManual`)と選択中号機から直行できる `運転マニュアル` ボタン(`#btnOpenManual`)を追加(マニュアル上から `この号機を起動` で即起動可)。
  - `js/viewport.js`・`css/simshell.css`: 全6プラントの盤外 `#simbar` 右端へ `マニュアル`(`MANUAL`)ボタンを追加し、現在運転中の号機を初期選択したアクセス可能モーダル(`role="dialog"`・`aria-modal="true"`・号機切替タブ・`Escape` 閉鎖＋フォーカス復帰・Tab トラップ・日英即時同期)を盤面外オーバーレイで表示。
  - `docs/MANUAL.md`(1ドット命名)を同データから生成し、`web/power-sim/README.md` を更新。
- **検証**: 全 16 JS＋全 7 HTML 構文検査・1ファイル1ドット規則 PASS。既存 QA-5 回帰 29/29 PASS、新規マニュアル＆採番検証 11/11 PASS(ブラウザエラー 0・390×844 モバイル横はみ出し 0px・日英サイドバー見切れなし)、デスクトップ・モバイルの各スクリーンショットを目視確認。

### 2026-12-06 / Antigravity / 発電所シミュレータ(`web/power-sim/`)第5回検証統合版の全29件(D01–D04・C01–C05・B01–B04・A01–A16)一括修正
- **第5回新発見(D01–D04)**:
  - `D01`(`js/app.js`): RBMK 系統図の設備詳細パネル(`#fpPanel`)を `render()` ごとに数値セル(`#fpVal*`)だけ差分更新する `updateFP(s)` を追加し、系統図のライブ値と常時一致しつつ操作ボタンのフォーカスを維持。
  - `D02`(`js/menu.js`): 選択中号機カードの再クリック時に `icIdx`/倍率/スタイルを初期化せずそのまま維持。
  - `D03`(`js/menu.js`): マルチプレイロビーのエラー・公開ルーム案内文をキー(`mpErrKey`/`mpPubKey`)で保持し、言語切替時に入力値保持のまま即座に切替言語へ再描画。
  - `D04`(`js/app.js`・`rbmk.html`・`{bwr,steam,hydro}/index.html`): 丸め結果が 0 になる水位・指令差から `-0`/`+0`/`+-0` 符号を除去し無符号の `0` 表示へ統一。
- **第4回(C01–C05)**:
  - `C01`(`rbmk.html`・`js/app.js`): `#fpPanel` に `role="dialog"`・開時フォーカス移動・パネル内 Tab トラップ・`Escape` 閉鎖＋起動元設備ボタンへのフォーカス復帰・`#fpClose` の `aria-label="設備詳細を閉じる"` を実装。
  - `C02`(`rbmk.html`・`js/app.js`・`js/i18n.js`): `DS-1`〜`DS-4` に `data-eq-label` を付与し、`DS-1（DS-1〜4 共通値）`／`DS-1 (DS-1–4 Shared)` と押した号機＋共通値である旨を明示。
  - `C03`(`js/app.js`・`js/i18n.js`): RBMK 設備詳細の蒸気流量行を `蒸気流量`(`STEAM FLOW`)へ分離し、プラント切替の `汽力`(`STEAM`)との誤訳衝突を解消(あわせて RBMK `トラブル` タブの `TROUBLE` 訳を追加)。
  - `C04`(`js/viewport.js`・`css/simshell.css`・`{pwr,bwr,steam,gtcc,hydro}/index.html`): 5 単独プラントの記録計 canvas に `role="img"`・`aria-label`・`aria-describedby` と、時刻・系列・値・単位を表示する `[データ]` ポップオーバー表(空時は `記録なし`、`aria-live` なし、`Escape` 閉鎖・フォーカス復帰、言語切替即時同期)を実装。
  - `C05`(`steam/index.html`・`hydro/index.html`): 汽力・水力の設定ポップアップで初期条件選択時にポップアップを閉じないよう統一(全 5 プラントで開いたままクリックした IC ボタンにフォーカス維持)。
- **第3回(B01–B04)**:
  - `B01`(`js/viewport.js`・`js/app.js`・`{pwr,bwr,steam,gtcc,hydro}/index.html`): 全 6 プラントの設定からの号機切替で `PPSShell.plantHref` により現在の模擬速度(`scale=0` 停止含む)を引き継ぎ。
  - `B02`/`A10`(`js/viewport.js`・`js/app.js`・`{pwr,bwr,steam,gtcc,hydro}/index.html`): IC・模擬速度・主盤面↔系統図タブ切替を `history.replaceState` で URL クエリへ同期し、再読込時に現在状態を維持。
  - `B03`(`js/viewport.js`・`js/app.js`・`{pwr,bwr,steam,gtcc,hydro}/index.html`): 全 6 プラントの模擬速度ボタングループへ `role="radiogroup"`/`role="radio"`/`aria-checked`、主盤面↔系統図タブへ `role="tablist"`/`role="tab"`/`aria-selected` を同期。
  - `B04`(`js/i18n.js`・`{pwr,bwr,steam,gtcc,hydro}/index.html`): i18n ウォーカーに `title`/`aria-label` 属性翻訳(`_attrOrig` WeakMap)を追加し、英語モードで `#menuBtn` の `title="MENU"` 等を往復翻訳。
- **第1〜2回(A01–A16)**:
  - `A01`/`A14`(`hydro/index.html`): 水力 `初期状態` ボタンで現在の模擬速度(`停止`/`×20` 等)を維持し、全履歴消去を行う `#recBtn` を `トレンド消去`(`CLEAR TREND`)へ改称。
  - `A02`/`A03`/`A04`/`A09`/`A12`/`A13`/`A15`(`index.html`・`css/menu.css`・`js/menu.js`): メニュー IC 表のネイティブラジオ化、再描画後のフォーカス復元(`data-fkey`)と ARIA 状態、上下キー号機切替の `#sideList` 限定、`sessionStorage`(`pps-menu-state-v1`)による号機別 IC/倍率/RBMK スキン保持＋`既定に戻す` ボタン、ロビーの可視 `<label>`/`aria-describedby`/`role="alert"`＋全角数字自動半角化、非 RBMK マルチ非対応のテキスト明示、RBMK スキン(`state.rbmkSkin`)独立保持を実装。
  - `A05`(`js/app.js`・`{pwr,bwr,steam,gtcc,hydro}/index.html`): 全 6 プラントで `ブザー止` を警報確認(`acked`/`unacked`)から分離し、消音後も未確認警報点滅を維持(新規警報発生でブザー復帰、`確認` で点滅停止)。
  - `A06`(`js/seg.js`・`css/seg.css`・`css/simshell.css`・`{pwr,bwr,steam,gtcc,hydro}/index.html`): インライン 7 セグ SVG の直前に視覚隠しテキスト `<span class="seg7sr" data-nolang="">` を併置し、SVG オーバーレイ `seg7layer` に `aria-hidden="true"` を付与してアクセシビリティツリー・コピーで実数値を保持。
  - `A07`(`rbmk.html`・`{pwr,bwr,steam,gtcc,hydro}/index.html`・`css/simshell.css`・`css/menu.css`・`js/viewport.js`): 全 6 プラントへ `<meta name="viewport">` 追加、860px 以下で縦積み通常サイズ(`sim-mobile`)＋`[全体盤面]`/`[拡大表示]` ワンタップ切替を実装(PC 861px 以上は従来フィット維持)。
  - `A08`(`steam/index.html`・`gtcc/index.html`): 上部帯の号機コードをメニューと統一(`THR-01`→`THM-01`、`THR-02`→`THM-02`)。
  - `A11`(`js/viewport.js`): 全 5 プラント設定ポップアップ＋RBMK 設定ドロワーへ `aria-expanded`/`aria-controls`/`Escape` 閉鎖＋フォーカス復帰を実装。
  - `A16`(`css/font.css`): `@font-face` を `font-display: swap` へ変更。
- **検証**: 全 15 JS＋全 7 HTML インラインスクリプトの構文検査・1ファイル1ドット規則・既存 Node 物理テスト 7 本すべて PASS。Playwright + Chrome で全 29 項目(D01–D04・C01–C05・B01–B04・A01–A16)の自動検証 29/29 PASS(ブラウザコンソール/ページエラー 0)、デスクトップ(1920×1080 / 1363×936)およびモバイル(390×844 / 800×360)の全スクリーンショットを目視確認。

### 2026-12-06 / Antigravity / 発電所シミュレータ(`web/power-sim/`)の7セグ縦棒修正・全画面自動フィット・時間倍率の盤外化・全6プラント完全コールドスタート・立体感＆押下フィードバック強化
- **7セグ縦棒比率の修正**(`js/seg.js`・`{pwr,bwr,steam,gtcc,hydro}/index.html`): 10×18 セルに対し線幅 1.9・縦棒長 7.10(直胴部 5.20、従来の約 2.8 倍)・45°マイター角隙間約 0.62 へ刷新し、縦棒が点に見える問題を全 6 プラント＋メニュー画面で解消。
- **画面余白の解消＆盤外シミュレータ帯**(`css/simshell.css`・`js/viewport.js`・`rbmk.html`・`{pwr,bwr,steam,gtcc,hydro}/index.html`・`css/base.css`・`js/app.js`・`js/multiplayer.js`・`js/i18n.js`):
  - 操作盤の外側上部にダークアルマイト帯 `#simbar`（`[◀ メニュー]`・号機銘板・`模擬速度 [停止][×1][×5][×20]`・`[マルチ]`(RBMK)・`[⚙ 設定]`）を新設し、各プラントの物理操作盤内にあった不自然な倍率ボタン・メニュー・設定ボタンを盤外へ完全移設。
  - `viewport.js` で画面比率に応じ操作盤ベース幅を 1280〜1600px へ可変適応しつつ均一フィットさせ、全 6 プラントの 3 列グリッドを比率(`fr`)化。1920×1080・1440×900 で画面占有率 100%、1920×950 で 95%×100%(スクロールバー 0・余白最小)を実現。メニュー画面(`css/menu.css`)の系統図も画面高さに追従。
  - `multiplayer.js` の共有カーソル座標を `clientWidth`/`clientHeight` 基準へ修正し、拡大縮小下でも座標ずれしないように対応。
- **全 6 プラント完全コールドスタート対応**:
  - `js/engine.js`(RBMK)・`js/plants/engine-bwr.js`(BWR): 35℃・0.101 MPa・0 MWe・ポンプ停止・TG トリップ・未臨界からの `cold_shutdown` 初期条件＋起動中性子源・顕熱昇温/沸騰加圧を追加。RBMK には `resetTurbine()`、BWR UI には冷態からの `RCP` 起動と `冷態停止` 状態表示を追加。`js/menu.js`・`rbmk.html`・`bwr/index.html` に冷態停止 IC を追加。
  - `js/plants/engine-pwr.js`(PWR): 起動時 Backward Euler 安定化ガード、起動中性子源、SG 伝熱・P-T 昇温圧力スケジュール(70℃以下 2.5 MPa→280℃で 15.51 MPa)・熱膨張抽出・低圧警報ゲートを整備し、60℃/2.5 MPa から定格(1047 MWe)まで到達可能に修正。
  - `js/plants/engine-steam.js`(汽力): 低圧域ボイドスリップ離脱(定格 18.6 MPa で恒等 1.0)・起動時自動ドラムブロー・0.5〜2.0 MPa 過熱器暖機バイパス・自動ミル段階投入・並列時最低負荷引受を追加し、冷態から 600 MW 到達可能に修正(既存膨脹テスト含む全 46 項目維持)。
  - `js/plants/engine-hydro.js`(水力): `standby` IC 初期回転数を 0 rpm 化(`hydroCal` 校正後に適用し往復効率 73.8% を維持)。
- **立体感の強化＆クリック中(`:active`)の色変化**(`css/simshell.css`・`css/menu.css`):
  - 元の配色・グラデーションを壊さない多層 `box-shadow` による金属ベベル・計器凹枠・ポリカ警報窓・ドームランプ・立体キーキャップ造形を全 6 プラント＋メニューへ適用。
  - ボタン押下中(`:active:not(:disabled)`)は通常ボタンが高視認アンバーゴールド発光＋沈み込み、非常停止/スクラム/AZ-5/TRIP 系赤ボタンは高輝度レッド発光＋沈み込みで明確に視認可能に。
- **検証**: 既存物理テスト 7 本＋新規 6 プラント完全コールドスタート起動テスト(`test-coldstart.mjs` 22 項目)の計 8 本すべて 100% PASS。Playwright + Chrome でメニュー＋全 6 プラント×3 解像度(1920×1080 / 1920×950 / 1440×900)＋RBMK スキン B/E＋全 6 プラント冷態起動＋7 セグ近接＋押下中色変化＋設定ポップアップ＋日英切替の 40 項目すべて PASS(エラー 0・HTTP 4xx/5xx 0)、全スクリーンショットを目視確認。

### 2026-12-06 / Claude / ほかの AI の試験「あそび箱59」第二弾(PC 版。新しい 52 件と戻り 3 件)
- 報告の項目を直した(`web/pc-firebase/`)。規則は変えていない。`sw.js` の `CACHE` を `asobipcfb-20261206-qa59b-1` に。
- **キーボード(B2-KEY-01)**: 対局中の矢印キーは `navMove` からゲームパッドの選択枠(`PADACT.commonAction`)へ回し、盤のマス・線・札にも枠を移す。Enter で押す。SVG の当たり判定は `tabindex=-1` を付けてフォーカスを移す(枠だけ移ってフォーカスが前のボタンに残り、Enter でそのボタンを押していた)。幅か高さが 0 の SVG の線(ドット＆ボックス)も候補にする。盤を描き直したら同じ部品(`data-i="5"` など)に枠を戻す(`PADACT.refocus`)。枠は `#boardwrap svg .gp-focus` で形をなぞる。Tab の順には盤の部品を入れていない。
- 中断・再開: 神経衰弱の 1 枚目・外れの 2 枚(`open1` を JSON に追加)、ポーカー・ジンラミー・ソリティアの選びかけ(`asobi-sel`)、ルドーの目(`asobi-ldie`)、バトルシップの並べかけ(`asobi-bsdraft`。**席ごとに分けて残す**。読み込み直した直後はもう一方の席が先に描かれて上書きしていた)と最近の砲撃(`asobi-bslog`)、ブラックジャックの結果のカットインを再生しない。
- 結果・見返し: 見返し中の Esc/戻るは結果へ。描き直しても見返しのまま。0 手の「やめる」に「続きから」の文を出さない。設定を閉じたら歯車へフォーカスを戻す。アバターの窓の中でキーの選択を保つ。成績に「交代で遊んだ対局は数えない」の注記。
- 盤・表示: クアルト標準盤の勝ち駒に金の輪(`winLine`)。ブロックスは置けずに飛ばした色を `lastAction.skipped` で出す。花札は同じ月の場札が 3 枚の時に場札を光らせて「合わせて取る」。チャイニーズチェッカーの連続ジャンプは跳べる穴をたどって折れる道筋で動かす(`ccJumpPath`)。チェッカーは時間切れの手の後に選択を捨てる(`app.js` の時間切れでも `sel=null`)。スパイダーの手詰まり、麻雀の交代での結果の欄、スピードの台札、七並べの A の位置、大富豪の 11 バック札・12 ボンバーの札、コヨーテの宣言、スカル(自分のドクロ)、たこ焼きの山の作り直し、ハゲタカ・豚のしっぽ・ババ抜き・ごいた・インカ・6 ニムト・ライアーズダイスの表示と演出軽減の時の公開。
- ルールの文(`js/rules-steps.js`。見本 `docs/mockups/rules-video/*` にも同じ直し): Oh, No! の「並べ替え」削除と宣言、チャイニーズの人数、ブロックスの回し方、クアルトの手番、6 ニムト、ライアーズダイス、チンチロリン、ヨット、ごいた、豚のしっぽ、たこ焼き。
- **`core/asobi-pc-core.mjs` を直接直した所**: 大富豪の `jback` と 12 ボンバーの札の名前(Kotlin `CardViews.kt` も直した)、神経衰弱の `open1`、Oh, No! の文(`Catalog.kt` も)。`jback`・`open1` は Kotlin の元が見つからず JS だけ。作り直す時は `docs/PORTING_TODO.md` を見る。
- 確かめた: Playwright(1366×768)でキーボードだけでドット＆ボックス・ヘックス・モリス・ウサギと猟犬・チェッカー(駒を選んで動かす)・ソリティアが打てる、クアルト標準盤の見返しの輪 4 つ、チャイニーズの折れるジャンプの途中の位置、バトルシップ後手 2 隻の読み込み直し、ポーカーの選択の読み込み直し、神経衰弱の再開、見返しの Esc、32 ゲームを開いて 3 手打ってエラー無し。node でブロックスの飛ばした色(3 局)、スカル・たこ焼き・コヨーテ・ごいたの局面。`tools/tests/test_*.mjs` 15 本。
- 確かめていない: Edge・Windows 実機、スマホ、花札の 3 枚取りの局面(配りを作れず、表示の文だけ)、ブロックスの知らせの見た目、Kotlin の作り直し。

### 2026-12-05 / Antigravity / 発電所シミュレータ(`web/power-sim/`)にトップメニュー画面(案 C: 教官卓型)と全 6 プラント復帰導線を本実装
- ユーザーの承認を得た案 C(訓練センター教官卓・明灰計器盤)でトップメニュー画面を本実装(`web/power-sim/index.html`・`css/menu.css`・`js/menu.js`)。厳格 CSP(`'unsafe-inline'`/`'unsafe-eval'` なし)・`Power Panel Maru v1`・実描画 7 セグメント SVG・日英切替(`pps-lang`)・直前プラント記憶(`pps-last-plant`)・マルチプレイロビータブ(`powersim/publicRooms` ライブ取得 / ローカル対応)を実装。
- 従来の RBMK 盤面を `web/power-sim/rbmk.html` へ分離し、全 6 プラント(`rbmk.html`・`{pwr,bwr,steam,gtcc,hydro}/index.html`)のヘッダに `メニュー` (`MENU`) ボタンを追加。設定内の RBMK 遷移先を `../rbmk.html` に更新。
- URL クエリ(`?ic=...&scale=...&style=...&view=diagram&mp=...`)による起動条件引き継ぎを `js/app.js`・`js/multiplayer.js`・他 5 プラント HTML に結線。
- `web/power-sim/README.md` のファイル構成を更新。
- 検証: 全 JS 構文検査・単一ドットファイル名検証、Playwright + Chrome でメニュー画面(全 6 プラント・日英・マルチロビー)＋全 6 プラントへの条件付き起動＆メニュー復帰往復＋マルチプレイ自動部屋作成でエラー 0 件・CSP 違反 0 件・HTTP 4xx/5xx 0 件、全スクリーンショットを目視確認。

### 2026-12-05 / Antigravity / 発電所シミュレータ(`web/power-sim/`)の配置・Power Panel Maru 適用・他プラント 5 種の本格エンジン結線＋エンジン不具合修正・マルチプレイセキュリティ強化
- 引き継ぎ ZIP (`power-sim/`) を GitHub Pages 公開ディレクトリに合わせて `web/power-sim/` へ配置。
- `Power Panel Maru v1` (`fonts/PowerPanelMaru-{Regular,Bold}-v1.woff2`・`OFL-PowerPanelMaru.txt`・`css/font.css`) を自己ホストで組み込み、RBMK および他 5 プラントへ適用(7 セグメント SVG レンダラは無変更で維持)。
- RBMK (`web/power-sim/index.html`・`css/base.css`・`js/app.js`・`js/i18n.js`) の設定に 6 プラント選択を追加。
- 他プラント 5 種 (`web/power-sim/{pwr,bwr,steam,gtcc,hydro}/index.html`・`REFERENCES.md`) を単体見本から取り込み、簡易モデルを廃止して `web/power-sim/js/plants/engine-*.js` に結線。
- 5 エンジンの不具合修正と UI 結線更新:
  - 水力(`engine-hydro.js`): 吸出し高さ `-55 m` で定格キャビテーション誤警報解消、`hydroCal` 定格点固定＋部分負荷初期 GV 二分探索、孤立時風損による自然減速(再並列可)、`setMode('generate')` 指令整合、揚水時全揚程(`Hgross+hLoss`)、初期値計算、`timeScale=0`。
  - GTCC(`engine-gtcc.js`): `shutdown()` の 0 MW 降下→正常解列・消火、パージ完了後のクランク維持(`crank`)、復水器冷却水熱容量の単位修正(`26.2 MW/K`→定格 `4.90 kPa`)、冷態 HRSG 圧力/温度(`0.101 MPa`/周囲温)、`resetGT`/`resetST`/`setIGVAuto` 追加、`timeScale=0`、盤面の復帰/STロール結線。
  - PWR(`engine-pwr.js`): `cold_shutdown` 圧力設定 2.5 MPa 保持、`hot_zero_power` `SG_PRESS_HIGH` 誤警報解消、`resetTurbine`/`setFeedFlow`＋`feedAuto` 露出、`timeScale=0`、盤面の給水弁 `−/＋`・`TG-1 起動` 結線。
  - BWR(`engine-bwr.js`): 自動給水 FF を `1.06` 余裕係数と整合(開始直後の +5.6% 出力スパイク解消)、`resetTurbine` 追加、`timeScale=0`、盤面の `TG-1 起動` 結線。
  - 汽力(`engine-steam.js`): 冷態ドラム水張り質量・非燃焼時 SH/RH 温度・非燃焼時 `O2_HIGH` 誤警報修正、`load80` 初期ガバナ開度・定格基準 `turbineCal`・初期 `grossMW`/水位計算、復水器冷却水熱容量単位修正(`83.7 MW/K`)、`resetMFT`/`stopFan`・`getState()` 露出拡充、`timeScale=0`、盤面の復帰結線。
- マルチプレイ基盤のセキュリティ強化(あそび箱 `web/pc-firebase/` 同水準):
  - `web/power-sim/js/multiplayer.js`: 公開ルーム一覧を `powersim/publicRooms/{roomId}` に分離(ホストが作成・人数変化・フェーズ変化時のみ最小サマリを同期、スナップショット/カーソル更新では書き込まない、旧 Rules 環境フォールバック付き)。`createRoom()` から `powersim/rooms` ルート全件読取を廃止し `crypto.getRandomValues`＋個別空き確認に変更。退出/解散時の `onDisconnect` キャンセル、`safeColor`/`safeName`/`SAFE_UID_RE`・座標範囲・文字数制限、`auth/unauthorized-domain` 明示エラーを追加。
  - `web/power-sim/js/firebase-config.js`: 専用 Firebase プロジェクト(`elecsim-921c5`, `asia-southeast1`)へ切替。
  - `web/power-sim/database-rules.json`: 本番用 RTDB Rules を新設(`powersim/rooms` ルート読取/書込禁止、`powersim/publicRooms` 公開一覧、`phase === 'playing'` 後の `role` 昇格禁止、`observer` の操作/チャット/メモ書込禁止、`color` の `#rrggbb` 検証、解散後ゾンビノード防止)。
  - `web/power-sim/index.html`: 厳格な CSP (`script-src 'self' https://www.gstatic.com`, `'unsafe-inline'`/`'unsafe-eval'` なし) を追加。
  - `web/power-sim/docs/DESIGN-multiplayer.md`: §3 のデータ構造と `publicRooms`・`database-rules.json` の説明を更新。
- 検証: 公式テスト 7 本(222 項目＋トラブル 29 項目)全 PASS＋不具合修正回帰テスト 33 項目全 PASS、RTDB Rules 検証 45 項目全 PASS、Playwright + Chrome で全 6 プラントのエラー 0 件・HTTP 4xx/5xx 0 件・フォント読込・6 プラント相互遷移・修正後 5 盤面、および RBMK の厳格 CSP 下での CSP 違反 0 件・Firebase `publicRooms` 同期/非ルート読取/XSS 無害化/解散・Local 2 タブ通信・`elecsim-921c5` 設定読込を目視＋自動確認。

### 2026-12-05 / Claude / ほかの AI の試験「あそび箱59」80 件(PC 版)
- 報告の 80 件を直した(`web/pc-firebase/`)。`sw.js` の `CACHE` を `asobipcfb-20261205-qa59-1` に。
- 保存: `js/state.js` の `store` は書く前に localStorage を読み直す(別タブの保存を消していた)。同じゲームの中断があると「スタート」で確かめる/11 本目で一番古い物を消す時も確かめる。`cfg()` を深い写しに(再戦で別の設定になった)。半角の `, | : ; =` を名前から外して全角に(`engName`)。
- 時計・交代: 残り時間を中断の記録と sessionStorage に残す。続きから・読み込み直しはだれの番でもまず交代の幕(`passResume`)。
- 入力: Enter の長押し(repeat)では確定しない・確かめる窓は「キャンセル」に選択。IME 中・名前入力中はショートカットを効かせない。窓が開いている間は割り当てキーも盤に届かない。キーの割り当ての重なり・Tab/Esc は取り消し。Ctrl/Alt/Shift 付きを区別。
- 演出: カットインを切った時に待ちの列を空にする。遅れて出る結果の窓は対局が変わったら出さない・設定の上に出さない。**「○○の番です」(soft)の帯は `cutting` を付けない**(帯の約 1 秒、盤が押せなかった。PC-C4-01 の追試で発見)。
- 続けて押す: 前の手の処理中と、前の人の手の動きの間は別の人の手にしない(`humanMoving`・`humanLast`。コネクトフォーの 2 連打)。スパイダーの配札も配り終わるまで次を配らない。
- CPU: 五目ならべ上級は自分の五を最優先、コネクトフォー上級は勝ち手→相手の即勝ちを止める手。**`core/asobi-pc-core.mjs` を直接直し、Kotlin(`Gomoku.kt`・`ConnectFour.kt`)にも同じ物を入れた。Kotlin の作り直しはこの環境では Gradle の取得が通らず未確認**。
- 盤: `pickOverlap` はソリティア・スパイダーの列とブロックスの候補では押した物をそのまま使う。ドラッグは、いちばん重なった置き場に置けない時は戻す(隣の列に入れない)。チェスにドラッグ(設定「駒の動かし方」)。リバーシの数は反転のアニメーションが終わってから。マインスイーパーのホイール拡大は並べ直しの前後で位置を合わせ、盤が枠より小さい間も動かせる。
- 表示・説明: ハーツは 3 枚選んだら他の札を押せない・ムーンをカットインで。ラミーキューブは山が無い時「パス」、出しかけの時は「戻して山から引く」と確かめる、同点の理由・人数ごとの山の枚数。インカの「同点1位」は遺物で分けた後。戦争は出している途中の戦の番号・山が尽きた戦数。ヨットのキープを再開でも戻す・役の欄をボタンに。スパイダーの手詰まりの案内・空き列の例外。仮置きの設定に使うゲーム名。
- 起動: `sw.js` は 404・5xx の時に保存した同じ版を返す。`boot.js` の復旧は「もう一度読み込む」を足し、消すのはこのアプリのキャッシュと登録だけ。
- 確かめた: Playwright(1366×768)でコネクトフォーの 2 連打(0→1 手、その後 2 手目も入る)・CPU 戦、チェスのドラッグ e2→e4、マインスイーパーのホイール 7 回(100/125/150%、端でないマスは同じマス)、ルールを閉じた後の選択、ヨットの Enter、ハーツの 4 枚目、ソリティアの札、戦争の戦数、起動ファイル 503/404 の時の起動。報告の CPU の 3 局面(node)。`tools/tests/test_*.mjs` 15 本。
- 確かめていない: Edge・Windows 実機、スマホ、ブロックスの報告の局面、ジンラミーの採点の窓の位置、Kotlin の作り直し、BOOT-02 の別アプリが残ること。

### 2026-12-05 / Antigravity / 最新本流(コネクトフォー・マンカラ・クアルト3D・QA3〜5)をセキュリティ修正ブランチへ統合・競合解消
- `origin/ccr-efc07031-6exjqs`(`38ba6a5` まで)の最新変更を取り込み、`sw.js`・`docs/CHECKLIST_PENDING.md`・`docs/PORTING_TODO.md` の競合を解消（本流の盤面・演出・QA修正はすべて保持し、セキュリティ修正・キック/BAN分離・CSP を維持）。
- `sw.js`: `CACHE` を `asobipcfb-20261205-security-ban-1` に更新し、新規セキュリティ用スクリプトと本流のコネクトフォー/マンカラ/クアルト3D素材をすべて同梱。
- 検証: 全変更/新規 JS・MJS の構文検査、Node テスト全件（マンカラ含む）、`test_net_security.mjs`、`test_security_hardening.py`（コネクトフォー・マンカラ・クアルト3D の厳格 CSP 下描画を含む）で再確認。

### 2026-12-05 / Codex / コネクトフォーの仮置き
- 仮置き中は別列のホバー表示を抑止。Chromiumで左端の列の仮置き、列の変更、確定を確認。

### 2026-12-05 / Codex / コネクトフォーの正面盤
- 承認済みの正面見本から木製盤と赤青のコマを描画し、対局の盤・仮置きに適用。着地音をマンカラの石を置く音に統一。

### 2026-12-05 / Claude / QA 5 回目(スマホ)の残り
- 文字と部品の大きさ(body の zoom)で `dvh` も拡大され、スマホの縦画面で盤の下が画面の外に出ていた。`app.css` の `Ndvh` はすべて `calc(N * var(--dvh,1dvh))` にし、`--dvh` = 1dvh ÷ 倍率を `render()` で設定。拡大中は `html.zoomed`: スマホの対局画面は盤の行に画面の 8 割を取り、はみ出した分は縦にスクロール(麻雀の手牌・ルドーのサイコロ・ブロックスのピース・コネクトフォーの下段)。新しく高さを書く時も `dvh` を直接使わない。
- 結果の窓(`.mbox.sheet`)は中でスクロールする(狭い縦画面のジンラミーの採点)。
- カットイン: 押すと閉じる。消えていく途中の帯と「○○の番です」(soft)は押しても後ろの盤に届く(`cutOn()` は soft を数えない。`turnPending` で止めない)。手番ごとに交代で交代の画面があるゲームは「○○の番です」を出さない(音だけ)。結果の欄は勝ち負けのカットインを出してから(`resultGate.cutPending`)。
- 神経衰弱: 外れた札・まためくれる札は「取った札」の印を付けない・外す(速くめくると押せない空欄が残った)。
- マインスイーパー: 長押しの後に止めるのは、その指を離した時のクリックだけ(新しく触れたら止めない)。落ち物: 縦に動き始めたら長押し(早送り)にしない。
- 結果の順位の自分の行の class を `me` → `mine`(スマホの `.me{order:2}` がかかって、自分が一番下に並んでいた)。大富豪の札の交換の表も同じ。
- 麻雀: 終局後の見返しの「CPU: ツモ和了」→ 和了した人の名前。ペグなどひとりで遊ぶゲームの勝ちの帯は「クリア」。コネクトフォーの後手は「青(後手)」(Kotlin `Catalog.kt` と mjs)。ヒット&ブロー: 決着後は両方の秘密の数を出し、数字のボタンと「考えています」を消す。碁の結果: 地・アゲハマ・コミの内訳(投了の時はアゲハマ)。

### 2026-12-05 / Claude / Oh, No! の札を案A に作り直し、特殊カードを動かす(ユーザーの選択)
- `js/art.js` の `ohCard` を案A(色ごとの印: 赤=炎・黄=星・緑=葉・青=しずく。数字は真ん中の窓、角は印だけ)に。中身は `ohFace(kind, ci, chosen, t)`(t = 場に着いてからの秒、省くと止まった絵)。
- 場に出た特殊カードは `ohAnimate` で札の中の絵が動く(`js/boards/table.js` の uno、`window.OHINFO` は `js/boards/cards.js`)。スキップ=印が次の人を飛び越える、リバース=矢印が裏返って逆に回る、+2=札がたたきつけられる、ワイルド・+4=選んだ色が真ん中から燃え広がる(SVG の mask と feTurbulence。CSS の filter は使わない)。
- カットインがかぶっている間は動きの時計を止め、動き終わるまで `A.anim` で次の手を待たせる。設定の「動きを減らす」では動かさない。
- 見本は `docs/mockups/ohno-redesign/`(スキップの別案 `skip-variants.*` も残したが、ユーザーは今の案を選んだ)。メニューのアイコン(`AR.uno`)は変えていない。
- sw.js の CACHE を `asobipcfb-20261205-ohno-1` に。

### 2026-12-05 / Claude / パクリスの NEXT・HOLD の駒の端が削れる・クアルトの赤い枠・Oh, No! の動きの見本
- パクリス: NEXT・HOLD の駒の箱 `.mini` に、`app.css` のメニュー用 `.mini`(角丸 8px・`overflow:hidden`)が効いて、端のブロックが削れていた。`css/falling.css` の `.fnext .mini` で打ち消した。**クラス名 `.mini` は app.css で使われているので、ゲームの部品に付ける時は注意**。
- クアルト: CPU が置き場の駒をつかむ時の赤い枠(`.aimring`)を出さない(`js/app.js` の `moveCpuCursor`。ユーザー: 不要)。
- Oh, No!: 特殊カードを動きで表す見本と、ワイルドで色を選ぶと札の真ん中から燃え広がって色が変わる見本(`docs/mockups/ohno-redesign/specials-anim.html`・`.mp4`)。燃える縁は SVG の mask と `feTurbulence`/`feDisplacementMap`(アプリに入れる時は CSS の filter を入れ子の svg に付けない。CLAUDE.md の Edge の記録)。
- sw.js の CACHE を `asobipcfb-20261205-nextq-1` に。

### 2026-12-05 / Claude / パクリス 4 人の並べ方・局ごとの結果の画面の見本(ユーザーの選択待ち)
- `docs/mockups/pakuris-4p/`(3 案)と `docs/mockups/round-result/`(ア・イ・ウ、大富豪で撮った)。アプリのコードは変えていない。
- Oh, No! の特殊カードの作り直し案は `docs/mockups/ohno-redesign/specials.html`。選ばれたら `js/art.js` の `ohCard` に入れる。

### 2026-12-05 / Claude / ごいたをルールどおりに直した(ユーザー指示)
- `core/games/goita.mjs`: 親(と全員パスで番が戻った人)は「1 枚伏せる(phase 'hide')→ 1 枚を表で攻める('attack')」の 2 枚出し。前は伏せた 1 枚がそのまま攻め駒になり、表で見えて、その駒で受けさせていた。受けた人は伏せずに攻める。伏せた駒は持ち主だけに見え、局の終わり(結果の画面)に表になる。王で攻められるのは、もう 1 枚の王が表で出た後・王を 2 枚持つ・最後の 1 枚の時だけ。CPU は伏せる駒を選ぶ(王は伏せない・多く持つ安い駒から)。120 試合で、止まらない・伏せが他人に見えない・受けは全部正しい駒、を確認。
- `js/boards/twelve.js`・`css/twelve.css`: 出した駒の下の字に「伏せ」(自分の伏せは薄く表で見せる)。8 枚まで出るので 4 列の格子で 2 段に、上端をそろえて名前の札に重ならないように。真ん中の「攻め」の札を少し下げた。手駒の台は 8 枚分の幅で固定(出すたびに縮んでいた)。伏せる番の案内「伏せる駒を選んでください」。
- ルール文(`rules-steps.js`)の攻め方・王・伏せる駒を書き直した。**ルール動画の 2 本目(攻める)は前の出し方のままなので、撮り直しが要る**。CACHE は `asobipcfb-20261205-goita-1`。

### 2026-12-04 / Claude / クアルトの動き・印・音、QA 5 回目(スマホ)の一部
- クアルト(`js/boards/quarto-scene.mjs`): 駒を運ぶ時間を 2.1〜2.45 秒 → 0.9〜1.05 秒。道筋を「真上に上げる → 一番高い駒(足の高さ `CLEAR_Y`=1.82)より上を横に運ぶ → 真下に下ろす」に変えた(前は弧が低く、横に動きながら上下するので背の高い駒を突き抜けた)。狙った所の印: 盤の穴は橙の太い輪と明るい円、置き場の駒は駒を持ち上げて橙に光らせる(材質を clone する時は木目の `onBeforeCompile` も写す)。
- 対局を出る時(`leavePlay`)に `transientAudio.clear()`(予約した音と鳴っている音を止める)。前はメニューに戻った後に駒の着地の音が鳴った。
- `.twelve-scene .anchor` はタップを通し、中身だけで受ける: ぶたのしっぽの輪は札を斜めに回すが枠は回らないので、隣の札の枠がタップを奪っていた。`js/app.js` の `pickOverlap` は、重なった札の中で押した点に一番近い中心の札を選ぶ。
- 碁の盤の下の金色の「降参」を消した(右の側板の降参だけ)。手番ごとに交代: 交代の画面が出るまでの間の入力を止める(`passWait`)。設定などを開いている間は Ctrl+Z(待った)を効かせない。

### 2026-12-04 / Claude / QA 4 回目の続き: 文字 150%・ルールの名前・リバーシの数
- 「文字と部品の大きさ」は `body` の `zoom`。`innerWidth`/`innerHeight`・`getBoundingClientRect` は zoom を掛けた後の値なので、盤の大きさを決める所では zoom で割る(`js/falling-match.js` の `sizesFor`、`js/mines.js` の `crisp`)。前は 125%・150% で落ち物の盤の底とマインスイーパーの上下が画面の外に出ていた。
- 使える高さ(innerHeight÷zoom)が 520 未満の時は `html.uitight`: マインスイーパーの操作の説明をたたみ、旗と時間の札を見出しの下へ、盤を歯車から離す。
- 麻雀の手牌 `.mjt.big` の最小を 34px→18px(狭い画面・150% で側板へはみ出していた)。
- スピード: A を 1 として数える。「AとKをつなぐ」は名前どおり K と A を切り替える(前は A と 2 を切り替えていた)。core の mjs と Kotlin `Speed.kt`。
- ブロックスの「デュオ」→「小さい盤 14×14 (2人で4色)」(市販のデュオとは違うため)。
- リバーシ: 石の数は裏返しが終わってから新しい数にする。
### 2026-12-04 / Codex / マンカラの採用効果音
- 添付MP3の落下音5本と横取り音3本を動きに合わせて再生。横取り音は一度の横取りにつき1回。PWAキャッシュとライセンス画面に追加。

### 2026-12-04 / Codex / マンカラの承認済み見本をFirebase版の対局に実装

- 真上から見た一枚板とガラス石を見本の描画から書き出し、対局の石配り・横取り・最後の回収に連動。PCでは横、スマホ縦では90度回転する。クリック・タップ・キーボード・CPUカーソルが同じ穴を指す。演出軽減、着地音、オフライン保存に対応。
- 描画は `js/boards/mancala.mjs`、移動経路は `mancala-motion.mjs`、素材は `assets/mancala/`。再開・待った・途中観戦では棋譜から石の色と位置を復元する。
- 石数3～6個、64局・3,237手で各穴の最終石数と着地をコアと照合。ChromiumでPC・スマホ幅の操作、CPUと待った、オフライン再開、テスト用メモリ通信で親・子・途中観戦を確認。[PC](docs/mockups/mancala/20261204-implementation/pc.png)・[スマホ幅](docs/mockups/mancala/20261204-implementation/mobile.png)。

### 2026-12-04 / Codex / マンカラの木製盤とガラス石の動作見本

- マンカラの盤と石を立体的に見せる依頼。参考画像2枚から、明るい一枚板と縦長の角丸穴を真上から描画。ガラス石の屈折、持ち上げ・配布・着地・横取りを既存の共通UI内で試作。PC幅とスマホ縦幅の静止画、音付き動画、再生用ソースを [保存見本](docs/mockups/mancala/20261204-carved/README.md) にまとめた。
- 本体コアで同じ棋譜の追加手番・横取り10個・最終両倉15対3を照合。PC幅とスマホ縦幅のブラウザで確認。本体への組み込み前の見本。

### 2026-12-04 / Claude / QA 4 回目(3 本の報告): 交代の目隠し・窓の外への入力・結果の食い違い
- 同じ PC で交代(`js/app.js` の `refresh`): 秘密のあるゲーム(`PASS_GATE`: 手札のあるカード・麻雀・ごいた・ガイスター・ライアーズダイスなど 22 本)は、前の人の手の動きを前の人の目で見せ終えて(0.7 秒以上・動き・カットインが済んでから)交代の画面で覆い、その後で次の人の盤を作る。前は次の人の手札が先に描かれていた。
- 窓(設定・ルール・確認)を開いている間: Tab はその窓の中だけを回る。閉じたら開いたボタン(歯車など)へ戻る。設定は開いたら「閉じる」に合わせる。落ち物(`js/falling-match.js`)はキーもゲームパッドも盤へ渡さない。
- ヨット(`js/boards/fix.js`): サイコロが回っている間は役の欄を押せない(0 点で確定していた)。
- 戦績(`recordStat`): 同じ対局は 1 回だけ。終局後の待ったで取り消す(`unrecordStat`)。
- ブラックジャックの総取り(`js/boards/table.js`): 勝ち負けの札は各席の精算(delta)で出す。ディーラーの席を描かない。
- 花札: 最後の局の後も場札・取り札・結果を残す(core の `deal` に前の局を渡す。Kotlin `Hanafuda.kt` も同じに直した)。終わった後の札は「N局目」のまま。
- 順位: 麻雀は同点を起家順で分ける(表も)。ごいたはチームの点と勝ち負けで出す。大富豪の身分は人数ごとの一覧 `titlesFor` を結果の窓と側板で共通にした(3 人の 2 位が側板だけ「富豪」だった)。
- ジンラミー: 最後のラウンドも札と点の窓を出し(「試合の結果へ」)、閉じてから勝ちのカットインと結果の欄を出す。

### 2026-12-04 / Claude / QA 3 回目: 交代の画面・持ち時間・バトルシップの沈没船・結果の欄の順番
- 交代の画面(ヒット＆ブロー・バトルシップの 2 人で交代): 前はシートだったので Esc・背景・ブラウザの戻るで閉じて次の人の秘密が見えた。今は `passGate`(`js/app.js`)が画面全体を覆い、`#app` を `inert` にし、盤の中身を空にする。「受け取った」以外では閉じない(Esc・戻る・Tab の外へは効かない)。
- 1 手の持ち時間(手元の対局 `startClock`): カットイン・駒の動き・シート・交代の画面の間は減らさない。0.1 秒ごとに、入力できる時間だけ引く。
- バトルシップ(`js/boards/nine.js`): アニメーション省略の時は撃った演出を出さず、すぐ盤に沈没船を描く。演出がある時も、演出が終わった後に盤を描き直して、最後に沈めた船を盤に残す。
- 結果の欄(`showResult`): 最後の手の動き → 勝ち負けのカットイン → 結果の欄、の順にした(`revealResult` が、動き・カットイン・その待ち行列が空くまで待つ)。前は決まった時間で出していたので、カットインと重なったり、速い設定で間が空いたりした。
- 結果の欄に「盤面を見返す」を足した。押すと欄が消えて盤が見え、下の「結果に戻る」で戻る(`.resultlayer.review`)。
### 2026-12-04 / Codex / クアルトの承認済み3D盤を対局画面に実装

- Firebase版のクアルトで、木目とくぼみのある盤、16種類の駒、駒立て、受け渡し台を立体表示。相手に渡す手と盤に置く手に合わせて同じ駒が移動し、着地すると影が寄る。盤をドラッグして視点を変えられる。
- タップ・クリック・キーボード・CPUカーソルの位置を盤面の投影に合わせた。縦画面では駒立てを盤の下に置く。演出軽減設定とWebGLを利用できない環境にも対応。3Dモジュールはクアルトに入る時に読み込み、PWAに同梱。
- Chromiumの1440×900と390×844で着手、CPU戦の待った、WebGL無効時の着手を確認。メモリ通信で親・子・途中観戦の局面一致を確認。オフラインで開始、ページ再読み込みで対局再開、4駒が並んで勝利するまで確認。追加12ゲームの規則、効果音、カーソルの回帰テストも合格。
- 保存した実装画面は [PC](docs/mockups/quarto/20261204-implementation/pc.png) と [スマホ幅](docs/mockups/quarto/20261204-implementation/mobile.png)。

### 2026-12-04 / Claude / QA の続き: ラウンドの結果を押すまで残す・コリドールの壁
- ジンラミー(`twelve.js` + `ginrummy.mjs` の `lastRoundResult.hands`)・ごいた(`goita.mjs` の `lastRoundResult.played/left/teamScores`)・花札(`table.js` `hana`、phase 3 の時)・テキサスポーカー(`table.js` `holdemResult`、street 4 の時。役名は画面側で 7 枚から計算)に、ラウンドの結果のダイアログを足した。押すまで次へ進まない(ひとりの時は `modalPause` で CPU が待つ)。ジンラミーのルール文の「結果の画面は出ない」も直した。
- コリドール: 中級の CPU も壁を使う(効き目が 2 手以上か、相手がゴールまで 2 手以内の時)。
- 麻雀: テンパイの人がいない流局は「全員ノーテン」と出す(点の移動はコアどおり正しい)。「試合結果へ」が遅いのは、カットイン中の手を捨てていた件(前の記録)と同じ原因とみる。
- スピードの CPU の速さは初級 1.7 秒・中級 1.2 秒・上級 0.8 秒に 1 枚で、まとめて出すのは再現せず(裏のタブで溜まっていた件の可能性)。

### 2026-12-04 / Claude / ほかの AI の試験(QA)の指摘を直した
- 終局後の待った: 降参・時間切れで終わった対局は、結果の画面・側板の「待った」で戻れない(`app.js` `endUndoOk`)。
- 大富豪の献上: コアは交換していたが見えていなかった。`asobi-pc-core.mjs` の大富豪に `dfEx`(誰から誰へ何の札)を足し、`table.js` で回の始めに「札の交換」(ひとり)/カットイン(通信)を出す。**[PC 版] Kotlin 未反映**(`Daifugo.kt` に同じ物を足してから作り直すこと)。
- 麻雀の流局後に止まる: カットイン中の手を捨てていたため、ダイアログのボタンで閉じた直後の手はカットインが終わるのを待って打つ(`humanMove` の `sheetClosedAt`)。
- 戦争(`core/games/war.mjs`): 前の勝負の札を先手の時しか片付けず、後手から出すと前の札と比べて勝手に進み・逆に数えていた → いつも片付け、次の勝負も先手から。26戦勝負は山札が尽きた時も獲得枚数で決める。獲得札を山札に戻す時は混ぜる(逆順だけで同じ並びが繰り返した)。
- ジンラミー: 捨て札から取った札は同じ番に捨てられない(`tookDiscard`)。
- ライアーズダイスの「宣言が下がる」は 1 のワイルドのルールどおり(不具合ではない)。ルール文に例を足した。
- ヒット&ブロー/バトルシップの「手番ごとに交代」: 人が替わる時に盤を隠し「○○ に交代」→準備OK(`app.js` `passGate`)。
- ポーカー: 次のゲームが配られた時に前の勝負の CPU の手札を卓に出していた(新しい手札と同じ札が 2 枚)。卓は裏向きにし、"prev"・"prevWin" で渡して「Nゲーム目の結果」の画面で見せる。**[PC 版] Kotlin 未反映**(`CardViews.kt`)。
- チャイニーズチェッカー: 2 人の時に降参できる(`Session.kt` の RESIGN_GAMES と mjs の同じ所)。3 人以上はコアが降参に対応していない。
- `munage.js`: 音の部品が読めなくても止まらない。コネクトフォーのルール文「黄」→「青」。
- 将棋・5五将棋: 取られた駒が飛ぶ絵(`.kfly`)を、次の手の描画・動きの取り消しで必ず消す(「取った駒が盤に残る」は再現できず、残りうる所を塞いだ)。
- チェスの「待った で盤が壊れる・CPU の反則」: コア(13 万手の形の検査、待ったの前後の一致)・画面(待ったを混ぜた自動対局で駒の位置を照合)とも再現せず。直していない。

### 2026-12-03〜04 / Antigravity / セキュリティ診断・修正一式・Firebase Rules・BAN機能追加（見た目・アニメーション・規則は不変）
- 報告書・Firebase 設定手順書: `docs/SECURITY_AUDIT_FIX_REPORT_20261203.md`、本番用 RTDB ルール: `web/pc-firebase/database.rules.json`。
- XSS・入力検証修正: `js/boards/games1.js`(`pair`)・`js/boards/basic.js`(`shogi`)・`js/boards/games2.js`(`cardsRender`)の HTML エスケープ、`js/slide.js`・`js/mines.js`・`js/mine-versus.js`・`js/poet-cards.js`・`js/munage.js`・`js/falling-match.js` のリモート数値/コード検証、`js/app.js`(`esc` に `'` 追加、`rcurHtml` の id/color 検証、`cropModal` 画像 URL 検証)、`js/art.js`(`safeLocalPhoto`、`cutin`/`fxRun` エスケープ)。
- 通信・人狼・Firebase 強化とキック/BAN 分離: `js/online.js`(UID 形式検証、表示名/ワイヤプロトコル区切り文字サニタイズ、ゲスト `HELLO|` 拒否、プレイヤー管理メニューとメンバー一覧に「BAN」ボタン＋確認ダイアログ「キャンセル / OK」追加)、`js/wolf.js`(`hostUid` 保持によるホスト交代後の投票暗号化先修正、公開鍵検証・更新上限、部屋チャット無効連動)、`js/net.js`(CSPRNG 4 桁ルームコード、公開一覧用 `/publicRooms/{roomId}` 同期と旧 Rules 向け `/rooms` 自動フォールバック、`/rooms` 全件スキャン撤廃、キック＝再入室可 `kicked/{uid}` と BAN＝再入室不可 `banned/{uid}` の分離)。
- CSP・SW: `index.html` / `diag.html` のインライン `<script>` を `js/boot.js`・`js/nine-core-loader.mjs`・`js/diag.js` へ外出し、`script-src 'self' https://www.gstatic.com`（`'unsafe-inline'` / `'unsafe-eval'` なし）の CSP を設定。`sw.js` に新規 JS を追加し、クエリ付き URL のキャッシュ保存を除外。CACHE = `asobipcfb-20261204-security-ban-1`。
- 検証: 全 19 ファイル構文・JSON 検査、`sync_app_name.cjs --check`、既存 Node テスト全件、`tools/tests/test_net_security.mjs`（新旧 Rules 両モード・キック再入室可/BAN 再入室不可）、`tools/tests/test_security_hardening.py`（Headless Chrome / Playwright、CSP 違反 0・ページエラー 0・2 クライアント XSS/ワイヤ/人狼/キック再入室/BAN 確認キャンセル・OK・再入室拒否）全合格。本番 Firebase・実機 Edge/Tauri/スマホは未検証（`docs/CHECKLIST_PENDING.md` に記録）。

### 2026-12-03 / Claude / 麻雀の配牌の動きと音
- `extra.js` `mjDeal`: 局の始まり(捨て牌・鳴きが無い最初の描画。局・本場・点で 1 回だけ)に、牌を混ぜる音(MJ_MIX)のあと、真ん中から 1 周ごとに 4 人分をまとめてさっと(親→南→西→北を 45ms ずつずらして)4 枚ずつ 3 周・1 枚ずつ・親のツモを飛ばす(全部で約 1.7 秒)。置く音は MJ。回した席(`.mjseat.s1〜3`)の牌は箱の向きの座標で動かす。配っている間は手牌を押せない・CPU は待つ(`A.anim`)。
- `mjMoves`: 描き直す前の牌の位置(`mjSnap`)と比べて動かす。切った牌は手元から弧を描いて河へ(手の大きさ→河の大きさ)。残りの手牌はすき間を詰めるように寄る(ほかの人は、ツモ切りなら右端・手出しなら手の中のどこかを抜く)。ツモは真ん中の山から右端へ。回した席の牌は箱の向きで動かす。
- PC 版は麻雀の牌の音が鳴っていなかったので、Android 版と同じく打牌・鳴きで MJ を鳴らす(`sfx.js` `moveSound`)。

### 2026-12-03 / Claude / 裏のタブでも同じ速さで進める・ルドーのはじく動き・盤の角
- `js/bg-timers.js`(新規・`modal-pause.js` より先に読む): タブが裏にある間だけ setTimeout/setInterval を Worker で数え、requestAnimationFrame は 16ms のタイマーで代わりに呼ぶ。表に戻った時に溜まった手・動きが高速で進むのを防ぐ。表の時はブラウザのまま。表/裏が変わると待っているタイマーを移す。
- ルドー: はじかれた駒は、はじいた駒が着いてから家に戻る(`animSlide` に delay)。盤の外枠の中を角の丸い clipPath で切り、下地の白をやめた(端の白い線)。
- ルドーの星のマスと、家から出た 1 マス目(各色のスタートのマス)は「安全なマス」で、はじけないのはルール(コア `Ludo.kt` の SAFE)。

### 2026-12-03 / Claude / ユーザーの指摘 20 件(歯車・カーソル・観戦・カウントダウンほか)
- 歯車(`.play-settings` z 950)・設定の画面(`.modal` z 1000)をカットインより上に。人生すごろくの自動の視点移動を全廃(`life.js`)。部屋を出る/解散を中央に。Oh No の山札から引く動き(`table.js` `flyFromStock`)。コリドール3人の左の置き場(`qd-vstock`)。マインスイーパー拡大中の `will-change` をやめてぼやけを解消。対局中の「部屋に戻る」はゲーム選択へ(`go()`)。
- 大富豪: 回の終わりに順位の札を出して区切る(CPU は待つ)。神経衰弱: そろった札は 1 秒後に消え、外れは 1.2 秒後に裏へ。坊主めくり: 手持ち 0 枚の坊主札も場へ・勝った人のカットイン・みんなで遊ぶのもう一度・札の絵の切り出しの位置(`poet-cards.js`)。
- 相手のカーソルは盤そのもの(`.nine-scene`・`.plate`・`svg`・`.table`)の位置で送る(`getViewportBox`)。結果の画面が出ている間は相手のカーソルを隠す。駒に色のあるゲーム(`PIECE_CURSOR_GAMES`)は、対局の間だけカーソルを駒の色に(側板の名札の玉から読む。リバーシは決めた黒/白。白はふちを濃く `.rcur.light`)。CPU のカーソルも同じ。
- ルーレット: マウスを乗せた説明は「配当 N倍」だけ。置き方の説明を言い換え。
- 観戦する人を選ぶ画面(`openSpectatorSelectSheet`): 説明の文は固定・行は作り直さず印だけ付け替え(押しても画面が動かない)。観戦はちょうど「人数 − 席の数」人だけ選べる(リバーシ3人で2人観戦にはできない)。
- 制限時間: 自分の番の残り 5 秒から、画面の真ん中に大きな数字とふちの赤い光(Android 版 `CountdownOverlay` と同じ。音は前から鳴っている)。`countBig()`。
- CPUに預ける・観戦モードは、その対局の間だけ。対局が終わる(結果・対局の画面を出る)と自分の印を外す(`clearMatchFlagsAtEnd`)。
- コネクトフォー: 合わせた列は上に薄く浮かせ、クリックで普通の色で仮置き。別の列をクリックするまで動かない。ルドー: 次の人の番でも直前の目を濃い色で出したまま。
- 確かめていない: 通信(Firebase に届かない環境)での観戦の選択・印の解除・相手のカーソルの色、Edge。

### 2026-12-03 / Codex / クアルトの3D盤面・動作サンプル

- 目的: 「のっぺりした盤面を本格的な3D調へ。画像だけでなくアニメーションも、まずサンプル」の依頼。実アプリの共通UIを保持し、穴の内壁・底・丸めた縁と16種の木製駒を3D形状で作成。持ち上げ・受け渡し・着地と影を時刻ベースで描画。
- 保存: `docs/mockups/quarto/20261203-3d/` に元ソース・単独HTML・PC画像・16秒動画・検証記録。`before.png` は既存表示。公開版 `854b306` を参照し、本体の盤・規則・通信・共通UIは変更なし。コミット・プッシュ・公開は未実施。
- 確認: Chromium 1440×900で単独HTMLの追加HTTPリクエスト0、JS例外0、16駒、視点ドラッグと再生操作。MP4は30fpsの固定時刻キャプチャで、実機のフレームレート検証ではない。管理ブラウザのfile://禁止によりHTTPで確認。

### 2026-12-03 / Claude / レビューで選んでもらった物の対応
- 人狼: CPU をなくし「みんなで遊ぶ」の参加者だけで遊ぶ(`ONLINE_ONLY`。メニューの詳細は「みんなで遊ぶ」ボタン。人数は参加者の数。役職が人数より多い時は騎士→霊媒師→占い師の順に外す)。
- 戦争: 後手が前の戦いに勝って先に引く時、先手の前の札と比べてすぐ勝負がつく不具合(後手だけ札を使い切った)を直した。1 周勝負は一般的なルールに(山札を 1 周したら終わり・獲得枚数・決着していない戦争の札は数えない)。400 試合で勝者と獲得枚数が一致。
- 麻雀の「次の局」など、シートのボタンで送る手を、カットインや演出の途中でも捨てずに待って送る(`A.playSoon`)。止まって進まなかった。
- 人生すごろく: 所持金を、ルーレットとコマの動きの後に変える。手番の文「○○ が考えています」も動きの後(`updateStatus`。全ゲーム)。家の取りかえはお知らせで知らせる。
- Oh, No!: 札の作り直し案 3 つ(`docs/mockups/ohno-redesign/`)。ソリティアの待ったは不要(ユーザー)。クアルトは保留。CACHE は `asobipcfb-20261203-review2-1`。

### 2026-12-03 / Claude / 胸毛の最後のカットイン・結果の音・外れを押した後の間
- ユーザー指示: 最後のカットインは「ゲームオーバー」ではなく誰の負けか(最後には必ず押されるので)。→ `munage-scene.js` の結果の帯を「○○の負け(勝ちのルールでは勝ち)」1 行に。字の大きさは帯の幅(画面の 84%)に収まるように決める(前は「ゲームオーバー」が枠からはみ出した)。
- 結果の音(負けのトロンボーン)が最後まで鳴らなかった: 演出が終わる時に音をまとめて止めていた → 最後まで見た時('complete')は止めない(スキップ・Esc・画面を離れた時は止める)。
- 外れを押してすぐ演出が始まっていた → 驚いた顔のまま 1 秒(速さの設定に合わせる)置いてから始める(`munage.js` の `fire`)。CACHE は `asobipcfb-20261203-munage-end-1`。

### 2026-12-03 / Claude / 右の側板が自分の番のたびに微動するのを直した(全ゲームで計測)
- ユーザー指摘。全ゲームを CPU と対戦させ、側板(.side)の中の部品の位置・大きさを 80ms ごとに比べて、動いた物を探した(試験の作り: 自分の番は自動で 1 手指す)。
- 原因と直し方(`css/app.css` の末尾):
  - 席の札の名前の下の小さな文(`.pl .nt`)が、自分の番の時だけ出て札の高さが変わり、下の側板全体が上下に動いた(胸毛・ポーカー・テキサスポーカーなど)→ 空の時も 1 行分の高さ(PC の幅だけ)。
  - 数字の欄(手数 `.kv b.num`・点や石の数 `.pl .num`・UNO の残り枚数 `.pl .cnt`)が、字体に tabular-nums が無く「1」と「8」で幅が違うため、数が変わるたびに数字と左の名前の欄が 1〜2px 動いた → 右寄せで最小幅(単位つきは広め)。
  - UNO の「UNO!」の置き場(`.bslot`)が出たり消えたりして名前が上下に動いた → 高さを取っておく。ルドーの残り(`.lbadge`)の幅を固定。
- 対象外: 人生すごろくのルーレットの回転・ライアーズダイスの宣言の履歴・バトルシップのログが伸びるのは中身の変化。CACHE は `asobipcfb-20261203-sidestable-1`。

### 2026-12-03 / Claude / アプリ名の 49 を直す・胸毛の音を前の物に戻す・ほっとした顔から戻る動き
- アプリ名: `index.html` の title と `manifest.webmanifest` が「あそび箱49」のままだった → 59。`tools/sync_app_name.cjs`(ORDER の数に合わせる。`--check` で確かめるだけ)を作り、公開の作業(`.github/workflows/pages.yml`)でもアップロード前に実行して、ずれないようにした。`web/pc`・`web/lite` などの古い版の「あそび箱30」は別のアプリなので触っていない。
- 胸毛: ユーザー「アニメーションはストラの作ったものに差し替えた。音は前に戻して」→ 演出(`munage-scene.js`・`munage-art.js`)はそのまま、音だけ 2026-12-02 までの Web Audio の音に戻した(`js/munage-oldsnd.js`。新しい演出の合図 press・safe・heart・shock・fuse・launch・flight・chime・win・lose を前の音に当てる)。`munage-audio.js` と `audio/munage-bank.wav` は読み込まない(ファイルは残した。`sw.js` からは外した)。
- 胸毛: ほっとした顔から戻る時に 1 フレームで戻っていた → ほっとした動き(`mnExhale`・`mnRelief`)を最後に 0 へ戻して終わるようにし、顔の差し替えは新旧を 0.26 秒重ねて入れ替える(`munage.js` の `setMood`)。CACHE は `asobipcfb-20261203-munage-oldsnd-1`。

### 2026-12-03 / Codex / 胸毛の演出を公開ブランチへ統合

- ユーザーの公開指示に対応。導火線の接続まで含む承認済み演出を最新公開版へ統合。上流の手番ごとの交代、CPU設定、他ゲームの更新を保持。交代の合図は新しい演出用時計へ接続。
- CACHE=`asobipcfb-20261203-munage-release-1`。構文・軌道・音声および統合後のブラウザ検証を実施。

### 2026-12-02 / Codex / 胸毛の導火線を砲身につなぐ

- 指定「導火線が切れている。そこだけ」に対応。`munage-scene.js` の導火線アップに砲身の一部と差し込み口を追加し、既存の導火線の右上端と同じ座標へ接続。燃える速さ・音・発射時刻・その他のカットは変更なし。
- `sw.js` CACHE=`asobipcfb-20261202-munage-fuse-1`。構文・diff検査、Chromium PC1440×900/390×844の実画面、線端と差し込み口の座標一致、JS例外0を確認。画像は `docs/mockups/munage/20261202-fuse-connection/`。未コミット・未公開。

### 2026-12-02 / Codex / 胸毛の元のカットイン・煙を引く人間大砲を復帰

- ユーザー指摘: カットインが消え、煙が続かず、元の人間大砲から離れた。`munage-scene.js` を顔アップ→導火線→ドーン→砲口から上昇→煙を残して遠ざかる→キラン→結果の順に再構成（通常7.6秒）。胴体の回転は0。承認済み2D人物・安心顔・緊張3段階は保持。
- カメラ追従を遅らせ、砲口から脚が抜ける動きを見せる。煙は48個を再利用し、発生時の位置・大きさを保って膨張・消失。人物が縮んでも残った煙は縮めない。PC/縦画面に同じ時刻ベースの軌道を適用。最初のカットを組み立ててから時計を開始し、構築時間で顔アップが飛ばないようにした。
- `munage-audio.js`: 顔カットの和音、重い砲声、上昇の風、キランの同期。初回合成による停止を減らすため、16音の事前生成PCMを先行読込（`audio/munage-bank.wav`、1,361,964 bytes）。`tools/build_munage_audio.cjs` で再生成・一致検査。読込失敗は従来の合成へ戻し、後から音をまとめて再生しない。
- `gamepad.js`: 演出中はスキップだけを操作対象にし、決定/キャンセルで終了。背後の設定やチャットを開かない。`sw.js` に音を追加、CACHE=`asobipcfb-20261202-munage-cuts-1`。`START_HERE.md` の分割ファイル案内と引継ぎ・実機確認メモを更新。
- 検証: 初期化/着手規則はHEADと文字列一致。7比率/4,956ポーズで全身の範囲・回転0・軌道連続性・30/60/120Hz一致。音声16種の波形/停止/キャッシュ/消音/不正・欠損ファイルのフォールバック、transient audio・cursor試験。Chromium 1440×900/390×844/320×568の全編・煙の接続・表情・スキップ/Esc/Enter/PADACT・タブ復帰・動き軽減・再開、メモリー通信12手/途中観戦/終了後観戦を確認、JS例外0。実機・Edge・本番Firebaseは未検証。
- 音ありフレーム計測: PC/390px幅CPU4倍制限とも中央値16.7ms/p95 16.8ms。初回PCの長いタスクは106ms→0件、4倍制限の初回は312ms→最大70ms（環境変動・開始/終了の単発遅延あり。実機保証ではない）。
- 後から見返せる画像・PC/スマホ幅の映像と効果音・検証記録は `docs/mockups/munage/20261202-cutin/`。不採用版と以前の承認済み見本も保持。旧PC/Android/Windowsとゲーム規則は変更なし。未コミット・未公開。

### 2026-11-29 / Codex / 人間大砲を回転しないロケット状の飛び方へ

- ユーザー指定に合わせ、胴体の回転と左右の蛇行を削除。足を下に揃え、砲口の真上へ姿勢を保って飛び、遠ざかって最後にキランと光る。安心顔・緊張3段階は維持。
- `munage-scene.js`・`munage-art.js`、PWA CACHE=`asobipcfb-20261129-munage-3`。軌道試験に全時刻の回転0・砲口と同じX座標の確認を追加。PC/スマホ幅の録画は `docs/mockups/munage/20261129-rocket/`。未公開。

### 2026-11-29 / Codex / 胸毛の寸劇を元の上空への打ち上げに修正

- ユーザー指摘: 大砲から飛んでいく元の演出が失われている。独自に足した座布団への着地を撤回。
- `munage-scene.js`: 砲口から上へ射出→カメラが追って舞台が下へ消える→回転しながら遠ざかり小さくなる→上空でキラリ、の流れに戻した。新しい2D人物・安心顔・緊張3段階は維持。落下/着地音を外し上昇の笛と最後の鈴へ。CACHE=`asobipcfb-20261129-munage-2`。
- 参照先は `docs/mockups/munage/20261129-upward/`。前の着地版は不採用の比較資料として残す。軌道の範囲/時刻依存性の試験とPC/スマホ幅での実アプリ録画を確認。未公開。

### 2026-11-29 / Codex / 胸毛の人物・安心顔・緊張3段階・ハズレの寸劇

- 目的: 承認済みの2Dイラストの特徴を維持し、ハズレの動きと音を刷新。安全なボタンでホッとした顔、残数でソワソワ→ドキドキ→紫の額影・縦線の3段階にする。表情が分かるよう人物を少し大きくし、セーフ表示は顔の横へ移した。
- `js/munage-art.js`: 薄毛・反りひげ・丸い体形・短い毛の束をセル画風のSVGへ。顔・腕・脚・ひげを独立して動かす。`munage.js` は表情を約1秒見せ、設定の一時停止と同じ時計で進める。
- `js/munage-scene.js`・`css/munage-scene.css`: 通常6.8秒の全画面寸劇。導火線が止まり安心→遅れて発射→一回転→空中の間→座布団へ着地→目を回す。PCと縦画面で軌道を調整。発射中は大砲の前面で脚を隠し、全身が急に現れるのを防ぐ。スキップ/Esc/退出/非表示で停止、Tabで背後の設定へ移らないようinertとフォーカス制御。
- `js/munage-audio.js`: 木のボタン、導火線、柔らかい発射、笛、布の着地等14種。音量・消音に追従し、スキップやタブ復帰で残った音を再生しない。演出軽減・OSの動き軽減は短い静止結果へ。`index.html`・`sw.js` に追加、CACHE=`asobipcfb-20261129-munage-1`。
- 検証: 初期化/着手規則は変更前と文字列一致。構文・diff、`test_munage_motion.cjs`（7比率/3,654ポーズ/30・60・120Hz）、`test_munage_audio.cjs`、transient audio・cursor試験合格。既存audio試験は上流の`rawNow`導入に合わせ時計のモックだけ補足。
- Chromium PC1440×900・390×844・320×568、12/24ボタン、表情、終了/再開、スキップ/Esc/非表示/消音/動き軽減、メモリー通信12手同期・途中観戦・終了後観戦を確認、JS例外0。フレーム間隔中央値16.7ms/p95 16.8ms（PC通常・390px幅CPU4倍制限、実機ではない）。実Firebase・実機・Edgeは未検証。
- 見返せる画像・PC/スマホ幅の無音録画・検証記録を `docs/mockups/munage/20261129-implementation/` に保存。既存見本・共通UI・他ゲーム・旧版は保持。コミット・プッシュは未実施。

### 2026-11-28 / Codex / 胸毛のおっさんの2D人物デザインサンプル

- 目的: 「まず人物の画像サンプルを見せて」「リアルな3D調にはせず、イラスト調を維持」の指示に対応。既存の薄毛・反りひげ・胸毛・丸い体形を参照し、全身像と困り顔・驚き顔を作成。
- 保存: `docs/mockups/munage/20261128-man-redesign/sample-2d.png` と説明READMEを追加し、親READMEからリンク。承認済みの旧見本は保持。
- 確認: 生成画像を目視確認。人物サンプルのみで、ゲーム本体・アニメーション・通信・公開ファイルは未変更。組み込みは人物デザインの確認後に進める。

### 2026-12-02 外部レビュー(あそび箱59)の [高] を直し始めた
- 仕分けは `docs/REVIEW_20261202_TRIAGE.md`(直した物・不具合ではなかった物・直し方を選んでもらう物)。
- 直した: 結果の順位(少ない方が上のゲーム `LOW_SCORE_WINS`、脱落順 `outRound`)、結果の文の「N番」を名前に、同点 1 位の見出し、大富豪の合計点、続きからを 10 件まで(`SAVE_MAX`)、ハゲタカの CPU、ラミィキューブの並べ直し(`arrangeSet`)、ライアーズダイスの目のボタン、チンチロのボタンの文言、ハーツ・ガイスターのルール文、インカの「除外」の表記。CACHE は `asobipcfb-20261202-review-1`。

### 2026-12-02 マインスイーパーの効果音を原作(MineLink)の録音に
- ユーザーが渡した `MineLink_1.zip`(原作のプロジェクト一式。プログラムは `Mitsuhira1/data` と同じ)の `res/raw/fx_*.wav` 6 つを `web/pc-firebase/assets/sfx/minelink/` に置いた(合計 約 150KB。`sw.js` の FILES にも入れた)。
- `mines.js` の `mlLoad`・`mlPlay`: 開く(1 マス)・連続で開く・旗を立てる・外す・爆発・勝ち。音量と速さの揺れは原作の `SoundFx.kt` と同じ。音の設定(全体・効果音の音量)に従う。前に計算で作った爆発の音 `sfxBoom` は消した。対戦も、自分が解き終えた時に勝ちの音。CACHE は `asobipcfb-20261202-minesfx-1`。

### 2026-12-02 / Claude / アイコンの写真・バトルシップ 7 件・もう一度の一覧・BGM「海戦」(ユーザーの指示)
- アイコンの写真: 選んだ後に大きさと位置を決める画面(`js/app.js` の `cropModal`・`mountCrop`・`cropSave`。ドラッグ・ホイール・2 本指・つまみ)。元の写真(長い辺 720px)と位置を `S.set.photoSrc`・`photoPos` に残し、アイコンの欄の写真の右下の印(`data-photoedit`)から直せる。CSS は `app.css` 末尾。
- アイコンをほかの人にすぐ見せる: 写真は今まで部屋に送っていなかった(数字の絵だけ)。64px の小さい版(`S.set.photoNet`)を `players/{uid}/photo` に送る(`pushMyProfile` で名前・番号とは別の書き込み。部屋に入った直後にも送る)。受け取り側は `netPhoto()` で形を確かめてから `slotAvHtml`・`playerBadge` に出す。参加メンバーの一覧を開いている時は `refreshMemberSheet()` で描き直す。試験用の `tools/tests/firebase-memory-net.js` も `photo` を残すようにした。2 ページの試験で約 0.3 秒で相手に出た。
- バトルシップ(`js/boards/nine.js`): 配置を 2 人同時に。各自が手元で並べ(`bsDraft`。判定は `bsDraftOk`=規則の placementOk と同じ)、「OK」で決め、自分の番が来たら 1 隻ずつ送る(規則の手の順番はそのまま)。両方の OK がそろうと攻撃。置いた艦は押す・ドラッグで置き直せる。相手の番でも押せるボタンのために `A.acts` に `free` を足した(`js/app.js`)。配置中は「番」のカットインと「〇〇の番です」を出さない。通信の参加者は相手の手が届くたびに handle が変わるので、下書きは `token` で覚える。
- 右クリックの回転: ドラッグ中に回すとマス目から外れて浮き、次に動かすまで戻らなかった → 今のマウスの位置で置き直し、押さえたマスを中心に 0.15 秒で回る(`bsRotateFx`)。盤の上の影も同じ。
- 発射: ボタンは「発射」だけ(座標を書かない)。同じマスをもう一度押す(ダブルクリック)で撃つ。相手のカーソルを出さない(`NO_CURSOR` に追加)。側板の「艦を選んで配置してください」「撃つマスを選んでください」は消した。
- 終了後: 規則の view で、終わったら相手の艦を `revealed` 付きで公開(表示のみ)→ 見つけられなかった艦を薄く描く。盤の下の一覧に「敵の艦隊(赤)」「自分の艦隊(青)」の札と残りの数。小さい盤の見出しは「自分の海域」に。
- もう一度: 結果の上の「準備ができた人」(`#readyNames`)は部屋の画面でしか描き直していなかった → `onlineChanged` の最初で `syncReadyNames()`。直す前は増えず、直した後は増えることを 2 ページで確かめた。
- BGM: ジャンル「海戦」(`kai`)に 出撃・決戦 の 2 曲(`js/bgm.js`。金管・弦・ティンパニ・小太鼓の音を足した)。3 曲作り、ユーザーの評価で「索敵」は不採用→削除(作り直しは不要との指示)。バトルシップの対局では BGM を流す時このジャンルが最初から選ばれる(`gameGenre`)。設定の「無効の BGM」にも出る。音の大きさは今の曲と同じくらい。聞く用の 40 秒の MP3 は `docs/mockups/battleship-bgm/`。
- sw.js CACHE = asobipcfb-20261202-bs-icon-2(公開ブランチのマインスイーパーの変更と合わせた時に asobipcfb-20261202-minecrisp-bsicon-1)。確かめたこと: Playwright(PC 1440×900・スマホ 390×844)、通信 2 ページ(試験用の通信)でバトルシップの同時配置を 3 回(席の割り当てが変わっても開始する)、`test_battleship_core.mjs` 合格。Edge 実機・実際の Firebase では未確認。

### 2026-11-30 / Claude / スマホ版の盤面を作り直す見本(第 1 版)を作った(アプリは未変更)
- ユーザーの見本の画像(古い版の大富豪・Oh, No!)の方向性で、大富豪・花札・将棋・ルドーの 4 つの見本を `docs/mockups/mobile-redesign/` に作った(説明は同じ所の README)。アプリの絵と色の変数を使い、アプリの画面の上に重ねて撮っている。
- 案の中心: 上の帯に 待った/ルール/設定、3 人以上は番の順に並べた列(いま=金の札・つぎ=金の枠・間の矢印)、2 人は盤の上下の帯、卓は四角で幅いっぱい、ボタンは必要な時だけ大きく、案内の文は出さない。
- 確かめたこと: 360×760・390×844 で、暗い/明るい画面とも画面に収まる(はみ出しの検査は shoot.cjs)。ユーザーの評価待ち。
### 2026-12-02 マインスイーパーの爆発・クリアを原作(MineLink)に合わせた
- 原作のソースは `Mitsuhira1/data` の `java/com/example/minelink/`(`core/BoardAnimator.kt`・`ui/BoardCanvas.kt`・`AppModel.kt`・`ui/PlayScreen.kt`)。このセッションで読めた。
- 原作の終わり方: カットインは無い。勝ちは勝ちの音 → 1.1 秒で結果の画面(クリア！)。負けは爆発(マスがふくらみ白く光る・輪・画面の揺れ・残りの地雷が順に出る)→ 1.8 秒で結果(ゲームオーバー)。→ `mines.js` の「完成！/残念！」のカットインをやめ、待ち時間を同じにした。勝ちで `WIN` の音。
- 爆発の音: 前は開いた音(CARD_FLIP)だった → 爆発の音 `sfxBoom`(`app.js`。原作の fx_boom の録音はリポジトリに無いので計算で作った)。爆発の輪にオレンジの光(半径 1.1 マス)を足した(原作の drawBurst)。
- 盤の動き(剥がれる・波紋・旗・爆発の長さ・地雷が出る順)は 2026-11-22 に原作どおりに移してあり、変えていない。CACHE は `asobipcfb-20261202-mineend-1`。

### 2026-12-02 ルーレットのカーソル・人生すごろくの通信対戦・胸毛の開始音・マインスイーパーの盤(ユーザーの指摘)
- ルーレット: 相手のカーソルを `#boardwrap` ではなく賭けの台(`.rq-table`。縦横比が決まっている)を基準に送る(`online.js` の `rouletteCursorTable`)。窓の大きさが違う人どうしで別の枠を指していた(1700×760 と 1100×1000 で、直す前はずれ、直した後は同じ枠に出ることを確認)。台の外は -1〜2 で送る。
- 人生すごろく: 通信対戦で盤が「盤を読み込んでいます…」のまま出なかった。盤の地図 `lifeBoardJson` が通信対戦の対局(mainCore)ではなく別の所(Worker)に聞きに行っていた → `ONLINE_FNS` に追加。
- 胸毛絶体絶命ほか独自の画面のゲーム: スタートの音が `data-start` のボタンだけだった → `data-○○-start`(munage・mine・mine-vs・slide・wolf・poet)でも `sfxStart`。
- マインスイーパーの盤: 原作(MineLink)に合わせて、すき間に台の色(`--ml-grid`)が見える格子に、閉じたマスは下の縁を暗く・上に細い光の線、数字は Zen Maru Gothic の Black。マスの幅・すき間・盤の位置を整数の px に(`mines.js` の `crisp`。ぼやけていた)。マスにマウスを乗せた時の音を止めた。「盤面を作っています」は 1.2 秒以上かかる時だけ出し、出したら 0.8 秒は残す。CACHE は `asobipcfb-20261202-minecrisp-1`。
- 未着手: 爆発・クリアの演出を原作に合わせる(原作のソースは `Mitsuhira1/data` にあるが、このセッションからは開けなかった)。

### 2026-11-30 / Claude / ブロックスの盤面を作り直し(ユーザーの指示)
- 最終形: 各色の残りマスは**共通のプレイヤー一覧(`A.strip`)にまとめた**(色の印と、右に既存の `.pl .num` の大きな数字。色の名前は「見たら分かる」との指摘で書かない)。一度は盤の中に札(色・アイコン・名前・数字)を作ったが、一覧と同じ 4 人分の重複なので撤去(ユーザーの指摘「一つにまとめれる」)。色の変数 `--bk-c0〜3` は側板でも使うため `:root` にも置いた。以下の記述のうち盤の中の札は撤去済み。スマホは `bkMobGeo()` で #boardwrap の縦横比に合わせて場面を縦に伸ばし(780〜1000)、手元の枠を大きくする(縦に余裕があれば 6 列×4 段、なければ 7 列×3 段)。盤の下に空きが残っていたため(ユーザーの指摘)。
- 盤の下の角が見切れていた原因: 卓の要素に `bk-table pc` と付けていたため、トランプの `.pc`(縦横比 5:7)が当たって卓が場面の下まで伸びていた。`pc` を外した。
- `js/boards/nine.js` の renderBlokus を書き直し: 盤を大きく(枠 480)、右に「残りピース n/21」と 21 個の固定の枠(PC は 3 列×7 段で盤と同じ高さ、スマホは盤の下に 7 列×3 段。置いたピースは灰色の影だけ残す=枠の大きさが変わらない)。選んだピースは枠の中で今の向きで見せ、もう一度押す・盤の右クリックで向きが変わる(枠の角に回転の印)。選んだピースの大きな絵は「意味がない」とのユーザーの指摘で撤去。パスのボタンはパスしかできない時だけ、枠の上に重ねて出す。各色の残りマスは、側板の小さな字だけでは見にくいとの指摘で、右の列の一番上(スマホは盤の下)に色の印・アイコン・名前・大きな数字の札を 2×2 で並べた(色だけでは誰か分からないとの指摘で名前とアイコンを入れた。今の手番の色は金の枠。説明の文は付けない)。「残りマス(少ない方が有利)」の欄・盤の下の「向きを変える」「パス」は撤去(`#boardwrap.k-blokus + #acts:empty` を隠して盤を大きく)。字は Zen Kaku Gothic New・数字は Barlow Condensed。
- 側板の下の「手番 青(あなた)」は、上のプレイヤーの札と盤の中の札で分かるので撤去(`A.side('')` と、空の枠を `body:has(#boardwrap.k-blokus) #sidenote.custom:empty` で隠す)。プレイヤー一覧の細かい字も「青 残り 64 マス」→「青」だけ(残りマスは盤の中の札に出るため)。
- 置ける場所の印: 置き方ごとに薄い色を重ねていたため重なった所だけ濃くなっていた(「意味がない」との指摘)。埋まり得るマスを同じ濃さで 1 回だけ描き(`.bk-cand`)、押す用の置き方(`.bk-ghost`)は透明にして、マウスを乗せた置き方だけ濃く出す。
- 色は `css/twelve.css` の `--bk-*` 変数で、アプリのテーマ(ライト/ダーク/端末に合わせる)に合わせて切り替え。SVG に CSS filter は使っていない。
- ゲームパッド: 回転は `window.__bkPadRotate`、パスは盤の中の `data-m="999999"` を押す(`js/gamepad.js`)。CPU のカーソルのパスの狙いも盤の中のボタン。sw.js CACHE = asobipcfb-20261130-blokus-redo-2(公開ブランチのマインスイーパーの変更と合わせた時に上げた)。
- 確かめたこと: Playwright(1920×967・390×844)でライト/ダーク・ピース選択・向き変更・パスだけの局面を撮って確認。Edge 実機は未確認。

### 2026-11-30 マインスイーパー(スマホ)のやり直し: 下の側板をやめた(ユーザー指示)
- 「下の欄はルールしかなく場所の無駄」「旗モードのボタンはいらない」「ほぼ全部無駄」と言われた → スマホでは側板を出さない(`.screen.fit:has(> .stage.mine-stage|.mine-duel) > .side{display:none}`)。CLAUDE.md に例外として書いた。
- 上の右(歯車の左)に ルール・チャット(通信中だけ)の丸いボタン(`mineTopButtons`)。チャットは押した時だけ側板のチャットを下から重ねる(`S.mineChat`)。見出しの「ひとりで遊ぶ」などの小さい字はスマホでは出さない(行を折り返さないため)。
- 協力: 盤の上に参加者の名前(`.mine-chips`)。対戦: 盤の上に全員の進み具合の棒(`#duelBars`)とお知らせの帯(`#duelNotice`)。
- 旗モードのボタンは対戦から消した(PC も。タッチは長押し、PC は右クリックで旗)。CACHE は `asobipcfb-20261130-minemob-2`。

### 2026-11-30 マインスイーパー(スマホ)を作り直し(ユーザーの見本: 協力プレイ・対戦プレイの画面)
- ひとり・協力(`css/app.css` 末尾のスマホの所): 上に旗の数・時間を大きな丸い枠、盤は丸い台、下の 開く/旗 を青緑の丸いつまみ(明るい画面では白い字)。拡大率・「ピンチで拡大」は出さない。
- 対戦(`js/mine-versus.js`): 盤の上にポイント(大きく)・旗・時間・自分にかかっている妨害。スマホは盤の下に 対象+妨害の札(横に送る。`#duelAttacks`)、側板の妨害は隠す(PC は側板のまま)。側板の案内は「観戦中」とお知らせだけ(対戦終了・クリア・凍結中・安全なマスを…は消した。空の時は欄ごと隠す)。
- 見本にあった「盤の上のプレイヤー一覧・進み具合の棒・お知らせの帯」は、CLAUDE.md の「盤の上にプレイヤー一覧・案内の帯を足さない」に当たるので入れていない(側板の席・案内にある)。「妨害を選ぶ」の見出しも、札を見れば分かるので入れていない。CACHE は `asobipcfb-20261130-minemob-1`。

### 2026-11-30 マインスイーパー: 側板の文と数を消し、下の操作の案内を読みやすく(ユーザー指示)
- 側板の案内の文(安全なマスを開いてください/地雷を踏みました/クリア！)を出さない(`status:''`)。「地雷 40個」「進捗」の行も消した。どれも画面(上の枠・盤・カットイン・結果)で分かる。CLAUDE.md の「文を入れる前に必要か判断」を守っていなかったと指摘された。
- 下の操作の案内(PC)は残す。前は字が小さく薄くて「見にくい」と言われた → 14px・濃い色・キーの枠を大きく、入らない時は 2 行。CACHE は `asobipcfb-20261130-minepc-2`。

### 2026-11-30 マインスイーパー(PC)を見本の画面に(スマホは別に決める)
- ユーザーの見本に合わせた。**共通の部品(戻る・側板・歯車)は変えていない。スマホ(幅 680px 以下など)は変えていない**(PC の幅の CSS だけ。`app.css` の末尾の `@media (min-width:961px), (min-width:681px) and (min-height:541px)`)。
- 上の真ん中に丸い枠 2 つ(旗の数 `立てた数/地雷`・進み具合 %、時間)。盤は丸い台の上、閉じたマスはふくらんだ見た目、旗は青緑(ひとり。協力・対戦は席の色)。下に操作の案内(`legendHtml`。左右の入れ替え設定に合わせる)。
- 操作: ホイールで拡大・縮小(6 倍まで。前は ctrl+ホイールだけ)・ドラッグで移動・数字を中クリック/左右同時押しでまとめて開く(前は無かった。`mountZoom` の第 2 引数 `onChord`)。
- ユーザー指示: **拡大率の文字(現在 ×1.0 など)は出さない**。拡大を戻すボタンは絵だけ(`.mine-zoom` の中に SVG。対戦の `mine-versus.js` も同じ)。「ピンチで拡大」のような案内の文も出さない。
- 旗の棒の色を CSS 変数(`--ml-pole`)にした(PC の暗い盤では明るい色)。CACHE は `asobipcfb-20261130-minepc-1`。
- スマホは、ユーザーが要望を送ってから、見本(サンプル)を作って見せる。

### 2026-11-30 / Claude / パクリス・ぶにょぶにょの演出が消える不具合を修正・CPU が動き出すまでの待ちを 0.5 秒に
- 演出が出ない(ユーザー: スマホ版のパクリス): 原因は `js/modal-pause.js`。設定・ルール・確認を開いている間は performance.now() を止め、閉じた後は止めていた分ずらすが、requestAnimationFrame の時刻はずらしていなかった。一度でも開いて閉じると、FFX(パクリス・ぶにょぶにょの光と粒)の「始めた時刻(performance.now)」と「今(rAF の時刻)」がずれ、始まった瞬間に終わっていた(描いた回数 0)。スマホは戻る操作の確認などで開く機会が多いので目立った。requestAnimationFrame を包んで、同じ時計の時刻を渡すようにした(ほかの rAF を使う動きにも効く)。
- 確かめたこと: Playwright(スマホ幅)でルールを開いて閉じた後に、パクリスの 4 段消し・ぶにょぶにょの 4 つ消しで、キャンバスへ描いた回数が 0 → 838・0 → 1146(開かない時と同じくらい)。
- CPU の待ち(ユーザー: ブロックスで CPU の手が始まるまで約 2 秒 → 0.5 秒、ほかのゲームも): `js/app.js` の EXTRA_CPU_PACE(追加ゲーム・ルーレット以外の twelve/nine の全ゲーム)を 短い 0.25/ふつう 0.5/長い 0.9 秒に(前 1/2.7/3.7 秒)。クアルトの置く前の待ち 1 秒→0.5 秒、`js/munage.js` 1.5 秒→0.5 秒、`js/poet-cards.js`(坊主めくり)2.7 秒→0.5 秒(短い・長いも同じ比率)。人狼は会話を読む間が要るので WOLF_CPU_PACE として前の長さのまま。従来のゲーム(PACE ふつう 0.45 秒)は変えていない。ブロックスで自分が置いてから CPU のカーソルが動き出すまで 2.7 秒 → 0.5 秒を計測。
- sw.js CACHE = asobipcfb-20261130-fx-clock-cpupace-1。
### 2026-11-30 相手のカーソルを出すゲームの見直し(ユーザー決定)
- 出す: スピード(`NO_CURSOR` から外した)。ババ抜き・ルーレットは今のまま出す。
- 出さない(`NO_CURSOR` に追加): スカル・ハゲタカのえじき・6 ニムト・インカの黄金・コヨーテ・チンチロ・ごいた・ハーツ・ジンラミー・ラミィキューブ。手札や同時に選ぶ札の迷いが見えてしまう物、見せる意味が無い物。
- 先の「ライアーズダイスも出さない」と合わせて、`NO_CURSOR` は 21 ゲーム。通信 2 ページの試験で、スピードは相手のカーソルが出ること・エラーが出ないことを確認。

### 2026-11-30 ライアーズダイスで相手のカーソルを出さないようにした
- ユーザー指示: ライアーズダイスは相手のカーソルを見せる意味がない。`js/app.js` の `NO_CURSOR` に `liarsdice` を追加(カーソルの送信・受信・相手の手の再生の 3 か所がこの一覧を見ている)。CACHE は `asobipcfb-20261130-nocursor-1`。他のゲームへの追加は、ユーザーに候補を提案してから決める。

### 2026-11-30 デザイン修正 3 件(designfix-20261130)を取り込み
- 人生すごろく: ズームボタン(`.lzoom`)を撤去(`js/boards/life.js`・`css/app.css`)。拡大縮小はピンチ・ホイールのみ(ユーザー決定)。
- 人狼: スマホ幅で状態と役職を横並びにして 1 画面に収める専用ブロックを `css/app.css` に追加。
- コネクトフォー: 落下先のゴースト円盤を非表示、スマホでも選択列の上に持駒を出す(`.c4slot.h .hov` を hover:none の非表示から外す)+上下に揺らす。
- Muse の ZIP の `app.css`・`sw.js` は古い版が土台のため全置換せず、上の差分だけ当てた(`life.js` は差分が上のみなので置換)。CACHE は `asobipcfb-20261130-designfix-1`。
- 削除: 人生すごろくのズームボタンの要素・処理・CSS。ファイルの削除はなし。

### 2026-11-30 / Claude / 「CPUに操作を任せる」を入れた・外した時に、ほかの全員へお知らせ
- `js/online.js` に noteAutoCpuChanges(players の autoCpu の変わり目を見て、本人以外に toast「○○がCPUに操作を任せました」「○○がCPUの操作を解除しました」)。ホストの onPlayers・ゲストの onPlayers の両方で、fbState.players を入れ替える前に呼ぶ。対局中(通常のゲームの画面・勝負がついていない)だけ。sw.js CACHE = asobipcfb-20261130-autocpu-note-1。
- 確かめたこと: Playwright で対局画面に仮のオンライン状態を作り、相手の autoCpu を入れる/外すでお知らせが出る、自分の分は出ないことを確認。実際の部屋(Firebase)では未確認。

### 2026-11-30 / Claude / 降参したら全員に「○○ 降参」のカットイン・スマホのチャットボタンが降参ボタンに重なるのを修正
- 降参: `js/app.js` の showResult で、終わった理由が「…が降参しました」(core の Session の結果の文)なら、勝ち負けのカットインの前に「(名前) 降参」のカットインを出す。降参した本人の画面には出さない(手番ごとに交代では出す)。オンラインの相手の降参も、同じ理由の文が全員に届くので全員に出る。
- チャットボタン: スマホのオンライン対局で、右下に浮いたチャットのボタン(.chatfab)が下のボタン列の「降参」に重なっていた。`css/app.css` の末尾で、オンラインのスマホ画面だけ下のボタン列の右を 50px あけ、チャットボタンを 42px にしてボタン列と同じ高さに並べた(盤の下のボタン列にも重ならない)。
- sw.js CACHE = asobipcfb-20261130-resign-cut-1。
- 確かめたこと: Playwright でリバーシの手番ごとに交代から降参 →「あなた 降参」→「プレイヤー2 の勝利」の順にカットイン。スマホ幅(390×844)でチャットボタンを置いた画面を作り、降参ボタン・ライアーズダイスの盤の下のボタンと重ならないことを位置で確認。オンラインの実際の対局(相手の降参・チャット)はこの環境では Firebase に繋がらず未確認。

### 2026-11-30 / Claude / 胸毛絶体絶命に「手番ごとに交代」を追加
- ユーザーの指摘(ほかのゲームにある遊び方が無い)。`js/munage.js` の準備画面に「遊び方: CPUと対戦/手番ごとに交代」。交代は 1 台の端末を 2〜6 人で回す(2 人目以降の名前を入力、CPU も 0〜(6−人数) 人混ぜられる、最初の手番は 1 人目/ランダム)。席の id は 1 人目 local・2 人目以降 local2… で、押した時はその番の人として boardMatch.actionFromGuest に渡す。次の人の番になると「○○の番」のカットイン。成績(vs_munage)には数えない。`js/app.js` の入力の処理に data-mnname を追加。ルールの文(`js/rules.js`・`js/rules-steps.js`・`docs/mockups/rules-video/munage-rules.html`)に遊び方を追記。sw.js CACHE = asobipcfb-20261130-munage-pass-1。
- 確かめたこと: Playwright(PC)で 3 人交代+CPU 1 人を最後まで(あなた→はなこ→プレイヤー3→CPU の順に回り、飛ばした人の負けで終わる)、ページのエラーなし。CPU と対戦の遊び方は変えていない。

### 2026-11-30 / Claude / スマホでは、ゲームの準備画面の下のキーコンフィグ(ゲームパッド)のアイコンを出さない
- ユーザーの指示。`css/app.css` のコンパクトな画面の @media で `.padentry{display:none}`(準備画面・詳細・オンラインの詳細の下のバー)。設定の「操作」の「キーコンフィグ（ゲームパッド）」の行は残す。sw.js CACHE = asobipcfb-20261130-mob-nopad-1。
- 確かめたこと: Playwright でスマホ幅(390×844)はアイコンが出ない、PC(1280×800)は出る。
### 2026-11-30 スマホ版チェックの不具合修正(mobfix-20261130)を取り込み
- `js/boards/nine.js` の resize リスナで `isMob()` を try/catch で囲んだ(`isMob` は app.js で最後に定義されるため、読み込み途中の resize で `isMob is not defined` になっていた)。CACHE は `asobipcfb-20261130-mobfix-1`。
- Muse の ZIP の nine.js・sw.js は古い版が土台のため全置換せず、この 1 か所だけ当てた。削除したファイル・行: なし。

### 2026-11-30 AJ3(着手の反映が約 5 秒遅れる)の調査(コードは変更なし)
- 2 ページ試験(`tools/tests/firebase-memory-net.js`・遅れ 0)で、リバーシの相手の着手を測った: 状態が届くまで 9ms、盤に出るまで約 650ms。650ms は `app.js` の `runCursor`(相手の手を CPU と同じカーソルの動きで見せる演出)で、通信ではない。`net.js`・`online.js` に意図した待ちは無い。
- 実 Firebase の約 5 秒は通信の遅れの可能性が高く、ここでは再現できない。実機で測るなら、操作した端末と相手の端末の時刻(`Date.now()`)を、`fbState.roomState` の更新時と盤の描き直し時に記録する。

### 2026-11-30 ルール動画リメイク(v2・全61ゲーム 311 本)と撮り直し 12 本(v3)を取り込み
- `assets/rule-steps/` に動画を追加(v2 308 本+v3 3 本+撮り直し v3 12 本)。`js/rules-steps.js` を Muse の新形式(全 61 ゲーム)に差し替えたが、**リバーシ(rv-v2/v4・6 本)と将棋(sh-v2・7 本)は、こちらの方が新しいので従来のまま残した**(Muse 版は古い 3 本版を参照していた)。
- 参照している動画 335 本が全部 `assets/rule-steps/` にあることを確認。`sw.js` の CACHE は `asobipcfb-20261130-rerecord-1`。
- 削除したファイル・行: なし。旧版の動画は残してある(参照されなくなった物が多い。`assets/rule-steps/` は約 306MB)。

### 2026-11-30 Muse の改善バッチ(batchfix-20261130)を取り込み
- 取り込み: GN3 ジンラミーの結果表示(`js/boards/twelve.js`)/ GO3・GO4 ごいた(`core/games/goita.mjs`・twelve.js)/ WR3 戦争のあいこの場札(twelve.js)/ PO3 ポーカーのショーダウン表示(`core/asobi-pc-core.mjs` を直接修正。**Kotlin ソース `core/src` の CardViews.kt には未反映なので、再ビルド前に同じ変更を入れること**)/ CH4 チェスの昇格ボタン(`fix2.js`・`css/app.css`)/ PS3・PS4 1 人用ゲームの「終了」「ひとりで遊ぶ」(`js/app.js`)。
- 取り込まなかった物: AJ2 の `js/online.js`(こちらで根本原因から直した版が入っているため。Muse の ZIP は古い版が土台)、BS3 の `nine.js`(作り直し後の盤は戦闘中ずっと「発射」ボタンが出る作りで、すでに解決済み)、`sw.js`・`app.css` は差分だけ適用(Muse 版は他の新しい変更を持っていないため全置換しない)。CACHE は `asobipcfb-20261130-batchfix-1`。
- 削除したファイル・行: なし。

### 2026-11-28 / Claude / バトルシップとライアーズダイスの盤を作り直し(見本 docs/mockups/battleship-v2・liarsdice-v2 を実装)
- ユーザーの指摘: AI が作った感じ(特に字)・爆発の質感・右側が文字だけで分かりにくい・側板の「撃沈 0/5」が数字でずれる・沈む演出と水柱・ライアーズダイスの配置がわざとらしい。見本を何度か直して了承をもらってから実装。
- バトルシップ(`js/boards/nine.js` の renderBattleship 一式を書き換え): 鉄の台に左が敵の海域・右が自分の艦隊。座標は Barlow Condensed、日本語は Zen Kaku Gothic New。外れ=白いピン+波紋、命中=焦げ跡+赤いピン+平らな色の火、沈んだ艦=黒ずんで傾き海の色をかぶる。照準は四隅のかぎ括弧、発射ボタンに座標(「G5 へ発射」)。敵の艦隊は点線の輪郭/沈めた艦は赤い斜線、自分の艦隊は被弾マスに赤い点。側板は両者「残り N 隻」+艦の形の印 5 つ、メモ欄は「最近の砲撃」(view に履歴が無いので画面で見た射撃を覚える。スマホは欄を出さない=盤が小さくなるため)。配置は「ドック」(盤と同じ縮尺の艦)+マウスの絵の説明。
- 演出(手描きエフェクトの定石: 平らな 2〜3 色・1 秒 12 コマのコマ送り・水は上と外へ・消える時は割れて小さく): 砲弾の影 → 外れ=水柱(ひとかたまりの白い水)、命中=爆発+残る火、撃沈=誘爆→傾いて艦尾から沈む→泡・木片・油→盤の沈んだ艦の姿。新しい射撃の印は演出が終わるまで盤に描かず、演出の最後が同じ印になる。A.anim で次の手を待たせる。設定の「動きを減らす」では演出しない。
- ライアーズダイス(renderLiarsdice を書き換え、旧 ldLegacyRender・旧カップ/チップの絵は削除): 木のテーブル。上に相手(革のカップ+残りのダイスの四角)、真ん中に自分の受け皿(今の宣言の目とワイルドの 1 に金の枠)、下に「次の宣言」(目と個数を 1 本の欄、−/＋は盤の中)。今の宣言は言った人の横に吹き出し、これまでの宣言は側板(core の bidHistory)。ダウト/ジャストの直後 約 4 秒は全員のダイスを出し、当てはまらない目を暗く、中央に「○○のダウト」「目 × 実数」「宣言は N 個」。スマホは場面の高さを詰めた(nineSizeOverride)。
- 字: `fonts/ZenKakuGothicNew-{Medium,Bold}.woff2`(かな+2 つの盤で使う漢字だけ。名前などに無い字は Zen Maru Gothic で出る)・`fonts/BarlowCondensed-{SemiBold,Bold}.woff2`(英数字)。`css/app.css` に @font-face、`licenses.html` と `licenses/` に OFL。
- CSS: `css/twelve.css` の旧 .ld-/.ld2-/.bs- の指定を消し、末尾に新しい指定。sw.js CACHE = asobipcfb-20261128-bs-ld-redesign-1(字と OFL を FILES に追加)。
- 確かめたこと: Playwright(PC 1280×800・スマホ 390×844)で両ゲームを CPU と対局(配置 5 隻→砲撃 9〜46 発、撃沈の演出あり/宣言・ダウトの公開あり)、ページのエラーなし(Firebase の読み込み失敗はこの環境の通信制限)。Edge 実機・オンライン対戦・6 人のライアーズダイスは未確認。
### 2026-11-28 / Claude / AJ2(ホストが「引き継いで出る」で退出しても古い席が残る)の原因を特定して修正

- 他の AI の環境で、実 Firebase の 2 回の再現(部屋 9770・1202)。ホストの引き継ぎは正常だが、退出したホストの席が 4 分以上残り、同名で入り直すと別席ができる。
- 原因: `js/online.js` の `promoteToHostFromState`(引き継ぐ側)は、席の一覧(`fbState.players`)から引き継ぎ用の席の一覧(`membersSnap`)と peer の対応表を先に作り、その後に通信待ち(`await netApi.assumeHost(...)` など)を挟んでから `mainCore.onlineAssumeHost(...)` を呼んでいた。通信待ちの間に「退出したホストの席が消えた」通知が届くと、`syncHostPlayers` が対応表から退出者を外すが、コアにはまだ引き継ぎが入っていないため席は消えない。その後、先に作った席の一覧(退出者入り)で引き継ぐので、対応表に無い「幽霊の席」が残り、以後だれも外せなくなっていた。通信が遅い時だけ起きる(試験用の通信代替品は即時なので出なかった)。
- 直し: 通信を伴う処理(`assumeHost`・対局の後始末の `writeState`)を先に済ませ、席の一覧・対応表・コアへの引き継ぎは、その後に await なしで続けて行う。引き継いだ直後に `syncHostPlayers` でも突き合わせる。
- 確かめたこと(Playwright・2 ページ・試験用の通信代替品に遅れを入れた): 修正前=古いホストの席が `ost.members` に残り続ける(再現)、修正後=すぐ消える。遅れ無しの通常の引き継ぎ・バトルシップのオンライン配置・ロビー入口は従来どおり。実 Firebase での再確認は公開後(CHECKLIST の AJ2)。
- 同じ日の他の所見は `docs/CHECKLIST_PENDING.md` に反映(OK 多数・AJ3=反映が約 5 秒遅れる現象あり・AH1 の食い違いは要再確認)。

### 2026-11-28 / Claude / 人狼のメインボタンを、死亡・観戦時もグレーアウトで残す(BG4)・スマホ用ルール動画は後で撮る(AG4)

- ユーザー判断: BG4=グレーアウトで残す、AG4=後ほどスマホ用の動画も撮る(未着手)。
- `js/wolf.js` の `update`: メインボタン(`#wolfAct`)を消さず、死亡=「死亡中」・観戦=「観戦中」・役の確認中=「確認中」の文言で disabled にした(終了時は従来どおり「終了」が押せる)。sw.js CACHE = asobipcfb-20261128-wolfbtn-1。
- 確かめたこと: 構文チェック、人狼を開始して生存時のボタン(「投票へ進む」・表示・押せる)。死亡・観戦の表示は、ローカルでは作れず未確認(CHECKLIST の BG4)。

### 2026-11-28 / Claude / 未確認のチェックリスト項目を、他の AI の環境で確認させる用にまとめた

- 新規 `docs/CHECKLIST_UNCONFIRMED_20261128.md`: `CHECKLIST_PENDING.md`(2026-11-23 以降)のうち OK でない項目を、必要な環境(実 Firebase・パッド実機・画面の目視・動画の判断)ごとに整理(同じ ID が節で重なっているので「節 / ID」で呼ぶ)。AJ1〜AJ3(公開ページの所見)は、ローカルの 2 ページ試験では再現せず、ユーザー指示で未確認のまま残した(`CHECKLIST_PENDING.md` の各行にも注記)。コードの変更なし。

### 2026-11-28 / Claude / 戻る(Esc)の確認を「何も操作していない時」も出す・確認/設定を開いている間はアニメーションも止める

- ユーザー指示: (1) ゲームを起動して何も操作していない状態で Esc・戻るを押すと確認なしでメニューに戻る仕様をやめ、終了の確認を出す(途中からの再開も含む)。(2) 一人プレイで確認・設定の画面を出している間は、盤面の進行に加えてアニメーションも止める。
- (1) 確認なしで戻っていた条件を外した: `js/app.js` の `goBack`(通常の対局。終わった後=結果が出ている時だけ確認なし。途中から再開した対局も同じ)、`js/board-match.js`(追加ゲーム・胸毛)、`js/slide.js`、`js/falling-match.js`(ぶにょぶにょ・パクリス)、`js/wolf.js`(人狼のオフラインに確認を新設)。マインスイーパーは対局中は元から確認(設定の「退出前に確認」を切っている時だけ確認なし=ユーザーの選択)。
- (2) 新規 `js/modal-pause.js`(`index.html` の最初のほうで読み込み): 確認・設定・ルールなどのシート/モーダルが開いている間(シングルプレイ・対局画面・部屋に入っていない時だけ)、①Web Animations(CSS アニメーション・transition・element.animate)を、シート/モーダル自身以外は一時停止、②`performance.now()` を止め、閉じたら止めた分だけ戻す(performance.now で進めるサイコロ・ルーレットなどの JS アニメーションが止まり、再開時に飛ばない)。止めない時計が要る `js/sfx.js` は `rawNow()` に変更。`js/app.js`: CPU のカーソルの動き(`moveCpuCursor`)と、カーソルの後の着手も、開いている間は待つ。sw.js に modal-pause.js を追加、CACHE = asobipcfb-20261128-quitpause-1。
- 止まらないもの(既知): setTimeout で順に進める演出(カットインの表示時間など)は、画面上の動きは止まるが、タイマー自体は進む。必要なら個別に対応する。
- 確かめたこと(Playwright): 通常対局(リバーシ・花札・チンチロリン・クアルト)・追加ゲーム・スライド・パクリス・ぶにょぶにょ・マインスイーパー・人狼で、何も操作せず Esc → 確認が出る。リバーシ・パクリス・チンチロリンで、確認を開いている間 `performance.now` が止まり、閉じると続きから進む(飛ばない)。試験用の CSS アニメーションと rAF のアニメーションが、開いている間は止まり、閉じると続きから動く。ロビー・キーコンフィグ・ルール動画・クアルトの待ち時間・`test_falling_rules` は従来どおり。実機は未確認。
### 2026-11-28 / Claude / ルール動画のチェックリスト `docs/RULE_VIDEO_STATUS.md` を追加

- ユーザーの指示: 作り直したルール動画のチェックリストを、ほかの AI も見られるように GitHub に置く。済んだのはマンカラ・大富豪・将棋の 3 つ、ほかは未更新。
- 全 61 件(59 ゲーム+スパイダー・マインスイーパー対戦)を、メニューの順に `[x]`(更新済み: 本数・動画・台本・公開日)/`[ ]`(未更新: 今の旧版の動画)で並べた。作業を始める時に「作業中」と書く決まりも入れた。手引き・依頼文・`START_HERE.md` から参照。

### 2026-11-28 / Claude / 将棋の「駒の一覧」の見た目を修正(選ぶ欄の字の位置・図の駒の絵)

- ユーザーの指摘: ①上の選ぶ欄の漢字が枠の中心からずれて見える ②図の駒の影(枠線)が不自然。
- ① Yuji Boku の字は、字の箱の中で約 2px 下に寄って見えていた(画素で測ると全 11 字で 1.5〜2.2px 下)。`.ptabs button` を grid で中央に置き、下に 4px あけた → ずれは 0.5px 以内(`css/app.css`)。チェスの一覧(`.chs`)は前のまま。
- ② 図の駒は、四角に枠線を付けて駒の形に切り抜いていたため、枠線が下と横にだけ残って影のように見えていた。盤の駒と同じ絵(`js/boards/basic.js` の `komaSvg` を `window.KOMA_SVG` として出し、`js/rules.js` の `pieceGuide` で使う)にした。字も盤と同じ「歩兵」「飛車」「竜王」など、成った駒は赤い字。5五将棋の一覧も同じ。
- 将棋のルール動画の 3 本目(駒の一覧を見せる)を録り直した(公開前なので名前は sh-v2-step3.mp4 のまま)。sw.js CACHE = asobipcfb-20261128-shogi-rules-2。
- 確かめたこと: 一覧を 2 倍の大きさで撮って、字の位置(画素で測定)と駒の絵を盤の駒と見比べた。実機・Edge・ダークテーマは未確認。

### 2026-11-28 / Claude / 将棋のルール動画を作り直し(7 本)

- ユーザーの指示: 将棋のルール動画を作る(マンカラ・大富豪と同じ作り方)。
- 動画 3 本 → 7 本(`sh-v2-step1〜7.mp4`、旧 `sh-step1〜3` は削除): 1 何をするゲーム?(玉・王・自分と相手の駒・駒台)/2 駒の動かし方(押す → 点 → 動く・交互)/3 駒の動き(アプリの「駒の一覧」を開いて 8 種を順に。一覧に説明の文がある駒は動画の文で繰り返さない。桂だけ「跳び越せる」を補う)/4 駒を取る/5 持ち駒を打つ(点が 1 列だけ=二歩の説明)/6 成る(敵陣 → 「成りますか」→ 龍)/7 王手と詰み(「王手」のカットイン → 頭金で詰み → 勝利)。各 19〜48 秒。
- 局面: CPU 上級(先手)と CPU 初級(後手)を core で対局させた一局(`tools/rule_video/shogi-game.json`、47 手で詰み)から取り出す。`shogi-plan.mjs` が手を確かめて `shogi-steps.json` に書く。台本 `shogi.cjs`。
- 録画の道具: 右の欄の説明の文は改行を入れず言葉の切れ目で折り返す・一覧などの画面で隠れている物はかぶり検査から外す、を足した(`overlay.js`)。
- 文面: `docs/mockups/rules-video/shogi-rules.html` のステップと補足(動画に無いことだけ)を直し、`--text-only` で入れた(変わったのは将棋だけ)。`REMADE` に shogi。sw.js CACHE = asobipcfb-20261128-shogi-rules-1。
- 確かめたこと: 7 本ともコマを並べて目視(カットイン・駒が駒台へ飛ぶ動き・「成りますか」と注釈が重ならない、かぶり検査で止まらない、字の折り返し)。ルール画面(PC 1280・スマホ 390)で 7 ステップ・7 本の読み込み・はみ出しなし・終わると次へ。実機・Edge は未確認。

### 2026-11-28 / Claude / ルール動画の作り方の手引きと、ほかの AI への依頼文を作成

- ユーザーの指示: ほかのゲームのルール動画は、ほかの AI に作らせる。ほとんど同じ物を再現できるよう、要望・以前の動画の問題点・気をつけたこと・撮影の手順・雰囲気・仕様・済んだゲームをまとめる。依頼文には「不具合を見つけたら作業前に伝えて確認する」「時間をかけて品質を上げる」を入れる。
- 作った物: `docs/RULE_VIDEO_GUIDE_FOR_AI.md`(手引き)・`docs/RULE_VIDEO_PROMPT_FOR_AI.md`(依頼文)。`START_HERE.md` の表から参照。
### 2026-11-28 / Claude / スティックの専用カーソルを、マウスを動かした瞬間に消す(キーコンフィグ AE の「否」の修正)

- ユーザー試験: スティックで出した専用カーソルが、マウスを動かしても最大 2.2 秒残っていた。`js/gamepad.js` に、実際のマウスの動き(`isTrusted` かつ移動量あり)で `hideCursor()` する `mousemove` を追加。スティックを倒している間は、従来どおり次の画面更新で再び出る(マウスと併用しても矛盾しない)。sw.js CACHE = asobipcfb-20261128-stickfix-1。
- 確かめたこと(Playwright + Gamepad スタブ・将棋の対局): スティックを倒す→カーソルが出る、離して 0.2 秒後はまだ出ている、実マウスを動かす→すぐ消える、スティックをまた倒す→出る。実機は未確認。
- `docs/CHECKLIST_PENDING.md`: ユーザー報告(2026-11-28)の合格分(AD1・AE の 1/2/4/5/7・AF1〜AF6・AG1〜AG3)を OK に更新。AE3 の「マウスで残る」は修正済み・再確認待ち。AE6(オンライン)・AE8(上キー)・AE9(Tauri)・AB1〜AB5 は未確認のまま。

### 2026-11-28 / Claude / グレー候補 3 件の判断対応(Muse の ZIP)を取り込み

- インカの黄金の同点順位を公式ルールに合わせた(`core/games/incangold.mjs`: 各プレイヤーの遺物枚数 `artifactsBySeat` を追跡、同点なら枚数が多い方が勝ち、枚数も同じなら引き分け=規則の変更)。`js/app.js` の `showResult`(インカだけ「勝者→得点→遺物枚数」の順位、遺物オプションありの時は得点に「(遺物N枚)」を併記)、`js/boards/nine.js`(側板に「遺物 N 枚」)。
- パクリスの T スピンは、調査の結果ゲーム側は無修正(回転キック表・判定は標準と一致、試験の操作手順の問題だった)。ルール文(`js/rules.js`)にミニの点数(0〜2 列で 100・200・400 点、お邪魔 0・0・1 列)を追記。点数は変更なし。
- 取り込み: 公開側のチンチロリンの作り直し(別セッション)が nine.js に入っていたため、`app.js`・`nine.js` は 3 者マージ。sw.js CACHE = asobipcfb-20261128-grayfix-1。
- 確かめたこと: 構文チェック、`test_incangold_core` 合格・`test_falling_rules` 11 passed、インカの黄金とチンチロリンの対局を開始して側板に「遺物 0 枚」が出る・エラー無し。同点＋遺物枚数差のある実対局の表示は未確認(コア単体のみ。CHECKLIST の GY1)。

### 2026-11-28 / Claude / 大富豪のルール動画を作り直し(8 本)・録画の道具に「かぶり検査」と側板の説明欄を追加

- ユーザーの指示: マンカラと同じ形で大富豪の説明動画を作る。名札がほかの物とかぶらないようにする(今後も)。
- 動画 3 本 → 8 本(`df-v2-step1〜8.mp4`、旧 `df-step1〜3` は削除): 1 何をするゲーム?(手札・順番の矢印・場・強さの順)/2 札の出し方/3 まとめて出す・パス/4 場が流れる・親/5 階段/6 革命/7 上がり/8 身分と札の交換(2 回戦の初め)。各 25〜43 秒。配り方は seed 5095(4 人・既定のルール)。手は `tools/rule_video/daifugo-plan.mjs` が規則どおりか確かめて `daifugo-steps.json` に書く。
- 卓の上は手札・場・席で埋まっているので、説明の文は右の側板の空いた欄(「手数」の下)に出す(`T.capBox`)。`overlay.js` に、名札・説明の文が避ける物(札・席・ボタンなど)やほかの注釈とかぶったら録画を止める検査(`T.avoid`)を足した。CLAUDE.md にも決まりを書いた。
- 見つけた不具合と修正(ユーザー了承 2026-11-28): 大富豪で革命が起きても「革命」のカットインが出なかった。`js/app.js` の `detectEvents` は `board.info` に「革命」があるかを見ていたが、core は「革命」を場の名前(「場(革命中)」)に入れている。卓の「革命中」の札と同じ `board.tbl.rev` を見るように直した(規則は変えていない)。6 本目は録り直して `df-v3-step6.mp4`(カットインの間は注釈を出さない)。
- 文面: `docs/mockups/rules-video/daifugo-rules.html` のステップと補足を書き直し、`build_rule_steps.cjs --text-only` で入れた(変わったのは大富豪だけ)。`REMADE` に daifugo を足した。sw.js CACHE = asobipcfb-20261128-daifugo-rules-3(再試験の修正と合わせた)。
- 確かめたこと: 8 本ともコマを並べて目視(カットイン「あなたの番です」と注釈が重ならない、差す物が出てから差す、かぶり検査で止まらない)。ルール画面(PC 1280・スマホ 390)で 8 ステップ・8 本の読み込み・はみ出しなし。実機・Edge は未確認。

### 2026-11-28 / Claude / 全 60 ゲーム再試験の修正(Muse の統合 ZIP のうち、まだ入っていなかった分)を取り込み

- 統合 ZIP(asobi-all-20261128)は、先に取り込み済みの 3 つ(改善バッチ・キーコンフィグ本実装・修正 6 件)と、新しい再試験の修正を含む。重なる分は公開側(ロビー画面・ルール動画・詳細シート・クアルトの待ち時間などを含む)の方が新しいので上書きせず、新しい分だけを入れた(`app.js`・`app.css`・`online.js`・`index.html` は ZIP に私たちの変更が無いため触っていない)。公開側に別セッションの変更(マンカラのルール動画・チンチロリン)が入っていたので、先にそれを取り込んだ。
- 取り込んだ分: `js/pakuris.js`(NEXT 欄の箱の高さを固定にして、Iピースで横の欄の高さが変わり札欄が動く微動を解消)、`js/gamepad.js`(スティックの専用カーソルは、盤面のうち「盤上の位置を指す」セル指定型 28 ゲームだけ。メニュー・設定・ロビーなどでは出さず、十字キーと同じ選択枠の移動)。sw.js CACHE = asobipcfb-20261128-retest-3。
- 確かめたこと: JS 構文チェック、`test_falling_rules` 11 passed、ロビー入口・キーコンフィグ画面・ルール動画が従来どおり。パクリスの微動の実測・スティックの動作は Muse 側の確認に頼っており、こちらでは未確認。

### 2026-11-28 / Claude / マンカラのルール動画を作り直し(6 本・録画の道具 tools/rule_video を新設)

- ユーザーの指摘: 今の動画は操作の一部だけ・専門の言葉の説明が無い・矢印と吹き出しのとげが両方ある・まだ何も無い所を指す・カットインと同時に説明が出る・手が速い・何をするゲームか説明が無い・カットインや結果の画面の上に矢印が出る。まずマンカラだけ作り直す。
- 動画を 3 本 → 6 本に: 1 何をするゲーム?(穴・倉・点数・勝ち方)/2 石のまき方(1 個ずつの番号と、回る向きの矢印)/3 ぴったり倉でもう1回/4 相手の列へ・相手の倉はとばす/5 横取り(まく前に空っぽの穴と向かいの穴を示し、盤の「横取り!」の間は何も重ねない)/6 終わり方と勝ち負け(結果の画面の前に説明)。1280×720(ルール画面の枠と同じ 16:9)・各 23〜32 秒。ファイル名は `mc-v2-step1〜6.mp4`(旧 `mc-step1〜3.mp4` は削除)。
- 作り方: `tools/rule_video/`(README あり)。実際のアプリを Playwright で動かし、時計を遅くしてコマ落ちなく録る。CPU の手は台本どおり、注釈は録画の時だけページに入れる。アプリ本体の JS・CSS は変えていない。
- 文面: `docs/mockups/rules-video/mancala-rules.html` を直し、`node tools/build_rule_steps.cjs --text-only` で `js/rules-steps.js` に入れた(変わったのはマンカラだけと確認)。ステップの文の「右回り」は誤り(実際は下の列を右へ=反時計回り)なので「右どなりの穴から」に直した。補足は動画に無いこと(横取りにならない時・もう1回は続く・引き分け)だけにした。`build_rule_steps.cjs` に `REMADE`(録り直したゲームの動画を消さない)と `--text-only` を足した。
- sw.js CACHE = asobipcfb-20261128-mancala-rules-3(チンチロリンの変更と合わせた。動画は FILES に入れない方針のまま)。
- 追記(ユーザーの指示): 1 本目の「あなたの倉」の名札が自分の穴とかぶる → 倉の上側(盤の外)に移して録り直し、`mc-v3-step1.mp4` に(`mc-v2-step1.mp4` は削除)。
- 確かめたこと: 6 本ともコマを並べて目視(文・囲みの出る時刻、カットイン/結果の画面と重ならない、数の札にかからない)。字が丸ゴシックの字の一覧にあること。ルール画面(PC 1280・スマホ 390)で 6 ステップ・6 本の読み込み・横はみ出しなし・動画が終わると次へ。実機・Edge は未確認。スマホ幅では動画の字が小さい(盤を大きく切り出した版を作るかは未定)。

### 2026-11-28 / Codex / チンチロリンのどんぶり・サイコロ・衝突音を作り込み

- 目的: サイコロの位置が最後に吸い寄せられる動き、平面的な器、汎用効果音を改善。共通画面・規則・出目抽選・通信形式は変更していない。
- `js/boards/chinchiro-motion.js`: 表示専用の固定120Hz計算＋フレーム補間。投下、曲面への接触、サイコロ同士の衝突、摩擦、最後の傾き直しを連続化。全軌道に立方体の対称回転を適用して、コアが決めた出目を保つ。ションベンは右手前へ飛び出す。通常の振りは約2.65〜3.35秒、既存の速度・演出軽減設定に追従。
- `js/boards/chinchiro-table.js`・`css/twelve.css`: 厚い縁、高台、染付の細い飾り、内壁の陰影がある陶器のSVG。サイコロは6面＋12辺＋8隅の面取り立体をCanvasで描き、目のくぼみ・方向に応じた明暗・接地影を追加。器は強い衝突でごく小さく揺れる。静止画は再描画せず、Canvas解像度はDPR2まで。
- `js/boards/nine.js`: 再描画で同じ振りの再生時刻を保持。最後の振りを`lastAction`から保持し、ラウンド末・途中観戦でも消さない。出目を見せる間と精算表示を待って次の手を有効化。`A.anim`での速度の二重適用も解消。非表示時は静止結果へ進め、復帰時に古い衝突音を再生しない。
- `js/sfx.js`: 陶器／サイコロ同士／卓上の短い衝突音を強度・位置に合わせて合成し、汎用DICEとの重複を解除。既存の音量・消音・タブ復帰時の抑制を使用。`index.html`・`sw.js`に2ファイル追加、CACHE=`asobipcfb-20261128-chinchiro-1`。
- 検証: `test_chinchiro_motion.cjs` 439ケース（全216出目×通常/ションベン、全最終面、非交差、連続性、決定性、30/60/120Hz）、`test_chinchiro_core.mjs`、追加12ゲーム、ルーレット、transient audio・cursor、JS構文・diffチェック合格。Chromium PC1440×900/スマホ390×844、CPU、再描画、連打防止、演出軽減、非表示→復帰、Firebaseメモリ通信のホスト/ゲスト/途中観戦を確認。3画面の最終Canvasがピクセル一致、JS例外0。実測フレーム間隔中央値16.7ms、p95はPC16.8ms・スマホ幅＋CPU4倍制限33.3ms（実機測定ではない）。
- 参照用画像・実アプリで振る動画（roll.webm、録画は無音）と実装の説明を `docs/mockups/chinchiro-dice/20261127/` に保存。実機端末と本番Firebaseへの接続は未検証。11月28日のユーザー指示で公開ブランチへコミット・プッシュ。最新リモートのクアルトCPU待ち時間の修正も維持。

### 2026-11-28 / Claude / クアルトの CPU の待ち時間を短縮

- ユーザー指摘: 自分が駒を決めてから CPU が置き始めるまで、CPU が置いてから駒を選び始めるまでが長い(目標: 前者 1 秒・後者 0.5 秒くらい)。
- 原因: 追加ゲーム共通の CPU 待ち(`EXTRA_CPU_PACE` ふつう 2700ms)が、クアルトにもそのまま掛かっていた。`js/app.js` の `cpuTurn` で、クアルトだけ `quartoCpuDelay`(`QUARTO_CPU_PACE`)を使うようにした。置く手番=1000ms、渡す駒を選ぶ手番=130ms(置いた駒の落ちる動きを待った後に数えるため、見た目の合計が約 0.5 秒)。短い/長いの設定はその比率(置く 600/1500、選ぶ 60/330)。ほかのゲームは変えていない。sw.js CACHE = asobipcfb-20261128-quartopace-1。
- 確かめたこと(Playwright で実際に CPU 対戦を数手): 自分が決めてからカーソルが出るまで 1.0〜1.08 秒、CPU が置いてから次のカーソルが出るまで 0.53〜0.58 秒。実機の体感は未確認。

### 2026-11-27 / Claude / ゲームパッド・キーコンフィグの修正 6 件(Muse の ZIP)を取り込み

- 前回(キーコンフィグ本実装)の ZIP を基準に、公開側のロビー画面・ルール動画・詳細シートの変更を残して 3 者マージで取り込んだ(`js/app.js`・`css/app.css`・`sw.js`)。ほかの 6 ファイル(`gamepad.js`・`falling.css`・`falling-match.js`・`pakuris.js`・`bunyo.js`・`mines.js`)は ZIP の版。
- 内容(Muse の記録のとおり): (1) パクリスの札で横の欄が広がり盤が動く不具合 (2) メニューの選択枠が 2 つ見える問題 (3) キーコンフィグ画面中はパッド入力を処理しない (4) シート/モーダル表示中は共通割り当てだけでダイアログを操作 (5) シングルプレイでシート/モーダル表示中は一時停止する `modalPause()`(落下時計・CPU・制限時間・マインスイーパーのタイマー。通信対戦は止めない) (6) カーソルを使わないゲーム(pakuris/bunyo/chinchiro)ではスティックでカーソルを出さず、パクリス/ぶにょぶにょはスティックを方向操作化。sw.js CACHE = asobipcfb-20261127-padconfig-2。
- 確かめたこと: JS 構文チェック、`test_falling_rules` 11 passed、ロビー入口・詳細シートの引き閉じ・キーコンフィグ画面の表示・ルール動画が従来どおり。パッドの実操作・一時停止などは Muse 側のセルフチェックに頼っており、こちらでは未確認(CHECKLIST_PENDING の AF)。

### 2026-11-27 / Claude / ゲームパッドのキーコンフィグ(Muse 実装・承認済み v11)を取り込み＋選択枠ナビの修正

- ZIP(asobi-padconfig-impl-20261127)の内容を、公開側に入っているロビー画面・ルール動画・詳細シートの変更を残したまま 3 者マージで取り込んだ(上書きはしていない)。新規 `js/padconfig.js`(定義・保存・設定画面・ベンダー判別)、`js/gamepad.js` 全面改修(割り当て参照・スティック専用カーソル・6 ゲームの実効)、`js/app.js`(`padButton`・行タイプ `padcfg`・`navMove` の幾何修正)、`js/online.js`(部屋時の詳細欄のフッタに `padButton` を追加。「遊び方」は ZIP 側の版に残っていたが、ユーザー指示(2026-11-24)で消したままにした)、`js/boards/nine.js`(ブロックスの反転フック)、`css/app.css` 末尾にキーコンフィグ用、`index.html`・`sw.js`(CACHE = asobipcfb-20261127-padconfig-1。FILES に padconfig.js と rules-steps.js の両方)。
- 選択枠ナビ: ホーム画面で上キーを押すと左のサイドバーへ飛ぶ不具合を、矢印キー(`navMove`)とパッド(`moveFocus`)の両方で直した(帯の中を優先→方向コーン→動かない)。
- 確かめたこと(Playwright): 構文チェック、ゲームの詳細欄にコントローラのボタンが出る・押すとキーコンフィグ画面が開く(PC・スマホ、はみ出しなし)、ロビー入口・ルール動画・詳細シートの引き閉じ・花札の再確認が従来どおり。パッドの実操作・初期割り当て・実機ボタンは Muse 側のセルフチェックに頼っており、こちらでは未確認(下の CHECKLIST の項目)。

### 2026-11-27 / Claude / 改善バッチ 2026-11-27(Muse の ZIP)を取り込み(試験で見つけた不具合 8 件の修正)

- ZIP は古い基準(fbbb7c7)で作られていたため、上書きはせず 3 者マージで取り込んだ(公開側に入っているロビー画面・ルール動画・詳細シート・花札の修正などを残すため)。ZIP の nine.js は公開側と同一だったので変更なし。
- 取り込んだ修正: 6 ニムト(`core/games/take6.mjs`・`attachView` の 1 行。引き取る列を選べず進行不能だった)／ヒット＆ブロー(`css/app.css`・入力パネルが側板に重なる)／コヨーテ(`css/twelve.css`・宣言者タグの重なり)／人生すごろく(`js/boards/life.js`・名前タグがマスの文字に重なる)／大富豪の引き分けの同順位・コリドールの結果表記(`js/app.js`)／結果ダイアログ中の回数表示が N+1(`js/boards/table.js`)／花札は ZIP の版(phase=1 で move 10000 のボタンだけ通す。金色)を採用し、先に入れていた私の修正と置き換えた。`web/pc/js/boards/table.js` にも同じ花札の修正(旧 PC 版。メモの指示)。
- ドキュメント: README4AI・CHECKLIST_PENDING は両方の記録を残して合流(GT1〜GT8・BS16 も入った)、PORTING_TODO は ZIP の版。sw.js CACHE = asobipcfb-20261127-batch-1(FILES は公開側のまま=rules-steps あり)。
- 確かめたこと: JS 構文チェック、`test_extra_12_games`・`test_take6_core` 合格、花札を実際に 1 局(「場に出す」が出る・「こいこい/勝負」まで進む)、ロビー画面の検査(枠の大きさ・操作列・ボタン)の再実行、全 59 ゲームのルール画面の再実行(問題 0)。6 ニムトの画面・ヒット＆ブローの実測・コリドールの結果表記などの画面確認は Muse 側の確認結果に頼っており、こちらでは未確認。
- 2026-11-27 / Muse / 改善バッチ 2026-11-27 の引き渡し（バトルシップ艦デザイン＋配置UX、追加9ゲームの改善一式、全60ゲーム試験で見つけた不具合8件の修正）。ZIP `asobi-batch-20261127.zip`＋引き継ぎメモで Claude へ渡し、コミット・プッシュは Claude が代理する。▼不具合修正8件（全60ゲームブラウザ試験の所見。詳細は ~/workspace/gametest/FINDINGS.md）: (1) 花札（高）: 山札フェーズで「場に出す」ボタンが出ず進行不能 → `js/boards/table.js` のフィルタを直し phase=1 では move 10000 のボタンだけ通す。`web/pc/js/boards/table.js` にも同一修正。(2) 6ニムト（高）: 自分のカードが全列末より小さい時に引き取る列を選べず進行不能 → `core/games/take6.mjs` の rowPick 分岐で attachView が漏れていたのを1行修正（view.board が null になり盤も案内も描かれなかった）。(3) ヒット＆ブロー（中）: 推測を記録すると入力パネルが右へずれて側板に重なる → `css/app.css` の .hb2 グリッド列を minmax(0,…) で固定し履歴まわりを実測で微調整。(4) コヨーテ（低）: 宣言者タグが対面CPUの名前タグに重なる → `css/twelve.css` の .cy2-plate .by をプレート下端へ。(5) 人生すごろく（低）: 駒の名前タグがマスの文字に重なる → `js/boards/life.js` でタグを駒の足元へ。(6) 大富豪（低）: 引き分けでも順位に差が付く → `js/app.js` の showResult で同点は同順位にし、引き分け時は上がり順を順位キーから外した。(7) 共通（低）: 結果ダイアログ表示中にヘッダーの回数が N+1 になる（大富豪・ポーカー・テキサス・ブラックジャック）→ `js/boards/table.js` の各レンダラで、対局終了時は終わった回数を表示。(8) コリドール（低）: 結果の数値（ゴールまでの最短手数）が得点に見え勝敗と逆に見える → `js/app.js` の showResult でコリドールは「ゴール」「あとN手」「到達不能」と表示し、順位も手数が小さい方を上位に。▼あわせて含むもの: バトルシップの艦デザイン刷新＋配置UX改善（`js/boards/nine.js`／`css/twelve.css`。2026-11-23 完了分。nine.js はリモートの1166行版より新しいローカルの2394行版が正）、2026-11-23 の改善バッチ作業分（チンチロリンのレイアウト・質感統一、盤サイズ安定化、CPUカーソル表示ほか。nine.js／twelve.css／app.js／app.css に集約）、`sw.js` の CACHE を `asobipcfb-20261127-batch-1` に更新。▼確かめたこと: 8件すべて Playwright（1280×800）で該当場面を実プレイ確認（花札は代行処理なしで完走・合わない場面13回すべてボタンで進行、6ニムトは列選択4回表示・完走、ヒット＆ブローはパネル位置の実測で重なり解消、コヨーテ／人生は重なりスキャン0件、大富豪は合成状態で同順位表示を確認、回数表示は4ゲームとも実測、コリドールは新表記を確認）。web/pc 版の花札修正はコード同一性での確認のみ（実機未確認）。公開後の実機確認項目は `docs/CHECKLIST_PENDING.md` の GT1〜GT8。▼取り込み時の注意: リモート（fbbb7c7）と同一だったファイル（index.html／js/art.js／js/boards/twelve.js／js/icon-images.js／js/sfx.js／START_HERE.md／新規アイコン画像9点）は今回の ZIP に含めていない。本ファイル（README4AI）のリモート先頭にある Claude の記録（2026-11-23 分類見直し・ごいた「し」字体）はローカル版に無いので、上書きではなくマージすること。twelve.css は nine.js と対でローカル版が正（リモートのみにある .bk-zbtn／.cc-tag 等は旧 nine.js 用）。
- 2026-11-26 ルール動画「マインスイーパー対戦」新規作成：旧デモ動画組の格上げ31本目。mb-step1-v2（同じ配置で解き合う）／mb-step2-v2（ポイントで妨害する）／mb-step3-v2（先に開き切れば勝ち）＋ mine-versus-rules.html。簡単・妨害あり・1位決着で収録。第1ゲーム（32.32秒）で3シーン全部確保（ステップ1は開始直後からホストの3手目まで67%→81%、ステップ2は霧の使用で17pt→12pt・通知「あなた → CPU 霧」、ステップ3は最後の安全マスを開けて100%・1位 あなた 19.4秒で対戦終了）。罠：このVMでは Firebase Auth が到達不能でルーム作成不可のため、対戦エンジンそのもの（boardMatch.start＋席の上書き）で開始し、netApi.role='host' にして結果ボックスをホスト側の表示にする。2番目の席は論理ソルバーで動かす（アプリ内に mineVersus 用の CPU は存在しない）。boardMatch.actionFromGuest は戻り値を返さないため CPU の手の成否は戻り値で判定しないこと。終了条件は既定（3位）だと2人では両者クリアまで終わらないため必ず「1位まで」にすること。旧録画で作った mb-step1/2/3.mp4 は破棄相当で、現行は新録画からの v2（再送時のキャッシュ対策で新しいファイル名）。映像オフセットは video = node videoMs（旗42・開き23の画素反転で較正）。矢印クリアランスを数値検証（ステップ1＝12.8px、ステップ2＝35.4px、ステップ3＝16.5px。いずれも12pxの目安を上回る）。先頭フレーム（t=0.15）・注釈フレーム・末尾フリーズフレーム9枚を目視確認し、ルール画面は3ステップ全ての duration（9／7／8秒）・readyState=4 を確認（RULES-OK）。全体は61本完了（61枚換算で61/61・100％）。ルール動画はこれで全本完成。収録メモは docs/mockups/rules-video/NOTES.md。作業ファイルは ~/workspace/pw/mb-plan.md・mb_rec.cjs・mb_cal2.py・mb_build2.py・mb_clearance2.py・mb_html_check.cjs。
- 2026-11-26 ルール動画「ソリティア」新規作成：旧デモ動画組の格上げ30本目。so-step1（山札をめくって場へ出す）／so-step2（連なりを動かして裏向き札をめくる）／so-step3（Aが出たら組札へ集める）＋ solitaire-rules.html。1人用・クロンダイク・1枚めくり・山札の周回無制限・制限時間なしで収録。貪欲＋1手先読みの頭脳（安全な組札移動＞裏向き札をめくる移動＞Kを空列へ＞組札へつながる移動＞捨て札を列へ＞めくる、訪問済み状態の除外で往復防止）で第1ゲーム（25手・約36秒）で3シーン全部確保（ステップ1はめくり2回目の4♠を列3の5♦の上へ、ステップ2は8♦・7♣の連なり移動で隠れていた6♣をめくる、ステップ3はA♣を♣組札へ）。罠：組札の次のランクは foundN+1 ではなく空ならA（r=14）・Aがあれば2で、初版ドライバは `r === foundN+1` で判定していたためAを組札へ動かす手を永久に避け、110手で組札0枚のまま停滞した（修正後は25手で確保）。連なりの選択は下端の札の上端+8pxでクリック（中心だと上の札に当たる）。最初の手のクリックは開始直後の描画安定待ちで効果まで約1.7秒かかるため、窓は click nodeMs ではなく画素サンプリングの着地時刻で決めること。映像オフセットは video = node videoMs − 0.1秒（A♠着地 8.80／8♦着地 11.33／A♣着地 29.17 で較正）。矢印クリアランスを数値検証（ステップ1＝28.3px、ステップ2＝38.9px、ステップ3＝15.5px。いずれも12pxの目安を上回る。札が重なって置かれるため矢先は札の右縁ではなく下縁にする）。先頭フレーム（t=0.15）・注釈フレーム・末尾フリーズフレーム9枚を目視確認し、ルール画面は3ステップ全ての duration（7／7／8秒）・readyState=4 を確認（RULES-OK）。全体は57本目安で60本完了（61枚換算で60/61）。次はマインスイーパー対戦。収録メモは docs/mockups/rules-video/NOTES.md。作業ファイルは ~/workspace/pw/so-plan.md・so_probe.cjs・so_probe2.cjs・so_probe3.cjs・so_rec.cjs・so_calibrate.py・so_build.py・so_clearance.py・so_rules_check.cjs。
- 2026-11-26 ルール動画「Oh, No!」新規作成：旧デモ動画組の格上げ29本目。ohno-step1（同じ色・数字の札を出す）／ohno-step2-v2（出せない時は山札から引く）／ohno-step3（「Oh, No!」を宣言して上がる）＋ ohno-rules.html。CPU初級・4人固定・1局・制限時間なしで収録。第4ゲームで3シーン全部確保（ステップ1は手数88の緑5に赤5を出す、ステップ2は手数16の山札から青6を引いてパス、ステップ3は手数104の宣言して青7を出し残り1枚になる）。罠：「あなたの番です」カットインは番開始の約0.4〜0.7秒後に出て約0.9〜1.0秒表示され、その前のアクションクリックは無視されるため、ドライバはバナーが出て消えるまで待ってから押す（waitTurnBanner）。札id の末尾（id%10）はワイルドの選んだ色で出すと変わるため、効果判定・捨て札変化の比較は floor(id/10) で行うこと。ワイルドは c.m が null でも c.opts に色選びの手があるため、出せる判定は `m != null || opts.length > 0` で行うこと。ステップ2の初版は録画webmの末尾フレームのタイムスタンプずれで、raw最終フレーム（pts 2.866、前フレームから67msの隙間）が実時刻 ~31.85 の内容（CPU 4 の黄7が飛翔中で捨て札が空枠）になり、末尾フリーズ全体が空枠になった。raw_end を 31.80→31.70 に短縮しても直らず、raw をフレーム数で切り詰め（trim=end_frame=85）、クリーンなパス直後フレーム（n=84、pts 2.799、赤7・「あなた パス」）を最終フレームにして v2 化した（同じ ov2.png・ann 2.70・total 7.0秒）。今後、raw_end 付近のフレームは pts の間隔も確認し、最終フレームを目視すること。映像オフセットは video = node videoMs − 0.30秒（バナーの画素変化・捨て札の着地・引いた札の出現で較正）。矢印クリアランスを数値検証（ステップ1＝21.6px、ステップ2＝64.4px、ステップ3＝64.1px。いずれも12pxの目安を上回る。最近傍はステップ1が捨て札の「いまの色」ラベル、ステップ2・3が手数ボックス）。先頭フレーム（t=0.15）・注釈フレーム・末尾フリーズフレーム9枚を目視確認し、ルール画面は3ステップ全ての duration（7／7／9秒）・readyState=4 を確認（RULES-OK）。全体は57本目安で59本完了（61枚換算で59/61）。次はソリティア。収録メモは docs/mockups/rules-video/NOTES.md。作業ファイルは ~/workspace/pw/ohno-plan.md・ohno_probe.cjs・ohno_rec.cjs・ohno_calibrate.py・ohno_build.py・ohno_clearance.py・ohno_rules_check.cjs。
- 2026-11-26 ルール動画「ポーカー」新規作成：旧デモ動画組の格上げ28本目。po-step1（5枚配られ1回目の賭け）／po-step2（札の交換）／po-step3（ショーダウンで勝負）＋ poker-rules.html。CPU初級・4人固定・10ゲーム・制限時間なしで収録。第1ゲームで3シーン全部確保（ステップ1は第2手の配札 10♥ 7♠ A♦ 3♣ 7♣＝7のペアで20をコール、ステップ2は第1手の交換 Aのペアを残してQ♣ 2♣ K♣の3枚替えでツーペアに、ステップ3は第4手のショーダウン ツーペアのCPU 2が勝ち）。罠：ショーダウンは phase ではなく次の手の phase=0 に result（勝った役名）が付いた状態で表示され、次手の先手がCPUの時は約0.3〜0.5秒で消えるため、次手の先手が自分の時（終わった手の dealer=2）だけをステップ3に使う。ショーダウンで公開される札は終わった手の札ではなく新手の配札（core が新手を配った上で result を残す）で、ピルは終わった手の勝った役名のため、吹き出し・ルール画面では公開札とピルの対応を断定する書き方を避ける。交換の新札は状態の変化より飛翔アニメーションが約0.4秒遅いため、raw_end は飛翔完了（~13.18）後の13.30に置く。ステップ2の total は当初7.0秒だったが吹き出しが3.7秒しか表示されないため7.5秒に延長（ann 3.3 + 4.0秒）。吹き出しは右パネル下の空き領域（x=958, y=500）。テキサスポーカーの (958,470) は「手数」表示（y441〜482）と重なるため流用不可。映像オフセットは video = node videoMs − 0.38秒（ショーダウンのピル出現・新札着地・バナーの画素変化で較正）。矢印クリアランスを数値検証（ステップ1＝44.4px、ステップ2＝44.4px、ステップ3＝38.9px。いずれも12pxの目安を上回る。最近傍はすべて手数表示）。先頭フレーム（t=0.15）・注釈フレーム・末尾フリーズフレーム9枚を目視確認し、ルール画面は3ステップ全ての duration（7／7.5／8秒）・readyState=4 を確認（RULES-OK）。全体は57本目安で58本完了（61枚換算で58/61）。次はOh, No!。収録メモは docs/mockups/rules-video/NOTES.md。作業ファイルは ~/workspace/pw/po-plan.md・po_probe.cjs・po_showdown.cjs・po_rec.cjs・po_calibrate.py・po_build.py・po_clearance.py・po_rules_check.cjs。
- 2026-11-26 ルール動画「テキサスポーカー」新規作成：旧デモ動画組の格上げ27本目。tp-step1（手札2枚とブラインド）／tp-step2（フロップで3枚開く）／tp-step3（ショーダウンで役比べ）＋ texas-rules.html。CPU初級・4人・10回・制限時間なしで収録。録画2回目で3シーン全部確保（ステップ1は第2手の配札 4♠ 9♦で20をコール、ステップ2は第4手のフロップ 7♣ A♦ 4♠でチェック、ステップ3は第4手のショーダウン 9のペアのCPU 3が勝ち、配当80）。罠：「あなたの番です」カットインは番開始の約0.7秒後に出て約0.8〜1.0秒表示され、その前のクリックは無視されるため、ドライバはバナーが出て消えるまで待ってから押す（1回目の録画ではこの罠で各アクションが2回クリックされていた）。ショーダウン表示が残るのはショーダウン後の番が自分の時だけで、番がCPUの時は約0.2秒で次の手へ進むため、自分がSBの手（dealer=3）でのショーダウンを使う。コール後のフロップ開示が速い（自分が最後に行動する手ではコール後0.5秒で開く）ため、ステップ1・2は自分が先に行動する手を優先。レイズの legal 配列は約1000要素になるためログでは圧縮。ステップ3の ann は当初2.6だったが、注釈がショーダウンのバナー表示中（47.61〜48.23）に出て矢印がバナーを指してしまうため、バナー消滅後の3.8（動画時刻48.42）に修正。ステップ2の矢印は当初A♦の下縁を指していたがポットに被ったため、下から左へ回る経路（制御点(400,600)、先端は7♣の下縁）に変更。クリアランス計測ではリボンと矢頭を別ポリゴンとして測ること（繋げると先端→始点の偽の辺ができ、ポットやpinfoに0pxと出る）。映像オフセットは video = node videoMs − 0.26秒（バナーの画素変化で較正）。矢印クリアランスを数値検証（ステップ1＝58.4px、ステップ2＝21.2px、ステップ3＝33.0px。いずれも12pxの目安を上回る）。先頭フレーム（t=0.15）・注釈フレーム・末尾フリーズフレーム9枚を目視確認し、ルール画面は3ステップ全ての duration・readyState=4 を確認（RULES-OK）。全体は57本目安で57本完了（61枚換算で57/61）。次はポーカー。収録メモは docs/mockups/rules-video/NOTES.md。作業ファイルは ~/workspace/pw/tp-plan.md・tp_rec.cjs・tp_build.py・tp_clearance.py・tp_calibrate.py・tp_rules_check.cjs。
- 2026-11-26 ルール動画「ブラックジャック」新規作成：旧デモ動画組の格上げ26本目。bj-step1（賭けて2枚配られる）／bj-step2（ヒットで1枚引く）／bj-step3（スタンドして勝負）＋ blackjack-rules.html。CPUと対戦・ディーラー戦・賭け金50・制限時間なしで収録。第1ゲームで3シーン全部確保（ステップ1は第2ラウンドの配札 Q♠ 4♥＝14、ディーラー表7♣。ステップ2は第6ラウンドのヒット 6♥ A♦＝17にA♣を引いて18。ステップ3は第3ラウンドのスタンド精算 自分17・ディーラー18で負け）。罠：速度設定は localStorage を直接書き換えてリロードすると消えるため、アプリ経由で変更しリロードしないこと（先行ゲームのドライバも同じパターンで SPEED=1 で録画されていた可能性がある）。録画末尾の凍結を避けるため全シーン確定後も4秒待ってから閉じること。ヒットは合計表示が先に変わり札が204ms遅れて飛び込むため、窓の開始をヒットの直後に置くと先頭フレームで合計と札が食い違う（ステップ3で発生し開始を15.48→15.30にずらして回避）。精算カットインの帯は精算レンダーの約220ms後から入るため、カットイン前のクリーンフレームは1枚しかない（ステップ3は16.88）。ステップ3の矢印は最初合計ピル中心を指していたが矢頭＋白ハローが「18」の文字を覆い隠したため、ピルの直下（470,242）にずらした。映像オフセットは動画＝nodeMs＋0.1〜0.3秒で、着地時刻は画素サンプリング＋フレーム目視で動画時刻で直接測定。矢印クリアランスを数値検証（ステップ1＝25.3px、ステップ2＝23.3px、ステップ3＝27.6px。いずれも12pxの目安を上回る）。先頭フレーム（t=0.15）・注釈フレーム・末尾フリーズフレーム9枚を目視確認し、ルール画面は3ステップ全ての duration・readyState=4 を確認（RULES-OK）。全体は57本目安で56本完了（61枚換算で56/61）。次はテキサスポーカー。収録メモは docs/mockups/rules-video/NOTES.md。作業ファイルは ~/workspace/pw/bj-plan.md・bj_rec.cjs・bj_build.py・bj_clearance.py・bj_calibrate.py・bj_calibrate2.py・bj_rules_check.cjs。
- 2026-11-26 ルール動画「神経衰弱」新規作成：旧デモ動画組の格上げ25本目。mm-step1（1枚目をめくる）／mm-step2（2枚目でペア成立）／mm-step3（違えば裏に戻る）＋ memory-rules.html。CPU初級・先手・52枚・制限時間なしで収録。2回の収録で3シーン確保（ステップ1は録画2回目の1枚目9♥、ステップ2は録画1回目の5♣＋5♠でペア成立（取った組0→1）、ステップ3は録画1回目の8♦＋2♣で外れ、CPUの1枚目10♣と同時に裏に戻る）。見た札だけを覚える完全記憶のドライバ（1枚目は覚えているペアがあればその1枚、なければ未見をランダム。2枚目は1枚目のランクの相方が覚えていればそこ、なければ未見を優先）で実演。罠：外れた直後の2枚も legal に含まれるため、クリック前に back を確認しないと外れた札を再クリックしてしまう。取った札は盤上から消えず表向きのまま残るため、ペア成立の証拠は右パネル strip の「取った組」の数字で確認する。外れの2枚はタイマーではなく次の人の1枚目のめくりと同時に裏に戻る（裏戻りはCPUの1枚目の着地より約0.3秒早い）。映像オフセットは単一のV0では不十分で、着地時刻は札中心パッチの画素サンプリングで動画時刻で直接測定（録画2回目：L1=13.92。録画1回目：L2'=25.16、L3'=19.50、CPU flip1'=21.16）。矢印クリアランスを数値検証（ステップ1＝38px・card15のみ、ステップ2＝0px・盤の下を回る経路、ステップ3＝38px・card15のみ。盤面は7px間隔の密なグリッドのため12pxの理想値は幾何的に達成不可）。ステップ2・3は当初録画2回目の場面で作ったが、CPUが先に1組取っており取った札（7♠＋7♣）が盤上に表向きで残って画面が煩雑になるため、誰も取っていない録画1回目の場面に差し替えた。先頭フレーム（t=0.15）・注釈フレーム・末尾フリーズフレーム9枚を目視確認し、ルール画面は3ステップ全ての duration・readyState=4 を確認（RULES-OK）。全体は57本目安で55本完了（61枚換算で55/61）。次はブラックジャック。収録メモは docs/mockups/rules-video/NOTES.md。作業ファイルは ~/workspace/pw/mm-plan.md・mm_rec.cjs・mm_build.py・mm_clearance.py・mm_calibrate.py・mm_calibrate1.py・mm_rules_check.cjs。
- 2026-11-26 ルール動画「スピード」新規作成：旧デモ動画組の格上げ24本目。sd-step1（台札と1つ違う札を出す）／sd-step2（連続で出す）／sd-step3（最後の1枚を出して上がる）＋ speed-rules.html。CPU初級・先手・制限時間なしで収録。第1ゲームで3シーン全部確保し勝利（自分0枚・CPU2枚、39手、約46秒。ステップ1は5♣を台札0の6♣に出す、ステップ2はその767ms後に6♠を同じ台札0に出す連続、ステップ3は最後の1枚8♠を台札1の7♣に出して上がる）。罠：勝利バナーはプレイの約60ms後に現れ始め、札の着地（クリック+約216ms）より先に盤面を覆うため、着地した8♠をバナーなしで見せることはできない。ステップ3の窓はバナー開始前（動画40.68）で切り、末尾フリーズで延長する。凍結枠は40.72のフレーム（クリック直後・手札空・台札1空・バナーなし）。映像オフセットは単一のV0では不十分で、着地時刻は台札中心パッチの画素サンプリングで動画時刻で直接測定（L1=26.68、L2=27.36、クリック3≈40.68）。矢印クリアランスを数値検証（ステップ1＝54.7px、ステップ2＝54.7px、ステップ3＝46.8px）。先頭フレーム（t=0.15）・注釈フレーム・末尾フリーズフレームを目視確認し、ルール画面は3ステップ全ての duration・readyState=4 を確認（RULES-OK）。全体は57本目安で54本完了（61枚換算で54/61）。次は神経衰弱（完了）。収録メモは docs/mockups/rules-video/NOTES.md。作業ファイルは ~/workspace/pw/sd-plan.md・sd_rec.cjs・sd_build.py・sd_clearance.py・sd_rules_check.cjs。
- 2026-11-26 ルール動画「7ならべ」新規作成：旧デモ動画組の格上げ23本目。sv-step1（7の隣の札を出す）／sv-step2（列の両端の隣だけ出せる）／sv-step3（上がって1位になる）＋ sevens-rules.html。CPU初級・4人・トンネルなし・制限時間なしで収録。第1ゲームと第2ゲームで3シーン確保（ステップ1は第2ゲーム第1手の♦6（♦7の隣）、ステップ2は第1ゲーム第11手の♦2（♦列の端3の隣で♦列3〜Kを伸ばす）、ステップ3は第1ゲーム第13手の最後の1枚♠4で手札0枚になり1位で上がる。CPU2は4回パスで失格）。「あなたの番です」の手番カット表示中は humanMove が無視される罠があり、ドライバは手番開始から3.5秒待ってからクリックし、最大3回リトライする方式にした。映像オフセットは第1ゲーム533ms・第2ゲーム約96580ms（video = (nodeMs − V0)/1000、グリッド枠の画素変化で較正）。矢印クリアランスを数値検証（ステップ1＝12.3px、ステップ2＝18.7px、ステップ3＝14.1px）。初版は矢印が7♣・4♣・2♥に被ったため制御点をずらして作り直した。先頭フレーム（t=0.15）・注釈フレーム・末尾フリーズフレームを目視確認し、ルール画面は3ステップ全ての duration・readyState=4 を確認（RULES-OK）。全体は57本目安で53本完了（61枚換算で53/61）。次はスピード。収録メモは docs/mockups/rules-video/NOTES.md。作業ファイルは ~/workspace/pw/sv-plan.md・sv_rec.cjs・sv_build.py・sv_clearance.py・sv_rules_check.cjs。
- 2026-11-26 ルール動画「大富豪」新規作成：旧デモ動画組の格上げ22本目。df-step1（前の札より強い札を出す）／df-step2（階段でまとめて出す）／df-step3（上がって1位になる）＋ daifugo-rules.html。CPU初級・4人・3回・制限時間なしで収録。第1ゲームで3シーン全部確保（ステップ1は第1回戦第1手の場の♥3に♥6を出す、ステップ2は第1回戦第4手の親で♣6・7・8・9・10・Jの階段6枚、ステップ3は第3回戦の9を3枚出して手札0枚で1位で上がる。2位はCPU3）。注意：1回戦では自分は2位で上がった（turn17、node 128274）ため、1位上がりの場面は3回戦のturn46を使った。1回戦の先手はコア確認で♦3の所持者（Daifugo.kt の DIA3=27。ルール文の「♠3」は誤記）で、ルール画面では「♦3」と記載。なお動画では先手のCPU4が♥3で開始しており、先手は♦3自体を出す必要はない。映像オフセットは850ms（video = nodeMs - 850ms、「出す」金ボタンの金→灰の変化で3点較正）。矢印クリアランスを数値検証（ステップ1＝28.0px、ステップ2＝27.6px、ステップ3＝18.3px）。初版は矢印が「あなた が出した札」の文字に被り、ステップ3は矢印頭が席プレートの「1位」注記を隠したため作り直し（ステップ1・2は ctrl(700,480) で卓の下を回ってpinfo文字の右を通る経路に、ステップ3は席プレートの上辺を指す形に変更。上回りは右パネルのステータス帯・ボタンに被るため不採用）。吹き出しは y=485（「手数」文字の下端476から9px空ける。計画の y=470 では文字の下端6pxに被ることが画素実測で判明）。mk_overlay.py のWARNなし。先頭フレーム（t=0.15）・注釈フレーム・末尾フリーズフレームを目視確認し、ルール画面は3ステップ全ての duration・readyState=4 を確認（RULES-OK）。全体は57本目安で52本完了（61枚換算で52/61）。次は7ならべ。収録メモは docs/mockups/rules-video/NOTES.md。作業ファイルは ~/workspace/pw/df-plan.md・df_rec.cjs・df_build.py・df_clearance.py・df_rules_check.cjs。
- 2026-11-26 ルール動画「花札」新規作成：旧デモ動画組の格上げ21本目。hn-step1（同じ月の札を合わせて取る）／hn-step2（役ができると5点）／hn-step3（勝負して精算する）＋ hanafuda-rules.html。CPU初級・3か月・制限時間なしで収録。貪欲ボット（取る札の価値 光5／タネ3／短冊2／カス1＋役点の増加×10。こいこいは役点3点以上で勝負、2点以下でこいこい）で第1ゲームで3シーン全部確保（ステップ1は第3局第14手の手札 菊・カス→場 菊・カス、山札 桐・カス→桐・鳳凰の2回取り、ステップ2は第1局第6手の梅・タネ→梅・短冊、藤・タネ→藤・短冊で赤短5点、ステップ3は第2局の月見で一杯5点で勝負→精算「2局目 1番：役 5点 → 5点」・10文）。山札フェーズの「場に出す」ボタンが phase=1 では描画されないアプリ側の不具合があり（table.js:325 のフィルタ）、合わない山札の時だけ humanMove(10000) を evaluate から呼ぶ workaround で対処（workaroundCount 8。アプリ本体の修正はユーザー確認が必要なため行っていない）。映像オフセットは約545ms（video = (nodeMs - 545)/1000、手札選択の画素変化・勝負クリックの結果表示の2点で一致）。矢印クリアランスを数値検証（ステップ1＝隣の場札まで14.7px・「3局目」まで16.5px、ステップ2＝カス束まで11.4px・「1局目」まで26.9px、ステップ3＝精算表示まで4.0px）。初版は矢印が「N局目」表示に被ったためステップ1・2の起点を上げて作り直し、ステップ2は矢印先端が「短冊 4」ラベルを隠したため先端を移して作り直した。先頭フレーム・注釈フレームを目視確認し、ルール画面は3ステップ全ての duration・readyState=4 を確認。全体は57本目安で51本完了（61枚換算で51/61）。収録メモは docs/mockups/rules-video/NOTES.md。
- 2026-11-25 ルール動画「人生すごろく」新規作成：旧デモ動画組の格上げ20本目。lf-step1（ルーレットを回して進む・保育士に就職）／lf-step2（結婚のマスで止まる・もう一度回してお祝いをもらう）／lf-step3（ゴールしてお宝を選ぶ）＋ life-rules.html。CPU初級・4人固定・短縮版・制限時間なしで収録。1局（487秒・CPU 2 の1着、自分は4着でゴール）で3シーン全部確保（ステップ1は第1手のルーレット4で0→4へ歩行して保育士の職業マスに到着、ステップ2は14→16へ歩行して結婚のストップマスで止まり2回目のルーレット6でお金$16,000→$34,000、ステップ3は86→87へ歩行してゴールし場のお宝「宝箱の金のさかずき $200,000」を選ぶ）。[data-spin] のクリックはホイールアニメ中は無視される罠があり、spinPending＋5秒タイムアウトのリトライ方式で対応（lf_rec.cjs）。映像オフセットは約+0.25秒（video = (nodeMs - 453)/1000 + 0.25、ルーレットの回転開始・停止の2点で一致）。矢印クリアランスを数値検証（盤の下枠まで10.0px、「制限時間なし」まで22.0px）。先頭フレーム・注釈フレームを目視確認し、ルール画面は3ステップ全ての duration・readyState=4 を確認。全体は57本目安で50本完了（61枚換算で50/61）。収録メモは docs/mockups/rules-video/NOTES.md。
- 2026-11-25 ルール動画「麻雀」新規作成：旧デモ動画組の格上げ19本目。mj-step1（牌を選んで打牌する）／mj-step2（上家の捨て牌でチーする）／mj-step3（和了すると結果が表示される）＋ mj-rules.html。CPU初級・1局・制限時間なしで収録。シャンテン法ボット（標準形・七対子・国士無双の最小。ロン・ツモは必ず取り、ポン／チーは初回のみ取る）で実演。第1局（93手・CPU 4 のツモ和了）で3シーン全部確保（ステップ1は第1手の九筒の打牌、ステップ2は上家（CPU 4）の捨て牌でのチーで副露、ステップ3はCPU 4 のツモ和了→結果シート（立直・門前清自摸和・ドラ2・赤ドラ、5翻40符）。自分の手番・応答の開始時に金の「あなたの番です」バナー（約1.5〜2秒）が卓を覆い、バナー中はクリックが無視されるため、ドライバはボタン有効待ち＋効果確認のリトライ方式にした（初版ではポンが不成立のまま記録されていたため撮り直し）。映像オフセットは約+1.92秒（video = (nodeMs - 460)/1000、河の牌着地・打牌ボタン・結果シートの3点で一致）。矢印クリアランスを数値検証（ステップ1＝21.0px、ステップ2＝79.0px、ステップ3＝16.1px）。先頭フレーム・注釈フレームを目視確認し、ルール画面は3ステップ全ての duration・readyState=4 を確認。全体は57本目安で49本完了（61枚換算で49/61）。収録メモは docs/mockups/rules-video/NOTES.md。
- 2026-11-25 ルール動画「碁」新規作成：旧デモ動画組の格上げ18本目。go-step1（星に打って石を置く）／go-step2（呼吸点をふさいで石を取る）／go-step3（両方パスで終局・数え方）＋ go-rules.html。CPU初級・黒先手・9路・制限時間なしで収録。node内簡易囲碁エンジン（9路・呼吸点・取石・自殺手禁止・スーパーコウ）で実演。第1局（135手・黒の70.5目勝ち）で3シーン全部確保（ステップ1は第1手の隅の星（2,2）への着手、ステップ2は第55手の（8,7）への着手で白1子（8,6）を取り、ステップ3は第135手のパス→終局）。ステップ2は当初第53手の取石を使う予定だったが、55〜56秒付近で映像とstateが約1.2秒ずれる局所ズレ（move51の石がstateでは54.87に着地したが映像では56.05に出現）があったため、較正済みでオフセット約0の第55手に切り替えた。ステップ3は「あなたの勝利」バナーが約131.75から入るため、raw_endを131.70（131.7はバナーなし・地の目印と「終了」表示あり、131.8で帯が入り始める）に収めた。矢印クリアランスを数値検証（ステップ1＝盤上に石が1子のみで十分、ステップ2＝59.6px、ステップ3＝33.3px。石は60px幅で目安38.5pxだが、ステップ3は地の目印が空き点のため隣接石までの距離63pxが上限）。先頭フレーム・注釈フレームを目視確認し、ルール画面は3ステップ全ての duration・readyState=4 を確認。全体は57本目安で48本完了（61枚換算で48/61）。収録メモは docs/mockups/rules-video/NOTES.md。
- 2026-11-25 ルール動画「5五将棋」新規作成：旧デモ動画組の格上げ17本目。gg-step1（角で相手の角を取る）／gg-step2（取った歩は持ち駒になる）／gg-step3（銀で金を取って詰み）＋ gogo-rules.html。CPU初級・自分先手・制限時間なしで収録。node内5五将棋エンジン（盤5×5・成りゾーンは最奥段のみ、negamax深さ4＋αβ＋静止探索、perft検証済み：perft1=14・perft2=181・perft3=2512、初期局面で view.legal と完全一致）で実演。第1局（25手）で3シーン全部確保（ステップ1は第6手の角3四→1二・角取り、ステップ2は第3手の打歩→5四、ステップ3は第13手の銀4三→3二・金取り・詰み）。ステップ3は「あなたの勝利」カットが約62.2から入るため、raw_endを62.00（帯なし・62.2で帯入り）に収めた。CPUカーソルは着地から約0.3〜0.5秒後に現れるため、ステップ1は30.85（31.2で出現）に収めた。矢印の経路はフレームから駒の有無を検出してベジェ曲線との最短距離を数値検証（ステップ1＝100.5px、ステップ2＝100.8px、ステップ3＝111.5px。駒は64px幅で目安38.5px）。先頭フレーム・注釈フレームを目視確認し、ルール画面は3ステップ全ての duration・readyState=4 を確認。全体は57本目安で47本完了（61枚換算で47/61）。収録メモは docs/mockups/rules-video/NOTES.md。
- 2026-11-25 ルール動画「将棋」新規作成：旧デモ動画組の格上げ16本目。sh-step1（駒を選んで行き先をタップ）／sh-step2（取った駒は持ち駒になる）／sh-step3（銀を打って詰み）＋ shogi-rules.html。CPU初級・自分先手・制限時間なしで収録。node内将棋エンジン（negamax深さ3＋αβ＋静止探索、perft検証済み：perft1=30・perft2=900）で実演。ステップ1は第2局の馬5三→6三・歩取り、ステップ2・3は第3局の打角→9五と打銀→5二・詰み。CPUカーソルの出現が速く、自分の着地から約0.15〜0.25秒後に画面下から入ってくるため、raw_endは着地＋0.15〜0.25秒以内に収めた（ステップ1は25.50でカーソルなし・25.60で出現、ステップ2は25.65でカーソルなし・25.70で出現）。ヘッドレス録画ではcapFlyアニメが途中で止まり取った駒が盤上に空中静止して残ることがあるため、窓の開始は残像がない時刻を選んだ（ステップ2は25.00、ステップ3は115.10）。矢印の経路は駒中心との距離を数値検証（ステップ1＝27.5px、ステップ2＝31.9px、ステップ3＝31.4px。駒は52px幅で隣と9pxしか隙間がなく、駒と駒の間を通る経路）。先頭フレーム・注釈フレームを目視確認し、ルール画面は3ステップ全ての duration・readyState=4 を確認。全体は57本目安で46本完了（61枚換算で46/61）。収録メモは docs/mockups/rules-video/NOTES.md。
- 2026-11-25 ルール動画「チェス」新規作成：旧デモ動画組の格上げ15本目。ch-step1（駒を選んで行き先をタップ）／ch-step2（チェックメイトで勝ち）／ch-step3（キャスリングでキングを守る）＋ chess-rules.html。CPU初級・白先手・制限時間なしで収録。node内チェスエンジン（negamax深さ2→4・αβ、perft検証済み）で実演。ステップ1は第10手のNxc6（ナイトがナイトを取る）、ステップ2は第12手のQxg6#（スカラーズメイト型）、ステップ3は第4手のO-O（キャスリング定型）。ステップ2は「Checkmate」カットが入る前にクイーン着地＋約0.3秒で切った。ステップ1・3はCPUの応手が早く着地の約1.3〜1.5秒後にCPUの駒選択（赤枠）が始まるため、raw_endを着地＋1.3秒以内に収めた（ステップ1は81.92で赤枠が映り込み81.40に短縮、ステップ3は28.51で黒の応手が着地済みだったため27.40に短縮）。矢印の経路は駒中心との距離を数値検証（ステップ1＝49.2px、ステップ2＝71.0px、ステップ3＝71.0px）。先頭フレーム・注釈フレームを目視確認し、ルール画面は3ステップ全ての duration・readyState=4 を確認。全体は57本目安で45本完了（61枚換算で45/61）。収録メモは docs/mockups/rules-video/NOTES.md。
- 2026-11-25 ルール動画「リバーシ」新規作成：旧デモ動画組の格上げ14本目。rv-step1（置くと挟んだ石が裏返る）／rv-step2（置けるのは挟めるマスだけ）／rv-step3（最後に多い方が勝ち）＋ reversi-rules.html。CPU初級・黒先手・制限時間なしで収録。negamax（深さ4・αβ・位置重み＋機動力＋隅）で第1局50-14の勝利まで実演（ステップ1は第19手の8個返し・2方向、ステップ2は第20手の点11個・5個返し、ステップ3は最終手で黒50・白14）。1回目の収録は自分のクリックがCPUの裏返しアニメと重なって窓の先頭が汚れたため、自分の番を検出してから2.2秒待ってから打つ方式で撮り直した。矢印の経路は石中心との距離を数値検証（ステップ1＝72.5px、ステップ2＝73px、ステップ3＝68.1px）。先頭フレーム・注釈フレームを目視確認し、ルール画面は3ステップ全ての duration・readyState=4 を確認。全体は57本目安で44本完了（61枚換算で44/61）。収録メモは docs/mockups/rules-video/NOTES.md。
- 2026-11-25 ルール動画「バックギャモン」新規作成：旧デモ動画組の格上げ13本目。bg-step1（サイコロを振って駒を進める）／bg-step2（バーから戻して相手の駒を打つ）／bg-step3（全部集めたら盤の外へ上げる）＋ backgammon-rules.html。CPU初級・白先手・制限時間なしで収録。堅実寄りソルバー（ヒット+20、ブロットの危険度は脅威1つあたり-10、ポイント作成+12）で第1局201秒で3シーン全部確保（ステップ1は12→7・目5、ステップ2はバーから24→21・目3でブロットを打つ、ステップ3は2→盤外・目3で初上げ）。ステップ2の窓は当初先頭にCPU手番の赤い選択枠と「CPU が考えています」が映ったため、13.9開始にずらして作り直した（ステップ3も同様に195.35開始）。先頭フレーム・注釈フレームを目視確認し、ルール画面は3ステップ全ての duration・readyState=4 を確認。全体は57本目安で43本完了（61枚換算で43/61）。収録メモは docs/mockups/rules-video/NOTES.md。
- 2026-11-25 ルール動画「ルドー」新規作成：旧デモ動画組の格上げ12本目。lu-step1（6が出たら家から出発）／lu-step2（相手の駒を取って家に戻す）／lu-step3（自分の色の道からゴールへ）＋ ludo-rules.html。CPU初級・4人・自分先手（赤）で収録し、貪欲ソルバー（取る＞ゴール＞自色の道＞出発＞前進）で実演。ステップ2は同じマスに重なった黄の駒2つを取って家に戻す場面。自分の手番開始時の金の「あなたの番です」バナー（約0.8秒、CPU対戦でも出る）が3本とも窓にかかったため、窓をバナー抜け後にずらして作り直した。先頭フレーム・注釈フレームを目視確認し、ルール画面は3ステップ全ての duration・readyState=4 を確認。全体は57本目安で42本完了（61枚換算で42/61）。収録メモは docs/mockups/rules-video/NOTES.md。
- 2026-11-25 ルール動画「チャイニーズチェッカー」新規作成：旧デモ動画組の格上げ11本目。chx-step1（隣へ1つ進む）／chx-step2（跳び越えて進む）／chx-step3（向かいの陣地へ）＋ chinese-rules.html。CPU初級・自分先手・2人で収録し、貪欲ソルバー（向かいの陣地までの距離合計を最小化）で実演。ステップ3は第20手の3段跳びでの陣地入り（勝ちまでの収録はせず、勝利条件を説明する構成）。矢印の経路はコマ位置を画像処理で検出し clearance を数値検証（ステップ3は盤の左側を回る経路で22.2pxを確保）。先頭フレーム・注釈フレームを目視確認し、ルール画面は3ステップ全ての duration・readyState=4 を確認。全体は57本目安で41本完了（61枚換算で41/61）。収録メモは docs/mockups/rules-video/NOTES.md。
- 2026-11-25 ルール動画「五目ならべ」新規作成：旧デモ動画組の格上げ10本目。gm-step1（石を置く）／gm-step2（相手の四を止める）／gm-step3（5つ並べて勝ち）＋ gomoku-rules.html。CPU初級・黒先手・標準（ちょうど5）で収録し、脅威数え上げソルバーで四三からの横5つ勝ちまで実演。先頭フレーム・注釈フレームを目視確認し、ルール画面は3ステップ全ての duration・readyState=4 を確認。全体は57本目安で40本完了（61枚換算で40/61）。収録メモは docs/mockups/rules-video/NOTES.md。
- 2026-11-25 ルール動画「ウサギと猟犬」新規作成：旧デモ動画組の格上げ9本目。hr-step1（ウサギを動かす）／hr-step2（猟犬の間を抜ける）／hr-step3（左端まで逃げ切る）＋ hare-rules.html。ウサギ側で逃げ切りまで実演。
- 2026-11-25 ルール動画「チェッカー」新規作成：旧デモ動画組の格上げ8本目。ck-step1（斜めに進む）／ck-step2（ジャンプで取る）／ck-step3（キングになる）＋ checkers-rules.html。ジャンプと王冠の昇格まで実演。
- 2026-11-25 ルール動画「ヘックス」新規作成：旧デモ動画組の格上げ7本目。hx-step1（石を置く）／hx-step2（相手の道をふさぐ）／hx-step3（向かい合う辺をつなぐ）＋ hex-rules.html。2手先読みで初級CPUに接続勝ちまで実演。
- 2026-11-25 ルール動画「ナインメンズモリス」新規作成：旧デモ動画組の格上げ6本目。mr-step1（コマを置く）／mr-step2（ミルで取る）／mr-step3（コマを動かす）＋ morris-rules.html。ミルの金の線と取り候補の表示まで実演。
- 2026-11-25 ルール動画「ヒット＆ブロー」新規作成：旧デモ動画組の格上げ5本目。hb-step1（数を当てる）／hb-step2（手がかりで絞る）／hb-step3（4ヒットで正解）＋ hitblow-rules.html。ソルバーで5回で当て切って勝利まで実演。
- 2026-11-25 ルール動画「コネクトフォー」新規作成：旧デモ動画組の格上げ4本目。c4-step1（コマを落とす）／c4-step2（リーチ）／c4-step3（4つ並べて勝ち）＋ connect4-rules.html。最下段の横並びで勝利まで実演。
- 2026-11-25 ルール動画「ヨット」新規作成：旧デモ動画組の格上げ3本目。ya-step1（サイコロを振る）／ya-step2（残して振り直す）／ya-step3（役で得点）＋ yacht-rules.html。Sストレート15点の得点場面を実演。
- 2026-11-25 ルール動画「ドット＆ボックス」新規作成：旧デモ動画組の格上げ2本目。dt-step1（線を引く）／dt-step2（箱を閉じる）／dt-step3（連鎖）＋ dots-rules.html。3×3盤で収録し、箱を閉じての連鎖（2箱連続取得）まで実演。
- 2026-11-25 ルール動画「マンカラ」新規作成：旧デモ動画組の格上げ1本目。mc-step1（種まき）／mc-step2（倉でもう一度）／mc-step3（横取り）＋ mancala-rules.html。カタログ実測で全60ゲームと判明し、格上げ組は31本（最終形はページ61枚）。収録メモと詰まり事象の注意は docs/mockups/rules-video/NOTES.md。
- 2026-11-25 ルール動画「人狼」新規作成：テキストのみ組21本目で、同組は全本完了。5人（人狼1・占い・霊媒・騎士・村人）で収録し、自分が人狼の完走対局を採用。wf-step1（役職が配られる）／wf-step2（話し合いと投票・追放）／wf-step3（夜の襲撃〜人狼陣営の勝ち）＋ wolf-rules.html。収録メモは docs/mockups/rules-video/NOTES.md。全体は57本中30本完了、残りは旧デモ動画組27本の格上げ。
- 2026-11-25 ルール動画「胸毛絶体絶命」新規作成。CPU1人・ボタン12個で収録。mg-step1（ボタンを押す）／mg-step2（残り2個の緊張場面）／mg-step3（点火〜アニメ〜ゲームオーバー）＋ munage-rules.html。ステップ2・3は同じ対局の終盤から連続で切り出し。収録メモは docs/mockups/rules-video/NOTES.md。テキストのみ組の残りは人狼のみ。
- 2026-11-25 ルール動画「坊主めくり」新規作成：テキストのみ組19本目。CPU1人・自分先手で収録。bz-step1（山札から引く）／bz-step2（姫で場札4枚を獲得）／bz-step3（坊主で手元3枚を場へ）＋ bozu-rules.html。山札の中身は読めないため実プレイを記録し、役の発生ログから場面を切り出し。収録メモは docs/mockups/rules-video/NOTES.md。残りは胸毛／人狼の2本。
- 2026-11-25 ルール動画「マインスイーパー」新規作成：テキストのみ組18本目。簡単（10×8・地雷10）・運任せのない盤面で収録。mn-step1（マスを開く・数字の意味）／mn-step2（旗を立てる）／mn-step3（全部開けてクリア）＋ mine-rules.html。論理ソルバー（数字の制約＋部分集合ルール）で実プレイしクリアまで収録。収録メモは docs/mockups/rules-video/NOTES.md。残りは坊主めくり／胸毛／人狼の3本。
- 2026-11-25 ルール動画「パクリス」新規作成：テキストのみ組17本目。ソロ（CPUなし・落ちる速さ ゆっくり）で収録。pk-step1（横1列そろえて消去）／pk-step2（1列空け＋I差し込みで4列消し『パクリス』）／pk-step3（Tスピンミニ）＋ pakuris-rules.html。頭脳は pakurisGame.rules の評価（深度2）＋ウェル制約フェーズ制、Tスピンは KICK 表シミュレーションで実行計画を立てて再現。収録メモは docs/mockups/rules-video/NOTES.md。残りはマインスイーパ／坊主めくり／胸毛／人狼の4本。
- 2026-11-24 ルール動画「ぶにょぶにょ」新規作成：テキストのみ組16本目。ソロ（CPUなし・落ちる速さ標準）で収録。bu-step1（同じ色4個で消去）／bu-step2（2れんさ）／bu-step3（3れんさ・280点）＋ bunyo-rules.html。盤面読みはSVG（#fbv0）の fill＋translate 座標から復元し、頭脳はゲーム内公開の bunyoGame.rules の評価関数を使用。残りはぱくりす／マインスイーパ／坊主めくり／胸毛／人狼の5本。
- 2026-11-24 ルール動画「スライドパズル」新規作成：テキストのみ組15本目。4×4・数字・標準シャッフルで収録。sl-step1（空きマスの隣だけ動く）／sl-step2（完成図モーダルで目標を確認）／sl-step3（最後のピースで完成、タイム表示）＋ slide-rules.html。A*ソルバー（マンハッタン＋linear conflict）で50手解法を通し再生。盤面が大きいため吹き出しは右パネルの空き領域に配置。残りはぶにょぶにょ／ぱくりす／マインスイーパ／坊主めくり／胸毛／人狼の6本。
- 2026-11-24 ルール動画「スパイダー」新規作成：テキストのみ組14本目。1種で収録（設定で 種類：スパイダー → マークの数：1種）。sp-step1（2→3への移動で伏せ札Aがめくる場面）／sp-step2（山札配布の別録画）／sp-step3（K〜A完成で組1/8）＋ spider-rules.html。評価関数＋1手先読みの自動プレイで13手目に完成を捕捉。配札カスケード中はDOMが完成して見えるため、安定判定は連続2回の読み取り一致で行う。残りはスライドパズル／ぶにょぶにょ／ぱくりす／マインスイーパ／坊主めくり／胸毛／人狼の6本。
- 2026-11-24 ルール動画「先頭フレーム」監査と修正（全60本）：ユーザー指摘「メニューから開く部分から映像が始まっている」を受け、全20ゲーム60本の先頭フレームを監査。メニュー・設定画面・空白・開始バナーが先頭に映っていた17本を修正（先頭トリム＋末尾フリーズ延長で尺と注釈の相対タイミングを維持、ガイスターstep1のみ配置フェーズを再収録）。条件を docs/mockups/rules-video/NOTES.md に明文化（先頭は盤面表示済みの対局場面から、提出前に先頭フレーム確認必須）。完成済み全20ゲーム分（60本＋ルール画面20枚＋NOTES）を asobi-rules-video-all-20261124.zip として引き渡し。

### 2026-11-23 / Muse / 追加9ゲームのルール説明（動画＋画面）を新規作成

- ユーザー指示により、追加9ゲーム全てのルール説明を「実際の盤面を録画した短い動画（ステップ別）＋補足＋ローカルルール＋コツ」の形式で新規作成した。成果物は docs/mockups/rules-video/ 配下（見本ページ9本＋動画27本＋NOTES.md）。アプリ本体への組み込みは未実施（Claude側の作業として引き継ぎ）。
- 動画の仕様（ユーザー指示で確定）: ステップボタンは左、動画は右に大きく、動画が終わると自動で次のステップへ。注釈は下帯ではなく吹き出し、矢印は塗り＋フチ＋影のある見栄えの良いもの、対象が表示されてからふわっと表示、他の要素に被せない、吹き出しは最低4秒表示。生成時に吹き出し幅を実フォント実測で自動拡張する仕組みを導入し、文字はみ出しを防止（生成スクリプトはClaude環境の ~/workspace/pw/mk_overlay.py）。
- コリドールは壁の出し方が動画で伝わらなかったというユーザー指摘を受け、ステップ2を作り直した（qd-step2-v3.mp4: 交点を押す→仮表示→向き切替→「壁を置く」で確定、をゆっくり実演）。
- バトルシップの操作仕様メモ: 配置は艦を選ぶ→マスを押して仮表示→「向きを変える」で回転→「ここに置く」。攻撃は敵の海域のマスを押して照準→「発射！」ボタン（クリックだけでは発射しない）。
- 現行クリップの一覧は引き継ぎメモ（HANDOVER-rules-video.md）に明記。旧版ファイル（-v2等が付く前のもの）は全て差し替え済みの旧版なので取り込まないこと。

### 2026-11-26 / Claude / 花札: 山札を引いた後、合う場札が無い時に「場に出す」ボタンが出ない不具合を修正

- 原因: `js/boards/table.js` の `hana` で、山札フェーズ(phase=1)は操作ボタンを全部除外していたため、合う場札が無い時に押せる「場に出す」が描画されず、「光っている場札から…」の灰色の案内だけが残って進めなくなっていた。
- 直し: phase=1 でも、光る場札(`tgt`)が無い時はボタンを出し、案内の文は光る場札がある時だけ出す。ユーザー了承(2026-11-26)。sw.js CACHE = asobipcfb-20261126-hanafuda-3。
- 確かめたこと(Playwright で花札を実際に 1 局プレイ): 合う札が無い時は「場に出す」が出て押せる、合う札がある時は従来どおり場札を選ぶ案内、局の終了まで進む。

### 2026-11-26 / Claude / ルール動画を全ゲーム分に拡大(61 本=59 ゲーム+スパイダー・マインスイーパー対戦)(未コミット)

- 引き継ぎメモ(HANDOVER-rules-video-20261126)の ZIP 2 点(見本 HTML 61・動画 183・NOTES.md)を取り込んだ。`tools/build_rule_steps.cjs` を、見本のファイル名とアプリの ID の違い(mj→mahjong・ohno→uno・texas→holdem・mine-versus→mineVersus)に対応させ、`assets/rule-steps/` は毎回作り直す形にした(旧版を残さない)。`js/rules-steps.js` は自動生成。
- 1 つのゲームに 2 種類の説明がある物は、ルール画面の上の切り替えで選ぶ(`RULE_VARIANTS`・`fillRuleSteps`): ソリティア=クロンダイク/スパイダー(対局中にスパイダーなら最初からスパイダー)、マインスイーパー=ふつう/対戦(メニューで対戦のタイルから開けば最初から対戦)。
- 動画が読み込めない時は文字だけの説明になる(前回の仕様のまま)。動画は約 41MB で sw.js FILES には入れていない。CACHE = asobipcfb-20261126-rulesteps-2。
- 確かめたこと(Playwright): ORDER の全 59 ゲームを PC 1280・スマホ 390 で開き、すべてステップ 3・節 3・動画の読み込み成功・横はみ出しなし。切り替え 2 組(solitaire→spider・mine→mineVersus)の動画切り替え。実機は未確認。
- 参考(メモより・対応しない): 花札の山札フェーズで「場に出す」ボタンが描画されない不具合(`js/boards/table.js` 325 付近のフィルタ)は、ユーザーの確認待ちなので直していない。

### 2026-11-24 / Claude / ルール説明の動画化(20ゲーム)をアプリに組み込み(未コミット)

- 引き継ぎメモ(asobi-rules-video-all-20261124)に従い、ルール画面を「上段=左にステップ・右に動画(終わると次のステップへ自動)、下に 補足 → ローカルルール → コツ」の形で組み込んだ。対象 20 ゲーム: war・takoyaki・butanoshippo・oldmaid・hearts・ginrummy・vulture・goita・quarto・geister・roulette・coyote・skull・liarsdice・incangold・take6・blokus・quoridor・battleship・chinchiro。それ以外のゲームは従来のルール画面のまま。
- 作り方: 見本 `<game>-rules.html` の文面・ステップを `tools/build_rule_steps.cjs <rules-video のフォルダ>` で取り出して `js/rules-steps.js`(自動生成。直接は直さない)にし、現行版の動画 60 本だけを `assets/rule-steps/` に入れる(旧版は取り込んでいない)。画面は `js/app.js` の `fillRuleSteps`(ルール画面 `fillRules` から呼ぶ)、見た目は `css/app.css` 末尾の `.rs-*`。見本の HTML と NOTES.md は `docs/mockups/rules-video/` に置いた(動画は assets 側にあるので重ねて置いていない。再生成する時はメモの ZIP のフォルダを渡す)。
- スマホ幅では、動画を上・ステップを下にした(見本は縦並びでステップが先だと動画が画面の下になるため)。
- sw.js: `js/rules-steps.js` を FILES に追加。**動画 60 本(約 17MB)は FILES に入れていない**(インストール時に一度に落とさないため)。ユーザー了承(2026-11-24): Web 版はオフラインで動画が出なくてよい。動画を読み込めない時は、動画の欄を消してステップの文だけの説明に置き換える(`fillRuleSteps` の error 処理・`.rs-novid`)。CACHE = asobipcfb-20261124-rulesteps-1。
- 確かめたこと(Playwright): PC 1280/スマホ 390 で 3 ゲーム(チンチロリン・戦争・ブロックス)がステップ 3 つ・節 3 つ・動画の読み込み・横はみ出しなし、ステップのボタンで切り替え、動画終了で次へ(最後は止まる)、動画を使わないゲーム(将棋)は従来表示。全 20 ゲームの文面は取り込み時に節の構成(補足/ローカルルール/コツ)と余分なタグ無しを確認。実機・全 20 ゲームの目視は未確認。

### 2026-11-24 / Claude / スマホの詳細シート(ゲーム説明): 中を動かしても後ろのメニューが動かない・横棒を下へ引いて閉じる

- ユーザー指摘: 下から出るゲーム説明のシートの下の部分を指で動かすと、後ろのメニューが動く。
- `js/app.js` の末尾に、シートが開いている間の touchmove を見る処理を足した: シートの中で動かせる所(`.scroll` など)は端まで来たら止め、動かせない所(ボタンの欄など)と暗い背景では後ろへ伝えない。上の横棒の段(`.detail-mobhd`、ボタン以外)を下へ引くとシートがついてきて、高さの 1/4(最大 120px)以上か速く引くと閉じる。足りなければ元に戻る。ゲームタブの部屋用の詳細欄(`online-detail`)も同じ。
- `css/app.css`: `.detail-mobhd` に touch-action:none、`.detail .scroll`・チャットのログに overscroll-behavior:contain。sw.js CACHE = asobipcfb-20261124-sheet-1。
- 確かめたこと(Playwright・Pixel 7 の幅、CDP のタッチ): 中身・ボタンの欄・背景を動かしてもメニューのスクロール位置が変わらない、中身が長い時は中だけスクロールする、横棒を少し引くと戻り、大きく引くと閉じる。実機は未確認。

### 2026-11-24 / Claude / みんなで遊ぶ（入口・ロビー）の見た目と並びを承認済み見本に合わせて作り替え（未コミット）

- 引き継ぎメモ（見本 entry-prototype2 / lobby-prototype3 / guest-prototype / dark-*）に従い、`js/online.js` の `room()` を入口（`roomEntry`）とロビーに分けて作り直した。機能・Firebase のやり取りは変えていない。
  - 入口: 「コードを入力」（4 枠。本物の入力欄を透明で重ね、4 桁そろうまで「参加する」はグレーアウト）・「部屋を作る」（設定なし。従来どおり既定の設定で作り、ロビーで変える）・「公開ルーム」の 3 枚だけ。「遊び方」の欄は削除。
  - ロビー: コードの帯（線画のコピーアイコン・人数の札）、メンバー枠（`roomMemberSlots`。全枠 128px 固定・空き枠も同じ大きさ・ホストの札は上の帯・管理は「…」→従来の `openPlayerActionSheet`）、チャット（高さ固定）、ルーム設定（項目名列＋操作列のグリッド・選択肢等幅・「観戦モード（あなた）」の行を追加 `data-specset`）、「部屋を出る」（`data-leavego`。ホスト 1 人の時はグレーアウト、押すとホストを引き継いで退出）と「部屋を解散する」（`data-dissolve`）を同じ大きさで並べた。ゲストは設定を値の表示のみ・ボタンは「部屋を出る」だけ。
  - チャット（`chatBox`、全画面共通）を吹き出しにした（`.msg.cb`／名前は小さく上、自分＝右・濃いベージュ、他人＝左・薄いベージュ、暗い色は dark 見本の色）。人狼の `.msg` は別なので変えていない。
  - ユーザーの指示（2026-11-24）: 左のレールのルームコード欄（`roomSummary`）は今のまま。ゲームタブの右欄（`onlineMenuDetail`）は「遊び方」だけ消す（`roomHowto` を削除）。
- 削除した物: 入口の「部屋を作る」の設定の行、「遊び方」の欄（ルーム画面・ゲームタブ）、ロビーの「観戦モード」ボタン（設定の行に移した）、「部屋を出る / 解散」の 1 つのボタン（2 つに分けた。レールのは従来どおり）、部屋のロックの補足「これ以上入れない」。
- CSS は `css/app.css` の末尾に `rl-` で始まる名前でまとめた。sw.js CACHE = asobipcfb-20261124-roomui-1。
- 確かめたこと（Playwright、状態を作って表示。Firebase は手元から繋がらない）: PC 1280／スマホ 390 で入口・ホスト（1・2・4 人）・ゲストに横はみ出しなし、枠の位置と大きさが人数で変わらない、アイコンの高さがそろう、札がアイコンに重ならない、操作列の左端が全行一致、選択肢が等幅、「部屋を出る」の有効/無効、172×50 の 2 ボタン、スタンプ 28 種のパネルが入力欄の上に開く、観戦切替、ダークモードの目視。実際の通信での回帰は未確認（CHECKLIST_PENDING の AB）。

### 2026-11-23 / Muse / 改善バッチのZIP引き渡し＋CPUカーソル未表示の修正＋ブロックス順位パネルの被り修正

- ユーザー指示（18:56/18:58）で、ZIP化の前に現行コードで文字被り検査とCPUカーソル表示確認を再実施した。
- カーソル確認で重大な不具合を発見: コヨーテ／スカル／ライアーズダイス／インカの黄金／6ニムトでは、CPU手番中にカーソル（#cpuCur）が一度も表示されていなかった（MutationObserverで実測）。原因は NINE_AIM の狙い先が、CPU手番中には存在しない操作ボタンや、相手の札ではない要素（6ニムトは自分の手札の同じ数字）を指していたため。修正: 狙い先が無い場合は各ゲームの相手席の要素（コヨーテ=相手のカード、スカル=相手の山、ライアーズダイス=相手のカップ、インカ=相手の駒、6ニムト=相手の伏せ札）へ寄せるよう nine.js の NINE_AIM を変更。修正後に5ゲーム全てでカーソル出現を確認（各約0.63秒表示）。ブロックス／コリドールは従来どおり表示、バトルシップ／チンチロリンは仕様どおり対象外。
- 文字被り再検査で1件発見し修正: ブロックス順位パネルの「リード」札が残りマス数字に約3px重なっていた → 札の高さを詰め、セルの上余白と見出し下の間隔を広げて解消（twelve.css）。再検査で全9ゲーム×PC/スマホ 被り・はみ出し0件。
- sw.js CACHE = asobipcfb-20261123-cursorfix-1。
- このバッチ一式（公開コミット 2ed8331 以降の全改善）を ZIP（asobi-batch-20261123-v2.zip）＋引き継ぎメモでユーザーへ引き渡し。コミット・プッシュは Claude が行う。なお公開ブランチはその後も進んでおり（SPI Web版の追加、カテゴリ見直し等）、core/games/*.mjs・フォント・ごいたアイコンは公開側が新しいため ZIP には含めていない。

### 2026-11-23 / Muse / チンチロリン席パネルの作り替え＋精算タイミングの緩和＋スマホ盤面の固定（未コミット・改善バッチ）

- ユーザー指摘3点への対応（js/boards/nine.js・css/twelve.css・sw.js CACHE=asobipcfb-20261123-cc-seat-2）:
  (1) 精算が早くて目が見えない → 席の結果ラベルはサイコロ静止後+約0.7秒、精算パネルは静止後+約1.3秒に遅らせ、精算パネルの表示保持も約3.5秒に延長（A.anim）。実測: 結果+750ms／精算+1350ms。※変遷: 初回+1.5秒→「まだ早い」で+2.6秒（動画承認）→ユーザー指示で半分の+1.3秒に短縮して確定。CACHE は cc-seat-3。
  (1c) ルール動画の注釈矢印が「崩れて見える」→ 線の組み合わせをやめ、塗りつぶしの多角形（白フチ付き）で描き直し。クリップは新しいファイル名で再送（cc-step1-v2／cc-step2-v2／cc-step3-v3）。
  (1b) パネル内の数字が変わっても数字以外は動かさない → チップ数のスロットを左寄せ＋固定幅に変更。検証でチップが実際に増減（100→90／100→110）する間、名前・親バッジ・数字スロット・結果欄の rect が全サンプルで不変であることを確認。
  (2) プレイヤー表示が枠に重なりガタつく・見にくい → 席を枠付き固定サイズパネル（.cc3-seat、PC 188×86／スマホ 152×78：アイコン・名前・親バッジ・チップ枚数・結果欄を内包、結果ラベルの色は明地用に濃色化）に作り替え、配置も盤内に収まる座標へ全面変更。
  (3) スマホで操作ボタン欄の出入りのたびに盤が拡縮・上下移動する問題を発見し修正 → fitNine は「幅・場面・ゲームが同じで拡大方向」の再フィットを抑止（縮小方向のみ追従）、.nine-scene.mob は上端アンカーに変更し中央寄せの縦移動を解消。全9ゲーム共通の土台修正。
- 検証（pw/cc_seat_check.cjs・同mob版）: PC/スマホとも席rectはサンプル全数（PC163件・スマホ186件）で完全一致（ガタつきなし）、枠・椀・他席との重なり0件、タイミング実測は上記。batch2b_check も ALL PASS、mob_shots の目視も問題なし。
- ルール動画のクリップ3点を新しい盤面・タイミングで撮り直し（docs/mockups/rules-video/）。ステップ3は最後の振りの開始から収録し、目が止まって約2.4秒見えてから精算パネルが出る流れを確認済み。

### 2026-11-23 / Muse / ルール説明の動画化・試作（チンチロリン、未コミット・承認待ち）

- ユーザー指示（文字だけのルール説明は全て失格／実際の盤面の録画＋矢印・文字の注釈／ステップを左側に分ける／数秒の短い動画）を受け、まずチンチロリンで試作。実プレイを録画し、3ステップ分の注釈付きクリップ（①振る 5.0秒 ②役が決まる 2.8秒 ③精算 5.0秒）を作成。注釈は赤い矢印＋下部（①のみ上部）のキャプション帯。
- 試作用UI（左にステップ一覧、右に動画、終了で次のステップへ自動進行）を docs/mockups/rules-video/chinchiro-rules.html に作成し、クリップ3点と共にユーザーへ提示済み。承認が得られたら同形式で残り8ゲーム分を作成し、ルール画面へ組み込む。

### 2026-11-23 / Muse / 改善バッチ2・3＋PC盤面の全面作り直し＋スマホ版移植＋バトルシップCPU配置の即時化（未コミット・改善バッチ作業中）

- バッチ2（js/app.js・js/boards/nine.js・css/twelve.css）: ブロックス=最後に置いたピースの金色二重枠＋集中線（相手の手のみ）、トレイのピース箱を全て均一な5×5キャンバス＋固定サイズに統一、PC右下に順位パネル（残りマス・数字部分は無変更）、CPU手番は行き先だけカーソル表示（.bk-aim不可視マーカー）、勝利カットインに500msの間、置けるピースがない時のカットイン。コリドール=駒タップ選択（黄色枠→移動先タップ）、壁の交点ドット常時表示＋当たり判定拡大＋同じ交点の再タップで向き切替、CPUカーソル用 .qd-aim、駒アニメーションは前位置から。ボタン常時表示＋グレーアウトをブロックス／コリドール／ライアーズダイス／コヨーテ／スカルに適用。クリック判定の根本原因（app.js の委譲セレクタに新規9ゲームの data-* 属性が未登録）を修正し属性を追加。
- バッチ3（js/app.js・css/app.css・css/twelve.css）: 結果画面の順位で自分の行だけ左にずれる問題を修正し順位数字を .rnum で幅固定。原因は2段重ねで、(1) 汎用 .me ルールの margin/border/width の漏れ、(2) .me の text-align:left が自分の行だけ継承され、他の行は結果ダイアログ側の center を継承して「N位」が中央寄せになっていたこと。.rrank li b に text-align:left を明示して解消。実測で全行の順位数字の左端が完全一致（327px×4行、自分の行が2位のケースでも一致）。右側共通UIの数字を tabular-nums＋最小幅で固定（strip の数字ラップ .snum 含む）。手番カットインは前の手が見えるよう遅延 120ms→800ms（全ゲーム）。実測: スカルで盤面が静まってから 812ms でカットイン（6ニムトでは公開アニメーションの終了待ちも加わり約4秒）。なお手番カットインは2人対戦（ローカル）では元々出ない仕様（3人以上／パス回し／通信のみ）。ボタンのホバーで brightness(1.14)＋影＋わずかな浮き上がり（:not(:disabled)）。ステッパー＋/−の色不一致を .step クラスで統一。ダウト宣言にカットイン追加＋リビール保持 2400→3800ms。検証: ホバー=実測 brightness(1.14)、ダウト保持=実測約9.2秒（保持＋次手番まで表示）を確認。
- サイズ安定の横断修正: 6ニムトのフェルトのモザイク感は app.css の pixelated 規則が nine 側 feltin に効いていたため（.nine-scene .ntable .feltin に image-rendering:auto）。インカの黄金チップは ✓ 用スロット常時確保＋em最小幅＋等幅数字で幅 123.2px 一定を実測。6ニムト相手タグ（選択済み表示の高さ予約）・スカル（●とパスの固定スロット）・チンチロリン（親バッジのスロット予約）も同種の修正。
- PC盤面の作り直し（見本 docs/mockups/<game>/board.png に全面準拠。スマホは各 render の mob 分岐で従来描画を保持→後に移植）: インカの黄金=石畳の道＋キャンプ＋神殿の全画面SVG（テントの接地影も追加）。スカル=暗い盤面＋革の円形マット（ユーザー承認済み）。6ニムト=茶色い盤面＋レーン＋扇形手札（ユーザー承認済み）。ライアーズダイス=角丸四角の卓＋ダイスを伏せて被せる形のカップ（金の輪にサイコロの紋章）。コヨーテ=緑の楕円卓＋数字だけのプレート＋履歴チップ（中央の大文字説明は廃止）。チンチロリン=席をアバター＋名前＋チップの山の明るい表示に（フェルトと3Dサイコロは維持）。ブロックス=クリーム色の地＋グレーの盤枠＋白いトレイ／順位パネル。コリドール=木枠＋市松模様。バトルシップ戦闘=敵の海域（左・大）／自分の艦隊（右・中）／下に両軍の艦隊バー。
- チンチロリン3Dサイコロ: クォータニオンで回る立方体ダイス（.ccf面・地面の影・高さで拡大縮小）に差し替え、中央の説明テキスト（.cc-tag 等）は削除、席の結果欄は最初から高さ固定。検証（2026-11-23 16:57、復旧後）: 静止した16回分・48個全てで「データ上の目」と「立方体の実際に手前を向いた面」が完全一致（全6種の目をカバー、向いた面のZ成分=1）。向かい合う面の合計7（1↔6／3↔4／2↔5）も確認。動画サンプル sample-roll-3d.mp4（自分の振り＋CPUの振り、約7秒）を docs/mockups/chinchiro-dice/ に保存しユーザーへ送付済み。
- バトルシップ: CPUが艦隊配置を考える演出を廃止（app.js cpuTurn で配置フェーズのみ待ち時間0）。実測: 自分の配置完了から戦闘開始まで約0.35秒。
- スマホ版移植: インカの黄金=縦蛇行の道の専用描画、スカル=縦3段構成、6ニムト=専用描画（手札の重なり拡大）、ライアーズダイス／コヨーテ=配置座標のスマホ分岐、チンチロリン=明るい席表示をスマホにも、ブロックス=明るい配色をスマホにも、コリドール／バトルシップ=見本と同構成を確認。全ゲームでスマホの文字被り・はみ出し0件、PC側の回帰チェックも全合格。
- 環境障害の再発: 2026-11-23 15:28頃から検証用 Chromium が起動直後に SIGTRAP（終了コード133）で落ちる状態が再発（今朝・午後の再発と同型）。実装済み変更は全てディスク上に無事。16:24頃に復旧し、残りの実測（順位・カットイン遅延・チンチロリン3Dの全6面と動画）を全て実施済み。
- 変更ファイル: web/pc-firebase/js/boards/nine.js、web/pc-firebase/css/twelve.css、web/pc-firebase/js/app.js、web/pc-firebase/css/app.css、web/pc-firebase/sw.js（CACHE を asobipcfb-20261123-batch3-2 に更新）。コミット・プッシュはしていない（バッチが揃った段階で ZIP＋引き継ぎメモを渡す）。

### 2026-11-23 / Muse / チンチロリンの画面まわりの修正（詰まり・はみ出し・質感・静止位置）（未コミット・改善バッチ作業中）

- ユーザー指摘4点への対応: (1)「あなた」周辺の文字が詰まりすぎ、(2) 自分のプレートが盤面エリアからはみ出している、(3) 盤面の質感が他のゲームと揃っていない、(4) サイコロが椀の端に固まるのが不自然。実測（PC）では、自分のプレートは y455〜557 で卓の下端（546）を 11px 超えて場面の下端（560）際まで出ており、木札との間隔は 0px、椀との間隔は 1px だった。
- レイアウト（js/boards/nine.js、PC のみ）: 椀を D 280→258・中心 y 258→238 にして全体を上へ詰め、木札の位置オフセット 28→32、自分のプレート 506→484。PC の木札は少し小さく（css: .nine-scene:not(.mob) .cc-tag で 17.5px／padding 5px 18px）。結果、間隔は 椀→木札 5px・木札→プレート 7px、プレート下端 535 で卓の内側に 11px の余白を持って収まった。スマホは元々余裕があり無変更。
- 質感: テーブルの markup を他のゲームと同じ `<div class="nine-table ntable rect cc-table"><div class="feltin"></div></div>` に変更し、専用だった .cc-table の単色グラデーション＋内側リング影の CSS は削除。クルミ材の木枠＋フェルト地模様（noise.webp）に統一した。
- サイコロの静止位置: offs を [(-0.34,-0.20),(0.35,-0.17),(0.01,0.30)] → [(-0.17,-0.11),(0.18,-0.09),(0.0,0.16)] に変更し、椀の縁ではなく中央付近に集まって止まるようにした（アニメーションのバネの目標も連動）。
- 検証: 修正後に同じ実測を取り直し、上記の数値を確認。軌跡サンプリングでも移動量・目の一致・エラーなしを再確認し、PC／スマホの画面を目視（docs/mockups/chinchiro-dice/）。サンプル動画 sample-roll.mp4（14秒、自分の振り＋CPU 2人分）も同フォルダに保存。
- 変更ファイル: web/pc-firebase/js/boards/nine.js、web/pc-firebase/css/twelve.css、web/pc-firebase/sw.js（CACHE を asobipcfb-20261123-cc-layout-1 に更新）。削除した要素: .cc-table の旧背景・影の CSS のみ。コミット・プッシュはしていない（改善バッチに合流）。

### 2026-11-23 / Muse / チンチロリンのサイコロアニメーションを全面やり直し（未コミット・改善バッチ作業中）

- ユーザー指摘「サイコロのアニメーションが全く不自然」への対応。旧演出は、サイコロが最終位置に固定されたまま目だけがランダムに入れ替わり、椀全体が揺れる（ccShake）もので、投げている感覚がなかった。
- 新演出（js/boards/nine.js の renderChinchiro の stage アニメーション差し替え）: requestAnimationFrame の簡易物理で、3個が約70msずつ遅れて椀の上部から少し大きめに投げ入れられ、接線方向の初速で椀の内側を回り、円い壁への反射（反発0.62＋接線摩擦）とサイコロ同士の衝突で跳ね返りながら減速する。転がっている間は目が約62ms間隔で入れ替わり、回転は角速度で減衰。後半は所定の静止位置へバネで寄せ、1個ずつ時間差で、わずかな傾き（±15°）を残して止まる。全体は約1.45秒×A.speed で、A.anim に登録して CPU の手番ペースと同期させた。
- 音: 壁への衝突で TILE（陶器に当たる音、衝突速度で音量可変）、サイコロ同士で WOOD を小さく、最後に全て止まったら WOOD を1回。55ms間隔の間引き＋最大12回まで。投げ始めの DICE 音は従来どおりフレームワーク側。
- ションベン対応: ルールONでションベンが発生した振りでは、最後の1個だけ壁を越えて椀の外（下方の卓上）へ飛び出し、そこで止まる。
- ネタバレ防止: 役の木札（cc-tag）と振った本人の席の結果表示は、サイコロが止まる頃（アニメーション時間の88%時点）まで遅らせて出すようにした（ccFadeIn、遅延はインラインスタイルで A.speed 連動）。精算パネルの遅延も同様に連動させ、CSS 側の既定値は .95s→1.3s に更新。
- 削除した要素: 椀全体を揺らす .cc-shake／@keyframes ccShake（js・css 双方から除去。参照が残っていないことを確認済み）。
- 検証: 軌跡サンプリング（50ms間隔）で PC／スマホとも各サイコロが椀の直径の1.3〜1.9倍の距離を移動し、目が約20回入れ替わり、最終位置・最終の目が描画データと一致することを確認。連続フレーム撮影でも「投げ入れ→内側を回る→跳ね返る→1個ずつ静止」の流れと、静止後に結果が出ることを目視確認（docs/mockups/chinchiro-dice/）。1ラウンドを最後まで進行させ、精算・チップ増減・次ラウンド開始までエラーなしも確認した。
- 変更ファイル: web/pc-firebase/js/boards/nine.js、web/pc-firebase/css/twelve.css、web/pc-firebase/sw.js（CACHE を asobipcfb-20261123-cc-dice-anim-1 に更新）。コミット・プッシュはしていない（改善バッチに合流）。

### 2026-11-23 / Muse / 新規9ゲーム全ての文字被り検査と、6ニムト／チンチロリン（PC）の被り修正（未コミット・改善バッチ作業中）

- ユーザーの求めで、新規9ゲーム全て（コヨーテ〜チンチロリン）×PC／スマホで「文字同士の重なり」と「場面からのはみ出し」を機械検査（場面内の全テキスト要素の矩形を pairwise 比較。開始直後＋ボタンを1つ進めた状態、6ニムトは静止状態まで繰り返し測定）し、全画面のスクリーンショットも目視した。証拠画像は docs/mockups/overlap-check/（個別画面＋一覧シート）。
- 見つけた被りは2件、いずれもPC版: (1) 6ニムト: 手札（下端512から上へ約105px）が4列目（398〜486）と重なり、4列目のカード数字と牛頭数が手札に隠れて読めなかった。(2) チンチロリン: 「○○ の振り ●○○」表示の下端が自分の席プレート上端と約6px重なり、文字の下半分がプレートに隠れていた。他の7ゲームとスマホ版は被り・はみ出しなし。
- 修正（js/boards/nine.js）: 6ニムトPCは列カード幅 62→58・列間隔 112→98・開始位置 62→48、手札カード幅 74→70、手札の位置 512→550、引き取り案内ラベルを 452→24（上部の空き帯へ）。チンチロリンPCは木札・振り回数表示の位置を 32→28（上へ）、自分の席プレートを 496→506（下へ）。あわせて css/twelve.css の .cc-tagwrap の gap を 5→3px。場面の外形サイズ（900×560）は不変。
- 再検証: 同じ機械検査を全9ゲーム×PC／スマホで再実施し、被り・はみ出し全て0件。6ニムトは静止状態の連続測定でも0件。修正後の画面も目視し、6ニムトは4列全てと牛頭数が読めること、チンチロリンは振り回数表示が全文読めることを確認した。
- 変更ファイル: web/pc-firebase/js/boards/nine.js、web/pc-firebase/css/twelve.css、web/pc-firebase/sw.js（CACHE を asobipcfb-20261123-overlapfix-1 に更新）。削除した要素はなし。コミット・プッシュはしていない（改善バッチに合流）。

### 2026-11-23 / Muse / 盤サイズ変動の修正（全9ゲーム）とブロックスのピンチ拡大・スマホレイアウト改善（未コミット・改善バッチ作業中）

- 盤サイズ変動の修正（js/boards/nine.js の stage / fitNine）: 「ゲーム開始後の最初のタップで盤が少し拡大する」不具合。原因は、再描画の最中に stage() が同期的に fitNine で盤エリアを測るため、一瞬だけ大きく測れた値（--ns）が固定されること（実寸は不変なのに拡大）。対策: 拡縮率を前回値から引き継いで描画し、確定は requestAnimationFrame（レイアウトが落ち着いた後）に遅らせた。新規9ゲーム全部×PC/スマホで、タップを繰り返しても --ns が不変なことを自動検証済み（全て合格）。
- ブロックス（同ファイル）: 右上の＋−ボタン（モバイルのみ表示）を廃止し、盤の中身だけをピンチで拡縮（1〜2.6倍、つまんだ位置を中心に拡大、拡大中は1本指ドラッグで移動、ピンチインで等倍に復帰）できるようにした。拡大した盤が共通部品（戻る・プレイヤー表示）へはみ出さないよう、盤の表示領域を場面内にクリップ（.bk-clip 追加）。
- ブロックスのスマホレイアウト: 空きスペースを詰めて盤を拡大（盤 500→524px、場面の高さ 880→760 に詰めて拡縮率アップ、ピース置き場は2段に圧縮）。実測で盤の表示幅が約300px→337pxに拡大。PC版のレイアウトは変更なし。
- 変更ファイル: web/pc-firebase/js/boards/nine.js、web/pc-firebase/css/twelve.css、web/pc-firebase/sw.js（CACHE を asobipcfb-20261123-zoomfix-blokus-1 に更新）。削除した要素: ブロックスの＋−ズームボタン（HTML/CSS/処理）。コミット・プッシュはしていない。ユーザーの指示で、改善バッチが揃った段階で ZIP＋引き継ぎメモを渡し、Claude が代理で公開する予定。

### 2026-11-23 / Muse / バトルシップの艦デザイン刷新と配置操作の改善（未コミット・公開はユーザーの指示待ち）

- 艦の描画（js/boards/nine.js の bsBoardSvg）: 従来の角丸ブロックを、真上から見た艦のシルエット（尖った艦首＋艦種別の砲塔・艦橋・煙突、潜水艦は細身＋司令塔）に変更。マスが大きい盤（cell>=26）は砲身などの詳細版、小さい盤は太いシルエット版。撃沈時は赤茶の艦体。艦隊リスト／配置リストの四角ブロックも同じ艦の小アイコン（bsShipIcon）に差し替え。ユーザーはデザインを承認済み（2026-11-23）。
- 配置操作の改善（同ファイル bsAttachPlaceTools を追加）: (1) 右端など盤外にはみ出す位置ではゴーストの起点を盤内に寄せるよう変更し、「タップしても反応しない」問題を解消。(2) 艦隊リストから盤へドラッグ＆ドロップで配置可能に（ドラッグ中は置ける場所が緑、置けない場所が赤で表示。離した場所が不正ならゴーストとして残す）。(3) 向き変更: PC は盤の右クリック、スマホ／PC 共通で同じマスの再タップでも回転。下の「向きを変える」ボタンは従来どおり残置。
- 被りの再検証と修正: 配置／対戦の両画面を PC・スマホで要素同士の重なりを機械的に検査し、重なりなしを確認。ただしスマホ対戦画面の結果表示（例「命中！ 巡洋艦（全長4）を撃沈！」）が艦隊パネルに届き得たため、スマホでは結果表示を小型化（css .bs-result.compact）して回避。配置パネルの案内文が枠からはみ出していた点も折り返しを許可して修正。
- 検証: ローカル実ブラウザ（Playwright）で操作テスト10項目（端タップ配置／再タップ回転／右クリック回転／ドラッグ配置ほか）全合格、被り検査も全場面で重なりなし。見本と検証画面は docs/mockups/battleship-v2/ に保存。
- 変更ファイル: web/pc-firebase/js/boards/nine.js、web/pc-firebase/css/twelve.css、web/pc-firebase/sw.js（CACHE を asobipcfb-20261123-ship-ux-1 に更新）。削除なし。コミット・プッシュはしていない（ユーザーの許可待ち）。

### 2026-11-23 / Claude（代理）＋Muse / 新規9ゲームの公開（コミット 2ed8331）と公開確認
- ユーザーの依頼により Claude がブランチ `ccr-efc07031-6exjqs` へコミット・プッシュした（コミット `2ed8331`、親 `b1b1bbb`、メッセージは引き継ぎメモどおり）。引き渡した zip 2点＋差分パッチの内容がすべて含まれている。
- 公開確認（Muse、2026-11-23 08:54頃）: 公開ページの `sw.js` が CACHE `asobipcfb-20261123-nine-impl-3` を返し、FILES に `js/boards/nine.js` と新規9ゲームのアイコンが含まれていることを確認した。GitHub 上のブランチ先端も `2ed8331` であることを確認した。
- ローカル作業ツリーの後片付けとして、除外していた既存アイコン26点の再生成差分を HEAD の状態に戻した（0バイトになっていた blackjack.webp も 14,406 bytes に復旧）。
### 2026-11-23 / Claude / 追加ゲームの分類の見直し・ごいたの「し」の字体
- 分類(`core/games/<id>.mjs` の `category`)を、遊ぶ道具で見直した。チンチロリン: サイコロだけ → CARD から BOARD(ライアーズダイス・ヨットと同じ)。インカの黄金: 宝と危険のカードの山をめくる → BOARD から CARD。ほかの追加ゲーム(コヨーテ・スカル・6ニムトはカード、ブロックス・コリドール・バトルシップ・ライアーズダイス・ごいた・ラミィキューブなどはボード)はそのまま。
- ごいたのアイコンの「し」だけ別の字体だった: `fonts/YujiBoku-Koma.woff2` は駒の字だけの縮小版で「し」が無かった。Google Fonts の Yuji Boku(OFL)から、今の 37 字+「し」で作り直した(`tools/subset_fonts.py` にも「し」を足した)。ごいたのアイコン画像 `assets/game-icons/goita.webp` を作り直し。対局中のごいたの駒の「し」も筆文字になる。`sw.js` のキャッシュ名を更新。
- 確かめたこと: 字体に「し」が入った(fonttools で確認)、アイコンの「し」が「香」と同じ筆文字、メニューで2つの分類が変わった。

### 2026-11-23 / Muse / 検証環境の復旧、最終目視 AA1〜AA6 の完了、バトルシップ／チンチロリンの表示不具合の修正
- ランタイム再起動（02:09頃）により検証環境が復旧した: Chromium（headless shell）がページ作成できるようになり、ファイル書き込みの EPERM も解消した。なお /tmp の二重マウントとゲスト全体の seccomp フィルタは残ったままでもブラウザが動作したため、それらは直接の原因ではなかった可能性が高い（再発時はまずランタイム再起動を試すのが有効、という知見）。
- 復旧を受けて最終目視 AA1〜AA6 をローカル実ブラウザ（Playwright＋headless shell、PC 1280×900／スマホ 390×844）で実施し、全て OK になった（`docs/CHECKLIST_PENDING.md` の AA 節に OK を付けた）。コリドールは壁のゴースト→向き変更→配置→CPU の応手、バトルシップは配置→照準→発射→被弾表示と秘匿、チンチロリンは振り・振り直し・精算（チップ増減とラウンド遷移、精算パネルの出現）まで実地で確認した。
- 目視で見つけた不具合を修正した（`js/boards/nine.js`／`css/twelve.css`）: (1) バトルシップ PC 戦闘画面で「敵の海域」の見出しが卓の上端で見切れ、「自分の海域」の見出しが敵盤に重なっていた → 敵盤を少し小さく（cell 32→30）し、両盤と見出しの配置を再調整。(2) バトルシップで無傷の自艦セルに被弾マーク（炎と×）が描かれていた → マークは被弾セル（hit）だけに描くよう修正。(3) バトルシップのスマホ表示で敵艦隊／自艦隊パネルが縦に重なっていた → スマホではパネルを compact 表示にして間隔を再調整。結果表示の位置も左下へ移動。(4) チンチロリン PC で自分のプレートが卓の下端からはみ出し、プレートを上げると結果表示（木札＋振り回数）と重なった → 木札の位置とプレート位置を微調整し、両方収まるようにした。
- あわせて `sw.js` の CACHE を `asobipcfb-20261123-nine-impl-3` に更新した。この修正分は、引き渡し済みの zip 2点とは別に、差分 zip（nine.js／twelve.css／sw.js／記録2ファイル）としてユーザーへ引き渡した（先の2点の後に展開すること）。

### 2026-11-23 / Muse / 非ブラウザ検証の再実施（全合格）と、公開方法の変更（Claude へ代理コミット・プッシュを引き継ぎ）
- ユーザーの指示により、ローカルブラウザが起動できない環境でも可能な検証を再実施し、全て合格した: (1) 変更した全 JS ファイルの構文チェック OK。(2) 9ゲーム全てのコアテスト（`tools/tests/test_<id>_core.mjs`）が ALL PASS。(3) 描画ハーネス（実コアを Node 上で駆動して nine.js の描画を検証）51項目 ALL PASS（コリドール／バトルシップ／チンチロリンの全状態・スマホ描画を含む）。(4) ルール説明は spec の `intro`＋`sections`（各3〜4節、全節にタイトルと本文あり）を9ゲーム全てで確認。
- ただし最終目視（AA2〜AA6）はブラウザでの目視でのみ可能なため引き続き未実施。公開後に公開ページで実施する。
- 公開方法の変更: この環境からは GitHub コネクタのスナップショット送信がテキストファイル専用で画像（.webp／.png）を送れず、通常の `git push` も認証情報がなく使えないため、ユーザーが別途 Claude に代理でコミット・プッシュさせる方式に変更した。変更ファイル一式（実装・見本・新規アイコン9点・sw.js・icon-images.js を含む。既存アイコンの再生成差分26点は含まない）を、30MB以下の zip に分割してユーザーへ引き渡した。コミット先はブランチ `ccr-efc07031-6exjqs`、ベースは `b1b1bbb`。
- なお作業ツリー上の `web/pc-firebase/assets/game-icons/blackjack.webp` は書き込み EPERM の影響で0バイトになっているが、これは再生成差分の除外対象であり、GitHub 上の正本は無事。引き渡し zip にも含めていない。

### 2026-11-23 / Muse / 検証環境の復旧確認と、9ゲームのルール説明の確認（コード変更なし）
- ユーザーの確認依頼を受けて再検証した。ローカル検証環境は**未復旧**: HTTP サーバーは「サーバーとクライアントを同一プロセスツリーで起動する」形では応答する（200 OK）ことを確認したが、Chromium（headless shell）はページ作成時に SIGILL（ILL_ILLOPN）で落ち、Playwright の launch は失敗する。リモートデバッグ起動も SIGTRAP で即終了する。よって AA2〜AA6 の最終目視は引き続き未実施。
- ルール説明は**書けていることを実証**: 9ゲーム全ての spec（`core/games/*.mjs`）に `sections`（各3〜4節）と `intro` があり、`core/extra-games.mjs` 経由で GameInfo に登録され、アプリのルール画面が呼ぶ `rulesJson`（実コアを Node で実行）で全9ゲーム分が正しく返ることを確認した（例: コリドール＝概要と目的／コマの移動とジャンプ／壁）。`js/rules.js` の `EXTRA_GAME_RULES` に9ゲーム分が無いのは仕様どおり（そちらは一部ゲームの上書き用で、通常は `rulesJson` 側が正）。
- コミット・プッシュは行っていない（ユーザーの許可待ち）。
- 追記（同日 00:35、ユーザーの「Codex では起動設定で重いファイルを一括読み込みしたことが環境の起動不良の原因だったことがある」という情報を受けて再点検）: アプリ側の起動時読み込みが原因かどうかを切り分けた結果、Chromium は 200 バイト程度の最小 HTML ファイルでも描画時に SIGTRAP で落ち、`--version` のみ正常。つまりアプリの重さではなくブラウザ実行環境そのものの不調と判断した。あわせて、この VM は自プロセスがほぼ無くても利用可能メモリが約 370MB/8GB しかない状態（共有セルのメモリ圧迫）で、重いものを起動時にまとめて読み込む形が不利に働く条件はそろっている。Firefox の追加導入も失敗。最終目視は引き続き環境復旧待ち。
- 追記（同日 01:17〜01:22、ユーザーの依頼で原因を本格調査）: 結論として、原因はアプリや検証コードではなく、この VM を包むプラットフォーム側のサンドボックス層にある可能性が極めて高い。根拠: (1) Chromium の死に方は内部チェック失敗の署名（int3→SIGTRAP／ud2→SIGILL）で、スタックトレースも取得できたが、落ちるのはページ作成時であり内容に依存しない。(2) 同日 00:07 までは同じ VM・同じバイナリで撮影できており、その間にコード側の変更はない（バイナリの更新時刻も不変）。(3) メモリ不足は圧迫解消後（空き約6.6GB）も再現するため除外。クリーンな環境変数・新規プロファイル・多数の起動フラグ（no-zygote／single-process／MojoIpcz無効／crashpad無効等）でも不変。(4) 環境側の異常を複数確認: ゲスト全体が seccomp フィルタ下（PID 1 でも Seccomp:2）、strace は起動直後に SIGTRAP で殺され追跡不可、/tmp に大きさの異なる tmpfs が二重にマウントされ不整合の温床になっている、通常のファイル書き込みが EPERM になる事象が断続的に発生（ブラウザのダウンロード失敗も同種）。プラットフォーム付属ブラウザは「ポリシーが必要」と正常な形で起動を拒否する。正確にどのチェックで落ちるかは、追跡ツール自体がプラットフォームに止められるため特定不可。復旧はプラットフォーム側の状態回復待ちで、定期チェック（3時間ごと）は継続中。

### 2026-11-23 / Muse / 新規9ゲーム（コヨーテ〜チンチロリン）の盤面をアプリへ実装
- ユーザーの承認（見本・アイコン・スマホ見本すべて合格、質感統一と被り解消の2点の修正指示つき）を受けて、全9ゲームの盤面を新規ファイル `web/pc-firebase/js/boards/nine.js` に実装し、`index.html`（script 読込＋ blokus/quoridor/battleship/chinchiro のコアモジュールを `window.__nineCore` へ公開）、`css/twelve.css`（9ゲーム分のスタイル追加）、`js/sfx.js`（9ゲーム分の効果音マッピング）、`js/app.js`（ORDER へ9ゲーム追加＝あそび箱59）、`js/boards/twelve.js`（状態文・カーソル照準・対象判定を nine.js へ委譲）、`sw.js`（FILES 追加・CACHE 更新）の配線を行った。共通部品（戻る・側板・設定）には変更なし。
- 実装上の要点: 場面方式（PC 900×560／スマホ 560×880 を自前 ResizeObserver で縮小し、盤の端が操作部に被らないようにした）。カード・コマの移動は FLIP で滑らかにアニメーション（1フレームで飛ばない）。他プレイヤー・CPU のカーソル表示と、アイコンつきプレイヤー名表示を全ゲームに適用（バトルシップは秘匿のため照準なし、チンチロリンは照準なし）。ライアーズダイスの盤は他のカードゲームと同じフェルト質感（`.ntable`）に統一。チンチロリンはお椀の中でサイコロの目が入れ替わりながら転がり、弾んで止まる専用アニメーション＋精算パネル（少し遅れて表示）。バトルシップは view の秘匿をそのまま描画（敵海域は自分の射撃結果のみ、撃沈艦だけ公開）。ブロックスは盤だけピンチズーム＋ドラッグ移動（スマホ）。
- 確かめたこと: コヨーテ〜ブロックスの6ゲーム＋6ニムトはローカル実機相当（Playwright）で対局・操作・PC/スマホ表示を目視確認。コリドールは初回撮影で SVG の原点ずれ（viewBox と座標系の不一致）を発見して修正し、回転変換と壁の矩形は Node で全席・全壁を計算検証。バトルシップとチンチロリンは、実コアを Node 上で駆動して全状態（配置・攻撃・観戦・サルボ・2〜6人・全ラウンド精算・スマホ）を描画ハーネスで検証し、バトルシップの照準タップ時の未定義変数クラッシュ1件を発見・修正した。ただし作業終盤にローカル検証環境（ブラウザ起動と localhost 接続）が使えなくなり、コリドール修正後・バトルシップ・チンチロリンの最終目視と、6ニムトのスマホ修正後の再撮影は未実施。環境復旧後に再確認すること（`docs/CHECKLIST_PENDING.md` の AA 節）。コミット・プッシュは行っていない（ユーザーの許可待ち）。

### 2026-11-22 / Muse / 新規9ゲームのスマホ版の盤面の見本（第1版）を作成
- ユーザーの指示により、全9ゲーム（コヨーテ〜チンチロリン）のスマホ版の見本を、各 `docs/mockups/<id>/` に追加（`mobile.png`・`<id>_mobile_board.js`・`shoot_mobile.cjs`、README にスマホ版の節）。撮影は 390×844、実際の対局画面（スマホ表示）の `#boardwrap` に盤だけを差し込む方式で、共通部品は無変更。
- 設計方針（ユーザーの指示）: 原則スクロールなしで1画面に収める（全ゲーム scrollHeight=844 を実測）。大事な情報はスマホで帯と重なる `#sidenote` に頼らず `#strip`・`#status`・盤の中へ。ブロックスのみ、実装時は盤だけのピンチズームを補助として許可する設計意図を README に明記（トレイ・操作部はズーム範囲外）。各ゲームの工夫: インカは道を縦蛇行に、6ニムトの手札は数字を左寄せインデックス化、バトルシップは敵海域を上段に大きく・自艦隊を下段に、ブロックスのトレイは盤の下の帯に。
- 確かめたこと: 9ゲームすべてのスマホ見本を目視確認（1画面収納・文字と目の判読・秘匿情報の非表示を含む）。アプリへの実装はまだ（ユーザーの指示待ち）。コミット・プッシュは行っていない。

### 2026-11-22 / Muse / 残り8ゲームの盤面の見本（第1版）と、新規9ゲームのアイコンを作成
- ユーザーの指示により、バトルシップ以外の8ゲーム（コヨーテ・スカル・ライアーズダイス・インカの黄金・6ニムト・ブロックス・コリドール・チンチロリン）の盤面の見本を、バトルシップと同じ方式（実際の対局画面の `#boardwrap` に盤だけを差し込んで撮影、共通部品は無変更）で作成。各 `docs/mockups/<id>/` に `board.png`・差し込み用JS・撮影スクリプト・README の4点。場面はいずれも対戦途中（手番・宣言・チャレンジ・同時選択など、そのゲームの判断場面）。
- アイコン: 新規9ゲームの絵を `web/pc-firebase/js/art.js` の `AR` に追加し、`node tools/build_game_icons.cjs` で画像化（`assets/game-icons/` に9点を追加、`js/icon-images.js` は道具が再生成）。`sw.js` の `FILES` に9点を追加しキャッシュ名を更新。道具の再生成で既存アイコン25点のバイナリも更新されたが、旧版と並べて見た目が変わっていないことを確認した（将棋・麻雀・戦争・たこ焼き・ソリティアで照合）。
- 確かめたこと: 9ゲームすべての見本画像と、新規9アイコンを並べたシートを目視確認。ブロックスは配置データ（角接触のみ・重なりなし）を検証スクリプトでも確認済み。アプリへの実装はまだ（ユーザーの了承待ち）。コミット・プッシュは行っていない。

### 2026-11-22 / Muse / バトルシップの盤面の見本（第1版・PC版）を作成
- ユーザーの能力テストとして、盤面デザインの一部を担当。`docs/mockups/battleship/` に見本一式（`battleship_board.js`・`shoot.cjs`・`board.png`・`README.md`）を新規作成。munage の見本と同じ方式で、実際の対局画面（リバーシの画面を借用）の `#boardwrap` に盤だけを差し込んで撮影。共通部品（左上の戻る・右の側板・左下の歯車）には変更を加えていない。
- 盤の内容: 対戦途中の場面。左に敵の海域 10×10（座標 A〜J・1〜10、射撃結果のみ表示し、撃沈した艦だけ船体を見せる。下段に敵艦隊のチップ）、右に自分の艦隊 10×10（小型）と被弾チップ。照準マスは行・列の帯と丸い照準で示す。
- 確かめたこと: 実画面に差し込んで撮影し、共通部品がそのままであること・盤の収まりを目視で確認。アプリ本体への実装はまだ（ユーザーの了承待ち）。コミット・プッシュは行っていない。

### 2026-11-22 / Muse / 新規5ゲームのコア実装（6ニムト・ブロックス・コリドール・バトルシップ・チンチロリン）
- ユーザーの指示により、盤面デザインには触れずゲーム処理（コア）のみを実装。コヨーテ・スカル・ライアーズダイス・インカの黄金は既存実装のテスト合格を再確認したのみ。
- **エンジン**（各 `web/pc-firebase/core/games/<id>.mjs` 新規）: take6（No.48、同時選択＋列選択フェーズ、professional / to66）、blokus（No.49、21ピース・角接触、20×20 / duo 14×14）、quoridor（No.50、壁の経路保証BFS、2〜4人）、battleship（No.51、配置＋攻撃、salvo / chain / noAdjacent、view の艦位置マスク）、chinchiro（No.52、全役と倍率精算、bankerInstant / shonben）。いずれも隠し情報は view でマスクし、CPU（brain）を実装。
- **登録・試験・資料**: `web/pc-firebase/core/extra-games.mjs` に5件を登録、`web/pc-firebase/sw.js` の `FILES` とキャッシュ名を更新、テスト5件（`tools/tests/test_{take6,blokus,quoridor,battleship,chinchiro}_core.mjs`）を新規作成。引き継ぎ資料はまとめて `docs/NEW_GAMES_CORE_SPEC_FOR_AI.md` に作成（ゲームごとの個別ファイルは作っていない）。
- 確かめたこと: `tools/tests/test_*.mjs` 全13件合格、エンジン経由（カタログ・rulesJson・CPU完走）のスモークテストも代表オプションで合格。未実装: 盤面UI・メニュー（`ORDER`）登録・アイコン（別AIへ引き継ぎ）。コミット・プッシュはユーザーの指示があるまで行わない。

### 2026-11-22 / Claude / マインの拡大・ぶにょぶにょをさらに軽く、パクリスの回転ボタンと「パクリス」の字
- マインスイーパーの拡大(`js/mines.js` の `applyZoom(live)`): 指で広げている途中・ホイールの途中は盤ごと `transform: scale` で拡大し、指を離した時(ホイールは止まって 0.16 秒後)にマスの大きさ `--zs` を変えて並べ直す。24×20 のピンチ 40 フレームで、スタイル+配置の計算 約 1000ms → 約 40ms。
- ぶにょぶにょ(`js/bunyo.js` の `frameTick`): 層を 5 枚に(止まっている粒 base / 落ちている・着地でつぶれている・消える粒 anim / 操作中の組 pair / 組のふち rim / 落ちる所の印 fx)。base は中身が変わった時だけ(前は動かす・回すたびに描き直していた)。組は向きが決まった形を 1 回描き、回る途中は CSS の rotate で回す。ふち・印の明滅は層ごと CSS の不透明度(`.flayer.fglow`)。落とすのを含めた 10 秒の操作で描画 約 11.6 秒 → 約 1.4 秒(Pixel 7 の大きさ・手元の Chromium)。
- パクリス: スマホ(`isMob()||isTouchDevice()`)では NEXT の下に左回し・右回しのボタン(`.frot`)。盤を軽くたたいて回すのは残した。4 段消しは札(タグ)をやめ、ぶにょぶにょの「れんさ!」と同じ字の演出で「パクリス」(`hooks.word`・`.fchain.fword`)。
- 確かめたこと: 各画面の見た目(スクリーンショット)・ピンチ後の倍率と並べ直し・4 段消しの字・`test_falling_rules`。未確認: 実機。

### 2026-11-22 / Antigravity / インカの黄金(`incangold`, No.47)コア処理実装＆引き継ぎ資料作成
- ユーザーの指示により、盤面デザインには触れずゲーム処理の中身のみを実装。
- **エンジン**(`web/pc-firebase/core/games/incangold.mjs` 新規): 3〜6人・全5ラウンド対応、宝石15枚・障害5種×3枚・遺物5枚（オプション有無・単独帰還時のみ獲得5点/10点）、道への余り宝石配置＆帰還時均等割り、同種障害2枚バースト＆原因障害1枚の永久除外、同時選択マスキング、バースト確率計算＋席別リスク個性付きCPU AI(Lv0〜2)を実装。
- **登録・試験・資料**: `web/pc-firebase/core/extra-games.mjs` に登録、`web/pc-firebase/sw.js` の `FILES` 更新、`tools/tests/test_incangold_core.mjs` 新規作成（全項目通過）。UI引き継ぎ仕様書 `docs/INCANGOLD_SPEC_FOR_AI.md` を作成。
- 確かめたこと: `node tools/tests/test_incangold_core.mjs`、`node tools/tests/test_extra_12_games.mjs` 全通過。未実装: 盤面UI・デザイン・メニュー(`ORDER`)登録（別AIへ引き継ぎ）。

### 2026-11-22 / Antigravity / ライアーズダイス(`liarsdice`, No.46)コア処理実装＆引き継ぎ資料作成
- ユーザーの指示により、盤面デザインには触れずゲーム処理の中身のみを実装。
- **エンジン**(`web/pc-firebase/core/games/liarsdice.mjs` 新規): 2〜6人対応、各自5ダイス、宣言上書き・ダウト判定・脱落・最終生存者勝利、ローカルルール（1のワイルド扱い＋半分上書き / ジャスト宣言：他全員−1個・自分＋1個回復）、隠匿情報マスキング、決定論的PRNGダイスロール、二項分布確率ベースのCPU AI(Lv0〜2)を実装。
- **登録・試験・資料**: `web/pc-firebase/core/extra-games.mjs` に登録、`web/pc-firebase/sw.js` の `FILES` 更新、`tools/tests/test_liarsdice_core.mjs` 新規作成（全項目通過）。UI引き継ぎ仕様書 `docs/LIARSDICE_SPEC_FOR_AI.md` を作成。
- 確かめたこと: `node tools/tests/test_liarsdice_core.mjs`、`node tools/tests/test_extra_12_games.mjs` 全通過。未実装: 盤面UI・デザイン・メニュー(`ORDER`)登録（別AIへ引き継ぎ）。

### 2026-11-22 / Antigravity / スカル(`skull`, No.45)コア処理実装＆引き継ぎ資料作成
- ユーザーの指示により、盤面デザインには触れずゲーム処理の中身のみを実装。
- **エンジン**(`web/pc-firebase/core/games/skull.mjs` 新規): 3〜6人対応、花3枚・ドクロ1枚、初期配置→追加/チャレンジ→セリ→めくり（自分の山優先必須）→成功(+1pt)/失敗(自分のドクロは選択喪失 `discard_own`、他人のドクロは決定論的PRNGでランダム喪失・脱落判定)、オプション（人数3〜6・勝利ポイント2pt/1pt時短）、隠匿情報マスキング、CPU AI(Lv0〜2)を実装。
- **登録・試験・資料**: `web/pc-firebase/core/extra-games.mjs` に登録、`web/pc-firebase/sw.js` の `FILES` 更新、`tools/tests/test_skull_core.mjs` 新規作成（全項目通過）。UI引き継ぎ仕様書 `docs/SKULL_SPEC_FOR_AI.md` を作成。
- 確かめたこと: `node tools/tests/test_skull_core.mjs`、`node tools/tests/test_coyote_core.mjs`、`node tools/tests/test_extra_12_games.mjs` 全通過。未実装: 盤面UI・デザイン・メニュー(`ORDER`)登録（別AIへ引き継ぎ）。

### 2026-11-22 / Antigravity / コヨーテ(`coyote`, No.44)コア処理実装＆引き継ぎ資料作成
- ユーザーの指示により、盤面デザインには触れずゲーム処理の中身のみを実装。
- **エンジン**(`web/pc-firebase/core/games/coyote.mjs` 新規): 2〜6人対応、全36枚（通常32枚＋特殊4枚 `×2`, `MAX→0`, `?`, `0(夜)`）、オプション（人数・特殊カード抜き・ライフ数1〜3）、隠匿情報マスキング（自分だけ非公開・他全員公開）、決定論的PRNGによるリシャッフル再現性、未公開プール確率計算ベースのCPU AI(Lv0〜2)を実装。
- **登録・試験・資料**: `web/pc-firebase/core/extra-games.mjs` に登録、`web/pc-firebase/sw.js` の `FILES` 更新、`tools/tests/test_coyote_core.mjs` 新規作成（全項目通過）、`tools/tests/test_extra_12_games.mjs` のカタログ件数チェックを `>= 43` に調整。UI実装用の引き継ぎ仕様書 `docs/COYOTE_SPEC_FOR_AI.md` を作成。
- 確かめたこと: `node tools/tests/test_coyote_core.mjs`、`node tools/tests/test_extra_12_games.mjs`、`node tools/tests/test_roulette_core.mjs` 全通過。未実装: 盤面UI・デザイン・メニュー(`ORDER`)登録（別AIへ引き継ぎ）。

### 2026-11-22 / Claude / カードの動きで字・マークの大きさが変わる・坊主めくりの札の裏を和柄に
- ユーザー「ソリティアなどで、めくった時などに文字の大きさや記号が変わる。カードとして変わらないので自然に」「坊主めくりの裏が洋風なので和風に、背景とかぶらないように」。
- **ソリティア**(`js/boards/extra.js` の `solFloat`): 浮かせて飛ばす札の `--w` を `Object.assign(el.style, {'--w': …})` で入れていたが、CSS の変数はこれでは入らず、飛ぶ間だけ既定の小さい札の大きさの字・マーク(PC で 24.7px→14.4px)になり、着くと元に戻っていた → `style.setProperty('--w', …)`。測って、飛ぶ間・めくる間の字の大きさ・字体・位置が着いた後と一致することを確かめた(PC・スマホ)。
- **表になる札**(`.pc.flipin`。神経衰弱・ポーカー/ホールデムの見せ合い): CSS の `flipc` は表の札を裏返し(rotateY 180°)から回していたので、前半は表の字・マークが左右反対に見え、途中で 1.08 倍にふくらんでいた → `js/app.js` の `A.board` で、描いた後に `.pc.flipin` を共通の `flipCard`(裏と表を重ねて回す)でめくる。
- **場に出す札**(`js/boards/table.js` の `fly`): 0.8 倍に縮めて 40° 傾けて飛ばしていた → 大きさは変えず、傾きは 14°。自分の手札から出す札は最初から見える(薄くしない)。
- **坊主めくりの札の裏**(`css/app.css` の `.poet-card.back` と山の側面): 紺に金の丸 → 臙脂(#7a1d29)の地に金の青海波(SVG の模様を背景に)、金の縁は残した。山の側面の色も合わせた。
- `sw.js` のキャッシュ名。
- 確かめたこと(Chromium・PC 1366×768・iPhone 13 の大きさ): 上の測定、神経衰弱で裏から表へめくれる、坊主めくりの山札・引く途中・場札の見た目。`test_extra_12_games`。未確認: スパイダーの配る動き(同じ処理を通る)、実機。

### 2026-11-22 / Claude / スマホの 1 画面表示・終わった後の画面・戻る確認・軽くする・パクリスの HOLD と早送り
- **スマホで 1 画面に収める**(`.screen.fit`。`css/app.css` の末尾): マインスイーパー(MineLink と同じ並び: 上に旗の数・時間、盤が残りいっぱい、下に 開く/旗 `.mine-tapseg`)・スライド・ぶにょぶにょ・パクリス・坊主めくり。共通の側板は下に小さく(札を横に並べ、操作の説明の欄は隠す)。落ち物は `sizesFor` を画面の高さから計算し、はみ出したら `mountViews` で小さくして描き直す。CPU 対戦は相手の盤(つぎは隠す)と勝ち星の表を横に並べた。盤の上は `touch-action:none`。全画面で `overscroll-behavior-y:none`(引っぱって読み込み直すを止める)。
- **終わった後の画面**: 共通の部品 `extraResultBox`・`extraResultLayer`・`setExtraResult`(`js/app.js`)を作り、マインスイーパー(ひとり・協力: 勝ち負け・広さ・タイム・自己ベスト、待った・メニュー・もう一度)・対戦(順位とタイム)・スライド・ぶにょぶにょ/パクリス(ひとりの終わりと優勝時。途中の回は今まで通り盤の上の短い表示)・坊主めくり(順位と枚数)に入れた。ゲストは「ホストが次を始めるのを待っています」。
- **戻る時の確認**: スライド(`slideGame.exit`)・ぶにょぶにょ/パクリスのひとり(`fallingMatch.exit`)に追加、Esc・ブラウザの戻るでも同じ。`board-match.js` のゲストにも確認を追加。
- **軽くした**: スライドのピースを left/top でなく transform で動かす(描き直しが約 1/20)。ぶにょぶにょの盤を 3 層(積もった粒・操作中の組・光る印)にし、組の移動は位置をずらすだけ(描画の時間 3.7 秒→0.4 秒/10 秒)。パクリスは積もった分と落ちている分を別の層に。`FFX` の canvas を、何も描いていない時は毎フレーム消し直さない(パクリスの処理全体 2.3 秒→0.4 秒/10 秒)。
- **パクリス**: HOLD(C/Shift・HOLD の枠を押す・上へはらう。1 ブロックに 1 回)、↓を押している間/盤の長押しで早送り(`FAST_MS` 40ms)、底に着いてから `LOCK_MS` 500ms 待って固める(動かす・回すと数え直し 15 回まで)。長押しの早送りはぶにょぶにょでも効く。
- 触ったファイル: `js/app.js`・`js/mines.js`・`js/mine-versus.js`・`js/slide.js`・`js/bunyo.js`・`js/pakuris.js`・`js/falling-match.js`・`js/falling-fx.js`・`js/poet-cards.js`・`js/board-match.js`・`css/app.css`・`css/falling.css`・`sw.js`(キャッシュ名)
- 確かめたこと(Chromium・iPhone 13/SE/Pixel 7 の大きさ・PC 1366×768): 各画面でページの高さ=画面の高さ、終わった後の画面、戻る時の確認(スライド・ぶにょぶにょ・パクリス・マイン・坊主めくり)、HOLD、早送り 20 段 0.84 秒・着地後 0.53 秒で固まる。`test_falling_rules`・`test_extra_12_games`。未確認: 実機の重さ(手元は性能の高い PC の Chromium)、Firebase でのマイン対戦・落ち物の部屋対戦の結果の画面、Python の UI 試験(この環境に無い)。

### 2026-11-22 / Claude / ルーレット: みんなで同時に賭ける(CPU も通信対戦も)・席ごとのカーソル
- ユーザー「順番ずつではなく、みんなで置いて、みんなのカーソルを出し、どう置いているか・どこで迷っているかをリアルタイムで見えるように」。
- **規則**(`core/games/roulette.mjs`): 手番をやめ、全員が同時に賭ける。手は「席 × `SEAT_MOVE`(1000000) + 手」。`legalFor/isLegalFor/playFor(s, 席, 手)` を席ごとに持ち、戻すの履歴(`hist`)・手数(`steps`)も席ごと。確定した席はその回はもう置けず、全員が確定したら精算。`toMove` はまだ確定していない最初の席。CPU(`chooseRouletteMove`)も席を含めた手を返す。
- **エンジン**: `core/extra-games.mjs` に `ExtraConcurrentRules`(同時進行の規則の入れ物。`os(s, 席)` で席ごとの合法手)を足し、`asobi-pc-core.mjs` で `ConcurrentRules` として登録。仕様に `concurrent: true` のゲームはこれで包む。
- **通信**(`asobi-pc-core.mjs`): ホストがゲストの手を受ける所(`setup$lambda_3`)と当てはめる所(`setup$lambda_1`)で、同時進行のゲームは「手の番号が今と同じ」を求めず、手に含まれる席がその人の席で、今も合法なら、今の番号で受ける(同時に押すと番号がずれて断られていたため)。ゲストが受ける順番(ホストの番号順)は変えていない。
- **画面**(`js/app.js`): 通信対戦でもルーレットは同時進行(`concurrent`)。CPU は席ごとのタイマーで自分のペースで賭け(`runRouletteCpus`・`rouletteCpuLoop`。回転盤の表示・カットインの間は待つ)、席ごとの色・名前のカーソル(`seatCursorTo`。55% の確率でほかの枠に寄ってから置く=迷う)。通信対戦の CPU はホストだけが動かし、ゲストにはホストの CPU の手をその席のカーソルで見せる(部屋の人がいない席 = CPU)。人のカーソルは今まで通り各自の画面から同期。状態の文は「〇〇の番」でなく、自分が賭け中/ほかの人の確定待ち。`js/boards/roulette.js` は自分の席(`b.me`)の分だけ扱い、送る手に席を足す。名前の札は確定していない人全員を「ベット中」に。`js/sfx.js` の確定の音の判定も席を除いて。
- 試験: `tools/tests/test_roulette_core.mjs` を席を含めた手に直し、4d(混ぜて置ける・戻すは席ごと・全員確定で回る)を追加。
- 確かめたこと(Chromium): 3 人(自分+CPU 2)で、自分が置いている間に CPU 2 人も置き、2 つのカーソルが同時に動く(PC)。スマホは CPU のカーソルは出さず置く枠が光る(今までと同じ決まり)。模擬通信(ホスト+ゲスト+CPU)で、同時に 4 回ずつ押しても全部受けられ、両方の画面の賭けが一致、ホストにはゲストのカーソルと CPU のカーソル、ゲストにも CPU のカーソル、全員確定で回り出目も一致。2 人で 0 枚 → 決着と結果の画面、3 人で 0 枚 → 回転盤が消えてから CPU が賭ける。`test_roulette_core`・`test_extra_12_games`・`test_spider_core`。未確認: 本物の Firebase・スマホ実機、CPU 操作を任せた席(自動 CPU)の同時進行。

### 2026-11-22 / Claude / 結果の画面でも設定を開ける、ルーレットのパス禁止
- 結果の画面(`.resultlayer` z-index 15)が設定の歯車(`.play-settings` 12)を覆って押せなかった → 歯車を 16 に。全ゲーム共通。PC・スマホで、結果の画面の上で歯車が押せて設定の画面が上に出る・項目を切り替えられることを確かめた。
- **ルーレットの規則の変更(ユーザーの指示)**: チップを 1 枚も置かずに確定(パス)できない(`core/games/roulette.mjs` の `legalMoves`・`isLegal` で `MOVE_CONFIRM` は賭けが 1 枚以上の時だけ)。CPU も、まだ置いていない時は確定せず一番小さいチップを置く。`docs` は下の仕様書、試験 4c を追加、3 の出目探しは 1 枚置いてから確定するように直した。

### 2026-11-22 / Claude / 裏でも音を鳴らすを初期設定に、設定の項目の枠の切れ、ルーレットの回し始めの間と増減の表示
- `js/state.js`: 「バックグラウンドでも音を鳴らす」(`bgSound`)の初期値をオンに。前のオフのまま保存されている人も 1 回だけオンにする(`store` の `bgSoundOn1` で 1 回だけ。その後は本人の設定通り)。
- 設定の項目の一覧(`.setcats`): 対局中の設定ではスクロールする箱(`overflow:auto`)なので、選んだ項目の外側 1px の枠が上と左で切れていた → `.setcats{padding:2px}`。
- ルーレット(`js/boards/roulette.js`): 回転盤が浮き出てから 0.5 秒(`PRE_MS`)待って回し始める(回る音もそれに合わせる。CPU の待ちにも足した)。回し終わった後、自分の増減(+は緑・−は赤・±0)を回転盤の下寄りに大きく出す(`netBadge`・`.rq-net`。賭けていない回・観戦中は出さない)。
- 確かめたこと(Chromium・PC と iPhone 13): 回転盤が出てから回り始めるまで約 0.47〜0.49 秒、音も同じ時。増減の表示が実際の増減と一致。設定の枠が切れない。`bgSound` の初期値がオン。`test_roulette_core`。

### 2026-11-22 / Claude / ルーレット: 結果の理由の括弧書きを消す・CLAUDE.md に「入れる前に必要か判断する」
- ユーザー「(2番以外のチップが0枚) の括弧の中もいらない。明らかに分かる説明は不要。入れる前に本当に必要か・適切か判定して」。
- `core/games/roulette.mjs`: 2 人以上の終わりの理由を「第Nラウンドで決着」「全Nラウンド終了」だけに(括弧の中の勝者・枚数は見出しと表に出ている)。1 人の時の理由(増減の枚数)は、ほかに出ないので残した。`docs/ROULETTE_SPEC_FOR_CODEX.md` も直した。
- `CLAUDE.md` の「画面を見れば明らかなことは、文で書かない」に、入れる前に必要か・適切かを判断すること、ほかの所に出ていることも書かないこと、ルーレットの例を足した。

### 2026-11-22 / Claude / ルーレット: 選んだチップの輪の欠け(再)、勝ち負けの音をカットインに合わせる
- 選んだチップの金の輪(浮かせ 6px・1.1 倍・輪 6px)の上端が、チップの欄より PC で 1px・スマホで 4.7px 上に出て盤の下に隠れていた(前回の余白 10px では足りず、幅 1000px 以上は別の指定 8px で上書きされていた)→ `.rq-denoms` の上の余白を 16px(幅 1000px 以上は 12px)。6 つの画面の大きさで輪の上端が欄の内側に入ることを測った。
- 勝ち負けの音(`js/app.js` の `showResult`): 決着した瞬間に鳴っていたため、ルーレットでは回転盤が回る前に鳴っていた → カットインが実際に出た時(`cut` の `onShow`)に鳴らす。カットインを出さない設定・アニメーションの省略の時は今まで通りすぐ鳴らす。**全ゲーム共通の変更**(ほかのゲームはカットインがすぐ出るので、聞こえ方は変わらない)。
- 確かめたこと(Chromium): 2 人で 0 枚 → 回転盤が消えた後、LOSE の音とカットインが 1ms 差で出る。`test_roulette_core`。

### 2026-11-22 / Claude / ルーレット: チップの見切れ・盤のスクロール、0 枚になった時の決着、CPU の待ち
- 選んだチップ(浮いて金の輪が付く)が、幅 1000px 未満で上が盤に隠れていた → `.rq-denoms` に上の余白 10px。
- 盤のスクロール: スマホ(1 列の並び)はテーブルの高さを盤に収める(`height:max(308px, 100cqh - 72px)`。とても低い画面だけ 1 段 22px を守ってスクロールが残る)。スマホでは精算の表(`.rq-result`)を出さない(各自の手元・賭けは上の札に出ている)。境界・交点の印の高さを段に合わせる。広い PC では `.rq-bets` が左右の余白ぶん 5px はみ出していた → `min(var(--tw), 100%)`。
- **規則の変更(ユーザーの指示)**: `core/games/roulette.mjs` の `settleRound`: ラウンド数ありで、2 人以上かつチップが残っているのが 1 人だけになったら、その場で決着(理由 `第Nラウンドで決着 (k番以外のチップが0枚)`)。2 人なら 0 枚になった方の負け。3 人以上は続ける(0 枚の席は今まで通り飛ばす)。エンドレスは変えていない。`docs/ROULETTE_SPEC_FOR_CODEX.md` と `tools/tests/test_roulette_core.mjs`(4b)に追加。
- CPU の待ち(`js/boards/roulette.js`): 回転盤の表示(回る間+止まって見せる 2.4 秒+消える 0.34 秒)が消えるまで CPU が打たないように、`A.anim` を表示の終わりまでにした。押して早く閉じた時は消え終わりまで。
- 確かめたこと(Chromium): PC 1024〜1920px・iPhone 13 で盤がスクロールしない・選んだチップが切れない(iPhone SE だけ少しスクロール)。3 人で自分が 0 枚 → 回転盤が消えた 0.16 秒後から CPU が賭け始める。2 人で自分が 0 枚 → 第 1 ラウンドで決着・結果の画面。`test_roulette_core` 合格。

### 2026-11-22 / Claude / ルーレット: 賭けたチップの印の大きさを一定に、テーブルの見出しを消す
- ユーザー「置いたコインの桁が変わった時に大きさが変わるのが気持ち悪い」。印(`.rq-stakes span`)は `min-width`+左右の余白で、桁が増えると横に伸びていた → 幅=高さの決まった丸にし、桁が多い時は字だけ小さくする(`--k`。`js/boards/roulette.js` の `chipMark`)。1,000 枚以上は「1k」「1.5k」(正確な枚数は枠の説明 `aria-label`/`title` に出ている)。
- 「ベッティングテーブル」と「数字・境界・交点にベット」(撤去の時は「撤去する賭け枠を選択」)の見出しを消した(`.rq-tablehead`)。賭け枠の大きさは変えていない。
- 確かめたこと(Chromium): 同じ枠に 1→6→31→131→331 枚と置いても印は PC 24px・スマホ 15px のまま、字ははみ出さない。見出しが無い。`test_roulette_core`。エラー無し。

### 2026-11-22 / Claude / 胸毛絶体絶命: 終わった後の結果の画面
- ユーザー「ゲームが終わった後に、続ける・メニューに戻るの画面が出ない」。`js/munage.js` に、ほかのゲームと同じ結果の画面(`#result` の `.rbox`・`.rrank`・`.rbtns`)を足した: 勝ち/負け、誰が飛ばしたか(点火スイッチの番号)、全員の勝ち・負け・セーフ、ボタン「メニュー」(みんなで遊ぶ時は「部屋に戻る」= `data-extra-exit`)と「もう一度」(1 人の時とホストだけ。ゲストには「ホストが次を始めるのを待っています」)。
- 出す時機: アニメが終わった時(タップでとばした時も)。アニメーションの省略ではカットインの後。途中から開いた時はすぐ。次の回が始まったら隠す。画面を離れる時(`stop`)は出さない。
- 確かめたこと(Chromium): PC・スマホで、アニメの後・とばした後に結果の画面が出る、「もう一度」で新しい回、「メニュー」でメニューへ。模擬通信の 2 人で、ホスト・ゲストそれぞれの表示。エラー無し。

### 2026-11-22 / Claude / マインスイーパー: MineLink に合わせた盤面・運任せのない盤面・盤だけの拡大、アイコンの作り直し
- ユーザーの指示: 盤面と設定を MineLink(ユーザーの別アプリ。ソースは `Mitsuhira1/data` リポジトリの `java/com/example/minelink/`)に合わせる。協力/対戦を設定で選ぶ形は維持。見本を了承済み。
- 盤面(`js/mines.js` の `cellHtml`・`paint`、`css/app.css`): 角の丸い平らなマスをすき間(マスの 5%)を空けて並べ、置ける広さいっぱいに合わせる。色は MineLink の Theme.kt(ダークも)。旗は絵で**立てた人の席の色**(`flags[i]`=席+1、表示コード 20+席)。地雷は丸と 8 本のとげ。動きは MineLink の BoardAnimator と同じ長さ(剥がれる 240ms・押した所から波紋 22ms/マス・旗 220/170ms・爆発 750ms と輪・揺れ 420ms・残りの地雷が順に出る)。対戦(`mine-versus.js`)も同じ `paint` で描く。
- 運任せのない盤面(`js/mine-noguess.js` 新規): MineLink の NoGuess.kt を移植(解き方・作り方・上限は同じ)。Web Worker で作る(最大 15 秒。全部の広さで数十ミリ秒以内だった)。協力は最初に開いたマスから、対戦は真ん中から。ホストが作って配置を配る(協力は `snapshot.layout`、対戦は `round.layout` を initial で使って消す)。準備画面の「運任せのない盤面」(既定オン。`minePersonal.noGuess`)。
- 設定: 広さを盤の形のカードに(自己ベスト `store mineBest` をひとりで遊んだクリアの時に記録)。「協力のみ」をやめ、対戦も全部の広さで遊べる(必要ポイントの倍率 超広域×2.5・最広域×3.5)。
- 拡大(盤だけ): 2 本指・Ctrl+ホイール(トラックパッドのピンチ)で ×1〜×6、拡大中はドラッグ・ホイールで移動、タッチの長押しで旗、右下の倍率を押すと元に戻る。絵を引き伸ばさず、マスの大きさ(`--zs`)を変える(引き伸ばすとすき間がそろわず字がにじんだ)。盤の枠は `touch-action:none` で、ページは拡大しない。すき間を押した時はいちばん近いマス。
- アイコン(`js/art.js`): スライドパズル(木のパズル箱)・マインスイーパー・対戦を作り直し、「準備中」の帯を外した。`tools/build_game_icons.cjs` で画像を作り直した。
- ファイル: `js/mines.js`・`js/mine-versus.js`・`js/mine-noguess.js`(新規)・`js/app.js`(描いた後の `mounted`・倍率のボタン)・`js/art.js`・`js/rules.js`(長押し・拡大)・`css/app.css`・`index.html`・`sw.js`・`assets/game-icons/`
- 確かめたこと(Chromium): PC・スマホ(Pixel 7 の大きさ)、全部の広さで生成→解ける、開く・旗・爆発の動き、2 本指の拡大(ページは拡大しない)、長押しの旗、対戦(1 人で開始)、盤の保存と復元。未確認: Firebase での協力・対戦(この環境は通信不可)、Edge・実機。

### 2026-11-22 / Claude / スライドパズル: 盤面を「木のパズル箱」に(A案)
- ユーザー「盤面が安っぽすぎる」→ 3 案(木のパズル箱/象牙と黒檀/夜のガラス)を実際の対局画面で見せ、A案に決定。盤の外の大きさは同じ。
- 木目の枠・くぼんだ盤の底・すき間のある面取りした白木の駒(数字は彫ったように)。風景の駒はすき間を空けても絵がずれないよう、駒の中の `.slide-face` に盤の大きさ(cqw/cqh)基準で絵を置く。番号は丸い札。数字の大きさは盤のマスの数に合わせる(`--slide-n`)。準備画面の「数字」の見本も同じ木の駒に。
- ファイル: `js/slide.js`(駒の作り)・`css/app.css`(スライドパズルの盤・見本)・`sw.js`(キャッシュ名)
- 確かめたこと(Chromium): PC・スマホ幅、3×3・4×4・6×6、数字・風景、矢印キーで動く、エラー無し。未確認: Edge・実機。
- 続き: マインスイーパーをマインリンク(ユーザーの別アプリ)の盤面・設定に合わせる(資料待ち)。両ゲームのアイコンの作り直し(「準備中」の帯も外す)。

### 2026-11-22 / Claude / ルーレット: 止まったポケットに金色の光るハイライトを点滅
- ユーザー「回り終わって位置が確定したら、外側が少しぼやけて内側は輪郭がはっきりした光るハイライトを点滅(黄色〜金色)」。
- `js/boards/roulette.js` の `wheelGraphic`: 止まったポケットの形に、太さの違う半透明の金色の線を 6 本重ねて外側のぼやけを作り、内側は明るい線(2.6)+細い濃い線で輪郭をはっきりさせた(`rq-hit-glow`)。**Edge 対策でフィルター(blur・drop-shadow)は使わない**。点滅は CSS の透明度だけ(0.9 秒ごと、`rqHitBlink`)。回っている間は出さない。描き直しで点滅が最初に戻らないよう、止まった時(`wheel.stoppedAt`)からの経過を animation-delay に入れる。
- 止まった後に回転盤を見せる時間を 1.6→2.4 秒に(点滅が 2〜3 回見えるように。押せばすぐ閉じる)。
- 確かめたこと(Chromium): 止まった直後から透明度が 1→0.2→1 と続けて変わる、エラー無し。未確認: Edge。

### 2026-11-22 / Claude / ルーレット: 縁を転がる音を、ユーザーが用意した録音(Freesound)そのままに
- 計算で作った転がる音は 2 回とも不合格(金属の音・ゼロ点)。参考の YouTube 動画から切り出す案も不合格(他人の動画なので**プッシュせずに取り消した**。リポジトリには入っていない)。
- ユーザーが用意した録音「Marble, Rolling on Wood, A.wav」by InspectorJ(www.jshaw.co.uk)Freesound.org を**そのまま**採用。`audio/marble_rolling_wood.mp3`(元の WAV を mp3 192k にしただけ。ステレオ・5.9 秒・切り取りなし)。
- `js/sfx.js`: 起動時に読み(`loadRoll`)、回り始めと同時に録音の頭の無音(0.3 秒)を飛ばして、同じ速さ・高さ・ステレオのまま別の音源で鳴らす。球がひし形に当たった時から、前の計算の音と同じ速さ(回転の長さ/11 の時定数)で消す。当たる音(ひし形・仕切りのカチカチ・止まる音)は前のまま。録音が読めない時だけ前の計算の音。止める時は両方止める(`wheelRoll`)。
- ライセンス: `licenses.html` と `licenses/sounds.txt` に上の表記を追加(ユーザー指定の文。始めの「 だけ補った)、出典(freesound.org/s/429104/)・**CC BY 4.0**(同じ頃の InspectorJ の音がどれも Attribution 4.0 のため。Freesound のページはこの環境から開けず未確認)・変更点(mp3 化、頭の無音を飛ばす、途中から小さく)も書いた。`sw.js` の FILES に追加。
- 確かめたこと: ブラウザで録音が読める・回り始めに録音(5.88 秒・2ch)が鳴り始める・ライセンス画面に表記が出る・エラー無し。録音+当たる音を合わせた見本を作り、大きさが前とほぼ同じ(-23.8dB)。

### 2026-11-22 / Claude / ルーレット: 縁を転がる音を「木の上を球が転がる音」に(不合格)
- ユーザー「今のは布をこすりつけているような音。木を球が転がっている音に」。参考に本物のルーレットの動画(YouTube を録画した物。**人の声が大きく混じる**)をもらった。
- 1 回目は**不合格(金属の音)**: 声の倍音(約 360Hz の整数倍の線)を木の響きと取り違え、長く鳴る共鳴(30〜85ms)で鳴らしたため。**整数倍に並ぶ線は声・楽器。木の響きは幅が広く、すぐ消える**。
- 2 回目: 声を除いて(縦横の中央値で倍音を分ける+20% 分位の「ずっと続く音」)本物の転がる音を調べると、250〜350Hz がいちばん強く、500〜700Hz -8dB、1〜3kHz -16〜-20dB、4kHz より上 -33dB 以下。前の音は 12kHz まで平ら(布に聞こえた原因)。
- `js/sfx.js` の `rouletteAudioBuffer` の**縁を転がる音だけ**を作り直した: 雑音+木目の小さな当たり+球の 1 回転ごとの「ゴロ」のうねり(14〜52Hz)を、幅の広い(数ミリ秒で消える)木の響き 300/620/1500/2500Hz と低域通過で鳴らし、170Hz 未満と 3kHz より上を削る。長く鳴る共鳴は使わない(細い山は 2〜3dB まで)。ひし形・仕切り・止まる音、動き・時刻、大きさ(-24dB 前後)は前のまま。
- 結果: **2 回目も不合格(ゼロ点)**。計算で作る方法はやめ、録音を使うことにした(上の記録)。

### 2026-11-22 / Claude / ルーレット: 回る音の作り直しは不合格 → 元のまま
- 回る音を「縁の転がり→ひし形→仕切りのカチカチ→カラカラ」の流れで作り直した案(`js/sfx.js` の `rouletteAudioBuffer`)は、ユーザーが聞いて不合格。コミットを取り消し、前の音のままにした。同じ方向の作り直しはしない。

### 2026-11-21 / Claude / 軽量化: 麻雀の牌を影ごと画像に
- ユーザーの了承(「影ごとの画像でよい」): 牌ごとの CSS の drop-shadow 2 重(金色の厚み+影)をやめ、牌の絵・厚み・影をまとめた画像 `assets/mj/<種類>.webp`(0〜33・赤の五 r4/r13/r22・裏 back の 38 枚・218KB)に。`tools/build_mahjong_tiles.cjs` が、牌の幅 32px の時のもとの見た目を 5 倍の細かさで撮る。影は牌の大きさに比例する(大きい手牌で影がわずかに広く・やわらかい。これが了承した変化)。
- `js/boards/extra.js`: `tileSvg`・`backTile` は `<img>` を入れる(元の SVG は `window.__mjTileArt` に残し、画像を作る時に使う)。最初に 38 枚を先に読む。`css/app.css`: `.mjt>img` は牌より左右と上に 12.5% 広い。選んだ牌(`.pick`)は光(drop-shadow 1 つ)だけ残した。
- CPU(卓を描き直し続けた時): 約 160%→104%。PC・スマホ幅で前の版と並べて撮影(配った直後・数巡後・選んだ牌・横向き・最後の捨て牌の枠)、読み込みエラー 0。未確認: Edge・実機。

### 2026-11-21 / Claude / 軽量化: フェルトの地模様・マンカラの木枠を前もって作った画像に
- ユーザーの指示: メニューのアイコンと同じく、その場の計算をやめて画像にできる所を探す(見た目は変えない。少し変わる物は確認を取る)。
- 測り方: ヘッドレスの Chromium で、盤・卓の要素を描き直し続けた時のブラウザ全体の CPU(`/proc` の合計)を、元の版(別ポート)と比べた。待っているだけ・レイヤーの描画時間の測り方では差が出なかった(雑音に埋もれる)。
- **フェルトのざらつき `--noise`**: 160px ごとに敷き詰める SVG の feTurbulence が、描き直すたびに計算し直されていた → `assets/tex/noise.webp`・`@2x`(と拡大する盤用の `@3x`)を各所に直接書いた(CSS 変数に相対の url() を入れると、Chrome は頁の場所を基準にして 404 になるため変数をやめた)。マスが半端な位置・倍率だとなめらかな拡大でざらつきがぼやけるので `image-rendering:pixelated`、拡大して見せる `.twelve-scene`(ガイスター・ラミィキューブ)は細かい画像を縮めて使う(拡大すると格子の模様=モアレ)。CPU: ガイスター −27%・リバーシ −20%・ソリティア/坊主めくり −15%・Oh,No! −13%・花札/ヨット −11%。見た目の差: 卓は 1/255、マスは粒の強さが同じ(画素の位置だけ違う)。
- **木目 `--grain` は SVG のまま**: 盤いっぱいに 1 枚引き伸ばすだけなのでブラウザが覚えて使い回しており、画像にすると引き伸ばしの分むしろ重かった(86%→133%)。
- **マンカラの木枠**(`wood()` の影 xShL と木目 xGr): 盤を描き直すたびに大きなぼかしと雑音を計算していた → 影と木目を画像に(`js/boards/fix.js` の `mancalaFrame`。木の色とふちの線は SVG のまま)。CPU 232%→133%。差は角の縁の数画素だけ。手を指した後に木枠が抜けるコマ無し。
- 効果が無かった物(そのまま): 胸毛絶体絶命の舞台のぼかし、チェス・将棋・ペグ・Oh,No! などの駒・札の影。麻雀の牌の影は、ユーザーの了承を得て次の記録で画像にした。
- ファイル: `css/app.css`・`css/twelve.css`・`js/boards/fix.js`・`assets/tex/`(新規)・`tools/build_textures.cjs`(新規)・`sw.js`(FILES・キャッシュ名)・`START_HERE.md`・`docs/CHECKLIST_PENDING.md`・`docs/PORTING_TODO.md`
- 確かめたこと(Chromium): 元の版と画面を撮って画素を比べた(等倍・2 倍・1.25 倍、PC・スマホ幅)、sw.js の FILES が全部ある、読み込みエラー 0。未確認: Edge・実機での軽さ。

### 2026-11-21 / Claude / 坊主めくりのカットイン・山札の数の廃止、公開の仕組み
- 坊主めくり: 「姫ボーナス」のカットインをやめ、「姫」の後に「もう一枚引く」(場札が無い時)/「+〇枚」(場札があった時の枚数)を同じ筆文字で出す。山札の一番上の坊主・姫の数を見せる設定(peek・state.tops)は全部消した。カットインの字体はユーザーが見本から選んだ Kaisei Tokumin(太い明朝)に。Yuji Boku の筆文字の字体ファイル(YujiBoku-Bozu.woff2)は削除。
- `.github/workflows/pages.yml`: アップロード(build)と公開(deploy)を別の作業に分け、公開が失敗したら 30 秒後にもう一度。`cancel-in-progress: false`。「No artifacts named github-pages」の失敗が続いたため。

### 2026-11-21 / Claude / ソリティア: ダブルタップで動かない・2枚ハイライトされる
- 原因: 札を選ぶと `.pcard.on` で 14px 持ち上がるので、ダブルタップの2回目が1枚上の札(同じ列・data-n=2)に当たり、「2枚まとめて選び直し」になっていた(2枚ハイライト。置き先が無ければ選択が消えて何も動かない)。
- 直し方(`js/boards/extra.js`): 選んでから 0.45 秒以内に同じ列(置き場)を押したら、選び直さずに選んだ札のダブルタップとして扱う(`solSelAt`・`solQuickAgain`)。行き先は組札(右上)を優先、置けなければ置ける列(前から同じ)。スパイダーも同じ。
- 確かめたこと(Chromium・スマホのタッチを再現): 直す前は列の一番上の札のダブルタップで手数が増えず。直した後は 5 回とも 1 回で動き、ハイライトは残らない。
- ファイル: `js/boards/extra.js`・`sw.js`(キャッシュ名)

### 2026-11-21 / Claude / ソリティア: スマホで組札からドラッグできるように
- 組札(右上)の札に `touch-action:none` が無く、スマホでは指を動かすとブラウザがスクロールとして扱い、ドラッグが取り消されていた(pointercancel)。捨て札・列と同じ指定を組札にも付けた(`css/app.css` の `.drag-enabled .sol .soltop .slot > [data-src]`)。PC のマウスでは前から動いていた。
- 確かめたこと(Chromium・タッチを再現): 直す前はスマホで pointercancel・ドラッグの札が出ない → 直した後は出る。PC のマウスも出る。
- ファイル: `css/app.css`・`sw.js`(キャッシュ名)

### 2026-11-21 / Claude / 途中から再開で盤を組み立て直さない・ルーレットの画面
- 再開: `enterPlay` が再開でも新しい対局と同じに扱い(`view` がまだ無いので `moves` が 0 扱い)、配る演出・「対局開始」・シャッフル音を出していた → `resume()` から `enterPlay(true)` で呼び、出さない。
- ルーレット: 回転盤をスマホと同じく PC でもふだん隠し、回る間だけ盤の上に浮かせる(暗い幕+ふわっと拡大。止まって 1.6 秒後か、押すとフェードで消える `closeWheel`・`is-leaving`)。`backdrop-filter` はやめた(Edge 対策)。空いた所はテーブルを大きく(広い画面は縦横比 14:5.6 のまま盤いっぱい、`--tw`)。字は数字 Cinzel・言葉しっぽり明朝。選んだチップは浮かせて白+金の輪・光・▲、PC は 60px。
- ファイル: `js/app.js`・`js/boards/roulette.js`・`css/app.css`・`sw.js`(キャッシュ名)・`docs/CHECKLIST_PENDING.md`・`docs/PORTING_TODO.md`
- 確かめたこと(Chromium): ソリティア・花札・戦争・麻雀を数手進めて再開 → 0.1 秒で途中の盤、帯なし。ルーレット 1400×860 と 390×844 でベット中・回転・止まった後・消える途中を撮影。`test_roulette_core` 通過。未確認: Edge、通信対戦、制限時間切れでの回転。

### 2026-11-21 / Antigravity / スマホ版のソリティア組札・ほかドラッグ対応カードゲームのタッチドラッグを修正
- ユーザーの報告「ソリティアで中央のカードをスマホ版でドラッグできない」に対し、場札(`.soltab [data-src]`)は `e4bb24f` で `touch-action:none` 対応済みだったが、組札(`.soltop [data-src]`)と他のドラッグ対応カードゲーム(スピード・大富豪・7ならべ・Oh, No!・花札)は `touch-action:auto` のままでタッチドラッグが効かなかった(iOS 向けの `-webkit-user-select:none` / `-webkit-touch-callout:none` も未指定)。
- `web/pc-firebase/css/app.css`: `.drag-enabled .sol [data-src]`、`.drag-enabled .speed [data-card]`、`.drag-enabled .hand2 [data-card]`、`.drag-enabled .hand2 [data-k]` に `touch-action:none;cursor:grab;-webkit-user-select:none;-webkit-touch-callout:none` を適用。
- `web/pc-firebase/sw.js`: キャッシュ名を `asobipcfb-20261121-mobile-drag-22` に更新。
- ファイル: `web/pc-firebase/css/app.css`, `web/pc-firebase/sw.js`, `docs/CHECKLIST_PENDING.md`, `README4AI_Claude_Codex_Antigravity.md`
- 確かめたこと(Chromium モバイル 390×844 / 390×560・実タッチイベント CDP): ソリティア(クロンダイク)の場札→組札・組札→場札・複数枚束ドラッグ・ダブルタップ自動移動、スパイダーの場札ドラッグ、スピード・Oh, No! の `touch-action:none`、`test_spider_core`・`test_extra_12_games`・`test_roulette_core`・`test_falling_rules`・`git diff --check`。未確認: スマホ実機(iOS Safari / Android Chrome)。

### 2026-11-21 / Claude / 坊主めくり: 名札の大きさを固定、「自分」を消す、戻る時の確認
- 名札の 2 行目(殿・姫・坊主)は空でも「坊主」の幅と 1 行の高さを取る(`.poet-role`)。「自分」は出さない。引くたびに名札の大きさが変わっていた。PC・スマホ幅で 40 回引いて変化 0。
- `js/board-match.js` の `exit()`: 1 人で遊ぶ時も、対局の途中(1 手以上・勝負がついていない)なら「対局を終了しますか」を出す(坊主めくり・胸毛絶体絶命など boardMatch のゲーム共通)。

### 2026-11-21 / Claude / 坊主めくりの音を枚数に合わせる、クアルトの結果の理由の文を消す
- 坊主めくり(`js/poet-cards.js` の `cardSound`): 札が流れる音を、3 枚までは 1 枚ごとの `CARD`、4〜9 枚は `SHUFFLE` 1 回、10 枚以上は途中でもう 1 回。
- クアルト(`core/games/quarto.mjs`): 結果の理由「同じ特徴が4つ並びました」「盤面がすべて埋まりました」を空に。ユーザーの指示「画面を見れば明らかなことは書かない」を CLAUDE.md に書いた。

### 2026-11-21 / Claude / ソリティアの札の大きさを固定・効果音、スマホのペグの盤を拡大
- 札の数字の大きさが変わる: スマホの上の段(捨て札・組札)は 7 列前提の古い `--w`(42px)、列は `--sol-w`(39px)で、置くと数字の大きさが変わっていた → `.felt-table.sol .pcard{--w:var(--sol-w)!important}`(`css/app.css` の最後)で全部同じに。描き直しの間も変わらないよう、前回の `--sol-w` を盤の HTML に入れる(`js/boards/extra.js` の `solLastW`)。**ユーザー: 現実の札と同じく、数字の大きさは絶対に変えない**。
- 効果音: `js/sfx.js` の `moveSound` にソリティアが無く、手の音が一度も鳴っていなかった(PC はドラッグを始めた時の音だけ) → めくる=CARD_FLIP(スパイダーの配る=DEAL)・置く=CARD。見えない盤(CPU・ほかの人)の手は鳴らさない(`js/app.js` の `playMoveSound`)。
- スマホのペグ・ソリティア: 場面(900×560)ごと縮めて盤が 193px だった → 盤の欄が 600px 未満の時は丸い盤(約 520×530)に合わせて拡大(`js/boards/twelve.js` の `fitScene`)。390px 幅で 343px。PC は 488px のまま。
- ファイル: `css/app.css`・`js/boards/extra.js`・`js/sfx.js`・`js/app.js`・`js/boards/twelve.js`・`sw.js`(キャッシュ名)
- 確かめたこと(Chromium): スマホ幅・PC で捨て札・列・組札・浮かせた札の数字の大きさが同じ、山札タップで音が呼ばれる、ペグの盤の大きさとスマホで跳べる、横にはみ出さない、`test_spider_core`・`test_extra_12_games`。未確認: 実機での音、Edge。

### 2026-11-21 / Claude / 胸毛絶体絶命: スマホで打ち上げのアニメの文字が切れる
- 原因: アニメの文字の大きさを画面の高さ(cqh)だけで決めていたため、縦長の画面では横幅からはみ出した(「ゲームオーバー」の右、「ドーン!!」が大きく出る一瞬など)。
- `js/munage.js`・`css/munage.css`: 文字(ひぃっ・!?・ジジジ…・ドーン!!・キラーン・ゲームオーバー・〇〇の負け)と文字の縁取りを `min(高さ, 幅)` に。縦長の画面では「ドーン!!」の出始めの拡大を 2.2→1.25 倍、導火線のカットは全体を収める(`preserveAspectRatio` を meet、背景は同じ色)。横長(PC)の見た目は変わらない。
- 確かめたこと(Chromium・iPhone 13 相当): 各カットのコマで文字が画面内に収まる、導火線の火花が最後まで見える。エラー無し。

### 2026-11-21 / Claude / 胸毛絶体絶命: アイコンの肩
- ユーザー「肩が胸より手前に出ている」。腕を胴より後に描いていたため、付け根が胸に重なっていた → 腕を胴の後ろに描き、付け根を胴の横(肩)に隠した(手は砲口の縁の上のまま)。`tools/build_game_icons.cjs` で `munage.webp` を焼き直し。

### 2026-11-21 / Claude / 胸毛絶体絶命: メニューのアイコンの腕
- ユーザー「腕の出ている位置がおかしい」。`js/art.js` の `munage`: 腕が砲口の縁から上へ生えていた(手も無かった)→ 肩から外へ出て下り、両手で砲口の縁をつかむ形に(盤の絵と同じ姿勢)。`sw.js` のキャッシュ名を更新。
- メニューのアイコンは今は画像(`assets/game-icons/munage.webp`)なので、`tools/build_game_icons.cjs` で焼き直した(変わったのは munage.webp だけ)。
- 確かめたこと: アイコンを 600px で描き出して見た・焼き直した画像を見た。Edge は未確認(SVG のフィルターはほかのアイコンと同じ `xSh` のみ)。

### 2026-11-21 / Claude / ソリティア: 置いた後のちらつき、ダブルクリック、盤の下のボタンを廃止
- ちらつき(ユーザー「置いた後、一瞬その上のカードに表示が切り替わって戻る」): ①捨て札を出すと下から見えてくる札を「山札から引いた札」とみなし、山札から裏返しで飛ばしていた → 捨て札の枚数(`wasteN`)が増えた時だけ飛ばす(`solPrevWasteN`)。②列で札がめくれる時、回転中の裏面に古い `.sol .spile .pcard+.pcard{margin-top:-108%}` が効いて上にずれていた → `.card-turn > .pcard{margin:0!important}`。
- ダブルクリック: 選んだ札の読み方が誤り(`A.sel.sol` の値 1 を選んだ札にしていた)で、選択の印も2回目の「組札へ」も効いていなかった → `A.sel` を使う。1回目で描き直すのでブラウザの dblclick は届かず、2回目のクリック(選んで持ち上がった札の列の地を押した時も)で `autoMove`。`ondblclick` は使わない(2回動かないため)。クリックで動かした札は 0.36 秒でスーッと飛ぶ(ドラッグで置いた時は 0.17 秒)。
- 盤の下のボタン(やめる・組札へ・配る)を廃止し、`#acts` を隠して盤を広げた(`css/app.css` の最後)。札の大きさの上限を 72→100px(`fitSolitaire`)。やめるは右の「降参」→「この配札をやめますか」(`js/app.js` の `solQuitMove`)。
- 方針: `CLAUDE.md` に「明らかにいらないボタンは置かない(今後も)」。
- ファイル: `js/boards/extra.js`・`js/app.js`・`css/app.css`・`sw.js`(キャッシュ名)・`CLAUDE.md`・`docs/CHECKLIST_PENDING.md`
- 確かめたこと(Chromium): 捨て札→列・捨て札→組札・列→列・列→組札のドラッグを1コマずつ撮り、ちらつきが無いこと。ダブルクリック5回とも移動、盤が 845×675→904×731・札 72→100px、`test_spider_core`・`test_extra_12_games`。未確認: スマホでのダブルタップ、通信対戦。

### 2026-11-21 / Claude / ぶにょぶにょ: 落とすと消える粒を先に光らせる、ぷよのふちを滑らかに
- ユーザーの指示: 落とした時に消える下のぷよもハイライト(連鎖で消える分はしない。2色消える時は両方)。`js/bunyo.js` の `popPreview()`: 今の位置で落とした形で最初に消える盤の粒(隣のお邪魔を含む)を `st.preview` に入れ、移動・回転のたびに計算し直す。`js/falling-fx.js`: 軸と同じ「ふちだけ白く光る輪」(`bunyoRim`)をその粒に重ねる。
- ふちが荒れて見える: つなげる処理のしきい値の傾き(26)が急すぎて、ふちが1画素未満で切り替わりギザギザになっていた。ぼかしの大きさに合わせて傾きをゆるめ(ふちが約1画素で切り替わる)、しきい値の位置は同じ。CSS の filter は足していない(Edge の決まりどおり)。
- 確かめたこと: 黄と緑が同時に消える盤で両方の3個が光る、2倍・等倍の画面とアイコンでふちが滑らか、規則の試験 11 件。Edge は未確認。

### 2026-11-21 / Claude / メニューのアイコンを前もって作った画像に
- ユーザーの提案: アイコンをその場で計算せず画像にすれば、軽く・安定する(スクロールが少し重い)。
- `tools/build_game_icons.cjs`(新規): 画面を開いて `AR` の SVG を 320px で撮り、`assets/game-icons/<id>.webp`(46 個・合計約 2MB)と `js/icon-images.js`(`AR[id]=photoIcon(id)`、元の SVG は `window.__AR_SVG`)を作る。`index.html` で `app.js` の前に読む。`sw.js` の FILES に追加。
- 確かめたこと(Chromium): 元の SVG と画像を並べて同じ見た目、メニュー・成績・設定画面で表示、画像の読み込み失敗 0。スクロールの軽さは手元(グラフィック機能なし)では元から 60 コマ/秒で差が出ず、Edge では未確認。

### 2026-11-21 / Claude / ぶにょぶにょ: 回る軸のハイライトを「ふちだけ白く光る」に
- ユーザーの指示: 粒全体を白くすると不自然。動画のように枠だけ光らせる。`js/falling-fx.js` の `bunyoSvg`: 軸の粒は元の色のまま、ふちに白い輪(細い線＋淡い広がり)を重ね、明るさをゆっくり波打たせる。`sw.js` のキャッシュ名を更新。
- 確かめたこと: Chromium で操作中の組を撮り、軸の粒だけふちが光ることを確認。エラーなし。

### 2026-11-21 / Claude / 胸毛絶体絶命: ほかの人のカーソルを盤に合わせて出す・公開
- `js/online.js` の `getViewportBox`: `#boardwrap` が無い画面では `.stage` を基準にしていたため、窓の大きさが違うとカーソルがずれた。胸毛絶体絶命の時は盤(`#mnTable .mn-board`、縦横比が決まっている)を基準にする。
- 確かめたこと(模擬通信): ゲスト 1500×900・ホスト 1280×800 で、ゲストが 10 番に乗せたカーソルがホストの画面の 10 番の中心(誤差 1px)に名前つきで出る。
- ユーザーの指示で公開用ブランチ `ccr-efc07031-6exjqs` に反映。

### 2026-11-21 / Claude / 新ゲーム「胸毛絶体絶命」を実装(50 種目)
- ユーザーが見本(胸毛は参考の絵に合わせた版)を了承 →「それで実装して、音とかもちゃんと作り込んで」。
- `js/munage.js`(新規): 坊主めくりと同じく `boardMatch` の上で動く(ひとりで遊ぶ: CPU 1〜5 人 / みんなで遊ぶ: 2〜6 人)。順にボタンを押し、点火スイッチ(1 個)を押した人がおっさんを飛ばす。設定: ボタン 12/24 個、飛ばした人の負け/勝ち、最初の手番、CPU の手番の長さ(`store` の `munageSetup`)。**点火スイッチの場所はホストの手元(`secret`)だけに置き、部屋の state には入れない**。ホストが代わった時は、押されていないボタンから選び直す。成績は `vs_munage`。
- 画面: 共通の `playHeader`・`playSide`・`playGear` を使う(左上の戻る・右の側板・左下の設定)。盤は `#mnTable`(class `boardwrap k-munage`。スマホの並びの CSS がそのまま効く)、席は `#strip`。スマホ幅は 24 個を 6 列 × 4 段にする。盤と打ち上げのアニメの絵は見本と同じ。`もう一度` は 1 人の時とホストだけ。
- 効果音(Web Audio で作る。設定の音量・消音・裏の音に従う): 押す(カチッ+コトン)/ セーフ(木琴 2 音)/ 残りが少ない時の心臓 / 導火線(シュボッ+パチパチ)/ 驚く顔(ジャーン)/ ドーン / 打ち上げ(上がる笛+風)/ キラーン / しょんぼりトロンボーン(勝ちの設定ではファンファーレ)。アニメはタップで最後のカットインまでとばせる。アニメーションの省略の設定では、アニメを出さず音とカットインだけ。
- つないだ所: `js/app.js`(ORDER・newGameSetup・画面 `munageSetup`・`data-munage-start`・設定の `munage:`・戻る・CAT)、`js/online.js`(準備画面の一覧)、`js/rules.js`(ルール)、`js/art.js`(アイコン)、`index.html`、`sw.js`(ファイルとキャッシュ名)、`START_HERE.md`、UI 試験の「49」を「50」に(`tools/tests/check_firebase_ui.py`・`check_records_ui.py`)。
- 確かめたこと(Chromium): PC 1280×800 とスマホ(iPhone 13 相当)で、メニュー → 準備 → 対局 → 点火 → アニメ → カットイン → もう一度(エラー無し)、模擬通信の 2 人対戦(ゲストに場所が送られない・両方でアニメ・もう一度の同期)、効果音を書き出して音量を測り調整(割れない)。`test_extra_12_games`・`test_roulette_core`・`test_spider_core`。未確認: Python の UI 試験(playwright for Python が無い)、本物の Firebase とスマホ実機。

### 2026-11-21 / Claude / 「胸毛絶体絶命」の見本: 胸毛を参考の絵(アニメ)の描き方に
- ユーザー: くるくるの線も「全然ダメ」。アニメの毛深い男性の絵を示して「こんな感じに」。
- `chestHair` を、短い毛の線(両端が細い形、`hairStroke`)を 2〜4 本ずつ束にし、胸の上・胸板・胸板の下の縁・真ん中〜おなか・肩の 20 か所(左右対称)に、体の丸みに沿う向きで散らす描き方に。盤面・コマ送り・動画・`hair_compare.png` を撮り直した。

### 2026-11-21 / Claude / 「胸毛絶体絶命」の見本: 胸毛を「手でくるくる描いた線」に
- ユーザー: 3 案(形・波線・ぼかし)は全部だめ。「手でくるくるくるって描いたような見た目でいい」。
- `docs/mockups/munage/munage_board.js` の `chestHair` を、案内の線に沿って輪を描くループの線(`coil`、トロコイド)に。胸の上を左右へ 9 輪、真ん中を へそ へ 7 輪。輪の大きさを ±20% 揺らす。A・B・C の案は削除。盤面・コマ送り・動画・`hair_compare.png` を撮り直した。

### 2026-11-21 / Claude / 「胸毛絶体絶命」の見本: 胸毛のやり直し(3 案)
- ユーザーの指示「胸毛のデザインやり直し」。前の版(細い毛を乱数で約 60 本)は落書きのように見えた。
- `docs/mockups/munage/munage_board.js` の `chestHair` を 3 案に: A 形で描く(塊の輪郭を滑らかな曲線にして縁を巻き毛の波に)/ B 波線で描く(胸の真ん中から外・下へ扇のように短い波線、へそへ細い筋)/ C ぼかし(ぼかした地と縁の細い毛)。どれも位置を下げて、ひげとつながらないようにした。見本の標準は B。比べる絵 `hair_compare.png`(`compare_hair.cjs`)。盤面・コマ送り・動画も B で撮り直した。

### 2026-11-21 / Claude / 「胸毛絶体絶命」の見本 第 3 版(サーカスの舞台・24 ボタン・アニメ映像)
- ユーザーの指示: 背景はカードゲーム風でなくてよい / 「点火スイッチは 1 つ」の札は不要 / ボタンを倍(24 個)にして 2 段 / おっさんを少し小さく / 胸毛はもじゃもじゃしすぎ、アニメのように自然に / 発射したらアニメの映像に切り替える / 動画で見られるように。
- 盤: 赤と生成りのしまの幕・左右の緞帳・床板・スポットライトの舞台。太鼓の台に臼砲。操作盤は紺に金縁、ボタンの数字は頭に。胸毛は胸の真ん中から外・下へ流れる短い毛(約 60 本)と薄い影。
- 外れ: 盤の導火線の先に火 → 黒帯つきのアニメ映像(驚く顔+集中線 → 導火線 → 白黒の「ドーン!!」→ カメラが追う打ち上げ → キラーン)→ アプリと同じ赤のカットイン。約 5 秒。
- 見本と動画: `docs/mockups/munage/`(README.md に GIF。launch.mp4)。アプリ本体はまだ変えていない。

### 2026-11-21 / Claude / 共通 UI の決まりを明記、「胸毛絶体絶命」の盤面見本をやり直し
- ユーザーの指示: 左上の戻る・盤面の一番右の側板・左下の設定(歯車)は**全ゲーム共通**。新しいゲームも作り直さない。見本も PC 版の実際の対局画面の中で作る。→ `CLAUDE.md` に「全ゲーム共通の画面部品」、`START_HERE.md` の守ることに 1 行。
- 胸毛絶体絶命: 前の見本(独自の見出し・空の背景の単独ページ)は不合格。実際の対局画面(たこやきの画面を借りて `#boardwrap` だけ差し替え)に、くるみ枠のフェルトの卓・木の丸台に載せた臼砲(中に胸毛のおっさん)・下に真鍮縁の操作盤と赤いボタン 12 個(押すと緑)を描いた見本を作った。外れを押すと導火線に火が走り、大砲が震え、全画面の空へ打ち上げ→キラーン→アプリと同じ赤のカットイン「ゲームオーバー / 〇〇の負け」。
- 見本: `docs/mockups/munage/`(`munage_board.js` を対局画面に差し込む。`shoot.cjs` で撮る)。**アプリ本体はまだ変えていない**。了承後に規則・CPU・盤を実装する。スマホ幅ではボタンが小さい(1 列 12 個)ので、実装時に 2 段にする。

### 2026-11-21 / Claude / ルーレット: スマホでは回転盤を回る時だけ中央に浮かせる。新ゲーム「胸毛絶体絶命」は見本だけ
- ルーレット(`js/boards/roulette.js`・`css/app.css`): 1 列の並び(`@container (max-width:875px) and (min-height:441px), (max-width:519px)`)では、ベット中は `.rq-wheel-panel` を隠し、`.is-spinning` の間だけ盤(#boardwrap)いっぱいの半透明の幕の中央に回転盤を出す。止まった後 1.6 秒は `.is-settling` で出目を見せ、押すと閉じる(`wheel.settleUntil`・`settleTimer`)。回っている間は盤のスクロールを止める。PC・横向きの 2 列の並びは変えていない。規則は変えていない。
- 胸毛絶体絶命(黒ひげ危機一髪がモチーフ): ユーザーの指示で、まず盤面の見本(動く HTML)を作って提案。リポジトリには入れていない。了承後に実装する。
- ファイル: `web/pc-firebase/js/boards/roulette.js`・`css/app.css`・`sw.js`(キャッシュ名)・`docs/CHECKLIST_PENDING.md`
- 確かめたこと(Chromium・iPhone 13 相当): ベット中は回転盤が非表示、スピン中は中央に表示、止まった後に消える、`test_roulette_core`。PC(1280px)は回転盤が横に出たままで変化なし。未確認: スマホ実機、通信対戦。ベッティングテーブル自体は iPhone 13 で盤の高さの約 1.9 倍あり、まだスクロールは残る。

### 2026-11-21 / Claude / Edge で画面が固まる不具合(原因と再発防止は CLAUDE.md)
- 原因: ぶにょぶにょの絵(`js/falling-fx.js` の `bunyoSvg`)の外側の `<svg>` に付けた CSS `filter: drop-shadow`。メニューのアイコンでは別の `<svg>` の中に入れて表示していて、Edge で描き直すと描画が終わらなくなる。CSS の影をやめ、SVG フィルターの最後の `feDropShadow` に置き換えた(光の計算は元のまま)。
- 調べる道具を残した: `?diag`・`?diag=deep`(記録、見るのは `diag.html`)、`?nofx=bunyo|svg|css`(フィルターを止める)、起動で止まった時の安全装置(`index.html`)。記録は `?diag` の時だけ動く。
- 確かめたこと: ユーザーの Edge で `nofx` の切り分け(bunyo・css で固まらない、svg で固まる)、修正後に普通の URL で固まらない。手元の Chromium では最初から再現しなかった。

### 2026-11-21 / Claude / 坊主めくり: 札の並びを持ち、坊主・姫の動きを作り直し、字の欠け
- 振り分けの確認: 名前(坊主 13・姫 21)と 100 枚の絵が全部合っていた。「殿で坊主になる」に見えたのは、CPU の坊主の動き・カットインが終わる前に自分が引けたため(前の坊主のカットインが後から出る)。動きとカットインが終わるまで山札を押せない(`.poet-busy`、CPU も `busyUntil` を待つ)。
- 状態に札の並びを足した(見せ方のためだけ。枚数の数え方は変えない): `seats[i].pile`・`field`(下→上)。姫は場札を姫の下へ入れ、姫が一番上。古い状態で並びが無い時は一番上以外を裏で見せる。
- `draw`: 前の描画の写し(`shown`)から、札が着くまで前の一番上・枚数を見せる(`showOwn(el, 一番上, 枚数)`)。坊主は坊主をいったん一番上に乗せ、上から 1 枚ずつ表で持ち上げて飛びながら裏返し場札へ(`stream`、3D の箱には透明度を付けない)。姫は場札を上から 1 枚ずつ裏のまま姫の札の下へ(`.poet-stream.under` と `.poet-place.taking`)。音は `SHUFFLE`。最後に状態どおりにそろえる。
- 字の欠け: `fonts/ZenAntique.woff2` に 篁・躬・岑・暹・殷・杣 が無く、別の字体で出ていた → `fonts/ZenAntique-Extra.woff2`(この 6 字だけ、`unicode-range`)。`fonts/YujiBoku-Koma.woff2` は駒の字だけの縮小版で、カットインは筆文字になっていなかった → `fonts/YujiBoku-Bozu.woff2`(Google Fonts の Yuji Boku・OFL から必要な字だけ、family 名 `Yuji Boku Fude`)。
- 確かめたこと(Chromium): 坊主(自分・CPU)・姫(自分・CPU)の途中のコマ、動きの後の枚数と状態の一致・並びの枚数の一致(1 局通して食い違い 0)、6 字の札、カットインの筆文字、`test_extra_12_games`。
- 未決: 坊主の札そのものは、今の規則では場札に数えない(見た目では手元の札と一緒に場札へ流れる)。

### 2026-11-21 / Claude / 人生すごろく: 止まったマスの説明の OK を押しても閉じなかったのを直した
- 原因: 盤のクリックは `js/app.js` の `wrap.onclick` が受けるが、演出の待ち時間(`busy`)は全部捨てる。説明の表示時間も `A.anim` で待ち時間に入れていたので、OK が届かなかった。
- `js/boards/life.js`: 説明の札(`#lstop` の OK・`#lsq` の 閉じる)に札自身の `onclick` を付けて、待ち時間でも閉じるようにした。消えた後は `hidden` にする(前は透明のまま残り、盤の真ん中のクリックをふさいでいた)。`sw.js` のキャッシュ名を更新。
- 確かめたこと: Chromium で CPU 戦を始めて回し、OK を押すと閉じる(直す前は閉じない)ことを確認。エラーなし。みんなで遊ぶでは未確認。

### 2026-11-21 / Claude / ぶにょぶにょ・パクリスのメニューのアイコンを今の盤に合わせた
- `js/falling-fx.js` の末尾で `AR.bunyo`・`AR.pakuris` を上書き(`js/art.js` の古い紫の盤・「準備中」の帯の絵は使わない)。盤と同じ描き方(ぷよはつながる粒、ブロックはすき間なし・Tの影と通った道の光)で、明るい地に細い枠とマス目。`sw.js` のキャッシュ名を更新。
- 確かめたこと: Chromium で2つのアイコンを描いて見た目を確認、エラーなし。

### 2026-11-21 / Claude / ぶにょぶにょ・パクリスの画面・演出・音を作り直し、CPU 対戦・何本先取・Tスピンを追加
- ユーザーの指示: 動画サンプルに似せて盤とアニメーションを作り直す(見本ページで了承済み)。盤の地はメニューと同じ。右の共通 UI・左下の設定・左上の戻るは共通。操作はキーボード中心で画面に操作ボタンを置かない。最大4人。
- 新規 `js/falling-fx.js`: 光と粒(キャンバス)・効果音(Web Audio で生成。回す音・ドシャーンなど)・ぷよの描き方(同じ色を SVG のぼかし＋しきい値でつなげ、光を当てる)・パクリスのブロック。新規 `css/falling.css`。
- `js/bunyo.js`・`js/pakuris.js`: 盤1枚の動き(Board)・CPU・規則を作り直し。ぶにょは色の順・点数・お邪魔は従来どおり。横置きで片方が浮いたまま残る不具合を直した。パクリスは**規則を追加**(ユーザー了承): SRS 回転(壁蹴り)・左回転・着地後1回分の猶予・Tスピン(3隅判定・ミニ)・BACK to BACK(点数1.5倍・お邪魔+1)。Tスピンのお邪魔 2/4/6、点数 800/1200/1600。普通の消し方・REN・全消しは従来どおり。
- `js/falling-match.js`: ひとり / CPU と対戦(1〜3人・3段階)/ みんなで遊ぶ(2〜4人)。何本先取(1・2・3・5)。自分の盤は右・相手は左、盤の下にスコアと名札、2人は中央に WIN と星、3〜4人は WIN の表。通信の progress に `next`(つぎ)を足し、boardMatch の state に `round`・`wins`・`target`・`matchOver`。ホストが勝負の約3秒後に `nextRound` を送る。古い版の progress(next なし)も受け付ける。
- `js/app.js`(画面を出る時の後片付け・「もう一度」・人数表記 1〜4人)・`js/gamepad.js`(左回転・すぐ落とす)・`js/rules.js`(操作・Tスピン・先取)・`index.html`・`sw.js`(キャッシュ名)。
- 試験: 新規 `tools/tests/test_falling_rules.mjs`(11件)。Playwright(ファイルを直接返す方法、メモリ版通信)で、CPU 1〜3人の対戦、回の進行と優勝、ひとりの終了と Enter でやり直し、実際の盤での Tスピン ダブル(1200点・BACK to BACK 成立)、3人の通信対戦(つぎの受け渡し・勝ち数・優勝)、スマホ幅(横スクロールなし)を確認。音は耳では未確認。スマホ実機・本物の Firebase は未確認。

### 2026-11-21 / Claude / 坊主めくり: 持ち札の厚みの時機、坊主・姫で札が流れる動き
- `js/poet-cards.js` の `draw`: 描き直しの前に各席の枚数・一番上の札と場札の枚数を覚え、描き直した後は札が着くまで前の見た目にする(`showOwn`・`showPot`。状態は変えない)。原因: 引いた瞬間に描き直すため、厚み(`--k`)が先に増えていた。着地で +1。
- 坊主(蝉丸で全員の時は全員分)は手元→場札、姫は場札→手元へ、札の裏を 1 枚ずつ流す(`stream`。最大 14 枚、間隔 85ms 以下、1 枚 520ms)。カットインの後に始め、`SHUFFLE` の音を鳴らす。1 枚着くたびに両方の枚数を少しずつ変え、最後に状態どおりにそろえる。
- 流している間は山札を押せない(`.poet-busy`)。CPU は `busyUntil` まで次を引かない。
- 確かめたこと(Chromium): 引いて 250ms 後は前の枚数のまま(6 回)、姫・坊主の流れのコマ、流し終わりの見た目が状態と一致(姫: 手元 8・場札 0、坊主: 手元 0・場札 17)。

### 2026-11-21 / Claude / ソリティア: スパイダーを追加、めくり・ドラッグの演出、K の枠
- スパイダー(`core/games/spider.mjs` 新規): 2組104枚・10列、マーク 1/2/4 種、K〜A が同じマークでそろうと自動で組札、8組で成功。配るのは空き列が無い時だけ。クロンダイクと同じ ConcurrentRules(多人数は同じ配札を各自で解く)、手の番号もクロンダイクと同じ形(列は 6+k)。`core/asobi-pc-core.mjs` は import・`initMetadataForClass(SpiderSolitaire…[ConcurrentRules])`・Outcome への包み・def と brain の分岐(`variant=spider`)・ゲーム名を「ソリティア」に・設定 `variant`(既定 klondike)と `suits` を足しただけ。**クロンダイクの規則は変えていない**。盤のデータは `kind:"solitaire", variant:"spider"`(盤の大きさの CSS `k-solitaire` をそのまま使うため)。
- 設定画面(`js/app.js`): 種類に応じてクロンダイク用(めくる枚数・周回)/スパイダー用(マークの数)だけを出す。`BREAK` の「(クロンダイク)」を削除。ヒントは `js/rules.js`。
- めくり(`css/app.css`): 回転中の表と裏が盤ごとの `--w` 指定で元の札より大きく(72→93px)、めくり終わりに大きさが飛んでいた → `.card-turn > .pcard{--w:inherit!important}`。`flipCard`(`js/app.js`)は複製の位置指定(position・left・top など)を消す(浮かせた札を返す時のため)。
- ドラッグ(`js/app.js` の `setupDrag`): 置いた時、ゴーストを次に盤を描くまで残し(最大 0.8 秒)、離した位置を `A.takeDrop()` で渡す。ゴーストの CSS transition(0.16 秒の遅れの原因)を切った。ソリティアは離した所から行き先へ 0.17 秒で滑らせる。動く札は `body` に浮かせた複製で飛ばす(列の欄が `overflow:hidden` で切れていたため)。表になった列の札はめくる演出。ほかのゲームは `takeDrop` を使っていないので見た目はゴーストが少し長く残るだけ。
- K の枠: `.sol .spile>.pcard.empty{width:100%}` と汎用 `.empty{padding:24px}` で札より大きかった → 札と同じ `--w`・余白 0。盤の外枠の大きさは変えていない。`fitSolitaire` は外枠の幅も上限にする(スパイダー10列がスマホではみ出したため)。
- 方針: `CLAUDE.md` に「見た目を直す時の基本方針(盤面の表示部分の大きさを極力変えない)」、`START_HERE.md` の守ることに1行。
- ファイル: `core/games/spider.mjs`(新規)・`core/asobi-pc-core.mjs`・`js/app.js`・`js/boards/extra.js`・`js/rules.js`・`css/app.css`・`sw.js`(キャッシュ名と spider.mjs)・`tools/tests/test_spider_core.mjs`(新規)・`CLAUDE.md`・`START_HERE.md`・`docs/CHECKLIST_PENDING.md`
- 確かめたこと(Chromium・1280px と 390px): めくり中の札の大きさが最後まで 72px、ドラッグ(1枚・2枚)で離した位置から行き先へ動き元の場所に戻らない、K の枠が札と同じ大きさ、スパイダーの設定・盤・配る演出・スマホ幅で10列が収まる、`test_spider_core`・`test_extra_12_games`・`test_roulette_core`。未確認: 通信対戦でのスパイダー、組札へ飛ぶ演出(13枚そろう場面は手で作れなかった)、Python の UI 試験。

### 2026-11-20 / Claude / クアルトを遠近法の 3D に、ペグの枠、坊主めくりの裏返り・山札の色
- クアルト(`js/boards/twelve.js` の `Q3`・`qRaw`・`qFit`・`qPiece`・`qShadow`・`boards.quarto`): ユーザー「平面に描いた感が強い・穴にはまっていない」。盤・穴・駒を 3 次元の座標で作り、遠近法で写して奥から順に描く(回転 24°・見下ろし 47°)。穴は開口部の中に奥の壁と底が見え、駒は穴の底(y=−0.15)に立てて、沈んだ部分は開口部の `clipPath` の中だけに描く。四角い駒は表を向いた面だけ光の向きで塗る。影は光と逆向きに盤へ落としてぼかす。置ける穴の見本は盤の svg の中に描き、`:has()` でボタンに乗せた時だけ出す。
- ペグ: 選んだ時の枠を、穴の縁(ソケットの box-shadow)と頭の丸(`.wood-peg::after`)に沿う緑の輪に変えた。当たり領域は見えない `::before` のまま。
- 坊主めくり: 前回、札を消す動きで回転する `.poet-flight` に opacity を付けたため立体が平らになり、めくる時に裏面が出ていた。回転の後に表の札(`.portrait`)だけを薄くするよう直した。予告は山札(4つ)の中央の上に「坊主 n枚・姫 n枚」。札の裏を卓の緑と分かれる紺＋金の縁に(山の側面も)。
- `sw.js` のキャッシュ名を更新。
- 確かめたこと(Chromium): クアルトの盤・駒・見本、ペグの選択の枠、坊主めくりの自分・CPU のめくる途中のコマ(表が見える)、`test_extra_12_games`。

### 2026-11-20 / Claude / クアルトの立体盤、ペグの当たり判定、ヨット CPU、坊主めくりの演出・設定
- クアルト(`js/boards/twelve.js`・`css/twelve.css`): 盤・穴・駒を同じ投影(45°回転・縦 0.56 倍)で描き直し、盤の前2面の厚み・穴の内壁・駒の影を光の向き(左上)に合わせた。置く駒の欄は固定の 104px 四方、残りの駒は 4×4 の固定の枠(使った駒は空き)。置ける穴に乗せると駒の見本を薄く出す。
- ペグ・ソリティア: 穴のボタンに `::before` の当たり領域(ペグの頭まで。隣とは重ならない)を足した。選んだペグは白＋緑の輪で持ち上げ、跳び先(ヒントあり)は緑の点線。
- ヨット(`core/asobi-pc-core.mjs` の `YACHT_AI`・`Yacht$Companion$brain$lambda`): CPU を書き直し。役ごとの値打ち(点＋上段ボーナスへの寄与−後に残した時の見込み点)を決め、残す目を期待値で選ぶ(上級は残りの振り直し回数ぶん先まで、初級・中級は1回先。初級は今の点だけ見る)。規則・手の番号は変えていない。自動対局 200 回の平均: 初級 138→160・中級 147→182・上級 169→185 点。**Kotlin(Android)側の CPU は未反映**。
- 坊主めくり(`js/poet-cards.js`・`css/app.css`・`js/rules.js`): 「姫で場札が無い時」を「姫ボーナス」(既定あり。保存キーを `himeBonus` に変え、前の `hime` は引き継がない)。新設定「めくれる札の坊主・姫」(既定は見せる): ホストが各山の一番上の役を数えて `state.tops` に入れ、山札の上に数だけ出す。カットインは `font:'fude'`(Yuji Boku)と `tone:'wa-cut sakura|sumi|murasaki'`、蝉丸(全員の札を場へ)は「蝉丸」、姫ボーナスのもう1枚は「姫ボーナス」。手札0枚の時は札を出さない(坊主の札は着地後に消える)。引いた時は前の札を `.poet-under` で着地まで残す。山札のホバー枠を赤に。
- `sw.js` のキャッシュ名を更新。
- 確かめたこと(Chromium): クアルト・ペグ・坊主めくりの PC 画面、坊主めくりのスマホ幅、ペグの頭を押して選び跳べる、ヨット CPU の場面別の判断と自動対局、`test_extra_12_games`・`test_roulette_core`。Python の UI 試験は playwright(Python)が無く未実行。通信対戦での坊主めくりの新設定は未確認。

### 2026-11-20 / Claude / マルチの切断・リロード復帰、名前の即時反映、坊主めくりのローカルルール ほか
- 通信(`js/net.js`・`js/online.js`): 切断時に `players/{uid}` を消すのをやめ、`offline: true, offlineAt` の印を付ける(全員・ホスト1人の時も)。`.info/connected` でつながり直したら切断予約を付け直し、印を消す(席が消されていたら空き席に入り直し `onRejoined`)。ホストは切断中の人を 45 秒(`OFFLINE_GRACE_MS`)待ってから外し(`removePlayer`・席は CPU)、ゲストはホストが 45 秒戻らない時だけ引き継ぐ。全員が切断中のまま 10 分の部屋は `cleanupOldRooms` が消す。公開一覧は接続中の人だけ数える。原因: スマホで画面を離れると onDisconnect で自分が部屋から消え、戻っても観戦が止まる・メニューに取り残される。
- リロード復帰: 部屋番号を `sessionStorage['asobi-fb-room']` に覚え、起動時に `tryRejoinRoom()`。`joinRoom` は同じ uid なら席・役割・観戦・CPU 委任を残す。前のホストは `promoteToHostFromState` で(知らせを出さずに)ホストに戻り対局画面へ。CPU 戦は `sessionStorage['asobi-play']` と保存済みの続き(`saved`)から `resume`。`ensureNet()` は同時に呼ばれても接続を1つだけ作る。
- 名前・アイコン: 設定で変えると `players/{uid}` の name/avatar を書き換え(`pushMyProfile`)。表示は `liveSlotName`・`slotAvHtml` で players の今の値を使う(コアの名簿は変えない)。
- スマホのマルチのメニュー: 1回目のタップは枠のハイライトと希望の送信だけ、同じゲームを2回目で説明。
- ヨット: 数の目の合計が 63 に届いた時に「(名前) ボーナス +35」のカットイン。チャイニーズチェッカー: アイコンを SVG(六芒星の盤と4色の玉)に変え、写真 `chinese.webp` を削除。ソリティア: 場札の列の札にも `touch-action:none`(スマホでドラッグが取り消されていた)。
- 坊主めくり(`js/poet-cards.js`): 設定に「姫で場札が無い時: そのまま/もう1枚引く」「蝉丸: 坊主と同じ/全員の札を場へ」(既定は従来どおり)。名前の横の枚数と小さな札束をやめ、各席の札の置き場に引いた札を表向きに積み、厚さで枚数を見せる。
- ファイル: `web/pc-firebase/js/{net,online,app,art,poet-cards,rules}.js`・`css/app.css`・`sw.js`(キャッシュ名)・`assets/game-icons/chinese.webp`(削除)・`tools/tests/firebase-memory-net.js`(uid を sessionStorage に保存、pagehide で切断中の印、`removePlayer`)・`docs/FIREBASE_NET_MANUAL_FOR_AI.md` 15 章
- 確かめたこと(Chromium・模擬通信): ゲスト・ホストのリロードで同じ席の対局画面に戻り続けて指せる(6 回)、ホストがタブを閉じると 45 秒後にゲストが引き継ぎ旧ホストを外す、名前変更が相手に即反映、CPU 戦のリロード再開、スマホのメニュー2段階、ソリティアのタッチドラッグ(直す前は場札で失敗)、坊主めくりのルール(札の総数 100 枚・姫のもう1枚・蝉丸)と PC/スマホの画面、ヨットのボーナス判定、既存テスト。本物の Firebase とスマホ実機は未確認。

### 2026-11-20 / Claude / 最初に読む START_HERE.md と、確認項目の置き場
- 目的: AI が読むファイルを絞って文脈を節約する(ユーザーの指示)。このファイルを毎回全部読まないようにした。
- `START_HERE.md`(新規): 方針・読む順番・読まないもの・49 種のゲームと描き方のファイル・守ること。`CLAUDE.md`・`AGENTS.md`・`GEMINI.md`(新規)・`README.md`・このファイルの冒頭を「先に START_HERE.md」に変更。
- `docs/CHECKLIST_PENDING.md`(新規): まだ答えのない確認項目の置き場。**ユーザーの指示: 返事にチェックリストを貼らない**。バグ・改善はユーザーがその都度伝える。
- アプリのコードは変えていない。

### 2026-11-19 / Codex / ルーレットのCPUベット演出と木製盤・絵札アイコン
- ルーレットはCPUがチップを置く前に額面と賭け枠を強調し、PCではカーソルを額面からその枠へ移動させる。最大4操作と確定の合計で約4秒に収まるよう、ルーレット専用の表示時間を設定した。
- ペグソリティアはアイコンに合わせた明るい丸木盤と、青・赤・木地の頭と軸があるペグに変更。3種類の盤で、跳んだ駒の色を維持する。ごいたは手駒・場の駒・一覧アイコンで共通の丸肩の駒を使い、将棋と同じ木地のグラデーションと墨文字で描いた。
- 坊主めくりは実際に使う持統天皇と前大僧正慈円の絵札を重ねた専用アイコンに変更し、PWAキャッシュに追加した。
- Chromiumの「長い」設定で4回配置と確定を通した時間は約3.8秒。PCのカーソル着地点、スマホの賭け枠表示、模擬Firebaseでの対戦・CPU委任・観戦、3種のペグ盤での着手を確認した。ローカル配信を停止した後の再読み込みでも新アイコンを表示。ルーレット・追加12ゲーム・カーソル送信・一過性効果音の既存テストに合格。

### 2026-11-19 / Codex / PC版坊主めくりの手前の絵札を中央に配置
- 手前の絵札を卓の水平中央に置き、名前と持ち札の枚数を右に配置した。めくり演出も同じ位置に着地する。
- Chromiumの幅1024px・1440pxで、名前の長さや得点の桁数にかかわらず、絵札と卓の中心の差は0.01px未満。幅390pxで従来の配置も確認した。

### 2026-11-19 / Codex / 坊主めくりの札束と席アイコン
- 四つの山に共通の「山札」見出しを付け、場札との間に余白と区切り線を置いた。山札・場札・全員の持ち札は、枚数が増えるほど紙の層が厚く見え、0枚で空枠になる。
- 卓上と右側の名前にプロフィールアイコンを表示し、CPUには席ごとに別の絵柄を割り当てた。設定ボタンは木枠の内側の左下に配置した。
- Chromiumで6人対局を100手進め、全ての札束と枚数の一致を検証。PC幅とスマホ幅（390・320px）で設定を開けること、2画面の模擬通信で札・得点が同期することを確認した。

### 2026-11-19 / Codex / 坊主めくりの座席・枚数表示と札を引く演出
- 自分を手前、対戦相手を卓の奥の円弧上に配置。各席に直近の絵札、役、持ち札の枚数を表示し、4山と場札の残数を中央の一列にまとめた。
- 自分が引いた札は手前へ運びながら大きく表返し、他の人の札は選んだ山で表返してからその席へ移動する。各席の直近の公開札を対局状態に保存し、途中表示や設定からの再描画では演出を再生しない。
- ChromiumのPC・スマホ幅で6席の配置、ソロとCPUの演出を確認。模擬Firebaseの2画面で互いの席から見た札・枚数の同期と動きを減らす設定を検証。全100枚の役判定・得点処理、音声・カーソルの既存テストも合格。

### 2026-11-19 / Codex / 元画像を使ったゲームアイコン4種
- 添付された `doc_for_asobi.zip` のJPEG 2枚から、クアルト、ペグ・ソリティア、人狼、チャイニーズチェッカーの絵柄だけを切り出した。元画像の画素を可逆WebPで保存し、ゲーム名と人数は画面の既存項目で表示する。
- Chromiumでゲーム一覧、詳細、成績、PWAのオフライン再読み込みで4枚の画像を確認した。

### 2026-11-19 / Codex / 捨て札のタッチドラッグと盤面表示を修正
- ソリティアではドラッグを有効にしたとき、最上段の捨て札から始めたタッチ操作をドラッグとして扱う。ポインター操作が中断された場合はドラッグを取り消す。
- ヨットのスマホ画面ではフォーダイスの補足を非表示にした。PCの対局画面では設定ボタンを上げ、下端のバーとの間隔を確保した。
- Chromiumで1枚・3枚めくりからマウスとタッチで組札・場札に移動できること、スマホ縦横とPCでのフォーダイス表示、設定ボタンの位置と動作を確認した。

### 2026-11-19 / Codex / 左上のアプリ名を収録数に合わせる
- PC Firebase版の左上のロゴにゲーム一覧の件数を表示する。Chromiumで一覧49件、左上のロゴとブラウザのタイトルが「あそび箱49」になることを確認した。

### 2026-11-19 / Antigravity / ccr-efc07031-6exjqs
- 目的: ユーザーの指示によるゲーム・UI・オンライン通信・ルール説明動画の計24項目の改善を実施する（Codex のルーレット刷新・追加12ゲーム・あそび箱49改修へ競合なく統合）。
  1. ソリティア（および大富豪・Oh, No!）で複数枚まとめてドラッグ移動する際、1枚だけでなく重なった束全体がついてくるドラッグゴーストにする。
  2. ソリティアで12枚以上や最大枚数を並べても盤面の下にはみ出さないよう、カードサイズと各列の重なり間隔を動的に自動調整する。
  3. マンカラの横取り時に、自分の最後の石と向かいの相手の石が放物線を描いて自分の倉へ飛び込むアニメーション・軌跡・`+N 横取り!` バッジ・効果音を追加する。
  4. 7ならべの持ち札をマーク（♠→♥→♦→♣）・数字順で常時ソートする。
  5. ウサギと猟犬のCPUが、負けるのを嫌って意味なく上下に往復する遅延挙動をやめ、前進手を優先するように改善する。
  6. Oh, No! に「まとめ出し」（`bundle=on/off`）ローカルルールを実装する（同じ数字・記号を複数枚まとめて選択・順番バッジ表示・一括出し・カットイン対応）。
  7. PCでゲームパッド（PAD）接続に対応する（左スティック/十字キーで2D空間フォーカス移動、右スティックでスクロール、A決定、B戻る/キャンセル、X/Yアクション、L1/R1タブ切替、STARTメニュー、接続トースト通知）。
  8. ソリティアの左上のめくり札（捨て札）で、重なった下の2枚の数字とマークも見えるよう左から右へ扇状にずらして表示する。
  9. ソリティアで解けない詰みの初期配札にならないよう、ソルバー検証を通過したクリア可能な配札のみを生成する。
  10. ソリティアで列やカードを移動した際のスライドアニメーション（FLIP WAAPI 補間）を実装する。
  11. ソリティアで全部並べた時に盤面の下にはみ出さないようにする（`fitSolitaire` + `ResizeObserver` で列ごとに `--sol-close` / `--sol-open` を動的圧縮）。
  12. ソリティアでダブルクリックにより並べられる場所（組札または場札列）へアニメーション付きで自動移動できるようにする。
  13. ソリティアのドロップ当たり判定を、カードのどこ（上端・下端）をつかんでドラッグしてもカード矩形の重なり面積で自然に判定されるように改善する。
  14. ルール説明のアニメーションを、実際の盤面全体を映し矢印と吹き出しを加えた分かりやすい短いループ動画（全40本・`assets/rules/<id>.mp4`）に刷新する。
  15. ブラックジャックで勝敗が決まってから勝ち等のカットインが出るまでの遅延を短縮する（`220ms` / ディーラーBJ `100ms`）。
  16. 運がないときに悲しむスタンプ「運がない…」（`sEx.gloom`・全28種）を追加する。
  17. 1人のプレイヤーしかいないのにリモートカーソルが分裂して複数人に見える不具合を修正する（UID/slot 所有者検証、slot 単位の最新1件重複排除、孤立 `.rcur.live` 除去、ホスト側の古い `cursors` 自動掃除）。
  18. ヨットのオンライン対戦で、相手が固定したサイコロの黄色い枠（`.yd.held`）がリアルタイムで表示されるように同期する（`cursors/{uid}.ykeep` / `players/{uid}.yachtKeep`）。
  19. 相手がウィンドウ外にカーソルを置いたとき、盤面外周の内側へ自然に吸着・半透明表示（`.rcur.live.out`）し、右端・下端では矢印と名前ラベルを内向きに反転させる。
  20. 相手のカーソルが見えなくなることがある不具合を修正する（`#boardwrap` 一時サイズ0での RAF ループ停止防止、`zoom` 補正、`drawPlay` 毎の `kickCursorLoop`）。
  21. チャット（スタンプ・定型文・自由入力）の受信通知トーストをより大きく目立つデザイン（`.toast.chat-toast`・「💬 チャット」バッジ・ポップ演出・5.2秒表示）に強化する。
  22. ヨットの盤面内のフォーダイスの説明を「同じ目４個で、５個の合計」として常時表示する。
  23. ヨットでヨット（50点）を達成してチェックを付けた時に「（プレイヤー名） ヨット」のカットインを入れる。
  24. (a) 他の人の手番が始まる時はカットインの効果音を鳴らさず自分の番の時だけ鳴らす。(b) ヨットでサイコロを振り終わる（揺れアニメーションが終わる）まで候補点数の数字を出さないようにする。
- 変更:
  - `web/pc-firebase/core/asobi-pc-core.mjs`: 7ならべ初期手札および手札配列のソート、ウサギと猟犬の猟犬CPU前進優先・上下反復ペナルティ、Oh, No! まとめ出し (`bundle=on/off`) ルール・合法手エンコード・`viewJson` `opts` 出力、ソリティア初期配札のソルバー検証 (`isSolitaireSolvable`) を実装。
  - `web/pc-firebase/js/app.js`: `setupDrag` の複数枚スタックゴースト (`o.getStack`) とカード矩形重なり面積によるドロップ先判定 (`findBestTarget`)、自分の手番のみ `sfxYourTurn` を鳴らす `turnCut`、ヨット達成時の `${seatName(p)} ヨット` カットイン、Oh, No! まとめ出しカットイン、目立つチャット通知トースト (`.chat-toast`)、`drawPlay` での `kickCursorLoop()` 呼び出しを実装。
  - `web/pc-firebase/js/boards/extra.js`: ソリティアの3枚扇状めくり札、スタックドラッグ (`getStack`)、グリップ位置非依存の `canDrop`、ダブルクリック自動移動 (`autoMove`)、全カード `[data-cid]` の FLIP スライドアニメーション、列ごとの動的縦間隔圧縮 (`fitSolitaire` + `ResizeObserver`) を実装（Codex の `A.flipCard`・`!A.reduce` 対応を維持）。
  - `web/pc-firebase/js/boards/fix.js`: マンカラ横取りアニメーション (`.mcap-stone` 放物線飛行・`.mcap-ring`・`.mcap-tag` `+N 横取り!`・`MARBLE` 効果音)、ヨットのフォーダイス盤面説明「同じ目４個で、５個の合計」、サイコロ振り中 (`shaking`) の候補点数非表示、オンライン相手キープ枠 (`syncOnlineYachtKeep` / `getOnlineYachtKeep`) のリアルタイム反映を実装。
  - `web/pc-firebase/js/boards/table.js`: Oh, No! まとめ出しUI（同数字複数選択・順番バッジ `.ubord`・`まとめ出し(N枚)` / `1枚で出す` ボタン・束ドラッグ・ワイルド色選択連携）、大富豪の束ドラッグゴースト、ブラックジャックの勝敗カットイン高速化 (`220ms`) を実装。
  - `web/pc-firebase/js/online.js`: ババ抜きカーソル照準 (`maidIndex`/`maidMove`) を維持したまま、カーソル分裂防止 (`isCursorOwnerValid`, `bySlot` 重複排除, `pruneStaleCursors`)、画面外 `out` フラグと外周クランプ・反転表示 (`.out`, `.flip-x`, `.flip-y`)、RAF 停止防止と `cssZoom()` 補正、ヨット `yachtKeep` リアルタイム同期を実装。
  - `web/pc-firebase/js/art.js`: 悲しむスタンプ `'運がない…'` (`sEx.gloom`) を追加（全28種）。
  - `web/pc-firebase/js/gamepad.js`（新規） / `web/pc-firebase/index.html`: Web Gamepad API によるコントローラー操作一式を実装し、`index.html` から読み込み。
  - `web/pc-firebase/js/rules.js` / `web/pc-firebase/assets/rules/*.mp4`（新規40本）: 実際の盤面全体を映し矢印と吹き出しで解説する短いループ動画40本を生成し、`demoHtml` / `startDemos` を `<video class="rule-vid">` 再生に刷新。
  - `web/pc-firebase/css/app.css` / `web/pc-firebase/sw.js`: ルーレット等の既存CSS・キャッシュ一覧を維持しつつ上記各機能のスタイルを追加し、`sw.js` の `FILES` に `./js/gamepad.js` と `./assets/rules/*.mp4`（40本）を追加、キャッシュ名を `asobipcfb-20261119-improvements-1` に更新。
- ファイル: `web/pc-firebase/core/asobi-pc-core.mjs`, `web/pc-firebase/js/app.js`, `web/pc-firebase/js/online.js`, `web/pc-firebase/js/art.js`, `web/pc-firebase/js/gamepad.js`, `web/pc-firebase/js/rules.js`, `web/pc-firebase/js/boards/extra.js`, `web/pc-firebase/js/boards/fix.js`, `web/pc-firebase/js/boards/table.js`, `web/pc-firebase/css/app.css`, `web/pc-firebase/index.html`, `web/pc-firebase/sw.js`, `web/pc-firebase/assets/rules/*.mp4`, `docs/FIREBASE_NET_MANUAL_FOR_AI.md`, `README4AI_Claude_Codex_Antigravity.md`
- 確認: `origin/ccr-efc07031-6exjqs` (`4e1821e`・ルーレット刷新＆あそび箱49) 上へリベース後、`git diff --check`、`node --check` 全変更ファイル、既存テスト群 (`test_extra_12_games.mjs`, `test_roulette_core.mjs`, `check_transient_audio.cjs`, `check_cursor_send.cjs`, `check_firebase_ui.py`)、ルーレット動作確認および全24項目 E2E Playwright 検証すべて合格。

### 2026-11-19 / Codex / PC版の設定・盤面・カード演出を調整
- 対局中の設定ウィンドウの大きさを固定し、タブ変更は右側の内容だけを更新する。歯車アイコンを差し替え、Chromeのボタン押下時のハイライトと対局終了画面の「待った」の補足を外した。収録49種に合わせて「あそび箱49」に更新した。
- マインスイーパーは対戦と協力で設定の並びを統一し、使えない項目を無効化した。ライト・ダークの盤面色と見出し色を調整した。コネクトフォーは設定に応じて仮置き後に着手を確定する。
- ごいたの駒とアイコン、クアルトの木目とくぼみ、ペグ・ソリティアの木枠と球、ラミィキューブの識別線と選択色を更新した。ルーレットの操作ボタンとチップの額面を拡大し、賭けても数字の位置を固定した。
- 戦争などの裏向きの札は表と裏を持たせて移動中に返す。ソリティアは捨て札3枚の数字とマークが見えるように重ねる。スライドパズルは数字を先頭に、風景画3種を同じタイル一覧に並べる。通信では既存の picture を維持し、追加の風景だけ scenery で伝える。
- Chromiumで仮置きと確定、設定の寸法、無効化したモード別設定、盤面のテーマ、札の表返しと捨て札、賭け前後の数字位置を確認した。追加ゲーム・ルーレットのコアテストと、模擬Firebaseの3クライアントテストに合格した。

### 2026-11-19 / Codex / スマホ幅での輪盤の描画負荷を軽減
- 外周走行中と着地後は、玉と影の位置が変わらないフレームでSVG属性の更新を省く。Chromiumのタッチ端末エミュレーションでCPUを4倍に減速し、通常演出と効果音を有効にして計測した。390×844で平均59fps、320×640で平均54fpsを記録し、両方で当選ポケットへの着地を確認した。

### 2026-11-19 / Codex / 回転中の輪盤の再描画を削減
- 手番や通信状態を更新する時も、同じスピンの輪盤と賭け枠のDOMを再利用する。回転はブラウザのフレーム時刻に合わせ、回転中だけ輪盤と玉の描画レイヤーを最適化する。
- Chromiumでスピン中に盤面更新を発生させ、輪盤の要素が維持されることと、玉が確定したポケットに着地することを確認した。

### 2026-11-19 / Codex / ルーレットの回転・着地・効果音を改修
- Firebase版の輪盤を拡大し、木目、真鍮の軸と仕切り、傾斜面の反射板、ポケットの深さを描き込んだ。輪盤の周りにあった方式名・受付表示・空の履歴案内を取り除き、出目履歴はベッティングテーブル下の精算欄にまとめた。
- 玉が回転盤と逆向きに外周を走り、減速して斜面を下り、反射板と仕切りで跳ねてから当選ポケットと一緒に止まる。転がる音と打音の位置、時刻、強さは同じ軌道から求める。アニメーション省略時には着地だけを示し、途中観戦では直前の出目を静止状態で表示する。
- 欧州式・米国式の全ポケットについて10ラウンド分（750通り）の着地点と衝突位置を検証した。ChromiumでPC・タブレット・スマホ幅での操作、6人交代、CPU対戦、模擬Firebaseの対戦・途中観戦、PWAオフラインでのルーレットと坊主めくりを確認した。ルーレット・追加12ゲーム・タブ復帰時の音・カーソルの既存テストも通過した。
- 実際のゲーム音声を含む収録で8回の衝突音を確認した。ChromiumのAudioContextで、タブを隠すと音が止まり、戻っても再生し直さず、盤面を離れた時にも再生中の音が止まることを確認した。

### 2026-11-18 / Codex / カジノ式ルーレットの盤面を公開
- Firebase版のルーレット（No.43）を遊べるようにした。ヨーロピアン37穴・アメリカン38穴の木製ホイール、151または152のベット枠、5種類のチップと席ごとの配色、前回の精算・ラ・パルタージュ返還・過去20回の出目を表示する。
- 数字・境界・交点と外側の枠へ直接賭けられる。個別撤去、直前操作を戻す、クリア、前回と同じ、2倍、確定、エンドレスの補充を盤面から使える。狭い画面は縦向きのテーブルを盤面内でスクロールし、チップと操作を画面下部に残す。
- 確定した出目に合わせてホイールと玉を動かし、演出の後で精算を表示する。アニメーション省略時と途中観戦で過去の結果を表示する時は確定位置をそのまま描く。CPUの手番の長さとカーソルは追加ゲームの共通設定を使う。ルール説明を追加し、PWAに描画スクリプトを登録した。
- エンジンの既存ムーブと同期状態を使用する。コアテスト、音のタブ復帰とカーソルのテスト、Chromiumのデスクトップ・タブレット・スマホ、6人の手番交代、エンドレスの補充、00での半額返還、模擬Firebaseの対戦・観戦・CPU委任・1人待機、オフライン起動と坊主めくりの札表示を確認した。

### 2026-11-18 / Codex / 追加ゲームの設定と対局UIの共通化
- PC Firebase版の既存ゲームと追加ゲームで、設定のヘッダー・2カラム・フッター、対局のヘッダー・右サイドバー・ルール・メンバー・チャット・設定ボタンの部品を共用した。人狼の村の会話は中央、投票は左下に配置している。
- 追加ゲームのCPUは標準2.7秒待ち、短い設定は1秒、長い設定は3.7秒とした。坊主めくりの短い設定は1.8秒。アニメーション省略時にも待ち時間を保つ。公開されている札・駒・操作があるときは、共通のCPUカーソルを動かしてから着手する。人狼のCPUは順に行動する。CPUがいるゲームの準備画面から個別のテンポを選ぶか、共通設定を使える。
- 坊主めくりはCPUの人数と最初の手番も記憶し、引いた札をPCで最大226px幅にした。スライドパズルに1人用のシャッフルの強さと完成図・番号表示、落ち物2作に1人用の落下速度、次のピースの表示と対戦時のお邪魔の切り替え、人狼に投票・夜の時間と役職の内訳を追加した。追加12ゲームの準備画面ではローカルルールの選択肢に補足を付けた。
- マインスイーパーを1件にまとめ、同じ準備画面で協力・対戦を選べるようにした。対戦の部屋と妨害条件、協力の待ったとカーソル設定を維持し、MineLinkの設定を参考に左右クリックを入れ替える項目を追加した。通信上のモード識別子は従来のまま。
- ChromiumでCPUの3段階の所要時間、坊主めくり・クアルトの着手前カーソル、人狼のCPUの順次行動、全12ゲームの起動と着手、オフライン起動を確認した。模擬Firebaseでは協力・対戦の両マインスイーパー、スライドの同一初期盤面、人狼の投票・チャット、対戦と観戦を確認した。

### 2026-11-18 / Codex / 承認済み追加12ゲームをGitHub Pagesへ反映
- 開発ブランチのコミット `1558799` に入っていた12ゲームを、坊主めくりの絵札とルーレットの準備中メニューが入った公開ブランチ `7a441b8` に統合した。公開版のゲーム一覧と成績は50件になり、承認済みの盤面と共通操作を既存の公開パスから利用できる。
- ごいたで「し」5枚の配り直しが同じ配分を繰り返して開始できない問題を修正した。同じシードで配り直し後の手を再現し、対局離脱後に古い非同期描画結果が適用される競合も修正した。
- 全12ゲームのブラウザ起動と着手、コア30ケースの完走、ごいたのシード1,000件と再開、ババ抜きのカーソル位置、模擬Firebaseの対戦・観戦、PWAのオフライン起動、坊主めくりの絵札表示を確認した。

### 2026-11-18 11:36(UTC)/ Antigravity / ccr-efc07031-6exjqs
- 目的: ユーザーの指示（「またルーレットを実装したい。ボードゲームとして。カジノでよく置いてあるタイプのやつ。」「君はデザインのセンスがないので、盤面のデザインとかは手をつけず、ゲームの中身の処理の部分のみ担当してください。」「アイコンだけ作って、メニューに貼っておいて。（準備中）」「公開しといて。坊主めくりをcodexで実装したので、コミットプッシュの際に消さないよう注意すること。」）に対応し、リモート `a5ef0fe`（Codex による坊主めくり絵札100枚実装）を統合維持したうえで、カジノ版ルーレット (`roulette`, No.43) のゲームロジック一式＋メニュー用アイコン（準備中）を実装・公開する。
- 変更:
  - `web/pc-firebase/core/games/roulette.mjs`: カジノ版ルーレットのエンジン `ROULETTE_SPEC` を新規作成（1〜6人、ヨーロピアン 37穴 / アメリカン `0・00` 38穴、初期チップ 500/1000/2000、ゲーム数 5/10/15/エンドレス(0・リバイ対応)、ラ・パルタージュ `off`/`half`、全152ベット枠 `ROULETTE_SPOTS[0..151]`＝ストレート36倍・スプリット18倍・ストリート12倍・コーナー9倍・ライン6倍・コラム/ダズン3倍・イーブンマネー2倍、手番内 Undo/Clear/Rebet/Double/Remove、状態内決定性 PRNG Mulberry32 スピン、`viewJson` `kind: 'roulette'`、3段階難易度 CPU AI）。
  - `web/pc-firebase/core/extra-games.mjs`: `ROULETTE_SPEC` を `EXTRA_GAME_SPECS` に登録（`catalogJson()` 全43種）。
  - `web/pc-firebase/js/art.js`: `AR.roulette` を追加（深緑フェルト＋木製ホイール＋緑0/赤黒18区画＋金枠＋4本スポークタレット＋白玉＋カジノチップを `Iwip(...)` で描画し、左上「準備中」斜めリボン付き）。
  - `web/pc-firebase/js/app.js`: `ORDER` 末尾に `'roulette'` を追加し、`playable(id)` で `category === 'BOARD'` の未実装ゲームが `window.RENDER.cards` により誤ってプレイ可能扱いにならないよう修正（メニューでは `.tile.soon` ＋「1〜6人・準備中」、詳細欄では「このゲームは準備中です」・`進む` 無効、`ルール` ボタンは閲覧可能）。
  - `web/pc-firebase/sw.js`: `a5ef0fe` の `./assets/poets/*` すべてを維持したまま `./core/games/roulette.mjs` を `FILES` に追加し、キャッシュ名を `asobipcfb-20261118-roulette-icon-1` に更新。
  - `tools/tests/test_roulette_core.mjs` / `tools/tests/test_extra_12_games.mjs`: カタログ43種チェック・152スポット・全倍率・ラ・パルタージュ・Rebet/Undo/Double/Clear/Remove・エンドレス Rebuy・全破産終了・`restoreMatch` 一致・全難易度1〜6人CPU完走テストを追加。
  - `docs/ROULETTE_SPEC_FOR_CODEX.md`: Codex 向けのルーレット仕様＆UI引き継ぎマニュアルを新規作成。
  - 盤面描画・CSS・坊主めくり関連ファイル (`assets/poets/*`, `js/poems.js`, `js/poet-cards.js`)・`index.html`・`web/pc/`・`Android-Projects`・`Windows-Projects` は破壊・削除せず維持。
- ファイル: `web/pc-firebase/core/games/roulette.mjs`, `web/pc-firebase/core/extra-games.mjs`, `web/pc-firebase/js/art.js`, `web/pc-firebase/js/app.js`, `web/pc-firebase/sw.js`, `tools/tests/test_roulette_core.mjs`, `tools/tests/test_extra_12_games.mjs`, `docs/ROULETTE_SPEC_FOR_CODEX.md`, `README4AI_Claude_Codex_Antigravity.md`
- 確認: `git diff --check`、`node --check` (`roulette.mjs`, `extra-games.mjs`, `art.js`, `app.js`, `poet-cards.js`, `poems.js`, `sw.js`)、`node tools/tests/test_roulette_core.mjs`、`node tools/tests/test_extra_12_games.mjs`、`node tools/tests/check_transient_audio.cjs`、`node tools/tests/check_cursor_send.cjs`、ヘッドレス Chromium CDP 検証（メニュー38種表示・ルーレット `.soon` ＆ SVGアイコン・坊主めくり絵札プレイ動作ともにエラー0）すべて合格。`ccr-efc07031-6exjqs` へコミット・プッシュ済み。
- 他の AI への申し送り: 盤面UI (`window.RENDER.roulette`) 実装時は [`docs/ROULETTE_SPEC_FOR_CODEX.md`](docs/ROULETTE_SPEC_FOR_CODEX.md) を参照し、完成後に `art.js` の `AR.roulette` を `Iwip` から `I` に切り替えてください（`app.js` の `playable()` は `window.RENDER.roulette` を定義すると自動で有効化されます）。

### 2026-11-18 / Codex / 坊主めくりの絵札100枚を反映
- 公開ブランチの `bf35c23` を基に、坊主めくりに確認済みの人物画100枚、歌人名・和歌の縦書き、無地の青緑の裏面を組み込んだ。オフラインでも絵札を表示できるように PWA キャッシュを更新した。
- 絵札の装束と歌番号を照合し、殿66枚・姫21枚・坊主13枚（10番の蝉丸を含む）に分類した。79番の左京大夫顕輔・76番の法性寺入道前関白太政大臣・84番の藤原清輔朝臣は殿、80番の待賢門院堀河は姫。得点とカットインは同じ分類を参照する。
- 確認用の画像で下辺が欠けていたため、札を1枚ずつ表示して書き出し直し、101面の緑枠が四辺にあることを確認した。サンプルの PDF と ZIP、閲覧用の軽量PDF・画像を更新した。
- 全100枚の得点と終了判定、Chromium でのオフラインCPU戦、模擬 Firebase の2画面での絵札・得点同期、追加12ゲームの既存コアテストを確認した。本番 Firebase は未検証。
- ユーザーの公開指示に合わせ、この絵札の変更を GitHub Pages の公開ブランチ `ccr-efc07031-6exjqs` に反映する。

### 2026-11-18 08:54(UTC)/ Antigravity / ccr-efc07031-6exjqs
- 目的: ユーザーの指示。「もう 百人一首 消して坊主めくり はそのまま」に対応し、`web/pc-firebase/` から「百人一首」(`karuta`) を完全削除し、「坊主めくり」(`bozu`) は「準備中」リボン付きのまま維持・プレイ可能にする。
- 変更:
  - `web/pc-firebase/js/app.js`: `ORDER` と `CAT` から `'karuta'` を削除（メニュー合計 37 種）、`newGameSetup.karuta`・`go()` 内の `poetCards.stopAudio()`・`SDEF.about` の VOICEVOX 読み上げ音声行・`poet:count` セグメント分岐を削除。
  - `web/pc-firebase/js/art.js`: `AR.karuta` を削除（`AR.bozu` の `Iwip(...)` は維持）。
  - `web/pc-firebase/js/poet-cards.js`: `karuta` 専用処理・読み上げ音声関連 (`audio/karuta/manifest.json` 読込・`.mp3` 再生・`stopAudio`)・枚数オプション・`boardMatch.register('karuta', ...)` を削除し、`bozu`（坊主めくり、4つの山・`hundredPoems` 利用）のみに簡素化。
  - `web/pc-firebase/css/app.css`: コメント更新および `karuta` 専用の未使用セレクタ（`.poet-card.verse`, `.poet-reading`, `.poet-read-text`, `.poet-grid` 等）を削除（`bozu` 用の `.poet-*` スタイルはすべて維持）。
  - `web/pc-firebase/licenses.html`: 百人一首 VOICEVOX 予定表記の `<p>` 行を削除。
  - `web/pc-firebase/audio/karuta/manifest.json`（および `audio/karuta/` ディレクトリ）: 削除。
  - `web/pc-firebase/sw.js`: `FILES` から `./audio/karuta/manifest.json` を削除し、キャッシュ名を `asobipcfb-20261118-remove-karuta-1` に更新（`bozu` が依存する `./js/poems.js` は維持）。
- ファイル: `web/pc-firebase/js/app.js`, `web/pc-firebase/js/art.js`, `web/pc-firebase/js/poet-cards.js`, `web/pc-firebase/css/app.css`, `web/pc-firebase/licenses.html`, `web/pc-firebase/sw.js`, `web/pc-firebase/audio/karuta/manifest.json`（削除）, `README4AI_Claude_Codex_Antigravity.md`
- 確認: `git diff --check`、`node --check` (`app.js`, `art.js`, `poet-cards.js`, `sw.js`)、`node tools/tests/check_transient_audio.cjs`、`node tools/tests/check_cursor_send.cjs`、`node tools/tests/test_extra_12_games.mjs`、ヘッドレス Chromium CDP 検証5種（`karuta_remove_verify.py`：メニュー37種・成績・設定「アプリについて」・`licenses.html` に百人一首/VOICEVOX なし、坊主めくり「準備中」リボン維持・4つの山配札/手番/カットイン/CPU 動作・エラー0およびスクリーンショット目視確認 + `yacht_zoom_verify.py`, `tablet_verify.py`, `mobile_ux_verify.py`, `e2e_verify.py`）すべて合格。`web/pc/`・`Android-Projects`・`Windows-Projects` は無変更。`ccr-efc07031-6exjqs` へコミット・プッシュ済み。

### 2026-11-18 07:49(UTC)/ Antigravity / ccr-efc07031-6exjqs
- 目的: ユーザーの指示（3項目）。
  1. `web/pc-firebase/` のヨット (`yacht`) 盤面を Android アプリ版（`YachtBoard`）に合わせて刷新する。
  2. スワイプ／ピンチによるブラウザの拡大縮小を無効にする（1本指のスクロール・操作は維持）。
  3. 追加8ゲーム（`slide`, `bunyo`, `pakuris`, `mine`, `mineVersus`, `wolf`, `bozu`, `karuta`）について、選択・プレイ可能な状態を保ったまま未完成であることを伝えるためアイコンに「準備中」を表示する。
- 変更:
  - `web/pc-firebase/js/boards/fix.js` (`yacht`):
    - 木枠＋放射状グリーンフェルト皿（`.ytray` > `.ytray-in`）内に横1列5個サイコロ（未振りは薄い1点 `.d2.zero`、キープは黄枠 `.held` + `aria-pressed`）、金色の手番行（`.yturn-line`）、ガイド文言（`.yguide`、Android 版の文言に統一）、`振る／振り直す` ボタン（`.yroll`、全5個キープや振り演出中は無効化）を配置。
    - 得点表（`.ysheet`）を `役` ＋プレイヤー列（アクティブ手番 `th.on`）、1行表示の役名、`6の目` 直後の `小計 / ボーナス`（`${t}/63` または緑字 `${t} +35`）、`合計`、最後の確定セル金枠（`td.ylast .ycell-in`）、候補行アンバー強調＋**1タップ即時確定**（2段階選択 `yPick` を廃止）に変更。
  - `web/pc-firebase/css/app.css`:
    - Android 版の配色・構成に沿った `.yacht2` / `.ytray` / `.ytray-in` / `.ydice` / `.yturn-line` / `.yguide` / `.yroll` / `.ysheet` スタイルを実装し、旧来の `.yturn`/`.yleft` 競合スタイルを削除。
    - スマホ縦（`max-width:680px and min-height:541px`）・省高スマホ縦4人戦（`max-height:760px`）・タブレット縦・スマホ横（`max-height:540px and max-width:960px`）で全15行（`合計` 含む）が画面内に収まるよう調整。
    - `html, body` に `touch-action: pan-x pan-y` を設定（`.toast` / `.lview` の `touch-action: none` は維持）。
  - `web/pc-firebase/index.html`: `<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">` を設定。
  - `web/pc-firebase/js/app.js`: `document` に `gesturestart`/`gesturechange`/`gestureend` と2本指以上の `touchstart`/`touchmove` への `preventDefault()`（`{ passive: false }`、1本指タッチは妨げない）を追加。
  - `web/pc-firebase/js/art.js`: `<clipPath id="xSqC">` と `iWip()` / `Iwip()` を追加し、`slide`, `bunyo`, `pakuris`, `mine`, `mineVersus`, `bozu`, `karuta`, `wolf` のアイコン左上に金色斜めリボン「準備中」を表示（`.tile.soon` や操作制限は付けず選択・プレイ可能なまま維持）。
  - `web/pc-firebase/sw.js`: キャッシュ名を `asobipcfb-20261118-yacht-nozoom-wip-1` に更新。
- ファイル: `web/pc-firebase/js/boards/fix.js`, `web/pc-firebase/css/app.css`, `web/pc-firebase/index.html`, `web/pc-firebase/js/app.js`, `web/pc-firebase/js/art.js`, `web/pc-firebase/sw.js`, `README4AI_Claude_Codex_Antigravity.md`
- 確認: `git diff --check`、`node --check` (`art.js`, `app.js`, `fix.js`, `sw.js`)、`node tools/tests/check_transient_audio.cjs`、`node tools/tests/check_cursor_send.cjs`、`node tools/tests/test_extra_12_games.mjs`、ヘッドレス Chromium CDP 検証5種（`yacht_zoom_verify.py`、`icon_check.py` 目視確認、`tablet_verify.py`、`mobile_ux_verify.py`、`e2e_verify.py`）すべて合格。`web/pc/`・`Android-Projects`・`Windows-Projects` は無変更。`ccr-efc07031-6exjqs` へコミット・プッシュ済み。

### 2026-11-18 / Codex / 承認済み追加12ゲームのPC Firebase版実装
- 作業ブランチは `dev/extra-12-games-20261118`。公開ブランチ `762faf7` を起点に、戦争、たこやき、ぶたのしっぽ、ババ抜き・ジジ抜き、ハーツ、ジンラミー、ハゲタカのえじき、ごいた、クアルト、ガイスター、ラミィキューブ、ペグ・ソリティアを追加した。
- 承認済みの12盤面を `js/boards/twelve.js` と `css/twelve.css` に移し、共通の対局画面、コアの合法手、準備画面とルールに接続。ゲーム一覧・成績用のアイコン、PWAキャッシュ、既存のカード配りと同系統の移動・めくり・効果音を追加した。
- カタログにある既存のローカルルールを準備画面で選べるようにした。ババ抜きには♠Qをババにするクイーン抜き、ハーツには♠Qでハートを解禁する選択を追加。手札を混ぜる操作は仕様書に沿って自分の手札を対象にする。
- ババ抜きで札を引かれる側には、引く側のカーソルと、指している札に対応する自分の手札位置を表示。扇形の相対座標と札の位置番号を使い、異なる画面サイズでも照合する。観戦用の表示では各席の非公開情報と合法手を伏せる。
- 検証は、全12ゲームのブラウザ着手、27ケースのCPU完走、追加ルール・待った・復元、Firebase代替通信での2人対戦と途中観戦、ババ抜きの異なる画面サイズでの札位置照合、成績50件、オフライン起動とオフライン着手。承認画像と同一局面を並べ、共通UIと盤面を目視で比較した。本番Firebaseと実機ブラウザは未検証。

### 2026-11-18 06:01(UTC)/ Antigravity / ccr-efc07031-6exjqs
- 目的: ユーザーの指示。「ゲームのアイコンがシンプルすぎるので 他のアイコンと合わせて ちゃんと作り込んでください。」に対応し、追加8ゲーム（`slide`, `bunyo`, `pakuris`, `mineVersus`, `mine`, `bozu`, `karuta`, `wolf`）のアイコンを既存30種と揃う質感・密度の `100×100` SVG へ刷新し、各所（メニュー・詳細・準備画面・成績・再開カード・公開ルーム一覧/詳細）で統一描画されるようにする。
- 変更:
  - `web/pc-firebase/js/art.js`:
    - 共有 `<defs>` に他アイコンと衝突しない `x` プレフィックスのグラデーション・クリッピング（`xSlSky`, `xSlWat`, `xSlWel`, `xSlC`, `xBunBg`, `xBunR`, `xBunB`, `xBunG`, `xBunY`, `xPakBg`, `xMinBg`, `xMinTl`, `xVsB`, `xVsR`, `xWlfS`, `xWlfM`）を追加。
    - 補助関数 `iSlideTile`, `iBunBlob`, `iTet`, `iMinCov`, `iMinOpn`, `iNavalMine`, `iMineFlag`, `iPoetFigure` と `I(bg, body)` ベースのリッチアイコン8種を `Object.assign(AR, ...)` に追加（既存の `xSh` ドロップシャドウ・`xGr` 木目・`xNo` ノイズ・`xVig` ビネットと共通質感）。
      - `slide`: 木枠＋彫り込みスロット＋風景画（富士山・桜・コテージ・ヨット）のベベル付3×3タイルと番号バッジ・移動矢印。
      - `bunyo`: 深紫盤面に白ハイライト＆目つきのぷっくり緑連結ぷよ・赤青黄ぷよ＋連鎖スパークル。
      - `pakuris`: ダークバイオレット盤面にファセット（面取り立体）付きテトリミノ5種とゴースト枠・落下トレイル。
      - `mine`: スチールティール盤面・数字掘り込みセル・立体カバー・旗・棘付き機雷・協力2色ポインター。
      - `mineVersus`: 青対赤のスプリット背景を金色稲妻で分割し、盾・氷結結晶・赤青旗＋数字タイル・中央機雷を配置。
      - `bozu`: フェルト地に格子裏札・扇を持つ姫札・剃髪と数珠付きの坊主札を扇状に配置。
      - `karuta`: フェルト地に詠み手札（歌人）・金のスワイプ軌跡・桜花びら・金霞＋朱印＋縦書き「はるすぎて」の取り札を配置。
      - `wolf`: 夜空＋星＋クレーター付き満月＋村の灯りと針葉樹林の前で月光リムライトを浴びて遠吠えする人狼シルエット。
  - `web/pc-firebase/js/app.js`: `artOf(id)` を全38種共通の `art(ART_ID[id] || id) || ''` に簡素化し、フォールバック絵文字分岐を削除。
  - `web/pc-firebase/js/bunyo.js`, `web/pc-firebase/js/pakuris.js`, `web/pc-firebase/js/mine-versus.js`, `web/pc-firebase/js/poet-cards.js`: それぞれの `.setuphead` で絵文字や無アイコンだった部分を `<span class="art">${artOf(...)}</span>` に統一。
  - `web/pc-firebase/sw.js`: キャッシュ名を `asobipcfb-20261118-icons-craft-1` に更新。
- ファイル: `web/pc-firebase/js/art.js`, `web/pc-firebase/js/app.js`, `web/pc-firebase/js/bunyo.js`, `web/pc-firebase/js/pakuris.js`, `web/pc-firebase/js/mine-versus.js`, `web/pc-firebase/js/poet-cards.js`, `web/pc-firebase/sw.js`, `README4AI_Claude_Codex_Antigravity.md`
- 確認: `git diff --check`、`node --check` (`art.js`, `app.js`, `bunyo.js`, `pakuris.js`, `mine-versus.js`, `poet-cards.js`, `sw.js`)、`node tools/tests/check_transient_audio.cjs`、`node tools/tests/check_cursor_send.cjs`、`node tools/tests/test_extra_12_games.mjs`、ヘッドレス Chromium CDP 検証（`mobile_ux_verify.py`・`tablet_verify.py`・`e2e_verify.py`、メニュー38件＋成績 `.record-art svg` 38件＋追加8ゲームの `.setuphead .art svg` 全描画・エラー0、大小アイコン目視確認）すべて合格。`web/pc/` と `Windows-Projects` は無変更。`ccr-efc07031-6exjqs` へコミット・プッシュ済み。

### 2026-11-17 21:33(PST)/ Antigravity / ccr-efc07031-6exjqs
- 目的: ユーザーの指示（2項目）。
  1. スマホ縦画面（対局画面 `.play-screen`）で下側が空く問題に対し、Android アプリ版 / `web/lite/` 準拠の配置（上部ナビ＋設定ボタン → プレイヤー札 `#strip` → ステータス＋手数 → 中央盤面 `#boardwrap` を残り領域いっぱいに拡大 → `#acts`・`.ops`・`.online-ops` を下端固定）へ再構成して下側の空白を解消する。
  2. ブラウザの戻るボタンや Android 画面下部の戻るボタン押下時、サイトを即終了するのではなくゲーム内の戻るボタン（`goBack()`）と同じ動作（シート/スタンプ/チャットポップアップ/モーダル/詳細シートを閉じる、対局中は確認シートを出す、設定/準備/成績/ルーム画面からはメニューや部屋へ戻る等）をするようにする。
- 変更:
  - `web/pc-firebase/css/app.css`:
    - スマホ縦専用ルール `@media (max-width:680px) and (min-height:541px)` を `html:has(.play-screen), body:has(.play-screen)` の `100dvh; overflow: hidden;` 固定＋ `.play-screen` の CSS Grid（`.stage, .side { display: contents }`、Row 1 `.stagehead` → Row 2 `#strip` → Row 3 `.status`/`.sidenote:not(.custom)` → Row 4-5 `#countbar`/`.countline`（時間制限なし時は `display: none`）→ Row 6 `minmax(0,1fr)` の `#boardwrap`（`container-type: size` で `100cqw`/`100cqh` に応じて将棋/カード/麻雀/ソリティア/人生すごろく等を拡大）→ Row 7-10 `#acts`/`.sidenote.custom`/`.ops`/`.online-ops` を下端固定）へ刷新。`gap: 0 6px` と要素ごとの明示的 `margin-top` により空行による余分な縦ギャップを防止。
    - 狭幅 `@media (max-width:640px)` 時の `#bgs` 2段折り返しに対する `.chatfab` / `#chatpop` の下端余白調整を追加し、ヨット/ヒット＆ブローには `#boardwrap` 内部スクロールを維持して操作バー下端固定を保証。
  - `web/pc-firebase/js/app.js`:
    - `canGoBackInApp()`, `syncAppHistory()`, 起動時 `asobiGuard` リセット、`popstate` リスナー、`pointerdown`/`keydown`（capture）でのガード同期フォールバックを追加し、`render()`・`openSheet()`（シート置換時は中間 `history.back()` を発火させない）・`closeSheet()`・`togglePlayChat()` と連携。合わせて `goBack()` でモーダル閉鎖時に試聴 BGM (`PV`) を停止するよう修正。
  - `web/pc-firebase/js/online.js`: `refreshChat()` とスタンプパネル外タップ (`pointerdown`) による状態変化時にも `syncAppHistory()` を同期。
  - `web/pc-firebase/sw.js`: `f77d707` で統合された8ゲームファイル群を維持したままキャッシュ名を `asobipcfb-20261118-mob-board-back-2` に更新。
- ファイル: `web/pc-firebase/css/app.css`, `web/pc-firebase/js/app.js`, `web/pc-firebase/js/online.js`, `web/pc-firebase/sw.js`, `README4AI_Claude_Codex_Antigravity.md`
- 確認: `git diff --check`、`node --check` (`app.js`, `online.js`, `sw.js`)、`node tools/tests/check_transient_audio.cjs`、`node tools/tests/check_cursor_send.cjs`、`node tools/tests/test_extra_12_games.mjs`、ヘッドレス Chromium CDP 検証3種（`mobile_ux_verify.py`・`tablet_verify.py`・`e2e_verify.py`）すべて合格、`ccr-efc07031-6exjqs` へリベース＆統合再検証の上でプッシュ済み。`web/pc/` と `Windows-Projects` は無変更。

### 2026-11-18 / Codex / 追加8ゲームをGitHub Pagesへ反映
- ユーザー検証のため、追加8ゲームのコミット `964ec47` を公開ブランチ `ccr-efc07031-6exjqs` の `de1fb18` に統合。公開側のスマートフォン表示、ルーム設定、公開ルーム一覧と両立するよう競合箇所を調整した。
- 統合後のPC版で8ゲームの起動・ルーム対戦・協力と既存の対局、観戦、成績を検証。コア12ゲームのテストと、PWAのオフライン起動も確認した。通信はローカルのFirebase API代替を使った。

### 2026-11-18 / Codex / 依頼されていた追加8ゲームをFirebase PC版で遊べるようにする
- 対戦マインスイーパー、坊主めくり、百人一首をメニューに追加。既存の協力マインスイーパー、スライドパズル、ぶにょぶにょ、パクリス、人狼と合わせて8ゲーム。マインスイーパーの協力は1人でも遊べ、失敗直前まで戻せる。
- MineLink PCの添付ソースを参照し、対戦の同一初期配置、6つの妨害、ポイント、難易度、順位、地雷の凍結、盾の設定を反映。協力には5難易度とカーソルの表示・共有設定を追加。
- 落ち物2作は同一の初期乱数で対戦を始め、消去・連鎖によるお邪魔、相殺、全消し、相手の盤面、敗着を同期。操作、消去、着地の表示には手元のオリジナル素材を使用。
- 坊主めくりは100枚から4つの山を作り、好きな山を選んで引ける。百人一首は同じ札のスタイルで上の句と取り札を表示する。絵は保存済みの見本の仮絵。読み上げは提供される音源を `web/pc-firebase/audio/karuta/001.mp3` のように置き、再生可能な札番号を同ディレクトリの `manifest.json` に配列として登録すると有効になる。VOICEVOX表記は既存のクレジットに掲載。
- リモートの `8101c9c` を作業ツリーへ取り込み、既存の通信拡張と統合。ゲーム開始・進行はPCブラウザとローカルのFirebase API代替で検証した。
- ユーザーの指示により、動作確認済みの `8101c9c` を親とし、追加8ゲームの実装・検証設定・作業記録を `dev/new-games-20261118` にコミットする。

### 2026-11-17 21:06(PST)/ Antigravity / ccr-efc07031-6exjqs
- 目的: ユーザーの指示（3項目 + 初回起動競合修正）。
  1. スマホ版 (`isMob()`) の対局画面 (`.play-screen`) でなるべくスクロール不要にし、オンライン対局中のチャットは丸いフローティングボタン (`.chatfab`)＋未読バッジを押すと浮き出るポップアップ (`#chatpop`) にする。
  2. 公開ルーム一覧の更新ボタン (`[data-pubrefresh]`) を回転矢印アイコン (`IC.refresh` + `.is-spin`) にする。
  3. ゲームの人数フィルター切替時、ワンフレーム切替ではなくアニメーション（FLIP 移動・退場ゴースト・順次フェードイン）で切り替える。
  4. あわせて冷起動・リロード直後に `online.js` の `setTimeout(..., 0)` が `app.js` 読込前 (`coreReady` 未定義) に発火して `netReady` が `false` のまま止まる場合があった競合を修正。
- 変更:
  - `web/pc-firebase/js/art.js`: `IC.refresh`（回転矢印 SVG）と `IC.chat`（吹き出し SVG）を追加。
  - `web/pc-firebase/js/app.js`:
    - メニューの人数フィルター切替を `menuMainHtml()` + `switchPlayerFilter(v)` へ分離し、`.rail` を再生成せずに Web Animations API で残存タイルの FLIP 移動・除外タイルの `.tile-ghost-out` フェード縮小退場・新規タイルの順次登場・見出しフェードを実行（`S.set.reduce` 時は即切替、`.main.filter-enter.filter-anim` で既存テスト互換維持）。
    - スマホ対局画面で `.side .chat` を省略し、円形 `.chatfab`（`.chatfab-badge` 未読数表示）＋ `.chatpop-back` / `#chatpop` ポップアップ（`togglePlayChat`, `syncChatFab`, `playChatPopHtml`）を `#boardwrap` を再描画せず開閉可能に実装。`Escape` / `goBack()` / リサイズ時は閉じるように対応。
    - `drawClock()` で時間制限なし時に `#countbar`・`.countline` へ `.no-limit` クラスを付与しスマホ表示時に高さを詰めるよう調整。
  - `web/pc-firebase/js/online.js`:
    - `[data-pubrefresh]` をアイコンのみの丸ボタン `.pubrefresh-btn` に変更し、`refreshPublicRooms()` で最低 450ms `.is-spin` 回転クラスを付与。
    - `onlineChanged()` と `refreshChat()` でスマホ対局中のチャット受信時に未読数 `S.chatUnread` を更新し、`.side .chat, #chatpop .chat` の両方を更新・`sendChat()` のスタンプ送信時も対局中は `refreshChat()` のみ呼んで盤面維持。
    - `ensureNet()` の自動起動を `document.readyState === 'loading'` 時は `DOMContentLoaded` 後に遅延し、`app.js` の `coreReady` 初期化前発火による失敗を防止。
  - `web/pc-firebase/css/app.css`: `.pubrefresh-btn` / `@keyframes pubSpin`、`.chatfab` / `.chatfab-badge` / `#chatpop`（BGM バー `#bgs:not([hidden])` 回避位置）、`.tile-ghost-out`、および `@media (max-width:680px)` / `@media (max-height:540px) and (max-width:960px)` 向けの `.play-screen` 省スペース無スクロール配置（`.no-limit` 非表示、`.status`＋`.sidenote:not(.custom)` の同列配置、4列 `.ops`、人生すごろくの `.lside` 横並びルーレット、将棋/ヨット/ヒット＆ブロー/カード/麻雀/ソリティア等の `dvh` ベース調整、横画面 2カラム `100dvh` 固定）を追加。
  - `web/pc-firebase/sw.js`: キャッシュ名を `asobipcfb-20261117-mob-noscroll-anim-4` に更新。
- ファイル: `web/pc-firebase/js/art.js`, `web/pc-firebase/js/app.js`, `web/pc-firebase/js/online.js`, `web/pc-firebase/css/app.css`, `web/pc-firebase/sw.js`, `README4AI_Claude_Codex_Antigravity.md`
- 確認: `git diff --check`、`node --check` (`art.js`, `app.js`, `online.js`, `sw.js`)、`node tools/tests/check_transient_audio.cjs`、`node tools/tests/check_cursor_send.cjs`、`node tools/tests/test_extra_12_games.mjs`、ヘッドレス Chromium CDP 検証3種（`tablet_verify.py`・`e2e_verify.py`・`mobile_ux_verify.py`: フィルターアニメーション＋省モーション対応、スマホ縦 `390×844` 全30ゲーム / `360×740` 主要12ゲーム / スマホ横 `844×390` 主要12ゲームのすべてで縦横ページスクロール0、公開ルーム更新アイコン回転、オンラインスマホの `.chatfab` 未読バッジ・スタンプ・チャット送受信時の盤面非再描画、主要スクリーンショット目視確認）すべて合格。`web/pc/` と `Windows-Projects` は無変更。`ccr-efc07031-6exjqs` へコミット・プッシュ済み。

### 2026-11-17 20:41(PST)/ Antigravity / ccr-efc07031-6exjqs
- 目的: ユーザーの指示。`web/pc-firebase/` をタブレット（縦・横）でブラウザ表示したときも PC 版の基本構成（左ナビ `.rail` ＋ 中央 `.main`/`.stage` ＋ 右 `.detail`/`.side`）のまま違和感なく収まるように調整し、終了ボタン (`.quitbtn`) を非表示にする。
- 変更:
  - `web/pc-firebase/js/app.js`: `isMob()` の閾値をスマホ向け（`innerWidth <= 680` または低高さ横画面 `innerWidth <= 960 && innerHeight <= 540`）に引き下げ、タブレット縦横を PC 構成のまま維持。`isTouchDevice()` に UA (`/iPad|Android|Tablet|PlayBook|Silk/i`) および iPadOS デスクトップモード判定 (`platform === 'MacIntel' && maxTouchPoints > 1`) を追加し、`rail()` で `.quitbtn` を非表示化。
  - `web/pc-firebase/js/online.js`: `isMobileCursorOff()` にも `isTouchDevice()` 判定を追加し、タッチタブレット端末でもポインター送受信・補間描画を抑止。
  - `web/pc-firebase/css/app.css`: スマホ専用 `@media (max-width:920px)` を `@media (max-width:680px), (max-width:960px) and (max-height:540px)` へ移行したうえで、タブレット幅帯 (`681px〜1120px`, `681px〜880px`) のカラム幅・設定パネル・セグメントボタン折り返し・BGM ストリップ・成績表・ガイド配置を調整。さらにタブレット縦画面 (`681px〜960px` かつ `orientation: portrait`) 向けに `cqh` 依存で崩れやすかった盤面（将棋の駒台縦配置、ヨット・ヒット＆ブローの縦並び、花札等カード卓・スピード・ソリティアの縦横比、麻雀の正方形盤面と横スクロール手牌、人生すごろくのルーレット幅）を最適化。
  - `web/pc-firebase/sw.js`: キャッシュ名を `asobipcfb-20261117-tablet-ui-3` に更新。
- ファイル: `web/pc-firebase/js/app.js`, `web/pc-firebase/js/online.js`, `web/pc-firebase/css/app.css`, `web/pc-firebase/sw.js`, `README4AI_Claude_Codex_Antigravity.md`
- 確認: `git diff --check`、`node --check` (`app.js`, `online.js`, `sw.js`)、`node tools/tests/check_transient_audio.cjs`、`node tools/tests/check_cursor_send.cjs`、ヘッドレス Chromium CDP タブレット＋各種ビューポート検証（PC `1280×800`・タブレット縦 `744×1133` / `768×1024` / `820×1180`・タブレット横 `1024×768` / `1180×820`・iPadOS `MacIntel + maxTouchPoints=5`・スマホ縦横 `390×844` / `844×390` のメニュー/部屋/成績/設定/準備/主要11盤面すべて横溢れ0＆主要スクリーンショット目視確認）、および 5 クライアント E2E（公開部屋/詳細確認/ロック/定員超過観戦選択/スマホ・タブレットでの終了ボタン非表示＆カーソル非送受信/エラー0）すべて合格。`web/pc/` と `Windows-Projects` は無変更。`ccr-efc07031-6exjqs` へコミット・プッシュ済み。

### 2026-11-17 20:22(PST)/ Antigravity / ccr-efc07031-6exjqs
- 目的: ユーザーの指示。`web/pc-firebase/` の「みんなで遊ぶ」仕様拡張およびモバイル表示調整（7項目）。
  1. 部屋のアクティブ人数が選択ゲームの最大席数より多い場合、ホストがスタート押下時に観戦者を選ぶ確認シート（選択してスタート / キャンセル）を表示。
  2. 「みんなで遊ぶ」タブに公開・非公開設定を追加し、公開ルーム一覧を表示。
  3. 同じ位置にチャット ON/OFF（無効化）設定を追加し、無効時は送受信・スタンプ・通常チャット通知を抑止。
  4. 同じ位置に最大人数（2〜6人）・部屋のロック（これ以上入れない）設定を追加し、入室時に制御。
  5. 雰囲気（ガチ / ボチボチ / まったり）設定を追加し、公開ルーム一覧のクリックで確認シート（現在の人数 `〇/最大人数`・ステータス `ロビー`/`対局中`・チャット `ON`/`OFF`・雰囲気・選択中のゲーム + 参加/キャンセルボタン）を表示。
  6. スマホ版プレイヤー（幅920px以下または `(hover: none) and (pointer: coarse)`）はカーソルの送信・表示を行わない。
  7. スマホ版では左ナビの終了ボタン (`.quitbtn`) を表示しない。
- 変更:
  - `web/pc-firebase/js/net.js`: `DEFAULT_ROOM_SETTINGS`, `normalizeRoomSettings`, `extractPublicRooms`, `rooms/{roomId}/settings` 監視、`createRoom` / `joinRoom` での設定保存・ロック/最大人数チェック、`listPublicRooms`, `watchPublicRooms`, `updateRoomSettings`, `setPlayersSpectating` を追加。
  - `web/pc-firebase/js/online.js`: ルーム設定UI（作成前・作成後、ホスト編集可・ゲスト閲覧専用）、公開ルーム一覧 (`#pubroomsBox`) と詳細確認シート (`#pubroomDetail`)、チャット無効化 (`isChatEnabled()` / `.chat-off` / `CHAT_REQ|` 抑止)、スタート時観戦者選択シート (`openSpectatorSelectSheet`)、`onlineMenuDetail()` の定員超過時遷移許可と案内、`isMobileCursorOff()` によるポインター送受信・補間描画抑止、シート表示中の再描画抑止を実装。
  - `web/pc-firebase/js/app.js`: `isTouchDevice()` 追加、`rail()` でモバイル/タッチ端末の `.quitbtn` 非表示、`cursorOn()` でのモバイル/タッチ抑止、`render()` からの `syncPublicRoomsWatch()` 連携、`resize` 時のカーソル消去とブレークポイント再描画を追加。
  - `web/pc-firebase/css/app.css`: 公開ルーム一覧・詳細確認・無効チャット・観戦者選択用スタイルを追加し、`@media (max-width:920px)` と `@media (hover:none) and (pointer:coarse)` で `.quitbtn`, `.rcur`, `.aimring` を非表示化。
  - `tools/tests/firebase-memory-net.js`: メモリモックを `settings` 同期・ロック/定員チェック・`listPublicRooms`・`watchPublicRooms`・`updateRoomSettings`・`setPlayersSpectating` に対応。
  - `web/pc-firebase/sw.js`: キャッシュ名を `asobipcfb-20261117-room-pub-spec-mob-2` に更新。
- ファイル: `web/pc-firebase/js/net.js`, `web/pc-firebase/js/online.js`, `web/pc-firebase/js/app.js`, `web/pc-firebase/css/app.css`, `web/pc-firebase/sw.js`, `tools/tests/firebase-memory-net.js`, `README4AI_Claude_Codex_Antigravity.md`
- 確認: `git diff --check`、`node --check` (`net.js`, `online.js`, `app.js`, `sw.js`, `firebase-memory-net.js`)、`node tools/tests/check_transient_audio.cjs`、`node tools/tests/check_cursor_send.cjs`、およびヘッドレス Chromium CDP 複数タブ E2E 検証（公開/非公開・チャット無効・最大人数3人制限・ロック拒否/解除・公開ルーム一覧と詳細シートのキャンセル/参加・人数超過時の観戦者選択シートとキャンセル/開始・PC間リモートカーソル送受信・スマホ幅/タッチ端末での終了ボタン非表示＆カーソル非送信/非表示・コンソールエラー0件）すべて合格。`web/pc/` と `Windows-Projects` は無変更。未コミット・未プッシュ。

### 2026-11-17 20:09(PST)/ Antigravity / ccr-efc07031-6exjqs
- 目的: ユーザーの指示。`web/pc-firebase/` でページをリロードした際、初期描画から `render()` → `bgmSync()` 実行までの間に BGM 操作部 (`#bgs`) が一瞬表示される問題を修正する。
- 変更:
  - `web/pc-firebase/index.html`: `<div class="bgstrip" id="bgs" role="group" aria-label="BGM" hidden></div>` のように初期状態へ `hidden` 属性を付与し、HTML 解析直後から非表示にして `#app` 描画後の `bgmSync()` で `S.set.bgm` に応じて表示制御されるように修正。
  - `web/pc-firebase/sw.js`: キャッシュ名を `asobipcfb-20261117-bgm-hide-1` に更新。
- ファイル: `web/pc-firebase/index.html`, `web/pc-firebase/sw.js`, `README4AI_Claude_Codex_Antigravity.md`
- 確認: `git diff --check`、`node --check web/pc-firebase/sw.js web/pc-firebase/js/bgm.js web/pc-firebase/js/app.js`、`node tools/tests/check_transient_audio.cjs`、`node tools/tests/check_cursor_send.cjs`、およびヘッドレス Chromium CDP 検証（リロード中の全 DOM/Mutation イベントで `bgm=false` 時は `#bgs` が一度も表示されないこと、`bgm=true` 時も `#app` 描画完了前に先行表示されないこと）すべて合格。未コミット・未プッシュ。

### 2026-11-17 18:50(PST)/ Antigravity / antigravity/firebase-net-20261117
- 目的: ユーザーの指示。`web/pc-firebase/`（同一公開パス `https://mitsuhira1.github.io/Web_app/pc-firebase/`）をベースに、スマートフォン向け Web 対応（縦スクロール解禁、コンパクト上段ナビ、スライドアップ詳細シート、全30ゲームのモバイル盤面最適化、タッチ/ピンチ操作改善）を発展させる。
- 変更:
  - `web/pc-firebase/index.html`: `viewport-fit=cover`、`mobile-web-app-capable`、`apple-mobile-web-app-capable`、`apple-mobile-web-app-status-bar-style` を追加。
  - `web/pc-firebase/js/app.js`: `isMob()` (`<= 920px`)、画面遷移関数 `go()` での `S.mobDetail = false` リセット、モバイル上段ルームバー(`.mob-roombar`)とスライドアップ詳細シート(`.detail.open` / `.detail-backdrop` / `.detail-mobhd`)、タイル単押しでシートを開きモバイル時は不要な再タップ音を抑制 (`clickSound()`)、`render()` 内でモバイル時は `body.style.height`/`width` 固定を解除（125%/150% 拡大時も縦スクロール可能に）、`setupDrag()` の `pointercancel` cleanup、ブラウザバック・リサイズ対応を追加。
  - `web/pc-firebase/js/online.js`: ルーム待機時の詳細シート `onlineMenuDetail()` にも `.detail-mobhd` 閉じるヘッダーと `.open` 状態を反映。
  - `web/pc-firebase/js/boards/life.js`: 人生すごろく盤面 `#lview` にタッチ向けズームオーバーレイ(`.lzoom`: `＋` / `－` / `◎`)と2本指ピンチズーム＋`pointercancel` cleanup を追加。
  - `web/pc-firebase/css/app.css`: `@media (hover:none) and (pointer:coarse)` の hover 抑止・`touch-action: manipulation`、`@media (max-width:920px)`・`(max-width:640px)`・`(max-height:540px) and (max-width:960px)` のレスポンシブスタイルを追加（`html, body { overflow-x: clip; overflow-y: visible }` で `.setupfoot` の `position: sticky` を有効化、4列ナビ、横並びフィルタ、対局右上設定ボタン、将棋/ヨット/ヒット＆ブロー縦積みレイアウト、カード卓/スピード/ソリティア/麻雀の手牌・卓サイズ調整、成績表・ルーム入力欄・すごろく/ルドーの座席バッジ最適化）。
  - `web/pc-firebase/sw.js`: キャッシュ名を `asobipcfb-20261117-mobile-web-1` に更新。
- ファイル: `web/pc-firebase/index.html`, `web/pc-firebase/css/app.css`, `web/pc-firebase/js/app.js`, `web/pc-firebase/js/online.js`, `web/pc-firebase/js/boards/life.js`, `web/pc-firebase/sw.js`, `README4AI_Claude_Codex_Antigravity.md`
- 確認: `node --check`（編集JS4ファイル）、`git diff --check`、およびヘッドレス Chrome モバイル検証（390×844 初回画面・メニュー縦スクロール・詳細ボトムシート・設定sticky下部・ルーム・成績・設定全7カテゴリ・150%表示・ルールモーダル・全30ゲーム盤面、360×740主要12ゲーム、844×390横画面将棋、1280×800 PC版回帰）すべて `overflow: 0`・`ERRORS: NONE` で合格。主要画面と配布完了後の花札・ソリティア・麻雀・すごろく等のスクリーンショットを目視確認済み。`antigravity/firebase-net-20261117` および `ccr-efc07031-6exjqs` へコミット・プッシュ済み（`web/pc/`・`Windows-Projects` は無変更）。
- 他の AI への申し送り: `web/pc-firebase/` 側のモバイルレイアウトは `css/app.css` 末尾の `@media` 群と `app.js` の `isMob()` / `S.mobDetail` で管理している。`html, body` に `overflow-y: auto` を付けると `.setupfoot` の `position: sticky` が効かなくなるため `overflow-x: clip; overflow-y: visible` を維持すること。

### 2026-11-17 18:18(PST)/ Antigravity / antigravity/firebase-net-20261117
- 目的: ユーザーの指示。ヨット (`yacht`) で同じ目が5つ出たとき、プレイヤーとCPUがフルハウスとして得点・選択できていた不具合を修正する。
- 変更:
  - `web/pc-firebase/core/asobi-pc-core.mjs`:
    - `Companion_29.prototype.s20` の `c === 8`（フルハウス）から `element_0 === 5`（同じ目5つ）の判定を削除し、「同じ目3つ＋別の同じ目2つ」のときのみ合計点を返すように修正（同じ目5つは `0` 点となり、CPU の評価関数 `v20` でも不成立扱い `-12.0` となる）。
    - `Catalog()` 内のヨットの役説明「3つ+2つ(5つ同じも可)」を「3つ+2つ(別の目)」に更新。
  - `web/pc-firebase/js/boards/fix.js`: `ysc(dice, 8)` から `v.length === 1 ||` を削除し、補助ラベル `YH[8]` を「3 個 + 別の 2 個で合計」に更新。
  - `web/pc-firebase/js/boards/games2.js`: `yachtScore(dice, 8)` から `v.length === 1 ||` を削除。
  - `web/pc-firebase/sw.js`: キャッシュ名を `asobipcfb-20261117-yacht-fullhouse-fix-8` に更新。
- 確認: `node --check`、`git diff --check`、および Node 検証（1〜6 全種のゾロ目実対局・通常フルハウス `3+2`・フォーダイス `4+1`・ヨット判定、`ysc`/`yachtScore`/`rulesJson`、CPU レベル 0/1/2 選択と 150 局シミュレーション）合格。`antigravity/firebase-net-20261117` および `ccr-efc07031-6exjqs` へコミット・プッシュ済み。

### 2026-11-17 06:30(PST)/ Antigravity / antigravity/firebase-net-20261117
- 目的: ユーザーの指示（`web/pc-firebase/` のオンライン対戦強化7点）。
  1. プレイヤーリストからメンバーをクリックして「ホストを変更」（ルームコード維持）と「キック」を行えるようにする。
  2. ホストが試合・部屋から抜けた際、即解散ではなく他のプレイヤーがホストを引き継げるようにする（1人だけの時や明示的解散時は従来通り解散）。
  3. ルームを建てた状態でも1人プレイ（シングルプレイと同じ設定・内容、同時進行ゲーム対応）で待ち時間に遊べるようにし、誰かが参加したら「〇〇が参加しました。現在のゲームを終了しますか？」（続ける / 終了する）の確認を出す。1人プレイ中の参加者は進行中の盤面を観戦可能。
  4. 1人→2人目やマルチプレイ中を問わず、誰かが参加したら一律でチャットに「〇〇が参加しました」と通知を出す。
  5. 部屋を解散したらチャット内容（RTDB・コア・ローカル）を消去する。
  6. マルチプレイで着席プレイヤーが「CPUに操作を任せる」（難易度: **中級 (`level = 1`)**）に切り替えられる機能を追加し、他のプレイヤーには「CPUが操作中…」と表示する。
  7. ロビー/ゲーム選択に「観戦モード」を追加し、複数人ルーム内で一時的に対局から外れて途中入室時と同じ観戦画面で見られるようにする。
- 変更:
  - `web/pc-firebase/core/asobi-pc-core.mjs`: `HELLO` の任意 slot 指定、`CHAT` の `kind === 2` システム通知対応、`cpuChoose` の任意 `levelOverride` 引数追加、`onlineLeave` のチャット完全クリア、`onlineState()` への `seed`/`seatSlots` 露出、`onlineStartReady` / `onlineSystemChat` / `onlineStartParticipants` / `onlineAssumeHost` / `onlineConvertSeatToCpu` をエクスポート追加。
  - `web/pc-firebase/js/net.js`: `hostUid` / `kicked/{uid}` 監視、動的 `syncDisconnectPolicy(playerCount)`、`setPlayerFlags`、`transferHost`、`assumeHost`、`kickPlayer`、`leaveRoom(mode)`、動的 `startActionWatch`/`stopActionWatch` を実装。
  - `web/pc-firebase/js/online.js`: 上記 UI（メンバー操作シート、対局中メンバーシート、1人プレイ参加確認シート、観戦モード・CPU委任トグル）とホスト移譲/自動引き継ぎ/キック/一律システムチャット/1人待ちプレイ制御を実装。
  - `web/pc-firebase/js/app.js`: 1人待ちプレイ設定・同時進行ゲーム (`isConcurrent`/`cpuSeats`/`cpuChooseSeat`) 対応、対局中 `.online-ops`（`CPUに操作を任せる`/`メンバー`）追加、ホストによる中級 (`level=1`) 自動代理着手（`cpuTurnKey` 多重起動ガード含む）、CPU操作中の自手・待った・降参無効化と「CPUが操作中…」表示、ホスト離脱時の「ホストを引き継いで出る」確認を追加。
  - `web/pc-firebase/css/app.css`, `web/pc-firebase/sw.js`: バッジ・システムメッセージ・対局中追加ボタン用スタイルを追加し、キャッシュ名を `asobipcfb-20261117-online-room-features-7` に更新。
  - `tools/tests/firebase-memory-net.js`, `docs/FIREBASE_NET_MANUAL_FOR_AI.md`: テスト用メモリモックを新APIに対応させ、通信仕様書に第11章を追記。
- 確認: `node --check`、`check_transient_audio.cjs`、`check_cursor_send.cjs`、Playwright 3クライアント E2E 9シナリオ検証、および既存回帰検証（左ナビ固定位置・フィルタアニメーション・途中入室観戦・カーソル色/補間・二重効果音抑止・対局中設定・非表示タブ音声破棄）すべてエラー0で合格。`web/pc/` と `Windows-Projects` は無変更。未コミット・未プッシュ。

### 2026-11-18 / Codex / Firebase版に人狼を実装
- 採用されたPCサンプルに合わせ、左右のパネルを同じ幅にし、左に進行情報と下端の投票操作、中央に村の話し合い、右に対局共通パネルを配置。参加者名は対象を選ぶ場面で表示する。
- ゲーム一覧からひとりで遊ぶ場合と、ルームのホストが対戦を開始する場合に対応。3〜6席で空席はCPUが担当する。人数、話し合いの時間、特殊役職、死亡者のチャット参加を開始前に選べる。
- ホストが昼夜・投票・役職の行動を判定し、Firebaseの既存のルームで同期する。個人の役職と能力の結果は暗号化し、村の話し合いと共通のルームチャットの両方に死亡後の制限を適用。襲撃演出は保存済みの動画から盤面部分を使用し、既存のカットインを再生する。
- PCブラウザでソロと3クライアントのルーム同期、役職の暗号化、投票、占い、死亡後の発言制限、襲撃動画からカットインへの切り替えを確認。既存のFirebase UIと成績の回帰試験も合格。通信試験にはローカルのFirebase API代替を使用した。

### 2026-11-18 / Codex / 人狼のPCサンプル改訂6
- 右にFirebase版の共通パネルのスタイル、席表示、ルール・役職一覧とルームチャットを戻し、中央に村の話し合いを配置。右と同じ340pxの左バーに日数・人数・時間・自分の役職を表示し、投票と夜の確定操作を下端に固定。
- PCブラウザで左右幅、投票、占い、二つのチャットとスタンプを確認。ギャラリーと改訂6のZIPに保存。

### 2026-11-18 / Codex / PC人狼の話し合いサンプル改訂5
- 話し合い中は生存人数を上部にまとめ、チャットを画面幅いっぱいに配置。投票・夜の対象指定時に選べる相手だけを表示する。PC幅で発言、投票、占い、翌日の候補非表示を確認。

### 2026-11-18 / Codex / 人狼とスライドパズルの操作サンプル改訂4
- 人狼の話し合いではPCの右カラムを広げ、スマホで発言と入力欄を最初に表示。役職・時間・死亡後チャットの設定から、投票・追放・夜の能力を操作できるオフラインサンプルを追加。保存済みの人狼動画2本を引き継いだ。
- スライドパズルは完成図から一枚絵または数字を選び、3×3〜6×6の盤面でピースを動かせる。サンプルの対戦相手は同じ初期配置から始める模擬プレイヤー。
- 閲覧用の入口は `samples/boards-20261118/index.html`、保存用は `samples/board-samples-20261118-r4.zip`。

### 2026-11-18 / Codex / MineLink サンプル改訂3
- 再添付ZIPの Level・Config・VersusPrefs・ScreensHome・ScreensPlay・Palette に沿って盤面と操作できる設定サンプルを改訂。対戦は自分の盤面、相手の進捗、妨害6種。協力は共有盤面と仲間のカーソル。ポイントの難易度別保存、範囲、初期値への復帰、スマホ幅を確認。
- 改訂2のZIPを元に差し替え、人狼を含む他ゲームのファイルが同一であることを照合。入口は samples/boards-20261118/index.html、配布物は samples/board-samples-20261118-r3.zip。

- 2026-11-18 / Codex / 人狼の再制作動画2本の保管。専用ZIPを `samples/werewolf-animations-20261118.zip` に保存し、元MP4・改訂2の全体ZIP・ダウンロード用コピーの各動画がバイト単位で一致することを確認。

### 2026-11-18 / Codex / サンプル改訂2
- 添付映像のフレームを落ち物2作のサンプルに直接使用。左にパクリス、右にぶにょぶにょを配置し、同色4個消去からの2連鎖とお邪魔、試作の目を反映。参考フレームは一覧から閲覧可能。
- スライドと人狼の設定をオフラインでも操作できるように追加。4サイズ・絵柄、役職・時間・死亡後チャットの切替をブラウザで確認。MineLink の以前の添付パスが現在の環境にないため未照合の設定画像を改訂版ZIPから除外。
- 保存用ZIPは `samples/board-samples-20261118-r2.zip`。前版ZIPは保持。

### 2026-11-18 / Codex / 新規ゲーム8盤面のサンプル再制作
- 会話の仕様と参考映像に沿って盤面・設定・意匠14枚と演出動画10本を作成した。入口は `samples/boards-20261118/index.html`。閲覧に必要な実ファイルと照合値を `samples/board-samples-20261118.zip` に収録。各動画の H.264/AAC デコードと ZIP の検査を実施。札の絵は仮絵で、MineLink 元アプリの設定との一致は未確認。

### 2026-11-18 / Codex / 参考映像の保管状況を確認
- 目的: ユーザーが後から参照できるように求めたサンプルの実ファイルを確認し、実在する資料だけを参照可能にする。
- 結果: 過去に記録された盤面サンプル v4/v5 と ZIP は、このチェックアウト・取得したリモート履歴・現在のバックアップに存在しない。下記の過去記録は当時の報告であり、現時点の保存状態を示さない。
- 変更: ユーザー添付のぶにょぶにょ・パクリス参考映像2本を `samples/references/` に保管し、スマートフォンでも開ける `index.html` と `samples/README.md` を追加。32 MiBの取得上限を超える `Video Project 3.mp4` は未保管と明記。
- 制限: 今回保管したものは参考映像であり、失われた盤面サンプルを復元したものではない。未コミット・未プッシュ。

### 2026-11-18 / Codex / dev/new-games-20261118 (作業中)
- 目的: Firebase PC Web 版に新規ゲームを追加する。公開済みの `web/pc/` と他プラットフォームは変更しない。
- 変更: スライドパズルの3×3〜6×6、完成図を使う風景・数字の選択、共通シャッフルのオンライン競争を追加。ぶにょぶにょの同色4個消去、パクリスのライン消去と自動落下、マインスイーパーのソロ盤面・Firebase 協力盤面・ホスト権限での失敗前への待ったを追加し、メニュー・成績・画面内設定・キャッシュ・VOICEVOX クレジットにも反映。
- 制限: ぶにょぶにょとパクリスの対戦・お邪魔、マインスイーパーの対戦と MineLink 固有設定、坊主めくり・百人一首の指定された実カード、人狼は未実装。これらを完成扱いにしない。MineLink のソース ZIP と実カード画像は現在の作業環境にない。
- 確認: Firebase 版の既存3画面回帰テストと4ゲームのスマホ幅ブラウザ表示、ぶにょぶにょの4個消去条件、スライドの2画面共通盤面、マインスイーパーの2画面協力操作・巻き戻しを確認。本番 Firebase 通信・iPhone 実機は未検証。未コミット・未プッシュ・未公開。

### 2026-11-17 01:07(PST)/ Antigravity / antigravity/firebase-net-20261117
- 目的: ユーザーの指示。左側ナビゲーション(`.rail`)のルーム情報(`.room-summary`)が「ゲーム」タブ(`menu`)でしか表示されず、タブを切り替えるたびに出たり消えたりして不自然だったため、すべての画面(`ゲーム`・`みんなで遊ぶ`・`成績`・`設定`)で同じ位置に表示するようにする。
- 変更:
  1. `web/pc-firebase/js/app.js` の `rail(cur)` で `${roomSummary()}` を `cur === 'menu'` の条件分岐の外（`.tabs` の直下）に出し、全タブ共通で同じ座標に表示。
  2. `web/pc-firebase/js/online.js` の `onlineChanged()` で `records`・`settings` 画面表示中もルーム状態・参加者の変化に応じて再描画されるよう更新し、`onlineClick` のコピーボタン反応をクリック対象ボタン優先に調整。
  3. `web/pc-firebase/sw.js` のキャッシュ名を更新し、`tools/tests/check_firebase_ui.py` に全タブでの `.room-summary` 表示と座標一致の検証を追加。
- ファイル: `web/pc-firebase/js/app.js`, `web/pc-firebase/js/online.js`, `web/pc-firebase/sw.js`, `tools/tests/check_firebase_ui.py`, `docs/FIREBASE_NET_MANUAL_FOR_AI.md`, `README4AI_Claude_Codex_Antigravity.md`

### 2026-11-17 / Codex / ブラウザのタブアイコンを角丸へ統一
- 目的: ブラウザに表示されるアプリアイコンも真四角を避ける。
- 変更: `web/pc-firebase/index.html` のfavicon参照を、既存の透過角丸素材 `icons/icon-round-192.png` へ変更。ホーム画面用・PWA用アイコンはすでに同じ角丸素材を使っているため、そのまま共用する。
- 確認: faviconの参照先が存在し、四隅が透過されたPNGであることを確認。Service Workerのキャッシュ名も更新。

### 2026-11-17 / Codex / ルーム作成後の移動と選択枠の調整
- 目的: 作成後にゲームタブへ自動移動させない、みんなで遊ぶ右側の「ゲームを選ぶ」ボタンを削除、自分の希望色枠と既存ハイライトの重なりを解消、相手の希望枠と成績アイコンの角を整える。
- 変更: ホストのルーム作成成功時のmenu遷移を削除。参加者一覧と遊び方は表示を維持。ゲーム一覧へは既存の左ナビゲーションで移動する。
- 変更: 自分自身の希望枠だけ非表示。他端末には従来どおり自分の希望を共有し、アイコン・名前表示も保持。相手の枠は既存タイル選択と同じ3px/1pxのoutline、角丸に合わせ、はみ出しによる角の切れを解消。
- 変更: 成績の既存ゲームアイコンを82px角・角丸10pxで描画。元のゲームアートは変更しない。
- 検証: 2画面試験に作成後room維持・不要ボタン非表示・自分の色枠除外・相手枠の角丸/線位置を追加。成績試験に角丸確認を追加。対象はFirebase PC Web版のみ。

### 2026-11-17 / Codex / Firebase版の公開
- ユーザーから「コミットプッシュして公開」の指示を受け、今回のFirebase版UI・カーソル・効果音・成績の変更を公開ブランチ `ccr-efc07031-6exjqs` へ反映する。
- 最新リモート `da94b83` を親とする独立したコミットを作成し、今回の対象ファイルのみを採用。以前のスマートフォン版などの未完了変更は含めない。
- 公開パスは引き続き `web/pc-firebase/`。従来 `web/pc/`、Windows/Android版、公開ワークフローは変更しない。
- 検証: ローカル2画面の実core/UI回帰試験、音源と予約音の破棄、100msカーソル送信、全30ゲームの成績一覧、JS構文確認、差分の空白検査は合格。本番Firebaseでの実機クロスプレイは未検証。
- ロールバックはこの公開コミットのrevertで可能。作業全体のバックアップは `/workspace/.backups/` に維持。

### 2026-11-17 / Codex / dev/pc-web-20261117
- 目的: Firebase版の相手カーソルの滑らかさ・初期色・盤面と右側UIの境界での色差、通信対戦の二重効果音、タブ復帰時の保留音を修正。対局中の設定と全ゲームの成績一覧を追加。
- 取り込み: `git fetch origin` 後、`origin/ccr-efc07031-6exjqs` の `web/pc-firebase/` と本記録・通信マニュアルを取得。既存の未コミット作業は維持。`Windows-Projects` と従来 `web/pc/` は編集していない。
- カーソル: 100ms差分送信を維持し、受信側を120msの時間基準補間へ変更。全UIDについて1つずつbody直下の固定表示で描画し、盤面や右側UIの重なり・再描画に左右されないよう修正。slotの色を毎回適用。最新の指示に従い、メニュー・ロビー・設定・ゲーム選択では非表示、対局だけ表示する。
- 効果音: ローカルの操作要求時に通信対戦の音を予約せず、確定した手の同期で1回再生。非同期refreshが前の状態を再度処理しないよう更新を先に確保し、古いrefreshも棄却する。非表示時は一時音源を停止・破棄し、予約音は世代・期限で取消。停止中AudioContextへの音の追加と復帰直後の遅延音を抑制。「バックグラウンドでも音を鳴らす」の指定は維持。
- ロビーとゲーム選択: ルーム作成・参加後はシングルと同じゲーム一覧へ移動。左にルームコード・参加者・解散/退出、右に説明とチャットを配置。ホストのみ、参加者を含む2人以上で「対戦プレイ」から設定へ進む。ゲストは希望ゲームの枠のみ選べ、`players/{uid}/choice` と任意の組込みアイコン番号 `avatar` で共有する。各枠の色線と右上のアイコン/名前を全員に表示。希望は助言であり実際のゲーム決定権はホストに維持。
- UI: 盤面左下に設定アイコン。既存の設定部品を浮かぶ画面で開き、対局とルームを維持する。成績は全30ゲームの一覧を初期表示し、未プレイをまとめ、各行左にゲームアイコンを追加。既存の勝敗・勝率・ひとりプレイ回数を維持。
- 併せて修正: 入室監視の初期通知がOnlineRoomゲスト生成より早く届いた場合にWELCOMEを適用済みと誤認しないよう、ゲスト作成時に差分管理をリセット。
- ファイル: `web/pc-firebase/js/net.js`, `js/online.js`, `js/app.js`, `js/sfx.js`, `css/app.css`, `sw.js`。新キャッシュ `asobipcfb-20261117-cursor-audio-room-2`。ルームコード表記・遊び方常時表示・Firebase JSON構造は維持。
- 検証: `tools/tests/check_firebase_ui.py` (実Kotlin coreのホスト/ゲスト2画面、通信APIのみローカル代替)、`check_transient_audio.cjs`、`check_cursor_send.cjs`、`check_records_ui.py` は合格。ルームの作成/参加、希望の色枠、ホスト限定開始、双方の各1手の音、設定を閉じても同じ対局を保持、対局のみカーソル表示、全30ゲームの成績一覧を確認。Firebase本番との実通信、iPhone実機は未検証。
- サンプル: 当時は `samples/index.html` からv4/v5とZIPを参照できると報告したが、2026-11-18の確認では実ファイルは見つからなかった。
- 状態: 当時は未コミット・未プッシュ・未公開。現在の `/workspace/.backups/` には後日のアプリ作業用バックアップのみあり、v4/v5サンプルは含まれない。

### 2026-11-17 00:04(PST)/ Antigravity / antigravity/firebase-net-20261117 & ccr-efc07031-6exjqs
- 目的: ユーザーの指示。(1) ボタンや入力欄の「4桁のルームコード」から不要な「4桁の」を外してシンプルに「ルームコード」とし（「遊び方」の説明文の中のみ「4桁のルームコード」と記載）、(2) 部屋を建てた後・入った後も「遊び方」のルームコード説明パネルが消えないように常時表示する。
- 変更: `web/pc-firebase/js/online.js` の `room()` 内の表記修正と `howtoPanel` の常時表示化、`web/pc-firebase/sw.js` のキャッシュ名更新。
- ファイル: `web/pc-firebase/js/online.js`, `web/pc-firebase/sw.js`, `README4AI_Claude_Codex_Antigravity.md`

### 2026-11-16 23:57(PST)/ Antigravity / antigravity/firebase-net-20261117 & ccr-efc07031-6exjqs
- 目的: ユーザーの指示。画面や説明文の「合言葉（部屋番号）」「部屋番号」という表記をすべて「ルームコード」に統一する。
- 変更: `web/pc-firebase/js/online.js`・`web/pc-firebase/js/net.js`・`web/pc-firebase/css/app.css`・`docs/FIREBASE_NET_MANUAL_FOR_AI.md` の表記を「ルームコード」に置き換え。
- ファイル: `web/pc-firebase/js/online.js`, `web/pc-firebase/js/net.js`, `web/pc-firebase/css/app.css`, `docs/FIREBASE_NET_MANUAL_FOR_AI.md`, `README4AI_Claude_Codex_Antigravity.md`

### 2026-11-16 23:54(PST)/ Antigravity / antigravity/firebase-net-20261117 & ccr-efc07031-6exjqs
- 目的: ユーザーの指示。GPT の Codex（および Claude Code）に通信部分の実装を引き継ぐための詳細マニュアルを作成する。
- 変更: [`docs/FIREBASE_NET_MANUAL_FOR_AI.md`](docs/FIREBASE_NET_MANUAL_FOR_AI.md) を新規作成し、`AGENTS.md`・`CLAUDE.md`・`README4AI_Claude_Codex_Antigravity.md` からリンクを追加。
- ファイル: `docs/FIREBASE_NET_MANUAL_FOR_AI.md`, `AGENTS.md`, `CLAUDE.md`, `README4AI_Claude_Codex_Antigravity.md`
- 他の AI への申し送り: 通信部分の仕組み・データベース構造・Kotlin `OnlineRoom` との連携・ポインター同期・自動クリーンアップ・変更時の注意点はすべて `docs/FIREBASE_NET_MANUAL_FOR_AI.md` にまとめてあります。

### 2026-11-16 23:48(PST)/ Antigravity / antigravity/firebase-net-20261117 & ccr-efc07031-6exjqs
- 目的: ユーザーの指示に従い、(1) 今後の開発を `Web_app` 軸に統一(`Windows-Projects` は今後いじらない)、(2) 従来の PC Web アプリ(`web/pc/`)を無変更で残したまま、Firebase 通信版を別パス `web/pc-firebase/` (`https://mitsuhira1.github.io/Web_app/pc-firebase/`) として配置してコミット・プッシュする。
- 変更:
  1. `Web_app/web/pc/` を元の状態(従来の WebRTC 版)に戻し、Firebase 通信版一式を `Web_app/web/pc-firebase/` に配置(Service Worker キャッシュ名も `asobipcfb-*` に分離して `web/pc/` と干渉しないように設定)。
  2. GitHub Pages のデプロイ対象ブランチ(`ccr-efc07031-6exjqs`)にも取り込んでプッシュし、`https://mitsuhira1.github.io/Web_app/pc-firebase/` で公開されるようにした。
- ファイル: `Web_app/web/pc-firebase/**`, `README4AI_Claude_Codex_Antigravity.md`, `AGENTS.md`, `CLAUDE.md`
- 確認: `web/pc/` が変更前のコミット `8066825` と完全一致していること(`git diff` 空)、および `web/pc-firebase/` で本番 Firebase(`asobi-box`)の 2 台接続・4 桁部屋作成・参加・対局同期が動くことを確認。
- 他の AI への申し送り: これからの PC ブラウザ版の開発は `Web_app` リポジトリの `web/pc-firebase/` を軸に進めること。`Windows-Projects` はユーザーが拡大を指示するまで変更しない。

### 2026-11-17 01:58(PST)/ Antigravity / antigravity/firebase-net-20261117 & ccr-efc07031-6exjqs
- 目的: ユーザーの指示(3点)。
  1. 左ナビ(`.rail`)の「人数」フィルタは「ゲーム」タブ(`menu`)のみ表示とし、切り替える際に1フレームで切り替えずアニメーションを付けること。また「人数」を上側・ルーム情報(`.room-summary`)をその下に配置し、ルーム情報が出た瞬間に「人数」が下に移動しないようにすること。他タブに切り替えた時もルーム情報の位置(Y座標)を変えないこと。
  2. ルームが試合中(`phase === 'PLAYING'`)でもルームに入ること自体を可能にし、対局画面を閲覧(観戦)できるようにすること。
  3. 改善完了後にコミット・プッシュして公開すること。
- 変更:
  - `web/pc-firebase/js/app.js`: `rail(cur)` で `.rail-filter` を `.tabs` の直下・`roomSummary()` の上に配置し、`menu` 以外のタブでは `.is-hidden` (`visibility: hidden; pointer-events: none;`) を付与して「人数」と `.room-summary` の座標を固定。フィルタ切り替え時に `.main.filter-enter` と `.filter-pop` を付与してアニメーション表示。観戦時(`online && view && view.mine < 0`)の `subText`（「みんなで遊ぶ・観戦中」）・`seatName`・`face`・`showResult`・`askQuit`・`goBack` を観戦者向けに調整。
  - `web/pc-firebase/css/app.css`: `.rail-filter.is-hidden` およびフィルタ切り替えアニメーション (`filterShelfIn`, `filterTileIn`, `filterBtnPop`) を追加。
  - `web/pc-firebase/core/asobi-pc-core.mjs`: `beginOnline` で自分のスロットが `seatSlots` に含まれない場合（途中入室者・3人目以降の観戦者）も `Session` を生成して `matchHandle` を設定するように変更。`setup$lambda_9` で観戦者の `undoOk` を常に `false` に維持。
  - `web/pc-firebase/js/online.js`: `applyRemoteStateOnGuest` で `s.members` と `fbState.players` をマージして途中入室直後から `WELCOME`/`ROSTER`/`BEGIN`/`SYNC` が通るように対応。観戦者が対局画面から部屋へ戻る際に降参扱いにしないよう `leaveOnlinePlay` を調整し、部屋・メニュー詳細から「対局を観戦する」(`data-oreturn`) で戻れるように対応。
  - `web/pc-firebase/sw.js`: キャッシュ名を `asobipcfb-20261117-spectate-filter-6` に更新。
  - `tools/tests/firebase-memory-net.js`, `tools/tests/check_firebase_ui.py`, `docs/FIREBASE_NET_MANUAL_FOR_AI.md`: 3クライアント（ホスト・ゲスト・途中入室観戦者）および左ナビ固定位置・フィルタアニメーションの自動検証とドキュメントを追加。
- ファイル: `web/pc-firebase/js/app.js`, `web/pc-firebase/js/online.js`, `web/pc-firebase/css/app.css`, `web/pc-firebase/core/asobi-pc-core.mjs`, `web/pc-firebase/sw.js`, `tools/tests/firebase-memory-net.js`, `tools/tests/check_firebase_ui.py`, `docs/FIREBASE_NET_MANUAL_FOR_AI.md`, `README4AI_Claude_Codex_Antigravity.md`
- 確認: `node --check`、単体テスト (`check_transient_audio.cjs`, `check_cursor_send.cjs`)、および Playwright E2E (`check_firebase_ui.py`) 合格。
- 他の AI への申し送り: 左ナビの `.rail-filter` と `.room-summary` の順序・`.is-hidden` による高さ保持を崩さないこと。

### 2026-11-16 23:38(PST)/ Antigravity / antigravity/firebase-net-20261117
- 目的: ユーザーから提供された Firebase プロジェクト `asobi-box` の `firebaseConfig` を設定し、本番の Firebase Realtime Database (`https://asobi-box-default-rtdb.firebaseio.com`) を使ったオンライン通信を検証する。
- 変更: `js/net.js` の `firebaseConfig` に `asobi-box` の接続情報を設定。
- 確認: 本番の Firebase (`asobi-box`) に 2 つの独立したヘッドレス Chromium インスタンス(ホスト＋ゲスト)から接続する E2E 試験を実施し、匿名認証・4 桁部屋作成・ゲスト入室・リバーシ対局の手の同期・解散時の部屋削除がすべて成功することを確認。

### 2026-11-16 22:24(PST)/ Antigravity / antigravity/firebase-net-20261117
- 目的: ユーザーの指示。不安定・低速だった WebRTC + 公開 STUN + ntfy + 長い招待コードの通信処理と UI をすべて削除し、Firebase Realtime Database を使った 4 桁合言葉ロビー・状態同期・ポインター同期・自動ゴミ削除に書き換える。
- 変更: `js/net.js`・`js/online.js`・`css/app.css` を Firebase Realtime Database 仕様に書き換え。
- 確認: 30 ゲーム 90 本の規則再生テスト不一致 0 件、および E2E 試験合格。

### 2026-11-16 21:25(PST)/ Antigravity / antigravity/firebase-net-20261117
- 目的: ユーザーの指示。Codex の `dev/pc-web-20261117` と競合しないよう、Antigravity は別の名前のブランチ `antigravity/firebase-net-20261117` で作業する。

### 2026-11-16 21:15(PST)/ Antigravity / dev/pc-web-20261117
- 目的: ユーザーの指示。3 つの AI が互いの変更を読めるよう、共通の記録ファイル `README4AI_Claude_Codex_Antigravity.md`・`AGENTS.md`・`CLAUDE.md` を作成。

### 2026-11-17 03:45(PST)/ Antigravity / antigravity/firebase-net-20261117
- 目的: ユーザーの指示。盤面デザイン・UI には一切手を付けず、新規12ゲーム（戦争、たこやき、ぶたのしっぽ、ババ抜き、ハーツ、ジンラミー、ハゲタカのえじき、ごいた、クアルト、ガイスター、ラミィキューブ、ペグ・ソリティア）のゲーム処理・CPU AI・ローカルルール・`viewJson`・`Catalog` 登録・Codex 引き継ぎ仕様書を実装する。
- 変更:
  - `web/pc-firebase/core/games/_utils.mjs` および `web/pc-firebase/core/games/{war,takoyaki,butanoshippo,oldmaid,hearts,ginrummy,vulture,goita,quarto,geister,rummikub,pegsolitaire}.mjs` を新規作成（全12ゲームのルール・ローカルルール・CPU AI・`viewJson` マスキングを実装）。
  - `web/pc-firebase/core/extra-games.mjs` を新規作成し、`web/pc-firebase/core/asobi-pc-core.mjs` の `Catalog()` と `extraView()` に最小フックを追加（全42ゲーム構成）。
  - `tools/tests/test_extra_12_games.mjs` を新規作成（全12ゲーム・ローカルルール26パターンの CPU 完走、非公開情報マスキング、`undoMove`、`restoreMatch` 検証）。
  - `docs/NEW_12_GAMES_SPEC_FOR_CODEX.md` を新規作成（Codex 向けの全12ゲーム仕様・`move` エンコード・`viewJson` スキーマ・UI 実装ガイド）。
- ファイル: `web/pc-firebase/core/games/*.mjs`, `web/pc-firebase/core/extra-games.mjs`, `web/pc-firebase/core/asobi-pc-core.mjs`, `tools/tests/test_extra_12_games.mjs`, `docs/NEW_12_GAMES_SPEC_FOR_CODEX.md`, `README4AI_Claude_Codex_Antigravity.md`
- 確認: `node tools/tests/test_extra_12_games.mjs` にて全件合格 (`ALL TESTS PASSED!`)。UI/CSS/盤面ファイル (`css/`, `js/boards/`, `js/art.js`, `js/app.js`) は無変更。
- 他の AI への申し送り: 盤面UI・描画の実装は [`docs/NEW_12_GAMES_SPEC_FOR_CODEX.md`](docs/NEW_12_GAMES_SPEC_FOR_CODEX.md) を参照してください。
