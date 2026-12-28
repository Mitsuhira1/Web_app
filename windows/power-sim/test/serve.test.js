// ファイルを渡す所の試験(Electron なしで動く): npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { ORIGIN, TYPES, parseRange, createHandler } = require('../src/serve');
const get = createHandler(path.resolve(__dirname, '../../../web/power-sim'));
const req = (p, headers) => get(new Request(ORIGIN + p, { headers }));

test('ページと種類', async () => {
  for (const [p, type] of [['/', 'text/html'], ['/pwr/', 'text/html'], ['/js/menu.js', 'text/javascript'], ['/css/menu.css', 'text/css'], ['/docs/manual-pwr.pdf', 'application/pdf'], ['/sound/switch_01.flac', 'audio/flac']]) {
    const r = await req(p);
    assert.strictEqual(r.status, 200, p);
    assert.ok(r.headers.get('content-type').startsWith(type), p);
  }
});
test('「/」の無いフォルダは「/」を付けて開き直す', async () => {
  const r = await req('/pwr?rate=2');
  assert.strictEqual(r.status, 301);
  assert.strictEqual(r.headers.get('location'), ORIGIN + '/pwr/?rate=2');
});
test('無いファイル・フォルダの外は返さない', async () => {
  assert.strictEqual((await req('/nai.js')).status, 404);
  for (const p of ['/..%2f..%2fCLAUDE.md', '/%2e%2e%2f%2e%2e%2fCLAUDE.md', '/..%5c..%5cCLAUDE.md']) {
    assert.ok((await req(p)).status >= 400, p);
  }
  assert.strictEqual((await get(new Request('app://other/index.html'))).status, 404);
});
test('一部分だけの読み込み(Range)', async () => {
  assert.deepStrictEqual(parseRange('bytes=0-99', 1000), [0, 99]);
  assert.deepStrictEqual(parseRange('bytes=900-', 1000), [900, 999]);
  assert.deepStrictEqual(parseRange('bytes=-10', 1000), [990, 999]);
  assert.strictEqual(parseRange('bytes=1000-', 1000), false);
  assert.strictEqual(parseRange(null, 1000), null);
  const r = await req('/sound/switch_01_up.wav', { Range: 'bytes=0-3' });
  assert.strictEqual(r.status, 206);
  assert.strictEqual(await r.text(), 'RIFF');
});
test('ブラウザ版にあるファイルの種類を、全部知っている', () => {
  const root = path.resolve(__dirname, '../../../web/power-sim'), skip = /^(tools|preview)[\\/]|\.(md|tsv|gitkeep)$/;
  const unknown = require('fs').readdirSync(root, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
    .map((e) => path.relative(root, path.join(e.parentPath, e.name))).filter((f) => !skip.test(f) && !TYPES[path.extname(f).slice(1).toLowerCase()]);
  assert.deepStrictEqual(unknown, []);
});
