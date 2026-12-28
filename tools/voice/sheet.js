/* 声の台本のページ(AI Studio で声を作る人・AI が見る)を書く。web/power-sim/tools/export_voice_script.js が使う。
 * AI Studio(Gemini 3.8 TTS)は、読む文をそのまま声にし、話し方は別の欄で受け取る。読む文に演技の指示を書くと、それも読んでしまう(2026-12-28 に公式の見本 google-gemini/cookbook の Get_started_TTS で確かめた)。
 * 行の間は <long pause>。録った物は tools/voice/split.py が、その間で切り分ける
 *   write(フォルダ, { title, model, voices: [{ id, name, use }], design: { ja, text }, sets: [{ id, name, voice, lang, jobs: [{ id, name, scene, mood, style, mean, parts: [部品の名前], read: [読む文] }] }] }) */
'use strict';
const fs = require('fs'), path = require('path');
const GAP = '\n<long pause>\n', esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const sec = r => Math.round(r.reduce((a, s) => a + s.replace(/[、。\s]/g, '').length / (/[ぁ-ん]/.test(s) ? 7 : 14) + (s.match(/[、。.,]/g) || []).length * .25, 0) + (r.length - 1) * 2);
function write(dir, d) {
  const sets = d.sets.map(s => ({ ...s, jobs: s.jobs.map((j, i) => ({ no: i + 1, file: s.id + '-' + j.id, name: j.name, voice: s.voice, lang: s.lang, n: j.read.length, sec: sec(j.read), scene: j.scene, mood: j.mood, style: j.style, mean: j.mean, text: j.read.join(GAP), parts: j.parts })) }));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'jobs.json'), '[\n' + sets.flatMap(s => s.jobs).map(j => JSON.stringify(j)).join(',\n') + '\n]\n');
  const box = (t, s) => `<div class="t"><b>${t}</b><button type="button" data-copy>コピー</button></div><pre>${esc(s)}</pre>`;
  const card = (s, j) => `<section class="job" id="${j.file}" data-file="${j.file}"><h3><span>${j.no}/${s.jobs.length}　${esc(j.file)}</span><small>${esc(j.name)}　声 ${j.voice}　${j.n} 行　約 ${j.sec} 秒</small></h3><table><tr><th>場面</th><td>${esc(j.scene)}</td></tr><tr><th>雰囲気</th><td>${esc(j.mood)}</td></tr></table>${box('話し方', j.style)}<p>${esc(j.mean)}</p>${box('読む文', j.text)}<label>保存した名前 <input data-save aria-label="${j.file} の保存した名前" autocomplete="off" spellcheck="false"></label></section>`;
  const lang = [...new Set(sets.map(s => s.lang))];
  fs.writeFileSync(path.join(dir, 'script.html'), `<!DOCTYPE html>
<html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(d.title)}</title>
<style>body{font:15px/1.7 "BIZ UDPGothic","Yu Gothic",Meiryo,sans-serif;color:#1c1f24;background:#fff;max-width:960px;margin:0 auto;padding:20px}h1{font-size:22px;margin:0 0 12px}h2{font-size:17px;border-bottom:2px solid #24427c;margin:32px 0 12px}h3{font-size:15px;margin:0;padding:6px 10px;background:#e4e7ec;display:flex;flex-wrap:wrap;gap:0 16px;align-items:baseline;justify-content:space-between}small{font-weight:400;font-size:13px}li{margin:5px 0}table{border-collapse:collapse;width:100%}td,th{border:1px solid #b5bac4;padding:4px 8px;text-align:left}.job,.one{border:1px solid #b5bac4;margin:0 0 18px}.t{display:flex;align-items:center;justify-content:space-between;padding:6px 10px 0}button{font:inherit;min-width:120px;border:1px solid #8a909c;background:#fff;padding:2px 10px;cursor:pointer}pre{font:inherit;margin:0;padding:4px 10px 10px;white-space:pre-wrap;overflow-wrap:anywhere;border-bottom:1px solid #d5d9e0}label{display:flex;gap:10px;align-items:center;padding:8px 10px}input{font:inherit;flex:1;min-width:0;border:1px solid #8a909c;padding:2px 6px}nav{display:flex;flex-wrap:wrap;gap:6px;position:sticky;top:0;background:#fff;padding:8px 0;border-bottom:1px solid #b5bac4;z-index:1}nav a{border:1px solid #8a909c;padding:2px 12px;color:inherit;text-decoration:none}nav a.on{background:#24427c;color:#fff}nav button{margin-left:auto}.job{scroll-margin-top:60px}.job table th{width:70px;white-space:nowrap}.job td,.job th{border-width:0 0 1px}.job pre:has(+p){border:0;padding-bottom:0}.job p{margin:0;padding:0 10px 8px;font-size:13px;color:#555b66;border-bottom:1px solid #d5d9e0}.job.done h3{background:#cfe3cf}[hidden]{display:none!important}</style>
<h1>${esc(d.title)}</h1>
<h2>声</h2>
<table><tr><th>組</th><th>声の名前</th><th>役</th></tr>${d.voices.map(v => `<tr><td>${esc(v.id)}</td><td>${esc(v.name)}</td><td>${esc(v.use)}</td></tr>`).join('')}</table>
<h2>動かし方</h2>
<ol>
<li>AI Studio の音声を作る画面 https://aistudio.google.com/generate-speech を開く。ログインは本人がする。規約への同意・支払いの設定・有料への切り替えを求められたら、押さずに本人に聞く。</li>
<li>初めに 1 回だけ選ぶ: モデル <b>${esc(d.model)}</b>、話す人は 1 人、言語は ${lang.map(l => ({ ja: 'ja = 日本語', en: 'en = 英語(米国)', ru: 'ru = ロシア語' })[l]).join('、')}。ほかの数値は初めのまま変えない。同じ組の間は、モデル・声・言語を変えない。</li>
<li>カードを上から順に 1 枚ずつ作る。声を、カードの「声」に合わせる。「場面」と「雰囲気」は、できた声が合っているかを選ぶ時の目安で、どの欄にも貼らない。</li>
<li>「話し方」の「コピー」を押し、話し方(Style)の欄を空にしてから貼る。書き足さない(長くすると声が変わりやすい)。読む文の欄には入れない(入れると、指示まで読み上げる)。Style の欄が見つからない時は、止まって本人に知らせる。</li>
<li>「読む文」の「コピー」を押し、読む文の欄を空にしてから貼る。<code>&lt;long pause&gt;</code> は行の間をあける印。消さない・訳さない・書き直さない。</li>
<li>作る。できた音声の長さが、カードの秒数の半分より短い時は、行が抜けている。もう一度作る。同じカードは 3 回まで。だめなら飛ばして、最後に伝える。</li>
<li>ダウンロードし、ファイルの名前をカードの見出し(例: <code>${sets[0].jobs[1].file}.wav</code>)に変える。名前を変えられない時は、保存された名前を「保存した名前」に書く。変えた時も書く(書いたカードは緑になり、続きの目印になる)。</li>
<li>初めの「試し」ができたら止まり、本人に聴いてもらう。声・読み・話し方・行の間に良いと言われてから、残りを作る。</li>
<li>回数の上限と出たら、そこで止まる。別のアカウントや有料には替えない。次は、緑でない一番上のカードから続ける。</li>
<li>終わったら「記録をコピー」を押し、音声のファイルと一緒に渡す。</li>
</ol>
<h2>声が合わない時</h2>
<p>声を文で作る欄(Voice design)に貼って作り、その声を最後まで使う。${esc(d.design.ja)}</p>
<div class="one">${box('声の人物', d.design.text)}</div>
<h2>カード</h2>
<nav>${sets.map(s => `<a href="#${s.id}" data-set="${s.id}">${esc(s.name)}</a>`).join('')}<button type="button" id="log">記録をコピー</button></nav>
${sets.map(s => `<div data-group="${s.id}">${s.jobs.map(j => card(s, j)).join('\n')}</div>`).join('\n')}
<script>(function(){var K=${JSON.stringify('voice:' + d.key + ':')},Q=function(s){return [].slice.call(document.querySelectorAll(s));};
function copy(b,s){var t=b.textContent,ok=function(){b.textContent='コピーした';setTimeout(function(){b.textContent=t;},1500);},old=function(){var a=document.createElement('textarea');a.value=s;document.body.appendChild(a);a.select();if(document.execCommand('copy'))ok();a.remove();};navigator.clipboard?navigator.clipboard.writeText(s).then(ok,old):old();}
Q('[data-copy]').forEach(function(b){b.onclick=function(){copy(b,b.parentNode.nextSibling.textContent);};});
Q('.job').forEach(function(j){var i=j.querySelector('input'),k=K+j.dataset.file;try{i.value=localStorage.getItem(k)||'';}catch(e){}var f=function(){j.classList.toggle('done',!!i.value.trim());try{localStorage.setItem(k,i.value.trim());}catch(e){}};i.oninput=f;f();});
document.getElementById('log').onclick=function(){copy(this,Q('.job').map(function(j){return [j.dataset.file,j.querySelector('input').value.trim()];}).filter(function(x){return x[1];}).map(function(x){return x.join('\\t');}).join('\\n'));};
function show(){var h=decodeURIComponent(location.hash.slice(1)),g=Q('[data-group]'),on=g.filter(function(x){return x.dataset.group===h||h.indexOf(x.dataset.group+'-')===0;})[0]||g[0];g.forEach(function(x){x.hidden=x!==on;});Q('nav a').forEach(function(a){a.classList.toggle('on',a.dataset.set===on.dataset.group);});var e=h&&document.getElementById(h);if(e)e.scrollIntoView();}
addEventListener('hashchange',show);show();})();</script></html>
`);
  return sets.reduce((a, s) => a + s.jobs.length, 0);
}
module.exports = { write };
