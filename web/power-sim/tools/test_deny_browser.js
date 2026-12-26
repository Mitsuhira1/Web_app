// 全号機の盤のボタンを全部押し、無反応・無音の物を並べる(js/ctl-deny.js が音を足した物は「無音だった」)。サーバーは power-sim を 8766。node tools/test_deny_browser.js 号機,… 初期条件の番号,…
const {chromium}=require('playwright');const U={rbmk:'rbmk.html',pwr:'pwr/',bwr:'bwr/',bn800:'bn800/',candu6:'candu6/',vver1200:'vver1200/',gthtr300:'gthtr300/',steam:'steam/',gtcc:'gtcc/',hydro:'hydro/'};
const us=process.argv[2].split(','),ics=(process.argv[3]||'0,2').split(',');
(async()=>{const b=await chromium.launch();for(const u of us)for(const ic of ics){const p=await (await b.newContext({viewport:{width:1920,height:1080},locale:'ja-JP'})).newPage();const er=[];p.on('pageerror',e=>er.push(e.message));p.on('dialog',d=>d.dismiss());
await p.addInitScript(()=>{localStorage.setItem('pps-profile',JSON.stringify({name:'t',icon:'',done:true}));window.__denyLog=[]});
await p.goto('http://127.0.0.1:8766/'+U[u]);await p.waitForTimeout(1500);
const icn=await p.evaluate(i=>{const e=[...document.querySelectorAll('.icbtn,[data-ic]')].filter((x,j,a)=>x.tagName==='BUTTON'),n=[...new Set(e.map(x=>x.dataset.ic))];const k=n[Math.min(i,n.length-1)];const x=e.find(x=>x.dataset.ic===k);x&&x.click();return k+'/'+n.length},+ic);await p.waitForTimeout(600);
const out=await p.evaluate(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),res=[],cost=[];const tabs=[...document.querySelectorAll('#tabs button,.dcs-tab')].filter((e,i,a)=>a.indexOf(e)===i&&e.offsetWidth&&!/系統盤/.test(e.textContent));
for(const t of tabs){t.click();await W(250);const V=document.querySelector('#views')||document.body;
for(const e of [...V.querySelectorAll('button')]){if(!e.isConnected||!e.offsetWidth||e.closest('.ma'))continue;const r=e.getBoundingClientRect();if(!r.width)continue;const x=r.x+r.width/2,y=r.y+r.height/2,h=document.elementFromPoint(x,y);const pn=e.closest('.panel,.sect'),tg=pn&&(pn.querySelector('.tagplate,.tagno,.tag,.tno')||{}).textContent,g=e.closest('.pps-cells>div,.prow,.vc,.mot,.pps-npl'),nm=(tg||'')+' '+((e.previousElementSibling||{}).textContent||'').trim().slice(0,14)+'>'+(e.textContent.trim()||e.id||e.title).slice(0,14)+' #'+(e.id||e.dataset.act||e.dataset.bact||e.dataset.a||'');
const hit=h&&(e===h||e.contains(h));const T=t.textContent.trim();
if(!hit){res.push([T,'届かない',nm+' ←'+(h?(h.className&&h.className.baseVal===undefined?h.className:h.tagName):'外')]);continue}
if(e.disabled||e.classList.contains('nogo')||e.getAttribute('aria-disabled')==='true')continue;
const n0=__denyLog.length,t0=performance.now();for(const k of ['pointerdown','mousedown','pointerup','mouseup'])e.dispatchEvent(new (k[0]==='p'?PointerEvent:MouseEvent)(k,{bubbles:true,cancelable:true,clientX:x,clientY:y,button:0,pointerId:1}));e.click();cost.push(performance.now()-t0);await W(12);
const l=__denyLog[n0];if(!l)res.push([T,'対象外',nm]);else if(!l.ch&&!l.snd)res.push([T,'無音だった',nm]);else if(l.ch==='止')res.push([T,'途中で止',nm]);}}
cost.sort((a,b)=>a-b);return {res,med:cost[cost.length>>1],max:cost[cost.length-1],n:cost.length}});
const G={};out.res.forEach(r=>{const k=r[1]+' ['+r[0]+']';(G[k]=G[k]||[]).push(r[2])});console.log('=== '+u+' '+icn+' 押した数 '+out.n+' 中央 '+out.med.toFixed(1)+'ms 最大 '+out.max.toFixed(0)+' err '+er.length+(er[0]||''));for(const k in G)console.log('  '+k+' '+G[k].length+': '+G[k].join(' | ').slice(0,1500));
await p.close();}await b.close();process.exit(0)})();
