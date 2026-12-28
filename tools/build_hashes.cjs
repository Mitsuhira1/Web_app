// あそび箱(web/pc-firebase)の全ファイルの「中身の印(SHA-256)」の一覧 hashes.json を作る。
// 公開の処理(.github/workflows/pages.yml)だけが動かす。作った物はコミットしない(手元で古い一覧が残ると、直した物が出なくなる)。
// sw.js は、開くたびにこの一覧を 1 つだけ読み、中身が変わっていないファイルは保存した物を使う。一覧が無い時は、前と同じく毎回ネットに確かめる。
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..', 'web', 'pc-firebase');
const files = {};
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name), rel = path.relative(ROOT, p).split(path.sep).join('/');
    if (e.isDirectory()) { if (rel !== 'assets/rule-steps') walk(p); continue; } // ルールの動画(300MB)は保存しない
    if (rel === 'hashes.json' || rel === 'sw.js') continue;
    files[rel] = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').slice(0, 20);
  }
})(ROOT);
fs.writeFileSync(path.join(ROOT, 'hashes.json'), JSON.stringify({ files }));
console.log('hashes.json', Object.keys(files).length, 'ファイル');
