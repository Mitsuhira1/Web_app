// コヨーテの札の絵(100×140)。印刷した札に見えるように、平らなインクの色だけで描く(光・ぼかし・色のぼかし変わりは使わない)。
// 絵には意味がある: 1〜5 はその数だけコヨーテがいる / 0 は誰もいない / 10〜20 は大きな 1 匹 / マイナスは暗がりで目だけが光る / ?は足跡だけ。
// 数字の字は CSS の --cy-num(css/twelve.css)。織物の絵(assets/coyote/)は tools/build_coyote_rug.py。
(() => {
'use strict';
const INK = '#2B2420', PAPER = '#F1E7D2', BRICK = '#8C4332';
const DOG = 'M66 3 72 6 66.5 16.5 74 13.5 72.5 18.5 65 28.5C65.5 37 69 43 68.5 53L67 71 69 90.5 74.5 96H62L58.5 76C57 82 56.5 89 57.5 96H31C26 96 23.500 93.500 23 90 16 91.500 8 88.500 3 80 10 83 17 82.500 24 78 26.500 68 31 60 37.500 51 43 43.500 46 37 46.500 30L39.500 27.500 48.500 21 55.500 17.500Z';
// x, y = 足もとの真ん中。s = 大きさ。flip = 左向き
const dog = (x, y, s, fill, flip) => `<path d="${DOG}" fill="${fill}" transform="translate(${flip ? x + 45 * s : x - 45 * s} ${y - 96 * s}) scale(${flip ? -s : s} ${s})"/>`;
const eyes = (x, y) => `<path d="M${x - 5.5} ${y}q2.200-2.600 4.400 0-2.200 1.800-4.400 0zM${x + 1.1} ${y}q2.200-2.600 4.400 0-2.200 1.800-4.400 0z" fill="#E3B567"/>`;
const paw = (x, y, r, f) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(.62)" fill="${f}"><ellipse cx="0" cy="3" rx="4.200" ry="3.400"/><ellipse cx="-5" cy="-2.500" rx="1.900" ry="2.700"/><ellipse cx="-1.700" cy="-5" rx="1.900" ry="2.800"/><ellipse cx="1.700" cy="-5" rx="1.900" ry="2.800"/><ellipse cx="5" cy="-2.500" rx="1.900" ry="2.700"/></g>`;
const star = (x, y, k = 1) => `<path d="M${x} ${y - 4.5 * k}l${1.2 * k} ${3.3 * k} ${3.3 * k} ${1.2 * k} ${-3.3 * k} ${1.2 * k} ${-1.2 * k} ${3.3 * k} ${-1.2 * k} ${-3.3 * k} ${-3.3 * k} ${-1.2 * k} ${3.3 * k} ${-1.2 * k}z" fill="#E3B567"/>`;
const PACK = { 1: [[72, 1]], 2: [[34, 0], [71, 1]], 3: [[24, 0], [50, 0], [77, 1]], 4: [[18, 0], [39, 0], [60, 1], [82, 1]], 5: [[15, 0], [32, 0], [50, 0], [68, 1], [86, 1]] };
const T = {
  low: { sky: PAPER, near: '#C08A3E', ink: INK },
  ten: { sky: '#E6B863', near: BRICK, ink: INK },
  zero: { sky: '#E2D9C6', near: '#8B8272', ink: INK },
  night: { sky: '#2F3E4C', near: '#18222B', ink: PAPER },
  twice: { sky: '#C97F3A', near: '#54301D', ink: PAPER },
  max: { sky: BRICK, near: '#4A2119', ink: PAPER },
  ask: { sky: '#4C6B68', near: '#22332F', ink: PAPER },
};
// 数字。マイナスと矢印は字によって形が大きく違うので、線で描く
function figure(s, cx, base, size, fill) {
  const neg = s[0] === '−', d = neg ? s.slice(1) : s, w = d.length * size * .6, mw = neg ? size * .3 : 0, gap = neg ? size * .1 : 0, x0 = cx - (w + mw + gap) / 2;
  return (neg ? `<rect x="${x0}" y="${base - size * .42}" width="${mw}" height="${size * .13}" fill="${fill}"/>` : '') + `<text x="${x0 + mw + gap + w / 2}" y="${base}" font-size="${size}" text-anchor="middle" fill="${fill}">${d}</text>`;
}
const arrow = (x, y, w, f) => `<path d="M${x} ${y - 2.6}h${w - 9}v-5l9 7.600-9 7.600v-5h${9 - w}z" fill="${f}"/>`;
function face(c) {
  let t, big = '', scene = '', idx;
  if (c.kind === 'num') {
    const v = c.value; idx = String(v).replace('-', '−'); big = figure(idx, 50, 75, idx.length > 2 ? 48 : idx.length === 2 ? 58 : 74, '@');
    if (v < 0) { t = T.night; scene = v <= -10 ? eyes(30, 113) + eyes(66, 119) : eyes(62, 116); }
    else if (v === 0) t = T.zero;
    else if (v >= 10) { t = T.ten; scene = dog(v === 10 ? 70 : v === 15 ? 50 : 32, 124, .44, INK, v === 20); }
    else { t = T.low; scene = (PACK[v] || PACK[1]).map(([x, f]) => dog(x, 119, v > 3 ? .24 : .29, INK, f)).join(''); }
  } else if (c.kind === 'zero_reshuffle') { t = T.night; idx = '0'; big = figure('0', 50, 75, 74, '@'); scene = star(17, 38) + star(84, 30, .8) + star(82, 68) + star(20, 74, .7); }
  else if (c.kind === 'double') { t = T.twice; idx = '×2'; big = `<path d="M17 44l5-5 9 9 9-9 5 5-9 9 9 9-5 5-9-9-9 9-5-5 9-9z" fill="@"/>` + figure('2', 68, 75, 62, '@'); scene = dog(27, 121, .32, '#23150F') + dog(73, 121, .32, '#23150F', 1); }
  else if (c.kind === 'max0') { t = T.max; idx = ''; big = `<text x="50" y="45" font-size="29" text-anchor="middle" fill="@" textLength="76" lengthAdjust="spacingAndGlyphs">MAX</text>${arrow(17, 72, 30, '@')}` + figure('0', 68, 88, 46, '@'); }
  else { t = T.ask; idx = '?'; big = figure('?', 50, 77, 74, '@'); scene = paw(22, 126, 60, '#8FA8A2') + paw(38, 119, 66, '#8FA8A2') + paw(55, 124, 72, '#8FA8A2') + paw(72, 117, 66, '#8FA8A2'); }
  const small = idx ? (idx === '×2' ? `<text x="9" y="19" font-size="11.500" fill="@">×2</text>` : figure(idx, idx.length > 2 ? 21 : idx.length === 2 ? 16.5 : 13.5, 19.5, 12.5, '@')) : '';
  return `<svg viewBox="0 0 100 140" aria-hidden="true"><rect width="100" height="140" rx="6" fill="${PAPER}"/><svg x="5" y="5" width="90" height="130" viewBox="5 5 90 130"><rect width="100" height="140" fill="${t.sky}"/><path d="M0 108C14 105 24 113 40 112S66 104 80 107 96 112 100 110V140H0Z" fill="${t.near}"/>${scene}</svg>${(small + big).replaceAll('@', t.ink)}<rect x="5" y="5" width="90" height="130" fill="none" stroke="${INK}" stroke-width=".9"/></svg>`;
}
// 裏: 敷物と同じ、段々の菱形
const back = (() => {
  const S = 5, dia = (cx, cy, r, f) => { let d = ''; for (let i = -r; i <= r; i++) { const w = (r - Math.abs(i)) * S + S / 2; d += `M${cx - w} ${cy + i * S - S / 2}h${2 * w}v${S}h${-2 * w}z`; } return `<path d="${d}" fill="${f}"/>`; };
  const corners = [[10, 10], [90, 10], [10, 130], [90, 130]].map(([x, y]) => dia(x, y, 5, PAPER) + dia(x, y, 4, '#C08A3E') + dia(x, y, 1, BRICK)).join('');
  return `<svg viewBox="0 0 100 140" aria-hidden="true"><rect width="100" height="140" rx="6" fill="${PAPER}"/><svg x="5" y="5" width="90" height="130" viewBox="5 5 90 130"><rect width="100" height="140" fill="${BRICK}"/>${dia(50, 70, 8, PAPER)}${dia(50, 70, 7, INK)}${corners}${dog(50, 92, .46, PAPER)}</svg><rect x="5" y="5" width="90" height="130" fill="none" stroke="${INK}" stroke-width=".9"/></svg>`;
})();
// 宣言の吹き出し。dx, dy = 言った人のいる向き
function balloon(w, h, dx, dy) {
  const k = 15, b = 11, side = Math.abs(dx) * h > Math.abs(dy) * w;
  const q = Math.max(-.5, Math.min(.5, side ? dy / (Math.abs(dx) || 1) : dx / (Math.abs(dy) || 1)));
  const X = w / 2 - 2, Y = h / 2 - 2, r = 9;
  const top = !side && dy < 0 ? `H${q * X - b}L${q * X * 1.5} ${-Y - k} ${q * X + b} ${-Y}` : '', right = side && dx > 0 ? `V${q * Y - b}L${X + k} ${q * Y * 1.5} ${X} ${q * Y + b}` : '';
  const bot = !side && dy >= 0 ? `H${q * X + b}L${q * X * 1.5} ${Y + k} ${q * X - b} ${Y}` : '', left = side && dx <= 0 ? `V${q * Y + b}L${-X - k} ${q * Y * 1.5} ${-X} ${q * Y - b}` : '';
  return `<svg class="cy3-bal" style="width:${w + 2 * k}px;height:${h + 2 * k}px" viewBox="${-w / 2 - k} ${-h / 2 - k} ${w + 2 * k} ${h + 2 * k}" aria-hidden="true"><path d="M${-X + r} ${-Y}${top}H${X - r}Q${X} ${-Y} ${X} ${-Y + r}${right}V${Y - r}Q${X} ${Y} ${X - r} ${Y}${bot}H${-X + r}Q${-X} ${Y} ${-X} ${Y - r}${left}V${-Y + r}Q${-X} ${-Y} ${-X + r} ${-Y}Z" fill="${PAPER}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/></svg>`;
}
window.CoyoteArt = { face, back, balloon };
// メニューの絵(画像は tools/build_game_icons.cjs で作る)
const small = (svg, x, y, w, r) => `<g transform="rotate(${r} ${x + w / 2} ${y + w * .7})" filter="url(#xSh)">${svg.replace('<svg viewBox="0 0 100 140"', `<svg x="${x}" y="${y}" width="${w}" height="${w * 1.4}" viewBox="0 0 100 140" font-family="Bevan"`)}</g>`;
AR.coyote = I('<rect width="100" height="100" fill="#8C6F55"/><rect width="100" height="100" filter="url(#xNo)" opacity=".25"/>',
  small(face({ kind: 'num', value: 5 }), 9, 27, 32, -11) + small(face({ kind: 'num', value: -10 }), 59, 27, 32, 11) + small(back, 32, 18, 36, 0));
})();
