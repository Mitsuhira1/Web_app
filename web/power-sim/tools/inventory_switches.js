// 全号機・全初期条件のスイッチ・調節計・配管操作の弁の状態を、画面から読み取って JSON にする(docs/SWITCH-INITIAL-STATES.md の元)。
// 使い方: python3 -m http.server -d web 8400 を動かしてから node web/power-sim/tools/inventory_switches.js [号機] → switch-inventory.json
// 続けて node web/power-sim/tools/inventory_switches_md.js switch-inventory.json web/power-sim/docs/SWITCH-INITIAL-STATES.md
const {chromium}=require('playwright');const fs=require('fs');
const PL={rbmk:['rbmk.html',['cold_shutdown','hot_standby','low_power_test','rated']],pwr:['pwr/index.html',['cold_shutdown','hot_zero_power','rated']],
bwr:['bwr/index.html',['cold_shutdown','hot_zero','low_power','rated']],steam:['steam/index.html',['cold','load80','rated']],
gtcc:['gtcc/index.html',['cold','load50','load70','rated']],hydro:['hydro/index.html',['standby','load50','pumping','rated']]};
const only=process.argv[2];
(async()=>{const b=await chromium.launch();const out={};
for(const [k,[url,ics]] of Object.entries(PL)){ if(only&&only!==k)continue; out[k]={};
 for(const ic of ics){const p=await b.newPage({viewport:{width:1600,height:1000}});
  await p.addInitScript(()=>{localStorage.setItem('pps-lang','ja')});
  await p.goto('http://localhost:8400/power-sim/'+url+(url.includes('?')?'&':'?')+'noprofile=1');await p.waitForTimeout(2500);
  const okc=await p.evaluate(ic=>{const bs=[...document.querySelectorAll('[data-ic="'+ic+'"]')];if(!bs.length)return false;bs[0].click();return true},ic);
  await p.waitForTimeout(3000);
  out[k][ic]=await p.evaluate(()=>{
   const T=e=>(e?(e.getAttribute&&e.getAttribute('data-src'))||e.textContent:'').replace(/\s+/g,' ').trim();
   const skip='.alm,#settings,#saveModal,#mpPanel,.mp-panel,[id^="mp"],#simbar,header,.sim-head,#setPop,.modal,nav,.setwrap,.tabs,#tabs,.icbar,[data-ic],.rtbtn,.rbtn-rate,#rateGrid,.manwin,.scenwin,.w7,.trouble,.rep-panel,#hdr,.topbar';
   const lit=bt=>['on','sel','lit','act'].some(c=>bt.classList.contains(c))||bt.getAttribute('aria-pressed')==='true';
   const btns=[...document.querySelectorAll('button')].filter(bt=>!bt.closest(skip)&&!bt.closest('[data-ic]')&&!/^(menuBtn|mobModeBtn|manualBtn|mpBtn|setBtn|gearBtn|tab\w*)$/.test(bt.id));
   const rows=[];const map=new Map();
   for(const bt of btns){
    const w=bt.closest('.pps-sel,.pps-guard,.pps-pistol,.ma');
    const grp=w||bt.closest('.pps-cells>*,.ilkg>*,.prow,.row,.pps-row,.eqrow,.brow,.grow,.ubtns')||bt.parentElement;
    let r=map.get(grp);
    if(!r){
     const panel=grp.closest('.panel,.pnl,.box,fieldset,.sect,section');
     let ttl='';if(panel){const h=panel.querySelector('.pttl .mp,.pttl,.ptitle,.phead,h2,h3,legend,.ttl,.title,.secthead,.sh,.sect-h,.st,.hd,.head');ttl=T(h).slice(0,40);}
     const tab=grp.closest('[id^="view-"],[id$="Tab"],#main,#diag,.view,.tabpane,[id^="tab-"],.pps-scope,#viewMain,#mainView')||(document.getElementById('tabMain')&&!grp.closest('#diagWrap,#diaWrap,#diagbox,#view-pipe')?{id:'main'}:null);
     let lab='';
     {const f=grp.querySelector(':scope>.pps-npl,:scope>.lb2,:scope>.pn,:scope>.lab,:scope>.nm,:scope>span:first-child:not(.lamp):not(.stat):not(.grow):not(.pps-box)');if(f&&!f.matches('button'))lab=T(f);}
     const cell=grp.closest('.pps-cells>*,.ilkg>*,.pps-cell,.cell');
     if(!lab&&cell){const f=cell.querySelector('.pps-npl,.lab,.lb,.lb2,.nm,.pn');if(f)lab=T(f);}
     if(!lab){let s=grp.previousElementSibling;if(s&&!s.querySelector('button')&&s.tagName!=='BUTTON')lab=T(s).slice(0,30);}
     if(!lab&&grp.classList.contains('ma'))lab=T(grp.querySelector('.ma-tag,.ma-nm'));
     r={tab:tab?tab.id||tab.className:'',panel:ttl,lab,kind:w?(w.className.match(/pps-sel|pps-guard|pps-pistol|ma/)||[''])[0]:'btn',btn:[]};
     map.set(grp,r);rows.push(r);}
    r.btn.push({id:bt.id||bt.getAttribute('data-act')||'',t:T(bt).slice(0,24),on:lit(bt),nogo:bt.classList.contains('nogo')});
   }
   let SIM0=null;try{SIM0=(0,eval)('sim')}catch(e){}
   const ma=[];const seenMa=new Set();
   for(const m of document.querySelectorAll('.ma[data-ma]')){const id=m.dataset.ma;if(seenMa.has(id))continue;seenMa.add(id);
     const d=(window.PPSMA&&PPSMA.defs||{})[id]||{};
     let v=T(m.querySelector('.ma-v .seg7sr'))||'';
     if(!v&&d.get){try{v=Math.round(d.get(SIM0)*100)+'%'}catch(e){v=''}}
     const a=m.querySelector('[data-ma-k="a"]'),mm=m.querySelector('[data-ma-k="m"]');
     const mode=a?(a.classList.contains('on')?'自動':(mm&&mm.classList.contains('on')?'手動':'')):'';
     const unit=T(m.querySelector('.unit'));
     ma.push({id,name:T(m.querySelector('.ma-tag b')),tag:T(m.querySelector('.ma-tag span')),kind:m.classList.contains('ma-sp')?'設定器':'調節計',v:v?(v+(unit&&!/%$/.test(v)?' '+unit:'')):'',mode,acts:[...m.querySelectorAll('button')].map(b=>b.getAttribute('data-act')||b.getAttribute('data-ma-k')).join(' ')});}
   try{for(const [id,d] of Object.entries(PPSMA.defs||{})){if(seenMa.has(id))continue;let v='',mode='';
     try{v=d.kind==='sp'?(Math.round(d.sp(SIM0)*100)/100)+(d.unit?' '+d.unit:''):Math.round(d.get(SIM0)*100)+'%'}catch(e){}
     try{if(d.auto&&d.isAuto)mode=d.isAuto(SIM0)?'自動':'手動'}catch(e){}
     ma.push({id,name:d.name,tag:d.tag,kind:d.kind==='sp'?'設定器':'調節計',v,mode,acts:d.acts?Object.values(d.acts).join(' '):''});}}catch(e){}
   return {rows:rows.filter(r=>!/pps-sel|pps-guard|pps-pistol|^ma$/.test(r.kind)&&r.tab&&!/diaTab|diagTab|tabDia/.test(r.tab)&&!/全体監視|全件/.test(r.btn.map(b=>b.t).join(''))),ma};});
  // 配管操作の弁
  out[k][ic].pv=await p.evaluate(async()=>{
   let SIM=null;try{SIM=(0,eval)('sim')}catch(e){};const sim=SIM;
   const st=g=>{const c=g.getAttribute('class')||'';return /is-o/.test(c)?'開':/is-m/.test(c)?'動作中':/is-c/.test(c)?'閉':c;};
   if(window.PPSHooks&&document.getElementById('tabSys')){
     const S=PPSHooks.getSnapshot(),B=S.bop,U=S.ui,res=[];const P=v=>v==null?null:Math.round(v*100);
     const add=(sec,id,lab,pos,ctl,extra)=>res.push({sec,id,lab,ctl:!!ctl,pos:P(pos),st:extra||''});
     B.mcp.forEach((q,i)=>{add('主循環','sv'+i,'P-'+(i+1)+' 吸込弁',q.inP);add('主循環','dv'+i,'P-'+(i+1)+' 吐出弁',q.outP);});
     add('主循環','einj','ECCS 注入弁',B.eccs.vPos,false,'('+B.eccs.vMode+')');
     add('主蒸気・タービン','msiv','主蒸気隔離弁',U.msivOpen?1:0);
     add('主蒸気・タービン','dump','ダンプ弁',B.dumpFrac/0.6,true,B.dump&&B.dump.auto?'自動':'手動');
     add('主蒸気・タービン','tcv','加減弁(タービン弁)',S.state.turbineValve,true);
     add('主蒸気・タービン','vb','真空破壊弁',B.cond.vbP);
     B.pol.forEach((q,i)=>add('復水・給水','pol'+i,'脱塩器 '+'AB'[i]+' 入口弁',q.vP));
     add('復水・給水','dalv','脱気器 水位調整弁',B.da.lvValve,true,B.da.lvAuto?'自動':'手動');
     add('復水・給水','dast','脱気器 加熱蒸気弁',B.da.stValve,true,B.da.stAuto?'自動':'手動');
     B.fw.forEach((q,i)=>{add('復水・給水','fi'+i,'ПЭН-'+(i+1)+' 入口弁',q.inP);add('復水・給水','fo'+i,'ПЭН-'+(i+1)+' 出口弁',q.outP);});
     add('復水・給水','fv','給水調節弁',U.feedValve,true,U.feedAuto?'自動':'手動');
     add('復水・給水','hw','ホットウェル 補給弁',B.hw.valve,true,B.hw.auto?'自動':'手動');
     B.sdc.forEach((q,i)=>{add('ECCS・停止時冷却','si'+i,'停止時冷却 ループ'+(i+1)+' 入口弁',q.inP);add('ECCS・停止時冷却','so'+i,'停止時冷却 ループ'+(i+1)+' 出口弁',q.outP);});
     return res;}
   const t=document.getElementById('tabDiaBtn')||document.getElementById('tabDiag')||document.getElementById('tabDia'); if(t)t.click();
   await new Promise(r=>setTimeout(r,300));
   const op=document.querySelector('[data-sysmode="op"]'); if(!op)return [];
   op.click(); await new Promise(r=>setTimeout(r,500));
   const sel=document.getElementById('sysSec'); const res=[];const seen=new Set();
   for(const o of [...sel.options]){ sel.value=o.value; sel.dispatchEvent(new Event('change')); await new Promise(r=>setTimeout(r,700));
     const texts=[...document.querySelectorAll('#ppMimic text, #ppMimic *')].filter(x=>!x.children.length||x.tagName==='text').map(x=>{const b=x.getBoundingClientRect();return {t:x.textContent.trim(),x:b.x+b.width/2,y:b.y+b.height/2}}).filter(x=>x.t&&!/^[\d.\s-]+$/.test(x.t));
     for(const g of document.querySelectorAll('#ppMimic .vt')){const id=g.dataset.vt; if(seen.has(id))continue; seen.add(id);
       const b=g.getBoundingClientRect(),cx=b.x+b.width/2,cy=b.y+b.height/2;
       let best=null,bd=1e9;for(const x of texts){const d=Math.hypot(x.x-cx,(x.y-cy)*1.3);if(d<bd){bd=d;best=x;}}
       const ctl=!!g.querySelector('path[fill="none"]');
       let pos=null;try{if(sim&&sim.pv&&sim.pv[id])pos=sim.pvPos(id)}catch(e){}
       res.push({sec:o.textContent.trim(),id,lab:best&&bd<60?best.t:'',ctl,pos:pos==null?null:Math.round(pos*100),st:st(g)});}
   }
   return res;});
  console.error(k,ic,okc,out[k][ic].rows.length,out[k][ic].ma.length);await p.close();}}
fs.writeFileSync(process.env.OUT||('switch-inventory'+(only?'-'+only:'')+'.json'),JSON.stringify(out));await b.close();})();
