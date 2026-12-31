import { more } from './scenes2.js';
// 1 つの撮影台で全部のアイコンを撮る。u = 部品、返り値 = カメラ
export const TEX = {
  c: (r, s) => `card:${r}${s}`,
};
export function lib(T, P, X, tx) {
  const { THREE, V } = T, L = {};
  L.T = T; L.P = P; L.X = X; L.V = V;
  const eul = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')); L.eul = eul;
  L.put = (S, o, x, y, z, ry = 0, rx = 0, rz = 0, s = 1) => { const g = new THREE.Group(); g.add(o); g.position.set(x, y, z); g.quaternion.copy(eul(rx, ry, rz)); g.scale.setScalar(s); S.add(g); return g; };
  // 角の丸い札(厚みあり)。face = 絵の名前
  const uvfit = (g, w, d) => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + .5, .5 - p.getZ(i) / d); return g; };
  L.card = (face, w, d, { r = .06, h = .022, edge = '#f3eddd', rough = .42 } = {}) => {
    const g = new THREE.Group(), pts = T.rectPts(w, d); T.mesh(T.slab(pts, r * w, 0, h, h * .35), T.std({ color: edge, roughness: .6, fin: false }), { parent: g });
    const sh = new THREE.ShapeGeometry(new THREE.Shape(T.rounded(pts, r * w * .96, 8).map(([x, z]) => new THREE.Vector2(x * .992, -z * .992)))); sh.rotateX(-Math.PI / 2); uvfit(sh, w, d);
    const m = T.mesh(sh, T.phy({ map: tx(face), roughness: rough, clearcoat: .25, clearcoatRoughness: .35, fin: false }), { parent: g, cast: false }); m.position.y = h + .0015; return g; };
  L.slabTex = (face, w, d, h, body, { r = .1, bv = .06, base = null } = {}) => { const g = new THREE.Group(), pts = T.rectPts(w, d); if (base) { T.mesh(T.slab(pts, r, 0, h * .36, .02), T.phy({ color: base, roughness: .3, clearcoat: .4, fin: false }), { parent: g }); T.mesh(T.slab(pts, r, h * .34, h, bv), T.phy({ color: body, roughness: .22, clearcoat: .6, clearcoatRoughness: .12, fin: false }), { parent: g }); } else T.mesh(T.slab(pts, r, 0, h, bv), T.phy({ color: body, roughness: .25, clearcoat: .5, fin: false }), { parent: g });
    const f = T.flat(w * .86, d * .86); const m = T.mesh(f, T.std({ map: tx(face), transparent: true, roughness: .4, depthWrite: false, fin: false }), { parent: g, cast: false }); m.position.y = h + .002; return g; };
  const surf = (name, rep, o = {}, nrm) => { const q = { map: T.tex(name, { rep: [rep, rep], rot: o.rot || 0 }), roughness: o.rough ?? .9, color: o.color || '#fff', envMapIntensity: o.env ?? .6 }; if (nrm) { q.normalMap = T.tex(nrm, { color: false, rep: [rep, rep], rot: o.rot || 0 }); q.normalScale = new THREE.Vector2(o.n ?? .6, o.n ?? .6); } return T.std(q); };
  L.floor = (S, m, y = 0, s = 60) => S.add(T.mesh(T.flat(s, s), m, { cast: false, at: [0, y, 0] }));
  L.felt = (color) => surf('felt', 60 / 3.4, { color, n: .5, env: .4 }, 'felt-n'); L.cloth = (color, r = 60 / 2.4) => surf('cloth', r, { color, n: .8, env: .4 }, 'cloth-n'); L.wood = (n, color, r = 60 / 6, rot = 0) => surf(n, r, { color, rough: .5, rot }, n === 'oak' ? 'oak-n' : null);
  return L;
}
const cam = (at, pitch, yaw, dist, fov = 24) => ({ at, pitch, yaw, dist, fov });
export const ICONS = {
  shogi(S, L) { L.floor(S, L.T.std({ map: L.T.tex('kaya', { rep: [60 * .19, 60 * .19] }), color: '#f6e2bf', roughness: .46 }));
    S.add(L.T.drawn(12, 13, 150, (g) => { g.strokeStyle = '#1d140b'; g.lineWidth = .026; g.beginPath(); for (let i = -5; i <= 5; i++) { g.moveTo(i, -6); g.lineTo(i, 6); g.moveTo(-6, i * 1.09); g.lineTo(6, i * 1.09); } g.stroke(); })); S.children.at(-1).position.y = .003;
    const k = (n, x, z, a, r) => { const o = L.X.koma.koma(n), q = L.X.koma.rest(n === 15 ? 8 : n, x, 0, z, a, r); o.position.copy(q.p); o.quaternion.copy(q.q); S.add(o); };
    k(15, .5, .52, false, -.05); k(7, -.5, .56, false, .04); k(1, -.48, -.52, false, .03); k(6, .55, -.62, true, .05); k(5, 1.52, .55, false, .02); k(4, -1.5, .55, false, 0); k(1, 1.5, -.55, false, 0); k(1, -1.5, -.55, false, 0); return cam([.08, .1, .12], .92, -.16, 6.3); },
  chess(S, L) { const c = L.X.chess; c.init(); const t = (d) => { const a = []; for (let r = -6; r < 6; r++) for (let q = -6; q < 6; q++) if (((r + q) & 1) === d) a.push([q + .5, r + .5]); return L.P.tiles(a); };
    S.add(L.T.mesh(t(0), L.T.std({ map: L.T.tex('maple'), color: '#f6e8cf', roughness: .36 }), { cast: false })); S.add(L.T.mesh(t(1), L.T.std({ map: L.T.tex('walnut'), color: '#9d7560', roughness: .34 }), { cast: false }));
    const p = (v, x, z, r = 0) => L.put(S, c.piece(v), x, 0, z, r); p(6, .5, .5, .5); p(-2, -.5, .5, -1.75); p(-5, 1.5, -.5); p(1, -.5, 1.5); p(-1, -1.5, -.5); return cam([-.02, .5, .3], .56, .28, 6.6); },
  reversi(S, L) { S.add(L.T.mesh(L.T.flat(60, 60), L.T.std({ map: L.T.tex('felt', { rep: [19, 19] }), normalMap: L.T.tex('felt-n', { color: false, rep: [19, 19] }), color: '#12a350', roughness: .95, envMapIntensity: .4 }), { cast: false }));
    const d = L.T.drawn(12, 12, 150, (g) => { g.strokeStyle = '#06331a'; g.lineWidth = .036; g.beginPath(); for (let i = -5; i <= 5; i++) { g.moveTo(i, -6); g.lineTo(i, 6); g.moveTo(-6, i); g.lineTo(6, i); } g.stroke(); }); d.position.y = .002; S.add(d);
    const st = L.X.stones.rev(); const p = (w, x, z) => { const m = new L.T.THREE.Mesh(st.g, st.m); m.castShadow = m.receiveShadow = true; const g = L.put(S, m, x, st.h / 2, z); if (!w) m.rotation.x = Math.PI; }; p(1, -.5, -.5); p(0, .5, -.5); p(0, -.5, .5); p(1, .5, .5); p(0, 1.5, -.5); p(1, -1.5, .5); p(0, -.5, -1.5);
    const m = new L.T.THREE.Mesh(st.g, st.m); m.castShadow = true; return cam([.12, .1, .02], .86, -.3, 7.4); },
  go(S, L) { L.floor(S, L.T.std({ map: L.T.tex('kaya', { rep: [60 * .19, 60 * .19] }), color: '#f3d9ab', roughness: .46 }));
    const d = L.T.drawn(12, 12, 150, (g) => { g.strokeStyle = g.fillStyle = '#1d140b'; g.lineWidth = .028; g.beginPath(); for (let i = -5; i <= 5; i++) { g.moveTo(i, -6); g.lineTo(i, 6); g.moveTo(-6, i); g.lineTo(6, i); } g.stroke(); g.beginPath(); g.arc(1, 1, .09, 0, 7); g.fill(); }); d.position.y = .003; S.add(d);
    const G = L.P.stoneGeo(.485, .3, 48, 14), M = L.P.stoneMats(); for (const [w, x, z] of [[0, 0, 0], [1, 1, 0], [0, 0, 1], [1, 0, -1], [0, -1, 0], [1, -1, 1], [1, 2, 1], [0, 1, -1], [0, 1, 2], [1, -1, -1]]) S.add(L.T.mesh(G, M[w], { at: [x, .15, z] })); return cam([.3, .1, .2], .86, -.34, 7.6); },
  mahjong(S, L) { L.floor(S, L.felt('#1c7a4c')); const t = (n, x, y, z, ry = 0, rx = 0) => L.put(S, L.slabTex('mj:' + n, 1.0, 1.36, .82, '#fbf8ef', { base: '#e0912c', r: .09, bv: .07 }), x, y, z, ry, rx);
    t(31, -1.12, 0, .1, .14); t(32, 0, 0, -.06, -.03); t(33, 1.12, 0, .1, -.16); return cam([0, .3, .06], .84, .05, 9.0); },
  hearts(S, L) { L.floor(S, L.cloth('#4a6fb0')); const c = (f, x, z, r, y = 0) => L.put(S, L.card(f, 2.0, 2.8), x, y, z, r); c('card:QS', -.72, -.1, .22); c('card:KH', .15, -.22, -.02, .03); c('card:AH', .98, .12, -.26, .06); return cam([.1, 0, .06], 1.08, .04, 10.6); },
  poker(S, L) { L.floor(S, L.felt('#20804f')); ['TS', 'JS', 'QS', 'KS', 'AS'].forEach((f, i) => { const a = (i - 2) * -.2; L.put(S, L.card('card:' + f, 2, 2.8), Math.sin(-a) * 4.1, i * .026, 3.4 - Math.cos(a) * 4.1, a); });
    const chip = (x, z, n, col) => { for (let i = 0; i < n; i++) L.put(S, L.X.chip(col), x + Math.sin(i * 2.3) * .03, i * .155, z + Math.cos(i * 1.7) * .03, i * .7); }; chip(-.95, 1.75, 5, '#b52a27'); chip(.1, 2.05, 3, '#24539c'); chip(1.0, 1.7, 4, '#23252b'); return cam([.0, .1, .55], .84, 0, 11.2); },
  yacht(S, L) { L.floor(S, L.felt('#1f7d4d')); const k = L.X.dice.skin(); const d = (v, x, z, r, y = .5) => { const g = L.X.dice.die(k); g.quaternion.copy(L.eul(0, r, 0)).multiply(L.X.dice.upQ(v)); g.position.set(x, y, z); S.add(g); }; d(5, -.75, .55, .4); d(5, .62, .75, -.25); d(5, -.1, -.62, .1); d(5, 1.35, -.45, .7); d(5, -1.5, -.5, -.5); return cam([-.05, .3, .1], .8, -.1, 9.4); },
  skull(S, L) { L.floor(S, L.wood('oak', '#a07c62', 9)); const c = (f, x, z, r, y = 0, rx = 0) => { const g = new L.T.THREE.Group(), R = 1.25; L.T.mesh(L.T.lathe([[0, 0], [R - .02, 0], [R, .02], [R, .05], [R - .02, .07], [0, .07]], 64), L.T.std({ color: '#e6dabf', roughness: .8 }), { parent: g }); const q = new L.T.THREE.CircleGeometry(R * .995, 64); q.rotateX(-Math.PI / 2); L.T.mesh(q, L.T.std({ map: L.tx(f), roughness: .7, fin: false }), { parent: g, cast: false }).position.y = .072; return L.put(S, g, x, y, z, r, rx); }; c('sk:0', -.85, .35, .35); c('sk:1', .7, -.15, -.12, .075, .04); return cam([-.02, 0, .08], 1.0, 0, 10.6); },
  take6(S, L) { L.floor(S, L.cloth('#5b7ba6')); const c = (n, x, z, r, y = 0) => L.put(S, L.card('t6:' + n, 2, 2.82, { edge: '#e9dfc8' }), x, y, z, r); c(5, -.85, .1, .2); c(55, .72, .0, -.12, .03); return cam([-.02, 0, .02], 1.05, .03, 9.8); },
  hanafuda(S, L) { L.floor(S, L.cloth('#c03a35', 30)); const c = (n, x, z, r, y = 0) => L.put(S, L.card('hana:' + n, 1.55, 2.47, { edge: '#1a1a1e', h: .07, r: .05 }), x, y, z, r); c(8, -1.15, .1, .2); c(28, 0, -.12, .0, .07); c(0, 1.15, .12, -.2, .14); return cam([0, 0, .02], 1.05, 0, 9.9); },
  mine(S, L) { L.floor(S, L.T.std({ color: '#7d8890', roughness: .7, fin: false })); const g0 = L.T.slab(L.T.rectPts(.95, .95), .08, 0, .3, .07), up = L.T.phy({ color: '#aebcc6', roughness: .42, clearcoat: .25, fin: false }), dn = L.T.std({ color: '#dfe5e8', roughness: .8, fin: false });
    const G = [['', 'u', 'u', 'u'], [1, 2, 'f', 'u'], ['', 1, 3, 'u'], ['', '', 1, 'b']]; G.forEach((r, z) => r.forEach((v, x) => { const X = x - 1.5, Z = z - 1.5; if (v === 'u' || v === 'f') { S.add(L.T.mesh(g0, up, { at: [X, 0, Z] })); } else S.add(L.T.mesh(L.T.slab(L.T.rectPts(.97, .97), .03, 0, .05, .01), v === 'b' ? L.T.std({ color: '#d2463a', roughness: .8, fin: false }) : dn, { at: [X, 0, Z] })); if (typeof v === 'number') { const m = L.T.mesh(L.T.flat(.8, .8), L.T.std({ map: L.tx('num:' + v), transparent: true, roughness: .7, depthWrite: false, fin: false }), { cast: false, at: [X, .054, Z] }); S.add(m); }
      if (v === 'f') { S.add(L.T.mesh(L.T.lathe([[0, 0], [.2, 0], [.2, .05], [.05, .09], [.035, .1], [.035, 1.0], [0, 1.02]], 20), L.T.std({ color: '#2b2e33', roughness: .5, fin: false }), { at: [X - .1, .3, Z] })); const s = new L.T.THREE.Shape(); s.moveTo(0, 0); s.lineTo(.62, .24); s.lineTo(0, .48); const f = new L.T.THREE.ExtrudeGeometry(s, { depth: .04, bevelEnabled: true, bevelSize: .01, bevelThickness: .01, bevelSegments: 2 }); S.add(L.T.mesh(f, L.T.phy({ color: '#d8352b', roughness: .45, fin: false }), { at: [X - .09, .8, Z] })); }
      if (v === 'b') { const m = L.T.phy({ color: '#1d1f24', roughness: .3, clearcoat: .5, fin: false }); S.add(L.T.mesh(new L.T.THREE.SphereGeometry(.29, 32, 20), m, { at: [X, .33, Z] })); for (let i = 0; i < 8; i++) { const c = new L.T.THREE.CylinderGeometry(.04, .05, .2, 10); c.translate(0, .33, 0); const q = L.T.mesh(c, m); q.position.set(X, .33, Z); q.rotation.set(i < 6 ? Math.PI / 2 : 0, 0, 0); if (i < 6) q.quaternion.copy(L.eul(0, i * Math.PI / 3, 0)).multiply(L.eul(Math.PI / 2, 0, 0)); else if (i === 6) q.quaternion.identity(); S.add(q); } } })); return cam([.2, .15, .0], .95, -.22, 11); },
};

more(ICONS, cam);
