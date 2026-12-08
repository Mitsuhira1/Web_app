# RBMK-1000「中性子計を見ながらの物理起動」引継ぎ資料(2026-12-08 / Antigravity)

## 0. 状態

| 項目 | 内容 |
|---|---|
| 対象 | `web/power-sim/`(1号機 RBMK-1000) |
| 進捗 | 第1段階 100% 完了 / 全体(第1〜第3段階)約 33% |
| 保存ブランチ | `antigravity/rbmk-physical-startup-stage1-20261208`(基点 `ccr-efc07031-6exjqs` の `3f810b1`) |
| 公開状態 | **GitHub Pages 未反映**。`.github/workflows/pages.yml` は `ccr-efc07031-6exjqs` と `main` への push でのみ動くため、このブランチの push では公開されない |
| 削除したファイル | なし |
| 公開ブランチの取り込み | 2026-12-08 / Claude: `origin/ccr-efc07031-6exjqs` をこのブランチへ取り込んだ(下の 0.1)。全体の進捗は約 35%(第1段階と取り込みが済み、第2段階は 0%) |
| 次の作業 | 第2段階(ユーザーの指示待ち) |

元の指示書は「引き継ぎプロンプト：発電所シミュレータ RBMK-1000『中性子計を見ながらの物理起動』の実装」(第1〜第3段階、厳守事項、受け入れ確認 1〜7)。本資料はその第1段階の成果と、第2・第3段階への申し送り。

---

## 1. 変更ファイル一覧

### 新規(1)
| ファイル | 役割 |
|---|---|
| `web/power-sim/js/nuke-inst.js` | 共通核計装コア `PPNukeInst`(ブラウザ `window.PPNukeInst` / Node `module.exports`)。依存なし。PWR/BWR へ展開可能 |

### 変更(12)
| ファイル | 変更内容 |
|---|---|
| `web/power-sim/js/engine.js` | 制御棒 3 群(`C` 中心群 20% / `A` 40% / `B` 40%)、3 段駆動速度、群選択、累積ステップ、保持、微分棒価値・予測 Δρ、`getState()` に核計装値を追加。旧セーブ互換 |
| `web/power-sim/rbmk.html` | `js/nuke-inst.js` を `js/engine.js` の前に読込。主操作盤に**中性子計 (11-05)** を新設。制御棒 (34-01) に駆動速度・棒群スイッチと微分価値・予測 Δρ。記録計 (42-11) にチャンネル選択 `#mainTrendPick` |
| `web/power-sim/js/app.js` | 旧 `periodEst()` を削除し `PPNukeInst` の inhour 値に置換。LOG FLUX 針、4 連セルシン、記録計 5 チャンネル選択、`drawTrend()` の非有限値の線切り、`rodSpeed`/`rodGroup` 操作・保存・マルチプレイ同期 |
| `web/power-sim/js/rbmk-ui.js` | `TRENDS`/`histPoint` に `logFlux`/`period`/`rodPos`。炉心・燃料タブの `V.flux`/`V.logn` を `PPNukeInst` と同期 |
| `web/power-sim/js/ctl-plants.js` | RBMK 回転スイッチ定義(`rod-grp-all/c/a/b` span 150、`rod-spd-slow/med/fast`) |
| `web/power-sim/css/panel-c.css` | `#main-c` 3 列配分、`#nucPanelC`(1 桁ごと目盛)、`.rodcells` 2 連スイッチ + `.rodworth`、`.selsyn.sy4`、`#mainTrendPick` 折返し、第 3 列の詰め(1280×800 で ECCS 61-01 まで表示)、`html[data-plang="ru"]` の帯計器幅 |
| `web/power-sim/js/seg.js` | `"----"` を 7 セグ横棒として描画(`convertTextNode`) |
| `web/power-sim/js/needle.js` | `SEL` に `.logstrip .mk`(LOG FLUX 針に 2 次遅れの慣性) |
| `web/power-sim/js/i18n.js` | 新規タグの日⇔英(`I18N_REV` にも追加) |
| `web/power-sim/js/i18n-ru.js` | 新規タグの英→露(例: `駆動速度 → ROD SPD → СКОР. РО`) |
| `web/power-sim/js/manuals.js` | 運転マニュアル(日英)に 中性子計 11-05・制御棒 34-01・手動臨界起動手順 |
| `README4AI_Claude_Codex_Antigravity.md` | 5 章先頭に作業記録 |

### 削除・移動した内容
- `app.js` の `periodEst()`(履歴差分による周期推定)を**削除**。inhour 安定周期へ置換。
- 炉心図脇の `周期 T` と SKALA の `反応度` 表示は**中性子計 (11-05) へ統合**(移動)。
- 記録計の固定凡例を、チャンネル選択 `#mainTrendPick` に**置換**。
- ファイルの削除はなし。

---

## 2. 主要 API・仕様

### 2.1 `PPNukeInst`(`js/nuke-inst.js`)
- `solveInhour(rho, groups, genTime)` … 6 群 inhour 式
  $\rho = \omega\Lambda + \sum_i \frac{\omega\beta_i}{\omega+\lambda_i}$ の主根 $\omega_0$ を解く(残差 ≤ 3.1e-16)。負反応度でも有限値。
- `computeMetrics(n, rhoPcm, opt)` → `{ cps, fluxPct, logFlux, logMeterPct, omega, periodS, doublingTimeS, surDpm }`
  - 既定: `LOG_MIN=-7`、`LOG_MAX=+1`、`cpsAtFull=1e8`、`cpsMax=999999`
  - `periodS = 1/ω`、`doublingTimeS = ln2/ω`、`surDpm = 60·ω/ln10`(同じ ω から算出)
- 固定幅フォーマッタ(カンマなし・桁が動かない): `fmtCps` `fmtFluxPct` `fmtLogFlux` `fmtPeriod` `fmtSur` `fmtPcm` `fmtWorth`

### 2.2 `engine.js`
- 定数: `ROD_WEIGHTS = { C:0.20, A:0.40, B:0.40 }`、`ROD_STROKE_CM = 700`、
  `ROD_SPEEDS = { slow:{rate:1/480, step:0.0025}, med:{rate:1/120, step:0.012}, fast:{rate:1/45, step:0.040} }`
- メソッド: `setRodGroup(grp)`(`ALL/C/A/B`)、`setRodSpeed(spd)`、`stepRods(dir, group, speed)`(同方向は `rodTargets` から累積、逆方向は現在位置から即反転)、`holdRods()`、群対応の `commandRods`/`moveRods`、`rodWorthInfo(group, speed)`(棒価値曲線 `rodWorthFrac` + 黒鉛先端 `graphiteTipFrac` から微分価値 pcm/cm と次ステップ予測 `predWithdrawPcm`)
- `getState()` 追加項目: `nuclear`(`computeMetrics` の結果+反応度内訳)、`rodGroups`、`rodGroup`、`rodSpeed`、`rodWorth`
- 警報は既存の `Simulator.prototype._alarm(id, active, msg)` を使用(`ORM_LOW`、`FLOW_LOW` などが既にある)。
- 自動制御 `rodAuto` は `app.js` 側(`rod-auto`/`rod-man` アクション)。

### 2.3 盤面・表示の約束
- 盤面の文字はタグ・ラベル・単位・目盛・警報タグのみ。説明は `manuals.js`。
- 赤はリミット/トリップ専用(LOG FLUX 帯計器の赤帯は `left:87.5%;right:0`)。
- 国際単位・記号(`cps` `dpm` `dec` `pcm` `pcm/cm` `s`、`LOG FLUX`、`LOG N`)は `data-nolang` で翻訳対象外。
- 露語用 CSS は `html[data-plang="ru"]`(`i18n.js` は露語時も `lang="en"` を設定するため `html[lang="ru"]` は効かない)。
- フォント・画面スキン(パターン B/E)は未変更。

### 0.1 公開ブランチの取り込み(2026-12-08 / Claude。ユーザーが案を承認)

- **制御棒の群**: 第1段階の 3 群(中心 C 20%・A 40%・B 40%)と 3 段速度を残した。公開ブランチの 2 群用の `rodGrpMove`・`rodSel` は 1号機から外した。公開ブランチの名前 `selectRodGroup(i)` は残し、中身は `setRodGroup` を呼ぶ(0=全棒・1=A・2=B・3=C、`'C'`/`'A'`/`'B'`/`'ALL'` も可)。
- **公開ブランチの約束はそのまま守る**: 選んだ群だけが動く/群を切り替えると動いている棒は止まる(`setRodGroup` が `holdRods()` を呼ぶ)/「引抜」「挿入」はその向きに棒が動いている間だけ光る(`app.js`。`getState().rodTarget` を足した)/駆動の音。
- **大きさは全号機共通の 2 段に合わせた**: 第1段階の 7 セグ 20px(`panel-c.css` の `.kvg.turb .dig`)はやめて 24px に戻した。セルシンの番号の札は `dialtag`。24px に戻して ECCS の欄が 16px はみ出したので、タービン発電機の欄の主蒸気弁・遮断器の灯を数字の窓の欄から銘板付きの組(`.pps-cells`)へ移した(`rbmk.html`)。
- **言語ごとに字を小さくする CSS は消した**(`panel-c.css` の `html[lang="en"]`・`html[data-plang="ru"]` で始まる 4 行: 中性子計・棒価値の名札、記録計の選択、指示の欄の名前)。代わりに言葉を短くした:
  - `i18n.js`: 親の `data-en="…"`(露は `data-ru="…"`)で、その場所だけ短い言葉にできるようにした。反応度の内訳の「制御棒」は英 RODS・露 СТЕРЖНИ。
  - `i18n-ru.js`: `"FUEL TEMP": "Т ТОПЛ."`(反応度の内訳と指示の欄 27-08 で切れていた)。
- **ほかの見切れ**:
  - 記録・保守タブの記録計は、選べる線が増えて英露で選択の欄が 3 行になり、記録紙が欄の下からはみ出していた。残りの高さに合わせるようにした(`rbmk.html`)。
  - 燃料交換機の状態の灯は、英露で字が切れていた(公開ブランチにも前からあった)。押ボタンと同じく空白の所で 2 行に折り返す(`panel-c.css`)。
- 第1段階の炉心図(128px)は残した。そのほかの公開ブランチの変更はすべて取り込んだ。
- 受け入れ 1 の新しい試験 `tools/test_rbmk_startup.js` を足した(下の 3 章)。

---

## 3. 受け入れ確認の結果

| # | 内容 | 結果 |
|---|---|---|
| 1 | 冷態停止→手動のみで中性子束 4%、オーバーシュート 5% 以下 | **取り込み後も合格**(`node tools/test_rbmk_startup.js`): 主循環ポンプ 4 台を起動してから引抜開始、到達 `t=796 s`、最大 `4.912%`、5 分後 `3.814%`、`ρ=6.9 pcm`、棒 `C=A=B=0.7785`、AZ-5 なし。第1段階のエンジンでも同じ数。※ポンプを回さずに引くと 0.1 MPa で沸騰し、ボイドの正の反応度で出力が跳ねて AZ-5 になる(第1段階のエンジンでも同じ。物理として正しい) / 第1段階の記録: 到達 `t=795 s`、最大 `4.804%`、定常 `3.928%`、最終 `ρ=-6.2 pcm`、棒位置 `C=485.8 / A=560.0 / B=560.0 / 全棒=545.2 cm`、警報 0 |
| 2 | 速すぎる引抜で周期短/起動率高の警報と引抜禁止 | 第2段階で実装予定(インターロック未実装) |
| 3 | 出力 1e-6 で周期・SUR・計数率が有効値 | **取り込み後も合格**: 冷態停止 5 秒後 `cps=13.76`、`flux=1.38e-5%`、`LOG=-6.86`、`T=-81.2 s`、`SUR=-0.32 dpm` / 第1段階の記録: `cps=100`、`flux=0.0001%`、`LOG FLUX=-6.00 dec`、`T=-81.2 s`、`T2=-56.3 s`、`SUR=-0.32 dpm`、`ρ=-3200 pcm`。微分価値の予測と実測の差は 12 組合せ(群 4 × 速度 3)で `0.00〜0.39 pcm` |
| 4 | Xe 蓄積で ECP がずれ 1/M に反映 | 第3段階で実装予定 |
| 5 | 検出器 1 チャンネル故障で偏差警報、残りで継続 | 第2段階で実装予定 |
| 6 | 既存初期条件の回帰 | **取り込み後も合格**: 5 本の試験すべて ok。はみ出しの検査は 1号機 3 大きさ×日英露、2〜6号機 1280×800×日英露で 0 / 第1段階の記録: `tools/test_scenario.js`・`test_faults.js`・`test_bop_rated.js`・`test_bop_ops.js`・`test_bop_coldstart.js` 全 PASS。2〜6号機 エラー 0・はみ出し 0 |
| 7 | 1280×800 全タブ目視 | **取り込み後も合格**: 日英露×7 タブの 21 枚を目で見た。コンソールエラー 0。見つけた見切れ(英 CONTROL RODS・露 ТОПЛИВО ТЕМП・露の記録計の下・燃料交換機の灯)は直して撮り直した / 第1段階の記録: 1号機全 7 タブ+定格+起動中+日英露+1280×1024/1920×1080 を全枚目視。コンソールエラー 0、はみ出し 0、見切れ 0、7 セグの位置ずれ 0.0 px |

確認方法:
```bash
cd web/power-sim
for f in js/*.js; do node --check "$f"; done
node tools/test_scenario.js && node tools/test_faults.js && node tools/test_bop_rated.js \
  && node tools/test_bop_ops.js && node tools/test_bop_coldstart.js && node tools/test_rbmk_startup.js
```
画面確認は Playwright(Chromium、1280×800)で全タブを撮影し、全枚を目視した。

---

## 4. 第2段階への申し送り

1. **3 レンジ核計装**(起動/中間/出力)
   - `nuke-inst.js` に `ranges` 定義(各レンジの下限・上限 [出力比]、表示単位)と `rangeReadings(n)` を追加する。重なり区間では同じ `n` から算出するので指示が一致する。
   - オーバーレンジは上限超えで頭打ち+`OVR` 表示(赤は警報ランプのみ)。
2. **複数チャンネル検出器**
   - チャンネル配列(例: 起動 2ch、中間 2ch、出力 3ch)を `engine.js` に状態として持ち、`getState().nuclear.channels` で出す。
   - 故障モード: `fail_low`/`fail_high`/`stuck`。最大偏差がしきい値を超えると `DET_DEV`、故障で `DET_FAIL`。運転判断は健全チャンネルの中央値を使う(1ch 故障でも継続可)。
   - 故障注入は既存 `test_faults.js` と故障メニューの仕組みに合わせる。
3. **計数統計**
   - 起動レンジのみ、計数時間 τ(1/10/100 s 切替)ごとに Poisson 乱数で計数を作り、表示 = 計数/τ。乱数はシード付き(テストを再現可能にするため)。
   - 計数時間スイッチは制御棒の隣の中性子計ブロック内に置く(タグと単位のみ)。
4. **引抜インターロックと警報**(`_alarm` + 引抜禁止フラグ)
   - `PERIOD_SHORT`(例: T < 20 s で警報、< 10 s で引抜停止)、`SUR_HIGH`(例: > 1 dpm)、`FLUX_HIGH`(レンジ別)、`DET_FAIL`/`DET_DEV`、`ORM_LOW`、`FLOW_LOW`。
   - 禁止中は `stepRods`/`commandRods` の引抜側を無効化し、ボタンは消さずグレーアウト。挿入・保持は常に可能。
   - 受け入れ 2(速い引抜で熱出力が上がる前に警報+禁止)を数値で確認する。

## 5. 第3段階への申し送り

1. **物理起動モード**: 起動前に ECP(臨界予測棒位置)を `rodWorthInfo` の棒価値曲線と現在の Xe・温度反応度から逆算して表示。引抜ごとに計数率から $M = C/C_0$、$1/M$ を記録し、記録計チャンネル `1/M` を追加。予測とのずれが大きいと `ECP_DEV` 警報(保持を促す)。
2. **ホールドポイント**: 各桁と 4% 付近で保持を要求し、周期・SUR 安定まで引抜禁止。自動制御 `rodAuto` は中性子束 4% 到達後のみ投入可(それ未満はスイッチをグレーアウト)。
3. **(可能なら)局所中性子束**: 四分割×上下 2 層の 8 領域、局所自動制御、炉内検出器の応答遅れ。

## 6. 本流への取り込み手順(ユーザーの他作業が落ち着いてから)

```bash
git fetch origin
git checkout ccr-efc07031-6exjqs
git pull --ff-only
git merge --no-ff origin/antigravity/rbmk-physical-startup-stage1-20261208
# 衝突しやすい: README4AI_Claude_Codex_Antigravity.md(5 章先頭)、web/power-sim/js/i18n*.js、sw.js を使う場合はキャッシュ名
git push origin ccr-efc07031-6exjqs   # ← この push で GitHub Pages に公開される
```
取り込み前に、上の確認方法(構文チェック+5 本のテスト+1280×800 目視)をもう一度行うこと。
