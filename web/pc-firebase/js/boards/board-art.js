/* 立体に見せる盤の共通部分(2026-12-21)。
 * 盤と駒の絵は、前もって 3D で描いた画像(assets/board/*.webp。tools/build_board_art.cjs で作る)。
 * ここには「画像を描いた時と同じカメラ」の計算だけを置き、画面ではマス・駒・当たり判定をその位置に並べる。
 * カメラの数字を変えたら、必ず画像も作り直す(道具もこのファイルを読む)。 */
(() => {
  // 盤の上の座標: x = 右、y = 奥、z = 上。原点は盤の表面のまん中。phi = 見おろす角度(90 で真上)、d = 目までの距離
  // 返すのは画面の座標(x 右・y 下、単位は盤の座標と同じ)と、その場所の大きさの倍率 s
  function camera(phiDeg, d, box) {
    const a = phiDeg * Math.PI / 180, S = Math.sin(a), C = Math.cos(a);
    const p = (x, y, z = 0) => { const s = d / (d + y * C - z * S); return { x: x * s - box.l, y: box.t - (y * S + z * C) * s, s }; };
    // 画面の座標 → 盤の表面の座標(駒を放した場所のマスを求める時に使う)
    const inv = (X, Y) => { const v = box.t - Y, y = v * d / (S * d - v * C), s = d / (d + y * C); return { x: (X + box.l) / s, y }; };
    return { phiDeg, d, box, w: box.r - box.l, h: box.t - box.b, p, inv };
  }
  // box = 画面に出す四角(盤の形がちょうど入る広さ。影は画像の余白 pad に描いてあり、四角の外へはみ出して見せる)
  const CAMS = {
    kaya: camera(64, 45, { l: -5.34, r: 5.34, b: -5.74, t: 4.7 }),    // 将棋・5五将棋・五目ならべ・碁(板 10.1 × 11.0、厚み 1.5)
    chess: camera(60, 32, { l: -4.92, r: 4.92, b: -4.47, t: 3.76 }),   // チェス・チェッカー(板 9.1 × 9.1、厚み .55)
  };
  const DIR = 'assets/board/';
  // 駒の絵(1 枚ずつの画像)。w・h = 絵の大きさ、ax・ay = 置く点(マスのまん中)が絵の左上からどこにあるか。単位は盤の座標
  const SPR = {
    koma: { w: 1.3, h: 1.34, ax: .58, ay: .66 },
    chess: { w: 1.9, h: 1.6, ax: .62, ay: 1.12 },
    man: { w: 1.24, h: 1.16, ax: .56, ay: .66 },
    go: { w: 1.4, h: 1.3, ax: .62, ay: .62 },
    top: { w: 1.3, h: 1.3, ax: .6, ay: .6 },   // 真上から見た丸い駒(半径 .4)。リバーシ・バックギャモン・ヘックス・チャイニーズチェッカー・ウサギと猟犬
    hare: { w: 1.3, h: 1.7, ax: .6, ay: 1 },   // 耳のあるウサギ
  };
  const U = 10, PAD = .6; // 画面の SVG では 1 マス = 10。PAD = 盤の画像のまわりの影の余白(tools/board_art/items.mjs と同じ)
  const n3 = (v) => +v.toFixed(3);
  // 絵を 1 度に読んでおき、手番ごとに描き直しても点滅しないようにする
  // 4K・WQHD など細かい画面か(2 倍の細かさの絵を使う。css/twelve.css の下地の絵と同じ条件)
  const FINE = matchMedia('(min-width:2200px),(min-width:1400px) and (min-resolution:1.2dppx)').matches ? '@2x' : '';
  const kept = new Map(), preload = (names) => names.forEach((n) => { if (!kept.has(n)) { const im = new Image(); im.src = DIR + n + '.webp'; kept.set(n, im); } });
  // 1 つの盤を SVG で描く道具。at = 盤の座標 → SVG の座標、quad = 盤の上の四角、img = 駒の絵(k = 大きさの倍率)
  function stage(cam) {
    const W = cam.w * U, H = cam.h * U;
    const at = (x, y, z = 0) => { const q = cam.p(x, y, z); return { x: q.x * U, y: q.y * U, s: q.s * U }; };
    const pts = (...a) => a.map(([x, y, z]) => { const q = at(x, y, z || 0); return `${n3(q.x)},${n3(q.y)}`; }).join(' ');
    return { cam, W, H, at,
      open: (name, label) => `<svg class="b3d" viewBox="0 0 ${n3(W)} ${n3(H)}" role="img" aria-label="${label}"><image href="${DIR}${name}.webp" x="${-PAD * U}" y="${-PAD * U}" width="${n3(W + 2 * PAD * U)}" height="${n3(H + 2 * PAD * U)}" pointer-events="none"/>`,
      quad: (x0, y0, x1, y1) => pts([x0, y0], [x1, y0], [x1, y1], [x0, y1]),
      line: (x0, y0, x1, y1) => { const a = at(x0, y0), b = at(x1, y1); return `M${n3(a.x)} ${n3(a.y)}L${n3(b.x)} ${n3(b.y)}`; },
      img: (kind, name, q, k = 1, attr = '') => { const o = SPR[kind], s = q.s * k; return `<image href="${DIR}${name}.webp" x="${n3(q.x - o.ax * s)}" y="${n3(q.y - o.ay * s)}" width="${n3(o.w * s)}" height="${n3(o.h * s)}" ${attr}/>`; },
      // 盤に置いた丸(つぶれて見える)。r = 盤の座標での半径
      disc: (x, y, r, attr, z = 0) => { const q = at(x, y, z); return `<ellipse cx="${n3(q.x)}" cy="${n3(q.y)}" rx="${n3(r * q.s)}" ry="${n3(r * q.s * Math.sin(cam.phiDeg * Math.PI / 180))}" ${attr}/>`; } };
  }
  // 真上から見た丸い駒(SVG の目盛りのまま置く)。r = 見せたい半径
  const top = (name, x, y, r, attr = '', kind = 'top') => { const o = SPR[kind], s = r / .4; return `<image href="${DIR}${name}.webp" x="${n3(x - o.ax * s)}" y="${n3(y - o.ay * s)}" width="${n3(o.w * s)}" height="${n3(o.h * s)}" ${attr}/>`; };
  // 真上から見た盤の絵。W・H = viewBox、u = 絵の 1 単位が SVG のいくつか(tools/board_art/items.mjs の flat と同じ)。影の余白ぶん外へはみ出して置く
  const flat = (name, W, H, u) => { const p = .5 * u; return `<image href="${DIR}${name}.webp" x="${n3(-p)}" y="${n3(-p)}" width="${n3(W + 2 * p)}" height="${n3(H + 2 * p)}" pointer-events="none"/>`; };
  window.BOARDART = { camera, CAMS, SPR, DIR, U, PAD, stage, top, flat, preload, FINE };
})();
