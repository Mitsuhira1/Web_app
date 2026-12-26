// 調節計・設定器(js/mastation.js)の字・キー・窓が箱からはみ出さないか、低すぎて潰れていないか(全号機・全タブ・系統盤の切替)。
// サーバーは web を 8400。node tools/test_mastation_browser.js [号機,…] [ja|en|ru] [幅x高さ] [画像の出力先]
const {chromium}=require('playwright');const U={rbmk:'rbmk.html',pwr:'pwr/index.html',bwr:'bwr/index.html',bn800:'bn800/index.html',candu6:'candu6/index.html',vver1200:'vver1200/index.html',gthtr300:'gthtr300/index.html',steam:'steam/index.html',gtcc:'gtcc/index.html',hydro:'hydro/index.html'};
const only=(process.argv[2]||Object.keys(U).join()).split(','),lang=process.argv[3]||'ja',[W,H]=(process.argv[4]||'1920x1080').split('x').map(Number),OUT=process.argv[5];
(async()=>{const b=await chromium.launch(),q=only.slice();let bad=0,tot=0;await Promise.all([0,1,2].map(async()=>{while(q.length){const u=q.shift(),p=await (await b.newContext({viewport:{width:W,height:H},deviceScaleFactor:OUT?2:1})).newPage();
p.on('pageerror',e=>{bad++;console.log(u,'ERR',e.message)});
await p.addInitScript(l=>{localStorage.setItem('pps-profile',JSON.stringify({name:'t',icon:'',done:true}));localStorage.setItem('pps-snd','0');localStorage.setItem('pps-lang',l);localStorage.setItem('pps_lang',l)},lang);
await p.goto('http://127.0.0.1:8400/power-sim/'+U[u]+'?ic=rated',{waitUntil:'domcontentloaded',timeout:40000});await p.waitForTimeout(3500);await p.evaluate(()=>document.querySelectorAll('.ppf-ov').forEach(o=>o.remove()));
const seen={};const n=await p.evaluate(()=>document.querySelectorAll('.dcs-tab').length);
for(let i=0;i<n;i++){await p.evaluate(i=>document.querySelectorAll('.dcs-tab')[i].click(),i);await p.waitForTimeout(450);
const subs=await p.evaluate(()=>[...document.querySelectorAll('#sysBar button')].filter(e=>e.offsetWidth).length);
for(let j=0;j<Math.max(1,subs);j++){if(subs){await p.evaluate(j=>[...document.querySelectorAll('#sysBar button')].filter(e=>e.offsetWidth)[j].click(),j);await p.waitForTimeout(350);}
const r=await p.evaluate(()=>[...document.querySelectorAll('.ma')].filter(e=>e.offsetWidth).map(e=>{const R=e.getBoundingClientRect(),k=R.width/e.offsetWidth,o=[],g=document.createRange();
const inb=(q,B,n,m)=>{if(q.left<B.left-m*k||q.right>B.right+m*k||q.top<B.top-m*k||q.bottom>B.bottom+m*k)o.push(n+' '+[B.left-q.left,q.right-B.right,B.top-q.top,q.bottom-B.bottom].map(x=>(x/k).toFixed(1)))};
e.querySelectorAll('.ma-tag,.ma-bd,.ma-dig,.ma-kc button').forEach(c=>inb(c.getBoundingClientRect(),R,c.className||c.textContent,.5));
e.querySelectorAll('.ma-kc button').forEach(c=>{const B=c.getBoundingClientRect();[...c.childNodes].forEach(t=>{g.selectNodeContents(t.nodeType===3?t:c);if(t.nodeType===3){g.selectNode(t);inb(g.getBoundingClientRect(),B,'字「'+t.data+'」',-1)}else inb(t.getBoundingClientRect(),B,'矢印',-1)})});
e.querySelectorAll('.ma-tag>*').forEach(c=>{g.selectNodeContents(c);inb(g.getBoundingClientRect(),e.querySelector('.ma-tag').getBoundingClientRect(),'名札「'+c.textContent+'」',c.tagName==='B'?1.2:0)});
const V=e.querySelector('svg.ma-m').getBoundingClientRect();e.querySelectorAll('svg.ma-m text').forEach(t=>inb(t.getBoundingClientRect(),V,'目盛「'+t.textContent+'」',0));
return {id:e.id,n:e.querySelector('.ma-tag').textContent,h:e.offsetHeight,kb:Math.min(...[...e.querySelectorAll('.ma-kc button')].map(b=>b.offsetHeight)),o}}));
tot+=r.length;for(const x of r){if(x.kb<18)x.o.push('キーの高さ '+x.kb);if(x.o.length){bad++;console.log(u,'タブ'+i+'-'+j,x.n,'高さ'+x.h,x.o.join(' / '))}
if(OUT&&!seen[x.id]){seen[x.id]=1;await p.locator('[id="'+x.id+'"]').screenshot({path:OUT+'/'+u+'-'+i+'-'+x.id+'.png',timeout:5000}).catch(()=>{})}}}}
await p.close()}}));console.log(bad?bad+' 件':'すべて ok',lang,W+'x'+H,tot+' 個');await b.close();process.exit(bad?1:0)})();
