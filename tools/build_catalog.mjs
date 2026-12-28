// メニューに出すゲームの一覧(規則 core の catalogJson)を、前もって小さいファイル web/pc-firebase/js/catalog.js にする。
// メニューを出すのに 1.7MB の core の読み込みを待たないため(2026-12-28 軽量化)。
//   node tools/build_catalog.mjs          … 書き出す(ゲームの名前・人数・設定の項目など core の一覧を変えたら動かす)
//   node tools/build_catalog.mjs --check  … ずれていたら終了コード 1
// 動かし忘れても、core が読めた時に比べて、違えば core の方に差し替わる(js/app.js の起動の所)。
import fs from 'node:fs';
import { catalogJson } from '../web/pc-firebase/core/asobi-pc-core.mjs';
const out = new URL('../web/pc-firebase/js/catalog.js', import.meta.url);
const text = `// ゲームの一覧。tools/build_catalog.mjs が core から書き出す。手で直さない\nwindow.__CATALOG = ${JSON.stringify(catalogJson())};\n`;
if (process.argv.includes('--check')) {
  const ok = fs.existsSync(out) && fs.readFileSync(out, 'utf8') === text;
  console.log(ok ? 'catalog.js は core と同じです' : 'catalog.js が core とずれています。node tools/build_catalog.mjs を動かしてください'); process.exit(ok ? 0 : 1);
}
fs.writeFileSync(out, text); console.log('catalog.js', text.length, '字'); process.exit(0);
