/* ブラウザ版とアプリの画面が同じかを確かめる: node test/compare.js [号機...] [--size=1600x900] [--lang=en] [--same-engine] [--self] [--save]
 * --same-engine は、ブラウザ版もアプリと同じ Chromium で開いて比べる(Chromium の版の違いを除く)。
 * --self は、ブラウザ版どうしを比べる(試験そのもののぶれを知るため)。
 * メニューと全10基の全部のタブを、同じ時刻・同じ乱数・止めた時計で開き、点(ピクセル)と部品の位置・字を比べる。
 * 違う物は test/out/ に、ブラウザ版(-web)とアプリ(-app)の画像を残す。playwright が要る。 */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, _electron } = require('playwright');
const APP = path.resolve(__dirname, '..'), WEB = path.resolve(APP, '../../web/power-sim');
const PAGES = { menu: 'index.html', rbmk: 'rbmk.html', pwr: 'pwr/', bwr: 'bwr/', bn800: 'bn800/', candu6: 'candu6/', vver1200: 'vver1200/', gthtr300: 'gthtr300/', steam: 'steam/', gtcc: 'gtcc/', hydro: 'hydro/' };
const args = process.argv.slice(2), opt = (k, d) => (args.find((a) => a.startsWith('--' + k + '=')) || '=' + d).split('=')[1];
const [W, H] = opt('size', '1600x900').split('x').map(Number), LANG = opt('lang', 'ja'), SELF = args.includes('--self'), SAME = args.includes('--same-engine');
const names = args.filter((a) => !a.startsWith('--')); const list = names.length ? names : Object.keys(PAGES);
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const { createHandler, ORIGIN } = require('../src/serve');

// 比べる時だけ: 乱数を決まった並びにし、初めのプロフィールの窓を出さない
const init = (lang) => {
  Math.random = () => 0.37;   // 揺らぎの乱数を止める
  try { localStorage.setItem('pps-lang', lang); localStorage.setItem('pps-profile', JSON.stringify({ name: '試験', icon: 'd:op', done: true })); } catch (e) {}
};
const layout = () => {
  const r = [];
  document.querySelectorAll('body *').forEach((e) => {
    if (e.closest('#syncNeedle')) return;   // 同期検定器の針は回り続けるので、読む時で向きが違う
    const b = e.getBoundingClientRect(); if (!b.width || !b.height) return;
    const own = [].filter.call(e.childNodes, (n) => n.nodeType === 3).map((n) => n.data.trim()).join('');
    r.push([e.tagName, e.id, b.x.toFixed(1), b.y.toFixed(1), b.width.toFixed(1), b.height.toFixed(1), own, getComputedStyle(e).color].join('|'));
  });
  return r;
};

/* 部品が同じか。動いている計器は、同じブラウザどうしでも読むたびに値が少し違う(--self で分かる)ので、
 * 数字は「桁の形」だけ、位置は 3px まで(針)を同じとみなす。種類・id・字・色の違いは許さない */
const shape = (s) => s.replace(/^-(?=0(\.0+)?$)/, '').replace(/\d/g, '0');   // 「-0.00」と「0.00」も同じとみなす
function same(l, m) {
  if (l === m) return true; if (!m) return false;
  const p = l.split('|'), q = m.split('|'); if (p.length !== q.length) return false;
  return p.every((v, i) => v === q[i] || (i >= 2 && i <= 5 ? Math.abs(v - q[i]) <= 3 : i >= 6 && shape(v) === shape(q[i])));
}

async function run(page, base, name) {
  const errors = [], shots = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  // 読み込む前から時計を止めておく(読み込みの速さの違いで、計器の揺らぎがずれないように)
  await page.clock.install({ time: new Date('2026-12-24T03:00:00+09:00') });
  await page.clock.pauseAt(new Date('2026-12-24T03:01:00+09:00'));
  await page.addInitScript(init, LANG);
  await page.goto(base + PAGES[name], { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready.then(() => 1));
  await new Promise((r) => setTimeout(r, 700));   // 字・絵の読み込みを待つ
  await page.clock.runFor(3000);
  const tabs = name === 'menu' ? await page.$$eval('.htab', (a) => a.map((b) => '#' + b.id))
    : await page.$$eval('button.dcs-tab', (a) => a.map((b, i) => { b.dataset.cmp = i; return '[data-cmp="' + i + '"]'; }));
  for (const t of tabs.length ? tabs : [null]) {
    if (t) await page.$eval(t, (b) => b.click());
    await page.clock.runFor(1500);
    await page.evaluate(() => document.fonts.ready.then(() => 1));
    shots.push({ tab: t, png: await page.screenshot({ animations: 'disabled' }), dom: await page.evaluate(layout) });
  }
  return { errors, shots };
}

(async () => {
  const handler = createHandler(WEB);
  const srv = http.createServer(async (q, s) => {
    const r = await handler(new Request(ORIGIN + q.url, { headers: q.headers.range ? { Range: q.headers.range } : {} }));
    const h = Object.fromEntries(r.headers); if (h.location) h.location = h.location.replace(ORIGIN, '');
    s.writeHead(r.status, h); s.end(Buffer.from(await r.arrayBuffer()));
  }).listen(0, '127.0.0.1'); await new Promise((r) => srv.on('listening', r));
  const web = 'http://127.0.0.1:' + srv.address().port + '/';
  const br = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
  const ud = fs.mkdtempSync(path.join(require('os').tmpdir(), 'powersim-'));
  const el = await _electron.launch({ executablePath: require('electron'), args: [...(process.getuid && process.getuid() === 0 ? ['--no-sandbox'] : []), '--force-device-scale-factor=1', APP], env: { ...process.env, POWERSIM_USER_DATA: ud } });
  let ng = 0, tabsN = 0;
  await el.firstWindow();
  const diffPage = await br.newPage();
  for (const name of list) {
    const tab = () => br.newPage({ viewport: { width: W, height: H }, locale: 'ja' });
    // アプリの側は、ページごとに新しい窓を使う
    const win = async () => {
      const [p] = await Promise.all([el.waitForEvent('window'), el.evaluate(({ app }) => app.emit('second-instance'))]);
      await (await el.browserWindow(p)).evaluate((w, z) => { w.setContentSize(z[0], z[1]); }, [W, H]);
      await p.waitForLoadState('load'); await p.setViewportSize({ width: W, height: H });
      return p;
    };
    const wp = SAME ? await win() : await tab(), ap = SELF ? await tab() : await win();
    const [a, b] = await Promise.all([run(wp, web, name), run(ap, SELF ? web : ORIGIN + '/', name)]);
    for (let i = 0; i < Math.max(a.shots.length, b.shots.length); i++) {
      const x = a.shots[i], y = b.shots[i]; tabsN++;
      if (!x || !y) { ng++; console.log('NG ' + name + ' タブの数が違う'); break; }
      const d = await diffPage.evaluate(async ([p, q]) => {
        const px = async (s) => { const m = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()); const c = new OffscreenCanvas(m.width, m.height).getContext('2d'); c.drawImage(m, 0, 0); return c.getImageData(0, 0, m.width, m.height); };
        const u = await px(p), v = await px(q); if (u.width !== v.width || u.height !== v.height) return { size: [u.width, u.height, v.width, v.height] };
        let n = 0, max = 0; for (let k = 0; k < u.data.length; k += 4) { const e = Math.max(Math.abs(u.data[k] - v.data[k]), Math.abs(u.data[k + 1] - v.data[k + 1]), Math.abs(u.data[k + 2] - v.data[k + 2])); if (e) n++; if (e > max) max = e; } return { n, max, all: u.data.length / 4 };
      }, [x.png.toString('base64'), y.png.toString('base64')]);
      const dom = x.dom.filter((l, k) => !same(l, y.dom[k])).length + Math.abs(x.dom.length - y.dom.length);
      const bad = d.size || dom || (SAME && d.n > d.all * 0.02); if (bad) ng++;
      if (bad || args.includes('--save')) { const f = path.join(OUT, name + '-' + i); fs.writeFileSync(f + '-web.png', x.png); fs.writeFileSync(f + '-app.png', y.png); const k = x.dom.findIndex((l, j) => !same(l, y.dom[j])); if (k >= 0) console.log('   ' + x.dom[k] + '\n   ' + y.dom[k]); }
      console.log((bad ? 'NG ' : 'ok ') + name + ' ' + (x.tab || '') + ' 違う点 ' + (d.size ? '大きさ ' + d.size : d.n + ' / ' + d.all + '(色の差の最大 ' + d.max + ')') + '・部品 ' + x.dom.length + '(違い ' + dom + ')');
    }
    if (String(a.errors) !== String(b.errors)) { ng++; console.log('NG ' + name + ' エラーが違う', { web: a.errors, app: b.errors }); } else if (a.errors.length) console.log('   ' + name + ' 両方に同じエラー: ' + a.errors.join(' / ').slice(0, 300));
    await Promise.all([wp.close(), ap.close()]);
  }
  await el.close(); await br.close(); srv.close(); fs.rmSync(ud, { recursive: true, force: true });
  console.log(ng ? 'NG ' + ng + ' 件' : 'すべて同じ(' + list.length + ' ページ・' + tabsN + ' 画面)'); process.exit(ng ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
