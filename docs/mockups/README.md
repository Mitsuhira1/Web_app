# 見本の一覧

ユーザーに見せた見本(画像・動画・作り方の道具)はすべてこのフォルダに置く。新しい見本も、ここのフォルダに入れて、この一覧に 1 行足す。

- 置き場所: `docs/mockups/<ゲーム名>/`(発電所シミュレータは `docs/mockups/power-sim/<見本の名前>/`)。版が増えたら `日付-内容/` のフォルダを中に作る。
- 本番のフォルダ(`web/`)には入れない(公開されないように)。
- 各行の左の名前を押すと、そのフォルダ(または中の説明 README)が開く。
- 一覧の画像(見本を並べた物): [発電所](_index/sheet-1.webp)・[盤面 1](_index/sheet-2.webp)・[盤面 2](_index/sheet-3.webp)・[共通](_index/sheet-4.webp)。見本を足したら作り直す(表から作る道具は無いので、表の絵を 4 列に並べて撮る)。

## 発電所シミュレータ(`power-sim/`)

| 見本 | 日付 | 中身 | どうなったか | 絵 |
|---|---|---|---|---|
| [panel-style](power-sim/panel-style/) | 2026-12-06 | ボタンと表示・警報を一目で分ける盤の見た目(今の形と四角い形) | 四角い形を採用 | <img src="power-sim/panel-style/square-full.png" width="220"> |
| [rbmk-tabs](power-sim/rbmk-tabs/) | 2026-12-06 | 1号機のタブの並べ方(主盤面・炉心・給水・タービン・記録・保存) | 採用して本番の画面に | <img src="power-sim/rbmk-tabs/1-main.png" width="220"> |
| [panel-sample](power-sim/panel-sample/) | 2026-12-07 | 制御盤の刷新(配管操作・弁の四角・調節弁・設定とマニュアルの窓)。案 A/B/C | 案C を採用(系統図・配管操作の元)。画像は無く、見方は README | — |
| [manual-pdf](power-sim/manual-pdf/) | 2026-12-11 | マニュアル PDF の 10 頁目(1号機 冷態起動)の作り直し | PDF は別の AI が作ると決まった。参考に残す | <img src="power-sim/manual-pdf/rbmk-p10-v1.png" width="220"> |
| [interlock](power-sim/interlock/) | 2026-12-11 | インターロック(安全装置)の除外。v1 は新しいタブ、v2 は局所出力タブの空き | v2 を実装(局所出力タブ 65-01) | <img src="power-sim/interlock/ilk-mock-v2.png" width="220"> |

## ゲームの盤面

| 見本 | 日付 | 中身 | どうなったか | 絵 |
|---|---|---|---|---|
| [munage](munage/README.md) | 2026-11-21〜12-02 | 胸毛絶体絶命。盤・人物・人間大砲・カットイン(中に日付ごとのフォルダ) | 実装済み | <img src="munage/board.png" width="220"> |
| [chinchiro-dice](chinchiro-dice/20261127/README.md) | 2026-11-27 | チンチロリンの器とサイコロ | 実装から撮った参照 | <img src="chinchiro-dice/20261127/desktop.png" width="220"> |
| [battleship](battleship/README.md) | 2026-11 | バトルシップ 第 1 版 | 第 2 版へ | <img src="battleship/board.png" width="220"> |
| [battleship-v2](battleship-v2/README.md) | 2026-11-28 | バトルシップ 第 2 版(水しぶき・沈没の動画) | 実装済み | <img src="battleship-v2/board.png" width="220"> |
| [battleship-bgm](battleship-bgm/) | 2026-11 | バトルシップの曲の案(mp3 2 つ) | — | — |
| [liarsdice](liarsdice/README.md) | 2026-11 | ライアーズダイス 第 1 版 | 第 2 版へ | <img src="liarsdice/board.png" width="220"> |
| [liarsdice-v2](liarsdice-v2/README.md) | 2026-11-28 | ライアーズダイス 第 2 版 | 実装済み | <img src="liarsdice-v2/board.png" width="220"> |
| [blokus](blokus/README.md) | 2026-11 | ブロックス | 未実装(コアだけ) | <img src="blokus/board.png" width="220"> |
| [chinchiro](chinchiro/README.md) | 2026-11 | チンチロリン 第 1 版 | 未実装時の見本 | <img src="chinchiro/board.png" width="220"> |
| [coyote](coyote/README.md) | 2026-11 | コヨーテ | 未実装(コアだけ) | <img src="coyote/board.png" width="220"> |
| [incangold](incangold/README.md) | 2026-11 | インカの黄金 | 未実装(コアだけ) | <img src="incangold/board.png" width="220"> |
| [quoridor](quoridor/README.md) | 2026-11 | コリドール | 未実装(コアだけ) | <img src="quoridor/board.png" width="220"> |
| [skull](skull/README.md) | 2026-11 | スカル | 未実装(コアだけ) | <img src="skull/board.png" width="220"> |
| [take6](take6/README.md) | 2026-11 | 6ニムト | 未実装(コアだけ) | <img src="take6/board.png" width="220"> |
| [quarto](quarto/README.md) | 2026-12-03〜04 | クアルトの 3D 盤とアニメ、実装の画面 | 実装済み | <img src="quarto/20261203-3d/sample-pc.png" width="220"> |
| [mancala](mancala/20261204-carved/README.md) | 2026-12-04 | マンカラの木彫りの盤と石を配る動き、実装の画面 | 実装済み | <img src="mancala/20261204-carved/pc.png" width="220"> |
| [mine-pc](mine-pc/README.md) | 2026-11-30 | マインスイーパー PC(暗い・明るい) | — | <img src="mine-pc/pc-dark.png" width="220"> |
| [mine-mobile](mine-mobile/README.md) | 2026-11-30 | マインスイーパー スマホ | — | <img src="mine-mobile/mobile-dark.png" width="220"> |
| [mine-versus-mobile](mine-versus-mobile/README.md) | 2026-11-30 | マインスイーパー対戦 スマホの妨害ボタンの案 | — | <img src="mine-versus-mobile/1-strip.png" width="220"> |
| [pakuris-4p](pakuris-4p/README.md) | — | パクリス 4 人対戦(PC)の並べ方の案 | — | <img src="pakuris-4p/1-me-left.png" width="220"> |
| [ohno-redesign](ohno-redesign/README.md) | 2026-12-03 | Oh, No! の札の作り直し案 | — | <img src="ohno-redesign/plans.png" width="220"> |

## 全ゲーム共通

| 見本 | 日付 | 中身 | どうなったか | 絵 |
|---|---|---|---|---|
| [mobile-redesign](mobile-redesign/README.md) | 2026-11-30 | スマホ版の対局画面の作り直し | — | <img src="mobile-redesign/compare.png" width="220"> |
| [round-result](round-result/README.md) | — | 局(回戦)ごとの結果の画面の案 | — | <img src="round-result/a-common.png" width="220"> |
| [rules-video](rules-video/NOTES.md) | 2026-11-28 | ルール説明の動画の元(ゲームごとの HTML) | 作り方は `tools/rule_video/README.md` | — |
