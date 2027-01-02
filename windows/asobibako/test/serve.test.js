// ファイルを渡す所の試験(Electron なしで動く): npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { ORIGIN, PUBLIC, TYPES, parseRange, resolve, createHandler } = require('../src/serve');
const ROOT = path.resolve(__dirname, '../../../web/pc-firebase');
const asked = [];
const get = createHandler(ROOT, Buffer.from('// page'), async (u, o) => { asked.push([u, o.headers.Range]); return new Response('v', { status: 206 }); });
const req = (p, headers) => get(new Request(ORIGIN + p, { headers }));

test('ページと種類', async () => {
  for (const [p, type] of [['/', 'text/html'], ['/js/app.js', 'text/javascript'], ['/worker.js', 'text/javascript'], ['/core/games/_utils.mjs', 'text/javascript'], ['/css/app.css', 'text/css'], ['/assets/ground/linen.webp', 'image/webp']]) {
    const r = await req(p);
    assert.strictEqual(r.status, 200, p);
    assert.ok(r.headers.get('content-type').startsWith(type), p);
  }
});
test('ページに、アプリ用の js が先に入り、ブラウザ用の js は外れる', async () => {
  const t = await (await req('/?demo=1')).text();
  assert.ok(t.indexOf('js/windows-app.js') > t.indexOf('Content-Security-Policy') && t.indexOf('js/windows-app.js') < t.indexOf('js/loading.js'));
  assert.ok(!t.includes('pwa.js'));
  assert.strictEqual(await (await req('/js/windows-app.js')).text(), '// page');
});
test('無いファイル・フォルダの外は返さない', async () => {
  for (const p of ['/nai.js', '/js', '/assets/rule-steps/nai.js', '/..%2f..%2fCLAUDE.md', '/%2e%2e%2f%2e%2e%2fCLAUDE.md', '/..%5c..%5cCLAUDE.md']) {
    assert.ok((await req(p)).status >= 400, p);
  }
  assert.strictEqual((await get(new Request('app://other/index.html'))).status, 404);
  assert.strictEqual(asked.length, 0);
});
test('入れていないルールの動画だけ、公開ページから読む', async () => {
  const r = await req('/assets/rule-steps/nai-step1.mp4', { Range: 'bytes=0-' });
  assert.strictEqual(r.status, 206);
  assert.deepStrictEqual(asked, [[PUBLIC + '/assets/rule-steps/nai-step1.mp4', 'bytes=0-']]);
  assert.strictEqual((await resolve(ROOT, ORIGIN + '/assets/rules/nai.mp4')).status, 404);
});
test('一部分だけの読み込み(Range)', async () => {
  assert.deepStrictEqual(parseRange('bytes=0-99', 1000), [0, 99]);
  assert.deepStrictEqual(parseRange('bytes=-10', 1000), [990, 999]);
  assert.strictEqual(parseRange('bytes=1000-', 1000), false);
  assert.strictEqual(parseRange(null, 1000), null);
  const r = await req('/audio/go_stone_1.mp3', { Range: 'bytes=0-3' });
  assert.strictEqual(r.status, 206);
  assert.strictEqual((await r.arrayBuffer()).byteLength, 4);
});
test('Web 版にあるファイルの種類を、全部知っている', () => {
  const skip = /^tools[\\/]|\.(md|py|cjs)$/;
  const unknown = fs.readdirSync(ROOT, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
    .map((e) => path.relative(ROOT, path.join(e.parentPath, e.name))).filter((f) => !skip.test(f) && !TYPES[path.extname(f).slice(1).toLowerCase()]);
  assert.deepStrictEqual(unknown, []);
});
