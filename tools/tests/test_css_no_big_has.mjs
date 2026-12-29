// 大きい入れ物に :has() を付けると、盤の中が 1 つ変わるたびに画面全体の計算と塗り直しになる(2026-12-29 の「重すぎ」の原因の 1 つ)。
// 印(js/marks.js の h-…)を使っているかを確かめる。 node tools/tests/test_css_no_big_has.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('../../web/pc-firebase/css/', import.meta.url)), OK = ['.screen:has(.room-summary)']; // 一覧の画面だけに出る物
const BIG = /(?:^|[\s,}>~+])((?:html|body|\.(?:screen|play-screen|stage|tw|mp|mp-[vh]|app|main|boardwrap|table)(?![\w-]))[^\s,{>~+()]*(?:\([^)]*\)[^\s,{>~+()]*)*:has\([^)]*\))/g;
let bad = 0;
for (const f of readdirSync(dir).filter((x) => x.endsWith('.css'))) readFileSync(dir + f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).split('\n').forEach((line, i) => { for (const m of line.matchAll(BIG)) if (!OK.includes(m[1])) { bad++; console.log(`NG ${f}:${i + 1} ${m[1]}`); } });
console.log(bad ? `NG ${bad} 件(js/marks.js の印に替える)` : 'OK 大きい入れ物の :has() は無い'); process.exit(bad ? 1 : 0);
