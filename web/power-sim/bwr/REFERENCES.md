# REFERENCES — BWR（沸騰水型）見本 調査記録

着手前に「ちゃんとした資料」だけを確認した記録。一般記事・ブログは根拠にしていない。
盤面の文字はタグ・ラベル・単位・目盛・警報タグのみ。説明文・注釈・バッジは置かない。

## 情報源（一次・公式）

1. IAEA ARIS (Advanced Reactors Information System) 刊行物
   「Advanced Large Water Cooled Reactors」IAEA, 2015/2020 — ABWR 章
   - ABWR は GE／東芝／日立と日本の電力会社が共同開発した BWR の改良型
   - 炉内ポンプ（RIP）、微動制御棒駆動機構（FMCRD）、鉄筋コンクリート製格納容器（RCCV）
   - 定格 1,350 MWe 級
   URL: https://aris.iaea.org/Publications/IAEA_WRC_Booklet.pdf

2. IAEA INIS 収録論文「Development and Construction of the First ABWR」
   （IAEA-SM-353-20、柏崎刈羽6・7号機）
   - RIP 10台が従来の外部再循環ポンプ2台＋ジェットポンプを置き換えた経緯
     （＝従来型 BWR は外部再循環ループ＋ジェットポンプ方式）
   - RIP 化で炉心流量と熱出力の変化が速くなった（流量が出力を支配することの裏付け）
   - 3区分 ECCS、デジタル主制御盤
   URL: https://inis.iaea.org/records/6080b-6fw91/files/30020297.pdf

3. GE Hitachi Nuclear Energy 発表資料（IAEA INPRO Dialogue Forum, 2013）
   「Improving the Operational Response of the ABWR」
   - 再循環系：RIP 10台で定格炉心流量の110%以上、1台停止でも定格流量到達
   - 圧力抑制プールのベント配置（ドライウェル→抑制プールで蒸気を凝縮）
   URL: https://nucleus.iaea.org/sites/INPRO/df7/Session%202/Vendor%203/03INPRO_ABWR_Operational_Response_Final.pdf

4. US NRC Technical Training Center「BWR/4 Technology Manual (R-104B)」
   第7章 Reactivity Control Systems（GE 技術マニュアルに基づく NRC 訓練資料）
   - 反応度制御は3系統：原子炉手動制御系（RMCS、制御棒操作）、
     再循環流量制御系（RFC、流量で炉心出力を限られた範囲で制御）、原子炉保護系（RPS、スクラム）
   - 待機液体制御系（SLC）：制御棒と独立にホウ酸水を注入して停止
   URL: https://pbadupws.nrc.gov/docs/ML0228/ML022840049.pdf

5. US NRC Generic Safety Issue 41「BWR Scram Discharge Volume Systems」
   および Issue 80「Control Rod Drive Hydraulic Lines」
   - BWR スクラムは水圧駆動：スクラムアキュムレータの高圧水を駆動ピストン下部へ送り、
     上部をスクラム排出容器（SDV、大気圧）へ抜くことで制御棒を下方から急速挿入する
   - 制御棒駆動（CRD）水圧系・SDV が実在の盤面要素である根拠
   URL: https://www.nrc.gov/sr0933-test2/0241_0006_issue_41_bwr_scram_discharge_volume_systems.html

6. 盤面様式の根拠（既存採用案Cの調査を継承）
   ~/workspace/power-plant-sim/ui-patterns/pattern-c-controlpanel/REFERENCES.md
   - 実制御室写真（Wikimedia Commons、チェルノブイリ各号機制御室・セルシン計近接）
   - 鋼板グレー盤、直角、タグ板、警報窓タイル、横型ストリップ指示計、角形押ボタンの密格子
   - 計器目盛のリミット側の赤ゾーンは実機計器の慣行。赤はリミット表示と
     トリップ／重故障のランプ専用。通常表示・装飾に使わない

## BWR 固有要素と資料の対応

| 盤面要素 | 根拠 |
|---|---|
| 炉心内で直接沸騰し蒸気がそのままタービンへ（直接サイクル、蒸気発生器なし） | 資料1・2（BWR の基本構成） |
| 再循環ポンプ A/B 2ループ（速度＋流量制御弁）、ジェットポンプ | 資料2（従来型は外部再循環＋ジェットポンプ）、資料4（RFC） |
| 流量→ボイド→出力の連鎖、負のボイド係数で自己安定 | 資料4（流量制御が出力制御になる原理）、資料2（流量で熱出力が変わる） |
| 制御棒は炉心下方から挿入、水圧駆動（CRDポンプ、蓄圧器、SDV） | 資料5 |
| 制御棒操作は RMCS（群選択・引抜/挿入）、スクラムは RPS | 資料4 |
| 圧力容器（約7 MPa、飽和蒸気）・気水分離器・乾燥器が容器内上部 | 資料1・2 |
| 格納容器：ドライウェル＋圧力抑制プール（ウェットウェル）、ベント管 | 資料3 |
| 給水ポンプ→容器へ直接戻る単純ループ、復水器 | 資料1（直接サイクルの系統構成） |
| 非常系：RCIC／HPCS／LPCS のタグ、SLC（ホウ酸注入） | 資料4（SLC）、資料2（3区分 ECCS） |
| 主蒸気隔離弁（MSIV）、逃がし安全弁（SRV）→抑制プールへ放出 | 資料3（圧力抑制の考え方） |

## 本見本の型式設定

- 従来型 BWR-5 相当を想定：熱出力 3,293 MWt／電気出力 1,100 MWe、
  原子炉圧力 7.07 MPa、外部再循環ポンプ2ループ＋ジェットポンプ、Mark II 型格納容器
- ABWR（RIP方式）ではなく外部再循環方式を採る理由：再循環ポンプ「速度」の操作が
  盤面の主役になる型式であり、課題指定（ポンプ速度→流量→ボイド→出力）に合うため

## 資料にないため作らなかったもの

- 反応度収支バー、キセノン予測グラフ等の実盤にない表示
- 説明文・操作ガイド・凡例文（実盤に存在しない）
- 装飾色（赤は目盛のリミットゾーンとトリップランプのみ、黄は注意警報のみ）

## 系統盤(配管操作)の弁 — 2026-12-09

- 主蒸気隔離弁(内側・外側 × 4 系統、閉 4 秒。3 系統以上閉でスクラム)・逃がし安全弁(SRV)の手動開・給水ポンプの吸込/吐出弁・給水ライン弁・
  再循環ポンプの吸込/吐出弁・RCIC の蒸気入口弁と注水弁(L2 で自動起動)。L3 でスクラム。
- 構成は U.S. NRC「GE BWR/4 Technology Manual」(R-304B)の主蒸気・給水・再循環・RCIC の章にならった(BWR-5 も同じ構成)。

## 原子炉水位の盤と LED の指示計 — 2026-12-26

YouTube の公式の画像(サムネイル・静止画)だけを見た。動画の本編は見ていない。
- 東京電力「発電所の一員として ～運転員の業務～」 https://www.youtube.com/watch?v=lUmoDwZImYQ 、「6・7号機中央制御室」 https://www.youtube.com/watch?v=ZscFd7ff3-0 : 大型表示盤の原子炉の形の板、広帯域の棒 2 本と L8〜L1・NWL、外側の燃料域の棒 2 本、全制御棒全挿入の灯、APRM などの細い LED の棒、黒い銘板の数字。並びだけを手本にし、色・枠はこの盤のほかの指示計に合わせた(全挿入の灯は入れていない)
- 時事「女川原発の事故想定訓練」 https://www.youtube.com/watch?v=8ZmKH5NQ27k 、女川のシミュレータ室 https://www.youtube.com/watch?v=KcP47obuz0c : 縦形の指示計
- 推定: 棒の素子の数(画像では分かれ目まで見えない)、L3 以下で棒を赤くする扱い。L1 と L2 の差は計算の設定値のまま(実機より小さい)
