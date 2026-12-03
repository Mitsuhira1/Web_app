// アプリ名「あそび箱N」の N を、ゲームの数(js/app.js の ORDER)に合わせる。
// 画面の見出しは app.js が ORDER の数から作るが、index.html の <title> と manifest の名前は手で書いた数のままで、
// ゲームが増えても「あそび箱49」が残っていた(共有リンクの見出し・検索結果・ホーム画面の名前)。2026-12-03 ユーザーの指摘。
// 使い方: node tools/sync_app_name.cjs        … 書き換える
//         node tools/sync_app_name.cjs --check … ずれていたら終了コード 1(書き換えない)
// 公開の作業(.github/workflows/pages.yml)でも、アップロードの前に書き換えるので、公開されるページはいつも合う。
'use strict';
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'web', 'pc-firebase');
const app = fs.readFileSync(path.join(dir, 'js', 'app.js'), 'utf8');
const m = app.match(/const ORDER = \[([\s\S]*?)\];/);
if (!m) { console.error('js/app.js の ORDER が見つかりません'); process.exit(2); }
const count = (m[1].match(/'[^']+'/g) || []).length;
const name = `あそび箱${count}`;
const check = process.argv.includes('--check');
let bad = 0;
for (const [file, re, rep] of [
  ['index.html', /<title>あそび箱\d+<\/title>/g, `<title>${name}</title>`],
  ['manifest.webmanifest', /"(name|short_name)": "あそび箱\d+"/g, (_, k) => `"${k}": "${name}"`],
]) {
  const p = path.join(dir, file);
  const s = fs.readFileSync(p, 'utf8');
  const t = s.replace(re, rep);
  if (t !== s) {
    bad++;
    if (check) console.error(`${file}: アプリ名が ${name} になっていません`);
    else { fs.writeFileSync(p, t); console.log(`${file}: ${name} に直しました`); }
  }
}
if (!bad) console.log(`アプリ名は ${name} で合っています`);
process.exit(check && bad ? 1 : 0);
