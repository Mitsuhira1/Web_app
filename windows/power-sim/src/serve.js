/* ブラウザ版(web/power-sim/)のファイルを、app://power-sim/ で画面に渡す。
 * file:// で開くと、fetch(シナリオ・音)や import、保存の区切りがブラウザ版と違ってしまうので、
 * サイトと同じ扱いになる独自の URL を使う。通信はしない(パソコンの中のファイルを読むだけ)。 */
'use strict';
const path = require('path');
const fs = require('fs');

const SCHEME = 'app';
const HOST = 'power-sim';
const ORIGIN = SCHEME + '://' + HOST;

const TYPES = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8', txt: 'text/plain; charset=utf-8', md: 'text/plain; charset=utf-8',
  svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', woff2: 'font/woff2',
  mp3: 'audio/mpeg', wav: 'audio/wav', flac: 'audio/flac', pdf: 'application/pdf'
};

/* URL → { file } / { redirect } / { status }。root の外は決して返さない */
async function resolve(root, url) {
  const u = new URL(url);
  if (u.host !== HOST) return { status: 404 };
  let p;
  try { p = decodeURIComponent(u.pathname); } catch (e) { return { status: 400 }; }
  if (p.includes('\0') || p.includes('\\')) return { status: 400 };
  const file = path.join(root, p);
  const rel = path.relative(root, file);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return { status: 403 };
  let st;
  try { st = await fs.promises.stat(file); } catch (e) { return { status: 404 }; }
  if (!st.isDirectory()) return { file: file };
  // フォルダの URL は、サイトと同じく「/」を付けてから index.html を返す
  if (!u.pathname.endsWith('/')) return { redirect: u.pathname + '/' + u.search };
  const index = path.join(file, 'index.html');
  return fs.existsSync(index) ? { file: index } : { status: 404 };
}

/* 「Range: bytes=a-b」→ [先頭, 末尾]。無ければ null、範囲外は false */
function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header || '');
  if (!m || (!m[1] && !m[2])) return null;
  let a, b;
  if (!m[1]) { a = Math.max(0, size - Number(m[2])); b = size - 1; }
  else { a = Number(m[1]); b = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1; }
  return a > b || a >= size ? false : [a, b];
}

function createHandler(root) {
  return async function (request) {
    try {
      const r = await resolve(root, request.url);
      if (r.redirect) return new Response(null, { status: 301, headers: { Location: ORIGIN + r.redirect } });
      if (!r.file) return new Response('', { status: r.status });
      const body = await fs.promises.readFile(r.file);
      const headers = {
        'Content-Type': TYPES[path.extname(r.file).slice(1).toLowerCase()] || 'application/octet-stream',
        'Accept-Ranges': 'bytes',
        'X-Content-Type-Options': 'nosniff'
      };
      const range = parseRange(request.headers.get('Range'), body.length);
      if (range === false) return new Response('', { status: 416, headers: { 'Content-Range': 'bytes */' + body.length } });
      if (range) {
        headers['Content-Range'] = 'bytes ' + range[0] + '-' + range[1] + '/' + body.length;
        return new Response(body.subarray(range[0], range[1] + 1), { status: 206, headers: headers });
      }
      return new Response(body, { status: 200, headers: headers });
    } catch (e) {
      console.error('読み込めませんでした:', request.url, e);
      return new Response('', { status: 500 });
    }
  };
}

module.exports = { TYPES, SCHEME, HOST, ORIGIN, resolve, parseRange, createHandler };
