(()=>{
// 盤面と操作の対応。ルールと合法手の判定はコアが担当する。
const at = (x,y,html) => `<div class="anchor" style="left:${x}px;top:${y}px">${html}</div>`;
const lab = (s) => `<span class="board-label">${s}</span>`;
  const deskLab=(...a)=>lab(...a).replace('board-label','board-label on-desk'); // 敷物の外(机の上)の字
const note = (s) => `<span class="board-note">${s}</span>`;
const labelAt=(x,y,s)=>at(x,y,lab(s));
const card = (c,w=74,cls='',key='') => {
  const style=`style="--cw:${typeof w==='number'?w+'px':w}" ${key ? `data-piece="${key}"` : ''}`;
  if(!c) return `<span class="pc back ${cls}" ${style}></span>`;
  if(c.t==='JOKER')return `<span class="pc joker f ${cls}" ${style}><i class="ix">JO<br>KER</i><b>★</b></span>`;
  const [s,...r]=c.t, k=['2','3','4','5','6','7','8','9','10','J','Q','K','A'].indexOf(r.join('')); return `<span class="pc f ck${k} cs${'♠♥♦♣'.indexOf(s)} ${'♥♦'.includes(s)?'r':''} ${cls}" ${style}><i class="ix">${r.join('')}<br>${s}</i><b>${s}</b></span>`;
};
const row=(html,gap=7)=>`<div class="piece-row${gap<0?' lap':''}" style="${gap<0?'--lap':'gap'}:${gap}px">${html.join('')}</div>`;
// 山札: 残りの枚数だけ厚みがある
const deck=(n,w=76,key='')=>n>0?`<div class="card-stack" style="--th:${Math.max(1,Math.min(11,n*.24)).toFixed(1)}px" ${key ? `data-piece="${key}"` : ''}>${card(null,w)}</div>`:slot(w);
const slot=(w=70)=>`<span class="pc slot" style="--cw:${typeof w==='number'?w+'px':w}"></span>`;
const table=(body,cls='')=>`<div class="twelve-table table ${cls}"><div class="feltin"></div></div>${body}`;
const own=(text)=>lab(text || 'あなた');
const seatAt = (A,x,y,i,count) => at(x,y,`<div class="seat-name" data-public-seat="${i}"><i>${esc(A.name(i)[0])}</i>${esc(A.name(i))}${count!=null?`<em>${count}枚</em>`:''}</div>`);
// 相手の手札: 裏の札を扇に持っている(枚数は名札に出ている)。d = 卓のどちら側か(t 向かい・l 左・r 右)
const fanAt = (x,y,n,seat,d,w=46) => { const m=Math.min(13,n); return m?at(x,y,`<span class="fan ${d}" data-fan="${seat}" style="--cw:${w}px">${Array.from({length:m},(_,i)=>card(null,w).replace('style="',`style="--a:${((i-(m-1)/2)*Math.min(7,60/m)).toFixed(1)}deg;`)).join('')}</span>`):''; };
const countSeats = A => A.view.seats.length;
const ownSeat = (b) => Math.max(0, b.me);
const relSeat = (b,A,offset) => (ownSeat(b)+offset)%countSeats(A);
const handWidth = (preferred,count,gap) => Math.min(preferred,Math.floor((814-gap*(count-1))/Math.max(1,count)));
const control = (html,attr,label,enabled=true,cls='') => enabled
  ? `<button type="button" class="twelve-control ${cls}" ${attr} aria-label="${esc(label)}">${html}</button>`
  : `<span class="twelve-static ${cls}" ${attr}>${html}</span>`;
const move = (A,m,html,label,cls='') => control(html,`data-m="${m}"`,label,A.canPlay && A.legal.has(m),cls);
const groupCards=(a,w,gap=5)=>row(a.map(c=>card(c,w)),gap);
const boards = {};
// 捨て札の山: 上の 1 枚だけでなく、その下の札も置いておく(上の札を運んでいる間に、下が空に見えないように)。下の札は、見た分だけ覚えている
const HEAP={};
function heap(kind,A,top,count,w,cls='',key='') {
  const H=HEAP[kind]?.h===A.handle?HEAP[kind]:HEAP[kind]={h:A.handle,l:[]}, l=H.l, same=(a,c)=>!!a&&!!c&&a.id===c.id;
  while(l.length>count) l.pop();
  while(l.length<count-1) l.push(null);
  if(count>0&&!same(l[count-1],top)) l[count-1]=top;
  if(!top) return slot(w);
  const under=count>1?card(l[count-2],w,'under'):slot(w).replace('"pc slot"','"pc slot under"');
  return `<div class="heap ${count>1?'thk':''}" style="--th:${Math.min(8,Math.max(0,count-1)*.24).toFixed(1)}px">${under}${card(top,w,cls,key)}</div>`;
}
// ---- 戦争: 出した札を、人ごとに重ねて置く。1 枚ずつ裏のまま出して、二人の札がそろったら同時にめくる。勝負の付いた札は、次の札を出す時に勝った人が束にして取る
const WAR={h:-1,moves:-1,l:[[],[]],was:[[],[]],plan:0,swept:false};
function warSync(b,A) { // l[席] = 場に出した順の札 { n 出した手, c 札(null = 伏せた札), up 表か }
  const n=A.view.moves, both=!!(b.faceUp[0]&&b.faceUp[1]), W=WAR;
  if(W.h===A.handle&&W.moves===n) return W;
  if(W.h===A.handle&&W.moves===n-1&&W.b.turn>=0) {
    const i=W.b.turn, o=W.b, l=o.faceUp[0]&&o.faceUp[1]?[[],[]]:W.l.map(q=>q.map(c=>({...c}))), tie=b.war&&!!o.faceUp[1-i]&&!b.faceUp[1-i];
    l[i].push({n,c:tie?b.lastRevealed[i]:b.faceUp[i]||null,up:false});
    if(both||tie) l.forEach(q=>{ q[q.length-1].up=true; });
    W.was=W.l; W.l=l; W.old=W.b;
  } else {
    // 途中から開いた時は、見えている札と枚数から組み立てる
    const l=[0,1].map(i=>{
      if(!b.war) return b.faceUp[i]?[{n:-1,c:b.faceUp[i],up:both}]:[];
      const k=Math.floor(b.potCount/2)+(b.potCount%2&&i!==b.turn?1:0), face=b.faceUp[i];
      return [{n:-1,c:b.lastRevealed[i],up:true},...Array.from({length:Math.max(0,k-1-(face?1:0))},(_,j)=>({n:-2-j,c:null,up:false})),...(face?[{n:-99,c:face,up:false}]:[])];
    });
    W.was=[[],[]]; W.l=l; W.plan=0; W.old=null;
  }
  if(!b.war&&!both||W.l[0].length+W.l[1].length<2) W.plan=0;
  W.plan=Math.max(W.plan,...[0,1].map(i=>W.l[i].length-1+(b.war?b.warBlindLeft[i]+(b.faceUp[i]?0:1):0)),2);
  W.h=A.handle; W.moves=n; W.b=b; W.swept=false; return W;
}
const warCard=(q,w,cls='',key='')=>card(q.up?q.c:null,w,cls,key);
const warPile=(b,A,i,w)=>{ const W=warSync(b,A), s=Math.min(.12,.22/W.plan), l=W.swept?[]:W.l[i]; return `<div class="war-pile" data-warpile="${i}">${slot(w)}${l.map((q,k)=>`<div class="war-c" ${k===l.length-1?`data-piece="war-face-${i}"`:''} style="--cw:${typeof w==='number'?w+'px':w};--k:${(k*s).toFixed(3)}">${warCard(q,w,q.up&&k===l.length-1&&i===b.lastWinner?'hi':'','war-c-'+i+'-'+q.n)}</div>`).join('')}</div>`; };
// 取った札の山。勝負の付いた札がまだ場にある間は、その分を数えない
const warWon=(b,A,i)=>{ const W=warSync(b,A); return b.wonCounts[i]-(i===b.lastWinner&&b.faceUp[0]&&b.faceUp[1]&&!A.view.outcome?W.l[0].length+W.l[1].length:0); };
const warWonPile=(b,A,i,w)=>`<div data-warwon="${i}">${warWon(b,A,i)>0?deck(warWon(b,A,i),w,'war-won-'+i):slot(w)}</div>`;
boards.war = (b,A) => {
  const body = [
    // 出している途中の勝負(片方だけ出した・戦争の途中)は、次の戦の番号にする(QA PC-WAR-02: 第2戦の札を出しても「第1戦」のままだった)
    labelAt(450,84,'第'+Math.max(1,b.battles+(b.war||(!!b.faceUp[0])!==(!!b.faceUp[1])?1:0))+'戦'),
    at(450,282,'<span class="versus">対</span>')
  ], w=116;
  for (const offset of [0,1]) {
    const i=relSeat(b,A,offset), x=offset?572:328, side=offset?772:128;
    const stack=b.totalCounts[i] ? deck(b.deckCounts[i],w,'war-deck-'+i) : slot(w);
    body.push(seatAt(A,x,158,i),at(x,282,warPile(b,A,i,w)),at(side,156,i===b.turn ? move(A,0,stack,'札を出す') : stack),at(side,256,note('山札 '+b.deckCounts[i]+'枚')));
    body.push(at(side,378,warWonPile(b,A,i,w)),at(side,478,note('獲得 '+warWon(b,A,i)+'枚')));
    if (b.war&&b.warBlindLeft[i]) body.push(at(x,402,note('伏せ札 あと'+b.warBlindLeft[i]+'枚')));
  }
  if (b.war) body.push(at(450,452,lab('戦争　場札 '+b.potCount+'枚')));
  return table(body.join(''),'oval');
};

// 表にした札は、手で置いた分だけ少し曲がっている。全部そろったら、まっすぐに直す
const takoAll=(b,p)=>b.boards[p].slice(0,b.targets[p]).every(Boolean);
const askew=(b,p,c,html)=>!c||takoAll(b,p)?html:`<span class="askew" style="transform:translate(${(DESK.jit(c.id,3)*1.6).toFixed(2)}%,${(DESK.jit(c.id,5)*1.2).toFixed(2)}%) rotate(${(DESK.jit(c.id,7)*2.2).toFixed(2)}deg)">${html}</span>`;
boards.takoyaki = (b,A) => {
  const me=ownSeat(b);
  const layout=(seat,cx,cy,w,interactive) => {
    const dx=w+14,dy=w*1.4+10;
    return b.boards[seat].slice(0,b.targets[seat]).map((c,j)=>{
      const x=cx+(j%5-2)*dx,y=cy+(Math.floor(j/5)-.5)*dy;
      const m=(b.phase==='bomb'?30:10)+j;
      const face=askew(b,seat,c,card(c,w,interactive&&A.legal.has(m)?'selectable':'','tako-'+seat+'-'+j));
      const contents=face+(!c?`<b class="slot-num">${j+1}</b>`:'');
      return at(x,y,interactive?move(A,m,contents,(j+1)+'番の札'):contents);
    }).join('');
  };
  // 2 人の時は、相手の札も山札・捨て札・引いた札も同じ大きさにする(動いている間に大きさが変わらない)
  const W=62, two=b.n===2, oppX=two?[395]:b.n===3?[240,525]:[197,395,593], oppW=two?W:b.n===3?40:25;
  let html='';
  oppX.forEach((x,i)=>{
    const seat=relSeat(b,A,i+1);
    html+=seatAt(A,two?122:x,two?160:68,seat)+layout(seat,x,two?160:157,oppW,false);
  });
  html+=seatAt(A,122,388,me)+layout(me,395,388,W,b.me===me);
  html+=at(738,112,move(A,0,deck(b.stockCount,W,'tako-stock'),'山札から引く'))+at(738,172,note('山札 '+b.stockCount+'枚'));
  html+=at(738,238,move(A,1,heap('takoyaki',A,b.discardTop,b.discardCount,W,'','tako-discard'),'捨て札を引く'))+at(738,297,note('捨て札'));
  html+=at(738,388,`<div data-heldspot>${b.held?card(b.held,W,'hi','tako-held'):slot(W)}</div>`)+at(738,452,lab('引いた札'));
  return table(html,'rect');
};

// ぶたのしっぽ: 真ん中に出た札(見た分)と、各自が取った札の一番上(取るきっかけになった札)を覚えておく
const PIG={h:-1,moves:-1,pile:[],was:[],tops:[]};
function pigSync(b,A) {
  const P=PIG, n=A.view.moves, la=b.lastAction; if(P.h===A.handle&&P.moves===n) return P;
  if(P.h!==A.handle||P.moves>n) Object.assign(P,{h:A.handle,pile:[],tops:[]});
  P.moves=n; P.was=P.pile.slice(); const l=P.pile;
  while(l.length>b.pileCount) l.pop();
  while(l.length<b.pileCount-1) l.push(null);
  if(b.pileCount&&l[b.pileCount-1]?.id!==b.pileTop?.id) l[b.pileCount-1]=b.pileTop;
  if(la&&la.type==='take') P.tops[la.seat]=la.card; else if(la&&la.type==='escape'&&P.tops[la.seat]?.id===la.card?.id) P.tops[la.seat]=null;
  return P;
}
// 真ん中の札: 置いた向きのまま重なる。見えるのは上の数枚だけ
const pigHeap=(l,w)=>l.map((c,k)=>({c,k})).filter(q=>q.c&&q.k>=l.length-5).map(({c,k})=>`<span class="pig-lay" style="transform:translate(${(DESK.jit(c.id,2)*9).toFixed(1)}%,${(DESK.jit(c.id,4)*6).toFixed(1)}%) rotate(${(DESK.jit(c.id,6)*15).toFixed(1)}deg)">${card(c,w,'',k===l.length-1?'pig-pile':'pig-c-'+k)}</span>`).join('');
const pigMid=(b,A,w)=>`<div class="pig-heap">${slot(w).replace('"pc slot"',`"pc slot${b.pileCount>1?' gone':''}"`)}${pigHeap(pigSync(b,A).pile,w)}</div>`;
// 取った札の山: きっかけの札を上にして、その人の前に置く
const pigWon=(b,A,seat,w)=>{ const n=b.handCounts[seat], c=pigSync(b,A).tops[seat]; return `<div class="pig-won heap ${n>1?'thk':''}" data-pig="${seat}" style="--th:${Math.min(8,n*.24).toFixed(1)}px">${n?card(c||null,w,'','pig-won-'+seat):`<span class="pc slot none" style="--cw:${typeof w==='number'?w+'px':w}"></span>`}</div>`; };
// 輪の上の場所: 同じ間隔で並べる(だ円は角度を等分すると、横長・縦長の時に札の間が開いたり詰まったりする)
const pigRing=(N,rx,ry)=>{
  const P=720, pts=[[Math.PI*-.5,0]], out=[]; let k=0;
  for(let q=1;q<=P;q++){ const a=-Math.PI/2+2*Math.PI*q/P,l=pts[q-1]; pts.push([a,l[1]+Math.hypot(rx*(Math.cos(a)-Math.cos(l[0])),ry*(Math.sin(a)-Math.sin(l[0])))]); }
  for(let i=0;i<N;i++){ const want=pts[P][1]*i/N; while(pts[k+1]&&pts[k+1][1]<=want) k++; const a=pts[k][0]; out.push({x:Math.cos(a),y:Math.sin(a),rot:Math.atan2(ry*Math.cos(a),-rx*Math.sin(a))*180/Math.PI}); }
  return out;
};
const pigOpt=()=>!!(typeof pcfg!=='undefined'&&pcfg&&pcfg.opts&&pcfg.opts.handPlay==='on');
boards.butanoshippo = (b,A) => {
  // 札はどこでも同じ大きさ。「手札から出す」の時は、自分の取った山の代わりに手札を広げる(自分の番でも、ほかの人の番でも、盤の形は変えない)
  const W=62, hp=pigOpt()||b.myHand.length&&A.canPlay&&A.view.legal.some(m=>m>=100), me=ownSeat(b), n=b.n, cy=hp?232:275, rx=276, ry=hp?128:164;
  let html='';
  pigRing(b.ring.length,rx,ry).forEach((p,i)=>{ if(b.ring[i]) html+=at(450+rx*p.x,cy+ry*p.y,`<div style="transform:rotate(${p.rot.toFixed(1)}deg)">${move(A,i,card(null,W,'','ring-'+i),(i+1)+'番の札をめくる')}</div>`); });
  // 取った山は、輪の外の左右に。自分は左下
  const L=92, R=808, TL=[L,102], ML=[L,262], TR=[R,102], MR=[R,262], BR=[R,420], spots={2:[TR],3:[TL,TR],4:[TL,TR,BR],5:[TL,TR,MR,BR],6:[ML,TL,TR,MR,BR]}[n]||[];
  spots.forEach((q,k)=>{ const seat=relSeat(b,A,k+1); html+=seatAt(A,q[0],q[1]+62,seat)+at(q[0],q[1],pigWon(b,A,seat,W)); });
  html+=at(450,cy,pigMid(b,A,W))+at(450,cy+66,note('場札 '+b.pileCount+'枚'))+at(450,cy-66,note('残り '+b.ringRemain+'枚'));
  if(hp&&b.me>=0) { const c=b.myHand.length, gap=c>1?Math.min(4,(600-W*c)/(c-1)):0; html+=seatAt(A,L,458,me)+at(450,458,row(b.myHand.map((q,i)=>move(A,100+i,card(q,W,'','pig-hand-'+i),q.t+'を出す')),gap)); }
  else html+=seatAt(A,L,482,me)+at(L,420,pigWon(b,A,me,W));
  return table(html,'oval');
};

// ババ抜き: 手札はみんな、自分の席に持っている。自分が引く番だけ、相手が扇を真ん中へ差し出す
const MAID={hold:0}; // 配っている間は、まだ差し出さない
const maidTop=5, maidTotal=b=>b.variant==='jiji'?51:b.variant==='queen'?49:53, maidOut=b=>maidTotal(b)-b.handCounts.reduce((a,c)=>a+c,0);
const maidOffer=(b,A)=>{
  if(typeof dealPending!=='undefined'&&dealPending&&!A.reduce) MAID.hold=performance.now()+9000;
  return b.target>=0&&b.me>=0&&b.turn===b.me&&performance.now()>=MAID.hold;
};
// 捨てた組の山: 伏せて、向きはばらばら
const maidPile=(b,w)=>{ const n=maidOut(b); return `<div class="pig-heap maid-pile">${slot(w).replace('"pc slot"','"pc slot gone"')}${Array.from({length:Math.min(maidTop,n)},(_,q)=>n-Math.min(maidTop,n)+q).map(k=>`<span class="pig-lay" style="transform:translate(${(DESK.jit(k,2)*30).toFixed(1)}%,${(DESK.jit(k,4)*8).toFixed(1)}%) rotate(${(DESK.jit(k,6)*24).toFixed(1)}deg)">${card(null,w,'','maid-pile-'+k)}</span>`).join('')}</div>`; };
// 席で持っている扇。d = 卓のどちら側か・deg = 開く角度
const maidFan=(b,seat,d,w,deg)=>{ const c=b.handCounts[seat]; return `<span class="fan ${d}" data-fan="${seat}" style="--cw:${typeof w==='number'?w+'px':w}">${Array.from({length:c},(_,i)=>card(null,w,'maid-fan-card','mf-'+seat+'-'+i).replace('style="',`${seat===b.target?`data-maid-index="${i}" `:''}style="--a:${((i-(c-1)/2)*(d==='t'?-1:1)*Math.min(7,deg/Math.max(1,c-1))).toFixed(1)}deg;`)).join('')}</span>`; };
const maidLast=(b)=>b.loserHand&&b.loserHand.length?b.loserHand:b.myHand;
const maidMine=(b)=>b.me<0?Array(b.handCounts[ownSeat(b)]).fill(null):b.myHand;
boards.oldmaid = (b,A) => {
  const W=62, n=b.n, over=b.target<0, offer=maidOffer(b,A), me=ownSeat(b);
  let html='', seats=seatAt(A,102,447,me); // 名札は、動く札より上
  ({2:[['t',450]],3:[['l'],['r']],4:[['l'],['t',450],['r']],5:[['l'],['t',310],['t',590],['r']],6:[['l'],['t',255],['t',450],['t',645],['r']]}[n]||[]).forEach(([d,x],k)=>{
    const seat=relSeat(b,A,k+1), [fx,fy,px,py]=d==='t'?[x,64,x,113]:d==='l'?[74,212,104,328]:[826,212,796,328];
    if(!over&&!(offer&&seat===b.target)) html+=at(fx,fy,maidFan(b,seat,d,W,d==='t'&&n>4?32:50));
    seats+=seatAt(A,px,py,seat);
  });
  html+=at(450,190,maidPile(b,W));
  // ジジ抜きで抜いた 1 枚は、伏せて脇に置いておき、終わったら開く(QA PC-OLD-01)
  if(b.variant==='jiji') html+=at(572,190,card(b.removedCard,W,'','maid-removed'))+at(572,248,note('抜いた札'));
  if(offer) {
    const c=b.handCounts[b.target], s=Math.min(5.8,56/Math.max(1,c-1)), R=400;
    html+=at(450,265,lab(esc(A.name(b.target))));
    for(let i=0;i<c;i++) { const a=(i-(c-1)/2)*s, q=a*Math.PI/180; html+=at(450+Math.sin(q)*R,327+R*(1-Math.cos(q)),`<div class="maid-fan-card" data-maid-index="${i}" style="transform:rotate(${a.toFixed(2)}deg)">${move(A,i,card(null,W,'',`mf-${b.target}-${i}`),(i+1)+'番目の札を引く')}</div>`); }
  }
  if(over) html+=at(450,320,groupCards([],0).replace('></div>',`>${maidLast(b).map((c,i)=>card(c,W,'','maid-last-'+i)).join('')}</div>`));
  else { const l=maidMine(b), c=l.length, gap=c>1?Math.min(6,(590-W*c)/(c-1)):0; html+=at(450,447,`<div class="maid-hand">${row(l.map((q,i)=>`<span data-maid-own="${i}">${card(q,W,'','maid-own-'+i)}</span>`),gap)}</div>`); }
  return table(html+seats,'rect');
};

const heartsAt=[[450,310],[366,256],[450,202],[534,256]], heartsTurn=[0,-4,3,5]; // 出した札の場所(自分・左・向かい・右)と、少しの傾き
const heartsWonAt=[[196,306],[194,126],[612,102],[706,302]]; // 取った札の山(交換の時は、渡された 3 枚)
// 取ったトリックの数(人ごと)。盤の情報には無いので、見た分だけ数える。途中から開いた時は、点のある人に 1 つずつ、残りは最後に取った人に付ける
const HTS={h:-1,moves:-1,round:0,n:[0,0,0,0]};
function heartsWon(b,A) {
  const H=HTS, mv=A.view.moves, total=b.phase!=='play'?0:b.turn<0?13:b.trickNo-1, sum=H.n.reduce((a,v)=>a+v,0), w=b.lastTrick?.winner??-1;
  if(H.h===A.handle&&H.round===b.roundNo&&sum===total) { H.moves=mv; return H.n; }
  if(H.h===A.handle&&H.round===b.roundNo&&sum===total-1&&w>=0) H.n=H.n.map((v,i)=>v+(i===w));
  else { H.n=b.roundPts.map(v=>v?1:0); let left=total-H.n.reduce((a,v)=>a+v,0); while(left<0) { const i=H.n.lastIndexOf(1); H.n[i]=0; left++; } if(left>0) H.n[w>=0?w:0]+=left; }
  H.h=A.handle; H.moves=mv; H.round=b.roundNo; return H.n;
}
const heartsSent=(b,s)=>b.phase==='pass'&&(b.turn<0||s<b.turn); // この人は、もう 3 枚渡した
const heartsHeld=(b,s)=>b.handCounts[s]-(heartsSent(b,s)?3:0);
// 席で持っている扇。1 枚ごとの角度は、枚数が減っても変えない(出した所のすき間だけが閉じる)
const handFan=(c,seat,d,w,step,key)=>{ const g=d==='t'?-step:step; return `<span class="fan ${d}" data-fan="${seat}" data-step="${g}" style="--cw:${typeof w==='number'?w+'px':w}">${Array.from({length:c},(_,i)=>card(null,w,'',key+'-'+seat+'-'+i).replace('style="',`style="--a:${((i-(c-1)/2)*g).toFixed(2)}deg;`)).join('')}</span>`; };
const heartsFan=(b,seat,d,w,step)=>handFan(heartsHeld(b,seat),seat,d,w,step,'hf');
const packTurn=[[-.19,.015,-6],[0,0,0],[.19,.015,6]]; // 渡す 3 枚の、少しずつずれた重なり(札の幅・高さに対する割合と、傾き)
const heartsPack=(s,w)=>`<span class="hpack" style="--cw:${typeof w==='number'?w+'px':w}">${packTurn.map(([x,y,r],k)=>card(null,w,'','hp-'+s+'-'+k).replace('style="',`style="transform:translate(${x*100}%,${y*100}%) rotate(${r}deg);`)).join('')}</span>`;
// r 番目の席の前に置く物: 交換の時は渡された 3 枚、あとは取った札の山
function heartsSpot(b,A,seat,w) {
  const from=b.passDir>0?(seat-b.passDir+4)%4:-1, n=heartsWon(b,A)[seat]*4, sw=typeof w==='number'?w+'px':w;
  if(from>=0&&heartsSent(b,from)) return heartsPack(from,w);
  return `<div class="hwon heap ${n>4?'thk':''}" data-hwon="${seat}" style="--th:${Math.min(8,n*.24).toFixed(1)}px">${n?card(null,w,'','hw-'+seat):`<span class="pc slot none" style="--cw:${sw}"></span>`}</div>`;
}
const cardOf=id=>({id,t:'♠♥♦♣'[Math.floor(id/13)]+['A','2','3','4','5','6','7','8','9','10','J','Q','K'][id%13]});
let heartsPrev=null;
function heartsMoon(b,A) {
  // シュート・ザ・ムーンの精算は「今回」の点(取った点)からは分からないので、局が終わった時にカットインで知らせる(QA PC-HEARTS-02)
  const hp=heartsPrev&&heartsPrev.h===A.handle?heartsPrev:null;
  if(hp&&A.view.moves>hp.moves&&b.totalScores.some((v,i)=>v!==hp.total[i])){
    const d=b.totalScores.map((v,i)=>v-hp.total[i]),sum=d.reduce((a,v)=>a+v,0);
    if(sum!==26&&sum!==16){
      const mi=d.indexOf(Math.min(...d));
      const c={who:{name:A.name(mi)},text:'シュート・ザ・ムーン',sub:sum>26?'ほかの3人に +26点':'自分の点から −26点',tone:'dark',ms:2400};
      if(b.mid) b.cut=c; else A.cut({...c,afterAnim:true,late:true}); // 次の回を配る前に出す(renderTwelve)。late = 最後の札が取られるのを待つ
    }
  }
  heartsPrev={h:A.handle,moves:A.view.moves,total:b.totalScores.slice()};
}
boards.hearts = (b,A) => {
  const W=74;
  heartsMoon(b,A);
  let html='', seats='', plates=''; // 扇と名札は最後に描く(扇を動かす時に、ほかの所まで描き直さないように)
  [[170,209,70,209,'l'],[450,127,450,66,'t'],[730,209,830,209,'r']].forEach(([x,y,fx,fy,d],i)=>{
    const s=relSeat(b,A,i+1);
    seats+=at(fx,fy,heartsFan(b,s,d,W,3.9)); plates+=seatAt(A,x,y,s,heartsHeld(b,s));
  });
  for (let i=0;i<4;i++) {
    const seat=relSeat(b,A,i), trick=b.trick.find(t=>t.seat===seat);
    html+=at(...heartsWonAt[i],heartsSpot(b,A,seat,W));
    if (b.phase==='play') html+=at(...heartsAt[i],trick?`<div style="transform:rotate(${heartsTurn[i]}deg)">${card(trick.card,W,'','hearts-trick-'+seat)}</div>`:'');
  }
  const passing=b.phase==='pass', sent=passing&&b.me>=0&&heartsSent(b,b.me), full=passing&&b.myPassPicks.length>=3;
  // 選んだ札は、手札から抜いて真ん中へ。押すと手札へ戻る
  if (passing && b.me>=0 && !sent) {
    const label=b.passDir>0?A.name(relSeat(b,A,b.passDir))+' に渡す札':'手札交換';
    html+=at(450,170,lab(esc(label)))+at(450,246,row(Array.from({length:3},(_,i)=>{
      const c=b.myHand.find(c=>c.id===b.myPassPicks[i]); return c?move(A,c.id,card(c,W,'','hearts-hand-'+c.id),c.t+'を外す'):slot(W);
    }),10));
  }
  html+=at(450,417,deskLab(passing?'手札交換':'第'+b.trickNo+'トリック'));
  const l=b.myHand.filter(c=>!passing||!b.myPassPicks.includes(c.id)), w=handWidth(W,Math.min(9,l.length),5), lap=l.length>1?Math.min(6,(850-w*l.length)/(l.length-1)):0;
  // 交換の札を 3 枚選んだ後は、ほかの札は押せない(押しても何も変わらないのに手数と時計だけ進んだ。QA PC-HEARTS-01)
  html+=at(450,489,row(l.map(c=>{
    const face=card(c,w,(A.canPlay&&!A.legal.has(c.id))||(full&&!sent)?'muted':'','hearts-hand-'+c.id);
    return full?control(face,'',c.t,false):move(A,c.id,face,c.t+(passing?'を選ぶ':'を出す'));
  }),lap));
  return table(html+seats+plates,'handtable');
};

// スマホの新しい形(js/mob-play.js)で描く盤。札の大きさ・置き場所は css/mob-play.css
const mobBoards = {};
// 手札: 縦は 2 段(7 枚以下になったら 1 段)、横は 1 列。1 段に入りきらない枚数は重ねる
const mpHand = (A,cards,cls='',per=7) => {
  const half=A.mob.land||cards.length<=per?cards.length:Math.ceil(cards.length/2);
  return `<div class="mp-hand ${cls}">${[cards.slice(0,half),cards.slice(half)].filter(r=>r.length).map(r=>`<div class="mp-row" style="--n:${r.length}">${r.join('')}</div>`).join('')}</div>`;
};
// 相手(番の順)と自分の札。sub = 札の 2 行目、extra = 札に足す物
const mpSeats = (b,A,sub,extra=()=>({})) => {
  const pl=seat=>({seat,sub:sub(seat),...extra(seat)}), n=countSeats(A);
  return {opps:Array.from({length:n-1},(_,i)=>pl(relSeat(b,A,i+1))),me:pl(ownSeat(b))};
};
const mpScene = (A,o) => A.mob.layout({...o,cls:'mp-scene '+(o.cls||''),attr:`data-ready="${A.canPlay}"`});
const heartsSide = ['s','w','n','e']; // 自分・左・向かい・右
mobBoards.hearts = (b,A) => {
  heartsMoon(b,A);
  // 合計の点。今回取った点は、その横に赤で足して見せる
  const pl=seat=>({seat,sub:`${b.totalScores[seat]}点${b.roundPts[seat]&&!b.mid?`<i class="mp-plus">+${b.roundPts[seat]}</i>`:''}`});
  const passing=b.phase==='pass', sent=passing&&b.me>=0&&heartsSent(b,b.me), full=passing&&b.myPassPicks.length>=3, land=A.mob.land, w='var(--mw)';
  let mid='', fans='';
  for (let i=0;i<4;i++) {
    const seat=relSeat(b,A,i), t=b.trick.find(t=>t.seat===seat), d=['me','l','t','r'][i];
    if(i) fans+=`<div class="mp-mf p-${d}" style="--k:${i-1};--m:3">${heartsFan(b,seat,land?d:'t',w,land&&i!==2?3.4:2.4)}</div>`;
    mid+=`<div class="mp-hw p-${d}" style="--k:${i-1}">${heartsSpot(b,A,seat,w)}</div>`;
    if (b.phase==='play') mid+=`<div class="mp-tk ${heartsSide[i]}" style="transform:rotate(${heartsTurn[i]}deg)">${t?card(t.card,w,'','hearts-trick-'+seat):''}</div>`;
  }
  if (passing && b.me>=0 && !sent) {
    const label=b.passDir>0?A.name(relSeat(b,A,b.passDir))+' に渡す札':'手札交換';
    mid+=`<div class="mp-pass"><span class="board-label">${esc(label)}</span><div>${Array.from({length:3},(_,i)=>{ const c=b.myHand.find(c=>c.id===b.myPassPicks[i]); return c?move(A,c.id,card(c,w,'','hearts-hand-'+c.id),c.t+'を外す'):slot(w); }).join('')}</div></div>`;
  }
  const cards=b.myHand.filter(c=>!passing||!b.myPassPicks.includes(c.id)).map(c=>{
    const face=card(c,w,(A.canPlay&&!A.legal.has(c.id))||(full&&!sent)?'muted':'','hearts-hand-'+c.id);
    return full?control(face,'',c.t,false):move(A,c.id,face,c.t+(passing?'を選ぶ':'を出す'));
  });
  return mpScene(A,{opps:[1,2,3].map(i=>pl(relSeat(b,A,i))),me:pl(ownSeat(b)),board:`<div class="mp-trick mp-hearts">${mid}${fans}</div>`,hand:mpHand(A,cards),cls:'maidsc'});
};

// ---- 戦争: 上が相手、下が自分。山札・出した札・取った札を横に並べる
mobBoards.war = (b,A) => {
  const rowOf=(offset)=>{
    const i=relSeat(b,A,offset), stack=b.totalCounts[i] ? deck(b.deckCounts[i],'var(--tw)','war-deck-'+i) : slot('var(--tw)');
    return `<div class="mp-war ${offset?'t':'s'}"><div>${i===b.turn?move(A,0,stack,'札を出す'):stack}${note('山札 '+b.deckCounts[i]+'枚')}</div>`+
      `<div>${warPile(b,A,i,'var(--tw)')}${note(b.war&&b.warBlindLeft[i]?'伏せ札 あと'+b.warBlindLeft[i]+'枚':'&nbsp;')}</div>`+
      `<div>${warWonPile(b,A,i,'var(--tw)')}${note('獲得 '+warWon(b,A,i)+'枚')}</div></div>`;
  };
  const n=Math.max(1,b.battles+(b.war||(!!b.faceUp[0])!==(!!b.faceUp[1])?1:0));
  const board=`<div class="mp-warb">${rowOf(1)}<div class="mp-warm">${lab(b.war?'戦争　場札 '+b.potCount+'枚':'第'+n+'戦')}</div>${rowOf(0)}</div>`;
  return mpScene(A,{...mpSeats(b,A,i=>seatDetail(b,i)),board,cls:'nohand'});
};

// ---- たこやき: 上に相手の台、真ん中に山札・捨て札・引いた札、下に自分の台
mobBoards.takoyaki = (b,A) => {
  const me=ownSeat(b), n=countSeats(A);
  const tray=(seat,w,interactive)=>`<div class="mp-tako" style="--cw:${w}">${b.boards[seat].slice(0,b.targets[seat]).map((c,j)=>{
    const m=(b.phase==='bomb'?30:10)+j;
    const contents=askew(b,seat,c,card(c,w,interactive&&A.legal.has(m)?'selectable':'','tako-'+seat+'-'+j))+(!c&&interactive?`<b class="slot-num">${j+1}</b>`:'');
    return interactive?move(A,m,contents,(j+1)+'番の札'):`<span class="twelve-static">${contents}</span>`;
  }).join('')}</div>`;
  const opps=Array.from({length:n-1},(_,i)=>`<div class="mp-takoo">${tray(relSeat(b,A,i+1),'var(--ow)',false)}</div>`).join('');
  const board=`<div class="mp-takob n${n}"><div class="mp-takos">${opps}</div>`+
    `<div class="mp-takom"><div>${move(A,0,deck(b.stockCount,'var(--sw2)','tako-stock'),'山札から引く')}${note('山札 '+b.stockCount+'枚')}</div>`+
    `<div>${move(A,1,heap('takoyaki',A,b.discardTop,b.discardCount,'var(--sw2)','','tako-discard'),'捨て札を引く')}${note('捨て札')}</div>`+
    `<div data-heldspot>${b.held?card(b.held,'var(--sw2)','hi','tako-held'):slot('var(--sw2)')}${note('引いた札')}</div></div>`+
    `${tray(me,'var(--hw)',b.me===me)}</div>`;
  return mpScene(A,{...mpSeats(b,A,i=>'表向き '+b.open[i].filter(Boolean).length+' / '+b.targets[i]+(b.wins[i]?'　'+b.wins[i]+'勝':'')),board,cls:'nohand tops'});
};

// ---- ぶたのしっぽ: 卓の形いっぱいに札の輪
mobBoards.butanoshippo = (b,A) => {
  const hp=pigOpt()||A.canPlay&&A.view.legal.some(m=>m>=100), me=ownSeat(b), n=countSeats(A), w='var(--rw)';
  const [rx,ry]=A.mob.land?[1.75,1]:[1,hp?1:1.28];
  const ring=pigRing(b.ring.length,rx,ry).map((p,i)=>b.ring[i]?`<div class="mp-ring" style="--x:${p.x.toFixed(4)};--y:${p.y.toFixed(4)};rotate:${p.rot.toFixed(1)}deg">${move(A,i,card(null,w,'','ring-'+i),(i+1)+'番の札をめくる')}</div>`:'').join('');
  const won=Array.from({length:n-1},(_,k)=>`<div class="mp-won o p-${({1:['t'],2:['l','r'],3:['l','t','r'],4:['l','tl','tr','r'],5:['l','tl','t','tr','r']}[n-1]||[])[k]}" style="--k:${k};--m:${n-1}">${pigWon(b,A,relSeat(b,A,k+1),w)}</div>`).join('')+(hp?'':`<div class="mp-won mine">${pigWon(b,A,me,w)}</div>`);
  const mid=`<div class="mp-pig">${note('残り '+b.ringRemain+'枚')}${pigMid(b,A,w)}${note('場札 '+b.pileCount+'枚')}</div>`;
  const hand=hp?mpHand(A,b.me<0?[]:b.myHand.map((c,i)=>A.canPlay&&A.legal.has(100+i)?move(A,100+i,card(c,'var(--hw)','','pig-hand-'+i),c.t+'を出す'):`<span class="twelve-static">${card(c,'var(--hw)',A.canPlay?'muted':'','pig-hand-'+i)}</span>`)):'';
  return mpScene(A,{...mpSeats(b,A,i=>b.handCounts[i]+'枚'),board:`<div class="mp-pigb n${n} ${hp?'hp':''}" style="--rx:${rx};--ry:${ry}">${won}${ring}${mid}</div>`,hand,cls:hp?'':'nohand'});
};

// ---- ババ抜き: 引く相手の札を大きな扇で
mobBoards.oldmaid = (b,A) => {
  const seats=mpSeats(b,A,i=>b.outOrder.includes(i)?(b.outOrder.indexOf(i)+1)+'位':b.handCounts[i]+'枚');
  const w='var(--mw)', over=b.target<0, offer=maidOffer(b,A), m=countSeats(A)-1, land=A.mob.land, pos={1:['t'],2:['l','r'],3:['l','t','r'],4:['l','tl','tr','r'],5:['l','tl','t','tr','r']}[m]||[];
  let html=over?'':Array.from({length:m},(_,k)=>{ const seat=relSeat(b,A,k+1), d=land&&/^[lr]$/.test(pos[k])?pos[k]:'t'; return offer&&seat===b.target?'':`<div class="mp-mf p-${pos[k]}" style="--k:${k};--m:${m}">${maidFan(b,seat,d,w,land?(d==='t'?[,40,30,30,12,10][m]:m>4?26:44):[,50,40,26,14,9][m])}</div>`; }).join('');
  html+=`<div class="mp-mpile">${maidPile(b,w)}</div>`;
  if(b.variant==='jiji') html+=`<div class="mp-mrm">${card(b.removedCard,w,'','maid-removed')}${note('抜いた札')}</div>`;
  if(offer) {
    const n=b.handCounts[b.target], per=land?16:9, rows=n>per?2:1, k0=Math.ceil(n/rows); let i=0, fans='';
    for(let q=0;q<rows;q++){
      const c=q?n-k0:k0, spread=Math.min(6,46/Math.max(1,c-1));
      fans+=`<div class="mp-fan" style="--n:${c}">${Array.from({length:c},(_,j)=>{ const t=(j-(c-1)/2)*spread; const h=`<span class="maid-fan-card" data-maid-index="${i}" style="transform:translateY(${(t*t*.05).toFixed(1)}px) rotate(${t.toFixed(2)}deg)">${move(A,i,card(null,w,'',`mf-${b.target}-${i}`),(i+1)+'番目の札を引く')}</span>`; i++; return h; }).join('')}</div>`;
    }
    html+=`<div class="mp-offer r${rows}">${lab(esc(A.name(b.target)))}${fans}</div>`;
  }
  if(over) html+=`<div class="mp-offer"><div class="mp-fan">${maidLast(b).map((c,i)=>card(c,w,'','maid-last-'+i)).join('')}</div></div>`;
  const hand=mpHand(A,over?[]:maidMine(b).map((c,j)=>`<span class="twelve-static" data-maid-own="${j}">${card(c,w,'','maid-own-'+j)}</span>`));
  return mpScene(A,{...seats,board:`<div class="mp-maid m${m}">${html}</div>`,hand,cls:'maidsc'});
};

// ---- ジンラミー: 山札と捨て札を大きく。そろった組は手札の下に線を引く
mobBoards.ginrummy = (b,A) => {
  ginResult(b,A);
  const w='var(--mw)', open=ginOpen(b), me=ownSeat(b), op=relSeat(b,A,1), wide=A.mob.land?10:6.5;
  let mid=`<div class="mp-gp a">${move(A,0,deck(b.stockCount,w,'gin-stock'),'山札から引く')}${note('山札 '+b.stockCount+'枚')}</div><div class="mp-gp b">${move(A,1,ginPile(b,A,w),'捨て札を引く')}${note('捨て札')}</div>`;
  if(open) mid+=`<div class="mp-gr">${ginRow(open.hands[op],op,w,wide)}</div><div class="mp-gr own">${ginRow(open.hands[me],me,w,wide)}</div>`;
  else mid+=`<div class="mp-mf p-t" style="--k:0;--m:1">${handFan(b.oppCount,op,'t',w,3.6,'gf')}</div>`;
  const items=[], sets=ginSets(b);
  sets.forEach((set,i)=>set.forEach((c,j)=>{
    const face=card(c,w,A.selected===c.id?'hi':'','gin-hand-'+c.id), on=A.selected===c.id?'up':'';
    const inner=b.phase==='discard'?control(face,`data-src="${c.id}"`,c.t+'を選ぶ',A.canPlay&&(A.legal.has(10+c.id)||A.legal.has(100+c.id)),on):`<span class="twelve-static">${face}</span>`;
    items.push(`<span class="mp-gm ${i<sets.length-1?'m':''} ${j===0&&i?'g':''} ${j===set.length-1?'e':''}">${inner}</span>`);
  }));
  const dw=open?(me===open.knocker?open.kDw:open.dDw):b.myDeadwood, seats=mpSeats(b,A,i=>b.scores[i]+'点',i=>i===me&&b.me>=0?{body:`<span class="mp-side">デッドウッド <b>${dw}</b>点</span>`}:{});
  return mpScene(A,{...seats,board:`<div class="mp-trick mp-gint">${mid}</div>`,hand:mpHand(A,b.me>=0&&!open?items:[],'gin'),cls:'maidsc'});
};

// ---- ハゲタカのえじき: 真ん中に得点札の山とめくった札。相手の名札のすぐ下に、その人の手札の束・取った得点札・出した札
mobBoards.vulture = (b,A) => {
  const n=countSeats(A), me=ownSeat(b), v=vuSync(b,A), w='var(--mw)', p='var(--pw)', pot=vuPot(b), land=A.mob.land;
  const opps=Array.from({length:n-1},(_,i)=>{ const seat=relSeat(b,A,i+1); return `<div class="vs" style="--k:${i};--m:${n-1};--c:${i%2};--r:${i>>1}"><div class="vh">${vuHand(b,seat,w)}</div><div class="vw">${vuWon(v.won[seat],seat,p)}</div><div class="vb">${vuSpot(b,seat,w)}</div></div>`; }).join('');
  const mid=`<div class="vc" style="--m:${pot.length}"><div class="vt">${vuStock(b,p)}</div>${pot.map((x,i)=>`<div class="vp" style="--i:${i}">${prize(x,p,'vt-prize-'+x)}</div>`).join('')}${v.gone.length?`<div class="vg">${vuGone(v.gone,p)}</div>`:''}<div class="vl">${lab(vuLabel(b))}</div></div>`;
  const board=`<div class="mp-vult n${n-1}">${opps}${mid}<div class="vs own"><div class="vw">${vuWon(v.won[me],me,p)}</div><div class="vb">${vuSpot(b,me,w)}</div></div></div>`;
  return mpScene(A,{...mpSeats(b,A,i=>b.scores[i]+'点'),board,hand:mpHand(A,b.myHand.map(x=>move(A,x,bid(x,w,'vh-'+x),x+'を出す')),'bids',8),cls:'tops vult'+(n>4?' five':'')});
};

// ---- ごいた: 4 人の出した駒を、それぞれの手前に置く
mobBoards.goita = (b,A) => {
  goitaResult(b,A);
  const role=(seat,j)=>(b.playedRoles&&b.playedRoles[seat]&&b.playedRoles[seat][j])||'attack';
  const area=['s','w','n','e'].map((side,i)=>{ const seat=relSeat(b,A,i); return `<div class="mp-goi ${side}">${b.played[seat].map((p,j)=>`<div class="goita-play${role(seat,j)==='hide'?' hid':''}" data-piece="goita-${seat}-${j}">${piece(p,b,'var(--gp)')}<small>${{hide:'伏せ',block:'受け',attack:'攻め'}[role(seat,j)]}</small></div>`).join('')}</div>`; }).join('');
  let mid='';
  if(b.activeAttack>=0) mid=`<span class="attack-name">攻め <strong>${b.activeAttackName}</strong></span>`;
  else if(b.dealNotes&&b.dealNotes.length&&b.played.every(p=>!p.length)) mid=lab(b.dealNotes.map(n=>n.bonus?`${esc(A.name(n.seat))} の「し」${n.shi}枚で ${['先手組','後手組'][n.seat%2]} +${n.bonus}点`:`${esc(A.name(n.seat))} の「し」${n.shi}枚で配り直し`).join('<br>'));
  const hand=b.me<0?mpHand(A,[],'goi'):mpHand(A,b.myHand.map(p=>move(A,p,piece(p,b,'var(--hp)'),b.pieceNames[p]+(b.phase==='hide'?'を伏せる':'を出す'))),'goi',8);
  // 組は色で分ける(先手組 = 緑、後手組 = 茶)。点は組の点
  const seats=mpSeats(b,A,i=>`<i class="mp-team t${i%2}">${['先手','後手'][i%2]}</i>${b.teamScores[i%2]}点`,i=>({num:`<small>残</small>${b.handCounts[i]}`}));
  return mpScene(A,{...seats,board:`<div class="mp-goit">${area}<div class="mp-goim">${mid}</div></div>`,hand,cls:'wood'});
};

// ---- ラミィキューブ: 場の組は折り返して並べ、多ければ縦に送る。手牌は下の木の台
mobBoards.rummikub = (b,A) => {
  const groups=b.table.map((set,si)=>{
    const tiles=set.map((t,i)=>move(A,2000+si*32+i,tile(t),'場の'+t.t,b.selected?.src==='table'&&b.selected.setIdx===si&&b.selected.tileIdx===i?'tile-picked':''));
    return `<div class="tile-set" data-rummi-set="${si}">${row(tiles,2)}${A.legal.has(500+si)?move(A,500+si,'＋','この組に置く','tile-add'):''}</div>`;
  }).join('');
  const hand=(b.racks[b.me]||[]).map((t,i)=>move(A,100+i,tile(t),t.t+'を選ぶ',b.selected?.src==='rack'&&b.selected.idx===i?'tile-picked':''));
  const board=`<div class="mp-rum"><div class="tile-melds">${groups}</div></div><span class="mp-pool">${lab('山 '+b.poolCount+'枚')}</span>`;
  return mpScene(A,{...mpSeats(b,A,i=>'手牌 '+b.rackCounts[i]+'枚'),board,hand:mpHand(A,b.me<0?[]:hand,'rack',8)});
};

// ---- ジンラミー。ginOpen = 二人の手を開いて見せている所(ノックした後)。{ knocker, hands:[{ melds, dead }], … }
const ginOpen=b=>b.open||(!b.mid&&b.revealedHands&&b.lastRoundResult?.hands?b.lastRoundResult:null);
const ginSets=b=>{ const melded=new Set(b.myMelds.flat().map(c=>c.id)); return [...b.myMelds,b.myHand.filter(c=>!melded.has(c.id))]; };
// 捨て札。ノックの札は、伏せて置く
const ginPile=(b,A,w)=>{ if(!ginOpen(b)) return heap('ginrummy',A,b.discardTop,b.discardCount,w,'','gin-discard'); const u=HEAP.ginrummy?.l[b.discardCount-2]; return `<div class="heap thk" style="--th:${Math.min(8,b.discardCount*.24).toFixed(1)}px">${card(u||null,w,'under')}${card(null,w,'','gin-discard')}</div>`; };
// 開いた手: 組ごとに少し重ねて並べ、残り札は離して置く。wide = 使える幅(札の幅で数える)
const ginRow=(h,seat,w,wide)=>{ const G=[...h.melds,h.dead].filter(g=>g.length), n=G.reduce((a,g)=>a+g.length,0), st=Math.min(.42,(wide-G.length-.22*(G.length-1)-.2)/Math.max(1,n-G.length)); return `<div class="gin-row" style="--cw:${typeof w==='number'?w+'px':w};--st:${st.toFixed(3)}">${G.map(g=>`<span class="gin-set ${g===h.dead?'dead':''}" style="transform:rotate(${(DESK.jit(g[0].id,3)*1.3).toFixed(2)}deg)">${g.map(c=>card(c,w,'','gr-'+seat+'-'+c.id)).join('')}</span>`).join('')}</div>`; };
let ginPrev=null;
function ginResult(b,A) {
  // GN3: ラウンドが終わった直後は、結果(ジン/ノック/アンダーカット)をカットインとパネルで見せる。二人の手を開き終わってから出す
  const lr=b.lastRoundResult;
  const lrKey=lr?`${lr.roundNo}:${lr.type}:${lr.roundWinner}:${lr.pts}`:null;
  // 最後のラウンドも、同じように札と点を見せてから試合の結果へ進む(QA 2026-12-04: 最後のノックだけ答え合わせが出なかった)
  const last=!!A.view.outcome;
  if (lr && ginPrev && ginPrev.handle===A.handle && ginPrev.key!==lrKey) {
    const typeName=lr.type==='gin'?'ジン':lr.type==='undercut'?'アンダーカット':'ノック';
    if (!A.reduce) A.cut({ who: { name: A.name(lr.roundWinner) }, text: typeName+'!', tone: 'gold', font: 'mo', ms: 1500, afterAnim: true, late: true });
    // 結果は「次のラウンドへ」を押すまで残す(QA 2026-12-04: 数秒で次のラウンドが始まり、CPU の手札も見えず検算できなかった)
    const hands=(lr.hands||[]).map((h,p)=>`<div class="ginres-row"><b>${esc(A.name(p))}${p===lr.knocker?'<small>ノック</small>':''}</b><span class="ginres-cards">${h.melds.map(m=>`<span class="ginres-meld">${m.map(c=>card(c,34)).join('')}</span>`).join('')}${h.dead.length?`<span class="ginres-dead">${h.dead.map(c=>card(c,34)).join('')}</span>`:''}</span><em>${p===lr.knocker?lr.kDw:lr.dDw}点</em></div>`).join('');
    A.result(`<h2>${lr.roundNo?lr.roundNo+'ラウンド目・':''}${typeName}　${esc(A.name(lr.roundWinner))} +${lr.pts}点</h2>${lr.type!=='knock'?`<p>${typeName}のボーナス 25点を含む</p>`:''}<div class="ginres">${hands}</div><div class="btns"><button class="btn gold" id="ginNext">${last?'試合の結果へ':'次のラウンドへ'}</button></div>`,(box)=>{const ok=box.querySelector('#ginNext'); if(ok){ok.onclick=()=>{ A.closeSheet(); inter?.go?.(); }; setTimeout(()=>{ok.focus({preventScroll:true}); for(let e=box;e&&e!==document.body;e=e.parentElement) e.scrollTop=0;},0);}});
  }
  ginPrev={handle:A.handle,key:lrKey};
}
boards.ginrummy = (b,A) => {
  const W=68, open=ginOpen(b), me=ownSeat(b), op=relSeat(b,A,1);
  let html=at(300,243,lab('山札 '+b.stockCount+'枚'))+at(592,243,lab('捨て札'));
  html+=at(390,243,move(A,0,deck(b.stockCount,W,'gin-stock'),'山札から引く'))+at(510,243,move(A,1,ginPile(b,A,W),'捨て札を引く'));
  if(open) html+=at(450,135,ginRow(open.hands[op],op,W,7.5))+at(450,344,ginRow(open.hands[me],me,W,7.5));
  const sets=open?[]:ginSets(b);
  const hand=sets.map((set,i)=>set.length?`<div class="meld ${i===sets.length-1?'loose':''}">${row(set.map(c=>{
    const selected=A.selected===c.id;
    const face=card(c,W,selected?'hi':'','gin-hand-'+c.id);
    return b.phase==='discard'?control(face,`data-src="${c.id}"`,c.t+'を選ぶ',A.canPlay&&(A.legal.has(10+c.id)||A.legal.has(100+c.id)),selected?'up':''):face;
  }),1)}</div>`:'');
  if (b.me>=0) html+=at(450,417,deskLab('デッドウッド '+(open?(me===open.knocker?open.kDw:open.dDw):b.myDeadwood)+'点'))+at(450,489,row(hand.filter(Boolean),8));
  if(!open) html+=at(450,64,handFan(b.oppCount,op,'t',W,4.2,'gf'));
  html+=seatAt(A,636,64,op,open?undefined:b.oppCount);
  ginResult(b,A);
  return table(html,'handtable');
};
const bird=`<svg viewBox="0 0 120 96" width="104" height="83" aria-hidden="true"><g fill="none" stroke="#e1ae65" stroke-width="1" opacity=".45"><circle cx="61" cy="44" r="31"/><circle cx="61" cy="44" r="26"/></g><path d="M8 28Q25 31 42 38L50 43Q59 41 66 47Q72 33 103 16L116 12 107 23 112 21 99 32 104 30 91 42 96 39 82 53Q73 61 67 64L60 81 56 74 52 78 52 64Q45 60 43 54L29 50 32 48 18 43 24 44 12 35 19 37Z" fill="#f0c37d"/><path d="M46 52Q44 44 48 39Q52 32 58 36L63 38 62 43 58 40Q54 39 55 45L58 50 63 54 57 59Z" fill="#fff5d9"/><path d="M59 37l7 3-4 4-1-3z" fill="#ad5a40"/><circle cx="56" cy="37.5" r="1.3" fill="#322532"/></svg>`;
// 札の大きさは --cw(幅)だけで決まる。bid = 手札の数の札、prize = 得点札。bk = 裏
const vst=(w,rot)=>`style="--cw:${typeof w==='number'?w+'px':w}${rot?`;transform:rotate(${rot.toFixed(1)}deg)`:''}"`;
const bid=(n,w=56,key='',rot=0,cls='')=>`<span class="bid ${cls}" ${key?`data-piece="${key}"`:''} ${vst(w,rot)}><i>${n}</i><b>${n}</b><i>${n}</i></span>`;
const bidBack=(key='',w=56,rot=0,cls='')=>`<span class="bid bk ${cls}" ${key?`data-piece="${key}"`:''} ${vst(w,rot)}>${bird}</span>`;
const prize=(n,w=72,key='',rot=0,cls='')=>`<span class="prize ${n==null?'bk':''} ${cls}" ${key?`data-piece="${key}"`:''} ${vst(w,rot)}>${n==null?bird:`<i>${n>0?'+':''}${n}</i>${bird}<b>${n>0?'+':''}${n}</b>`}</span>`;
const vuPile=(top,under,n)=>`<div class="heap ${n>1?'thk':''}" style="--th:${Math.min(8,(n-1)*.5).toFixed(1)}px">${under}${top}</div>`;
// だれがどの得点札を取ったかは盤の情報に無いので、1 戦ごとの結果から覚える(途中から開いた時は、点のある人の前に 1 枚伏せて置く)
const VU={h:-1,n:0,won:[],gone:[],all:[]}; // all[第n戦] = その戦の結果(出した札の山の、下の札を描く)
function vuSync(b,A) {
  const r=b.lastRound, k=r?r.roundNo:0;
  if(VU.h!==A.handle||k<VU.n) Object.assign(VU,{h:A.handle,n:0,won:Array.from({length:b.n},()=>[]),gone:[],all:[]});
  if(k>VU.n) {
    if(k>VU.n+1) b.scores.forEach((c,i)=>{ if(c-(r.winner===i?r.potSum:0)) VU.won[i].push(null); });
    if(r.winner>=0) VU.won[r.winner].push(...r.pot); else if(!b.carryPot.length) VU.gone.push(...r.pot);
    VU.n=k; VU.all[k]=r;
  }
  return VU;
}
const vuOver=b=>b.turn<0&&!b.mid;                                   // 15 戦が終わった
const vuPot=b=>vuOver(b)?[]:[...b.carryPot,b.currentTarget];          // いま取り合っている得点札
const vuStock=(b,w)=>{ const n=15-b.roundNo; return n>0?vuPile(prize(null,w,'vt-stock'),'',n):`<span class="prize none" ${vst(w)}></span>`; };
const vuGone=(l,w)=>vuPile(prize(null,w,'vt-gone',DESK.jit(l.length,4)*4),l.length>1?prize(null,w,'',DESK.jit(l.length-1,4)*4,'under'):'',l.length);
const vuWon=(l,seat,w)=>{ const n=l.length, one=(k,cls,key)=>prize(l[k],w,key,DESK.jit(seat*16+k,2)*4,cls); return n?vuPile(one(n-1,'','vw-'+seat),n>1?one(n-2,'under',''):'',n):`<span class="prize none" data-piece="vw-${seat}" ${vst(w)}></span>`; };
const vuHand=(b,seat,w)=>{ const n=16-b.roundNo-(b.pickedFlags[seat]||vuOver(b)?1:0); return n>0?vuPile(bidBack('vp-'+seat,w),'',n):`<span class="bid none" data-piece="vp-${seat}" ${vst(w)}></span>`; };
// 出した札: 前の戦の札の上へ重ねていく。数がかぶって無効になった札は、斜めにずらしておく
const vuTilt=(r,seat)=>DESK.jit(seat*16+r.roundNo,7)*2.4+(r.picks.filter(x=>x===r.picks[seat]).length>1?(seat%2?-16:16):0);
function vuSpot(b,seat,w) {
  const down=b.pickedFlags[seat]&&!b.show, top=b.show||b.lastRound, n=down||b.show?b.roundNo:b.lastRound?.roundNo||0, key='bid-'+seat, low=VU.all[n-1];
  if(!n) return `<span class="bid slot" ${vst(w)}></span>`;
  const under=n<2?'':low?bid(low.picks[seat],w,'',vuTilt(low,seat),'under'):bidBack('',w,0,'under');
  return vuPile(down?bidBack(key,w,DESK.jit(seat*16+b.roundNo,7)*2.4):bid(top.picks[seat],w,key,vuTilt(top,seat)),under,n);
}
// 持ち越しがある時は、取り合う合計と、どちらの数が取るかを出す(QA PC-VULT-01: +1 と持ち越し -4 が別々で、合計 -3 を小さい数が取ると分からなかった)
function vuLabel(b) { const tot=b.currentTarget+b.carryPot.reduce((a,v)=>a+v,0); return `第${b.roundNo}戦`+(vuOver(b)||!b.carryPot.length?'':`　合計 ${tot>0?'+':''}${tot}${tot?`・${tot<0?'いちばん小さい数':'いちばん大きい数'}が取る`:''}`); }
// 席の置き方: n 名札・p 手札の束・w 取った得点札・b 出した札
const VUS={ me:{n:[362,340],b:[450,340],w:[532,330]}, l:{n:[94,106],p:[94,164],w:[94,262],b:[182,214]}, r:{n:[806,106],p:[806,164],w:[806,262],b:[718,214]}, t:{n:[322,70],p:[406,96],w:[474,103],b:[554,96]}, tl:{n:[196,58],p:[204,116],w:[276,111],b:[346,112]}, tr:{n:[704,58],p:[696,116],w:[624,111],b:[554,112]} };
const VUN={2:['t'],3:['l','r'],4:['l','t','r'],5:['l','tl','tr','r']};
boards.vulture = (b,A) => {
  const v=vuSync(b,A), W=56, P=72, me=ownSeat(b), pot=vuPot(b), st=Math.min(78,146/Math.max(1,pot.length-1)), Y=b.n>4?218:208; // 持ち越しは横へ並べ、多い時は左上の数だけ見えるように重ねる
  let html=at(412,Y,vuStock(b,P))+pot.map((x,i)=>at(494+i*st,Y,prize(x,P,'vt-prize-'+x))).join('')+(v.gone.length?at(330,Y,vuGone(v.gone,P)):'')+at(453,Y+65,lab(vuLabel(b)));
  const seat=(i,q)=>seatAt(A,...q.n,i)+(q.p?at(...q.p,vuHand(b,i,W)):'')+at(...q.w,vuWon(v.won[i],i,P))+at(...q.b,vuSpot(b,i,W));
  html+=seat(me,VUS.me); for(let i=1;i<b.n;i++) html+=seat(relSeat(b,A,i),VUS[VUN[b.n][i-1]]);
  html+=at(450,490,row(b.myHand.map(n=>move(A,n,bid(n,W,'vh-'+n),n+'を出す')),5));
  return table(html,'handtable');
};
// 駒の絵は、つげの駒を立体で撮った物(assets/tiles/。作り方は tools/tiles/)
const GOITA='・し香馬銀金角飛王';
const piece=(v,b,size=56)=>{ const n=v<0?'':b.pieceNames[v]; return `<span class="goita-piece" style="--p:${typeof size==='number'?size+'px':size};--g:url(../assets/tiles/goita-${Math.max(0,GOITA.indexOf(n||'・'))}.webp)" ${n?`role="img" aria-label="${esc(n)}"`:'aria-hidden="true"'}></span>`; };
boards.goita = (b,A) => {
  let html='<div class="goita-table"></div>';
  const places=[[450,338],[201,216],[450,112],[699,216]];
  for(let i=0;i<4;i++){
    const seat=relSeat(b,A,i),[x,y]=places[i];
    html+=at(x,y-46,`<span class="goita-name team${seat%2}" data-public-seat="${seat}">${esc(A.name(seat))}</span>`);
    const role=(j)=>(b.playedRoles&&b.playedRoles[seat]&&b.playedRoles[seat][j])||'attack';
    const pairs=b.played[seat].map((p,j)=>`<div class="goita-play${role(j)==='hide'?' hid':''}" data-piece="goita-${seat}-${j}">${piece(p,b,36)}<small>${{hide:'伏せ',block:'受け',attack:'攻め'}[role(j)]}</small></div>`);
    // 8 枚まで出るので 4 枚ずつ 2 段にして、卓の外へはみ出さないようにする(2026-12-05 レビュー)
    // 1 段目の位置を決めて下へ伸ばす(真ん中で合わせると、2 段になった時に上の名前の札に重なった)
    html+=at(x,y+14,`<div class="goita-grid" style="transform:translateY(calc(50% - 40px))">${pairs.join('')}</div>`);
  }
  if(b.activeAttack>=0) html+=at(450,241,`<span class="attack-name">攻め <strong>${b.activeAttackName}</strong></span>`);
  // 配った時の「し」の特別処理(配り直し・6枚以上の加点)は、だれもまだ出していない間、真ん中に理由を出す(QA PC-GOITA-01: 0 手で 50 点から始まった理由が出なかった)
  else if(b.dealNotes&&b.dealNotes.length&&b.played.every(p=>!p.length)) html+=at(450,241,lab(b.dealNotes.map(n=>n.bonus?`${esc(A.name(n.seat))} の「し」${n.shi}枚で ${['先手組','後手組'][n.seat%2]} +${n.bonus}点`:`${esc(A.name(n.seat))} の「し」${n.shi}枚で配り直し`).join('／')));
  if(b.me>=0) html+=at(450,501,`<div class="wood-rack">${row(b.myHand.map(p=>move(A,p,piece(p,b,63),b.pieceNames[p]+(b.phase==='hide'?'を伏せる':'を出す'))),12)}</div>`);
  goitaResult(b,A);
  return html;
};
const goitaSeen=new Set();
function goitaResult(b,A) {
  // ラウンドの結果: 押すまで次のラウンドを始めない(QA 2026-12-04: 内訳を見る前に次へ進んでいた)
  const lr=b.lastRoundResult;
  if(lr&&lr.played&&!A.view.outcome){
    const key=A.handle+':'+lr.roundNo;
    if(goitaSeen.has(A.handle+':?')&&!goitaSeen.has(key)){
      goitaSeen.add(key);
      const me=ownSeat(b);
      const rows=[0,1,2,3].map(seat=>`<div class="goires-row ${seat===lr.winnerSeat?'win':''}"><b class="team${seat%2}">${esc(A.name(seat))}</b><span>${lr.played[seat].map(x=>`<span class="goires-pc${x.h?' hid':''}">${piece(x.p,b,30)}<small>${x.r==='block'?'受け':x.h||x.r==='hide'?'伏せ':'攻め'}</small></span>`).join('')}</span><span class="goires-left">${lr.left[seat].length?`残り${lr.left[seat].length}枚`:''}</span></div>`).join('');
      const teamName=(t)=>[0,1,2,3].filter(i=>i%2===t).map(i=>esc(A.name(i))).join('・');
      setTimeout(()=>A.result(`<h2>${lr.roundNo}ラウンド目・${esc(A.name(lr.winnerSeat))} が上がり　+${lr.pts}点</h2><div class="goires">${rows}</div><div class="rscore num">${[0,1].map(t=>`<span>${teamName(t)} <b>${(lr.teamScores||b.teamScores)[t]}点</b></span>`).join('')}</div><div class="btns"><button class="btn gold" id="goNext">次のラウンドへ</button></div>`,(box)=>{const ok=box.querySelector('#goNext'); if(ok){ok.onclick=()=>A.closeSheet(); setTimeout(()=>ok.focus(),0);}}),A.reduce?0:900*A.speed);
    }
  }
  goitaSeen.add(A.handle+':?');
}
const svg=(w,h,body)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;
const qName=p=>[p&1?'濃色':'淡色',p&2?'高':'低',p&4?'四角':'丸',p&8?'穴あり':'穴なし'].join('・');
// クアルト: 盤・穴・駒を 3 次元の座標で作り、遠近法で写して描く(奥から順に塗る)。
// 座標: 盤の上面が y=0、x は右、z は手前。升は 1。光は左手前の上から。
const Q3={yaw:24*Math.PI/180, pitch:47*Math.PI/180, dist:11, holeR:.37, holeD:.15, light:(()=>{const v=[-.55,1,.42],n=Math.hypot(...v);return v.map(x=>x/n);})()};
const qRaw=(x,y,z)=>{
  const c=Math.cos(Q3.yaw),s=Math.sin(Q3.yaw),xr=x*c-z*s,zr=x*s+z*c;
  const cp=Math.cos(Q3.pitch),sp=Math.sin(Q3.pitch);
  const up=y*cp-zr*sp, depth=Q3.dist-(y*sp+zr*cp);
  return [xr/depth,-up/depth,depth];
};
// 範囲 pts(生の座標)を幅 w・高さ h に収める写し方
const qFit=(pts,w,h,m)=>{
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(const [x,y,z] of pts){const r=qRaw(x,y,z);x0=Math.min(x0,r[0]);x1=Math.max(x1,r[0]);y0=Math.min(y0,r[1]);y1=Math.max(y1,r[1]);}
  const k=Math.min((w-2*m)/(x1-x0),(h-2*m)/(y1-y0)),ox=w/2-k*(x0+x1)/2,oy=h/2-k*(y0+y1)/2;
  return (x,y,z)=>{const r=qRaw(x,y,z);return [ox+k*r[0],oy+k*r[1],r[2]];};
};
const qPath=pts=>'M'+pts.map(p=>p[0].toFixed(1)+' '+p[1].toFixed(1)).join('L')+'Z';
const qCircle=(P,cx,y,cz,r,n=40)=>Array.from({length:n},(_,i)=>{const a=i/n*2*Math.PI;return P(cx+r*Math.cos(a),y,cz+r*Math.sin(a));});
const qHull=pts=>{
  const a=pts.slice().sort((p,q)=>p[0]-q[0]||p[1]-q[1]),cr=(o,p,q)=>(p[0]-o[0])*(q[1]-o[1])-(p[1]-o[1])*(q[0]-o[0]);
  const lo=[],hi=[];
  for(const p of a){while(lo.length>1&&cr(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p);}
  for(const p of a.slice().reverse()){while(hi.length>1&&cr(hi[hi.length-2],hi[hi.length-1],p)<=0)hi.pop();hi.push(p);}
  return lo.slice(0,-1).concat(hi.slice(0,-1));
};
const qShade=(hex,k)=>'#'+[1,3,5].map(i=>Math.max(0,Math.min(255,Math.round(parseInt(hex.slice(i,i+2),16)*k))).toString(16).padStart(2,'0')).join('');
const qWood=id=>id&1?'#8a5434':'#ecc68e';
const qDim=id=>({tall:!!(id&2),square:!!(id&4),hole:!!(id&8),h:(id&2?1.0:.52),r:.30,half:.235});
// 駒 1 個。base は底の高さ(穴の底なら -holeD)。cut を渡すと、その高さより下は描かない。
const qPiece=(id,P,cx,cz,base,uid,cut=null)=>{
  const d=qDim(id),col=qWood(id),L=Q3.light,top=base+d.h+Q3.holeD,bot=cut==null?base:Math.max(base,cut);
  let out='';
  if(d.square){
    const h=d.half,c=[[-h,-h],[h,-h],[h,h],[-h,h]].map(([x,z])=>[cx+x,cz+z]);
    const normals=[[0,0,-1],[1,0,0],[0,0,1],[-1,0,0]];
    for(let i=0;i<4;i++){
      const [ax,az]=c[i],[bx,bz]=c[(i+1)%4];
      const f=[P(ax,bot,az),P(bx,bot,bz),P(bx,top,bz),P(ax,top,az)];
      const area=(f[1][0]-f[0][0])*(f[2][1]-f[0][1])-(f[1][1]-f[0][1])*(f[2][0]-f[0][0]);
      if(area<=0) continue; // 裏を向いた面
      const n=normals[i],lam=Math.max(0,n[0]*L[0]+n[2]*L[2]);
      out+=`<path d="${qPath(f)}" fill="${qShade(col,.52+.62*lam)}"/><path d="${qPath(f)}" fill="url(#q3-grain)" opacity=".35"/>`;
    }
    const t=c.map(([x,z])=>P(x,top,z));
    out+=`<path d="${qPath(t)}" fill="${qShade(col,.62+.5*L[1])}" stroke="${qShade(col,.55)}" stroke-width=".7"/>`;
  }else{
    const B=qCircle(P,cx,bot,cz,d.r,36),T=qCircle(P,cx,top,cz,d.r,36);
    const side=qHull(B.concat(T));
    out+=`<path d="${qPath(side)}" fill="url(#q3-cyl${id&1})"/><path d="${qPath(side)}" fill="url(#q3-grain)" opacity=".3"/>`;
    out+=`<path d="${qPath(T)}" fill="${qShade(col,.62+.5*L[1])}" stroke="${qShade(col,.55)}" stroke-width=".7"/>`;
  }
  if(d.hole){
    const rim=qCircle(P,cx,top,cz,.12,28),floor=qCircle(P,cx,top-.13,cz,.12,28),cid=`q3h-${uid}`;
    out+=`<clipPath id="${cid}"><path d="${qPath(rim)}"/></clipPath><path d="${qPath(rim)}" fill="${qShade(col,.32)}"/>`+
      `<path d="${qPath(floor)}" fill="${qShade(col,.5)}" clip-path="url(#${cid})"/>`;
  }
  return out;
};
// 駒の影(光と逆向きに盤の上へ落とす)
const qShadow=(id,P,cx,cz)=>{
  const d=qDim(id),L=Q3.light,H=d.h,pts=[];
  const k=[-L[0]/L[1],-L[2]/L[1]];
  const ring=d.square?[[-d.half,-d.half],[d.half,-d.half],[d.half,d.half],[-d.half,d.half]]:Array.from({length:24},(_,i)=>{const a=i/24*2*Math.PI;return [d.r*Math.cos(a),d.r*Math.sin(a)];});
  for(const [x,z] of ring){pts.push(P(cx+x,0,cz+z));pts.push(P(cx+x+k[0]*H,0,cz+z+k[1]*H));}
  return `<path d="${qPath(qHull(pts))}" fill="#2a170c" opacity=".30" filter="url(#q3-blur)"/>`;
};
const qDefs=`<defs>
  <linearGradient id="q3-cyl0" x2="1"><stop stop-color="#d9ad70"/><stop offset=".22" stop-color="#fbe2b4"/><stop offset=".55" stop-color="#e2b273"/><stop offset="1" stop-color="#93622f"/></linearGradient>
  <linearGradient id="q3-cyl1" x2="1"><stop stop-color="#7a4a2d"/><stop offset=".22" stop-color="#aa7149"/><stop offset=".55" stop-color="#7a472b"/><stop offset="1" stop-color="#3a2014"/></linearGradient>
  <linearGradient id="q3-top" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f3d39f"/><stop offset=".6" stop-color="#ddb07a"/><stop offset="1" stop-color="#c8945c"/></linearGradient>
  <linearGradient id="q3-side" x2="1"><stop stop-color="#a8754a"/><stop offset=".5" stop-color="#8a5b38"/><stop offset="1" stop-color="#5e3b25"/></linearGradient>
  <linearGradient id="q3-wall" x2="0" y2="1"><stop stop-color="#4a2c18"/><stop offset=".5" stop-color="#7a5232"/><stop offset="1" stop-color="#a57a52"/></linearGradient>
  <pattern id="q3-grain" width="80" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(-8)">
    <path d="M0 4q20-2 40 0t40 0M0 10q26-2 52 0t28 0" fill="none" stroke="#5a3a22" stroke-opacity=".22" stroke-width="1"/>
  </pattern>
  <filter id="q3-blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2"/></filter>
</defs>`;
// 置く駒・残りの駒の欄: どの駒でも同じ枠(高い駒が収まる大きさ)に描く
const qBoxP=(()=>{const pts=[];for(const [x,z] of [[-.32,-.32],[.32,-.32],[.32,.32],[-.32,.32]])for(const y of [0,1.0+Q3.holeD])pts.push([x,y,z]);return pts;})();
const qBox=(p,w,h,uid)=>{
  if(p<0) return svg(w,h,'');
  const P=qFit(qBoxP,w,h,3);
  const sh=qCircle(P,.06,0,-.04,.36,24);
  return svg(w,h,`<path d="${qPath(sh)}" fill="#160c06" opacity=".35"/>`+qPiece(p,P,0,0,0,uid));
};
boards.quarto = (b,A) =>{
  const W=620,H=470,E=2.3,T=.3,RC=.28;
  // 盤の外形(角を丸めた正方形)
  const outline=y=>{const pts=[];for(const [cx,cz,a0] of [[E-RC,E-RC,0],[-(E-RC),E-RC,90],[-(E-RC),-(E-RC),180],[E-RC,-(E-RC),270]])for(let i=0;i<=6;i++){const a=(a0+i*15)*Math.PI/180;pts.push([cx+RC*Math.cos(a),y,cz+RC*Math.sin(a)]);}return pts;};
  const fitPts=outline(0).concat(outline(-T));
  for(const x of [-1.5,1.5])for(const z of [-1.5,1.5])fitPts.push([x,1.0+Q3.holeD,z]);
  const P=qFit(fitPts,W,H,16);
  const proj=a=>a.map(([x,y,z])=>P(x,y,z));
  const top=proj(outline(0)),body=qHull(top.concat(proj(outline(-T))));
  const inner=proj(outline(0).map(([x,y,z])=>[x*.93,y,z*.93]));
  let art=qDefs+`<path d="${qPath(qHull(proj(outline(-T-.05)).map(([x,y])=>[x+4,y+5])))}" fill="#2a170c" opacity=".28" filter="url(#q3-blur)"/>
  <path d="${qPath(body)}" fill="url(#q3-side)" stroke="#4a2c1a" stroke-width="1.2"/>
  <path d="${qPath(body)}" fill="url(#q3-grain)" opacity=".5"/>
  <path d="${qPath(top)}" fill="url(#q3-top)" stroke="#6e4628" stroke-width="1.2"/>`;
  // 木目(盤の上の線を遠近で写す)
  for(let i=0;i<26;i++){
    const z=-E+.1+i*(2*E-.2)/25,ph=i*1.7,pts=[];
    for(let j=0;j<=24;j++){const x=-E+.08+j*(2*E-.16)/24;pts.push(P(x,0,z+.035*Math.sin(x*1.3+ph)+.02*Math.sin(x*3.1+ph*2)));}
    art+=`<path d="M${pts.map(p=>p[0].toFixed(1)+' '+p[1].toFixed(1)).join('L')}" fill="none" stroke="${i%3?'#7a4e2c':'#fff2d4'}" stroke-opacity="${i%3?.13:.22}" stroke-width="${i%4?.8:1.3}"/>`;
  }
  art+=`<path d="${qPath(inner)}" fill="none" stroke="#7a4f2e" stroke-opacity=".45" stroke-width="1.4"/>
  <path d="${qPath(inner.map(([x,y])=>[x,y+1.2]))}" fill="none" stroke="#fff0cf" stroke-opacity=".4" stroke-width="1"/>`;
  const cell=i=>[(i%4)-1.5,(i>>2)-1.5];
  const R=Q3.holeR,D=Q3.holeD;
  // 穴: 開口部(縁)の内側に、奥の壁と底が見える
  const holes=[];
  b.board.forEach((_,i)=>{
    const [x,z]=cell(i),rim=qCircle(P,x,0,z,R),floor=qCircle(P,x,-D,z,R);
    holes[i]=rim;
    art+=`<g data-quarto-cell="${i}"><clipPath id="q3c-${i}"><path d="${qPath(rim)}"/></clipPath>
      <path d="${qPath(qCircle(P,x,0,z,R+.035))}" fill="#c39060" opacity=".55"/>
      <path d="${qPath(rim)}" fill="url(#q3-wall)"/>
      <path d="${qPath(floor)}" fill="#946640" clip-path="url(#q3c-${i})"/>
      <path d="${qPath(rim)}" fill="none" stroke="#3e2414" stroke-opacity=".55" stroke-width="1"/>${b.winLine?.includes(i)?`<path class="q-win" d="${qPath(qCircle(P,x,0,z,R+.09))}" fill="none" stroke="#ffd34d" stroke-width="4"/>`:''}</g>`;
  });
  const items=[];
  b.board.forEach((p,i)=>{if(p>=0)items.push({p,i});});
  const ghosts=b.phase==='place'&&b.chosenPiece>=0?b.board.map((p,i)=>p<0&&A.legal.has(i)?i:-1).filter(i=>i>=0):[];
  for(const i of ghosts) items.push({p:b.chosenPiece,i,ghost:true});
  for(const it of items){const [x,z]=cell(it.i);it.depth=P(x,.5,z)[2];}
  items.sort((a,z)=>z.depth-a.depth);
  for(const it of items) if(!it.ghost){const [x,z]=cell(it.i);art+=qShadow(it.p,P,x,z);}
  for(const it of items){
    const [x,z]=cell(it.i),uid=(it.ghost?'g':'b')+it.i;
    // 穴の中に沈んだ部分は開口部の中だけに見え、盤より上はそのまま見える
    const body=`<g clip-path="url(#q3c-${it.i})">${qPiece(it.p,P,x,z,-D,uid+'a')}</g>${qPiece(it.p,P,x,z,-D,uid,0)}`;
    art+=it.ghost?`<g class="q-ghost" data-ghost="${it.i}">${body}</g>`:`<g data-piece="quarto-${it.p}">${body}</g>`;
  }
  const OX=330-W/2,OY=290-H/2;
  const targets=b.board.map((p,i)=>{
    if(!(p<0&&b.phase==='place'&&A.legal.has(i))) return '';
    const rim=holes[i],xs=rim.map(q=>q[0]),ys=rim.map(q=>q[1]);
    const cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2;
    return at(OX+cx,OY+cy,move(A,i,`<i class="q-target" style="width:${(Math.max(...xs)-Math.min(...xs)+6).toFixed(0)}px;height:${(Math.max(...ys)-Math.min(...ys)+6).toFixed(0)}px"></i>`,'マス '+(i+1)));
  }).join('');
  const ghostCss=ghosts.length?`<style>${ghosts.map(i=>`.twelve-scene:has(.twelve-control[data-m="${i}"]:is(:hover,:focus-visible)) .q-ghost[data-ghost="${i}"]`).join(',')}{opacity:.5}</style>`:'';
  const pool=Array.from({length:16},(_,p)=>{
    if(b.usedMask&(1<<p)) return '<span class="q-empty"></span>';
    return b.phase==='pick'?move(A,p,qBox(p,50,62,'p'+p),qName(p)+'を渡す','q-cell'):`<span class="q-cell">${qBox(p,50,62,'p'+p)}</span>`;
  }).join('');
  const chosen=`<div class="chosen" ${b.chosenPiece>=0?`data-piece="quarto-${b.chosenPiece}"`:''}>${qBox(b.chosenPiece,84,100,'c')}</div>`;
  return ghostCss+at(330,290,svg(W,H,art))+targets+at(752,272,`<div class="qtray"><div class="tray-title">置く駒</div>${chosen}<div class="tray-title">残りの駒</div><div class="qpool">${pool}</div></div>`);
};
const ghost=(value)=>{
 const color=['','#368ab6','#c55c48','#cec2a5'][value],edge=['','#1e4962','#6c352c','#7e735f'][value];
 const fill=value===3?'url(#ghost-other)':'url(#ghost-own)';
 return svg(64,68,`<ellipse cx="33" cy="59" rx="25" ry="7" fill="#30291e" opacity=".28"/><path d="M8 53Q14 44 13 32Q12 13 25 9Q45 1 51 21Q53 29 51 36Q51 47 59 54Q61 60 55 61L47 57Q42 66 34 59Q27 68 20 59Q12 65 7 60Q4 58 8 53Z" fill="${fill}" stroke="${edge}" stroke-width="1.7"/>${value===3?'<ellipse cx="26" cy="27" rx="2.5" ry="4" fill="#5a5046"/><ellipse cx="39" cy="27" rx="2.5" ry="4" fill="#5a5046"/>':`<circle cx="33" cy="43" r="10" fill="${color}" stroke="${edge}" stroke-width="1.7"/><ellipse cx="30.5" cy="39.5" rx="3.7" ry="2.4" fill="#fff" opacity=".74"/>`}`);
};
const ghostHome=[[25,26,27,28,31,32,33,34],[1,2,3,4,7,8,9,10]];
boards.geister = (b,A) =>{
  const defs=svg(0,0,'<defs><radialGradient id="ghost-own" cx=".33" cy=".24" r=".9"><stop stop-color="#fffcf0"/><stop offset=".64" stop-color="#f4edd7"/><stop offset="1" stop-color="#a89f8b"/></radialGradient><radialGradient id="ghost-other" cx=".33" cy=".24" r=".9"><stop stop-color="#fffbec"/><stop offset=".66" stop-color="#eae0c7"/><stop offset="1" stop-color="#a2977d"/></radialGradient></defs>');
  const selected=A.selected ?? -1;
  const setup=b.phase==='setup';
  const home=ghostHome[b.me] || [];
  const cells=b.me===1?b.board.slice().reverse():b.board;
  const squares=cells.map((p,j)=>{
    const i=b.me===1?35-j:j;
    const a=home.indexOf(selected), n=home.indexOf(i);
    const swap=setup && a>=0 && n>=0 && A.legal.has(Math.min(a,n)*8+Math.max(a,n));
    const target=!setup && selected>=0 && A.legal.has(selected*36+i);
    const own=b.me>=0 && b.owners[i]===b.me;
    const dest=(swap||target)&&A.hints
      ? '<i class="dest-dot"></i>':'';
    const arrow={0:45,5:135,30:-45,35:-135}[j];  // 斜めの矢印は書体に無いので、← を回す
    const contents=(arrow?`<b class="exit" style="rotate:${arrow}deg">←</b>`:'')+(p?ghost(p):'')+dest;
    return control(contents,`data-src="${i}" data-piece="ghost-${i}"`,'マス '+(j+1),
      A.canPlay&&(own||target),`ghost-cell parity${(Math.floor(j/6)+j%6)%2} ${i===selected?'picked':''}`);
  }).join('');
  // 取ったオバケは盤の横(スマホの縦は盤の上下)に、色を見せて並べる。下・右 = 自分が取った、上・左 = 相手が取った
  const low=MOBUI.on()&&innerHeight>innerWidth, own=b.me===1?1:0;
  const tray=(seat,mine)=>{ const list=seqOf('ghost'+seat,A.handle,{1:b.captured[seat].blue,2:b.captured[seat].red});
    const box=`<div class="ghost-tray ${low?'low':''}" data-ghosttray="${seat}">${list.map((v,i)=>`<span${i===list.length-1?' data-gout="1"':''}>${ghost(+v)}</span>`).join('')}</div>`;
    return low?at(450,mine?552:-12,box):at(mine?803:97,mine?376:164,box); };
  return defs+at(450,270,`<div class="ghost-board">${squares}</div>`)+tray(1-own,false)+tray(own,true);
};
const tile=t=>`<span class="rummi-tile t${t.c}" data-piece="rummi-${t.id}"><b>${t.n||'★'}</b>${t.n===6 || t.n===9 ? '<i></i>' : ''}</span>`;
boards.rummikub = (b,A) =>{
 const scrollTable=b.table.length>9||b.table.some(set=>set.length>5);
 const groups=b.table.map((set,si)=>{
   const tiles=set.map((t,i)=>move(A,2000+si*32+i,tile(t),'場の'+t.t,
     b.selected?.src==='table'&&b.selected.setIdx===si&&b.selected.tileIdx===i?'tile-picked':''));
   const dest=A.legal.has(500+si);
   return `<div class="tile-set" data-rummi-set="${si}">${row(tiles,2)}${dest?move(A,500+si,'＋','この組に置く','tile-add'):''}</div>`;
 }).join('');
 const hand=b.racks[b.me]||[],cut=Math.ceil(hand.length/2);
 const rack=hand.map((t,i)=>move(A,100+i,tile(t),t.t+'を選ぶ',b.selected?.src==='rack'&&b.selected.idx===i?'tile-picked':''));
 const rackHtml=b.me<0?'':at(450,472,`<div class="tile-rack">${row(rack.slice(0,cut),4)}${cut<rack.length?row(rack.slice(cut),4):''}</div>`);
 return table(at(450,67,lab('山 '+b.poolCount+'枚'))+at(450,224,`<div class="tile-melds ${scrollTable?'scroll-table':''}">${groups}</div>`)+rackHtml,'rect tile-table');
};
// 取った駒の順番。盤の記録には数しか無いので、この画面で見た順に覚える(数が合わない時は種類ごとに並べる)
const takenSeq=new Map();
function seqOf(key,handle,counts) {
  let q=takenSeq.get(key); if(!q||q.handle!==handle) takenSeq.set(key,q={handle,list:[]});
  const now=k=>q.list.filter(x=>x===k).length, kinds=Object.keys(counts);
  while(q.list.length && kinds.some(k=>now(k)>counts[k])) q.list.pop();
  const add=kinds.reduce((n,k)=>n+counts[k]-now(k),0);
  if(add>1) q.list=[];
  for(const k of kinds) while(now(k)<counts[k]) q.list.push(k);
  return q.list;
}
const pegFinish=([r,c])=>c%2===0?'blue':r%2===0?'red':'maple';
// 初めに空いている穴の色。十字の盤は真ん中、ヨーロッパの盤は 3 段目の真ん中、三角の盤は頂点(core/games/pegsolitaire.mjs)
const pegHoleKind=b=>pegFinish(b.boardType==='triangle'?b.holes[0]:b.boardType==='european'?[2,3]:[3,3]);
boards.pegsolitaire = (b,A) =>{
 const from=A.selected ?? -1;
 const jumps=new Set([...A.legal].filter(m=>Math.floor(m/64)===from).map(m=>m%64));
 const sources=new Set([...A.legal].map(m=>Math.floor(m/64)));
 const holes=b.holes.map(([r,c],i)=>{
   const triangle=b.boardType==='triangle', x=triangle ? 199+(c-r/2)*70 : 13+c*62;
   const y=triangle ? 75+r*62 : 13+r*62;
   // A jump moves two holes in each affected direction, preserving both parities and the peg's finish.
   const finish = c%2===0 ? 'blue' : r%2===0 ? 'red' : 'maple';
   const cell=b.cells[i] ? `<i class="wood-peg ${finish}"></i>` : '';
   const attrs=`data-src="${i}" data-piece="peg-${i}" style="left:${x}px;top:${y}px"`;
   return control(cell,attrs,'穴 '+(i+1), A.canPlay&&(sources.has(i)||jumps.has(i)),`peg-socket ${i===from?'chosen-peg':''} ${jumps.has(i)&&A.hints?'aim':''}`);
 }).join('');
 // 取ったペグは、盤の横(スマホの縦は盤の下)の木の皿に並べる。始めに空いている穴は 1 つ
 const total={blue:0,red:0,maple:0}, left={blue:0,red:0,maple:0};
 b.holes.forEach((h,i)=>{ total[pegFinish(h)]++; if(b.cells[i]) left[pegFinish(h)]++; });
 const counts={blue:total.blue-left.blue,red:total.red-left.red,maple:total.maple-left.maple};
 counts[pegHoleKind(b)]--;   // 初めから空いている穴の分
 const out=seqOf('peg',A.handle,counts), low=MOBUI.on()&&innerHeight>innerWidth, dx=MOBUI.on()&&!low?95:0;   // 横持ちは、盤と皿を合わせて真ん中に
 const tray=`<div class="peg-tray ${low?'low':''}">${out.map((k,i)=>`<span class="peg-lay"${i===out.length-1?' data-pegout="1"':''}><i class="wood-peg ${k==='blue'?'':k}"></i></span>`).join('')}</div>`;
 return at(450-dx,low?212:274,`<div class="peg-board"><div class="peg-inner">${holes}</div></div>`)+(low?at(450,538,tray):at(803-dx,274,tray));
};
// ラミーキューブの「戻す」「引く」の後に並ぶボタン(新しい組・手牌に戻す・ターン確定)
function rmRest(b,A) {
  const a=[];
  if(b.selected) a.push([599,'新しい組']);
  if(A.legal.has(600)) a.push([600,'手牌に戻す']);
  a.push([1,'ターン確定']);
  return a.map(([m,label])=>({label,move:m,enabled:A.canPlay&&A.legal.has(m)}));
}
function seatDetail(b,i) {
  switch(b.kind){
    case 'war': return '持ち札 '+b.totalCounts[i]+'枚';
    case 'takoyaki': return '表向き '+b.open[i].filter(Boolean).length+' / '+b.targets[i];
    case 'butanoshippo': return '引き取り '+b.handCounts[i]+'枚';
    case 'oldmaid': return '手札 '+b.handCounts[i]+'枚';
    case 'hearts': return '今回 '+b.roundPts[i]+'点　合計 '+b.totalScores[i]+'点';
    case 'ginrummy': case 'vulture': return b.scores[i]+'点';
    case 'goita': return ['先手組','後手組'][i%2]+' '+b.teamScores[i%2]+'点　手駒 '+b.handCounts[i]+'枚';
    case 'quarto': return i===0?'駒を置く':'駒を渡す';
    case 'geister': return '捕獲　青 '+b.captured[i].blue+'　赤 '+b.captured[i].red;
    case 'rummikub': return '手牌 '+b.rackCounts[i]+'枚';
    case 'pegsolitaire': return '残り '+b.pegsLeft+'本';
  }
}

const localSelectionGames = new Set(['ginrummy','geister','pegsolitaire']);
const select = (b,A,index) => {
  if (!A.canPlay) return;
  if (b.kind==='geister') {
    const from=A.selected;
    if (from!=null && from!==index) {
      const a=ghostHome[b.me]?.indexOf(from), z=ghostHome[b.me]?.indexOf(index);
      const m=b.phase==='setup'?Math.min(a,z)*8+Math.max(a,z):from*36+index;
      if ((b.phase!=='setup'||(a>=0&&z>=0)) && A.legal.has(m)) return A.play(m);
    }
    if (b.owners[index]!==b.me) return;
  }
  if (b.kind==='pegsolitaire') {
    const m=A.selected*64+index;
    if (A.selected!=null && A.legal.has(m)) return A.play(m);
    if (!b.cells[index]) return;
  }
  A.sel=A.selected===index?null:{kind:b.kind,seat:b.me,moves:A.view.moves,index};
  A.redraw();
};

function actionList(b,A) {
  let actions=[];
  switch(b.kind) {
    case 'war': actions=[[0,b.warBlindLeft[b.turn]?'伏せ札を出す':'札を出す']]; break;
    case 'takoyaki': actions=b.phase==='draw'?[[0,'山札から引く'],[1,'捨て札を引く']]:[[20,b.phase==='bomb'?'手番を終える':'捨てる']]; break;
    case 'oldmaid': if(b.allowShuffle) actions=[[100,'手札を混ぜる']]; break;
    case 'hearts': if(b.phase==='pass') actions=[[52,'3枚を渡す']]; break;
    case 'ginrummy': actions=b.phase==='draw'?[[0,'山札から引く'],[1,'捨て札を引く']]:
      [[A.selected==null?-1:10+A.selected,'捨てる'],[A.selected==null?-1:100+A.selected,'ノック・ジン']]; break;
    case 'goita': if(b.phase==='block') actions=[[99,'パス']]; break;
    case 'geister': actions=b.phase==='setup'?[[99,'配置決定']]:[...A.legal].filter(m=>m>=2000).map(m=>[m,'脱出']); break;
    case 'rummikub':
      {
        // 山が無い時は引けずにパスになる(QA PC-RUMMI-01)。場に出しかけの牌がある時は、戻すことを名前で示し、押したら確かめる(QA PC-RUMMI-03)
        // スマホ: 牌を選んでいる間は、その牌の行き先のボタンだけを出す(下のボタンが 5 つになって欄の高さが変わらないように)
        if(A.mob&&b.selected){ actions=[...(A.legal.has(600)?[[600,'手牌に戻す']]:[]),[599,'新しい組']]; break; }
        const editing=(b.newlyPlayed||[]).length>0, draw=b.poolCount>0?'山から引く':'パス';
        actions=[[2,'戻す'],[0,editing?'戻して'+draw:draw]];
        if(editing) return actions.map(([m,label])=>({label,move:m,enabled:A.canPlay&&A.legal.has(m),fn:m!==0?null:()=>A.sheet(`<h2>出した牌を手牌に戻して、${b.poolCount>0?'山から1枚引きますか':'パスしますか'}</h2><div class="btns"><button class="btn" id="rmNo">やめる</button><button class="btn gold" id="rmYes">${draw}</button></div>`,(box)=>{box.querySelector('#rmNo').onclick=()=>A.closeSheet();box.querySelector('#rmYes').onclick=()=>{A.closeSheet();(A.playSoon||A.play)(0);};setTimeout(()=>box.querySelector('#rmNo').focus(),0);})})).concat(rmRest(b,A));
      }
      if(b.selected) actions.push([599,'新しい組']);
      if(A.legal.has(600)) actions.push([600,'手牌に戻す']);
      actions.push([1,'ターン確定']);
      break;
  }
  return actions.map(([m,label])=>({label,move:m,enabled:A.canPlay&&A.legal.has(m)}));
}

function seatDetail(b,i) {
  switch(b.kind){
    case 'war': return '持ち札 '+b.totalCounts[i]+'枚';
    case 'takoyaki': return '表向き '+b.open[i].filter(Boolean).length+' / '+b.targets[i]+(b.wins[i]?'　'+b.wins[i]+'勝':'');
    case 'butanoshippo': return '引き取り '+b.handCounts[i]+'枚';
    case 'oldmaid': return b.outOrder.includes(i)?(b.outOrder.indexOf(i)+1)+'位で上がり':'手札 '+b.handCounts[i]+'枚';
    case 'hearts': return '今回 '+b.roundPts[i]+'点　合計 '+b.totalScores[i]+'点';
    case 'ginrummy': case 'vulture': return b.scores[i]+'点';
    case 'goita': return ['先手組','後手組'][i%2]+' '+b.teamScores[i%2]+'点　手駒 '+b.handCounts[i]+'枚';
    case 'quarto': return i===b.turn?(b.phase==='place'?'駒を置く':'駒を渡す'):(b.phase==='place'?'駒を渡す':'駒を置く');
    case 'geister': return '捕獲　青 '+b.captured[i].blue+'　赤 '+b.captured[i].red;
    case 'rummikub': return '手牌 '+b.rackCounts[i]+'枚';
    case 'pegsolitaire': return '残り '+b.pegsLeft+'本';
  }
}

function status(b) {
  switch (b.kind) {
    case 'takoyaki': return b.phase==='bomb'?'裏に戻す札を選んでください':b.phase==='place'?(typeof view!=='undefined'&&view&&view.legal&&[...view.legal].every((m)=>m===20)?'置ける場所がありません':'札を置く場所を選んでください'):'札を引いてください'; // 置けない時は「置く場所を選んで」と出さない(QA PC-TAKO-01)
    case 'oldmaid': return '相手の裏向きの札を1枚選んでください';
    case 'hearts': return b.phase==='pass'?'渡す札を3枚選んでください':'出す札を選んでください';
    case 'ginrummy': return b.phase==='draw'?'札を引いてください':'捨てる札を選んでください';
    case 'vulture': return '出す札を選んでください';
    case 'goita': return b.phase==='block'?'受ける駒を選ぶか、パスしてください':b.phase==='hide'?'伏せる駒を選んでください':'攻める駒を選んでください';
    case 'quarto': return b.phase==='pick'?'相手に渡す駒を選んでください':'渡された駒を置いてください';
    case 'geister': return b.phase==='setup'?'駒を2つ選んで入れ替えられます':'駒と移動先を選んでください';
    case 'rummikub': return b.selected?'組を選ぶか、新しい組を作ってください':'手牌か場の牌を選んでください';
    case 'pegsolitaire': return 'ペグと飛び越え先の穴を選んでください';
    default: return '';
  }
}

const sceneObserver=new ResizeObserver(entries=>{
  // 倍率が変わったら、覚えておいた札・駒の場所も測り直す(前の倍率の場所から飛んで来ないように)
  for(const {target} of entries) { fitScene(target); if(previous&&target.isConnected&&target.querySelector('[data-piece]')) previous.boxes=readPositions(target); }
});
let observedWrap;
function fitScene(wrap) {
  const scene=wrap.querySelector('.twelve-scene');
  if (!scene) return;
  let ratio=Math.max(.1,Math.min((wrap.clientWidth-22)/900,(wrap.clientHeight-12)/560));
  // ペグ・ソリティアは場面(900×560)の中に丸い盤(498px)だけを描く。スマホでは場面の幅で縮めると盤が小さすぎるので、
  // 盤(影を含めて約 520×530)が横幅いっぱいになるように拡大する(PC の大きさは変えない)
  if (scene.dataset.game==='pegsolitaire' && (wrap.clientWidth<600 || MOBUI.on()))
    ratio=innerHeight>innerWidth?Math.min((wrap.clientWidth-12)/520,(wrap.clientHeight-12)/660):Math.min((wrap.clientWidth-12)/740,(wrap.clientHeight-12)/530);
  // ガイスターも、スマホの新しい形では盤(482px)が欄いっぱいになるようにする
  if (scene.dataset.game==='geister' && MOBUI.on()) ratio=innerHeight>innerWidth?Math.min(wrap.clientWidth/492,wrap.clientHeight/638):Math.min(wrap.clientWidth/876,wrap.clientHeight/492);
  scene.style.setProperty('--scene-scale',ratio);
}

let previous;
function readPositions(wrap) {
  const boxes=new Map(), ctx=DESK.poseCtx(wrap);
  wrap.querySelectorAll('[data-piece]').forEach(node=>{
    const {left,top,width,height,right,bottom}=node.getBoundingClientRect();
    boxes.set(node.dataset.piece,{left,top,width,height,right,bottom,...(node.matches('.pc,.bid,.prize')?{...DESK.pose(node,ctx),el:node}:null)}); // 札は傾きと、傾ける前の幅も覚える(el = 前の盤の札。見た目の写しに使う)
  });
  return boxes;
}
function slideFrom(node,from,A,pre) {
  const to=pre?pre.to:node.getBoundingClientRect(), z=pre?pre.z:(to.width/(node.offsetWidth||to.width)||1), endTf=pre?pre.tf:getComputedStyle(node).transform;
  const dx=(from.left-to.left)/z, dy=(from.top-to.top)/z;
  if (Math.abs(dx)+Math.abs(dy)>3) node.animate([{transform:`translate3d(${dx.toFixed(2)}px,${dy.toFixed(2)}px,0)`},{transform:endTf==='none'?'translate3d(0,0,0)':endTf}],{duration:220*A.speed,easing:'cubic-bezier(.3,.7,.3,1)'});
}
function slideBatch(nodes,boxes,A,pred) {
  const jobs=[];
  for(const el of nodes) {
    const q=boxes.get(el.dataset.piece);
    if(!q||(pred&&!pred(el))) continue;
    const to=el.getBoundingClientRect();
    jobs.push([el,q,{to,z:to.width/(el.offsetWidth||to.width)||1,tf:getComputedStyle(el).transform}]);
  }
  for(const [el,q,pre] of jobs) slideFrom(el,q,A,pre);
}
function animateFrom(node,from,A,flip=false) {
  // 札は、机の上をすべって着く(js/boards/desk.js)。相手の札は、扇から抜けて飛びながら表に返る
  if(node.matches('.pc,.bid')) {
    const snap=DESK.measure(node), to=snap.to, p=from.rot!=null?{...from}:{x:from.left+from.width/2,y:from.top+from.height/2,w:from.width||to.w*.6,h:0,rot:to.rot,z:1};
    if(flip&&node.matches('.pc:not(.back, .slot)')) A.flipCard(node,300,'pc');
    if(DESK.glide(node,p,A,{ms:400,lift:.8,fade:!from.width&&from.rot==null&&flip,snap})) { A.land(190); A.anim(420); }
    return;
  }
  const to=node.getBoundingClientRect();
  const scene=node.closest('.twelve-scene, .mp-scene');
  // 縮めて見せている場面の倍率(スマホの新しい形は縮めないので、文字の拡大の分だけ)
  const scale=scene.getBoundingClientRect().width/(parseFloat(getComputedStyle(scene).width)||900);
  if (!scale || !to.width || !to.height) return;
  const dx=(from.left+from.width/2-to.left-to.width/2)/scale;
  const dy=(from.top+from.height/2-to.top-to.height/2)/scale;
  if (!flip && Math.abs(dx)+Math.abs(dy)<3) return;
  const start = `translate3d(${dx.toFixed(2)}px,${dy.toFixed(2)}px,0)`;
  if (flip && node.matches('.pc:not(.back, .slot)')) A.flipCard(node,360,'pc');
  node.animate([{transform:start},{transform:'translate3d(0,0,0)'}],
    {duration:360*A.speed,easing:'cubic-bezier(.2,.9,.3,1)'});
  A.land(160);
  A.anim(380);
}
// ---- ゲームごとの動き(カード)。札の動かし方の部品は js/boards/fly.js
const motions = {}, interlude = {}; let inter=null; let same={}; // same = 最後に描いた盤 // interlude[id](前の盤, 今の盤, 手) = 次の回へ進む時、その前に見せる盤(最後の 1 手を打った所)。無ければ null
const boxPose=r=>r&&(r.rot!=null?r:{x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height,rot:0,z:1});
const pcPose=(wrap,sel)=>{ const e=wrap.querySelector(sel); return e?DESK.pose(e):null; };
// 場の札を取る: mine の札(取った人が出した札)の上へほかの札を引き寄せ、そろえた束を返しながら、山 D へ置く。l = [{ p, html, mine }]。st = 着くまで隠しておく物
function takeTo(A,l,D,delay,{st=null,done=null,slow=1}={}) {
  const mine=l.filter(q=>q.mine), base=mine[mine.length-1].p, T1=230*slow, T2=330, all=[...mine,...l.filter(q=>!q.mine)];
  all.forEach((q,k)=>{ const dx=base.x-q.p.x+(k-all.length/2)*1.2, dy=base.y-q.p.y, H=q.mine?0:q.p.h*.13; FLY.act(null,q.p,A,{T:T1,delay,plain:true,gone:true,front:q.html,N:10,q:t=>{ const u=FLY.hand(Math.pow(t,.9)); return {x:dx*u,y:dy*u,z:H*Math.sin(Math.PI*Math.min(1,t*1.06)),r:(q.p.rot||0)}; }}); });
  if(st) st.style.visibility='hidden';
  const dx=base.x-D.x, dy=base.y-D.y, sg=dx>0?1:-1, r0=(base.rot||0)-(D.rot||0);
  FLY.act(null,D,A,{T:T2,delay:delay+T1,wait:true,gone:true,thick:Math.max(1.5,D.w*.012*all.length),axis:'y',front:FLY.look('pc'),back:all[all.length-1].html,N:16,done:()=>{ if(st) st.style.visibility=''; done?.(); },
    q:t=>{ const u=FLY.hand(t); return {x:dx*(1-u),y:dy*(1-u),z:D.w*.16*Math.sin(Math.PI*Math.min(1,t*1.03)),r:(D.rot||0)+r0*(1-u),s:base.w/D.w*(1-u)+u,a:()=>sg*(180-180*FLY.hand(Math.max(0,Math.min(1,(t-.06)/.82))))}; }});
  A.sfx('CARD',delay+T1*.8,{volume:.35}); A.sfx('CARD',delay+T1+T2*.9,{volume:.5});
  return delay+T1+T2;
}
function warTake(wrap,A,w,l,delay,first) { const won=wrap.querySelector(`[data-warwon="${w}"]`); return takeTo(A,l,pcPose(won,'.pc'),delay,{st:first&&won.querySelector('.card-stack')}); }
motions.war = ({wrap,b,A,old,boxes}) => {
  const i=old.turn, l=WAR.l, q=l[i][l[i].length-1], cardEl=(s,c)=>wrap.querySelector(`[data-piece="war-c-${s}-${c.n}"]`), el=cardEl(i,q); if(!el) return;
  let t=0, from=boxPose(boxes.get('war-deck-'+i));
  // 前の勝負の札を、勝った人が取る
  if(old.faceUp[0]&&old.faceUp[1]&&old.lastWinner>=0) {
    const w=old.lastWinner, list=[]; WAR.was.forEach((a,s)=>a.forEach(c=>{ const r=boxes.get('war-c-'+s+'-'+c.n); if(r) list.push({p:boxPose(r),html:FLY.look(r.el),mine:s===w}); }));
    if(list.some(c=>c.mine)) { const end=warTake(wrap,A,w,list,0,old.wonCounts[w]-list.length<=0&&b.wonCounts[w]>0); t=w===i&&!old.deckCounts[i]?end-60:250; }
  }
  // 山札が無い: 取った札の束を山札の所へ移し、切ってから出す
  if(b.deckCounts[i]>old.deckCounts[i]) {
    const D=pcPose(wrap,`[data-piece="war-deck-${i}"] .pc`)||pcPose(wrap,`[data-m="0"] .pc`), F=pcPose(wrap,`[data-warwon="${i}"] .pc`), st=wrap.querySelector(`[data-piece="war-deck-${i}"]`), n=b.deckCounts[i]+1, th=Math.max(2,Math.min(11,n*.24)*D.w/116);
    if(st) st.style.visibility='hidden';
    const T=300, S=530, dx=F.x-D.x, dy=F.y-D.y;
    FLY.act(null,D,A,{T,delay:t,gone:true,thick:th,front:FLY.look('pc'),N:14,q:k=>{ const u=FLY.hand(k); return {x:dx*(1-u),y:dy*(1-u)-th/2,z:D.h*.22*Math.sin(Math.PI*Math.min(1,k*1.04))}; },
      done:()=>{ if(st?.isConnected) FLY.shuffle({...D,y:D.y+FLY.thickOf(FLY.paper('war'),n,D.w)*.5},A,{count:n,times:2,sound:(s,v)=>A.sfx(s,0,{volume:v}),done:()=>{ st.style.visibility=''; }}); }});
    t+=T+S-30; A.anim(t+400); from=D;
  }
  // 裏のまま出す。二人の札がそろったら、同時にめくる
  const land=FLY.play(el,from,A,{front:'pc',delay:t,wait:t>0,lift:.26,cut:3}), stop=t+(land-t)/.86, turn=stop+60, ms=420; A.land(land);
  if(!q.up) return;
  const o=cardEl(1-i,l[1-i][l[1-i].length-1]), me=ownSeat(b), dir=s=>s===me?1:-1;
  FLY.flip(o,'pc',A,{delay:turn,ms,dir:dir(1-i),cut:4});
  A.later(stop-8,()=>{ if(el.isConnected) { FLY.take(el); FLY.flip(el,'pc',A,{delay:68,ms,dir:dir(i),cut:4}); } });
  A.sfx('CARD_FLIP',turn+150,{volume:.7}); A.anim(turn+ms+60);
  if(A.view.outcome&&b.lastWinner>=0) A.later(turn+ms+620,()=>{ // 最後の勝負: 見比べてから、勝った人が取って終わる
    if(!el.isConnected) return; const list=[]; l.forEach((a,s)=>a.forEach(c=>{ const e=cardEl(s,c); if(e) { list.push({p:DESK.pose(e),html:FLY.look(e),mine:s===b.lastWinner}); e.parentElement.style.visibility=e.style.visibility='hidden'; } })); WAR.swept=true; warTake(wrap,A,b.lastWinner,list,0,false);
  });
  if(A.view.outcome) A.anim(turn+ms+1260);
};
// 捨て札(や取った札)の束を山札の所へ移し、切って山札に戻す。終わる時刻を返す
function restock(wrap,A,from,stack,n,delay) {
  const top=stack&&(stack.matches('.pc')?stack:stack.querySelector('.pc')); if(!top||!from) return delay;
  const D=DESK.pose(top), P=FLY.paper(A.game), th=Math.max(2,Math.min(11,n*.24)*D.w/90), T=300, S=(P.bend?190:165)*2+150, dx=from.x-D.x, dy=from.y-D.y, face=from.el&&!from.el.matches('.back'), sg=dx>0?1:-1;
  stack.style.visibility='hidden';
  FLY.act(null,D,A,{T,delay,gone:true,thick:th,axis:'y',front:FLY.look('pc'),back:face?FLY.look(from.el):null,N:16,q:k=>{ const u=FLY.hand(k); return {x:dx*(1-u),y:dy*(1-u)-th/2,z:D.h*.2*Math.sin(Math.PI*Math.min(1,k*1.04)),a:face?()=>sg*(180-180*FLY.hand(Math.max(0,Math.min(1,(k-.05)/.82)))):undefined}; },
    done:()=>{ if(stack.isConnected) FLY.shuffle({...D,y:D.y+FLY.thickOf(P,n,D.w)*.5},A,{count:n,times:2,sound:(s,v)=>A.sfx(s,0,{volume:v}),done:()=>{ stack.style.visibility=''; }}); }});
  A.anim(delay+T+S+400); return delay+T+S-30;
}
// ---- たこやき: 引いた札を見て、同じ番号の所へ置く。下にあった札を抜いて返すと、それが次の「引いた札」になる
DESK.HOW.takoyaki={order:({who,field})=>{ const k=e=>{ const q=/tako-(\d+)-(\d+)/.exec(e.dataset.piece||''); return q?+q[2]*10+ +q[1]:999; }; return [...field].sort((a,c)=>k(a)-k(c)).map(e=>({e})); }};
motions.takoyaki = ({wrap,b,A,old,m,actor,boxes}) => {
  const $=k=>wrap.querySelector(`[data-piece="${k}"]`), from=k=>boxPose(boxes.get(k)), held=$('tako-held'), pile=$('tako-discard'); let end=0;
  if(old.phase==='draw') {
    let t=0; const src=m===1?from('tako-discard'):from('tako-stock')||pcPose(wrap,'[data-m="0"] .pc');
    if(m===0&&!old.stockCount&&b.stockCount) t=restock(wrap,A,from('tako-discard'),$('tako-stock'),b.stockCount+1,0);
    const el=held||(b.discardTop?.id!==old.discardTop?.id?pile:null); if(!el) return; // ドボンの札は、そのまま捨て札へ
    end=FLY.play(el,src,A,{back:m===0?'pc':null,delay:t,wait:t>0,lift:.3}); A.land(end);
    if(m===0) A.sfx('CARD_FLIP',t+60,{volume:.35});
  } else if(m>=10&&m<20) {
    const spot='tako-'+actor+'-'+(m-10), el=$(spot), p=from(spot), next=held||(b.discardTop?.id!==old.discardTop?.id?pile:null); if(!el||!from('tako-held')) return;
    // 下の札: 置かれるまで、そこに見えている。置く札の下から抜いて、返しながら引いた札の所へ
    const t=170; if(next) { end=FLY.play(next,p,A,{back:'pc',delay:t,lift:.34,cut:4}); A.sfx('CARD_FLIP',t+90,{volume:.35}); }
    const land=FLY.play(el,from('tako-held'),A,{lift:.24,cut:1}); if(!next) FLY.act(null,p,A,{T:land+40,plain:true,gone:true,under:true,N:1,front:FLY.look('pc'),q:()=>({x:0,y:0})});
    A.land(land); end=Math.max(end,land); if(next) A.sfx('CARD',end,{volume:.35});
    if(takoAll(b,actor)) takoDone(wrap,A,actor,land,from);
  } else if(m===20) { end=FLY.play(pile,from('tako-held'),A,{lift:.22}); A.land(end); }
  else if(m>=30) { const el=$('tako-'+actor+'-'+(m-30)), r=boxes.get('tako-'+actor+'-'+(m-30)); end=FLY.flip(el,r?.el||el,A,{dir:-1}); A.sfx('CARD_FLIP',120,{volume:.7}); }
  DESK.moving(A,end);
};
// 全部表になった: 曲がっていた札を、1 番の側から手で撫でるようにまっすぐ直す
function takoDone(wrap,A,seat,t0,from) {
  const l=[...wrap.querySelectorAll(`[data-piece^="tako-${seat}-"]`)]; let end=t0;
  l.forEach((e,i)=>{ const p=from(e.dataset.piece); if(!p||FLY.flying(e)) return; end=Math.max(end,FLY.slip(e,p,A,{ms:150,delay:t0+110+(i%5)*46+Math.floor(i/5)*150})); });
  [0,5].forEach(k=>{ if(l.length>k) A.sfx('CARD',t0+150+k*30,{volume:.3}); });
  A.anim(end+260); return end+260;
}
// ---- ぶたのしっぽ: 輪から 1 枚つまみ出し、返しながら真ん中へ重ねる。同じマーク・数字なら、少し見せてから、かき集めて自分の前へ
motions.butanoshippo = ({wrap,b,A,m,actor,boxes}) => {
  const $=k=>wrap.querySelector(`[data-piece="${k}"]`), from=k=>boxPose(boxes.get(k)), la=b.lastAction, heap=wrap.querySelector('.pig-heap'); if(!la||!heap) return;
  const esc1=la.type==='escape', src=esc1?from('pig-hand-'+(m-100))||from('pig-won-'+actor):from('ring-'+m), take=la.type==='take'; if(!src) return;
  if(take) { heap.insertAdjacentHTML('beforeend',pigHeap([...PIG.was,la.card],typeof A.mob==='object'&&A.mob?'var(--rw)':62)); DESK.print(heap); }
  const top=$('pig-pile'); if(!top) return;
  const land=FLY.play(top,src,A,esc1?{lift:.24}:{back:'pc',lift:.34}); A.land(land); if(!esc1) A.sfx('CARD_FLIP',90,{volume:.4});
  const mine=b.me===actor&&$('pig-hand-0')||null, hand=[...wrap.querySelectorAll('[data-piece^="pig-hand-"]')]; let end=land;
  if(esc1&&b.me===actor) { const k=m-100; FLY.tidy(hand.map((e,i)=>[e,from('pig-hand-'+(i<k?i:i+1))]),A,{delay:60,gap:src.x}); }
  if(take) {
    const list=[...heap.querySelectorAll('.pc:not(.slot)')], meet=land+430, sl=heap.querySelector('.slot'); if(sl) sl.style.visibility='hidden';
    if(mine&&b.me===actor) { // 手札に入れる: 取った束から、手の中へ順に差していく
      const n0=b.myHand.length-la.took, add=hand.slice(n0), C=boxPose(boxes.get('pig-pile'))||DESK.pose(top), step=Math.min(42,420/Math.max(1,add.length));
      FLY.tidy(hand.slice(0,n0).map((e,i)=>[e,from('pig-hand-'+i)]),A,{delay:meet-120});
      add.forEach((e,i)=>{ end=Math.max(end,FLY.play(e,C,A,{delay:meet+i*step,wait:true,lift:.2,cut:1})); if(i%3===0) A.sfx('CARD',meet+i*step+200,{volume:.4}); });
      A.later(meet+add.length*step*.6,()=>{ list.forEach(e=>{ if(!FLY.flying(e)) e.style.visibility='hidden'; }); if(sl) sl.style.visibility=''; });
    } else {
      const el=$('pig-won-'+actor), old=boxes.get('pig-won-'+actor); if(!el) return;
      const box=el.parentElement, th=box.style.getPropertyValue('--th'), thk=box.classList.contains('thk'), had=b.handCounts[actor]-la.took;
      // 着くまでは、前の山のまま(厚みも)
      if(old?.el) el.insertAdjacentHTML('beforebegin',FLY.look(old.el).replace('class="','class="under ')); el.style.visibility='hidden'; box.classList.toggle('thk',had>1); box.style.setProperty('--th',Math.min(8,had*.24).toFixed(1)+'px');
      const D=DESK.pose(el); A.later(meet-10,()=>{ if(!el.isConnected) return; FLY.collect(list,D,A,{ms:470,lift:.16,spread:.012,done:()=>{ el.style.visibility=''; box.classList.toggle('thk',thk); box.style.setProperty('--th',th); heap.querySelectorAll('.pig-lay').forEach(e=>e.remove()); }}); if(sl) A.later(70,()=>{ sl.style.visibility=''; }); });
      end=meet+470; A.sfx('CARD',meet+40,{volume:.45}); A.sfx('CARD',end-20,{volume:.7}); A.anim(end+60);
    }
  }
  DESK.moving(A,end);
};
// ---- ババ抜き: 相手の手から 1 枚抜き、自分の手へ。そろったら、その札と 2 枚重ねて、伏せて山へ捨てる
DESK.HOW.oldmaid={skip:'.maid-pile .pc'};
DESK.after.oldmaid=(wrap,A,t,{later})=>{ // 配り終わり: みんな、初めからそろっている組を捨てる。その後、引く相手が扇を差し出す
  const l=[...wrap.querySelectorAll('.maid-pile .pc:not(.slot)')], seats=[...wrap.querySelectorAll('[data-fan]')].map(f=>f.querySelector('.pc:nth-child('+Math.ceil(f.childElementCount/2)+')')), own=[...wrap.querySelectorAll('[data-maid-own] .pc')]; if(own.length) seats.unshift(own[own.length>>1]);
  const src=seats.filter(Boolean); if(!src.length) return t; let end=t+60;
  l.forEach((e,i)=>{ const at0=t+60+(i>>1)*110+(i%2)*30; later(at0,()=>{ if(e.isConnected) FLY.play(e,{...DESK.pose(src[(i>>1)%src.length]),rot:0},A,{lift:.2,cut:1,ms:300}); }); end=at0+300; if(i%2) A.sfx('CARD',at0+280,{volume:.4}); });
  A.later(end+30,()=>{ if(!MAID.hold) return; MAID.hold=0; const w=document.querySelector('#boardwrap'), b=previous?.board; if(!w||b?.kind!=='oldmaid'||b.turn!==b.me) return;
    const fan=()=>[...w.querySelectorAll(`[data-piece^="mf-${b.target}-"]`)], was=new Map(fan().map(e=>[e.dataset.piece,DESK.pose(e)])); A.redraw(); maidSwing(fan().map(e=>[e,was.get(e.dataset.piece)]),A); A.sfx('CARD',120,{volume:.35}); });
  return end+340;
};
// 裏は上下が同じなので、向こう側の人の札(180 度)は、回さずにそのまま動かす
const maidTurn=d=>{ const n=((d+540)%360+360)%360-180; return Math.abs(n)>125?n-Math.sign(n)*180:n; };
// 手に持った扇を、そのまま差し出す・引っ込める(札がばらばらに動かない)
function maidSwing(jobs,A,{ms=300,delay=0}={}) { let end=0; jobs.forEach(([e,f])=>{ if(!f) return; const snap=DESK.measure(e); end=Math.max(end,FLY.slip(e,{...f,rot:snap.to.rot+maidTurn((f.rot||0)-snap.to.rot)},A,{ms,delay,snap})); }); return end||delay+ms; }
// 扇を閉じて、混ぜて、また開く(入れた場所は、ほかの人には見えない)。jobs = [札, 前の置かれ方, 途中から現れるか]
function maidMix(jobs,C,A,{delay=0,T=340,times=1}={}) {
  jobs.forEach(([el,f,born],k)=>{
    const sn=DESK.measure(el), put=DESK.placer(sn), to=sn.to, p=f||C, rot=r=>to.rot+maidTurn(r-to.rot), c=(dx,dy=0)=>put(C.x+dx*C.w,C.y+dy*C.w,rot(C.rot),C.w), E='cubic-bezier(.4,0,.3,1)', fr=[{transform:put(p.x,p.y,rot(p.rot||0),p.w),opacity:born?0:1,easing:E,offset:0}];
    if(born) fr.push({transform:fr[0].transform,opacity:1,easing:E,offset:.001});
    const o0=.3/times**.5, o1=1-.34/times**.5; fr.push({transform:c(0),opacity:1,easing:E,offset:times>1?o0:.42});
    if(times>1) for(let q=0;q<times;q++) { const s=(k+q)%2?1:-1, u=o0+(o1-o0)*(q+.5)/times; fr.push({transform:c(s*.42,(k%3-1)*.05),opacity:1,easing:E,offset:u},{transform:c(0),opacity:1,easing:E,offset:o0+(o1-o0)*(q+1)/times}); } else fr.push({transform:c(0),opacity:1,easing:E,offset:.56});
    fr.push({transform:put(to.x,to.y,to.rot,to.w),opacity:1,offset:1}); el.animate(fr,{duration:T*A.speed,delay:delay*A.speed,fill:'backwards'});
  });
  A.anim(delay+T); return delay+T;
}
// 札 1 枚だけを、置かれ方 a から c へ運ぶ(着いた後 keep だけ、そこに見せておく。html = 動く間の見た目)。着く時刻を返す
function carryPc(A,a,c,{keep=0,back=null,html=FLY.look('pc'),under=false,delay=0,wait=false,lift=.28,ms=0}={}) {
  const T=ms||230+Math.sqrt(Math.hypot(a.x-c.x,a.y-c.y)/c.h)*72, all=Math.max(T,T*.9+keep), r1=(a.rot||0)-maidTurn((a.rot||0)-(c.rot||0)), U=k=>FLY.hand(Math.min(1,k*all/T));
  FLY.act(null,{...c,rot:r1},A,{T:all,delay,wait,gone:true,under,front:html,back,axis:'y',cut:1,N:Math.round(14*all/T),q:k=>{ const u=U(k); return {x:(a.x-c.x)*(1-u),y:(a.y-c.y)*(1-u),z:c.h*lift*Math.sin(Math.PI*Math.min(1,u*1.02)),r:r1+((a.rot||0)-r1)*(1-u),s:a.w/c.w+(1-a.w/c.w)*u,a:back?()=>180-180*Math.min(1,u*1.15):undefined}; }});
  return delay+T*.9;
}
motions.oldmaid = ({wrap,b,A,old,m,actor,boxes}) => {
  if(old.me!==b.me) return; // 同じ端末で順に遊ぶ時は、見ている人が替わるので動かさない
  const me=ownSeat(b), $=k=>wrap.querySelector(`[data-piece="${k}"]`), key=(s,i)=>s===me?'maid-own-'+i:`mf-${s}-${i}`, from=k=>boxPose(boxes.get(k)), els=s=>[...wrap.querySelectorAll(`[data-piece^="${s===me?'maid-own-':`mf-${s}-`}"]`)];
  const mid=s=>from(key(s,old.handCounts[s]>>1))||null;
  if(m===100) { const l=els(actor), C=mid(actor); if(!C) return; maidMix(l.map((e,i)=>{ const c=b.me===actor?old.myHand.findIndex(q=>q.id===b.myHand[i].id):i; return [e,from(key(actor,c))]; }),C,A,{T:780,times:3}); [170,330,480].forEach(t=>A.sfx('CARD',t,{volume:.5})); return DESK.moving(A,780); }
  const t=old.target, P0=from(key(t,m)), pic=boxes.get(key(t,m))?.el; if(!P0||!pic) return;
  const offered=old.turn===me&&b.me>=0, pair=!!b.lastDraw?.paired, n=maidOut(b), n0=old.handCounts[actor], faceT=t===me&&b.me>=0?FLY.look(pic):null; let end=0, land=0, gap=-1;
  const carry=(a,c,o)=>carryPc(A,a,c,o);
  const still=(p,T,html,up=0)=>FLY.act(null,{...p},A,{T,gone:true,plain:true,front:html,N:10,q:k=>({x:0,y:-up*p.h*FLY.hand(Math.max(0,Math.min(1,(k-.35)*2.4))),r:p.rot||0})});
  const toss=(p1,p2,delay,html)=>{ const a=$('maid-pile-'+(n-2)), c=$('maid-pile-'+(n-1)); if(!a||!c) return delay; FLY.play(a,p1,A,{delay,wait:true,lift:.24,cut:1}); const e=FLY.play(c,p2,A,{back:html||null,delay,wait:true,lift:.34,cut:html?3:1}); A.sfx('CARD',e,{volume:.6}); return e; };
  A.sfx('CARD',60,{volume:.3});
  if(actor===me&&b.me>=0) {
    const l=els(me);
    if(!pair) {
      const r=b.myHand.findIndex(c=>!old.myHand.some(q=>q.id===c.id)), el=l[r]; if(!el) return; land=FLY.play(el,P0,A,{back:'pc',lift:.34}); A.land(land); end=land;
      FLY.tidy(l.map((e,i)=>[e,from('maid-own-'+(i<r?i:i-1))]).filter((_,i)=>i!==r),A,{delay:50,gap:DESK.pose(el).x});
    } else {
      const k=old.myHand.findIndex(c=>!b.myHand.some(q=>q.id===c.id)), M=from('maid-own-'+k); if(!M) return; const mate=FLY.look(boxes.get('maid-own-'+k).el), M1={...M,x:M.x+M.w*.2,y:M.y-M.h*.24}, M2={...M,y:M.y-M.h*.14};
      still(M,(230+Math.sqrt(Math.hypot(P0.x-M1.x,P0.y-M1.y)/M.h)*72)*.9+112,mate,.14); land=carry(P0,M1,{under:true,keep:112}); A.land(land);
      end=toss(M1,M2,land+110,mate); FLY.tidy(l.map((e,i)=>[e,from('maid-own-'+(i<k?i:i+1))]),A,{delay:land+170,gap:M.x});
    }
  } else {
    const c=n0>>1, F0=from(key(actor,c)), l=els(actor); if(!F0) return; const F={...F0,rot:maidTurn(F0.rot||0)};
    land=carry(P0,F0,{back:faceT,keep:pair?52:0}); A.land(land); end=land;
    if(!pair) { const C={...F0}; end=maidMix(l.map((e,i)=>i===c?[e,F0,true]:[e,from(key(actor,i<c?i:i-1))]),C,A,{delay:land+10,T:b.turn===me&&b.target===actor?460:340}); A.sfx('CARD',land+130,{volume:.3}); gap=actor; }
    else { // 捨てるまでは、相方の札も手の中に見えている
      const fan=wrap.querySelector(`[data-fan="${actor}"]`), mate=boxes.get(key(actor,c)).el; if(fan&&mate) { mate.removeAttribute('data-piece'); fan.insertBefore(mate,fan.children[c]||null); A.later(land+50,()=>mate.remove()); }
      end=toss(F,F,land+50); const jobs=l.map((e,i)=>[e,from(key(actor,i<c?i:i+1))]); if(b.turn===me&&b.me>=0&&b.target===actor) end=maidSwing(jobs,A,{delay:end-40}); else FLY.tidy(jobs,A,{delay:land+110}); gap=actor; }
  }
  // 引かれた人は残りの札を詰める(差し出していた扇は、自分の席へ引く)
  const rest=els(t).map((e,i)=>[e,from(key(t,i<m?i:i+1))]); if(offered) maidSwing(rest,A,{delay:130}); else FLY.tidy(rest,A,{delay:70,gap:P0.x});
  // 次が自分の番なら、引く相手が扇を差し出す
  if(b.target>=0&&b.turn===me&&b.me>=0&&b.target!==gap&&b.target!==t) end=Math.max(end,maidSwing(els(b.target).map((e,i)=>[e,from(key(b.target,i))]),A,{delay:Math.max(0,end-170)}));
  if(b.target<0) { // 残った 1 枚を、真ん中へ出して開く
    const q=$('maid-last-0'), s=b.loser, i=s===me&&b.me>=0?old.myHand.findIndex(c=>c.id===maidLast(b)[0]?.id):s===t&&m===0?1:0, p=from(key(s,i)), rm=$('maid-removed');
    if(q&&p) { const t1=end+260; end=FLY.play(q,p,A,{back:s===me&&b.me>=0?null:'pc',delay:t1,ms:560,lift:.5}); A.sfx('CARD_FLIP',t1+200,{volume:.7}); A.sfx('CARD',end,{volume:.6}); }
    if(rm) { FLY.flip(rm,'pc',A,{delay:end+120}); A.sfx('CARD_FLIP',end+240,{volume:.7}); end+=500; }
    end+=380; A.anim(end);
  }
  DESK.moving(A,end);
};
// ---- ハーツ
// 扇のすき間を、左右のまとまりを回して開け閉めする(札を 1 枚ずつ動かすより軽い)。c = すき間の場所、k = そこにある札の数(まとまりに入れない)、steps = [[時刻, 何枚分あけておくか], …]
function fanGap(fan,c,k,A,steps) {
  if(!fan||A.reduce) return; const l=[...fan.querySelectorAll('.pc')], g=parseFloat(fan.dataset.step)||0, cw=l[0]?.offsetWidth; if(!l.length) return;
  const d=(fan.matches('.t')?180:fan.matches('.l')?90:-90)*Math.PI/180, R=cw*2.3, org=`${(-Math.sin(d)*R).toFixed(1)}px ${(Math.cos(d)*R).toFixed(1)}px`, T=steps[steps.length-1][0];
  [[l.slice(0,c),-1],[l.slice(c+k),1]].forEach(([q,sg])=>{ if(!q.length) return; const e=document.createElement('span'); e.className='fg'; q[0].before(e); e.append(...q); e.style.transformOrigin=org;
    e.animate(steps.map(([t,v])=>({transform:`rotate(${(sg*v*g/2).toFixed(3)}deg)`,offset:T?t/T:0,easing:'cubic-bezier(.35,0,.25,1)'})),{duration:Math.max(1,T)*A.speed,fill:'backwards'}); });
  A.anim(T);
}
const half=p=>p&&({...p,rot:maidTurn(p.rot||0)}); // 裏の札: 向こう側の人の 180 度は 0 度と同じ
motions.hearts = ({wrap,b,A,old,m,actor,boxes}) => {
  if(old.me!==b.me) return;
  const me=b.me, $=k=>wrap.querySelector(`[data-piece="${k}"]`), from=k=>boxPose(boxes.get(k)), fan=s=>wrap.querySelector(`[data-fan="${s}"]`), mine=actor===me;
  const hand=()=>[...wrap.querySelectorAll('[data-piece^="hearts-hand-"]')], tidy=(skip,delay,gap)=>FLY.tidy(hand().filter(e=>!skip.includes(e)).map(e=>[e,from(e.dataset.piece)]),A,{delay,gap});
  const pick=(n,k)=>Math.round((n-k)*(.5+DESK.jit(b.trickNo*5+actor,3)*.38)); // ほかの人が、扇のどこから抜くか
  const pile=s=>{ const q=wrap.querySelector(`[data-hwon="${s}"] .pc`); return q?DESK.pose(q):half(from('hp-'+(s-old.passDir+4)%4+'-1')); }, pack=(D,k)=>({...D,x:D.x+packTurn[k][0]*D.w,y:D.y+packTurn[k][1]*D.h,rot:packTurn[k][2]});
  let end=0;
  if(old.phase==='pass') {
    if(m!==52) { if(!mine) return; const el=$('hearts-hand-'+m), p=from('hearts-hand-'+m); if(!el||!p) return; end=FLY.play(el,p,A,{lift:.24,cut:1}); A.land(end); tidy([el],50,Math.abs(p.y-DESK.pose(el).y)>p.h*.5?p.x:null); return DESK.moving(A,end); }
    const dst=(actor+old.passDir)%4, all=b.phase!=='pass', n0=10, c0=5, give=[0,1,2].map(k=>mine?from('hearts-hand-'+old.myPassPicks[k]):half(from('hf-'+actor+'-'+(c0+k)))), face=k=>mine?FLY.look(boxes.get('hearts-hand-'+old.myPassPicks[k]).el):null; if(give.some(p=>!p)) return;
    // 3 枚を重ねて、渡す相手の前へ伏せて置く
    if(!all) {
      [0,1,2].forEach(k=>{ const el=$('hp-'+actor+'-'+k); if(el) end=Math.max(end,FLY.play(el,give[k],A,{back:face(k),delay:k*38,lift:.26,cut:mine?3:1})); });
      A.land(end); if(!mine) fanGap(fan(actor),c0,0,A,[[0,3],[60,3],[300,0]]); return DESK.moving(A,end);
    }
    // 4 人とも渡し終わった: 最後の人の 3 枚が着いたら、みんな自分の前の 3 枚を取って、手札に入れる
    const D=s=>pile(s), t0=[0,1,2].reduce((a,k)=>Math.max(a,carryPc(A,give[k],pack(D(dst),k),{back:face(k),delay:k*38,keep:230-k*38})),0), t1=t0+230; A.land(t0);
    for(let r=0;r<4;r++) {
      const s=(r-old.passDir+4)%4, P=[0,1,2].map(k=>s===actor?pack(D(r),k):from('hp-'+s+'-'+k)||pack(D(r),k)), late=s===actor;
      if(r===me) {
        const add=b.myHand.filter(c=>!old.myHand.some(q=>q.id===c.id)||old.myPassPicks.includes(c.id)).map(c=>$('hearts-hand-'+c.id)).filter(Boolean);
        add.forEach((el,k)=>{ end=Math.max(end,FLY.play(el,P[k]||P[1],A,{back:'pc',delay:t1+k*85,wait:late,lift:.3,cut:4})); A.sfx('CARD',t1+k*85+300,{volume:.5}); });
        A.sfx('CARD_FLIP',t1+70,{volume:.35}); FLY.tidy(hand().filter(e=>!add.includes(e)).map(e=>[e,from(e.dataset.piece)]),A,{delay:t1-30});
      } else {
        const f=fan(r), open=r===actor?[[0,0],[40,0],[260,-3]]:[[0,-3]]; if(!f) continue;
        const l=[...f.querySelectorAll('.pc')].slice(c0,c0+3); l.forEach((el,k)=>{ end=Math.max(end,FLY.play(el,{...P[k],rot:P[k].rot},A,{delay:t1+60+k*50,wait:late,lift:.2,cut:1})); });
        fanGap(f,c0,3,A,[...open,[t1,-3],[t1+240,0]]);
      }
    }
    A.anim(end); return DESK.moving(A,end);
  }
  // ---- 1 枚出す
  const n0=old.handCounts[actor], c=pick(n0-1,0), src=mine?from('hearts-hand-'+m):half(from('hf-'+actor+'-'+c)), last=old.trick.length===3; if(!src) return;
  let el=$('hearts-trick-'+actor), add=[]; const cards=b.lastTrick?.cards;
  if(last&&cards) { // 4 枚目: 見比べる間だけ、4 枚をそのまま置いておく
    const scene=wrap.querySelector(A.mob?'.mp-hearts':'.twelve-scene'); if(!scene) return;
    for(const {seat,card:q} of cards) { const i=(seat-ownSeat(b)+4)%4; scene.insertAdjacentHTML('beforeend',A.mob?`<div class="mp-tk ${heartsSide[i]}" style="transform:rotate(${heartsTurn[i]}deg)">${card(q,'var(--mw)','','htmp-'+seat)}</div>`:at(...heartsAt[i],`<div style="transform:rotate(${heartsTurn[i]}deg)">${card(q,74,'','htmp-'+seat)}</div>`)); const e=$('htmp-'+seat); add.push({seat,el:e}); }
    DESK.sizes(wrap);
    el=$('htmp-'+actor);
  }
  if(!el) return;
  end=FLY.play(el,src,A,{back:mine?null:'pc',lift:mine?.26:.32,cut:mine?1:4}); A.land(end); if(!mine) A.sfx('CARD_FLIP',90,{volume:.25});
  // 扇のすき間を閉じる。スマホの扇は 1 枚分が 3px ほどなので、動かさず描く量を減らす
  if(mine) tidy([],60,src.x); else if(!A.mob) fanGap(fan(actor),c,0,A,[[0,1],[50,1],[230,0]]);
  if(last&&add.length) {
    const w=b.lastTrick.winner, box=wrap.querySelector(`[data-hwon="${w}"]`), top=box?.querySelector('.pc'); if(!top) return;
    const first=HTS.n[w]===1, th=box.style.getPropertyValue('--th'), hold=end+(b.lastTrick.pts>=13?520:360);
    if(first) top.style.visibility='hidden'; else box.style.setProperty('--th',Math.min(8,(HTS.n[w]-1)*.96).toFixed(1)+'px'); // 着くまでは、前の山の厚み
    const D=DESK.pose(top); A.later(hold,()=>{ if(!box.isConnected) return; const l=add.map(q=>({p:DESK.pose(q.el),html:FLY.look(q.el),mine:q.seat===w})); add.forEach(q=>q.el.parentElement.remove()); takeTo(A,l,D,0,{st:first?top:null,done:()=>box.style.setProperty('--th',th)}); });
    end=hold+560; A.anim(end);
  }
  DESK.moving(A,end);
};
// 13 トリック目: 取った人が集めてから、次の回を配る
interlude.hearts = (o,b,m) => {
  if(b.roundNo===o.roundNo||o.trick.length!==3) return null;
  const suit=c=>Math.floor(c/13), val=c=>c%13||13, all=[...o.trick.map(t=>({seat:t.seat,id:t.card.id})),{seat:o.turn,id:m}], best=all.reduce((a,q)=>suit(q.id)===suit(all[0].id)&&val(q.id)>val(a.id)?q:a,all[0]), c=o.myHand.find(q=>q.id===m);
  const pts=all.reduce((a,q)=>a+(suit(q.id)===1?1:0)+(q.id===11?13:0)-(q.id===36&&typeof pcfg!=='undefined'&&pcfg?.opts?.jd==='minus10'?10:0),0);
  return {...o,mid:true,trick:[],turn:-1,myHand:[],handCounts:[0,0,0,0],roundPts:o.roundPts.map((v,i)=>v+(i===best.seat?pts:0)),totalScores:b.totalScores,lastTrick:{winner:best.seat,pts,cards:[...o.trick,{seat:o.turn,card:c||cardOf(m)}]}};
};
// 組の下の線(と、配っている間のデッドウッド)は、札が着いてから出す
const ginLines=(wrap,A,ms,dw)=>{ const l=[...wrap.querySelectorAll('.meld:not(.loose),.mp-gm.m'),...(dw?[...wrap.querySelectorAll('.on-desk,.mp-side')]:[])]; l.forEach(e=>e.classList.add('wait')); A.later(ms,()=>l.forEach(e=>e.classList.remove('wait'))); };
DESK.after.ginrummy=(wrap,A,t)=>{ ginLines(wrap,A,t+120,true); return t; };
// ---- ジンラミー: 引いた札を組の所へ差し、いらない札を捨てる。ノックは、捨てる札を伏せて置き、手を組ごとに開いて並べる
motions.ginrummy = ({wrap,b,A,old,m,actor,boxes}) => {
  if(old.me!==b.me) return;
  const $=k=>wrap.querySelector(`[data-piece="${k}"]`), from=k=>boxPose(boxes.get(k)), me=ownSeat(b), mine=actor===b.me, fan=wrap.querySelector(`[data-fan="${actor}"]`), open=ginOpen(b);
  const hand=()=>[...wrap.querySelectorAll('[data-piece^="gin-hand-"]')], tidy=(skip,delay,gap)=>FLY.tidy(hand().filter(e=>!skip.includes(e)).map(e=>[e,from(e.dataset.piece)]),A,{delay,gap});
  const spot=n=>Math.round((n-1)*(.5+DESK.jit(A.view.moves,5)*.4)); let end=0;
  if(old.phase==='draw') {
    if(b.mid) return; // 山札が尽きて、引けずに終わった
    const src=m===1?from('gin-discard'):from('gin-stock'); if(!src) return;
    if(mine) {
      const got=b.myHand.find(c=>!old.myHand.some(q=>q.id===c.id)), el=got&&$('gin-hand-'+got.id); if(!el) return;
      end=FLY.play(el,src,A,{back:m===0?'pc':null,lift:.3,cut:m===0?3:1}); if(m===0) A.sfx('CARD_FLIP',110,{volume:.35}); tidy([el],60,DESK.pose(el).x); ginLines(wrap,A,end);
    } else {
      const n=b.oppCount, c=spot(n), el=$('gf-'+actor+'-'+c); if(!el) return;
      end=FLY.play(el,src,A,{back:m===1?FLY.look(boxes.get('gin-discard').el):null,lift:.28,cut:m===1?3:1}); if(!A.mob) fanGap(fan,c,1,A,[[0,-1],[110,-1],[300,0]]);
    }
    A.land(end); return DESK.moving(A,end);
  }
  const id=m-(m>=100?100:10), pile=$('gin-discard'), n0=old.oppCount, c0=spot(n0), src=mine?from('gin-hand-'+id):half(from('gf-'+actor+'-'+c0)), pic=boxes.get('gin-hand-'+id)?.el; if(!pile||!src) return;
  if(!open) {
    end=FLY.play(pile,src,A,{back:mine?null:'pc',lift:mine?.26:.32,cut:mine?1:3}); A.land(end); if(!mine) A.sfx('CARD_FLIP',90,{volume:.25});
    if(mine) { tidy([],60,src.x); ginLines(wrap,A,end); } else if(!A.mob) fanGap(fan,c0,0,A,[[0,1],[50,1],[230,0]]);
    return DESK.moving(A,end);
  }
  // ノック: 伏せて置いたら、ノックした人から順に、組を 1 つずつ前へ開く
  const t0=FLY.play(pile,src,A,{back:mine&&pic?FLY.look(pic):null,lift:.26,cut:mine?3:1}); A.land(t0); A.sfx('CARD',t0+30,{volume:.5});
  [open.knocker,1-open.knocker].forEach((p,turn)=>{
    const h=open.hands[p], G=[...h.melds,h.dead].filter(g=>g.length), own=p===me&&b.me>=0; let k=0, t=t0+90+turn*430;
    const jobs=[]; G.forEach((g,gi)=>{ g.forEach((c,ci)=>{ const q=k++, el=$('gr-'+p+'-'+c.id), f=own?from('gin-hand-'+c.id):half(from('gf-'+p+'-'+(p===actor&&q>=c0?q+1:q))); if(el&&f) jobs.push([el,f,t+ci*24,ci===g.length-1]); }); t+=150; });
    jobs.forEach(([el,f,at0,last])=>{ const e=FLY.play(el,f,A,{back:own?null:'pc',delay:at0,lift:.2,cut:own?1:3}); if(last) A.sfx('CARD',e,{volume:.55}); end=Math.max(end,e); });
  });
  A.anim(end+420); DESK.moving(A,end);
};
// ラウンドが終わった: 二人の手を開いて見せ、結果の窓を閉じてから次を配る。山札が尽きた時は、そのまま集めて配り直す
interlude.ginrummy = (o,b,m) => {
  if(b.roundNo===o.roundNo) return null;
  const lr=b.lastRoundResult, id=m>=100?m-100:m-10, mine=o.turn===o.me, top=m>=10?{discardTop:o.myHand.find(c=>c.id===id)||cardOf(id),discardCount:o.discardCount+1}:{};
  const base={...o,...top,mid:true,turn:-1,scores:b.scores,oppCount:o.oppCount-(m>=10&&!mine?1:0)};
  if(lr&&lr.roundNo===o.roundNo) return {...base,open:lr,lastRoundResult:lr,sheet:true};
  const less=l=>m>=10&&mine?l.filter(c=>c.id!==id):l;
  return {...base,myHand:less(o.myHand),myMelds:o.myMelds.map(less).filter(g=>g.length),cut:{text:'流局',sub:'山札が残り2枚',tone:'dark',ms:1400}};
};
// 捨てる札を選んだ・選び直した: その札だけを、手から少し引き上げる・戻す
const regrip = { ginrummy({wrap,A,boxes,was}) { [...new Set([was,A.selected])].forEach(id=>{ const e=id!=null&&wrap.querySelector(`[data-piece="gin-hand-${id}"]`), f=e&&boxPose(boxes.get('gin-hand-'+id)); if(e&&f&&!FLY.flying(e)) FLY.slip(e,f,A,{ms:120}); }); } };
// ---- ハゲタカのえじき: 伏せて出し、全員がそろったら一斉に開く。見比べてから、取った人が得点札を引き取り、次の得点札をめくる
motions.vulture = ({wrap,b,A,old,m,actor,boxes}) => {
  const $=k=>wrap.querySelector(`[data-piece="${k}"]`), from=k=>boxPose(boxes.get(k)), el=$('bid-'+actor), pic=boxes.get('vh-'+m)?.el, mine=!!pic&&old.me===actor, src=mine?from('vh-'+m):from('vp-'+actor); if(!el||!src) return;
  const face=mine?FLY.look(pic):null, back=FLY.look(bidBack()); A.sfx('CARD',30,{volume:.25});
  if(mine&&b.me===old.me) FLY.tidy([...wrap.querySelectorAll('[data-piece^="vh-"]')].map(e=>[e,from(e.dataset.piece)]),A,{delay:50,gap:src.x});
  if(!b.show) { const t=FLY.play(el,src,A,{back:face,lift:mine?.26:.2,cut:mine?3:1}); A.land(t); return DESK.moving(A,t); }
  // 最後の人が伏せて置いたら、ひと呼吸おいて、全員が同時に開く
  const ctx=DESK.poseCtx(wrap), to=DESK.pose(el,ctx), all=b.show.picks.map((_,i)=>$('bid-'+i)), poses=all.map(e=>e&&DESK.pose(e,ctx)), tilt=i=>vuTilt(b.show,i), rot=i=>`rotate(${(DESK.jit(i*16+b.show.roundNo,7)*2.4).toFixed(1)}deg)`;
  const t0=carryPc(A,src,{...to,rot:DESK.jit(actor*16+b.show.roundNo,7)*2.4},{html:back,back:face,lift:mine?.26:.2,keep:170}), tF=t0+150; let end=tF; A.land(t0);
  b.show.picks.forEach((n,i)=>{
    const e=all[i]; if(!e) return; const d=tF+(DESK.jit(i+b.show.roundNo,2)+1)*16, dup=b.show.picks.filter(x=>x===n).length>1;
    // かぶった札は、開いた後に斜めへずらす
    if(dup) { e.animate([{transform:rot(i),easing:'cubic-bezier(.3,0,.2,1)'},{transform:`rotate(${tilt(i).toFixed(1)}deg)`}],{duration:190*A.speed,delay:(tF+560)*A.speed,fill:'backwards'}); end=Math.max(end,tF+750); }
    end=Math.max(end,FLY.flip(e,back,A,{to:poses[i],delay:d,wait:i===actor,ms:340,dir:i%2?-1:1}));
  });
  A.sfx('CARD_FLIP',tF+120,{volume:.6}); A.sfx('CARD',tF+290,{volume:.5}); if(end>tF+700) A.sfx('CARD',tF+600,{volume:.35});
  A.anim(end); DESK.moving(A,end);
};
interlude.vulture = (o,b,m) => {
  const r=b.lastRound; if(!r||r.roundNo===(o.lastRound?.roundNo||0)) return null;
  return {...o,mid:true,turn:-1,show:r,scores:b.scores,pickedFlags:o.pickedFlags.map(()=>true),myHand:o.turn===o.me?o.myHand.filter(x=>x!==m):o.myHand,hold:430,info:430+390};
};
// 開いた後: 取った人が得点札を引き取る。だれも取れなければ、裏返して脇へ。その後、山の上の 1 枚をめくる
const onward = { vulture({wrap,b,A,boxes}) {
  const r=b.lastRound, $=k=>wrap.querySelector(`[data-piece="${k}"]`), was=k=>boxes.get(k), from=k=>boxPose(was(k)), top=r.winner>=0?$('vw-'+r.winner):b.carryPot.length?null:$('vt-gone'); let end=0, go=40;
  if(top) {
    const D=DESK.pose(top), under=top.parentElement.querySelector('.under'), pots=r.pot.filter(x=>from('vt-prize-'+x)), out=r.winner<0;
    pots.forEach((x,i)=>{ const last=i===pots.length-1, p=from('vt-prize-'+x), pic=FLY.look(was('vt-prize-'+x).el), d=i*70;
      if(last) end=FLY.play(top,p,A,{delay:d,lift:.3,cut:out?3:1,back:out?pic:null,ms:330+Math.sqrt(Math.hypot(p.x-D.x,p.y-D.y)/D.h)*60}); else carryPc(A,p,{...D,rot:D.rot+DESK.jit(x+9,3)*5},{html:out?FLY.look(prize(null)):pic,back:out?pic:null,delay:d,keep:160}); });
    // 何枚かまとめて取る時は、着くまで、下の札を前の山の上の札にしておく
    if(pots.length>1&&under) { const o=!out&&was('vw-'+r.winner); const box=top.parentElement; under.style.visibility='hidden'; box.classList.remove('thk'); A.later(end,()=>{ under.style.visibility=''; box.classList.add('thk'); }); if(o&&!o.el.matches('.none')) FLY.act(null,{...from('vw-'+r.winner)},A,{T:end,gone:true,plain:true,under:true,front:FLY.look(o.el),N:2,q:()=>({x:0,y:0,r:from('vw-'+r.winner).rot})}); }
    A.land(end); go=170;
  }
  b.carryPot.forEach(x=>{ const e=$('vt-prize-'+x), f=from('vt-prize-'+x); if(e&&f) FLY.slip(e,f,A,{ms:180}); });
  const next=!vuOver(b)&&$('vt-prize-'+b.currentTarget), st=from('vt-stock');
  if(next&&st) { const last=!$('vt-stock'), e=FLY.play(next,st,A,{back:FLY.look(prize(null)),delay:go,wait:!last,lift:.34,axis:'y',ms:380}); A.sfx('CARD_FLIP',go+120,{volume:.45}); A.sfx('CARD',e,{volume:.6}); end=Math.max(end,e); }
  DESK.moving(A,end);
} };
// 始まり: 得点札を切って山に置き、1 枚目をめくる。自分の手札は、束を手に取って開く
DESK.open.vulture = (wrap,A) => {
  const $=k=>wrap.querySelector(`[data-piece="${k}"]`), stock=$('vt-stock'), first=wrap.querySelector('[data-piece^="vt-prize-"]'), hand=[...wrap.querySelectorAll('[data-piece^="vh-"]')]; if(!stock||!first) return;
  const back=FLY.look(prize(null)), S=DESK.pose(stock), F=DESK.pose(first), own=A.mob?DESK.pose(wrap.querySelector('.vs.own .vb .bid')):null, c={...S,x:(S.x+F.x)/2,y:own?own.y:S.y+S.h*1.3}, pile=stock.parentElement, thick=FLY.thickOf(FLY.paper('vulture'),15,S.w);
  pile.style.visibility='hidden';
  const t=FLY.shuffle(c,A,{back,count:15,delay:120,times:3,paper:'vulture',sound:(n,v)=>A.sfx(n,0,{volume:v})}), T=300;
  FLY.act(null,S,A,{T,delay:t-10,wait:true,gone:true,thick,front:back,N:12,q:k=>{ const u=FLY.hand(k); return {x:(c.x-S.x)*(1-u),y:(c.y-S.y)*(1-u),z:S.h*.16*Math.sin(Math.PI*Math.min(1,u))}; },done:()=>{ pile.style.visibility=''; }}); A.sfx('CARD',t+T*.9,{volume:.5});
  const e=FLY.play(first,S,A,{back,delay:t+T+60,wait:true,lift:.34,axis:'y',ms:400}); A.sfx('CARD_FLIP',t+T+190,{volume:.45}); A.sfx('CARD',e,{volume:.6});
  if(hand.length>1) {
    const P=hand.map(x=>DESK.pose(x)), m=P[0], p={...m,x:P.reduce((a,q)=>a+q.x,0)/P.length,y:P.reduce((a,q)=>a+q.y,0)/P.length,rot:0}, t1=Math.max(0,t-260), T1=t1+290, open=()=>{ hand.forEach(x=>{ x.style.visibility=''; FLY.slip(x,p,A,{ms:280}); }); A.sfx('CARD',0,{volume:.4}); };
    hand.forEach(x=>{ x.style.visibility='hidden'; });
    FLY.act(null,p,A,{T:T1,gone:true,thick:FLY.thickOf(FLY.paper('vulture'),15,m.w),front:FLY.look(hand[hand.length-1]),back:FLY.look(bidBack()),axis:'x',N:24,done:open,q:k=>{ const u=Math.max(0,(k*T1-t1)/290); return {x:0,y:0,z:p.h*.2*Math.sin(Math.PI*u),a:()=>-180+180*FLY.hand(u)}; }});
    A.anim(T1+300);
  }
  DESK.moving(A,e);
};
// 3 勝先取: 上がった札を置いて確かめてから、次の回を配る
interlude.takoyaki = (o,b,m) => b.roundNo!==o.roundNo&&m>=10&&m<20 ? {...o,held:null,turn:-1,phase:'draw',wins:b.wins,boards:o.boards.map((l,p)=>p===o.turn?l.map((c,i)=>i===m-10?o.held:c):l),open:o.open.map((l,p)=>p===o.turn?l.map((c,i)=>i===m-10||c):l)} : null;
function animateMove(wrap,b,A,last) {
  if (!last || last.handle!==A.handle || last.moves+1!==A.view.moves) return;
  if (A.reduce) return; // ハゲタカの全員の出した札は、次に出すまで前に置いたままなので、動きを減らしても見える(QA PC-VULT-02)
  const old=last.board, m=A.lastMove, actor=old.turn;
  const boardBox=wrap.getBoundingClientRect();
  const point=(x,y)=>({left:boardBox.left+boardBox.width*x,top:boardBox.top+boardBox.height*y,width:0,height:0});
  const place=(key,from,flip=false,delay=0)=>{
    const el=wrap.querySelector(`[data-piece="${key}"]`);
    if(!el || !from) return;
    if(!delay) return animateFrom(el,from,A,flip);
    el.style.visibility='hidden'; A.anim(delay+400);
    setTimeout(()=>{ el.style.visibility=''; if(el.isConnected) animateFrom(el,from,A,flip); },delay*A.speed);
  };
  const boxes=last.boxes;
  if(motions[b.kind]) return motions[b.kind]({wrap,b,A,old,m,actor,boxes});
  const pile=(side)=>point(side,.37);
  // スマホの新しい形: 動かした人の札(名前の所)
  const seatBox=A.mob?wrap.querySelector(`[data-mpseat="${actor}"]`)?.getBoundingClientRect():actor!==b.me?DESK.seatPose(wrap,actor):null;
  // 残った手札・相手の扇は、詰まった所へすべらせる
  DESK.settle(wrap,A);
  if(!A.mob&&b.kind!=='butanoshippo') slideBatch(wrap.querySelectorAll('.piece-row .pc[data-piece]'),boxes,A,el=>/hand/.test(el.dataset.piece));
  switch(b.kind) {
    case 'goita':
      if(b.played[actor]?.length>old.played[actor]?.length) place('goita-'+actor+'-'+(b.played[actor].length-1),A.mob&&actor!==b.me&&seatBox||point(.5,actor===b.me?.85:.30));
      break;
    case 'quarto':
      if(old.phase==='place' && b.lastCell>=0) {
        place('quarto-'+old.chosenPiece,boxes.get('quarto-'+old.chosenPiece));
      }
      break;
    case 'geister':
      if (b.lastTo>=0 && b.lastFrom>=0) {
        const ghost=wrap.querySelector(`[data-piece="ghost-${b.lastTo}"] svg`);
        const spot=el=>{ const r=el.getBoundingClientRect(), g=ghost.getBoundingClientRect(); return {left:r.left+(r.width-g.width)/2,top:r.top+(r.height-g.height)/2,width:g.width,height:g.height}; };
        const cell=i=>wrap.querySelector(`[data-piece="ghost-${i}"]`);
        if(ghost&&old.board[b.lastFrom]) {
          const land=FLY.arc(ghost,spot(cell(b.lastFrom)),A,{ms:360,h:20,grow:.08,bounce:.05,size:false}); A.land(land);
          // 取られたオバケは、ふわっと浮いて置き場へ
          const out=old.board[b.lastTo]&&wrap.querySelector(`[data-ghosttray="${actor}"] [data-gout] svg`);
          if(out) { A.sfx('TAKE',land-60,{volume:.7}); FLY.arc(out,spot(cell(b.lastTo)),A,{ms:760,delay:land-80,h:84,grow:.18,spin:-14,bounce:.05}); }
        }
      }
      break;
    case 'rummikub':
      for(const target of wrap.querySelectorAll('[data-piece]')) {
        const oldBox=boxes.get(target.dataset.piece);
        if(oldBox) animateFrom(target,oldBox,A);
      }
      break;
    case 'pegsolitaire': {
      // 跳び越えて降り、跳び越された 1 本が抜けて皿へ飛ぶ
      const peg=wrap.querySelector(`[data-piece="peg-${b.lastTo}"] .wood-peg`), f=b.holes[b.lastFrom], t=b.holes[b.lastTo];
      if(!peg||!f||!t||!old.cells[b.lastFrom]) break;
      const size=el=>{ const r=el.getBoundingClientRect(), w=peg.getBoundingClientRect(); return {left:r.left+r.width/2-w.width/2,top:r.top+r.height/2-w.height/2,width:w.width,height:w.height}; };
      const land=FLY.arc(peg,size(wrap.querySelector(`[data-piece="peg-${b.lastFrom}"]`)),A,{ms:460,h:46,grow:.2,bounce:.06,size:false}); A.land(land-10);
      const mid=b.holes.findIndex(([r,c])=>r*2===f[0]+t[0]&&c*2===f[1]+t[1]), hole=wrap.querySelector(`[data-piece="peg-${mid}"]`), out=wrap.querySelector('[data-pegout] .wood-peg');
      if(hole&&out&&!b.cells[mid]) { peg.closest('.peg-inner').parentElement.style.zIndex=''; const at0=land*.62; A.sfx('WOOD',FLY.arc(out,size(hole),A,{ms:560,delay:at0,h:90,spin:-200,bounce:.12}),{volume:.5,rate:1.25}); }
      break;
    }
  }
}
// 札・駒の動きが終わるまで、盤の中の字(獲得の枚数・第n戦・引き取りの知らせなど)と勝った札の枠を、動く前のままにする
// (前は、札がめくれる前に「獲得 2枚」や「引き取り」と出て、結果が先に分かった 2026-12-22)
const labelKey=(el,root)=>{ const p=[]; for(let e=el;e&&e!==root;e=e.parentElement) p.push(e.style.left?e.style.left+','+e.style.top:e.classList[0]+':'+[...e.parentElement.children].filter(x=>x.classList[0]===e.classList[0]).indexOf(e)); return p.join('/'); };
const labelsOf=(wrap)=>[...wrap.querySelectorAll('.board-label, .board-note')];
const readLabels=(wrap)=>new Map(labelsOf(wrap).map(e=>[labelKey(e,wrap),e.innerHTML]));
function holdLabels(wrap,A,old,b) {
  const wait=(animUntil-performance.now())/(A.speed||1);
  if(A.reduce||!old||wait<120) return;
  const back=[];
  for(const e of labelsOf(wrap)) {
    const was=old.get(labelKey(e,wrap)), now=e.innerHTML;
    if(was===now) continue;
    if(was!=null) { e.innerHTML=was; back.push(()=>{ e.innerHTML=now; }); }
    else { e.style.visibility='hidden'; back.push(()=>{ e.style.visibility=''; }); }
  }
  if(b.kind==='war') wrap.querySelectorAll('.pc.hi').forEach(e=>{ e.classList.remove('hi'); back.push(()=>e.classList.add('hi')); });
  if(back.length) A.later(wait-20,()=>back.forEach(f=>f()));
}
function removeAfter(el,A,wait) {
  el.animate([{opacity:1},{opacity:0}],{duration:160*A.speed,delay:wait*A.speed,fill:'forwards'}).finished.then(()=>el.parentElement.remove(),()=>{});
  A.anim(wait+160);
}

// 手番・選べる手・名札(立体の盤 js/boards/t3-quarto.mjs も同じ物を使う)
function prep(b,A) {
  A.canPlay=A.view.human&&!A.view.outcome&&!busy&&!isMySeatAutoCpu();
  A.legal=new Set(A.canPlay?A.view.legal:[]);
  A.selected=localSelectionGames.has(b.kind)&&A.sel?.kind===b.kind&&A.sel.moves===A.view.moves&&A.sel.seat===b.me?A.sel.index:null;
  A.strip(A.view.seats.map((s,i)=>{
    const avatar=b.me===i&&mode!=='pass'?A.face():`<span class="dot face">${esc(A.name(i)[0])}</span>`;
    return `<div class="pl${A.view.toMove===i?' turn':''}">${avatar}<span class="who"><span class="nm">${esc(A.name(i))}</span><span class="nt">${esc(seatDetail(b,i))}</span></span></div>`;
  }).join(''));
}
window.TWELVE={prep,qName,acts:(b,A)=>A.acts(actionList(b,A)),select,seqOf,pegFinish,pegHoleKind};
function renderTwelve(b0,base) {
  const A=base, now0=A.view.moves;
  // 見せている間の描き直し(大きさの変更など)では、同じ盤を描く。次の手が来たら、見せるのをやめる
  const hold=inter?.wait&&inter.h===A.handle&&inter.n===now0&&!inter.out&&!A.reduce&&inter.mid.me===b0.me?inter.mid:null;
  if(inter?.wait&&(inter.h!==A.handle||inter.n!==now0)) { inter.wait=false; if(previous?.board.mid) previous=null; }
  const mid=!A.reduce&&interlude[b0.kind]&&previous&&previous.handle===A.handle&&previous.moves+1===now0&&inter?.n!==now0?interlude[b0.kind](previous.board,b0,A.lastMove):null, b=hold||mid||b0;
  prep(b,A); if(b.mid) { A.canPlay=false; A.legal=new Set(); }
  const wrap=document.getElementById('boardwrap');
  const scrollPositions=b.kind==='rummikub'
    ? ['.tile-melds','.tile-rack'].map(selector=>[selector,wrap.querySelector(selector)?.scrollTop||0])
    : [];
  const html=A.mob&&mobBoards[b.kind]?mobBoards[b.kind](b,A):`<div class="twelve-scene" data-game="${b.kind}" data-ready="${A.canPlay}">${boards[b.kind](b,A)}</div>`;
  // ハーツの交換で、ほかの人が札を選んでいる間は、盤の見た目が変わらない。同じ盤を描き直さない
  if(b.kind==='hearts'&&b.phase==='pass'&&!A.canPlay&&same.wrap===wrap&&same.h===A.handle&&same.html===html&&wrap.firstElementChild===same.el) ; else A.board(html,d=>{
    if(!A.canPlay) return;
    if(d.src!=null) return select(b,A,Number(d.src));
    if(d.m!=null&&A.legal.has(Number(d.m))) A.play(Number(d.m));
  });
  same={wrap,h:A.handle,html,el:wrap.firstElementChild};
  for(const [selector,top] of scrollPositions) {
    const area=wrap.querySelector(selector);
    if (area) area.scrollTop=top;
  }
  A.acts(actionList(b,A));
  if (observedWrap!==wrap) {
    if (observedWrap) sceneObserver.unobserve(observedWrap);
    sceneObserver.observe(wrap);
    observedWrap=wrap;
  }
  fitScene(wrap);
  if (!previous||previous.handle!==A.handle||previous.moves!==A.view.moves) {
    const boxes=readPositions(wrap);
    const labels=readLabels(wrap);
    animateMove(wrap,b,A,previous);
    if(previous&&previous.handle===A.handle&&previous.moves+1===A.view.moves&&previous.board.me===b.me) holdLabels(wrap,A,previous.labels,b);
    previous={handle:A.handle,moves:A.view.moves,board:b,boxes,labels,sel:A.selected};
    if(mid) { // 最後の 1 手を見せてから、次の回の盤を描いて配る
      A.info(Math.max(0,animUntil-performance.now())/(A.speed||1)+(mid.info||0)); // 点は、札を取り終わった時に出す(次の回を配り終わるまで待たせない)
      const me=inter={h:A.handle,n:now0,wait:true,mid}, ms=Math.max(0,(animUntil-performance.now())/(A.speed||1))+(mid.hold||350), c=mid.cut&&S.set.cutin?mid.cut:null, on=()=>inter===me&&me.wait&&!me.out;
      me.go=()=>{ if(on()) { me.out=true; me.sweep=DESK.gather(document.getElementById('boardwrap')); A.redraw(); } };
      if(mid.sheet) { // 結果の窓を閉じるまで待つ
        let seen=false, n=0; const look=()=>{ if(!on()) return; if(A.sheetOpen()) seen=true; else if(seen||++n>80) return me.go(); A.later(150,look); }; A.later(ms,look);
      } else { A.anim(ms+120+(c?c.ms+500:0)); A.later(ms,c?()=>{ if(on()) A.cut({...c,onEnd:me.go}); }:me.go); }
    }
  } else if(motions[b.kind]) {
    if(regrip[b.kind]&&!A.reduce&&previous.sel!==A.selected) regrip[b.kind]({wrap,A,boxes:previous.boxes,was:previous.sel});
    const {boxes,labels:said}=previous; previous={...previous,sel:A.selected,board:b,boxes:readPositions(wrap),labels:readLabels(wrap)};
    if(inter?.wait&&inter.h===A.handle&&inter.n===now0&&!hold) { inter.wait=false; if(A.reduce) ; else if(onward[b.kind]) { onward[b.kind]({wrap,b,A,boxes}); holdLabels(wrap,A,said,b); } else DESK.deal(wrap,A,b.kind,undefined,inter.sweep||true); }
  }
}

for (const id of Object.keys(boards)) window.RENDER[id]=renderTwelve;
window.TWELVE_HAS = id => Object.hasOwn(boards,id) || !!(window.NINE_HAS && window.NINE_HAS(id));
window.TWELVE_STATUS=b => status(b) || (window.NINE_STATUS ? window.NINE_STATUS(b) : '');
window.TWELVE_AIM = (b,mv,seat,q,button) => {
  const move = n => q(`[data-m="${n}"]`);
  // 手札や非公開の配置を狙うと答えが見えるため、その場合は公開されている場所だけを示す。
  switch (b.kind) {
    case 'war': return [move(0)];
    case 'takoyaki':
      if (b.phase==='draw') return [move(mv)];
      if (mv===20) return [move(1)];
      return [q(`[data-piece="tako-${seat}-${mv % 10}"]`)];
    case 'butanoshippo': return [mv<100 ? move(mv) : q('[data-piece="pig-pile"]')];
    case 'oldmaid': return mv===100 ? [] : [q(`[data-maid-index="${mv}"]`)||q(`[data-maid-own="${mv}"]`)];
    case 'hearts': case 'vulture': return [q(`[data-public-seat="${seat}"]`)];
    case 'ginrummy': return [move(b.phase==='draw'?mv:1)];
    case 'goita': return [mv===99 ? button(/^パス$/) : q(`[data-public-seat="${seat}"]`)];
    case 'quarto':
      return b.phase==='pick' ? [q(`[data-quarto-rack="${mv}"]`) || move(mv)]
        : [q('[data-quarto-chosen]') || q('.qtray .chosen'), q(`[data-quarto-cell="${mv}"]`)];
    case 'geister': {
      if (b.phase==='setup') return mv===99 ? [button(/配置決定/)] : [];
      const cell = i => q(`.ghost-cell[data-src="${i}"]`);
      return mv>=2000 ? [cell(mv-2000)] : [cell(Math.floor(mv/36)),cell(mv%36)];
    }
    case 'rummikub':
      if (mv>=2000) return [move(mv)];
      if (mv>=500 && mv<599) return [q(`[data-rummi-set="${mv-500}"]`)];
      return mv===0 || mv===1 ? [button(mv===0?/山から引く|パス/:/ターン確定/)] : [];
    default: return window.NINE_AIM ? window.NINE_AIM(b,mv,seat,q,button) : [];
  }
};
})();
