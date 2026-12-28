/* 運転士の声の台本を作る。node tools/voice_script.js
 * 3 路線の全信号機・全転てつ器・全進路・全列車の文を部品に分け(js/voice.js)、使う部品だけを組にして
 *   docs/voice/script.html(AI Studio を動かす人・AI が見る。手順・声・場面と演出・読む文・コピーのボタン)と docs/voice/jobs.json(同じ物の表。録音を ../../tools/voice/split.py で切り分ける時に使う)を書く。
 * 部品に無い言葉が 1 つでもあれば止まる。文を変えた・路線を足した時は作り直す */
'use strict';
const path = require('path'), Sheet = require('../../../tools/voice/sheet.js'), World = require('../js/world.js'), V = require('../js/voice.js'), OUT = path.join(__dirname, '../docs/voice'), used = {}, bad = new Set(); let n = 0;
const say = (no, s) => { try { const p = V.parts(no, s); if (p) { n++; p.forEach(x => { used[x] = 1; }); } } catch (e) { bad.add(e.message); } };
for (const f of ['layout', 'net-jr', 'net-sanyo']) {
  const L = require('../js/' + f + '.js'), atc = !!L.atc, w = new World(L, { start: 36000, seed: 3, fault: 0 }), S = L.stations, g = w.g, gap = (i, t) => say('1', S[i].name + '—' + S[i + 1].name + '間 ' + t);
  for (const id in g.signals) { say('1', w.sigName(id) + (atc ? ' 手前で停車中です。ATC 停止信号です' : ' 停止現示で停車中です')); say('1', w.sigName(id) + ' を越えて停車します。指示を願います'); }
  for (const k in g.exits) say('1', ' 進路が違います。開通方向 ' + g.exits[k].label + '。停車します'); for (const p in w.il.pt) say('1', w.ptName(p) + 'を割り出しました。停車します');
  w.trips.forEach(p => { say(p.no, '車両故障の表示が出ました。停車して点検します'); p.steps.forEach(s => say('1', (s.s !== undefined ? S[s.s].name + ' ' + w.tk(s.k) : '引上線') + ' 発車時刻です。' + (atc ? '出発の進路が開いていません' : '出発信号機 停止現示です'))); });
  for (let i = 0; i + 1 < S.length; i++) if (L.lanes[i]) { gap(i, '線路に異常ありません'); gap(i, L.rule.site && L.rule.site.body ? L.rule.site.body[1] : '人と接触し停車しました。' + w.lkName(i, w.lkAll(i)) + 'の運転を見合わせてください'); }
  ['車内で急病のお客さまです。次の停車駅で救護を願います', '急病のお客さまの救護を行います。発車を見合わせます', '点検を終わりました。運転を再開します', '応急処置を終わりました。' + (L.rule.limp || 45) + 'キロ以下で運転できます。営業運転は次の折返せる駅までに願います', '架線停電。非常ブレーキで停車します', '駅間で停車中です。車内のお客さまへの案内のため、見込みを願います'].forEach(t => say('1', t));
}
if (bad.size) { console.log('NG ' + [...bad].join(' / ')); process.exit(1); }
for (let i = 1; i < 100; i++) used['#' + i] = 1; for (let i = 1; i < 10; i++) used['#' + i * 100] = used['#' + i * 1000] = 1; V.letters.forEach(c => { used['#' + c] = 1; });   // 臨時列車の番号も読めるように全部
const by = k => Object.keys(used).filter(p => V.kind(p) === k), ord = V.list, sort = l => l.sort((a, b) => ord.indexOf(a) - ord.indexOf(b)), num = by('no').sort((a, b) => (+a.slice(1) || 1e6 + a.charCodeAt(1)) - (+b.slice(1) || 1e6 + b.charCodeAt(1)));
/* 演出。話し方の欄に貼る(読まれない)。年齢・性別は書かない(声の名前で決まる)。無線の雑音は、鳴らす時に付けるので声には入れない */
const WHO = `AUDIO PROFILE: 電車の運転士
通勤電車も新幹線も受け持つ、経験の長い運転士。指令所への報告は毎日のことで、決まった言い方が体に入っている。言葉を飾らず、要る事だけを言う。`;
const NOTE = `- 声: 地声の話し声。胸に落ち着いた低めの響きで、口をはっきり開ける。鼻にかけない、笑みを含ませない、アナウンサーや車内放送の調子にしない。
- 相手: 受話器の向こうの指令員 1 人。遠くへ張り上げず、受話器に口を近づけて話す。
- 発音: 日本の標準語。運転士が仕事で使う、丁寧で事務的な言い方。
- 録音: 雑音・息づかい・無線の音・効果音・音楽を入れない。どの行も同じ大きさ、同じ高さ、同じ近さ。
- 行: 書いてある字だけを読む。言葉を足さない、省かない、言い直さない。行と行の間は黙る。`;
const style = (scene, notes) => `${WHO}

THE SCENE: ${scene}

DIRECTOR'S NOTES:
${notes}
${NOTE}`;
const NEXT = `- 続き方: どの行も、すぐ後に言葉が続く途中の部分。文を終わらせない。語尾を下げず、伸ばさず、平らに止める。後で別の行とつなぐので、どの行も同じ調子にする。
- 速さ: ふつうの会話より少しゆっくり。1 行を一息で言う。`;
const SCENE = {
  try: ['駅の手前で、信号が赤のまま電車が止まっている。運転台は静か。運転士が受話器を取り、指令所に列車番号と場所、起きた事を伝える。', `- 続き方: 「、」で終わる行は、すぐ後に言葉が続くつもりで、語尾を下げずに平らに止める。「。」で終わる行は、そこで言い切る。
- 気持ち: 落ち着いている。困った顔は声に出さない。
- 速さ: ふつうの会話より少しゆっくり。`],
  calm: ['ふだんの日中。駅か、信号の手前で電車が止まっている。運転台は静かで、危ない事は起きていない。運転士は計器と前の信号を見たまま、受話器で状況を伝えている。', `- 気持ち: 平常。いつもの報告で、急いでいない。少し待たされているが、いら立ちは出さない。
- 速さ: ふつうの会話より少しゆっくり、一定。句読点で短く間を取る。
- 終わり方: 文の終わりを下げて、はっきり言い切る。`],
  fault: ['走っている途中で、運転台の警報が鳴り、表示灯が点いた。電車はもう止めたか、止めているところ。運転士は表示を目で確かめながら、すぐ受話器を取って指令所に知らせている。乗客は乗ったまま。', `- 気持ち: 気を張っている。あわてていないが、早く正確に伝えたい。声は高くせず、大きくせず、言葉の締まりで緊張を出す。
- 速さ: 平常の報告より少しだけ速い。大事な言葉(停電・停車・指示)は、つぶさずにはっきり言う。
- 終わり方: 文の終わりを短く切って、言い切る。`],
  life: ['人の命にかかわる事が起きた直後。車内で客が倒れたか、線路で人と接触して非常ブレーキで止まった。車内はざわついているが、運転台の扉は閉まっていて聞こえない。運転士は動揺を抑え、指令所にすぐ手を打ってもらうために報告している。', `- 気持ち: 重く、真剣。動揺は押し殺している。泣き声・震え・叫び・芝居がかった言い方にしない。
- 速さ: 平常の報告と同じか、わずかに速い。言葉を 1 つずつ置くように、聞き違いが起きない言い方。
- 終わり方: 頼む所(願います・見合わせてください)は、強くはっきり言い切る。`],
  sta: ['運転士が受話器を取り、今いる駅や、これから言う区間の駅の名前を伝えているところ。平常の報告の出だし。', `- 読む物: 関西の駅の名前。1 つの名前としてまとめ、自然な高さの上がり下がりで読む。1 文字ずつ区切らない。関西なまりは付けない。
${NEXT}`],
  way: ['運転士が受話器を取り、線路・番線・信号機・ポイントの名前を伝えているところ。どの線路のことか、指令員が聞き違えないように言う。平常の報告の途中。', `- 読む物: 鉄道の仕事の言葉。1 つの名前としてまとめて読む。
${NEXT}`],
  no: ['運転士が受話器を取り、初めに自分の列車番号を名乗っているところ。番号は、千の位・百の位・残りに分けて録り、後でつなぐ。', `- 読む物: 数。数えている調子や、一覧を読み上げる調子にしない。どの行も、大きな数の途中を言っているつもりで読む。
${NEXT}`]
};
const VOICES = [{ id: '1', name: 'Schedar', use: '主に使う運転士。平らで落ち着いた男性の声。まずこの組を最後まで作る' }, { id: '2', name: 'Iapetus', use: '2 人目。はっきりした男性の声' }, { id: '3', name: 'Algenib', use: '3 人目。低くざらついた、年長の男性の声' }, { id: '4', name: 'Kore', use: '4 人目。芯のある女性の声' }];
const SHORT = '電車の運転士が、受話器で指令所に報告している。落ち着いた低めの話し声で、事務的に、はっきり。「、」で終わる行は語尾を下げず、「。」で終わる行は言い切る。';
/* 文の終わりの部品は、起きている事で 3 つに分ける。どれにも無い物があれば止まる */
const MOOD = [['life', /急病|人と接触/], ['fault', /故障の表示|架線停電|越えて|割り出し|異音|見込みを/], ['calm', /停車中です$|停止信号です$|発車時刻|^停車します$|異常ありません|終わりました/]], moodOf = p => { const m = MOOD.find(m => m[1].test(p)); if (!m) { console.log('NG 雰囲気が決まっていない: ' + p); process.exit(1); } return m[0]; };
const B = [{ id: 'try', name: '試し', kind: 'try', p: ['#3000', '#400', '#43', '#M', '西明石', '下り電車線', '場内', '停止現示で停車中です', '#500', '#23', '#A', '車両故障の表示が出ました。停車して点検します', '間人と接触し停車しました。上下線の運転を見合わせてください'] }];
const cut = (tag, name, kind, l, m) => { const k = Math.ceil(l.length / m), z = Math.ceil(l.length / k); for (let i = 0; i < k; i++) B.push({ id: tag + (i + 1), name: name, kind: kind, p: l.slice(i * z, i * z + z) }); };
const ends = sort(by('end')), endOf = k => ends.filter(p => moodOf(p) === k);
cut('A', '平常の報告', 'calm', endOf('calm'), 10); cut('B', '設備・車両の異常', 'fault', endOf('fault'), 10); cut('C', '急病・人との接触', 'life', endOf('life'), 10);
cut('D', '駅の名前', 'sta', sort(by('sta')), 21); cut('E', '線路と信号機', 'way', sort(by('mid')), 25); cut('F', '番号', 'no', num, 25);
const line = p => { const r = V.read(p); return /[。、]$/.test(r) ? r : r + '、'; }, all = B.slice(1).flatMap(b => b.p), total = new Set(all).size;
if (all.length !== total || total !== Object.keys(used).length) { console.log('NG 組に入っていない・2 回入った部品がある'); process.exit(1); }
const jobs = B.map(b => ({ id: b.id, name: b.name, style: style(...SCENE[b.kind]), parts: b.p, read: b.p.map(line) }));
const cards = Sheet.write(OUT, { key: 'rail', title: '運転士の声の台本', model: 'Gemini 3.8 Flash TTS', voices: VOICES, short: { '日本語': SHORT }, sets: VOICES.map(v => ({ id: v.id, name: v.id + '　' + v.name, voice: v.name, lang: 'ja', jobs: jobs })) });
console.log('文 ' + n + ' 本、部品 ' + total + ' 個、1 人 ' + (B.length - 1) + ' 組(ほかに試し 1 組)、声 ' + VOICES.length + ' 人、カード ' + cards + ' 枚');
