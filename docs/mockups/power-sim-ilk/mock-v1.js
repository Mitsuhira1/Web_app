const {chromium}=require('playwright');
const lang=process.argv[2]||'ja', W=+(process.argv[3]||1280), H=+(process.argv[4]||1024);
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:W,height:H}});
await p.goto('http://localhost:8400/power-sim/rbmk.html');await p.waitForTimeout(2500);
await p.evaluate(()=>{
 const R=(id,nm,cond,on)=>`<div class="ilkc" data-k="${id}"><span class="pps-npl">${nm}<small>${cond}</small></span><span class="brow b2"><button class="${on?'':'on'}">正常</button><button class="${on?'on':''}">除外</button></span><span class="indp"><span class="ind sq${on?' on':''}" data-lens="am">除外中</span></span></div>`;
 const P=(t,tag,rows)=>`<div class="panel" style="flex:none"><div class="pttl"><span class="mp">${t}</span> <span class="tagplate">${tag}</span></div><div class="ilkg">${rows.join('')}</div></div>`;
 const sec=document.createElement('section');sec.className='view';sec.id='view-prot';
 sec.innerHTML=`<div class="vgrid g3d">
 <div class="col">${P('原子炉 保護','65-01',[R('ascram','自動 AZ','圧力・出力・燃料温度 高',0),R('rodblk','制御棒 引抜阻止','出力 高・周期 短',0),R('mcp','主循環ポンプ 起動阻止','分離器水位 低',0)])}
 <div class="panel" style="flex:1;min-height:0"><div class="pttl"><span class="mp">除外 記録</span> <span class="tagplate">65-02</span></div>
 <table class="alm"><thead><tr><th>時刻</th><th>タグ</th><th>状態</th></tr></thead><tbody>
 <tr><td>00:41:12</td><td>65-14</td><td>除外</td></tr><tr><td>00:12:30</td><td>65-12</td><td>正常</td></tr><tr><td>00:09:05</td><td>65-12</td><td>除外</td></tr></tbody></table></div></div>
 <div class="col">${P('タービン 保護','65-11',[R('vactrip','真空 低 トリップ','復水器真空 60kPa 未満',0),R('tgreset','TG 復帰 阻止','潤滑油・制御油・真空 低',0),R('hold','保持 解除 阻止','車室温度 低・伸び差 大',0),R('dump','主蒸気ダンプ 開 阻止','復水器真空 低',1),R('tgear','ターニング 投入 阻止','回転中',0),R('sync','同期 投入 阻止','回転数 低',0),R('lube','潤滑油 停止 阻止','回転中',0)])}</div>
 <div class="col">${P('給水・復水 保護','65-21',[R('fp','給水ポンプ 起動 阻止','脱気器水位 低・入口弁 閉',0),R('fptrip','給水ポンプ トリップ','脱気器水位 低',0),R('cp','復水ポンプ 起動 阻止','ホットウェル水位 低',0)])}</div></div>`;
 document.getElementById('aux-c').after(sec);
 const t=document.createElement('button');t.dataset.view='prot';t.id='tabProt';t.textContent='保護装置';
 document.getElementById('tabAux').after(t);
 const st=document.createElement('style');st.textContent=`
 #tabs button[data-view]{width:auto!important;min-width:0!important;max-width:none!important;flex:1 1 0!important;padding:2px 4px!important}
 .ilkg{display:flex;flex-wrap:wrap;gap:12px 16px;padding:4px 2px}
 .ilkc{display:grid;grid-template-columns:auto 40px;gap:3px 6px;align-items:end}
 .ilkc>.pps-npl{grid-column:1/-1;height:auto!important;line-height:12px!important;padding:2px 3px!important;white-space:normal!important}
 .ilkc>.pps-npl small{display:block;font-size:9px;line-height:11px;color:#444}
 .ilkc>.indp{margin-bottom:4px}`;
 document.head.appendChild(st);
 sec.querySelectorAll('.brow.b2').forEach(br=>PPCtl.sel([...br.querySelectorAll('button')],{}));
});
if(lang!=='ja'){await p.click('#tabMain');}
await p.click('#tabProt');await p.evaluate(()=>window.dispatchEvent(new Event('resize')));await p.waitForTimeout(1200);
await p.screenshot({path:`prot-${lang}-${W}x${H}.png`});
await b.close();})();
