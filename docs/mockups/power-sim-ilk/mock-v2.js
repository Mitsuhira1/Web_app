const {chromium}=require('playwright');
const lang=process.argv[2]||'ja', W=+(process.argv[3]||1280), H=+(process.argv[4]||1024);
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:W,height:H}});
await p.goto('http://localhost:8400/power-sim/rbmk.html');await p.waitForTimeout(2500);
await p.evaluate(()=>{
 const R=(nm,cond,on)=>`<div class="ilkc"><span class="pps-npl">${nm}<small>${cond}</small></span><span class="brow b2"><button class="${on?'':'on'}">正常</button><button class="${on?'on':''}">除外</button></span></div>`;
 const items=[R('自動 AZ','圧力・出力・燃料温度 高'),R('制御棒 引抜阻止','出力 高・周期 短'),R('主循環ポンプ 起動阻止','分離器水位 低'),
 R('給水ポンプ 保護','脱気器水位 低・入口弁 閉'),R('復水ポンプ 起動阻止','ホットウェル水位 低'),
 R('真空 低 トリップ','復水器真空 低'),R('TG 復帰 阻止','潤滑油・真空 低'),R('保持 解除 阻止','車室温度 低・伸び差 大'),R('主蒸気ダンプ 開 阻止','復水器真空 低',1),
 R('ターニング 投入 阻止','回転中'),R('同期 投入 阻止','回転数 低'),R('潤滑油 停止 阻止','回転中')];
 const pn=document.createElement('div');pn.className='panel';pn.style.flex='none';
 pn.innerHTML=`<div class="pttl"><span class="mp">保護 除外</span> <span class="tagplate">65-01</span></div><div class="ilkg">${items.join('')}</div>`;
 document.querySelector('#view-lfd .lfmap').after(pn);
 const st=document.createElement('style');st.textContent=`
 #view-lfd .lfmap{flex:1;min-height:0}
 .ilkg{display:grid;grid-template-columns:repeat(6,1fr);gap:8px 4px;padding:2px 0;justify-content:space-between;grid-template-columns:repeat(6,max-content)!important}
 .ilkc{display:flex;flex-direction:column;align-items:center;gap:3px}
 .ilkc>.pps-npl{align-self:stretch;height:auto!important;line-height:11px!important;padding:2px 2px!important;white-space:normal!important;min-height:36px;display:flex!important;flex-direction:column;justify-content:center}
 .ilkc>.pps-npl small{display:block;font-size:8.5px;line-height:10px;color:#444}`;
 document.head.appendChild(st);
 pn.querySelectorAll('.brow.b2').forEach(br=>PPCtl.sel([...br.querySelectorAll('button')],{}));
});
await p.click('#tabs [data-view="lfd"]');await p.evaluate(()=>window.dispatchEvent(new Event('resize')));await p.waitForTimeout(1200);
await p.screenshot({path:`lfd-${lang}-${W}x${H}.png`});
await b.close();})();
