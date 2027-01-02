/* ルドーの場面(2026-12-29 作り直し。「安っぽい」「プラスチック感を消す」の指摘): 絵を貼らず、全部を木の板の形で作る。
 * 盤 = 1 枚ずつ面取りした楓のマス、色の所は木目が透ける染め木、家は木目を合わせた 4 枚の板+のこぎり歯の輪+花の象嵌、枠は紫檀の玉ぶちに斜め縞の帯。駒はろくろ挽きの染め木(首とすそは生地のまま)。
 * マスの間 = 1、盤の上の面が y = 0。盤は、自分の色の家が左手前に来る向きに置く。駒は指でつまんで 1 マスずつ置きながら進め(ほかの駒は上を越える)、取られた駒は当てられて倒れ、拾われて家へ戻る(動きの計算は ludo-move.mjs)。
 * マスの並び・サイコロの記憶・名札は fix2.js の LUDO(平面の盤と同じ物)。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
import * as K from './t3-dice.mjs';
import * as M from './ludo-move.mjs';
const { THREE, V, ss } = T, SIM = K.sim, L = window.LUDO;
const FR = .66, TY = -.62, DYE = ['#a32d20', '#2f6f46', '#cf8e22', '#295c92'], DEEP = ['#741d14', '#1e4c30', '#925c14', '#1a3f69'], PAWN = ['#a3241a', '#1c6a3a', '#d98f16', '#1b5597'], PALE = ['#e9d6b0', '#dcc296', '#f0e2c4'];
const SM = T.phone(); // スマホでは駒が小さく写るので、丸みの分け方を粗くする(ふちのずれは 1 画素より小さい)
const DS = 1.16, BH = TY + .1; // サイコロの大きさ・鉢の底の高さ
// 鉢: 横長の画面は盤の右の手前、縦長は盤の手前
const bowlAt = (port) => (port ? V(0, BH, 7.5 + FR + 2.5) : V(7.5 + FR + 2.75, BH, 5.0)), bowlR = (port) => (port ? 1.85 : 2.15);
// ゴールの中で駒が立つ場所
const GOAL = (slot, i) => { const [d, o] = M.GOAL[i]; return [[-d, o], [o, -d], [d, o], [o, d]][slot]; };
/** 木のかたまりから挽いた物の木目: 芯は少し離れた所にあり、年輪の層が胴を縦に通る */
const turned = (g, k = 1) => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, Math.hypot(p.getX(i) + .52, p.getZ(i) + .3) * 1.5 * k, p.getY(i) * .34 * k + p.getX(i) * .12); return g; };
/** 上から見た木目: k = 細かさ、rot = 横向き */
const grain = (g, k, ox = 0, oy = 0, rot = false) => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i) + p.getY(i) * .4, z = p.getZ(i); u.setXY(i, (rot ? z : x) * k + ox, (rot ? x : z) * k + oy); } return g; };
let BODY = null;
/** 駒: 胴と頭 = 染め木、すその輪と首の輪 = 生地のまま */
function pawnGeo() {
  if (BODY) return BODY; const y = .862, r = .205, head = [], hn = SM ? 9 : 16; for (let i = 0; i <= hn; i++) { const a = -Math.PI * .33 + (Math.PI * .83) * i / hn; head.push([Math.cos(a) * r, y + Math.sin(a) * r * .97]); }
  const foot = [[0, 0], [.285, 0, 'c'], [.325, .014], [.345, .05], [.34, .09], [.318, .118, 'c']], waist = [[.296, .172, 'c'], [.292, .19], [.262, .225], [.21, .3], [.172, .4], [.148, .5], [.136, .585, 'c']];
  const G = (l) => turned(T.lathe(T.curve(l, SM ? 2 : 5), SM ? 22 : 36)), body = T.merge([G(foot), G(waist), turned(T.lathe(head, SM ? 22 : 36))]), ring = T.merge([G([[.318, .118, 'c'], [.327, .13], [.322, .156], [.296, .172, 'c']]), G([[.136, .585, 'c'], [.186, .596], [.206, .628], [.19, .662], [.12, .682, 'c']])]);
  return (BODY = { body, ring });
}
const pawn = (t, slot) => { const g = new THREE.Group(), q = pawnGeo(); T.mesh(q.body, t.pm[slot], { parent: g }); T.mesh(q.ring, t.pm.ring, { parent: g }); return g; };

/** 盤。色ごと・木ごとに形を 1 つにまとめて、描く回数を減らす */
function board(g) {
  const lots = {}, put = (k, ...l) => (lots[k] = lots[k] || []).push(...l), at = ([x, y]) => [x - 7.5, y - 7.5], arc = (r, a0, a1, n, cx, cz) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; }), ring = (r, cx, cz, n = 72) => arc(r, 0, Math.PI * 2, n, cx, cz).slice(0, -1), H = Math.PI / 2;
  // ---- マス: 角を面取りした板。となりどうしは木目の向きを変える
  const tile = (key, [x, y], n) => { const q = grain(T.loft(T.rounded(T.rectPts(.955, .955), .03, 2), [{ y: -.05, d: 0 }, { y: -.022, d: 0 }, { y: -.007, d: .007, a: .7 }, { y: 0, d: .024, a: 1.57 }]), .28, T.rnd(n * 3 + 1), T.rnd(n * 5 + 2), (Math.round(x + y) & 1) === 1); q.translate(x - 7 , 0, y - 7); put(key, q); };
  L.RING.forEach((c, i) => { const s = [0, 13, 26, 39].indexOf(i); tile(s >= 0 ? 'dye' + s : 'pale' + (T.rnd(i * 7 + 3) * 3 | 0), c, i); if (L.SAFE.has(i)) { const [a, b] = P.star(.375, { y: .0012, at: [c[0] - 7, c[1] - 7] }); const lt = s >= 0 && s !== 2; put(lt ? 'starA' : 'starB', a); put(lt ? 'starC' : 'starD', b); } });
  for (let k = 0; k < 4; k++) for (let i = 0; i < 5; i++) tile('dye' + k, L.HOMEC[k](i), 60 + k * 9 + i);
  // ゴールの道へ曲がる所の矢印(軸で明るい側と暗い側に分ける)
  for (let k = 0; k < 4; k++) { const [x, y] = L.RING[(k * 13 + 50) % 52], c = Math.cos(k * H), s = Math.sin(k * H), r = (l) => l.map(([u, v]) => [x - 7 + u * c - v * s, y - 7 + u * s + v * c]); put('edge', P.plate(r([[.4, 0], [-.075, -.365], [-.01, -.115], [-.36, -.085], [-.36, .085], [-.01, .115], [-.075, .365]]), { y: .0012, uvs: .5 })); for (const q of [1, -1]) { const m = [r([[.34, 0], [-.04, -.3 * q], [.03, -.085 * q], [-.33, -.05 * q], [-.33, 0]])]; put((q > 0 ? 'inA' : 'inB') + k, P.plate(m[0], { y: .0024, uvs: .5, rot: k * H, off: [.3 * k, .2] })); } }
  // ---- 家
  for (let k = 0; k < 4; k++) {
    const [cx, cz] = at(L.YARD[k]).map((v) => v + 3), E = 2.985, F = 2.735, S = .045, R = 2.63, W = 2.4, corner = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    corner.forEach(([a, b], i) => { const [c, d] = corner[(i + 1) % 4]; put('deep' + k, P.plate([[cx + a * E, cz + b * E], [cx + c * E, cz + d * E], [cx + c * F, cz + d * F], [cx + a * F, cz + b * F]], { uvs: .3, rot: i * H + H, off: [.21 * i, .4] })); });
    put('line', P.strip(corner.map(([a, b]) => [cx + a * F, cz + b * F]), corner.map(([a, b]) => [cx + a * (F - S), cz + b * (F - S)])));
    for (let q = 0; q < 4; q++) { // 4 枚の板。木目は、となりと鏡に写したように合わせる
      const a0 = q * H, f = F - S, [ux, uz] = [[1, 1], [-1, 1], [-1, -1], [1, -1]][q], pt = [[Math.cos(a0) * f, Math.sin(a0) * f], [ux * f, uz * f], [Math.cos(a0 + H) * f, Math.sin(a0 + H) * f]].map(([x, z]) => [cx + x, cz + z]), rot = (q & 1 ? -1 : 1) * Math.PI / 4;
      put('dye' + k, P.plate([...pt, ...arc(R, a0 + H, a0, 20, cx, cz)], { uvs: .2, rot, off: [.13 * k + .1, .37 * k] })); put('pale0', P.plate([[cx, cz], ...arc(W - .045, a0, a0 + H, 20, cx, cz)], { uvs: .24, rot, off: [.5 + .11 * k, .21 * k] }));
      // すみの葉
      const dx = ux * Math.SQRT1_2, dz = uz * Math.SQRT1_2, leaf = (o, l, w, t) => { const c = Math.cos(t), s = Math.sin(t), X = dx * c - dz * s, Z = dx * s + dz * c, bx = cx + dx * o, bz = cz + dz * o, side = (m) => { const l0 = []; for (let i = 0; i <= 8; i++) { const v = i / 8; l0.push([bx + X * l * v - Z * m * w * Math.sin(Math.PI * Math.pow(v, .8)), bz + Z * l * v + X * m * w * Math.sin(Math.PI * Math.pow(v, .8))]); } return l0; }; return [side(1), side(-1)]; };
      for (const [o, l, w, t] of [[2.79, .8, .105, 0], [2.8, .56, .085, .72], [2.8, .56, .085, -.72]]) { const [a, b] = leaf(o, l, w, t); put(k === 2 ? 'starB' : 'starA', P.plate(a, { y: .0012, uvs: .7, rot: a0 })); put(k === 2 ? 'starD' : 'starC', P.plate(b, { y: .0012, uvs: .7, rot: a0 })); }
    }
    put('dark', P.strip(ring(R, cx, cz), ring(R - .04, cx, cz)), P.strip(ring(W, cx, cz), ring(W - .045, cx, cz)));
    const N = 44, r0 = R - .04, saw = (i, r) => [cx + Math.cos(i / N * Math.PI * 2) * r, cz + Math.sin(i / N * Math.PI * 2) * r]; for (let i = 0; i < N; i++) { put('deep' + k, P.inlay([[saw(i, r0), saw(i + 1, r0), saw(i + .5, W)]], { uvs: .6 })); put('line', P.inlay([[saw(i + .5, W), saw(i + 1, r0), saw(i + 1.5, W)]], { uvs: .6 })); }
    // 花: 8 枚の花びらを、明るい側と暗い側に分ける
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, l = i & 1 ? .8 : 1.12, w = i & 1 ? .15 : .2, c = Math.cos(a), s = Math.sin(a); for (const m of [1, -1]) { const q = []; for (let j = 0; j <= 10; j++) { const v = j / 10, h = m * w * Math.sin(Math.PI * Math.pow(v, 1.25)); q.push([cx + c * (.12 + l * v) - s * h, cz + s * (.12 + l * v) + c * h]); } put((m > 0 ? 'inA' : 'inB') + k, P.plate(q, { y: .0012, uvs: .6, rot: a + H })); } }
    put('starD', P.inlay([ring(.15, cx, cz, 28)], { y: .0012, uvs: .9 })); put('starA', P.inlay([ring(.085, cx, cz, 24)], { y: .0024, uvs: .9 }));
  }
  // ---- ゴール: 4 色の三角を 2 枚ずつ、駒の立つ丸、真ん中の星
  const c = 1.478, m = 1.44, cor = [[-c, c], [-c, -c], [c, -c], [c, c]]; for (let k = 0; k < 4; k++) { const A = cor[k], B = cor[(k + 1) % 4], M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]; put('dye' + k, P.plate([A, M, [0, 0]], { y: 0, uvs: .3, rot: k * H + .5 })); put('deep' + k, P.plate([M, B, [0, 0]], { y: 0, uvs: .3, rot: k * H - .5 })); for (let i = 0; i < 3; i++) { const [x, z] = GOAL(k, i); put('line', P.inlay([ring(.265, x, z, 30)], { y: .0012, uvs: .7 })); put('inB' + k, P.inlay([ring(.24, x, z, 30)], { y: .0024, uvs: .7 })); } }
  for (const [a, b] of [[cor[0], cor[2]], [cor[1], cor[3]]]) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l * .026, nz = (b[0] - a[0]) / l * .026; put('line', P.inlay([[[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]]], { y: .0012, uvs: .5 })); }
  const sqr = (r) => [[-r, -r], [r, -r], [r, r], [-r, r]]; put('line', P.strip(sqr(c), sqr(m), { y: .0012 })); put('dark', P.inlay([ring(.5, 0, 0, 48)], { y: .0024, uvs: .5 })); put('starA', P.inlay([ring(.465, 0, 0, 48)], { y: .0036, uvs: .5 })); { const [a, b] = P.star(.43, { y: .0048 }); put('dark', a); put('starD', b); }
  // ---- 枠の帯: 斜めの縞(楓と黒檀)を、細い線ではさむ
  const b0 = 7.5 + .092, b1 = 7.5 + .268, n = 63, turn4 = (e, x, z) => [[x, z], [-z, x], [-x, -z], [z, -x]][e]; for (let e = 0; e < 4; e++) for (let i = 0; i < n; i++) { const w = (b0 * 2) / n, x = -b0 + i * w, sl = w * .62, k = (u) => Math.max(-b0, Math.min(b0, u)); put(i & 1 ? 'dark' : 'line', P.inlay([[[k(x - sl), -b0], [k(x + w - sl), -b0], [k(x + w + sl), -b1], [k(x + sl), -b1]].map(([u, v]) => turn4(e, u, v))], { y: .0212, uvs: .7 })); }
  for (let e = 0; e < 4; e++) { const q = [[b0, -b0], [b1, -b0], [b1, -b1], [b0, -b1]].map(([u, v]) => turn4(e, u, v)); put('dark', P.inlay([q], { y: .0224, uvs: .7 })); const o = (b0 + b1) / 2, r = .062, [x, z] = turn4(e, o, -o); put('starA', P.inlay([[[x - r, z], [x, z - r], [x + r, z], [x, z + r]]], { y: .0236, uvs: .7 })); }
  put('line', P.strip(sqr(b0), sqr(b0 - .028), { y: .0212 }), P.strip(sqr(b1 + .028), sqr(b1), { y: .0212 }));
  return lots;
}
const def = {
  name: 'ludo', phone: 1536, ink: ['#2b2118', '#463721'], bg: '#f2e8d4', light: { at: [-8, 16, -6.5], key: 2.35, color: '#fff4e2', fill: .62, ground: '#c4a677', env: .5, span: 13, soft: 2.6 },
  need() { for (const k of ['walnut', 'maple', 'rosewood', 'leather']) T.tex(k); T.tex('leather-n', { color: false }); },
  build(sc) {
    BODY = null; P.ground(sc, TY, 'linen', '#f2e8d4'); const wood = (n, rep, color, o = {}) => T.phy(Object.assign({ map: T.tex(n, { rep: [rep, rep] }), color, roughness: .42, clearcoat: .35, clearcoatRoughness: .25 }, o)), dye = (c, o) => P.dyed(c, Object.assign({ map: T.tex('maple', { rep: [1, 1] }) }, o));
    const g = sc.brd = new THREE.Group(); sc.add(g); const M = { line: P.lay(wood('maple', 1, '#fff0d2')), dark: P.lay(wood('walnut', 1, '#4a3226'), 2), edge: P.lay(wood('walnut', 1, '#4a3226')), starA: P.lay(wood('maple', 1, '#fff2d8'), 3), starC: P.lay(wood('maple', 1, '#d9b98c'), 3), starB: P.lay(wood('walnut', 1, '#a87856'), 3), starD: P.lay(wood('walnut', 1, '#6e4a36'), 3) };
    PALE.forEach((c, i) => { M['pale' + i] = dye(c, { grain: 1.3 }); }); for (let k = 0; k < 4; k++) { M['dye' + k] = dye(DYE[k]); M['deep' + k] = dye(DEEP[k]); M['inA' + k] = P.lay(dye(DYE[k]), 2); M['inB' + k] = P.lay(dye(DEEP[k]), 2); }
    g.add(T.mesh(grain(T.flat(15.04, 15.04), .16), wood('walnut', 1, '#3d291f'), { at: [0, -.045, 0], cast: false })); for (const [k, l] of Object.entries(board(g))) g.add(T.mesh(T.merge(l), M[k], { cast: false }));
    g.add(T.mesh(P.moulding(15, 15, [[0, -.05], [0, .012], [.012, .028], [.036, .032], [.056, .02, 1], [.304, .02, 1], [.316, .038], [.346, .05], [.38, .046], [.404, .022, 1], [.412, .002, 1], [.45, -.006], [.52, -.05], [.575, -.13], [.6, -.24, 1], [.62, -.25, 1], [.655, -.275], [.66, -.31], [.66, TY + .1], [.62, TY + .02, 1], [.6, TY]], { r0: .04, r1: .42, seg: 10, uvs: .13 }), wood('rosewood', 1, '#dcb098')));
    // 家の、駒を立てる丸い台: 挽き物の輪と、木口の底
    const dish = T.lathe(T.curve([[.505, 0], [.503, .02], [.488, .042], [.462, .05], [.436, .04], [.424, .018], [.418, .003, 'c']], SM ? 2 : 3), SM ? 28 : 44), plug = T.lathe([[.42, .003], [0, .003]], SM ? 28 : 40), rims = [], plugs = []; { const n = plug.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); }
    for (let k = 0; k < 4; k++) for (let t = 0; t < 4; t++) { const [x, y] = L.BASEP(k, t), a = grain(dish.clone(), .4, T.rnd(t + k * 4), .3), b = grain(plug.clone(), .8, .5 + T.rnd(k * 4 + t) * .3, .5 + T.rnd(k * 4 + t + 40) * .3); a.translate(x - 7.5, 0, y - 7.5); b.translate(x - 7.5, 0, y - 7.5); rims.push(a); plugs.push(b); } g.add(T.mesh(T.merge(rims), wood('walnut', 1, '#8a5f48'))); g.add(T.mesh(T.merge(plugs), T.phy({ map: T.tex('endgrain'), color: '#cfa67c', roughness: .6 }), { cast: false }));
    sc.pm = PAWN.map((c) => dye(c, { grain: 3.4, roughness: .5, clearcoat: .6, clearcoatRoughness: .3 })); sc.pm.ring = wood('maple', 1, '#ffeccb');
    // サイコロの鉢: 挽き物に象嵌の帯、底は革
    const lea = T.phy({ map: T.tex('leather', { rep: [1, 1] }), normalMap: T.tex('leather-n', { color: false, rep: [1, 1] }), normalScale: new THREE.Vector2(.5, .5), color: '#6b3a26', roughness: .6, clearcoat: .12, clearcoatRoughness: .5 }), wal = wood('walnut', 1, '#b98a6a'), pale = P.lay(wood('maple', 1, '#fff0d2')), dk = P.lay(wood('walnut', 1, '#4a3226'), 2);
    const bowl = (R) => { const b = new THREE.Group(); T.mesh(grain(T.lathe(T.curve([[R - .4, -.1], [R + .06, -.1, 'c'], [R + .16, -.07], [R + .29, .12], [R + .33, .36], [R + .31, .56, 'c'], [R + .3, .6], [R + .24, .66], [R + .2, .67, 'c'], [R + .04, .67, 'c'], [R - .01, .65], [R - .03, .58], [R - .005, .3], [R - .08, .02], [R - .12, .004, 'c']], SM ? 3 : 4), SM ? 52 : 84), .2, .2, .4), wal, { parent: b });
      const q = [[], []], N = 56; for (let i = 0; i < N; i++) { const a = (u, r) => [Math.cos((i + u) / N * Math.PI * 2) * r, Math.sin((i + u) / N * Math.PI * 2) * r]; q[i & 1].push([a(0, R + .065), a(1, R + .065), a(1.5, R + .175), a(.5, R + .175)]); } T.mesh(P.inlay(q[0], { y: .6712, uvs: .6 }), pale, { parent: b, cast: false }); T.mesh(P.inlay(q[1], { y: .6712, uvs: .6 }), dk, { parent: b, cast: false });
      const f = grain(T.lathe([[R - .1, .003], [0, .003]], 56), .55), n = f.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); T.mesh(f, lea, { parent: b, cast: false }); sc.add(b); return b; };
    sc.bowls = [false, true].map((p) => { const b = bowl(bowlR(p)); b.position.copy(bowlAt(p)); return b; });
    sc.men = new THREE.Group(); sc.root.add(sc.men);
    sc.die = sc.piece(K.die(K.skin()), 'die', { foot: 1.45, blobOp: .5 }); sc.die.rest = DS / 2; sc.die.floor = BH;
  },
  /** 1 台を渡して遊ぶ時、手番が変わったら、盤を駒ごと回して次の人の前へ */
  tick(t, now) {
    const q = t.spin; if (!q) return false; const u = Math.max(0, Math.min(1, (now - q.t0) / q.dur)), a = q.a * (1 - ss(0, 1, u)); t.men.rotation.y = a; t.brd.rotation.y = q.to + a;
    // 盤の角が通る間、鉢は中のサイコロごと脇へよける
    const c = bowlAt(t.port), d = q.away * ss(q.t0 - q.lead, q.t0 + q.dur * .16, now) * (1 - ss(q.t0 + q.dur * .84, q.t0 + q.dur + q.lead, now)), b = t.bowls[t.port ? 1 : 0]; b.position.copy(c); b.position[t.port ? 'z' : 'x'] += d; t.die.g.position[t.port ? 'z' : 'x'] = q.die + d; t.ground(t.die);
    if (now >= q.t0 + q.dur + q.lead) { t.spin = null; return false; } return true;
  },
  view({ port }) { const e = 7.5 + FR, h = 1.0; if (port) { const b = bowlAt(true), r = bowlR(true) + .3; return { pitch: 1.08, fov: 16, pts: [[-e, 0, -e], [e, 0, -e], [-e, TY, e], [e, TY, e], [-6, h, -6], [6, h, -6], [-r, BH, b.z + r], [r, BH, b.z + r]], pad: [.004, .006, .004, .006], key: 'p' }; } const b = bowlAt(false), r = bowlR(false) + .34; return { pitch: 1.0, fov: 16, pts: [[-e, 0, -e], [e, 0, -e], [-e, TY, e], [e, TY, e], [-6, h, -6], [6, h, -6], [b.x + r, BH, b.z], [b.x + r * .7, BH, b.z + r * .7]], pad: [.004, .01, .008, .01], key: 'h' }; },
  cell(ray, t, on, cx, cy) { let p = on(cx, cy, BH + .3); const c = bowlAt(t.port); if (p && Math.hypot(p.x - c.x, p.z - c.z) < bowlR(t.port) + .3) return 'roll1'; p = on(cx, cy, .3); if (!p) return null; let k = null, bd = .62; for (const q of t.pawns || []) if (q.can) { const d = Math.hypot(p.x - q.g.position.x, p.z - q.g.position.z); if (d < bd) { bd = d; k = q.cell; } } return k; },
  hover(k, t) { if (k === 'roll1') { const d = t.die.g.position; return T.mark('hover', V(d.x, BH + .012, d.z), { shape: 'spot', r: 1.0 }); } const q = t.pawns.find((x) => x.cell === k); if (!q || !q.can) return null; const g = new THREE.Group(), to = t.spot(q.k, q.t, q.pos < 0 ? 0 : q.pos + t.b.die); g.add(T.mark('hover', V(q.g.position.x, .02 + q.home.floor, q.g.position.z), { shape: 'spot', r: .5 })); const m = P.ghost(pawnGeo().body, t.pm[t.b.slots[q.k]], 'ludo' + t.b.slots[q.k]); m.position.copy(to.p); m.scale.setScalar(to.s); g.add(m); g.add(T.mark('can', V(to.p.x, .012, to.p.z), { shape: 'spot', r: .46 })); return g; },
};
/** 指でつまんで、次のマスへ: 進む方へかしいで上がり、起きながら置く。木の駒なので、縮んだり伸びたりはしない */
const carry = (h, tall) => { const ax = V(0, 0, 0), q = new THREE.Quaternion(); return (u, p, a, b) => { const g = p.g, k = M.step(u, h, tall); g.visible = true; g.position.lerpVectors(a.p, b.p, k.e); g.position.y = a.p.y + (b.p.y - a.p.y) * k.e + k.y; g.scale.setScalar(a.s + ((b.s ?? 1) - a.s) * k.e); ax.set(b.p.z - a.p.z, 0, a.p.x - b.p.x); g.quaternion.copy(T.Q0); if (k.lean && ax.lengthSq() > 1e-6) g.quaternion.copy(q.setFromAxisAngle(ax.normalize(), k.lean)); }; };
/** となりの駒が入って来る・出て行く時に、指で寄せる */
const nudge = (u, p, a, b) => { const k = ss(0, 1, u); p.g.position.lerpVectors(a.p, b.p, k); p.g.scale.setScalar(a.s + ((b.s ?? 1) - a.s) * k); };
/** 始めに、家の丸い台へ立てる: 手が盤の外から来て、真上から下ろす */
const lower = (u, p, a, b) => { const g = p.g, e = 1 - Math.pow(1 - Math.min(1, u / .74), 2.4), d = ss(.42, 1, u); g.visible = true; g.position.set(a.p.x + (b.p.x - a.p.x) * e, a.p.y + (b.p.y - a.p.y) * d, a.p.z + (b.p.z - a.p.z) * e); g.quaternion.copy(T.Q0); g.scale.setScalar(1); };
const wait = () => new Promise(requestAnimationFrame), cutOn = () => typeof S !== 'undefined' && S.set.cutin && !S.set.reduce; // 「対局開始」の帯が消えてから並べる
/** 着いた後: 底の縁を支えに、行き過ぎて傾き、揺れが小さくなって立つ。dx・dz = 進んで来た向き */
const rock = (dx, dz, A = .11) => { const l = Math.hypot(dx, dz) || 1, ax = V(dz / l, 0, -dx / l), q = new THREE.Quaternion(); return (u, p, a, b) => { const g = p.g, s = b.s ?? 1, t = u < 1 ? A * Math.sin(Math.PI * 3 * u) * Math.pow(1 - u, 1.7) : 0, r = .33 * s; q.setFromAxisAngle(ax, t); g.quaternion.copy(q); g.scale.setScalar(s); const c = Math.sign(t) * r * (1 - Math.cos(t)); g.position.set(b.p.x + dx / l * c, b.p.y + r * Math.abs(Math.sin(t)), b.p.z + dz / l * c); }; };

export function render(b, A) {
  const t = T.show(def, A); if (!t) return false; const port = t.port, st = t.state && t.state.h === A.handle && t.state.port === port ? t.state : null, sp = A.speed, now = performance.now(), human = A.view.human, legal = new Set(human ? A.view.legal : []), turn = A.view.toMove;
  const held = { p: t.die.g.position.clone(), q: t.die.g.quaternion.clone() }, setting = !!(st && t.pawns && t.setEnd > now && !A.reduce && b.last === 0); if (t.stop) t.stop(); if (!setting) t.finish(); L.strip(b, A);
  // もう一度: 前の対局の駒を、それぞれの人が拾って自分の家へ戻す
  const sig = b.slots.join(), re = !st && t.state && t.pawns && t.state.port === port && t.sig === sig && !A.view.moves && !A.reduce && !document.hidden && !window.__DEMO__ && t.dealt !== A.handle ? t.state : null; if (re) t.kept = { h: A.handle, val: re.val, rest: re.rest }; // 始めに並べている間に振ったら、並べる方は続ける
  t.b = b; t.bowls.forEach((q, i) => { q.visible = !!i === port; q.position.copy(bowlAt(!!i)); });
  // 自分の色の家を左手前に
  const mine = A.mySeat >= 0 && A.mySeat < b.n ? b.slots[A.mySeat] : b.slots[0], rot = (3 - mine + 4) % 4; const face = -rot * Math.PI / 2; t.spin = null; t.men.rotation.y = 0; t.brd.rotation.y = face; const turnXZ = (x, z) => { for (let i = 0; i < rot; i++) [x, z] = [-z, x]; return [x, z]; };
  // 駒の場所。同じマスに何本もある時は、寄せて並べる
  const crowd = new Map(), idOf = (k, p) => (p < 0 ? null : p >= 56 ? null : L.xyOf(p, b.slots[k], 0).join()); for (let k = 0; k < b.n; k++) for (let i = 0; i < 4; i++) { const id = idOf(k, b.pos[k][i]); if (id) { if (!crowd.has(id)) crowd.set(id, []); crowd.get(id).push(k + '-' + i); } }
  const spot = (k, i, p, list) => { const slot = b.slots[k]; let x, z, s = 1, y = 0; if (p < 0) { [x, z] = L.BASEP(slot, i); y = .014; } else if (p >= 56) { [x, z] = GOAL(slot, i).map((v) => v + 7.5); } else { [x, z] = L.xyOf(p, slot, i); x += .5; z += .5; } [x, z] = turnXZ(x - 7.5, z - 7.5); if (list && list.length > 1) { const c = M.crowd(list.length, list.indexOf(k + '-' + i)); x += c.x; z += c.z; s = c.s; } return { p: V(x, y, z), s, floor: y }; };
  t.spot = (k, i, p) => spot(k, i, p); const home = (k, i) => spot(k, i, b.pos[k][i], crowd.get(idOf(k, b.pos[k][i])));
  // 盤の向きが変わる時: 動きが終わるまでは前の向きのまま見せて、それから回す(tick)
  let away = (st || re) && !A.reduce ? (rot - (st || re).rot) * Math.PI / 2 : 0; if (away > 3.2) away -= Math.PI * 2; if (away < -3.2) away += Math.PI * 2; if (Math.abs(away) < .1) away = 0; if (away) for (const q of t.pawns) { q.g.position.applyAxisAngle(T.Y, -away); t.ground(q); }
  if ((!st && !re) || t.sig !== sig || !t.pawns) { if (t.pawns) t.pawns.forEach((p) => { if (!p.gone) t.drop(p); }); t.pawns = []; for (let k = 0; k < b.n; k++) for (let i = 0; i < 4; i++) { const p = t.piece(pawn(t, b.slots[k]), 'pawn', { foot: .92, blobOp: .55, into: t.men }); Object.assign(p, { k, t: i, cell: `tok${k}-${i}` }); t.pawns.push(p); } t.sig = sig; t.setEnd = 0; }
  // ---- 動き
  const kept = t.kept && t.kept.h === A.handle ? t.kept : null, val = L.die(b, A) || (kept ? kept.val : 1), rolled = st && b.last === 0 && b.die > 0 && A.view.moves !== st.mv, rel = bowlAt(port); let end = 0;
  const wood = (v, r, ms = 0) => A.sfx('WOOD', ms, { volume: v, rate: r }), xz = (q) => [q.p.x, q.p.z], fresh = !st && !A.view.moves && !A.reduce && !document.hidden && !window.__DEMO__ && t.dealt !== A.handle;
  for (const q of t.pawns) { q.pos = b.pos[q.k][q.t]; q.can = q.k === turn && legal.has(q.t + 1); q.home2 = home(q.k, q.t); }
  if (fresh) { // 始まり: それぞれの人が、自分の 4 本を家に立てる(奥の人は奥から、手前の人は手前から)。そのあとサイコロを鉢へ投げ入れる
    t.dealt = A.handle; const first = (cutOn() ? 1180 : 200) * sp + T3D.lead(); if (re) { let e1 = 0; for (let k = 0; k < b.n; k++) t.pawns.filter((q) => q.k === k && q.g.position.distanceTo(q.home2.p) > .01).sort((x, y) => x.g.position.distanceTo(x.home2.p) - y.g.position.distanceTo(y.home2.p)).forEach((q, j) => {
      const h = q.home2, d = q.g.position.distanceTo(h.p), at = now + first + (j * 170 + k * 45) * sp, e = t.go(q, h, { at, dur: (360 + d * 24) * sp, ease: K.pinch({ lift: 1.5, lean: .1 }), land: () => wood(.4, .94 + T.rnd(j + k * 4) * .16) }); e1 = Math.max(e1, t.go(q, h, { at: e, dur: 200 * sp, ease: rock(h.p.x - q.g.position.x, h.p.z - q.g.position.z, .05) })); }); t.setEnd = e1 || now; A.anim((t.setEnd - now) / sp + 40); if (away) end = Math.max(end, t.setEnd); }
    else { t.setEnd = now + 1e5; A.anim(first / sp + 1200); for (const q of t.pawns) { const h = q.home2; t.put(q, { p: port ? V(Math.sign(h.p.x) * 13, 2.2, h.p.z) : V(h.p.x, 2.2, Math.sign(h.p.z) * 14), s: 1, floor: 0 }); q.g.visible = false; t.ground(q); }
    (t.ok ? Promise.resolve() : t.priming).then(wait).then(wait).then(() => { if (!t.state || t.state.h !== A.handle || t.state.mv0 !== A.view.moves || T.current() !== t) return; const t0 = performance.now() + first; t.setEnd = t0 + 900 * sp; A.anim(first / sp + 1150); // 並べ終わるまで、CPU と「あなたの番です」の帯を待たせる(人は、その間も振れる)
      for (let k = 0; k < b.n; k++) t.pawns.filter((q) => q.k === k).sort((x, y) => (port ? Math.abs(x.home2.p.x) - Math.abs(y.home2.p.x) : Math.abs(x.home2.p.z) - Math.abs(y.home2.p.z)) || x.t - y.t).forEach((q, j) => { const h = q.home2, at = t0 + (j * 115 + k * 18) * sp, e = t.go(q, h, { at, dur: 430 * sp, ease: lower, land: () => wood(.34, .95 + T.rnd(j + k * 4) * .16) }); t.go(q, h, { at: e, dur: 200 * sp, ease: rock(port ? -h.p.x : 0, port ? 0 : -h.p.z, .05) }); }); T.dirty(); }); }
  } else if (!st || A.reduce) t.pawns.forEach((q) => { q.g.visible = true; t.put(q, q.home2); }); else if (!setting) {
    const go = [], back = [], undo = A.view.moves < st.mv; for (const q of t.pawns) { q.g.visible = true; const a = st.pos[q.k][q.t]; if (q.pos > a && !undo) go.push([q, a]); else if (q.pos !== a) back.push(q); }
    const moving = new Set([...go.map(([q]) => q), ...back]), still = t.pawns.filter((q) => !moving.has(q)); let land = 0, off = now;
    for (const [q, a] of go) {
      const last = q.pos === 56 && b.pos[q.k].every((x) => x === 56), way = [[q.g.position.x, q.g.position.z]]; for (let p = Math.max(a, -1) + 1; p < q.pos; p++) way.push(xz(t.spot(q.k, q.t, p))); way.push(xz(q.home2)); let at = now + 30 * sp, tc = 0, dir = null;
      if (a < 0) { const d = Math.hypot(way[1][0] - way[0][0], way[1][1] - way[0][1]); at = t.go(q, q.home2, { at, dur: (330 + d * 30) * sp, ease: K.pinch({ lift: 1.35, lean: .12 }), land: () => wood(.85, 1) }); dir = [way[1][0] - way[0][0], way[1][1] - way[0][1]]; }
      else { const l = M.hops(way, still.map((o) => [o.home2.p.x, o.home2.p.z])), T0 = Math.max(168, 218 - way.length * 7); l.forEach((s, i) => { const fin = i === l.length - 1, hit = fin && back.length, goal = fin && q.pos === 56, d = (T0 * (s.tall ? 1.3 + .32 * (s.n - 1) : 1) * (goal ? (last ? 1.9 : 1.3) : 1) + (i ? 0 : 45)) * sp, h = s.tall ? (hit ? 1.16 : 1.4) : goal ? .7 : .44, A0 = way[s.a], B0 = way[s.b], to = fin ? q.home2 : { p: V(B0[0], 0, B0[1]), s: 1, floor: 0 };
        dir = [B0[0] - A0[0], B0[1] - A0[1]]; if (hit) { const D = Math.hypot(...dir); let u = .1; while (u < .98 && D * (1 - M.step(u, h, s.tall).e) > .57) u += .01; tc = at + d * u; } at = t.go(q, to, { at, dur: d, ease: carry(h, s.tall), land: () => (fin ? wood(last ? 1 : .85, last ? .9 : 1) : wood(.42, 1.16 + T.rnd(i + q.t) * .12)) }); }); }
      land = Math.max(land, at); end = Math.max(end, t.go(q, q.home2, { at, dur: (last ? 420 : 260) * sp, ease: rock(dir[0], dir[1], last ? .11 : .08) }));
      // 取られた駒: 胴に当てられて倒れ、拾われて家へ戻る
      if (back.length) { const l = Math.hypot(...dir) || 1, stand = [...still.map((o) => xz(o.home2)), xz(q.home2)]; back.forEach((o, j) => { const c = [o.g.position.x, o.g.position.z], F = M.fall(c, [dir[0] / l, dir[1] / l], stand, 7.55).T, e = F.at(F.dur), S = 1000 * sp, h = o.home2, t0 = tc + j * 30 * sp; stand.push([e.p[0], e.p[2]]); wood(.8, .88, (t0 - now) / sp); F.hits.forEach((x) => wood(.6 * x.k, 1.05, (t0 - now) / sp + x.t * 1000));
        const t1 = t.go(o, { p: V(...e.p), q: K.Q(e.q), s: 1, floor: 0 }, { at: t0, dur: F.dur * S, ease: (u, p) => { const r = F.at(u * F.dur); p.g.position.set(...r.p); p.g.quaternion.set(...r.q); } }), far = Math.hypot(e.p[0] - h.p.x, e.p[2] - h.p.z), t2 = t.go(o, h, { at: t1 + j * 260 * sp, dur: (380 + far * 26) * sp, ease: K.pinch({ lift: 1.5, lean: .12 }), land: () => wood(.6, .94) }); end = Math.max(end, t.go(o, h, { at: t2, dur: 240 * sp, ease: rock(h.p.x - e.p[0], h.p.z - e.p[2], .07) })); }); }
      off = at;
    }
    if (!go.length) back.forEach((q) => t.go(q, q.home2, { dur: 420 * sp, ease: K.pinch({ lift: 1.4 }) })); // 待ったで戻る駒
    // 同じマスに入って来る・出て行く時は、ほかの駒を寄せる
    for (const q of still) { const h = q.home2; if (q.g.position.distanceTo(h.p) > 1e-3 || Math.abs(q.g.scale.x - h.s) > 1e-3) { const into = go.some(([g]) => idOf(g.k, g.pos) && idOf(g.k, g.pos) === idOf(q.k, q.pos)); t.go(q, h, { at: into ? Math.max(now, off - 300 * sp) : now + 170 * sp, dur: 200 * sp, ease: nudge }); } else t.put(q, h); }
    end = Math.max(end, land); if (end) { A.anim((end - now) / sp + 20); A.land(-1); }
  }
  // ---- サイコロ: 拾って、手の中で振って、その人の側から鉢へ投げ入れる
  const R0 = (bowlR(port) - .02) / DS, rest = () => (st && st.rest && st.val === val ? st.rest : kept && kept.val === val ? kept.rest : { p: [0, .5, 0], q: SIM.mul(SIM.axis(0, 1, 0, .5), SIM.up(val)) }); let R = rest();
  const show = (S, T0, a, then) => { const ms = S.dur * 1000, ring = K.ringer(S.hits, (h, i) => K.clack(h.kind, h.k, .95 + T.rnd(i) * .15)); K.play(t, [{ a, b: a + ms * sp, f: (u) => { const x = u * S.dur, r = K.sim.pose(S, 0, x); t.die.g.visible = true; t.die.g.position.set(...r.p).multiplyScalar(DS).add(T0); t.die.g.quaternion.set(...r.q); t.die.g.scale.setScalar(DS); t.die.floor = BH; t.ground(t.die); ring(x); }, end: then }]); return ms; };
  const inBowl = (o) => ({ p: o.p.clone().sub(rel).divideScalar(DS).toArray(), q: o.q.toArray() });
  if (rolled && !A.reduce) {
    const yv = V(0, 0, 0); { const [x, z] = turnXZ(...L.YARD[b.slots[Math.max(0, Math.min(b.n - 1, turn))]].map((v) => v + 3 - 7.5)); yv.set(x, 0, z).applyAxisAngle(T.Y, away); }
    const S = M.cast(val, inBowl(held), Math.atan2(yv.z - rel.z * .3, yv.x - rel.x * .55), (A.view.moves * 19 + 7) % 99991, R0, .2), ms = show(S, rel, 0); R = { p: S.rest[0].p, q: S.rest[0].q }; A.anim(ms + 120); A.land(-1); end = Math.max(end, now + ms * sp);
  } else { const S = fresh && !re ? M.cast(val, { p: port ? [1, 2.2, 7] : [8, 2.2, 3.4], q: SIM.up(3) }, port ? 1.3 : .5, 11, R0, .34) : null; if (S) R = { p: S.rest[0].p, q: S.rest[0].q }; t.die.g.scale.setScalar(DS); t.die.g.visible = !S; t.put(t.die, { p: V(...R.p).multiplyScalar(DS).add(rel), q: K.Q(R.q), s: DS, floor: BH }); if (S) { const a = (cutOn() ? 1180 : 200) * sp; (t.ok ? Promise.resolve() : t.priming).then(wait).then(wait).then(() => { if (t.state && t.state.h === A.handle && t.state.mv0 === A.view.moves && T.current() === t) show(S, rel, a + 420 * sp, () => t.mkLater && t.mkLater()); else { t.die.g.visible = true; if (t.mkLater) t.mkLater(); } }); } else t.die.g.visible = true; }
  if (away) { const t0 = Math.max(end, now) + 60 * sp, dur = (420 + Math.abs(away) * 210) * sp; const lead = 240 * sp, ang = Math.min(Math.PI / 4, Math.abs(away)); let far = 0; for (let g = 0; g <= ang; g += .06) for (const s of [1, -1]) { let d = far; for (; d < 6; d += .1) { const x = rel.x + (port ? 0 : d), z = rel.z + (port ? d : 0), e = 7.5 + FR, lx = Math.abs(x * Math.cos(g * s) - z * Math.sin(g * s)), lz = Math.abs(x * Math.sin(g * s) + z * Math.cos(g * s)); if (Math.hypot(Math.max(0, lx - e), Math.max(0, lz - e)) > bowlR(port) + .36) break; } far = d; }
    t.spin = { a: away, to: face, t0: t0 + lead * .6, dur, lead, away: far, die: (port ? R.p[2] * DS + rel.z : R.p[0] * DS + rel.x) }; t.men.rotation.y = away; t.brd.rotation.y = face + away; end = t0 + dur + lead * 1.6; A.anim((end - now) / sp + 40); A.land(-1); }
  t.state = { h: A.handle, mv: A.view.moves, mv0: A.view.moves, port, rot, pos: b.pos.map((p) => p.slice()), val, rest: R };
  // ---- 印・押す所
  const canRoll = legal.has(0), mk = []; if (A.hints !== false) for (const q of t.pawns) if (q.can) mk.push(T.mark('able', V(q.home2.p.x, .016 + q.home2.floor, q.home2.p.z), { shape: 'spot', r: .5 * q.home2.s + .02, ring: true, color: '#1fb6d6', op: 1 }));
  if (canRoll) mk.push(T.mark('able', V(R.p[0] * DS + rel.x, BH + .012, R.p[2] * DS + rel.z), { shape: 'spot', r: .98, ring: true, color: '#4fdcf3', op: .95 })); t.mkLater = null; if (fresh && re) t.setMarks(mk, Math.max(t.setEnd, end)); else if (fresh) { const h = A.handle; t.setMarks([], 0); t.mkLater = () => { t.mkLater = null; if (t.state && t.state.h === h && T.current() === t) t.setMarks(mk, 0); }; } else t.setMarks(mk, end && !A.reduce ? end : 0); t.die.cell = canRoll ? 'roll1' : null;
  let html = T.hit('data-roll="1"', [rel.x, BH, rel.z, 2.6, 2.6, .6], canRoll, 'サイコロを振る'); for (const q of t.pawns) html += T.hit(`data-tok="${q.k}-${q.t}" data-t="${q.t + 1}"`, [q.home2.p.x, 0, q.home2.p.z, .8 * q.home2.s, .7 * q.home2.s, 1.0 * q.home2.s], q.can, `駒${q.t + 1}`);
  T.board(t, A, html, (e) => { if (e.roll != null) { if (canRoll) A.play(0); return; } if (e.tok != null && legal.has(+e.t) && +e.tok.split('-')[0] === turn) A.play(+e.t); }, { keyOf: (d) => (d.roll != null ? 'roll1' : 'tok' + d.tok) });
  A.acts(MOBUI.on() ? [{ label: 'サイコロを振る', move: 0, enabled: canRoll }] : []); return true;
}
export const defs = () => [def];
