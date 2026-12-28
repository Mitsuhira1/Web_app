/* 運転士の声の台本を作る。node tools/voice_script.js
 * 3 路線の全信号機・全転てつ器・全進路・全列車の文を部品に分け(js/voice.js)、使う部品だけを組にして
 *   docs/voice/script.html(人が見る台本。コピーのボタン付き)、docs/voice/operator.txt(パソコンを動かす AI に渡す手順と全文)、docs/voice/batches.json(組の順番。録音を切り分ける時に使う)を書く。
 * 書き方のもと(2026-12-28 に読んだ Google の説明 docs.cloud.google.com/gemini/platform/models/text-to-speech の prompting-guide・voice-design・migration-guide):
 *   3.8 は本文をそのまま全部読む → 指示は本文に書かず Style の欄へ。Style は短く(長い指示は声が変わる原因)。年齢・性別は Style に書かず声の選び方で決める。間は <long pause>
 * 部品に無い言葉が 1 つでもあれば止まる。文を変えた・路線を足した時は作り直す */
'use strict';
const fs = require('fs'), path = require('path'), World = require('../js/world.js'), V = require('../js/voice.js'), OUT = path.join(__dirname, '../docs/voice'), used = {}, bad = new Set(); let n = 0;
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
/* 声の人。voice は AI Studio の決まった声(性質の言葉は公式の一覧)。design は決まった声が合わない時に、声を文で作る欄に貼る */
const CAST = [
  { n: 1, voice: 'Schedar', tag: 'Even(むらがない)', who: '40 代後半の男性。運転歴 20 年を超えるベテラン', tone: '低めで乾いた声。声の高さがほとんど動かない。急いでいても早口にならない', design: 'A composed Japanese train driver in his late forties with a low, dry, even voice. He speaks standard Japanese in the plain, clipped manner of a work radio call.', ja: '40 代後半の落ち着いた日本人の電車運転士。低く乾いた、むらのない声。標準語で、業務無線らしく飾らず短く話す。' },
  { n: 2, voice: 'Iapetus', tag: 'Clear(明瞭)', who: '20 代後半の男性。運転士になって 3 年目', tone: '中くらいの高さで、にごりの無い声。教わったとおりに一語ずつはっきり言う', design: 'A conscientious Japanese train driver in his late twenties with a clear, mid-pitched voice. He speaks standard Japanese and articulates every word carefully, as trained for radio calls.', ja: '20 代後半のまじめな日本人の電車運転士。澄んだ中くらいの高さの声。標準語で、教わったとおり一語ずつはっきり話す。' },
  { n: 3, voice: 'Kore', tag: 'Firm(しっかり)', who: '30 代半ばの女性。運転歴 10 年', tone: '高すぎない、芯のある声。駅の放送のような節は付けない', design: 'A steady Japanese train driver in her mid thirties with a firm, medium-low voice. She speaks standard Japanese in a plain work-radio manner, not like a station announcer.', ja: '30 代半ばの落ち着いた日本人の電車運転士。芯のある、やや低めの声。標準語で、駅の放送ではなく業務無線らしく話す。' }
];
/* 文の終わりは場面ごとに組を分ける: [組の名前, 場面, 雰囲気, 話し方(貼る), 話し方の意味, [[部品, その文の場面]…]] */
const SCENE = [
  ['止まっている報告', '信号で止まった・発車時刻になっても出られない、という毎日ある連絡。運転台は静かで、運転士は座ったまま受話器を持っている。', '平らで事務的。困った感じも、責める感じも出さない。', 'calm, routine, businesslike, flat intonation', '落ち着いた、いつもの、事務的な、平らな調子', [
    ['停止現示で停車中です', '赤信号の手前に止まり、理由が分からないので知らせる'], ['手前で停車中です。ATC停止信号です', '新幹線。車内の信号が停止になり、進路の手前で止まった'], ['発車時刻です。出発信号機停止現示です', 'ドアを閉める時刻なのに、出発信号機が赤のまま'], ['発車時刻です。出発の進路が開いていません', '新幹線。発車時刻なのに、進路がまだ開かない'], ['駅間で停車中です。車内のお客さまへの案内のため、見込みを願います', '駅の間で長く止まっている。車掌に案内を頼まれ、再開の見込みを聞く']]],
  ['お客さまと車両', '走っている間に、車内か車両で異常が起きた。運転士は次に何をするかを決めたうえで、指令に知らせている。', '落ち着いているが重い。いつもより少しゆっくり、聞き返されないように言う。', 'calm but serious, slightly slower, clear', '落ち着いているが真剣、少しゆっくり、はっきり', [
    ['車内で急病のお客さまです。次の停車駅で救護を願います', '車掌から急病の連絡を受けた。次の駅に人を出してほしい'], ['急病のお客さまの救護を行います。発車を見合わせます', '駅に着いた。救護が終わるまで発車しないと伝える'], ['車両故障の表示が出ました。停車して点検します', '運転台に故障の表示が出た。自分で点検に行く前の連絡']]],
  ['処置が終わった', '点検や手当てが済み、運転台に戻って受話器を取った。', '肩の力が少し抜けている。ただし喜ばない。数字と条件は間違えないように言う。', 'composed, slightly relieved, businesslike', '落ち着いた、少しほっとした、事務的な', [
    ['点検を終わりました。運転を再開します', '異常が直り、これから動かす'], ['応急処置を終わりました。45キロ以下で運転できます。営業運転は次の折返せる駅までに願います', '在来線。直りきらず、速さを落として走る。「よんじゅうごキロ」をはっきり'], ['応急処置を終わりました。120キロ以下で運転できます。営業運転は次の折返せる駅までに願います', '新幹線。直りきらず、速さを落として走る。「ひゃくにじゅっキロ」をはっきり'], ['間線路に異常ありません', '線路を見ながらゆっくり走る点検を終えた。前に駅の名前が 2 つ付く']]],
  ['とっさの停車', 'たった今、急に止まる・止まったところ。ブレーキを握ったまま、最初の一報を入れる。', '張りつめて短い。いつもより速いが、叫ばない・震えない・息を切らさない。', 'tense, quick and clipped, controlled', '張りつめた、速く短い、抑えた', [
    ['架線停電。非常ブレーキで停車します', '電気が急に無くなり、非常ブレーキを入れた'], ['を越えて停車します。指示を願います', '止まるべき信号機を越えてしまった。隠さずにすぐ伝える。前に信号機の名前が付く'], ['を割り出しました。停車します', '開いていない側から転てつ器を通ってしまった。前に転てつ器の名前が付く'], ['停車します', '「進路が違います。開通方向〇〇線」の後の締め']]],
  ['人との接触・異音', 'いちばん重い一報。ほかの列車を止めてもらわないと、次の事故になる。', '重く、急いでいる。それでも一語ずつ聞き取れるように言う。泣く・叫ぶ・あわてる演技はしない。', 'grave and urgent, controlled, every word clear', '重く切迫した、抑えた、一語ずつはっきり', [
    ['間人と接触し停車しました。上下線の運転を見合わせてください', '線路が 2 本の区間。上りも下りも止めてほしい'], ['間人と接触し停車しました。全線の運転を見合わせてください', '線路が 4 本の区間。全部止めてほしい'], ['間異音を感知し停車しました。線路の点検が終わるまで、運転を見合わせてください', '新幹線。走行中に大きな音がした。何に当たったかはまだ分からない']]]
];
const MIDSTYLE = ['calm, businesslike, flat intonation, each phrase unfinished and continuing', '落ち着いた、事務的な、平らな調子。どの言葉も言い切らず、続きがある'];
const MIDS = {
  B: ['駅の名前', '「大阪—塚本間、線路に異常ありません」のように、文の途中で場所を言う所。', '場所を間違えずに伝えるだけ。駅の放送のように節を付けたり、伸ばしたりしない。'],
  C: ['線路と信号機', '「西明石、下り電車線、場内」のように、どの線路のどの信号機かを言う所。', '指令が盤を見ながら聞いている。専門の言葉でも、特に強めない。'],
  D: ['番号', '呼びかけの最初の列車番号。「さんぜん・よんひゃく・よんじゅうさん・エム」とつないで 3443M になる。', '受話器を取って最初に出る声。どの数も同じ高さ・同じ大きさにする。1 つだけ強いと、つないだ時に目立つ。']
};
const B = [], mk = (id, name, scene, mood, st, p, note) => B.push({ id: id, name: name, scene: scene, mood: mood, style: st[0], styleJa: st[1], p: p, note: note });
const TRY = [['番号と場所', '列車番号と場所をつないで、1 つの文に聞こえるかを確かめる。', MIDS.D[2], MIDSTYLE, ['#3000', '#400', '#43', '#M', '西明石', '下り電車線', '場内', '#500', '#23', '#A']], ['いつもの報告', SCENE[0][1], SCENE[0][2], SCENE[0].slice(3, 5), ['停止現示で停車中です', '発車時刻です。出発信号機停止現示です']], ['とっさの停車', SCENE[3][1], SCENE[3][2], SCENE[3].slice(3, 5), ['を越えて停車します。指示を願います', '架線停電。非常ブレーキで停車します']]];
TRY.forEach((t, i) => mk('T' + (i + 1), t[0], t[1], t[2], t[3], t[4]));
const ends = by('end'), told = SCENE.flatMap(s => s[5].map(x => x[0])), odd = ends.filter(p => told.filter(x => x === p).length !== 1).concat(told.filter(p => ends.indexOf(p) < 0));
if (odd.length) { console.log('NG 場面が決まっていない文: ' + odd.join(' / ')); process.exit(1); }   // 文を足したら SCENE にも足す
SCENE.forEach((s, i) => mk('A' + (i + 1), s[0], s[1], s[2], s.slice(3, 5), s[5].map(x => x[0]), s[5].map(x => x[1])));
const cut = (tag, l, m) => { const k = Math.ceil(l.length / m), z = Math.ceil(l.length / k); for (let i = 0; i < k; i++) mk(tag + (i + 1), MIDS[tag][0], MIDS[tag][1], MIDS[tag][2], MIDSTYLE, l.slice(i * z, i * z + z)); };
cut('B', sort(by('sta')), 21); cut('C', sort(by('mid')), 25); cut('D', num, 25);
const line = p => { const r = V.read(p); return /[。、]$/.test(r) ? r : r + '、'; }, text = b => b.p.map(line).join('\n<long pause>\n'), esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;'), real = B.filter(b => b.id[0] !== 'T'), total = new Set(real.flatMap(b => b.p)).size;
const MODEL = 'Gemini 3.8 Flash TTS', URL = 'https://aistudio.google.com/generate-speech';
const LISTEN = ['行が全部あり、順番どおり。余計な言葉(「long pause」や話し方の指示)を読んでいない', '読み間違いが無い(御着=ごちゃく、夙川=しゅくがわ、宝殿=ほうでん、7=なな、4=よん)', '「、」の行の終わりが上がったり、言い切ったりしていない', '行と行の間に、はっきりした無音がある', '最初から最後まで同じ人の声。笑い・ため息・音楽・雑音が入っていない(無線の音はアプリが後で付ける)'];
const SCREEN = [['モデル', MODEL], ['話す人', '1 人'], ['Voice(声)', '「声」の所に書いた名前'], ['Language(言葉)', 'Japanese。無ければ Auto-detect'], ['Style(話し方)', '組ごとの「話し方」を貼る'], ['本文', '組ごとの「読む文」だけを貼る']];
const out = (f, s) => fs.writeFileSync(path.join(OUT, f), s); fs.mkdirSync(OUT, { recursive: true });
out('batches.json', JSON.stringify(B.map(b => ({ id: b.id, parts: b.p })), null, 0).replace(/\},\{/g, '},\n{') + '\n');

/* ---- パソコンを動かす AI に渡す文 ---- */
const T = B.length - real.length, job = b => `===== ${b.id} ${b.name}(${b.p.length} 行)=====
保存する名前: 声の番号-${b.id}.wav
場面: ${b.scene}
雰囲気: ${b.mood}
[Style に貼る]
${b.style}
[本文に貼る]
${text(b)}
[ここまで]
`;
out('operator.txt', `運転士の声を Google AI Studio で作る手順(パソコンを操作する AI 用)

■ 目的
鉄道の運転指令シミュレータで、運転士が列車無線で指令所に報告する声を作る。文を短い部品に分けて録り、アプリの中でつないで鳴らす。

■ 進め方
第 1 段: 試し(T1〜T${T})を、声 1・2・3 で作る。全部で ${T * CAST.length} 個。できたら止まり、使う声を利用者に選んでもらう。
第 2 段: 選ばれた声ごとに、A1 から ${real[real.length - 1].id} までの ${real.length} 組を順に作る。

■ 声
${CAST.map(c => `声 ${c.n}: Voice は ${c.voice}。${c.who}。${c.tone}。`).join('\n')}

■ 画面の設定
開く所: ${URL}
${SCREEN.map(r => `${r[0]}: ${r[1]}`).join('\n')}
画面の言葉や並びは変わることがある。同じ意味の欄を探す。Style の欄が見つからない時は、本文に書かずに止まって利用者に知らせる。

■ 1 組ごとの手順
1. モデル・声・Language が決めたとおりかを見る。
2. Style の欄を空にしてから、その組の [Style に貼る] の下の 1 行を貼る。
3. 本文の欄を空にしてから、[本文に貼る] と [ここまで] の間を全部貼る。<long pause> の行も消さずに貼る。[ ] の見出し・場面・雰囲気は貼らない。
4. 作る(Run)を押し、終わるまで待つ。
5. 音声を保存し、名前を「声の番号-組の名前」に変える。例: 声 1 の A1 は 1-A1.wav。
6. ファイルがあり、大きさが 0 でないことを確かめてから、次の組へ進む。

■ 守ること
・本文は 1 字も変えない。漢字に直さない。
・声は最後まで変えない。Style はその組に書いた物だけを使う。場面と雰囲気は、できた声を選ぶ時の目安で、欄には貼らない。
・失敗した組は 3 回まで作り直す。だめなら飛ばして、組の名前を控える。
・ログイン、支払い、有料の設定、規約への同意、API キーの画面が出たら、操作せずに利用者に任せる。
・回数の上限に達したら止まる。別のアカウントに切り替えない。
・音を聞けない時は「聞いて確かめた」と言わない。聞いて確かめるのは利用者に頼む。

■ 聞いて確かめる所
${LISTEN.map(x => '・' + x).join('\n')}

■ 終わったら
できたファイルの一覧と、飛ばした組を伝える。

■ 第 1 段(試し)
${B.slice(0, T).map(job).join('\n')}
■ 第 2 段(本番)
${real.map(job).join('\n')}
■ 決まった声がどれも合わない時だけ
声を文で作る欄(Voice design)に、次の文を貼って作り、その声を最後まで使う。
${CAST.map(c => `声 ${c.n}: ${c.design}`).join('\n')}
`);

/* ---- 人が見る台本 ---- */
const cp = (t, s, sub) => `<div class="cp"><h4>${t}<button>コピー</button></h4><pre>${esc(s)}</pre>${sub ? `<p>${sub}</p>` : ''}</div>`, tr = (a, b) => `<tr><th>${a}</th><td>${b}</td></tr>`;
const sec = b => `<section id="${b.id}"><h3><b>${b.id}</b>${b.name}<small>${b.p.length} 行　保存する名前 声の番号-${b.id}.wav</small></h3><table>${tr('場面', b.scene)}${tr('雰囲気', b.mood)}</table>${cp('話し方(Style に貼る)', b.style, b.styleJa)}${cp('読む文(本文に貼る)', text(b))}${b.note ? `<table class="n">${b.p.map((p, i) => tr(line(p), b.note[i])).join('')}</table>` : ''}</section>`;
out('script.html', `<!DOCTYPE html>
<html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>運転士の声の台本</title>
<style>body{font:15px/1.7 "BIZ UDPGothic","Yu Gothic",Meiryo,sans-serif;color:#1c1f24;background:#fff;max-width:960px;margin:0 auto;padding:20px}h1{font-size:22px;margin:0 0 12px}h2{font-size:18px;border-bottom:2px solid #24427c;margin:36px 0 12px}h3{font-size:16px;margin:0;padding:6px 10px;background:#24427c;color:#fff;display:flex;align-items:baseline;gap:12px}h3 small{font-weight:400;margin-left:auto}h4{font-size:14px;margin:0;padding:4px 10px;background:#e4e7ec;display:flex;align-items:center}h4 button{margin-left:auto;font:inherit;font-weight:400;width:120px;border:1px solid #8a909c;background:#fff;padding:1px 0;cursor:pointer}pre{font:inherit;margin:0;padding:8px 10px;white-space:pre-wrap;max-height:230px;overflow:auto}section{border:1px solid #8a909c;margin:0 0 22px}.cp{border-top:1px solid #b5bac4}.cp p{margin:0;padding:0 10px 6px;color:#555b66;font-size:13px}table{border-collapse:collapse;width:100%}th,td{text-align:left;vertical-align:top;border-top:1px solid #d5d9e0;padding:5px 10px;font-weight:400}th{width:90px;background:#f3f5f8;white-space:nowrap}.n{border-top:1px solid #b5bac4}.n th{width:50%;white-space:normal}.f{border:1px solid #b5bac4}.f thead th{background:#e4e7ec;width:auto}.f tbody th{width:auto}li{margin:4px 0}</style>
<h1>運転士の声の台本</h1>
<p>パソコンを動かす AI には <a href="operator.txt">operator.txt</a> を渡す。中身はこのページと同じ。</p>
<ol><li>試し(T1〜T${T})を 3 人の声で作り、使う声を決める。</li><li>決めた声で A1 から ${real[real.length - 1].id} までの ${real.length} 組を作る。1 組が 1 つの音声になる。</li><li>「場面」と「雰囲気」は貼らない。できた声が合っているかを選ぶ時に使う。</li></ol>
<h2>画面の設定</h2><table class="f">${SCREEN.map(r => tr(r[0], r[1])).join('')}</table>
<h2>声</h2><table class="f"><thead><tr><th>番号</th><th>Voice</th><th>人物</th><th>声の感じ</th></tr></thead><tbody>${CAST.map(c => `<tr><th>${c.n}</th><td><b>${c.voice}</b><br>${c.tag}</td><td>${c.who}</td><td>${c.tone}</td></tr>`).join('')}</tbody></table>
<h2>聞いて確かめる所</h2><ul>${LISTEN.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
<h2>試し</h2>${B.slice(0, T).map(sec).join('\n')}
<h2>A　文の終わり</h2>${real.filter(b => b.id[0] === 'A').map(sec).join('\n')}
<h2>B・C・D　文の途中</h2>${real.filter(b => b.id[0] !== 'A').map(sec).join('\n')}
<h2>決まった声が合わない時</h2><p>声を文で作る欄(Voice design)に貼る。</p>${CAST.map(c => `<section>${cp('声 ' + c.n, c.design, c.ja)}</section>`).join('')}
<script>document.querySelectorAll('button').forEach(function(b){b.onclick=function(){var p=b.parentNode.nextSibling,done=function(){b.textContent='コピーした';},old=function(){getSelection().selectAllChildren(p);if(document.execCommand('copy'))done();};navigator.clipboard?navigator.clipboard.writeText(p.textContent).then(done,old):old();};});</script></html>
`);
console.log('文 ' + n + ' 本、部品 ' + total + ' 個、本番 ' + real.length + ' 組、試し ' + T + ' 組');
