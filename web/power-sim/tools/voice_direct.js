/* 訓練シナリオの声の演出と読み。tools/export_voice_script.js が使う。
 * SCENE: シナリオごとの状況(ja=日本語の声、en=英語・ロシア語の声の話し方に書く)と、雰囲気の種類(MOOD)。シナリオを足したらここにも足す(無ければ止まる)
 * READ : 画面の文 → 声で読む字。読み違える物(数・単位・略号・漢字)だけを書き換える。日本語は全部かく。数字・英字・記号が残っていれば止まる
 * 決まり: 声は計器とトラブルの読み上げだけ。返事・復唱・感情は入れない(2026-12-08 ユーザーの指示) */
'use strict';
const VOICE = 'Charon';
const MOOD = {
  slow: { ja: '静かな緊張。すぐに止まる事故ではないが、放っておくと悪くなる。気づいた値を、落ち着いて正確に伝える。', en: 'Quiet tension. Nothing has tripped yet, but it will get worse if left alone. Calmly and exactly report what the instrument shows.' },
  trip: { ja: '張りつめている。警報が鳴り始めた直後で、全員が盤を見ている。あわてず、要る事だけを短く、すぐ伝える。', en: 'Taut and alert. The alarm has just come in and everyone is looking at the panel. No panic; short, immediate, only what matters.' },
  grave: { ja: '重く、張りつめている。炉心を守れるかどうかの場面。声は低く抑え、1 語も聞き違えられないように言う。', en: 'Grave and tense. The core itself is at stake. Keep the voice low and held back, so that not one word can be misheard.' }
};
const SCENE = {
  'bn800.gcn1-trip': { mood: 'trip', ja: 'ナトリウム冷却の高速炉。定格で運転中に、ナトリウムを回すポンプの 1 台が急に止まり、自動で出力が下がり始めた。続いて、炉の出口の温度が上がっていく。', en: 'A sodium-cooled fast reactor at full power. One of the big sodium pumps has suddenly stopped and the automatics are cutting power. Then the core outlet temperature climbs.' },
  'bn800.sg-leak': { mood: 'slow', ja: 'ナトリウム冷却の高速炉。蒸気発生器の中で、水がナトリウムの側へ漏れ始めた。水素計の値がじわじわ上がり、急に伸び、最後にその蒸気発生器を切り離し終える。', en: 'A sodium-cooled fast reactor. Inside one steam generator, water is leaking into the sodium. The hydrogen reading creeps up, then jumps; at the end that steam generator has been isolated.' },
  'bwr.feed-heater-loss': { mood: 'slow', ja: '沸騰水型の原子炉。定格で運転中に給水を温める機器が外れ、冷たい水が炉に入っている。給水の温度が下がり、少し遅れて出力がじわりと定格を超える。', en: 'A boiling water reactor at full power. A feedwater heater has dropped out and colder water is entering the reactor. Feed temperature falls, and a little later the power creeps above rated.' },
  'candu6.feed-pump-trip': { mood: 'trip', ja: '重水炉。定格で運転中に、蒸気発生器へ水を送るポンプの 1 台が止まった。水位が下がり始め、予備のポンプを動かすまでの時間が無い。', en: 'A heavy-water reactor at full power. One of the pumps feeding the steam generators has tripped. The level starts to fall, and there is little time to start the spare pump.' },
  'candu6.htp-trip': { mood: 'trip', ja: '重水炉。定格で運転中に、炉心を冷やすポンプの 1 台が止まり、出力を一気に下げる装置が働いた。続いて蒸気発生器の水位が低くなる。', en: 'A heavy-water reactor at full power. One of the heat transport pumps has stopped and the control system has stepped the power down. Then the steam generator level goes low.' },
  'common.training-random': { mood: 'trip', ja: '訓練中の中央制御室。何が起きるか知らされていない。平穏だった盤に、突然 1 つの警報が点き、止まった機器の名前をその場で読み上げる。どの行も別の日の、別の出来事。', en: 'A control room during a drill, with no warning of what will fail. A quiet panel, then one alarm lights up, and you read out what has stopped. Each line is a separate event on a separate day.' },
  'gtcc.exhaust-tc-low': { mood: 'slow', ja: 'ガスタービンの発電所。高い負荷で運転中。排気の温度計の 1 本だけが、ほかと食い違ってきた。', en: 'A gas turbine power plant at high load. One exhaust thermocouple has drifted away from all the others.' },
  'gthtr300.precool-fan-loss': { mood: 'slow', ja: 'ヘリウム冷却の高温ガス炉。空気で冷やす前置冷却器の送風機が 2 台止まり、しばらくしてもう 1 台止まった。圧縮機に入るガスの温度が上がっていく。', en: 'A helium-cooled high-temperature reactor. Two fans of the air-cooled precooler have stopped, and after a while one more. The gas entering the compressor is getting hotter.' },
  'pwr.boron-dilution': { mood: 'slow', ja: '加圧水型の原子炉。定格で運転中。だれも操作していないのに、出力と平均温度が少しずつ上がっている。原因はまだ分からない。', en: 'A pressurized water reactor at full power. Nobody has touched anything, yet power and average temperature are slowly rising. The cause is still unknown.' },
  'pwr.mfw-pump-trip': { mood: 'trip', ja: '加圧水型の原子炉。定格で運転中に、蒸気発生器へ水を送る大きなポンプの 1 台が止まり、給水が落ちた。蒸気発生器の水位が下がり始める。', en: 'A pressurized water reactor at full power. One of the two main feed pumps has tripped and feed flow has dropped. The steam generator level begins to fall.' },
  'pwr.porv-stuck-open': { mood: 'grave', ja: '加圧水型の原子炉。給水が全部止まり、原子炉が自動で止まった。その後も圧力が下がり続ける。どこかから冷却水が漏れているが、まだだれも気づいていない。スリーマイル島の事故と同じ流れ。', en: 'A pressurized water reactor. All main feedwater is lost and the reactor has tripped. Even so, the pressure keeps falling. Coolant is escaping somewhere and nobody has realized it yet: the same course as Three Mile Island.' },
  'rbmk.mcp-trip': { mood: 'trip', ja: '黒鉛減速の大型の原子炉。定格で運転中に、炉心へ水を送る大きなポンプが 1 台止まり、もう 1 台の流量も落ち始めた。出力が上がり出し、最後は非常停止で全部の制御棒が入っていく。行が進むほど緊張が高まる。', en: 'A large graphite-moderated reactor at full power. One main circulation pump has stopped, and a second one is losing flow. Power starts to rise, and in the end the emergency shutdown drives in all the rods. Tension builds from line to line.' },
  'steam.bfp-trip-runback-fail': { mood: 'trip', ja: '大型の石炭火力発電所。定格で運転中に、ボイラへ水を送るポンプが 1 台止まった。予備のポンプは動いたが、自動で下がるはずの負荷が下がらず、ドラムの水位が落ちていく。', en: 'A large coal-fired power plant at full load. One boiler feed pump has tripped. The spare pump has started, but the automatic load cut has not come, and the drum level is dropping.' },
  'vver1200.boron-dilution': { mood: 'slow', ja: 'ロシア型の加圧水型の原子炉。定格で運転中。出力がわずかに高く、自動の制御棒が、だれも頼んでいないのに少しずつ入り続けている。', en: 'A Russian-type pressurized water reactor at full power. Power is slightly high, and the automatic control rods keep creeping in although nobody asked for it.' },
  'vver1200.gcn-trip': { mood: 'trip', ja: 'ロシア型の加圧水型の原子炉。定格で運転中に、炉心を冷やす大きなポンプの 1 台が止まり、自動で出力が下がり始めた。続いて一次系の圧力が上がる。', en: 'A Russian-type pressurized water reactor at full power. One of the four large coolant pumps has stopped and the automatics are cutting power. Then the primary pressure rises.' }
};
const style = {
  ja: k => `AUDIO PROFILE: 発電所の中央制御室の運転員
計器の番をして、値と異常を読み上げる係。経験が長く、どんな時もあわてた声を出さない。機械のようではなく、仕事に集中している人の声。

THE SCENE: 発電所の中央制御室。広く静かな部屋に、盤のかすかなうなりだけがある。${SCENE[k].ja}
運転員は盤の前に立ち、計器から目を離さずに、部屋の全員に聞こえるように読み上げる。

DIRECTOR'S NOTES:
- 気持ち: ${MOOD[SCENE[k].mood].ja}驚き・恐れ・あせりは声に出さない。芝居にしない。
- 声: 低めで、よく通る。叫ばない。語りかけず、読み上げる。
- 速さ: 少し速め、一定。「、」で短く、「。」で一拍置く。機器の名前と、起きた事(停止・低下・上昇)を、同じ強さではっきり言う。
- 終わり方: 文の終わりは短く言い切る。伸ばさない。
- 発音: 日本の標準語。1 語ずつ切れた読み方にしない。
- 録音: 雑音・息づかい・警報の音・部屋の響き・音楽を入れない。どの行も同じ大きさ、同じ近さ。
- 行: 書いてある字だけを読む。返事・復唱・言葉の付け足しをしない。行と行の間は黙る。`,
  en: k => en(k, 'neutral General American, as used by professional control room staff'),
  ru: k => en(k, 'native standard Russian (Moscow), as used by staff in a Russian power plant control room. The transcript is Russian; read it as Russian, with natural word stress')
};
const en = (k, accent) => `AUDIO PROFILE: Control room operator at a power plant
The person who watches the instruments and reads out values and faults. Long experience; never sounds flustered, whatever happens. Not a machine: a person fully focused on the job.

THE SCENE: The main control room, large and quiet, with only a faint hum from the panels. ${SCENE[k].en}
The operator stands at the panel, eyes on the instruments, and reads out so that everyone in the room can hear.

DIRECTOR'S NOTES:
- Mood: ${MOOD[SCENE[k].mood].en} Never let surprise, fear or hurry into the voice. No acting.
- Voice: low and clear, carrying without shouting. A readout, not a conversation.
- Pace: slightly brisk and even. A short break at commas, one beat at full stops. Give the equipment name and what happened to it equal weight.
- Endings: short and final. Do not drag the last word.
- Accent: ${accent}.
- Recording: no noise, breaths, alarm sounds, room echo or music. Every line at the same loudness and distance.
- Lines: speak only what is written. No acknowledgements, no repeats, nothing added. Stay silent between lines.`;
const SHORT = { ja: '発電所の中央制御室の運転員が、計器の値と異常を読み上げている。低めでよく通る声。落ち着いて、はっきり、少し速めに、短く言い切る。', en: 'A control room operator at a power plant reading out instrument values and faults. Low, clear, calm voice; slightly brisk; short, final endings. No emotion.' };
const READ = {
  ja: {
    'ГЦН-1-2 停止。АП 作動。': 'ゲーツェーエン、いちのに、停止。アーペー、さどう。',
    '炉出口 Na 温度 555 ℃ 超え。': 'ろでぐち、ナトリウム温度、ごひゃくごじゅうご度、超え。',
    'ループ 2 SG 水素 高。': 'ループツー、エスジー、水素、こう。',
    'ループ 2 SG 水素 急上昇。': 'ループツー、エスジー、水素、急上昇。',
    'ループ 2 SG 隔離 完了。': 'ループツー、エスジー、隔離、完了。',
    '給水温度 低下中。': '給水温度、低下ちゅう。',
    '出力 103%。': '出力、ひゃくさんパーセント。',
    '主給水ポンプ トリップ。給水流量 低下。': 'しゅ給水ポンプ、トリップ。給水流量、低下。',
    'SG 水位 低下中。': 'エスジー水位、低下ちゅう。',
    'HTP-3 停止。ステップバック。': 'エイチティーピー、さん、停止。ステップバック。',
    'SG 水位 低下。': 'エスジー水位、低下。',
    '主循環ポンプ 1 台トリップ。': 'しゅ循環ポンプ、いちだい、トリップ。',
    'ミル 1 台トリップ。': 'ミル、いちだい、トリップ。',
    '発電機 1 台 トリップ。': '発電機、いちだい、トリップ。',
    '発電機 同期外れ。遮断器 開放。': '発電機、同期はずれ。遮断器、開放。',
    '排気温度 偏差 大。': '排気温度、へんさ、だい。',
    '前置冷却器 送風機 2 台 停止。': 'ぜんち冷却器、送風機、にだい、停止。',
    '前置冷却器 送風機 もう 1 台 停止。': 'ぜんち冷却器、送風機、もういちだい、停止。',
    '圧縮機 入口温度 40 ℃ 超え。': '圧縮機、入口温度、よんじゅう度、超え。',
    '出力 102%。平均温度 上昇中。': '出力、ひゃくにパーセント。平均温度、上昇ちゅう。',
    '主給水ポンプ B トリップ。給水流量 低下。': 'しゅ給水ポンプ、ビー、トリップ。給水流量、低下。',
    '主給水 喪失。SG 給水流量 ゼロ。': 'しゅ給水、喪失。エスジー給水流量、ゼロ。',
    '原子炉 トリップ。': '原子炉、トリップ。',
    '補助給水 自動起動。': '補助給水、自動起動。',
    '1 次系圧力 13 MPa。低下中。': 'いちじ系圧力、じゅうさんメガパスカル。低下ちゅう。',
    'サブクール度 10 K。低下中。': 'サブクール度、じゅうケルビン。低下ちゅう。',
    '主循環ポンプ 1 台トリップ。循環流量 低下中。': 'しゅ循環ポンプ、いちだい、トリップ。循環流量、低下ちゅう。',
    '主循環ポンプ 1 台の流量 低下中。': 'しゅ循環ポンプ、いちだいの流量、低下ちゅう。',
    '出力 上昇中、104% を超えました。': '出力、上昇ちゅう。ひゃくよんパーセントを、超えました。',
    'AZ-5 作動。全制御棒 挿入中。': 'エーゼットファイブ、さどう。ぜん制御棒、挿入ちゅう。',
    '給水ポンプ A トリップ。': '給水ポンプ、エー、トリップ。',
    '電動給水ポンプ 自動起動。': '電動給水ポンプ、自動起動。',
    'ドラム水位 低下中。': 'ドラム水位、低下ちゅう。',
    '出力 102%。': '出力、ひゃくにパーセント。',
    'АРМ の調節群、挿入方向へ動き続けている。': 'アーエルエムの調節ぐん、挿入方向へ、動き続けている。',
    'ГЦН-3 停止。': 'ゲーツェーエン、さん、停止。',
    '1 次圧 上昇。': 'いちじ圧、上昇。'
  },
  en: {
    'GCN-1-2 tripped. AP actuated.': 'G C N, one, two, tripped. A P actuated.',
    'Core outlet sodium above 555 °C.': 'Core outlet sodium above five hundred fifty-five degrees Celsius.',
    'Loop 2 SG hydrogen high.': 'Loop two, S G hydrogen high.', 'Loop 2 SG hydrogen rising fast.': 'Loop two, S G hydrogen rising fast.', 'Loop 2 SG isolated.': 'Loop two, S G isolated.',
    'Power 103 percent.': 'Power one hundred three percent.', 'SG level decreasing.': 'S G level decreasing.', 'HTP 3 tripped. Stepback.': 'H T P three tripped. Stepback.', 'SG level low.': 'S G level low.',
    'Compressor inlet above 40 °C.': 'Compressor inlet above forty degrees Celsius.', 'Power 102 percent. Average temperature rising.': 'Power one hundred two percent. Average temperature rising.',
    'Loss of main feedwater. SG feed flow zero.': 'Loss of main feedwater. S G feed flow zero.', 'RCS pressure 13 MPa, decreasing.': 'R C S pressure, thirteen megapascals, decreasing.', 'Subcooling 10 K, decreasing.': 'Subcooling, ten kelvin, decreasing.',
    'Power rising, above 104 percent.': 'Power rising, above one hundred four percent.', 'AZ-5 actuated. All rods inserting.': 'A Z five actuated. All rods inserting.', 'Power 102 percent.': 'Power one hundred two percent.',
    'ARM regulating group keeps moving in.': 'A R M regulating group keeps moving in.', 'GCN 3 tripped.': 'G C N three tripped.', 'Main feed pump B tripped. Feed flow decreasing.': 'Main feed pump B tripped. Feed flow decreasing.'
  },
  ru: {
    'ГЦН-1-2 отключился. Сработала АП.': 'Гэ-цэ-эн один-два отключился. Сработала а-пэ.',
    'Температура натрия на выходе из АЗ выше 555 °C.': 'Температура натрия на выходе из активной зоны выше пятисот пятидесяти пяти градусов.',
    'Водород в ПГ-2 высокий.': 'Водород в пэ-гэ два высокий.', 'Водород в ПГ-2 быстро растёт.': 'Водород в пэ-гэ два быстро растёт.', 'ПГ-2 отключён.': 'Пэ-гэ два отключён.',
    'Мощность 103 процента.': 'Мощность сто три процента.', 'Уровень в ПГ снижается.': 'Уровень в пэ-гэ снижается.', 'Уровень в ПГ низкий.': 'Уровень в пэ-гэ низкий.',
    'HTP-3 отключился. Ступенчатое снижение мощности.': 'Насос эйч-ти-пи три отключился. Ступенчатое снижение мощности.', 'Отключился ГЦН.': 'Отключился гэ-цэ-эн.',
    'Температура на входе компрессора выше 40 °C.': 'Температура на входе компрессора выше сорока градусов.', 'Мощность 102 процента. Средняя температура растёт.': 'Мощность сто два процента. Средняя температура растёт.',
    'Отключился ТПН Б. Расход питательной воды снижается.': 'Отключился тэ-пэ-эн бэ. Расход питательной воды снижается.', 'Потеря основной питательной воды. Расход в ПГ — ноль.': 'Потеря основной питательной воды. Расход в пэ-гэ, ноль.',
    'Срабатывание АЗ.': 'Срабатывание а-зэ.', 'Давление первого контура 13 МПа, снижается.': 'Давление первого контура, тринадцать мегапаскалей, снижается.', 'Недогрев 10 K, снижается.': 'Недогрев, десять кельвинов, снижается.',
    'Отключился ГЦН. Расход КМПЦ снижается.': 'Отключился гэ-цэ-эн. Расход ка-эм-пэ-цэ снижается.', 'Расход одного ГЦН снижается.': 'Расход одного гэ-цэ-эн снижается.', 'Мощность растёт, выше 104 процентов.': 'Мощность растёт, выше ста четырёх процентов.',
    'Сработала АЗ-5. Все стержни вводятся.': 'Сработала а-зэ пять. Все стержни вводятся.', 'Отключился ПЭН А.': 'Отключился пэн а.', 'Резервный ПЭН включился автоматически.': 'Резервный пэн включился автоматически.',
    'Мощность 102 процента.': 'Мощность сто два процента.', 'Регулирующая группа АРМ продолжает погружаться.': 'Регулирующая группа а-эр-эм продолжает погружаться.', 'ГЦН-3 отключился.': 'Гэ-цэ-эн три отключился.'
  }
};
/* そのまま読ませてはいけない字が残っていないか */
const LEFT = { ja: /[A-Za-zА-Яа-яЁё0-9%℃ ]/, en: /[0-9%°]|\b[A-Z]{2,}\b|[А-Яа-я]/, ru: /[0-9%°—]|[А-ЯЁ]{2,}|[A-Za-z]/ };
function read(lg, t) { const r = READ[lg][t] || t; if (LEFT[lg].test(r)) throw new Error('読みを決めていない(' + lg + '): ' + t + ' → tools/voice_direct.js の READ'); return r; }
module.exports = { VOICE, SCENE, SHORT, style, read };
