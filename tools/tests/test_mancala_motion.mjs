// Verify visible stone transfers against actual matches, including laps, captures and the final sweep.
import assert from 'node:assert/strict';
import * as core from '../../web/pc-firebase/core/asobi-pc-core.mjs';
import {deal,planMove,pose,restPositions,restoreLayout} from '../../web/pc-firebase/js/boards/mancala-motion.mjs';

let moves=0,laps=0,captures=0,finishes=0;
for(const seeds of [3,4,5,6]){
  for(let trial=1;trial<=16;trial++){
    const h=core.newMatch('mancala','seeds='+seeds,String(trial),'0,1','normal');
    const read=()=>JSON.parse(core.viewJson(h,0));
    const history=[];
    let view=read(), layout=deal(view.board.pits), random=trial;
    while(!view.outcome){
      random=(Math.imul(random,1664525)+1013904223)>>>0;
      const mv=view.legal[random%view.legal.length];
      if(layout[mv].length>13)laps++;
      assert.ok(core.playMove(h,mv));view=read();
      const plan=planMove(layout,view.board);
      assert.ok(plan);
      const counts=plan.initial.slice();
      for(const {i,n} of plan.events)counts[i]=n;
      assert.deepEqual(counts,view.board.pits);
      layout=plan.pits;history.push(mv);
      if(moves%51===0)assert.deepEqual(restoreLayout(core,view.board,history),layout);
      const resting=restPositions(layout);
      assert.equal(new Set(layout.flat()).size,12*seeds);
      resting.forEach((p,id)=>{
        const end=pose(plan.origins[id],plan.paths[id],plan.duration);
        for(const axis of ['x','y','z'])assert.ok(Math.abs(end[axis]-p[axis])<1e-8);
      });
      if(view.board.captured)captures++;
      moves++;
    }
    finishes++;core.dropMatch(h);
  }
}
assert.ok(laps && captures && finishes===64);
console.log({moves,laps,captures,finishes});
