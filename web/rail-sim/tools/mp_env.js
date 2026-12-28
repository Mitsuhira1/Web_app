/* マルチプレイの検査の土台: 本物の規則(database-rules.json)を入れた Firebase のエミュレータと、別々の人のブラウザ。
 * 要る物(初めの 1 回だけ。フォルダは環境変数 RAIL_FB): npm i firebase@11.0.1 と、
 *   https://storage.googleapis.com/firebase-preview-drop/emulator/firebase-database-emulator-v4.11.2.jar を db.jar の名前で置く。Java が要る
 * 本番の Firebase にはつながない(匿名ログインだけは、ここで作った偽の返事を使う) */
'use strict';
const { chromium } = require('playwright'), { spawn } = require('child_process'), fs = require('fs'), path = require('path'), DIR = process.env.RAIL_FB, PORT = +process.env.RAIL_FB_PORT || 9100, NS = 'railwaysim-6d61f-default-rtdb', H = { Authorization: 'Bearer owner' };
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), base = `http://127.0.0.1:${PORT}`;
exports.db = async (p, m, b) => { const r = await fetch(`${base}/${p}.json?ns=${NS}`, { method: m || 'GET', headers: H, body: b === undefined ? undefined : JSON.stringify(b) }); return r.json(); };
/* その人だけ通信を切る・戻す */
exports.cut = (p, v) => p.evaluate(async v => { const q = await import('https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js'), A = await import('https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js'), d = q.getDatabase(A.getApp()); (v ? q.goOffline : q.goOnline)(d); }, v);
exports.open = async o => {
  const j = spawn('java', ['-jar', path.join(DIR, 'db.jar'), '--host', '127.0.0.1', '--port', String(PORT)], { stdio: 'ignore' }); process.on('exit', () => j.kill());
  for (let i = 0; ; i++) { try { const r = await fetch(`${base}/.settings/rules.json?ns=${NS}`, { method: 'PUT', headers: H, body: fs.readFileSync(__dirname + '/../database-rules.json') }), t = await r.text(); if (!r.ok) { console.log('NG 規則が入らない', t); process.exit(1); } break; } catch (e) { if (i > 60) throw e; await new Promise(r => setTimeout(r, 250)); } }
  const br = await chromium.launch(), out = { br, errs: [] };
  out.person = async (uid, name) => {
    const cx = await br.newContext({ viewport: { width: (o && o.w) || 1920, height: (o && o.h) || 1080 }, deviceScaleFactor: (o && o.s) || 1 }), now = Math.floor(Date.now() / 1000);
    const tok = b64({ alg: 'none', typ: 'JWT' }) + '.' + b64({ iss: 'https://securetoken.google.com/railwaysim-6d61f', aud: 'railwaysim-6d61f', provider_id: 'anonymous', auth_time: now, user_id: uid, sub: uid, iat: now, exp: now + 36000, firebase: { identities: {}, sign_in_provider: 'anonymous' } }) + '.';
    const js = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    await cx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', headers: js, body: fs.readFileSync(path.join(DIR, 'node_modules/firebase', path.basename(new URL(r.request().url()).pathname))) }));
    await cx.route(/identitytoolkit|securetoken/, r => { const u = r.request().url(); r.fulfill({ contentType: 'application/json', headers: js, body: JSON.stringify(/signUp/.test(u) ? { idToken: tok, refreshToken: 'r', expiresIn: '36000', localId: uid } : /lookup/.test(u) ? { users: [{ localId: uid, lastLoginAt: '1', createdAt: '1' }] } : { id_token: tok, access_token: tok, refresh_token: 'r', expires_in: '36000', user_id: uid }) }); });
    await cx.route('**/js/firebase-config.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(__dirname + '/../js/firebase-config.js', 'utf8').replace(/databaseURL: '[^']+'/, `databaseURL: '${base}?ns=${NS}'`) }));
    await cx.addInitScript(([n, t]) => { if (!localStorage['rail-mp-name'] && n) localStorage['rail-mp-name'] = n; window.RS_TAKEOVER = t; }, [name, (o && o.take) || 40000]);
    const p = await cx.newPage(); p.setDefaultTimeout(20000); p.on('pageerror', e => out.errs.push(name + ': ' + e.stack)); p.on('console', m => { if (m.type() === 'error' || /permission/i.test(m.text())) out.errs.push(name + ' 記録: ' + m.text()); }); p.cx = cx; await p.goto('http://localhost:8400/rail-sim/'); await p.waitForTimeout(400); return p;
  };
  out.close = async () => { await br.close(); j.kill(); }; return out;
};
