# クレジット / Credits

発電所運転シミュレータで使っている音とフォントの出どころの記録(作る人向け)。メニューの「ライセンス」には、作者と使用条件だけの一般的なクレジットを出している(`js/menu.js` の `LIC_SOUNDS`。2026-12-07 ユーザーの指示)。
Record of the sources of the sounds and fonts (for maintainers). The menu's LICENSES tab shows a general credit (authors and licenses).

## 音 / Sounds

警報音(`sound/alarm/`)は計算だけで生成した物で、他の作者の録音は使っていない。「旧」の警報音は `sound/旧警報音/` に残してあり、今は使っていない。
The alarm sounds in `sound/alarm/` are synthesized for this project. "Former" alarm sounds are kept in `sound/旧警報音/` and are no longer used.

中性子の計数音(`js/instr-sound.js`)も計算だけで作った物。
The neutron count audio (`js/instr-sound.js`) is synthesized as well.

どの音も、切り出し・雑音の除去・音量の調整をして使っている。
All sounds have been trimmed, noise-reduced and level-adjusted.

| 使う所 / Used for | クレジット / Credit |
|---|---|
| 押しボタン / Push buttons | "Mechanical switch (latch) 03" by xkeril — https://freesound.org/people/xkeril/sounds/815491/ — CC0 1.0 |
| 遮断器 / Circuit breakers | "Circuit Breaker handling noise mechanical rattle.wav" by clgood — https://freesound.org/people/clgood/sounds/454590/ — CC0 1.0 |
| 制御棒・電動の弁 / Control rods, motor valves | "Motors_Linear_Actuator_Table_Lifter" by SoundsofTheMachine — https://freesound.org/people/SoundsofTheMachine/sounds/754342/ — CC0 1.0 |
| 弁が開いて流れる・ポンプの起動・機械室 / Valve flow, pump start, machine room | "mechanical_room_startup" by reg7783 — https://freesound.org/people/reg7783/sounds/725190/ — CC0 1.0 |
| 安全弁が吹く / Safety valve | "steam_safety_valve.wav" by Engineer_815 — https://freesound.org/people/Engineer_815/sounds/493558/ — CC0 1.0 |
| ポンプ・ファン / Pumps and fans | "Cooling tower fan .mp3" by FreqMan — https://freesound.org/people/FreqMan/sounds/19852/ — CC BY 4.0 |
| 旧重い警報 / Former Major alarms | "Alarm signal- Nuclear power plant" by Fredrik Johansson, Sounds of Changes — https://www.soundsofchanges.eu/sound/alarm-signal-nuclear-power-plant/ — CC BY 4.0 |
| 旧重い警報 / Former Major alarms | "Power Plant alarm.WAV" by Rfriend — https://freesound.org/people/Rfriend/sounds/26962/ — Sampling+ 1.0 |
| 旧警報(火災) / Former Alarms (fire) | "FireAlarm.wav" by Engineer_815 — https://freesound.org/people/Engineer_815/sounds/516057/ — CC0 1.0 |
| 旧警報 / Former Alarms | "Bell, Factory, Break.wav" by dnewtonjr — https://freesound.org/people/dnewtonjr/sounds/189782/ — CC0 1.0 |
| 旧警報 / Former Alarms | "Alarm Clock.aif" by jackstrebor — https://freesound.org/people/jackstrebor/sounds/34853/ — Sampling+ 1.0 |
| 注意の音 / Caution beeps | "Warning Beep" by Qvantor — https://freesound.org/people/Qvantor/sounds/882941/ — CC0 1.0 |
| 旧警報音(1号機の核計装の警報。`beep_alarm_01`) / Former caution beeps (unit 1 nuclear instrumentation) | "Alarm 04.wav" by michael_kur95 — https://freesound.org/people/michael_kur95/sounds/255192/ — CC BY 3.0 |
| 旧警報音(1号機の核計装の警報。`pc_beep_01〜05`) / Former caution beeps (unit 1 nuclear instrumentation) | "Computer Beeps and Signals" by Kinoton — https://freesound.org/people/Kinoton/sounds/351257/ — CC0 1.0 |
| 背景の音(変圧器) / Background (transformer) | "Combined heat and power plant (6): transformer" by Museum of Municipal Engineering, Sounds of Changes — https://www.soundsofchanges.eu/sound/combined-heat-and-power-plant-6-transformer/ — CC BY 4.0 |
| 背景の音(給水・浄化) / Background (water treatment) | "Treatment and cleaning water system- Nuclear power plant" by Fredrik Johansson, Sounds of Changes — https://www.soundsofchanges.eu/sound/treatment-and-cleaning-water-system-nuclear-power-plant/ — CC BY 4.0 |
| 背景の音(発電機) / Background (generator) | "Electricity_generator_loop.wav" by beerbelly38 — https://freesound.org/people/beerbelly38/sounds/162146/ — CC BY 4.0 |
| 背景の音(機械) / Background (machinery) | "Industrial Machine Cycle.wav" by iccleste — https://freesound.org/people/iccleste/sounds/260815/ — CC0 1.0 |
| ボイラの点火・燃焼(汽力) / Boiler ignition and combustion (steam) | "20061105Furnace.wav" by daveincamas — https://freesound.org/people/daveincamas/sounds/25034/ — CC BY 4.0 |
| ディーゼル発電機 / Diesel generator(元の WAV 48kHz から切り出し) | "Generator StartUp, Run, Shutdown.wav" by JeffWojo — https://freesound.org/people/JeffWojo/sounds/169940/ — CC0 1.0 |

使用条件 / Licenses:
- CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- CC BY 3.0 — https://creativecommons.org/licenses/by/3.0/
- CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/
- Sampling+ 1.0 — https://creativecommons.org/licenses/sampling+/1.0/

CC0 の音は表示の決まりが無いが、すべての音に作者を書いている。
CC0 sounds need no credit, but every sound is credited anyway.

## フォント / Fonts

| フォント / Font | クレジット / Credit |
|---|---|
| Power Panel Maru | Noto Sans CJK JP を元に作成 / Derived from Noto Sans CJK JP — © 2014–2021 Adobe — SIL Open Font License 1.1 (`fonts/OFL-PowerPanelMaru.txt`) |
| Power Panel Meiban | Noto Sans JP を元に作成 / Derived from Noto Sans JP — © 2014–2021 Adobe — SIL Open Font License 1.1 (`fonts/OFL-PowerPanelMeiban.txt`) |
| PP Screen | BIZ UDGothic を元に作成 / Derived from BIZ UDGothic — © 2022 The BIZ UDGothic Project Authors — SIL Open Font License 1.1 (`fonts/OFL-BIZUDGothic.txt`) |
