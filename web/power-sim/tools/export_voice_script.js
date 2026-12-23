// 声の台本を書き出す(Google AI Studio で声を作るため)と、置いた声の一覧を作り直す。
//   node tools/export_voice_script.js
// 1) scenarios/*.json の読み上げ(say)の文を全部集め、docs/VOICE-script.md(読む用)と sound/voice/lines.tsv(表)に書く。
//    まだ鳴らさず台本にだけ入れる文は sound/voice/extra-lines.json に書く。
//    ファイル名は js/scenario.js の voiceId と同じ決め方(役と日本語の文から。同じ文は 1 つのファイルを使い回す)。
// 2) sound/voice/<ja|en|ru>/ に置いた声のファイル(.wav .mp3 .ogg .m4a)を調べ、sound/voice/index.json を作る。
//    画面(js/scenwin.js)は index.json にある声だけを鳴らす。無い文は字幕だけ。
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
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
// 台本にだけ入れる文(まだどのシナリオ・画面からも鳴らさない。sound/voice/extra-lines.json)
const extra = JSON.parse(fs.readFileSync(path.join(ROOT, 'sound/voice/extra-lines.json'), 'utf8'));
extra.forEach((x) => { add(x.say, 'extra'); const L = lines.get(SC.voiceId(x.say)); L.for = x.for; L.note = x.note; });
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
  + '1. 1 行ずつ声にして、表の「ファイル名」で保存する(拡張子は .wav・.mp3・.ogg・.m4a のどれでもよい)。\n'
  + '2. `web/power-sim/sound/voice/<言葉>/` に置く(日本語は `ja`、英語は `en`、ロシア語は `ru`)。\n'
  + '3. もう一度 `node tools/export_voice_script.js` を動かす(置いた声の一覧 `sound/voice/index.json` が作り直され、画面がその声を鳴らす)。\n\n'
  + '- 声は 1 人(' + Object.keys(ROLE).map((r) => '`' + r + '` = ' + ROLE[r]).join('、') + ')。計器の値とトラブルを読み上げるだけ。了解・復唱・当直長の確認は入れない(2026-12-08 ユーザーの指示)。\n'
  + '- 話し方の指示の例: 「発電所の中央制御室。計器の値と異常を読み上げる。落ち着いて、はっきり、少し速めに。感情は込めない。」\n'
  + '- 無い声は字幕だけで進む(全部そろっていなくてもよい)。\n\n'
  + '## そろっている数\n\n' + LANGS.map((lg) => '- ' + LGN[lg] + ': ' + have[lg] + ' / ' + all.length).join('\n') + '\n';
md += '\n## 台本だけの文(まだ画面では鳴らない)\n\n| ファイル名 | 文 | 使う場面 | 読み方 |\n|---|---|---|---|\n'
  + all.filter((L) => L.for).map((L) => '| ' + [L.id, L.text.ja, L.for, L.note || ''].join(' | ') + ' |\n').join('');
LANGS.forEach((lg) => {
  md += '\n## ' + LGN[lg] + '(`sound/voice/' + lg + '/`)\n\n| ファイル名 | 役 | 文 | 有無 |\n|---|---|---|---|\n';
  all.forEach((L) => { md += '| ' + L.id + ' | ' + L.role + ' | ' + (L.text[lg] || '(訳なし)').replace(/\|/g, '/') + ' | ' + (index[lg][L.id] ? '○' : '') + ' |\n'; });
});
fs.writeFileSync(path.join(ROOT, 'docs/VOICE-script.md'), md);
console.log('文 ' + all.length + ' 本。声: ' + LANGS.map((lg) => lg + ' ' + have[lg]).join(' / ') + '。docs/VOICE-script.md・sound/voice/lines.tsv・sound/voice/index.json を書いた');
