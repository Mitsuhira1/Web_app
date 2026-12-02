'use strict';
// 承認済み sample-2d.png の人物。平塗り＋セル影だけで描く共有 SVG リグ。
// 座標は既存の大砲と共通: 頭(0,-128)、肩(±58,-69)、腰 y=26。
// 表示専用。表情の選択・動作・ゲーム進行は munage.js が担当する。
window.MunageArt = (() => {
  const INK = '#432719', HAIR = '#302018', SKIN = '#ffc49d';
  const SHADE = '#e6a27c', BLUSH = '#ff9b83', CREAM = '#fff0cf';
  const outline = `stroke="${INK}" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round"`;
  const line = (d, width = 1.7, color = INK) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const body = d => `<path d="${d}" fill="${SKIN}" ${outline}/>`;
  const rig = (name, x, y, art) => `<g class="mg-${name}" style="transform-box:view-box;transform-origin:${x}px ${y}px">${art}</g>`;

  // 毛の両端を細くし、胸の左右とおなかの流れに沿わせる。
  function chestHair() {
    const tufts = [[8,-73,5,3],[21,-72,6,3],[35,-69,5,4],[47,-64,5,6],
      [12,-62,6,2],[26,-60,6,3],[39,-56,6,4],[52,-52,4,6],
      [11,-51,6,2],[25,-48,6,2],[38,-44,6,3],[9,-40,5,2]];
    let d = '';
    for (const side of [-1, 1]) {
      for (const [x,y,dx,dy] of tufts) {
        for (let j = 0; j < 3; j++) {
          const a = side * (x + j * 2.1), b = y + j * 2.7;
          const c = side * (dx - j * .7), e = dy - j * .25;
          d += `M${a} ${b}q${c * .35} ${e * .3 - .8} ${c} ${e}q${-c * .68} ${-e * .22} ${-c} ${-e}z`;
        }
      }
    }
    for (const [y,n] of [[-32,5],[-17,5],[-2,5],[12,3]]) {
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * 3.1, lean = x * .35;
        d += `M${x} ${y}q${lean - .8} 3 ${lean} 8q${-lean + 1.4} -4 ${-lean} -8z`;
      }
    }
    return `<path class="mg-chest-hair" d="${d}" fill="${HAIR}"/>`;
  }

  function eyes(mode) {
    if (mode === 'relief') return line('M-29 -125 Q-20 -116 -11 -125 M11 -125 Q20 -116 29 -125', 2.2);
    if (mode === 'scream') return line('M-29 -131 L-14 -125 L-29 -119 M29 -131 L14 -125 L29 -119', 2.5);
    if (mode === 'dazed') return line('M-22 -128 c-6 -4 -11 4 -5 8 c6 4 12 -5 5 -10 c-8 -5 -17 7 -8 14 M20 -128 c-6 -4 -11 4 -5 8 c6 4 12 -5 5 -10 c-8 -5 -17 7 -8 14', 1.6);
    const alarm = mode === 'shock' || mode === 'panic';
    const scared = mode === 'scared';
    const rx = alarm ? 11.6 : 11.1, ry = alarm ? 13 : 12.2;
    const pupil = alarm ? 2.35 : scared ? 3 : 3.65;
    const shift = alarm ? 0 : scared ? -3.2 : 5.1;
    return [-1,1].map(s => `<ellipse cx="${s * 18}" cy="-125" rx="${rx}" ry="${ry}" fill="#fffdf8" stroke="${HAIR}" stroke-width="1.8"/>
      <g class="mg-pupil"><ellipse cx="${s * 18 + shift}" cy="${alarm ? -124 : -124.4}" rx="${pupil}" ry="${pupil + .25}" fill="${HAIR}"/></g>`).join('')
      + (scared ? line('M-29 -130 Q-20 -136 -9 -129 M7 -129 Q18 -136 29 -130', 1.25) : '');
  }

  function eyebrows(mode) {
    if (mode === 'relief') return `<path d="M-33 -141 Q-24 -148 -10 -140 Q-7 -136 -12 -136 Q-24 -142 -32 -137 Q-36 -136 -33 -141 M33 -141 Q24 -148 10 -140 Q7 -136 12 -136 Q24 -142 32 -137 Q36 -136 33 -141" fill="${HAIR}"/>`;
    if (mode === 'scared' || mode === 'panic') return `<path d="M-34 -143 C-25 -144 -15 -146 -10 -153 C-7 -157 -4 -149 -8 -144 C-14 -138 -24 -137 -33 -137 C-37 -137 -38 -141 -34 -143 M34 -143 C25 -144 15 -146 10 -153 C7 -157 4 -149 8 -144 C14 -138 24 -137 33 -137 C37 -137 38 -141 34 -143" fill="${HAIR}"/>${line('M-3 -150 Q-5 -145 -3 -142 M3 -150 Q5 -145 3 -142', .9, '#9a6049')}`;
    if (mode === 'shock' || mode === 'scream') return `<path d="M-34 -146 C-25 -156 -12 -151 -7 -143 Q-6 -138 -11 -139 C-19 -145 -25 -147 -32 -141 Q-36 -140 -34 -146 M34 -146 C25 -156 12 -151 7 -143 Q6 -138 11 -139 C19 -145 25 -147 32 -141 Q36 -140 34 -146" fill="${HAIR}"/>`;
    return `<path d="M-34 -141 C-29 -148 -17 -150 -8 -143 Q-4 -138 -10 -137 C-21 -142 -26 -141 -32 -137 Q-37 -136 -34 -141 M34 -142 C26 -149 17 -149 8 -142 Q4 -138 9 -137 C19 -142 26 -143 32 -138 Q37 -136 34 -142" fill="${HAIR}"/>`;
  }

  function mouth(mode) {
    if (mode === 'relief') return `<path d="M-9 -89 Q0 -77 9 -89 Q0 -85 -9 -89Z" fill="#a14a35"/>${line('M-10 -89 Q0 -79 10 -89', 1.6)}`;
    if (mode === 'shock' || mode === 'scream' || mode === 'panic') {
      const big = mode === 'scream';
      return `<path d="M0 -98 C${big ? -14 : -10} -98 ${big ? -14 : -10} -72 0 -72 C${big ? 14 : 10} -72 ${big ? 14 : 10} -98 0 -98Z" fill="#7f251f" stroke="${INK}" stroke-width="1.8"/>
        <path d="M${big ? -9 : -6} -80 Q0 -87 ${big ? 9 : 6} -80 Q6 -73 0 -74 Q-6 -74 ${big ? -9 : -6} -80Z" fill="#d55947"/>`;
    }
    if (mode === 'dazed') return line('M-9 -86 Q-4 -91 0 -86 T9 -86', 1.8);
    if (mode === 'scared') return `<path d="M-10 -85 Q-6 -92 0 -89 Q6 -92 10 -85 Q0 -87 -10 -85Z" fill="#fff4dc" stroke="${INK}" stroke-width="1.45"/>`;
    return line('M-10 -87 Q-6 -92 0 -87 T10 -87', 1.9);
  }

  function head(mode = 'worry') {
    const face = ['worry','restless','scared','panic','shock','scream','relief','dazed'].includes(mode) ? mode : 'worry';
    const panic = face === 'panic';
    const sweat = face !== 'relief' && face !== 'dazed';
    return rig('head', 0, -83, `
      ${body('M-41 -136 C-57 -141 -59 -122 -48 -116 Q-44 -114 -40 -117Z M41 -136 C57 -141 59 -122 48 -116 Q44 -114 40 -117Z')}
      <path d="M-46 -130 Q-51 -131 -49 -123 M46 -130 Q51 -131 49 -123" fill="none" stroke="${SHADE}" stroke-width="2.3" stroke-linecap="round"/>
      ${body('M-43 -135 C-44 -159 -24 -176 0 -176 C25 -176 44 -160 44 -136 C44 -112 32 -81 4 -79 C-24 -77 -42 -107 -43 -135Z')}
      <path d="M27 -167 C40 -152 39 -132 35 -116 C31 -99 18 -86 3 -81 C28 -81 42 -109 44 -133 C45 -148 39 -160 27 -167Z" fill="${SHADE}"/>
      <path d="M-35 -153 C-33 -162 -18 -172 -9 -171 Q-5 -161 -19 -157Z" fill="#ffdfbd"/>
      ${panic ? `<path class="mg-distress-shadow" d="M-39 -147 Q0 -174 39 -147 L37 -128 Q24 -135 15 -131 Q0 -139 -15 -131 Q-25 -135 -37 -128Z" fill="#9a82bd" opacity=".62"/>
        <g class="mg-distress-lines" fill="none" stroke="#625189" stroke-width="1.2" stroke-linecap="round"><path d="M-30 -151v13 M-24 -154v14 M-18 -157v14 M-12 -158v13 M-6 -159v13 M0 -160v14 M6 -159v13 M12 -158v13 M18 -157v14 M24 -154v14 M30 -151v13"/></g>` : ''}
      <path d="M-38 -163 C-49 -153 -49 -136 -43 -120 L-32 -126 C-38 -139 -39 -152 -36 -166Z M38 -163 C49 -153 49 -136 43 -120 L32 -126 C38 -139 39 -152 36 -166Z" fill="${HAIR}"/>
      ${line('M-32 -157 C-14 -173 14 -173 31 -157 M-34 -151 C-15 -168 14 -166 33 -152 M-29 -164 C-12 -179 12 -178 29 -163', 1.65, HAIR)}
      ${eyebrows(face)}
      <g class="mg-eyes" style="transform-box:view-box;transform-origin:0px -125px">${eyes(face)}</g>
      <ellipse cx="-29" cy="-108" rx="6.1" ry="4.3" fill="${BLUSH}"/><ellipse cx="29" cy="-108" rx="6.1" ry="4.3" fill="${BLUSH}"/>
      ${mouth(face)}
      <g class="mg-moustache" style="transform-box:view-box;transform-origin:0px -101px">
        <path d="M0 -105 C-12 -111 -26 -104 -37 -98 C-45 -94 -51 -96 -53 -103 C-55 -87 -42 -84 -28 -91 C-18 -96 -7 -96 0 -99 C7 -96 18 -96 28 -91 C42 -84 55 -87 53 -103 C51 -96 45 -94 37 -98 C26 -104 12 -111 0 -105Z" fill="${HAIR}" stroke="${HAIR}" stroke-width=".9" stroke-linejoin="round"/>
        <path d="M-48 -94 C-32 -93 -20 -107 -4 -104 C-18 -102 -30 -89 -43 -91Z M4 -104 C20 -107 32 -93 48 -94 C35 -89 22 -99 4 -104Z" fill="#493024"/>
      </g>
      <path d="M-10 -111 C-10 -123 10 -123 10 -111 C10 -100 -10 -100 -10 -111Z" fill="#ffac7d" stroke="${INK}" stroke-width="1.6"/>
      <ellipse cx="-3.7" cy="-114.4" rx="2.4" ry="1.8" fill="#ffe2c3"/>
      ${sweat ? `<g class="mn-sweat mg-sweat" fill="#91ddf5" stroke="#147aa8" stroke-width="1.3">
        <path d="M51 -148 C47 -141 46 -136 51 -135 C56 -135 55 -141 51 -148Z"/><path d="M-53 -140 C-57 -134 -57 -131 -53 -130 C-49 -130 -50 -134 -53 -140Z"/>
        ${panic ? '<path d="M57 -127 C54 -122 54 -119 57 -118 C61 -119 60 -122 57 -127Z"/>' : ''}</g>` : ''}
    `);
  }

  function torso() {
    return `<g class="mg-torso">
      ${body('M-72 29 C-79 12 -78 -16 -74 -39 C-70 -61 -63 -76 -46 -82 Q-31 -88 -15 -87 L-13 -94 H13 L15 -87 Q31 -88 46 -82 C63 -76 70 -61 74 -39 C78 -16 79 12 72 29 Q0 51 -72 29Z')}
      <path d="M44 -80 Q67 -66 68 -40 C62 -27 72 -23 70 -8 C69 15 47 31 18 37 Q53 36 72 29 C79 12 78 -16 74 -39 Q68 -73 44 -80Z" fill="${SHADE}"/>
      <path d="M-29 -84 Q0 -72 29 -84 Q18 -88 14 -88 H-14Z" fill="${SHADE}"/>
      ${line('M-61 -61 Q-68 -47 -62 -31 M61 -61 Q68 -47 62 -31', 1.8)}
      <ellipse cx="-43" cy="-38" rx="3.4" ry="2.7" transform="rotate(-20 -43 -38)" fill="#d47861" stroke="#934837" stroke-width=".8"/>
      <ellipse cx="43" cy="-38" rx="3.4" ry="2.7" transform="rotate(20 43 -38)" fill="#d47861" stroke="#934837" stroke-width=".8"/>
      <path d="M-44 -39 l1 -1 M42 -39 l1 1" stroke="#ffd8bb" stroke-width="1.2" stroke-linecap="round"/>
      ${chestHair()}
      ${line('M-3 24 Q0 21 4 24', 1.6)}
    </g>`;
  }

  // 互換 API。主要な手足は下で外形を描き、関節の太さを変えている。
  const arm = d => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="27" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${SKIN}" stroke-width="22.7" stroke-linecap="round"/>`;

  const hand = `<path d="M-13 -5 C-14 -12 -5 -14 2 -12 C10 -13 15 -7 15 -1 C18 3 15 10 11 11 C10 16 3 17 0 14 C-5 18 -11 14 -11 10 C-17 9 -18 1 -13 -5Z" fill="${SKIN}" ${outline}/>
    ${line('M-11 1 Q-6 2 -5 11 M-5 -1 Q1 2 1 13 M2 -3 Q9 0 8 10', 1.35)}
    <path d="M-13 -5 Q-16 5 -11 10 Q-12 13 -6 14 Q-3 17 0 14 Q8 17 11 11 Q6 13 2 10 Q-4 14 -8 8Z" fill="${SHADE}"/>`;
  const hands = [-1, 1].map(s => `<g class="mg-hand-${s < 0 ? 'left' : 'right'}" transform="translate(${s * 104} 8) scale(${-s} 1)">${hand}</g>`).join('');

  function cannonArm(s) {
    return rig(`arm-${s < 0 ? 'left' : 'right'}`, s * 58, -69, `<g transform="scale(${-s} 1)">
      ${body('M-54 -79 C-76 -78 -88 -58 -100 -39 C-110 -22 -119 -3 -112 9 C-109 17 -97 19 -91 10 C-89 3 -95 -6 -92 -15 C-86 -28 -72 -35 -64 -50Z')}
      <path d="M-106 -25 C-113 -5 -111 6 -103 11 Q-97 14 -93 10 C-95 20 -108 17 -112 9 C-119 -4 -111 -22 -106 -25Z" fill="${SHADE}"/>
      ${line('M-98 -19 Q-104 -17 -106 -12', 1.3)}
    </g>`);
  }

  function raisedArm(s) {
    return rig(`arm-${s < 0 ? 'left' : 'right'}`, s * 58, -69, `<g transform="scale(${-s} 1)">
      ${body('M-52 -79 C-65 -90 -79 -94 -83 -107 C-89 -119 -80 -138 -82 -151 C-83 -162 -93 -165 -100 -159 C-111 -151 -113 -121 -107 -103 C-102 -82 -83 -62 -65 -58Z')}
      <path d="M-101 -153 C-106 -125 -104 -107 -94 -95 Q-80 -78 -66 -73 L-65 -58 C-83 -62 -102 -82 -107 -103 C-113 -124 -110 -146 -101 -153Z" fill="${SHADE}"/>
      ${line('M-87 -106 Q-93 -108 -98 -105', 1.3)}
      <g transform="translate(-91 -157) rotate(-15)">${hand}</g>
    </g>`);
  }

  function foldedArm(s) {
    return rig(`arm-${s < 0 ? 'left' : 'right'}`, s * 58, -69, `<g transform="scale(${-s} 1)">
      ${body('M-54 -79 C-74 -76 -91 -50 -99 -32 C-111 -8 -106 8 -92 14 C-80 19 -66 15 -56 9 L-54 -9 C-66 -10 -72 -9 -78 -11 C-71 -23 -63 -37 -60 -50Z')}
      <path d="M-103 -14 Q-101 5 -84 8 Q-67 10 -56 2 L-56 9 C-66 15 -80 19 -92 14 Q-110 6 -103 -14Z" fill="${SHADE}"/>
      ${line('M-92 -23 Q-79 -25 -70 -16', 1.6)}
      <g transform="translate(-58 -1) rotate(-38)">${hand}</g>
    </g>`);
  }

  function shorts() {
    return `<g class="mg-shorts">
      <path d="M-72 26 Q0 47 72 26 C78 44 69 57 71 71 Q74 81 65 85 Q39 95 7 88 L0 74 L-5 88 Q-40 96 -66 84 C-76 80 -71 70 -72 61 Q-78 42 -72 26Z" fill="${CREAM}" ${outline}/>
      <g fill="#ce5947">
        <path d="M-65 31 L-57 34 Q-65 56 -60 86 L-68 83 Q-73 73 -68 59 Q-73 43 -65 31Z M-47 37 L-38 39 Q-45 67 -41 90 L-50 89 Q-53 63 -47 37Z M-26 41 L-17 42 L-21 90 L-30 91Z M-5 43 H4 L2 74 L-5 88 L-10 89Z M16 42 L25 41 Q28 66 23 91 L14 90 Q19 64 16 42Z M37 39 L46 37 Q52 63 47 90 L38 91 Q45 66 37 39Z M57 34 L65 31 Q73 44 68 59 Q68 70 69 82 L61 86 Q63 70 61 60 Q65 45 57 34Z"/>
      </g>
      <path d="M-69 70 Q-31 87 0 80 Q42 82 71 67 L71 76 Q45 96 7 88 L0 74 L-5 88 Q-39 96 -66 84Z" fill="#ac633e" opacity=".18"/>
      ${line('M-40 75 Q-16 83 0 80 M0 74 L0 80 Q20 86 41 76', 1.1, '#a16d4e')}
      <path d="M-72 25 Q0 53 72 25 Q76 30 72 36 Q0 64 -72 36 Q-76 30 -72 25Z" fill="#295b7d" stroke="${INK}" stroke-width="2"/>
      <path d="M-70 27 Q0 54 70 27 L70 31 Q0 59 -70 31Z" fill="#3c779b"/>
    </g>`;
  }

  function leg(s, flying) {
    const art = flying
      ? `${body('M-54 76 C-57 89 -62 101 -75 111 C-86 117 -96 122 -101 134 C-110 132 -117 140 -113 147 C-109 155 -98 155 -90 149 Q-79 143 -81 137 C-62 127 -47 116 -40 105 Q-28 92 -29 79Z')}
         <path d="M-53 79 Q-47 102 -78 124 Q-86 131 -90 140 Q-101 149 -111 145 C-105 156 -96 151 -90 149 Q-79 143 -81 137 C-62 127 -47 116 -40 105 Q-28 92 -29 79Z" fill="${SHADE}"/>
         ${line('M-96 139 Q-101 143 -100 149 M-90 136 Q-94 142 -93 146 M-57 111 Q-62 109 -67 111',1.3)}`
      : `${body('M-60 78 C-60 96 -56 112 -48 132 C-60 133 -67 139 -66 147 C-66 154 -56 157 -49 154 C-44 160 -35 159 -31 155 C-21 157 -17 151 -20 142 Q-24 134 -21 127 C-13 108 -13 93 -19 80Z')}
         <path d="M-59 84 Q-37 98 -20 91 Q-13 107 -24 126 Q-29 138 -23 147 Q-20 152 -31 155 C-21 157 -17 151 -20 142 Q-24 134 -21 127 C-13 108 -13 93 -19 80Z" fill="${SHADE}"/>
         ${line('M-48 132 Q-41 129 -33 131 M-55 140 Q-64 143 -58 152 M-46 141 Q-55 147 -49 154 M-35 143 Q-44 147 -37 156',1.5)}`;
    return rig(`leg-${s < 0 ? 'left' : 'right'}`, s * 35, 75, `<g transform="${s < 0 ? '' : flying ? 'translate(3 4) rotate(-43 35 75) ' : ''}scale(${-s} 1)">${art}</g>`);
  }

  const inCannon = (mode = 'worry') => `${cannonArm(-1)}${cannonArm(1)}${torso()}${head(mode)}`;
  const flyer = (mode = 'scream') => `${leg(-1,false)}${leg(1,false)}${raisedArm(-1)}${raisedArm(1)}${torso()}${shorts()}${head(mode)}`;
  const full = (mode = 'worry') => `${leg(-1,false)}${leg(1,false)}${torso()}${shorts()}${foldedArm(-1)}${foldedArm(1)}${head(mode)}`;

  return Object.freeze({defs: '', head, torso, arm, hands, inCannon, flyer, full});
})();
