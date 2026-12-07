# power-sim — 発電所シミュレータ（GitHub Webアプリ形式）

あそび箱（pc-firebase）と同じ形式の、ビルド工程なし・複数ファイル構成の Web アプリです。
`unified/index.html`（単体ファイル版）をそのまま再構成したもので、機能・盤面は単体版と同一です。

想定の公開先: Web_app リポジトリ（Mitsuhira1/Web_app）の `web/power-sim/` フォルダ（GitHub Pages は `web/` を公開）
→ https://mitsuhira1.github.io/Web_app/power-sim/

## リポジトリへの取り込み手順

1. このフォルダの中身を、リポジトリの `web/power-sim/` フォルダとしてそのまま置く（`.github/workflows/pages.yml` が `web/` を公開するため、URL は `/Web_app/power-sim/` になる）。
2. それだけで GitHub Pages で公開される。ビルド・変換は不要。
3. パスはすべて相対パス（`css/…`、`js/…`、`fonts/…`、`../js/plants/…`）なので、サブパス配信でも壊れない。

※ Web_app リポジトリへのコミット・プッシュは、ユーザーの許可を得てから行うこと（従来の取り決め）。

## フォルダ構成

```
web/power-sim/
  index.html              トップメニュー画面（教官卓型: 全6機選択・系統プレビュー・初期条件・起動設定・号機別運転マニュアル・マルチプレイロビー）
  rbmk.html               1号機 RBMK-1000 盤面（主操作盤・炉心/燃料・給水/復水・タービン/復水器・系統図・記録/保守・保存/読込・トラブル・マルチプレイ）
  icon.svg                アプリアイコン正本 SVG（くすんだ緑グレー×黄色トレフォイル・シンプル構成、ファビコン用）
  icon-192.png / icon-512.png  ホーム画面・PWA 用 PNG アイコン（192×192 / 512×512）
  manifest.json           Web アプリマニフェスト（ホーム画面追加・スタンドアロン表示用）
  css/
    font.css              盤面フォント Power Panel Maru v1・銘板フォント Power Panel Meiban v1 の @font-face
    menu.css              トップメニュー画面のスタイル
    manual.css            号機別運転マニュアル（メニュータブ＆盤外モーダル共用）のスタイル
    base.css              共通スタイル
    simshell.css          全プラント共通シェル帯(#simbar)・立体ベベル陰影・押下中(:active)ハイライト
    skin-c.css            スキンC（操作盤風）の変数・固有ルール
    seg.css               7セグメント表示（SVG セグメント描画方式。レンダラ用クラスのみ）
    panel-c.css           1号機の主操作盤だけ: 銘板フォント・角形の照光押しボタン・状態の窓（運転/始動中/停止/故障）・警報窓（6×2）
  fonts/
    PowerPanelMaru-Regular-v1.woff2   盤面フォント通常体（自己ホスト）
    PowerPanelMaru-Bold-v1.woff2      盤面フォント太字（自己ホスト）
    OFL-PowerPanelMaru.txt            ライセンス表記（SIL OFL 1.1、土台 Noto Sans CJK JP）
    PowerPanelMeiban-Regular-v1.woff2 銘板フォント（自作の細い丸ゴシック。1号機の主操作盤の銘板・設備名・照光ボタンの文字だけ）
    OFL-PowerPanelMeiban.txt          ライセンス表記（SIL OFL 1.1、下書き Noto Sans JP Light）
  js/
    firebase-config.js    Firebase Web 設定（このファイルだけ差し替えればプロジェクト変更可）
    seg.js                7セグメント表示レンダラ（SVG セグメント描画方式。DSEG フォント方式は廃止済み）
    manuals.js            号機別運転マニュアル（1号機 RBMK-1000〜6号機 揚水式水力、日英対応・配列拡張方式）
    viewport.js           ビューポート自動フィット・盤外 #simbar 共通補助（マニュアル起動・スマホ表示切替・記録計データ表）
    menu.js               トップメニュー制御（全6機 1〜6号機起動・条件引き継ぎ・マニュアルタブ・日英切替・公開ルーム一覧）
    engine.js             RBMK 本格エンジン（完全冷態停止 IC・故障注入API・sim.ext で補機の影響を受ける・serialize/restoreSimulator）
    rbmk-bop.js           RBMK の炉と分離器以外の系統（燃料の燃焼と交換・給水/復水・復水器・ダンプ・タービン起動と同期・ECCS・停止時冷却・故障と修理・収支）
    rbmk-ui.js            RBMK の増やした画面の表示（燃料の格子・同期検定器・記録計の値の選択・現場報告）
    app.js                画面制御（プラント切替・系統図タブ・倍率・初期条件・警報）
    i18n.js               表示言語切替（日本語／English、設定は localStorage の pps-lang）
    trouble.js            トラブル対応システム本体（core/trouble.js と同一）
    trouble-ui.js         トラブル起動ドライバ（メニュー起動設定からの URL パラメータ専用・盤面内 UI なし）
    panel-click.js        1号機の主操作盤の押ボタンの音（#main-c の data-click-src に実録のクリック音のファイルを書いた時だけ鳴る）
    multiplayer.js        マルチプレイ基盤（ホスト権威型。設計は docs/DESIGN-multiplayer.md）
    plants/               他プラント 5 種の本格エンジン（core/ 版と同一。全種で完全冷態停止からの立ち上げに対応）
      engine-pwr.js / engine-bwr.js / engine-steam.js / engine-gtcc.js / engine-hydro.js
  pwr/ bwr/ steam/ gtcc/ hydro/
    index.html            各プラント（2〜6号機）の C 盤面＋系統図タブ（各本格エンジン結線済み・盤外 #simbar・日英切替・初期条件切替・メニュー復帰）
    REFERENCES.md         各プラント盤面の参考資料メモ
  docs/
    MANUAL.md             全6機（1号機〜6号機）号機別運転マニュアル（Markdown リファレンス版）
    manual-rbmk.pdf       1号機 RBMK-1000 運転技術規程 PDF（全12頁・図解/実波形/アーカイブ規程様式）
    manual-pwr.pdf        2号機 PWR 4ループ 運転技術規程 PDF（全12頁・断面図/P&ID/実波形付）
    manual-bwr.pdf        3号機 BWR-5/6 運転技術規程 PDF（全12頁・断面図/P&ID/実波形付）
    manual-steam.pdf      4号機 汽力火力 600MW 運転技術規程 PDF（全12頁・断面図/P&ID/実波形付）
    manual-gtcc.pdf       5号機 GTCC M701JAC 運転技術規程 PDF（全12頁・断面図/P&ID/実波形付）
    manual-hydro.pdf      6号機 揚水式水力 1932MW 運転技術規程 PDF（全12頁・断面図/P&ID/実波形付）
    DESIGN-multiplayer.md マルチプレイ設計書
    DESIGN-trouble.md     トラブル対応システム設計書
  database-rules.json     Firebase Realtime Database 本番用セキュリティルール
```

## Firebase について

- 発電所シミュレータ専用の Firebase プロジェクト（`elecsim-921c5`、Spark 無料プラン・`asia-southeast1`）を使用する。Web 設定は `js/firebase-config.js` に分離してある。
- データパスは **`powersim/rooms/{code}`** と公開ルーム最小サマリ **`powersim/publicRooms/{code}`** に分離し、`powersim/rooms` ルートの読取を禁止した本番ルール（`database-rules.json`）で保護する。
- 同期方式はホスト権威型: ホストのブラウザだけがエンジンを回して状態スナップショット（5Hz）を配信し、ゲストは操作コマンドを送る。詳細は `docs/DESIGN-multiplayer.md`。
- Firebase が使えない場合のフォールバックとして、同一ブラウザ内（別タブ・別ウィンドウ）で同期するローカルトランスポートも `multiplayer.js` に内蔵されている。画面上の接続表示で、どちらのトランスポートで接続中かを明示する。

## 収録している機能

- 全6機（1号機 RBMK-1000 / 2号機 PWR 4ループ / 3号機 BWR-5/6 / 4号機 汽力火力 600MW / 5号機 GTCC M701JAC / 6号機 揚水式水力 1932MW）の切替・起動（言語設定 `pps-lang`・模擬速度を維持して遷移）
- 号機別運転マニュアル（メニューの「運転マニュアル」タブ、全号機 `#simbar` の「マニュアル」ボタン、各号機 12 頁完全図解 PDF `docs/manual-*.pdf`、および `docs/MANUAL.md`。日英対応・7号機以降の追加を想定した配列構成）
- 系統図タブ（全プラント共通。値はライブ更新、RBMK は機器クリックでフェースプレート操作）
- 表示言語の日本語／English 切替（設定から。localStorage `pps-lang` で全プラント共通保存）
- 初期条件切替（全 6 プラントで完全冷態停止／待機からの立ち上げ起動を含む全 IC に対応）
- 盤外シミュレータ帯 `#simbar`（メニュー復帰・号機表示・模擬速度 `停止／×1／×5／×20`・マニュアル・設定・マルチプレイを物理操作盤から分離）
- ビューポート自動フィット（`viewport.js` により大画面でも余白を最小化）＋ 立体ベベル陰影・押下中(`:active`)発光フィードバック
- トラブル発生モード（初期の起動設定で「なし／ランダム＋難易度／シナリオ」を選択。盤面内にはトラブル表示を置かない）・マルチプレイ（1号機 RBMK）
- 1号機 RBMK: 燃料の燃焼と運転中の燃料交換・ポンプの弁の順番・給水と復水の流れ・タービンの起動から系統並列まで・ECCS・停止時冷却・故障と修理・収支・保存/読込（元の作品との比べ合わせは `docs/COMPARE-original-rbmk.md`）

## 未完の区切り（正直な現状）

- **7セグメント表示**: SVG セグメント描画方式へ差し替え・縦棒比率を最適化済み（2026-12-06）。小数点は独立セルの丸ドット、消灯セグメントは薄いゴーストで描画する。`js/seg.js`＋`css/seg.css` が正本。
- **盤面フォント**: `Power Panel Maru v1`（SIL OFL 1.1）を自己ホストで全 6 プラントへ適用済み（2026-12-05）。
- **ボタンと表示を一目で分けた**（2026-12-06）: 1号機の主操作盤とメニューで、押せる物は「出っ張った黒い枠に色のキャップ・字はキャップに書く・動いている/選んでいる時は光る」照光式押しボタン、表示は盤に埋め込んだ窓・ランプにした（`css/panel-c.css`・`css/menu.css`）。警報窓は 6 列 × 2 段。AZ-5 の箱は警報の下（真ん中の列）。見本は `docs/mockups/power-sim-panel-style/`。
- **1号機の主操作盤を実物の工業用制御盤に寄せた**（2026-12-06）: 自作の銘板フォント `Power Panel Meiban v1`（原本・作り方は `tools/font/`）と、角形の照光押ボタン（`css/panel-c.css`）。ボタンの点灯と状態の窓（運転/始動中/停止/故障）は押した時ではなく、シミュレータの状態から毎フレーム決める（`js/app.js` の `panelLamps`）。押した時の音は実録のファイルを置くまで鳴らない（`js/panel-click.js`）。
- **他プラント 5 種の盤面結線＆完全冷態起動**: `pwr/`・`bwr/`・`steam/`・`gtcc/`・`hydro/` を `web/power-sim/` 配下へ取り込み、全 6 エンジンで完全冷態停止／待機から定格出力までの立ち上げ動作を検証済み（2026-12-06）。エンジン未対応の操作はグレーアウト、未モデル計器は消灯表示（`---`）で残している。
- **Firebase 接続設定**: 専用プロジェクト（`elecsim-921c5`）へ切り替え・`publicRooms` 分離・厳格 CSP・`database-rules.json` 作成済み（2026-12-05）。GitHub Pages 公開後の実接続確認と、RBMK 燃料温度基準（920℃／612℃）統一が残件。

## 盤面の確定基準（ファイル分割後も維持）

- 盤面の文字はタグ・ラベル・単位・目盛・警報タグのみ。説明文・注釈・バッジは置かない
- 赤はリミット（計器目盛の赤ゾーン）とトリップ用ランプ専用。装飾に使わない
- 数字は等幅。数値欄と単位欄は固定幅で分離し、値が変わっても位置が動かない
- 押せない操作は消さずにグレーアウトで残す。操作でレイアウトが跳ねない
