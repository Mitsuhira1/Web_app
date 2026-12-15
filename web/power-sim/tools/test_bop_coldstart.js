// 冷態停止から、盤のボタン(data-act の名前)だけで定格近くまで上げられるかを見る
const E=require('../js/engine.js'),B=require('../js/rbmk-bop.js');
const sim=E.createSimulator('rbmk1000','cold_shutdown');
const bop=B.create(sim,'cold_shutdown',{role:'op',malfunctions:false});
const pumps=[0,0,0,0,0,0,0,0];
let t=0,rodAuto=false;
function act(a){const r=bop.act(a);if(r!==true)console.log('  ! '+a+' -> '+r);}
function run(sec,label){for(let i=0;i<sec;i++){bop.step(1,pumps);
  if(rodAuto)bop.rodAuto(1);
  sim.step(1,1);t++;}
  if(!label&&!bop.msgs.length)return;const s=sim.getState(),b=bop.getState();
  console.log((label||'').padEnd(22),'t',t,'P',(s.powerFrac*100).toFixed(2),'th',(s.thermalFrac*100).toFixed(1),'p',s.drumPressureMPa.toFixed(2),'lvl',(s.drumLevelIndicated*100).toFixed(0),'rod',(s.rodInsertion*100).toFixed(0),
  'rpm',b.tb.rpm.toFixed(0),'vac',b.cond.vac.toFixed(0),'vib',b.tb.vib.toFixed(1),'dexp',b.tb.dexp.toFixed(2),'brk',b.tb.brk,'MWe',s.electricMW.toFixed(0),'trip',s.turbineTripped,'hw',b.hw.level.toFixed(0),'da',b.da.level.toFixed(2),'az',s.azActive,
  bop.msgs.length?('| '+bop.msgs.map(m=>m.msg).join(' / ')):'');bop.msgs.length=0;}
// 冷態停止はインターロックがすべて除外(自動 AZ も切)。起動の前に、局所出力タブ 65-01 の 12 個を使用へ戻す
if(!(bop.byp.mcp&&bop.byp.dump&&!bop.rx.ascram))console.log('  ! 冷態停止なのにインターロックが除外になっていない');
['ascram','rodblk','mcp','fp','cp','vactrip','tgreset','hold','dump','tgear','sync','lube'].forEach(k=>act('byp-'+k+'-off'));
// 冷態はホットウェル・脱気器とも水位が低い。補給弁(自動)でホットウェルを張ってから復水ポンプ、脱気器が張れてから給水ポンプ
if(bop.act('cp-start-1')!=='ホットウェルの水位が低い')console.log('  ! 水位が低いのに復水ポンプが起動した');
act('cw-start-1'); act('hepa-open');
{let k=0;for(;k<1800&&bop.hw.level<-240;k++)run(1);run(1,'ホットウェル 張込 '+k+' 秒');}
act('cp-start-1');
if(bop.act('fw-start-1')!=='脱気器の水位が低い')console.log('  ! 脱気器が空なのに給水ポンプが起動した');
{let k=0;for(;k<3600&&bop.da.level<1.5;k++)run(1);run(1,'脱気器 張込 '+Math.round(k/60)+' 分');}
act('fw-start-1'); act('fw-out-open-1'); run(20);
// 高圧電動機は 1 台ずつ、前の 1 台が回り切ってから起動する (同時に起動すると所内母線の電圧が下がる。js/motor-bus.js)
pumps[0]=1; run(2); act('mcp-out-open-1'); run(15); pumps[4]=1; run(2); act('mcp-out-open-5'); run(15);
act('lube-start'); act('hyd-start'); act('tdrain-open'); act('tgear-on'); act('auxst-open'); act('gland-start'); act('vb-close'); act('vp-start');
run(600,'補機 起動');
// 4% までは手で引く(制御棒の自動は中性子束 4% から。2026-12-08 第3段階)。反応度計と中間レンジの周期を見て、保持点・引抜阻止の間は待つ
for(let k=0;k<7200&&sim.getState().nuclear.fluxPct<4;k++){const s=sim.getState(),T=s.nuclear.nis.ranges.IR.periodS,rho=s.reactivity.totalPcm;
  if(k%10===0&&!s.rodBlock){if(rho<-150)sim.stepRods(-1,'ALL','fast');else if(!(T>0)||T>120)sim.stepRods(-1,'C','slow');else if(T<50)sim.stepRods(1,'C','slow');}
  run(1);}
run(1,'4% 手動');
if(!sim.autoPermit())console.log('  ! 4% でも自動を入れられない');
rodAuto=true; bop.rx.pset=5; bop.rx.tcorr=false;
run(1800,'5%');
bop.rx.pset=12; run(3600,'12% 昇圧'); run(3600,'12% 昇圧2');
sim.resetTurbine(); act('sc-auto'); act('hold-750'); act('rate-2');
// 冷えたタービンは 750 rpm で暖機。車室が温まり伸び差が落ち着くと、保持点を上げられる
if(bop.act('hold-3000')!=='車室の温まりが足りない')console.log('  ! 冷えたままで 3000 rpm へ上げられた');
{let k=0;for(;k<3600&&bop.holdBlock(3000);k+=60)run(60);run(1,'暖機 '+Math.round(k/60)+' 分');}
act('hold-3000');
run(300,'昇速'); run(600,'昇速2'); run(600,'昇速3');
act('sync-on');
for(let k=0;k<600 && !bop.tb.brk;k++){ if(Math.abs(bop.tb.phase)<10&&bop.tb.rpm>2950){act('brk-close');} run(1); }
run(60,'並列');
// 原作: 投入した時の主蒸気圧力がタービンの圧力設定になる。ダンプの設定より下 (7.0 MPa) へ下げる
for(let k=0;k<20 && bop.tb.pset>7.0+1e-6;k++) act('tpset-minus');
act('tvsel-main'); act('fv-main'); act('lvl-3e'); act('tdrain-close');
act('fw-start-2'); act('fw-out-open-2'); run(20); act('cp-start-2');
bop.rx.tcorr=true;
for(const ps of [20,30,40,50,60,70]){bop.rx.pset=ps; run(900,'出力 '+ps);}
act('fw-start-3'); act('fw-out-open-3'); run(20); act('cw-start-2'); run(20);
pumps[1]=1; run(2); act('mcp-out-open-2'); run(15); pumps[5]=1; run(2); act('mcp-out-open-6'); run(15);
pumps[2]=1; run(2); act('mcp-out-open-3'); run(15); pumps[6]=1; run(2); act('mcp-out-open-7');
for(const ps of [80,90,100]){bop.rx.pset=ps; run(900,'出力 '+ps);}
run(1800,'定格');
