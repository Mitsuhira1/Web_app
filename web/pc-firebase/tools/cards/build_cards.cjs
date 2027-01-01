/* トランプの札の画像を作る。node tools/cards/build_cards.cjs(playwright が要る)
 * 絵の元: tools/cards/src/*.svg = Adrian Kennard の札(https://www.me.uk/cards/ 、CC0。npm の @heruka_urgyen/react-playing-cards 0.5.0 に入っている物)。
 * 人物の絵だけを使い、番号・マークの大きさと並び・色・裏の模様はこの道具で組み直す。
 * SCALE=2 で、4K などの細かい画面用の 2 倍の絵(名前に @2x)
 * 出力: assets/cards/faces.webp(横 13 = 2〜A、縦 4 = ♠♥♦♣)・faces-j.webp(小さく出す時の、字の大きい札。並びは同じ)・joker.webp・back.webp(赤) */
const fs = require('fs'), path = require('path'); const { chromium } = require('playwright');
const SRC = path.join(__dirname, 'src'), OUT = path.join(__dirname, '../../assets/cards'); fs.mkdirSync(OUT, { recursive: true });
const W = 240, H = 336, INK = '#17161b', RED = '#c4242b', BLUE = '#27488f', GOLD = '#e6b23d', PAPER = '#fffdf6';
const rd = (f) => fs.readFileSync(path.join(SRC, f + '.svg'), 'utf8').replace(/<\?xml[^>]*>/, '');
const sym = (s, id) => (s.match(new RegExp(`<symbol id="${id}"[\\s\\S]*?</symbol>`)) || [''])[0];
const pathD = (s) => s.match(/ d="([^"]+)"/)[1];
const SUIT = 'SHDC', RANK = '23456789TJQKA';
// マークの形(1200×1200 の真ん中が原点)
const SD = Object.fromEntries([...SUIT].map((s) => [s, pathD(sym(rd('K' + s), `S${s}K`))]));
// 番号の字(線で描いた、札の字の形)
const RD = Object.fromEntries([...RANK].map((r) => [r, pathD(sym(rd(r + 'S'), `VS${r}`))]));
const col = (s) => (s === 'H' || s === 'D' ? RED : INK);
SD.D = 'M0 -500C75 -330 215 -150 385 0C215 150 75 330 0 500C-75 330 -215 150 -385 0C-215 -150 -75 -330 0 -500Z';   // ひし形は、実物と同じく辺が少し内へ反る
const pip = (s, x, y, h, rot = 0) => `<path d="${SD[s]}" fill="${col(s)}" transform="translate(${x},${y}) rotate(${rot}) scale(${h / 1000})"/>`;
/* 寸法は実物(63×88mm の札)に合わせる: 絵札の枠=幅 7 割・高さ 8 割、マーク=幅の約 2 割、列は幅の 29%・50%・71%、行は高さの 18%〜82%、角の番号=高さの約 1 割 */
const rank = (r, s, x, y, h, w, t = 118) => `<path d="${RD[r]}" fill="none" stroke="${col(s)}" stroke-width="${t}" stroke-linecap="square" stroke-miterlimit="1.5" vector-effect="none" transform="translate(${x},${y}) scale(${w / 720},${h / 1050})"/>`;
const index = (r, s) => rank(r, s, -103, -137, 42, r === 'T' ? 27 : 26, 118) + pip(s, -103, -100, 25);
const Yt = 108, C2 = 50, COLS = { 2: [[0, -Yt]], 3: [[0, -Yt], [0, 0]], 4: [[1, -Yt]], 5: [[1, -Yt], [0, 0]], 6: [[1, -Yt], [1, 0]], 7: [[1, -Yt], [1, 0], [0, -54]], 8: [[1, -Yt], [1, 0], [0, -54]], 9: [[1, -Yt], [1, -36], [0, 0]], T: [[1, -Yt], [1, -36], [0, -72]] };
// ---- 彫り模様(唐草)の部品: 先へ細くなる渦・茎・葉
const n1 = (v) => Math.round(v * 100) / 100;
const ribbon = (P, w) => { const L = [], R = []; P.forEach(([x, y], i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], k = Math.hypot(dx, dy) || 1, h = w(i / (P.length - 1)) / 2; L.push([x - dy / k * h, y + dx / k * h]); R.unshift([x + dy / k * h, y - dx / k * h]); }); return 'M' + [...L, ...R].map(([x, y]) => n1(x) + ' ' + n1(y)).join('L') + 'Z'; };
const spiral = (cx, cy, r, a0, turns, dir) => Array.from({ length: 61 }, (_, i) => { const t = i / 60, a = (a0 + dir * turns * 360 * t) * Math.PI / 180, q = r * Math.pow(1 - t, .82) + r * .1; return [cx + Math.cos(a) * q, cy + Math.sin(a) * q]; });
const bez = (p, n = 30) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [0, 1].map((k) => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * p[3][k]); });
const leaf = (x, y, a, l, w = .36, bend = .22) => `M0 0C${n1(l * .2)} ${n1(-l * w)} ${n1(l * .62)} ${n1(-l * (w + bend))} ${n1(l)} ${n1(-l * bend)}C${n1(l * .72)} ${n1(l * .06)} ${n1(l * .34)} ${n1(l * w * .55)} 0 0Z`.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (m, px, py) => { const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180); return n1(x + px * c - py * s) + ' ' + n1(y + px * s + py * c); });
// 渦 1 つ: 巻き・玉・外側に付く葉(葉の数と長さは渦の大きさなり)
function volute(cx, cy, r, a0, dir, turns = 1.45, leaves = 5) {
  const P = spiral(cx, cy, r, a0, turns, dir); let d = ribbon(P, (t) => r * (.2 - .11 * t));
  for (let i = 0; i < leaves; i++) { const k = Math.round((.06 + .4 * i / leaves) * 60), [x, y] = P[k], out = Math.atan2(y - cy, x - cx) * 180 / Math.PI; d += leaf(x, y, out + dir * 52, r * (.62 - .05 * i), .3, .2 * dir); }
  for (let i = 0; i < 3; i++) { const k = Math.round((.5 + .13 * i) * 60), [x, y] = P[k], inn = Math.atan2(cy - y, cx - x) * 180 / Math.PI; d += leaf(x, y, inn - dir * 60, r * (.3 - .05 * i), .32, .1 * dir); }
  const e = P[60]; return `<path d="${d}"/><circle cx="${n1(e[0])}" cy="${n1(e[1])}" r="${n1(r * .13)}"/>`;
}
const stem = (p, w0, w1) => `<path d="${ribbon(bez(p), (t) => w0 + (w1 - w0) * t)}"/>`;
const mir = (g) => [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([a, b]) => `<g transform="scale(${a},${b})">${g}</g>`).join('');
// スペードの A: 実物と同じく大きく、中に唐草の飾り
const aceS = () => { const g = `<path d="M0 26C-2 6 -1 -14 0 -34C1 -14 2 6 0 26Z"/>` + [1, -1].map((m) => `<g transform="scale(${m},1)">${volute(17, 1, 11, 200, 1, 1.3, 4)}${volute(11, -24, 7, 160, 1, 1.2, 3)}${stem([[0, 26], [2, 14], [4, 8], [6.8, -2.6]], 1.6, 2.2)}${stem([[0, -2], [1, -12], [2, -18], [4.6, -21.6]], 1.2, 1.4)}<path d="${leaf(3, 20, 20, 15, .3, -.2)}${leaf(27, 14, 40, 9, .3, .2)}"/></g>`).join('') + '<circle cy="-39" r="2.2"/><circle cy="-46" r="1.3"/>';
  return pip('S', 0, -2, 172) + `<path d="${SD.S}" fill="none" stroke="${PAPER}" stroke-width="13" transform="translate(0,-4) scale(.146)" clip-path="url(#nostem)"/><clipPath id="nostem"><rect x="-400" y="-520" width="800" height="862"/></clipPath><g fill="${PAPER}" transform="translate(0,2)">${g}</g>`; };
function pips(r, s) {
  if (r === 'A') return s === 'S' ? aceS() : pip(s, 0, 0, 78);
  let o = ''; for (const [c, y] of COLS[r]) for (const x of c ? [-C2, C2] : [0]) { o += pip(s, x, y, 52, 0); if (y < 0 && !(r === '7' && !c)) o += pip(s, x, -y, 52, 180); }
  return o;
}
function court(r, s) {
  let t = rd(r + s); t = t.replace(/fill="#FC4"/g, `fill="${GOLD}"`).replace(/stroke="#44F"/g, `stroke="${INK}"`).replace(/"#44F"/g, `"${BLUE}"`).replace(/"red"/g, `"${RED}"`).replace(/"black"/g, `"${INK}"`);
  const inner = t.slice(t.indexOf('>') + 1, t.lastIndexOf('</svg>')).replace(/<rect width="239"[^>]*><\/rect>/, '').replace(/(id="|href="#)/g, `$1${r}${s}_`);
  const w = 173, h = w * 260.8 / 164.8;
  return `<svg x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" viewBox="-83.4 -131.4 166.8 262.8" overflow="hidden">${inner}</svg>`;
}
const svgOf = (x) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="-120 -168 240 336" width="${W}" height="${H}"><rect x="-120" y="-168" width="240" height="336" fill="${PAPER}"/>${x}</svg>`;
const face = (r, s) => svgOf(`${'JQK'.includes(r) ? court(r, s) : pips(r, s)}${index(r, s)}<g transform="rotate(180)">${index(r, s)}</g>`);
// 小さく出す時(スマホの手札など)の札: 実物の「大きい字のトランプ」と同じ、角の番号を大きくして、マークは 1 つ
const faceJ = (r, s) => svgOf(rank(r, s, -70, -104, 104, r === 'T' ? 76 : 70, 128) + pip(s, -70, -14, 62) + ('JQK'.includes(r) ? `<g transform="translate(43,62) scale(.74)">${court(r, s)}</g>` : pip(s, 38, 84, 132)));
// ジョーカー: ほかの絵札と同じ色と線で描いた道化(この道具で描いた物)
function joker() {
  const L = 'JOKER', txt = (x, y) => [...L].map((c, i) => `<text x="${x}" y="${y + i * 25}" text-anchor="middle" font-family="Georgia,'DejaVu Serif',serif" font-weight="700" font-size="25" fill="${INK}">${c}</text>`).join('');
  const O = `stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"`, bell = (x, y, r = 8) => `<g transform="translate(${x},${y})"><circle r="${r}" fill="${GOLD}" ${O}/><path d="M${-r * .55} ${r * .15}h${r * 1.1}M0 ${r * .15}v${r * .6}" ${O} fill="none"/></g>`;
  const stripe = (d, c, id) => `<clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" fill="${c}"/><g clip-path="url(#${id})" stroke="${GOLD}" stroke-width="3.4">${Array.from({ length: 16 }, (_, i) => `<path d="M${-110 + i * 15} -110l-30 150"/>`).join('')}</g><path d="${d}" fill="none" ${O}/>`;
  const left = 'M-28 -22C-34 -58 -52 -74 -75 -68C-92 -63 -97 -44 -90 -26C-83 -40 -72 -46 -62 -35C-51 -23 -47 -8 -43 4Z', right = left.replace(/(-?\d+(?:\.\d+)?)[ ]?(-?\d+(?:\.\d+)?)/g, (m, x, y) => `${-x} ${y}`), mid = 'M-31 -18C-36 -62 -20 -99 12 -103C32 -105 44 -92 40 -76C30 -84 18 -78 19 -62C20 -46 30 -36 31 -18Z';
  const ruff = [-58, -36, -13, 13, 36, 58].map((x, i) => { const w = 27, y = 96 - Math.abs(x) * .42; return `<path d="M${x * .52 - 11} 60L${x + (x > 0 ? 6 : -6)} ${y}L${x * .52 + 11} 60Z" fill="${[RED, GOLD, BLUE][(i + (i > 2 ? 0 : 0)) % 3]}" ${O}/>${bell(x + (x > 0 ? 6 : -6), y + 6, 6)}`; }).join('');
  const face = `<path d="M-32 4C-36 38 -22 62 0 68C22 62 36 38 32 4C20 -4 -20 -4 -32 4Z" fill="${PAPER}" ${O}/><g fill="none" stroke="${BLUE}" stroke-width="2" stroke-linecap="round"><path d="M-24 14q8 -7 17 -1M24 14q-8 -7 -17 -1M-23 21q8 -6 15 0q-7 5 -15 0zM23 21q-8 -6 -15 0q7 5 15 0zM-1 20q-3 12 -5 17q4 4 9 1"/><path d="M-9 57q9 4 18 0"/></g><circle cx="-15" cy="21" r="2.6" fill="${INK}"/><circle cx="15" cy="21" r="2.6" fill="${INK}"/><path d="M-19 41C-10 47 10 47 19 41C13 55 -13 55 -19 41Z" fill="${RED}" stroke="${INK}" stroke-width="1.6"/><path d="M-15 43.5C-8 47 8 47 15 43.5C11 48 -11 48 -15 43.5Z" fill="${PAPER}"/><path d="M-24 30l4 5 -4 5 -4 -5zM24 30l4 5 -4 5 -4 -5z" fill="${RED}"/>`;
  const band = `<path d="M-44 2C-32 -18 32 -18 44 2L40 14C28 -4 -28 -4 -40 14Z" fill="${GOLD}" ${O}/>${[-28, -14, 0, 14, 28].map((x) => `<path d="M${x} ${-9 + Math.abs(x) * .22}l4 4.5 -4 4.5 -4 -4.5z" fill="${RED}"/>`).join('')}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-120 -168 240 336" width="${W}" height="${H}"><rect x="-120" y="-168" width="240" height="336" fill="${PAPER}"/><g transform="translate(6,8) scale(.86)">${ruff}${stripe(left, RED, 'j1')}${stripe(right, BLUE, 'j2')}${stripe(mid, RED, 'j3')}${bell(-90, -20)}${bell(90, -20)}${bell(41, -69)}${face}${band}</g>${txt(-97, -126)}<g transform="rotate(180)">${txt(-97, -126)}</g></svg>`;
}
/* 裏: 白いふち → 太い線と細い線 → 走る唐草の帯 → 細い線 → 唐草の面(上下左右が対称)→ 真ん中に楕円の飾り。
 * 実物の裏(1 色刷りの彫り模様)と同じ作り。色は 1 色で、模様は紙の白 */
function back(c, d) {
  const X = 105, Y = 153, xi = 90, yi = 138, p = PAPER;
  // 帯: 波の茎と、谷ごとの葉
  const run = (len, n) => { const w = len * 2 / n; let g = ''; for (let i = 0; i < n; i++) { const x = -len + w * i, up = i % 2 ? -1 : 1; g += `<path d="${ribbon(bez([[x, 0], [x + w * .3, -6.4 * up], [x + w * .7, -6.4 * up], [x + w, 0]], 14), () => 1.15)}${leaf(x + w * .5, -3.9 * up, up > 0 ? 62 : -62, 5.6, .4, .16 * up)}${leaf(x + w * .5, -3.9 * up, up > 0 ? 128 : -128, 5.2, .4, -.16 * up)}"/><circle cx="${n1(x + w * .5)}" cy="${n1(3.4 * up)}" r="1.05"/>`; } return g; };
  const mx = (X + xi) / 2, my = (Y + yi) / 2, flower = (x, y, r) => `<g transform="translate(${x},${y})">${[0, 90, 180, 270].map((a) => `<path d="${leaf(0, 0, a - 8, r, .42, .1)}${leaf(0, 0, a + 45, r * .62, .3, 0)}"/>`).join('')}<circle r="${r * .2}" fill="${c}"/></g>`;
  const band = `<g transform="translate(0,${-my})">${run(xi - 2, 12)}</g><g transform="translate(0,${my}) scale(1,-1)">${run(xi - 2, 12)}</g><g transform="translate(${-mx},0) rotate(-90)">${run(yi - 2, 18)}</g><g transform="translate(${mx},0) rotate(90)">${run(yi - 2, 18)}</g>` + [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => flower(a * mx, b * my, 6.6)).join('');
  // 面: 4 分の 1 を描いて折り返す。真ん中の飾りから出た茎が、渦を巻きながら角へ
  const q = volute(27, -72, 19, 118, -1, 1.5, 6) + volute(61, -38, 20, 160, 1, 1.5, 6) + volute(62, -92, 21, 96, 1, 1.5, 6) + volute(25, -112, 14.5, 60, 1, 1.4, 5) + volute(73, -5.5, 8.5, 210, 1, 1.2, 3)
    + stem([[0, -49], [4, -53], [10, -54], [18, -55]], 2.4, 3.6) + stem([[37, -14], [36, -24], [37, -30], [42, -32]], 2.2, 3.8) + stem([[42, -34], [40, -56], [58, -58], [61, -70]], 2.2, 3.8) + stem([[46, -76], [42, -92], [40, -92], [33, -99]], 1.6, 2.6)
    + `<path d="${leaf(0.6, -50, -72, 26, .24, .1)}${leaf(1, -92, -84, 24, .2, .08)}${leaf(0.8, -92, -40, 13, .3, .2)}${leaf(3, -126, -20, 11, .3, .2)}${leaf(42, -124, -20, 17, .3, .22)}${leaf(42, -124, 20, 12, .3, -.2)}${leaf(79, -128, -38, 9, .4, 0)}${leaf(76, -125, -80, 11, .32, .16)}${leaf(80, -121, 2, 9, .32, -.16)}${leaf(83, -68, 80, 15, .3, .2)}${leaf(82, -60, -70, 11, .3, -.2)}${leaf(40, -20, 8, 13, .3, .2)}${leaf(14, -86, 200, 9, .3, .1)}"/>`
    + [[8, -66, 1.5], [12, -61, 1.1], [44, -56, 1.6], [47, -62, 1.1], [84, -34, 1.4], [84, -28, 1], [48, -110, 1.5], [52, -116, 1.1], [10, -132, 1.3], [84, -82, 1.3], [44, -8, 1.3], [50, -13, 1], [60, -128, 1.4], [66, -130, 1]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('');
  // 真ん中: 楕円の枠に玉を並べ、中に花
  const beads = Array.from({ length: 36 }, (_, i) => { const a = i * Math.PI / 18; return `<circle cx="${n1(Math.cos(a) * 31.5)}" cy="${n1(Math.sin(a) * 41.5)}" r="1.35"/>`; }).join('');
  const pet = Array.from({ length: 8 }, (_, i) => `<g transform="scale(1,1.28) rotate(${i * 45})"><path d="M0 -4C5.4 -9 6.2 -15.6 0 -22.4C-6.2 -15.6 -5.4 -9 0 -4Z"/><path d="M0 -7.4C2.2 -10.6 2.4 -14.6 0 -18C-2.4 -14.6 -2.2 -10.6 0 -7.4Z" fill="${c}"/></g><g transform="scale(1,1.28) rotate(${i * 45 + 22.5})"><path d="M0 -13C1.7 -17 1.7 -20 0 -24.6C-1.7 -20 -1.7 -17 0 -13Z"/></g>`).join('');
  const mid = `<ellipse rx="38" ry="48.5" fill="${c}"/><g fill="none" stroke="${p}"><ellipse rx="36.6" ry="47" stroke-width="1.9"/><ellipse rx="27.4" ry="37.2" stroke-width="1.1"/></g>${beads}${pet}<circle r="3.4"/><circle r="1.5" fill="${c}"/>`;
  return svgOf(`<rect x="${-X}" y="${-Y}" width="${X * 2}" height="${Y * 2}" rx="4" fill="${c}"/><g fill="none" stroke="${p}"><rect x="${-X + 2.6}" y="${-Y + 2.6}" width="${X * 2 - 5.2}" height="${Y * 2 - 5.2}" rx="2" stroke-width=".9"/><rect x="${-xi - .4}" y="${-yi - .4}" width="${xi * 2 + .8}" height="${yi * 2 + .8}" stroke-width="1.7"/><rect x="${-xi + 2.4}" y="${-yi + 2.4}" width="${xi * 2 - 4.8}" height="${yi * 2 - 4.8}" stroke-width=".7"/></g><g fill="${p}">${band}${mir(q)}${mid}</g>`);
}
(async () => {
  const b = await chromium.launch(), K = +process.env.SCALE || 1, AT = K > 1 ? `@${K}x` : '', p = await b.newPage({ viewport: { width: W * 13, height: H * 4 }, deviceScaleFactor: K });
  const toWebp = async (html, w, h, out, q) => { await p.setViewportSize({ width: w, height: h }); await p.setContent(`<body style="margin:0;background:none"><style>svg{display:block}</style>${html}</body>`); const png = await p.screenshot({ type: 'png' });
    const data = await p.evaluate(async ({ s, q }) => { const im = new Image(); im.src = s; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0); return c.toDataURL('image/webp', q); }, { s: 'data:image/png;base64,' + png.toString('base64'), q }); const buf = Buffer.from(data.split(',')[1], 'base64'); fs.writeFileSync(path.join(OUT, out.replace('.webp', AT + '.webp')), buf); console.log(out, w, h, Math.round(buf.length / 1024) + 'KB'); };
  await toWebp(`<div style="display:grid;grid-template-columns:repeat(13,${W}px)">${[...SUIT].map((s) => [...RANK].map((r) => face(r, s)).join('')).join('')}</div>`, W * 13, H * 4, 'faces.webp', .86);
  await toWebp(`<div style="display:grid;grid-template-columns:repeat(13,${W}px)">${[...SUIT].map((s) => [...RANK].map((r) => faceJ(r, s)).join('')).join('')}</div>`, W * 13, H * 4, 'faces-j.webp', .84);
  await toWebp(joker(), W, H, 'joker.webp', .88); await toWebp(back('#b3262c', '#8f1a20'), W, H, 'back.webp', .88);
  await b.close();
})();
