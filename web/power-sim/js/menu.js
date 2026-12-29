/* =====================================================================
 * power-sim メニュー画面（案 C: 訓練センターの卓）
 * - 6 プラント選択・初期条件(IC)・盤面スタイル・系統図直行(模擬の速さはいつも ×1・停止状態で始め、設定のウィンドウで変える)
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
      subJa: '黒鉛減速沸騰軽水圧力管型', subEn: 'Graphite-Moderated Channel-Type Reactor (LWGR)',
      ratedNum: '1000', ratedUnit: 'MWe',
      metrics: [
        { kJa: '熱出力', kEn: 'THERMAL', v: '3200', u: 'MWt', uEn: 'MWt' },
        { kJa: '蒸気圧力', kEn: 'PRESS', v: '7.00', u: 'MPa', uEn: 'MPa' },
        { kJa: '主循環ポンプ 運転', kEn: 'MCP RUNNING', v: '6', u: '台', uEn: '' },
        { kJa: '炉心冷却', kEn: 'COOLANT', v: '270', u: '℃', uEn: '℃' }
      ],
      ics: [
        { id: 'rated', tag: 'IC-01', ja: '定格運転中', en: 'Rated Power', out: '1000 MWe', stJa: '100%', stEn: '100%' },
        { id: 'low_power_test', tag: 'IC-02', ja: '低出力・Xe蓄積', en: 'Low Power / Xe', out: '62 MWe', stJa: '6.3%', stEn: '6.3%' },
        { id: 'hot_standby', tag: 'IC-03', ja: '高温待機 (停止後 約2日)', en: 'Hot Standby (2 days after shutdown)', out: '0 MWe', stJa: '高温', stEn: 'HOT' },
        { id: 'cold_shutdown', tag: 'IC-04', ja: '冷態停止 (起動前)', en: 'Cold Shutdown', out: '0 MWe', stJa: '冷態', stEn: 'COLD' }
      ],
      skins: ['c'],
      features: { diagram: true, trouble: true, multi: true }
    },
    {
      unitNo: 2,
      id: 'pwr', url: 'pwr/', tag: 'NUC-02', cat: 'nuc',
      nameJa: 'PWR 412型', nameEn: 'PWR Model 412',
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
      features: { diagram: true, trouble: true, multi: true }
    },
    {
      unitNo: 3,
      id: 'bwr', url: 'bwr/', tag: 'NUC-03', cat: 'nuc',
      nameJa: 'BWR-5', nameEn: 'BWR-5',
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
      features: { diagram: true, trouble: true, multi: true }
    },
    {
      unitNo: 8,
      id: 'steam', url: 'steam/', tag: 'THM-01', cat: 'thm',
      nameJa: 'N600-16.7/538/538', nameEn: 'N600-16.7/538/538',
      subJa: '汽力 600MW ドラム型ボイラ＋再熱', subEn: 'Steam 600MW Drum Boiler & Reheat',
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
      features: { diagram: true, trouble: true, multi: true }
    },
    {
      unitNo: 9,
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
      features: { diagram: true, trouble: true, multi: true }
    },
    {
      unitNo: 10,
      id: 'hydro', url: 'hydro/', tag: 'HYD-01', cat: 'hyd',
      nameJa: '奥多々良木型 1932MW', nameEn: 'Okutataragi Type 1932MW',
      subJa: '揚水式 フランシス形ポンプ水車 6台', subEn: 'Pumped Storage 6-Unit Francis P-T',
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
      features: { diagram: true, trouble: true, multi: true }
    },
    {
      unitNo: 4,
      id: 'bn800', url: 'bn800/', tag: 'NUC-04', cat: 'nuc',
      nameJa: 'BN-800', nameEn: 'BN-800',
      subJa: 'ナトリウム冷却高速増殖炉 タンク型', subEn: 'Sodium-Cooled Fast Breeder (Pool Type)',
      ratedNum: '880', ratedUnit: 'MWe',
      metrics: [
        { kJa: '熱出力', kEn: 'THERMAL', v: '2100', u: 'MWt', uEn: 'MWt' },
        { kJa: '1次Na出口', kEn: 'PRI Na OUT', v: '547', u: '℃', uEn: '℃' },
        { kJa: '1次ポンプ 運転', kEn: 'PRI PUMPS', v: '3', u: '台', uEn: '' },
        { kJa: '主蒸気圧力', kEn: 'MS PRESS', v: '13.7', u: 'MPa', uEn: 'MPa' }
      ],
      ics: [
        { id: 'rated', tag: 'IC-01', ja: '定格運転中', en: 'Rated Power', out: '880 MWe', stJa: '100%', stEn: '100%' },
        { id: 'hotStandby', tag: 'IC-02', ja: '高温待機 (零出力)', en: 'Hot Standby', out: '0 MWe', stJa: '高温', stEn: 'HOT' },
        { id: 'cold', tag: 'IC-03', ja: '停止 (Na 250 ℃ 保温)', en: 'Shutdown (Na 250 ℃)', out: '0 MWe', stJa: '停止', stEn: 'STOP' }
      ],
      skins: ['c'],
      features: { diagram: true, trouble: true, scenario: true, multi: true }
    },
    {
      unitNo: 5,
      id: 'candu6', url: 'candu6/', tag: 'NUC-05', cat: 'nuc',
      nameJa: 'CANDU 6', nameEn: 'CANDU 6',
      subJa: '加圧重水炉 横置きカランドリア', subEn: 'Pressurized Heavy Water Reactor',
      ratedNum: '728', ratedUnit: 'MWe',
      metrics: [
        { kJa: '熱出力', kEn: 'THERMAL', v: '2064', u: 'MWt', uEn: 'MWt' },
        { kJa: '出口ヘッダ圧', kEn: 'ROH PRESS', v: '9.9', u: 'MPa', uEn: 'MPa' },
        { kJa: '燃料チャネル', kEn: 'CHANNELS', v: '380', u: '本', uEn: '' },
        { kJa: '主蒸気圧力', kEn: 'MS PRESS', v: '4.7', u: 'MPa', uEn: 'MPa' }
      ],
      ics: [
        { id: 'rated', tag: 'IC-01', ja: '定格運転中 (Xe 平衡)', en: 'Rated Power', out: '728 MWe', stJa: '100%', stEn: '100%' },
        { id: 'hotStandby', tag: 'IC-02', ja: '高温待機 (零出力)', en: 'Hot Standby', out: '0 MWe', stJa: '高温', stEn: 'HOT' },
        { id: 'cold', tag: 'IC-03', ja: '停止 (GSS)', en: 'Shutdown (GSS)', out: '0 MWe', stJa: '停止', stEn: 'STOP' }
      ],
      skins: ['c'],
      features: { diagram: true, trouble: true, scenario: true, multi: true }
    },
    {
      unitNo: 6,
      id: 'vver1200', url: 'vver1200/', tag: 'NUC-06', cat: 'nuc',
      nameJa: 'VVER-1200', nameEn: 'VVER-1200',
      subJa: '加圧水型原子炉 AES-2006', subEn: 'Pressurized Water Reactor AES-2006',
      ratedNum: '1200', ratedUnit: 'MWe',
      metrics: [
        { kJa: '熱出力', kEn: 'THERMAL', v: '3212', u: 'MWt', uEn: 'MWt' },
        { kJa: '1次圧力', kEn: 'RCS PRESS', v: '16.2', u: 'MPa', uEn: 'MPa' },
        { kJa: '燃料集合体', kEn: 'FUEL ASSY', v: '163', u: '体', uEn: '' },
        { kJa: '主蒸気圧力', kEn: 'MS PRESS', v: '7.0', u: 'MPa', uEn: 'MPa' }
      ],
      ics: [
        { id: 'rated', tag: 'IC-01', ja: '定格運転中 (Xe 平衡)', en: 'Rated Power', out: '1200 MWe', stJa: '100%', stEn: '100%' },
        { id: 'hotZero', tag: 'IC-02', ja: '高温零出力 (未臨界)', en: 'Hot Zero Power', out: '0 MWe', stJa: '高温', stEn: 'HOT' },
        { id: 'cold', tag: 'IC-03', ja: '冷態停止', en: 'Cold Shutdown', out: '0 MWe', stJa: '冷態', stEn: 'COLD' }
      ],
      skins: ['c'],
      features: { diagram: true, trouble: true, scenario: true, multi: true }
    },
    {
      unitNo: 7,
      id: 'gthtr300', url: 'gthtr300/', tag: 'NUC-07', cat: 'nuc',
      nameJa: 'GTHTR300', nameEn: 'GTHTR300',
      subJa: '高温ガス炉 ガスタービン直接サイクル', subEn: 'HTGR Direct Gas Turbine Cycle',
      ratedNum: '275', ratedUnit: 'MWe',
      metrics: [
        { kJa: '熱出力', kEn: 'THERMAL', v: '600', u: 'MWt', uEn: 'MWt' },
        { kJa: '炉出口He', kEn: 'OUTLET He', v: '850', u: '℃', uEn: '℃' },
        { kJa: 'He圧力', kEn: 'He PRESS', v: '7.0', u: 'MPa', uEn: 'MPa' },
        { kJa: '回転数', kEn: 'SPEED', v: '3600', u: 'rpm', uEn: 'rpm' }
      ],
      ics: [
        { id: 'rated', tag: 'IC-01', ja: '定格運転中', en: 'Rated Power', out: '275 MWe', stJa: '100%', stEn: '100%' },
        { id: 'hotStandby', tag: 'IC-02', ja: '高温待機 (未臨界)', en: 'Hot Standby', out: '0 MWe', stJa: '高温', stEn: 'HOT' },
        { id: 'cold', tag: 'IC-03', ja: '冷態停止', en: 'Cold Shutdown', out: '0 MWe', stJa: '冷態', stEn: 'COLD' }
      ],
      skins: ['c'],
      features: { diagram: true, trouble: true, scenario: true, multi: true }
    }
  ];
  PLANTS.sort(function (a, b) { return a.unitNo - b.unitNo; });   // 号機の番号順 (一覧・タブ・矢印キー)

  var TXT = {
    ja: {
      title: '発電所運転シミュレータ',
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
      lampDia: '系統図', lampTrb: 'トラブル対応', lampMp: 'マルチプレイ対応', lampMpOff: 'マルチプレイ非対応',
      mpRbmOnly: '※ この号機はマルチプレイ・トラブル発生に対応していません',
      mpScnOff: '※ この号機はマルチプレイに対応していません',
      cardMpNa: '単独のみ',
      ratedOut: '定格電気出力',
      schCap: '構造図（断面概略）',
      icTitle: '初期条件選択',
      thNo: '番号', thCond: '運転状態', thCat: '区分', thOut: '初期出力',
      cfgTitle: '起動設定', btnResetCfg: '既定に戻す',
      cfgMode: '運転モード', modeSolo: '単独運転', modeMulti: 'マルチプレイ',
      cfgTrouble: 'トラブル', trbOff: 'なし', trbRand: 'ランダム', trbScen: 'シナリオ',
      cfgDiff: '難易度', diff1: '見習い', diff2: '運転員', diff3: '当直長', diff4: '審査',
      cfgScen: 'シナリオ', scnCommon: '全号機共通', scnPlant: 'この号機のみ', scnPick: 'シナリオを選択...',
      trbScenNote: '※ シナリオは定格運転の状態から始まる',
      trbScenNotePlant: '※ シナリオは定格運転の状態から始まる',
      
      btnGo: 'この条件で運転開始', btnDia: '系統図から開始',
      mpTitle: 'マルチプレイロビー', mpTarget: '対象号機',
      mpName: '名前', mpNamePh: 'プレイヤー名', mpTrans: '接続',
      mpTransFb: 'Firebase', mpTransLoc: 'ローカル（同一ブラウザ）',
      mpCreateT: '新しいルーム', mpPubChk: '公開ルームにする', mpCreateBtn: 'ルームを作成',
      mpJoinT: 'コードで参加', mpCodeLbl: '参加コード（4桁の数字）', mpJoinBtn: 'ルームに参加',
      mpPubT: '公開ルーム一覧', mpRefresh: '更新',
      mpPubInit: '「更新」で公開中の部屋を取得します。',
      mpPubLoading: '取得中…', mpPubNone: '公開ルームはありません。',
      mpCodeErr: '4桁の数字を入力してください。',
      mpLobby: 'ロビー', mpPlaying: '運転中', mpPlayers: '人',
      tabLic: 'ライセンス', licSnd: '音', licFont: 'フォント'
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
      lampDia: 'DIAGRAM', lampTrb: 'TROUBLE', lampMp: 'MULTIPLAYER OK', lampMpOff: 'MULTIPLAYER N/A',
      mpRbmOnly: 'Multiplayer and Trouble mode are not supported on this unit.',
      mpScnOff: 'Multiplayer is not supported on this unit.',
      cardMpNa: 'SOLO ONLY',
      ratedOut: 'RATED ELECTRIC OUTPUT',
      schCap: 'STRUCTURE (SECTION)',
      icTitle: 'INITIAL CONDITION',
      thNo: 'NO.', thCond: 'CONDITION', thCat: 'MODE', thOut: 'INIT OUTPUT',
      cfgTitle: 'LAUNCH SETTINGS', btnResetCfg: 'RESET DEFAULTS',
      cfgMode: 'OP MODE', modeSolo: 'SOLO', modeMulti: 'MULTIPLAYER',
      cfgTrouble: 'TROUBLE', trbOff: 'OFF', trbRand: 'RANDOM', trbScen: 'SCENARIO',
      cfgDiff: 'LEVEL', diff1: 'TRAINEE', diff2: 'OPERATOR', diff3: 'CHIEF', diff4: 'EXAM',
      cfgScen: 'SCENARIO', scnCommon: 'ALL UNITS', scnPlant: 'THIS UNIT ONLY', scnPick: 'Select scenario...',
      trbScenNote: 'Scenarios start from rated operation.',
      trbScenNotePlant: 'Scenarios start from rated operation.',
      
      btnGo: 'START SIMULATION', btnDia: 'OPEN DIAGRAM',
      mpTitle: 'MULTIPLAYER LOBBY', mpTarget: 'TARGET UNIT',
      mpName: 'NAME', mpNamePh: 'Player name', mpTrans: 'LINK',
      mpTransFb: 'Firebase', mpTransLoc: 'Local (Same Browser)',
      mpCreateT: 'NEW ROOM', mpPubChk: 'Public Room', mpCreateBtn: 'CREATE ROOM',
      mpJoinT: 'JOIN BY CODE', mpCodeLbl: 'ROOM CODE (4 DIGITS)', mpJoinBtn: 'JOIN ROOM',
      mpPubT: 'PUBLIC ROOMS', mpRefresh: 'REFRESH',
      mpPubInit: 'Click REFRESH to list active public rooms.',
      mpPubLoading: 'Loading...', mpPubNone: 'No public rooms found.',
      mpCodeErr: 'Enter a 4-digit room code.',
      mpLobby: 'LOBBY', mpPlaying: 'PLAYING', mpPlayers: 'P',
      tabLic: 'LICENSES', licSnd: 'SOUNDS', licFont: 'FONTS'
    }
  };

  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function safeName(s, fb) {
    var v = String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 16);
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
    if (l0 === 'en' || l0 === 'ja') initLang = l0; else if (l0 === 'ru') initLang = 'en';   // メニューは日英だけ(ロシア語は操作盤の表記)
    var p0 = localStorage.getItem('pps-last-plant');
    if (p0 && PLANTS.some(function (x) { return x.id === p0; })) initPlant = p0;
    savedSess = JSON.parse(sessionStorage.getItem(SESS_KEY) || 'null');
  } catch (e) {}

  // 選んでいない時の初期条件は、止まっている状態(2026-12-07 ユーザーの指示「すべて、デフォルトは停止状態からスタート、時間 1 倍」)
  function stopIdx(p) {
    for (var i = 0; i < p.ics.length; i++) if (/^(cold_shutdown|cold|standby)$/.test(p.ics[i].id)) return i;
    return p.ics.length - 1;
  }
  function validIcIdx(plantId, idx) {
    var p = PLANTS.find(function (x) { return x.id === plantId; }) || PLANTS[0];
    var n = Math.floor(Number(idx));
    return (isFinite(n) && n >= 0 && n < p.ics.length) ? n : stopIdx(p);
  }

  var initPlantIc = (savedSess && savedSess.plantIc && typeof savedSess.plantIc === 'object') ? Object.assign({}, savedSess.plantIc) : {};
  var MAX_ICS = PLANTS.reduce(function (m, p) { return Math.max(m, p.ics.length); }, 0);
  var LAUNCH_SCALE = 1;   // 起動時の模擬の速さ(メニューでは選ばない。設定のウィンドウで変える)
  var initRbmkSkin = 'c';
  var initRbmkTrouble = (savedSess && ['off', 'random', 'scenario'].indexOf(savedSess.rbmkTrouble) >= 0) ? savedSess.rbmkTrouble : 'off';
  // 難易度(全号機共通の 4 段。js/difficulty.js と同じ pps-diff に保存する)
  var initDiff = 2;
  try { var sd = Number(localStorage.getItem('pps-diff')); if (sd >= 1 && sd <= 4) initDiff = sd; } catch (e) {}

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
    scen: (savedSess && savedSess.scen && typeof savedSess.scen === 'object') ? savedSess.scen : {},   // 号機ごとに選んだシナリオの id
    diff: initDiff,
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
        scen: state.scen
      }));
      localStorage.setItem('pps-diff', String(state.diff));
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
    if (!(p && p.features && p.features.trouble)) return 'off';
    if (state.rbmkTrouble === 'scenario' && p.features.scenario === false) return 'off';   // シナリオの無い号機
    return state.rbmkTrouble;
  }
  // マルチプレイの部屋の初期条件の始めの値: その号機で選んである行(js/multiplayer.js)
  window.PPSMenuIc = function (id) { var p = PLANTS.filter(function (x) { return x.id === id; })[0], i = id === state.plantId ? state.icIdx : (state.plantIc || {})[id]; return p && p.ics[i] ? p.ics[i].id : null; };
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

  /* ---- シナリオの一覧(scenarios/index.json。号機の画面の js/scenwin.js と同じ選び方) ---- */
  var SCEN = null;
  function loadScen() {
    fetch('scenarios/index.json').then(function (r) { return r.json(); }).then(function (idx) {
      return Promise.all(idx.files.map(function (f) { return fetch('scenarios/' + f).then(function (r) { return r.json(); }).catch(function () { return null; }); }));
    }).then(function (defs) {
      SCEN = defs.filter(function (d) { return d && d.plants && d.id; });
      SCEN.sort(function (a, b) { return (a.difficulty || 0) - (b.difficulty || 0); });
      if (state.tab === 'plants') render();
    }).catch(function () { SCEN = []; });
  }
  function scensFor(p) {
    return (SCEN || []).filter(function (d) {
      return d.plants.indexOf(p.id) >= 0 && (d.status === 'ready' || d.status === 'ready-' + p.id);
    });
  }
  function isCommon(d) { return /^common\./.test(d.id); }
  function pickedScen(p) {
    var list = scensFor(p), id = state.scen[p.id];
    return list.filter(function (d) { return d.id === id; })[0] || list.filter(function (d) { return !isCommon(d); })[0] || list[0] || null;
  }
  function scenTitle(d) { var tt = d.title || {}; return (state.lang === 'en' ? tt.en : tt.ja) || tt.ja || tt.en || d.id; }

  function buildLaunchURL(startInDiagram) {
    var u = launchURL(startInDiagram);
    try { localStorage.setItem('pps-last-plant', getPlant().id); } catch (e) {}
    persistMenuSession();
    return u;
  }
  // 号機の画面を開く。ひとりの時はメニューのページの中で開く(js/play-host.js。先読みしてあるので待たない)。
  // マルチプレイの時は今までどおりページごと移る(メニューの部屋の接続と二重にならないように)
  function launchPlant(url) {
    if (state.mode === 'multi' || !window.PPSPlayHost) { location.href = url; return; }
    window.PPSPlayHost.launch(url);
  }
  // メニューで選んでいる号機の画面を、裏で先に読み込んでおく(js/play-host.js)
  function schedulePreload() {
    if (!window.PPSPlayHost) return;
    if (state.tab !== 'plants' || state.mode === 'multi') return;
    try { if (sessionStorage.getItem('pps-mp-sess')) return; } catch (e) {}
    window.PPSPlayHost.preload(launchURL(false));
  }
  // 起動の URL(何も保存しない。先読みにも使う)
  function launchURL(startInDiagram) {
    var p = getPlant();
    var ic = p.ics[state.icIdx] || p.ics[0];
    var trb = effectiveTrouble(p);
    var qs = new URLSearchParams();
    var sc = trb === 'scenario' ? pickedScen(p) : null;
    qs.set('ic', sc ? ((sc.initial && sc.initial.ic) || 'rated') : ic.id);   // シナリオは定格運転の状態(シナリオに書いた定格の状態)から始める
    qs.set('scale', String(LAUNCH_SCALE));
    if (startInDiagram) qs.set('view', 'diagram');
    if (state.mode === 'multi') qs.set('mp', '1');
    if (trb !== 'off') {
      qs.set('trouble', trb);
    }
    if (sc) qs.set('scen', sc.id);
    qs.set('diff', String(state.diff));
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
    // DCS 画面の窓の題 = 今開いている画面の名前
    var wt = $('#winTtl');
    if (wt) wt.textContent = { plants: t.tabPlants, manual: t.tabManual, mp: t.tabMp, lic: t.tabLic }[state.tab] || t.tabPlants;
  }

  // 上の帯の時刻(メッセージ行の時刻と右端の日付・時刻)
  function tickClock() {
    var d = new Date(), z = function (n) { return (n < 10 ? '0' : '') + n; };
    var hm = z(d.getHours()) + ':' + z(d.getMinutes());
    var a = $('#hdrTime'), b = $('#hdrClock');
    if (a) a.textContent = hm + ':' + z(d.getSeconds());
    if (b) b.textContent = d.getFullYear() + '/' + z(d.getMonth() + 1) + '/' + z(d.getDate()) + ' ' + hm;
  }

  /* 一覧の 1 行の中身。号機選択とマニュアルで同じ物にする(片方だけ出力の数字・札があると、行の高さが違い、タブを替えると一覧がずれた。2026-12-12) */
  function itemBody(p, t) {
    return '<div class="it-top"><span class="it-led"></span><span class="tagplate">' + esc(p.tag) + '</span>' +
      '<span class="it-name">' + esc(pTitle(p)) + '</span>' +
      '<span class="it-mw"><b>' + esc(p.ratedNum) + '</b><i>' + esc(p.ratedUnit) + '</i></span></div>' +
      '<div class="it-bot"><span class="it-sub">' + esc(pSub(p)) + '</span>' +
      '<span class="mini-f">' +
        '<span class="mf' + (p.features.diagram ? ' on' : '') + '">' + esc(t.mfDia) + '</span>' +
        '<span class="mf' + (p.features.trouble ? ' on' : '') + '">' + esc(t.mfTrb) + '</span>' +
        (p.features.multi
          ? '<span class="mf on">' + esc(t.mfMp) + '</span>'
          : '<span class="it-mpnote">' + esc(t.cardMpNa) + '</span>') +
      '</span></div>';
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
          itemBody(p, t) + '</div>';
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

  /* 構造図は枠の中だけで拡大縮小・移動する(2026-12-12 ユーザーの指示)。
   * ホイール=マウスの所を中心に拡大縮小、ドラッグ=移動、2 本指=拡大縮小、ダブルクリック=元の大きさ。
   * SVG の viewBox を変えるので、枠(.sch-box)の大きさ・まわりの部品は動かない。号機を替えると元の大きさに戻る */
  var schView = { id: null, x: 0, y: 0, w: 0, h: 0 };
  var SCH_MAX = 6;
  function bindSchZoom() {
    var box = $('#station .sch-box'), svg = box && box.querySelector('svg');
    if (!svg || !svg.viewBox || !svg.viewBox.baseVal) return;
    var vb = svg.viewBox.baseVal, W = vb.width, H = vb.height;
    if (schView.id !== state.plantId || !schView.w) schView = { id: state.plantId, x: 0, y: 0, w: W, h: H };
    function clampView() {
      schView.w = Math.max(W / SCH_MAX, Math.min(W, schView.w)); schView.h = schView.w * H / W;
      schView.x = Math.max(0, Math.min(W - schView.w, schView.x)); schView.y = Math.max(0, Math.min(H - schView.h, schView.y));
    }
    function apply() {
      clampView();
      svg.setAttribute('viewBox', schView.x.toFixed(2) + ' ' + schView.y.toFixed(2) + ' ' + schView.w.toFixed(2) + ' ' + schView.h.toFixed(2));
      box.classList.toggle('zoomed', schView.w < W - 0.01);
    }
    // 画面の点 → 図の座標
    function toSvg(cx, cy) {
      var m = svg.getScreenCTM(); if (!m) return null;
      var pt = svg.createSVGPoint(); pt.x = cx; pt.y = cy;
      return pt.matrixTransform(m.inverse());
    }
    function zoomAt(cx, cy, k) {
      var p = toSvg(cx, cy); if (!p) return;
      var nw = Math.max(W / SCH_MAX, Math.min(W, schView.w / k)), r = nw / schView.w;
      schView.x = p.x - (p.x - schView.x) * r; schView.y = p.y - (p.y - schView.y) * r;
      schView.w = nw; apply();
    }
    apply();
    box.addEventListener('wheel', function (e) {
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, Math.exp(-(e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY) * 0.0015));
    }, { passive: false });
    var pts = {}, last = null, pinch = 0;
    function count() { return Object.keys(pts).length; }
    function mid() { var k = Object.keys(pts); return { x: (pts[k[0]].x + pts[k[1]].x) / 2, y: (pts[k[0]].y + pts[k[1]].y) / 2, d: Math.hypot(pts[k[0]].x - pts[k[1]].x, pts[k[0]].y - pts[k[1]].y) }; }
    box.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      try { box.setPointerCapture(e.pointerId); } catch (er) {}
      last = { x: e.clientX, y: e.clientY };
      if (count() === 2) pinch = mid().d;
      box.classList.add('drag');
    });
    box.addEventListener('pointermove', function (e) {
      if (!pts[e.pointerId]) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (count() >= 2) {
        var m = mid(); if (pinch > 0 && m.d > 0) zoomAt(m.x, m.y, m.d / pinch); pinch = m.d; return;
      }
      var a = toSvg(last.x, last.y), b = toSvg(e.clientX, e.clientY);
      last = { x: e.clientX, y: e.clientY };
      if (!a || !b) return;
      schView.x -= b.x - a.x; schView.y -= b.y - a.y; apply();
    });
    function up(e) {
      delete pts[e.pointerId]; pinch = 0;
      var k = Object.keys(pts); if (k.length) last = { x: pts[k[0]].x, y: pts[k[0]].y };
      else box.classList.remove('drag');
    }
    box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
    box.addEventListener('dblclick', function () { schView.x = 0; schView.y = 0; schView.w = W; apply(); });
  }

  function renderStation() {
    var t = T();
    var p = getPlant();
    var ic = p.ics[state.icIdx] || p.ics[0];
    var en = state.lang === 'en';
    var skin = effectiveSkin(p);
    var trb = effectiveTrouble(p);
    var scIc = (function () { var d = trb === 'scenario' ? pickedScen(p) : null; return (d && d.initial && d.initial.ic) || 'rated'; })();
    if (trb === 'scenario') ic = p.ics.filter(function (x) { return x.id === scIc; })[0] || ic;
    var st = $('#station');
    st.innerHTML =
      '<div class="st-top">' +
        '<span class="tagplate st-tag">' + esc(p.tag) + '</span>' +
        '<div><div class="st-title">' + esc(pTitle(p)) + '</div><div class="st-sub">' + esc(pSub(p)) + '</div></div>' +
        '<div class="st-lamps">' +
          '<span class="slamp' + (p.features.diagram ? ' on' : '') + '">' + esc(t.lampDia) + '</span>' +
          '<span class="slamp' + (p.features.trouble ? ' on' : '') + '">' + esc(t.lampTrb) + '</span>' +
          '<span class="slamp' + (p.features.multi ? ' on' : '') + '">' + esc(p.features.multi ? t.lampMp : t.lampMpOff) + '</span>' +
          '<button type="button" class="btn-man" id="btnOpenManual" data-fkey="openManual"' + (window.PPSManuals && !window.PPSManuals.LIST.some(function (u) { return u.id === p.id; }) ? ' disabled' : '') + '>' + esc(t.btnManual) + '</button>' +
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
        '<div class="sch-box">' + (window.PPSMenuGraphic ? window.PPSMenuGraphic(p.id, state.lang) : schematicSVG(p.id, state.lang)) + '</div>' +
      '</div>' +
      '<div class="deck">' +
        '<div class="dpanel">' +
          '<div class="dttl" id="icDeckTitle">' + esc(t.icTitle) + ' <span class="tagplate">IC</span></div>' +
          '<table class="ictbl" aria-labelledby="icDeckTitle"><thead><tr><th>' + esc(t.thNo) + '</th><th>' + esc(t.thCond) + '</th><th>' + esc(t.thCat) + '</th><th class="r">' + esc(t.thOut) + '</th></tr></thead><tbody>' +
            p.ics.map(function (item, idx) {
              // シナリオの時は定格運転から始めるので、定格の行だけ選ばれ、ほかの行は選べない
              var on = trb === 'scenario' ? item.id === scIc : idx === state.icIdx;
              var dis = trb === 'scenario' && item.id !== scIc;
              return '<tr class="ic-row' + (on ? ' on' : '') + (dis ? ' ic-dis' : '') + '" data-ic="' + idx + '"' + (dis ? ' aria-disabled="true"' : '') + '>' +
                '<td><label class="ic-lbl"><input type="radio" class="ic-radio" name="menuIc" value="' + idx + '" data-fkey="ic:' + idx + '"' + (on ? ' checked' : '') + (dis || trb === 'scenario' ? ' disabled' : '') + '><span>' + esc(item.tag) + '</span></label></td>' +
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
              '<button type="button" class="btn' + (trb === 'scenario' ? ' on' : '') + '" role="radio" aria-checked="' + (trb === 'scenario' ? 'true' : 'false') + '" data-trouble="scenario" data-fkey="trouble:scenario"' + (p.features.trouble && p.features.scenario !== false ? '' : ' disabled') + '>' + esc(t.trbScen) + '</button>' +
            '</div></div>' +
            // シナリオの名前(全号機共通 / この号機のみ)。トラブルが「なし」「ランダム」の時も選べ、決定するとトラブルが「シナリオ」に切り替わる
            '<div class="cfg-r"><label class="cfg-k" for="cfgScen">' + esc(t.cfgScen) + '</label><div class="cfg-g cfg-gs">' +
              (function () {
                var list = scensFor(p), canScen = !!(p.features.trouble && p.features.scenario !== false && list.length);
                var cur = trb === 'scenario' ? pickedScen(p) : null;
                var grp = function (lab, arr) {
                  return arr.length ? '<optgroup label="' + esc(lab) + '">' + arr.map(function (d) {
                    return '<option value="' + esc(d.id) + '"' + (cur && cur.id === d.id ? ' selected' : '') + '>' + esc(scenTitle(d)) + '</option>';
                  }).join('') + '</optgroup>' : '';
                };
                return '<select class="cfg-sel' + (trb !== 'scenario' && canScen ? ' cfg-sel-idle' : '') + '" id="cfgScen" data-fkey="scen"' + (canScen ? '' : ' disabled') + '>' +
                  (canScen
                    ? (trb !== 'scenario' ? '<option value="" selected>' + esc(t.scnPick) + '</option>' : '') +
                      grp(t.scnCommon, list.filter(isCommon)) + grp(t.scnPlant, list.filter(function (d) { return !isCommon(d); }))
                    : '<option></option>') +
                  '</select>';
              })() +
            '</div></div>' +
            // 押しても行やボタンが増えたり消えたりしない(実物の盤と同じ)。使えない時は消灯・押せないにする。
            '<div class="cfg-r"><span class="cfg-k">' + esc(t.cfgDiff) + '</span><div class="cfg-g" role="radiogroup" aria-label="' + esc(t.cfgDiff) + '">' +
              [1, 2, 3, 4].map(function (lv) {
                var on = state.diff === lv;
                return '<button type="button" class="btn' + (on ? ' on' : '') + '" role="radio" aria-checked="' + (on ? 'true' : 'false') + '" data-diff="' + lv + '" data-fkey="diff:' + lv + '">' + esc(t['diff' + lv]) + '</button>';
              }).join('') +
            '</div></div>' +
            '<div class="cfg-note">' + esc(!p.features.multi ? (p.features.trouble ? (trb === 'scenario' ? t.trbScenNotePlant : t.mpScnOff) : t.mpRbmOnly) : (trb === 'scenario' ? (p.id === 'rbmk' ? t.trbScenNote : t.trbScenNotePlant) : '')) + '</div>' +
          '</div>' +
          '<div class="launch-bar">' +
            '<button type="button" class="btn-go" id="btnLaunchMain" data-fkey="launchMain"><span class="go-led"></span>' + esc(t.btnGo) + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    bindSchZoom();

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
    var scSel = $('#cfgScen');
    if (scSel) scSel.addEventListener('change', function () {
      if (!scSel.value) return;
      if (p.features.trouble && p.features.scenario !== false) state.rbmkTrouble = 'scenario';
      state.scen[p.id] = scSel.value; persistMenuSession(); render('scen'); schedulePreload();
    });
    st.querySelectorAll('tr[data-ic]').forEach(function (r) {
      r.addEventListener('click', function (ev) {
        if (r.classList.contains('ic-dis') || trb === 'scenario') return;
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
    st.querySelectorAll('[data-diff]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.diff = +b.dataset.diff;
        persistMenuSession();
        render('diff:' + state.diff);
      });
    });
    $('#btnResetCfg').addEventListener('click', function () {
      state.icIdx = validIcIdx(state.plantId, -1);
      state.plantIc[state.plantId] = state.icIdx;
      state.mode = 'solo';
      state.diff = 2;
      if (state.plantId === 'rbmk') {
        state.rbmkSkin = 'c';
        state.rbmkTrouble = 'off';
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
    $('#btnLaunchMain').addEventListener('click', function () { launchPlant(buildLaunchURL(false)); });
    // 「系統図から開始」は置かない(系統図は運転画面のタブで開ける。2026-12-06 ユーザーの指示: いらないボタンは置かない)

    var modeStr = state.mode === 'multi' ? t.modeMulti : t.modeSolo;
    var icLabel = en ? ic.en : ic.ja;
    var trbStr = (trb === 'random' ? (' / ' + t.cfgTrouble + ': ' + t.trbRand)
      : (trb === 'scenario' ? (' / ' + t.cfgTrouble + ': ' + t.trbScen + (pickedScen(p) ? ' (' + scenTitle(pickedScen(p)) + ')' : '')) : '')) + ' / ' + t.cfgDiff + ': ' + t['diff' + state.diff];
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
          itemBody(p, t) + '</div>';
      });
    });
    list.innerHTML = html;
    list.querySelectorAll('.man-item').forEach(function (el) {
      el.addEventListener('click', function () { selectManualPlant(el.dataset.mid, 'man:' + el.dataset.mid); });
      el.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); selectManualPlant(el.dataset.mid, 'man:' + el.dataset.mid); }
      });
    });

    if (window.PPSManuals && window.PPSManuals.renderUnitHTML && !window.PPSManuals.setLang(reader, state.manualPlantId, state.lang)) {
      reader.innerHTML = window.PPSManuals.renderUnitHTML(state.manualPlantId, state.lang, { showLaunch: true });
      var launchBtn = reader.querySelector('[data-man-launch]');
      if (launchBtn) {
        launchBtn.addEventListener('click', function () {
          var targetId = launchBtn.getAttribute('data-man-launch');
          state.plantId = targetId;
          var p = getPlant();
          state.icIdx = validIcIdx(targetId, state.plantIc[targetId]);
          if (!p.features.multi) state.mode = 'solo';
          launchPlant(buildLaunchURL(false));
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
    // プロフィールの表示名もそろえる(js/profile.js)
    if (window.PPSProfile && $('#mpNameIn').value.trim()) window.PPSProfile.setName(nm);
    return nm;
  }

  function normalizeRoomCode(raw) {
    return String(raw || '').replace(/[０-９]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0);
    }).trim();
  }

  /* ルームを作る・入る(2026-12-12〜 メニューの中で。入ったらこのタブにルームの中身(ロビー)が出て、メニューに戻ってもルームは続く:
   * js/multiplayer.js の PPSMP)。「運転開始」で全員が対象号機の画面へ移る */
  var mpBusy = false;
  function launchMp(action, code) {
    if (!window.PPSMP || mpBusy) return;
    var nm = saveMpName();
    var trans = $('#mpTransSel').value === 'local' ? 'local' : 'firebase';
    var p = getPlant(), pid = p && p.id ? p.id : 'rbmk';
    mpBusy = true; setMpError(null, '');
    var pr = action === 'create'
      ? window.PPSMP.create({ name: nm, trans: trans, pub: $('#mpPubChk').checked, plant: pid })
      : window.PPSMP.join(code, { name: nm, trans: trans });
    pr.then(function () { mpBusy = false; syncMpRoom(); }, function (e) { mpBusy = false; setMpError(null, (e && e.message) || String(e)); });
  }
  /* 部屋に入っている間の「マニュアル」は、部屋の号機の物を出す(人ごとに別の号機の手順書を開いていると、チェックがそろわない。2026-12-27) */
  function roomPlantId() { var i = window.PPSMP && window.PPSMP.active() ? window.PPSMP.info() : null; return i && i.plant && PLANTS.some(function (p) { return p.id === i.plant; }) ? i.plant : ''; }
  var lastRoomPlant = '';
  function syncMpRoom() {
    var rp = roomPlantId();
    if (rp !== lastRoomPlant) { lastRoomPlant = rp; if (rp && rp !== state.manualPlantId) { state.manualPlantId = rp; if (state.tab === 'manual') render(); } }
    var on = !!(window.PPSMP && window.PPSMP.active());
    var box = $('#mpRoomBox'); if (box) box.hidden = !on;
    ['.mp-bar', '.mp-cards', '.mp-unit'].forEach(function (sel) { var e = document.querySelector('#viewMp ' + sel); if (e) e.hidden = on; });
    var tb = $('#tabMp'); if (tb) tb.classList.toggle('mp-in', on);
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

  // 音とフォントのクレジット(2026-12-07 ユーザーの指示: どこに何を使ったか・ファイル名・リンクは書かず、一般的なクレジットだけ)。
  // 音ごとの出どころ(題名・元のページ)は CREDITS.md に残してある
  var LIC_SOUNDS = [
    ['CC0 1.0', 'xkeril, clgood, SoundsofTheMachine, reg7783, Engineer_815, dnewtonjr, Qvantor, iccleste, JeffWojo, Kinoton'],
    ['CC BY 3.0', 'michael_kur95'],
    ['CC BY 4.0', 'FreqMan, beerbelly38, Fredrik Johansson (Sounds of Changes), Museum of Municipal Engineering (Sounds of Changes), daveincamas'],
    ['Sampling+ 1.0', 'Rfriend, jackstrebor']
  ];
  function renderLicense() {
    var t = T(), ja = state.lang === 'ja';
    var h = '<h2 class="lic-h">' + esc(t.licSnd) + '</h2>' +
      '<p class="lic-p">' + esc(ja ? '効果音: Freesound・Sounds of Changes の作者の方々の作品(加工して使用)' : 'Sound effects by the following authors on Freesound and Sounds of Changes (edited)') + '</p>' +
      '<table class="lic-t"><tbody>' + LIC_SOUNDS.map(function (r) {
        return '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td></tr>';
      }).join('') + '</tbody></table>' +
      '<h2 class="lic-h">' + esc(t.licFont) + '</h2>' +
      '<p class="lic-p">' + esc(ja ? 'Power Panel Maru・Power Panel Meiban: Noto Sans CJK JP・Noto Sans JP を元に作成 — © 2014–2021 Adobe — SIL Open Font License 1.1'
        : 'Power Panel Maru, Power Panel Meiban: derived from Noto Sans CJK JP and Noto Sans JP — © 2014–2021 Adobe — SIL Open Font License 1.1') + '</p>' +
      '<p class="lic-p">' + esc(ja ? 'PP Screen: BIZ UDGothic を元に作成 — © 2022 The BIZ UDGothic Project Authors — SIL Open Font License 1.1'
        : 'PP Screen: derived from BIZ UDGothic — © 2022 The BIZ UDGothic Project Authors — SIL Open Font License 1.1') + '</p>';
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
    schedulePreload();
  }

  function init() {
    tickClock(); setInterval(tickClock, 1000);
    var fbId = (window.PPS_FIREBASE_CONFIG && window.PPS_FIREBASE_CONFIG.projectId) || '-';
    $('#footFb').textContent = 'FIREBASE: ' + fbId;
    try { $('#mpNameIn').value = localStorage.getItem('pps-mp-name') || ''; } catch (e) {}
    // 運転員プロフィール(js/profile.js): 上の帯のアイコンで開く。変えたらロビーの名前もそろえる
    if (window.PPSProfile) {
      $('#mpNameIn').value = window.PPSProfile.get().name;
      $('#hdrProfile').addEventListener('click', function () { window.PPSProfile.open($('#hdrProfile')); });
      window.addEventListener('pps-profile-change', function (e) { if (e.detail && document.activeElement !== $('#mpNameIn')) $('#mpNameIn').value = e.detail.name; });
    } else { $('#hdrProfile').hidden = true; }

    $('#tabPlants').addEventListener('click', function () { state.tab = 'plants'; render(); });
    $('#tabManual').addEventListener('click', function () {
      if (state.tab !== 'manual') state.manualPlantId = roomPlantId() || state.plantId;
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
    // ルームの中身が変わった・入った・出た(js/multiplayer.js)
    window.addEventListener('pps-mp-change', syncMpRoom);
    // 号機の画面から戻った時(?tab=mp)・ルームに入っている時は、マルチプレイのタブを開く
    try { var q = new URLSearchParams(location.search); if (q.get('tab') === 'mp' || sessionStorage.getItem('pps-mp-sess')) state.tab = 'mp'; } catch (e) {}
    render();
    syncMpRoom();
    loadScen();
    // 号機の画面から戻った時(js/play-host.js): 号機の画面で変えた言語・難易度をメニューにも映す
    window.PPSMenu = {
      onReturn: function () {
        try {
          var l = localStorage.getItem('pps-lang');
          if (l === 'en' || l === 'ja') state.lang = l; else if (l === 'ru') state.lang = 'en';
          var d = Number(localStorage.getItem('pps-diff'));
          if (d >= 1 && d <= 4) state.diff = d;
        } catch (e) {}
        render();
        syncMpRoom();
      }
    };
    // 読み直し(F5)の前に号機の画面だった時は、それを開き直す
    if (window.PPSPlayHost) window.PPSPlayHost.resume();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
