/* チンチロリンの場面: 畳の上に、染付(藍の絵の白い磁器)の茶碗。サイコロの 1 辺 = 1、畳の面が y = 0。
 * 振る(2027-01-02 作り直し): 今ある所(畳の上か、茶碗の中)の 3 個を、指で寄せてつまみ上げ、手の中で 2 回振って、振る人の側から茶碗へ投げ入れる。動きは chin-bowl.mjs の計算どおりで、出る目は規則(core)が決めた物。
 * ションベンの時は、強く投げた 1 個が茶碗のふちを越えて畳に落ちる。次の人は、それも拾って振る。
 * 精算: 負けた人がチップを押し出して親が集め、親が勝った人へ払う(席の札の下から出て、札の下へ入る)。順番と時刻は nine.js の session.flows。
 * 席の札・精算の札・ボタンと、札を出す間は nine.js の CHINCHIRO.main(平面の盤と同じ物)。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
import * as K from './t3-dice.mjs';
import * as B from './chin-bowl.mjs';
const { inner, outer, BOWL } = B, { THREE, V } = T, MS = 1090; // 計算の 1 秒を何ミリ秒で見せるか
/** 染付の絵。w × h の帯(横 = 1 周、縦 = 輪郭にそって下から上) */
function art(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = WHITE; g.fillRect(0, 0, w, h); g.lineCap = g.lineJoin = 'round'; draw(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 16; return t; }
const WHITE = '#dfe3e1', AI = '#27497f', AI2 = '#5577a8';
/** 輪郭から回転体を作り、uv の縦を、輪郭にそった長さの割合にする */
function turned(prof, seg = T.sm(128, 80)) { const g = T.lathe(prof, seg), n = prof.length, L = [0]; for (let i = 1; i < n; i++) L.push(L[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1])); const u = g.attributes.uv, dn = prof[0][1] > prof[n - 1][1]; for (let i = 0; i < u.count; i++) { const q = L[i % n] / L[n - 1]; u.setY(i, dn ? 1 - q : q); } return g; }
function bowl() {
  const g = new THREE.Group(), { R, top, th } = BOWL, N = 40, M = T.sm(40, 26), glaze = (map) => T.phy({ fin: false, map, roughness: .16, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: .8 });
  const inP = []; for (let i = 0; i <= N; i++) { const r = R * i / N * (1 - .0) - (i === N ? th : 0); inP.push([Math.max(r, 0), inner(Math.min(r, R - th))[0]]); }
  const rim = [], NR = T.sm(10, 6); for (let i = 0; i <= NR; i++) { const a = Math.PI * i / NR; rim.push([R + Math.cos(a) * th, top - th + Math.sin(a) * th]); }
  const yIn = inP[N][1]; for (let i = 1; i <= 4; i++) inP.push([R - th, yIn + (top - th - yIn) * i / 4]);
  const outP = []; for (let i = 0; i <= M; i++) { const y = .26 + (top - th - .26) * i / M; outP.push([outer(y), y]); }
  // 内側: 口の下に藍の二重線と青海波の帯、底に輪。外側: 二重線・青海波・高台ぎわの線。y は絵の上(口)からの割合
  const line = (c, w, y, l, k = AI) => { c.strokeStyle = k; c.lineWidth = l; c.beginPath(); for (let x = 0; x <= w; x += 16) c.lineTo(x, y + Math.sin(x / w * Math.PI * 18) * 1.1); c.stroke(); };
  const waves = (c, w, y0, y1, n) => { const s = w / n, m = Math.ceil((y1 - y0) / (s * .27)) + 1; c.save(); c.beginPath(); c.rect(0, y0, w, y1 - y0); c.clip(); for (let r = 0; r <= m; r++) for (let i = -1; i <= n; i++) { const x = (i + (r % 2 ? .5 : 0)) * s + s / 2, y = y0 + s * .27 * r + s * .2; c.fillStyle = WHITE; c.beginPath(); c.arc(x, y, s * .5, Math.PI, 0); c.closePath(); c.fill(); [[.47, 4.5, AI], [.32, 2.5, AI2], [.18, 2.5, AI2]].forEach(([q, l, k]) => { c.strokeStyle = k; c.lineWidth = l; c.beginPath(); c.arc(x, y, s * q, Math.PI, 0); c.stroke(); }); } c.restore(); };
  const inT = art(4096, 1024, (c, w, h) => { line(c, w, h * .035, 13); waves(c, w, h * .06, h * .3, 40); line(c, w, h * .3, 9); line(c, w, h * .325, 4); line(c, w, h * .7, 7, AI2); line(c, w, h * .72, 4, AI2); });
  const outT = art(4096, 768, (c, w, h) => { line(c, w, 38, 15); line(c, w, 68, 6); waves(c, w, 84, h * .56, 32); line(c, w, h * .56, 7); line(c, w, h * .595, 4); line(c, w, h * .9, 6); line(c, w, h * .93, 4); });
  T.mesh(turned(inP.reverse()), glaze(inT), { parent: g }); T.mesh(turned(rim), T.phy({ fin: false, color: '#31548c', roughness: .18, clearcoat: 1, clearcoatRoughness: .05 }), { parent: g });
  const o = turned(outP); T.mesh(o, glaze(outT), { parent: g });
  T.mesh(T.lathe([[1.62, .26], [1.6, .05], [1.66, 0], [1.8, 0], [1.86, .05], [1.9, .26]], T.sm(96, 56)), T.phy({ fin: false, color: '#dfe0dc', roughness: .3, clearcoat: .7, side: THREE.DoubleSide }), { parent: g });
  return g;
}
/** チップ 1 山(k 枚)。土を焼いた朱のチップに、生成りの切り込み */
let chipMat = null; const stacks = [];
function chipArt() {
  const pic = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 256; draw(c.getContext('2d'), 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }, top = pic((g, w) => { const r = w / 2; g.fillStyle = '#7d281d'; g.fillRect(0, 0, w, w); g.translate(r, r); g.fillStyle = '#e9dfc8'; for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * Math.PI / 3); g.beginPath(); g.arc(0, 0, r, -.17, .17); g.arc(0, 0, r * .76, .15, -.15, true); g.closePath(); g.fill(); g.restore(); } g.lineWidth = w * .012; g.strokeStyle = '#efe6d2'; g.beginPath(); g.arc(0, 0, r * .62, 0, 7); g.stroke(); g.fillStyle = '#8b3226'; g.beginPath(); g.arc(0, 0, r * .56, 0, 7); g.fill(); g.setTransform(1, 0, 0, 1, 0, 0); });
  const side = pic((g, w, h) => { g.fillStyle = '#71241a'; g.fillRect(0, 0, w, h); g.fillStyle = '#e6dcc6'; for (let i = 0; i < 6; i++) g.fillRect(((i / 6 + .25 - .027) % 1) * w, 0, w * .054, h); });
  return [T.std({ map: top, roughness: .62 }), T.std({ map: side, roughness: .62 })];
}
const CR = .98, CH = .2;
function stackGeo(k) {
  if (stacks[k]) return stacks[k]; const tops = [], sides = [];
  for (let i = 0; i < k; i++) { const a = T.rnd(i * 3.1 + 2) * 6.3, x = i ? (T.rnd(i * 5.3) - .5) * .14 : 0, z = i ? (T.rnd(i * 7.7) - .5) * .14 : 0, put = (g, y) => g.rotateY(a).translate(x, y, z); tops.push(put(new THREE.CircleGeometry(CR - .03, 40).rotateX(-Math.PI / 2), (i + 1) * CH)); sides.push(put(new THREE.CylinderGeometry(CR, CR, CH - .05, 40, 1, true), i * CH + CH / 2), put(new THREE.CylinderGeometry(CR - .03, CR, .025, 40, 1, true), (i + 1) * CH - .0125), put(new THREE.CylinderGeometry(CR, CR - .03, .025, 40, 1, true), i * CH + .0125)); }
  const m = (l) => { const g = T.merge(l); g.userData.keep = 1; return g; }; return (stacks[k] = [m(tops), m(sides)]);
}
const def = {
  name: 'chinchiro', phone: 1536, ink: ['#33301c', '#4b4629'], bg: '#c9bf85', light: { at: [-7, 15, -5], key: 2.5, color: '#fff6e8', fill: .95, sky: '#fffaf0', ground: '#a69d6a', env: .5, span: 11, soft: 2.8 },
  need() { T.tex('tatami'); T.tex('tatami-n', { color: false }); T.tex('cloth'); },
  build(sc) { P.tatami(sc, 0, { s: 1.15, hx: null }); sc.add(bowl()); sc.skin = K.skin(); sc.chips = []; sc.dice = [0, 1, 2].map(() => { const p = sc.piece(K.die(sc.skin), 'die', { foot: 1.24, blobOp: .5 }); p.rest = .5; return p; }); },
  view({ sc }) { return sc.mob ? sc.many ? { pitch: 1.08, fov: 16, pts: [[-5.6, 0, 0], [5.6, 0, 0], [0, 0, innerHeight < 740 ? -15.5 : -12.2], [0, 0, 8]], pad: [.0, .0, .0, .0], key: innerHeight < 740 ? 'ms' : 'mm' } : { pitch: 1.08, fov: 16, pts: [[-6, 0, 0], [6, 0, 0], [0, 0, -11.2], [0, 0, 8.6]], pad: [.0, .0, .0, .0], key: 'm' } : { pitch: 1.02, fov: 16, pts: [[-10, 0, 0], [10, 0, 0], [0, 0, -11.9], [0, 0, 7.5]], pad: [0, 0, 0, 0], key: 'p' }; },
  cell(ray, t, on, cx, cy) { const p = on(cx, cy, 2.4); return p && Math.hypot(p.x, p.z) < 4.4 ? 'm0' : null; },
  hover(k) { return k ? T.mark('hover', V(0, .03, 0), { shape: 'spot', r: 5.0 }) : null; },
};
let act = null, mobNow = false, angles = [0], table = null; const now = () => performance.now();
const FLY = .13, LAY = { m: { to: [3.55, 5.7], dir: [.62, .785], seed: 7 }, p: { to: [5.3, 4.5], dir: [.88, .475], seed: 12 } }, laid = {}, lay = () => { const k = mobNow ? 'm' : 'p'; return laid[k] || (laid[k] = B.lay({ vals: [1, 3, 5], ...LAY[k] })); }; // 始まりに、畳へ放った 3 個
const PW = V(0, 0, 0), onStage = (x, z) => { const st = document.querySelector('#boardwrap .t3view'); if (!st) return null; const r = st.getBoundingClientRect(), q = T.toRegion(PW.set(x, .5, z)); return q[0] < .03 || q[0] > .97 || q[1] < .03 || q[1] > .97 ? null : [r.left + q[0] * r.width, r.top + q[1] * r.height]; };
/** こぼれた 1 個が止まってよい所: 盤の中で、席の札に隠れない */
function clearOf() { const l = [...document.querySelectorAll('#boardwrap .cc3-seat')].map((e) => e.getBoundingClientRect()); return (x, z) => { const p = onStage(x, z); return !!p && l.every((r) => p[0] < r.left - 18 || p[0] > r.right + 18 || p[1] < r.top - 22 || p[1] > r.bottom + 46); }; }
/** ChinchiroTable.prepare と同じ役(同じ 1 投なら、描き直しても作り直さない)。返す間の長さは、平面の盤と同じ数え方 */
function prepare({ key, values, seed, escaped, by, animate, speed = 1, reduce }) {
  const t = now(); if (!act || act.key !== key) {
    let n = 7; for (const c of String(seed)) n = (n * 33 + c.charCodeAt(0)) >>> 0; const T0 = table, play = animate && !reduce && !document.hidden; 
    const from = play && T0.was ? T0.dice.map((p) => ({ p: p.g.position.toArray(), q: p.g.quaternion.toArray() })) : null; /* いま見えている所から(放っている途中でも) */ if (T0.stop) T0.stop(); T0.finish(); const ok = escaped ? clearOf() : null;
    act = { key, by, values, speed, start: play ? t : -1e12, told: false, sim: B.plan({ vals: values, seed: n % 99991, ang: angles[by] || 0, out: escaped, from, ok: ok && ((x, z) => ok(x, z) && Math.hypot(x, z) < 11) }) };
  }
  const s = act; if (reduce || document.hidden) s.start = -1e12; s.ms = s.sim.dur * MS; s.end = s.start + s.ms * s.speed; const at = (x) => Math.max(0, s.end + x * s.speed - t); s.resultDelay = at(450); s.settleDelay = at(1100); s.releaseDelay = at(4300); return s;
}
const floorAt = (p) => { const q = p.g.position, r = Math.hypot(q.x, q.z); p.floor = r < BOWL.R && q.y > inner(r)[0] ? inner(r)[0] : 0; };
const set = (t, p, d) => { p.g.visible = true; p.g.position.set(...d.p); p.g.quaternion.set(...d.q); floorAt(p); t.ground(p); };
/** 精算のチップを 1 山押す。席の札の下から出て、茶碗のまわりを通り、受け取る人の札の下へ入る */
function shoving(t, f, s, i) {
  const c = t.chips[i] || (t.chips[i] = (() => { chipMat = t.chipMat || (t.chipMat = chipArt()); const g = new THREE.Group(); T.mesh(stackGeo(1)[0], chipMat[0], { parent: g, cast: false }); T.mesh(stackGeo(1)[1], chipMat[1], { parent: g }); const p = t.piece(g, 'chip', { foot: 2.5, blobOp: .42 }); p.g.visible = false; t.ground(p); return p; })()); let path = null;
  const at = (seat) => { const e = document.querySelector(`#boardwrap .cc3-seat[data-seat="${seat}"]`), p = e && T.atElement(e, 0); return p ? [p.x, p.z] : null; };
  const ready = () => { const a = at(f.from), b = at(f.to); if (!a || !b) return (path = () => null); if (f.lanes > 1) { const w = Math.min(1.5, 3 / f.lanes) * (f.lane - (f.lanes - 1) / 2); if (Math.abs(b[0]) > Math.abs(b[1]) && !mobNow) b[1] += w * .7; else b[0] += w; } const g = stackGeo(f.n); c.g.children[0].geometry = g[0]; c.g.children[1].geometry = g[1]; path = B.around(a, b, mobNow ? [5.45, 6.6] : [7.7, 6.1], s.sim.rest.filter((r) => Math.hypot(r.p[0], r.p[2]) > BOWL.R).map((r) => [r.p[0], r.p[2]])); };
  return { f: (u) => { if (!path) ready(); const v = B.shove(u), q = path(v); c.g.visible = !!q && u < 1; if (q) { c.g.position.set(q[0], 0, q[1]); c.g.quaternion.setFromAxisAngle(T.Y, i * 1.1 + v * .7); } t.ground(c); }, end: (cut) => { c.g.visible = false; t.ground(c); if (!cut) try { sfx.play('CHIP', { volume: .55 }); } catch (e) { } } };
}
function draw({ b, A, html, tap, canRoll, session: s, hold, W, H, mob }, t) {
  if (!s) {
    const key = A.handle; if (t.run !== null || t.hand !== key) {
      if (t.stop) t.stop(); t.run = null; t.hand = key; const L = lay(), fresh = !A.view.moves && !A.reduce && !document.hidden && !window.__DEMO__ /* ルール説明のデモの始まりは幕の裏 */ && t.seen !== key, up = fresh && t.was ? B.takeUp(t.dice.map((p) => ({ p: p.g.position.toArray(), q: p.g.quaternion.toArray() })), L, LAY[mobNow ? 'm' : 'p'].dir) : null; /* もう一度: 前の対局の 3 個を拾う */ if (!up) t.dice.forEach((p, i) => set(t, p, fresh ? B.laying(L, i, -FLY) : L.rest[i]));
      if (fresh) { A.anim(T3D.lead() / (A.speed || 1) + (cutOn() ? 1180 : 260) + (L.dur + FLY) * MS); /* 放り終わるまで、CPU と「あなたの番です」の帯を待たせる */ const X = MS * (A.speed || 1), a0 = 100 * (A.speed || 1), a = Math.max((cutOn() ? 1180 : 260) * (A.speed || 1) + T3D.lead(), up ? a0 + (up.dur + .12) * X : 0), ring = K.ringer(L.hits, (h) => hit(h, .8)); const frame = () => new Promise(requestAnimationFrame); /* 初めの 1 コマが出てから放る */ (t.ok ? Promise.resolve() : t.priming).then(frame).then(frame).then(() => { if (t.run === null && t.hand === key && T.current() === t) A.anim((a + (L.dur + FLY) * X) / (A.speed || 1)), K.play(t, [...(up ? [{ a: a0, b: a0 + up.dur * X, f: (u) => t.dice.forEach((p, i) => set(t, p, up.at(i, u * up.dur))) }] : []), { a, b: a + (L.dur + FLY) * X, f: (u) => { const x = u * (L.dur + FLY) - FLY; t.dice.forEach((p, i) => set(t, p, B.laying(L, i, x))); ring(x); } }]); }); }
    }
  } else if (t.run !== s) {
    if (t.stop) t.stop(); t.run = s; t.finish(); const S = s.sim, rest = (p, i) => set(t, p, S.rest[i]);
    if (now() >= s.end) t.dice.forEach(rest); else {
      const X = MS * s.speed, ring = K.ringer(S.hits, (h) => hit(h, h.hand ? .34 : 1.15));
      K.play(t, [{ a: 0, b: S.dur * X, f: (u) => { const x = u * S.dur; t.dice.forEach((p, i) => set(t, p, K.sim.pose(S, i, x))); ring(x); }, end: () => t.dice.forEach(rest) }]);
      if (s.flows) K.play(t, s.flows.map((f, i) => ({ a: S.dur * X + f.at * s.speed, b: S.dur * X + (f.at + f.ms) * s.speed, ...shoving(t, f, s, i) })));
    }
  }
  t.was = true; t.seen = A.handle;
  // 札は、平面の盤の座標(W × H)を割合に直して置く
  const pc = html.replace(/<div class="anchor" style="left:([-\d.]+)px;top:([-\d.]+)px">/g, (_, x, y) => `<div class="cc4-a" style="left:${(x / W * 100).toFixed(2)}%;top:${mob && b.n > 4 && y < 200 ? (y < 100 ? '30px' : '90px') : (y / H * 100).toFixed(2) + '%'}">`), dice = s ? s.values.join('・') : '';
  T.board(t, A, pc + T.hit('data-m="0"', [0, 1.6, 0, 8.6, 8.6, 1], canRoll, `茶碗${dice ? '、サイコロの出目 ' + dice : ''}`), tap, { keyOf: (d) => 'm' + d.m, wrap: (v) => `<div class="cc4${mob ? ' mob' : ''}${b.n > 4 ? ' many' : ''}">${v}</div>` }); t.setMarks([], 0);
  if (s && !s.told) { clearTimeout(s.tm); const left = s.end + hold * s.speed - now(); if (left <= 0) s.told = true; else s.tm = setTimeout(() => { s.told = true; if (act === s && document.querySelector('#boardwrap .cc4')) A.redraw(); }, left + 20); }
}
const cutOn = () => typeof S !== 'undefined' && S.set.cutin && !S.set.reduce; // 「対局開始」の帯が消えてから畳へ放る
const hit = (h, k) => { try { sfx.chinchiroImpact({ kind: h.kind === 'bowl' ? 'ceramic' : h.kind === 'dice' ? 'dice' : 'felt', strength: Math.min(1, h.k * k), pan: 0 }); } catch (e) { } };
export function render(b, A) {
  const t = T.show(def, A); if (!t) return false; table = t; mobNow = t.mob = innerWidth <= innerHeight * 1.1;
  const me = Math.max(0, b.me), n = b.n, side = { 2: [180], 3: [-90, 90], 4: [-100, 180, 100], 5: [-75, -140, 140, 75], 6: [-75, -140, 180, 140, 75] }[n] || []; angles = []; angles[me] = 0; for (let k = 1; k < n; k++) angles[(me + k) % n] = (side[k - 1] || 0) * Math.PI / 180;
  t.many = n > 4; window.CHINCHIRO.main(b, A, { prepare, draw: (o) => draw(o, t) }); return true;
}
export const defs = () => [def];
