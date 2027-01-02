# START_HERE — 最初に、これだけを読む

このリポジトリで作業する AI(Claude・Codex/GPT・Antigravity/Gemini など)と人は、**ほかのファイルを開く前に、このファイルを読む**。
目的は、読む必要のないファイルを読まず、文脈(コンテキスト)を節約すること。ここに書いた範囲だけを読み、足りない時だけ、表の「開くファイル」を 1 つずつ開く。
`README4AI_Claude_Codex_Antigravity.md` は**全部は読まない**(読み方は 3 章)。

最終更新: 2026-12-29

---

## 1. いまの方針(ユーザーの指示)
- **主開発は `web/pc-firebase/`**(PC ブラウザ版・Firebase 通信・「あそび箱50」)。スマホブラウザ版もこちらに移行した。
  ここで十分に作り込んでから、ほかの版(exe・Android など)に広げる。公開: https://mitsuhira1.github.io/Web_app/pc-firebase/
- 通信は **Firebase Realtime Database**(4 桁の部屋コード)。WebRTC・招待コード/返信コード・ntfy は**廃止**。
- ゲームは **50 種**(下の 5 章)。
- **進め方**: ユーザーがバグ・改善をその都度伝える → その分だけ直す。**返事にチェックリストを貼らない**。確認してほしい項目は `docs/CHECKLIST_PENDING.md` に追記する(チャットには「追記した」とだけ書く)。
- 公開・既定のブランチは `ccr-efc07031-6exjqs`(プッシュすると GitHub Pages に出る)。AI ごとの作業ブランチは `README4AI…` の 1 章。**コミット・プッシュはユーザーが言った時だけ**。

## 2. 読む順番
1. このファイル(全部)
2. 直す物に関係する時だけ:
   - 通信(部屋・同期・カーソル・チャット)→ `docs/FIREBASE_NET_MANUAL_FOR_AI.md`(285 行。関係する節だけ)
   - ほかの AI が最近何を変えたか → `README4AI_Claude_Codex_Antigravity.md` の **1〜4 章と、5 章の新しい 3〜5 件だけ**(5 章は新しい順。古い記録は読まない)
3. 5 章の表の「開くファイル」(大きいファイルは `grep -n` で場所を見て、その前後だけを読む)

## 3. 作業の後
- `README4AI_Claude_Codex_Antigravity.md` の 5 章の**先頭**に、短く記録を足す(日付 / AI / 何を・なぜ / 触ったファイル / 確かめたこと)。
- ほかの版(exe・Android・スマホ版)にも入れるべき変更は `docs/PORTING_TODO.md`(他バージョンへの引継ぎメモ)の先頭に足す。
- 確認してほしい項目は `docs/CHECKLIST_PENDING.md` に足す。
- ゲームの見た目・動き・操作・規則を変えたら、[`docs/UPDATED_GAMES.md`](docs/UPDATED_GAMES.md) の表も直す(説明書・ルール動画を作る AI が見る)。

## 4. 読まないもの
| ファイル | 理由 |
|---|---|
| `web/pc-firebase/core/asobi-pc-core.mjs`(1.75MB) | 規則・CPU を JS にしたもの。直す時は関数名を `grep -n` して、その前後だけ |
| `web/pc-firebase/fonts/` `audio/` `icons/` `assets/`(絵・ルールの動画 40 本) | 字・音・絵・動画 |
| `web/pc-firebase/js/poems.js` | 百人一首の歌のデータ |
| `web/pc-firebase/js/boards/games1.js` `games2.js` | 古い盤の描き方(後のファイルで上書き。5 章の表にないゲームの時だけ) |
| `web/pc/` | 旧 PC 版(WebRTC)。**変えない・読まない** |
| `web/` 直下(`asobi.wasm`・`asobi.js`・`index.html` など)・`web/lite/`・`app/`・`core/` | 旧スマホ版(Compose・WebRTC)とその Kotlin。pc-firebase の作業では読まない |
| `docs/NEW_12_GAMES_SPEC_FOR_CODEX.md`(340 行)・`docs/ROULETTE_SPEC_FOR_CODEX.md`(163 行) | そのゲームを直す時だけ |
| `README4AI…` の 5 章の古い記録 | 2 章のとおり、新しい数件だけ |

## 5. どこに何があるか(`web/pc-firebase/` の中。必要な時だけ開く)
| 直したいこと | 開くファイル |
|---|---|
| 画面の切り替え・対局の進め方・カットイン・結果・設定 | `js/app.js`(1940 行。`grep -n "^function 名前"`) |
| 見た目 | `css/app.css`(3000 行。後ろほど新しい)・追加ゲームは `css/twelve.css` |
| スマホの対局画面の形(全ゲーム共通。種類は `GAMES` の `board`・`table`・`col`・`felt`、自分のページのゲームは `MOBUI.page`) | `js/mob-play.js`・`css/mob-play.css`(麻雀の役の一覧は `js/mahjong-yaku.js`)。ゲームの足し方は README4AI 5 章 2026-12-22 |
| みんなで遊ぶ(部屋・同期・チャット・スタンプ・カーソル) | `js/online.js`(2240 行)・`js/net.js`(Firebase) |
| 説明書・ルール動画を作る(更新したゲームの一覧) | [`docs/UPDATED_GAMES.md`](docs/UPDATED_GAMES.md) を最初に見る |
| ルール説明 | `js/rules.js`(動画は `assets/rules/<id>.mp4`)。ステップ動画は `js/rules-steps.js`(`tools/build_rule_steps.cjs` で作る)・`assets/rule-steps/`。録り直しは `tools/rule_video/`(README)。**作り方の手引き `docs/RULE_VIDEO_GUIDE_FOR_AI.md`・依頼文 `docs/RULE_VIDEO_PROMPT_FOR_AI.md`・進み具合 `docs/RULE_VIDEO_STATUS.md`** |
| 絵(アイコン・スタンプ・駒・札) | `js/art.js`(メニューのアイコンは画像 `assets/game-icons/`、スタンプは `assets/stamps/`。どちらも `tools/game_art/` で作る)。フェルトの地模様・マンカラの木枠は画像 `assets/tex/`(`node tools/build_textures.cjs`)、麻雀の牌は `assets/mj/`(`tools/mahjong_tiles/`) |
| 効果音 / BGM / ゲームパッド | `js/sfx.js` / `js/bgm.js` / `js/gamepad.js` |
| オフラインの保存(ファイルを足した時) | `sw.js` の `FILES` とキャッシュ名 |
| 読み込みの速さ(`<script>` は必ず `defer`・一覧 `js/catalog.js`・書体の `-Core`) | README4AI 5 章 2026-12-28「軽量化」。道具は `tools/build_catalog.mjs`・`build_split_fonts.py`・`build_hashes.cjs` |

**ゲームと、描き方のファイル**
| ファイル(`js/`) | ゲーム |
|---|---|
| `boards/board-art.js`・`css/board3d.css`(絵は `assets/board/`、作る道具は `tools/build_board_art.cjs`) | 前もって描いた盤・駒の絵の置き場所の計算と見た目(コネクトフォー・ヘックス・ウサギと猟犬など。将棋・チェス・碁などでは、立体の盤が使えない時の盤と、スマホの将棋の持ち駒) |
| `boards/basic.js` | 将棋・5五将棋・リバーシ・コネクトフォー |
| `boards/fix.js` | ヘックス・ドット&ボックス・ウサギと猟犬・ヒット&ブロー・ヨット |
| `boards/fix2.js` | 五目ならべ・碁・ナインメンズモリス・チェッカー・チェス・チャイニーズチェッカー・バックギャモン・ルドー |
| `boards/table.js` | 花札・7ならべ・神経衰弱・ポーカー・ホールデム・ブラックジャック・大富豪・Oh, No! |
| `boards/extra.js` | 麻雀・スピード・ソリティア |
| `boards/life.mjs`(進行)・`boards/t3-life.mjs`(立体の盤)・`life-map.mjs`・`life-models.mjs`・`life-art.mjs`・`life-spin.mjs`・`css/life.css`。規則は `core/games/life.mjs`、中身の表は `core/games/life-data.mjs` | 人生すごろく(2026-12-28 に規則から作り直し) |
| `boards/desk.js`・`css/desk.css`(絵は `assets/cards/`・`assets/desk/`、作る道具は `web/pc-firebase/tools/cards/`) | カードゲームの机・敷物・本物の絵柄の札・配る/出す/集める動き |
| `boards/twelve.js`(規則は `core/games/<id>.mjs`) | 戦争・たこ焼き・ぶたのしっぽ・ババ抜き・ハーツ・ジンラミー・ハゲタカ・ごいた・クアルト・ガイスター・ラミィキューブ・ペグ・ソリティア |
| `boards/mancala.mjs`・`boards/mancala-motion.mjs` | マンカラの木製盤・ガラス石・石配り。画像は `assets/mancala/` |
| `boards/table3d.mjs`(描く道具・カメラ・動き・影)・`boards/t3-ui.js`(つなぎ)・`boards/t3-parts.mjs`(畳・碁笥・石・サイコロなど)・`boards/t3-shogi.mjs`・`t3-chess.mjs`(チェッカーも)・`t3-stones.mjs`(リバーシ・碁・五目・モリス)・`t3-backgammon.mjs`・`t3-quarto.mjs`。素材は `assets/table3d/`、作る道具は `tools/table3d/` | **立体の盤 10 種**(5五将棋は将棋と同じ)(three.js。画面でその場で描く)。WebGL が使えない時・`?no3d` を付けた時は、下の表の平らな盤で描く。盤を直す時は両方を見る |
| `boards/t3-mancala.mjs`・`t3-yacht.mjs`・`t3-ludo.mjs`・`t3-liars.mjs`・`t3-hit.mjs`・`t3-connect.mjs`・`t3-hex.mjs`・`t3-chinese.mjs`・`t3-hare.mjs`・`t3-quoridor.mjs`、サイコロの転がり `dice-sim.mjs`・`t3-dice.mjs`、仕上げの陰と明かり `t3-post.mjs` | 2026-12-29 に足した**立体の盤 10 種**。木の素材と机の板は `tools/table3d/textures.py`(使い方は中の説明)。ウサギと猟犬の彫った駒は `tools/table3d/carve.py` |
| `boards/t3-hand.mjs`(立体)・`boards/hand2d.js`(平らな盤 `?no3d`) | **手つきの部品**(つまむ → 運ぶ → 触れる → 離す、音と印の時刻、もう一度の片づけ)。将棋・5五将棋・チェス・チェッカー・リバーシ・碁・五目・モリスが使う(2027-01-02) |
| `boards/t3-draw.mjs` | **立体の盤の描き方**: 前のコマから変わった所の四角だけを描き直す(2026-12-29、「アニメーションが重すぎ」の直し)。盤を足す・直したら `node tools/table3d/check_partial.cjs <id>` で「変わった所だけ」と「全部」の絵が同じかを確かめる |
| `boards/t3-fine.mjs` | **重ね描き**(チェスだけ。def の `fine: true`): 止まっている間に明かりを変えて何枚も平均し、動く間は駒と影だけを描く。README4AI 2027-01-01 |
| `marks.js`(`MARKS`) | 画面の様子を印(`h-…` のクラス)で付ける。**`.stage`・`.play-screen`・`.tw`・`body` など大きい入れ物に CSS の `:has()` を付けない**(盤の中が 1 つ変わるたびに画面全体を計算・塗り直して重くなる)。代わりにここへ 1 行足す。試験 `tools/tests/test_css_no_big_has.mjs` |
| `boards/fly.js`(`FLY`) | 駒・札を取る/集める/飛ばす動きの共通部品(平らな盤・カード) |
| `boards/nine.js`(規則は `core/games/<id>.mjs`、状態・カーソル・音は twelve.js 経由で委譲) | コヨーテ・スカル・ライアーズダイス・インカの黄金・6ニムト・ブロックス・コリドール・バトルシップ・チンチロリン |
| `boards/roulette.js`(＋ `roulette-motion.mjs`・`core/games/roulette.mjs`) | ルーレット |
| `slide.js` / `bunyo.js` / `pakuris.js` / `mines.js`・`mine-versus.js`・`mine-noguess.js` / `poet-cards.js` / `wolf.js` | スライドパズル / ぶにょぶにょ / パクリス / マインスイーパー / 坊主めくり / 人狼 |
| `falling-match.js`(対戦・先取・並び)・`falling-fx.js`(光・音・ぷよの描き方)・`css/falling.css` | ぶにょぶにょ・パクリス共通(規則の試験: `tools/tests/test_falling_rules.mjs`) |
| `munage.js`・`munage-art.js`・`munage-scene.js`・`munage-audio.js`(＋ `css/munage*.css`。見本は `docs/mockups/munage/`) | 胸毛絶体絶命(盤/規則/CPU・人物・人間大砲・音の順) |

(`ORDER` は `js/app.js` 34 行目。ゲームを足したらここと上の表を直す)

**発電所シミュレータの Windows アプリ版**(`windows/power-sim/`): `web/power-sim/` をそのまま読む Electron の入れ物。中身を直すのはブラウザ版の方。作り方は `windows/power-sim/README.md`。

**あそび箱の Windows アプリ版**(`windows/asobibako/`、Electron)と **Android アプリ**(`android/`): どちらも `web/pc-firebase/` をそのまま入れる入れ物。中身を直すのは Web 版の方。作り方はそれぞれの `README.md`。`index.html` の `<title>` と `<script defer src="pwa.js">`、`#ld`、保存の鍵 `asobi30pc` を変える時は、この 2 つも見る。

**鉄道の運転指令シミュレータ**(`web/rail-sim/`。2026-12-24〜): `web/rail-sim/README.md` だけを読めば直せる。列車の絵・3D は作らない。パソコン専用(スマホは考えない)。公開: https://mitsuhira1.github.io/Web_app/rail-sim/

## 6. 守ること
- **規則を勝手に変えない**。ほかの版と一緒に遊ぶ時に、同じ手から同じ局面になる必要がある。
- `web/pc/`(旧 PC 版)・Android 版のリポジトリは変えない。`Windows-Projects` も今は触らない。
- 個人の情報(メールアドレスなど)をファイル・コミット・外のサービスに入れない。
- ユーザーとのやりとりは日本語。直したこと・変えたファイル・確かめたこと/確かめていないことを分けて書く。返事の最後に「次にやること」を番号つきで短く。
- 画面を大きく変える時は、先に見本を見せて了承を得る。
- **左上の戻る・右の側板・左下の設定(歯車)は全ゲーム共通**。新しいゲームも作り直さず、盤(`#boardwrap`)だけを描く。見本も PC 版の実際の対局画面の中で作る。詳しくは `CLAUDE.md` の「全ゲーム共通の画面部品」。
- 見た目を直す時は、**盤面の表示部分の大きさをできるだけ変えず**、中の部品(札・駒・枠)の大きさや並びで直す。空き枠は札・駒と同じ大きさに。詳しくは `CLAUDE.md` の「見た目を直す時の基本方針」。

## 7. 試す(コマンドだけ)
```bash
python3 -m http.server -d web 8400        # http://localhost:8400/pc-firebase/
node tools/tests/test_extra_12_games.mjs  # 追加 12 ゲームの規則
node tools/tests/test_roulette_core.mjs   # ルーレット
# ほかの試験と使い方: tools/tests/README.md
```

## 8. このファイルの直し方
- 方針・ファイルの場所・ゲームが変わった時だけ直す。短く保つ(150 行を超えない)。作業の記録はここに書かず `README4AI…` の 5 章へ。
