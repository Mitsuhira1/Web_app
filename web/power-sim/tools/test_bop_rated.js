// 定格・低出力で 1 時間回して、新しい系統が落ち着いているかを見る
const E=require('../js/engine.js'),B=require('../js/rbmk-bop.js');
for(const ic of ['rated','low_power_test']){
  const sim=E.createSimulator('rbmk1000',ic);
  const bop=B.create(sim,ic,{role:'op',malfunctions:false});
  const pumps=ic==='rated'?[1,1,1,1,1,1,0,0]:[1,1,1,1,1,1,1,1];
  for(let t=0;t<3600;t++){
    bop.step(1,pumps); sim.step(1,1);
    if(t%600===0||t===3599){const s=sim.getState(),b=bop.getState();
      console.log(ic,t,'P',s.powerFrac.toFixed(3),'p',s.drumPressureMPa.toFixed(2),'lvl',(s.drumLevelIndicated*100).toFixed(0),'MWe',s.electricMW.toFixed(0),
      'hw',b.hw.level.toFixed(0),'da',b.da.level.toFixed(2),b.da.press.toFixed(2),'vac',b.cond.vac.toFixed(1),'rpm',b.tb.rpm.toFixed(0),'vib',b.tb.vib.toFixed(1),'dexp',b.tb.dexp.toFixed(2),
      'cst',b.cst.map(x=>x.toFixed(3)).join('/'),'burn',b.burnPcm.toFixed(1),'peak',b.peaking.toFixed(2),'bal',b.money.bal.toFixed(0),'tripped',s.turbineTripped, 'msgs',bop.msgs.map(m=>m.msg).join('|'));}
  }
}
