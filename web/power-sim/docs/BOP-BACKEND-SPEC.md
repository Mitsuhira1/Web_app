# 発電所シミュレータ 2・3・8〜10号機 拡張バックエンド仕様・他AI引継ぎ書

> **対象**: `web/power-sim/` における 2・3・8〜10号機（PWR / BWR-5 / 汽力火力 / GTCC / 揚水式水力）の中身の仕組み（BOP・核計装・補機・環境対策・安全系・現場報告/修理・収支・インターロック・保存/復元）。  
> **作成日**: 2026-12-13  
> **ステータス**: **2・3・8〜10号機すべてのバックエンド実装および Node 自動物理検証が完了済み**。UI 画面（見本・本番組込）はこの仕様書と承認済み 2号機見本（`web/power-sim/preview/pwr/`）を基準に、担当 AI が各号機へ展開可能。

---

## 1. ファイル構成（すべて本番 `web/power-sim/` 配下・既存本番ページ無影響）

| ファイル | 役割 | 依存 |
| --- | --- | --- |
| `css/field-report.css` | **全号機共通** 現場報告（`61-01`）・修理交換（`61-11`）CSS（1号機 `css/base.css` 抽出） | `css/kaisho.css`（楷書） |
| `js/bop-common.js` | **全号機共通** BOP 基盤（`window.PPBopCommon`）: 現場報告/修理・収支・警報履歴/5分自動巻戻し・インターロック除外盤・蒸気系復水/純水/脱気器/復水器・蒸気タービン昇速/同期・シリアライズ補助 | なし |
| `js/pwr-bop.js` | **2号機 PWR 412型**（3,411 MWt / 1,150 MWe, 1800 rpm）拡張バックエンド（`window.PwrBOP`） | `engine-pwr.js`, `nuke-inst.js` |
| `js/bwr-bop.js` | **3号機 BWR-5 Mark-II**（3,293 MWt / 1,100 MWe, 1800 rpm）拡張バックエンド（`window.BwrBOP`） | `engine-bwr.js`, `bop-common.js`, `nuke-inst.js` |
| `js/steam-bop.js` | **8号機 汽力火力 N600**（600 MW ドラム石炭火力, 3000 rpm）拡張バックエンド（`window.SteamBOP`） | `engine-steam.js`, `bop-common.js` |
| `js/gtcc-bop.js` | **9号機 GTCC M701JAC**（840 MW 1650℃級 1×1一軸, 3000 rpm）拡張バックエンド（`window.GtccBOP`） | `engine-gtcc.js`, `bop-common.js` |
| `js/hydro-bop.js` | **10号機 揚水式水力 奥多々良木型**（1,932 MW 定速4台+可変速DFIM 2台, 360 rpm）拡張バックエンド（`window.HydroBOP`） | `engine-hydro.js`, `bop-common.js` |
| `tools/test_all_bop.js` | 2・3・8〜10号機すべての物理・保護・故障修理・保存復元を検証する統合 Node テスト | Node.js のみ |
| `preview/pwr/` | **ユーザー承認済みの 2号機 UI 見本**（全8タブ・標準部品統一・空白ゼロの参照実装） | `js/pwr-bop.js` と同仕様 |

---

## 2. 全号機統一 API 契約（1号機 `rbmk-bop.js` 準拠）

各号機モジュールはブラウザ（`window.<Unit>BOP`）および Node（`module.exports`）の両対応で、以下の統一インターフェースを提供する:

- **静的定数**: `PLANT_ID`, `EQUIP`（機器ID→日本語名）, `REPAIR_LIST`（修理窓 ID 配列）, `REPAIR_T`（修理秒）, `BYP_DEF`（インターロック盤 `65-01` 配列: `{k, ja, sub, en, subEn}`）, `ALARM_DEF`（16窓警報定義: `{id, ja, en}`）。
- **生成**: `new <Unit>BOP(sim, icId, { malfunctions: false })`
- **ステップ更新**: `const bs = bop.step(dtReal, timeScale)` → 内部で `sim.step(...)` と BOP 全系統を進め、`getState()` を返す。
- **状態取得**: `const bs = bop.getState()`
  - 共通フィールド: `t`, `icId`, `core`（元エンジンの `getState()`）, `alarms`（16窓 `{id,ja,en,lv}`）, `alarmHist`（最大80件）, `byp`（除外マップ）, `broken`, `reports`（最大12行・`st: 'new'|'fixing'|'done'`）, `money`（千円単位: `sales/fuel/chem/repair/bal`）, `malfunctions`, `snapshots`（5分間隔・最大12件）, `msgs`
- **操作実行**: `const res = bop.act(actionStr)` → 成功 `true`、インターロック等による拒否時は日本語メッセージ文字列を返す（そのまま `dcs-r3` 通知欄へ表示可）。
  - 全号機共通アクション: `byp-<k>-on` / `byp-<k>-off`、`work-req-<id>`、`rep-open-<eq>`、`mal-toggle`、`loop-lost` / `loop-ok`（2・3・9・10号機）。
- **保存・復元**: `const json = bop.serialize()` / `bop.restore(json)`
- **決定論的故障注入**: `bop.injectMalfunction(eqId, msg)`

---

## 3. 各号機の中身・実機要素と主要アクション一覧

### 2号機 PWR 412型（`js/pwr-bop.js` / `window.PwrBOP` / 推奨8タブ・承認済み見本 `preview/pwr/`）
- **独自系統**: Excore NIS（SR N-31/32・IR N-35/36・PR N-41..44 上下部電離箱・P-6/P-10/P-7・C-1/C-2/C-5・1/M ホウ素臨界予測）、制御棒5群重なり（S/A/B/C/D 228 step）、2ノード軸方向出力偏差 AFD（ΔI）と Xe-135 軸方向振動・DNBR、4ループ個別監視、CVCS 詳細（VCT/BAT/RMWST/オリフィス 45-75-120/脱塩塔 A-B/RCP 1号シール漏えい）、加圧器逃がしタンク PRT/PORV、復水・脱気器・MFP/S-MFP・SG 1/3要素・SGBD、1800 rpm タービン＋2段 MSR＋蒸気ダンプ、ECCS（RWST/サンプ切替・ACC×4・CCW/SW・EDG A/B・6.9kV LOOP）、アニュラス HEPA・主蒸気 N-16・水素再結合。
- **インターロック（12）**: `atrip`, `p6`, `p10`, `rodblk`, `flow`, `cp`, `fp`, `vactrip`, `hold`, `dump`, `sync`, `seal`
- **修理対象（12）**: `seal`, `tube`, `disk`, `vp`, `msr`, `mfw`, `cp`, `ccw`, `edg`, `demin`, `sgbd`, `gen`

### 3号機 BWR-5 Mark-II（`js/bwr-bop.js` / `window.BwrBOP` / 推奨8タブ）
- **推奨タブ**: `主操作盤` / `核計装` / `炉心・再循環` / `給水・復水` / `タービン・オフガス` / `安全系・PCV` / `系統盤` / `記録・保守`
- **独自系統**:
  - `nis`: 4位置モードスイッチ（`mode-shutdown|refuel|startup|run`）、引抜式 SRM×4（`srm-in|out`）、10レンジ IRM（`irm-rng-up|dn`, `irm-auto-on|off`）、流量バイアス APRM×4、SDV 水位/ドレン（`sdv-open|close`）、1/M（`su-on|off|ref|rec`）。
  - `coreMap` / `rwcu`: 出力流量マップ（MELLLA+ 不安定領域での 0.4 Hz 密度波振動を `sim.setTestReactivity` へ連動）・MCPR・MLHGR・ジェットポンプ M比/ΔP、再循環 MG 高低速（`recirc-start|stop|slow|fast-1|2`）、RWCU（`rwcu-start|stop-1|2`, `rwcu-dem-0|1-use|bw`）。
  - 直接サイクル給復水（**脱気器なし**・復水濾過脱塩 CF+CD・LPH/HPH・1/3要素・RFP×3 `rfp-start|stop-1..3`、`hph-off` は `feed.heaterLoss` へ連動）。
  - タービン・MSR・SJAE（`sjae-start|stop-1|2`）・オフガス再結合器（`og-rec-on|off`, `h2Pct > 4%` で隔離）・水素水化学 HWC（`hwc-on|off`, N-16 トレードオフ）・EHC 圧力設定（`ehc-p-up|dn`）。
  - Mark-II 格納容器 `pcv`（D/W 圧・温、サプレッションプール S/P 水温・水位、N2 イナーティング `n2-makeup-on|off`, `pcv-vent-open|close`）、RHR 5モード（`rhr-mode-off|sdc|spc|spray|lpci`, `rhr-start|stop-1|2`）、HPCS/LPCS/RCIC/SLC/ADS（`ads-act|reset`）、RCW/RSW、**3区分 EDG（EDG-A/B + HPCS専用 EDG-H）**（`edg-start|stop-1..3`）、SGTS（`sgts-start|stop|replace`）。
- **インターロック（12）**: `ascram`, `rodblk`, `irmblk`, `rcfast`, `l8trip`, `msivsc`, `cp`, `vactrip`, `hold`, `sync`, `lube`, `ogiso`
- **修理対象（12）**: `sjae`, `ogrec`, `msr`, `rwcu`, `rfp`, `cp`, `rcw`, `edg`, `crd`, `hpcsp`, `sgts`, `gen`

### 8号機 汽力火力 N600 600MW（`js/steam-bop.js` / `window.SteamBOP` / 推奨8タブ）
- **推奨タブ**: `主操作盤` / `運炭・燃焼` / `ボイラ・水質` / `給水・復水` / `タービン・復水器` / `排煙処理 AQCS` / `系統盤` / `記録・保守`
- **独自系統**:
  - `coal`: 運炭コンベア（`conv-on|off`）、微粉炭ミル5基＋バンカ（`mill-start|stop-1..5`, 出口温 >85℃ 発火保護）、PAF/FDF/IDF（`paf-start|stop-1|2`, `fdf|idf-start|stop-A|B`）、バランスドラフト炉内圧（`-50 Pa`、正圧パフ/負圧インプロージョン MFT）、ユングストローム GAH（`gah-start|stop-1|2`, `gah-soot`、NH3 スリップ過多で酸性硫安閉塞）、油点火バーナ（`oil-on|off`）、CO 監視。
  - `boiler`: 過熱/再熱減温スプレイ（`spray-auto|man`, `sh|rh-spray-up|dn` → `sim.setSprayFlow`）、炉壁/過熱器スートブロワ（`soot-wall|conv` → コア `sim.fouling` 直接清掃）、ボイラ水質（リン酸塩 `po4-on|off`・ヒドラジン `avt-on|off`・連続ブロー `cbd-open|close|up|dn`）。
  - 給復水・脱気器・T-BFP A/B + 起動用 M-BFP C・LPH/HPH・1/3要素（`cwFrac` をコア `setCoolingWater` へ連動）。
  - 3000 rpm タービン＋高低圧バイパス（`byp-auto|man`, `hpb|lpb-up|dn`）＋固定子冷却（`stator-on|off`）。
  - `aqcs`: 脱硝 SCR（`scr-auto|man`, `scr-nh3-up|dn`, NOx ≤ 45 ppm）、電気集塵 ESP 4区画＋灰ホッパ（`esp-field-1..4-on|off`, `ash-evac-on|off`, ばいじん ≤ 10 mg/m³）、湿式石灰石-石膏脱硫 FGD（`fgd-cp-start|stop-1..3`, `fgd-lime-auto|man|up|dn`, `fgd-ox-on|off`, pH 5.45, SOx ≤ 25 ppm）、CEMS 超過ペナルティ。
- **インターロック（12）**: `mft`, `purge`, `flame`, `draft`, `bfp`, `cp`, `vactrip`, `hold`, `sync`, `lube`, `millt`, `aqcs`
- **修理対象（12）**: `mill`, `gah`, `idf`, `fdf`, `bfp`, `cp`, `scr`, `esp`, `fgd`, `soot`, `vp`, `gen`

### 9号機 GTCC M701JAC 840MW（`js/gtcc-bop.js` / `window.GtccBOP` / 推奨8タブ）
- **推奨タブ**: `主操作盤` / `吸気・圧縮機` / `燃焼器・冷却` / `HRSG・排ガス` / `ST・復水器` / `補機・電源` / `系統盤` / `記録・保守`
- **独自系統**:
  - `gt`: 吸気フィルタ差圧＋パルス逆洗（`pulse-clean`）、吸気フォギング（`fog-on|off` → コア `setAmbient` へ連動し夏季出力回復）、着氷防止抽気（`anti-ice-on|off`）、圧縮機水洗浄（`comp-wash-on|off`）、抽気弁（`bleed-auto|open|closed`）とサージ余裕、燃料ガス加熱器 FGH（`fgh-on|off`）、DLN 燃焼モード遷移（`dln-auto|diffusion|pilot_main|premix`、低負荷予混合強制で燃焼振動/LBO トリップ）、M701JAC 固有 TCA 冷却空気冷却器（`tca-on|off`）＋1段動翼メタル温度（>945℃ トリップ）＋等価運転時間 EOH。
  - `hrsg`: HP/IP/LP 3圧ドラム水位・再熱温度・連続ブロー（`cbd-open|close`）・煙突保温ダンパ（`stack-open|close`）・HRSG 脱硝 SCR（`scr-auto|man`, `scr-nh3-up|dn`, NOx ≤ 10 ppm, CO 監視）。
  - `sss` / `aux`: 一軸 SSS クラッチ（`sss-auto|engage|disengage`）、復水脱気型復水器・BFP A/B・SFC 静止形起動装置（`sfc-on|off`）・CCW A/B・ブラックスタート EDG（`edg-start|stop`, `loop-lost|ok`）。
- **インターロック（12）**: `gttrip`, `sttrip`, `purge`, `titlim`, `surge`, `dln`, `hrsglvl`, `vactrip`, `sss`, `sync`, `lube`, `scr`
- **修理対象（12）**: `inletf`, `tca`, `fgh`, `dln`, `sfc`, `bfp`, `cep`, `scr`, `sss`, `vp`, `ccw`, `gen`

### 10号機 揚水式水力 奥多々良木型 1,932MW（`js/hydro-bop.js` / `window.HydroBOP` / 推奨6タブ）
- **推奨タブ（実機構造に即した6タブ構成・無駄詰め禁止）**: `主操作盤` / `水路・調整池` / `ポンプ水車 (6台)` / `地下補機・500kV GIS` / `系統盤` / `記録・保守`
- **独自系統**:
  - `waterway`: 上下調整池（自然流入 `inflow-<N>`・自動/手動洪水吐 `spill-auto|up|dn`）・取水口ゲート（`intake-open|close`）・除塵スクリーン差圧（`rack-clean`）・3条水圧鉄管流速/水圧・上部サージタンク2次質量振動（`surgeLevelM`, 負荷遮断に連動）。
  - `units[0..5]`: **定速4台（U1〜4, 303 MW）＋可変速 DFIM 2台（U5〜6, 360 MW, ±8%すべりで揚水入力調整 `dfim-5|6-up|dn`）**。各号機ごとのバイパス均圧弁（`unit-<n>-byp-open|close`）・球形入口弁（`unit-<n>-iv-open|close`, `presseq` インターロック）・水面押下げ給気（`unit-<n>-air-on|off`）・相回転切替 DS・スラスト/ガイド軸受温・調相運転（`unit-<n>-gen|pump|condenser|stop`）・揚水始動方式（`start-sfc|b2b`）。
  - `aux` / `grid`: 4.0 MPa 圧油装置 OPU（`opu-start|stop-1|2`）・0.70 MPa 圧縮空気槽（`cmp-start|stop-1|2`）・軸受冷却水 CW・地下発電所湧水排水サンプ（`sump-auto|man|start|stop-1|2`）・ブラックスタート EDG・500 kV GIS 2回線（`line-1|2-close|open`）・AFC・時間帯別電力単価（`tariff-peak|mid|offpeak`: 24 / 13 / 6.5 千円/MWh の揚水裁定収支）。
- **インターロック（10）**: `overspd`, `surge`, `presseq`, `depress`, `brgt`, `opulo`, `airlo`, `sync`, `cav`, `sump`
- **修理対象（10）**: `opu`, `cmp`, `sfc`, `dfim`, `cw`, `sump`, `iv`, `brg`, `avr`, `gis`

---

## 4. UI 展開時に必ず守るユーザー指示（他 AI 向け厳守事項）

1. **独自計器・独自ボタンを絶対に作らない**: 全サブタブに `class="pps-scope"` を付与し、既存標準部品のみで構成する（`edgemeter.js` `.strip` 帯指示計・`PPDial` 丸計器・`PPSMA` 縦形調節計/設定器・`PPCtl.sel` ロータリー切替・`PPCtl.guard/mate` カバー付停止・`PPCtl.pistol` ピストル遮断器・`.pps-cells` 40×40 照光押ボタン・`.ind.sq` 窓・`PPMimic` 模式板・1号機と同仕様の多軸目盛付き `drawTrend` 記録紙）。
2. **現場報告 (`61-01`)・修理交換 (`61-11`) は全号機共通スタイル**: `css/field-report.css` + `css/kaisho.css` を読み込み、1号機と完全同一の DOM/見た目にする。
3. **空白・無駄を排除する**: 短尺パネルを `flex:1` で引き伸ばさない（`flex:none` で中身詰め、記録計・模式図・帯域図・連絡票のみ `flex:1` で残り高さを活かす）。
4. **Edge 対策・フォント制約**: SVG `<g>` に CSS `drop-shadow` を付けない。銘板フォントに `font-weight:700` を掛けない（`400` + `font-synthesis:none`）。
5. **見本先出し原則**: 3・8〜10号機の UI を本番反映する前に、必ず隔離見本で確認を取る（2号機は `preview/pwr/` で承認済み）。
