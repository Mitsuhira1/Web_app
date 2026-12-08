# 訓練シナリオの声の台本(自動で作った物。手で直さない)

`node tools/export_voice_script.js` で作り直す。シナリオの文を変えた・足した時も作り直す(文が変わるとファイル名も変わる)。

## 作り方(Google AI Studio)

1. 1 行ずつ声にして、表の「ファイル名」で保存する(拡張子は .wav・.mp3・.ogg・.m4a のどれでもよい)。
2. `web/power-sim/sound/voice/<言葉>/` に置く(日本語は `ja`、英語は `en`、ロシア語は `ru`)。
3. もう一度 `node tools/export_voice_script.js` を動かす(置いた声の一覧 `sound/voice/index.json` が作り直され、画面がその声を鳴らす)。

- 声は 1 人(`RO` = 運転員(計器・トラブルの読み上げ))。計器の値とトラブルを読み上げるだけ。了解・復唱・当直長の確認は入れない(2026-12-08 ユーザーの指示)。
- 話し方の指示の例: 「発電所の中央制御室。計器の値と異常を読み上げる。落ち着いて、はっきり、少し速めに。感情は込めない。」
- 無い声は字幕だけで進む(全部そろっていなくてもよい)。

## そろっている数

- 日本語: 0 / 21
- 英語: 0 / 21
- ロシア語: 0 / 21

## 日本語(`sound/voice/ja/`)

| ファイル名 | 役 | 文 | 有無 |
|---|---|---|---|
| ro-06c7bdfc | RO | 出力 上昇中、104% を超えました。 |  |
| ro-0d5141a5 | RO | AZ-5 作動。全制御棒 挿入中。 |  |
| ro-2b589ac8 | RO | 1 次系圧力 13 MPa。低下中。 |  |
| ro-361dda6b | RO | 原子炉 トリップ。 |  |
| ro-43c68c8f | RO | 排気温度 偏差 大。 |  |
| ro-4f04d022 | RO | ドラム水位 低下中。 |  |
| ro-5b1fc60a | RO | 主循環ポンプ 1 台トリップ。循環流量 低下中。 |  |
| ro-88891e43 | RO | 出力 102%。平均温度 上昇中。 |  |
| ro-88a233a2 | RO | 発電機 1 台 トリップ。 |  |
| ro-8b190057 | RO | 加圧器逃がし弁 開。指令は閉です。 |  |
| ro-8c8b6fd0 | RO | 主給水 喪失。SG 給水流量 ゼロ。 |  |
| ro-970e4148 | RO | 主循環ポンプ 1 台トリップ。 |  |
| ro-a07095ed | RO | 電動給水ポンプ 自動起動。 |  |
| ro-ae096e5c | RO | 主給水ポンプ B トリップ。給水流量 低下。 |  |
| ro-b3d76372 | RO | サブクール度 10 K。低下中。 |  |
| ro-b827c314 | RO | 給水温度 低下中。 |  |
| ro-cdc08859 | RO | 補助給水 自動起動。 |  |
| ro-f4d67ffd | RO | 給水ポンプ A トリップ。 |  |
| ro-f6b85683 | RO | 出力 103%。 |  |
| ro-f972e482 | RO | ミル 1 台トリップ。 |  |
| ro-fdb4400a | RO | SG 水位 低下中。 |  |

## 英語(`sound/voice/en/`)

| ファイル名 | 役 | 文 | 有無 |
|---|---|---|---|
| ro-06c7bdfc | RO | Power rising, above 104 percent. |  |
| ro-0d5141a5 | RO | AZ-5 actuated. All rods inserting. |  |
| ro-2b589ac8 | RO | RCS pressure 13 MPa, decreasing. |  |
| ro-361dda6b | RO | Reactor trip. |  |
| ro-43c68c8f | RO | Exhaust temperature spread high. |  |
| ro-4f04d022 | RO | Drum level decreasing. |  |
| ro-5b1fc60a | RO | One main circulation pump tripped. Loop flow decreasing. |  |
| ro-88891e43 | RO | Power 102 percent. Average temperature rising. |  |
| ro-88a233a2 | RO | One generating unit tripped. |  |
| ro-8b190057 | RO | PORV open. Commanded closed. |  |
| ro-8c8b6fd0 | RO | Loss of main feedwater. SG feed flow zero. |  |
| ro-970e4148 | RO | One main circulation pump tripped. |  |
| ro-a07095ed | RO | Motor-driven feed pump auto-started. |  |
| ro-ae096e5c | RO | Main feed pump B tripped. Feed flow decreasing. |  |
| ro-b3d76372 | RO | Subcooling 10 K, decreasing. |  |
| ro-b827c314 | RO | Feedwater temperature decreasing. |  |
| ro-cdc08859 | RO | Auxiliary feedwater auto-started. |  |
| ro-f4d67ffd | RO | Feed pump A tripped. |  |
| ro-f6b85683 | RO | Power 103 percent. |  |
| ro-f972e482 | RO | One coal mill tripped. |  |
| ro-fdb4400a | RO | SG level decreasing. |  |

## ロシア語(`sound/voice/ru/`)

| ファイル名 | 役 | 文 | 有無 |
|---|---|---|---|
| ro-06c7bdfc | RO | Мощность растёт, выше 104 процентов. |  |
| ro-0d5141a5 | RO | Сработала АЗ-5. Все стержни вводятся. |  |
| ro-2b589ac8 | RO | Давление первого контура 13 МПа, снижается. |  |
| ro-361dda6b | RO | Срабатывание АЗ. |  |
| ro-43c68c8f | RO | Большой разброс температуры выхлопа. |  |
| ro-4f04d022 | RO | Уровень в барабане снижается. |  |
| ro-5b1fc60a | RO | Отключился ГЦН. Расход КМПЦ снижается. |  |
| ro-88891e43 | RO | Мощность 102 процента. Средняя температура растёт. |  |
| ro-88a233a2 | RO | Отключился гидроагрегат. |  |
| ro-8b190057 | RO | ИПУ КД открыт. Команда — закрыть. |  |
| ro-8c8b6fd0 | RO | Потеря основной питательной воды. Расход в ПГ — ноль. |  |
| ro-970e4148 | RO | Отключился ГЦН. |  |
| ro-a07095ed | RO | Резервный ПЭН включился автоматически. |  |
| ro-ae096e5c | RO | Отключился ТПН Б. Расход питательной воды снижается. |  |
| ro-b3d76372 | RO | Недогрев 10 K, снижается. |  |
| ro-b827c314 | RO | Температура питательной воды снижается. |  |
| ro-cdc08859 | RO | Аварийная питательная вода включилась автоматически. |  |
| ro-f4d67ffd | RO | Отключился ПЭН А. |  |
| ro-f6b85683 | RO | Мощность 103 процента. |  |
| ro-f972e482 | RO | Отключилась мельница. |  |
| ro-fdb4400a | RO | Уровень в ПГ снижается. |  |
