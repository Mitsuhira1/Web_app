// 3号機: 冷態から臨界の後、OP-BWR-03 の手順 1(A群。0.1 % と 10 分の上昇 4 ℃ 未満で引抜、0.7 %〔1.05 MPa 以上は 3 %〕と 9 ℃ 超で挿入)で 6.8 MPa まで上がるか。node tools/test_bwr_heatup.js [old = 前の手順。途中で止まる]
const fs=require('fs'),path=require('path'),vm=require('vm');const BASE=path.join(__dirname,'..');const RULE=process.argv[2]||'new';
const sb={console,Math,Number,String,Array,Object,Boolean,Date,JSON,isFinite,isNaN,parseFloat,parseInt,Intl,Set,Map};sb.window=sb;sb.globalThis=sb;
['js/plants/faults.js','js/plants/pipe-valves.js','js/nuke-inst.js','js/bop-common.js','js/plants/engine-bwr.js','js/bwr-bop.js','js/motor-bus.js','js/op-limits.js'].forEach(f=>vm.runInNewContext(fs.readFileSync(path.join(BASE,f),'utf8'),sb,{filename:f}));
const s=sb.PowerPlantSimBWR.createSimulator('cold_shutdown'),b=new sb.BwrBOP.BwrBOP(s,'cold_shutdown');const S=()=>s.getState();const run=n=>{for(let i=0;i<n;i++)b.step(1,1)};
const A=(...x)=>x.forEach(a=>{const r=b.act(a);if(typeof r==='string'||r===false)console.log('!',a,r)});const V=(...x)=>x.forEach(v=>{const r=s.valveCmd(v,true);if(typeof r==='string')console.log('!v',v,r)});
A('dw-start','mu-start-1');run(700);Object.keys(s.pv).filter(k=>/^(msiv|msI|msO|msDrn|fwpS|fwpD|fwL|mfv|fwVent|rcS|rcD|rec|cpD|cwD|hvac|og)/i.test(k)).forEach(k=>s.valveCmd(k,true));
A('cp-start-1','pol-0-use');run(200);s.valveCmd('fwVent',false);A('cw-start-1','lube-start','ehc-start');run(30);A('tdrain-open','auxst-open');run(20);A('gland-start','vb-close','og-rec-on','sjae-start-1');run(200);A('n2-makeup-on');run(160);A('n2-makeup-off','rcw-start-2','rsw-start-2');run(30);
s.setRecircPump&&s.setRecircPump(0.45);s.startRecircPump(0);run(60);s.startRecircPump(1);run(60);A('rfp-start-3','rwcu-start-1','rwcu-dem-0-use','rhr-stop-1','rhr-mode-off','mode-startup','irm-auto-on');run(60);
for(let i=0;i<10;i++){s.moveRods(-1/48);run(120);}
let g=()=>S().powerFrac*100;let w=0;while(g()<0.1&&w<7200){run(30);w+=30}console.log('APRM0.1 after',w,'rod',S().rodInsertion,'scram',S().scramActive);
s.selectRodGroup(1);const UP=+process.argv[3]||3;let H=[];const t0=s.t;let T0=S().coolantTempC,mk=s.t,ops=0,swap=false,mx=0,last=0;
let H2=g(),t5=s.t,T5=T0;
while(s.t-t0<9*3600){run(30);const p=g(),x=S();const up10=H.length>20?x.coolantTempC-H[H.length-20]:0;mx=Math.max(mx,p);
 if(p>=(x.pressureMPa>=1.05?UP:0.7)||(RULE==='new'&&up10>9&&s.t-last>=600)){s.moveRods(1/48);ops++;last=s.t}else if(p<=0.1){s.moveRods(-1/48);ops++;last=s.t}
 else if(RULE==='new'&&s.t-last>=600&&H.length>20&&x.coolantTempC-H[H.length-20]<4&&!(p>1.5*H2)){s.moveRods(-1/48);ops++;last=s.t}
 H.push(x.coolantTempC);H2=p;
 if(!swap&&x.pressureMPa>=1.05){swap=true;A('rfp-start-1','rfp-stop-3')}
 if(s.t-mk>=1800){console.log(((s.t-t0)/3600).toFixed(1)+'h',x.coolantTempC.toFixed(0)+'C',x.pressureMPa.toFixed(2)+'MPa','APRM',p.toFixed(2),'max',mx.toFixed(2),'+'+(x.coolantTempC-T0).toFixed(0),'lvl',(x.waterLevelM||0).toFixed(2),'rod',x.rodInsertion.toFixed(3),'ops',ops,x.scramActive?'SCRAM':'');T0=x.coolantTempC;mk=s.t;mx=0;if(x.scramActive)break}
 if(x.pressureMPa>=6.8){console.log('DONE',((s.t-t0)/3600).toFixed(2),'h',x.coolantTempC.toFixed(0),'ops',ops);break}}
console.log(s.events.slice(-4).map(e=>e.msg).join('|'));
console.log(S().pressureMPa>=6.8&&!S().scramActive?'全部 ok':'NG 6.8 MPa に届かない');process.exit(S().pressureMPa>=6.8?0:1);
