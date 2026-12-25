const L=require('../js/layout.js'),g=require('../js/track.js')(L);
console.log('軌道回路',Object.keys(g.tcs).length,'信号機',Object.keys(g.signals).length,'転てつ器',L.points.length,'進路',Object.keys(g.routes).length);
L.stations.filter(s=>s.inter).forEach(s=>{console.log('\n'+s.name,L.points.filter(p=>p.st===s.i).map(p=>p.no+':'+p.ends.map(e=>e.node.slice(3)+e.stem+' N'+e.N.slice(3)+' R'+e.R.slice(3)).join('/')).join('  '));
Object.values(g.routes).filter(r=>r.st===s.i).forEach(r=>console.log('  '+r.id,g.signals[r.sig].name,'→',g.exits[r.exit].label,JSON.stringify(r.pts).replace(/"/g,''),r.tcs.join(' '),g.signals[r.sig].lockT))});
