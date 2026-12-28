// 声の台本を書き出す(Google AI Studio で声を作るため)と、置いた声の一覧を作り直す。
//   node tools/export_voice_script.js
// 1) scenarios/*.json の読み上げ(say)の文を全部集め、docs/VOICE-script.md(読む用)と sound/voice/lines.tsv(表)に書く。
//    ファイル名は js/scenario.js の voiceId と同じ決め方(役と日本語の文から。同じ文は 1 つのファイルを使い回す)。
//    docs/voice/script.html は AI Studio を動かす人・AI が見る台本(手順・声・場面と演出・読む文・コピーのボタン)、docs/voice/jobs.json はその表。
// 2) sound/voice/<ja|en|ru>/ に置いた声のファイル(.wav .mp3 .ogg .m4a)を調べ、sound/voice/index.json を作る。
//    画面(js/scenwin.js)は index.json にある声だけを鳴らす。無い文は字幕だけ。
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const Dir = require('./voice_direct.js'), Sheet = require('../../../tools/voice/sheet.js');
const SC = require('../js/scenario.js');
const LANGS = ['ja', 'en', 'ru'];
const EXT = /\.(wav|mp3|ogg|m4a)$/i;
const ROLE = { RO: '運転員(計器・トラブルの読み上げ)' };

// ---- 文を集める
const lines = new Map();   // id -> { id, role, text, used: [シナリオ id] }
function add(say, scen) {
  if (!say || !say.text || typeof say.text !== 'object') return;
  const id = SC.voiceId(say);
  const L = lines.get(id) || { id, role: say.role, text: say.text, used: [] };
  if (L.used.indexOf(scen) < 0) L.used.push(scen);
  lines.set(id, L);
}
function walk(o, scen) {
  if (!o || typeof o !== 'object') return;
  if (Array.isArray(o)) { o.forEach((x) => walk(x, scen)); return; }
  Object.keys(o).forEach((k) => {
    if (k === 'say') add({ role: o.say.role || 'RO', text: o.say.text, voice: o.say.voice }, scen);
    else walk(o[k], scen);
  });
}
const dir = path.join(ROOT, 'scenarios');
fs.readdirSync(dir).filter((f) => /\.json$/.test(f) && f !== 'index.json' && f !== 'schema.json').sort().forEach((f) => {
  const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  walk(d, d.id || f);
});
const all = [...lines.values()].sort((a, b) => (a.role || '').localeCompare(b.role || '') || a.id.localeCompare(b.id));

// ---- 置いた声の一覧
const vdir = path.join(ROOT, 'sound/voice');
const index = {}, have = {};
LANGS.forEach((lg) => {
  const d = path.join(vdir, lg); index[lg] = {}; have[lg] = 0;
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
  fs.readdirSync(d).filter((f) => EXT.test(f)).sort().forEach((f) => { index[lg][f.replace(EXT, '')] = f; });
  all.forEach((L) => { if (index[lg][L.id]) have[lg]++; });
});
fs.writeFileSync(path.join(vdir, 'index.json'), JSON.stringify(index, null, 1) + '\n');

// ---- 表(TSV)
const tsv = ['lang\tfile\trole\ttext\tscenarios'];
LANGS.forEach((lg) => all.forEach((L) => tsv.push([lg, L.id, L.role, (L.text[lg] || '').replace(/\s+/g, ' '), L.used.join(' ')].join('\t'))));
fs.writeFileSync(path.join(vdir, 'lines.tsv'), tsv.join('\n') + '\n');

// ---- 読む用の台本
const LGN = { ja: '日本語', en: '英語', ru: 'ロシア語' };
let md = '# 訓練シナリオの声の台本(自動で作った物。手で直さない)\n\n'
  + '`node tools/export_voice_script.js` で作り直す。シナリオの文を変えた・足した時も作り直す(文が変わるとファイル名も変わる)。\n\n'
  + '## 作り方(Google AI Studio)\n\n'
  + '1. `docs/voice/script.html` を開き、そのとおりに作る(声・場面・話し方・読む文が、シナリオごとのカードに入っている)。1 枚のカードが 1 つの録音になる。\n'
  + '2. 録音を 1 つのフォルダに集め、`python3 tools/voice/split.py web/power-sim/docs/voice/jobs.json <録音のフォルダ> web/power-sim/sound/voice`(リポジトリの根で)で切り分ける。下の表の「ファイル名」で `<言葉>/` に入る。\n'
  + '3. もう一度 `node tools/export_voice_script.js` を動かす(置いた声の一覧 `sound/voice/index.json` が作り直され、画面がその声を鳴らす)。\n\n'
  + '- 声は 1 人(' + Object.keys(ROLE).map((r) => '`' + r + '` = ' + ROLE[r]).join('、') + ')。計器の値とトラブルを読み上げるだけ。了解・復唱・当直長の確認は入れない(2026-12-08 ユーザーの指示)。\n'
  + '- 話し方・場面・読みを直す所は `tools/voice_direct.js`。\n'
  + '- 無い声は字幕だけで進む(全部そろっていなくてもよい)。\n\n'
  + '## そろっている数\n\n' + LANGS.map((lg) => '- ' + LGN[lg] + ': ' + have[lg] + ' / ' + all.length).join('\n') + '\n';
LANGS.forEach((lg) => {
  md += '\n## ' + LGN[lg] + '(`sound/voice/' + lg + '/`)\n\n| ファイル名 | 役 | 文 | 有無 |\n|---|---|---|---|\n';
  all.forEach((L) => { md += '| ' + L.id + ' | ' + L.role + ' | ' + (L.text[lg] || '(訳なし)').replace(/\|/g, '/') + ' | ' + (index[lg][L.id] ? '○' : '') + ' |\n'; });
});
fs.writeFileSync(path.join(ROOT, 'docs/VOICE-script.md'), md);
// ---- AI Studio を動かす台本: シナリオ 1 つ = カード 1 枚(文は起きる順。同じ文は先に出たシナリオに入れる)
const sets = LANGS.map((lg) => {
  const by = {}; [...lines.values()].forEach((L) => { const k = L.used[0]; if (!Dir.SCENE[k]) throw new Error('場面を決めていない: ' + k + ' → tools/voice_direct.js の SCENE'); (by[k] = by[k] || []).push(L); });
  const job = (id, name, k, l) => ({ id, name, style: Dir.style[lg](k), parts: l.map((L) => L.id), read: l.map((L) => Dir.read(lg, L.text[lg])) });
  const title = (k) => { const t = JSON.parse(fs.readFileSync(path.join(dir, k + '.json'), 'utf8')).title; return t.ja; };
  return { id: lg, name: LGN[lg], voice: Dir.VOICE, lang: lg, jobs: [job('try', '試し', 'rbmk.mcp-trip', [...by['rbmk.mcp-trip'], ...by['bn800.gcn1-trip']])].concat(Object.keys(by).map((k) => job(k, title(k), k, by[k]))) };
});
const cards = Sheet.write(path.join(ROOT, 'docs/voice'), { key: 'power', title: '訓練シナリオの声の台本', model: 'Gemini 3.8 Flash TTS', voices: LANGS.map((lg) => ({ id: lg, name: Dir.VOICE, use: '運転員(' + LGN[lg] + ')。低めで落ち着いた男性の声。3 つの言葉とも同じ声' })), short: { '日本語': Dir.SHORT.ja, '英語・ロシア語': Dir.SHORT.en }, sets });
console.log('カード ' + cards + ' 枚(docs/voice/script.html)');
console.log('文 ' + all.length + ' 本。声: ' + LANGS.map((lg) => lg + ' ' + have[lg]).join(' / ') + '。docs/VOICE-script.md・sound/voice/lines.tsv・sound/voice/index.json を書いた');
