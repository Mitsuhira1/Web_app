'use strict';

const mineVersus = (() => {
  const attacks = [
    ['fog','霧',10], ['freeze','凍結',15], ['unflag','旗消し',15],
    ['shield','盾',20], ['reseal','再封印',25], ['mines','地雷追加',40]
  ];
  const levels = ['easy','normal','hard','huge','widest'];
  const costScale = [.5,1,1.8,2.5,3.5]; // 広さに合わせた必要ポイントの倍率(MineLink の簡単×0.5・普通×1・難しい×1.8・超広域×2.5。最広域は×3.5)
  const defaults = () => ({ sabotage:true, endRank:3, penalty:10, freeze:3, stock:true, lock:0,
    enabled:attacks.map(()=>true), costs:{} });
  let lastTap={cell:-1,at:0};
  let wonRound=null;
  let preferences = store.get('mineVersusSettings',defaults()), target, fields = new Map(), selectedLevel=levels.includes(store.get('mineVersusLevel'))?store.get('mineVersusLevel'):'normal', drawnVersion=-1, openedRound='', needsFlag=minesGame.personal.firstFlag;
  const seconds = until => Math.max(0,Math.ceil(((until||0)-Date.now())/1000));
  const random = () => crypto.getRandomValues(new Uint32Array(1))[0];
  const costs = () => preferences.costs[selectedLevel] || attacks.map(a=>Math.max(1,Math.round(a[2]*costScale[levels.indexOf(selectedLevel)])));
  const level = key => minesGame.LEVELS[key];
  function neighbors(board, cell) {
    const x=cell%board.w,y=Math.floor(cell/board.w), result=[];
    for (let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){
      if ((dx||dy)&&x+dx>=0&&x+dx<board.w&&y+dy>=0&&y+dy<board.h) result.push((y+dy)*board.w+x+dx);
    }
    return result;
  }
  function solvable(board, start, revealed=[]) {
    const open = new Set(revealed.filter(i=>!board.mine[i])), mines = new Set();
    function reveal(i) {
      const queue=[i];
      for(let n=0;n<queue.length;n++){
        const cell=queue[n];if(open.has(cell)||board.mine[cell])continue;
        open.add(cell);
        if(!board.adj[cell])queue.push(...neighbors(board,cell));
      }
    }
    reveal(start);
    for(let previous=-1;previous!==open.size+mines.size;){
      previous=open.size+mines.size;
      const constraints=[];
      for(const cell of open) {
        const near=neighbors(board,cell), unknown=near.filter(i=>!open.has(i)&&!mines.has(i));
        if(!unknown.length)continue;
        const needs=board.adj[cell]-near.filter(i=>mines.has(i)).length;
        if(!needs)unknown.forEach(reveal);
        else if(needs===unknown.length)unknown.forEach(i=>mines.add(i));
        else constraints.push([unknown,needs]);
      }
      if(open.size+mines.size!==previous)continue;
      for(const [small,count] of constraints)for(const [large,total] of constraints){
        if(small.length>=large.length||!small.every(i=>large.includes(i)))continue;
        const extra=large.filter(i=>!small.includes(i));
        if(total===count)extra.forEach(reveal);
        else if(total-count===extra.length)extra.forEach(i=>mines.add(i));
      }
    }
    return open.size===board.mine.length-board.mines;
  }
  function fillAdjacent(board) {
    board.adj=board.mine.map((_,i)=>neighbors(board,i).filter(n=>board.mine[n]).length);
  }
  function initial(round) {
    fields=new Map();drawnVersion=-1;target='';needsFlag=minesGame.personal.firstFlag;
    let grid=new minesGame.Board(round.level,random());
    const center=Math.floor(grid.h/2)*grid.w+Math.floor(grid.w/2);
    const layout=round.layout&&MineNoGuess.decode(round.layout,grid.mine.length,grid.mines);
    delete round.layout; // 配置そのものは参加者へ送らない
    if(layout)grid.setLayout(layout,center);
    else for(let i=0;i<100;i++){
      grid=new minesGame.Board(round.level,random());grid.place(center);
      if(solvable(grid,center))break;
    }
    grid.open(center);
    for(const seat of round.seats){
      const board=new minesGame.Board(round.level,grid.seed);
      board.restore(grid.snapshot());
      fields.set(seat.id,board);
    }
    round.seats=round.seats.map(p=>({...p,points:0,hits:0,shields:0,done:0,cooldowns:{},recent:[]}));
    const state={roundStart:Date.now(),notice:'',finish:false};
    round.seats.forEach(p=>refresh(p,fields.get(p.id)));
    return state;
  }
  function refresh(p,board) {
    p.codes=board.mine.map((mine,i)=>board.opened[i]?(mine?12:board.adj[i]):board.flags[i]?19+board.flags[i]:9);
    p.percent=board.percent;
    p.left=board.mines-board.flags.filter(Boolean).length-p.hits;
  }
  function open(p,board,cell,now,state) {
    const before=board.opened.slice();
    const reveal = i => {
      if(board.opened[i]||board.flags[i])return;
      if(board.mine[i]){
        board.opened[i]=true;p.hits++;p.points=0;p.freezeTo=now+state.config.penalty*1000;
      } else board.open(i);
    };
    if(!board.opened[cell])reveal(cell);
    else if(!board.mine[cell]&&board.adj[cell]){
      const near=neighbors(board,cell);
      if(near.filter(i=>board.flags[i]||(board.opened[i]&&board.mine[i])).length===board.adj[cell])near.forEach(reveal);
    }
    let changed=false;
    for(let i=0;i<before.length;i++)if(!before[i]&&board.opened[i]){
      changed=true;
      if(!board.mine[i]){p.points+=board.adj[i]?2:1;p.recent.push(i);}
    }
    if(p.freezeTo===now+state.config.penalty*1000)p.points=0;
    if(p.recent.length>30)p.recent.splice(0,p.recent.length-30);
    return changed;
  }
  function sabotage(state,p,q,index,now){
    const item=attacks[index], cfg=state.config;
    const cost=cfg.cost[index];
    if(!item||!cfg.sabotage||!cfg.enabled[index]||p.points<cost)return false;
    if(item[0]==='shield'){
      if((!cfg.stock&&p.shields)||p.shieldTo>now)return false;
      p.points-=cost;p.shields++;state.notice=p.name+'が盾を装備';return true;
    }
    if(!q || q===p || q.done || (p.cooldowns?.[q.id]||0)>now)return false;
    const board=fields.get(q.id);
    p.points-=cost;p.cooldowns ||= {};p.cooldowns[q.id]=now+10000;
    state.notice=p.name+' → '+q.name+'　'+item[1];
    if(q.shields){q.shields--;q.shieldTo=now+cfg.lock*1000;state.notice+='（盾で防御）';return true;}
    switch(item[0]){
      case 'fog':q.fogTo=now+8000;break;
      case 'freeze':q.freezeTo=Math.max(q.freezeTo||0,now)+cfg.freeze*1000;break;
      case 'unflag':{
        const flags=board.flags.map((set,i)=>set?i:-1).filter(i=>i>=0);
        for(let k=Math.ceil(flags.length/2);k>0;k--)board.flags[flags.splice(random()%flags.length,1)[0]]=0;
        break;
      }
      case 'reseal':{
        let count=5;
        while(q.recent.length&&count>0){
          const i=q.recent.pop();
          if(board.opened[i]&&!board.mine[i]){board.opened[i]=false;board.openedSafe--;count--;}
        }
        break;
      }
      case 'mines':{
        const candidates=board.mine.map((v,i)=>!v&&!board.opened[i]&&!board.flags[i]?i:-1).filter(i=>i>=0);
        const seen=board.opened.flatMap((v,i)=>v?[i]:[]);
        let added=0;
        for(let attempt=0;candidates.length&&added<2&&attempt<32;attempt++){
          const i=candidates.splice(random()%candidates.length,1)[0];
          board.mine[i]=true;board.mines++;fillAdjacent(board);
          if(solvable(board,board.safeCell,seen))added++;
          else{board.mine[i]=false;board.mines--;fillAdjacent(board);}
        }
        if(!added){p.points+=cost;delete p.cooldowns[q.id];state.notice='追加できる地雷がありません';}
        break;
      }
    }
    refresh(q,board);
    return true;
  }
  function apply(state,action){
    const p=state.seats.find(v=>v.id===action.uid),now=Date.now(),board=fields.get(p?.id);
    if(!board||state.finish||p.done)return false;
    if(action.move==='attack')return sabotage(state,p,state.seats.find(q=>q.id===action.target),action.index,now);
    const i=action.cell;
    if(!Number.isInteger(i)||i<0||i>=board.mine.length||(p.freezeTo||0)>now)return false;
    if(action.move==='flag'){if(board.opened[i])return false;board.flag(i,state.seats.indexOf(p)+1);}
    else if(action.move==='open'){if(!open(p,board,i,now,state))return false;}
    else return false;
    if(board.openedSafe>=board.mine.length-board.mines){
      p.done=now;
      board.status='won';
      if(state.seats.filter(q=>q.done).length>=Math.min(state.config.endRank||state.seats.length,state.seats.length)){
        state.finish=true;
        state.ranking=state.seats.slice().sort((a,b)=>a.hits-b.hits||Number(!a.done)-Number(!b.done)||
          (a.done||0)-(b.done||0)||b.percent-a.percent).map(q=>q.id);
      }
    }
    refresh(p,board);
    return true;
  }
  function setupPanels() {
    const number = (key,label,min,max,value) => `<input type="number" data-mine-vs-pref="${key}" min="${min}" max="${max}" value="${value}" aria-label="${label}">`;
    const check = (key,value) => sw('mineVs:'+key,value);
    const finish = setupRow('終了条件',`<select data-mine-vs-pref="endRank" aria-label="終了条件">${[1,2,3,0].map(n=>`<option value="${n}" ${preferences.endRank===n?'selected':''}>${n?n+'位まで決まったら':'全員が終えたら'}</option>`).join('')}</select>`) +
      setupRow('地雷を踏んだ後の凍結（秒）',number('penalty','地雷を踏んだ後の凍結（秒）',0,60,preferences.penalty));
    const sabotage = setupPanel('妨害',
      setupRow('妨害を使う',check('sabotage',preferences.sabotage)) +
      attacks.map((a,i)=>setupRow(a[1],`<div class="mine-attack-option">${check('enabled:'+i,preferences.enabled[i])}<label>${number('cost:'+i,a[1]+'の必要ポイント',1,999,costs()[i])} pt</label></div>`)).join('') +
      setupRow('妨害の凍結（秒）',number('freeze','妨害の凍結（秒）',1,30,preferences.freeze)) +
      setupRow('盾をためる',check('stock',preferences.stock)) +
      setupRow('盾の待ち時間（秒）',number('lock','盾の待ち時間（秒）',0,120,preferences.lock)) +
      '<div class="row"><button class="btn" data-mine-vs-reset>対戦の設定を初期値に戻す</button></div>');
    return {finish:`<div class="mine-versus-setup">${finish}</div>`,
      rules:`<div class="mine-versus-setup">${sabotage}</div>`};
  }
  function pref(input){
    const value=input.type==='number'?
      Math.min(+input.max,Math.max(+input.min,Math.round(input.valueAsNumber||0))):+input.value;
    setPref(input.dataset.mineVsPref,value);
    if (input.type==='number') input.value=String(value);
  }
  function togglePref(path) {
    const [key,index]=path.split(':');
    setPref(path,key==='enabled'?!preferences.enabled[index]:!preferences[key]);
    render();
  }
  function setPref(path,value) {
    const [key,index]=path.split(':');
    if(key==='cost'){
      const next=costs().slice();next[index]=value;preferences.costs[selectedLevel]=next;
    }else if(key==='enabled')preferences.enabled[index]=value;
    else preferences[key]=value;
    store.set('mineVersusSettings',preferences);
  }
  let generating=false;
  async function start(){
    if(!canStartExtraMatch()||generating)return;
    const lv=level(selectedLevel),options={level:selectedLevel,config:{...structuredClone(preferences),cost:costs().slice()}};
    if(minesGame.personal.noGuess){ // 運任せのない盤面: 真ん中から論理だけで解ける配置を、始める前に作る
      generating=true;const button=$('[data-mine-vs-start]');if(button)button.disabled=true;
      const r=await MineNoGuess.generateAsync(lv.w,lv.h,lv.mines,Math.floor(lv.h/2)*lv.w+Math.floor(lv.w/2),random());
      generating=false;if(button)button.disabled=false;
      if(r?.layout)options.layout=MineNoGuess.encode(r.layout);
      if(!canStartExtraMatch())return;
    }
    minesGame.resetZoomState();
    boardMatch.start('mineVersus',true,options);
  }
  function html(state) {
    if (MOBUI.onPage()) return MOBUI.page({id:'mine',title:'マインスイーパー',exit:'data-extra-exit',tops:mineTops(true),dock:false,stage:'mine-duel',
      raw:`<div class="mp-mine"><div class="mine-foot" id="duelInfo"></div><div class="mvs-bars" id="duelBars"></div><div class="mvs-notice" id="duelNotice"></div>
        <div class="mine-boardwrap" style="--mine-cols:${level(state.level).w};--mine-rows:${level(state.level).h}"><div class="mine-board" id="duelBoard"></div><button class="mine-zoom" data-mine-zoomreset hidden aria-label="拡大を戻す">${minesGame.ZOOM_RESET_SVG}</button></div>
        <div class="mvs-attacks" id="duelAttacks"></div></div>`,
      result:extraResultLayer(resultFor===state.id&&state.finish?resultBox(state):null)});
    const side = playSide({seats:'<div class="seats" id="duelSeats"></div>',
      status:'<div class="status" id="duelStatus"></div>',
      actions:ruleButton('mine'),on:true,content:'<div id="duelTools"></div>'});
    return `<div class="screen fit${S.mineChat?' mine-chat-open':''}"><div class="stage mine-duel">
      ${playHeader('マインスイーパー','みんなで遊ぶ・対戦','data-extra-exit','',mineTopButtons('mine',true))}
      <div class="mine-boardwrap" style="--mine-cols:${level(state.level).w};--mine-rows:${level(state.level).h}"><div class="mine-board" id="duelBoard"></div><button class="mine-zoom" data-mine-zoomreset hidden aria-label="拡大を戻す">${minesGame.ZOOM_RESET_SVG}</button></div>
      <div class="mine-foot" id="duelInfo"></div><div class="mvs-bars" id="duelBars"></div><div class="mvs-notice" id="duelNotice"></div><div class="mvs-attacks" id="duelAttacks"></div>${playGear()}<div class="cutlayer" id="cutlayer"></div>${extraResultLayer(resultFor===state.id&&state.finish?resultBox(state):null)}</div>${side}</div>`;
  }
  // 終わった後の画面(順位・タイム、もう一度・部屋に戻る)
  let resultFor=null;
  const safeInt = (v, fallback = 0) => { const n = Number(v); return Number.isFinite(n) ? Math.trunc(n) : fallback; };
  const safePct = (v) => Math.max(0, Math.min(100, safeInt(v, 0)));
  function resultBox(state){
    const me=boardMatch.myId(),host=netApi?.role==='host',t0=safeInt(state.roundStart,0);
    const rank=`<ol class="rrank">${state.ranking.map((id,i)=>{const q=state.seats.find(v=>v.id===id);const done=safeInt(q?.done,0);return `<li class="${id===me?'me':''}"><b>${i+1}位</b><span>${esc(q?.name||'')}</span><em class="num">${done?Math.max(0,(done-t0)/1000).toFixed(1)+'秒':safePct(q?.percent)+'%'}</em></li>`;}).join('')}</ol>`;
    return {title:'対戦終了',rank,exit:'data-extra-exit',again:host?'data-mine-vs-start':'',wait:host?'':'ホストが次を始めるのを待っています',online:true};
  }
  function draw(state){
    const element=$('#duelBoard');if(!element)return;
    if (openedRound!==state.id) { openedRound=state.id; needsFlag=minesGame.personal.firstFlag; }
    const p=state.seats.find(p=>p.id===boardMatch.myId());
    const watched=p||state.seats[0];
    const other=state.seats.filter(q=>q!==p&&!q.done);
    if(!other.some(q=>q.id===target))target=other[0]?.id;
    const frozen=seconds(p?.freezeTo),fogged=seconds(watched.fogTo);
    if(element.dataset.round!==state.id){element.dataset.round=state.id;element._codes=null;}
    // 原作の効果音(録音)を読み込み、自分が解き終えた時は勝ちの音(原作の PlayScreen と同じ)
    minesGame.mlLoad();if(p?.done&&wonRound!==state.id){wonRound=state.id;minesGame.mlPlay('WIN');}
    minesGame.paint(element,watched.codes,{attr:'data-extra-mine',cols:level(state.level).w,fog:fogged>0,disabled:!p||state.finish||p.done||frozen>0,
      origin:performance.now()-lastTap.at<800?lastTap.cell:-1});
    minesGame.mountZoom(cell=>boardMatch.send('flag',{cell:+cell.dataset.extraMine}));
    // 盤の上: ポイント(大きく)・残りの旗・時間・自分にかかっている妨害。お知らせ(state.notice)は側板の案内に出す
    const tm=Math.max(0,Math.floor((Date.now()-(safeInt(state.roundStart,Date.now())))/1000)),tmTxt=`${Math.floor(tm/60)}:${String(tm%60).padStart(2,'0')}`;
    const info=`<span class="dv-pt"><b>${safeInt(p?.points,0)}</b> pt</span><span class="dv-flag">⚑ ${safeInt(watched.left,0)}</span><span class="dv-time">${tmTxt}</span>${frozen?`<span class="dv-fx">凍結 ${frozen}秒</span>`:fogged?`<span class="dv-fx">霧 ${fogged}秒</span>`:''}`;
    const di=$('#duelInfo');if(di.dataset.markup!==info){di.dataset.markup=info;di.innerHTML=info;}
    if(state.finish&&resultFor!==state.id){resultFor=state.id;setExtraResult(resultBox(state),1200);}
    if(state.finish)$('#duelInfo').dataset.markup='',$('#duelInfo').textContent=state.ranking.map((id,i)=>`${i+1}位 ${state.seats.find(q=>q.id===id)?.name}`).join(' ／ ');
    // 画面で分かること(対戦終了・クリア・凍結中・安全なマスを…)は書かない(2026-11-30 ユーザー指示)。観戦中とお知らせだけ
    const ds=$('#duelStatus');if(ds)ds.textContent=state.finish?'':!p?'観戦中':state.notice||'';
    // スマホ: 盤の上に 全員の進み具合(棒)とお知らせの帯(側板の代わり)
    const nt=state.finish?'':!p?'観戦中':state.notice||'',ne=$('#duelNotice');if(ne&&ne.textContent!==nt)ne.textContent=nt;
    const bars=state.seats.map((q,i)=>{const pct=safePct(q.percent);return `<div class="mvs-bar${q===p?' you':''}"><span class="nm">${esc(q.name)}</span><i><b style="width:${pct}%;background:${SEAT_COLORS[i%SEAT_COLORS.length]}"></b></i><em>${q.done?'完了':pct+'%'}</em></div>`;}).join(''),be=$('#duelBars');
    if(be&&be.dataset.markup!==bars){be.dataset.markup=bars;be.innerHTML=bars;}
    const side=$('#duelSeats');if(side&&side.dataset.version!==String(state.version)){
      side.dataset.version=state.version;
      side.innerHTML=state.seats.map((q,i)=>`<div class="seat"><i class="dot" style="background:${SEAT_COLORS[i%SEAT_COLORS.length]}"></i><span class="nm">${esc(q.name)}</span><b>${safePct(q.percent)}%</b><small>地雷 ${safeInt(q.hits,0)}</small></div>`).join('');
    }
    const tools=$('#duelTools'),strip=$('#duelAttacks');
    if(!p||state.finish||p.done){if(tools){tools.replaceChildren();tools.dataset.markup='';}strip.replaceChildren();strip.dataset.markup='';return;}
    const offAttack=(key,i)=>!state.config.enabled[i]||p.points<state.config.cost[i]||(key==='shield'?(!state.config.stock&&p.shields)||seconds(p.shieldTo):!target||seconds(p.cooldowns?.[target]));
    const tgtSel=`<select data-mine-vs-target aria-label="妨害の対象">${other.map(q=>`<option value="${esc(q.id)}" ${q.id===target?'selected':''}>${esc(q.name)}</option>`).join('')}</select>`;
    // スマホ: 盤の下に 対象+妨害の札(横に送れる)。PC は側板のまま(CSS で出し分け)
    const cards=state.config.sabotage?`<div class="mvs-head"><label class="mvs-tgt">対象 ${tgtSel}</label></div><div class="mvs-cards">${attacks.map(([key,label],i)=>state.config.enabled[i]?`<button class="mvs-card" data-extra-mine-attack="${i}" ${offAttack(key,i)?'disabled':''}><b>${label}</b><small>${safeInt(state.config.cost[i],0)}pt</small></button>`:'').join('')}</div>`:'';
    if(strip.dataset.markup!==cards){strip.dataset.markup=cards;strip.innerHTML=cards;}
    const options=`<div class="panel">
      ${state.config.sabotage?`<div class="mvs-side"><div class="row">妨害の対象 ${tgtSel}</div>
      <div class="ops">${attacks.map(([key,label],i)=>`<button class="btn" data-extra-mine-attack="${i}" ${offAttack(key,i)?'disabled':''}>${label} ${safeInt(state.config.cost[i],0)}pt</button>`).join('')}</div></div>`:''}</div>`;
    const opt=state.config.sabotage?options:'';
    if(tools&&tools.dataset.markup!==opt){tools.dataset.markup=opt;tools.innerHTML=opt;}
    drawnVersion=state.version;
  }
  function button(d){
    if(d.extraMine!==undefined){lastTap={cell:+d.extraMine,at:performance.now()};return boardMatch.send(needsFlag?'flag':'open',{cell:+d.extraMine});}
    if(d.extraMineMode!==undefined){needsFlag=!needsFlag;return draw(boardMatch.state);}
    if(d.extraMineAttack!==undefined)return boardMatch.send('attack',{index:+d.extraMineAttack,target});
  }
  setInterval(()=>{if(S.screen==='extraPlay'&&boardMatch.state?.game==='mineVersus')draw(boardMatch.state);},250);
  boardMatch.register('mineVersus',{initial,apply,html,draw,button,stop:()=>fields.clear()});
  return {setupPanels,levels,get selectedLevel(){return selectedLevel;},start,pref,togglePref,setLevel:v=>{if(levels.includes(v)){selectedLevel=v;store.set('mineVersusLevel',v);render();}},setTarget:v=>{target=v;draw(boardMatch.state);},
    reset:()=>{const stored={...preferences.costs};delete stored[selectedLevel];preferences={...defaults(),costs:stored};store.set('mineVersusSettings',preferences);render();}};
})();
