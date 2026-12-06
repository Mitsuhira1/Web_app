/* =====================================================================
 * power-sim メニュー画面（案 C: 訓練センター教官卓）
 * - 6 プラント選択・初期条件(IC)・盤面スタイル・系統図直行(模擬の速さはいつも ×5 で始め、盤面の速さボタンで変える)
 * - 表示言語(pps-lang)・直前選択プラント(pps-last-plant)共有
 * - マルチプレイロビータブ（Firebase publicRooms ライブ取得 / ローカル対応）
 * ===================================================================== */
(function () {
  'use strict';

  var FB_CDN = 'https://www.gstatic.com/firebasejs/11.0.1';
  var PUB_ROOT = 'powersim/publicRooms';
  var ROOM_TTL_MS = 3 * 60 * 60 * 1000;
  var DIR_KEY = 'pps-mp-dir-v1';

  var PLANTS = [
    {
      unitNo: 1,
      id: 'rbmk', url: 'rbmk.html', tag: 'NUC-01', cat: 'nuc',
      nameJa: 'RBMK-1000', nameEn: 'RBMK-1000',
      subJa: '黒鉛減速沸騰軽水圧力管型', subEn: 'Graphite-Moderated Channel BWR',
      ratedNum: '1000', ratedUnit: 'MWe',
      metrics: [
        { kJa: '熱出力', kEn: 'THERMAL', v: '3200', u: 'MWt', uEn: 'MWt' },
        { kJa: '蒸気圧力', kEn: 'PRESS', v: '7.00', u: 'MPa', uEn: 'MPa' },
        { kJa: '主循環', kEn: 'MCP', v: '6/8', u: '台', uEn: 'RUN' },
        { kJa: '炉心冷却', kEn: 'COOLANT', v: '270', u: '℃', uEn: '℃' }
      ],
      ics: [
        { id: 'rated', tag: 'IC-01', ja: '定格運転中', en: 'Rated Power', out: '1000 MWe', stJa: '100%', stEn: '100%' },
        { id: 'low_power_test', tag: 'IC-02', ja: '低出力・Xe蓄積', en: 'Low Power / Xe', out: '62 MWe', stJa: '6.3%', stEn: '6.3%' },
        { id: 'cold_shutdown', tag: 'IC-03', ja: '冷態停止 (起動前)', en: 'Cold Shutdown', out: '0 MWe', stJa: '冷態', stEn: 'COLD' }
      ],
      skins: ['c'],
      features: { diagram: true, trouble: true, multi: true }
    },
    {
      unitNo: 2,
      id: 'pwr', url: 'pwr/', tag: 'NUC-02', cat: 'nuc',
      nameJa: 'PWR 4ループ', nameEn: 'PWR 4-Loop',
      subJa: '加圧水型原子炉 1150MWe級', subEn: 'Pressurized Water Reactor 1150MWe',
      ratedNum: '1150', ratedUnit: 'MWe',
      metrics: [
        { kJa: '熱出力', kEn: 'THERMAL', v: '3411', u: 'MWt', uEn: 'MWt' },
        { kJa: '1次圧力', kEn: 'RCS PRESS', v: '15.51', u: 'MPa', uEn: 'MPa' },
        { kJa: 'SG圧力', kEn: 'SG PRESS', v: '6.89', u: 'MPa', uEn: 'MPa' },
        { kJa: 'ホウ素', kEn: 'BORON', v: '1000', u: 'ppm', uEn: 'ppm' }
      ],
      ics: [
        { id: 'rated', tag: 'IC-01', ja: '定格運転中', en: 'Rated Power', out: '1150 MWe', stJa: '100%', stEn: '100%' },
        { id: 'hot_zero_power', tag: 'IC-02', ja: '高温零出力', en: 'Hot Zero Power', out: '0 MWe', stJa: '臨界', stEn: 'CRIT' },
        { id: 'cold_shutdown', tag: 'IC-03', ja: '低温停止 (起動前)', en: 'Cold Shutdown', out: '0 MWe', stJa: '冷態', stEn: 'COLD' }
      ],
      skins: ['c'],
      features: { diagram: true, trouble: false, multi: false }
    },
    {
      unitNo: 3,
      id: 'bwr', url: 'bwr/', tag: 'NUC-03', cat: 'nuc',
      nameJa: 'BWR-5/6', nameEn: 'BWR-5/6',
      subJa: '沸騰水型原子炉 1100MWe級', subEn: 'Boiling Water Reactor 1100MWe',
      ratedNum: '1098', ratedUnit: 'MWe',
      metrics: [
        { kJa: '熱出力', kEn: 'THERMAL', v: '3293', u: 'MWt', uEn: 'MWt' },
        { kJa: '原子炉圧', kEn: 'RPV PRESS', v: '7.07', u: 'MPa', uEn: 'MPa' },
        { kJa: '炉心流量', kEn: 'CORE FLOW', v: '13417', u: 'kg/s', uEn: 'kg/s' },
        { kJa: 'ボイド率', kEn: 'VOID', v: '37.0', u: '%', uEn: '%' }
      ],
      ics: [
        { id: 'rated', tag: 'IC-01', ja: '定格運転中', en: 'Rated Power', out: '1098 MWe', stJa: '100%', stEn: '100%' },
        { id: 'low_power', tag: 'IC-02', ja: '低出力 (25%)', en: 'Low Power 25%', out: '275 MWe', stJa: '25%', stEn: '25%' },
        { id: 'hot_zero', tag: 'IC-03', ja: '高温ゼロ出力', en: 'Hot Zero Power', out: '0 MWe', stJa: '臨界', stEn: 'CRIT' },
        { id: 'cold_shutdown', tag: 'IC-04', ja: '冷態停止 (起動前)', en: 'Cold Shutdown', out: '0 MWe', stJa: '冷態', stEn: 'COLD' }
      ],
      skins: ['c'],
      features: { diagram: true, trouble: false, multi: false }
    },
    {
      unitNo: 4,
      id: 'steam', url: 'steam/', tag: 'THM-01', cat: 'thm',
      nameJa: '汽力火力 600MW', nameEn: 'Steam Thermal 600MW',
      subJa: 'ドラム型ボイラ＋再熱蒸気タービン', subEn: 'Drum Boiler & Reheat Steam Turbine',
      ratedNum: '600', ratedUnit: 'MW',
      metrics: [
        { kJa: '主蒸気圧', kEn: 'MS PRESS', v: '17.2', u: 'MPa', uEn: 'MPa' },
        { kJa: '主蒸気温', kEn: 'MS TEMP', v: '538', u: '℃', uEn: '℃' },
        { kJa: '再熱温度', kEn: 'RH TEMP', v: '538', u: '℃', uEn: '℃' },
        { kJa: 'ボイラ効率', kEn: 'BOILER EFF', v: '90.5', u: '%', uEn: '%' }
      ],
      ics: [
        { id: 'rated', tag: 'IC-01', ja: '定格運転中', en: 'Rated Load', out: '600 MW', stJa: '100%', stEn: '100%' },
        { id: 'load80', tag: 'IC-02', ja: '80%負荷運転中', en: '80% Load', out: '480 MW', stJa: '80%', stEn: '80%' },
        { id: 'cold', tag: 'IC-03', ja: '冷態停止', en: 'Cold Standby', out: '0 MW', stJa: '停止', stEn: 'STOP' }
      ],
      skins: ['c'],
      features: { diagram: true, trouble: false, multi: false }
    },
    {
      unitNo: 5,
      id: 'gtcc', url: 'gtcc/', tag: 'THM-02', cat: 'thm',
      nameJa: 'GTCC M701JAC', nameEn: 'GTCC M701JAC',
      subJa: '1×1 三圧再熱コンバインドサイクル', subEn: '1x1 Triple-Pressure Reheat CC',
      ratedNum: '840', ratedUnit: 'MW',
      metrics: [
        { kJa: '総合効率', kEn: 'CC EFF', v: '64.0', u: '%', uEn: '%' },
        { kJa: 'TIT', kEn: 'TIT', v: '1650', u: '℃', uEn: '℃' },
        { kJa: '圧力比', kEn: 'PR', v: '25.0', u: '', uEn: '' },
        { kJa: 'HP蒸気', kEn: 'HP STEAM', v: '16.1', u: 'MPa', uEn: 'MPa' }
      ],
      ics: [
        { id: 'rated', tag: 'IC-01', ja: '定格運転中', en: 'Rated Load', out: '840 MW', stJa: '100%', stEn: '100%' },
        { id: 'load70', tag: 'IC-02', ja: '70%負荷運転中', en: '70% Load', out: '588 MW', stJa: '70%', stEn: '70%' },
        { id: 'load50', tag: 'IC-03', ja: '50%負荷運転中', en: '50% Load', out: '420 MW', stJa: '50%', stEn: '50%' },
        { id: 'cold', tag: 'IC-04', ja: '停止中 (起動前)', en: 'Stopped', out: '0 MW', stJa: '停止', stEn: 'STOP' }
      ],
      skins: ['c'],
      features: { diagram: true, trouble: false, multi: false }
    },
    {
      unitNo: 6,
      id: 'hydro', url: 'hydro/', tag: 'HYD-01', cat: 'hyd',
      nameJa: '揚水式水力 1932MW', nameEn: 'Pumped Hydro 1932MW',
      subJa: 'フランシス形ポンプ水車 6台 (奥多々良木級)', subEn: '6-Unit Francis Pump-Turbine',
      ratedNum: '1932', ratedUnit: 'MW',
      metrics: [
        { kJa: '総落差', kEn: 'GROSS HEAD', v: '387.5', u: 'm', uEn: 'm' },
        { kJa: '定格流量', kEn: 'RATED FLOW', v: '594', u: 'm³/s', uEn: 'm³/s' },
        { kJa: '回転数', kEn: 'SPEED', v: '360', u: 'rpm', uEn: 'rpm' },
        { kJa: '鉄管長', kEn: 'PENSTOCK', v: '650', u: 'm', uEn: 'm' }
      ],
      ics: [
        { id: 'rated', tag: 'IC-01', ja: '定格発電中', en: 'Rated Gen', out: '1932 MW', stJa: '発電', stEn: 'GEN' },
        { id: 'load50', tag: 'IC-02', ja: '50%発電中', en: '50% Gen', out: '966 MW', stJa: '発電', stEn: 'GEN' },
        { id: 'pumping', tag: 'IC-03', ja: '定格揚水中', en: 'Rated Pump', out: '-1850 MW', stJa: '揚水', stEn: 'PUMP' },
        { id: 'standby', tag: 'IC-04', ja: '待機 (両池中位)', en: 'Standby', out: '0 MW', stJa: '待機', stEn: 'STBY' }
      ],
      skins: ['c'],
      features: { diagram: true, trouble: false, multi: false }
    }
  ];

  var TXT = {
    ja: {
      title: '発電所運転シミュレータ 教官卓',
      tabPlants: '号機選択・起動',
      tabManual: '運転マニュアル',
      tabMp: 'マルチプレイロビー',
      fleet: '設備一覧',
      manSide: '号機別マニュアル',
      btnManual: '運転マニュアル',
      catNuc: '原子力発電',
      catThm: '火力発電',
      catHyd: '水力・揚水発電',
      mfDia: '系', mfTrb: '故', mfMp: '通',
      lampDia: '系統図', lampTrb: 'トラブル対応', lampMp: 'マルチプレイ対応', lampMpOff: 'マルチ: 非対応 (1号機RBMKのみ)',
      mpRbmOnly: '※ マルチプレイ・トラブル発生は 1号機 RBMK-1000 のみ対応（この号機は非対応）',
      cardMpNa: '単独のみ',
      ratedOut: '定格電気出力',
      schCap: '系統構成（単線概略）',
      icTitle: '初期条件選択',
      thNo: '番号', thCond: '運転状態', thCat: '区分', thOut: '初期出力',
      cfgTitle: '起動設定', btnResetCfg: '既定に戻す',
      cfgMode: '運転モード', modeSolo: '単独運転', modeMulti: 'マルチプレイ',
      cfgTrouble: 'トラブル', trbOff: 'なし', trbRand: 'ランダム', trbScen: 'シナリオ',
      cfgDiff: '難易度', diff1: 'Lv.1 小', diff2: 'Lv.2 中', diff3: 'Lv.3 大',
      trbScenNote: '※ 訓練シナリオ: 10分後に主循環ポンプ1台トリップ / 25分後にポンプ性能劣化',
      
      btnGo: 'この条件で運転開始', btnDia: '系統図から開始',
      mpTitle: 'マルチプレイロビー', mpTarget: '対象号機',
      mpName: '名前', mpNamePh: 'プレイヤー名', mpTrans: '接続',
      mpTransFb: 'Firebase', mpTransLoc: 'ローカル（同一ブラウザ）',
      mpCreateT: '部屋を作る', mpPubChk: '公開ルームにする', mpCreateBtn: '部屋を作って起動',
      mpJoinT: 'コードで参加', mpCodeLbl: '参加コード（4桁の数字）', mpJoinBtn: '参加して起動',
      mpPubT: '公開ルーム一覧', mpRefresh: '更新',
      mpPubInit: '「更新」で公開中の部屋を取得します。',
      mpPubLoading: '取得中…', mpPubNone: '公開ルームはありません。',
      mpCodeErr: '4桁の数字を入力してください。',
      mpLobby: 'ロビー', mpPlaying: '運転中', mpPlayers: '人',
      tabLic: 'ライセンス', licSnd: '音', licFont: 'フォント', licUse: '使う所', licTitle: '題名', licBy: '作者', licLic: '使用条件',
      licNote: '音は、切り出し・雑音の除去・音量の調整をして使っています。'
    },
    en: {
      title: 'POWER PLANT SIMULATOR — INSTRUCTOR STATION',
      tabPlants: 'PLANT SELECT',
      tabManual: 'MANUALS',
      tabMp: 'MULTIPLAYER LOBBY',
      fleet: 'PLANT FLEET',
      manSide: 'UNIT MANUALS',
      btnManual: 'MANUAL',
      catNuc: 'NUCLEAR',
      catThm: 'THERMAL',
      catHyd: 'HYDRO / PUMPED',
      mfDia: 'D', mfTrb: 'T', mfMp: 'M',
      lampDia: 'DIAGRAM', lampTrb: 'TROUBLE', lampMp: 'MULTIPLAYER OK', lampMpOff: 'MULTI: N/A (UNIT 1 RBMK ONLY)',
      mpRbmOnly: 'Multiplayer and Trouble mode are supported on Unit 1 RBMK-1000 only (not supported on this unit).',
      cardMpNa: 'SOLO ONLY',
      ratedOut: 'RATED ELECTRIC OUTPUT',
      schCap: 'SYSTEM SCHEMATIC (SINGLE-LINE)',
      icTitle: 'INITIAL CONDITION',
      thNo: 'NO.', thCond: 'CONDITION', thCat: 'MODE', thOut: 'INIT OUTPUT',
      cfgTitle: 'LAUNCH SETTINGS', btnResetCfg: 'RESET DEFAULTS',
      cfgMode: 'OP MODE', modeSolo: 'SOLO', modeMulti: 'MULTIPLAYER',
      cfgTrouble: 'TROUBLE', trbOff: 'OFF', trbRand: 'RANDOM', trbScen: 'SCENARIO',
      cfgDiff: 'LEVEL', diff1: 'Lv.1 LOW', diff2: 'Lv.2 MID', diff3: 'Lv.3 HIGH',
      trbScenNote: 'Scenario: +10 min MCP Trip / +25 min MCP Degradation',
      
      btnGo: 'START SIMULATION', btnDia: 'OPEN DIAGRAM',
      mpTitle: 'MULTIPLAYER LOBBY', mpTarget: 'TARGET UNIT',
      mpName: 'NAME', mpNamePh: 'Player name', mpTrans: 'LINK',
      mpTransFb: 'Firebase', mpTransLoc: 'Local (Same Browser)',
      mpCreateT: 'CREATE ROOM', mpPubChk: 'Public Room', mpCreateBtn: 'CREATE & LAUNCH',
      mpJoinT: 'JOIN BY CODE', mpCodeLbl: 'ROOM CODE (4 DIGITS)', mpJoinBtn: 'JOIN & LAUNCH',
      mpPubT: 'PUBLIC ROOMS', mpRefresh: 'REFRESH',
      mpPubInit: 'Click REFRESH to list active public rooms.',
      mpPubLoading: 'Loading...', mpPubNone: 'No public rooms found.',
      mpCodeErr: 'Enter a 4-digit room code.',
      mpLobby: 'LOBBY', mpPlaying: 'PLAYING', mpPlayers: 'P',
      tabLic: 'LICENSES', licSnd: 'SOUNDS', licFont: 'FONTS', licUse: 'USED FOR', licTitle: 'TITLE', licBy: 'AUTHOR', licLic: 'LICENSE',
      licNote: 'All sounds have been trimmed, noise-reduced and level-adjusted.'
    }
  };

  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function safeName(s, fb) {
    var v = String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 12);
    return v || (fb || 'プレイヤー');
  }

  function schematicSVG(id, lang) {
    var en = lang === 'en';
    var head = '<svg viewBox="0 0 520 190" class="sch-svg" aria-hidden="true">';
    var tail = '</svg>';
    if (id === 'rbmk') {
      return head +
        '<rect x="26" y="42" width="94" height="106" class="sc-box"/>' +
        '<line x1="46" y1="42" x2="46" y2="148" class="sc-thin"/>' +
        '<line x1="66" y1="42" x2="66" y2="148" class="sc-thin"/>' +
        '<line x1="86" y1="42" x2="86" y2="148" class="sc-thin"/>' +
        '<line x1="104" y1="42" x2="104" y2="148" class="sc-thin"/>' +
        '<line x1="73" y1="16" x2="73" y2="70" class="sc-hi" stroke-width="3"/>' +
        '<text x="73" y="168" class="sc-lbl-lg">' + (en ? 'REACTOR CORE 11-01' : '原子炉炉心 11-01') + '</text>' +
        '<path d="M120 62 H164" class="sc-pipe"/>' +
        '<rect x="164" y="34" width="84" height="48" rx="20" class="sc-box"/>' +
        '<line x1="168" y1="60" x2="244" y2="60" class="sc-water"/>' +
        '<text x="206" y="24" class="sc-lbl-lg">' + (en ? 'SEPARATOR 7.0MPa' : '気水分離器 7.0MPa') + '</text>' +
        '<path d="M206 82 V146 H120" class="sc-pipe"/>' +
        '<circle cx="164" cy="146" r="16" class="sc-pump"/><text x="164" y="151" class="sc-s-lg">MCP</text>' +
        '<path d="M248 52 H316" class="sc-steam"/>' +
        '<polygon points="316,30 398,18 398,86 316,74" class="sc-box"/><text x="357" y="57" class="sc-s-lg">TG-1/2</text>' +
        '<line x1="398" y1="52" x2="430" y2="52" class="sc-pipe"/>' +
        '<circle cx="458" cy="52" r="26" class="sc-gen"/><text x="458" y="59" class="sc-g-lg">G</text>' +
        '<path d="M357 82 V128" class="sc-water"/>' +
        '<rect x="318" y="128" width="78" height="34" class="sc-box"/><text x="357" y="149" class="sc-s-lg">' + (en ? 'COND' : '復水器') + '</text>' +
        '<path d="M318 146 H244 V82" class="sc-water"/>' +
        '<circle cx="276" cy="146" r="12" class="sc-pump"/><text x="276" y="150" class="sc-s">FW</text>' +
        tail;
    }
    if (id === 'pwr') {
      return head +
        '<rect x="28" y="38" width="74" height="106" rx="28" class="sc-box"/>' +
        '<line x1="65" y1="14" x2="65" y2="68" class="sc-hi" stroke-width="3"/>' +
        '<text x="65" y="166" class="sc-lbl-lg">' + (en ? 'RPV' : '原子炉容器') + '</text>' +
        '<path d="M102 62 H194 V120 H102" class="sc-pipe"/>' +
        '<rect x="130" y="18" width="30" height="38" rx="10" class="sc-box"/>' +
        '<line x1="145" y1="56" x2="145" y2="62" class="sc-pipe"/>' +
        '<text x="145" y="13" class="sc-lbl-lg">' + (en ? 'PZR 15.5MPa' : '加圧器 15.5MPa') + '</text>' +
        '<circle cx="148" cy="120" r="15" class="sc-pump"/><text x="148" y="125" class="sc-s-lg">RCP</text>' +
        '<rect x="194" y="32" width="58" height="112" rx="16" class="sc-box"/>' +
        '<path d="M210 124 V60 C210 46 236 46 236 60 V124" class="sc-thin"/>' +
        '<text x="223" y="166" class="sc-lbl-lg">' + (en ? 'SG 6.9MPa' : '蒸気発生器 6.9MPa') + '</text>' +
        '<path d="M252 48 H320" class="sc-steam"/>' +
        '<polygon points="320,28 400,16 400,82 320,70" class="sc-box"/><text x="360" y="54" class="sc-s-lg">' + (en ? 'TURBINE' : 'タービン') + '</text>' +
        '<line x1="400" y1="48" x2="432" y2="48" class="sc-pipe"/>' +
        '<circle cx="460" cy="48" r="26" class="sc-gen"/><text x="460" y="55" class="sc-g-lg">G</text>' +
        '<path d="M360 78 V128" class="sc-water"/>' +
        '<rect x="320" y="128" width="80" height="32" class="sc-box"/><text x="360" y="148" class="sc-s-lg">' + (en ? 'COND' : '復水器') + '</text>' +
        '<path d="M320 144 H252" class="sc-water"/>' +
        tail;
    }
    if (id === 'bwr') {
      return head +
        '<rect x="46" y="24" width="90" height="126" rx="30" class="sc-box"/>' +
        '<line x1="52" y1="76" x2="130" y2="76" class="sc-water"/>' +
        '<line x1="91" y1="108" x2="91" y2="164" class="sc-hi" stroke-width="3"/>' +
        '<path d="M136 96 H174 V134 H136" class="sc-pipe"/>' +
        '<circle cx="174" cy="115" r="15" class="sc-pump"/><text x="174" y="120" class="sc-s-lg">PLR</text>' +
        '<text x="91" y="180" class="sc-lbl-lg">RPV 7.07MPa</text>' +
        '<path d="M136 48 H304" class="sc-steam"/>' +
        '<polygon points="304,28 394,16 394,82 304,70" class="sc-box"/><text x="349" y="54" class="sc-s-lg">' + (en ? 'TURBINE' : 'タービン') + '</text>' +
        '<line x1="394" y1="48" x2="430" y2="48" class="sc-pipe"/>' +
        '<circle cx="458" cy="48" r="26" class="sc-gen"/><text x="458" y="55" class="sc-g-lg">G</text>' +
        '<path d="M349 78 V128" class="sc-water"/>' +
        '<rect x="310" y="128" width="80" height="32" class="sc-box"/><text x="350" y="148" class="sc-s-lg">' + (en ? 'COND' : '復水器') + '</text>' +
        '<path d="M310 144 H228 V84 H136" class="sc-water"/>' +
        '<circle cx="268" cy="144" r="13" class="sc-pump"/><text x="268" y="148" class="sc-s">FW</text>' +
        tail;
    }
    if (id === 'steam') {
      return head +
        '<rect x="26" y="24" width="116" height="126" class="sc-box"/>' +
        '<rect x="42" y="34" width="84" height="22" rx="10" class="sc-box"/>' +
        '<text x="84" y="49" class="sc-s">DRUM 18.6MPa</text>' +
        '<path d="M40 84 H128 M40 100 H128 M40 116 H128" class="sc-thin"/>' +
        '<text x="84" y="168" class="sc-lbl-lg">' + (en ? 'BOILER 538℃/538℃' : 'ボイラ 538℃/538℃') + '</text>' +
        '<path d="M142 46 H204" class="sc-steam"/>' +
        '<polygon points="204,30 264,22 264,70 204,62" class="sc-box"/><text x="234" y="50" class="sc-s-lg">HP</text>' +
        '<path d="M264 46 H300" class="sc-steam"/>' +
        '<polygon points="300,24 390,14 390,82 300,72" class="sc-box"/><text x="345" y="52" class="sc-s-lg">IP / LP</text>' +
        '<line x1="390" y1="48" x2="430" y2="48" class="sc-pipe"/>' +
        '<circle cx="458" cy="48" r="26" class="sc-gen"/><text x="458" y="55" class="sc-g-lg">G</text>' +
        '<path d="M345 78 V128" class="sc-water"/>' +
        '<rect x="306" y="128" width="80" height="32" class="sc-box"/><text x="346" y="148" class="sc-s-lg">' + (en ? 'COND' : '復水器') + '</text>' +
        '<path d="M306 144 H142" class="sc-water"/>' +
        '<circle cx="222" cy="144" r="14" class="sc-pump"/><text x="222" y="148" class="sc-s">BFP</text>' +
        tail;
    }
    if (id === 'gtcc') {
      return head +
        '<polygon points="22,36 92,48 92,78 22,90" class="sc-box"/><text x="56" y="68" class="sc-s-lg">' + (en ? 'COMP' : '圧縮機') + '</text>' +
        '<rect x="92" y="42" width="46" height="42" class="sc-box"/><text x="115" y="68" class="sc-s-lg">' + (en ? 'COMB' : '燃焼') + '</text>' +
        '<polygon points="138,48 208,32 208,94 138,78" class="sc-box"/><text x="174" y="68" class="sc-s-lg">GT</text>' +
        '<path d="M208 63 H252" class="sc-hi" stroke-width="3"/>' +
        '<rect x="252" y="26" width="78" height="118" class="sc-box"/>' +
        '<path d="M266 52 H316 M266 80 H316 M266 108 H316" class="sc-thin"/>' +
        '<text x="291" y="164" class="sc-lbl-lg">' + (en ? '3-PRESS HRSG' : '三圧再熱 HRSG') + '</text>' +
        '<path d="M330 48 H366" class="sc-steam"/>' +
        '<polygon points="366,30 422,20 422,78 366,68" class="sc-box"/><text x="394" y="54" class="sc-s-lg">ST</text>' +
        '<line x1="422" y1="48" x2="444" y2="48" class="sc-pipe"/>' +
        '<circle cx="470" cy="48" r="24" class="sc-gen"/><text x="470" y="55" class="sc-g-lg">G</text>' +
        '<path d="M394 74 V134 H330" class="sc-water"/>' +
        '<text x="115" y="128" class="sc-lbl-lg">' + (en ? 'TIT 1650℃ / PR 25 / EFF 64.0%' : 'TIT 1650℃ / PR 25 / 効率 64.0%') + '</text>' +
        tail;
    }
    return head +
      '<path d="M20 26 H134 V72 H20 Z" class="sc-box"/>' +
      '<path d="M24 42 H130" class="sc-water"/>' +
      '<text x="77" y="60" class="sc-s-lg">' + (en ? 'UPPER RES' : '上部調整池') + '</text>' +
      '<path d="M134 60 L268 128" class="sc-water" stroke-width="6"/>' +
      '<text x="136" y="138" class="sc-lbl-lg">' + (en ? 'HEAD 387.5 m' : '総落差 387.5 m') + '</text>' +
      '<text x="136" y="156" class="sc-lbl-lg">' + (en ? 'PENSTOCK 650 m x3' : '水圧鉄管 650 m × 3条') + '</text>' +
      '<circle cx="292" cy="132" r="28" class="sc-box"/><text x="292" y="137" class="sc-s-lg">' + (en ? 'P-T' : '水車') + '</text>' +
      '<line x1="292" y1="104" x2="292" y2="74" class="sc-pipe"/>' +
      '<circle cx="292" cy="48" r="24" class="sc-gen"/><text x="292" y="55" class="sc-g-lg">G/M</text>' +
      '<path d="M320 132 H382" class="sc-water" stroke-width="5"/>' +
      '<path d="M382 106 H496 V158 H382 Z" class="sc-box"/>' +
      '<path d="M386 124 H492" class="sc-water"/>' +
      '<text x="439" y="146" class="sc-s-lg">' + (en ? 'LOWER RES' : '下部調整池') + '</text>' +
      tail;
  }

  /* ---------- state (A09 / A15 / D02 / D03) ---------- */
  var SESS_KEY = 'pps-menu-state-v1';
  var initLang = 'ja', initPlant = 'rbmk', initSkin = 'c';
  var savedSess = null;
  try {
    var l0 = localStorage.getItem('pps-lang');
    if (l0 === 'en' || l0 === 'ja') initLang = l0;
    var p0 = localStorage.getItem('pps-last-plant');
    if (p0 && PLANTS.some(function (x) { return x.id === p0; })) initPlant = p0;
    savedSess = JSON.parse(sessionStorage.getItem(SESS_KEY) || 'null');
  } catch (e) {}

  function validIcIdx(plantId, idx) {
    var p = PLANTS.find(function (x) { return x.id === plantId; }) || PLANTS[0];
    var n = Math.floor(Number(idx));
    return (isFinite(n) && n >= 0 && n < p.ics.length) ? n : 0;
  }

  var initPlantIc = (savedSess && savedSess.plantIc && typeof savedSess.plantIc === 'object') ? Object.assign({}, savedSess.plantIc) : {};
  var MAX_ICS = PLANTS.reduce(function (m, p) { return Math.max(m, p.ics.length); }, 0);
  var LAUNCH_SCALE = 5;   // 起動時の模擬の速さ(メニューでは選ばない。盤面の速さボタンで変える)
  var initRbmkSkin = 'c';
  var initRbmkTrouble = (savedSess && ['off', 'random', 'scenario'].indexOf(savedSess.rbmkTrouble) >= 0) ? savedSess.rbmkTrouble : 'off';
  var initRbmkTroubleDiff = (savedSess && [1, 2, 3].indexOf(Number(savedSess.rbmkTroubleDiff)) >= 0) ? Number(savedSess.rbmkTroubleDiff) : 2;

  var state = {
    tab: 'plants',
    lang: initLang,
    plantId: initPlant,
    manualPlantId: initPlant,
    plantIc: initPlantIc,
    icIdx: validIcIdx(initPlant, initPlantIc[initPlant]),
    mode: 'solo',
    rbmkSkin: initRbmkSkin,
    rbmkTrouble: initRbmkTrouble,
    rbmkTroubleDiff: initRbmkTroubleDiff,
    mpErrKey: null,
    mpErrRaw: '',
    mpPubKey: 'mpPubInit'
  };

  function persistMenuSession() {
    try {
      sessionStorage.setItem(SESS_KEY, JSON.stringify({
        plantIc: state.plantIc,
        rbmkSkin: state.rbmkSkin,
        rbmkTrouble: state.rbmkTrouble,
        rbmkTroubleDiff: state.rbmkTroubleDiff
      }));
    } catch (e) {}
  }

  function T() { return TXT[state.lang] || TXT.ja; }
  function getPlant() {
    for (var i = 0; i < PLANTS.length; i++) if (PLANTS[i].id === state.plantId) return PLANTS[i];
    return PLANTS[0];
  }
  function effectiveSkin(p) {
    return (p && p.id === 'rbmk') ? state.rbmkSkin : 'c';
  }
  function effectiveTrouble(p) {
    return (p && p.features && p.features.trouble) ? state.rbmkTrouble : 'off';
  }
  function pName(p) { return state.lang === 'en' ? p.nameEn : p.nameJa; }
  function pTitle(p) {
    return state.lang === 'en'
      ? ('Unit ' + p.unitNo + ' ' + p.nameEn)
      : (p.unitNo + '号機 ' + p.nameJa);
  }
  function totalFleetLabel() {
    return state.lang === 'en' ? (PLANTS.length + ' UNITS') : ('全' + PLANTS.length + '機');
  }
  function catLabel(catKey, baseLabel) {
    var cnt = PLANTS.filter(function (p) { return p.cat === catKey; }).length;
    return baseLabel + ' (' + cnt + ')';
  }
  function pSub(p) { return state.lang === 'en' ? p.subEn : p.subJa; }

  function buildLaunchURL(startInDiagram) {
    var p = getPlant();
    var ic = p.ics[state.icIdx] || p.ics[0];
    var trb = effectiveTrouble(p);
    var qs = new URLSearchParams();
    qs.set('ic', ic.id);
    qs.set('scale', String(LAUNCH_SCALE));
    if (startInDiagram) qs.set('view', 'diagram');
    if (p.id === 'rbmk' && state.mode === 'multi') qs.set('mp', '1');
    if (trb !== 'off') {
      qs.set('trouble', trb);
      if (trb === 'random') qs.set('tdiff', String(state.rbmkTroubleDiff));
    }
    try { localStorage.setItem('pps-last-plant', p.id); } catch (e) {}
    persistMenuSession();
    return p.url + '?' + qs.toString();
  }

  function renderHeader() {
    var t = T();
    document.documentElement.lang = state.lang;
    document.title = t.title;
    $('#hdrTitle').textContent = t.title;
    $('#tabPlants').textContent = t.tabPlants;
    $('#tabManual').textContent = t.tabManual;
    $('#tabMp').textContent = t.tabMp;
    $('#tabLic').textContent = t.tabLic;
    $('#tabPlants').classList.toggle('on', state.tab === 'plants');
    $('#tabManual').classList.toggle('on', state.tab === 'manual');
    $('#tabMp').classList.toggle('on', state.tab === 'mp');
    $('#tabLic').classList.toggle('on', state.tab === 'lic');
    $('#tabPlants').setAttribute('aria-selected', state.tab === 'plants' ? 'true' : 'false');
    $('#tabManual').setAttribute('aria-selected', state.tab === 'manual' ? 'true' : 'false');
    $('#tabMp').setAttribute('aria-selected', state.tab === 'mp' ? 'true' : 'false');
    $('#tabLic').setAttribute('aria-selected', state.tab === 'lic' ? 'true' : 'false');
    $('#langJa').classList.toggle('on', state.lang === 'ja');
    $('#langEn').classList.toggle('on', state.lang === 'en');
    $('#langJa').setAttribute('aria-pressed', state.lang === 'ja' ? 'true' : 'false');
    $('#langEn').setAttribute('aria-pressed', state.lang === 'en' ? 'true' : 'false');
    $('#viewPlants').classList.toggle('act', state.tab === 'plants');
    $('#viewManual').classList.toggle('act', state.tab === 'manual');
    $('#viewMp').classList.toggle('act', state.tab === 'mp');
    $('#viewLic').classList.toggle('act', state.tab === 'lic');
  }

  function renderSidebar() {
    var t = T();
    $('#sideTitle').textContent = t.fleet;
    $('#sideCount').textContent = totalFleetLabel();
    var groups = [
      { k: 'nuc', label: catLabel('nuc', t.catNuc) },
      { k: 'thm', label: catLabel('thm', t.catThm) },
      { k: 'hyd', label: catLabel('hyd', t.catHyd) }
    ];
    var html = '';
    groups.forEach(function (g) {
      html += '<div class="cat-hd"><span>' + esc(g.label) + '</span></div>';
      PLANTS.filter(function (p) { return p.cat === g.k; }).forEach(function (p) {
        var isSel = p.id === state.plantId;
        var sel = isSel ? ' sel' : '';
        html += '<div class="item' + sel + '" data-id="' + p.id + '" data-fkey="plant:' + p.id + '" role="button" tabindex="0" aria-pressed="' + (isSel ? 'true' : 'false') + '">' +
          '<div class="it-top"><span class="it-led"></span><span class="tagplate">' + esc(p.tag) + '</span>' +
          '<span class="it-name">' + esc(pTitle(p)) + '</span>' +
          '<span class="it-mw"><b>' + esc(p.ratedNum) + '</b><i>' + esc(p.ratedUnit) + '</i></span></div>' +
          '<div class="it-bot"><span class="it-sub">' + esc(pSub(p)) + '</span>' +
          '<span class="mini-f">' +
            '<span class="mf' + (p.features.diagram ? ' on' : '') + '">' + esc(t.mfDia) + '</span>' +
            '<span class="mf' + (p.features.trouble ? ' on' : '') + '">' + esc(t.mfTrb) + '</span>' +
            (p.features.multi
              ? '<span class="mf on">' + esc(t.mfMp) + '</span>'
              : '<span class="it-mpnote">' + esc(t.cardMpNa) + '</span>') +
          '</span></div></div>';
      });
    });
    var list = $('#sideList');
    list.innerHTML = html;
    list.querySelectorAll('.item').forEach(function (el) {
      el.addEventListener('click', function () { selectPlant(el.dataset.id, 'plant:' + el.dataset.id); });
      el.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); selectPlant(el.dataset.id, 'plant:' + el.dataset.id); }
      });
    });
  }

  function selectPlant(id, focusKey) {
    // D02: 同じ号機カードを再選択しても IC / 倍率 / スタイルをリセットしない
    if (id === state.plantId) {
      if (focusKey) {
        var same = document.querySelector('[data-fkey="' + focusKey + '"]');
        if (same) same.focus({ preventScroll: true });
      }
      return;
    }
    state.plantId = id;
    var p = getPlant();
    // A09: 切替先の号機に保存済みの有効な IC を復元（未設定なら IC-01 = 0）
    state.icIdx = validIcIdx(id, state.plantIc[id]);
    // A15: state.rbmkSkin は上書きしない
    if (!p.features.multi) state.mode = 'solo';
    try { localStorage.setItem('pps-last-plant', p.id); } catch (e) {}
    persistMenuSession();
    render(focusKey || ('plant:' + id));
  }

  function renderStation() {
    var t = T();
    var p = getPlant();
    var ic = p.ics[state.icIdx] || p.ics[0];
    var en = state.lang === 'en';
    var skin = effectiveSkin(p);
    var trb = effectiveTrouble(p);
    var st = $('#station');
    st.innerHTML =
      '<div class="st-top">' +
        '<span class="tagplate st-tag">' + esc(p.tag) + '</span>' +
        '<div><div class="st-title">' + esc(pTitle(p)) + '</div><div class="st-sub">' + esc(pSub(p)) + '</div></div>' +
        '<div class="st-lamps">' +
          '<span class="slamp' + (p.features.diagram ? ' on' : '') + '">' + esc(t.lampDia) + '</span>' +
          '<span class="slamp' + (p.features.trouble ? ' on' : '') + '">' + esc(t.lampTrb) + '</span>' +
          '<span class="slamp' + (p.features.multi ? ' on' : '') + '">' + esc(p.features.multi ? t.lampMp : t.lampMpOff) + '</span>' +
          '<button type="button" class="btn-man" id="btnOpenManual" data-fkey="openManual">' + esc(t.btnManual) + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="kpi-bar">' +
        '<div class="kpi"><div class="kpi-k">' + esc(t.ratedOut) + '</div><div class="kpi-v"><span class="dig">' + esc(p.ratedNum) + '</span><span class="u">' + esc(p.ratedUnit) + '</span></div></div>' +
        p.metrics.map(function (m) {
          return '<div class="kpi"><div class="kpi-k">' + esc(en ? m.kEn : m.kJa) + '</div><div class="kpi-v"><span class="num">' + esc(m.v) + '</span><span class="u">' + esc(en ? m.uEn : m.u) + '</span></div></div>';
        }).join('') +
      '</div>' +
      '<div class="sch-wrap">' +
        '<div class="sch-cap"><span>' + esc(t.schCap) + '</span><span>' + esc(p.tag + ' / ' + pTitle(p)) + '</span></div>' +
        '<div class="sch-box">' + schematicSVG(p.id, state.lang) + '</div>' +
      '</div>' +
      '<div class="deck">' +
        '<div class="dpanel">' +
          '<div class="dttl" id="icDeckTitle">' + esc(t.icTitle) + ' <span class="tagplate">IC</span></div>' +
          '<table class="ictbl" aria-labelledby="icDeckTitle"><thead><tr><th>' + esc(t.thNo) + '</th><th>' + esc(t.thCond) + '</th><th>' + esc(t.thCat) + '</th><th class="r">' + esc(t.thOut) + '</th></tr></thead><tbody>' +
            p.ics.map(function (item, idx) {
              var on = idx === state.icIdx;
              return '<tr class="ic-row' + (on ? ' on' : '') + '" data-ic="' + idx + '">' +
                '<td><label class="ic-lbl"><input type="radio" class="ic-radio" name="menuIc" value="' + idx + '" data-fkey="ic:' + idx + '"' + (on ? ' checked' : '') + '><span>' + esc(item.tag) + '</span></label></td>' +
                '<td>' + esc(en ? item.en : item.ja) + '</td>' +
                '<td>' + esc(en ? item.stEn : item.stJa) + '</td>' +
                '<td class="r">' + esc(item.out) + '</td></tr>';
            }).join('') +
            // 号機によって初期条件の数が違う(3 か 4)。行が増えたり消えたりしないよう、空いた行を足していつも同じ行数にする
            new Array(Math.max(0, MAX_ICS - p.ics.length) + 1).join('<tr class="ic-row ic-empty" aria-hidden="true"><td>&nbsp;</td><td></td><td></td><td></td></tr>') +
          '</tbody></table>' +
        '</div>' +
        '<div class="dpanel">' +
          '<div class="dttl"><span>' + esc(t.cfgTitle) + '</span><button type="button" class="btn-rst" id="btnResetCfg" data-fkey="resetCfg">' + esc(t.btnResetCfg) + '</button></div>' +
          '<div class="cfg-list">' +
            '<div class="cfg-r"><span class="cfg-k">' + esc(t.cfgMode) + '</span><div class="cfg-g">' +
              '<button type="button" class="btn' + (state.mode === 'solo' ? ' on' : '') + '" data-mode="solo" data-fkey="mode:solo" aria-pressed="' + (state.mode === 'solo' ? 'true' : 'false') + '">' + esc(t.modeSolo) + '</button>' +
              '<button type="button" class="btn' + (state.mode === 'multi' ? ' on' : '') + '" data-mode="multi" data-fkey="mode:multi" aria-pressed="' + (state.mode === 'multi' ? 'true' : 'false') + '"' + (p.features.multi ? '' : ' disabled') + '>' + esc(t.modeMulti) + '</button>' +
            '</div></div>' +
            '<div class="cfg-r"><span class="cfg-k">' + esc(t.cfgTrouble) + '</span><div class="cfg-g" role="radiogroup" aria-label="' + esc(t.cfgTrouble) + '">' +
              '<button type="button" class="btn' + (trb === 'off' ? ' on' : '') + '" role="radio" aria-checked="' + (trb === 'off' ? 'true' : 'false') + '" data-trouble="off" data-fkey="trouble:off">' + esc(t.trbOff) + '</button>' +
              '<button type="button" class="btn' + (trb === 'random' ? ' on' : '') + '" role="radio" aria-checked="' + (trb === 'random' ? 'true' : 'false') + '" data-trouble="random" data-fkey="trouble:random"' + (p.features.trouble ? '' : ' disabled') + '>' + esc(t.trbRand) + '</button>' +
              '<button type="button" class="btn' + (trb === 'scenario' ? ' on' : '') + '" role="radio" aria-checked="' + (trb === 'scenario' ? 'true' : 'false') + '" data-trouble="scenario" data-fkey="trouble:scenario"' + (p.features.trouble ? '' : ' disabled') + '>' + esc(t.trbScen) + '</button>' +
            '</div></div>' +
            // 押しても行やボタンが増えたり消えたりしない(実物の盤と同じ)。使えない時は消灯・押せないにする。
            '<div class="cfg-r"><span class="cfg-k">' + esc(t.cfgDiff) + '</span><div class="cfg-g" role="radiogroup" aria-label="' + esc(t.cfgDiff) + '">' +
              [1, 2, 3].map(function (lv) {
                var on = trb === 'random' && state.rbmkTroubleDiff === lv;
                return '<button type="button" class="btn' + (on ? ' on' : '') + '" role="radio" aria-checked="' + (on ? 'true' : 'false') + '" data-tdiff="' + lv + '" data-fkey="tdiff:' + lv + '"' + (trb === 'random' ? '' : ' disabled') + '>' + esc(t['diff' + lv]) + '</button>';
              }).join('') +
            '</div></div>' +
            '<div class="cfg-note">' + esc(!p.features.multi ? t.mpRbmOnly : (trb === 'scenario' ? t.trbScenNote : '')) + '</div>' +
          '</div>' +
          '<div class="launch-bar">' +
            '<button type="button" class="btn-go" id="btnLaunchMain" data-fkey="launchMain"><span class="go-led"></span>' + esc(t.btnGo) + '</button>' +
            '<button type="button" class="btn-dg" id="btnLaunchDia" data-fkey="launchDia">' + esc(t.btnDia) + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    // A02: IC ラジオ入力と行クリックの両方で選択・フォーカス維持
    function pickIc(idx) {
      state.icIdx = validIcIdx(state.plantId, idx);
      state.plantIc[state.plantId] = state.icIdx;
      persistMenuSession();
      render('ic:' + state.icIdx);
    }
    st.querySelectorAll('.ic-radio').forEach(function (inp) {
      inp.addEventListener('change', function () { pickIc(+inp.value); });
    });
    st.querySelectorAll('tr[data-ic]').forEach(function (r) {
      r.addEventListener('click', function (ev) {
        if (ev.target && ev.target.classList && ev.target.classList.contains('ic-radio')) return;
        pickIc(+r.dataset.ic);
      });
    });

    st.querySelectorAll('[data-mode]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!b.disabled) {
          state.mode = b.dataset.mode;
          render('mode:' + state.mode);
        }
      });
    });
    st.querySelectorAll('[data-trouble]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!b.disabled) {
          if (p.features.trouble) {
            state.rbmkTrouble = b.dataset.trouble;
            persistMenuSession();
          }
          render('trouble:' + b.dataset.trouble);
        }
      });
    });
    st.querySelectorAll('[data-tdiff]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!b.disabled) {
          state.rbmkTroubleDiff = +b.dataset.tdiff;
          persistMenuSession();
          render('tdiff:' + state.rbmkTroubleDiff);
        }
      });
    });
    $('#btnResetCfg').addEventListener('click', function () {
      state.icIdx = 0;
      state.plantIc[state.plantId] = 0;
      state.mode = 'solo';
      if (state.plantId === 'rbmk') {
        state.rbmkSkin = 'c';
        state.rbmkTrouble = 'off';
        state.rbmkTroubleDiff = 2;
      }
      persistMenuSession();
      render('resetCfg');
    });
    $('#btnOpenManual').addEventListener('click', function () {
      state.manualPlantId = state.plantId;
      state.tab = 'manual';
      render('man:' + state.manualPlantId);
      var reader = $('#manReader');
      if (reader) reader.scrollTop = 0;
    });
    $('#btnLaunchMain').addEventListener('click', function () { location.href = buildLaunchURL(false); });
    $('#btnLaunchDia').addEventListener('click', function () { location.href = buildLaunchURL(true); });

    var modeStr = state.mode === 'multi' ? t.modeMulti : t.modeSolo;
    var icLabel = en ? ic.en : ic.ja;
    var trbStr = trb === 'random'
      ? (' / ' + t.cfgTrouble + ': ' + t.trbRand + ' ' + t['diff' + state.rbmkTroubleDiff])
      : (trb === 'scenario' ? (' / ' + t.cfgTrouble + ': ' + t.trbScen) : '');
    $('#footText').textContent = p.tag + ' ' + pTitle(p) + ' / ' + ic.tag + ' ' + icLabel + ' / ' + modeStr + trbStr;
  }

  function selectManualPlant(id, focusKey) {
    state.manualPlantId = id;
    render(focusKey || ('man:' + id));
    var reader = $('#manReader');
    if (reader) reader.scrollTop = 0;
  }

  function renderManualView() {
    var t = T();
    var list = $('#manList');
    var reader = $('#manReader');
    if (!list || !reader) return;
    $('#manSideTitle').textContent = t.manSide;
    $('#manCount').textContent = totalFleetLabel();

    var groups = [
      { k: 'nuc', label: catLabel('nuc', t.catNuc) },
      { k: 'thm', label: catLabel('thm', t.catThm) },
      { k: 'hyd', label: catLabel('hyd', t.catHyd) }
    ];
    var html = '';
    groups.forEach(function (g) {
      html += '<div class="cat-hd"><span>' + esc(g.label) + '</span></div>';
      PLANTS.filter(function (p) { return p.cat === g.k; }).forEach(function (p) {
        var isSel = p.id === state.manualPlantId;
        html += '<div class="man-item' + (isSel ? ' sel' : '') + '" data-mid="' + p.id + '" data-fkey="man:' + p.id + '" role="button" tabindex="0" aria-pressed="' + (isSel ? 'true' : 'false') + '">' +
          '<div class="it-top"><span class="it-led"></span><span class="tagplate">' + esc(p.tag) + '</span>' +
          '<span class="it-name">' + esc(pTitle(p)) + '</span></div>' +
          '<div class="it-bot"><span class="it-sub">' + esc(pSub(p)) + '</span></div></div>';
      });
    });
    list.innerHTML = html;
    list.querySelectorAll('.man-item').forEach(function (el) {
      el.addEventListener('click', function () { selectManualPlant(el.dataset.mid, 'man:' + el.dataset.mid); });
      el.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); selectManualPlant(el.dataset.mid, 'man:' + el.dataset.mid); }
      });
    });

    if (window.PPSManuals && window.PPSManuals.renderUnitHTML) {
      reader.innerHTML = window.PPSManuals.renderUnitHTML(state.manualPlantId, state.lang, { showLaunch: true });
      var launchBtn = reader.querySelector('[data-man-launch]');
      if (launchBtn) {
        launchBtn.addEventListener('click', function () {
          var targetId = launchBtn.getAttribute('data-man-launch');
          state.plantId = targetId;
          var p = getPlant();
          state.icIdx = validIcIdx(targetId, state.plantIc[targetId]);
          if (!p.features.multi) state.mode = 'solo';
          location.href = buildLaunchURL(false);
        });
      }
    }
  }

  /* ---------- Multiplayer Lobby Tab ---------- */
  var fbSdk = null;
  async function loadFb() {
    if (fbSdk) return fbSdk;
    var cfg = (typeof window !== 'undefined' && window.PPS_FIREBASE_CONFIG) || {};
    var mods = await Promise.all([
      import(FB_CDN + '/firebase-app.js'),
      import(FB_CDN + '/firebase-auth.js'),
      import(FB_CDN + '/firebase-database.js')
    ]);
    var appMod = mods[0], authMod = mods[1], dbMod = mods[2];
    var app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(cfg);
    var auth;
    try {
      auth = authMod.initializeAuth(app, { persistence: [authMod.indexedDBLocalPersistence, authMod.browserLocalPersistence, authMod.inMemoryPersistence] });
    } catch (e) { auth = authMod.getAuth(app); }
    if (!auth.currentUser) {
      try { await authMod.signInAnonymously(auth); }
      catch (e) {
        if (e && e.code === 'auth/unauthorized-domain') throw e;
        await authMod.setPersistence(auth, authMod.inMemoryPersistence);
        await authMod.signInAnonymously(auth);
      }
    }
    fbSdk = { db: dbMod.getDatabase(app), m: dbMod };
    return fbSdk;
  }

  function renderMpError() {
    var t = T();
    var msg = '';
    if (state.mpErrKey && t[state.mpErrKey]) msg = t[state.mpErrKey];
    else if (state.mpErrRaw) msg = state.mpErrRaw;
    $('#mpErr').textContent = msg;
    $('#mpCodeIn').setAttribute('aria-invalid', state.mpErrKey === 'mpCodeErr' ? 'true' : 'false');
  }

  function setMpError(key, raw) {
    state.mpErrKey = key || null;
    state.mpErrRaw = raw || '';
    renderMpError();
  }

  function renderMpTexts() {
    var t = T();
    $('#mpTitle').textContent = t.mpTitle;
    $('#mpTargetLbl').textContent = t.mpTarget;
    var tn = $('#mpTargetName');
    if (tn) tn.textContent = pTitle(PLANTS[0]);
    $('#mpNameLbl').textContent = t.mpName;
    $('#mpNameIn').placeholder = t.mpNamePh;
    $('#mpTransLbl').textContent = t.mpTrans;
    $('#mpOptFb').textContent = t.mpTransFb;
    $('#mpOptLoc').textContent = t.mpTransLoc;
    $('#mpCreateT').textContent = t.mpCreateT;
    $('#mpPubChkLbl').textContent = t.mpPubChk;
    $('#mpCreateGo').textContent = t.mpCreateBtn;
    $('#mpJoinT').textContent = t.mpJoinT;
    var cl = $('#mpCodeLbl'); if (cl) cl.textContent = t.mpCodeLbl;
    $('#mpJoinGo').textContent = t.mpJoinBtn;
    $('#mpPubT').textContent = t.mpPubT;
    $('#mpPubRefresh').textContent = t.mpRefresh;
    var pubBox = $('#mpPubList');
    if (pubBox && state.mpPubKey && t[state.mpPubKey]) {
      pubBox.innerHTML = '<div class="mp-empty">' + esc(t[state.mpPubKey]) + '</div>';
    }
    // D03: 言語切替時に既存エラーも新しい言語で即再描画する
    renderMpError();
  }

  function saveMpName() {
    var nm = safeName($('#mpNameIn').value, 'プレイヤー');
    try { localStorage.setItem('pps-mp-name', nm); } catch (e) {}
    return nm;
  }

  function normalizeRoomCode(raw) {
    return String(raw || '').replace(/[０-９]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0);
    }).trim();
  }

  function launchMp(action, code) {
    saveMpName();
    var trans = $('#mpTransSel').value === 'local' ? 'local' : 'firebase';
    var qs = new URLSearchParams();
    qs.set('mp', action);
    qs.set('trans', trans);
    qs.set('auto', '1');
    if (action === 'create' && $('#mpPubChk').checked) qs.set('pub', '1');
    if (action === 'join' && code) qs.set('code', code);
    try { localStorage.setItem('pps-last-plant', 'rbmk'); } catch (e) {}
    location.href = 'rbmk.html?' + qs.toString();
  }

  async function refreshPublicRooms() {
    var t = T();
    var box = $('#mpPubList');
    setMpError(null, '');
    state.mpPubKey = 'mpPubLoading';
    box.innerHTML = '<div class="mp-empty">' + esc(t.mpPubLoading) + '</div>';
    var trans = $('#mpTransSel').value;
    try {
      var rooms = [], now = Date.now();
      if (trans === 'local') {
        var d = {};
        try { d = JSON.parse(localStorage.getItem(DIR_KEY) || '{}'); } catch (e) {}
        Object.keys(d).forEach(function (k) {
          var e = d[k];
          if (e && e.isPublic && now - (e.updatedAt || 0) < 8000) {
            rooms.push({ code: k, hostName: safeName(e.hostName, 'ホスト'), count: e.count || 1, phase: e.phase || 'lobby' });
          }
        });
      } else {
        var sdk = await loadFb();
        var snap = await sdk.m.get(sdk.m.ref(sdk.db, PUB_ROOT));
        if (snap.exists()) {
          var all = snap.val() || {};
          Object.keys(all).forEach(function (k) {
            var r = all[k];
            if (!r || !/^\d{4}$/.test(k)) return;
            if (r.createdAt && now - r.createdAt >= ROOM_TTL_MS) return;
            var cnt = Math.max(1, Math.min(6, Math.floor(Number(r.count) || 1)));
            rooms.push({ code: k, hostName: safeName(r.hostName, 'ホスト'), count: cnt, phase: r.phase === 'playing' ? 'playing' : 'lobby' });
          });
        }
      }
      rooms.sort(function (a, b) { return a.code < b.code ? -1 : 1; });
      if (!rooms.length) {
        state.mpPubKey = 'mpPubNone';
        box.innerHTML = '<div class="mp-empty">' + esc(t.mpPubNone) + '</div>';
        return;
      }
      state.mpPubKey = null;
      box.innerHTML = '';
      rooms.forEach(function (r) {
        var div = document.createElement('div');
        div.className = 'mp-pubitem';
        div.innerHTML = '<span><span class="tagplate">' + esc(r.code) + '</span> ' + esc(r.hostName) + '</span>' +
          '<span>' + esc(String(r.count) + t.mpPlayers + ' / ' + (r.phase === 'playing' ? t.mpPlaying : t.mpLobby)) + '</span>';
        div.addEventListener('click', function () { launchMp('join', r.code); });
        box.appendChild(div);
      });
    } catch (e) {
      state.mpPubKey = null;
      box.innerHTML = '<div class="mp-empty">' + esc((e && e.message) || String(e)) + '</div>';
    }
  }

  // 音とフォントの出どころ・使用条件(ライセンス)
  var LIC = {
    cc0: ['CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
    by: ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
    spl: ['Sampling+ 1.0', 'https://creativecommons.org/licenses/sampling+/1.0/']
  };
  var LIC_SOUNDS = [
    // [使う所(日), 使う所(英), 題名, 作者, 条件, 元のページ]
    ['押しボタン', 'Push buttons', 'Mechanical switch (latch) 03', 'xkeril', 'cc0', 'https://freesound.org/people/xkeril/sounds/815491/'],
    ['遮断器', 'Circuit breakers', 'Circuit Breaker handling noise mechanical rattle.wav', 'clgood', 'cc0', 'https://freesound.org/people/clgood/sounds/454590/'],
    ['制御棒・電動の弁が動いている間', 'Control rods / motor valves moving', 'Motors_Linear_Actuator_Table_Lifter', 'SoundsofTheMachine', 'cc0', 'https://freesound.org/people/SoundsofTheMachine/sounds/754342/'],
    ['弁が開いて流れる・ポンプの起動・機械室', 'Valve flow, pump start, machine room', 'mechanical_room_startup', 'reg7783', 'cc0', 'https://freesound.org/people/reg7783/sounds/725190/'],
    ['安全弁が吹く', 'Safety valve lifting', 'steam_safety_valve.wav', 'Engineer_815', 'cc0', 'https://freesound.org/people/Engineer_815/sounds/493558/'],
    ['ポンプ・ファン', 'Pumps and fans', 'Cooling tower fan .mp3', 'FreqMan', 'by', 'https://freesound.org/people/FreqMan/sounds/19852/'],
    ['重い警報', 'Major alarms', 'Alarm signal- Nuclear power plant', 'Fredrik Johansson (Sounds of Changes)', 'by', 'https://www.soundsofchanges.eu/sound/alarm-signal-nuclear-power-plant/'],
    ['重い警報', 'Major alarms', 'Power Plant alarm.WAV', 'Rfriend', 'spl', 'https://freesound.org/people/Rfriend/sounds/26962/'],
    ['警報(火災)', 'Alarms (fire)', 'FireAlarm.wav', 'Engineer_815', 'cc0', 'https://freesound.org/people/Engineer_815/sounds/516057/'],
    ['警報', 'Alarms', 'Bell, Factory, Break.wav', 'dnewtonjr', 'cc0', 'https://freesound.org/people/dnewtonjr/sounds/189782/'],
    ['警報', 'Alarms', 'Alarm Clock.aif', 'jackstrebor', 'spl', 'https://freesound.org/people/jackstrebor/sounds/34853/'],
    ['注意の音', 'Caution beeps', 'Warning Beep', 'Qvantor', 'cc0', 'https://freesound.org/people/Qvantor/sounds/882941/'],
    ['背景の音(変圧器)', 'Background (transformer)', 'Combined heat and power plant (6): transformer', 'Museum of Municipal Engineering (Sounds of Changes)', 'by', 'https://www.soundsofchanges.eu/sound/combined-heat-and-power-plant-6-transformer/'],
    ['背景の音(給水・浄化)', 'Background (water treatment)', 'Treatment and cleaning water system- Nuclear power plant', 'Fredrik Johansson (Sounds of Changes)', 'by', 'https://www.soundsofchanges.eu/sound/treatment-and-cleaning-water-system-nuclear-power-plant/'],
    ['背景の音(発電機)', 'Background (generator)', 'Electricity_generator_loop.wav', 'beerbelly38', 'by', 'https://freesound.org/people/beerbelly38/sounds/162146/'],
    ['背景の音(機械)', 'Background (machinery)', 'Industrial Machine Cycle.wav', 'iccleste', 'cc0', 'https://freesound.org/people/iccleste/sounds/260815/']
  ];
  var LIC_FONTS = [
    ['Power Panel Maru', 'Noto Sans CJK JP', '© 2014–2021 Adobe', 'fonts/OFL-PowerPanelMaru.txt'],
    ['Power Panel Meiban', 'Noto Sans JP', '© 2014–2021 Adobe', 'fonts/OFL-PowerPanelMeiban.txt']
  ];
  function renderLicense() {
    var t = T(), ja = state.lang === 'ja';
    var a = function (href, text) { return '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(text) + '</a>'; };
    var h = '<h2 class="lic-h">' + esc(t.licSnd) + '</h2>' +
      '<table class="lic-t"><thead><tr><th>' + esc(t.licUse) + '</th><th>' + esc(t.licTitle) + '</th><th>' + esc(t.licBy) + '</th><th>' + esc(t.licLic) + '</th></tr></thead><tbody>' +
      LIC_SOUNDS.map(function (r) {
        var l = LIC[r[4]];
        return '<tr><td data-k="' + esc(t.licUse) + '">' + esc(ja ? r[0] : r[1]) + '</td><td data-k="' + esc(t.licTitle) + '">' + a(r[5], r[2]) +
          '</td><td data-k="' + esc(t.licBy) + '">' + esc(r[3]) + '</td><td data-k="' + esc(t.licLic) + '">' + a(l[1], l[0]) + '</td></tr>';
      }).join('') + '</tbody></table>' +
      '<p class="lic-note">' + esc(t.licNote) + '</p>' +
      '<h2 class="lic-h">' + esc(t.licFont) + '</h2>' +
      '<table class="lic-t"><tbody>' + LIC_FONTS.map(function (f) {
        return '<tr><td>' + esc(f[0]) + '</td><td>' + esc((ja ? f[1] + ' を元に作成' : 'Derived from ' + f[1])) + '</td><td>' + esc(f[2]) + '</td><td>' + a(f[3], 'SIL OFL 1.1') + '</td></tr>';
      }).join('') + '</tbody></table>';
    var body = $('#licBody');
    if (body.innerHTML !== h) body.innerHTML = h;
  }

  function render(explicitFocusKey) {
    // A03: 再描画前に現在フォーカス中のキーを記録し、描画後に復元する
    var prevKey = explicitFocusKey;
    if (!prevKey && document.activeElement && document.activeElement.getAttribute) {
      prevKey = document.activeElement.getAttribute('data-fkey');
    }
    renderHeader();
    renderSidebar();
    renderStation();
    renderManualView();
    renderMpTexts();
    renderLicense();
    if (window.PPSeg && window.PPSeg.apply) window.PPSeg.apply();
    if (prevKey) {
      var target = document.querySelector('[data-fkey="' + prevKey + '"]');
      if (target && !target.disabled) target.focus({ preventScroll: true });
    }
  }

  function init() {
    var fbId = (window.PPS_FIREBASE_CONFIG && window.PPS_FIREBASE_CONFIG.projectId) || '-';
    $('#footFb').textContent = 'FIREBASE: ' + fbId;
    try { $('#mpNameIn').value = localStorage.getItem('pps-mp-name') || ''; } catch (e) {}

    $('#tabPlants').addEventListener('click', function () { state.tab = 'plants'; render(); });
    $('#tabManual').addEventListener('click', function () {
      if (state.tab !== 'manual') state.manualPlantId = state.plantId;
      state.tab = 'manual';
      render();
      var reader = $('#manReader');
      if (reader) reader.scrollTop = 0;
    });
    $('#tabMp').addEventListener('click', function () { state.tab = 'mp'; render(); });
    $('#tabLic').addEventListener('click', function () { state.tab = 'lic'; render(); });
    $('#langJa').addEventListener('click', function () {
      state.lang = 'ja';
      try { localStorage.setItem('pps-lang', 'ja'); } catch (e) {}
      render();
    });
    $('#langEn').addEventListener('click', function () {
      state.lang = 'en';
      try { localStorage.setItem('pps-lang', 'en'); } catch (e) {}
      render();
    });

    $('#mpCreateGo').addEventListener('click', function () { launchMp('create', ''); });
    $('#mpJoinGo').addEventListener('click', function () {
      var c = normalizeRoomCode($('#mpCodeIn').value);
      if (!/^\d{4}$/.test(c)) { setMpError('mpCodeErr', ''); return; }
      setMpError(null, '');
      launchMp('join', c);
    });
    $('#mpCodeIn').addEventListener('input', function () {
      var el = $('#mpCodeIn');
      var norm = normalizeRoomCode(el.value);
      if (el.value !== norm) el.value = norm;
      if (state.mpErrKey === 'mpCodeErr') setMpError(null, '');
    });
    $('#mpCodeIn').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') $('#mpJoinGo').click(); });
    $('#mpPubRefresh').addEventListener('click', refreshPublicRooms);

    // A04: 上下キーでの号機切替は設備一覧 (#sideList) にフォーカスがある時だけに限定
    $('#sideList').addEventListener('keydown', function (ev) {
      if (state.tab !== 'plants') return;
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        var idx = PLANTS.findIndex(function (p) { return p.id === state.plantId; });
        var next = (idx + (ev.key === 'ArrowDown' ? 1 : -1) + PLANTS.length) % PLANTS.length;
        var nextId = PLANTS[next].id;
        selectPlant(nextId, 'plant:' + nextId);
      }
    });
    $('#manList').addEventListener('keydown', function (ev) {
      if (state.tab !== 'manual') return;
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        var idx = PLANTS.findIndex(function (p) { return p.id === state.manualPlantId; });
        var next = (idx + (ev.key === 'ArrowDown' ? 1 : -1) + PLANTS.length) % PLANTS.length;
        var nextId = PLANTS[next].id;
        selectManualPlant(nextId, 'man:' + nextId);
      }
    });

    $('#mpPubList').innerHTML = '<div class="mp-empty">' + esc(T().mpPubInit) + '</div>';
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
