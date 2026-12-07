# 訓練シナリオの声の台本(自動で作った物。手で直さない)

`node tools/export_voice_script.js` で作り直す。シナリオの文を変えた・足した時も作り直す(文が変わるとファイル名も変わる)。

## 作り方(Google AI Studio)

1. 1 行ずつ声にして、表の「ファイル名」で保存する(拡張子は .wav・.mp3・.ogg・.m4a のどれでもよい)。
2. `web/power-sim/sound/voice/<言葉>/` に置く(日本語は `ja`、英語は `en`、ロシア語は `ru`)。
3. もう一度 `node tools/export_voice_script.js` を動かす(置いた声の一覧 `sound/voice/index.json` が作り直され、画面がその声を鳴らす)。

- 役ごとに同じ声を使う。`RO` = 運転員(報告・復唱)、`SS` = 当直長(指示・確認)。
- 話し方の指示の例: 「原子力発電所の中央制御室。落ち着いて、はっきり、少し速めに報告する。感情は込めない。」
- 無い声は字幕だけで進む(全部そろっていなくてもよい)。

## そろっている数

- 日本語: 0 / 28
- 英語: 0 / 28
- ロシア語: 0 / 28

## 日本語(`sound/voice/ja/`)

| ファイル名 | 役 | 文 | 有無 |
|---|---|---|---|
| ro-06c7bdfc | RO | 出力 上昇中、104% を超えました。 |  |
| ro-3973eab3 | RO | 予備ポンプ 起動、了解。 |  |
| ro-43c68c8f | RO | 排気温度 偏差 大。 |  |
| ro-4bfdb7a3 | RO | 負荷 下げ、了解。 |  |
| ro-4f04d022 | RO | ドラム水位 低下中。 |  |
| ro-5b1fc60a | RO | 主循環ポンプ 1 台トリップ。循環流量 低下中。 |  |
| ro-606217ec | RO | タービン負荷 下げ、了解。 |  |
| ro-6824c5a9 | RO | ホウ酸 注入、了解。 |  |
| ro-88891e43 | RO | 出力 102%。平均温度 上昇中。 |  |
| ro-88a233a2 | RO | 発電機 1 台 トリップ。 |  |
| ro-8b190057 | RO | 加圧器逃がし弁 開。指令は閉です。 |  |
| ro-970e4148 | RO | 主循環ポンプ 1 台トリップ。 |  |
| ro-a07095ed | RO | 電動給水ポンプ 自動起動。 |  |
| ro-a54b03ec | RO | 制御棒 挿入、了解。 |  |
| ro-a8f6ec69 | RO | 制御棒 操作、了解。 |  |
| ro-ab98aa67 | RO | 再循環流量 調整、了解。 |  |
| ro-ae096e5c | RO | 主給水ポンプ B トリップ。給水流量 低下。 |  |
| ro-af879418 | RO | AZ-5 作動。全制御棒 挿入。 |  |
| ro-b503bff9 | RO | 補給 停止、了解。 |  |
| ro-b827c314 | RO | 給水温度 低下中。 |  |
| ro-f4d67ffd | RO | 給水ポンプ A トリップ。 |  |
| ro-f6b85683 | RO | 出力 103%。 |  |
| ro-f972e482 | RO | ミル 1 台トリップ。 |  |
| ro-fdb4400a | RO | SG 水位 低下中。 |  |
| ss-33635904 | SS | 了解。熱電対は点検に回す。 |  |
| ss-38b6fbce | SS | 了解。給水の釣り合いを確認。 |  |
| ss-73c552ff | SS | 了解。出力安定を確認。 |  |
| ss-c4b8de47 | SS | 了解。給水と出力の釣り合いを確認。 |  |

## 英語(`sound/voice/en/`)

| ファイル名 | 役 | 文 | 有無 |
|---|---|---|---|
| ro-06c7bdfc | RO | Power rising, above 104 percent. |  |
| ro-3973eab3 | RO | Starting standby pump. |  |
| ro-43c68c8f | RO | Exhaust temperature spread high. |  |
| ro-4bfdb7a3 | RO | Reducing load. |  |
| ro-4f04d022 | RO | Drum level decreasing. |  |
| ro-5b1fc60a | RO | One main circulation pump tripped. Loop flow decreasing. |  |
| ro-606217ec | RO | Reducing turbine load. |  |
| ro-6824c5a9 | RO | Borating, understood. |  |
| ro-88891e43 | RO | Power 102 percent. Average temperature rising. |  |
| ro-88a233a2 | RO | One generating unit tripped. |  |
| ro-8b190057 | RO | PORV open. Commanded closed. |  |
| ro-970e4148 | RO | One main circulation pump tripped. |  |
| ro-a07095ed | RO | Motor-driven feed pump auto-started. |  |
| ro-a54b03ec | RO | Rods in, understood. |  |
| ro-a8f6ec69 | RO | Moving rods. |  |
| ro-ab98aa67 | RO | Adjusting recirculation flow. |  |
| ro-ae096e5c | RO | Main feed pump B tripped. Feed flow decreasing. |  |
| ro-af879418 | RO | AZ-5 actuated. All rods inserting. |  |
| ro-b503bff9 | RO | Make-up stop, understood. |  |
| ro-b827c314 | RO | Feedwater temperature decreasing. |  |
| ro-f4d67ffd | RO | Feed pump A tripped. |  |
| ro-f6b85683 | RO | Power 103 percent. |  |
| ro-f972e482 | RO | One coal mill tripped. |  |
| ro-fdb4400a | RO | SG level decreasing. |  |
| ss-33635904 | SS | Understood. Thermocouple goes for inspection. |  |
| ss-38b6fbce | SS | Understood. Feed balance confirmed. |  |
| ss-73c552ff | SS | Understood. Power stable. |  |
| ss-c4b8de47 | SS | Understood. Feed and power balanced. |  |

## ロシア語(`sound/voice/ru/`)

| ファイル名 | 役 | 文 | 有無 |
|---|---|---|---|
| ro-06c7bdfc | RO | Мощность растёт, выше 104 процентов. |  |
| ro-3973eab3 | RO | Пуск резервного ГЦН. |  |
| ro-43c68c8f | RO | Большой разброс температуры выхлопа. |  |
| ro-4bfdb7a3 | RO | Снижаю нагрузку. |  |
| ro-4f04d022 | RO | Уровень в барабане снижается. |  |
| ro-5b1fc60a | RO | Отключился ГЦН. Расход КМПЦ снижается. |  |
| ro-606217ec | RO | Снижаю нагрузку турбины. |  |
| ro-6824c5a9 | RO | Борирование, понял. |  |
| ro-88891e43 | RO | Мощность 102 процента. Средняя температура растёт. |  |
| ro-88a233a2 | RO | Отключился гидроагрегат. |  |
| ro-8b190057 | RO | ИПУ КД открыт. Команда — закрыть. |  |
| ro-970e4148 | RO | Отключился ГЦН. |  |
| ro-a07095ed | RO | Резервный ПЭН включился автоматически. |  |
| ro-a54b03ec | RO | Стержни вниз, понял. |  |
| ro-a8f6ec69 | RO | Перемещаю стержни. |  |
| ro-ab98aa67 | RO | Регулирую расход рециркуляции. |  |
| ro-ae096e5c | RO | Отключился ТПН Б. Расход питательной воды снижается. |  |
| ro-af879418 | RO | АЗ-5. Все стержни вниз. |  |
| ro-b503bff9 | RO | Подпитка остановлена, понял. |  |
| ro-b827c314 | RO | Температура питательной воды снижается. |  |
| ro-f4d67ffd | RO | Отключился ПЭН А. |  |
| ro-f6b85683 | RO | Мощность 103 процента. |  |
| ro-f972e482 | RO | Отключилась мельница. |  |
| ro-fdb4400a | RO | Уровень в ПГ снижается. |  |
| ss-33635904 | SS | Принято. Термопару — на проверку. |  |
| ss-38b6fbce | SS | Принято. Баланс питания восстановлен. |  |
| ss-73c552ff | SS | Принято. Мощность стабильна. |  |
| ss-c4b8de47 | SS | Принято. Питание и мощность сбалансированы. |  |
