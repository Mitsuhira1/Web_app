/* 連動装置(js/)から、駅の配線図・信号機の表・進路表を作る。番号を手で写さないので、配線を直したら組み直すだけでよい */
"use strict";
const fs = require("fs"), path = require("path"), J = path.join(__dirname, "../../js/"), L = require(J + "layout.js"), World = require(J + "world.js");
const w = new World(L, { start: 36000, seed: 1, fault: 0 }), g = w.g, S = L.stations;
const win = { RS: {} }; new Function("window", fs.readFileSync(J + "draw.js", "utf8"))(win); const D = win.RS.draw;   // 図の計算だけを借りる
const KIND = { home: "場内", start: "出発", shunt: "入換", block: "閉塞" }, sigs = i => Object.keys(g.signals).filter(k => g.signals[k].st === i && g.signals[k].kind !== "block").map(k => g.signals[k]);
const pts = r => Object.keys(r.pts).map(p => [+p.slice(3), r.pts[p]]).sort((a, b) => a[0] - b[0]).map(q => q[1] === "N" ? String(q[0]) : `(${q[0]})`).join("　") || "—";
const label = x => x === "折返" ? "折返し線" : x;
/* 進路表の行: 信号機・名称・着点・開通方向・鎖錠の時分 */
exports.routes = i => { const o = []; sigs(i).sort((a, b) => a.dir === b.dir ? parseInt(a.no) - parseInt(b.no) : a.dir === "R" ? -1 : 1).forEach(s => { (g.routesOf[s.id] || []).forEach((k, n) => { const r = g.routes[k]; o.push([n ? "" : s.no, n ? "" : s.name, label(g.exits[r.exit].label), pts(r), n ? "" : (s.kind === "home" ? "接近" : "保留") + " " + s.lockT + " 秒"]); }); }); return o; };
exports.count = i => ({ sig: sigs(i).length, pt: Object.keys(w.il.pt).filter(k => k.startsWith(S[i].id)).length, rt: sigs(i).reduce((a, s) => a + (g.routesOf[s.id] || []).length, 0), tc: Object.keys(w.il.tc).filter(k => k.startsWith(S[i].id)).length });
exports.S = S; exports.w = w; exports.g = g;
exports.vmax = S.slice(0, 15).map((s, i) => Math.max(...Object.values(g.edges).filter(e => e.gap === i && e.tc).map(e => e.v)));
exports.blocks = S.slice(0, 15).map((s, i) => ["R", "L"].map(d => Object.values(g.edges).filter(e => e.gap === i && e.tc && (e.row ? "L" : "R") === d).length));
/* 配線図。太線=定位の開通方向、細線=反位側。丸=信号機 */
exports.map = i => {
  const s = L.shape[i], Wd = 640, side = 74, nu = s.w - s.pf[1] + s.pf[0], u = Math.min(27, (Wd - 2 * side - 110) / nu), pw = Math.min(190, Wd - 2 * side - nu * u), x0 = (Wd - nu * u - pw) / 2;
  const ys = Object.values(s.nodes).map(q => q[1]).concat(...(s.deco || []).map(d => d.map(q => q[1]))), y0 = Math.min(...ys), y1 = Math.max(...ys), R = 48, H = 44 + (y1 - y0) * R + 32, fx = D.scale(s, x0, u, pw), fy = y => 34 + (y - y0) * R, geo = D.station(w, i, fx, fy), P = new D.Placer(), o = [];
  const line = (p, c, wd, da) => { o.push(`<path d="${D.path(p)}" fill="none" stroke="${c}" stroke-width="${wd}"${da ? ` stroke-dasharray="${da}"` : ""}/>`); P.line(p); }, tx = (x, y, t, z = 10, a = "middle", b = 0) => o.push(`<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${z}" text-anchor="${a}"${b ? ' font-weight="700"' : ""}>${t}</text>`);
  (s.deco || []).forEach(p => line(p.map(q => [fx(q[0]), fy(q[1])]), "#999", 1, "4 3"));
  if (i > 0 ) [0, 1].forEach(y => line([[14, fy(y)], [fx(0), fy(y)]], "#000", 2.6)); [0, 1].forEach(y => line([[fx(s.w), fy(y)], [Wd - 14, fy(y)]], "#000", 2.6));
  const rev = new Set(); Object.values(g.ptAt).forEach(p => rev.add(p.R)); for (const k in geo) if (geo[k].length === 2 && Math.abs(geo[k][0][1] - geo[k][1][1]) > 1) rev.add(k); for (const k in geo) if (rev.has(k)) line(geo[k], "#000", 1.1); for (const k in geo) if (!rev.has(k)) line(geo[k], "#000", 2.6);
  if (i) { tx(14, fy(0) - 7, "大阪梅田方", 8.5, "start"); } tx(Wd - 14, fy(0) - 7, i === 15 ? "新開地方" : "神戸三宮方", 8.5, "end"); P.add(0, fy(0) - 18, 62, 14); P.add(Wd - 62, fy(0) - 18, 62, 14);
  // 番線の札
  Object.keys(g.edges).forEach(k => { const e = g.edges[k]; if (!geo[k] || !e.trk) return; const c = D.mid(geo[k]), t = e.trk === "折返" ? "折返" : e.trk + (e.yard !== undefined ? "号線(引込)" : "号線") + (e.nopf ? "(通過)" : ""), n = [...t].reduce((a, c) => a + (c > "~" ? 10 : 5.6), 0) + 10; o.push(`<rect x="${(c[0] - n / 2).toFixed(1)}" y="${(c[1] - 8).toFixed(1)}" width="${n}" height="16" fill="#fff" stroke="#000" stroke-width=".8"/>`); tx(c[0], c[1] + 3.8, t); P.add(c[0] - n / 2, c[1] - 8, n, 16); });
  // 信号機(同じ所の出発と入換は 1 つにまとめる)
  const m = {}, around = (x, y, n, h, m) => { const o = []; for (let a = -m; a <= m; a += 2) for (let b = -m; b <= m; b += 2) o.push([a * a + b * b, x - n / 2 + a, y - h / 2 + b]); return o.sort((p, q) => p[0] - q[0]).map(q => [q[1], q[2]]); }, put = (c, n, h, err) => { const p = P.put(c, n, h); if (!p) throw new Error(S[i].name + " 図の番号が入らない " + err); return p; }; sigs(i).forEach(q => (m[q.node + q.dir] = m[q.node + q.dir] || []).push(q));
  // 丸は進む向きの側に置く。線にかぶる時だけ、反対の側・柱を長く
  const posts = Object.values(m).map(q => { const n = g.nodes[q[0].node], x = fx(n.x), y = fy(n.y), r = q[0].dir === "R", d = r ? -1 : 1, f = r ? 1 : -1, cs = [], sz = 9; [15, 19, 12].forEach(h => [f, -f].forEach(e => cs.push([x + e * 9 - sz / 2, y + d * h - sz / 2]))); const c = P.put(cs, sz, sz); if (!c) throw new Error(S[i].name + " 図に入らない信号機 " + q[0].no); const cx = c[0] + sz / 2, yy = c[1] + sz / 2, e = cx > x ? 1 : -1; o.push(`<path d="M${x.toFixed(1)} ${(y + d * 2).toFixed(1)}V${yy.toFixed(1)}h${e * 5}" fill="none" stroke="#000" stroke-width=".9"/><circle cx="${cx.toFixed(1)}" cy="${yy.toFixed(1)}" r="3.6" fill="${q[0].kind === "shunt" ? "#fff" : "#000"}" stroke="#000" stroke-width=".9"/>`); P.add(Math.min(x, cx) - 1, yy - 4, 10, 8); return { q, x, yy, r: e > 0 }; });
  posts.forEach(({ q, x, yy, r }) => { const t = q.map(z => z.no).join("・"), n = t.length * 6.8 + (q.length > 1 ? 4 : 0); const p = put([[r ? x + 17 : x - 16.5 - n, yy - 6], [r ? x + 17 : x - 17 - n, yy - 9], [r ? x + 17 : x - 17 - n, yy - 3], ...around(x + (r ? 9 : -9), yy, n + 5, 11, 44)], n, 11, t); tx(p[0], p[1] + 9.3, t, 10, "start", 1); });
  // 転てつ器の番号(1 組の両端に付ける)
  L.points.forEach(p => { if (p.st !== i) return; let ok = 0; p.ends.forEach(e => { const n = g.nodes[e.node], q = P.put(around(fx(n.x), fy(n.y), 12, 10, 22), 12, 10); if (q) { ok++; tx(q[0] + 6, q[1] + 8.8, p.no, 9.5); } }); if (!ok) throw new Error(S[i].name + " 図に入らない転てつ器 " + p.no); });
  (s.tag || []).forEach(t => { const n = t[0].length * 9.5, x = fx(t[1]), y = fy(t[2]), q = put(around(x, y, n, 11, 60), n, 11, t[0]); tx(q[0], q[1] + 9.3, t[0], 9.5, "start"); });
  return `<svg viewBox="0 0 ${Wd} ${H.toFixed(0)}">${o.join("")}</svg>`;
};
/* 時間帯ごとの本数(その 1 時間に始発駅を出る本数) */
exports.freq = h => { const n = {}; w.trips.forEach(p => { if (p.type === "入換" || p.steps[0].dep === undefined || Math.floor(p.steps[0].dep / 3600) !== h) return; const k = p.type; n[k] = n[k] || [0, 0]; n[k][p.dir === "R" ? 0 : 1]++; }); return n; };
/* 競合表: 同時に設定できない進路(軌道回路を共に使う、または同じ転てつ器を反対に開通させる)に ● */
exports.matrix = i => {
  const R = []; sigs(i).sort((a, b) => a.dir === b.dir ? parseInt(a.no) - parseInt(b.no) : a.dir === "R" ? -1 : 1).forEach(s => (g.routesOf[s.id] || []).forEach(k => R.push({ r: g.routes[k], n: s.no, x: label(g.exits[g.routes[k].exit].label) })));
  const hit = (a, b) => a.r.tcs.some(t => b.r.tcs.includes(t)) || Object.keys(a.r.pts).some(p => b.r.pts[p] && b.r.pts[p] !== a.r.pts[p]);
  return `<table class="t mx"><colgroup><col style="width:7mm"><col style="width:33mm">${R.map(() => "<col>").join("")}</colgroup><tr><th></th><th>進路</th>${R.map((_, k) => `<th>${k + 1}</th>`).join("")}</tr>${R.map((a, k) => `<tr><td class="m">${k + 1}</td><td>${a.n} › ${a.x}</td>${R.map((b, j) => `<td class="${j === k ? "sf" : "m"}">${j !== k && hit(a, b) ? "●" : ""}</td>`).join("")}</tr>`).join("")}</table>`;
};
