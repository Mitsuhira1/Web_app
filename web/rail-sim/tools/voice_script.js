/* 運転士の声の台本を作る。node tools/voice_script.js
 * 3 路線の全信号機・全転てつ器・全進路・全列車の文を部品に分け(js/voice.js)、使う部品だけを組にして
 *   docs/voice/script.html(AI Studio に貼る文。コピーのボタン付き)と docs/voice/batches.json(組の順番。録音を切り分ける時に使う)を書く。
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
const B = [{ id: '0', name: '試し', kind: 'try', p: ['#3000', '#400', '#43', '#M', '西明石', '下り電車線', '場内', '停止現示で停車中です', '#500', '#23', '#A', '車両故障の表示が出ました。停車して点検します'] }];
const cut = (tag, name, kind, l, m) => { const k = Math.ceil(l.length / m), z = Math.ceil(l.length / k); for (let i = 0; i < k; i++) B.push({ id: tag + (i + 1), name: name, kind: kind, p: l.slice(i * z, i * z + z) }); };
cut('A', '文の終わり', 'end', sort(by('end')), 10); cut('B', '駅の名前', 'mid', sort(by('sta')), 21); cut('C', '線路と信号機', 'mid', sort(by('mid')), 25); cut('D', '番号', 'mid', num, 25);
const STYLE = { end: '電車の運転士が、列車無線で指令所に報告している。落ち着いた声で、はっきり、事務的に。感情は込めない。1 行ずつ読み、行と行の間は 2 秒あける。', mid: '電車の運転士が、列車無線で指令所に報告している。落ち着いた声で、はっきり、事務的に。どの行も、すぐ後に言葉が続くつもりで、語尾を下げずに短く読む。1 行ずつ読み、行と行の間は 2 秒あける。' };
STYLE.try = STYLE.mid.replace('どの行も、', '「。」で終わる行は言い切り、「、」で終わる行は');
const line = p => { const r = V.read(p); return /[。、]$/.test(r) ? r : r + '、'; }, esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;'), total = new Set(B.slice(1).flatMap(b => b.p)).size;
const box = (t, s) => `<div class="b"><h3>${t}<button>コピー</button></h3><pre>${esc(s)}</pre></div>`, sec = b => box(`${b.id}　${b.name}　<small>${b.p.length} 行</small>`, b.p.map(line).join('\n\n'));
fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'batches.json'), JSON.stringify(B.map(b => ({ id: b.id, parts: b.p })), null, 0).replace(/\},\{/g, '},\n{') + '\n');
fs.writeFileSync(path.join(OUT, 'script.html'), `<!DOCTYPE html>
<html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>運転士の声の台本</title>
<style>body{font:15px/1.7 "BIZ UDPGothic","Yu Gothic",Meiryo,sans-serif;color:#1c1f24;background:#fff;max-width:900px;margin:0 auto;padding:20px}h1{font-size:22px;margin:0 0 12px}h2{font-size:17px;border-bottom:2px solid #24427c;margin:32px 0 12px}h3{font-size:15px;margin:0;padding:6px 10px;background:#e4e7ec;display:flex;align-items:center;gap:8px}h3 small{font-weight:400}h3 button{margin-left:auto;font:inherit;font-weight:400;width:120px;border:1px solid #8a909c;background:#fff;padding:2px 0;cursor:pointer}pre{font:inherit;margin:0;padding:10px;white-space:pre-wrap;max-height:210px;overflow:auto}.b{border:1px solid #b5bac4;margin:0 0 14px}li{margin:4px 0}</style>
<h1>運転士の声の台本</h1>
<ol><li>Google AI Studio の音声を作る画面で、1 人で話す形にし、声を選ぶ。</li><li>「話し方」を、話し方の指示を書く欄に貼る。</li><li>組を 1 つ、読む文の欄に貼って作り、保存する。1 つの組が 1 つの音声になる。</li><li>ファイル名は「声の番号-組の名前」にする。例: 1 人目の A1 は <b>1-A1</b>。</li></ol>
<p>行の数だけ間をあけて切り分けるので、読み飛ばしや読み間違いがあった組は、もう一度作る。同じ声・同じ話し方で最後まで通す。</p>
<h2>試し</h2>${box('話し方(試し)', STYLE.try)}${sec(B[0])}
<h2>A(文の終わり)</h2>${box('話し方(A)', STYLE.end)}${B.filter(b => b.id[0] === 'A').map(sec).join('')}
<h2>B・C・D(文の途中)</h2>${box('話し方(B・C・D)', STYLE.mid)}${B.filter(b => /[BCD]/.test(b.id)).map(sec).join('')}
<script>document.querySelectorAll('button').forEach(function(b){b.onclick=function(){var p=b.parentNode.nextSibling,done=function(){b.textContent='コピーした';},old=function(){getSelection().selectAllChildren(p);if(document.execCommand('copy'))done();};navigator.clipboard?navigator.clipboard.writeText(p.textContent).then(done,old):old();};});</script></html>
`);
console.log('文 ' + n + ' 本、部品 ' + total + ' 個、' + (B.length - 1) + ' 組(ほかに試し 1 組)');
