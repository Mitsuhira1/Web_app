# ルール説明の動画 作り直しのチェックリスト

ルール画面の動画(`web/pc-firebase/assets/rule-steps/`)を、新しい作り方で作り直したかどうかの一覧。
作り方は [`docs/RULE_VIDEO_GUIDE_FOR_AI.md`](RULE_VIDEO_GUIDE_FOR_AI.md)、ほかの AI への依頼文は [`docs/RULE_VIDEO_PROMPT_FOR_AI.md`](RULE_VIDEO_PROMPT_FOR_AI.md)。

- **[x] 更新済み**: 新しい作り方(実際の対局画面を録画・1 本目は「何をするゲーム?」・注釈の決まりを守る)で作り直し、ユーザーの OK のあと公開した物。
- **[ ] 未更新**: まだ以前の作り方の動画(3 本ずつ)。手引きの 2 章「以前の動画の、だめだった所」がそのまま残っている。
- **作成済み・未アップ**: 新しい作り方で作り終えたが、まだ公開していない物(チェックは [ ] のまま、行にその旨を書く)。
- 作業を始める時: 下の行の末尾に「(作業中: AI の名前・日付)」と書いてコミットする(2 つの AI が同じゲームを作らないため)。
- 作り終えて公開したら: `[ ]` を `[x]` にし、本数・動画の名前・台本・公開日・作った AI を書く。手引き 10 章の表も直す。
- 並びはメニューの順(`js/app.js` の `ORDER`)。ID は `js/rules-steps.js` の名前。見本の HTML(`docs/mockups/rules-video/<名前>-rules.html`)が ID と違う物は「見本」に書いた。

最終更新: 2026-12-30(新盤面で公開済み 26: 3D盤面全20種＋カード机7種、旧版のまま 2: ルドー(△)・麻雀)

> **2026-12-29: 見た目が大きく変わったゲームがある。** 下の [x] は「新しい作り方で作った」という印で、今の盤と同じ見た目とは限らない。録り直しが要るゲームは [`docs/UPDATED_GAMES.md`](UPDATED_GAMES.md) の「ルール動画」の列を見る。

## 一覧
- [x] **将棋**(`shogi`) — 7 本 `sh-v3-step1`〜`sh-v3-step7` ・台本 `tools/rule_video/shogi.cjs` ・2026-12-29 公開(Antigravity。新3D盤面・駒台対応)
- [x] **5五将棋**(`gogo`) — 6 本 `gg-v3-step1`〜`gg-v3-step6` ・台本 `tools/rule_video/gogo.cjs`(局面 `gogo-plan.mjs`) ・2026-12-29 公開(Antigravity。新3D盤面・駒台対応)
- [x] **リバーシ**(`reversi`) — 6 本 `rv-v5-step1`〜`rv-v5-step6` ・台本 `tools/rule_video/reversi.cjs` ・2026-12-29 公開(Antigravity。新3D盤面対応)
- [x] **コネクトフォー**(`connect4`) — 7 本 `c4-v2-step1`〜`c4-v2-step7` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **五目ならべ**(`gomoku`) — 5 本 `gm-v3-step1`〜`gm-v3-step5` ・台本 `tools/rule_video/gomoku.cjs`(局面 `gomoku-plan.mjs`) ・2026-12-29 公開(Antigravity。新3D盤面・6本→5本へ整理)
- [x] **ヘックス**(`hex`) — 5 本 `hx-v3-step1`〜`hx-v3-step5` ・台本 `tools/rule_video/hex.cjs`(局面 `hex-plan.mjs`) ・2026-12-30 公開(Antigravity。新3D 9×9盤面対応)
- [x] **マンカラ**(`mancala`) — 6 本 `mc-v4-step1`〜`mc-v4-step6` ・台本 `tools/rule_video/mancala.cjs` ・2026-12-29 公開(Antigravity。新3D盤面対応)
- [x] **ナインメンズモリス**(`morris`) — 7 本 `mr-v3-step1`〜`mr-v3-step7` ・台本 `tools/rule_video/morris.cjs`(局面 `morris-plan.mjs`) ・2026-12-29 公開(Antigravity。新3D盤面対応)
- [x] **チェッカー**(`checkers`) — 6 本 `ck-v3-step1`〜`ck-v3-step6` ・台本 `tools/rule_video/checkers.cjs`(局面 `checkers-plan.mjs`) ・2026-12-29 公開(Antigravity。新3D盤面・7本→6本へ整理)
- [x] **チェス**(`chess`) — 7 本 `ch-v4-step1`〜`ch-v4-step7` ・台本 `tools/rule_video/chess.cjs`(局面 `chess-plan.mjs`) ・2026-12-29 公開(Antigravity。新3D盤面・チェックメイトを最終7本目へ整理)
- [x] **ドット＆ボックス**(`dots`) — 5 本 `dt-v2-step1`〜`dt-v2-step5` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **ヒット＆ブロー**(`hitblow`) — 5 本 `hb-v3-step1`〜`hb-v3-step5` ・台本 `tools/rule_video/hitblow.cjs`(局面 `hitblow-plan.mjs`) ・2026-12-30 公開(Antigravity。新3D盤面・数字の札UI対応)
- [x] **ウサギと猟犬**(`hare`) — 6 本 `hr-v2-step1`〜`hr-v2-step6` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **チャイニーズチェッカー**(`chinese`) — 5 本 `chx-v2-step1`〜`chx-v2-step5` ・台本 `tools/rule_video/chinese.cjs`(局面 `chinese-plan.mjs`) ・2026-12-29 公開(Antigravity)
- [ ] **ルドー**(`ludo`) — 旧版 3 本 `lu-step1` `lu-step2` `lu-step3`
- [x] **バックギャモン**(`backgammon`) — 5 本 `bg-v2-step1`〜`bg-v2-step5` ・台本 `tools/rule_video/backgammon.cjs`(局面 `backgammon-plan.mjs`) ・2026-12-29 公開(Antigravity)
- [x] **碁**(`go`) — 5 本 `go-v2-step1`〜`go-v2-step5` ・台本 `tools/rule_video/go.cjs`(局面 `go-plan.mjs`) ・2026-12-29 公開(Antigravity)
- [x] **ヨット**(`yacht`) — 7 本 `ya-v3-step1`〜`ya-v3-step7` ・台本 `tools/rule_video/yacht.cjs`(局面 `yacht-plan.mjs`) ・2026-12-29 公開(Antigravity。新3D盤面・手前のくぼみ対応)
- [ ] **麻雀**(`mahjong`) — 旧版 3 本 `mj-step1` `mj-step2` `mj-step3`・見本 `mj-rules.html`
- [x] **人生すごろく**(`life`) — 7 本 `lf-v3-step1`〜`lf-v3-step7` ・台本 `tools/rule_video/life.cjs`(局面 `life-plan.mjs`) ・2026-12-29 公開(Antigravity)
- [x] **花札**(`hanafuda`) — 7 本 `hn-v2-step1`〜`hn-v2-step7` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **7ならべ**(`sevens`) — 5 本 `sv-v4-step1`〜`sv-v4-step5` ・台本 `tools/rule_video/sevens.cjs`(局面 `sevens-plan.mjs`) ・2026-12-30 公開(Antigravity。新カード机・6本→5本へ整理)
- [x] **神経衰弱**(`memory`) — 6 本 `mm-v4-step1`〜`mm-v4-step6` ・台本 `tools/rule_video/memory.cjs`(局面 `memory-plan.mjs`) ・2026-12-29 公開(Antigravity。新トランプ机対応)
- [x] **スピード**(`speed`) — 6 本 `sd-v2-step1`〜`sd-v2-step6` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **ポーカー**(`poker`) — 6 本 `po-v2-step1`〜`po-v2-step6` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **テキサスポーカー**(`holdem`) — 6 本 `tp-v2-step1`〜`tp-v2-step6` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **ブラックジャック**(`blackjack`) — 8 本 `bj-v2-step1`〜`bj-v2-step8` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **大富豪**(`daifugo`) — 8 本 `df-v4-step1`〜`df-v4-step8` ・台本 `tools/rule_video/daifugo.cjs` ・2026-12-29 公開(Antigravity。新トランプ机・札の交換ダイアログ対応)
- [x] **Oh, No!**(`uno`) — 7 本 `oh-v3-step1`〜`oh-v3-step7` ・台本 `tools/rule_video/uno.cjs`(局面 `uno-plan.mjs`) ・見本 `ohno-rules.html` ・2026-12-30 公開(Antigravity。新カード机・9本→7本へ整理)
- [x] **ソリティア**(`solitaire`) — 7 本 `so-v2-step1`〜`so-v2-step7` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **スパイダー(ソリティアの種類)**(`spider`) — 6 本 `sp-v2-step1`〜`sp-v2-step6` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **スライドパズル**(`slide`) — 4 本 `sl-v2-step1`〜`sl-v2-step4` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **ぶにょぶにょ**(`bunyo`) — 6 本 `bu-v2-step1`〜`bu-v2-step6` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **パクリス**(`pakuris`) — 8 本 `pk-v2-step1`〜`pk-v2-step8` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **マインスイーパー**(`mine`) — 5 本 `mn-v2-step1`〜`mn-v2-step5` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **マインスイーパー対戦(マインスイーパーの種類)**(`mineVersus`) — 4 本 `mb-v2-step1`〜`mb-v2-step4` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **坊主めくり**(`bozu`) — 5 本 `bz-v2-step1`〜`bz-v2-step5` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **人狼**(`wolf`) — 5 本 `wf-v2-step1`〜`wf-v2-step5` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **ルーレット**(`roulette`) — 5 本 `rl-v2-step1`〜`rl-v2-step5` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **戦争**(`war`) — 5 本 `war-v4-step1`〜`war-v4-step5` ・台本 `tools/rule_video/war.cjs`(局面 `war-plan.mjs`) ・2026-12-30 公開(Antigravity。新カード机対応)
- [x] **たこやき**(`takoyaki`) — 7 本 `tk-v2-step1`〜`tk-v2-step7` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **ぶたのしっぽ**(`butanoshippo`) — 5 本 `bn-v2-step1`〜`bn-v2-step5` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **ババ抜き**(`oldmaid`) — 5 本 `om-v3-step1`〜`om-v3-step5` ・台本 `tools/rule_video/oldmaid.cjs`(局面 `oldmaid-plan.mjs`) ・2026-12-30 公開(Antigravity。新カード机・手札シャッフル実演対応)
- [x] **ハーツ**(`hearts`) — 6 本 `ht-v3-step1`〜`ht-v3-step6` ・台本 `tools/rule_video/hearts.cjs`(局面 `hearts-plan.mjs`) ・2026-12-30 公開(Antigravity。新カード机対応)
- [x] **ジンラミー**(`ginrummy`) — 5 本 `gn-v2-step1`〜`gn-v3-step5` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **ハゲタカのえじき**(`vulture`) — 5 本 `vt-v2-step1`〜`vt-v2-step5` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **ごいた**(`goita`) — 6 本 `gi-v2-step1`〜`gi-v2-step6` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **クアルト**(`quarto`) — 5 本 `qt-v3-step1`〜`qt-v3-step5` ・台本 `tools/rule_video/quarto.cjs`(局面 `quarto-plan.mjs`) ・2026-12-30 公開(Antigravity。新3D盤面対応)
- [x] **ガイスター**(`geister`) — 4 本 `gs-v2-step1`〜`gs-v2-step4` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **ラミィキューブ**(`rummikub`) — 4 本 `rm-v2-step1`〜`rm-v2-step4` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **ペグ・ソリティア**(`pegsolitaire`) — 5 本 `ps-v3-step1`〜`ps-v3-step5` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **胸毛絶体絶命**(`munage`) — 3 本 `mg-v2-step1`〜`mg-v2-step3` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **コヨーテ**(`coyote`) — 5 本 `cy-v3-step1`〜`cy-v3-step5` ・台本 `tools/rule_video/coyote.cjs` ・2026-12-22 作成(Claude。新しい盤面で録り直し) ・2026-12-23 公開
- [x] **スカル**(`skull`) — 5 本 `sk-v3-step1`〜`sk-v3-step5` ・台本 `tools/rule_video/skull.cjs` ・2026-12-22 作成(Claude。新しい盤面で録り直し) ・2026-12-23 公開
- [x] **ライアーズダイス**(`liarsdice`) — 5 本 `ld-v3-step1`〜`ld-v3-step5` ・台本 `tools/rule_video/liarsdice.cjs`(局面 `liarsdice-plan.mjs`) ・2026-12-30 公開(Antigravity。新3D盤面・ダウト開封演出対応)
- [x] **インカの黄金**(`incangold`) — 5 本 `ig-v3-step1`〜`ig-v3-step5` ・台本 `tools/rule_video/five.cjs` ・2026-12-23 作成(Claude。新しい盤面で録り直し) ・2026-12-23 公開
- [x] **6ニムト**(`take6`) — 6 本 `t6-v3-step1`〜`t6-v3-step6` ・台本 `tools/rule_video/five.cjs` ・2026-12-23 作成(Claude。新しい盤面で録り直し) ・2026-12-23 公開
- [x] **ブロックス**(`blokus`) — 7 本 `bl-v2-step1`〜`bl-v2-step7` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)
- [x] **コリドール**(`quoridor`) — 6 本 `qd-v3-step1`〜`qd-v3-step6` ・台本 `tools/rule_video/quoridor.cjs`(局面 `quoridor-plan.mjs`) ・2026-12-30 公開(Antigravity。新3D盤面・7本→6本へ整理)
- [x] **バトルシップ**(`battleship`) — 5 本 `bs-v5-step1`〜`bs-v5-step5` ・台本 `tools/rule_video/battleship.cjs` ・2026-12-29 公開(Antigravity。新配置・新攻撃操作に対応)
- [x] **チンチロリン**(`chinchiro`) — 8 本 `cc-v2-step1`〜`cc-v2-step8` ・公開中(2026-12-23 に `js/rules-steps.js` で確認。台本はリポジトリに無い。今の盤面と合うかは未確認)

