'use strict';
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const context = {window: {}};
vm.createContext(context);
vm.runInContext(fs.readFileSync('web/pc-firebase/js/munage-scene.js','utf8'),context);
const {sample,DURATION} = context.window.MunageScene;
const sizes = [[1440,900],[1920,1080],[2560,1080],[390,844],[320,568],[768,1024],[844,390]];
let poses = 0;
for (const [w,h] of sizes) {
  for (let t=1940;t<=DURATION;t+=8) {
    const s=sample(t,w,h), L=s.layout, angle=s.rotation*Math.PI/180;
    assert.equal(s.rotation,0);assert.equal(s.x,L.cx);
    const corners=[[-132,-181],[132,-181],[-132,165],[132,165]];
    for(const [x,y] of corners) {
      const dx=x*s.scale*s.sx,dy=y*s.scale*s.sy;
      const px=s.x+dx*Math.cos(angle)-dy*Math.sin(angle),py=s.y+dx*Math.sin(angle)+dy*Math.cos(angle);
      assert(px>=-1&&px<=L.w+1,`${w}x${h} @${t}: character x ${px}`);
      assert(py>=-1&&py<=L.h+1,`${w}x${h} @${t}: character y ${py}`);
    }
    const same=sample(t,w,h);
    assert.deepEqual(s,same,'sampling must not depend on frame history');
    poses++;
  }
  assert(sample(4100,w,h).worldDrop > sample(4100,w,h).layout.h);
  assert.equal(sample(6200,w,h).scale,0);
  assert.equal(sample(6200,w,h).phase,'twinkle');
  for(let t=1940;t<DURATION;t+=16)assert.equal(sample(t,w,h).landed,false);
  // ポーズ切替点で位置・縮尺が飛ばず、秒間30/60/120フレームでも同じ時刻に同じ場所。
  for(const t of [850,1700,1940,2900,3500,5600,6100,6400]) {
    const a=sample(t-.01,w,h), b=sample(t+.01,w,h);
    assert(Math.hypot(a.x-b.x,a.y-b.y)<.2,`position discontinuity @${t}`);
    assert(Math.abs(a.scale-b.scale)<.001,`scale discontinuity @${t}`);
  }
  for (const fps of [30,60,120]) {
    for(const mark of [3000,4000,5000,6000]) {
      let t=0;for(let i=0;i<mark*fps/1000;i++)t+=1000/fps;
      const a=sample(t,w,h),b=sample(mark,w,h);
      assert(Math.hypot(a.x-b.x,a.y-b.y)<1e-7);
    }
  }
  assert.equal(sample(-1,w,h).time,0);assert.equal(sample(DURATION+100,w,h).time,DURATION);
}
console.log(`PASS: ${poses} full-body bounds, 7 aspect ratios, cut continuity, 30/60/120Hz equality, deterministic sampling`);
