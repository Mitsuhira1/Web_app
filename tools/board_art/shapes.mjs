// 駒の形(ろくろで挽いた形・馬の頭など)
import { THREE, rr } from './scene.mjs';
// 断面(r, z)を順に書く。L = まっすぐ(角を立てる)、Q = 曲線
export function lathe(cmds, seg = 96) {
  const p = []; let c = [0, 0];
  const push = (r, z) => { const l = p[p.length - 1]; if (!l || Math.hypot(l.x - r, l.y - z) > 1e-5) p.push(new THREE.Vector2(Math.max(0, r), z)); };
  for (const [k, ...a] of cmds) {
    if (k === 'M') { c = a; push(...a); }
    else if (k === 'L') { const L = Math.hypot(a[0] - c[0], a[1] - c[1]), e = Math.min(.006 / (L || 1), .3); for (const t of [e, .5, 1 - e, 1]) push(c[0] + (a[0] - c[0]) * t, c[1] + (a[1] - c[1]) * t); c = a; }
    else { const [cr, cz, r, z] = a; for (let i = 1; i <= 14; i++) { const t = i / 14, u = 1 - t; push(u * u * c[0] + 2 * u * t * cr + t * t * r, u * u * c[1] + 2 * u * t * cz + t * t * z); } c = [r, z]; }
  }
  const g = new THREE.LatheGeometry(p, seg); g.rotateX(Math.PI / 2); return fixWinding(g);
}
// 断面の向きによらず、面を外向きにする
function fixWinding(g) { const n = g.attributes.normal, p = g.attributes.position; let s = 0; for (let i = 0; i < p.count; i++) s += p.getX(i) * n.getX(i) + p.getY(i) * n.getY(i); if (s < 0) { for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } } return g; }
const ball = (r, z, x = 0, y = 0) => { const g = new THREE.SphereGeometry(r, 40, 28); g.translate(x, y, z); return g; };
// 共通の台
const foot = (R) => [['M', 0, 0], ['L', R, 0], ['Q', R * 1.03, .035, R, .07], ['L', R * .93, .078], ['Q', R * .97, .125, R * .8, .155], ['L', R * .72, .162]];
export function chessGeos(kind) {
  if (kind === 'P') return [lathe([...foot(.3), ['Q', .115, .24, .088, .43], ['L', .165, .44], ['Q', .18, .458, .165, .476], ['L', .09, .488], ['L', 0, .5]]), ball(.137, .6)];
  if (kind === 'B') return [lathe([...foot(.33), ['Q', .125, .3, .096, .6], ['L', .185, .612], ['Q', .2, .632, .185, .652], ['L', .125, .662], ['Q', .152, .674, .125, .69], ['L', .098, .7], ['Q', .222, .8, .168, .935], ['Q', .122, 1.055, .034, 1.1], ['L', 0, 1.105]]), ball(.052, 1.135)];
  if (kind === 'Q') {
    const g = lathe([...foot(.365), ['Q', .15, .34, .108, .76], ['L', .205, .772], ['Q', .222, .794, .205, .816], ['L', .14, .826], ['Q', .165, .842, .14, .858], ['L', .108, .868], ['Q', .125, 1.0, .218, 1.125], ['L', .19, 1.128], ['Q', .1, 1.07, .06, 1.1], ['L', 0, 1.105]], 180);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, y); if (z > 1.03 && r > .15) { const k = Math.min(1, (z - 1.03) / .09); p.setZ(i, z - k * .062 * (1 - Math.pow(Math.abs(Math.cos(Math.atan2(y, x) * 4.5)), .55))); } }
    g.computeVertexNormals(); return [g, ball(.058, 1.15)];
  }
  if (kind === 'K') {
    const x = new THREE.Shape(); const a = .036, b = .066, h = .112, v = .16; x.moveTo(-b, -v); x.lineTo(b, -v); x.lineTo(a, -a); x.lineTo(h, -b); x.lineTo(h, b); x.lineTo(a, a); x.lineTo(b * .92, v); x.lineTo(-b * .92, v); x.lineTo(-a, a); x.lineTo(-h, b); x.lineTo(-h, -b); x.lineTo(-a, -a); x.closePath();
    const c = new THREE.ExtrudeGeometry(x, { depth: .05, bevelEnabled: true, bevelSize: .01, bevelThickness: .012, bevelSegments: 2 }); c.translate(0, 0, -.025); c.rotateX(Math.PI / 2); c.translate(0, 0, 1.395);
    return [lathe([...foot(.375), ['Q', .16, .36, .118, .82], ['L', .215, .832], ['Q', .232, .855, .215, .878], ['L', .15, .888], ['Q', .176, .905, .15, .922], ['L', .118, .932], ['Q', .13, 1.04, .212, 1.13], ['L', .2, 1.15], ['Q', .17, 1.21, .06, 1.225], ['L', .045, 1.25], ['L', 0, 1.255]]), c];
  }
  if (kind === 'R') {
    const out = [lathe([...foot(.335), ['Q', .2, .24, .175, .5], ['L', .225, .53], ['Q', .24, .548, .225, .566], ['L', .205, .575], ['L', .262, .64], ['L', .262, .75], ['L', .178, .75], ['L', .178, .7], ['L', 0, .7]])];
    for (let i = 0; i < 6; i++) { const s = new THREE.Shape(), a0 = i * Math.PI / 3 + .16 + Math.PI / 6, a1 = a0 + Math.PI / 3 - .32; s.absarc(0, 0, .262, a0, a1, false); s.absarc(0, 0, .178, a1, a0, true); const g = new THREE.ExtrudeGeometry(s, { depth: .1, bevelEnabled: false, curveSegments: 14 }); g.translate(0, 0, .75); out.push(g); }
    return out;
  }
  return [lathe([...foot(.335), ['Q', .235, .185, .235, .215], ['L', .2, .225], ['L', 0, .235]]), horse()];
}
// 馬の頭: 横から見た形をふくらませ、たてがみ・目・鼻・口・ほほを彫る
function horse() {
  const W = 400, H = 480, k = 4, cv = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); return x; };
  const path = () => { const p = new Path2D(); p.moveTo(22, 119); p.bezierCurveTo(22, 103, 29, 93, 39, 82); p.bezierCurveTo(46, 74, 48.5, 68, 47.5, 61); p.bezierCurveTo(42, 65, 37, 66.5, 32, 65.5); p.bezierCurveTo(28, 70, 23, 74, 17.5, 73); p.bezierCurveTo(12, 72, 8, 68.5, 8.3, 63); p.bezierCurveTo(8.7, 57, 13.5, 50, 18, 44); p.bezierCurveTo(21, 38, 23, 32, 28, 26); p.bezierCurveTo(29.5, 19, 30, 12, 33.5, 4.5); p.bezierCurveTo(38.5, 9, 42.5, 15, 43.5, 21); p.bezierCurveTo(58, 23, 73, 36, 80, 54); p.bezierCurveTo(86, 70, 85, 92, 81, 105); p.bezierCurveTo(80, 111, 79.5, 115, 79.5, 119); p.closePath(); return p; };
  const m = cv(); m.scale(k, k); m.fillStyle = '#fff'; m.fill(path()); const md = m.getImageData(0, 0, W, H).data;
  // 彫り(白 = へこみ)と、ふくらみ
  const d = cv(); d.scale(k, k); d.filter = 'blur(2.2px)'; d.strokeStyle = d.fillStyle = '#fff'; d.lineCap = 'round';
  const L = (w, ...q) => { d.lineWidth = w; d.beginPath(); d.moveTo(q[0], q[1]); if (q.length === 6) d.quadraticCurveTo(...q.slice(2)); else d.bezierCurveTo(...q.slice(2)); d.stroke(); };
  L(1.5, 46, 25, 58, 40, 60, 58); L(1.5, 60, 58, 63, 78, 57, 96);                       // たてがみの内側
  for (let i = 0; i < 7; i++) { const t = i / 6, x0 = 54 + 7 * Math.sin(t * 2.6), y0 = 32 + t * 58; L(1.3, x0, y0, x0 + 9, y0 + 1, x0 + 19 - t * 1, y0 + 9 + t * 4); }
  L(1.4, 10, 66.5, 16, 67.5, 22, 64); d.beginPath(); d.arc(13, 60.5, 1.7, 0, 7); d.fill(); // 口・鼻
  d.lineWidth = 1.3; d.beginPath(); d.ellipse(29.5, 38.5, 4, 2.9, -.5, 0, 7); d.stroke(); L(1.3, 33, 21, 36, 15, 34.5, 9);
  L(1.4, 43, 40, 49, 50, 43, 60); L(1.4, 22, 47, 25, 52, 24, 58);
  const dd = d.getImageData(0, 0, W, H).data;
  const e = cv(); e.scale(k, k); e.filter = 'blur(9px)'; e.fillStyle = '#fff'; e.beginPath(); e.ellipse(36, 53, 8, 10, .2, 0, 7); e.fill(); e.beginPath(); e.arc(29.6, 38.6, 2.6, 0, 7); e.fill(); const ed = e.getImageData(0, 0, W, H).data;
  const inside = (i) => md[i * 4 + 3] > 127;
  // ふちまでの距離(正確な距離変換)
  const INF = 1e9, edt = (test) => { const f = new Float64Array(W * H); for (let i = 0; i < W * H; i++) f[i] = test(i) ? INF : 0; const one = (n, get, set) => { const v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n); for (let q = 0; q < n; q++) g[q] = get(q); let j = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < n; q++) { let s; do { const r = v[j]; s = (g[q] + q * q - g[r] - r * r) / (2 * q - 2 * r); } while (s <= z[j] && --j > -1); j++; v[j] = q; z[j] = s; z[j + 1] = INF; } j = 0; for (let q = 0; q < n; q++) { while (z[j + 1] < q) j++; set(q, (q - v[j]) ** 2 + g[v[j]]); } }; for (let x = 0; x < W; x++) one(H, (y) => f[y * W + x], (y, r) => { f[y * W + x] = r; }); for (let y = 0; y < H; y++) { const o = new Float64Array(W); one(W, (x) => f[y * W + x], (x, r) => { o[x] = r; }); f.set(o, y * W); } return f; };
  const din = edt(inside), dout = edt((i) => !inside(i)), sd = new Float32Array(W * H); for (let i = 0; i < W * H; i++) sd[i] = inside(i) ? Math.sqrt(din[i]) - .5 : .5 - Math.sqrt(dout[i]);
  const S = .86 / 119 / k; // 高さ .86 にする
  const X = (x) => (x / k - 51) * S * k, Z = (y) => .2 + (119 - y / k) * S * k;
  const thick = (x, y) => { x = Math.max(0, Math.min(W - 1, x)); y = Math.max(0, Math.min(H - 1, y)); const i = (y | 0) * W + (x | 0), s = Math.max(0, sd[i]) * S, yy = y / k, T = .08 + .1 * Math.min(1, Math.max(0, (yy - 5) / 95)), D = .11, u = Math.min(1, s / D); return T * Math.sqrt(1 - (1 - u) ** 2) - dd[i * 4 + 3] / 255 * .026 * Math.min(1, s / .02) + ed[i * 4 + 3] / 255 * .026 * u; };
  const st = 2, pos = [], nor = [], vtx = (x, y, side) => { const t = Math.max(0, thick(x, y)), g = 2, gx = (thick(x + g, y) - thick(x - g, y)) / (2 * g * S), gz = -(thick(x, y + g) - thick(x, y - g)) / (2 * g * S); const l = Math.hypot(gx, gz, 1); return [[X(x), side * t, Z(y)], [-gx / l, side / l, -gz / l]]; };
  for (let y = 0; y + st < H; y += st) for (let x = 0; x + st < W; x += st) {
    const cs = [[x, y], [x + st, y], [x + st, y + st], [x, y + st]], v = cs.map(([a, b]) => sd[b * W + a]); if (v.every((q) => q <= 0)) continue;
    const poly = []; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; if (v[i] > 0) poly.push(cs[i]); if ((v[i] > 0) !== (v[j] > 0)) { const t = v[i] / (v[i] - v[j]); poly.push([cs[i][0] + (cs[j][0] - cs[i][0]) * t, cs[i][1] + (cs[j][1] - cs[i][1]) * t]); } }
    for (const side of [-1, 1]) for (let i = 1; i + 1 < poly.length; i++) { const tri = side < 0 ? [poly[0], poly[i + 1], poly[i]] : [poly[0], poly[i], poly[i + 1]]; for (const [a, b] of tri) { const [P, N] = vtx(a, b, side); pos.push(...P); nor.push(...N); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
}
export { ball, rr };
