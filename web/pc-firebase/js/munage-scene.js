'use strict';
// 元の顔→導火線→衝撃→人間大砲→キラン→結果カットインを、同じ時計で描く。
window.MunageScene = (() => {
  const DURATION=7600, LAUNCH=1940, VANISH=5600;
  const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
  const mix=(a,b,t)=>a+(b-a)*t;
  const span=(t,a,b)=>clamp((t-a)/(b-a));
  const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
  const fmt=n=>Number(n.toFixed(3));
  const move=(x,y,scale=1)=>`translate(${fmt(x)} ${fmt(y)})scale(${fmt(scale)})`;
  function layout(width,height){
    const portrait=width<height*.95,w=portrait?900:1600,h=w*height/width;
    const scale=Math.min(w/460,h/650),ground=h*.88;
    return {w,h,portrait,scale,ground,cx:w/2,mouth:ground-320*scale,actorScale:scale*.9};
  }
  function sample(time,width,height){
    const L=layout(width,height),t=clamp(time,0,DURATION);
    const phase=t<850?'shock':t<1700?'fuse':t<1940?'impact':t<2900?'launch':t<5600?'ascent':t<6400?'twinkle':'result';
    const air=t>=LAUNCH,u=span(t,LAUNCH,2900),away=smooth(span(t,3500,VANISH));
    const y=mix(L.mouth,L.h*.36,1-(1-u)**2)-away*L.h*.17;
    const scale=L.actorScale*mix(1,.9,smooth(u))*(1-away);
    return {time:t,phase,air,landed:false,layout:L,x:L.cx,y,scale,rotation:0,
      sx:1-.045*Math.sin(u*Math.PI),sy:1+.09*Math.sin(u*Math.PI),
      worldDrop:smooth(span(t,2100,3200))*L.h*1.5,
      footY:y+154*scale,tail:air?1-smooth(span(t,VANISH,6100)):0};
  }
  const cloud='<path d="M-100 20C-130 4 -104 -32 -79 -22C-72 -64 -24 -61 -9 -35C14 -76 66 -52 64 -20C94 -36 126 -5 105 16Q117 36 81 36H-81Q-112 35 -100 20Z" fill="#fff9e9" stroke="#829bc2" stroke-width="3"/><path d="M-102 24Q0 15 105 23Q104 35 81 36H-81Z" fill="#d5e1ef"/>';
  const puff='<path d="M-25 13C-42 10 -43 -9 -28 -14C-34 -34 -5 -42 4 -25C23 -43 45 -22 31 -8C49 7 32 29 17 23C7 38 -14 31 -17 22C-28 29 -37 21 -25 13Z" fill="#fff8df" stroke="#b7afa4" stroke-width="1.2"/><path d="M-29 9Q-19 22 -8 16Q6 28 17 15Q32 20 35 6Q37 25 17 23C7 38 -14 31 -17 22Q-37 26 -29 9Z" fill="#d7d2c6"/>';
  const star='<path d="M0 -60Q8 -9 50 0Q8 8 0 60Q-8 8 -50 0Q-8 -8 0 -60Z" fill="#fff7cf"/><path d="M0 -30L5 -5L26 0L5 5L0 30L-5 5L-26 0L-5 -5Z" fill="#fff"/>';
  function rays(w,h,color,seed=0){
    return Array.from({length:60},(_,i)=>{const a=i*Math.PI*2/60+.04*Math.sin(i+seed),r=Math.min(w,h)*(.3+.15*((i*17)%11)/11),R=Math.hypot(w,h),d=.003+(i%3)*.002;
      const p=(v,b)=>`${w/2+Math.cos(b)*v},${h*.48+Math.sin(b)*v}`;
      return `<path d="M${p(r,a)}L${p(R,a-d)}L${p(R,a+d)}Z" fill="${color}" opacity="${.35+(i%4)*.2}"/>`;}).join('');
  }
  const text=(x,y,size,word,cls='',color='#fff2c8')=>`<text class="mf-word ${cls}" x="${x}" y="${y}" font-size="${size}" text-anchor="middle" fill="${color}" stroke="#36211f" stroke-width="${size*.065}" paint-order="stroke fill" stroke-linejoin="round">${word}</text>`;
  function markup(L,cannon,defs){
    const {w,h,scale:k,cx,ground}=L,faceScale=Math.min(w*.72/116,h*.59/106),fy=h*.46+128*faceScale;
    const fuseEnd={x:w*.91,y:h*.3};
    const fuseD=`M${w*.08} ${h*.76}C${w*.34} ${h*.75} ${w*.5} ${h*.44} ${fuseEnd.x} ${fuseEnd.y}`;
    return `<svg class="mf-canvas" viewBox="0 0 ${w} ${h}" aria-hidden="true">${defs}<defs>
      <linearGradient id="mf-shock-bg" x2="0" y2="1"><stop stop-color="#ffcd60"/><stop offset="1" stop-color="#e46e38"/></linearGradient>
      <linearGradient id="mf-sky-bg" x2="0" y2="1"><stop stop-color="#14336e"/><stop offset="1" stop-color="#5fb9e2"/></linearGradient>
      <linearGradient id="mf-result-bg"><stop stop-color="#8e2026"/><stop offset=".5" stop-color="#d64c3d"/><stop offset="1" stop-color="#9f252f"/></linearGradient>
      <clipPath id="mf-launch-clip"><rect class="mf-launch-limit" width="${w}" height="${L.mouth+30*k}"/></clipPath>
    </defs>
    <g class="mf-shot mf-shock"><rect width="${w}" height="${h}" fill="url(#mf-shock-bg)"/>${rays(w,h,'#fff6ce')}
      <g class="mf-closeup"><g transform="${move(cx,fy,faceScale)}">${window.MunageArt.torso()}${window.MunageArt.head('shock')}</g></g>
      ${text(w*.19,h*.25,Math.min(w*.11,h*.13),'ひぃっ','mf-gasp')}${text(w*.82,h*.27,Math.min(w*.16,h*.22),'!?','mf-alert')}
    </g>
    <g class="mf-shot mf-fuse-shot"><rect width="${w}" height="${h}" fill="#24121b"/>${rays(w,h,'#703023',7)}
      <g class="mf-fuse-port" transform="${move(fuseEnd.x,fuseEnd.y,k)}">
        <ellipse cx="120" cy="-65" rx="150" ry="230" fill="url(#mnIron)" stroke="#121417" stroke-width="4"/>
        <ellipse rx="23" ry="30" fill="url(#mnGold)" stroke="#5a3c16" stroke-width="3"/>
        <ellipse rx="14" ry="20" fill="#141211"/>
      </g>
      <path d="${fuseD}" fill="none" stroke="#503624" stroke-width="${31*k}" stroke-linecap="round"/>
      <path class="mf-rope" d="${fuseD}" fill="none" stroke="#e0bc81" stroke-width="${25*k}" stroke-linecap="round"/>
      <path d="${fuseD}" fill="none" stroke="#947044" stroke-width="${25*k}" stroke-dasharray="${4*k} ${9*k}"/>
      <path class="mf-burnt" d="${fuseD}" fill="none" stroke="#48312b" stroke-width="${28*k}" stroke-linecap="round" pathLength="1" stroke-dasharray="0 1"/>
      <g class="mf-fire"><circle r="${32*k}" fill="#ef8241" opacity=".5"/><g class="mf-fire-rays" stroke="#ffd26c" stroke-width="${2.5*k}" stroke-linecap="round">${Array.from({length:12},(_,i)=>{const a=i*Math.PI/6;return `<path d="M${Math.cos(a)*20*k} ${Math.sin(a)*20*k}l${Math.cos(a)*(25+i%3*10)*k} ${Math.sin(a)*(25+i%3*10)*k}"/>`;}).join('')}</g><circle r="${12*k}" fill="#fff7c5"/><circle r="${6*k}" fill="#fff"/></g>
      ${text(w*.28,h*.19,Math.min(w*.105,h*.12),'ジジジ…')}
    </g>
    <g class="mf-shot mf-impact"><rect width="${w}" height="${h}" fill="#fff4d3"/>${rays(w,h,'#221a23',21)}
      <g class="mf-impact-word">${text(cx,h*.57,Math.min(w*.205,h*.3),'ドーン!!','','#241a22')}</g>
    </g>
    <g class="mf-shot mf-flight-shot"><rect width="${w}" height="${h}" fill="url(#mf-sky-bg)"/>
      <rect class="mf-daylight" width="${w}" height="${h}" fill="#77c7e8"/>
      <g class="mf-clouds">${[[.08,.16,.8],[.89,.33,1],[.15,.76,.7],[.85,.88,.6]].map(([x,y,z])=>`<g class="mf-cloud" data-x="${w*x}" data-y="${h*y}" data-scale="${k*z}">${cloud}</g>`).join('')}</g>
      <g class="mf-speed" fill="none" stroke="#e4f7ff" stroke-linecap="round">${Array.from({length:24},(_,i)=>`<path class="mf-streak" data-i="${i}" stroke-width="${i%3?1.4:2.4}"/>`).join('')}</g>
      <g class="mf-world"><path d="M0 ${ground}Q${cx} ${ground-110*k} ${w} ${ground}V${h*3}H0Z" fill="#72a46f" stroke="#426954" stroke-width="5"/><ellipse cx="${cx}" cy="${ground+6*k}" rx="${190*k}" ry="${24*k}" fill="#3e6251" opacity=".45"/>
      <g class="mf-cannon" transform="translate(${cx-500*k} ${ground-512*k})scale(${k})">${cannon}</g></g>
      <g class="mf-billow">${Array.from({length:12},()=>`<g class="mf-blast-puff">${puff}</g>`).join('')}</g>
      <g class="mf-launch-mask" clip-path="url(#mf-launch-clip)"><g class="mf-tail"><path class="mf-tail-core" fill="none" stroke="#fff8df" stroke-linecap="round"/>${Array.from({length:48},()=>`<g class="mf-tail-puff">${puff}</g>`).join('')}</g>
      <g class="mf-flyer">${window.MunageArt.flyer('scream')}<circle class="mf-foot-anchor" cy="154" r=".01" fill="none"/></g></g>
      <g class="mf-twinkle">${star}<circle class="mf-star-ring" r="28" fill="none" stroke="#f9e7ad" stroke-width="1.5"/></g>
      <g class="mf-kira">${text(cx,h*.29,Math.min(w*.12,h*.11),'キラーン')}</g>
    </g>
    <g class="mf-bars" fill="#130f1c"><rect width="${w}" height="${h*.065}"/><rect y="${h*.935}" width="${w}" height="${h*.065}"/></g>
    <g class="mf-result" style="display:none"><rect width="${w}" height="${h}" fill="#0b142b" opacity=".35"/>
      <g class="mf-result-band"><path d="M${-w*.2} ${h*.37}L${w*1.2} ${h*.28}V${h*.65}L${-w*.2} ${h*.74}Z" fill="url(#mf-result-bg)" stroke="#efc68a" stroke-width="3"/>
      ${text(cx,h*.47,Math.min(w*.12,h*.16),'ゲームオーバー','mf-end-title')}
      <text class="mf-subtitle" x="${cx}" y="${h*.57}" text-anchor="middle" font-size="${Math.min(w*.05,h*.064)}" fill="#fff4da"/></g></g>
    </svg><button type="button" class="mf-skip" aria-label="演出をスキップ">スキップ</button>`;
  }
  function play({cannon='',defs='',loser='',win=false,pace=1,onEnd=()=>{}}={}){
    const audio=window.MunageOldSound.create(),el=document.createElement('div');
    el.className='mn-film';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label',`${loser}がおっさんを飛ばした`);
    const previousFocus=document.activeElement,inertBefore=new Map();
    let width=innerWidth,height=innerHeight,frame=0,stopped=false,nextCue=0,last=0,started=0,refs;
    const speed=clamp(Number(pace)||1,.4,2),q=sel=>el.querySelector(sel);
    const cues=[[0,'shock'],[850,'fuse'],[1700,'launch'],[2140,'flight'],[3500,'rocket'],[5600,'chime'],[6400,win?'win':'lose']];
    const attrs=(node,values)=>{for(const[key,value]of Object.entries(values))node.setAttribute(key,value);};
    function build(){
      el.innerHTML=markup(layout(width,height),cannon,defs);
      refs=Object.fromEntries(['shock','closeup','gasp','alert','fuse-shot','rope','burnt','fire','fire-rays','impact','impact-word','flight-shot','daylight','world','cannon','billow','launch-mask','launch-limit','tail','tail-core','flyer','twinkle','star-ring','kira','result','result-band'].map(k=>[k,q('.mf-'+k)]));
      refs.clouds=[...el.querySelectorAll('.mf-cloud')];refs.streaks=[...el.querySelectorAll('.mf-streak')];refs.blast=[...el.querySelectorAll('.mf-blast-puff')];refs.puffs=[...el.querySelectorAll('.mf-tail-puff')];
      refs.ropeLength=refs.rope.getTotalLength();
      // 最後のカットインは「○○の負け(勝ち)」。ボタンは最後には必ず押されるので「ゲームオーバー」は出さない(2026-12-03 ユーザー指示)。
      // 字の大きさは、帯の幅(画面の 84%)に収まるように決める(前は「ゲームオーバー」が枠からはみ出していた)
      const L=layout(width,height),title=`${[...loser].slice(0,12).join('')}の${win?'勝ち':'負け'}`,t=q('.mf-end-title');
      const size=Math.min(L.w*.12,L.h*.16,L.w*.84/Math.max(3,[...title].length));
      attrs(t,{'font-size':size,'stroke-width':size*.065,y:L.h*.5});t.textContent=title;
      q('.mf-subtitle').textContent='';
    }
    function render(time){
      const s=sample(time,width,height),L=s.layout,k=L.scale,t=time/1000;
      el.dataset.phase=s.phase;el.dataset.time=String(Math.round(time));el.dataset.pose=s.air?'flyer':'closeup';
      const cut=s.phase==='shock'?'shock':s.phase==='fuse'?'fuse-shot':s.phase==='impact'?'impact':'flight-shot';
      for(const name of ['shock','fuse-shot','impact','flight-shot'])refs[name].style.display=name===cut?'':'none';
      refs.result.style.display=s.phase==='result'?'':'none';
      if(s.phase==='shock'){
        const punch=1+.1*(1-smooth(span(time,0,180))),jolt=Math.sin(time*.047)*2*(1-span(time,180,650));
        refs.closeup.setAttribute('transform',`translate(${L.cx+jolt} ${L.h*.45})scale(${punch})translate(${-L.cx} ${-L.h*.45})`);
        for(const[name,at]of [['gasp',100],['alert',30]]){const u=smooth(span(time,at,at+170));attrs(refs[name],{opacity:u,transform:`translate(0 ${-(1-u)*40})`});}
      }else if(s.phase==='fuse'){
        const u=span(time,850,1670),pt=refs.rope.getPointAtLength(refs.ropeLength*u*u);
        attrs(refs.burnt,{'stroke-dasharray':`${u*u} 1`});refs.fire.setAttribute('transform',move(pt.x,pt.y,.94+.08*Math.sin(time*.06)));
        refs['fire-rays'].setAttribute('transform',`rotate(${time*.22})`);
      }else if(s.phase==='impact'){
        const u=span(time,1700,1940),z=1+.14*(1-u);
        refs['impact-word'].setAttribute('transform',`translate(${L.cx} ${L.h*.5})scale(${z})translate(${-L.cx} ${-L.h*.5})`);
      }
      if(s.air){
        attrs(refs.daylight,{opacity:1-smooth(span(time,2800,4900))});
        refs.world.setAttribute('transform',`translate(0 ${s.worldDrop})`);
        const recoil=Math.sin(span(time,LAUNCH,2250)*Math.PI)*12*k;
        refs.cannon.setAttribute('transform',`translate(${L.cx-500*k} ${L.ground-512*k+recoil})scale(${k} ${k*(1-recoil/(600*k))})`);
        refs.clouds.forEach((node,i)=>{const travel=(time-LAUNCH)*(.22+i*.07)*k;node.setAttribute('transform',move(+node.dataset.x,(+node.dataset.y+travel)%(L.h+280*k)-140*k,+node.dataset.scale));});
        refs.streaks.forEach((node,i)=>{
          const side=i%2?-1:1,x=L.cx+side*(L.w*.19+((i*73)%100)/100*L.w*.3),y=((time-LAUNCH)*(1.1+(i%3)*.2)+i*151)%(L.h+500)-500;
          attrs(node,{d:`M${x} ${y}v${110+i%4*85}`,opacity:(.2+(i%3)*.15)*(1-smooth(span(time,5300,5900)))});
        });
        const actor=refs.flyer;attrs(actor,{transform:`translate(${s.x} ${s.y})scale(${s.scale*s.sx} ${s.scale*s.sy})`,opacity:time<VANISH?1:0});
        refs['launch-limit'].setAttribute('height',L.mouth+s.worldDrop+30*k);
        refs['launch-mask'].setAttribute('clip-path',time<2450?'url(#mf-launch-clip)':'none');
        const burst=span(time,LAUNCH,3000);attrs(refs.billow,{opacity:(1-burst)**1.4});
        refs.blast.forEach((node,i)=>{const a=i*Math.PI*2/12,r=(1-(1-burst)**3)*135*k;node.setAttribute('transform',move(L.cx+Math.cos(a)*r,L.mouth+s.worldDrop+Math.sin(a)*r*.28,(.2+burst*1.2)*k));});
        // 足元に細い新しい煙、後方ほど膨らむ古い煙。飛行中ずっと生成する。
        const foot=s.y+154*s.scale*s.sy,tailOpacity=s.tail*smooth(span(time,2050,2240));
        attrs(refs.tail,{opacity:tailOpacity,'data-anchor-x':s.x,'data-anchor-y':foot});
        const unit=Math.max(s.scale,k*.035);
        attrs(refs['tail-core'],{d:`M${s.x} ${foot}q${3*unit} ${12*unit} 0 ${25*unit}`,'stroke-width':12*unit});
        const seconds=Math.max(0,(time-2050)/1000),count=Math.floor(Math.min(seconds,(VANISH-2050)/1000)/.036);
        refs.puffs.forEach((node,i)=>{const emitted=count-(refs.puffs.length-1-i),age=seconds-emitted*.036;
          if(emitted<0){node.setAttribute('opacity',0);return;}
          // 発生した時の大きさと位置を保つ。人物が小さくなっても、残った煙まで縮めない。
          const born=sample(2050+emitted*36,width,height),seed=Math.sin(emitted*2.17);
          const px=born.x+seed*age*18*k,py=born.y+154*born.scale*born.sy+(s.worldDrop-born.worldDrop)*.6+age*180*k;
          const size=born.scale*(.28+age*.4)+age*.36*k,turn=seed*22;
          attrs(node,{transform:`${move(px,py,size)}rotate(${turn})`,opacity:(1-smooth(span(age,1.15,1.72)))*smooth(span(age,0,.035))});
        });
        const tw=span(time,VANISH,6250),glint=Math.sin(tw*Math.PI);
        attrs(refs.twinkle,{opacity:time>=VANISH&&time<6400?Math.max(0,glint):0,transform:move(L.cx,L.h*.19,k*(.6+glint*.8))});
        attrs(refs['star-ring'],{r:20+tw*60,opacity:1-tw});attrs(refs.kira,{opacity:smooth(span(time,5650,5800))*(1-smooth(span(time,6250,6400)))});
      }
      if(s.phase==='result'){
        const u=smooth(span(time,6400,6610));refs['result-band'].setAttribute('transform',`translate(${(1-u)*-L.w*1.5} 0)`);
      }
    }
    // keepAudio: 最後まで見た時は、結果の音(負けのトロンボーン・勝ちのファンファーレ)を最後まで鳴らす(前は演出が終わる時に途中で切れた)
    function stop(keepAudio=false) {
      if(stopped)return;stopped=true;cancelAnimationFrame(frame);if(!keepAudio)audio.stop();
      window.removeEventListener('resize',resize);document.removeEventListener('visibilitychange',visibility);
      window.removeEventListener('keydown',key,true);el.removeEventListener('click',click);
      el.remove();
      for (const [node, value] of inertBefore) node.inert = value;
      inertBefore.clear();
      if(previousFocus?.isConnected && !document.hidden)previousFocus.focus({preventScroll:true});
    }
    function finish(reason){if(stopped)return;stop(reason==='complete');onEnd(reason);}
    function visibility(){if(document.hidden)finish('hidden');}
    function resize(){width=innerWidth;height=innerHeight;build();render(last);q('.mf-skip')?.focus({preventScroll:true});}
    function key(e){
      if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();finish('skip');return;}
      e.stopPropagation();
      if(e.key==='Tab'){e.preventDefault();q('.mf-skip')?.focus({preventScroll:true});}
    }
    function click(e){if(e.target.closest('.mf-skip')){e.preventDefault();e.stopPropagation();finish('skip');}}
    function tick(){
      if(stopped)return;
      if(!el.isConnected){finish('detached');return;}
      const elapsed=Math.max(0,(performance.now()-started)/speed);
      if(document.hidden){finish('hidden');return;}
      const paused=typeof window.__modalPaused==='function'&&window.__modalPaused();
      if(paused)audio.stop();
      while(nextCue<cues.length&&cues[nextCue][0]<=elapsed){
        const [at,sound]=cues[nextCue++];
        // タブ停止や遅延したフレームから古い音を一斉に再生しない。
        if(!paused&&elapsed-at<200)audio.play(sound);
      }
      render(Math.min(elapsed,DURATION));last=elapsed;
      if(elapsed>=DURATION){finish('complete');return;}
      frame=requestAnimationFrame(tick);
    }
    build();render(0);
    for (const node of document.body.children) {
      if (node instanceof HTMLElement && !['SCRIPT','STYLE','LINK'].includes(node.tagName)) {
        inertBefore.set(node,node.inert); node.inert=true;
      }
    }
    document.body.append(el);q('.mf-skip').focus({preventScroll:true});
    window.addEventListener('resize',resize);document.addEventListener('visibilitychange',visibility);
    window.addEventListener('keydown',key,true);el.addEventListener('click',click);
    // 最初のカットだけを表示してから時計を開始。DOM構築時間で顔アップを飛ばさない。
    started=performance.now();frame=requestAnimationFrame(tick);
    return {stop,element:el,get active(){return !stopped;}};
  }
  return Object.freeze({DURATION,layout,sample,play});
})();
