// switch-inventory.json(tools/inventory_switches.js の出力)→ docs/SWITCH-INITIAL-STATES.md
const fs=require('fs');const o=JSON.parse(fs.readFileSync(process.argv[2]||'switch-inventory.json','utf8'));
const PN={rbmk:['1号機 RBMK-1000','rbmk.html'],pwr:['2号機 PWR 412型','pwr/index.html'],bwr:['3号機 BWR-5','bwr/index.html'],steam:['8号機 汽力 N600-16.7/538/538','steam/index.html'],gtcc:['9号機 GTCC M701JAC','gtcc/index.html'],hydro:['10号機 揚水 奥多々良木型','hydro/index.html']};
const ICN={cold_shutdown:'冷態停止',hot_standby:'高温待機',low_power_test:'低出力試験',rated:'定格',hot_zero_power:'高温零出力',hot_zero:'高温零出力',low_power:'低出力',cold:'冷態停止',load80:'80%負荷',load50:'50%負荷',load70:'70%負荷',standby:'待機',pumping:'揚水運転'};
const TAB={'main-c':'主操作盤','view-fuel':'炉心・燃料','view-feed':'給水・復水','view-turb':'タービン・復水器','view-nis':'核計装','view-lfd':'局所出力','aux-c':'記録・保守',mainTab:'主盤',mainView:'主盤',viewMain:'主盤',main:'主盤',deskRow:'主盤 下段(操作卓)',desk:'主盤 下段(操作卓)'};
const FIX={rcStart0:'再循環ポンプ A',rcStart1:'再循環ポンプ B',rcSlow0:'再循環ポンプ A 速度',rcSlow1:'再循環ポンプ B 速度',rcFcvDn0:'流量制御弁 A',rcFcvDn1:'流量制御弁 B',crdStart0:'CRD ポンプ A',crdStart1:'CRD ポンプ B',fwStart0:'給水ポンプ A',fwStart1:'給水ポンプ B',fwStart2:'給水ポンプ C',tgStart:'タービン',brIn:'遮断器',bpvOpenBtn:'バイパス弁',rcicBtn:'非常系 起動',lpcsBtn:'非常系 起動',scramBtnA:'手動スクラム',scramResetBtn:'スクラム 復帰',rodHoldBtn:'制御棒',tripBtn:'トリップ',tripReset:'トリップ 復帰',azBtnC:'AZ-5',azResetBtnC:'AZ-5 復帰','ugen-0':'No.1-2','ugen-1':'No.3-4','ugen-2':'No.5-6'};
const HYV={byp:'バイパス弁',iv:'入口弁',dg:'吸出し管ゲート'};
const cleanPanel=p=>{const m=(p||'').match(/^(.*?\d{2}-\d{2})/);return (m?m[1]:p||'').replace(/\s+/g,' ').trim();};
const esc=s=>String(s==null?'':s).replace(/\|/g,'／');
let md=[];
md.push('# 全号機 スイッチ・調節計・弁の初期状態(初期条件ごと)','',
'マニュアルを作る AI 向けの一覧。各号機のページで初期条件(IC)を選んだ直後の状態を、画面から自動で読み取った物です(手で書いた物ではありません)。',
'','- 作り方: `python3 -m http.server -d web 8400` を動かしてから `node web/power-sim/tools/inventory_switches.js`(JSON)→ `node web/power-sim/tools/inventory_switches_md.js`(この文書)。ボタン・IC を足したら作り直す。',
'- **押ボタン**の欄は「光っている(点灯している)ボタンの名前」。機器は B 案(運転中は「起動」、停止中は「停止」が光る)。何も光っていない組は「—」。選択スイッチ(つまみ)の位置も、光っているボタンの名前で示す。',
'- `[ ]` の中はボタンの要素の `id`(2・3・8〜10号機・1号機の一部)か `data-act`(1号機)。1号機の主循環ポンプは `[data-pump="n"][data-pumact="on|off"]`(n = 0〜7)。',
'- **調節計**(縦形の調節計 `PPSMA`)は開度か設定値と、自動/手動。**配管操作の弁**は「系統盤/全体監視 → 配管操作 → 区画」で開け閉めする電動弁の開度(%)。調節弁(◇ の傘付き)は調節計の欄を見る。',
'- 1号機の冷態停止は、インターロック(局所出力タブ 65-01)が全部「除外」、自動 AZ も除外で始まる(2026-12-12 ユーザーの指示)。',
'- 10号機の「給気」(入 `uair-N`・切 `uairx-N`)「入口弁」(開 `uvalve-N`・閉 `uvalvex-N`)「給気 全台」(入 `airAll`・切 `airAllOff`)は 2 つずつの押ボタンで、今の状態の方が光る。',
'- 起動の手順は [`STARTUP-PROCEDURES-AI.md`](STARTUP-PROCEDURES-AI.md)。','');
for(const [p,ics] of Object.entries(o)){const icl=Object.keys(ics);const [nm,url]=PN[p];
 md.push('## '+nm+'(`'+url+'`)','','初期条件: '+icl.map(i=>'`'+i+'` '+ICN[i]).join(' / '),'');
 // buttons
 md.push('### 押ボタン・切替スイッチ','','| タブ | 盤(札) | 名前 | ボタン | '+icl.map(i=>ICN[i]).join(' | ')+' |','|'+'---|'.repeat(4+icl.length));
 const base=ics[icl[0]].rows;
 base.forEach((r,ri)=>{
  const ids=r.btn.map((b,bi)=>{let id=b.id;if(!id&&p==='rbmk'&&/^P-\d$/.test(r.lab))id='data-pump='+(+r.lab.slice(2)-1)+' '+(bi?'off':'on');return esc(b.t)+(id?' ['+esc(id)+']':'');}).join(' / ');
  let lab=r.lab;const f=r.btn.find(b=>FIX[b.id]);if(f&&(!lab||/^[AB]$|^運転$|発電揚水/.test(lab)||lab===r.panel))lab=FIX[f.id];
  if(lab===r.panel)lab='';if(lab.length>24&&/警報/.test(r.panel))lab='警報';if(!lab)lab=cleanPanel(r.panel).replace(/\s*\d{2}-\d{2}$/,'');
  const cells=icl.map(ic=>{const rr=ics[ic].rows[ri];if(!rr)return '?';const on=rr.btn.filter(b=>b.on).map(b=>b.t);return on.length?esc(on.join('+')):'—';});
  md.push('| '+[TAB[r.tab]||r.tab,esc(cleanPanel(r.panel)),esc(lab),ids].join(' | ')+' | '+cells.join(' | ')+' |');
 });
 md.push('');
 // MA
 md.push('### 調節計・設定器','','| 名前 | 札 | 種類 | 操作(data-act / ボタン) | '+icl.map(i=>ICN[i]).join(' | ')+' |','|'+'---|'.repeat(4+icl.length));
 ics[icl[0]].ma.forEach(m=>{const cells=icl.map(ic=>{const x=ics[ic].ma.find(y=>y.id===m.id);return x?esc((x.v||'')+(x.mode?(x.v?' ':'')+x.mode:''))||'—':'?';});
  md.push('| '+[esc(m.name),esc(m.tag),m.kind,esc((m.acts||'').split(' ').map(a=>({a:'自動',m:'手動',c:'閉',o:'開',dn:'下げ',up:'上げ'})[a]||a).join(' / '))].join(' | ')+' | '+cells.join(' | ')+' |');});
 md.push('');
 // pipe valves
 const pv=ics[icl[0]].pv||[];
 if(pv.length){md.push('### 配管操作の弁','','| 区画 | 弁 | id | '+icl.map(i=>ICN[i]).join(' | ')+' |','|'+'---|'.repeat(3+icl.length));
  pv.forEach(v=>{let lab=v.lab;if(p==='hydro'){const m=v.id.match(/^([a-z]+)(\d)$/);if(m)lab=m[2]+'号 '+HYV[m[1]];}
   if(p==='steam'&&v.id==='hpb')lab='高圧バイパス弁';if(p==='bwr'&&v.id==='rcS1')lab='吸込弁';
   if(/^(msivI|msivO)/.test(v.id))lab='主蒸気隔離弁 '+lab+' '+v.id.slice(-1);
   if(/^(fwpS|fwpD|bfpS|bfpD|rcS|rcD|cwD|afwD|fwL)\d$/.test(v.id))lab=lab+' '+v.id.slice(-1);
   const cells=icl.map(ic=>{const x=(ics[ic].pv||[]).find(y=>y.id===v.id);if(!x)return '?';if(x.pos!=null)return x.pos+'%'+(x.st&&!/^[開閉]|動作中$/.test(x.st)?' '+x.st:'');return v.ctl?'調節弁(調節計)':(x.st||'?');});
   md.push('| '+[esc(v.sec),esc(lab+(v.ctl?' ◇':'')),'`'+v.id+'`'].join(' | ')+' | '+cells.join(' | ')+' |');});
  md.push('');}
}
fs.writeFileSync(process.argv[3]||'SWITCH-INITIAL-STATES.md',md.join('\n'));console.log('lines',md.length);
