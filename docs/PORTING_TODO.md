# 他バージョンへの引継ぎメモ(pc-firebase → exe・Android・スマホ版)

主開発の `web/pc-firebase/` で入れた変更のうち、**ほかの版にまだ入れていない物**の一覧。
ほかの版に広げる時は、ここを見て入れる。入れたら項目に「済(版・日付)」と書く。
新しい項目は**先頭**に足す。規則(同じ手から同じ局面になること)を変える物は「規則」と明記する。

---

## 2027-01-02 動きの作り直し グループ1(将棋・5五将棋・チェス・チェッカー・リバーシ・碁・五目ならべ・モリス)(Claude、pc-firebase。規則は不変。公開)
- 新規 `js/boards/t3-hand.mjs`・`js/boards/hand2d.js`(`index.html`・`sw.js` にも)、`js/boards/t3-shogi.mjs`・`t3-chess.mjs`・`t3-stones.mjs`・`basic.js`・`fix2.js`、共通は `js/app.js`(`end`)・`table3d.mjs`(ドラッグの `D.to`・`D.back`)・`t3-fine.mjs`・`css/app.css`・`css/board3d.css`。中身は README4AI 5 章 2027-01-02。
## 2027-01-02 ルール説明ライブ描画デモ化 第4弾(ボード・ダイス・すごろく9種・累計34種)(Antigravity、pc-firebase。規則は不変。公開)
- `js/rule-demo-data.js`・`js/rule-demo-runner.js`・`js/rules-steps.js`・`js/app.js`・`sw.js`: 第4弾9種(チャイニーズチェッカー・クアルト・コリドール・ヒット＆ブロー・バトルシップ・バックギャモン・ヨット・ライアーズダイス・人生すごろく、計47ステップ)をライブ描画デモへ移行(累計34種)。`rule-demo-runner.js` に `op.event`/座標付きクリック・`op.durMs`・`.lf-hand` 実寸計測＆動的側板字幕再配置も追加。

## 2027-01-02 全61項目の動画外ルール・3段階コツ刷新＋第1弾6種・第2弾8種・第3弾9種(計25種)のライブ描画デモ化(Antigravity、pc-firebase。規則は不変。公開)
- `js/rules-steps.js`・`css/app.css`・`js/rule-demo-data.js`・`js/rule-demo-runner.js`・`js/rule-demo-host.js`・`js/app.js`・`sw.js`: 全61項目の補足・ローカルルール・3段階コツ(基礎編/中級編/上級編、`.rs-tier`バッジ付き)を刷新。第1弾6種(ドット＆ボックス・コネクトフォー・ウサギと猟犬・ガイスター・ルドー・ペグ・ソリティア)、第2弾8種(チンチロリン・ブロックス・ごいた・ラミィキューブ・スカル・コヨーテ・ルーレット・麻雀)、第3弾9種(五目ならべ・碁・ヘックス・マンカラ・ナインメンズモリス・チェッカー・チェス・将棋・5五将棋)をライブ描画デモへ移行(計25種)。`runConcurrent()` のデモ時停止・`setupCapBox()` 修正・`showResult` 待機改善も含む。

## 2027-01-02 ルール説明プレイヤーの「ライブ描画」表示削除とシークバー操作対応(Antigravity、pc-firebase。規則は不変。公開)
- `js/rule-demo-host.js`・`js/rule-demo-runner.js`・`css/app.css`・`sw.js`: プレイヤーから「ライブ描画」バッジを削除し、再生バーをクリック／ドラッグ／キーボード(`←`/`→`/`Home`/`End`)で任意位置へシークできるようにした(一時停止状態を維持)。

## 2027-01-02 背景の木の板をやめた・マンカラの数(Claude、pc-firebase。規則は不変。公開)
- `assets/ground/`、`js/boards/t3-parts.mjs`(`ground`)・各 `t3-*.mjs`・`desk.js`・`twelve.js`、`css/desk.css`・`board3d.css`・`app.css`、`sw.js`。

## 2027-01-02 ごいた・ラミィキューブ・スカル・コヨーテ・ルーレットの見た目(Claude、pc-firebase。規則は不変。公開)
- `assets/tiles/`・`assets/coyote/`、`js/boards/twelve.js`・`nine.js`・`roulette.js`・`desk.js`、CSS 4 つ。

## 2027-01-01 人生すごろく: 選択肢を配る動きの間のスクロール棒(Claude、pc-firebase。規則は不変。公開)
- `js/boards/life.mjs` の `animPanel`・`settle`。人生すごろくを移す時は必ず含める。

## 2026-12-31 アイコンの木目を板目に描き直し(Claude、pc-firebase。規則は不変)
- `assets/game-icons/*.webp` のうち木が写る 27 個。

## 2026-12-31 ガイスター(`t3-geister.mjs`)・ドット＆ボックス(`t3-dots.mjs` 案B)の立体盤面を本実装(Antigravity、pc-firebase。規則は不変)
- 新規 `js/boards/t3-geister.mjs`・`js/boards/t3-dots.mjs`、更新 `js/boards/t3-ui.js`・`sw.js`: ガイスター(オーク机＋紫檀額縁 6×6 木製市松盤・脱出矢印・藍灰フェルト捕獲トレイ・立体オバケ駒、ドラッグ対応)と、ドット＆ボックス(オーク机＋リング綴じ 5mm 方眼ノート・筆記具なし・3×3/4×4/5×5対応・インク線＆斜線塗りアニメ・ホバー下書き線)を実装(`?no3d` 時は従来の 2D 盤へフォールバック)。

## 2026-12-31 ウサギと猟犬の立体盤・駒・メニューアイコン全面刷新(案A: 紋章入り木製円盤駒)(Antigravity、pc-firebase。規則は不変)
- `js/boards/t3-hare.mjs`・`assets/game-icons/hare.webp`・`js/art.js`・`tools/game_art/cams.js`: 球体つなぎ人形・足あと焼印・首振り耳揺れを廃止し、オーク机＋紫檀額縁＋横木目の楓盤＋黒檀/楓象嵌線＋真ちゅう輪＋紋章入り木製円盤駒(93,385 → 9,632 三角、約90%削減)へ刷新。プレイヤー欄アイコン(`FACE`)およびメニューアイコン(`hare.webp` は `tools/game_art/shoot_boards.cjs` で新盤面を3D再撮影、`AR.hare` も統一)も刷新(`?no3d` 2D 盤はまだ未変更)。他版へ移植する際はこの新盤面・アイコンを使う。

## 2026-12-31 アイコン・スタンプの作り直し(Claude、pc-firebase。規則は不変)
- `assets/game-icons/*.webp`・`assets/stamps/*.webp`・`js/art.js`(`STAMPS`・`stamp`)。

## 2026-12-31 立体盤の画質復元・自動降格バグ修正・人生すごろく高精細化・`@2x`オフラインフォールバック(Antigravity、pc-firebase。規則は不変)
- `js/boards/table3d.mjs`(`pace()` の連続アニメ中限定計測・1段降格・`asobi-t3lv3` 化と旧キー削除・`lv=4` 静止時 SSAO 維持・`snapBase` `fast:false`・`skin()` 有限差分法線復元)・`t3-post.mjs`(20タップ SSAO＋5×5 2Dバイラテラル復元)・`t3-draw.mjs`(`MAX_SAMPLES` クランプ・`cullRect` の `aoR` 余白)・`t3-life.mjs`(盤面/ルーレット/当たり扇の `T.fineness()` 連動・異方性16倍)・立体盤/部品 17 ファイルのジオメトリ品質復元(`glows()` 差分・紙吹雪キャッシュ・`t3-hit` クリック修正は維持)・`js/boards/nine.js`(スカル布・バトルシップ海の `@2x`→1倍フォールバック)。他版へ立体盤や `@2x` 絵を移植する際は `bed0eea` と合わせて必ず含める。

## 2026-12-31 盤面の画質(Claude、pc-firebase。規則は不変)
- `js/boards/table3d.mjs`・`board-art.js`・`nine.js`・`chinchiro-table.js`・`mancala.mjs`・`css/twelve.css`・`css/desk.css` と、`assets/*/*@2x.webp`。中身は README4AI 5 章 2026-12-31。

## 2026-12-30 ルール説明のライブ描画化 試作(リバーシ・ハーツ)(Antigravity、pc-firebase。規則は不変)
- 新規 `js/rule-demo-host.js`・`js/rule-demo-runner.js`・`js/rule-demo-data.js` と `?demo=1` モード(`boot.js`・`state.js`・`modal-pause.js`・`pwa.js`・`mob-play.js`・`boards/table3d.mjs`・`app.js`・`css/app.css`)。同じ Web UI を使うスマホブラウザ・WebView(Android/exe)でもそのまま動く設計(試作承認後に他ゲームへ展開し MP4 を段階廃止予定)。

## 2026-12-30 再チェック後半対応: バックギャモン・チャイニーズチェッカー初級CPU改善(Antigravity、pc-firebase。規則は不変)
- **`web/pc-firebase/core/asobi-pc-core.mjs` を直接修正(Kotlinから再ビルドすると消える所なので要注意)**:
  - バックギャモン(`Backgammon$brain$lambda` `case 0`): `softPick(rng, seqs, 6.0, Backgammon$brain$lambda$lambda(seat))`(`simple=true` でブロット未評価→500手超バー往復ループ)を `softPick(rng, seqs, 4.5, Backgammon$brain$lambda$lambda_0(seat))` へ変更。
  - チャイニーズチェッカー(`ChineseCheckers$Companion$brain$lambda` `case 0`): `softPick` 温度 `1.6 → 0.95` に調整し後退・迷走を抑制。Kotlin元の `Backgammon.kt`・`ChineseCheckers.kt` がある環境で再ビルドする際は同じ変更を入れること。

## 2026-12-30 再チェック所見3件の修正(`isReady`・ヒット＆ブロー開始クリック不能・コリドール遅延)(Antigravity、pc-firebase。規則は不変)
- 3D `isReady` ページエラー: `js/vendor/three.module.js`(`compileAsync` 内 `checkMaterialsReady` に `! program ||` ガード追加)・`js/boards/table3d.mjs`(`disposeTable` で `prime` 完了前の材質破棄を `priming.finally` へ遅延、`t.disposed` ガード追加)。
- ヒット＆ブロー開始直後クリック不能: `js/app.js`(「対局開始」カットインへ `soft: true, _tok` 追加、`enterPlay`/`leavePlay`/`end()` で `.cutting` と `#cutlayer` を即時掃除、`keepCut` から `.out` を除外)・`js/boards/t3-hit.mjs`(`render()` の `if (fresh)` 早期 `continue` 内で3D数字札の `p.cell` が `null` のまま抜けていた不具合を修正)。
- コリドール遅延(CPU・計算速度のみ、合法手集合は100%同一): `core/games/quoridor.mjs`(`lv === 0` 初級CPUの壁/移動バランス改善と、`legalMovesFor` の基準最短経路による壁BFS枝刈り `wallBlocksPath`)。他版へ立体盤・コリドールを移植する時は含める。

## 2026-12-30 拡大縮小の滑らか化と人生すごろく進行不能バグ修正(Antigravity、pc-firebase。通常ルールの挙動は不変)
- 拡大縮小の滑らか化: `js/boards/table3d.mjs`・`t3-draw.mjs`・`t3-post.mjs`・`css/board3d.css`(3D盤面: `camOnly` 影再利用＋画面外カリング、2層GPU合成プレビュー `.t3base`/`.t3bg`＋停止後95msの鮮明WebGL切替、ホイール指数減衰補間、ピンチ/パンの1:1追従＋rAF集約)・`js/mines.js`(2Dホイール指数減衰補間＋ピンチ/パンrAF集約)。
- 人生すごろく進行不能修正: `js/boards/life.mjs`(`st.pending`/`animUntil` の中断・新規対局・退出時の確実な解除と `leaveLife`、通信PCの `#sidenote` 不在時 `#acts` フォールバック、`reduce` 設定時の `animUntil` 短縮修正、`fresh` 判定厳密化と null/`NaN` ガード)・`js/app.js`(`enterPlay`/`leavePlay`/`render` の `animUntil`・`life.leave` 掃除、`cpuTurn` のモーダル一時停止中カウント停止と `cpuChoose` 例外フォールバック)・`core/games/life.mjs`(防御的ガード: `job` 候補空時の全プールフォールバックと `jobchange` AIの `p.job >= 0` ガード。通常局面では同一動作)。他版へ人生すごろくや立体盤を移植する時は必ず含める。

## 2026-12-30 更新済み全ゲームのアニメーション滑らか化(Antigravity、pc-firebase。規則は不変)
- 3D描画エンジン: `js/boards/t3-draw.mjs`(2.5万三角以上の盤面向け静的影マップキャッシュ＋動的駒のみ上書き、描画矩形外メッシュの画面空間カリング)・`t3-post.mjs`(SSAO 20→12タップ＋2パス分離バイラテラルブラー)・`table3d.mjs`(木目シェーダ `dFdx/dFdy` 化・HiDPI 2x MSAA・自動段階調整改善)・`t3-parts.mjs`(大理石シェーダと共通部品の軽量化)。
- 3D各盤面: `t3-mancala.mjs`(石グロウの差分更新＋`UnsignedByteType`)・`t3-dice.mjs`/`t3-backgammon.mjs`/`t3-liars.mjs`(革縫い目の `BoxGeometry` 化)・`t3-stones.mjs`/`t3-hex.mjs`(飾り石の軽量化＋`castShadow=false`)・`t3-life.mjs`(紙吹雪キャッシュ共有＋ルーレットブラー軽量化)・ほか `t3-chess`/`t3-chinese`/`t3-quarto`/`t3-quoridor`/`t3-hare`/`t3-ludo`/`t3-connect`/`t3-hit`/`life-models` の過剰分割整理。
- カード机: `js/boards/desk.js`(`poseCtx`/`measure` バッチ計測・`DocumentFragment` 一括挿入・`translate3d`＋一時 `will-change`・補間緻密化)・`fly.js`/`table.js`/`twelve.js`/`extra.js`(読取り先行のバッチ化とGPU合成)・`css/desk.css`/`css/app.css`(一時オーバーレイのGPUヒント)。他版へ立体盤やカード机を移植する時は一緒に入れる。

## 2026-12-30 ルール動画第3弾B-1(カード机5ゲーム・28本)(Antigravity、pc-firebase。規則は不変)
- ルール動画・文面: ハーツ(`ht-v3-step1..6`、新カード机・3枚交換/♣2開始/♠Q+13点/ハートブレイク/ラウンド精算、見本HTMLの旧「6ニムト」誤記も修正)・戦争(`war-v4-step1..5`、新カード机・1段戦争6枚獲得/山札尽き再補充/52枚全取り、見本HTMLの旧「6ニムト」誤記も修正)・7ならべ(`sv-v4-step1..5`、旧6本のうち7のとなりと列の両はしをstep2に統合して5本へ整理・パス回数表示/4回目失格と手札展開/上がり)・Oh, No!(`oh-v3-step1..7`、旧9本のうちスキップ+リバースをstep4、ワイルド+色選択シート++4をstep6に統合して7本へ整理・Oh, No!宣言と上がり)・ババ抜き(`om-v3-step1..5`、step3に「手札を混ぜる」実演を追加・上がり/残り2人決着、見本HTMLの旧「6ニムト」誤記も修正)。

## 2026-12-30 ルール動画第3弾A-2(3D盤面残り5ゲーム・26本)(Antigravity、pc-firebase。規則は不変)
- ルール動画・文面: ヘックス(`hx-v3-step1..5`、標準9×9盤面で録画・補足文更新)・クアルト(`qt-v3-step1..5`、見本HTMLの旧「6ニムト」誤記も修正)・コリドール(`qd-v3-step1..6`、壁を置く・壁で回り道をstep3に統合して6本へ整理・step2「進めるマスに点が出ます」)・ヒット＆ブロー(`hb-v3-step1..5`、step2「数字の札で4桁をならべ」)・ライアーズダイス(`ld-v3-step1..5`、step2「宣言はふきだしと右の欄に出て」・ダウト開封とワイルド「1」点灯を実演)。

## 2026-12-29 ルール動画第3弾A-1(3D盤面5ゲーム・31本)(Antigravity、pc-firebase。規則は不変)
- ルール動画・文面: 5五将棋(`gg-v3-step1..6`、step2「行けるマスが光ります」)・五目ならべ(`gm-v3-step1..5`、縦・斜め5並びを統合して5本へ整理)・ナインメンズモリス(`mr-v3-step1..7`)・チェス(`ch-v4-step1..7`、チェックとチェックメイトを最終7本目へ移動)・チェッカー(`ck-v3-step1..6`、キングになる・キングの動きをstep5に統合して6本へ整理)。

## 2026-12-29 ルール動画第2弾(優先度2の6ゲーム・40本)(Antigravity、pc-firebase。規則は不変)
- ルール動画・文面: マンカラ(`mc-v4-step1..6`)・ヨット(`ya-v3-step1..7`、step3 文面「手前のくぼみに移ります」)・リバーシ(`rv-v5-step1..6`)・将棋(`sh-v3-step1..7`、step2 文面「行けるマスが光ります」)・大富豪(`df-v4-step1..8`、札の交換確認ダイアログ対応)・神経衰弱(`mm-v4-step1..6`)。

## 2026-12-29 人生すごろく選択パネル白紙バグ修正・ルール動画第1弾(Antigravity、pc-firebase。規則は不変)
- 画面(`js/boards/life.mjs`): `<template>` 内の要素に DOM 挿入前から `Element.animate(..., { fill: 'backwards' })` を掛けていたため、就職・転職・家購入の `.lf-opt` カードが透明(`opacity:0`)のままになる不具合を、`document.adoptNode` と `st.ov.append(e)` 後の `animPanel(e, b)` で修正。他版へ人生すごろくを移植する時は必ず含める。
- ルール動画・文面: 人生すごろく(`lf-v3-step1..7`)・バトルシップ(`bs-v5-step1..5`)・チャイニーズチェッカー(`chx-v2-step1..5`)・碁(`go-v2-step1..5`)・バックギャモン(`bg-v2-step1..5`)。

## 2026-12-29 ルドー・ウサギと猟犬・コネクトフォーの作り直し(Claude、pc-firebase。規則は不変)
- 画面だけ: `js/boards/t3-ludo.mjs`・`t3-hare.mjs`・`t3-connect.mjs`、`table3d.mjs` の `piece(…, { into })`、素材 `assets/table3d/hound.bin`・`hare.bin`(作る道具 `tools/table3d/carve.py`)。

## 2026-12-29 動きの重さの直し(Claude、pc-firebase)
- 規則は変えていない。描き方だけ: `js/boards/t3-draw.mjs`(変わった所だけ描く)・`js/marks.js`(大きい入れ物の CSS `:has()` の代わりの印)・`table3d.mjs`(前もって用意、細かさの段)・`desk.js`(札の影)。`web/pc/` などに立体の盤やカードの机を入れる時は、この 4 つも一緒に入れる。

## 2026-12-29 人生すごろくの作り直し・トランプの机・立体の盤を 11 種追加(Claude、pc-firebase)
- **規則**: 人生すごろくを作り直した(`core/games/life.mjs`・`life-data.mjs`。`extra-games.mjs` に登録。`asobi-pc-core.mjs` の古い人生すごろくは一覧から外し、版の番号を 2 に上げた)。Kotlin 版には無い。前の版とは規則が合わない。
- 画面: 立体の盤 `js/boards/t3-*.mjs`(マンカラ・人生すごろく・ヨット・ルドー・ライアーズダイス・ヒット＆ブロー・コネクトフォー・ヘックス・チャイニーズチェッカー・ウサギと猟犬・コリドール)、作り直し(クアルト・モリス)、仕上げの陰 `t3-post.mjs`、木の表面 `table3d.mjs` の `skin`、カードの机 `desk.js`・`css/desk.css`・`assets/cards/`・`assets/desk/`。
- 消した物: `js/boards/life.js`(今は `life.mjs`)。
- 更新したゲームの一覧: `docs/UPDATED_GAMES.md`。

## 2026-12-28 立体の盤・取られる動き・被り・バトルシップの操作(Claude、pc-firebase。規則は不変)
- 画面: 立体の盤 10 種(`js/boards/table3d.mjs`・`t3-*.mjs`・`t3-ui.js`・`assets/table3d/`・`tools/table3d/`)、取られる動きの共通部品 `js/boards/fly.js`、バトルシップの操作(`js/boards/nine.js`)、カードの机の名札を布の中に収める `fitSeats`(`js/boards/table.js`)、将棋の駒の絵 `assets/board/koma-*.webp`。
- 消した物: `js/boards/quarto-ui.js`・`js/boards/quarto-scene.mjs`(クアルトは `t3-quarto.mjs`)。

## 2026-12-28 軽量化(Claude、pc-firebase。規則は不変)
- `<script defer>`、`js/catalog.js`、書体の `-Core`、アイコン 320px、毎フレームの処理を使う時だけにする、人生すごろく・胸毛の動きの段。exe はファイルが手元にあるので、効くのは後ろの 2 つが中心。

## 2026-12-24 鉄道の運転指令シミュレータ `web/rail-sim/`(Claude。神戸線版)→ Windows ソフト
- 計算(`js/layout.js`・`track.js`・`interlock.js`・`train.js`・`plan.js`・`ops.js`・`world.js`)は画面に触らない。Windows 版は同じファイルを使い、窓だけを付ける(`tools/build_single.py` で 1 ファイルの HTML になる)。Windows 版はまだ作っていない。

## 2026-12-22 スマホの対局画面の新しい形(Claude、pc-firebase。規則は不変。全ゲーム)
- 画面: 共通の部品 `js/mob-play.js`・`css/mob-play.css`、麻雀の役の一覧 `js/mahjong-yaku.js`、縦長の盤の絵(ヘックス・バックギャモンの `-v.webp`)。

## 2026-12-22 盤面の見直し(Claude、pc-firebase。規則は不変)
- 画面: 立体の盤と駒の画像(`assets/board/`・`js/boards/board-art.js`・`css/board3d.css`)、麻雀・神経衰弱・ヒット&ブロー・花札・コヨーテの大きさ。
- 通信: 相手のカーソルの上下反対を、盤の座標に直してから行う(`online.js` の `flipPoint`)。将棋のカーソルは盤を基準にする。

## 2026-12-12 監査「あそび箱59 第2ラウンド」(Claude、pc-firebase)
- **規則**: ジンラミー: ジンの形になる札をふつうに捨てても、ジンで上がる(`core/games/ginrummy.mjs` の `play`)。
- **規則(CPU・時間切れ)**: テキサスポーカー: 初級の CPU は払う額がある時だけ降りる。時間切れはチェックできなければ降りる。`core/asobi-pc-core.mjs` を直接直し、Kotlin `games/Holdem.kt`・`TimeoutPolicy.kt` も同じに直した(作り直して確かめてはいない)。
- 画面: 共通の `svgPieceDrag`(ウサギと猟犬)、スライドのドラッグと完成の手数、降参・時間切れの手数の表示、制限時間の帯、交代の幕の配色、消える駒の絵を必ず消す。

## 2026-12-06 ほかの AI の試験「あそび箱59」第二弾(Claude、pc-firebase。規則は不変)
- **`web/pc-firebase/core/asobi-pc-core.mjs` を直接直した(Kotlin から作り直すと消える所)**: 大富豪の見え方の JSON に `"jback"`(11 バック中か)、神経衰弱の JSON に `"open1"`(めくった 1 枚目)。**この 2 つは Kotlin の元(JSON を作る所)が見つからず、JS だけ**。12 ボンバーの札の名前(`'12ボンバー ' + 3〜2`)は `core/src/jsMain/kotlin/CardViews.kt` にも入れた。Oh, No! の文は `Catalog.kt` にも入れた。
- 見え方を増やした(結果は同じ): `core/games/blokus.mjs`(`lastAction.skipped`)、`core/games/oldmaid.mjs`(`loserHand`)、`core/games/goita.mjs`(`dealNotes`。配り直し・五しの点の理由)。
- **勝敗の判定を直した(規則の通りに)**: `core/games/skull.mjs`(自分の山を全部めくるまで成功にしない)、`core/games/takoyaki.mjs`(捨て札を山に戻す時に混ぜる。乱数は対局の種から決まる)。ほかの版で同じゲームを入れる時はこれに合わせる。
- 画面: キーボードの矢印で盤の部品に枠(`app.js` の `navMove` → `gamepad.js` の `PADACT`)、再開の保存(`asobi-sel`・`asobi-ldie`・`asobi-bsdraft`(席ごと)・`asobi-bslog`)、時間切れの後に選択を捨てる、クアルト標準盤の勝ち駒、花札の 3 枚取り、チャイニーズの連続ジャンプの道筋、ルールの文(`rules-steps.js`)。

## 2026-12-05 ほかの AI の試験「あそび箱59」80 件(Claude、pc-firebase。規則は不変)
- **CPU(規則ではない)**: 五目ならべ上級は自分の五を最優先、コネクトフォー上級は勝ち手→相手の即勝ちを許さない手。`Gomoku.kt`・`ConnectFour.kt` は直した。Kotlin から作る版(Android・exe)は作り直しが要る。**`web/pc-firebase/core/asobi-pc-core.mjs` は直接直してあるので、Kotlin から作り直す時に上書きされても同じになる**(ほかの直接の直し=大富豪の `dfEx` は今まで通り要注意)。
- 結果の文だけ変えた(勝ち方は同じ): `core/games/rummikub.mjs`(同点は先の席と書く)、`core/games/war.mjs`(山が尽きた戦数)。
- 画面: 保存の読み直し(`state.js`)、中断の確認、Enter 長押し、カットインの列、「○○の番です」で盤を止めない、続けて押した時の受け付け、ソリティア・ブロックスの押した物、チェスのドラッグ、リバーシの数、マインスイーパーの拡大、ハーツ・ラミーキューブ・インカ・戦争・ヨット・スパイダーの表示、`sw.js` の 404/5xx の扱い。

## 2026-12-03〜05 セキュリティ修正・BAN追加・Firebase Rules・CSP（Antigravity、pc-firebase。見た目・演出・規則は不変）
- 詳細: `docs/SECURITY_AUDIT_FIX_REPORT_20261203.md`・`web/pc-firebase/database.rules.json`。
- **他版（exe・Android・スマホ版・旧版）で同じコードや Firebase 通信を使う場合は必ず移植すること**:
  - `js/boards/games1.js` (`pair`)・`js/boards/basic.js` (`shogi`)・`js/boards/games2.js` (`cardsRender`) の HTML エスケープ、および `slide.js` / `mines.js` / `mine-versus.js` / `poet-cards.js` / `munage.js` / `falling-match.js` / `art.js` / `app.js` の数値・色・画像データ URL・DOM `id` 検証。
  - `js/online.js` の UID 形式検証・ワイヤプロトコル区切り文字サニタイズ・ゲスト `HELLO|` 拒否、`js/wolf.js` の `hostUid` による投票暗号化先解決・鍵検証・チャット設定連動。
  - **Firebase 通信（重要・新 Rules 互換）**: 本番 Firebase に `database.rules.json` を適用すると `/rooms` ルート読み取りが禁止されるため、他版（Android / Windows `.exe` / スマホ版）でも `net.js` と同様に **公開ルーム一覧の `/publicRooms/{roomId}` 同期・参照**、**`createRoom()` の `/rooms` 全件スキャン廃止（候補コード個別確認）**、**キック（`kicked/{uid}`・再入室可）と BAN（`banned/{uid}`・確認画面 OK 押下で実行・再入室不可）の分離** を反映すること。
  - CSP（`script-src 'self' https://www.gstatic.com`）とインライン `<script>` の外出し（`js/boot.js`・`js/nine-core-loader.mjs`・`js/diag.js`）。

## 2026-12-04 マンカラの木製盤とガラス石
- 承認済みの正面図と同じ木目・ポケット・ガラス石を使い、配布・横取り・終局時の回収で石の色を保つ。局面を復元する時は公開棋譜から配置を再現する。スマホでは盤を90度回し、数字と操作位置を合わせる。見本は [静止画と動画](mockups/mancala/20261204-carved/README.md)。

## 2026-12-03 クアルトの3D盤面（Codex、pc-firebase）
- 他の版へ移す際は、盤の配列と `chosenPiece` を使って、選んだ駒が駒立てから受け渡し台へ、その後に指定マスへ移るように描く。承認済みの形状・木の色・動きは [クアルトの保存サンプル](mockups/quarto/20261203-3d/README.md) を参照。

## 2026-12-02 胸毛の人物・表情・ハズレ演出（Codex、pc-firebase）
- `js/munage-art.js`・`munage-audio.js`・`munage-scene.js`・`css/munage-scene.css` と `munage.js`・`css/munage.css` の組み込み。人物は承認済み2Dサンプル、安心顔と残数による緊張3段階、PC/縦画面で見切れない7.6秒の顔アップ→導火線→衝撃→人間大砲→キラン→結果カットイン。胴体は回転させず、足元から煙が続く（座布団への着地版・煙とカットインを省いた版は不採用）。
- 規則・抽選は不変。演出の時計・一時停止、非表示/スキップ/退出時の音停止、演出軽減、背後のUIにフォーカスを移さない処理を一緒に移す。共通ゲームパッドの演出中スキップと、音の事前生成も含む。参照動画は `docs/mockups/munage/20261202-cutin/`。導火線アップは砲身の差し込み口へつながるよう補修（同日の `20261202-fuse-connection/` に画像）。

- 2026-12-02 アイコンの写真を部屋で見せる: `players/{uid}/photo`(64px の JPEG の data URL。16000 字まで・形を確かめてから使う)を足した。名前・アイコン番号とは別に送る(Rules が厳しい時も名前は変わるように)。ほかの版で写真を出す時は同じ欄を読む。写真の大きさ・位置を決める画面(`js/app.js` の cropModal)も。
- 2026-12-02 バトルシップ: 配置を 2 人同時に(画面だけ。各自が手元で並べて OK、送る手の順番は今のまま=規則は変えていない)。view に `noAdjacent`、終了後は相手の艦を `revealed` 付きで公開(表示のみ)。`NO_CURSOR` に追加。BGM「海戦」2 曲(出撃・決戦。`js/bgm.js`)。バトルシップではこのジャンルを流す。

- 2026-11-28 バトルシップ・ライアーズダイスの盤の作り直し(見た目と演出のみ。規則は変えていない)。`web/pc-firebase/js/boards/nine.js`・`css/twelve.css`・字 2 種。見本は `docs/mockups/battleship-v2/`・`liarsdice-v2/`。

## 2026-11-28 将棋の「駒の一覧」の見た目(Claude、pc-firebase。表示のみ)
- 上の選ぶ欄の字(Yuji Boku)が約 2px 下にずれて見えた → 下に 4px あけて中央に。図の駒は、盤の駒と同じ絵(`komaSvg`)にした(前は四角を駒の形に切り抜いた物で、枠線が影のように見えた)。ほかの版の駒の一覧も同じなら直す。

## 2026-11-28 大富豪の「革命」のカットイン(Claude、pc-firebase)
- 革命が起きてもカットインが出なかった(`detectEvents` が `board.info` の「革命」を見ていたが、core は場の名前に入れている)。`board.tbl.rev` が false → true になった時に出すように直した。ほかの版に同じ判定があれば同じく直す。規則は変えていない。

## 2026-11-28 チンチロリンの器・サイコロ・音（Codex、pc-firebase）
- `js/boards/chinchiro-motion.js` の固定刻みの軌道と `chinchiro-table.js` の器/面取りサイコロ描画、`sfx.chinchiroImpact` の陶器・サイコロ・卓上音を移植対象とする。出目はコアの値を使い、規則は変更していない。
- 同じ振りを再描画しても再開位置を保つ。非表示や途中観戦で古い音を鳴らさない。サイコロ静止後の結果・精算待ちと、既存速度設定の倍率を一度だけ適用する。

## 2026-11-27 全60ゲーム試験の不具合修正8件（Muse、pc-firebase。web/pc の花札のみ同一修正済み）
- 花札: 山札フェーズ（phase=1）で「場に出す」（move 10000）のボタンが描画されず進行不能になる不具合の修正（`js/boards/table.js` のフィルタ）。ほかの版にも同じフィルタがあれば要修正。
- 6ニムト: 列引き取り（rowPick）状態で view が付かず盤面が描かれない不具合の修正（`core/games/take6.mjs`。規則そのものは不変）。
- そのほか表示のみの修正: ヒット＆ブローの入力パネルの右ずれ、コヨーテの宣言者タグの重なり、人生すごろくの駒タグの重なり、大富豪の引き分け順位、結果表示中のヘッダー回数（N+1）、コリドールの結果表記（「ゴール」「あとN手」）。

- 2026-11-22(Claude): カードの動き。動いている札の字・マークの大きさを本物の札と同じにする(ソリティアで浮かせた札の `--w` が入っていなかった)。表になる札は裏から表へめくる(表を裏返しで回さない)。場へ飛ぶ札を縮めない。坊主めくりの札の裏を臙脂+金の青海波に。

## 2026-11-22 スマホの 1 画面表示・結果の画面・パクリスの HOLD と早送り(Claude)
- パクリス(規則ではなく操作の追加): HOLD(1 ブロックにつき 1 回)、↓/長押しの早送り(40ms/段)、底に着いてから 0.5 秒待って固める(動かす・回すと数え直し、15 回まで)。`js/pakuris.js`・`js/falling-match.js`。通信で送る物は変えていない。
- スマホ: マインスイーパー・スライド・ぶにょぶにょ・パクリス・坊主めくりは画面の高さに収める(`.screen.fit`)。全画面で引っぱって読み込み直すを止めた(`overscroll-behavior-y:none`)。
- 独自に描くゲームの結果の画面(もう一度・メニュー)と、戻る時の確認。軽くした所: スライドのピースを transform で動かす、ぶにょぶにょ・パクリスの盤を層に分ける、光の絵(canvas)を何も無い時に消し直さない。

## 2026-11-22 ルーレット: みんなで同時に賭ける・パス禁止・残り 1 人で決着(Claude)
- **規則**: 手番を 1 人ずつ回すのをやめ、全員が同時に賭ける。手は「席 × 1000000 + 手」(エンジンのほかの同時進行のゲームと同じ形)。戻すは席ごと。全員が確定したら回す。チップを 1 枚も置かずに確定(パス)はできない。2 人以上でチップが残っているのが 1 人になったら決着。`web/pc-firebase/core/games/roulette.mjs`・`core/extra-games.mjs`(`ExtraConcurrentRules`)。
- 通信: ホストは、同時進行のゲームでゲストの手の番号が少し古くても、手に含まれる席がその人の席で今合法なら受ける(`core/asobi-pc-core.mjs` の `setup$lambda_1`・`setup$lambda_3`)。ほかの版と一緒に遊ぶには、同じ受け方が要る。
- 画面: CPU は席ごとに自分のペースで賭け、席ごとのカーソルを出す(`js/app.js` の `runRouletteCpus`)。通信対戦のゲストには、ホストの CPU の手をその席のカーソルで見せる。

## 2026-11-22 マインスイーパー・スライドパズル(Claude)
- マインスイーパー: 盤面を MineLink の見た目に(角の丸いマス・旗は立てた人の色・開く/旗/爆発の動き)、「運任せのない盤面」(`js/mine-noguess.js`。MineLink の NoGuess.kt と同じ)、盤だけの 2 本指拡大、広さのカードと自己ベスト、対戦で全部の広さ。**規則**: 地雷の置き方(運任せなしがオンの時)・旗の持ち主の記録・対戦の必要ポイントの倍率(超広域×2.5・最広域×3.5)が変わった。
- スライドパズル: 盤面を木のパズル箱に(見た目だけ)。
- アイコン: スライドパズル・マインスイーパー・対戦を作り直し(「準備中」の帯を外した)。

## 2026-11-21 麻雀の牌を影ごと画像に(`assets/mj/`・`tools/build_mahjong_tiles.cjs`。CSS の drop-shadow をやめた)
- ほかの版の麻雀も牌ごとに影の filter を使っていれば、同じ画像に置き換えると軽くなる。
## 2026-11-21 フェルトの地模様・マンカラの木枠を前もって作った画像に(見た目は同じ・描き直しが軽い)
- `css/app.css`・`css/twelve.css` の `--noise`(敷き詰める SVG の雑音)を `assets/tex/noise*.webp` に。`js/boards/fix.js` のマンカラの木枠の影・木目を `assets/tex/mancala-*.webp` に。作り方は `tools/build_textures.cjs`。
- ほかの版も同じ SVG の雑音を使っていれば、同じ画像に置き換えると軽くなる(木目 `--grain` は SVG のままでよい)。

## 2026-11-21(Claude) 途中から再開・ルーレットの画面
- 途中から再開した時は、配る演出・「対局開始」・シャッフル音を出さない(`js/app.js` の `enterPlay(resumed)`)。
- ルーレット: 回転盤はベット中は出さず、回る間だけ盤の上に浮かせる(PC も)。テーブルを大きく、字は Cinzel+しっぽり明朝、選んだチップを浮かせて金の輪。閉じる時はフェード(`roulette.js` の `closeWheel`)。規則は変えていない。

## 2026-11-21(Claude) Edge で固まる不具合
- ぶにょぶにょ・パクリスを他の版に入れる時: `<svg>` の中に入れる絵に CSS の `filter`(drop-shadow など)を付けない。影は SVG フィルターの `feDropShadow` で付ける(CLAUDE.md の「不具合の記録」)。

## 2026-11-20(Claude)

### 1. ヨットの CPU の書き直し(規則は変えない) — 未(Android・exe)
- Web 版: `web/pc-firebase/core/asobi-pc-core.mjs` の `var YACHT_AI = (function () {…})()` と `Yacht$Companion$brain$lambda`。
  Kotlin 側では `core/src/commonMain/kotlin/jp/yonekou/asobi26/core/games/Yacht.kt` の `val brain`(306 行目付近)と、補助の `value`・`bestCategory`・`expected`・`simpleHold` を置き換える。
  注意: このリポジトリの `Yacht.kt` の `simpleHold` は、Web 版の JS(前の版)より新しい形(残りの役を少し見る)になっていて、JS とは食い違っていた。今回 JS 側は上の書き直しで置き換えたので、Kotlin も同じ考え方に合わせる。
- 前の問題: 中級・初級は `simpleHold`(一番多い目を残す/4連続ならストレート用に残す)で、残りの役を見ていなかった。
  例: ヨットだけ残りで 3・4・5・6・6 → ストレート用に 3〜6 を残す。上級も1回先の期待値だけ。
- 新しい考え方:
  1. 役 c を今つけた時の値打ち `value(c, dice)`:
     - 点数 `sc` から始める。
     - 上段(1〜6)で、上段ボーナスがまだ取れていて、まだ届く見込みがある時: `+ (sc − 3×目) × 1.2`、この役で 63 に届くなら `+15`。
     - 後に残した時の見込み点を引く: `− LATER[c] × w`。`LATER = [2.1, 4.2, 6.3, 8.4, 10.5, 12.6, 22, 11, 10, 10, 12, 13]`(1〜6・チョイス・フォーダイス・フルハウス・Sストレート・Bストレート・ヨット)、`w = min(1, (残りの役の数 − 1) / 3)`。
     - 初級はこの補正をしない(`value = sc`)。
  2. 5 個の目の組(252 通り)ごとに、表 `E0 = max_c value(c, 組)`。
     `E_r(組) = max(E_{r−1}(組), max_{残す目} Σ 確率 × E_{r−1}(残す目+振った目))`(r 回振り直せる時)。
  3. 手番の判断: 振り直しが残っていれば、手の番号 0〜30(残す目のビット)ごとに `Σ 確率 × E_{d−1}(…)` を出し、今つけた時の値打ちより大きい物があれば最大の物、無ければ `100 + 一番値打ちの高い役`。
     読む深さ `d`: 上級 = 残りの振り直し回数、初級・中級 = 1。表は記入表が同じ間は使い回す。
  4. 振る前(rollsLeft = 3)は今までどおり 0。
- 強さ(1人で200回の平均): 初級 138→160・中級 147→182・上級 169→185 点。上級の1手は 50ms 程度(JS)。
- 確かめ方: ヨットだけ残りで 3・4・5・6・6 → 6・6 を残す/2・2・2・2・5 → 2 を4つ残す。

### 2. クアルトの立体盤(見た目だけ) — 未
- `web/pc-firebase/js/boards/twelve.js` の `Q3`・`qRaw`・`qFit`・`qPiece`・`qShadow`・`qBox`・`boards.quarto`、`css/twelve.css` の `.qtray`・`.qpool`・`.chosen`・`.q-ghost`。
- 3 次元の座標(盤の上面 y=0、升 1、穴の半径 0.37・深さ 0.15)から遠近法で写す(回転 24°・見下ろし 47°・距離 11)。奥から順に塗る。
- 駒は穴の底に立て、穴より下の部分は開口部の形で切り抜く(穴にはまって見える)。光は左手前の上から、影は右奥へ。
- 置く駒の欄は固定の大きさ、残りの駒は 4×4 の固定の枠(使った駒の所は空ける)。置ける穴に乗せると駒の見本を薄く出す。

### 3. ペグ・ソリティアの当たり判定とハイライト(見た目・操作) — 未
- `css/twelve.css` の `.peg-socket::before`(穴の上 25px・左右 8px・下 6px に広げた当たり領域。隣と重ならない)。
- 選んだペグは、穴の縁とペグの頭の丸に沿って白＋緑(#0f8a52)の細い輪。跳び先(ヒントあり)は緑の点線の輪。盤の木の色と似た金色はやめた。

### 4. 坊主めくりの設定・演出 — 未(坊主めくりがある版)
- `web/pc-firebase/js/poet-cards.js`・`css/app.css`(`.poet-omen`・`.cutin.wa-cut`・`.f-fude`)・`js/rules.js`。
- 設定「姫ボーナス」(姫を引いた時に場札が無ければもう1枚。**既定あり**)。保存のキーは `himeBonus`(前の `hime` は既定が「なし」だったので引き継がない)。対局の状態では今までどおり `hime: 'on'|'off'`。
- 設定「めくれる札の坊主・姫」(**既定は数を見せる**): 札を引くたびにホストが各山の一番上の札の役を数え、`state.tops = {bozu, hime}` に入れる。山札の上に「めくれる札に 坊主 n枚・姫 n枚」と出す(どの山かは出さない)。状態の `peek: 'on'|'off'`。
- カットイン: 筆文字(Yuji Boku)。姫 = 桜色、坊主 = 墨色、蝉丸(全員の札を場へ)= 古代紫で「蝉丸」＋小さく「全員の札を場へ」。姫ボーナスで続けて引く時は「姫ボーナス」＋「もう1枚」。
- 手札が 0 枚の時は札を出さない(坊主の札は着地した後に消す)。引いた時は、前の札を着地まで残す(手札が一瞬消えない)。山札に乗せた時の枠は赤。
- 札の裏は紺＋金の縁(卓の緑と見分けやすく)。予告「坊主 n枚・姫 n枚」は山札の中央の上。
- 持ち札の厚みは、引いた札が着地した時に増やす。坊主は手元→場札、姫は場札→手元へ札の裏を 1 枚ずつ流し(最大 14 枚)、カードを切る音を鳴らす。流している間は次の手番を待たせる。
- 札の並び(`seats[i].pile`・`field`、下→上)を状態に持つ(見せ方のため。枚数の数え方は同じ)。坊主: 坊主を一番上に乗せ、上から 1 枚ずつ表で持ち上げて裏返しながら場札へ。姫: 場札を上から裏のまま姫の下へ。前の人の動きとカットインが終わるまで引けない。
- 字体: Zen Antique に 篁・躬・岑・暹・殷・杣 が無い版があるので足す。カットインの筆文字(Yuji Boku)は使う字を全部入れる。
- 注意: 札をめくる時に回転させる箱に透明度を付けると、立体が平らになって裏面が出る。消す時は表の札だけを薄くする。
