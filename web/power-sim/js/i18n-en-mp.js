/* マルチプレイの窓(js/multiplayer.js・js/mp-plant.js。1〜3・8〜10号機で共通)の英語(2026-12-22)。
 * 1号機は js/i18n.js、ほかは各ページの I18N のすぐ後で足す。 */
window.PPS_EN_MP = {
  'マルチプレイ': 'MULTIPLAYER', 'プレイヤー': 'PLAYER', '名前': 'NAME', '接続': 'CONNECTION', 'ローカル（同一ブラウザ）': 'LOCAL (SAME BROWSER)', 'ローカル': 'LOCAL',
  'ルームを作成': 'CREATE ROOM', '今の運転をそのまま続けて、ホストになります。': 'You keep running from the present state and host the room.', '公開ルームにする': 'PUBLIC ROOM',
  'ルームに参加': 'JOIN ROOM', 'ホストから聞いた4桁コードを入力します。': 'Enter the 4-digit code from the host.', '公開ルーム': 'PUBLIC ROOMS',
  '公開中のルームから参加します（Firebaseのみ）。': 'Join a public room (Firebase only).', '「更新」で一覧を取得します。': 'Press REFRESH to get the list.', '更新': 'REFRESH', '閉じる': 'CLOSE',
  'セッション終了': 'SESSION ENDED', 'ホスト切断 — 再接続待ち': 'HOST DISCONNECTED — WAITING', '操作ログ': 'OPERATION LOG', '警報確認': 'ALARM ACK', 'チャット': 'CHAT',
  '了解': 'ROGER', '注意': 'CAUTION', '異常': 'ABNORMAL', '交代': 'RELIEVE', '送信': 'SEND', '引き継ぎメモ': 'HANDOVER NOTE', 'ルームから出る': 'LEAVE ROOM', 'ルームを解散': 'CLOSE ROOM',
  '当直長': 'SHIFT SUPERVISOR', '原子炉操作員': 'REACTOR OPERATOR', '原子炉': 'REACTOR', 'タービン操作員': 'TURBINE OPERATOR', 'インストラクター': 'INSTRUCTOR', '教官': 'INSTR', '見学': 'OBSERVER',
  'ボイラ操作員': 'BOILER OPERATOR', 'ボイラ': 'BOILER', 'GT操作員': 'GT OPERATOR', 'ST・HRSG操作員': 'ST / HRSG OPERATOR', '水車操作員': 'TURBINE OPERATOR', '水車': 'TURBINE', '系統操作員': 'GRID OPERATOR',
  'ホスト': 'HOST', 'ゲスト': 'GUEST', 'システム': 'SYSTEM', 'ロビー': 'LOBBY', 'ルームコード': 'ROOM CODE', '対象号機': 'UNIT', '盤へ': 'TO BOARD', 'メニューへ': 'TO MENU', '切断中': 'OFFLINE', '画面': 'SCREEN', 'ロール': 'ROLE',
  'ホストを渡す': 'HAND OVER HOST', '外す': 'REMOVE', '当直長は既にいます': 'SUPERVISOR IS TAKEN', '号機・開始はホストが決めます。': 'The host selects the unit and starts.', '補助': 'ASSIST', '運転開始': 'START', '運転再開': 'RESUME', '運転中': 'RUNNING',
  '盤を離れる': 'LEAVE BOARD', 'ホストが盤を離れると、この号機の計算が止まります。': 'If the host leaves the board, this unit stops running.', 'この号機の画面にほかの人がいないので、ホストは渡せません。': 'No one else is on this unit, so the host cannot be handed over.',
  '全員でロビーへ': 'ALL TO LOBBY', 'キャンセル': 'CANCEL',
  '空いているルームコードが見つかりませんでした': 'No free room code found', '4桁の数字を入力してください': 'Enter a 4-digit number', 'ホストから応答がありませんでした': 'No response from the host',
  'BroadcastChannel が使えないブラウザです': 'This browser has no BroadcastChannel', 'ルームの中身がありません': 'The room has no data', 'ホストがあなたをルームから外しました。': 'The host removed you from the room.', 'ホストがルームを解散しました。': 'The host closed the room.',
  'ルームから外れています': 'You are out of the room', 'ルームが満員です（最大6人）': 'The room is full (max 6)',
  '制御棒 引抜': 'RODS OUT', '制御棒 挿入': 'RODS IN', '制御棒 保持': 'RODS HOLD', '制御棒 自動 切替': 'RODS AUTO', '制御棒 手動': 'RODS MANUAL', '棒群 全棒': 'BANK ALL', '棒群 A群': 'BANK A', '棒群 B群': 'BANK B',
  '給水 自動': 'FEED AUTO', '給水 手動': 'FEED MANUAL', '給水弁 開': 'FEED VLV OPEN', '給水弁 閉': 'FEED VLV CLOSE', 'AZ-5 作動': 'AZ-5 PRESSED', 'AZ-5 カバー 開閉': 'AZ-5 COVER', 'AZ 復帰': 'AZ RESET', '主蒸気弁 開': 'MS VLV OPEN', '主蒸気弁 閉': 'MS VLV CLOSE',
  'タービン弁 開': 'TURB VLV OPEN', 'タービン弁 閉': 'TURB VLV CLOSE', '警報 全確認': 'ALARMS ACK ALL', 'ブザー止 切替': 'BUZZER OFF', '警報試験': 'ALARM TEST', '修理 依頼': 'REPAIR REQUEST', '現場報告 選択': 'REPORT SELECT', '遮断器 投入': 'BRKR CLOSE', '遮断器 開放': 'BRKR OPEN'
};
window.PPS_EN_MP_RE = [
  [/^送電指令 (.+)$/, 'DEMAND $1'], [/^操作 (.+)$/, 'OPERATE $1'], [/^倍率 ×(.+)$/, 'SPEED ×$1'], [/^トラブル注入 (.+)$/, 'FAULT $1'], [/^警報確認 (.+)$/, 'ALARM ACK $1'],
  [/^部屋「(.+)」が見つかりません$/, 'Room $1 not found'], [/^部屋「(.+)」は有効期限（3時間）が切れています$/, 'Room $1 has expired (3 h)'],
  [/^ルーム「(.+)」が見つかりません（同じブラウザでホストが開いている必要があります）$/, 'Room $1 not found (the host must be open in the same browser)'],
  [/^作成に失敗しました: ?(.*)$/, 'Could not create: $1'], [/^参加に失敗しました: ?(.*)$/, 'Could not join: $1'], [/^最終更新: ?(.*)$/, 'UPDATED: $1']
];
/* ロールの名前が入る知らせ(js/multiplayer.js の mpNote)。ほかの訳と同じく、置き換え先は文字だけにする(関数にすると 1号機のロシア語で関数の文が出る) */
['当直長', '原子炉操作員', 'タービン操作員', 'インストラクター', '見学', 'ボイラ操作員', 'GT操作員', 'ST・HRSG操作員', '水車操作員', '系統操作員'].forEach(function (r) {
  [['その操作は ' + r + ' の権限外です', 'NO ACCESS: '], ['ロールが' + r + 'に変わりました', 'NEW ROLE: ']].forEach(function (x) {
    var en = x[1] + window.PPS_EN_MP[r]; window.PPS_EN_MP[x[0]] = en; window.PPS_EN_MP_RE.push([new RegExp('^' + x[0] + '$'), en, window.PPS_ru && window.PPS_ru(en)]);
  });
});
