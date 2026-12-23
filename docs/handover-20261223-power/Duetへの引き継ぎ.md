# Claude Duet への引き継ぎ(2026-12-23)

発電所シミュレータの不具合を、**123 番から後ろ向きに**直す(7号機 GTHTR300 の 123〜106)。一覧と決まりは、同じフォルダの `不具合の一覧.md`。

## 始め方
1. 公開ブランチ `ccr-efc07031-6exjqs` の最新から、自分のブランチを作る(1〜4・8〜10号機の直しと、4〜7号機の新しい盤が両方入っている)。
2. `CLAUDE.md`(特に「発電所シミュレータの決まり」)と、`README4AI_Claude_Codex_Antigravity.md` の 5 章の先頭の「不具合の一覧」の記録を読む。
3. 6号機に入る前に、`不具合の一覧.md` の「今の担当」を会話A のブランチ `claude/charming-allen-2dggmc` でも見る。

## 1 件の直し方
- 計算 → 盤 → 試験 → 手順書の順。手順書の数字は、直した後の計算で測り直した値にする。
- 試験は号機ごとに 1 本足す。見本は `web/power-sim/tools/test_bn800_faults.js`(4号機)。
- 手順書の原稿は `web/power-sim/tools/manual/gthtr300/`(6号機は `vver1200/`)。組むのは `node tools/manual/build.js gthtr300`、確かめるのは `node tools/test_manual_gthtr300.js`。
- 終わりに `test_layout47_browser.js`・`test_save_load_motors.js`・`test_trouble_plants.js`・`test_scenario.js`・`test_scen710.js`・`test_sbo47.js` も通す。

## 場所
| | 7号機 | 6号機 |
|---|---|---|
| 計算 | `js/plants/engine-gthtr300.js` | `js/plants/engine-vver1200.js` |
| 主操作盤 | `gthtr300/gthtr300-ui.js`・`index.html` | `vver1200/vver1200-ui.js`・`index.html` |
| ほかのタブ | `gthtr300/gthtr300-tabs.js` | `vver1200/vver1200-tabs.js` |
| 系統盤 | `js/np-sysdiag.js`(4〜7号機で共通) | 同じ |

## もう決まっている事
- 崩壊熱(75 番)は 2・4号機と同じ 5 群に替える: 割合/崩壊定数 = 0.03049/0.1274、0.01896/0.002995、0.01205/0.0001938、0.00427/0.00001549、0.00423/0.000000806(合計 0.070)。その号機の計算の中で前の合計を使っている所も合わせる。担当した号機の分だけ直す。
- 4〜7号機で済んでいる物: 警報窓の点滅(`blink` の印。窓の印は消さない)、保存に補機の状態が入る、初期条件を選び直すと補機も戻る。
- 盤の字は今のまま(`css/font.css` の先頭のコメントを直さない)。
- ほかの号機のトリップの条件を写さない。その号機のコードと実機で確かめる。

## ぶつかりやすい所
- 共通の部品(`css/panel-std.css`・`js/panel-std.js`・`js/bop-common.js`・`js/np-sysdiag.js`・`css/np-main.css`・`js/plants/faults.js`)を直した時は、コミットの文に書く。
- 手順書を組むと、新しい字がある時だけ共通の書体 `docs/html/font/proc-*.woff2` が変わる。ブランチを合わせた後に、1 回組み直す。
- `README4AI…md` の 5 章の先頭は両方が書く。ぶつかったら両方を残す。
