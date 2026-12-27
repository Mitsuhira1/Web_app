// OP-RBMK-01〜03 を手順書どおりに通し、「自動」を 0.5 % で先に押せば行き過ぎず約 5 % に落ち着くか。node tools/test_rbmk_op03.js
const E=require('../js/engine.js'),B=require('../js/rbmk-bop.js');
const [,,delay='0',mode='book',TT='120']=process.argv;
const sim=E.createSimulator('rbmk1000','cold_shutdown'),bop=B.create(sim,'cold_shutdown',{role:'op',malfunctions:false}),pumps=[0,0,0,0,0,0,0,0];
const act=a=>{const r=bop.act(a);if(r!==true&&r!==undefined)console.log('!',a,r)};let t=0,auto=false;const run=n=>{for(let i=0;i<n;i++){bop.step(1,pumps);if(auto)bop.rodAuto(1);sim.step(1,1);t++}};
['ascram','rodblk','mcp','fp','cp','vactrip','tgreset','hold','dump','tgear','sync','lube'].forEach(k=>act('byp-'+k+'-off'));
act('dw-start');act('mu-start-1');for(let k=0;k<1800&&bop.hw.level<-240;k++)run(1);act('cp-start-1');act('cw-start-1');act('hepa-open');for(let k=0;k<3600&&bop.da.level<1.9;k++)run(1);act('fw-in-open-1');act('fwiso-open');act('fwmfv-open');act('fwvent-open');run(200);act('fwvent-close');run(30);act('fw-start-1');run(10);act('fw-out-open-1');run(40);
for(const i of [0,4,1,5]){act('mcp-in-open-'+(i+1));run(45);pumps[i]=1;run(15);act('mcp-out-open-'+(i+1));run(45)}
act('sdc-out-close-1');run(25);act('sdc-stop-1');act('sdc-in-close-1');for(const a of ['lube-start','hyd-start','tgear-on','auxst-open','gland-start','vb-close'])act(a);run(30);act('vp-start');
bop.act('msbyp-close');act('msdrn-open');bop.msivOpen=true;for(let k=0;k<4&&0;k++);
bop.dump&&(bop.dump.set=2.4);let guard=0;while(sim.getState().drumPressureMPa<1.2&&guard++<16000)run(1);
sim.resetTurbine();sim.setCountTime(10);run(30);sim.setStartupMode(true);sim.startupRef();sim.commandRods(sim.rodInsertion||1,'ALL');bop.rx.tcorr=false;bop.rx.pset=5;
const S=()=>sim.getState();const P=l=>{const s=S(),u=s.nuclear;console.log(l,'t',t,'棒',Object.values(s.rodGroups).map(v=>(v*700).toFixed(0)).join('/'),'束%',u.fluxPct.toPrecision(3),'熱%',(s.thermalFrac*100).toFixed(2),'周期',u.periodS===Infinity?'∞':u.periodS.toFixed(0),'dpm',u.surDpm.toFixed(2),'p',s.drumPressureMPa.toFixed(2),'void',s.voidFrac.toFixed(3),s.rodBlock?s.rodBlockWhy.join():'',s.azActive?'AZ!':'')};
P('臨界前');let n=0;while(S().rodInsertion*700>560.5&&n++<3000){const s=S();if(Math.abs(s.rodTarget-s.rodInsertion)<1e-5&&!s.rodBlock&&s.nuclear.surDpm<=0.4)sim.stepRods(-1,'ALL','med');run(1)}
sim.holdRods();run(60);P('560');sim.startupRecord&&sim.startupRecord();
let t0=t,last=t,ins=0,all=false,wait=0;while(S().nuclear.fluxPct<4&&t-t0<9000&&!S().azActive){const s=S(),T=s.nuclear.periodS,f=s.nuclear.fluxPct;
if(f>=0.5&&!all){all=true;auto=true;P('0.5% 全棒へ')}
const st=Math.abs(s.rodTarget-s.rodInsertion)<1e-5;
if(all){}
else if(st&&!s.rodBlock&&(T<=0||T>+TT)&&t-last>=5){sim.stepRods(-1,'C','slow');last=t}run(1);if((t-t0)%60===0&&f>0.3)P('  ')}console.log('挿入',ins,'臨界操作から',t-t0);
P('4%');for(let k=0;k<+delay;k++){const T=S().nuclear.periodS;if(t-last>=10&&T>0&&T<60){sim.stepRods(1,'ALL','slow');last=t;ins++}run(1)}P('切替');sim.setRodGroup&&sim.setRodGroup('ALL');auto=sim.autoPermit();bop.rx.auto=auto;console.log('auto',auto);let mx=0;for(let k=0;k<900&&!S().azActive;k++){run(1);mx=Math.max(mx,S().nuclear.fluxPct);if(k%60===0)P('自動')}
P('終');console.log('最大束%',mx.toFixed(1),(bop.msgs||[]).slice(-6).map(m=>m.msg).join(' / '),(sim.events||[]).slice(-6).map(e=>e.message||e.msg||e.text||JSON.stringify(e)).join(' / '))
const ok=!S().azActive&&mx<6&&Math.abs(S().nuclear.fluxPct-5)<0.3;console.log((ok?'ok ':'NG ')+'手順書どおりで AZ-5 にならず、中性子束 約 5 %(最大 '+mx.toFixed(1)+' %)');process.exit(ok?0:1);
