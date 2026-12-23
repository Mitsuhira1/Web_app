// インカの黄金のタイルの絵(100×100)。アンデスの織物の「トカプ」のように、角ばった形と平らな色だけで刷った厚紙のタイル。
// 宝石 = 紙の地に石と数字、障害 = 種類ごとの色の地に白い絵、遺物 = 黄土の地にトゥミ(儀式の小刀)。光・ぼかし・金の縁は使わない。
// 盤(石積み)の画像は tools/build_ruin.py、テント・駒・宝石の画像は tools/board_art/items.mjs。
(() => {
'use strict';
const PAPER = '#EFE2C6', INK = '#2E251D', TURQ = '#2E8A82', TURQ_D = '#1E615E', TURQ_L = '#8FC2B4', OCHRE = '#C28B32', RED = '#A8432F';
const half = (s) => `${s}<g transform="translate(100 0) scale(-1 1)">${s}</g>`;
const svg = (s) => `<svg viewBox="0 0 100 100" aria-hidden="true">${s}</svg>`;
// 段々のふち飾り: 四隅に階段の形
const steps = (c) => [0, 90, 180, 270].map((a) => `<path transform="rotate(${a} 50 50)" d="M7 7H21V10.500H17.500V14H14V17.500H10.500V21H7Z" fill="${c}"/>`).join('');
const card = (g, c, s, bare) => svg(`<rect width="100" height="100" fill="${PAPER}"/><rect x="3.500" y="3.500" width="93" height="93" fill="${g}"/>${bare ? '' : steps(c)}${s}`);
// 切り出した石 1 つ(明るい面・中の面・暗い面)
const gem = (x, y, k, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})"><path d="M-9 -7L-1 -11 8 -8 12 1 6 10 -4 12 -12 4Z" fill="${TURQ}"/><path d="M-9 -7L-1 -11 1 -3 -6 1Z" fill="${TURQ_L}"/><path d="M-1 -11L8 -8 1 -3Z" fill="#5FAFA2"/><path d="M8 -8L12 1 6 10 1 -3Z" fill="${TURQ_D}"/><path d="M-9 -7L-6 1 -4 12 -12 4Z" fill="#46A196"/></g>`;
const GEMS = { // 数の多い石ほど、石の山が大きい
  1: [[50, 27, 1.15, 0]], 2: [[39, 28, 1, -8], [61, 28, 1, 10]], 3: [[32, 29, .95, -10], [50, 24, 1.05, 0], [68, 29, .95, 12]],
  5: [[29, 30, .85, -14], [43, 22, .9, -4], [58, 22, .9, 8], [71, 30, .85, 14], [50, 33, .8, 0]],
  7: [[27, 31, .8, -16], [39, 21, .85, -6], [51, 19, .85, 2], [63, 21, .85, 10], [74, 31, .8, 16], [43, 34, .78, -4], [58, 34, .78, 6]],
};
const pile = (v) => GEMS[v <= 1 ? 1 : v === 2 ? 2 : v <= 4 ? 3 : v <= 7 ? 5 : 7].map((g) => gem(...g)).join('');
const gems = (v) => card(PAPER, TURQ, `${pile(v)}<text x="50" y="74.500" text-anchor="middle" font-family="Dela Gothic One" font-size="35" fill="${INK}">${v}</text>`);
const HZ = {
  // 毒蛇: 段々に折れて進む胴、四角い頭、二股の舌
  snake: ['#52693C', `<path d="M17 84.500H84V66.500H28V48.500H62V36" fill="none" stroke="${PAPER}" stroke-width="11.500" stroke-linejoin="miter"/><path d="M19 84.500H84V66.500H28V48.500H62V42" fill="none" stroke="#52693C" stroke-width="4" stroke-dasharray="4 4.200"/><path d="M9 80.500H14.500V88.500H9ZM40 14H70V19H76V38H70V41H46V37H32V27H36V20H40Z" fill="${PAPER}"/><path d="M47 21H55V29H47ZM32 32.500H46V35.500H32Z" fill="${INK}"/><path d="M34 29.500H25V25H18.500V28.500H21.500V34H18.500V37.500H25V33H34Z" fill="${RED}"/>`, 1],
  // 毒蜘蛛: ひし形の胴に、折れた足が 8 本
  spider: ['#5A4760', half(`<path d="M42 43L31 36V22H27.500M40 49L25 45 18 34H13M40 56L25 60 18 71H13M42 62L32 70V83H28" fill="none" stroke="${PAPER}" stroke-width="4.600" stroke-linejoin="miter" stroke-linecap="square"/>`) + `<path d="M50 38L58 46H62V68H58V74H54V79H46V74H42V68H38V46H42Z" fill="${PAPER}"/><path d="M50 21L60 29V39L50 45 40 39V29Z" fill="${PAPER}"/><path d="M44.500 29H48V33H44.500ZM52 29H55.500V33H52ZM50 50L56 57 50 64 44 57Z" fill="${INK}"/><path d="M47 35.500H53V38.500H47Z" fill="${RED}"/>`],
  // ミイラ: 網で包んだ荷(ミイラ包み)に、四角い仮面の頭
  mummy: ['#7D5B3F', `<path d="M27 88V60L34 52H66L73 60V88Z" fill="${PAPER}"/><path d="M27 70L45 52M27 84L59 52M38 88L73 53.500M52 88L73 67M66 88L73 81M73 70L55 52M73 84L41 52M62 88L27 53.500M48 88L27 67M34 88L27 81" stroke="#7D5B3F" stroke-width="2.200"/><path d="M30 14H70V18H74V46H68V52H32V46H26V18H30Z" fill="${INK}"/><path d="M33 22H67V44H62V49H38V44H33Z" fill="${PAPER}"/><path d="M37 28H46V34H37ZM54 28H63V34H54ZM48 30H52V39H48ZM42 42.500H58V45.500H42Z" fill="${INK}"/><path d="M33 22H67V25H33ZM29 26H32V40H29ZM68 26H71V40H68Z" fill="${RED}"/>`],
  // 炎: 段々に立ちのぼる火
  fire: ['#A8432F', `<path d="M18 86V62H24V50H30V60H35V38H41V24H46V14H52V28H58V40H62V32H67V46H72V58H77V52H82V86Z" fill="${PAPER}"/><path d="M27 86V70H33V74H38V52H44V40H49V52H54V60H59V54H64V66H69V72H74V86Z" fill="${OCHRE}"/><path d="M39 86V76H45V64H51V72H56V68H61V86Z" fill="#A8432F"/>`],
  // 落石: 石積みが崩れて落ちてくる
  rock: ['#56636C', `<path d="M10 10H40V20H28V27H10ZM60 10H90V32H78V20H60Z" fill="${PAPER}"/><path d="M12.500 18H38M24 10V18M19 18V27M62 15H88M74 10V15M82 15V32" stroke="#56636C" stroke-width="2.200"/><path d="M42 27L58 24 64 34 58 45 44 44 37 35ZM66 48L80 46 87 57 79 69 65 66 61 56ZM22 47L37 49 42 61 34 72 19 69 14 57ZM45 65L58 63 65 74 57 88 42 87 36 76Z" fill="${PAPER}"/><path d="M58 24L64 34 58 45 53 34ZM80 46L87 57 79 69 74 57ZM37 49L42 61 34 72 30 60ZM58 63L65 74 57 88 52 75Z" fill="#B7B3A2"/><path d="M24 33V42M31 31V43M70 37V43M77 35V42M50 50V59" stroke="${PAPER}" stroke-width="2.600"/>`, 1],
};
// 遺物: トゥミ(半月の刃と、冠をかぶった神の顔)
const tumi = `<path d="M22 40C22 21 34 11 50 11S78 21 78 40L70 40C70 27 62 19.500 50 19.500S30 27 30 40Z" fill="${PAPER}"/>${[-60, -36, -12, 12, 36, 60].map((a) => `<path transform="rotate(${a} 50 40)" d="M47.500 12.500L50 17.500 52.500 12.500Z" fill="${INK}"/>`).join('')}<path d="M33 27H67V54H59V60H41V54H33Z" fill="${PAPER}"/><path d="M33 27H67V32H33ZM38 37H46V43H38ZM54 37H62V43H54ZM48 39H52V48H48ZM42 51H58V54H42Z" fill="${INK}"/><path d="M25 42H31V50H25ZM69 42H75V50H69ZM44 60H56V68H44Z" fill="${PAPER}"/><path d="M20 68H80C78 81 66 89.500 50 89.500S22 81 20 68Z" fill="${PAPER}"/><path d="M27 72.500H73C70 80 61 84.800 50 84.800S30 80 27 72.500Z" fill="none" stroke="${INK}" stroke-width="1.800"/>`;
const artifact = card(OCHRE, INK, tumi);
// 裏: 段々の十字(チャカナ)
const back = card('#6E4A33', PAPER, `<path d="M41 18H59V27H68V36H77V41H82V59H77V64H68V73H59V82H41V73H32V64H23V59H18V41H23V36H32V27H41Z" fill="${PAPER}"/><path d="M44 25H56V33H64V41H75V59H64V67H56V75H44V67H36V59H25V41H36V33H44Z" fill="#6E4A33"/><path d="M50 36L64 50 50 64 36 50Z" fill="${PAPER}"/><path d="M50 43L57 50 50 57 43 50Z" fill="${OCHRE}"/>`);
const hazard = Object.fromEntries(Object.entries(HZ).map(([k, [g, s, bare]]) => [k, card(g, PAPER, s, bare)]));
const tile = (c) => c.kind === 'gem' ? gems(c.value) : c.kind === 'artifact' ? artifact : hazard[c.hazard] || back;
const idol = `<svg viewBox="18 9 64 82" aria-hidden="true">${tumi.split(PAPER).join(OCHRE)}</svg>`;
// メニューの絵(画像は tools/build_game_icons.cjs で作る): 石畳の上に、毒蛇のタイルと遺物のタイル
const put = (s, x, y, w, r) => `<g transform="rotate(${r} ${x + w / 2} ${y + w / 2})" filter="url(#xSh)">${s.replace('<svg ', `<svg x="${x}" y="${y}" width="${w}" height="${w}" `)}</g>`;
AR.incangold = I('<rect width="100" height="100" fill="#A8946F"/><rect width="100" height="100" filter="url(#xNo)" opacity=".25"/>', put(hazard.snake, 8, 12, 48, -7) + put(artifact, 38, 36, 54, 6));
window.IncaArt = { tile, back, hazard, artifact, idol, COLOR: Object.fromEntries(Object.entries(HZ).map(([k, [g]]) => [k, g])) };
})();
