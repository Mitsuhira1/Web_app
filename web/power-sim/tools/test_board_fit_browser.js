// 盤の欄が画面の高さ・幅からこぼれていないか(全号機・全タブ・6 つの画面の大きさ)。こぼれた物だけ出る。サーバーは power-sim を 8766。node tools/test_board_fit_browser.js [号機,…] [ja|en|ru]
const {chromium}=require('playwright');const U={rbmk:'rbmk.html',pwr:'pwr/',bwr:'bwr/',bn800:'bn800/',candu6:'candu6/',vver1200:'vver1200/',gthtr300:'gthtr300/',steam:'steam/',gtcc:'gtcc/',hydro:'hydro/'};
const only=(process.argv[2]||Object.keys(U).join()).split(','),lang=process.argv[3]||'ja',base=process.argv[4]||'http://127.0.0.1:8766/';
(async()=>{const b=await chromium.launch();for(const u of only){const c=await b.newContext({viewport:{width:1920,height:966},locale:'ja-JP'});const p=await c.newPage();
await p.addInitScript(l=>{localStorage.setItem('pps-profile',JSON.stringify({name:'t',icon:'',done:true}));localStorage.setItem('pps-snd','0');localStorage.setItem('pps-lang',l);localStorage.setItem('pps_lang',l)},lang);
await p.goto(base+U[u]);await p.waitForTimeout(2500);
for(const [w,h] of [[1920,966],[1920,1080],[1920,900],[1366,768],[1280,800],[2560,1080]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(500);
const r=await p.evaluate(async()=>{const o=[],V=document.querySelector('#views');for(const t of [...document.querySelectorAll('#tabs button,.dcs-tab')].filter((e,i,a)=>a.indexOf(e)===i&&e.offsetWidth&&!/系統盤|SYSTEM BOARD/.test(e.textContent))){t.click();await new Promise(r=>setTimeout(r,350));if(!V||!V.classList.contains('b4'))continue;const R=V.getBoundingClientRect(),bad=[...V.querySelectorAll('.b4p')].filter(e=>{const q=e.getBoundingClientRect();return q.width&&(q.right>R.right+3||q.bottom>R.bottom+3)}).length;const a=V.clientHeight-12;if(V.__need>a||bad)o.push(t.textContent.trim()+' n='+V.__n+' need='+V.__need+' avail='+a+' 外='+bad)}return o});
if(r.length)console.log(u,w+'x'+h,r.join(' | '));}
await c.close();}console.log('done',only);await b.close();process.exit(0)})();
