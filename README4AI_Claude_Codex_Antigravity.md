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

## 5. 変更の記録(新しいものを上に)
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
