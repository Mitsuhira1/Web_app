/* =====================================================================
 * PowerPlantSim Multiplayer — ホスト権威型マルチプレイ基盤
 * 設計: DESIGN-multiplayer.md
 * 方式: ホストのブラウザだけが本格エンジンを回し、状態スナップショット
 *       (5Hz・変わった所だけ。js/snap-delta.js) を配信する。ゲストは物理を回さず、操作をコマンドとして
 *       ホストへ送る。トランスポートは Firebase RTDB / Local
 *       (BroadcastChannel) の2系統を差し替え可能にする。
 * あそび箱 pc-firebase 版 js/net.js の方式（ルームコード、presence、
 * カーソル、actions 消費型キュー）を参考に再構成したもの。
 * ===================================================================== */
(function () {
'use strict';

/* ---------- Firebase Web 設定（本体は js/firebase-config.js に分離。
   データは powersim/ 配下に置く。window.PPS_FIREBASE_CONFIG で差し替え可） ---------- */
var FB_CONFIG = (typeof window !== 'undefined' && window.PPS_FIREBASE_CONFIG) || {};  /* 設定本体は js/firebase-config.js に分離 */
var FB_CDN = "https://www.gstatic.com/firebasejs/11.0.1";
var MP_SCRIPT = typeof document !== "undefined" ? document.currentScript : null;   // 読み込んだ <script>(メニューか号機の画面か・power-sim/ の場所)
var ROOT = "powersim/rooms";
var PUB_ROOT = "powersim/publicRooms";
var SNAP_MS = 200;          // スナップショット配信間隔 (5Hz)。2026-12-11〜 変わった所だけを送る(js/snap-delta.js)
var CHK_EVERY = 25;         // 正誤チェックの間隔(配信 25 回 = 5 秒ごとに要約を添える)
var FULL_EVERY = 300;       // 全量を送り直す間隔(300 回 = 60 秒。頼めない観戦者のための保険)
var RESYNC_MIN_MS = 3000;   // ゲストからの送り直しの頼みを受ける最短の間隔
var CURSOR_MS = 100;        // カーソル送信スロットル（あそび箱と同値）
var ROOM_TTL_MS = 3 * 60 * 60 * 1000;
var SAFE_UID_RE = /^[A-Za-z0-9_-]{1,128}$/;
/* ホストの引き継ぎ(アソビ箱と同じ): ホストが切れて 40 秒たつと、残っている人のうち一番早く入った人がホストになる */
var TAKEOVER_MS = (typeof window !== "undefined" && window.PPS_MP_TAKEOVER_MS) || 40000;
/* 後片付け(2026-12-12〜): 部屋にいる人は 1 分ごとに aliveAt を書く。だれも書かなくなって 10 分たった部屋は、だれでも消せる(規則も同じ)。
 * 入った部屋の番号はこのブラウザに覚えておき(pps-mp-mine-v1)、次にマルチプレイを使う時・メニューを開いた時に、使われなくなった部屋を消す */
var ALIVE_MS = 60000, ROOM_IDLE_MS = 10 * 60 * 1000, MINE_KEY = "pps-mp-mine-v1";
var OPLOG_KEEP = 60, CHAT_KEEP = 50;   // 画面に出す件数。これより古い記録は部屋から消す
/* スマホのマニュアル(manual/)は、チェックを届けるために見学者の席(icon が d:manual)を借りる。部屋の人数・一覧・ホストの引き継ぎには数えない */
function people(ps) { var o = {}; Object.keys(ps || {}).forEach(function (u) { if (ps[u] && ps[u].icon !== "d:manual") o[u] = ps[u]; }); return o; }
function roomIdle(r, now) {
  if (!r) return true;
  if (!Object.keys(people(r.players)).length) return true;
  if (r.createdAt && now - r.createdAt >= ROOM_TTL_MS) return true;
  return typeof r.aliveAt === "number" && now - r.aliveAt >= ROOM_IDLE_MS;
}
function mineRead() { try { return JSON.parse(localStorage.getItem(MINE_KEY) || "{}") || {}; } catch (e) { return {}; } }
function mineSet(c, v) { var d = mineRead(); if (v) d[c] = v; else delete d[c]; try { if (Object.keys(d).length) localStorage.setItem(MINE_KEY, JSON.stringify(d)); else localStorage.removeItem(MINE_KEY); } catch (e) {} }
/* 運転の状態を部屋に書く時は、小数を有効数字 9 桁に丸める(0.1 の足し算の誤差の桁などで 1号機は 34KB → 半分ほど) */
function compactJSON(o) { return JSON.stringify(o, function (k, v) { return (typeof v === "number" && isFinite(v) && v % 1 !== 0) ? Number(v.toPrecision(9)) : v; }); }
var SAVE_MS = 5000;          // ホストが運転の状態を部屋に書いておく間隔(ホストが替わった時・ホストが画面を開き直した時に続きから)
var SESS_KEY = "pps-mp-sess";   // 入っているルーム(このタブの間だけ。メニュー・号機の画面を行き来しても同じルームに戻る)
function sessGet() { try { var o = JSON.parse(sessionStorage.getItem(SESS_KEY) || "null"); return o && /^\d{4}$/.test(o.code) ? o : null; } catch (e) { return null; } }
function sessSet(o) { try { sessionStorage.setItem(SESS_KEY, JSON.stringify(o)); } catch (e) {} }
function sessClear() { try { sessionStorage.removeItem(SESS_KEY); } catch (e) {} }
var SAFE_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

/* ---------- util ---------- */
function $(s, r) { return (r || document).querySelector(s); }
function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function safeColor(c, fb) { var s = String(c == null ? "" : c).trim(); return SAFE_COLOR_RE.test(s) ? s : (fb || "#888888"); }
function safeName(s, fb) { var v = String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 16); return v || (fb || "プレイヤー"); }
/* 運転員プロフィール(js/profile.js)のアイコン。無い・不正な時は null(頭文字で描く) */
function myIcon() { try { var P = window.PPSProfile; return P ? P.get().icon : null; } catch (e) { return null; } }
function avHTML(p, size) {
  var P = window.PPSProfile;
  if (P && p && P.validIcon(p.icon)) return '<img class="mp-avi" src="' + esc(P.iconSrc(p.icon, p.name)) + '" width="' + size + '" height="' + size + '" alt="" style="width:' + size + 'px;height:' + size + 'px;border-radius:' + Math.max(2, Math.round(size * 0.1)) + 'px;object-fit:cover;vertical-align:middle;border:1px solid rgba(0,0,0,.45)">';
  return null;
}
function randomRoomCode() {
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    var buf = new Uint32Array(1), limit = Math.floor(0x100000000 / 9000) * 9000;
    for (var i = 0; i < 64; i++) { crypto.getRandomValues(buf); if (buf[0] < limit) return String(1000 + (buf[0] % 9000)); }
  }
  return String(Math.floor(1000 + Math.random() * 9000));
}
function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
function pad2(n) { return String(n).padStart(2, "0"); }
function clockOf(t) { t = Math.max(0, Math.floor(t || 0)); return pad2(Math.floor(t / 3600)) + ":" + pad2(Math.floor(t / 60) % 60) + ":" + pad2(t % 60); }
function wallClock(ts) { var d = new Date(ts || Date.now()); return pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds()); }
function uidLocal() { return "u" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }

/* ---------- 役割と権限 ---------- */
var ROLES = {
  chief:     { name: "当直長",         short: "当直長",   en: "SHIFT SUPERVISOR" },
  reactor:   { name: "原子炉操作員",   short: "原子炉",   en: "REACTOR OPERATOR" },
  turbine:   { name: "タービン操作員", short: "タービン", en: "TURBINE OPERATOR" },
  instructor:{ name: "インストラクター", short: "教官",   en: "INSTRUCTOR" },
  observer:  { name: "見学",           short: "見学",     en: "OBSERVER" }
};
var SLOT_COLORS = ["#d94f3d", "#3d7bd9", "#3fae5a", "#e0a51e", "#8b5fd6", "#d96bb0"];

function actRoles(act) {
  if (!act) return ["chief"];
  if (act.indexOf("rod-") === 0) return ["chief", "reactor"];
  if (act === "az5" || act === "az-reset" || act === "az-cover") return ["chief", "reactor"];
  // 原子炉側の補機・計装(物理起動・局所自動・計数時間・カバーガス・純水・HEPA・修理依頼)は原子炉操作員も操作する (2026-12-15)
  if (/^(su-|lar-|ctime|cg-|dw-|hepa-)/.test(act)) return ["chief", "reactor"];
  // 故障した物の修理・過トルクの復帰・現場員は、どの運転員でもできる(2026-12-26)
  if (/^(repair-|work-req|tqrst-|crew-)/.test(act)) return ["chief", "reactor", "turbine"];
  // 発電所の残りの系統 (rbmk-bop.js)
  if (act.indexOf("byp-") === 0) return ["chief"];   // インターロックの除外は当直長だけ
  if (/^(eccs-|pset-|tcorr-|ascram-|rzm-|sdc-|drain-|drset-|mcp-)/.test(act)) return ["chief", "reactor"];
  if (/^(fw-|cp-|cw-|mu-|hw-|da-|lvl|fv-|lube-|hyd-|tdrain-|auxst-|gland-|tgear-|hold-|rate-|sc-|tvsel-|tpset-|brk-|vp-|vb-|dump|pol-|fwvent-|fwiso-|fwmfv-|msbyp-|msdrn-|iac-|sync-|avr-|exc-|cv-|dapset-|daset-)/.test(act)) return ["chief", "turbine"];
  if (act.indexOf("feed-") === 0) return ["chief", "turbine"];
  if (act === "tg-trip" || act === "tg-reset" || act === "msiv-open" || act === "msiv-close" ||
      act === "tv-plus" || act === "tv-minus" || act.indexOf("demand-") === 0) return ["chief", "turbine"];
  if (act === "ack" || act === "ack-all" || act === "buzzer" || act === "alm-test") return ["chief", "reactor", "turbine", "instructor"];
  return ["chief"];
}
function kindRoles(kind) {
  if (kind === "pump") return ["chief", "reactor"];
  if (kind === "slider") return ["chief", "reactor"];
  if (kind === "scale" || kind === "ic") return ["chief"]; // ホストは技術的権限で可（canDo で補正）
  if (kind === "ack" || kind === "ackall") return ["chief", "reactor", "turbine", "instructor"];
  if (kind === "fault") return ["instructor", "chief"];
  return ["chief"];
}
var ACT_LABEL = {
  "rod-out": "制御棒 引抜", "rod-in": "制御棒 挿入", "rod-hold": "制御棒 保持",
  "rod-auto": "制御棒 自動 切替", "rod-man": "制御棒 手動", "rod-grp-all": "棒群 全棒",
  "rod-grp-a": "棒群 A群", "rod-grp-b": "棒群 B群",
  "feed-auto": "給水 自動", "feed-man": "給水 手動", "feed-plus": "給水弁 開", "feed-minus": "給水弁 閉",
  "az5": "AZ-5 作動", "az-cover": "AZ-5 カバー 開閉", "az-reset": "AZ 復帰",
  "tg-trip": "TG 停止", "tg-reset": "TG 復帰",
  "msiv-open": "主蒸気弁 開", "msiv-close": "主蒸気弁 閉",
  "tv-plus": "タービン弁 開", "tv-minus": "タービン弁 閉",
  "ack": "警報 全確認", "ack-all": "警報 全確認", "buzzer": "ブザー止 切替", "alm-test": "警報試験"
};
// 発電所の残りの系統の操作名 (例: fw-start-2 → 給水ポンプ 2 起動)
var BOP_NAME = { mcp: "主循環ポンプ", fw: "給水ポンプ", cp: "復水ポンプ", cw: "循環水ポンプ", mu: "補給ポンプ", sdc: "停止時冷却", eccs: "ECCS" };
var BOP_VERB = { start: "起動", stop: "停止", open: "開", close: "閉", "in": "入口弁", out: "出口弁" };
function bopLabel(a) {
  var m = /^(mcp|fw|cp|cw|mu|sdc|eccs)-(?:(in|out)-)?(start|stop|open|close)-(\w)$/.exec(a);
  if (m) return BOP_NAME[m[1]] + " " + m[4] + (m[2] ? " " + BOP_VERB[m[2]] : "") + " " + BOP_VERB[m[3]];
  if (/^cv-stop$/.test(a)) return "調節弁 止める";
  if (/^cv-/.test(a)) return "調節弁 操作";
  if (/^fix-/.test(a)) return "修理 依頼";
  if (/^work-req-/.test(a)) return "作業依頼";
  if (/^rep-open-/.test(a)) return "現場報告 選択";
  if (/^repair-/.test(a)) return "修理・交換";
  if (/^rzm-/.test(a)) return "燃料交換機";
  if (/^brk-close/.test(a)) return "遮断器 投入";
  if (/^brk-open/.test(a)) return "遮断器 開放";
  return "";
}
function describeCmd(cmd) {
  if (!cmd) return "";
  var ph = window.PPSHooks && window.PPSHooks.control ? window.PPSHooks : null;
  if (ph && (cmd.kind === "ev" || cmd.kind === "ic")) return ph.describe(cmd);
  if (cmd.kind === "act") {
    if (cmd.act && cmd.act.indexOf("demand-") === 0) return "送電指令 " + cmd.act.split("-")[1] + " MWe";
    return ACT_LABEL[cmd.act] || bopLabel(cmd.act) || ("操作 " + cmd.act);
  }
  if (cmd.kind === "pump") return "MCP-" + (cmd.idx + 1) + (cmd.on ? " 起動" : " 停止");
  if (cmd.kind === "scale") return "倍率 ×" + cmd.value;
  if (cmd.kind === "ic") return "初期条件 " + (cmd.ic === "rated" ? "IC-01 定格" : "IC-02 低出力");
  if (cmd.kind === "slider") return "制御棒スライダ " + Math.round(cmd.value) + " %";
  if (cmd.kind === "ack") return "警報確認 " + cmd.id;
  if (cmd.kind === "ackall") return "警報 全確認";
  if (cmd.kind === "fault") return "トラブル注入 " + (cmd.faultId || "");
  return cmd.kind;
}

/* =====================================================================
 * トランスポート: Firebase RTDB
 * インターフェース（Local と共通）:
 *   connect() -> uid
 *   createRoom(roomObj) / getRoom(code)
 *   setPlayer(partial)         自分の players ノードを書く
 *   updateRoomState(partial)   state ノードを書く（ホスト）
 *   writeSnap(snap)            state/snap を書く（ホスト）
 *   pushAction(cmd) / pushChat(msg) / pushOplog(entry)（ホスト） / setNote(note)
 *   writeCursor(data)
 *   watch(cbs)  cbs: onPlayers,onState,onCursors,onChat,onOplog,onNote,onRoomGone,onConnected
 *   watchActions(cb)（ホスト） 受信したコマンドは消費（削除）される
 *   leave() / dissolve()
 *   listPublic()
 * ===================================================================== */
var NET_TIMEOUT_MS = 16000;
var FB_SWITCH_MS = 6500;
var FB_WS_FAIL_KEY = "firebase:previous_websocket_failure";
function withTimeout(promise, ms, msg) {
  var t = 0;
  return Promise.race([
    Promise.resolve(promise).finally(function () { if (t) clearTimeout(t); }),
    new Promise(function (_, reject) {
      t = setTimeout(function () {
        var err = new Error(msg || L("接続がタイムアウトしました（通信環境を確認してください）", "Connection timed out. Check your network."));
        err.isTimeout = true;
        reject(err);
      }, ms || NET_TIMEOUT_MS);
    })
  ]);
}
function friendlyNetErr(e) {
  var raw = String((e && (e.message || e.code)) || e || "");
  if ((e && e.isTimeout) || /タイムアウト|timed out/i.test(raw)) return raw;
  if (/auth\/unauthorized-domain/i.test(raw)) return L("このドメイン（" + (typeof location !== "undefined" ? (location.hostname || location.protocol) : "") + "）は Firebase 認証で未承認です。Firebase コンソール → Authentication → 設定 → 承認済みドメイン に追加してください。", "This domain is not authorized in Firebase Auth.");
  if (/requests-from-referer|API_KEY_HTTP_REFERRER_BLOCKED/i.test(raw)) return L("アクセス元（Referer）が Firebase の API キー制限で拒否されました（公開サイトから開いているか、ブラウザの Referer 制限を確認してください）。", "Request blocked by Firebase API key referrer restriction.");
  if (/auth\/operation-not-allowed|admin-restricted-operation/i.test(raw)) return L("Firebase の匿名認証が無効です（Firebase コンソールで匿名ログインを有効にしてください）。", "Anonymous authentication is disabled in Firebase Console.");
  if (/auth\/network-request-failed/i.test(raw)) return L("Firebase 認証サーバーへ接続できませんでした（通信環境や通信制限を確認してください）。", "Could not reach Firebase Auth server. Check your network or firewall.");
  if (/Failed to fetch dynamically imported module|NetworkError|ERR_TUNNEL|ERR_INTERNET|Failed to fetch/i.test(raw)) return L("Firebase への接続に失敗しました（ネットワークまたは通信制限を確認してください）。", "Could not reach Firebase. Check your network or firewall.");
  if (/permission[_ ]denied|PERMISSION_DENIED/i.test(raw)) return L("Firebase の読み書き権限がありません（Database Rules または認証状態を確認してください）。", "Firebase permission denied. Check Database Rules or auth state.");
  return raw || L("通信エラーが発生しました", "Network error");
}

function FirebaseTransport() {
  var S = null; // sdk refs
  var uid = null, code = null, unsubs = [], dcs = [], started = false, actUnsub = null;
  var isPublicRoom = false, lastPubSig = "", pubRegistered = false, pubErrCb = null;
  var dbConnected = false;

  function hasPrevWsFail() {
    try { return !!localStorage.getItem(FB_WS_FAIL_KEY); } catch (e) { return false; }
  }
  function setPrevWsFail(on) {
    try {
      if (on) localStorage.setItem(FB_WS_FAIL_KEY, "true");
      else localStorage.removeItem(FB_WS_FAIL_KEY);
    } catch (e) {}
  }
  function dbOp(fn, jaLabel, enLabel) {
    var startedWithPrevFail = hasPrevWsFail();
    if (S && S.m && S.m.goOnline) { try { S.m.goOnline(S.db); } catch (e) {} }
    var req = Promise.resolve().then(fn);
    var swTimer = 0;
    if (!dbConnected && S && S.m && S.m.goOffline && S.m.goOnline) {
      swTimer = setTimeout(function () {
        swTimer = 0;
        if (dbConnected || MP.active) return;
        // WebSocket / Long-Polling の片方が詰まっている場合、もう片方の経路へ即座に切り替える
        setPrevWsFail(!startedWithPrevFail);
        try { S.m.goOffline(S.db); S.m.goOnline(S.db); } catch (e) {}
      }, FB_SWITCH_MS);
      req = req.finally(function () { if (swTimer) { clearTimeout(swTimer); swTimer = 0; } });
    }
    var msg = L(
      (jaLabel || "データベース接続") + "がタイムアウトしました（通信環境や通信制限を確認してください）",
      (enLabel || "Database request") + " timed out. Check your network or firewall."
    );
    return withTimeout(req, NET_TIMEOUT_MS, msg);
  }

  async function load() {
    if (S) return S;
    var mods;
    try {
      mods = await withTimeout(Promise.all([
        import(FB_CDN + "/firebase-app.js"),
        import(FB_CDN + "/firebase-auth.js"),
        import(FB_CDN + "/firebase-database.js")
      ]), NET_TIMEOUT_MS, L("Firebase SDK の読み込みがタイムアウトしました（通信環境を確認してください）", "Loading Firebase SDK timed out."));
    } catch (eLoad) {
      throw new Error(friendlyNetErr(eLoad));
    }
    var appMod = mods[0], authMod = mods[1], dbMod = mods[2];
    var app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(FB_CONFIG);
    var auth;
    try {
      auth = authMod.initializeAuth(app, { persistence: [authMod.indexedDBLocalPersistence, authMod.browserLocalPersistence, authMod.inMemoryPersistence] });
    } catch (e) { auth = authMod.getAuth(app); }
    var db = dbMod.getDatabase(app);
    try { dbMod.onValue(dbMod.ref(db, ".info/connected"), function (s) { dbConnected = s.val() === true; }, function () {}); } catch (e) {}
    S = { app: app, auth: auth, db: db, m: dbMod, a: authMod };
    return S;
  }
  function R(path) { return S.m.ref(S.db, ROOT + "/" + code + (path ? "/" + path : "")); }
  function P(c) { return S.m.ref(S.db, PUB_ROOT + "/" + (c || code)); }
  function offAll() { unsubs.forEach(function (u) { try { u(); } catch (e) {} }); unsubs = []; }
  async function cancelDcs() {
    var list = dcs.slice(); dcs = [];
    for (var i = 0; i < list.length; i++) { try { await list[i].cancel(); } catch (e) {} }
  }
  function pubPayload(meta, includeCreated) {
    var count = Math.max(1, Math.min(6, Math.floor(Number(meta && meta.count) || 1)));
    var phase = (meta && meta.phase === "playing") ? "playing" : "lobby";
    var hostName = safeName(meta && meta.hostName, "ホスト");
    var obj = { hostName: hostName, count: count, phase: phase, updatedAt: S.m.serverTimestamp() };
    if (includeCreated) { obj.roomId = code; obj.hostUid = uid; obj.createdAt = S.m.serverTimestamp(); }
    return { sig: hostName + "|" + count + "|" + phase, obj: obj };
  }
  function reportPubErr(msg) {
    if (pubErrCb) { try { pubErrCb(msg); } catch (e) {} }
  }

  return {
    kind: "firebase",
    get uid() { return uid; },
    onPublicError: function (cb) { pubErrCb = cb; },
    async connect() {
      await load();
      try {
        if (S.auth.authStateReady) await withTimeout(S.auth.authStateReady(), 5000);
      } catch (eReady) {}
      if (S.auth.currentUser) { uid = S.auth.currentUser.uid; return uid; }
      var authTimeoutMsg = L("Firebase 匿名認証がタイムアウトしました（通信環境を確認してください）", "Firebase anonymous sign-in timed out.");
      try {
        var cred = await withTimeout(S.a.signInAnonymously(S.auth), NET_TIMEOUT_MS, authTimeoutMsg);
        uid = cred.user.uid; return uid;
      } catch (e) {
        var raw = String((e && (e.code || e.message)) || "");
        if ((e && e.isTimeout) || /auth\/(unauthorized-domain|operation-not-allowed|admin-restricted-operation|network-request-failed)|requests-from-referer|API_KEY_HTTP_REFERRER_BLOCKED/i.test(raw)) {
          throw new Error(friendlyNetErr(e));
        }
        // file:// 等で永続化が使えない場合は inMemory で再試行（あそび箱方式）
        try {
          await S.a.setPersistence(S.auth, S.a.inMemoryPersistence);
          var c2 = await withTimeout(S.a.signInAnonymously(S.auth), NET_TIMEOUT_MS, authTimeoutMsg);
          console.warn("[MP] inMemoryPersistence で匿名ログインしました（画面遷移で uid が変わる場合があります）");
          uid = c2.user.uid; return uid;
        } catch (e2) { throw new Error(friendlyNetErr(e2)); }
      }
    },
    async createRoom(roomObj) {
      var d = S.db, m = S.m, now = Date.now(), tried = {};
      code = null;
      // powersim/rooms ルートは読まず、CSPRNG 候補コードを個別に空き確認する（あそび箱方式）
      for (var i = 0; i < 40 && !code; i++) {
        var cand = randomRoomCode();
        if (tried[cand]) continue;
        tried[cand] = 1;
        try {
          var snap = await dbOp(function () { return m.get(m.ref(d, ROOT + "/" + cand)); }, "ルームコード確認（DB接続）", "Room code check");
          if (!snap.exists()) { code = cand; break; }
          var ex = snap.val();
          if (roomIdle(ex, now)) {
            try {
              await m.remove(m.ref(d, PUB_ROOT + "/" + cand)).catch(function () {});
              await dbOp(function () { return m.remove(m.ref(d, ROOT + "/" + cand)); }, "古いルームの削除（DB接続）", "Cleaning expired room");
              code = cand; break;
            } catch (eDel) {}
          }
        } catch (eGet) {
          throw new Error(friendlyNetErr(eGet));
        }
      }
      if (!code) throw new Error(L("空いているルームコードが見つかりませんでした", "No free room code was found."));
      isPublicRoom = !!roomObj.isPublic;
      lastPubSig = ""; pubRegistered = false;
      roomObj.roomId = code; roomObj.hostUid = uid; roomObj.createdAt = m.serverTimestamp();
      try {
        await dbOp(function () { return m.set(m.ref(d, ROOT + "/" + code), roomObj); }, "ルーム作成（DB書込）", "Room creation");
      } catch (eCreate) {
        throw new Error(friendlyNetErr(eCreate));
      }
      if (isPublicRoom) {
        var hp = roomObj.players && roomObj.players[uid];
        var pay = pubPayload({ hostName: hp && hp.name, count: 1, phase: (roomObj.state && roomObj.state.phase) || "lobby" }, true);
        try {
          await dbOp(function () { return m.set(P(code), pay.obj); }, "公開ルーム登録", "Public room registration");
          lastPubSig = pay.sig; pubRegistered = true; reportPubErr("");
        } catch (ePub) {
          pubRegistered = false; lastPubSig = "";
          console.warn("[MP] publicRooms 登録失敗:", ePub);
          reportPubErr(L("公開ルーム一覧への登録に失敗しました（ルームコードでの参加は可能です）: ", "Failed to register public room (direct code join still works): ") + friendlyNetErr(ePub));
        }
      }
      return code;
    },
    async syncPublicRoom(meta) {
      if (!S || !isPublicRoom || !code || !uid) return;
      var needFull = !pubRegistered;
      var pay = pubPayload(meta, needFull);
      if (!needFull && pay.sig === lastPubSig) return;
      lastPubSig = pay.sig;
      try {
        if (needFull) await S.m.set(P(code), pay.obj);
        else await S.m.update(P(code), pay.obj);
        pubRegistered = true;
        reportPubErr("");
      } catch (e) {
        // update 失敗時（未登録・削除済み等）は必須項目付きで set 再試行
        if (!needFull) {
          try {
            var fullPay = pubPayload(meta, true);
            await S.m.set(P(code), fullPay.obj);
            pubRegistered = true; lastPubSig = fullPay.sig; reportPubErr("");
            return;
          } catch (e2) { e = e2; }
        }
        pubRegistered = false; lastPubSig = "";
        console.warn("[MP] publicRooms 同期失敗:", e);
        reportPubErr(L("公開ルーム一覧の更新に失敗しました: ", "Failed to update public room listing: ") + friendlyNetErr(e));
      }
    },
    async restorePublicRoom(meta) {
      if (!S || !isPublicRoom || !code || !uid) return;
      var pay = pubPayload(meta, true);
      lastPubSig = pay.sig;
      try {
        await S.m.set(P(code), pay.obj);
        pubRegistered = true; reportPubErr("");
      } catch (e) {
        pubRegistered = false; lastPubSig = "";
        console.warn("[MP] publicRooms 復元失敗:", e);
        reportPubErr(L("公開ルーム一覧の再登録に失敗しました: ", "Failed to re-register public room: ") + friendlyNetErr(e));
      }
    },
    async joinRoom(codeIn) {
      code = String(codeIn || "").trim();
      if (!/^\d{4}$/.test(code)) throw new Error(L("4桁の数字を入力してください", "Enter a 4-digit room code."));
      var snap;
      try {
        snap = await dbOp(function () { return S.m.get(R("")); }, "ルーム情報の取得（DB接続）", "Fetching room");
      } catch (eGet) {
        throw new Error(friendlyNetErr(eGet));
      }
      if (!snap.exists()) throw new Error(L("部屋「" + code + "」が見つかりません", "Room " + code + " was not found."));
      var room = snap.val() || {}; room.players = people(room.players);
      if (room.createdAt && Date.now() - room.createdAt >= ROOM_TTL_MS) throw new Error(L("部屋「" + code + "」は有効期限（3時間）が切れています", "Room " + code + " has expired (3 hours)."));
      isPublicRoom = !!room.isPublic; lastPubSig = ""; pubRegistered = false;
      return room;
    },
    async resume(codeIn) { return this.joinRoom(codeIn); },
    async setHost(u) { await S.m.set(R("hostUid"), u); },
    async touch() { if (S && code) await S.m.set(R("aliveAt"), S.m.serverTimestamp()); },
    /* 古いチャット・操作の記録を消す(ホスト) */
    async trim(path, keys) { if (!S || !code || !keys.length) return; var o = {}; keys.forEach(function (k) { o[path + "/" + k] = null; }); await S.m.update(R(""), o); },
    /* 使われなくなった部屋を消す。結果は 番号 → gone(もう無い)/removed(消した)/alive(使われている)/err */
    async sweep(codes) {
      await load();
      var out = {}, now = Date.now();
      for (var i = 0; i < codes.length; i++) {
        var c = codes[i]; if (!/^\d{4}$/.test(c)) continue;
        try {
          var sn = await dbOp(function () { return S.m.get(S.m.ref(S.db, ROOT + "/" + c)); }, "古いルームの確認", "Checking idle room");
          if (!sn.exists()) { out[c] = "gone"; continue; }
          if (!roomIdle(sn.val(), now)) { out[c] = "alive"; continue; }
          await S.m.remove(S.m.ref(S.db, ROOT + "/" + c));
          try { await S.m.remove(S.m.ref(S.db, PUB_ROOT + "/" + c)); } catch (e) {}
          out[c] = "removed";
        } catch (e) { out[c] = "err"; }
      }
      return out;
    },
    async kick(u) { await S.m.remove(R("players/" + u)); try { await S.m.remove(R("cursors/" + u)); } catch (e) {} },
    async setPlayer(obj) {
      try {
        await dbOp(function () { return S.m.set(R("players/" + uid), obj); }, "ルーム参加登録（DB書込）", "Joining room");
      } catch (e) {
        throw new Error(friendlyNetErr(e));
      }
    },
    async updatePlayer(partial) { await S.m.update(R("players/" + uid), partial); },
    async updateRoomState(partial) { await S.m.update(R("state"), partial); },
    async writeSnap(snap) { await S.m.update(R("state"), { snap: sanitizeForFirebase(snap), hostOffline: false }); },
    /* 差分: ops は [state からのパス, 値|null]。Firebase の複数パス更新で 1 回に書く(全部が通るか、全部が通らないか) */
    async writeSnapOps(ops, extra) {
      var o = {}; ops.forEach(function (op) { o[op[0]] = op[1]; });
      if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
      await S.m.update(R("state"), o);
    },
    async pushAction(cmd) { var r = S.m.push(R("actions")); await S.m.set(r, cmd); },
    async pushChat(msg) { var r = S.m.push(R("chat")); await S.m.set(r, msg); },
    async pushOplog(entry) { var r = S.m.push(R("oplog")); await S.m.set(r, entry); },
    async setNote(note) { await S.m.set(R("note"), note); },
    async writeCursor(data) { await S.m.set(R("cursors/" + uid), data); },
    watch: function (cbs) {
      var m = S.m;
      var onErr = function (path) { return function (err) { console.warn("[MP] watch error (" + path + "):", err); if (cbs.onError) cbs.onError(path, err); }; };
      var add = function (path, cb) { var u = m.onValue(R(path), function (s) { cb(s.val()); }, onErr(path)); unsubs.push(u); };
      add("players", function (v) { cbs.onPlayers && cbs.onPlayers(people(v)); });
      add("state", function (v) { cbs.onState && cbs.onState(v || {}); });
      add("cursors", function (v) { cbs.onCursors && cbs.onCursors(v || {}); });
      add("chat", function (v) { cbs.onChat && cbs.onChat(v || {}); });
      add("oplog", function (v) { cbs.onOplog && cbs.onOplog(v || {}); });
      add("note", function (v) { cbs.onNote && cbs.onNote(v || null); });
      var u2 = m.onValue(R("hostUid"), function (s) {
        if (started && !s.exists()) { cbs.onRoomGone && cbs.onRoomGone(); }
        if (s.exists()) { started = true; cbs.onHost && cbs.onHost(s.val()); }
      }, onErr("hostUid"));
      unsubs.push(u2);
      var u3 = m.onValue(m.ref(S.db, ".info/connected"), function (s) { cbs.onConnected && cbs.onConnected(s.val() === true); }, onErr(".info/connected"));
      unsubs.push(u3);
    },
    watchActions: function (cb, onErr) {
      var m = S.m;
      if (actUnsub) { try { actUnsub(); } catch (e) {} }
      actUnsub = m.onChildAdded(R("actions"), function (s) {
        var v = s.val(); m.remove(R("actions/" + s.key)).catch(function (eRm) { console.warn("[MP] action remove failed:", eRm); });
        if (v) cb(v);
      }, function (err) {
        console.warn("[MP] watchActions error:", err);
        if (onErr) onErr(err);
      });
    },
    unwatchActions: function () { if (actUnsub) { try { actUnsub(); } catch (e) {} } actUnsub = null; },
    registerDisconnect: function (isHost) {
      var m = S.m;
      var old = dcs; dcs = [];
      old.forEach(function (d) { try { d.cancel(); } catch (e) {} });   // ホストでなくなった時に、前の「切れたらホスト切断」を残さない
      try {
        var dcP = m.onDisconnect(R("players/" + uid)); dcP.update({ offline: true, offlineAt: m.serverTimestamp() }); dcs.push(dcP);
        var dcC = m.onDisconnect(R("cursors/" + uid)); dcC.remove(); dcs.push(dcC);
        if (isHost) {
          var dcS = m.onDisconnect(R("state")); dcS.update({ hostOffline: true }); dcs.push(dcS);
          if (isPublicRoom) { var dcPub = m.onDisconnect(P(code)); dcPub.remove(); dcs.push(dcPub); }
        }
      } catch (e) {}
    },
    async leave() {
      offAll(); this.unwatchActions();
      await cancelDcs();
      if (code && uid) {
        try { await S.m.remove(R("players/" + uid)); } catch (e) { console.warn("[MP] leave players remove:", e); }
        try { await S.m.remove(R("cursors/" + uid)); } catch (e) { console.warn("[MP] leave cursors remove:", e); }
      }
      code = null; started = false; isPublicRoom = false; lastPubSig = ""; pubRegistered = false;
    },
    async dissolve() {
      var c = code, wasPub = isPublicRoom;
      offAll(); this.unwatchActions();
      await cancelDcs();
      code = null; started = false; isPublicRoom = false; lastPubSig = ""; pubRegistered = false;
      if (c) {
        if (wasPub) { try { await S.m.remove(S.m.ref(S.db, PUB_ROOT + "/" + c)); } catch (e) { console.warn("[MP] dissolve publicRooms remove:", e); } }
        try { await S.m.remove(S.m.ref(S.db, ROOT + "/" + c)); } catch (e) { console.warn("[MP] dissolve room remove:", e); }
      }
    },
    async listPublic() {
      if (!uid) await this.connect();
      else await load();
      var out = [], now = Date.now();
      try {
        var psnap = await dbOp(function () { return S.m.get(S.m.ref(S.db, PUB_ROOT)); }, "公開ルーム一覧の取得（DB接続）", "Loading public rooms");
        if (psnap.exists()) {
          var pall = psnap.val() || {};
          Object.keys(pall).forEach(function (k) {
            var r = pall[k]; if (!r || !/^\d{4}$/.test(k)) return;
            if (r.createdAt && now - r.createdAt >= ROOM_TTL_MS) {
              S.m.remove(S.m.ref(S.db, PUB_ROOT + "/" + k)).catch(function () {});
              return;
            }
            var cnt = Math.max(1, Math.min(6, Math.floor(Number(r.count) || 1)));
            out.push({ code: k, hostName: safeName(r.hostName, "ホスト"), count: cnt, phase: r.phase === "playing" ? "playing" : "lobby" });
          });
        }
      } catch (ePub) {
        // 旧 Rules（publicRooms 未定義）環境向けフォールバック
        if (!ePub || !/permission/i.test(String(ePub.message || ePub.code || ""))) throw new Error(friendlyNetErr(ePub));
        try {
          var snap = await dbOp(function () { return S.m.get(S.m.ref(S.db, ROOT)); }, "公開ルーム一覧の取得（DB接続）", "Loading public rooms");
          if (snap.exists()) {
            var all = snap.val() || {};
            Object.keys(all).forEach(function (k) {
              var r = all[k]; if (!r || !r.isPublic) return;
              if (r.createdAt && now - r.createdAt >= ROOM_TTL_MS) return;
              var ps = Object.values(people(r.players)).filter(function (p) { return p && !p.offline; });
              if (!ps.length) return;
              var host = ps.filter(function (p) { return p.uid === r.hostUid; })[0] || ps[0];
              out.push({ code: k, hostName: safeName(host && host.name, "ホスト"), count: ps.length, phase: (r.state && r.state.phase) || "lobby" });
            });
          }
        } catch (eFb) {
          throw new Error(friendlyNetErr(ePub));
        }
      }
      out.sort(function (a, b) { return a.code < b.code ? -1 : 1; });
      return out;
    }
  };
}

/* =====================================================================
 * トランスポート: Local (BroadcastChannel + localStorage)
 * 同一ブラウザの別タブ/別ウィンドウ間で、Firebase と同じノード構造を
 * ホスト側ストア＋複製でエミュレートする。Firebase がプロジェクト側
 * 制約で使えない場合のフォールバック／検証用。
 * ===================================================================== */
function LocalTransport(luid) {
  /* ホストの画面が部屋の中身を持ち、ほかのタブへ複製する。ホストが画面を移っても続くよう、中身は localStorage にも写しておく
   * (2026-12-12〜。メニューに戻ってもルームを保つ・ホストの引き継ぎ)。uid はタブの間だけ保つ(sessionStorage の pps-mp-sess) */
  var uid = luid || uidLocal(), code = null, isHost = false, hostUid = null;
  var bc = null; try { bc = new BroadcastChannel("pps-mp-bus-v1"); } catch (e) {}
  var store = null, watchers = {}, childWatchers = {}, cbsRef = null;
  var lastSeen = {}, lastHostSeen = 0, started = false, hbTimer = null, joinResolve = null, dissolved = false, saveT = 0, lastHostVal = null;
  var DIR_KEY = "pps-mp-dir-v1", STORE_KEY = "pps-mp-store-";
  var LOCAL_DIR_FRESH_MS = 30000, LOCAL_ALIVE_MS = 15000;

  function dirRead() { try { return JSON.parse(localStorage.getItem(DIR_KEY) || "{}"); } catch (e) { return {}; } }
  function dirWrite(codeKey, entry) { var d = dirRead(); if (entry) d[codeKey] = entry; else delete d[codeKey]; try { localStorage.setItem(DIR_KEY, JSON.stringify(d)); } catch (e) {} }
  function persist() {
    if (!isHost || !code || saveT) return;
    saveT = setTimeout(function () { saveT = 0; if (isHost && code && store) { try { localStorage.setItem(STORE_KEY + code, JSON.stringify(store)); } catch (e) {} } }, 300);
  }
  function persistNow() { if (isHost && code && store) { try { localStorage.setItem(STORE_KEY + code, JSON.stringify(store)); } catch (e) {} } }
  function getPath(path) {
    if (!store) return null;
    if (!path) return store;
    var o = store, parts = path.split("/");
    for (var i = 0; i < parts.length; i++) { if (o == null) return null; o = o[parts[i]]; }
    return o === undefined ? null : o;
  }
  function setPath(path, val) {
    var parts = path.split("/"), o = store;
    for (var i = 0; i < parts.length - 1; i++) { if (typeof o[parts[i]] !== "object" || !o[parts[i]]) o[parts[i]] = {}; o = o[parts[i]]; }
    if (val === null || val === undefined) delete o[parts[parts.length - 1]]; else o[parts[parts.length - 1]] = clone(val);
  }
  function fireWatchers() {
    var ws = watchers;   // 呼んだ先でルームを出る(watchers が空になる)ことがある
    Object.keys(ws).forEach(function (p) {
      if (ws !== watchers || !ws[p]) return;
      var v = clone(getPath(p));
      ws[p].forEach(function (cb) { try { cb(v); } catch (e) {} });
    });
    var hv = getPath("hostUid");
    if (cbsRef && hv && hv !== lastHostVal) { lastHostVal = hv; if (cbsRef.onHost) cbsRef.onHost(hv); }
  }
  function becomeHostLocal() {
    isHost = true; hostUid = uid; lastHostSeen = Date.now();
    var d = dirRead(), e = d[code] || {};
    e.hostUid = uid; e.updatedAt = Date.now(); e.phase = (getPath("state") || {}).phase || "lobby"; e.count = Object.keys(getPath("players") || {}).length;
    dirWrite(code, e); persistNow();
  }
  function apply(op, path, val, key, silent) {
    if (!store) store = {};
    if (op === "set") setPath(path, val);
    else if (op === "update") { var cur = getPath(path) || {}; var merged = Object.assign({}, cur, clone(val)); Object.keys(merged).forEach(function (k) { if (merged[k] === null) delete merged[k]; }); setPath(path, merged); }
    else if (op === "push") { setPath(path + "/" + key, val); if (childWatchers[path]) childWatchers[path].forEach(function (cb) { try { cb(key, clone(val)); } catch (e) {} }); }
    else if (op === "remove") setPath(path, null);
    else if (op === "ops") setPath(path, window.PPSDelta.applyOps(clone(getPath(path)) || {}, val));
    if (path === "hostUid" && typeof val === "string") {   // ホストが替わった
      if (val === uid && !isHost) becomeHostLocal();
      else if (val !== uid) { if (isHost && !silent) bc && bc.postMessage({ t: "apply", code: code, from: uid, op: op, path: path, val: val, key: key }); isHost = false; hostUid = val; lastHostSeen = Date.now(); fireWatchers(); return; }
    }
    if (isHost && !silent) { bc && bc.postMessage({ t: "apply", code: code, from: uid, op: op, path: path, val: val, key: key }); persist(); }
    fireWatchers();
  }
  function req(op, path, val, key) {
    if (isHost) { apply(op, path, val, key); return; }
    if (bc) bc.postMessage({ t: "req", code: code, from: uid, op: op, path: path, val: val, key: key });
  }
  function guestWritable(op, path, from) {
    if (op === "push" && (path === "actions" || path === "chat" || path === "oplog")) return true;
    if (op === "set" && path === "note") return true;
    if ((op === "set" || op === "update" || op === "remove") && (path === "players/" + from || path === "cursors/" + from)) return true;
    return false;
  }
  function onMsg(ev) {
    var m = ev.data || {};
    if (!m || m.code !== code || m.from === uid) return;
    if (m.t === "ping") {
      lastSeen[m.from] = Date.now();
      if (m.host || m.from === hostUid) lastHostSeen = Date.now();
      if (isHost) {
        var p = getPath("players/" + m.from);
        if (p && p.offline) apply("update", "players/" + m.from, { offline: null, offlineAt: null });
      }
      return;
    }
    if (m.t === "bye") {
      lastSeen[m.from] = 0;
      if (isHost) { var p2 = getPath("players/" + m.from); if (p2 && !p2.offline) apply("update", "players/" + m.from, { offline: true, offlineAt: Date.now() }); }
      return;
    }
    if (m.t === "apply" && m.path === "hostUid" && m.from === hostUid) { lastHostSeen = Date.now(); apply(m.op, m.path, m.val, m.key, true); return; }
    if (m.t === "takeover" && !isHost) {   // ホストがいなくなり、別のタブがホストになった
      hostUid = m.from; lastHostSeen = Date.now(); if (store) { store.hostUid = m.from; fireWatchers(); } return;
    }
    if (isHost) {
      if (m.t === "hello") { bc.postMessage({ t: "dump", code: code, from: uid, to: m.from, store: clone(store) }); return; }
      if (m.t === "req") { if (guestWritable(m.op, m.path, m.from)) apply(m.op, m.path, m.val, m.key); return; }
      if (m.t === "leave") { apply("remove", "players/" + m.from); apply("remove", "cursors/" + m.from); return; }
      if (m.t === "takeover") { isHost = false; hostUid = m.from; lastHostSeen = Date.now(); if (store) { store.hostUid = m.from; fireWatchers(); } return; }
    } else {
      if (m.t === "dump" && m.to === uid) {
        store = m.store || {}; hostUid = m.from; started = true; lastHostSeen = Date.now();
        fireWatchers();
        if (joinResolve) { var r = joinResolve; joinResolve = null; r(clone(store)); }
        return;
      }
      if (m.t === "apply" && m.from === hostUid) { lastHostSeen = Date.now(); apply(m.op, m.path, m.val, m.key, true); return; }
      if (m.t === "dissolved" && m.from === hostUid) { dissolved = true; try { localStorage.removeItem(STORE_KEY + code); } catch (e) {} if (cbsRef && cbsRef.onRoomGone) cbsRef.onRoomGone(); return; }
    }
  }
  function onUnload() { persistNow(); if (bc && code) bc.postMessage({ t: "bye", code: code, from: uid }); }
  function startHeartbeat() {
    if (hbTimer) return;
    var beat = function () {
      if (bc && code) bc.postMessage({ t: "ping", code: code, from: uid, host: isHost });
      if (isHost) {
        var now = Date.now(), ps = getPath("players") || {};
        Object.keys(ps).forEach(function (u) {
          if (u === uid) return;
          if (lastSeen[u] && now - lastSeen[u] > LOCAL_ALIVE_MS && !ps[u].offline) apply("update", "players/" + u, { offline: true, offlineAt: lastSeen[u] });
          if (!lastSeen[u] && !ps[u].offline && now - (ps[u].joinedAt || 0) > LOCAL_ALIVE_MS) { lastSeen[u] = now - 1; }
        });
        var d = dirRead(), e = d[code] || {};
        e.hostUid = uid; e.updatedAt = now; e.phase = (getPath("state") || {}).phase || "lobby"; e.count = Object.keys(getPath("players") || {}).length;
        dirWrite(code, e);
      }
    };
    hbTimer = setInterval(beat, 2000); beat();
    window.addEventListener("pagehide", onUnload);
    window.addEventListener("beforeunload", onUnload);
  }
  function stopHeartbeat() { if (hbTimer) { clearInterval(hbTimer); hbTimer = null; } window.removeEventListener("pagehide", onUnload); window.removeEventListener("beforeunload", onUnload); }
  async function hello(retryMs) {
    var until = Date.now() + (retryMs || 4000);
    while (true) {
      try {
        return await new Promise(function (resolve, reject) {
          joinResolve = resolve;
          bc.postMessage({ t: "hello", code: code, from: uid });
          setTimeout(function () { if (joinResolve) { joinResolve = null; reject(new Error(L("ホストから応答がありませんでした", "No response from the host."))); } }, 1500);
        });
      } catch (e) { if (Date.now() > until) throw e; }
    }
  }

  return {
    kind: "local",
    get uid() { return uid; },
    isHostAlive: function () { return isHost || (Date.now() - lastHostSeen < LOCAL_ALIVE_MS); },
    hostSilentMs: function () { return isHost ? 0 : Date.now() - lastHostSeen; },
    isAlive: function (u) { return u === uid || Date.now() - (lastSeen[u] || 0) < LOCAL_ALIVE_MS; },
    async connect() { if (!bc) throw new Error(L("BroadcastChannel が使えないブラウザです", "BroadcastChannel is not available in this browser.")); bc.onmessage = onMsg; return uid; },
    async createRoom(roomObj) {
      var d = dirRead(), now = Date.now();
      code = null;
      for (var i = 0; i < 80 && !code; i++) { var c = randomRoomCode(); var e = d[c]; if (!e || now - (e.updatedAt || 0) > LOCAL_DIR_FRESH_MS) code = c; }
      if (!code) throw new Error(L("空いているルームコードが見つかりませんでした", "No free room code was found."));
      isHost = true; hostUid = uid; started = true; dissolved = false;
      store = clone(roomObj); store.roomId = code; store.hostUid = uid; store.createdAt = now; lastHostVal = uid;
      dirWrite(code, { hostUid: uid, hostName: (roomObj.players && roomObj.players[uid] && roomObj.players[uid].name) || "ホスト", isPublic: !!roomObj.isPublic, phase: "lobby", updatedAt: now, count: 1 });
      persistNow();
      startHeartbeat();
      return code;
    },
    async syncPublicRoom() {},
    async restorePublicRoom() {},
    async joinRoom(codeIn) {
      code = String(codeIn || "").trim();
      if (!/^\d{4}$/.test(code)) throw new Error(L("4桁の数字を入力してください", "Enter a 4-digit room code."));
      var d = dirRead(), e = d[code];
      if (!e || Date.now() - (e.updatedAt || 0) > LOCAL_DIR_FRESH_MS) throw new Error(L("ルーム「" + code + "」が見つかりません（同じブラウザでホストが開いている必要があります）", "Room " + code + " was not found (host must be open in the same browser)."));
      isHost = false; hostUid = e.hostUid; dissolved = false;
      startHeartbeat();
      return await hello(4000);
    },
    /* 画面を移った後に同じルームへ戻る。自分がホストなら、写しておいた中身でホストを続ける */
    async resume(codeIn) {
      code = String(codeIn || "").trim();
      var d = dirRead(), e = d[code], saved = null;
      try { saved = JSON.parse(localStorage.getItem(STORE_KEY + code) || "null"); } catch (x) {}
      if (e && e.hostUid === uid && saved) {
        store = saved; isHost = true; hostUid = uid; started = true; dissolved = false; lastHostVal = uid; lastHostSeen = Date.now();
        e.updatedAt = Date.now(); dirWrite(code, e);
        startHeartbeat();
        bc.postMessage({ t: "takeover", code: code, from: uid });
        return clone(store);
      }
      if (!e) throw new Error(L("ルーム「" + code + "」が見つかりません", "Room " + code + " was not found."));
      isHost = false; hostUid = e.hostUid; dissolved = false;
      startHeartbeat();
      try { return await hello(Date.now() - (e.updatedAt || 0) > LOCAL_DIR_FRESH_MS ? 3000 : 10000); }
      catch (err) {
        // ホストの画面が無い(閉じた・移っている途中で止まった): 写しが残っていれば、それを持ってホストになる
        if (saved) { store = saved; started = true; lastHostVal = saved.hostUid; return clone(store); }
        throw err;
      }
    },
    async setHost(u) {
      if (isHost) { apply("set", "hostUid", u); return; }
      if (u !== uid) return;
      // ホストがいない: 自分がホストになる(手元の写しを使う)
      if (!store) throw new Error(L("ルームの中身がありません", "Room state is missing."));
      store.hostUid = uid; becomeHostLocal(); lastHostVal = null;
      bc.postMessage({ t: "takeover", code: code, from: uid });
      fireWatchers();
    },
    async kick(u) { if (!isHost) return; apply("remove", "players/" + u); apply("remove", "cursors/" + u); },
    async trim(path, keys) { if (!isHost) return; keys.forEach(function (k) { apply("remove", path + "/" + k); }); },
    async setPlayer(obj) { req("set", "players/" + uid, obj); },
    async updatePlayer(partial) { req("update", "players/" + uid, partial); },
    async updateRoomState(partial) { if (isHost) apply("update", "state", partial); },
    async writeSnap(snap) { if (isHost) apply("update", "state", { snap: snap, hostOffline: false }); },
    async writeSnapOps(ops, extra) {
      if (!isHost) return;
      var all = ops.slice(); if (extra) Object.keys(extra).forEach(function (k) { all.push([k, extra[k]]); });
      apply("ops", "state", all);
    },
    async pushAction(cmd) { req("push", "actions", cmd, uidLocal()); },
    async pushChat(msg) { req("push", "chat", msg, uidLocal()); },
    async pushOplog(entry) { if (isHost) apply("push", "oplog", entry, uidLocal()); },
    async setNote(note) { req("set", "note", note); },
    async writeCursor(data) { req("set", "cursors/" + uid, data); },
    watch: function (cbs) {
      cbsRef = cbs; lastHostVal = null;
      var map = { players: cbs.onPlayers, state: cbs.onState, cursors: cbs.onCursors, chat: cbs.onChat, oplog: cbs.onOplog, note: cbs.onNote };
      Object.keys(map).forEach(function (p) { if (map[p]) { (watchers[p] = watchers[p] || []).push(function (v) { map[p](v || (p === "note" ? null : {})); }); } });
      if (cbs.onConnected) cbs.onConnected(true);
      fireWatchers();
    },
    watchActions: function (cb) {
      childWatchers["actions"] = [function (key, val) { if (!isHost) return; cb(val); apply("remove", "actions/" + key); }];
    },
    unwatchActions: function () { delete childWatchers["actions"]; },
    registerDisconnect: function () {},
    async leave() {
      if (bc && code && !isHost) bc.postMessage({ t: "leave", code: code, from: uid });
      if (bc && code && isHost) { apply("remove", "players/" + uid); apply("remove", "cursors/" + uid); persistNow(); }
      stopHeartbeat();
      code = null; store = null; started = false; watchers = {}; childWatchers = {}; cbsRef = null;
    },
    async dissolve() {
      if (bc && code) bc.postMessage({ t: "dissolved", code: code, from: uid });
      dirWrite(code, null); try { localStorage.removeItem(STORE_KEY + code); } catch (e) {}
      stopHeartbeat();
      code = null; store = null; started = false; watchers = {}; childWatchers = {}; cbsRef = null;
    },
    async listPublic() {
      var d = dirRead(), now = Date.now(), out = [];
      Object.keys(d).forEach(function (k) { var e = d[k]; if (e && e.isPublic && now - (e.updatedAt || 0) < LOCAL_DIR_FRESH_MS) out.push({ code: k, hostName: safeName(e.hostName, "ホスト"), count: e.count || 1, phase: e.phase || "lobby" }); });
      out.sort(function (a, b) { return a.code < b.code ? -1 : 1; });
      return out;
    }
  };
}

/* Firebase Realtime Database は Infinity / -Infinity / NaN / undefined を拒否するため送信境界で再帰サニタイズする。
 * 周期・倍加時間など ∞ が意味を持つ値は大きな有限値 (±999999) に置換し、表示側で ∞ 相当として扱えるようにする。 */
var FINITE_INF = 999999;
function sanitizeForFirebase(v) {
  if (typeof v === "number") {
    if (isFinite(v)) return v;
    if (v !== v) return 0; // NaN -> 0
    return v > 0 ? FINITE_INF : -FINITE_INF;
  }
  if (v === null || typeof v !== "object") return v;
  if (Array.isArray(v)) {
    var arr = new Array(v.length);
    for (var i = 0; i < v.length; i++) arr[i] = v[i] === undefined ? null : sanitizeForFirebase(v[i]);
    return arr;
  }
  var out = {};
  var keys = Object.keys(v);
  for (var j = 0; j < keys.length; j++) {
    var k = keys[j], val = v[k];
    if (val === undefined || typeof val === "function") continue;
    out[k] = sanitizeForFirebase(val);
  }
  return out;
}

/* RTDB は空の配列・空のオブジェクト・null の項目を保存しないため、往復するとキーが消え、
 * ゲスト側の描画が欠けた項目 (例: bop.reports) を読んで例外で止まる。受信時に雛形
 * (自機の完全なスナップショット) で欠けた項目を補い、数値キーだけのオブジェクトに
 * 化けた配列は配列へ戻す。 */
function fillSnapFromTemplate(tpl, v) {
  if (v === undefined || v === null) {
    if (Array.isArray(tpl)) return tpl.length ? JSON.parse(JSON.stringify(tpl)) : [];
    if (tpl && typeof tpl === "object") return JSON.parse(JSON.stringify(tpl));
    return tpl;
  }
  if (Array.isArray(tpl)) {
    var arr = null;
    if (Array.isArray(v)) arr = v.slice();
    else if (v && typeof v === "object") {
      var keys = Object.keys(v).filter(function (k) { return /^\d+$/.test(k); }).sort(function (a, b) { return Number(a) - Number(b); });
      if (keys.length) {
        var maxIdx = Number(keys[keys.length - 1]);
        arr = new Array(Math.max(maxIdx + 1, tpl.length));
        keys.forEach(function (k) { arr[Number(k)] = v[k]; });
      }
    }
    if (!arr) return JSON.parse(JSON.stringify(tpl));
    if (!tpl.length) return arr;
    var et = tpl[0];
    if (et && typeof et === "object") {
      var len = Math.max(arr.length, tpl.length);
      var outA = new Array(len);
      for (var ai = 0; ai < len; ai++) {
        var item = arr[ai], tItem = ai < tpl.length ? tpl[ai] : et;
        outA[ai] = (item && typeof item === "object" && !Array.isArray(item)) ? fillSnapFromTemplate(tItem, item) : JSON.parse(JSON.stringify(tItem));
      }
      return outA;
    }
    return arr;
  }
  if (tpl && typeof tpl === "object") {
    if (!v || typeof v !== "object" || Array.isArray(v)) return JSON.parse(JSON.stringify(tpl));
    var out = {}, seen = {};
    Object.keys(v).forEach(function (k) { seen[k] = 1; out[k] = (k in tpl) ? fillSnapFromTemplate(tpl[k], v[k]) : v[k]; });
    Object.keys(tpl).forEach(function (k) { if (!seen[k]) out[k] = JSON.parse(JSON.stringify(tpl[k])); });
    return out;
  }
  return v;
}

/* =====================================================================
 * MP コア
 * ===================================================================== */
var MP = {
  active: false, transport: null, isHost: false, code: null, uid: null,
  name: "", role: "observer", players: {}, phase: "lobby", ic: "rated", hostUid: null, hostOfflineFlag: false,
  lastSnap: null, lastSeq: -1, seq: 0, epoch: 0, lastEpoch: 0, snapTimer: null, cursors: {}, snapTemplate: null,
  snapErr: "", snapErrCount: 0, connected: false, lastPresenceHeal: 0,
  sentBase: null, sentEpoch: 0, resyncAt: 0,
  netStat: { sent: 0, full: 0, bytes: 0, checks: 0, mismatch: 0, resync: 0, lastOk: 0 },
  started: false,
  roomPhase: null, seenSelf: false, saveTimer: null, leaving: false, takeoverTry: 0, fresh: false
};
/* メニュー(index.html)でも読む(2026-12-12〜)。メニューではルームの中身(ロビー)をマルチプレイのタブに出すだけで、盤は動かさない */
var MENU = typeof window !== "undefined" && (!!window.PPS_MP_MENU || !!(MP_SCRIPT && MP_SCRIPT.hasAttribute("data-mp-menu")));   // メニューは <script data-mp-menu> で読む(ページの決まりで、ページの中に書いたスクリプトは動かない)
function myPage() { return MENU ? "menu" : myPlant(); }
function roomPlant() { var p = MP.roomState && MP.roomState.plant; return PLANT_NAME[p] ? p : "rbmk"; }
function plantUrl(p) { return MP_ROOT + (p === "rbmk" ? "rbmk.html" : p + "/"); }
function menuUrl() { return MP_ROOT + "?tab=mp"; }
function isEnLang() { var l = (document.documentElement.getAttribute("data-plang") || document.documentElement.lang || "ja").toLowerCase(); return l.indexOf("ja") !== 0; }
function L(ja, en) { return isEnLang() ? en : ja; }
var PLANT_NAME_EN = { rbmk: "UNIT 1 RBMK-1000", pwr: "UNIT 2 PWR 412", bwr: "UNIT 3 BWR-5", bn800: "UNIT 4 BN-800", candu6: "UNIT 5 CANDU 6", vver1200: "UNIT 6 VVER-1200", gthtr300: "UNIT 7 GTHTR300", steam: "UNIT 8 STEAM", gtcc: "UNIT 9 GTCC", hydro: "UNIT 10 PUMPED HYDRO" };
function plantLabel(p) { return isEnLang() ? (PLANT_NAME_EN[p] || p) : (PLANT_NAME[p] || p); }
/* 号機ごとの初期条件 [id, 番号, 日本語, 英語]。メニュー(js/menu.js の PLANTS)と同じ物(試験 tools/test_mp_ic_browser.js が、ずれを見つける) */
var ICS = {
  rbmk: [["rated", "IC-01", "定格運転中", "Rated Power"], ["low_power_test", "IC-02", "低出力・Xe蓄積", "Low Power / Xe"], ["hot_standby", "IC-03", "高温待機 (停止後 約2日)", "Hot Standby (2 days after shutdown)"], ["cold_shutdown", "IC-04", "冷態停止 (起動前)", "Cold Shutdown"]],
  pwr: [["rated", "IC-01", "定格運転中", "Rated Power"], ["hot_zero_power", "IC-02", "高温零出力", "Hot Zero Power"], ["cold_shutdown", "IC-03", "低温停止 (起動前)", "Cold Shutdown"]],
  bwr: [["rated", "IC-01", "定格運転中", "Rated Power"], ["low_power", "IC-02", "低出力 (25%)", "Low Power 25%"], ["hot_zero", "IC-03", "高温ゼロ出力", "Hot Zero Power"], ["cold_shutdown", "IC-04", "冷態停止 (起動前)", "Cold Shutdown"]],
  steam: [["rated", "IC-01", "定格運転中", "Rated Load"], ["load80", "IC-02", "80%負荷運転中", "80% Load"], ["cold", "IC-03", "冷態停止", "Cold Standby"]],
  gtcc: [["rated", "IC-01", "定格運転中", "Rated Load"], ["load70", "IC-02", "70%負荷運転中", "70% Load"], ["load50", "IC-03", "50%負荷運転中", "50% Load"], ["cold", "IC-04", "停止中 (起動前)", "Stopped"]],
  hydro: [["rated", "IC-01", "定格発電中", "Rated Gen"], ["load50", "IC-02", "50%発電中", "50% Gen"], ["pumping", "IC-03", "定格揚水中", "Rated Pump"], ["standby", "IC-04", "待機 (両池中位)", "Standby"]],
  bn800: [["rated", "IC-01", "定格運転中", "Rated Power"], ["hotStandby", "IC-02", "高温待機 (零出力)", "Hot Standby"], ["cold", "IC-03", "停止 (Na 250 ℃ 保温)", "Shutdown (Na 250 ℃)"]],
  candu6: [["rated", "IC-01", "定格運転中 (Xe 平衡)", "Rated Power"], ["hotStandby", "IC-02", "高温待機 (零出力)", "Hot Standby"], ["cold", "IC-03", "停止 (GSS)", "Shutdown (GSS)"]],
  vver1200: [["rated", "IC-01", "定格運転中 (Xe 平衡)", "Rated Power"], ["hotZero", "IC-02", "高温零出力 (未臨界)", "Hot Zero Power"], ["cold", "IC-03", "冷態停止", "Cold Shutdown"]],
  gthtr300: [["rated", "IC-01", "定格運転中", "Rated Power"], ["hotStandby", "IC-02", "高温待機 (未臨界)", "Hot Standby"], ["cold", "IC-03", "冷態停止", "Cold Shutdown"]]
};
function icOk(p, id) { return (ICS[p] || []).some(function (x) { return x[0] === id; }); }
/* 今この画面が動かしている初期条件(1号機は ui.currentIc、ほかは state.icId) */
function icNow() { try { var s = hooks().getSnapshot(); return (s.state && s.state.icId) || (s.ui && s.ui.currentIc) || null; } catch (e) { return null; } }
/* 部屋の初期条件: 部屋に書いてある物 → この画面(メニューなら、選んである行)の物 → 定格 */
function icOf(p) {
  var r = MP.roomState && MP.roomState.ic; if (icOk(p, r)) return r;
  var c = MENU ? (window.PPSMenuIc && window.PPSMenuIc(p)) : p === myPlant() ? icNow() : null;
  return icOk(p, c) ? c : "rated";
}
function hooks() { return window.PPSHooks || null; }
// 2・3・8〜10号機(js/mp-plant.js)は盤のボタンをそのまま送る。1号機(app.js)は data-act などの決まった操作を送る
function plantHooks() { var h = hooks(); return h && h.control ? h : null; }
var MP_ROOT = (function () { var c = MP_SCRIPT && MP_SCRIPT.src; return c ? c.replace(/js\/multiplayer\.js.*$/, "") : ""; })();   // power-sim/ の URL
function myPlant() { var h = hooks(); return (h && h.plant) || "rbmk"; }
var PLANT_NAME = { rbmk: "1号機 RBMK-1000", pwr: "2号機 PWR 412型", bwr: "3号機 BWR-5", bn800: "4号機 BN-800", candu6: "5号機 CANDU 6", vver1200: "6号機 VVER-1200", gthtr300: "7号機 GTHTR300", steam: "8号機 汽力", gtcc: "9号機 GTCC", hydro: "10号機 揚水" };
function roleName(r, short) {
  var h = hooks(), n = h && h.roleName ? h.roleName(r, short) : null;
  if (n) return n;
  var R = ROLES[r] || ROLES.observer; return MENU && isEnLang() ? R.en : (short ? R.short : R.name);
}
function rolesOf(cmd) {
  var ph = plantHooks();
  if (ph && (cmd.kind === "ev" || cmd.kind === "ic")) return ph.rolesFor(cmd);
  return cmd.kind === "act" ? actRoles(cmd.act) : kindRoles(cmd.kind);
}
function myPlayer() { return MP.players[MP.uid] || null; }
function myColor() { var p = myPlayer(); return safeColor(p && p.color, SLOT_COLORS[0]); }
function canIDo(cmd) {
  var roles = rolesOf(cmd);
  if (roles.indexOf(MP.role) >= 0) return true;
  if (MP.isHost && (cmd.kind === "scale" || cmd.kind === "ic")) return true; // ホストの技術的権限
  return false;
}
/* ほかの人が押したボタンの音(2026-12-27 ユーザーの指摘「ほかプレイヤーの音がくぐもって聞こえる」)。前は押ボタンの「カチッ」が押した本人にしか鳴らず、
 * ほかの人には遮断器と回転機の低い音だけが聞こえていた。操作の記録の uid に「押した人~音の種類」を書き、受け取った人の所で同じ音を鳴らす。
 * p = 押ボタン、r = 切替スイッチ・開閉器、b = 配管図の弁(ピッ)。盤の部品でない物(倍率・初期条件・設定)は付けない */
function sndKind(cmd) {
  if (!cmd || cmd.q || cmd.kind === "scale" || cmd.kind === "ic" || cmd.kind === "fault" || cmd.kind === "slider" || cmd.kind === "ack") return "";
  if (cmd.kind === "vcmd") return "b";
  var ph = plantHooks(), el = null;
  try { el = cmd.kind === "ev" ? ph && ph.elOf(cmd) : cmd.kind === "act" ? $('[data-act="' + String(cmd.act).replace(/[^\w.-]/g, "") + '"]') : null; } catch (e) {}
  if (!el) return cmd.kind === "ev" ? "" : "p";
  if (el.closest(".vt")) return "b";
  if (el.closest(".pps-sel,.pps-pistol")) return "r";
  return window.PPSSound && PPSSound.physical(el) ? "p" : "";
}
function heard(k) { if (!window.PPSSound) return; if (k === "p" && PPSSound.push) PPSSound.push(); else if (k === "r") PPSSound.sw(0.8); else if (k === "b") PPSSound.beep(); }
var opSeen = null;
function opSounds(v) {   // 新しく届いた記録の分だけ。入った時にもうあった分は鳴らさない
  var ks = Object.keys(v || {}), first = !opSeen, old = opSeen || {}; opSeen = {};
  ks.forEach(function (k) {
    opSeen[k] = 1; if (first || old[k] || MP.isHost || MP.phase !== "playing") return;
    var q = /^(.*)~([prb])$/.exec(String(v[k] && v[k].uid || "")); if (q && q[1] !== MP.uid) heard(q[2]);
  });
}
function oplog(name, text, cmd, who) {
  if (!MP.transport || !MP.isHost) return;
  var t = 0; try { t = hooks().getSnapshot().state.t; } catch (e) {}
  var sk = sndKind(cmd);
  MP.transport.pushOplog({ uid: (who || MP.uid) + (sk ? "~" + sk : ""), name: safeName(name, "システム"), text: String(text || "").slice(0, 200), simt: t, at: Date.now() });
}

/* ---------- CSS / DOM ---------- */
var CSS = [
  "#mpBtn{position:relative;z-index:300}",
  "#mpBtn.mp-on{background:#7a4a12;color:#ffe9b0}",
  "#mpRoot{position:fixed;inset:0;pointer-events:none;z-index:200;font-family:inherit}",
  "#mpRoot .mp-ov{position:absolute;inset:0;background:rgba(18,20,18,.72);display:none;align-items:center;justify-content:center;pointer-events:auto}",
  "#mpRoot .mp-ov.act{display:flex}",
  ".mp-box{background:#5f635d;border:2px solid #2c2e2c;box-shadow:inset 0 0 0 2px #7d817a;color:#14161a;width:760px;max-width:94vw;max-height:92vh;overflow:auto;padding:14px 16px}",
  ".mp-box h2{margin:0 0 10px;font-size:17px;letter-spacing:.06em;display:flex;align-items:center;gap:10px}",
  ".tagplate{background:#e8c33a;color:#14161a;font-weight:700;padding:1px 8px;font-size:12px}",
  ".mp-cards{display:flex;gap:10px}",
  ".mp-card{flex:1;background:#6d7169;border:2px solid #2c2e2c;box-shadow:inset 0 0 0 1px #868a81;padding:12px}",
  ".mp-card h3{margin:0 0 8px;font-size:14px}",
  ".mp-card p{margin:0 0 8px;font-size:11px;color:#2c2e2c;line-height:1.5}",
  ".mp-box button{background:#7d817a;border:2px solid #2c2e2c;color:#14161a;font-weight:700;padding:6px 10px;cursor:pointer;font-size:12px}",
  ".mp-box button:disabled{opacity:.45;cursor:default}",
  ".mp-box button.primary{background:#8a5a18;color:#ffe9b0}",
  ".mp-box input[type=text],.mp-box select,.mp-box textarea{background:#101216;color:#cfe3c0;border:2px solid #2c2e2c;padding:6px 8px;font-size:13px;width:100%;box-sizing:border-box}",
  ".mp-row{display:flex;gap:8px;align-items:center;margin:8px 0}",
  ".mp-row>*{flex:0 0 auto}.mp-row .grow{flex:1}",
  ".mp-err{color:#ffb3a0;font-size:12px;min-height:16px;margin-top:6px;white-space:pre-wrap}",
  ".mp-slots{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0}",
  ".mp-slot{background:#565a54;border:2px solid #2c2e2c;min-height:86px;padding:8px;box-sizing:border-box}",
  ".mp-slot.empty{opacity:.55;display:flex;align-items:center;justify-content:center;color:#2c2e2c;font-weight:700}",
  ".mp-slot .av{display:inline-flex;width:26px;height:26px;align-items:center;justify-content:center;color:#fff;font-weight:700;border:2px solid #14161a;margin-right:6px;vertical-align:middle}",
  ".mp-slot .nm{font-weight:700;font-size:13px}",
  ".mp-slot .rl{font-size:11px;margin-top:4px}",
  ".mp-slot .rl-k{font-weight:700;color:#2c2e2c}",
  ".mp-slot select{margin-top:4px;padding:3px 4px;font-size:12px}",
  ".mp-badge{background:#14161a;color:#e8c33a;font-size:10px;font-weight:700;padding:0 5px;margin-left:5px}",
  ".mp-off{color:#ffb3a0;font-size:11px;font-weight:700}",
  "#mpDrawer{position:absolute;top:0;right:0;width:348px;max-width:92vw;height:100%;background:#5f635d;border-left:2px solid #2c2e2c;box-shadow:inset 0 0 0 2px #7d817a;color:#14161a;display:none;pointer-events:auto;overflow-y:auto;padding:10px 12px;box-sizing:border-box}",
  "#mpDrawer.act{display:block}",
  "#mpDrawer h3{margin:12px 0 6px;font-size:13px;border-bottom:2px solid #2c2e2c;padding-bottom:3px}",
  "#mpDrawer h3:first-child{margin-top:0}",
  ".mp-log{background:#101216;color:#cfe3c0;font-size:11px;line-height:1.55;height:150px;overflow-y:auto;padding:6px 8px;border:2px solid #2c2e2c}",
  ".mp-log .lt{color:#8fa383}",
  ".mp-chatlog{background:#101216;color:#d8d8d0;font-size:12px;line-height:1.5;height:130px;overflow-y:auto;padding:6px 8px;border:2px solid #2c2e2c}",
  ".mp-chatlog .cn{color:#e8c33a;font-weight:700}",
  ".mp-stamp{display:inline-block;background:#14161a;color:#e8c33a;padding:0 6px;font-weight:700}",
  ".dcs-tab,#sysBar button{position:relative}.dcs-tab:has(>.mp-who),*:has(>.dcs-tab>.mp-who){overflow:visible!important}.mp-who{position:absolute;right:1px;top:-8px;z-index:2;display:flex;gap:1px;pointer-events:none}",
  ".mp-who i{width:11px;height:11px;border:1px solid #101216;font:700 8px/11px sans-serif;text-align:center;color:#101216;box-sizing:content-box}.mp-who i::before{content:attr(data-n)}",
  ".mp-chips{display:flex;gap:4px;flex-wrap:wrap;margin:6px 0}",
  ".mp-chips button{flex:1;padding:4px 2px;font-size:11px}",
  "#mpBanner{position:absolute;top:44px;left:50%;transform:translateX(-50%);background:#7a1d12;color:#ffe1d6;font-weight:700;font-size:13px;padding:6px 18px;border:2px solid #2c2e2c;display:none;pointer-events:none}",
  "#mpBanner.act{display:block}",
  "#mpCursors{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:90}",
  ".mp-cur{position:absolute;left:0;top:0;will-change:transform;transform-origin:0 0}",
  ".mp-cur svg{display:block;filter:drop-shadow(1px 1px 1px rgba(0,0,0,.5))}",
  ".mp-cur-tag{position:absolute;left:14px;top:14px;background:#14161a;color:#f0f0e8;font-size:11px;font-weight:700;padding:1px 6px 1px 2px;white-space:nowrap;display:flex;align-items:center;gap:4px}",
  ".mp-cur-tag i{display:inline-flex;width:14px;height:14px;align-items:center;justify-content:center;color:#fff;font-style:normal;font-size:9px;border:1px solid #000}",
  ".mp-lock{opacity:.42!important;pointer-events:none!important;filter:grayscale(.5)}",
  ".mp-mini{font-size:11px;color:#2c2e2c}",
  ".mp-acklist{font-size:11px;line-height:1.6}",
  ".mp-acklist select{font:inherit;line-height:1.3;height:auto;min-height:0;padding:1px 2px;margin:1px 0;background:#101216;color:#d8d8d0;border:2px solid #2c2e2c;border-radius:0}",
  "#mpDrawer textarea{height:64px;resize:vertical}",
  ".mp-pub{display:flex;justify-content:space-between;gap:8px;background:#6d7169;border:2px solid #2c2e2c;padding:6px 8px;margin:6px 0;font-size:12px;cursor:pointer}",
  ".mp-pub:hover{background:#7d817a}"
].join("\n");

function buildUI() {
  var st = document.createElement("style");
  // メニューでは、メニューの物と同じ名前の決まり(.mp-card・.mp-err など)を、ロビーの箱の中だけに効かせる
  st.textContent = MENU ? CSS.split("\n").map(function (r) { return /^\.mp-(card|cards|err|pub)\b/.test(r) ? "#mpLobbyBox " + r.replace(/,\s*\.mp-/g, ",#mpLobbyBox .mp-") : r; }).join("\n") + "\n#mpLobbyBox{width:auto;max-width:none;max-height:none}"
    : CSS;
  document.head.appendChild(st);
  var root = document.createElement("div"); root.id = "mpRoot";
  root.innerHTML =
  /* entry(号機の画面だけ。メニューはマルチプレイのタブで作る・入る) */
  (MENU ? "" : '<div class="mp-ov" id="mpEntry"><div class="mp-box">' +
    '<h2>マルチプレイ <span class="tagplate">MP-01</span><span class="mp-mini" id="mpEntryInfo"></span></h2>' +
    '<div class="mp-row"><span style="width:52px;font-weight:700">名前</span><input type="text" id="mpName" class="grow" maxlength="16" placeholder="プレイヤー名">' +
    '<span style="font-weight:700">接続</span><select id="mpTrans" style="width:170px"><option value="firebase">Firebase</option><option value="local">ローカル（同一ブラウザ）</option></select></div>' +
    '<div class="mp-cards">' +
      '<div class="mp-card"><h3>ルームを作成</h3><p>今の運転をそのまま続けて、ホストになります。</p>' +
        '<label class="mp-mini"><input type="checkbox" id="mpPublic"> 公開ルームにする</label>' +
        '<div class="mp-row"><button class="primary grow" id="mpCreate">ルームを作成</button></div></div>' +
      '<div class="mp-card"><h3>ルームに参加</h3>'+'<p>ホストから聞いた4桁コードを入力します。</p>' +
        '<div class="mp-row"><input type="text" id="mpCode" maxlength="4" inputmode="numeric" placeholder="0000" style="text-align:center;font-size:16px"></div>' +
        '<div class="mp-row"><button class="primary grow" id="mpJoin">ルームに参加</button></div></div>' +
      '<div class="mp-card"><h3>公開ルーム</h3><p>公開中のルームから参加します（Firebaseのみ）。</p>' +
        '<div id="mpPubList"><div class="mp-mini">「更新」で一覧を取得します。</div></div>' +
        '<div class="mp-row"><button class="grow" id="mpPubRefresh">更新</button></div></div>' +
    '</div>' +
    '<div class="mp-err" id="mpEntryErr"></div>' +
    '<div class="mp-row"><span class="grow"></span><button id="mpEntryClose" style="min-width:120px">閉じる</button></div>' +
  '</div></div>') +
  /* lobby(号機の画面では窓、メニューではマルチプレイのタブの中に出す) */
  '<div class="mp-ov" id="mpLobby"><div class="mp-box" id="mpLobbyBox" data-nolang>' +
    '<h2><span id="mpLobbyTtl">ロビー</span> <span class="tagplate">MP-02</span><span><span id="mpCodeLbl2">ルームコード</span> <b id="mpLobbyCode" style="font-size:20px"></b></span><span class="mp-mini" id="mpLobbyMeta"></span></h2>' +
    '<div class="mp-slots" id="mpSlots"></div>' +
    '<div class="mp-row"><span style="font-weight:700" id="mpPlantLbl">対象号機</span><select id="mpPlantSel" style="width:190px"></select><b id="mpPlantTxt"></b>' +
    '<span id="mpIcWrap"><span style="font-weight:700;margin-left:8px" id="mpIcLbl">初期条件</span> <select id="mpIc" style="width:170px"><option value="rated">IC-01 定格</option><option value="low_power_test">IC-02 低出力</option></select></span>' +
    '<span class="grow"></span>' +
    '<button class="primary" id="mpStart" style="min-width:150px">運転開始</button><button class="primary" id="mpGoBoard" style="min-width:150px" hidden>盤へ</button></div>' +
    '<div class="mp-mini" id="mpLobbyNote"></div>' +
    '<div class="mp-err" id="mpLobbyErr"></div>' +
    '<div class="mp-row"><button class="grow" id="mpLeaveLobby">ルームから出る</button><button class="grow" id="mpDissolveLobby">ルームを解散</button><button class="grow" id="mpToMenu">メニューへ</button></div>' +
  '</div></div>' +
  /* ホストが運転中に盤を離れる時(メニューへ) */
  '<div class="mp-ov" id="mpAway"><div class="mp-box" style="width:520px" data-nolang>' +
    '<h2><span id="mpAwayTtl">盤を離れる</span> <span class="tagplate">MP-08</span></h2><p id="mpAwayMsg" style="font-size:13px;line-height:1.7"></p>' +
    '<div class="mp-row"><button class="grow" id="mpAwayLobby">全員でロビーへ</button><button class="grow" id="mpAwayPass">ホストを渡す</button><button class="grow" id="mpAwayCancel">キャンセル</button></div>' +
  '</div></div>' +
  /* ended */
  '<div class="mp-ov" id="mpEnded"><div class="mp-box" style="width:520px">' +
    '<h2>セッション終了 <span class="tagplate">MP-09</span></h2><p id="mpEndedMsg" style="font-size:13px;line-height:1.7"></p>' +
    '<div class="mp-row"><span class="grow"></span><button id="mpEndedClose" style="min-width:120px">閉じる</button></div>' +
  '</div></div>' +
  /* banner */
  '<div id="mpBanner">ホスト切断 — 再接続待ち</div>' +
  /* drawer */
  '<div id="mpDrawer">' +
    '<h3>接続 <span class="tagplate">MP-03</span></h3>' +
    '<div class="mp-acklist" id="mpConnInfo"></div>' +
    '<div class="mp-acklist" id="mpMembers"></div>' +
    '<h3>操作ログ <span class="tagplate">MP-04</span></h3><div class="mp-log" id="mpOplog"></div>' +
    '<h3>警報確認 <span class="tagplate">MP-05</span></h3><div class="mp-acklist" id="mpAckList">―</div>' +
    '<h3>チャット <span class="tagplate">MP-06</span></h3><div class="mp-chatlog" id="mpChatLog"></div>' +
    '<div class="mp-chips" id="mpStamps"></div>' +
    '<div class="mp-row"><input type="text" id="mpChatIn" class="grow" maxlength="120" placeholder="メッセージ"><button id="mpChatSend">送信</button></div>' +
    '<h3>引き継ぎメモ <span class="tagplate">MP-07</span></h3>' +
    '<textarea id="mpNote" placeholder="当直引き継ぎ事項"></textarea><div class="mp-mini" id="mpNoteMeta"></div>' +
    '<div class="mp-row"><button class="grow" id="mpLeave">ルームから出る</button><button class="grow" id="mpDissolve">ルームを解散</button></div>' +
  '</div>';
  document.body.appendChild(root);
  if (MENU) {   // ロビーの中身をメニューのマルチプレイのタブへ
    var host = $("#mpRoomBox"); if (host) host.appendChild($("#mpLobbyBox"));
    $("#mpLobby").remove();
  }
  $("#mpPlantSel").innerHTML = Object.keys(PLANT_NAME).map(function (k) { return '<option value="' + k + '">' + esc(PLANT_NAME[k]) + "</option>"; }).join("");
  var app = MENU ? null : boardEl();
  if (app) { if (getComputedStyle(app).position === "static") app.style.position = "relative"; var cl = document.createElement("div"); cl.id = "mpCursors"; app.appendChild(cl); }
  var info = $("#mpEntryInfo"); if (info) info.textContent = MENU ? "" : (PLANT_NAME[myPlant()] || "");
  // header button(1号機は歯車の左、2・3・8〜10号機は「設定」の左)
  var gear = MENU ? null : ($("#gearBtn") || ($("#setBtn") && ($("#setBtn").closest(".setwrap") || $("#setBtn"))));
  if (gear && gear.parentNode) {
    var b = document.createElement("button"); b.id = "mpBtn"; b.textContent = "マルチ"; b.title = "マルチプレイ";
    gear.parentNode.insertBefore(b, gear);
    b.addEventListener("click", function () {
      if (MP.active) { $("#mpDrawer").classList.toggle("act"); }
      else if (MP.code && !MP.active) { /* 戻っている途中 */ }
      else { $("#mpEntry").classList.add("act"); }
    });
  }
  // stamps
  var stamps = ["了解", "確認", "注意", "待機", "異常", "交代"];
  $("#mpStamps").innerHTML = stamps.map(function (s) { return '<button data-stamp="' + s + '">' + s + "</button>"; }).join("");
}

/* ---------- セッション制御 ---------- */
function boardEl() { return $("#simStage > #app, #simStage > #panel, #simStage > #board") || $("#app"); }
function setErr(id, msg) { var e = $(id); if (e) e.textContent = msg || ""; }
function makeTransport(kind, luid) { return kind === "local" ? LocalTransport(luid) : FirebaseTransport(); }
function slotOf(uid) { var ps = Object.values(MP.players).sort(function (a, b) { return (a.slot || 0) - (b.slot || 0); }); for (var i = 0; i < ps.length; i++) if (ps[i].uid === uid) return ps[i].slot; return 0; }
function nextSlot(players) { var used = {}; Object.values(players || {}).forEach(function (p) { used[p.slot] = 1; }); for (var s = 0; s < 6; s++) if (!used[s]) return s; return -1; }

function onlineCount() {
  return Math.max(1, Math.min(6, Object.values(MP.players || {}).filter(function (p) { return p && !p.offline; }).length || 1));
}
function sessSave() { if (MP.code && MP.transport) sessSet({ code: MP.code, trans: MP.transport.kind, luid: MP.transport.kind === "local" ? MP.uid : null, name: MP.name || "" }); }
function notifyChange() { try { window.dispatchEvent(new CustomEvent("pps-mp-change", { detail: { active: MP.active, code: MP.code } })); } catch (e) {} }
var lastNetErrAt = 0;
function reportNetErr(ctx, err, showUi) {
  console.warn("[MP] " + ctx + ":", err);
  if (!showUi) return;
  var now = Date.now();
  if (now - lastNetErrAt < 2500) return;
  lastNetErrAt = now;
  var msg = friendlyNetErr(err);
  if (MP.phase === "playing") mpNote(ctx + ": " + msg);
  else setErr("#mpLobbyErr", ctx + ": " + msg);
}
function sendActionSafe(cmd) {
  if (!MP.transport) return;
  Promise.resolve(MP.transport.pushAction(cmd)).catch(function (e) {
    reportNetErr(L("操作の送信に失敗", "Action send failed"), e, true);
  });
}
async function enterRoomCommon() {
  MP.active = true; MP.phase = "lobby"; MP.lastSeq = -1; MP.lastEpoch = 0; MP.snapErr = ""; MP.snapErrCount = 0; MP.connected = true; MP.lastPresenceHeal = 0; MP.snapTemplate = null; noteDirty = false;
  MP.roomPhase = null; MP.seenSelf = false; MP.leaving = false;
  var disconnectedOnce = false;
  sessSave();
  if (MP.transport && MP.transport.onPublicError) {
    MP.transport.onPublicError(function (msg) {
      if (msg) { if (MP.phase === "playing") mpNote(msg); else setErr("#mpLobbyErr", msg); }
      else if (MP.phase !== "playing") setErr("#mpLobbyErr", "");
    });
  }
  if (MP.transport.kind === "firebase") { mineSet(MP.code, Date.now()); MP.lastTouch = 0; touchRoom(); setTimeout(function () { sweepMine(MP.transport); }, 5000); }
  var en = $("#mpEntry"); if (en) en.classList.remove("act");
  var mb = $("#mpBtn"); if (mb) { mb.classList.add("mp-on"); mb.textContent = "MP " + MP.code; }
  MP.transport.updatePlayer({ pg: myPage(), offline: null, offlineAt: null }).catch(function (e) { console.warn("[MP] updatePlayer(enter):", e); });
  MP.transport.watch({
    onError: function (path, err) {
      var msg = friendlyNetErr(err);
      MP.snapErr = path + ": " + msg;
      renderMembers();
      reportNetErr(L("同期エラー (" + path + ")", "Sync error (" + path + ")"), err, true);
    },
    onPlayers: function (v) {
      if (window.PPRodHold && MP.players && Object.keys(MP.players).some(function (u) { return u !== MP.uid && !MP.players[u].offline && (!(v || {})[u] || v[u].offline); })) PPRodHold.drop();   // 押したまま抜けた人の分を離す
      MP.players = v || {};
      var me = MP.players[MP.uid];
      if (me) {
        MP.seenSelf = true;
        MP.role = me.role || MP.role;
        // 接続中なのに offline フラグが残っている場合は自己修復する
        if (me.offline && MP.connected && MP.transport && Date.now() - MP.lastPresenceHeal > 3000) {
          MP.lastPresenceHeal = Date.now();
          MP.transport.registerDisconnect(MP.isHost);
          MP.transport.updatePlayer({ offline: null, offlineAt: null }).catch(function (e) { console.warn("[MP] presence heal:", e); });
        }
      } else if (MP.seenSelf && !MP.leaving) {   // ホストに外された
        var t = MP.transport; mineSet(MP.code, null); sessClear(); sessionEnded(L("ホストがあなたをルームから外しました。", "The host removed you from the room.")); if (t) t.leave().catch(function () {});
        return;
      }
      roleStep();
      renderLobby(); renderMembers();
      if (MP.isHost && MP.transport && MP.transport.syncPublicRoom) {
        MP.transport.syncPublicRoom({ hostName: MP.name, count: onlineCount(), phase: MP.phase });
      }
    },
    onState: function (v) {
      MP.roomState = v || {};
      if (typeof MP.roomState.hostOffline === "boolean") MP.hostOfflineFlag = MP.roomState.hostOffline;
      if (MP.roomState.ic) MP.ic = MP.roomState.ic;
      var ro = MP.roomState.roleSet, prev = MP.roomPhase, ph = MP.roomState.phase === "playing" || (ro && ro.p) ? "playing" : "lobby";   // ロールの書き換えで段階を開けている間も、運転中のまま
      MP.roomPhase = ph;
      var pl = roomPlant(); if (pl !== MP.lastPlant) { MP.lastPlant = pl; notifyChange(); }   // メニューの「マニュアル」を部屋の号機に合わせる
      manState();
      onPhase(prev, ph);
      roleTake(); roleStep();
      if (!MENU && !MP.isHost && MP.phase === "playing" && MP.roomState.snap) receiveSnap(MP.roomState.snap);
      renderLobby();
    },
    onHost: function (u) { onHostChange(u); },
    onCursors: function (v) { MP.cursors = v || {}; noteCursors(); drawWhere(); manAsk(); },
    onChat: function (v) { renderChat(v); },
    onOplog: function (v) { renderOplog(v); opSounds(v); },
    onNote: function (v) { renderNote(v); },
    onRoomGone: function () { if (MP.code) mineSet(MP.code, null); if (MP.active && !MP.isHost) { sessClear(); sessionEnded(L("ホストがルームを解散しました。", "The host closed the room.")); } },
    onConnected: function (on) {
      MP.connected = !!on;
      if (!on) { disconnectedOnce = true; return; }
      if (MP.active && MP.transport) {
        if (disconnectedOnce) {
          disconnectedOnce = false;
          MP.transport.registerDisconnect(MP.isHost);
          if (MP.isHost && MP.transport.restorePublicRoom) {
            MP.transport.restorePublicRoom({ hostName: MP.name, count: onlineCount(), phase: MP.phase });
          }
          // ホスト再接続時は新しい epoch を発行し、ゲスト側が seq 再開を受け入れられるようにする
          if (MP.isHost && MP.phase === "playing") {
            MP.epoch = Math.max(Date.now(), (MP.epoch || 0) + 1);
            MP.seq = 0;
            publishSnap();
          }
        }
        MP.transport.updatePlayer({ offline: null, offlineAt: null, pg: myPage() }).catch(function (e) { console.warn("[MP] updatePlayer(reconnect):", e); });
      }
    }
  });
  MP.transport.registerDisconnect(MP.isHost);
  renderLobby();
  if (!MENU && MP.phase !== "playing" && !MP.carry) $("#mpLobby").classList.add("act");
  notifyChange();
}

/* ルームの段階が変わった(または入った直後に読んだ)。prev が null の時は入った直後 */
function onPhase(prev, ph) {
  var plant = roomPlant(), here = myPage() === plant;
  if (ph === "playing") {
    if (here) { if (MP.phase !== "playing") startSession(); return; }
    // 運転は別の画面: ホストはその号機へ移る(押した本人)。ゲストは「運転開始」の瞬間と、ルームに入った直後(新しく入った時)だけ移る
    if (MP.isHost) {
      if (prev === "lobby") { go(plantUrl(plant)); return; }
      if (prev === null && MP.fresh) { go(plantUrl(plant)); return; }   // タブを閉じたホストが番号で入り直した: 盤へ戻って続ける
      if (prev === null) { hostAway(); return; }
      return;
    }
    if (prev === "lobby" || (prev === null && MP.fresh)) { go(plantUrl(plant)); return; }
    return;
  }
  // ロビーに戻った: 運転していた画面からはメニュー(ロビー)へ
  if (MP.phase === "playing" && !MENU) { stopSessionToLobby(); go(menuUrl()); }
}
function go(url) { MP.leaving = true; flushSave(); if (window.PPSMenu && window.PPSMenu.loadWin) window.PPSMenu.loadWin(url); setTimeout(function () { location.href = url; }, 30); }

async function connectWith(opt) {
  MP.name = safeName(opt.name, "プレイヤー");
  if (!opt.resume) {
    try { localStorage.setItem("pps-mp-name", MP.name); } catch (e) {}
    if (window.PPSProfile && String(opt.name || "").trim()) window.PPSProfile.setName(MP.name);
  }
  var wantedKind = opt.trans === "local" ? "local" : "firebase";
  if (!MP.transport || MP.transport.kind !== wantedKind) {
    MP.transport = makeTransport(wantedKind, opt.luid);
    if (MP.transport.onPublicError) {
      MP.transport.onPublicError(function (msg) {
        if (msg) { if (MP.phase === "playing") mpNote(msg); else setErr("#mpLobbyErr", msg); }
      });
    }
    MP.uid = await MP.transport.connect();
  }
}
async function createRoomWith(opt) {
  await connectWith(opt);
  MP.isHost = true; MP.role = "chief"; MP.hostUid = MP.uid; MP.fresh = true;
  var me = { uid: MP.uid, name: MP.name, slot: 0, role: "chief", color: SLOT_COLORS[0], joinedAt: Date.now(), pg: myPage() };
  if (myIcon()) me.icon = myIcon();
  MP.players = {}; MP.players[MP.uid] = me;
  var plant = PLANT_NAME[opt.plant] ? opt.plant : (MENU ? "rbmk" : myPlant());
  // 運転している盤から作った時(2026-12-31 ユーザーの指示): ロビーを通さず、今の状態のまま運転中の部屋にする。計算には手を触れない
  MP.carry = !!opt.carry && !MENU && !!hooks();
  MP.ic = icOf(plant);
  MP.code = await MP.transport.createRoom({
    isPublic: !!opt.pub,
    state: MP.carry ? { phase: "playing", ic: MP.ic, hostOffline: false, plant: plant, run: Date.now(), man: { r: Date.now(), c: window.PPSManChk ? PPSManChk.all() : {} } }
      : { phase: "lobby", ic: MP.ic, hostOffline: false, plant: plant },
    players: MP.players
  });
  await enterRoomCommon();
}
async function joinRoomWith(codeIn, opt) {
  await connectWith(opt);
  var room = opt.resume && MP.transport.resume ? await MP.transport.resume(codeIn) : await MP.transport.joinRoom(codeIn);
  MP.code = String(codeIn).trim(); MP.hostUid = room.hostUid || null; MP.isHost = MP.hostUid === MP.uid; MP.fresh = !opt.resume;
  var players = room.players || {};
  if (players[MP.uid]) {
    if (opt.resume && players[MP.uid].name && !opt.tabName) MP.name = safeName(players[MP.uid].name, MP.name);
    var upd = { name: MP.name, pg: myPage() }; if (myIcon()) upd.icon = myIcon();
    MP.transport.updatePlayer(upd).catch(function (e) { console.warn("[MP] updatePlayer(rejoin):", e); });
    MP.role = players[MP.uid].role || "observer";
  } else {
    if (opt.resume) throw new Error(L("ルームから外れています", "You are no longer in the room"));
    var slot = nextSlot(players);
    if (slot < 0) throw new Error(L("ルームが満員です（最大6人）", "The room is full (6 max)"));
    var meJ = { uid: MP.uid, name: MP.name, slot: slot, role: "observer", color: SLOT_COLORS[slot], joinedAt: Date.now(), pg: myPage() };
    if (myIcon()) meJ.icon = myIcon();
    await MP.transport.setPlayer(meJ);
  }
  await enterRoomCommon();
}
async function doCreate() {
  setErr("#mpEntryErr", "");
  try { await createRoomWith({ name: $("#mpName").value, trans: $("#mpTrans").value, pub: $("#mpPublic").checked, carry: true }); }
  catch (e) { MP.carry = false; MP.transport = null; setErr("#mpEntryErr", L("作成に失敗しました: ", "Could not create the room: ") + (e && e.message || e)); }
}
async function doJoin(codeIn) {
  setErr("#mpEntryErr", "");
  try { await joinRoomWith(codeIn, { name: $("#mpName").value, trans: $("#mpTrans").value }); }
  catch (e) { MP.transport = null; setErr("#mpEntryErr", L("参加に失敗しました: ", "Could not join: ") + (e && e.message || e)); }
}
/* 画面を開いた時: このタブで入っていたルームに戻る(メニュー・号機の画面を行き来してもルームは続く) */
async function resumeSession() {
  var ss = sessGet(); if (!ss || MP.active) return false;
  MP.code = ss.code;
  var tabName = ss.name ? safeName(ss.name, "") : "";
  var nm = tabName;
  if (!nm) { try { nm = (window.PPSProfile && window.PPSProfile.get().name) || localStorage.getItem("pps-mp-name") || ""; } catch (e) {} }
  try { await joinRoomWith(ss.code, { name: nm, tabName: !!tabName, trans: ss.trans, luid: ss.luid, resume: true }); return true; }
  catch (e) {
    console.warn("[MP] ルームに戻れなかった:", e);
    if (ss.trans !== "local" && /見つかりません|有効期限/.test(String(e && e.message || e))) mineSet(ss.code, null);
    MP.transport = null; MP.code = null; sessClear();
    var msg = $("#mpEndedMsg"); if (msg) { msg.textContent = L("ルーム「" + ss.code + "」に戻れませんでした（", "Could not return to room " + ss.code + " (") + (e && e.message || e) + L("）。", ")."); $("#mpEnded").classList.add("act"); }
    notifyChange();
    return false;
  }
}

/* ---------- ホスト ---------- */
function onHostChange(u) {
  if (!u || !SAFE_UID_RE.test(String(u))) return;
  var was = MP.isHost;
  MP.hostUid = u; MP.isHost = u === MP.uid;
  if (MP.isHost && !was) becomeHost();
  else if (!MP.isHost && was) loseHost();
  if (MP.isHost !== was) { manOwn = false; manState(); manAsk(); roleReset(); roleStep(); }
  renderLobby(); renderMembers(); notifyChange();
}
function becomeHost() {
  MP.transport.registerDisconnect(true);
  if (MP.transport.restorePublicRoom) MP.transport.restorePublicRoom({ hostName: MP.name, count: onlineCount(), phase: MP.roomPhase || "lobby" });
  if (MP.roomPhase !== "playing") return;
  if (MENU || myPage() !== roomPlant()) { hostAway(); return; }
  var h = hooks(); if (!h) return;
  if (MP.phase === "playing") {
    // ゲストとして見ていた盤を、ホストとして動かし始める
    try {
      h.setGuestMode(false);
      if (h.needsSave && MP.roomState && MP.roomState.save) h.loadState(JSON.parse(MP.roomState.save));
    } catch (e) { console.error("[MP] 続きを読めなかった:", e); }
    hostRun();
    oplog("システム", "ホスト交代（" + MP.name + "）");
  } else startSession();
}
function loseHost() {
  if (MP.snapTimer) { clearInterval(MP.snapTimer); MP.snapTimer = null; }
  if (MP.saveTimer) { clearInterval(MP.saveTimer); MP.saveTimer = null; }
  if (MP.transport.unwatchActions) MP.transport.unwatchActions();
  MP.transport.registerDisconnect(false);
  var h = hooks();
  if (MP.phase === "playing" && h) {
    try { MP.snapTemplate = h.getSnapshot(); } catch (e) { MP.snapTemplate = null; }
    h.setGuestMode(true);
    MP.lastSeq = -1; MP.lastEpoch = 0;
  }
}
/* ホストがほかの人のロールを替える(2026-12-28 ユーザーの指示)。
 * 規則では、ロールは本人だけが、段階がロビーの間だけ書ける(規則の貼り直しは要らない形にする)。そこで
 * ホストが state.roleSet = { u: 人, r: ロール, n: 番号, p: 運転中 } を書く → 本人の画面が自分のロールを書く → ホストが roleSet を消す。
 * 運転中は、その間だけ state.phase を "lobby" にして書けるようにし、すぐ "playing" に戻す。roleSet.p がある間は、どの画面も運転中のまま扱う(onState) */
var ROLE_WAIT_MS = 6000, roleQ = [], roleNow = null, roleSeen = 0, roleTimer = 0, roleStart = false;
function roleGive(u, r) {
  if (!MP.isHost || !MP.transport || u === MP.uid || !ROLES[r] || !MP.players[u]) return;
  roleQ = roleQ.filter(function (q) { return q.u !== u; }); roleQ.push({ u: u, r: r }); roleStep();
}
/* 頼んでいる途中のロール(一覧の表示用) */
function roleOf(p) { var q = roleQ.concat(roleNow || []).filter(function (x) { return x.u === p.uid; })[0]; return MP.isHost && q ? q.r : p.role; }
function roleReset() { roleQ = []; roleNow = null; roleStart = false; clearTimeout(roleTimer); }
function roleStep() {
  if (!MP.isHost || !MP.transport || !MP.roomState) { roleReset(); return; }
  var rs = MP.roomState, now = Date.now(), p, st;
  if (roleNow) {
    p = MP.players[roleNow.u];
    if (p && !p.offline && p.role !== roleNow.r && now < roleNow.till) return;
    if (p && p.role === roleNow.r) { if (roleNow.p) oplog(MP.name, "ロール変更: " + safeName(p.name, "ゲスト") + " → " + roleName(p.role)); }
    else if (p) { st = L(safeName(p.name, "ゲスト") + " のロールを変えられませんでした", "ROLE NOT CHANGED: " + safeName(p.name, "GUEST")); if (roleNow.p) mpNote(st); else setErr("#mpLobbyErr", st); }
  } else if (!roleQ.length && !rs.roleSet) return;   // roleSet だけ残っている = 前のホストが途中でいなくなった。下で元に戻す
  clearTimeout(roleTimer);
  var q = roleQ.shift(), run = MP.roomPhase === "playing"; roleNow = null;
  while (q && (!MP.players[q.u] || MP.players[q.u].role === q.r)) q = roleQ.shift();
  if (q) {
    roleNow = { u: q.u, r: q.r, p: run, till: now + ROLE_WAIT_MS }; roleTimer = setTimeout(roleStep, ROLE_WAIT_MS + 50);
    st = { roleSet: { u: q.u, r: q.r, n: now, p: run } }; if (run) st.phase = "lobby";
  } else { if (!rs.roleSet) return; st = { roleSet: null }; if (rs.roleSet.p) st.phase = "playing"; }
  MP.transport.updateRoomState(st).catch(function (e) { console.warn("[MP] ロールの変更:", e); });
  if (!q && roleStart) { roleStart = false; startRun(); }
  renderLobby(); renderMembers();
}
/* 本人の側: 頼まれたロールを自分の席に書く */
function roleTake() {
  var q = MP.roomState && MP.roomState.roleSet;
  if (!q || q.u !== MP.uid || !ROLES[q.r] || q.n === roleSeen || !MP.transport || (q.p && MP.roomState.phase === "playing")) return;
  roleSeen = q.n; if (MP.role === q.r) return;
  MP.transport.updatePlayer({ role: q.r }).then(function () { if (MP.phase === "playing") mpNote("ロールが" + roleName(q.r) + "に変わりました"); }, function (e) { reportNetErr(L("ロール変更の反映に失敗", "Failed to update role"), e, true); });
}
/* ホストが運転の号機の画面にいない(運転中にメニューへ戻った・画面を閉じた後に別の画面で開いた):
 * その号機の画面にいる人へホストを渡す。いなければロビーに戻す */
/* ロビーに戻す時は、運転の状態(盤の値・続きのための保存)を部屋から消し、手順書のチェックもまっさらにする */
function lobbyState() { roleReset(); return { phase: "lobby", roleSet: null, snap: null, save: null, saveRun: null, rec: null, recH: null, man: { r: Date.now() } }; }
function hostAway() {
  if (!MP.isHost || MP.roomPhase !== "playing") return;
  var c = pickHost(true);
  if (c) MP.transport.setHost(c).catch(function (e) { reportNetErr(L("ホスト譲渡に失敗", "Failed to pass host"), e, false); });
  else MP.transport.updateRoomState(lobbyState()).catch(function (e) { reportNetErr(L("ロビー復帰の同期に失敗", "Failed to return room to lobby"), e, false); });
}
function alive(p) {
  if (!p || p.offline) return false;
  if (MP.transport && MP.transport.kind === "local" && MP.transport.isAlive) return MP.transport.isAlive(p.uid);
  return true;
}
/* 次のホストの候補: 今のホスト以外で、つながっている人。運転中は運転の号機の画面にいる人を先に。入った順 */
function pickHost(needPlant) {
  var plant = roomPlant();
  var ps = Object.values(MP.players || {}).filter(function (p) { return p && p.uid !== MP.hostUid && SAFE_UID_RE.test(String(p.uid)) && alive(p); });
  if (needPlant) ps = ps.filter(function (p) { return p.pg === plant; });
  ps.sort(function (a, b) {
    var pa = MP.roomPhase === "playing" && a.pg === plant ? 0 : 1, pb = MP.roomPhase === "playing" && b.pg === plant ? 0 : 1;
    return pa - pb || (a.joinedAt || 0) - (b.joinedAt || 0) || (a.uid < b.uid ? -1 : 1);
  });
  return ps.length ? ps[0].uid : null;
}
/* ホストが切れて TAKEOVER_MS たったら、候補の人(自分なら)がホストになる(アソビ箱と同じ) */
function checkTakeover() {
  if (!MP.active || MP.isHost || !MP.transport || !MP.hostUid) return;
  var hp = MP.players[MP.hostUid], gone;
  if (MP.transport.kind === "local") gone = MP.transport.hostSilentMs() >= TAKEOVER_MS;
  else gone = !hp || (hp.offline && typeof hp.offlineAt === "number" && Date.now() - hp.offlineAt >= TAKEOVER_MS);
  if (!gone) return;
  if (pickHost(false) !== MP.uid) return;
  if (Date.now() - MP.takeoverTry < 3000) return;
  MP.takeoverTry = Date.now();
  MP.transport.setHost(MP.uid).catch(function (e) { console.warn("[MP] ホストを引き継げなかった:", e); });
}
function hostRun() {
  var h = hooks(); if (!h) return;
  MP.epoch = Math.max(Date.now(), (MP.epoch || 0) + 1, (MP.lastEpoch || 0) + 1);   // 引き継いだ人の時計が遅れていても、ほかの人が受け取るように
  MP.seq = 0; MP.sentBase = null;
  MP.snapErr = ""; MP.snapErrCount = 0;
  if (window.PPSettle) PPSettle();
  MP.transport.watchActions(onGuestAction, function (err) {
    reportNetErr(L("操作受信エラー", "Action watch error"), err, true);
  });
  if (MP.transport && MP.transport.syncPublicRoom) MP.transport.syncPublicRoom({ hostName: MP.name, count: onlineCount(), phase: "playing" });
  publishSnap();
  if (MP.snapTimer) clearInterval(MP.snapTimer);
  MP.snapTimer = setInterval(publishSnap, SNAP_MS);
  if (MP.saveTimer) clearInterval(MP.saveTimer);
  MP.saveTimer = setInterval(writeSave, SAVE_MS);
  writeSave();
}
function writeSave() {
  var h = hooks(); if (!h || !h.saveState || !MP.isHost || MP.phase !== "playing" || !MP.transport) return;
  try { MP.transport.updateRoomState({ save: compactJSON(h.saveState()), saveRun: (MP.roomState && MP.roomState.run) || 0 }).catch(function () {}); } catch (e) {}
}
function flushSave() { try { writeSave(); } catch (e) {} }
function stopSessionToLobby() {
  if (MP.snapTimer) { clearInterval(MP.snapTimer); MP.snapTimer = null; }
  if (MP.saveTimer) { clearInterval(MP.saveTimer); MP.saveTimer = null; }
  if (MP.transport && MP.transport.unwatchActions) MP.transport.unwatchActions();
  MP.phase = "lobby";
}
async function kickPlayer(u) { if (MP.isHost && MP.transport && u !== MP.uid) { try { await MP.transport.kick(u); } catch (e) { setErr("#mpLobbyErr", String(e && e.message || e)); } } }
async function passHost(u) { if (MP.isHost && MP.transport && u !== MP.uid) { try { await MP.transport.setHost(u); } catch (e) { setErr("#mpLobbyErr", String(e && e.message || e)); } } }
function startRun() {
  if (!MP.isHost || !MP.transport) return;
  if (roleNow && !roleNow.p) { roleStart = true; return; }   // ロールの書き換えが済んでから始める(始まると本人が書けない)
  var plant = $("#mpPlantSel").value;
  if (!PLANT_NAME[plant]) plant = roomPlant();
  var st = { phase: "playing", plant: plant, run: Date.now(), rec: null, recH: null };
  if (MP.roomPhase === "playing") st.man = { r: Date.now() };   // 運転を始め直した時は、チェックをまっさらに
  var icv = $("#mpIc").value; MP.ic = st.ic = icOk(plant, icv) && $("#mpIc")._p === plant ? icv : icOf(plant);   // メニューから始めた時も、選んだ初期条件で始める(2026-12-28。前は null を送り、いつも定格になった)
  MP.transport.updateRoomState(st).catch(function (e) { setErr("#mpLobbyErr", String(e && e.message || e)); });
}

function startSession() {
  if (MP.phase === "playing" || MENU) return;
  MP.phase = "playing";
  $("#mpLobby").classList.remove("act"); var en = $("#mpEntry"); if (en) en.classList.remove("act");
  $("#mpDrawer").classList.add("act");
  if (window.PPSSound && PPSSound.unlock) PPSSound.unlock();   // 見ているだけの人にも音が出るように、音の用意をしておく(ブラウザが止めた時は、最初に押した時に始まる)
  var h = hooks(); if (!h) return;
  if (MP.isHost) {
    // 同じ運転の続き(ホストが画面を開き直した)なら、部屋に書いておいた状態から。新しい運転なら選んだ初期条件から
    var rs = MP.roomState || {}, restored = false, carry = MP.carry; MP.carry = false;
    if (carry) restored = true;
    else if (rs.save && rs.saveRun && rs.saveRun === rs.run && h.loadState) { try { h.loadState(JSON.parse(rs.save)); restored = true; } catch (e) { console.error("[MP] 続きを読めなかった:", e); } }
    if (!restored && rs.ic) { try { if (icNow() !== rs.ic) h.execCommand({ kind: "ic", ic: rs.ic }, { name: MP.name }); } catch (e) {} }
    hostRun();
    oplog("システム", (carry ? "運転継続" : restored ? "運転再開" : "運転開始") + "（ホスト: " + MP.name + "）");
  } else {
    try { MP.snapTemplate = h.getSnapshot(); } catch (eTpl) { MP.snapTemplate = null; }
    h.setGuestMode(true);
    // 途中参加時に既に届いている最新スナップショットを即反映
    if (MP.roomState && MP.roomState.snap) receiveSnap(MP.roomState.snap);
  }
  applyRoleLocks();
  renderMembers();
}
/* 差分配信(2026-12-11): 前に送った形(MP.sentBase)と比べ、変わった所だけを書く。
 * 初回・送り直しの頼み・書き込みの失敗の後・FULL_EVERY 回ごとは全量。CHK_EVERY 回ごとに要約(chk)を添える。 */
function publishSnap(forceFull) {
  var h = hooks(); if (!h || !MP.transport) return;
  try {
    var D = window.PPSDelta;
    var raw = h.getSnapshot();
    if (!MP.epoch) MP.epoch = Date.now();
    var seq = ++MP.seq, at = Date.now();
    if (window.PPSManChk) raw.man = PPSManChk.all();   // 前の版の画面(部屋の man を読まない)のための写し
    var wire = D.toWire(raw);
    var full = forceFull || !MP.sentBase || MP.sentEpoch !== MP.epoch || seq % FULL_EVERY === 1;
    var meta = { epoch: MP.epoch, seq: seq, at: at };
    if (full || seq % CHK_EVERY === 0) meta.chk = { seq: seq, h: D.hash(wire) };
    var ops, extra = null;
    if (full) {
      var whole = {}; Object.keys(wire).forEach(function (k) { whole[k] = wire[k]; });
      Object.keys(meta).forEach(function (k) { whole[k] = meta[k]; });
      ops = [["snap", whole]]; extra = { hostOffline: false };
    } else {
      ops = D.diff(MP.sentBase, wire, "snap");
      ops.push(["snap/seq", seq], ["snap/at", at]);
      if (meta.chk) { ops.push(["snap/chk", meta.chk]); extra = { hostOffline: false }; }
    }
    MP.sentBase = wire; MP.sentEpoch = MP.epoch;
    MP.netStat.sent++; if (full) MP.netStat.full++;
    MP.netStat.bytes += JSON.stringify(ops).length;
    MP.lastOps = ops;
    raw.epoch = MP.epoch; raw.seq = seq; raw.at = at;
    MP.lastSnap = raw;
    var ep = MP.epoch;
    Promise.resolve(MP.transport.writeSnapOps(ops, extra)).then(function () {
      if (MP.snapErr) { MP.snapErr = ""; MP.snapErrCount = 0; renderMembers(); }
    }, function (err) {
      if (MP.sentEpoch === ep) MP.sentBase = null;   // 何が書けたか分からないので、次は全量
      MP.snapErrCount++;
      var msg = (err && err.message) ? err.message : String(err || "writeSnap failed");
      if (MP.snapErrCount === 1 || MP.snapErrCount % 25 === 0) console.error("[MP] writeSnap failed:", err);
      if (MP.snapErr !== msg) { MP.snapErr = msg; renderMembers(); }
    });
    renderAckList(raw);
  } catch (e) {
    MP.sentBase = null;
    MP.snapErrCount++;
    var msg = (e && e.message) ? e.message : String(e || "publishSnap error");
    if (MP.snapErrCount === 1 || MP.snapErrCount % 25 === 0) console.error("[MP] publishSnap error:", e);
    if (MP.snapErr !== msg) { MP.snapErr = msg; renderMembers(); }
  }
}
/* ゲスト: 要約が添えられた回だけ、受け取った全体から同じ計算をして比べる。違えばホストに全量を頼む */
function checkSnap(snap) {
  var c = snap.chk;
  if (!c || c.seq !== snap.seq || typeof c.h !== "string") return;
  MP.netStat.checks++;
  if (window.PPSDelta.hash(snap) === c.h) { MP.netStat.lastOk = Date.now(); return; }
  MP.netStat.mismatch++;
  console.warn("[MP] 状態の要約が合わない (seq " + snap.seq + ")。全量の送り直しを頼む");
  if (MP.role === "observer" || !MP.transport) return;   // 観戦者は頼めない(規則)。FULL_EVERY の全量で直る
  if (Date.now() - MP.resyncAt < RESYNC_MIN_MS) return;
  MP.resyncAt = Date.now();
  MP.transport.pushAction({ kind: "resync", uid: MP.uid, at: Date.now() }).catch(function () {});
}
function receiveSnap(snap) {
  if (!snap || typeof snap.seq !== "number") return;
  var ep = typeof snap.epoch === "number" ? snap.epoch : 0;
  if (ep > MP.lastEpoch) {
    // ホストの新規開始・再接続による epoch 更新時は seq をリセットして受け入れる
    MP.lastEpoch = ep;
    MP.lastSeq = -1;
  } else if (ep < MP.lastEpoch) {
    return;
  }
  if (snap.seq <= MP.lastSeq) return;
  MP.lastSeq = snap.seq;
  try { checkSnap(snap); } catch (eChk) {}
  snap = window.PPSDelta.fromWire(snap);
  MP.lastSnap = snap;
  // 模擬速度: 押してからホストに届くまでの古い写しで、選んだ所が前へ戻ったり進んだりしないようにする(2026-12-26 ユーザーの指示)
  var sh = MP.scaleHold;
  if (sh && snap.ui) { if (snap.ui.timeScale === sh.v || Date.now() > sh.till) MP.scaleHold = null; else { snap = Object.assign({}, snap, { ui: Object.assign({}, snap.ui, { timeScale: sh.v }) }); } }
  var h = hooks();
  if (h && MP.phase === "playing") {
    if (MP.snapTemplate) { try { snap = fillSnapFromTemplate(MP.snapTemplate, snap); MP.lastSnap = snap; } catch (eFill) {} }
    try {
      h.applySnapshot(snap);
      var ick = snap.epoch + "|" + (snap.state && snap.state.icId || snap.ui && snap.ui.currentIc || "") ; if (MP.icKey !== ick) { MP.icKey = ick; if (window.PPSettle) PPSettle(); }
      renderAckList(snap);
      if (MP.snapErr) { MP.snapErr = ""; MP.snapErrCount = 0; renderMembers(); }
    } catch (eApply) {
      MP.snapErrCount++;
      var msgA = (eApply && eApply.message) ? eApply.message : String(eApply || "applySnapshot failed");
      if (MP.snapErrCount === 1 || MP.snapErrCount % 25 === 0) console.error("[MP] applySnapshot failed:", eApply);
      if (MP.snapErr !== msgA) { MP.snapErr = msgA; renderMembers(); }
    }
  }
}
/* 手順書のチェックの共有(2026-12-27 作り直し。ユーザーの指示「同時に開いているプレイヤーと同期」)。
 * - 置き場は部屋の state/man = { r: まっさらにした時刻, c: { 綴り: "1.4.7" } } の 1 つだけ。ホストだけが書き、全員(PC・スマホ)が見る。
 *   ロビー・運転中・メニュー・盤のどこにいても同じに動く(前は運転中の盤の写し snap に入れていたので、運転を始める前は共有されなかった)
 * - ホストでない人は、自分のカーソルの a に man|号機|付ける番号|外す番号 を書いて頼む。役によらず(見学の人も)書け、Firebase の規則の貼り直しも要らない。
 *   配られて返るまで 2 秒ごとに繰り返す。押した印は、返る前でも自分の画面に出す */
var manSeen = {}, manP = {}, manT = 0, manGot = {}, manR = 0, manOwn = false, joining = false;   // manP: "綴り|番号" → { on, at: 押した時刻, back: 配られている形へ戻す押し方か }。manOwn: ホストとして部屋の物を引き継いだか
function manKeys() { return Object.keys(manP); }
function manReset() { manP = {}; clearTimeout(manT); }
function manState() {   // 部屋の state が届いた・ホストになった
  var v = MP.roomState; if (!window.PPSManChk || !v || !MP.active) return;
  var m = v.man, c = (m ? m.c : v.snap && v.snap.man) || {}, r = m ? m.r : MP.isHost ? 0 : v.run || 1;   // man が無いのは、前の版の画面がホストの時(盤の写しから読む)
  if (MP.isHost) {
    if (manOwn && !(m && m.r !== manR)) return;   // ホストの手元が正本。ロビーへ戻してまっさらになった時だけ読み直す
    if (manR && r && r !== manR) manReset();
    manOwn = true; manR = r || Date.now(); PPSManChk.run(MP.code + ":" + manR); PPSManChk.load(manBack(c)); manReset(); manWrite();
    return;
  }
  manOwn = false; if (manR && r !== manR) manReset();
  manR = r; PPSManChk.run(MP.code + ":" + r); PPSManChk.load(manBack(c));
}
function manWrite() { MP.transport.updateRoomState({ man: { r: manR, c: PPSManChk.all() } }).catch(function () { setTimeout(function () { if (MP.active && MP.isHost && manOwn) manWrite(); }, 3000); }); }
function manAsk() {   // ホスト: ほかの人のカーソルに頼みがあれば、付け外しして配る
  if (!MP.isHost || !manOwn) return;
  var got = false;
  Object.keys(MP.cursors).forEach(function (u) {
    var c = MP.cursors[u] || {}, q = /^man\|([a-z0-9]+)\|([\d.]*)\|([\d.]*)$/.exec(c.a || ""); if (!q || manSeen[u] === c.at) return;
    manSeen[u] = c.at; got = true;
    if (q[2]) PPSManChk.set("quickstart-" + q[1], q[2], true);
    if (q[3]) PPSManChk.set("quickstart-" + q[1], q[3], false);
  });
  if (got) manWrite();
}
function manPress(doc, i, on) {
  if (MP.isHost && manOwn) { PPSManChk.set(doc, i, on); manWrite(); return; }
  String(i).split(".").forEach(function (k) { manP[doc + "|" + k] = { on: !!on, at: Date.now(), back: (String(manGot[doc] || "").split(".").indexOf(k) >= 0) === !!on }; });
  PPSManChk.set(doc, i, on); manSend();
}
function manText() {   // カーソルに書く頼み(規則で 200 字まで。残りは次に送る)
  var ks = manKeys(); if (!ks.length || MP.isHost) return "";
  var doc = ks[0].split("|")[0], on = [], off = [], n = 0;
  ks.forEach(function (k) { var q = k.split("|"); if (q[0] !== doc || (n += q[1].length + 1) > 160) return; (manP[k].on ? on : off).push(q[1]); });
  return "man|" + doc.replace(/^quickstart-/, "") + "|" + on.join(".") + "|" + off.join(".");
}
function manCursor() { writeMyCursor({ x: 0, y: 0, active: false, name: MP.name, color: myColor(), view: curView(), at: Date.now() }); }
function manSend() {
  clearTimeout(manT); if (!manKeys().length) return;
  if (!MP.active && !joining) { manReset(); return; }
  if (!MP.active || !MP.transport) { manT = setTimeout(manSend, 500); return; }   // 部屋へつなぎ終わるのを待って送る
  if (!MP.isHost) manCursor();
  manT = setTimeout(manSend, 2000);
}
/* 配られたチェックに、まだ返ってきていない自分の印を重ねる。返ってきた印は待つのをやめる(付けてすぐ外した時は、付けた方が後から返ることがあるので 0.8 秒待つ) */
function manBack(man) {
  manGot = man || {};
  var ks = manKeys(); if (!ks.length) return manGot;
  var o = Object.assign({}, manGot), L = {}, done = false;
  ks.forEach(function (k) {
    var q = k.split("|"), l = L[q[0]] = L[q[0]] || (o[q[0]] ? String(o[q[0]]).split(".") : []), at = l.indexOf(q[1]);
    if ((at >= 0) === manP[k].on) { if (!manP[k].back || Date.now() - manP[k].at > 800) { delete manP[k]; done = true; } }
    else if (manP[k].on) l.push(q[1]); else l.splice(at, 1);
  });
  Object.keys(L).forEach(function (d) { o[d] = L[d].map(Number).sort(function (a, b) { return a - b; }).join("."); });
  if (done && !MP.isHost) { if (manKeys().length) manSend(); else { clearTimeout(manT); manCursor(); } }   // 届いた頼みは消す
  return o;
}
/* 記録計を全員で同じにする(2026-12-27 ユーザーの指示「記録計で出してる表示も全プレイヤー共通で同期して」)。
 * - 選んだ項目: 置き場は部屋の state/rec = { r: 運転の番号, pl: 号機, c: { mtrend: "power,press", t9: "power,press,…" } }。ホストだけが書く。
 *   ホストは自分の盤の印を見て、変わっていたら配る(初期条件を選び直して印が既定に戻った時も)。ほかの操作員は 1 つずつ頼み(rec)を送り、見学の人は見るだけ
 * - 線: 各画面が自分で書きためるので、途中から入った人の記録計は空(1号機は作り物の過去)だった。運転を始めた時・人が入った時・初期条件を替えた時に、
 *   ホストの記録を state/recH = { id, r, d } で配り、全員がそれに入れ替える。記録の配列は各盤が window.PPRecs に名前を付けて置く */
var REC_G = ["mtrend", "trend", "atrend", "pen"], recC = {}, recSeen = {}, recMine = null, recOwn = false, recP = {}, recHs = "", recHat = 0, recHid = 0, recT0 = null, REC_ROWS = 300;
function recBoxes(g) { return $$("input[type=checkbox][data-" + g + "]"); }
function recRead(g) {
  if (g === "t9") { var v = window.RbmkUI && RbmkUI.t9 && RbmkUI.t9(); return v ? v.join(",") : null; }
  var b = recBoxes(g); return b.length ? b.filter(function (e) { return e.checked; }).map(function (e) { return e.dataset[g]; }).join(",") : null;
}
function recPut(g, v) {
  var l = String(v).split(",");
  if (g === "t9") { RbmkUI.t9(l); return; }
  recBoxes(g).forEach(function (e) { var on = l.indexOf(e.dataset[g]) >= 0; if (e.checked !== on) { e.checked = on; e.dispatchEvent(new Event("change", { bubbles: true })); } });
}
function recRoom(k) { var s = MP.roomState, r = s && s[k]; return r && r.r === (s.run || 0) && (!r.pl || r.pl === myPlant()) ? r : null; }
function recWith(g, v, i, x) {   // 1 つだけ替えた形。印は盤の並びの順にそろえる
  var l = v ? String(v).split(",") : [], n;
  if (g === "t9") { n = +i; if (l.length === 9 && l.indexOf(x) < 0 && n >= 0 && n < 9) l[n] = x; return l.join(","); }
  return recBoxes(g).map(function (e) { return e.dataset[g]; }).filter(function (k) { return k === i ? x : l.indexOf(k) >= 0; }).join(",");
}
function recReset() {
  if (recMine) { var m = recMine; recMine = null; Object.keys(m).forEach(function (g) { try { recPut(g, m[g]); } catch (e) {} }); }   // 部屋を出たら、自分の前の選び方に戻す
  recC = {}; recSeen = {}; recOwn = false; recP = {}; recHs = ""; recHat = 0; recHid = 0; recT0 = null;
}
function recTick() {
  if (!MP.active || MP.phase !== "playing" || MENU || !MP.transport || !hooks()) return;
  var room = recRoom("rec"), gs = REC_G.concat("t9"), dirty = false;
  if (!recMine) recMine = {};
  if (MP.isHost && !recOwn) { recOwn = true; recSeen = {}; recC = Object.assign({}, room && room.c); recP = {}; recHs = ""; }
  if (!MP.isHost) { recOwn = false; recC = room ? room.c || {} : {}; }
  gs.forEach(function (g) {
    var cur = recRead(g); if (cur == null) return;   // この号機に無い・まだ組み立てていないタブ
    if (!(g in recMine)) recMine[g] = cur;
    var want = typeof recC[g] === "string" ? recC[g] : null;
    if (MP.isHost) {
      if (!recSeen[g]) { recSeen[g] = 1; if (want != null && want !== cur) { recPut(g, want); return; } }
      if (cur !== want) { recC[g] = cur; dirty = true; }
      return;
    }
    if (want == null) return;
    Object.keys(recP).forEach(function (k) { var p = recP[k]; if (p.g !== g) return; var w = recWith(g, want, p.i, p.x); if (w === want || Date.now() > p.till) delete recP[k]; else want = w; });
    if (want !== cur) recPut(g, want);
  });
  if (dirty || MP.isHost && !room && Object.keys(recC).length) recWrite();   // room が無いのは、運転を始め直した時
  if (MP.isHost) recHostHist(); else recTakeHist();
}
function recWrite() { MP.transport.updateRoomState({ rec: { r: (MP.roomState && MP.roomState.run) || 0, pl: myPlant(), c: recC } }).catch(function () { setTimeout(function () { if (MP.active && recOwn) recWrite(); }, 3000); }); }
function recPress(g, i, x) {   // 自分の盤で選んだ
  if (MP.isHost || MP.role === "observer" || !recRoom("rec")) return;
  recP[g + "|" + i] = { g: g, i: i, x: x, till: Date.now() + 4000 };
  MP.transport.pushAction({ kind: "rec", uid: MP.uid, g: g, i: i, x: x }).catch(function () {});
}
function recAsk(c) {   // ホスト: ほかの操作員の頼み
  if (!recOwn || typeof recC[c.g] !== "string" || recRead(c.g) == null) return;
  recPut(c.g, recWith(c.g, recC[c.g], String(c.i), c.x)); recTick();
}
function recPack(a) {
  if (!a || typeof a !== "object") return null;
  var R = function (v, t) { return typeof v !== "number" ? (Array.isArray(v) ? v.map(function (x) { return R(x); }) : typeof v === "string" ? null : v) : isNaN(v) ? null : !isFinite(v) ? (v > 0 ? "I" : "-I") : t ? Math.round(v * 10) / 10 : +v.toPrecision(4); };
  if (!Array.isArray(a)) { var o = {}; Object.keys(a).forEach(function (k) { o[k] = a[k].map(function (v) { return R(v, k === "t"); }); }); return { o: o }; }
  var st = Math.ceil(a.length / REC_ROWS), r = a.filter(function (p, i) { return (a.length - 1 - i) % st === 0; }); if (!r.length) return null;
  if (Array.isArray(r[0])) return { r: r.map(function (p) { return p.map(function (v) { return R(v); }); }) };
  var ks = Object.keys(r[r.length - 1]); return { k: ks, r: r.map(function (p) { return ks.map(function (k) { return R(p[k], k === "t"); }); }) };
}
function recUnpack(a, q, now) {   // 配列はそのまま使い、中身だけ入れ替える
  if (!a || !q) return;
  var V = function (x) { return x === "I" ? Infinity : x === "-I" ? -Infinity : Array.isArray(x) ? x.map(V) : typeof x === "number" ? x : NaN; };
  if (q.o) { Object.keys(a).forEach(function (k) { if (Array.isArray(a[k]) && Array.isArray(q.o[k])) { a[k].length = 0; q.o[k].forEach(function (v) { a[k].push(V(v)); }); } }); return; }
  if (!Array.isArray(a) || !Array.isArray(q.r)) return;
  var rows = q.r.map(function (p) { if (!q.k) return V(p); var o = {}; q.k.forEach(function (k, i) { if (/^\w+$/.test(k) && k !== "__proto__") o[k] = V(p[i]); }); return o; }).filter(function (p) { return typeof p.t !== "number" || p.t <= now; });
  if (!rows.length) return;
  a.length = 0; rows.forEach(function (p) { a.push(p); });
}
function recHostHist() {
  var s = hooks().getSnapshot().state || {}, t = s.t || 0, back = recT0 != null && t < recT0 - 0.5; recT0 = t;
  var sig = s.icId + "|" + ((MP.roomState && MP.roomState.run) || 0) + "|" + Object.keys(MP.players).sort().map(function (u) { var p = MP.players[u] || {}; return u + (p.offline ? 0 : 1) + (p.pg || "") + (p.joinedAt || ""); }).join();
  if (sig !== recHs || back) { recHs = sig; recHat = Date.now() + 1200; }
  if (!recHat || Date.now() < recHat) return;
  recHat = 0; if (Object.keys(MP.players).length < 2) return;
  var d = {}, L = window.PPRecs || {}; Object.keys(L).forEach(function (k) { var v = recPack(L[k]()); if (v) d[k.replace(/[.#$\/\[\]]/g, "_")] = v; });
  MP.transport.updateRoomState({ recH: { id: Date.now(), r: (MP.roomState && MP.roomState.run) || 0, pl: myPlant(), d: JSON.stringify(d) } }).catch(function () { recHat = Date.now() + 5000; });
}
function recTakeHist() {
  var h = recRoom("recH"), now = MP.lastSnap && MP.lastSnap.state && MP.lastSnap.state.t; if (!h || h.id === recHid || typeof now !== "number") return;
  recHid = h.id;
  try { var d = JSON.parse(h.d), L = window.PPRecs || {}; Object.keys(L).forEach(function (k) { recUnpack(L[k](), d[k.replace(/[.#$\/\[\]]/g, "_")], now); }); } catch (e) { console.error("[MP] 記録計の記録を読めなかった:", e); }
}
function recBind() {
  document.addEventListener("click", function (e) {   // 見学の人は選べない(盤のほかのボタンと同じ)
    if (!e.isTrusted || !MP.active || MP.isHost || MP.phase !== "playing" || MP.role !== "observer" || !recRoom("rec") || !e.target.closest) return;
    var l = e.target.closest("label,input,[data-t9]"), q = l && REC_G.map(function (g) { return "input[data-" + g + "]"; }).join();
    if (l && (l.matches("[data-t9]," + q) || l.querySelector(q))) { e.preventDefault(); e.stopPropagation(); denyNote(); }
  }, true);
  document.addEventListener("change", function (e) {
    if (!e.isTrusted || !MP.active || MP.phase !== "playing" || !e.target.dataset) return;
    REC_G.forEach(function (g) { if (e.target.type === "checkbox" && e.target.dataset[g] != null) recPress(g, e.target.dataset[g], e.target.checked); });
    recTick();
  });
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-t9]"); if (!b || !MP.active || MP.phase !== "playing" || !window.RbmkUI || !RbmkUI.t9) return;
    recPress("t9", b.dataset.t9, RbmkUI.t9()[+b.dataset.t9]); recTick();
  });
  setInterval(function () { try { recTick(); } catch (e) { console.error("[MP] 記録計の共有:", e); } }, 300);
}
function onGuestAction(cmd) {
  if (MP.phase !== "playing" || !cmd || !cmd.uid || !SAFE_UID_RE.test(String(cmd.uid))) return;
  var sender = MP.players[cmd.uid]; if (!sender) return;
  if (cmd.kind === "resync") {   // ゲストの要約が合わなかった: 次を全量で送る
    if (Date.now() - MP.resyncAt >= RESYNC_MIN_MS) { MP.resyncAt = Date.now(); MP.netStat.resync++; publishSnap(true); }
    return;
  }
  if (sender.role === "observer") return;
  if (cmd.kind === "rec") { try { recAsk(cmd); } catch (e) {} return; }   // 記録計の項目(操作の記録には書かない)
  if (cmd.kind === "mancheck") { if (window.PPSManChk && manOwn) { PPSManChk.set(String(cmd.doc), cmd.i, !!cmd.on); manWrite(); } return; }   // 前の版の画面からの頼み
  var roles = rolesOf(cmd);
  if (roles.indexOf(sender.role || "observer") < 0) return; // 権限外は黙って破棄（UI側でもグレーアウト済み）
  var h = hooks(); if (!h) return;
  var sname = safeName(sender.name, "ゲスト");
  var ok = h.execCommand(cmd, { name: sname });
  // 押し続ける操作の途中で参加者が抜けた・切れた時に、離した事にする(housekeeping)
  var he = cmd.kind === "ev" ? (cmd.ev === "pd" ? { kind: "ev", ev: "pu", path: cmd.path } : null) : /^cv-.+-(open|close)$/.test(cmd.act) ? { kind: "act", act: "cv-stop" } : /^rod-run-/.test(cmd.act) ? { kind: "act", act: "rod-hold" } : null;
  if (he) MP.holdBy = { uid: cmd.uid, end: he }; else if (MP.holdBy && MP.holdBy.uid === cmd.uid) MP.holdBy = null;
  if (ok && !cmd.q) { oplog(sname, describeCmd(cmd), cmd, cmd.uid); if (cmd.kind !== "ev") heard(sndKind(cmd)); }   // ev は押した動きをこの画面で起こすので、もう鳴っている
  publishSnap();
}
function exitToSolo() {
  var wasGuest = MP.active && !MP.isHost && MP.phase === "playing";
  if (MP.snapTimer) { clearInterval(MP.snapTimer); MP.snapTimer = null; }
  if (MP.saveTimer) { clearInterval(MP.saveTimer); MP.saveTimer = null; }
  MP.active = false; MP.phase = "lobby"; MP.players = {}; MP.cursors = {}; MP.lastSnap = null; MP.code = null; MP.roomState = null; MP.roomPhase = null; MP.isHost = false;
  roleReset(); roleSeen = 0;
  recReset(); manReset(); manOwn = false; manR = 0; manGot = {}; manSeen = {}; opSeen = null;
  MP.lastSeq = -1; MP.lastEpoch = 0; MP.snapErr = ""; MP.snapErrCount = 0; MP.connected = false; MP.snapTemplate = null; noteDirty = false;
  MP.sentBase = null; MP.resyncAt = 0;
  if (wasGuest) { var h = hooks(); if (h) h.setGuestMode(false); }
  ["#mpLobby", "#mpEntry", "#mpDrawer", "#mpAway"].forEach(function (s) { var e = $(s); if (e) e.classList.remove("act"); });
  var bn = $("#mpBanner"); if (bn) bn.classList.remove("act");
  var b = $("#mpBtn"); if (b) { b.classList.remove("mp-on"); b.textContent = "マルチ"; }
  clearCursorEls();
  clearLocks();
  MP.transport = null;
  notifyChange();
}
function sessionEnded(msg) {
  exitToSolo();
  $("#mpEndedMsg").textContent = msg;
  $("#mpEnded").classList.add("act");
}
/* ルームから出る。ホストは、ほかにつながっている人がいればホストを渡してから出る。一人ならルームを閉じる(アソビ箱と同じ) */
async function doLeave() {
  var t = MP.transport; if (!t) { exitToSolo(); sessClear(); return; }
  MP.leaving = true;
  if (MP.code) mineSet(MP.code, null);
  if (MP.isHost) {
    var c = pickHost(false);
    if (!c) { return doDissolve(); }
    try { await t.setHost(c); } catch (e) { console.warn("[MP] leave setHost failed:", e); }
  }
  sessClear();
  exitToSolo();
  try { await t.leave(); } catch (e) { console.warn("[MP] leave failed:", e); }
}
async function doDissolve() {
  var t = MP.transport;
  MP.leaving = true;
  if (MP.code) mineSet(MP.code, null);
  sessClear();
  exitToSolo();
  if (t) { try { await t.dissolve(); } catch (e) { console.warn("[MP] dissolve failed:", e); } }
}

/* ---------- ロビー / メンバー描画 ---------- */
/* 席は、変わった所だけ描き直す。部屋の様子が届くたびに全部を作り直すと、開いているロールの一覧が選ぶ前に閉じる(2026-12-26) */
function drawSlots(slots, cells) {
  while (slots.children.length < cells.length) slots.appendChild(document.createElement("div"));
  cells.forEach(function (h, i) {
    var c = slots.children[i]; if (c._html === h) return;
    if (c.contains(document.activeElement) && document.activeElement.matches("[data-role-sel],[data-role-of]") && / data-role-(sel|of)/.test(h)) return;   // 選んでいる最中。手を離した後に描き直す
    c.insertAdjacentHTML("afterend", h); var n = c.nextSibling; c.remove(); n._html = h;
    var sel = n.querySelector("[data-role-sel]"); if (!sel) return;
    sel.addEventListener("change", function () {
      setErr("#mpLobbyErr", "");
      var prevRole = MP.role;
      MP.role = sel.value;   // 当直長も含めて、同じ役割を何人でも選べる(2026-12-26 ユーザーの指示)
      MP.transport.updatePlayer({ role: sel.value }).catch(function (e) {
        MP.role = prevRole;
        reportNetErr(L("ロール変更に失敗", "Role change failed"), e, true);
        renderLobby();
      });
      sel.blur();
    });
    sel.addEventListener("blur", function () { setTimeout(renderLobby, 0); });
  });
}
function roleSel(p, at) {
  var now = roleOf(p);
  return "<select " + at + ' aria-label="' + L("ロール", "ROLE") + '">' + Object.keys(ROLES).map(function (r) { return '<option value="' + r + '"' + (now === r ? " selected" : "") + ">" + esc(roleName(r)) + "</option>"; }).join("") + "</select>";
}
function renderLobby() {
  if (!MP.active) { notifyChange(); return; }
  var playing = MP.roomPhase === "playing", plant = roomPlant(), here = myPage() === plant;
  var T = function (id, ja, en) { var e = $(id); if (e) e.textContent = L(ja, en); };
  T("#mpLobbyTtl", "ロビー", "LOBBY"); T("#mpCodeLbl2", "ルームコード", "ROOM CODE"); T("#mpPlantLbl", "対象号機", "UNIT"); T("#mpIcLbl", "初期条件", "INIT. COND.");
  T("#mpStart", "運転開始", "START"); T("#mpGoBoard", "盤へ", "TO THE BOARD");
  T("#mpLeaveLobby", "ルームから出る", "LEAVE ROOM"); T("#mpDissolveLobby", "ルームを解散", "CLOSE ROOM"); T("#mpToMenu", "メニューへ", "MENU");
  var codeEl = $("#mpLobbyCode"); if (codeEl) codeEl.textContent = MP.code || "";
  var meta = $("#mpLobbyMeta");
  if (meta) meta.textContent = (MP.transport ? (MP.transport.kind === "local" ? L("ローカル", "LOCAL") : "Firebase") : "") + " / " + Object.keys(MP.players).length + L("人", "P") + (playing ? L(" / 運転中", " / RUNNING") : "");
  var slots = $("#mpSlots"); if (!slots) return;
  if (MP.phase === "playing") return;   // 盤の上では引き出しの一覧を使う
  var bySlot = {};
  Object.values(MP.players).forEach(function (p) { bySlot[p.slot] = p; });
  var cells = [], html;
  for (var s = 0; s < 6; s++) {
    html = "";
    var p = bySlot[s];
    if (!p) { cells.push('<div class="mp-slot empty">' + L("空き", "OPEN") + "</div>"); continue; }
    var initial = esc((p.name || "?").slice(0, 1)), avi = avHTML(p, 28);
    var where = p.pg === "menu" ? L("メニュー", "MENU") : (PLANT_NAME[p.pg] ? plantLabel(p.pg).split(" ")[0] : "");
    html += '<div class="mp-slot">' + (avi ? '<span class="av" style="background:none;padding:0;border:0">' + avi + "</span>" : '<span class="av" style="background:' + esc(safeColor(p.color, SLOT_COLORS[s])) + '">' + initial + "</span>") +
      '<span class="nm">' + esc(p.name || "") + "</span>" +
      (p.uid === MP.hostUid ? '<span class="mp-badge">HOST</span>' : "") +
      (p.offline ? ' <span class="mp-off">' + L("切断中", "OFFLINE") + "</span>" : "") +
      (where ? '<div class="rl"><span class="rl-k">' + L("画面", "VIEW") + "</span> " + esc(where) + "</div>" : "") +
      '<div class="rl"><span class="rl-k">' + L("ロール", "ROLE") + "</span> " + (p.uid === MP.uid
        ? roleSel(p, "data-role-sel")
        : MP.isHost && !p.offline ? roleSel(p, 'data-role-of="' + esc(p.uid) + '"') : esc(roleName(p.role))) + "</div>" +
      (MP.isHost && p.uid !== MP.uid ? '<div class="rl"><button data-pass="' + esc(p.uid) + '">' + L("ホストを渡す", "MAKE HOST") + '</button> <button data-kick="' + esc(p.uid) + '">' + L("外す", "REMOVE") + "</button></div>" : "") +
      "</div>";
    cells.push(html);
  }
  drawSlots(slots, cells);
  // 対象号機: ホストはロビーの間いつでも替えられる。ほかの人は表示だけ
  var ps = $("#mpPlantSel"), pt = $("#mpPlantTxt");
  if (ps) {
    $$("option", ps).forEach(function (o) { var t = plantLabel(o.value); if (o.textContent !== t) o.textContent = t; });
    if (document.activeElement !== ps && ps.value !== plant) ps.value = plant; ps.hidden = !MP.isHost || playing;
  }
  if (pt) { pt.textContent = plantLabel(plant); pt.hidden = MP.isHost && !playing; }
  // 初期条件: 部屋の号機の物を並べる(メニューでも、ほかの号機の画面でも同じ)。ホストが選び、ほかの人は表示だけ
  var icw = $("#mpIcWrap"); if (icw) icw.hidden = playing;
  var ic = $("#mpIc"); if (ic) {
    var key = plant + isEnLang(); MP.ic = icOf(plant);
    if (ic._k !== key) { ic._k = key; ic._p = plant; ic.innerHTML = (ICS[plant] || []).map(function (x) { return '<option value="' + x[0] + '">' + esc(x[1] + " " + L(x[2], x[3])) + "</option>"; }).join(""); ic.value = MP.ic; }
    if (document.activeElement !== ic && ic.value !== MP.ic) ic.value = MP.ic; ic.disabled = !MP.isHost;
  }
  var start = $("#mpStart"); if (start) { start.hidden = playing || !MP.isHost; start.disabled = false; }   // 押せない人には出さない
  var gob = $("#mpGoBoard"); if (gob) gob.hidden = !playing;
  var note = $("#mpLobbyNote");
  if (note) note.textContent = playing ? L(plantLabel(plant) + " で運転中です。", "Running on " + plantLabel(plant) + ".")
    : (MP.isHost ? "" : L("号機・開始はホストが決めます。", "The host picks the unit and starts."));
  var dis = $("#mpDissolveLobby"); if (dis) { dis.hidden = !MP.isHost; dis.disabled = false; }
  var tm = $("#mpToMenu"); if (tm) tm.hidden = MENU;
  notifyChange();
}
function renderMembers() {
  var el = $("#mpMembers"); if (!el) return;
  var ps = Object.values(MP.players).sort(function (a, b) { return (a.slot || 0) - (b.slot || 0); });
  var mh = ps.map(function (p) {
    var avm = avHTML(p, 18);
    return '<div><span style="display:inline-block;width:9px;height:9px;background:' + esc(safeColor(p.color, "#888888")) + ';margin-right:5px"></span>' + (avm ? avm + " " : "") +
      esc(p.name || "") + " ― " + (MP.isHost && p.uid !== MP.uid && !p.offline ? roleSel(p, 'data-role-of="' + esc(p.uid) + '"') : esc(roleName(p.role))) + (whereText(p) ? " ― " + esc(whereText(p)) : "") + (p.uid === MP.hostUid ? ' <span class="mp-badge">HOST</span>' : "") + (p.offline ? ' <span class="mp-off">切断中</span>' : "") +
      (MP.isHost && p.uid !== MP.uid ? '<div style="margin:2px 0 4px 14px"><button data-pass="' + esc(p.uid) + '">ホストを渡す</button> <button data-kick="' + esc(p.uid) + '">外す</button></div>' : "") + "</div>";
  }).join("") || "―";
  if (el._html !== mh && !(el.contains(document.activeElement) && document.activeElement.matches("[data-role-of]"))) { el._html = mh; el.innerHTML = mh; }   // ロールを選んでいる最中は、手を離した後に描き直す
  var ci = $("#mpConnInfo");
  if (ci && MP.active) {
    ci.innerHTML = "ルーム <b>" + esc(MP.code || "") + "</b> / " + (MP.transport ? MP.transport.kind : "") + " / あなた: " + esc(MP.name) + "（" + esc(roleName(MP.role)) + "）" + (MP.isHost ? " / ホスト" : "")
      + (MP.snapErr ? '<div class="mp-off">同期エラー: ' + esc(MP.snapErr) + "</div>" : "");
  }
  var db = $("#mpDissolve"); if (db) { db.hidden = !MP.isHost; db.disabled = false; }
}
/* ホストは、画面に出す件数より 20 件以上多くなったら古い方を部屋から消す */
function trimLog(path, v, keep) {
  if (!MP.isHost || !MP.transport || !MP.transport.trim || !v) return;
  var ks = Object.keys(v); if (ks.length < keep + 20) return;
  ks.sort(function (a, b) { return ((v[a] && v[a].at) || 0) - ((v[b] && v[b].at) || 0) || (a < b ? -1 : 1); });
  MP.transport.trim(path, ks.slice(0, ks.length - keep)).catch(function () {});
}
/* 部屋が使われている印(1 分ごと) */
function touchRoom() {
  if (!MP.active || !MP.transport || !MP.transport.touch || Date.now() - (MP.lastTouch || 0) < ALIVE_MS) return;
  MP.lastTouch = Date.now(); if (MP.code) mineSet(MP.code, Date.now());
  MP.transport.touch().catch(function (e) { console.warn("[MP] touchRoom failed:", e); });
}
/* このブラウザで入った部屋のうち、10 分以上ここから触っていない物を調べ、使われていなければ消す */
var sweeping = false;
async function sweepMine(tr) {
  if (sweeping || !tr || !tr.sweep) return; sweeping = true;
  try {
    var d = mineRead(), now = Date.now();
    var codes = Object.keys(d).filter(function (c) { return c !== MP.code && now - (d[c] || 0) >= ROOM_IDLE_MS; });
    if (!codes.length) return;
    var res = await tr.sweep(codes);
    codes.forEach(function (c) { var r = res[c]; if (r === "gone" || r === "removed" || (r === "alive" && now - (d[c] || 0) >= ROOM_TTL_MS)) mineSet(c, null); });
  } catch (e) { console.warn("[MP] 古い部屋の片付けに失敗:", e); }
  finally { sweeping = false; }
}
/* 同じブラウザのローカルの部屋: ホストがいなくなって 10 分たった部屋の中身を localStorage から消す */
function purgeLocalRooms() {
  try {
    var dir = {}; try { dir = JSON.parse(localStorage.getItem("pps-mp-dir-v1") || "{}") || {}; } catch (e) {}
    var now = Date.now(), ss = sessGet(), keep = ss && ss.trans === "local" ? ss.code : null, chg = false;
    Object.keys(dir).forEach(function (c) { if (c !== keep && now - ((dir[c] && dir[c].updatedAt) || 0) >= ROOM_IDLE_MS) { delete dir[c]; chg = true; } });
    if (chg) localStorage.setItem("pps-mp-dir-v1", JSON.stringify(dir));
    var dead = [];
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf("pps-mp-store-") === 0) { var c = k.slice(13); if (c !== keep && !dir[c]) dead.push(k); } }
    dead.forEach(function (k) { localStorage.removeItem(k); });
  } catch (e) {}
}
function renderOplog(v) {
  var el = $("#mpOplog"); if (!el) return;
  trimLog("oplog", v, OPLOG_KEEP);
  var arr = Object.values(v || {}).sort(function (a, b) { return (a.at || 0) - (b.at || 0); }).slice(-OPLOG_KEEP);
  el.innerHTML = arr.map(function (e) { return '<div><span class="lt">' + esc(e.simt != null ? clockOf(e.simt) : wallClock(e.at)) + "</span> " + esc(e.name || "") + ": " + esc(e.text || "") + "</div>"; }).join("") || '<div class="lt">―</div>';
  el.scrollTop = el.scrollHeight;
}
function renderChat(v) {
  var el = $("#mpChatLog"); if (!el) return;
  trimLog("chat", v, CHAT_KEEP);
  var arr = Object.values(v || {}).sort(function (a, b) { return (a.at || 0) - (b.at || 0); }).slice(-CHAT_KEEP);
  el.innerHTML = arr.map(function (e) {
    var pc = e.uid && MP.players && MP.players[e.uid], avc = pc ? avHTML(pc, 16) : null;
    return '<div>' + (avc ? avc + " " : "") + '<span class="cn">' + esc(e.name || "") + "</span> " + (e.stamp ? '<span class="mp-stamp">' + esc(e.text || "") + "</span>" : esc(e.text || "")) + "</div>";
  }).join("") || '<div style="color:#8fa383">―</div>';
  el.scrollTop = el.scrollHeight;
}
var noteTimer = null, noteDirty = false, noteLast = null;
function flushNote() {
  if (noteTimer) { clearTimeout(noteTimer); noteTimer = null; }
  if (!noteDirty) return;
  noteDirty = false;
  if (!MP.transport || MP.role === "observer") return;
  var ta = $("#mpNote"); if (!ta) return;
  Promise.resolve(MP.transport.setNote({ text: String(ta.value || "").slice(0, 2000), by: safeName(MP.name, "プレイヤー"), at: Date.now() })).catch(function (e) {
    reportNetErr(L("引き継ぎメモの保存に失敗", "Failed to save note"), e, true);
  });
}
function renderNote(v) {
  var ta = $("#mpNote"); if (!ta) return;
  if (v) noteLast = v;
  // 自分の未送信の編集がある間は、届いたメモで欄を上書きしない(編集中の内容が消えるのを防ぐ)
  if (v && document.activeElement !== ta && !noteDirty) ta.value = v.text || "";
  var meta = $("#mpNoteMeta");
  if (meta) meta.textContent = v && v.by ? "最終更新: " + v.by + " " + wallClock(v.at) : "";
}
function renderAckList(snap) {
  var el = $("#mpAckList"); if (!el || !snap) return;
  var by = snap.ackedBy || {}, ids = Object.keys(by);
  el.innerHTML = ids.length ? ids.map(function (id) { return "<div>" + esc(id) + " ― 確認: " + esc(by[id].name || "") + "（" + clockOf(by[id].t) + "）</div>"; }).join("") : "―";
}
function sendChat(text, stamp) {
  if (!MP.transport || !text) return;
  if (MP.role === "observer") return;
  var msg = String(text).replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 200);
  if (!msg) return;
  Promise.resolve(MP.transport.pushChat({ uid: MP.uid, name: safeName(MP.name, "プレイヤー"), text: msg, stamp: !!stamp, at: Date.now() })).catch(function (e) {
    reportNetErr(L("チャットの送信に失敗", "Failed to send chat"), e, true);
  });
}

/* ---------- カーソル共有 ---------- */
var cursorEls = {}, cursorSend = { last: 0, sig: "", pending: null, legacy: 0 };
var CURSOR_KEEP_MS = 3000;   // 動かしていなくても、この間隔で送り直す
var CURSOR_GONE_MS = 10000;  // これだけ届かないと消す
/* 届いた時刻は自分の時計で控える。相手の時計と比べると、パソコンの時計のずれで出たり消えたりする */
var cursorSeen = {};
function noteCursors() {
  var now = performance.now();
  Object.keys(MP.cursors).forEach(function (u) { var c = MP.cursors[u] || {}, q = cursorSeen[u]; if (!q || q.at !== c.at) cursorSeen[u] = { at: c.at, t: now }; });
  Object.keys(cursorSeen).forEach(function (u) { if (!MP.cursors[u]) delete cursorSeen[u]; });
}
function clearCursorEls() { Object.keys(cursorEls).forEach(function (k) { cursorEls[k].el.remove(); }); cursorEls = {}; }
/* だれがどのタブを見ているか(2026-12-26 ユーザーの指示)。カーソルと一緒に届く view から求め、引き出しの一覧とタブに出す */
function viewOf(p) {
  if (!p || p.offline || (p.pg && p.pg !== myPage())) return "";
  if (p.uid === MP.uid) return curView().split(":")[0];
  return String((MP.cursors[p.uid] || {}).view || "").split(":")[0];
}
function tabKey(t) { return t.dataset.view || t.dataset.xview || t.id; }
function whereText(p) {
  if (p.offline) return "";
  if (p.pg && p.pg !== myPage()) return p.pg === "menu" ? L("メニュー", "MENU") : PLANT_NAME[p.pg] ? plantLabel(p.pg).split(" ")[0] : "";
  var v = viewOf(p), t = v ? $$(".dcs-tab").filter(function (x) { return tabKey(x) === v; })[0] : null;
  var b = t ? secBtn(p) : null;
  return t ? t.textContent.trim() + (b ? " " + b.textContent.trim() : "") : "";
}
/* 系統盤の中のどこか(全体監視・配管操作の区画)。view の「:」の後は、上の帯で選んでいるボタンの番号(2026-12-27 ユーザーの指示) */
function secBtn(p) {
  var bar = document.getElementById("sysBar"); if (!bar || !viewOf(p)) return null;
  var w = p.uid === MP.uid ? curView() : String((MP.cursors[p.uid] || {}).view || ""), n = /:([0-9.]+)$/.exec(w);
  return n ? $$("button", bar)[+n[1].split(".").pop()] || null : null;
}
var whereSig = "";
function drawWhere() {
  var on = MP.active && MP.phase === "playing", by = {};
  var ps = on ? Object.values(MP.players).filter(function (p) { return p.uid !== MP.uid; }) : [];
  var sig = on ? ps.map(function (p) { return [p.uid, p.name, p.color, String((MP.cursors[p.uid] || {}).view || ""), p.pg, p.offline].join(","); }).join("/") + "@" + curView() : "";
  if (sig === whereSig) return;
  whereSig = sig;
  var bs = [];
  ps.forEach(function (p) {
    var v = viewOf(p), b = secBtn(p); if (v) (by[v] = by[v] || []).push(p);
    if (b) bs.push([b, p]);
  });
  $$(".dcs-tab,#sysBar button").forEach(function (t) {
    var l = t.closest("#sysBar") ? bs.filter(function (x) { return x[0] === t; }).map(function (x) { return x[1]; }) : by[tabKey(t)] || [];
    var w = t.querySelector(".mp-who");
    if (!w) { if (!l.length) return; w = document.createElement("span"); w.className = "mp-who"; w.setAttribute("aria-hidden", "true"); t.appendChild(w); }
    /* 文字は data-n から CSS で描く(タブの名前の文字に混ざらないように) */
    w.innerHTML = l.map(function (p) { return '<i data-n="' + esc((p.name || "?").slice(0, 1)) + '" style="background:' + esc(safeColor(p.color, "#888888")) + '"></i>'; }).join("");
  });
  renderMembers();
}
/* いま見ている画面: 選んでいるタブと、系統盤ならその中の区画。違う画面にいる人のカーソルは出さない(2026-12-26 ユーザーの指示) */
function curView() {
  var t = $(".dcs-tab.sel,.dcs-tab.on"), v = t ? t.dataset.view || t.dataset.xview || t.id : "main", bar = document.getElementById("sysBar");
  if (bar && bar.offsetWidth) v += ":" + $$("button", bar).map(function (b, i) { return b.offsetWidth && (b.classList.contains("sel") || b.classList.contains("on") || b.getAttribute("aria-pressed") === "true") ? i : ""; }).filter(String).join(".");
  return v.slice(0, 16);
}
/* カーソルは「指している部品」と「その部品の中の位置(0〜1)」で送る(2026-12-11)。
 * 部品は、いちばん近い id のある親からの子の番号と名前の並び("id|2.div|0.span")。
 * 盤の DOM はどの画面の大きさ・言語でも同じなので、受け取った側で同じ部品が見つかり、
 * 画面の大きさや縦横比が違っても同じ計器の上に出る。見つからない・見えない時は盤の割合(x,y)。 */
function anchorOf(target, clientX, clientY) {
  var app = boardEl(); if (!target || !app || !app.contains(target)) return null;
  /* 系統盤の図(.mm)は、窓の縦横比で両脇の空きが変わるので、画面でなく図そのものに付ける(2026-12-27)。
   * 動く物(指針・目盛の印・図の中の部品)や、値で幅が変わる文字には付けない。付けると、手を動かしていなくてもカーソルが動く */
  var el = target.closest(".pps-hit,button") || target;
  while (el.ownerSVGElement) el = el.ownerSVGElement;
  /* 計器と計器の間の地の上では、いちばん近い計器・ボタンに付ける。盤の並びは画面の縦横比で変わるので、欄の割合では別の所を指す */
  if (!el.closest(".b4m,.mm,.azbox,#tripBox,.dcs-top,#sysBar")) {
    var near = null, best = 1e9;
    $$("#views.b4 .b4p .b4m,#views.b4 .azbox button,#views.b4 #tripBox button,#views .mm,#views .pp-console .ma,#views .pp-console button,#views .pp-console .lcdrec,#views .pp-console .win,#views .pp-console canvas,#views .pp-console svg").forEach(function (m) {
      var q = m.getBoundingClientRect(); if (!q.width || !q.height) return;
      var dx = Math.max(q.left - clientX, 0, clientX - q.right), dy = Math.max(q.top - clientY, 0, clientY - q.bottom), d = dx * dx + dy * dy;
      if (d < best) { best = d; near = m; }
    });
    if (near) el = near;
  }
  for (var tries = 0; el && el !== app && tries < 12; tries++) {
    var r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if (el.classList.contains("pps-hit") || r.width >= 24 && r.height >= 14 && (el.tagName === "BUTTON" || el.classList.contains("mm") || (cs.display !== "inline" && cs.position !== "absolute"))) {
      var segs = [], e = el;
      while (e && e !== document.body && !e.id) {
        var par = e.parentElement; if (!par) return null;
        segs.unshift(Array.prototype.indexOf.call(par.children, e) + "." + e.tagName.toLowerCase());
        e = par;
      }
      if (e && e.id && e.id !== "mpCursors") {
        var a = e.id + (segs.length ? "|" + segs.join("|") : "");
        if (a.length <= 200) return { a: a, ax: Math.min(1, Math.max(0, (clientX - r.left) / r.width)), ay: Math.min(1, Math.max(0, (clientY - r.top) / r.height)) };
      }
    }
    el = el.parentElement;
  }
  return null;
}
function resolveAnchor(a) {
  if (typeof a !== "string" || !a) return null;
  var parts = a.split("|"), el = document.getElementById(parts[0]);
  for (var i = 1; el && i < parts.length; i++) {
    var m = /^(\d+)\.([a-z0-9-]+)$/.exec(parts[i]); if (!m) return null;
    el = el.children[+m[1]];
    if (!el || el.tagName.toLowerCase() !== m[2]) return null;
  }
  return el || null;
}
function cursorLoop() {
  var layer = $("#mpCursors"), app = boardEl();
  if (layer && app && MP.active) {
    var aw = app.clientWidth || 1280, ah = app.clientHeight || 800;
    var lr = layer.getBoundingClientRect(), sc = (lr.width / (layer.offsetWidth || 1)) || 1;
    var seen = {}, here = curView();
    Object.keys(MP.cursors || {}).forEach(function (uid) {
      if (uid === MP.uid || !SAFE_UID_RE.test(uid)) return;
      var c = MP.cursors[uid]; if (!c || !c.active) return;
      var p = MP.players[uid]; if (!p || p.offline) return;
      if (!cursorSeen[uid] || performance.now() - cursorSeen[uid].t > CURSOR_GONE_MS) return;
      if (c.view !== here) return;
      var cx = Number(c.x), cy = Number(c.y);
      if (!isFinite(cx) || !isFinite(cy)) return;
      cx = Math.min(1, Math.max(0, cx)); cy = Math.min(1, Math.max(0, cy));
      var ntx = cx * aw, nty = cy * ah, onPart = false;
      var ael = c.a ? resolveAnchor(c.a) : null;
      if (ael && app.contains(ael)) {
        var r = ael.getBoundingClientRect(), ax = Number(c.ax), ay = Number(c.ay);
        if (r.width > 0 && r.height > 0 && isFinite(ax) && isFinite(ay)) {
          ntx = (r.left + Math.min(1, Math.max(0, ax)) * r.width - lr.left) / sc;
          nty = (r.top + Math.min(1, Math.max(0, ay)) * r.height - lr.top) / sc;
          onPart = true;
        }
      }
      /* 拡大して巻き取ったため、指している部品が上部の帯の下に隠れている時は出さない(帯の上に出ると別の物を指して見える) */
      var hidden = false, V = window.PPSViewport;
      if (onPart && V && V.contentTop && !(ael.closest && ael.closest(".dcs-top"))) { var ct = V.contentTop(); if (ct > 0 && nty < ct) hidden = true; }
      var col = safeColor(c.color, safeColor(p.color, "#888888"));
      seen[uid] = 1;
      var rec = cursorEls[uid];
      if (rec && c.a && !onPart) { ntx = rec.tx; nty = rec.ty; }   // 部品が一瞬見つからない時は、その場に置く(盤の割合の位置へ飛ばさない)
      if (!rec) {
        var el = document.createElement("div"); el.className = "mp-cur";
        el.innerHTML = '<svg width="20" height="26" viewBox="0 0 20 26"><path d="M2 1 L18 12 L10.5 13.5 L14 22 L10.5 24 L7 16 L2.5 20 Z" fill="' + esc(col) + '" stroke="#101216" stroke-width="1.4"/></svg>' +
          '<span class="mp-cur-tag"><i style="background:' + esc(col) + '">' + esc((c.name || "?").slice(0, 1)) + "</i>" + esc(c.name || "") + '</span>';
        layer.appendChild(el);
        rec = cursorEls[uid] = { el: el, x: ntx, y: nty, tx: ntx, ty: nty, at: c.at, t: performance.now() };
      }
      /* 新しい位置へなめらかに寄せる(届く間隔がばらついても、速さが急に変わらない)。
       * 自分の画面の巻き取り・大きさの変化では、部品に付いたまま動く(追いかけない) */
      var now = performance.now(), k = 1 - Math.exp(-Math.min(200, now - rec.t) / 70); rec.t = now;
      if (c.at !== rec.at) rec.at = c.at;
      else { rec.x += ntx - rec.tx; rec.y += nty - rec.ty; }
      rec.tx = ntx; rec.ty = nty;
      rec.x += (ntx - rec.x) * k; rec.y += (nty - rec.y) * k;
      rec.el.style.display = hidden ? "none" : "";
      rec.el.style.transform = "translate(" + rec.x.toFixed(1) + "px," + rec.y.toFixed(1) + "px) scale(" + (1 / sc).toFixed(4) + ")";   // 盤を拡大しても矢印・名札は画面の上で同じ大きさ
    });
    Object.keys(cursorEls).forEach(function (uid) { if (!seen[uid]) { cursorEls[uid].el.remove(); delete cursorEls[uid]; } });
  }
  requestAnimationFrame(cursorLoop);
}
function writeMyCursor(data) {
  if (cursorSend.legacy > Date.now()) { delete data.a; delete data.ax; delete data.ay; }
  var mt = manText(); if (mt) { data.active = false; data.a = mt; delete data.ax; delete data.ay; }   // チェックの頼みが返ってくるまでは、頼みを優先する
  return MP.transport.writeCursor(data).catch(function (err) {
    /* Firebase の規則がまだ新しい項目(a・ax・ay)を許していない時は、前の送り方(盤の割合)に戻す */
    var m = String((err && (err.code || err.message)) || "");
    if (data.a && /permission/i.test(m)) { cursorSend.legacy = Date.now() + 5000; cursorSend.sig = "";   // 部屋に入った直後などに一度断られただけのことがあるので、5 秒たったら部品で送り直す
      console.warn("[MP] カーソルの部品の情報は規則で断られた。盤の割合だけで送る"); }
  });
}
function setupCursorSend() {
  var app = boardEl(); if (!app) return;
  app.addEventListener("pointermove", function (e) {
    if (!MP.active || MP.phase !== "playing") return;
    cursorSend.pending = { cx: e.clientX, cy: e.clientY };
  });
  app.addEventListener("pointerleave", gone);
  document.addEventListener("visibilitychange", function () { if (document.hidden) gone(); });   // 裏に回ると送る間隔がまばらになり、出たり消えたりする
  function gone() {
    if (!MP.active || !MP.transport || !cursorSend.pending) return;
    cursorSend.pending = null;
    writeMyCursor({ x: 0, y: 0, active: false, name: MP.name, color: myColor(), view: curView(), at: Date.now() });
    cursorSend.sig = "";
  }
  /* 指している物は送る時に決め直す(盤を巻き取った・タブを替えた時も、指先の下の部品になる)。
   * 動いていなくても CURSOR_KEEP_MS ごとに送り直す(相手の画面で消えないように) */
  var vSent = "", vAt = 0;
  setInterval(function () {   // タブを替えたら、手を動かしていなくても知らせる
    drawWhere();
    if (!MP.active || !MP.transport || MP.phase !== "playing") { vSent = ""; return; }
    var v = curView(), k = MP.code + v, now = Date.now();
    if (k === vSent && now - vAt < 15000) return;
    vSent = k; vAt = now;
    if (cursorSend.pending) { cursorSend.sig = ""; return; }
    writeMyCursor({ x: 0, y: 0, active: false, name: MP.name, color: myColor(), view: v, at: now });
  }, 400);
  setInterval(function () {
    if (!MP.active || !MP.transport || MP.phase !== "playing" || !cursorSend.pending) return;
    var p = cursorSend.pending, now = Date.now();
    if (now - cursorSend.last < CURSOR_MS) return;
    var rect = app.getBoundingClientRect(); if (!rect.width) return;
    var x = Math.min(1, Math.max(0, (p.cx - rect.left) / rect.width)), y = Math.min(1, Math.max(0, (p.cy - rect.top) / rect.height));
    var under = document.elementFromPoint(p.cx, p.cy), view = curView();
    if (under && under.closest(".w7,.w7menu,#mpDrawer,#mpRoot")) {   // 自分だけの窓(マニュアル・設定)の上にいる間は出さない
      if (cursorSend.sig !== "off") { cursorSend.sig = "off"; cursorSend.last = now; writeMyCursor({ x: 0, y: 0, active: false, name: MP.name, color: myColor(), view: view, at: now }); }
      return;
    }
    var an = cursorSend.legacy > now ? null : anchorOf(under, p.cx, p.cy);
    var sig = x.toFixed(3) + "," + y.toFixed(3) + "," + view + (an ? "," + an.a + "," + an.ax.toFixed(3) + "," + an.ay.toFixed(3) : "");
    if (sig === cursorSend.sig && now - cursorSend.last < CURSOR_KEEP_MS) return;
    cursorSend.sig = sig; cursorSend.last = now;
    var data = { x: x, y: y, active: true, name: MP.name, color: myColor(), view: view, style: document.body.dataset.style || "c", at: now };
    if (an) { data.a = an.a; data.ax = +an.ax.toFixed(4); data.ay = +an.ay.toFixed(4); }
    writeMyCursor(data);
  }, 50);
}

/* ---------- 役割グレーアウト / ゲスト操作の横取り ---------- */
function lockEl(el, allowed) { if (el) el.classList.toggle("mp-lock", !allowed); }
function clearLocks() { $$(".mp-lock").forEach(function (el) { el.classList.remove("mp-lock"); }); }
function applyRoleLocks() {
  if (!MP.active || MP.phase !== "playing") return;
  if (plantHooks()) return;   // 2・3・8〜10号機は薄くしない(押すと「権限外」の帯を出し、何も起こさない)
  $$("[data-act]").forEach(function (el) { lockEl(el, canIDo({ kind: "act", act: el.dataset.act })); });
  $$("[data-pump]").forEach(function (el) { lockEl(el, canIDo({ kind: "pump" })); });
  $$("[data-ackone]").forEach(function (el) { lockEl(el, canIDo({ kind: "ack" })); });
  $$("[data-scale]").forEach(function (el) { lockEl(el, canIDo({ kind: "scale" })); });
  $$("[data-ic]").forEach(function (el) { lockEl(el, canIDo({ kind: "ic" })); });
  $$("[data-fpact]").forEach(function (el) {
    var a = el.dataset.fpact;
    if (a === "__pon" || a === "__poff") lockEl(el, canIDo({ kind: "pump" }));
    else if (a === "ack" || a === "ack-all") lockEl(el, canIDo({ kind: "ackall" }));
    else lockEl(el, canIDo({ kind: "act", act: a }));
  });
}
var denyUntil = 0, denyTimer = null;   // 権限外の知らせは 6 秒出す。毎秒の見回り(housekeeping)に途中で消させない
function denyNote() { mpNote("その操作は " + roleName(MP.role) + " の権限外です"); }
function mpNote(s) {
  var b = $("#mpBanner"); if (!b) return;
  b.textContent = s;
  b.classList.add("act"); denyUntil = Date.now() + 6000;
  clearTimeout(denyTimer); denyTimer = setTimeout(function () { denyUntil = 0; if (!MP.hostOfflineShow) b.classList.remove("act"); }, 6000);
}
/* 2・3・8〜10号機: 盤のボタンの押す・離す・クリックをホストへ送る。ホストは自分の操作の記録と、役割の確かめだけ */
function setupPlantIntercept(ph) {
  var down = null;
  // 設定器(下げ・上げ): 押し始めと長押しの繰り返しを、参加者の側で数えて 1 目ずつ送る(2026-12-27。離した知らせが遅れて届くと、ホストの盤で押しっぱなしになり行き過ぎた)
  var rep = 0;
  function spSend(el, ev, q) { var c = ph.cmdFor(el, ev, 1); if (!c || !canIDo(c)) return false; if (q) c.q = 1; c.uid = MP.uid; sendActionSafe(c); return true; }
  function spStop() { clearTimeout(rep); rep = 0; }
  function spDown(el) {
    spStop(); if (el.disabled || !spSend(el, "tap")) return;
    rep = setTimeout(function again() { if (!MP.active || MP.isHost || !spSend(el, "click", 1)) { rep = 0; return; } rep = setTimeout(again, 100); }, 450);
  }
  function lostDown() { if (!down || MP.isHost || !MP.active || !MP.transport) return; var c = ph.cmdFor(down, "pc", 0); down = null; if (c) { c.uid = MP.uid; sendActionSafe(c); } }   // 押したまま別の窓へ移った時も、離したことにする
  addEventListener("blur", lostDown);
  addEventListener("blur", spStop); document.addEventListener("visibilitychange", function () { if (document.hidden) spStop(); });
  var MAP = { pointerdown: "pd", pointerup: "pu", pointercancel: "pc", pointerleave: "pl", click: "click" };
  function on(type, e) {
    if (!MP.active || MP.phase !== "playing" || !MP.transport) return;
    if (type === "pointerleave") { if (!down || e.target !== down) return; }
    else if ((type === "pointerdown" || type === "pointerup") && e.button > 0) return;   // 右・中のボタンは送らない
    var el = type === "pointerleave" ? down : ph.control(e.target);
    if (!el) return;
    if (MP.isHost) {
      if (!e.isTrusted) return;   // ゲストの操作をホストの画面で起こした物など
      var cmdH = ph.cmdFor(el, "click", 1);
      if (!cmdH) return;
      if (!canIDo(cmdH)) { e.preventDefault(); e.stopPropagation(); if (type === "click") denyNote(); return; }
      if (type === "click") { oplog(MP.name, describeCmd(cmdH), cmdH); if (ph.noteAckEl) ph.noteAckEl(el, MP.name); }
      return;
    }
    // 制御棒の切替スイッチのつまみ: 参加者の画面で、ドラッグで回す。端へ入った・戻ったを、部品(js/ctlsw.js)が名前の所の押す・離すとして起こすので、それをホストへ送る
    if (e.isTrusted && el.matches(".pps-sel.spring>:is(.kl,.kr)") && !(type === "click" && !e.detail)) {
      if (type === "pointerdown" && !canIDo(ph.cmdFor(el, "click", 1))) { e.preventDefault(); e.stopPropagation(); denyNote(); return; }
      if (type === "click") { e.preventDefault(); e.stopPropagation(); } else el.parentNode.__mp = function () { return MP.active && !MP.isHost && MP.phase === "playing"; };
      return;
    }
    e.stopPropagation();
    if (type === "click") e.preventDefault();
    if (el.closest(".ma-sp") && !(type === "click" && !e.detail)) {   // キーボードで押した時(detail 0)は、下でふつうの click として送る
      if (type === "pointerdown") { down = el; spDown(el); } else { if (type !== "click") down = null; else if (!canIDo(ph.cmdFor(el, "click", 1))) denyNote(); spStop(); }
      return;
    }
    var cmd = ph.cmdFor(el, MAP[type], e.detail);
    if (!cmd) return;
    if (type === "pointerdown") down = el;
    if (type === "pointerup" || type === "pointercancel" || type === "pointerleave") down = null;
    if (!canIDo(cmd)) { if (type === "click") denyNote(); return; }
    cmd.uid = MP.uid; sendActionSafe(cmd);
  }
  Object.keys(MAP).forEach(function (type) { document.addEventListener(type, function (e) { on(type, e); }, true); });
}
function setupIntercept() {
  var ph = plantHooks();
  if (ph) { setupPlantIntercept(ph); return; }
  document.addEventListener("click", function (e) {
    if (!MP.active || MP.isHost || MP.phase !== "playing") return;
    if (e.target.closest && e.target.closest("#mpRoot")) return;
    if (e.defaultPrevented) return;   // 押している間だけ動く弁・制御棒は、js/app.js が押した時・離した時に送ってある
    if (e.isTrusted && e.detail && e.target.closest && e.target.closest(".ma-sp [data-act]")) { e.preventDefault(); e.stopPropagation(); return; }   // 設定器は押した瞬間に送ってある(js/mastation.js)。離した時の click でもう 1 回送ると、2 倍動く(2026-12-27)
    var cmd = null, t = e.target;
    var pb = t.closest && t.closest("[data-pump]");
    var ao = t.closest && t.closest("[data-ackone]");
    var fb = t.closest && t.closest("[data-fpact]");
    var ab = t.closest && t.closest("[data-act]");
    if (ab && ab.dataset.act === "alm-test") return;   // 警報試験は、ほかの号機と同じで人ごと(自分の画面の窓と音だけ)
    var sc = t.closest && t.closest("[data-scale]");
    var ic = t.closest && t.closest("[data-ic]");
    if (pb) cmd = { kind: "pump", idx: +pb.dataset.pump, on: pb.dataset.pumact === "on" };
    else if (ao) cmd = { kind: "ack", id: ao.dataset.ackone };
    else if (fb) {
      var a = fb.dataset.fpact;
      if (a === "__pon" || a === "__poff") {
        var mt = /MCP-(\d+)/.exec(($("#fpTitle") || {}).textContent || "");
        if (mt) cmd = { kind: "pump", idx: +mt[1] - 1, on: a === "__pon" };
      } else if (a === "ack" || a === "ack-all") cmd = { kind: "ackall" };
      else cmd = { kind: "act", act: a };
    }
    else if (ab) cmd = (ab.dataset.act === "ack" || ab.dataset.act === "ack-all") ? { kind: "ackall" } : { kind: "act", act: ab.dataset.act };
    else if (sc) cmd = { kind: "scale", value: parseFloat(sc.dataset.scale) };
    else if (ic) cmd = { kind: "ic", ic: ic.dataset.ic };
    if (!cmd) return;
    e.preventDefault(); e.stopPropagation();
    if (canIDo(cmd)) { if (cmd.kind === "scale") { MP.scaleHold = { v: cmd.value, till: Date.now() + 3000 }; $$("[data-scale]").forEach(function (b) { b.classList.toggle("sel", b === sc); }); } cmd.uid = MP.uid; if (ab && ab.__rep) cmd.q = 1; sendActionSafe(cmd); }
    else denyNote();
  }, true);
}

/* ---------- ハウスキーピング ---------- */
function housekeeping() {
  if (!MP.active) return;
  touchRoom();
  var offline = false;
  if (MP.isHost && MP.holdBy) { var hp = MP.players[MP.holdBy.uid]; if (!hp || hp.offline || rolesOf(MP.holdBy.end).indexOf(hp.role) < 0) { var hh = hooks(); if (hh) hh.execCommand(MP.holdBy.end, { name: "" }); MP.holdBy = null; } }
  if (!MP.isHost && MP.phase === "playing") {
    if (MP.hostOfflineFlag) offline = true;
    if (MP.transport && MP.transport.kind === "local" && MP.transport.isHostAlive && !MP.transport.isHostAlive()) offline = true;
    var host = MP.players[MP.hostUid];
    if (host && host.offline) offline = true;
  }
  MP.hostOfflineShow = offline;
  var b = $("#mpBanner");
  if (b && (offline || Date.now() >= denyUntil)) { if (offline) b.textContent = "ホスト切断 — 再接続待ち"; b.classList.toggle("act", offline); }
  applyRoleLocks();
  if (MP.isHost && MP.phase === "playing" && MP.lastSnap) renderAckList(MP.lastSnap);
  checkTakeover();
}

/* ---------- 初期化 ---------- */
/* ロビー(号機の画面・メニューの両方)と、終わりの窓・盤を離れる窓 */
function bindRoomUI() {
  $("#mpStart").addEventListener("click", startRun);
  $("#mpGoBoard").addEventListener("click", function () { go(plantUrl(roomPlant())); });
  $("#mpToMenu").addEventListener("click", function () { go(menuUrl()); });
  $("#mpPlantSel").addEventListener("change", function () {
    if (!MP.isHost || !MP.transport || MP.roomPhase === "playing") return;
    var np = $("#mpPlantSel").value; if (MP.roomState) MP.roomState.ic = null; MP.transport.updateRoomState({ plant: np, ic: icOf(np) }).catch(function (e) { setErr("#mpLobbyErr", String(e && e.message || e)); });
  });
  $("#mpIc").addEventListener("change", function () { MP.ic = $("#mpIc").value; if (MP.isHost && MP.transport) MP.transport.updateRoomState({ ic: MP.ic }); });
  $("#mpLeaveLobby").addEventListener("click", doLeave);
  $("#mpDissolveLobby").addEventListener("click", doDissolve);
  $("#mpEndedClose").addEventListener("click", function () { $("#mpEnded").classList.remove("act"); });
  // ほかの人のロールを替える(ホスト。ロビーの枠と、盤の上の引き出しの一覧)
  document.addEventListener("change", function (e) {
    var s = e.target.closest && e.target.closest("[data-role-of]"); if (!s) return;
    setErr("#mpLobbyErr", ""); roleGive(s.dataset.roleOf, s.value); s.blur();
  });
  document.addEventListener("focusout", function (e) { if (e.target.matches && e.target.matches("[data-role-of]")) setTimeout(function () { renderLobby(); renderMembers(); }, 0); });
  // ホストを渡す・外す(ロビーの枠と、盤の上の引き出しの一覧)
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-pass],[data-kick]");
    if (!b || !(b.closest("#mpSlots") || b.closest("#mpMembers"))) return;
    if (b.dataset.pass) passHost(b.dataset.pass); else kickPlayer(b.dataset.kick);
  });
  // ホストが運転中に「メニュー」を押した: 全員でロビーに戻る/ホストを渡してメニューへ/やめる
  var away = $("#mpAway");
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("#menuBtn");
    if (!b || !MP.active) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!MP.isHost || MP.phase !== "playing") { go(menuUrl()); return; }
    var c = pickHost(true), cn = c && MP.players[c] ? safeName(MP.players[c].name) : "";
    $("#mpAwayTtl").textContent = L("盤を離れる", "LEAVE THE BOARD");
    $("#mpAwayMsg").textContent = L("ホストが盤を離れると、この号機の計算が止まります。", "The unit stops if the host leaves the board. ") +
      (c ? L("ホストを渡すと " + cn + " がホストになり、運転を続けたままメニューへ移ります。", "Pass host: " + cn + " becomes host and the run continues; you go to the menu.")
         : L("この号機の画面にほかの人がいないので、ホストは渡せません。", "No one else is on this unit, so the host role cannot be passed."));
    $("#mpAwayLobby").textContent = L("全員でロビーへ", "ALL TO LOBBY");
    $("#mpAwayPass").textContent = L("ホストを渡す", "PASS HOST");
    $("#mpAwayCancel").textContent = L("キャンセル", "CANCEL");
    $("#mpAwayPass").disabled = !c;
    away.classList.add("act");
  }, true);
  $("#mpAwayCancel").addEventListener("click", function () { away.classList.remove("act"); });
  $("#mpAwayLobby").addEventListener("click", function () {
    away.classList.remove("act");
    flushSave();
    MP.transport.updateRoomState(lobbyState()).catch(function () {});   // 自分もほかの人も onPhase でメニューへ
  });
  $("#mpAwayPass").addEventListener("click", async function () {
    var c = pickHost(true); if (!c) return;
    away.classList.remove("act");
    flushSave();
    try { await MP.transport.setHost(c); } catch (e) {}
    go(menuUrl());
  });
}
function bindUI() {
  bindRoomUI();
  if (!MENU) {
    try { $("#mpName").value = localStorage.getItem("pps-mp-name") || ""; } catch (e) {}
    if (window.PPSProfile) $("#mpName").value = window.PPSProfile.get().name;
  }
  // プロフィールを変えたら、部屋の中でも自分と相手の画面にすぐ出す(players/<自分> を書き直す)
  window.addEventListener("pps-profile-change", function (ev) {
    var d = ev.detail || {};
    MP.name = safeName(d.name, "プレイヤー");
    var nin = $("#mpName"); if (nin && document.activeElement !== nin) nin.value = MP.name;
    if (!MP.active || !MP.transport || !MP.uid) return;
    var upd = { name: MP.name };
    if (window.PPSProfile && window.PPSProfile.validIcon(d.icon)) upd.icon = d.icon;
    if (MP.players[MP.uid]) { MP.players[MP.uid].name = upd.name; if (upd.icon) MP.players[MP.uid].icon = upd.icon; }
    MP.transport.updatePlayer(upd).catch(function () {});
    if (MP.isHost && MP.transport.syncPublicRoom) { try { var pr = MP.transport.syncPublicRoom({ hostName: MP.name, count: onlineCount(), phase: MP.phase }); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {} }
    try { renderLobby(); renderMembers(); } catch (e) {}
  });
  if (MENU) return;
  $("#mpEntryClose").addEventListener("click", function () { $("#mpEntry").classList.remove("act"); });
  // 窓の外(暗くした所)を押しても閉じる。部屋の中(ロビー)は、出る・解散のボタンで抜けるので閉じない
  ["#mpEntry", "#mpEnded"].forEach(function (id) {
    var ov = $(id), downOn = false; if (!ov) return;
    ov.addEventListener("pointerdown", function (e) { downOn = e.target === ov; });
    ov.addEventListener("click", function (e) { if (downOn && e.target === ov) ov.classList.remove("act"); downOn = false; });
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") ["#mpEntry", "#mpEnded"].forEach(function (id) { var ov = $(id); if (ov) ov.classList.remove("act"); }); });
  // 引き出し(接続中の窓)も、外を押すと閉じる。その押した操作は盤に伝えない。
  // 参加者の操作をホストの盤で起こした物(isTrusted が false)は数えない(前は、参加者が押すたびにホストの引き出しが閉じ、その操作も盤に届かなかった。2026-12-28)
  (function () { var swallow = false;
    document.addEventListener("pointerdown", function (e) { if (!e.isTrusted) return; swallow = false; var d = $("#mpDrawer"); if (!d || !d.classList.contains("act")) return;
      if (d.contains(e.target) || (e.target.closest && e.target.closest("#mpBtn"))) return; d.classList.remove("act"); swallow = true; e.preventDefault(); e.stopPropagation(); }, true);
    document.addEventListener("click", function (e) { if (swallow && e.isTrusted) { swallow = false; e.preventDefault(); e.stopPropagation(); } }, true);
  })();
  $("#mpCreate").addEventListener("click", doCreate);
  $("#mpJoin").addEventListener("click", function () { doJoin($("#mpCode").value); });
  var entryPubSeq = 0;
  $("#mpPubRefresh").addEventListener("click", async function () {
    var reqId = ++entryPubSeq;
    var list = $("#mpPubList"); list.innerHTML = '<div class="mp-mini">' + esc(L("取得中…", "Loading...")) + "</div>";
    try {
      var kind = $("#mpTrans").value === "local" ? "local" : "firebase";
      var t = makeTransport(kind);
      var rooms = await t.listPublic();
      if (reqId !== entryPubSeq) return;
      list.innerHTML = rooms.length ? "" : '<div class="mp-mini">' + esc(L("公開ルームはありません。", "No public rooms.")) + "</div>";
      rooms.forEach(function (r) {
        var d = document.createElement("div"); d.className = "mp-pub";
        d.innerHTML = "<span><b>" + esc(r.code) + "</b> " + esc(r.hostName) + "</span><span>" + r.count + "人 / " + (r.phase === "playing" ? "運転中" : "ロビー") + "</span>";
        d.addEventListener("click", function () { if (kind === "firebase") { MP.transport = t; MP.uid = t.uid; } doJoin(r.code); });
        list.appendChild(d);
      });
    } catch (e) {
      if (reqId !== entryPubSeq) return;
      list.innerHTML = '<div class="mp-mini">' + esc(L("取得に失敗しました: ", "Failed to fetch: ") + friendlyNetErr(e)) + "</div>";
    }
  });
  $("#mpLeave").addEventListener("click", doLeave);
  $("#mpDissolve").addEventListener("click", doDissolve);
  $("#mpChatSend").addEventListener("click", function () { var v = $("#mpChatIn").value.trim(); if (v) { sendChat(v, false); $("#mpChatIn").value = ""; } });
  $("#mpChatIn").addEventListener("keydown", function (e) { if (e.key === "Enter") $("#mpChatSend").click(); });
  $("#mpStamps").addEventListener("click", function (e) { var b = e.target.closest("[data-stamp]"); if (b) sendChat(b.dataset.stamp, true); });
  $("#mpNote").addEventListener("input", function () {
    if (MP.role === "observer" || !MP.transport) return;
    noteDirty = true;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(flushNote, 900);
  });
  $("#mpNote").addEventListener("blur", function () {
    var wasDirty = noteDirty;
    flushNote();
    // 未送信の編集が無ければ、欄を最新の受信内容に合わせる(他者の更新を取り込む)
    if (!wasDirty && noteLast) { var ta = $("#mpNote"); if (ta) ta.value = noteLast.text || ""; }
  });
  $("#mpDissolve").disabled = false;
}
function init() {
  buildUI(); bindUI();
  if (!MENU) { setupCursorSend(); setupIntercept(); }
  requestAnimationFrame(cursorLoop);
  setInterval(housekeeping, 1000); if (!MENU) recBind();
  window.PPSOpLog = function (cmd) {
    if (!MP.active || !MP.isHost || MP.phase !== "playing") return;
    var h = hooks();
    if (h && cmd.kind === "ack") h.noteAck(cmd.id, MP.name);
    else if (h && cmd.kind === "act" && (cmd.act === "ack" || cmd.act === "ack-all")) h.noteAckAll(MP.name);
    var d = describeCmd(cmd); if (d) oplog(MP.name, d, cmd);
  };
  // 言葉を替えたら、ロビーの文を描き直す
  new MutationObserver(function () { if (MP.active) { renderLobby(); renderMembers(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang", "data-plang"] });
  // メニュー(js/menu.js)から使う入口
  var pubFbTr = null;
  window.PPSMP = {
    create: function (opt) { return createRoomWith(opt || {}).catch(function (e) { MP.transport = null; throw e; }); },
    join: function (code, opt) { return joinRoomWith(code, opt || {}).catch(function (e) { MP.transport = null; throw e; }); },
    listPublic: function (trans) {
      if (trans === "local") return LocalTransport().listPublic();
      if (!pubFbTr) pubFbTr = FirebaseTransport();
      return pubFbTr.listPublic().catch(function (e) { pubFbTr = null; throw e; });
    },
    active: function () { return MP.active; },
    code: function () { return MP.code; },
    leave: doLeave, dissolve: doDissolve,
    // ゲストが系統盤など data-act を持たない所から操作した時(app.js の RbmkAct)。役割を見てホストへ送る
    // 手順書の確認の欄。部屋に入っている間は、ホストも参加者もここで受け持つ(true)
    sendCheck: function (doc, i, on) {
      if (!joining && !MP.active) return false;
      manPress(doc, i, on); return true;
    },
    sendAct: function (act, q) {   // q = 離した時など、ほかの人の画面で音を鳴らさず記録にも残さない物
      if (!MP.active || MP.isHost || MP.phase !== "playing" || !MP.transport) return false;
      var cmd = { kind: "act", act: String(act) };
      if (!canIDo(cmd)) { denyNote(); return true; }
      if (q) cmd.q = 1;
      cmd.uid = MP.uid; sendActionSafe(cmd); return true;
    },
    info: function () { return { active: MP.active, code: MP.code, isHost: MP.isHost, hostUid: MP.hostUid, uid: MP.uid, phase: MP.roomPhase, plant: MP.active ? roomPlant() : null, players: clone(MP.players) }; }
  };
  // メニューが裏で先読みしている枠(js/play-host.js)は、ルームへ戻らない。タブの覚え(sessionStorage)はメニューと同じ物なので、
  // 戻ると同じ人が 2 つになり、「運転開始」で移る時に、枠の古い「ロビー」の中身が部屋を上書きして運転が始まらなかった(2026-12-23)
  var held = false;
  try { held = window.parent !== window && !!window.parent.PPSPlayHost && window.parent.PPSPlayHost.isHeld(window); } catch (e) {}
  var resuming = !held && !!sessGet();
  if (resuming) {
    joining = true;   // 部屋へつなぎ直している間に付けたチェックは、つながってから送る
    Promise.resolve(resumeSession()).catch(function () {}).then(function () { joining = false; if (!MP.active) manReset(); });
  }
  purgeLocalRooms();
  // ルームに入っていない時: メニューで、前に入った部屋の後片付け(覚えている部屋がある時だけ Firebase を読む)
  if (!resuming && MENU) {
    var md = mineRead(), mnow = Date.now();
    if (Object.keys(md).some(function (c) { return mnow - (md[c] || 0) >= ROOM_IDLE_MS; })) {
      setTimeout(function () {
        if (MP.active) return;
        var tr = FirebaseTransport();
        tr.connect().then(function () { return sweepMine(tr); }).catch(function (e) { console.warn("[MP] 片付けのための接続に失敗:", e); });
      }, 3000);
    }
  }
  try {
    var qs = new URLSearchParams(location.search);
    var mp = resuming ? null : qs.get("mp");
    if (mp && !MENU) {
      var trans = qs.get("trans");
      if (trans === "firebase" || trans === "local") $("#mpTrans").value = trans;
      if (qs.get("pub") === "1") $("#mpPublic").checked = true;
      var codeQ = (qs.get("code") || "").trim();
      if (/^\d{4}$/.test(codeQ)) $("#mpCode").value = codeQ;
      $("#mpEntry").classList.add("act");
      if (qs.get("auto") === "1") {
        if (mp === "create") setTimeout(doCreate, 60);
        else if (mp === "join" && /^\d{4}$/.test(codeQ)) setTimeout(function () { doJoin(codeQ); }, 60);
        try {
          qs.delete("auto");
          var nextQ = qs.toString();
          history.replaceState(null, "", location.pathname + (nextQ ? "?" + nextQ : "") + location.hash);
        } catch (eR) {}
      }
    }
  } catch (e) {}
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();
/* 通信の様子(試験・調べる時用)。PPSMPNet.corrupt() はサーバーの状態だけを 1 か所変える(ホストの覚えとサーバーが食い違った時の試験) */
window.PPSMPNet = function () { return { stat: MP.netStat, role: MP.role, isHost: MP.isHost, seq: MP.seq, lastSeq: MP.lastSeq, legacyCursor: cursorSend.legacy > Date.now() }; };
window.PPSMPNet.corrupt = function () { if (MP.isHost && MP.transport) MP.transport.writeSnapOps([["snap/zzTest", 1]]); };
window.PPSMPNet.lastOps = function () { return MP.lastOps || []; };
})();
