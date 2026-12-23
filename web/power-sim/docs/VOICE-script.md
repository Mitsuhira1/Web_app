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

- 日本語: 0 / 41
- 英語: 0 / 41
- ロシア語: 0 / 41

## 台本だけの文(まだ画面では鳴らない)

| ファイル名 | 文 | 使う場面 | 読み方 |
|---|---|---|---|
| ro-135e4080 | 原子炉 スクラム。 | bwr(3号機) 原子炉スクラムの後。まだどの画面・シナリオからも鳴らさない(台本だけ。2026-12-23 ユーザーの指示) | 読み: げんしろ スクラム |
| ro-6be881ca | 全制御棒 全挿入。 | bwr(3号機) スクラムの後、全部の制御棒が入った時 | 読み: ぜんせいぎょぼう ぜんそうにゅう |
| ro-b834eb39 | APRM ダウンスケール。 | bwr(3号機) スクラムの後、APRM の指示が下の端まで下がった時 | 読み: エーピーアールエム ダウンスケール(英語は エイプラム) |

## 日本語(`sound/voice/ja/`)

| ファイル名 | 役 | 文 | 有無 |
|---|---|---|---|
| ro-06c7bdfc | RO | 出力 上昇中、104% を超えました。 |  |
| ro-0adc61b7 | RO | ループ 2 SG 水素 高。 |  |
| ro-0d5141a5 | RO | AZ-5 作動。全制御棒 挿入中。 |  |
| ro-135e4080 | RO | 原子炉 スクラム。 |  |
| ro-14b00929 | RO | АРМ の調節群、挿入方向へ動き続けている。 |  |
| ro-293ef5f8 | RO | 前置冷却器 送風機 もう 1 台 停止。 |  |
| ro-2b589ac8 | RO | 1 次系圧力 13 MPa。低下中。 |  |
| ro-361dda6b | RO | 原子炉 トリップ。 |  |
| ro-43c68c8f | RO | 排気温度 偏差 大。 |  |
| ro-47b47136 | RO | 発電機 同期外れ。遮断器 開放。 |  |
| ro-4f04d022 | RO | ドラム水位 低下中。 |  |
| ro-5b1fc60a | RO | 主循環ポンプ 1 台トリップ。循環流量 低下中。 |  |
| ro-6be881ca | RO | 全制御棒 全挿入。 |  |
| ro-6e77665c | RO | ГЦН-1-2 停止。АП 作動。 |  |
| ro-88891e43 | RO | 出力 102%。平均温度 上昇中。 |  |
| ro-88a233a2 | RO | 発電機 1 台 トリップ。 |  |
| ro-8b190057 | RO | 加圧器逃がし弁 開。指令は閉です。 |  |
| ro-8bea572a | RO | HTP-3 停止。ステップバック。 |  |
| ro-8c8b6fd0 | RO | 主給水 喪失。SG 給水流量 ゼロ。 |  |
| ro-970e4148 | RO | 主循環ポンプ 1 台トリップ。 |  |
| ro-a07095ed | RO | 電動給水ポンプ 自動起動。 |  |
| ro-ac1b14c6 | RO | 主給水ポンプ トリップ。給水流量 低下。 |  |
| ro-ae096e5c | RO | 主給水ポンプ B トリップ。給水流量 低下。 |  |
| ro-b3d76372 | RO | サブクール度 10 K。低下中。 |  |
| ro-b827c314 | RO | 給水温度 低下中。 |  |
| ro-b834eb39 | RO | APRM ダウンスケール。 |  |
| ro-bc7cd54d | RO | ループ 2 SG 隔離 完了。 |  |
| ro-bc9f3571 | RO | SG 水位 低下。 |  |
| ro-c826a773 | RO | 前置冷却器 送風機 2 台 停止。 |  |
| ro-cc474f07 | RO | ГЦН-3 停止。 |  |
| ro-cc9e7284 | RO | 圧縮機 入口温度 40 ℃ 超え。 |  |
| ro-ccfb2a33 | RO | ループ 2 SG 水素 急上昇。 |  |
| ro-cdc08859 | RO | 補助給水 自動起動。 |  |
| ro-d9b9458c | RO | 主循環ポンプ 1 台の流量 低下中。 |  |
| ro-e99a14fc | RO | 出力 102%。 |  |
| ro-f4d67ffd | RO | 給水ポンプ A トリップ。 |  |
| ro-f6b85683 | RO | 出力 103%。 |  |
| ro-f76345a3 | RO | 1 次圧 上昇。 |  |
| ro-f785124e | RO | 炉出口 Na 温度 555 ℃ 超え。 |  |
| ro-f972e482 | RO | ミル 1 台トリップ。 |  |
| ro-fdb4400a | RO | SG 水位 低下中。 |  |

## 英語(`sound/voice/en/`)

| ファイル名 | 役 | 文 | 有無 |
|---|---|---|---|
| ro-06c7bdfc | RO | Power rising, above 104 percent. |  |
| ro-0adc61b7 | RO | Loop 2 SG hydrogen high. |  |
| ro-0d5141a5 | RO | AZ-5 actuated. All rods inserting. |  |
| ro-135e4080 | RO | Reactor scram. |  |
| ro-14b00929 | RO | ARM regulating group keeps moving in. |  |
| ro-293ef5f8 | RO | Another precooler fan stopped. |  |
| ro-2b589ac8 | RO | RCS pressure 13 MPa, decreasing. |  |
| ro-361dda6b | RO | Reactor trip. |  |
| ro-43c68c8f | RO | Exhaust temperature spread high. |  |
| ro-47b47136 | RO | Generator out of step. Breaker open. |  |
| ro-4f04d022 | RO | Drum level decreasing. |  |
| ro-5b1fc60a | RO | One main circulation pump tripped. Loop flow decreasing. |  |
| ro-6be881ca | RO | All rods fully inserted. |  |
| ro-6e77665c | RO | GCN-1-2 tripped. AP actuated. |  |
| ro-88891e43 | RO | Power 102 percent. Average temperature rising. |  |
| ro-88a233a2 | RO | One generating unit tripped. |  |
| ro-8b190057 | RO | PORV open. Commanded closed. |  |
| ro-8bea572a | RO | HTP 3 tripped. Stepback. |  |
| ro-8c8b6fd0 | RO | Loss of main feedwater. SG feed flow zero. |  |
| ro-970e4148 | RO | One main circulation pump tripped. |  |
| ro-a07095ed | RO | Motor-driven feed pump auto-started. |  |
| ro-ac1b14c6 | RO | Main feed pump tripped. Feed flow decreasing. |  |
| ro-ae096e5c | RO | Main feed pump B tripped. Feed flow decreasing. |  |
| ro-b3d76372 | RO | Subcooling 10 K, decreasing. |  |
| ro-b827c314 | RO | Feedwater temperature decreasing. |  |
| ro-b834eb39 | RO | APRM downscale. |  |
| ro-bc7cd54d | RO | Loop 2 SG isolated. |  |
| ro-bc9f3571 | RO | SG level low. |  |
| ro-c826a773 | RO | Two precooler fans stopped. |  |
| ro-cc474f07 | RO | GCN 3 tripped. |  |
| ro-cc9e7284 | RO | Compressor inlet above 40 °C. |  |
| ro-ccfb2a33 | RO | Loop 2 SG hydrogen rising fast. |  |
| ro-cdc08859 | RO | Auxiliary feedwater auto-started. |  |
| ro-d9b9458c | RO | One main circulation pump flow decreasing. |  |
| ro-e99a14fc | RO | Power 102 percent. |  |
| ro-f4d67ffd | RO | Feed pump A tripped. |  |
| ro-f6b85683 | RO | Power 103 percent. |  |
| ro-f76345a3 | RO | Primary pressure rising. |  |
| ro-f785124e | RO | Core outlet sodium above 555 °C. |  |
| ro-f972e482 | RO | One coal mill tripped. |  |
| ro-fdb4400a | RO | SG level decreasing. |  |

## ロシア語(`sound/voice/ru/`)

| ファイル名 | 役 | 文 | 有無 |
|---|---|---|---|
| ro-06c7bdfc | RO | Мощность растёт, выше 104 процентов. |  |
| ro-0adc61b7 | RO | Водород в ПГ-2 высокий. |  |
| ro-0d5141a5 | RO | Сработала АЗ-5. Все стержни вводятся. |  |
| ro-135e4080 | RO | Срабатывание аварийной защиты. |  |
| ro-14b00929 | RO | Регулирующая группа АРМ продолжает погружаться. |  |
| ro-293ef5f8 | RO | Остановился ещё один вентилятор предохладителя. |  |
| ro-2b589ac8 | RO | Давление первого контура 13 МПа, снижается. |  |
| ro-361dda6b | RO | Срабатывание АЗ. |  |
| ro-43c68c8f | RO | Большой разброс температуры выхлопа. |  |
| ro-47b47136 | RO | Генератор выпал из синхронизма. Выключатель отключён. |  |
| ro-4f04d022 | RO | Уровень в барабане снижается. |  |
| ro-5b1fc60a | RO | Отключился ГЦН. Расход КМПЦ снижается. |  |
| ro-6be881ca | RO | Все стержни полностью введены. |  |
| ro-6e77665c | RO | ГЦН-1-2 отключился. Сработала АП. |  |
| ro-88891e43 | RO | Мощность 102 процента. Средняя температура растёт. |  |
| ro-88a233a2 | RO | Отключился гидроагрегат. |  |
| ro-8b190057 | RO | ИПУ КД открыт. Команда — закрыть. |  |
| ro-8bea572a | RO | HTP-3 отключился. Ступенчатое снижение мощности. |  |
| ro-8c8b6fd0 | RO | Потеря основной питательной воды. Расход в ПГ — ноль. |  |
| ro-970e4148 | RO | Отключился ГЦН. |  |
| ro-a07095ed | RO | Резервный ПЭН включился автоматически. |  |
| ro-ac1b14c6 | RO | Питательный насос отключился. Расход питательной воды снижается. |  |
| ro-ae096e5c | RO | Отключился ТПН Б. Расход питательной воды снижается. |  |
| ro-b3d76372 | RO | Недогрев 10 K, снижается. |  |
| ro-b827c314 | RO | Температура питательной воды снижается. |  |
| ro-b834eb39 | RO | АПРМ — ниже шкалы. |  |
| ro-bc7cd54d | RO | ПГ-2 отключён. |  |
| ro-bc9f3571 | RO | Уровень в ПГ низкий. |  |
| ro-c826a773 | RO | Остановились два вентилятора предохладителя. |  |
| ro-cc474f07 | RO | ГЦН-3 отключился. |  |
| ro-cc9e7284 | RO | Температура на входе компрессора выше 40 °C. |  |
| ro-ccfb2a33 | RO | Водород в ПГ-2 быстро растёт. |  |
| ro-cdc08859 | RO | Аварийная питательная вода включилась автоматически. |  |
| ro-d9b9458c | RO | Расход одного ГЦН снижается. |  |
| ro-e99a14fc | RO | Мощность 102 процента. |  |
| ro-f4d67ffd | RO | Отключился ПЭН А. |  |
| ro-f6b85683 | RO | Мощность 103 процента. |  |
| ro-f76345a3 | RO | Давление первого контура растёт. |  |
| ro-f785124e | RO | Температура натрия на выходе из АЗ выше 555 °C. |  |
| ro-f972e482 | RO | Отключилась мельница. |  |
| ro-fdb4400a | RO | Уровень в ПГ снижается. |  |
