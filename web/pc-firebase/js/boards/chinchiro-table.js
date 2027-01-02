(() => {
'use strict';
// 平らな盤(立体が使えない時)のチンチロリン: 茶碗は SVG の絵、サイコロ 3 個と影だけを canvas に描く。茶碗もサイコロも、同じ斜め上からの平行投影
const C = Math.cos(Math.PI * 33 / 180), S = Math.sin(Math.PI * 33 / 180);
const PIPS = {1:[[0,0]],2:[[-1,-1],[1,1]],3:[[-1,-1],[0,0],[1,1]],4:[[-1,-1],[1,-1],[-1,1],[1,1]],5:[[-1,-1],[1,-1],[0,0],[-1,1],[1,1]],6:[[-1,-1],[-1,0],[-1,1],[1,-1],[1,0],[1,1]]};
// 動き(つまむ→手の中で振る→投げ入れる)の計算は、立体の盤と同じ chin-bowl.mjs。長さはサイコロの 1 辺 = 1、y が上、z が手前。U = 1 の画素数(絵の 400 のうち)
const U = 164 / 3.125, Y0 = 2.95, MS = 1090, BOX = [-210, -70, 970, 690]; // BOX = サイコロを描く範囲(茶碗の絵の座標。茶碗の外の台の上まで。右は、3 個を放る手が台の縁の外へ出る所まで)
let CB = null, DS = null, loading = null;
const load = () => loading || (loading = Promise.all([import('./chin-bowl.mjs'), import('./dice-sim.mjs')]).then(([a, b]) => { CB = a; DS = b; FACES = [1,2,3,4,5,6].map((value) => { const q = b.back(b.up(value)); return { value, n: b.turn(q,0,1,0), u: b.turn(q,1,0,0), v: b.turn(q,0,0,1) }; }); }).catch(() => { loading = null; }));
let FACES = [];
const add = (a,b) => [a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const mul = (a,n) => [a[0]*n,a[1]*n,a[2]*n];
const rot = (p,q) => DS.turn(q,p[0],p[1],p[2]);
const project = ([x,y,z]) => [200+U*x,228+U*(C*z-S*(y-Y0))];
const depth = p => S*p[2]+C*p[1];
const path = (ctx,ps) => { ctx.beginPath();ps.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath(); };
const ellipse = (ctx,x,y,rx,ry,fill) => {ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();};
const bowl = () => {
  const ornament = Array.from({length:28},(_,i)=>{
    const a=(i+.5)/28*Math.PI*2, x=200+173*Math.cos(a), y=185+143*Math.sin(a);
    return `<path d="M-3 -2 Q0 -6 3 -2 M-3 2 Q0 -2 3 2" transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${a*180/Math.PI+90})"/>`;
  }).join('');
  return `<svg class="cc-porcelain" viewBox="0 0 400 400" aria-hidden="true"><defs>
    <radialGradient id="cc-shadow"><stop stop-color="#000" stop-opacity=".32"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
    <linearGradient id="cc-body" x1="0" y1="0" x2=".85" y2="1"><stop stop-color="#f8f5e9"/><stop offset=".4" stop-color="#e3e6df"/><stop offset=".75" stop-color="#afc2c7"/><stop offset="1" stop-color="#5c7889"/></linearGradient>
    <radialGradient id="cc-inside" cx=".48" cy=".68" r=".72" gradientTransform="translate(0 -.05) scale(1 1.08)"><stop stop-color="#fff9e9"/><stop offset=".43" stop-color="#f6f0df"/><stop offset=".68" stop-color="#d9dfd7"/><stop offset=".84" stop-color="#b5c4c3"/><stop offset="1" stop-color="#607e91"/></radialGradient>
    <linearGradient id="cc-lip" x1="0" y1="0" x2=".3" y2="1"><stop stop-color="#fffff5"/><stop offset=".4" stop-color="#f0f1e5"/><stop offset="1" stop-color="#c3d2d1"/></linearGradient>
    <linearGradient id="cc-blue" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#244f79"/><stop offset=".45" stop-color="#3e6c94"/><stop offset="1" stop-color="#173d64"/></linearGradient>
  </defs>
  <ellipse cx="204" cy="364" rx="176" ry="31" fill="url(#cc-shadow)"/>
  <ellipse cx="200" cy="355" rx="69" ry="22" fill="#90a9ae" stroke="#637f88"/>
  <ellipse cx="200" cy="352" rx="62" ry="17" fill="#e5e8dc"/>
  <path d="M20 185 C22 284 94 362 157 370 Q200 384 243 370 C306 362 378 284 380 185Z" fill="url(#cc-body)" stroke="#8da7b2" stroke-width="1.4"/>
  <path d="M44 260 C99 344 299 344 356 260 M62 286 C126 355 274 355 338 286" fill="none" stroke="#355d80" stroke-width="3" opacity=".72"/>
  <path d="M93 318 Q128 344 153 348 M166 351 Q201 359 235 352" fill="none" stroke="#fff9e9" stroke-width="3" opacity=".55" stroke-linecap="round"/>
  <ellipse cx="200" cy="187" rx="181" ry="149" fill="#8ba5af"/>
  <ellipse cx="200" cy="184" rx="181" ry="147" fill="url(#cc-lip)" stroke="#f5f7ed" stroke-width="2"/>
  <ellipse cx="200" cy="185" rx="174" ry="143" fill="none" stroke="url(#cc-blue)" stroke-width="3.5"/>
  <g fill="none" stroke="#35628a" stroke-width="1" opacity=".68">${ornament}</g>
  <ellipse cx="200" cy="185" rx="166" ry="139" fill="none" stroke="#426486" stroke-width="2"/>
  <ellipse cx="200" cy="185" rx="164" ry="137.5" fill="url(#cc-inside)"/>
  <path d="M49 144 A164 137.5 0 0 1 344 118" fill="none" stroke="#4c6b83" stroke-opacity=".3" stroke-width="3" stroke-linecap="round"/>
  <ellipse cx="200" cy="226" rx="74" ry="58" fill="none" stroke="#c8cdbf" stroke-opacity=".35" stroke-width="1"/>
  <ellipse cx="200" cy="226" rx="69" ry="54" fill="none" stroke="#fffdf0" stroke-opacity=".5" stroke-width="1.3"/>
  <path d="M70 96 A172 141 0 0 1 240 47" fill="none" stroke="#fffef3" stroke-width="3.2" stroke-linecap="round" opacity=".85"/>
  <path d="M57 238 A164 137.5 0 0 0 324 275" fill="none" stroke="#fff9e8" stroke-width="2" opacity=".5"/>
  </svg>`;
};

// A real chamfered polyhedron: six faces, twelve bevels and eight corner facets.
// Unlike six rounded HTML planes it has no holes at its edges while tumbling.
function geometry(size) {
  const h=size/2,k=h*.84,faces=[];
  for(const f of FACES) faces.push({...f,ps:[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>add(mul(f.n,h),add(mul(f.u,x*k),mul(f.v,y*k))))});
  for(let a=0;a<3;a++)for(let b=a+1;b<3;b++)for(const sa of [-1,1])for(const sb of [-1,1]){
    const c=3-a-b,n=[0,0,0];n[a]=sa/Math.SQRT2;n[b]=sb/Math.SQRT2;
    const ps=[[h,k,-k],[k,h,-k],[k,h,k],[h,k,k]].map(v=>{const p=[0,0,0];p[a]=sa*v[0];p[b]=sb*v[1];p[c]=v[2];return p;});
    faces.push({n,ps});
  }
  for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1]) faces.push({n:mul([x,y,z],1/Math.sqrt(3)),ps:[[x*h,y*k,z*k],[x*k,y*h,z*k],[x*k,y*k,z*h]]});
  return faces;
}
let mesh = null;
function drawDie(ctx,d) {
  const size=1,center=d.p; mesh=mesh||geometry(size);
  const faces=mesh.map(f=>({...f,nw:rot(f.n,d.q),world:f.ps.map(p=>add(center,rot(p,d.q)))})).filter(f=>depth(f.nw)>.001);
  faces.sort((a,b)=>a.world.reduce((s,p)=>s+depth(p),0)/a.world.length-b.world.reduce((s,p)=>s+depth(p),0)/b.world.length);
  for(const f of faces){
    const ps=f.world.map(project), n=f.nw;
    const light=Math.max(0,(-.43*n[0]-.34*n[2]+.83*n[1]));
    const shade=.69+.31*light;
    const rgb=[255,249,230].map(v=>Math.round(v*shade));
    path(ctx,ps);ctx.fillStyle=`rgb(${rgb})`;ctx.fill();
    ctx.strokeStyle=`rgba(87,74,51,${f.value ? .11 : .07})`;ctx.lineWidth=.45;ctx.stroke();
    if(!f.value)continue;
    const axisU=rot(f.u,d.q),axisV=rot(f.v,d.q),surf=add(center,mul(n,size/2+.0002));
    for(const [px,py] of PIPS[f.value]){
      const pc=add(surf,add(mul(axisU,px*size*.245),mul(axisV,py*size*.245)));
      const r=size*(f.value===1?.111:.073);
      const circle=(radius,offset=0)=>Array.from({length:18},(_,i)=>{
        const a=i*Math.PI/9;return project(add(pc,add(mul(axisU,Math.cos(a)*radius),mul(axisV,Math.sin(a)*radius+offset))));
      });
      path(ctx,circle(r*1.12));ctx.fillStyle='#b0a897';ctx.fill();
      path(ctx,circle(r));ctx.fillStyle=f.value===1?'#a82e29':'#343833';ctx.fill();
      // An inset lip and a restrained lower reflection give the dots depth.
      const edge=circle(r*.76,size*.009);ctx.beginPath();edge.slice(1,8).forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.strokeStyle=f.value===1?'#d16755':'#747972';ctx.lineWidth=.55;ctx.stroke();
    }
  }
}
/** 3 個を描く。ds = [{ p, q }]。前に描いた所だけ消す */
function paint(canvas,ds){
  const ctx=canvas.getContext('2d'),w=CB.FLAT;
  for(const b of canvas.old||[])ctx.clearRect(...b); canvas.old=[];
  for(const d of ds){ // 影は、真下の面(茶碗の内側か、台)に落ちる。高いほど薄く広い
    const [x,y,z]=d.p,r=Math.hypot(x,z),ground=r<w.R&&y>w.f(r)[0]-.3?w.f(r)[0]:0,[px,py]=project([x,ground,z]),h=Math.max(0,y-ground-.5),R=U*(.66+h*.1);
    ctx.save();ctx.translate(px+3+h*3,py+3+h*3);ctx.scale(1,C);
    const g=ctx.createRadialGradient(0,0,0,0,0,R);
    g.addColorStop(0,`rgba(46,45,34,${.34/(1+h*.7)})`);g.addColorStop(.5,`rgba(46,45,34,${.17/(1+h*.7)})`);g.addColorStop(1,'rgba(46,45,34,0)');
    ellipse(ctx,0,0,R,R,g);ctx.restore(); canvas.old.push([px+h*3-R-4,py+h*3-R-4,R*2+14,R*2+14]);
    const [cx,cy]=project(d.p); canvas.old.push([cx-U*.95,cy-U*.95,U*1.9,U*1.9]);
  }
  for(const d of ds.slice().sort((a,b)=>depth(a.p)-depth(b.p)))drawDie(ctx,d);
}
// ---- 1 投ぶんの動きと、描く係
const LAY = { m: { to: [2.95, 3.3], dir: [.62, .785], seed: 15 }, p: { to: [4.9, 1.8], dir: [.97, .243], seed: 33 } }, laid = {};
const lay = (mob) => { const k = mob ? 'm' : 'p'; return laid[k] || (laid[k] = CB.lay({ vals: [1, 3, 5], ...LAY[k] })); }; // 始まりに、台へ放った 3 個
const awayN = () => (window.T3D && window.T3D.away ? window.T3D.away() : 0); // 対局の画面を離れた回数
let active = null, shown = null, idle = null, seat = null, raf = 0; // shown = いま見えている 3 個の姿(次の人は、ここから拾う)
const now = () => performance.now(), done = (s) => now() >= s.end;
const poseAt = (S, x) => [0, 1, 2].map((i) => DS.pose(S, i, x));
const sound = (h, k) => { try { sfx.chinchiroImpact({ kind: h.kind === 'bowl' ? 'ceramic' : h.kind === 'dice' ? 'dice' : 'wood', strength: Math.min(1, h.k * k), pan: Math.max(-1, Math.min(1, (h.x || 0) / 6)) }); } catch { /* 音なしでも進む */ } };
/** こぼれた 1 個が止まってよい所: 台の上で、席の札に隠れず、茶碗の絵の後ろでもない */
function clearOf() {
  const w = document.querySelector('.cc-bowlwrap'), t = document.querySelector('.nine-scene .cc-table'); if (!w || !t) return null; const r = w.getBoundingClientRect(), T = t.getBoundingClientRect(), k = r.width / 400, l = [...document.querySelectorAll('.cc3-seat')].map((e) => e.getBoundingClientRect());
  return (x, z) => { const [px, py] = project([x, .5, z]), X = r.left + px * k, Y = r.top + py * k, m = U * k; return z > -.4 && X > T.left + m * 1.2 && X < T.right - m * 1.2 && Y > T.top + m && Y < T.bottom - m * 1.2 && px > BOX[0] + 40 && px < BOX[0] + BOX[2] - 40 && l.every((q) => X < q.left - m * .8 || X > q.right + m * .8 || Y < q.top - m * .9 || Y > q.bottom + m * .9); };
}
function prepare({ key, values, seed, escaped, by, angle = 0, animate, speed = 1, reduce = false }) {
  const t = now(); load(); if (!active || active.key !== key) active = { key, values, seed, escaped, angle, speed, start: animate && !reduce && !document.hidden ? t : -Infinity, sim: null, rung: 0, notified: false };
  const s = active; if (reduce || document.hidden) s.start = -Infinity;
  if (CB && !s.sim) { if (s.start > 0) s.start = t; let n = 7; for (const c of String(seed)) n = (n * 33 + c.charCodeAt(0)) >>> 0; const play = s.start > 0, ok = escaped ? clearOf() : null; s.sim = CB.plan({ vals: values, seed: n % 99991, ang: s.angle, out: escaped, from: play && shown || null, bowl: CB.FLAT, ok }); s.ring = s.sim.hits.slice().sort((a, b) => a.t - b.t); }
  s.end = s.start + (s.sim ? s.sim.dur : 0) * MS * s.speed; if (s.start <= 0) s.end = -Infinity; const at = (x) => Math.max(0, s.end + x * s.speed - t);
  s.resultDelay = at(450); s.settleDelay = at(1100); s.releaseDelay = at(4300); return s;
}
/** 描き直しのたびに呼ぶ。s = null はまだ誰も振っていない時(始まりに、3 個を台へ放る) */
function mount(el, s, A, onDone, hold = 700, wait = 260) {
  cancelAnimationFrame(raf); if (!el) return; const canvas = el.querySelector('canvas');
  if (!CB || (s && !s.sim)) { load().then(() => { if (CB && canvas.isConnected) A.redraw(); }); return; }
  const k = Math.min(4, Math.max(1, el.getBoundingClientRect().width / 400) * Math.min(2, window.devicePixelRatio || 1), 2.4); // 画面での大きさに合わせる(400 のまま引き伸ばすとぼやける)
  canvas.width = Math.round(BOX[2] * k); canvas.height = Math.round(BOX[3] * k); canvas.getContext('2d').setTransform(k, 0, 0, k, -BOX[0] * k, -BOX[1] * k); canvas.old = [];
  const put = (ds) => { shown = ds; paint(canvas, ds); };
  if (!s) {
    active = null; const mob = el.closest('.nine-scene.mob'), L = lay(!!mob); if (!idle || idle.h !== A.handle) { const go = !A.view.moves && !A.reduce && !document.hidden, up = go && shown && seat && seat.h !== A.handle && seat.away === awayN() ? CB.takeUp(shown, L, LAY[mob ? 'm' : 'p'].dir, CB.FLAT) : null; /* もう一度: 前の対局の 3 個を拾う */ idle = { h: A.handle, up, t1: now() + 100 * A.speed, t0: go ? now() + Math.max(wait, up ? 100 + (up.dur + .12) * MS : 0) * A.speed : -Infinity, ring: L.hits.slice().sort((a, b) => a.t - b.t), rung: 0 }; if (go) A.anim((idle.t0 - now()) / (A.speed || 1) + (L.dur + .13) * MS); }
    seat = { h: A.handle, away: awayN() }; const I = idle, ms = MS * (A.speed || 1), tick = () => { if (!canvas.isConnected || active) return; if (I.up) { const u = (now() - I.t1) / ms; if (u < I.up.dur) { put([0, 1, 2].map((i) => I.up.at(i, Math.max(0, u)))); raf = requestAnimationFrame(tick); return; } I.up = null; } const x = Math.min(L.dur, Math.max(-.13, (now() - I.t0) / ms - .13)); put([0, 1, 2].map((i) => CB.laying(L, i, x))); while (I.rung < I.ring.length && I.ring[I.rung].t <= x) { const h = I.ring[I.rung++]; if (x - h.t < .07) sound(h, .8); } if (x < L.dur) raf = requestAnimationFrame(tick); }; tick(); return;
  }
  seat = { h: A.handle, away: awayN() }; const S0 = s.sim, left = (x) => s.end + x * s.speed - now(); let rest = false;
  const x0 = (now() - s.start) / MS / s.speed; while (s.rung < s.ring.length && s.ring[s.rung].t < x0 - .05) s.rung++; // 描き直しで、過ぎた音を鳴らし直さない
  const tick = () => {
    if (active !== s || !canvas.isConnected) return; if (document.hidden) s.start = s.end = -Infinity;
    const x = Math.min(S0.dur, (now() - s.start) / MS / s.speed); if (done(s)) { if (!rest) put(S0.rest); rest = true; } else put(poseAt(S0, x));
    while (s.rung < s.ring.length && s.ring[s.rung].t <= x) { const h = s.ring[s.rung++]; if (x - h.t < .07 && s.start > 0) sound(h, h.hand ? .34 : 1.15); }
    if (!rest) raf = requestAnimationFrame(tick); else if (!s.notified && s.start > 0) { const w = left(hold); if (w > 0) s.tm = setTimeout(() => { if (active === s && !s.notified && canvas.isConnected) tick(); }, w + 16); else { s.notified = true; if (onDone) onDone(); } } else s.notified = true;
  };
  clearTimeout(s.tm); tick();
  if (s.flows && s.start > 0 && left(s.flows.length ? s.flows[s.flows.length - 1].at + s.flows[s.flows.length - 1].ms : 0) > 0) shove(el, s);
}
/** 精算のチップ: 席の札の下から出て、茶碗のまわりを通り、受け取る人の札の下へ入る。描き直しても、時計のとおりの所から続く */
function shove(el, s) {
  const scene = el.closest('.nine-scene'), first = scene && scene.querySelector('.cc3-seat'), host = first && first.closest('.anchor'); if (!host) return; const r = scene.getBoundingClientRect(), k = r.width / scene.offsetWidth || 1, mob = scene.classList.contains('mob'), cx = parseFloat(el.closest('.anchor').style.left), cy = parseFloat(el.closest('.anchor').style.top);
  const at = (i) => { const e = scene.querySelector(`.cc3-seat[data-seat="${i}"]`); if (!e) return null; const q = e.getBoundingClientRect(); return [(q.left + q.width / 2 - r.left) / k - cx, (q.top + q.height / 2 - r.top) / k - cy]; }, u = el.offsetWidth / 400, out = s.sim.rest.filter((d) => Math.hypot(d.p[0], d.p[2]) > CB.FLAT.R).map((d) => { const [x, y] = project(d.p); return [(x - 200) * u / 46, (y - 200) * u / 46]; });
  s.flows.forEach((f, i) => {
    const a = at(f.from), b = at(f.to); if (!a || !b) return; if (f.lanes > 1) b[0] += 52 * (f.lane - (f.lanes - 1) / 2); const way = CB.around(a.map((v) => v / 46), b.map((v) => v / 46), mob ? [236 / 46, 300 / 46] : [300 / 46, 205 / 46], out), d = document.createElement('div'); d.className = 'cc-chips'; d.innerHTML = chipArt(f.n);
    host.before(d); const n = 18, kf = Array.from({ length: n + 1 }, (_, j) => { const v = CB.shove(j / n), [x, y] = way(v); return { transform: `translate(${(cx + x * 46).toFixed(1)}px,${(cy + y * 46).toFixed(1)}px) translate(-50%,-50%) rotate(${(i * 20 + v * 24).toFixed(1)}deg)` }; });
    const an = d.animate(kf, { duration: f.ms * s.speed, delay: s.end - now() + f.at * s.speed, fill: 'both' }); an.onfinish = () => { d.remove(); if (!document.hidden) try { sfx.play('CHIP', { volume: .55 }); } catch { /* 音なしでも進む */ } };
  });
}
const chipArt = (n) => `<svg viewBox="-27 -38 54 66" width="54" height="66">${Array.from({ length: n }, (_, i) => `<g transform="translate(${[0, 1.4, -1.2, .8, -.6][i]},${-i * 5})"><ellipse cy="6" rx="22" ry="18.4" fill="#7d2a1f"/><path d="M-22 0v6M22 0v6" stroke="#7d2a1f"/><ellipse rx="22" ry="18.4" fill="#a63a2c"/>${[0, 60, 120, 180, 240, 300].map((a) => `<path d="M0 0" /><ellipse cx="${(18.8 * Math.cos((a + i * 23) * Math.PI / 180)).toFixed(1)}" cy="${(15.7 * Math.sin((a + i * 23) * Math.PI / 180)).toFixed(1)}" rx="3" ry="2.5" fill="#efe6d2"/>`).join('')}<ellipse rx="14" ry="11.7" fill="#b5493a" stroke="#efe6d2" stroke-width="1"/></g>`).join('')}</svg>`;
window.ChinchiroTable={prepare,mount,markup:()=>{load();return `${bowl()}<canvas class="cc-dice-layer" width="970" height="690" aria-hidden="true"></canvas>`;}};
})();
