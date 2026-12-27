/* 知らせの文が出る・消える、時間がたつ、で部品が動かないこと。web/ を 8400 番で出しておく。node tools/test_still.js [路線 0/1] */
const { chromium } = require('playwright');
(async () => {
  const LINE = +process.argv[2] || 0, br = await chromium.launch(), p = await br.newPage({ viewport: { width: 1920, height: 1080 } }), out = new Set(); p.setDefaultTimeout(5000); let n = 0, seen = new Set(); p.on('pageerror', e => out.add('エラー ' + e.message));
  await p.goto('http://localhost:8400/rail-sim/'); await p.waitForTimeout(300);
  const snap = r => p.evaluate(r => { window.__e = window.__e || new Map(); const m = {}, R = document.querySelector(r); R.querySelectorAll('button,select,output,label,th,.form,.now,.cap,.steps,.chg,.log,.list,.col,.keys,.pick,.tt,.bar,h1,h2,dl,.foot,#overs').forEach(e => { if (e.closest('#menu1') && r !== '#menu1') return; const b = e.getBoundingClientRect(); if (!b.width) return; if (!__e.has(e)) __e.set(e, __e.size); m[__e.get(e)] = [Math.round(b.left), e.closest('.log,.chg,.steps,.list') && !e.matches('.log,.chg,.steps,.list') ? 0 : Math.round(b.top), Math.round(b.width), Math.round(b.height), (e.className || e.tagName) + ' ' + e.textContent.slice(0, 12)]; }); return m; }, r);
  const same = (a, b, w) => { n++; for (const k in a) if (b[k] && a[k].slice(0, 4).join() !== b[k].slice(0, 4).join()) out.add(w + ': ' + a[k][4] + ' ' + a[k].slice(0, 4) + ' → ' + b[k].slice(0, 4)); };
  const msgs = async w => { for (const [s, over] of await p.evaluate(() => [...document.querySelectorAll('.msg,.mm')].filter(e => e.textContent && e.offsetWidth).map(e => [e.textContent, e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1]))) { seen.add(s); if (over) out.add(w + ': 文が切れる ' + s); } };
  // 始めの画面: 路線を替えても、右の欄の部品が動かない(要素は作り直されるので、並び順で比べる)
  const L = []; for (const k of [0, 1]) { await p.click(`[data-line="${k}"]`); await p.waitForTimeout(200); L.push(await p.evaluate(() => [...document.querySelectorAll('#f .bar button, #f h1, #f dl, #f .pick, #f .books, #f .go, #menu .net .tt')].map(e => { const b = e.getBoundingClientRect(); return [e.className || e.tagName, Math.round(b.left), Math.round(b.top), Math.round(b.width)].join(); }))); } L[0].forEach((q, i) => { if (q !== L[1][i]) out.add('始めの画面: ' + q + ' → ' + L[1][i]); });
  await p.click(`[data-line="${LINE}"]`); await p.evaluate(() => RS.pick(8, 2)); await p.click('#f .go'); await p.waitForSelector('#m1 .bar', { timeout: 60000 }); await p.evaluate(() => { RS.hold(true); });
  const now = () => p.evaluate(() => RS.draw.now()), go = async t => { await p.click(`#m1 .bar button:text-is("${t}")`); await now(); };
  for (const t of ['在線・進路', '運転整理', '通告', '設備状態', 'ダイヤ']) {
    await go(t); const a = await snap('#m1');
    const B = p.locator('#m1 .form button, #m1 .mbox button, #m1 .efoot button'), c = await B.count(); for (let r = 0; r < 2; r++) for (let i = 0; i < c; i++) { const b = B.nth(i); if (!await b.isVisible() || await b.isDisabled() || (await b.getAttribute('id'))) continue; await b.click(); await now(); await msgs(t); same(a, await snap('#m1'), t + ' ボタン' + i); }
    if (t === '通告') for (const s of ['区間', '電話の駅', '設備', '駅', '列車']) { const q = p.locator(`#m1 [aria-label="${s}"]`), k = await q.locator('option').count(); for (const i of [0, k >> 2, k >> 1, k - 1]) { await q.selectOption({ index: i }); await now(); same(a, await snap('#m1'), t + ' ' + s + ' を選ぶ'); } }
    if (t === '設備状態') { const q = p.locator('#m1 .equip tr:has(td)'), k = await q.count(); for (let i = 0; i < k; i += Math.ceil(k / 14)) { await q.nth(i).click(); await now(); same(a, await snap('#m1'), t + ' を選ぶ'); if (await p.locator('#m1 .efoot button').first().isEnabled()) for (const x of ['反位', '単独解除']) { await p.click(`#m1 .efoot button:text-is("${x}")`); await now(); await msgs(t); same(a, await snap('#m1'), t + ' ' + x); } } }
    for (let i = 0; i < 8; i++) { await p.evaluate(() => { RS.w.run(75); RS.draw.now(); }); same(a, await snap('#m1'), t + ' 時間がたつ'); }
  }
  // 列車のメニュー
  await go('運転整理'); for (const i of [2, 6, 11]) { await p.locator('#m1 .list tr').nth(i).click(); if (!await p.locator('#menu1').count()) continue; const a = await snap('#menu1'); await p.evaluate(() => { document.querySelector('#menu1 .mm').textContent = '走行中の列車は運休にできません'; }); await msgs('メニュー'); same(a, await snap('#menu1'), 'メニュー'); await p.keyboard.press('Escape'); }
  console.log(`路線${LINE} 比べた回数 ${n} 出た文 ${seen.size}: ${[...seen].join(' / ')}`); console.log(out.size ? [...out].slice(0, 40).join('\n') + '\nNG ' + out.size : '動いた物なし'); if (out.size) process.exitCode = 1; await br.close();
})();
