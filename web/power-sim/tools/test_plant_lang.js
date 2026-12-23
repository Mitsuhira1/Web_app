// 4〜7号機の英語・ロシア語の表: 読み込み・訳もれ(記録に出る文・盤の札)・日本語の残りを調べる
const fs = require('fs'), R = __dirname + '/../', rd = f => fs.readFileSync(R + f, 'utf8'), J = /[\u3040-\u30ff\u3400-\u9fff]/; let ng = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'NG   ') + m); if (!c) ng++; };
for (const [u, n] of [['bn800', 4], ['candu6', 5], ['vver1200', 6], ['gthtr300', 7]]) {
  const h = rd(u + '/index.html'), at = s => h.indexOf(s); global.window = {}; global.LANG = 'en'; global._word = null; eval(rd(`${u}/${u}-i18n.js`)); const L = window.PPS_PAGE_LANG, T = L.t;
  const w = l => s => { const i = l === 'en' ? 0 : 1; if (s in T) return T[s][i]; for (const r of L.re) if (r[0].test(s)) return s.replace(r[0], r[1 + (l === 'ru' && r[2] != null ? 1 : 0)]); return null; };
  ok(at(`${u}-i18n.js`) > 0 && at(`${u}-i18n.js`) < at('i18n-page.js') && at('i18n-page.js') < at('lang-lock.js') && (h.match(/class="setopt langbtn"/g) || []).length === 3, `${n}号機 読み込みの順と言語のボタン`);
  const bad = Object.entries(T).filter(([k, v]) => v.length !== 2 || v.some(x => J.test(x))); ok(!bad.length, `${n}号機 表 ${Object.keys(T).length} 語に日本語が残っていない ${bad.map(b => b[0]).join('、')}`);
  // 記録に出る決まった文 (つなぎ合わせの無い物) が全部訳せる
  const ev = [...rd(`js/plants/engine-${u}.js`).matchAll(/_event\('[A-Z0-9_]+', '([^']+)'\)/g)].map(m => m[1]).filter(s => J.test(s)), tabs = [...rd(`${u}/${u}-tabs.js`).matchAll(/(?:ttl|strip\('[^']*',|cell|ind|kv)\(?\s*'([^']+)'/g)].map(m => m[1]).filter(s => J.test(s) && !/ $/.test(s));   // 後ろに番号が付く言葉(「循環水 」など)は除く
  for (const l of ['en', 'ru']) { global._word = w(l); const m = [...new Set(ev.concat(tabs))].filter(s => { const x = global._word(s); return x == null || J.test(x); }); ok(!m.length, `${n}号機 ${l}: 記録の文と盤の札 ${new Set(ev.concat(tabs)).size} 件 ${m.length ? '訳もれ ' + m.join('、') : ''}`); }
}
console.log(ng ? ng + ' 件 NG' : '全部 ok'); process.exit(ng ? 1 : 0);
