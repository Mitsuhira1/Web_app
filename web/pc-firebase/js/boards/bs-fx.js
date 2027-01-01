/* バトルシップの砲撃の演出(2027-01-01 作り直し)。砲弾 → 水柱 / 爆発 / 撃沈 を、粒の動きの計算で 1 枚の canvas に描く。
 * 海を斜め上から見た形: 場面の上へ伸びる分が高さ(z)。長さの単位は 1 マス、時間は秒。
 * BSFX.play(layer, o): o = { x, y, c(1 マスの px), seed, hit, sink: { x, y(艦尾のある角), len, horiz, idx, at(当たったマスの番号) }, pin(ctx が使うピンの絵), wreck(最後に出す SVG) }。返り値 = 終わるまでの ms */
(function () {
  'use strict';
  const FALL = .34, TILT = .82, G = 13;
  const rng = (s) => { let a = (s * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { const u = cl((x - a) / (b - a)); return u * u * (3 - 2 * u); };
  // ---- 粒の絵: もやのかたまり(むらのある丸)を 4 種類、色ごとに作っておく
  const S = 96, mask = []; let tint = {};
  function masks() {
    if (mask.length) return; const r = rng(77);
    for (let k = 0; k < 4; k++) { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); for (let i = 0; i < 46; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * S * .29, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d, q = S * (.07 + r() * .13), f = g.createRadialGradient(x, y, 0, x, y, q); f.addColorStop(0, 'rgba(255,255,255,.34)'); f.addColorStop(.6, 'rgba(255,255,255,.13)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(x - q, y - q, q * 2, q * 2); } mask.push(c); }
  }
  /** 色 a(光の当たる左上)→ b(影の右下)のかたまり */
  function puff(a, b, k) { const key = a + b + k; if (tint[key]) return tint[key]; const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.drawImage(mask[k], 0, 0); g.globalCompositeOperation = 'source-in'; const l = g.createLinearGradient(S * .25, S * .2, S * .75, S * .85); l.addColorStop(0, a); l.addColorStop(1, b); g.fillStyle = l; g.fillRect(0, 0, S, S); return (tint[key] = c); }
  const SMOKE = [['#6b645e', '#1f1b19'], ['#8d8781', '#38332f'], ['#aaa49d', '#5a544f']], MIST = ['#ffffff', '#b9d3dd'], FOAM = ['#ffffff', '#dbe9ec'], STEAM = ['#f4f4f1', '#a9b4b8'];
  const FIRE = [['#fff8dc', '#ffd76a'], ['#ffd263', '#ff8a1f'], ['#ff9a2e', '#d23c0e'], ['#b8380f', '#4a1c10']];
  const imgs = {}; function img(src) { if (!imgs[src]) { imgs[src] = new Image(); imgs[src].src = src; } return imgs[src]; }

  /** 粒 1 つ: x,y = 海面の場所、z = 高さ、v* = 速さ、r0→r1 = 大きさ、t0・life = 出る時刻と長さ、kind */
  function build(o) {
    const r = rng(o.seed), P = [], R = [], D = []; const n = (a, b) => a + (b - a) * r();
    const splash = (x, y, t0, k) => { // 水柱: 芯の高い水 → まわりの低い冠 → 霧 → 落ちて泡
      for (let i = 0; i < 40 * k; i++) { const h = r(), v = 2.6 + 6.8 * Math.pow(h, .75); P.push({ t: 'puff', c: MIST, x: x + n(-.07, .07), y: y + n(-.05, .05), z: 0, vx: n(-.34, .34), vy: n(-.12, .12), vz: v * k, g: G, r0: .12 + .06 * r(), r1: .3 + .2 * r(), t0: t0 + r() * .12, life: 2 * v * k / G * n(.82, 1), a: .8, m: i & 3, s: n(-2, 2) }); }
      for (let i = 0; i < 22 * k; i++) { const a = r() * 6.283, v = n(.9, 1.7); P.push({ t: 'puff', c: MIST, x: x + Math.cos(a) * .1, y: y + Math.sin(a) * .08, z: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .8, vz: n(1.8, 3.4), g: G, r0: .1, r1: n(.22, .36), t0: t0 + r() * .05, life: n(.38, .56), a: .8, m: i & 3, s: n(-2, 2) }); }
      for (let i = 0; i < 70 * k; i++) { const a = r() * 6.283, v = Math.pow(r(), .6) * 1.9, vz = n(3, 9.4); D.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .8, vz, t0: t0 + r() * .1, life: 2 * vz / G, r: n(.012, .036) }); }
      for (let i = 0; i < 12 * k; i++) P.push({ t: 'puff', c: STEAM, x: x + n(-.2, .2), y: y + n(-.1, .1), z: n(.3, 1.6), vx: n(-.1, .35), vy: 0, vz: n(-.5, .2), g: 0, r0: .25, r1: n(.55, .85), t0: t0 + n(.35, .7), life: n(.6, .95), a: .26, m: i & 3, s: n(-.6, .6) });
      foam(x, y, t0 + .04, .62 * k, 1.75); rings(x, y, t0 + .05, 1.5 * k);
    };
    const foam = (x, y, t0, rad, life) => { for (let i = 0; i < 34; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * rad; P.push({ t: 'foam', c: FOAM, x: x + Math.cos(a) * d * .35, y: y + Math.sin(a) * d * .3, tx: x + Math.cos(a) * d, ty: y + Math.sin(a) * d * .84, r0: .1, r1: n(.14, .3), t0: t0 + r() * .12, life: life * n(.55, 1), a: n(.5, .85), m: i & 3 }); } };
    const rings = (x, y, t0, rad) => { for (let i = 0; i < 3; i++) R.push({ x, y, t0: t0 + i * .17, life: 1.35, rad: rad * (1 - i * .2), w: .06 - i * .012, a: .75 - i * .18 }); };
    const boom = (x, y, t0, k, wet) => { // 閃光 → 火の玉 → 黒い煙が風下へ
      R.push({ x, y, t0, life: .15, flash: .95 * k }); R.push({ x, y, t0: t0 + .02, life: .34, rad: 1.15 * k, w: .05, a: .55, shock: 1 });
      for (let i = 0; i < 34 * k; i++) { const a = r() * 6.283, v = n(.2, 1.9) * k, hot = r(); P.push({ t: 'fire', x: x + Math.cos(a) * .06, y: y + Math.sin(a) * .05, z: n(0, .1), vx: Math.cos(a) * v, vy: Math.sin(a) * v * .75, vz: n(.5, 3) * k, drag: 4.2, g: -.5, r0: n(.1, .18) * k, r1: n(.28, .5) * k, t0: t0 + r() * .07, life: n(.3, .62), a: .95, hot, m: i & 3, s: n(-2, 2) }); }
      const wind = n(.15, .4); for (let i = 0; i < 46 * k; i++) { const a = r() * 6.283, d = n(0, .4) * k, late = r(); P.push({ t: 'puff', c: SMOKE[i % 3], x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * .8, z: n(.05, .35), vx: wind * n(.4, 2) + Math.cos(a) * n(0, .5), vy: Math.sin(a) * n(0, .3), vz: n(.25, 2.5) * (1 - late * .4), drag: 1.1, g: -.12, r0: n(.08, .16) * k, r1: n(.22, .58) * k, t0: t0 + .13 + late * .5, life: n(.6, 1.45), a: n(.3, .62), m: i & 3, s: n(-.8, .8) }); }
      for (let i = 0; i < 20 * k; i++) { const a = r() * 6.283, v = n(1, 3.4), vz = n(2.4, 6.6); D.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .8, vz, t0: t0 + r() * .03, life: 2 * vz / G, r: n(.02, .055), chip: 1, s: n(-16, 16), glow: r() < .5 }); }
      for (let i = 0; i < 26 * k; i++) { const a = r() * 6.283, v = n(2, 5.4), vz = n(.6, 4.6); D.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .8, vz, t0: t0 + r() * .04, life: n(.22, .5), r: .014, spark: 1 }); }
      if (wet) foam(x, y, t0 + .1, .55 * k, 1.1);
    };
    const T0 = FALL; let end;
    if (!o.hit) { splash(o.x0, o.y0, T0, 1); end = T0 + 1.8; }
    else if (!o.sink) { boom(o.x0, o.y0, T0, 1, true); end = T0 + 1.7; }
    else {
      const s = o.sink, C = (i) => (s.horiz ? [s.x + i + .5, s.y + .5] : [s.x + .5, s.y + i + .5]), t1 = T0 + .42 + s.len * .13, sinkT = 1.25 + s.len * .17; s.t1 = t1; s.t2 = t1 + sinkT;
      for (let i = 0; i < s.len; i++) { const [x, y] = C(i), d = Math.abs(i - s.at); boom(x, y, T0 + d * .13, i === s.at ? 1.12 : .86, false);
        const off = t1 + sinkT * Math.pow((i + .5) / s.len, .9) * .92; for (let t = T0 + d * .13 + .25; t < off; t += .055) { P.push({ t: 'fire', x: x + n(-.2, .2), y: y + n(-.12, .12), z: .02, vx: n(-.05, .22), vy: 0, vz: n(.7, 1.7), drag: .6, g: 0, r0: n(.1, .17), r1: n(.03, .07), t0: t, life: n(.25, .45), a: .9, hot: r(), m: (t * 97 | 0) & 3, s: n(-2, 2) }); if (r() < .5) P.push({ t: 'puff', c: SMOKE[r() < .7 ? 0 : 1], x: x + n(-.15, .15), y, z: .25, vx: n(.15, .55), vy: n(-.1, .02), vz: n(.9, 1.6), drag: .3, g: 0, r0: .13, r1: n(.45, .75), t0: t, life: n(.8, 1.3), a: n(.3, .5), m: (t * 53 | 0) & 3, s: n(-.7, .7) }); }
        for (let j = 0; j < 7; j++) P.push({ t: 'puff', c: STEAM, x: x + n(-.25, .25), y: y + n(-.15, .15), z: 0, vx: n(0, .4), vy: 0, vz: n(.6, 1.5), drag: .7, g: 0, r0: .12, r1: n(.4, .65), t0: off + r() * .15, life: n(.5, .9), a: .5, m: j & 3, s: n(-1, 1) });
        for (let j = 0; j < 16; j++) { const t = off + r() * .8; P.push({ t: 'foam', c: FOAM, x: x + n(-.4, .4), y: y + n(-.26, .26), tx: x + n(-.55, .55), ty: y + n(-.4, .4), r0: .05, r1: n(.1, .24), t0: t, life: n(.4, 1), a: n(.5, .9), m: j & 3 }); }
        for (let j = 0; j < 3; j++) R.push({ x: x + n(-.3, .3), y: y + n(-.2, .2), t0: off + n(.1, .9), life: .6, rad: n(.16, .34), w: .03, a: .6 }); }
      rings(s.x + (s.horiz ? s.len / 2 : .5), s.y + (s.horiz ? .5 : s.len / 2), s.t2 - .15, s.len * .5 + .6); end = s.t2 + 1.25;
    }
    const Z = { foam: 0, puff: 1, fire: 2 }; P.sort((a, b) => Z[a.t] - Z[b.t]); return { P, R, D, end };
  }

  function draw(g, o, B, t) {
    const c = o.c, X = (x) => x * c, Y = (y, z = 0) => (y - z * TILT) * c;
    // ---- 砲弾: 影が寄ってきて、弾が尾を引いて落ちる
    if (t < FALL) { const u = t / FALL, k = 1 - u, z = 7.5 * k * (.4 + .6 * k), bx = o.x0 + o.from * 3.2 * k, sx = o.x0 + o.from * 3.2 * k; g.globalAlpha = .12 + .3 * u; g.fillStyle = '#0b2230'; g.beginPath(); g.ellipse(X(sx + .25 * k), Y(o.y0 + .5 * k), c * (.2 - .08 * u), c * (.12 - .05 * u), 0, 0, 7); g.fill();
      const x1 = X(bx), y1 = Y(o.y0, z), x0 = X(bx + o.from * .5), y0 = Y(o.y0, z + 1.15), L = g.createLinearGradient(x0, y0, x1, y1); L.addColorStop(0, 'rgba(255,240,215,0)'); L.addColorStop(1, 'rgba(255,226,170,.85)'); g.globalAlpha = ss(0, .2, u); g.strokeStyle = L; g.lineWidth = c * .06; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.fillStyle = '#2a2622'; g.beginPath(); g.ellipse(x1, y1, c * .05, c * .1, Math.atan2(x0 - x1, y1 - y0), 0, 7); g.fill(); }
    // ---- 沈む艦(海面の泡より下)
    if (o.sink && t > FALL + .1) ship(g, o, t);
    // ---- 波紋・衝撃の輪
    for (const q of B.R) { const u = (t - q.t0) / q.life; if (u <= 0 || u >= 1) continue; const x = X(q.x), y = Y(q.y);
      if (q.flash) { const R = c * q.flash * (.7 + u * .8), f = g.createRadialGradient(x, y - c * .1, 0, x, y - c * .1, R); f.addColorStop(0, `rgba(255,252,235,${.95 * (1 - u)})`); f.addColorStop(.35, `rgba(255,214,120,${.7 * (1 - u)})`); f.addColorStop(1, 'rgba(255,140,40,0)'); g.globalAlpha = 1; g.globalCompositeOperation = 'lighter'; g.fillStyle = f; g.fillRect(x - R, y - c * .1 - R, R * 2, R * 2); g.globalCompositeOperation = 'source-over'; continue; }
      const e = q.shock ? 1 - Math.pow(1 - u, 3) : 1 - Math.pow(1 - u, 1.8), R = c * q.rad * e, w = c * q.w * (1 - u * .5); g.globalAlpha = q.a * Math.pow(1 - u, 1.3); g.lineWidth = w; g.strokeStyle = '#f7fcfd'; g.beginPath(); g.ellipse(x, y, R, R * .84, 0, 0, 7); g.stroke(); if (!q.shock) { g.globalAlpha *= .5; g.strokeStyle = '#2f5563'; g.beginPath(); g.ellipse(x, y + w * .9, R * 1.01, R * .85, 0, 0, 7); g.stroke(); } }
    // ---- もや・火・泡
    for (const p of B.P) { const a = t - p.t0; if (a <= 0 || a >= p.life) continue; const u = a / p.life; let x, y, z = 0, al, r;
      if (p.t === 'foam') { const e = 1 - Math.pow(1 - u, 2.4); x = p.x + (p.tx - p.x) * e; y = p.y + (p.ty - p.y) * e; r = p.r0 + (p.r1 - p.r0) * e; al = p.a * ss(0, .06, u) * (1 - ss(.35, 1, u)); }
      else { const k = p.drag ? (1 - Math.exp(-p.drag * a)) / p.drag : a; x = p.x + p.vx * k; y = p.y + p.vy * k; z = p.z + p.vz * k - p.g * a * a / 2; if (z < 0) { if (p.g > 3) continue; z = 0; } r = p.r0 + (p.r1 - p.r0) * (1 - Math.pow(1 - u, 1.7)); al = p.a * ss(0, .08, u) * (1 - ss(p.t === 'fire' ? .55 : .4, 1, u)); }
      if (al < .01) continue; const R = r * c * 1.7; let cs = p.c; if (p.t === 'fire') { const h = u * 2.6 + p.hot * .9; cs = FIRE[Math.min(3, Math.floor(h))]; }
      g.globalAlpha = al; const s = puff(cs[0], cs[1], p.m), px = X(x), py = Y(y, z); if (p.s) { const n = p.s * u, C = Math.cos(n), N = Math.sin(n); g.setTransform(o.k * C, o.k * N, -o.k * N, o.k * C, o.ox + px * o.k, o.oy + py * o.k); g.drawImage(s, -R, -R, R * 2, R * 2); g.setTransform(o.k, 0, 0, o.k, o.ox, o.oy); } else g.drawImage(s, px - R, py - R, R * 2, R * 2); }
    // ---- しぶき・破片・火の粉(動く向きへ伸ばす)
    g.lineCap = 'round'; for (const d of B.D) { const a = t - d.t0; if (a <= 0 || a >= d.life) continue; const k = d.spark ? (1 - Math.exp(-3 * a)) / 3 : a, z = d.vz * k - G * a * a / 2; if (z < 0) continue; const x = X(d.x + d.vx * k), y = Y(d.y + d.vy * k, z), dt = .022, vy = (d.vy - (d.vz - G * a) * TILT) * dt * c, vx = d.vx * dt * c, u = a / d.life;
      if (d.chip) { g.globalAlpha = 1 - ss(.85, 1, u); g.fillStyle = d.glow && u < .35 ? '#ff9b3a' : '#241b16'; const w = d.r * c, q = d.s * a, C = Math.cos(q) * w, N = Math.sin(q) * w; g.beginPath(); g.moveTo(x + C * 1.5, y + N * 1.5); g.lineTo(x - N * .7, y + C * .7); g.lineTo(x - C * 1.2, y - N * 1.2); g.lineTo(x + N * .8, y - C * .8); g.fill(); continue; }
      g.globalAlpha = d.spark ? 1 - u : .92 * (1 - ss(.8, 1, u)); g.strokeStyle = d.spark ? '#ffd488' : '#ffffff'; g.lineWidth = Math.max(.7, d.r * c * 2 * (d.spark ? 1 : 1 - u * .3)); g.beginPath(); g.moveTo(x - vx, y - vy); g.lineTo(x + .01, y); g.stroke(); }
    g.globalAlpha = 1;
  }
  // 沈む艦: 艦の絵が現れて焼け、艦尾から水に入る。水に入った所は海の色に溶け、境目に泡が立つ
  function ship(g, o, t) {
    const s = o.sink, c = o.c, im = img(`assets/board/ship-${s.idx}${s.horiz ? '' : 'v'}.webp`); if (!im.complete || !im.naturalWidth) return;
    const w = ((s.horiz ? s.len : 1) + .42) * c, h = ((s.horiz ? 1 : s.len) + .42) * c, x = (s.x - .12) * c, y = (s.y - .12) * c, show = ss(FALL + .1, FALL + .34, t), p = cl((t - s.t1) / (s.t2 - s.t1)), e = Math.pow(p, .95), L = s.len + .3, cut = L * e, roll = Math.sin(t * 5) * .012 * (1 - p);
    if (!s.cv) { s.cv = document.createElement('canvas'); s.cv.width = Math.ceil(w * o.k); s.cv.height = Math.ceil(h * o.k); }
    const q = s.cv.getContext('2d'); q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, s.cv.width, s.cv.height); q.scale(o.k, o.k); q.globalCompositeOperation = 'source-over'; q.drawImage(im, 0, 0, w, h); q.globalCompositeOperation = 'source-atop'; q.fillStyle = `rgba(26,18,14,${.2 + .28 * ss(FALL, s.t1, t)})`; q.fillRect(0, 0, w, h);
    // 水に入った側を海の色へ
    const a = (.12 + cut) * c, b = a + .55 * c, f = s.horiz ? q.createLinearGradient(a - .5 * c, 0, b, 0) : q.createLinearGradient(0, a - .5 * c, 0, b); f.addColorStop(0, 'rgba(94,134,148,.9)'); f.addColorStop(.5, 'rgba(78,116,130,.62)'); f.addColorStop(1, 'rgba(62,94,110,0)'); if (p > 0) { q.fillStyle = f; q.fillRect(0, 0, w, h); q.globalCompositeOperation = 'destination-out'; const f2 = s.horiz ? q.createLinearGradient(a - 1.7 * c, 0, a, 0) : q.createLinearGradient(0, a - 1.7 * c, 0, a); f2.addColorStop(0, 'rgba(0,0,0,.72)'); f2.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = f2; q.fillRect(0, 0, w, h); }
    const cx = x + w / 2, cy = y + h / 2, sc = 1 + .05 * ss(0, .5, p) * (1 - p) - .05 * p; g.save(); g.globalAlpha = show * (1 - .75 * ss(s.t2 - .1, s.t2 + .7, t)); g.translate(cx, cy); g.rotate(roll); g.scale(s.horiz ? 1 : sc, s.horiz ? sc : 1); g.drawImage(s.cv, -w / 2, -h / 2, w, h); g.restore();
    if (p > 0 && p < 1) { for (let i = 0; i < 9; i++) { const v = (i + .5) / 9 - .5, j = Math.sin(t * 9 + i * 2.1) * .06, u = s.x + cut + j - .05, m = v * .8, px = (s.horiz ? u : s.x + .5 + m) * c, py = (s.horiz ? s.y + .5 + m : s.y + cut + j - .05) * c, R = c * (.17 + .05 * Math.sin(t * 11 + i)); g.globalAlpha = .8 * ss(0, .06, p) * (1 - ss(.9, 1, p)); g.drawImage(puff(FOAM[0], FOAM[1], i & 3), px - R, py - R, R * 2, R * 2); } }
    g.globalAlpha = 1;
  }

  let run = null;
  window.BSFX = {
    FALL: FALL * 1000,
    warm() { masks(); for (const c of [MIST, FOAM, STEAM, ...SMOKE, ...FIRE]) for (let k = 0; k < 4; k++) puff(c[0], c[1], k); },
    play(layer, o) {
      this.warm(); if (run) run.stop(); const box = layer.getBoundingClientRect(), W = layer.offsetWidth, H = layer.offsetHeight, zoom = box.width / W || 1, k = Math.min(3, zoom * (window.devicePixelRatio || 1)), cv = document.createElement('canvas');
      const M = 3 * o.c, s = o.sink, l = Math.max(0, Math.min(o.x, s ? s.px : o.x) - M), t = Math.max(0, Math.min(o.y, s ? s.py : o.y) - 5.4 * o.c), rr = Math.min(W, Math.max(o.x, s ? s.px + (s.horiz ? s.len : 1) * o.c : 0) + M), bb = Math.min(H, Math.max(o.y, s ? s.py + (s.horiz ? 1 : s.len) * o.c : 0) + 2.2 * o.c); // 絵の広がる所だけの大きさ
      cv.width = Math.ceil((rr - l) * k); cv.height = Math.ceil((bb - t) * k); cv.style.cssText = `position:absolute;left:${l}px;top:${t}px;width:${rr - l}px;height:${bb - t}px;pointer-events:none`; layer.appendChild(cv);
      const g = cv.getContext('2d'), Q = { ...o, k, ox: -l * k, oy: -t * k, x0: o.x / o.c, y0: o.y / o.c, from: o.from || 1, sink: s ? { ...s, x: s.px / o.c, y: s.py / o.c } : null }, B = build(Q), T0 = performance.now(), E = [];
      const later = (html, x, y, w, h, at, kf, dur) => { const d = document.createElement('div'); d.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;opacity:0`; d.innerHTML = html; layer.insertBefore(d, cv); d.animate(kf, { duration: dur, delay: at * 1000, fill: 'both', easing: 'ease-out' }); E.push(d); };
      if (s) later(o.wreck, s.px, s.py, (s.horiz ? s.len : 1) * o.c, (s.horiz ? 1 : s.len) * o.c, Q.sink.t2 + .15, [{ opacity: 0 }, { opacity: 1 }], 800);
      else later(o.pin, o.x - o.c / 2, o.y - o.c / 2, o.c, o.c, FALL + (o.hit ? .62 : 1.02), [{ opacity: 0, transform: `translateY(${-o.c * .9}px) scale(1.25)` }, { opacity: 1, offset: .35 }, { opacity: 1, transform: 'none' }], 260);
      let on = true; run = { stop() { on = false; } };
      const tick = (now) => { if (!on || !cv.isConnected) return; const x = (now - T0) / 1000; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); if (x >= B.end) { on = false; return; } g.setTransform(k, 0, 0, k, Q.ox, Q.oy); draw(g, Q, B, Math.max(0, x)); requestAnimationFrame(tick); }; requestAnimationFrame(tick); return B.end * 1000;
    },
  };
})();
