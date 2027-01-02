// 手描きの絵を描き出す: 読み込み画面の箱(assets/loading/box.webp)、ぶにょぶにょ・パクリスのアイコン(ゲーム中と同じ駒)。
// 使い方: python3 -m http.server -d web 8400 & → PW=(playwright-core の場所) CHROME=(Chromium) PORT=8400 node build.cjs (出る所) → PNG を cwebp か Pillow で WebP にする
const{A,DEFS,Art}=require('./draw.js');const{chromium}=require(process.env.PW||'playwright-core');const OUT=process.argv[2]||'.';const INK='#4b342b';
const obj=(fn,x,y,s=1,r=0,sd=5,ink)=>{const a=new Art('none',ink,sd);fn(a);a.flush();return`<g transform="translate(${x},${y}) rotate(${r}) scale(${s})">${a.o}</g>`};
const chr=(n,x,y,s,r=0)=>{const a=A[n]();a.flush();return`<g transform="translate(${x},${y}) rotate(${r}) scale(${s})">${a.o}</g>`};
const O={koma(a){a.shape([[-38,40,1],[38,40,1],[39,48,1],[-39,48,1]],'#cf9c52',{shade:false,j:.5}).shape([[0,-46,1],[26,-33],[30,-27,1],[39,41,1],[-39,41,1],[-30,-27,1],[-26,-33]],'#f6d898',{j:.5});a.line([[-13,-18],[13,-19]],5,undefined,.8,.6).line([[-10,-3],[10,-4]],4.6,undefined,.8,.6).line([[-17,14],[17,13]],5.4,undefined,.8,.6).line([[0,-18],[0,13]],4.8,undefined,.8,.8)},
die(a){a.shape([[-34,-22],[2,-38],[36,-22],[36,18],[2,38],[-34,20]].map(p=>[...p,1]),'#fffaf0',{j:.5,shade:false}).line([[-34,-22],[2,-5],[36,-22]],3.6,undefined,1,1).line([[2,-5],[2,38]],3.6,undefined,1,1).dot(1,-22,8,4.6,'#d8503f').dot(-24,-3,3.6,5,INK).dot(-9,18,3.6,5,INK).dot(13,10,3.4,5,INK).dot(26,4,3.4,5,INK).dot(13,24,3.4,5,INK).dot(26,18,3.4,5,INK)},
black(a){a.shape(Array.from({length:12},(_,i)=>[Math.cos(i/12*6.283)*30,Math.sin(i/12*6.283)*25]),'#4a4152',{j:.6}).line([[-15,-10],[-6,-15],[4,-16]],4,'#8d8296',.5,.5)},
white(a){a.shape(Array.from({length:12},(_,i)=>[Math.cos(i/12*6.283)*30,Math.sin(i/12*6.283)*25]),'#fffaf0',{j:.6})},
card(a){a.shape([[-30,-42],[30,-42],[30,42],[-30,42]].flatMap(([x,y])=>[[x-Math.sign(x)*7,y],[x,y-Math.sign(y)*7]]).sort((p,q)=>Math.atan2(p[1],p[0])-Math.atan2(q[1],q[0])),'#fffaf0',{j:.4,shade:false});a.raw('<path d="M0 22C-26 2 -20 -20 0 -8C20 -20 26 2 0 22Z" fill="#d8503f"/>').dot(-20,-31,3.4,4,'#d8503f').dot(20,31,3.4,4,'#d8503f')},
pawn(a){a.shape([[-24,40],[24,40],[22,28],[12,20],[8,-4],[-8,-4],[-12,20],[-22,28]],'#5f9fcb',{j:.6}).shape(Array.from({length:10},(_,i)=>[Math.cos(i/10*6.283)*17,-18+Math.sin(i/10*6.283)*17]),'#5f9fcb',{j:.6})},
tile(a){a.shape([[-26,-36],[26,-36],[28,38],[-28,38]].map(p=>[...p,1]),'#7fb56a',{shade:false,j:.5}).shape([[-27,-40],[27,-40],[28,30],[-28,30]].map(p=>[...p,1]),'#fffaf0',{shade:false,j:.5});a.raw('<path d="M-16 -16H16V6H-16ZM0 -30V22" fill="none" stroke="#d8503f" stroke-width="6.5" stroke-linejoin="round" stroke-linecap="round"/>')},
star(a){a.shape(Array.from({length:10},(_,i)=>{const t=i/10*6.283-1.57,r=i%2?8:18;return[Math.cos(t)*r,Math.sin(t)*r]}),'#fff3c4',{shade:false,lw:3.4,j:.4})}};
// 箱から顔を出す絵(中心 0,0 幅 360)
const boxArt=()=>{let o='';
 o+=obj(a=>a.shape([[-150,-20,1],[150,-20,1],[166,30,1],[-166,30,1]],'#8f3a30',{shade:false}),0,10);// 箱の奥
 o+=obj(O.card,-118,-92,.95,-18)+obj(O.tile,122,-96,.85,15,8)+obj(O.koma,14,-164,.8,8,9);
 o+=chr('ペンギン',-96,-20,.66,-8)+chr('うさぎ',98,-24,.66,7)+chr('ねこ',-34,-44,.86,-3)+chr('くま',0,0,.01)+chr('しばいぬ',42,-10,.74,6);
 o+=obj(a=>{a.shape([[-172,26,1],[172,26,1],[162,150,1],[-162,150,1]],'#d8503f',{j:.8,inside:`<path d="M-180 62H180" stroke="#f3c044" stroke-width="9"/><path d="M-180 128H180" stroke="#f3c044" stroke-width="9"/>`});a.shape([[-182,10,1],[182,10,1],[180,40,1],[-180,40,1]],'#e8705a',{j:.8,shade:false})},0,0,1,0,21);
 o+=obj(O.die,-104,104,.0001)+`<g>${obj(a=>a.shape([[-58,-28],[58,-28],[58,28],[-58,28]].map(p=>[...p,1]),'#fff3d6',{shade:false,j:.8}),0,96)}${obj(O.black,-30,96,.62)}${obj(O.white,0,96,.62)}${obj(O.black,30,96,.62)}</g>`;
 o+=obj(O.die,-178,138,.72,-8)+obj(O.pawn,180,128,.8,6)+obj(O.star,-166,-150,.9,10)+obj(O.star,160,-170,.7,-12);return o};

(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--no-sandbox']});
 const p=await b.newPage({viewport:{width:900,height:800},deviceScaleFactor:2.5});
 await p.setContent(`<body style="margin:0;background:transparent">${DEFS}<svg id="x" width="440" height="410" viewBox="-220 -230 440 410" style="display:block">${boxArt()}</svg>`);await p.waitForTimeout(400);
 await p.locator('#x').screenshot({path:OUT+'/box.png',omitBackground:true});
 await p.close();const q=await b.newPage({viewport:{width:900,height:500},deviceScaleFactor:1.6});
 await q.route(/gstatic|firebaseio|googleapis/,r=>r.abort());await q.addInitScript(()=>localStorage.setItem('asobi30pc',JSON.stringify({firstDone:true})));
 await q.goto(`http://localhost:${process.env.PORT||8400}/pc-firebase/`);await q.waitForFunction(()=>typeof LD!=='undefined'&&!LD.on);
 await q.evaluate(()=>{const n=null,d=document.createElement('div');d.style.cssText='position:fixed;left:0;top:0;z-index:99999;display:flex';
  const g=(c,k)=>`position:relative;width:400px;height:400px;overflow:hidden;background:linear-gradient(#ffffff22 2px,transparent 2px) 0 0/${c}px ${c}px,linear-gradient(90deg,#ffffff22 2px,transparent 2px) 0 0/${c}px ${c}px ${k}`;
  const PK=[['T',1,0],['T',2,0],['T',3,0],['T',2,1],['J',0,2],['J',0,3],['J',1,3],['O',0,4],['O',1,4],['S',2,3],['S',2,4],['L',4,2],['L',4,3],['L',4,4],['L',3,4]];
  d.innerHTML=`<div id="i0" style="${g(100,'#3a6ea8')}"><div style="position:absolute;left:0;top:-20px">${bunyoSvg({cells:[[n,'r',n,n],[n,'b',n,'y'],['g',n,n,'y'],['g','g','b','r']],noRim:true},100,'icX',4,4)}</div></div><div id="i1" style="${g(80,'#31374f')}"><div style="--c:80px">${PK.map(([k,x,y])=>pakurisBlock(x,y,k,80)).join('')}</div></div>`;document.body.append(d)});
 await q.waitForTimeout(400);await q.locator('#i0').screenshot({path:OUT+'/bunyo.png'});await q.locator('#i1').screenshot({path:OUT+'/pakuris.png'});
 await b.close()})().catch(e=>{console.error(e);process.exit(1)});
