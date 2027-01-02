/* Web 版(web/pc-firebase/)のファイルを、app://asobibako/ で画面に渡す。
 * file:// で開くと、js の import・worker・保存の区切りが Web 版と違ってしまうので、サイトと同じ扱いになる独自の URL を使う。
 * exe に入れていないルールの動画だけは、公開ページから読んで渡す。 */
'use strict';
const path = require('path');
const fs = require('fs');

const SCHEME = 'app';
const HOST = 'asobibako';
const ORIGIN = SCHEME + '://' + HOST;
const PUBLIC = 'https://mitsuhira1.github.io/Web_app/pc-firebase';

const TYPES = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', webmanifest: 'application/manifest+json',
  txt: 'text/plain; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg',
  woff2: 'font/woff2', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', mp4: 'video/mp4', bin: 'application/octet-stream'
};

/* URL → { file } / { remote } / { status }。root の外は決して返さない */
async function resolve(root, url) {
  const u = new URL(url);
  if (u.host !== HOST) return { status: 404 };
  let p;
  try { p = decodeURIComponent(u.pathname); } catch (e) { return { status: 400 }; }
  if (p.includes('\0') || p.includes('\\')) return { status: 400 };
  if (p === '/') p = '/index.html';
  const file = path.join(root, p);
  const rel = path.relative(root, file);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return { status: 403 };
  try { if ((await fs.promises.stat(file)).isFile()) return { file: file }; } catch (e) { /* 無い */ }
  if (/^\/assets\/rule-steps\/[\w.-]+\.mp4$/.test(p)) return { remote: PUBLIC + p };
  return { status: 404 };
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

/* index.html をアプリ用にする。アプリの js をほかの js より先に読み、ブラウザ用の pwa.js(Service Worker・
 * 「ウィンドウの大きさは変えられません」など)は外す */
function appPage(html) {
  for (const [from, to] of [['<title>', '<script src="js/windows-app.js"></script>\n<title>'], ['<script defer src="pwa.js"></script>', '']]) {
    if (html.split(from).length !== 2) throw new Error('index.html に ' + from + ' が見つかりません');
    html = html.replace(from, to);
  }
  return html;
}

/* page: 画面の側に足す js の中身(src/page.js)。fetchRemote: 公開ページから読む時に使う(Electron の net.fetch) */
function createHandler(root, page, fetchRemote) {
  return async function (request) {
    try {
      if (new URL(request.url).pathname === '/js/windows-app.js') {
        return new Response(page, { headers: { 'Content-Type': TYPES.js } });
      }
      const r = await resolve(root, request.url);
      if (r.remote) {
        const range = request.headers.get('Range');
        try { return await fetchRemote(r.remote, { headers: range ? { Range: range } : {} }); }
        catch (e) { return new Response('', { status: 504 }); }   // ネットが無い
      }
      if (!r.file) return new Response('', { status: r.status });
      let body = await fs.promises.readFile(r.file);
      if (path.relative(root, r.file) === 'index.html') {
        body = Buffer.from(appPage(body.toString('utf8')));
      }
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

module.exports = { TYPES, SCHEME, HOST, ORIGIN, PUBLIC, resolve, parseRange, createHandler };
