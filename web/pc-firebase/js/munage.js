'use strict';
// 胸毛絶体絶命(黒ひげ危機一髪がモチーフ)。サーカスの舞台の大砲に胸毛のおっさん。順にボタンを押し、点火スイッチを押した人がおっさんを飛ばす。
// 坊主めくりと同じく boardMatch の上で動く(ひとりで遊ぶ・みんなで遊ぶ)。点火スイッチの場所はホストの手元だけに置く。
// 承認済み人物見本: docs/mockups/munage/20261128-man-redesign/。人物・寸劇・音は専用ファイルへ分離。
const munageGame = (() => {
  const art = window.MunageArt;

  const DEFS = `${art.defs}<defs>
    <linearGradient id="mnIron" x1="0" x2="1"><stop stop-color="#2a2e33"/><stop offset=".18" stop-color="#6c747e"/><stop offset=".3" stop-color="#9aa3ad"/><stop offset=".48" stop-color="#4b5159"/><stop offset=".85" stop-color="#23262a"/><stop offset="1" stop-color="#15171a"/></linearGradient>
    <linearGradient id="mnGold" x1="0" x2="1"><stop stop-color="#6b4a1c"/><stop offset=".2" stop-color="#e9c77a"/><stop offset=".35" stop-color="#fff0c0"/><stop offset=".55" stop-color="#b78a3f"/><stop offset="1" stop-color="#5d3f15"/></linearGradient>
    <linearGradient id="mnWood" x2="0" y2="1"><stop stop-color="#b98952"/><stop offset="1" stop-color="#7d5430"/></linearGradient>
    <linearGradient id="mnWoodTop" x2="0" y2="1"><stop stop-color="#d4a86f"/><stop offset="1" stop-color="#b98952"/></linearGradient>
    <linearGradient id="mnDrum" x1="0" x2="1"><stop stop-color="#16285a"/><stop offset=".3" stop-color="#3d63b8"/><stop offset=".55" stop-color="#2a4a96"/><stop offset="1" stop-color="#121f45"/></linearGradient>
    <radialGradient id="mnDrumTop" cx=".4" cy=".35"><stop stop-color="#e0574b"/><stop offset="1" stop-color="#a2241d"/></radialGradient>
    <filter id="mnBlur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="9"/></filter>
    <filter id="mnBlurL" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="26"/></filter>
    <clipPath id="mnMouthBack"><path d="M380 -80 H620 V186 A110 29 0 0 1 390 186 Z"/></clipPath>
  </defs>`;
  const star = (x, y, r) => { let p = ''; for (let i = 0; i < 10; i++) { const a = Math.PI / 5 * i - Math.PI / 2, k = i % 2 ? r * .45 : r; p += `${(x + Math.cos(a) * k).toFixed(1)},${(y + Math.sin(a) * k).toFixed(1)} `; } return `<polygon points="${p}"/>`; };
  const band = (y, w) => `<path d="M${500 - w} ${y} A${w} ${w * .27} 0 0 0 ${500 + w} ${y} L${500 + w} ${y + 13} A${w} ${w * .27} 0 0 1 ${500 - w} ${y + 13} Z" fill="url(#mnGold)" stroke="#5a3c16" stroke-width="1.6"/>`;

  // 大砲(太鼓の台・砲床・臼砲)。man: 中のおっさんを描くか
  function cannon(man) {
    return `
      <!-- 太鼓の台 -->
      <ellipse cx="500" cy="470" rx="182" ry="42" fill="#0e1838"/>
      <path d="M318 412 V470 A182 42 0 0 0 682 470 V412 Z" fill="url(#mnDrum)"/>
      <g fill="#f3cf6a">${[350, 400, 450, 500, 550, 600, 650].map((x, i) => star(x, 444 + Math.sin((x - 500) / 182 * 1.4) * 14, i % 2 ? 9 : 12)).join('')}</g>
      <path d="M318 416 A182 42 0 0 0 682 416 M318 464 A182 42 0 0 0 682 464" fill="none" stroke="url(#mnGold)" stroke-width="7"/>
      <ellipse cx="500" cy="412" rx="182" ry="42" fill="url(#mnDrumTop)" stroke="url(#mnGold)" stroke-width="6"/>
      <!-- 砲床 -->
      <path d="M372 336 L628 336 L640 400 L360 400 Z" fill="url(#mnWood)" stroke="#5a3a21" stroke-width="2.4"/>
      <path d="M384 318 L616 318 L628 336 L372 336 Z" fill="url(#mnWoodTop)" stroke="#5a3a21" stroke-width="2"/>
      <rect x="402" y="336" width="14" height="64" fill="#3d4248"/><rect x="584" y="336" width="14" height="64" fill="#3d4248"/>
      ${[409, 591].map(x => `<circle cx="${x}" cy="352" r="3.4" fill="#c9cdd2"/><circle cx="${x}" cy="384" r="3.4" fill="#c9cdd2"/>`).join('')}
      <!-- 臼砲 -->
      <path d="M404 340 C376 312 378 270 394 246 C404 230 414 218 418 196 L582 196 C586 218 596 230 606 246 C622 270 624 312 596 340 Z" fill="url(#mnIron)" stroke="#121417" stroke-width="2.6"/>
      ${band(298, 112)}${band(236, 96)}
      <circle cx="388" cy="300" r="15" fill="url(#mnGold)" stroke="#5a3c16" stroke-width="2"/><circle cx="612" cy="300" r="15" fill="url(#mnGold)" stroke="#5a3c16" stroke-width="2"/>
      <path d="M606 262 C640 262 650 236 668 226" fill="none" stroke="#8a6a44" stroke-width="5" stroke-linecap="round"/>
      <circle class="mn-spark" cx="668" cy="226" r="0" fill="#ffd23f"/>
      <ellipse cx="500" cy="186" rx="110" ry="29" fill="url(#mnIron)" stroke="#121417" stroke-width="2.6"/>
      <ellipse class="mn-mouth" cx="500" cy="188" rx="90" ry="21" fill="#0c0a09"/>
      ${man ? `<g clip-path="url(#mnMouthBack)"><g class="mn-man"><g transform="translate(500 192) scale(.95)">${art.inCannon('worry')}</g></g></g>` : ''}
      <path d="M390 186 A110 29 0 0 0 610 186 L610 200 A110 29 0 0 1 390 200 Z" fill="url(#mnGold)" stroke="#5a3c16" stroke-width="2"/>
      <path d="M410 190 A90 21 0 0 0 590 190" fill="none" stroke="#0c0a09" stroke-width="3"/>
      ${man ? `<g class="mn-man"><g transform="translate(500 192) scale(.95)">${art.hands}</g></g>` : ''}`;
  }

  // ---- 盤: サーカスの舞台 ----
  const stripes = Array.from({length: 16}, (_, i) => `<rect x="${i * 62.5}" y="0" width="62.5" height="372" fill="${i % 2 ? '#f1e3c4' : '#b9302a'}"/>`).join('');
  function boardHtml(n, cols) {
    const rows = Math.ceil(n / cols), rowH = cols <= 6 ? 96 : 74, panelH = 20 + rows * rowH, H = 508 + panelH + 14;
    const planks = Array.from({length: 23}, (_, i) => { const x = -600 + i * 100, k = (372 + 420) / (H + 420); return `<line x1="${(500 + (x - 500) * k).toFixed(1)}" y1="372" x2="${x}" y2="${H}"/>`; }).join('');
    const curtain = side => `<g transform="${side < 0 ? '' : 'translate(1000 0) scale(-1 1)'}">
      <path d="M0 0 H150 C138 90 120 190 92 262 C80 292 92 330 112 372 L112 ${H} H0 Z" fill="url(#mnCurtain)" stroke="#4d0b0e" stroke-width="3"/>
      <path d="M84 262 C98 270 112 270 124 262" fill="none" stroke="url(#mnGold)" stroke-width="9" stroke-linecap="round"/>
      <circle cx="128" cy="270" r="9" fill="url(#mnGold)"/><path d="M124 278 L120 312 H136 L132 278 Z" fill="url(#mnGold)"/></g>`;
    const btn = (Math.min(rowH * .84, 780 / cols * .8) / H * 100).toFixed(2);
    return `<div class="mn-board" style="--cols:${cols};--rows:${rows};--ratio:${1000 / H};--btn:${btn}cqh;--top:${(518 / H * 100).toFixed(2)}%;--ph:${((panelH - 20) / H * 100).toFixed(2)}%">
    <svg class="mn-scene" viewBox="0 0 1000 ${H}" aria-hidden="true">
      ${DEFS}
      <defs>
        <linearGradient id="mnCurtain" spreadMethod="repeat" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="38" y2="0">
          <stop stop-color="#6a1014"/><stop offset=".45" stop-color="#b8323a"/><stop offset=".7" stop-color="#8e1b1f"/><stop offset="1" stop-color="#6a1014"/></linearGradient>
        <linearGradient id="mnFloor" x2="0" y2="1"><stop stop-color="#9c6a3b"/><stop offset=".4" stop-color="#c0894f"/><stop offset="1" stop-color="#a56f3d"/></linearGradient>
        <radialGradient id="mnWallShade" cx=".5" cy=".55" r=".65"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".6" stop-color="#2a0a06" stop-opacity=".18"/><stop offset="1" stop-color="#1a0504" stop-opacity=".6"/></radialGradient>
        <linearGradient id="mnBeam" x2="0" y2="1"><stop stop-color="#fff8dc" stop-opacity=".42"/><stop offset="1" stop-color="#fff8dc" stop-opacity="0"/></linearGradient>
        <linearGradient id="mnPanel" x2="0" y2="1"><stop stop-color="#2a3a66"/><stop offset="1" stop-color="#182346"/></linearGradient>
        <clipPath id="mnStage"><rect width="1000" height="${H}" rx="22"/></clipPath>
      </defs>
      <g clip-path="url(#mnStage)">
        ${stripes}
        <rect width="1000" height="372" fill="url(#mnWallShade)"/>
        <rect y="372" width="1000" height="${H - 372}" fill="url(#mnFloor)"/>
        <g stroke="#6e4422" stroke-width="2" opacity=".45">${planks}</g>
        <rect y="364" width="1000" height="12" fill="url(#mnGold)"/>
        <rect y="376" width="1000" height="16" fill="#000" opacity=".22"/>
        <path d="M430 -10 H570 L760 520 H240 Z" fill="url(#mnBeam)" filter="url(#mnBlur)"/>
        <ellipse cx="500" cy="456" rx="250" ry="56" fill="#fff4cc" opacity=".35" filter="url(#mnBlur)"/>
        <ellipse cx="516" cy="468" rx="170" ry="34" fill="#2a1406" opacity=".45" filter="url(#mnBlur)"/>
        ${curtain(-1)}${curtain(1)}
        <path d="M0 0 H1000 V62 H0 Z" fill="#8e1b1f"/>
        <path d="M0 62 ${Array.from({length: 10}, (_, i) => `Q${50 + i * 100} 100 ${100 + i * 100} 62`).join(' ')}" fill="#8e1b1f" stroke="url(#mnGold)" stroke-width="6"/>
        <g fill="url(#mnGold)">${Array.from({length: 9}, (_, i) => `<circle cx="${100 + i * 100}" cy="64" r="7"/><path d="M${96 + i * 100} 70 L${92 + i * 100} 96 H${108 + i * 100} L${104 + i * 100} 70 Z"/>`).join('')}</g>
        <path d="M0 20 H1000" stroke="url(#mnGold)" stroke-width="4" opacity=".8"/>
        <g transform="translate(500 478) scale(.8) translate(-500 -492)"><g class="mn-cannon">${cannon(true)}</g></g>
        <rect x="92" y="512" width="816" height="${panelH}" rx="22" fill="#000" opacity=".4" filter="url(#mnBlur)" transform="translate(6 8)"/>
        <rect x="92" y="508" width="816" height="${panelH}" rx="22" fill="url(#mnPanel)" stroke="url(#mnGold)" stroke-width="6"/>
        <rect x="106" y="522" width="788" height="${panelH - 28}" rx="14" fill="none" stroke="#f3cf6a" stroke-opacity=".35" stroke-width="1.5" stroke-dasharray="2 8" stroke-linecap="round"/>
      </g>
    </svg>
    <div class="mn-pop" aria-hidden="true"></div>
    <div class="mn-buttons" role="group" aria-label="ボタン">${Array.from({length: n}, (_, i) => `<button type="button" class="mn-btn" data-extra-mn="${i}" aria-label="ボタン ${i + 1}"><i><span>${i + 1}</span></i></button>`).join('')}</div>
  </div>`;
  }

  // 音はこのゲームだけで停止できる。スキップ・退出・非表示時に残さない。
  // 音は前の版に戻した(js/munage-oldsnd.js。2026-12-03 ユーザー指示)。新しい音 MunageAudio(munage-audio.js)は読み込まない
  // 音の部品が読めなかった時(通信の失敗など)も、アプリ全体を止めずに音なしで動かす(QA 2026-12-04: munage.js:100 の例外で全画面エラー)
  const snd = window.MunageOldSound && typeof window.MunageOldSound.create === 'function'
    ? window.MunageOldSound.create()
    : { play() {}, stop() {}, prepare() {} };

  // ---- 規則と進行(坊主めくりと同じく boardMatch の上で動く) ----
  const shuffleIdx = n => { const r = crypto.getRandomValues(new Uint32Array(1))[0]; return r % n; };
  let online = false, timer, secret = null, scoredId = null, anime = null, busyUntil = 0, panelHold = null;
  let effects = [], effectsFrame = 0;
  // performance.now は共通の設定/確認モーダルを開いている間止まる。
  // 表情の余韻も同じ時計で進め、閉じた瞬間に演出を飛ばさない。
  function cancelEffects() {
    cancelAnimationFrame(effectsFrame); effectsFrame = 0; effects = [];
  }
  function after(ms, run) {
    effects.push({at: performance.now() + ms, run});
    if (!effectsFrame) effectsFrame = requestAnimationFrame(tickEffects);
  }
  function tickEffects() {
    effectsFrame = 0;
    if (document.hidden) { cancelEffects(); return; }
    const now = performance.now(), due = effects.filter(e => e.at <= now);
    effects = effects.filter(e => e.at > now);
    for (const e of due) e.run();
    if (effects.length && !effectsFrame) effectsFrame = requestAnimationFrame(tickEffects);
  }
  function nerveMood(state) {
    const remaining = left(state);
    if (remaining <= Math.max(1, Math.round(state.n / 12))) return 'panic';
    if (remaining <= Math.ceil(state.n / 4)) return 'scared';
    if (remaining <= Math.ceil(state.n / 2)) return 'restless';
    return 'worry';
  }
  function setMood(board, state, mode = nerveMood(state)) {
    if (!board?.isConnected || boardMatch.state?.id !== state.id) return;
    board.dataset.nerve = nerveMood(state);
    if (board.dataset.mood === mode) return;
    board.dataset.mood = mode;
    const face = board.querySelector('.mg-head');
    if (!face) return;
    // 表情は、新しい顔を重ねて少しずつ入れ替える(前は 1 フレームで差し替わり、ほっとした顔から戻る時に不自然だった 2026-12-03)
    face.insertAdjacentHTML('afterend', art.head(mode));
    const next = face.nextElementSibling;
    if (!next || typeof face.animate !== 'function' || S.set.reduce) { face.remove(); return; }
    face.classList.remove('mg-head'); face.classList.add('mg-head-out');
    const ms = 260;
    next.animate([{opacity: 0}, {opacity: 1}], {duration: ms, easing: 'ease-out'});
    face.animate([{opacity: 1}, {opacity: 0}], {duration: ms, easing: 'ease-in', fill: 'forwards'}).onfinish = () => face.remove();
  }
  let prefs = {cpu: 2, first: 'player', buttons: 24, rule: 'lose', mode: 'cpu', humans: 2, passCpu: 0, names: [], ...store.get('munageSetup', {})};
  if (!Array.isArray(prefs.names)) prefs.names = [];
  const cpuDelay = {短い: 250, ふつう: 500, 長い: 900};
  function setup(id, on = false) { online = on; go('munageSetup'); }
  function setupHtml() {
    const pass = prefs.mode === 'pass';
    const modePanel = `<div class="panel"><h3>遊び方</h3><div class="row">${seg('munage:mode', [['cpu', 'CPUと対戦'], ['pass', '手番ごとに交代']], pass ? 'pass' : 'cpu', 'wide')}</div></div>`;
    // 手番ごとに交代: 同じ端末で、交代する人(2〜6 人)が順に押す。CPU も混ぜられる(合計 6 人まで)
    const maxCpu = 6 - prefs.humans, passCpu = Math.min(prefs.passCpu, maxCpu);
    const passPanels = setupPanel('人数と相手',
      setupRow('交代する人', seg('munage:humans', [2, 3, 4, 5, 6].map(n => [n, n + '人']), prefs.humans)) +
      setupRow('CPUの人数', seg('munage:passCpu', Array.from({length: maxCpu + 1}, (_, n) => [n, n ? n + '人' : 'なし']), passCpu)) +
      setupRow('最初の手番', seg('munage:first', [['player', '1人目'], ['random', 'ランダム']], prefs.first === 'random' ? 'random' : 'player')) +
      (passCpu ? setupRow('CPUの手番の長さ', seg('munage:pace', CPU_PACE_CHOICES, prefs.pace || 'inherit')) : '')) +
      setupPanel('手番ごとに交代', setupRow('1人目', `<b>${esc(meName())}</b>`) +
        Array.from({length: prefs.humans - 1}, (_, k) => setupRow(`${k + 2}人目`, `<span class="field"><input data-mnname="${k + 1}" value="${esc(prefs.names[k + 1] || '')}" placeholder="プレイヤー${k + 2}" maxlength="12" aria-label="${k + 2}人目の名前"></span>`)).join(''));
    const people = online ? extraParticipants(true) : modePanel + (pass ? passPanels : setupPanel('人数と相手',
      setupRow('CPUの人数', seg('munage:cpu', [1, 2, 3, 4, 5].map(n => [n, n + '人']), prefs.cpu)) +
      setupRow('最初の手番', seg('munage:first', [['player', '自分'], ['cpu', 'CPU'], ['random', 'ランダム']], prefs.first)) +
      setupRow('CPUの手番の長さ', seg('munage:pace', CPU_PACE_CHOICES, prefs.pace || 'inherit'))));
    const rule = setupPanel('ルール',
      setupRow('ボタンの数', seg('munage:buttons', [[12, '12個'], [24, '24個']], prefs.buttons)) +
      setupRow('おっさんを飛ばした人', seg('munage:rule', [['lose', '負け'], ['win', '勝ち']], prefs.rule)));
    return extraSetupLayout('munage', online, people, rule, 'data-munage-start', !online && pass ? {modeLabel: '手番ごとに交代'} : {});
  }
  function setOption(key, value) {
    if (key === 'cpu' && [1, 2, 3, 4, 5].includes(+value)) prefs.cpu = +value;
    if (key === 'first' && ['player', 'cpu', 'random'].includes(value)) prefs.first = value;
    if (key === 'pace' && CPU_PACE_CHOICES.some(([id]) => id === value)) prefs.pace = value;
    if (key === 'buttons' && [12, 24].includes(+value)) prefs.buttons = +value;
    if (key === 'rule' && ['lose', 'win'].includes(value)) prefs.rule = value;
    if (key === 'mode' && ['cpu', 'pass'].includes(value)) prefs.mode = value;
    if (key === 'humans' && [2, 3, 4, 5, 6].includes(+value)) { prefs.humans = +value; prefs.passCpu = Math.min(prefs.passCpu, 6 - prefs.humans); }
    if (key === 'passCpu' && +value >= 0 && +value <= 6 - prefs.humans) prefs.passCpu = +value;
    store.set('munageSetup', prefs);
    render();
  }
  // 手番ごとに交代の 2 人目以降の名前(入力のたびに保存。画面は描き直さない)
  function setName(i, value) { prefs.names[i] = String(value).slice(0, 12); store.set('munageSetup', prefs); }
  function start(again) {
    const rules = {buttons: prefs.buttons, rule: prefs.rule};
    const on = again ? !!boardMatch.state?.online : online;
    if (again && on) { if (netApi?.role !== 'host') return; boardMatch.reset(); }
    return boardMatch.start('munage', on, on ? rules : {...prefs, ...rules});
  }
  function initial(round) {
    let turn = 0;
    let pass = false;
    if (!round.online && round.mode === 'pass') {
      // 手番ごとに交代: 1 人目はこの端末の人、2 人目以降は local2, local3 …(同じ端末で順に押す)
      pass = true;
      const humans = [2, 3, 4, 5, 6].includes(+round.humans) ? +round.humans : 2;
      const names = Array.isArray(round.names) ? round.names : [];
      for (let i = 1; i < humans; i++) round.seats.push({id: 'local' + (i + 1), name: (names[i] || '').trim() || `プレイヤー${i + 1}`});
      const count = Math.max(0, Math.min(6 - humans, +round.passCpu || 0));
      for (let i = 0; i < count; i++) round.seats.push({id: i ? 'cpu' + (i + 1) : 'cpu', name: count === 1 ? 'CPU' : 'CPU ' + (i + 1)});
      if (round.first === 'random') turn = shuffleIdx(round.seats.length);
    } else if (!round.online) {
      const count = [1, 2, 3, 4, 5].includes(round.cpu) ? round.cpu : 2;
      for (let i = 0; i < count; i++) round.seats.push({id: i ? 'cpu' + (i + 1) : 'cpu', name: count === 1 ? 'CPU' : 'CPU ' + (i + 1)});
      if (round.first === 'cpu') turn = 1;
      if (round.first === 'random') turn = shuffleIdx(round.seats.length);
    }
    const n = [12, 24].includes(+round.buttons) ? +round.buttons : 24;
    // 点火スイッチの場所は、部屋を作った人(ホスト)の手元だけに置く。ほかの人には送らない。
    secret = {id: round.id, cell: shuffleIdx(n)};
    return {n, pressed: '0'.repeat(n), turn, last: -1, finish: false, bad: -1, loser: -1, rule: round.rule === 'win' ? 'win' : 'lose', pass};
  }
  function apply(state, action) {
    if (state.finish || action.move !== 'press' || action.turn !== state.version) return false;
    if (state.seats[state.turn]?.id !== action.uid) return false;
    const cell = action.cell;
    if (!Number.isInteger(cell) || cell < 0 || cell >= state.n || state.pressed[cell] === '1') return false;
    // ホストが代わった時は、まだ押されていないボタンから選び直す
    if (secret?.id !== state.id || state.pressed[secret.cell] === '1') {
      const left = [...state.pressed].map((v, i) => v === '0' ? i : -1).filter(i => i >= 0);
      secret = {id: state.id, cell: left[shuffleIdx(left.length)]};
    }
    state.pressed = state.pressed.slice(0, cell) + '1' + state.pressed.slice(cell + 1);
    state.last = cell;
    if (cell === secret.cell) { state.finish = true; state.bad = cell; state.loser = state.turn; }
    else state.turn = (state.turn + 1) % state.seats.length;
    return true;
  }
  const left = state => [...state.pressed].filter(v => v === '0').length;
  function changed(state) {
    clearTimeout(timer);
    if (state.finish) {
      if (!state.online && !state.pass && scoredId !== state.id) {
        scoredId = state.id;
        const mine = state.seats.findIndex(p => p.id === 'local');
        const won = state.rule === 'win' ? state.loser === mine : state.loser !== mine;
        const stats = store.get('stats', {}), key = 'vs_munage', r = stats[key] || [0, 0, 0];
        r[won ? 0 : 1]++; stats[key] = r; store.set('stats', stats);
      }
      return;
    }
    if (state.online || !state.seats[state.turn].id.startsWith('cpu')) return;
    const player = state.seats[state.turn];
    const choices = [...state.pressed].map((v, i) => v === '0' ? i : -1).filter(i => i >= 0);
    const cell = choices[shuffleIdx(choices.length)];
    const {id, version: turn} = state;
    const current = () => S.screen === 'extraPlay' && boardMatch.state?.id === id && boardMatch.state.version === turn;
    timer = setTimeout(async () => {
      if (!current()) return;
      while (performance.now() < busyUntil || document.hidden || modalPause()) { await new Promise(r => setTimeout(r, 100)); if (!current()) return; }
      await moveCpuCursor(player.name, [$(`[data-extra-mn="${cell}"]`)], current);
      if (!current()) return;
      hideCursor();
      boardMatch.actionFromGuest({uid: player.id, id, move: 'press', cell, turn});
    }, cpuDelay[cpuPaceSetting(state.pace)] || 500);
  }

  // ---- 画面 ----
  const cpuIcons = ['ねこ', 'きつね', 'うさぎ', 'ふくろう', 'だるま'];
  function seatIcon(state, player, index) {
    if (player.id === boardMatch.myId()) return meAv();
    // 手番ごとに交代の 2 人目以降は、名前の頭文字
    if (!state.online && player.id.startsWith('local')) return `<span class="avatar">${esc([...player.name][0] || '？')}</span>`;
    const avatar = state.online ? fbState.players[player.id]?.avatar : AV.findIndex(([name]) => name === cpuIcons[index - 1]);
    if (Number.isInteger(avatar) && AV[avatar]) return `<span class="avatar av">${avSvg(avatar)}</span>`;
    return `<span class="avatar">${esc([...player.name][0] || '？')}</span>`;
  }
  function html(state) {
    if (MOBUI.onPage()) return MOBUI.page({id: 'munage', title: '胸毛絶体絶命', exit: 'data-extra-exit', board: '<div class="boardwrap k-munage mn-wrap" id="mnTable"></div>'});
    const actions = `<button class="btn" disabled>${ic('undo')}待った</button>${ruleButton('munage')}
      <button class="btn" disabled>${ic('list')}役の一覧</button><button class="btn" data-extra-mn-again ${state.finish && (!state.online || netApi?.role === 'host') ? '' : 'disabled'}>もう一度</button>`;
    const side = playSide({seats: '<div class="seats" id="strip"></div>', status: '<div class="status" id="mnStatus"></div>', actions, on: state.online,
      content: '<div class="sidenote" id="mnNote"></div>', extraClass: ''});
    return `<div class="screen play-screen"><div class="stage">
      ${playHeader('胸毛絶体絶命', state.pass ? '手番ごとに交代' : playMode(state.online, true), 'data-extra-exit', `<b id="mnRound"></b>`)}
      <div class="boardwrap k-munage mn-wrap" id="mnTable"></div>
      ${playGear()}
      <div class="cutlayer" id="cutlayer"></div>
      <div class="resultlayer" id="result" hidden></div>
    </div>${side}</div>`;
  }
  const narrow = () => isMob();
  function draw(state) {
    const table = $('#mnTable'); if (!table) return;
    const n = [12, 24].includes(Number(state.n)) ? Number(state.n) : Math.max(2, Math.min(36, Math.floor(Number(state.n) || 24)));
    const cols = n === 24 && narrow() ? 6 : Math.max(1, Math.floor(n / 2));
    const build = `${state.id}|${n}|${cols}`;
    const prev = Number(table.dataset.version ?? -1);
    const consecutive = table.dataset.build === build && prev === state.version - 1;
    const rebuilt = table.dataset.build !== build;
    if (rebuilt) { table.innerHTML = boardHtml(n, cols); table.dataset.build = build; }
    if (!rebuilt && prev === state.version) return;
    if (panelHold) { const f = panelHold; panelHold = null; f(); } // 前の手で待たせていた側板を先に出す
    cancelEffects(); snd.stop();
    if (!state.finish) snd.prepare();
    table.dataset.version = state.version;
    // 手番ごとに交代では「自分」は決めず、この端末の人(local…)の番なら押せる
    const isLocal = (p) => !state.online && !!p && p.id.startsWith('local');
    const mine = state.pass ? -1 : state.seats.findIndex(p => p.id === boardMatch.myId());
    const myTurn = !state.finish && (state.pass ? isLocal(state.seats[state.turn]) : state.turn === mine);
    const animating = consecutive && state.last >= 0;
    table.querySelectorAll('.mn-btn').forEach((b, i) => {
      const on = state.pressed[i] === '1';
      // 今押されたボタンは、押し込む動きを見せるため 1 コマ遅れて緑にする
      if (!(animating && i === state.last)) b.classList.toggle('on', on);
      b.classList.toggle('bad', i === state.bad);
      b.disabled = !myTurn || on;
    });
    const board = table.querySelector('.mn-board');
    setMood(board, state);
    board.classList.toggle('fired', state.finish && !(animating && state.finish));
    board.classList.toggle('my-turn', myTurn);
    // 側板(勝ち負け・番・押した数)。押した結果(セーフ・発射)が見えてから替える(前は、外れを押した瞬間に「飛ばした…負け」と出た 2026-12-22)
    const panel = () => {
    if (!table.isConnected) return;
    const soft = SOFT.plates(); // 番の人の札の色を、なめらかに変える
    const loserName = state.loser >= 0 ? state.seats[state.loser].name : '';
    if (MOBUI.onPage()) {
      MOBUI.seats(state.seats.map((p, i) => ({name: p.name, av: seatIcon(state, p, i), on: !state.finish && i === state.turn, sub: state.finish && i === state.loser ? (state.rule === 'win' ? '勝ち' : '負け') : ''})), state.pass ? (state.finish ? 0 : state.turn) : mine);
    } else {
    $('#strip').innerHTML = state.seats.map((p, i) => `<div class="pl ${!state.finish && i === state.turn ? 'turn' : ''}${state.finish && i === state.loser ? ' mn-out' : ''}">${seatIcon(state, p, i)}
      <span class="who"><span class="nm">${esc(p.name)}</span><span class="nt">${state.finish ? (i === state.loser ? (state.rule === 'win' ? '飛ばした!勝ち' : '飛ばした…負け') : '') : i === state.turn ? (i === mine || (state.pass && isLocal(p)) ? 'ボタンを選ぶ' : '選んでいます…') : p.id.startsWith('cpu') ? 'CPU' : ''}</span></span></div>`).join('');
    $('#mnStatus').textContent = state.finish
      ? `${loserName}の${state.rule === 'win' ? '勝ち' : '負け'}`
      : myTurn ? (state.pass ? `${state.seats[state.turn].name}の番です` : 'ボタンを 1 つ押してください') : `${state.seats[state.turn].name}の番`;
    const rest = Math.max(0, Math.min(n, Math.floor(Number(left(state)) || 0)));
    $('#mnNote').innerHTML = `<div class="kv"><span>押したボタン</span><b class="num">${n - rest} / ${n}</b></div>
      <div class="kv mn-more"><span>残り</span><b class="num">${rest}個</b></div>
      <div class="kv mn-more"><span>飛ばした人</span><b>${state.rule === 'win' ? '勝ち' : '負け'}</b></div>`;
    $('#mnRound').innerHTML = `<span class="hchip">ボタン ${n} 個</span>`;
    const again = $('[data-extra-mn-again]'); if (again) again.disabled = !(state.finish && (!state.online || netApi?.role === 'host'));
    }
    if (soft) soft();
    };
    if (animating && !document.hidden) panelHold = panel; else panel();
    const showPanel = () => { if (panelHold === panel) { panelHold = null; panel(); } };
    if (!state.finish) { const r = $('#result'); if (r) r.hidden = true; }
    if (!animating || document.hidden) { if (state.finish) { board.classList.add('fired'); if (!anime) showResult(state); } return; }
    // 安全なボタン: まず押し込み、その後ほっと息をつく。次の緊張顔へは急がない。
    const btn = table.querySelector(`[data-extra-mn="${state.last}"]`);
    snd.play('press');
    after(0, () => btn?.classList.add('on'));
    if (!state.finish) {
      const ownVersion = state.version, ownId = state.id;
      const current = () => board.isConnected && boardMatch.state?.id === ownId && boardMatch.state.version === ownVersion;
      busyUntil = performance.now() + 1320;
      after(200, () => {
        if (!current()) return;
        setMood(board, state, 'relief'); snd.play('safe'); showPanel();
        pop(board, 'セーフ!');
      });
      after(1250, () => {
        if (!current()) return;
        setMood(board, state);
        if (['scared', 'panic'].includes(nerveMood(state))) snd.play('heart');
      });
      const nx = state.seats[state.turn];
      if (state.pass && isLocal(nx)) after(850, () => {
        if (current()) cut({text: `${nx.name}の番`, ms: 1100});
      });
      return;
    }
    fire(state, board, showPanel);
  }
  // ---- 結果の画面(ほかのゲームと同じ形: 勝敗・メニュー・もう一度) ----
  function showResult(state) {
    const p = $('#result');
    if (!p || boardMatch.state?.id !== state.id || !state.finish) return;
    const win = state.rule === 'win', mine = state.pass ? -1 : state.seats.findIndex(x => x.id === boardMatch.myId());
    const loser = state.seats[state.loser];
    const badNum = Number.isInteger(Number(state.bad)) ? Number(state.bad) + 1 : 0;
    const title = mine < 0 ? `${loser.name}の${win ? '勝ち' : '負け'}` : (state.loser === mine) === win ? 'あなたの勝ち' : 'あなたの負け';
    const host = !state.online || netApi?.role === 'host';
    const list = state.seats.map((x, i) => `<li class="${i === mine ? 'me' : ''}"><b>${i === state.loser ? (win ? '勝ち' : '負け') : (win ? '負け' : 'セーフ')}</b><span>${esc(x.name)}</span></li>`).join('');
    p.innerHTML = `<div class="rbox"><h3>${esc(title)}</h3><p>${esc(loser.name)}がおっさんを飛ばした(点火スイッチは ${badNum} 番)</p>
      <ol class="rrank">${list}</ol>${host ? '' : '<p class="dimtxt">ホストが次を始めるのを待っています</p>'}
      <div class="rbtns"><button class="btn" data-extra-exit>${state.online ? '部屋に戻る' : 'メニュー'}</button>${host ? '<button class="btn primary" data-extra-mn-again>もう一度</button>' : ''}</div></div>`;
    p.hidden = false;
  }
  function pop(board, text) {
    const el = board.querySelector('.mn-pop'); if (!el) return;
    el.textContent = text; el.getAnimations().forEach(a => a.cancel());
    if (S.set.reduce || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.animate([{opacity: 1}, {opacity: 1}], {duration: 850}); return;
    }
    el.animate([{opacity: 0, transform: 'translate(-50%,10px) scale(.6)'}, {opacity: 1, transform: 'translate(-50%,0) scale(1.08)', offset: .25}, {opacity: 1, transform: 'translate(-50%,-6px) scale(1)', offset: .75}, {opacity: 0, transform: 'translate(-50%,-14px) scale(1)'}], {duration: 900, easing: 'ease-out'});
  }

  // ---- 外れ: 承認済みの2Dキャラクターを使う全画面の寸劇 ----
  function fire(state, board, showPanel) {
    stopAnime();
    const ownId = state.id;
    const done = reason => {
      anime = null; busyUntil = 0;
      if (boardMatch.state?.id !== ownId || S.screen !== 'extraPlay') return;
      $('#mnTable .mn-board')?.classList.add('fired');
      showPanel(); showResult(state);
    };
    setMood(board, state, 'shock');
    if (S.set.reduce || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      busyUntil = performance.now() + 450;
      snd.play('sputter');
      after(450, () => done('reduced'));
      return;
    }
    const pace = typeof SPEED === 'function' ? SPEED() : 1;
    // 外れを押してすぐ演出を始めず、驚いた顔のまま少し間を置く(2026-12-03 ユーザー指示)
    const lead = 1000 * pace;
    busyUntil = performance.now() + lead + window.MunageScene.DURATION * pace;
    after(lead, () => {
      if (boardMatch.state?.id !== ownId || S.screen !== 'extraPlay' || anime) return;
      anime = window.MunageScene.play({
        cannon: cannon(false), defs: DEFS,
        loser: state.seats[state.loser].name, win: state.rule === 'win', pace,
        onEnd: done
      });
      board.classList.add('fired');
    });
  }
  function stopAnime() {
    const current = anime; anime = null;
    current?.stop();
  }

  function button(d) {
    const state = boardMatch.state; if (!state) return;
    if (d.extraMnAgain !== undefined) return start(true);
    if (d.extraMn !== undefined) {
      // 手番ごとに交代: 今の番の人(この端末の local…)として押す
      const p = state.seats[state.turn];
      if (state.pass && !state.online && p && p.id.startsWith('local')) return boardMatch.actionFromGuest({type: 'BOARD_MATCH', id: state.id, move: 'press', cell: +d.extraMn, turn: state.version, uid: p.id});
      return boardMatch.send('press', {cell: +d.extraMn, turn: state.version});
    }
  }
  const stop = () => {
    clearTimeout(timer); secret = null; busyUntil = 0;
    cancelEffects(); stopAnime(); snd.stop();
  };
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    cancelEffects(); stopAnime(); snd.stop(); busyUntil = 0;
    const state = boardMatch.state;
    if (S.screen !== 'extraPlay' || state?.game !== 'munage') return;
    const board = $('#mnTable .mn-board');
    if (state.finish) { board?.classList.add('fired'); showResult(state); }
    else setMood(board, state);
  });
  window.addEventListener('pagehide', () => { cancelEffects(); stopAnime(); snd.stop(); });
  window.addEventListener('resize', () => { if (S.screen === 'extraPlay' && boardMatch.state?.game === 'munage') { const t = $('#mnTable'); if (t && t.querySelector('.mn-board') && (t.dataset.build.split('|')[2] !== String(boardMatch.state.n === 24 && narrow() ? 6 : boardMatch.state.n / 2))) boardMatch.draw(); } });
  boardMatch.register('munage', {initial, apply, changed, html, draw, button, stop});
  // sound は試験(音を書き出して確かめる)用
  return {setup, setupHtml, setOption, setName, start: () => start(false), sound: snd};
})();
