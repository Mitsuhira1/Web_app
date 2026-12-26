// スマホ(390×844)で、欄を詰めた画面(css/pack.css の .pk)が縦に積まれ、欄が重ならず、枠の外へ出ないか(2026-12-24)
// 使い方: python3 -m http.server -d web 8400 を動かしてから  node tools/test_pack_mobile_browser.js [号機…]
// 1号機は rbmk.html の .vgrid(css/panel-c.css の終わり)
const { chromium } = require('playwright');
const { existsSync } = require('fs'), path = require('path');
const A = process.argv.slice(2), U0 = process.env.PPS_URL || 'http://127.0.0.1:8400/power-sim/';
const page = u => u === 'rbmk' ? 'rbmk.html' : u + '/index.html';
const PL = (A.length ? A : ['rbmk', 'pwr', 'bwr', 'bn800', 'candu6', 'vver1200', 'gthtr300', 'steam', 'gtcc', 'hydro']).filter(u => existsSync(path.join(__dirname, "..", page(u))));
(async()=>{const b=await chromium.launch();const U=PL;let ng=0,seen=0;for(let k=0;k<U.length;k+=3)await Promise.all(U.slice(k,k+3).map(async u=>{const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const p=await c.newPage(),o=[];p.on('pageerror',e=>{ng++;console.log('NG',u,e.message)});await p.goto(U0+page(u)+'?ic=rated&lang=ja');await p.waitForTimeout(2500);
const n=await p.evaluate(()=>{document.querySelectorAll('.ppf-ov').forEach(e=>e.remove());return document.querySelectorAll('button.dcs-tab').length});
for(let i=1;i<n-1;i++){const r=await p.evaluate(async i=>{const t=document.querySelectorAll('button.dcs-tab')[i];t.click();await new Promise(r=>setTimeout(r,500));const ps=[...document.querySelectorAll('.pk .panel,body[data-style] .view .vgrid .panel')].filter(e=>e.getClientRects().length);
const bad=ps.map(e=>{if(getComputedStyle(e).overflowX==='auto')return '';const x=e.getBoundingClientRect();let R=0,B=0,w='';for(const c of e.querySelectorAll('*')){if(c.closest('svg')&&c.tagName!='svg'||c.classList.contains('unit')&&c.closest('.dig'))continue;if(c.tagName==='svg'&&c.closest('.pps-pistol'))continue;/* 開閉器の絵は影のための透明な余白を持つ */{let q=c.parentElement,sc=false;for(;q&&q!==e;q=q.parentElement)if(getComputedStyle(q).overflowX==='auto'){sc=true;break}if(sc)continue}/* 横に動かせる表の中 */const y=c.getBoundingClientRect();if(!y.width||!y.height)continue;if(y.right-x.right>R){R=y.right-x.right;w=c.className.baseVal||c.className}if(y.bottom-x.bottom>B){B=y.bottom-x.bottom}}const s=(e.querySelector('.tagplate')||{}).textContent;return R>2||B>3||x.right>innerWidth+1?`${s} 右${R|0} 下${B|0} ${w}`:''}).filter(Boolean);
const q=ps.map(e=>e.getBoundingClientRect());let ov=0;for(let a=0;a<q.length;a++)for(let b=a+1;b<q.length;b++)if(Math.min(q[a].bottom,q[b].bottom)-Math.max(q[a].top,q[b].top)>2&&Math.min(q[a].right,q[b].right)-Math.max(q[a].left,q[b].left)>2)ov++;
return {t:t.textContent.trim(),n:ps.length,w:Math.min(999,...q.map(r=>r.width)),ov,bad}},i);if(r.n){seen+=r.n;const x=r.bad.concat(r.ov?['重なり '+r.ov]:[],r.w<300?['列がつぶれている '+(r.w|0)]:[]);if(x.length)ng++;o.push((x.length?'NG ':'ok ')+u+' '+r.t+' 枠 '+r.n+' '+x.join(' / '))}
}
console.log(o.join('\n'));await c.close()}));await b.close();if(seen<30)ng++;console.log(ng?'NG '+ng+' 件':'すべて ok');process.exit(ng?1:0)})()
