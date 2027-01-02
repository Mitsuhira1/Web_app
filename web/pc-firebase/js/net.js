// Firebase Realtime Database 通信モジュール(ES Modules・ビルドツール不要)
// Webブラウザ版(GitHub Pages等)・Androidアプリ版・Windows(.exe)版の3環境で共通の JSON 構造で同期する。

// 【Firebase 接続情報】
export const firebaseConfig = (typeof globalThis !== "undefined" && globalThis.FIREBASE_CONFIG) || {
  apiKey: "AIzaSyDbZ5C62b7j7DAUEDsQsKY9yeS33J3OwsI",
  authDomain: "asobi-box.firebaseapp.com",
  databaseURL: "https://asobi-box-default-rtdb.firebaseio.com",
  projectId: "asobi-box",
  storageBucket: "asobi-box.firebasestorage.app",
  messagingSenderId: "877962981660",
  appId: "1:877962981660:web:2ea06de9e197eb179f0ad9"
};

const CDN = "https://www.gstatic.com/firebasejs/11.0.1";
const ROOM_TTL_MS = 3 * 60 * 60 * 1000; // 3時間
const ROOM_IDLE_MS = 10 * 60 * 1000; // 全員が切断中のまま 10 分たった部屋は片付ける
// アイコンの写真(64px の JPEG)。部屋の players/{uid}/photo に入れて、ほかの人にも見せる。形と大きさを確かめてから送る・使う
const okPhoto = (v) => (typeof v === "string" && v.length < 16000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v) ? v : null);
const sanitizeName = (v, fallback = "プレイヤー") => {
  const cleaned = Array.from(String(v ?? "").replace(/[\u0000-\u001F\u007F]/g, "").trim()).slice(0, 12).join("").trim();
  return cleaned || fallback;
};
const sanitizeGameId = (v) => {
  const s = String(v ?? "").trim();
  return /^[a-z0-9_-]{1,40}$/i.test(s) ? s : "reversi";
};
function randomRoomCode() {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / 9000) * 9000;
  let n = 0;
  do {
    crypto.getRandomValues(buf);
    n = buf[0];
  } while (n >= limit);
  return String(1000 + (n % 9000));
}

export function isConfigPlaceholder(cfg = firebaseConfig) {
  return !cfg || !cfg.apiKey || cfg.apiKey === "YOUR_API_KEY" || String(cfg.apiKey).startsWith("YOUR_");
}

export async function createNet(core, hooks) {
  const notify = (extra) => { try { hooks && hooks.changed && hooks.changed(extra); } catch (e) { console.error(e); } };
  const onError = (msg, code) => { try { hooks && hooks.onError && hooks.onError(msg, code); } catch (e) { console.error(e); } };

  // Local mock mode for automated tests or when globalThis.__ASOBI_FIREBASE_MOCK__ is provided
  if (typeof globalThis !== "undefined" && globalThis.__ASOBI_FIREBASE_MOCK__) {
    return globalThis.__ASOBI_FIREBASE_MOCK__(core, hooks);
  }

  if (isConfigPlaceholder(firebaseConfig)) {
    const msg = "Firebase 接続情報 (firebaseConfig) が未設定です。js/net.js の firebaseConfig に Firebase コンソールから取得した設定を貼り付けてください。";
    console.warn("[Firebase]", msg);
    onError(msg, "config/unconfigured");
  }

  let fbApp, fbAuth, fbDb;
  try {
    [fbApp, fbAuth, fbDb] = await Promise.all([
      import(`${CDN}/firebase-app.js`),
      import(`${CDN}/firebase-auth.js`),
      import(`${CDN}/firebase-database.js`),
    ]);
  } catch (e) {
    const msg = "Firebase SDK (CDN) の読み込みに失敗しました。インターネット接続を確認してください。";
    console.error("[Firebase]", msg, e);
    onError(msg, "sdk/load-failed");
    throw new Error(msg);
  }

  const { initializeApp, getApps, getApp } = fbApp;
  const { getAuth, initializeAuth, signInAnonymously, setPersistence, inMemoryPersistence, indexedDBLocalPersistence, browserLocalPersistence } = fbAuth;
  const { getDatabase, ref, get, set, update, remove, push, onValue, onChildAdded, onChildChanged, onChildRemoved, onDisconnect, serverTimestamp } = fbDb;

  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  let auth = null;
  let uid = null;
  let authError = null;

  const isFileProtocol = typeof location !== "undefined" && (location.protocol === "file:" || location.origin === "null");

  async function ensureAuth() {
    if (uid) return uid;
    try {
      if (!auth) {
        if (isFileProtocol) {
          try {
            auth = initializeAuth(app, { persistence: inMemoryPersistence });
          } catch {
            auth = getAuth(app);
            await setPersistence(auth, inMemoryPersistence);
          }
        } else {
          try {
            auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence] });
          } catch {
            auth = getAuth(app);
          }
        }
      }
      if (auth.currentUser) {
        uid = auth.currentUser.uid;
        return uid;
      }
      try {
        const cred = await signInAnonymously(auth);
        uid = cred.user.uid;
        authError = null;
        return uid;
      } catch (err) {
        // file:// や WebView 等でのストレージ制限エラー時は inMemoryPersistence にフォールバックして再試行
        const code = (err && err.code) || "";
        if (code !== "auth/unauthorized-domain" && code !== "auth/operation-not-allowed" && code !== "auth/invalid-api-key") {
          try {
            await setPersistence(auth, inMemoryPersistence);
            const cred2 = await signInAnonymously(auth);
            uid = cred2.user.uid;
            authError = null;
            return uid;
          } catch (err2) {
            throw err2;
          }
        }
        throw err;
      }
    } catch (err) {
      const code = (err && err.code) || "";
      const host = (typeof location !== "undefined" && (location.hostname || location.origin)) || "(ローカル)";
      let msg = `Firebase 認証エラー (${code || (err && err.message) || "不明"})`;
      if (code === "auth/unauthorized-domain") {
        msg = `【承認済みドメイン未登録エラー (auth/unauthorized-domain)】\n現在のドメイン「${host}」が Firebase Authentication で許可されていません。\nFirebase コンソール →「Authentication」→「設定 (Settings)」→「承認済みドメイン (Authorized domains)」に「${host}」を追加してください。`;
      } else if (code === "auth/operation-not-allowed" || code === "auth/admin-restricted-operation") {
        msg = `【匿名ログイン無効エラー (${code})】\nFirebase コンソール →「Authentication」→「ログイン方法 (Sign-in method)」で「匿名 (Anonymous)」を有効にしてください。`;
      } else if (code.includes("api-key") || isConfigPlaceholder(firebaseConfig)) {
        msg = "Firebase 接続情報 (firebaseConfig) が正しく設定されていません。js/net.js の firebaseConfig を確認してください。";
      }
      authError = msg;
      console.error("[Firebase Auth]", msg, err);
      onError(msg, code);
      throw err;
    }
  }

  let db = null;
  function getDb() {
    if (!db) db = getDatabase(app);
    return db;
  }

  // 起動時に signInAnonymously で自動ログインを開始
  ensureAuth().then(() => notify({ type: "auth" })).catch(() => {});

  let currentRoomId = null;
  let currentRole = "none";
  let unsubs = [];
  let actionUnsub = null;
  let roomCallbacks = null;
  let discHandles = [];
  let pubDiscHandle = null;
  let roomMeta = { createdAt: 0, settings: null, players: null, state: null, lastPubSig: null };

  function resetRoomMeta() {
    roomMeta = { createdAt: 0, settings: null, players: null, state: null, lastPubSig: null };
  }

  async function cancelPubDisconnect() {
    if (pubDiscHandle) {
      try { await pubDiscHandle.cancel(); } catch {}
      pubDiscHandle = null;
    }
  }

  // 公開ルーム一覧用の最小サマリを publicRooms/{roomId} へ同期する(カーソル更新では呼ばない)
  // 旧 Rules 環境で /publicRooms 書き込みが拒否された場合は無視して従来の部屋動作を継続する
  function syncPublicRoomEntry(forceRemove = false) {
    if (!currentRoomId || !uid || currentRole !== "host") return;
    const d = getDb();
    const roomId = currentRoomId;
    const settings = roomMeta.settings;
    const players = Object.values(roomMeta.players || {}).filter((p) => p && p.uid && !p.offline);
    const shouldList = !forceRemove && !!(settings && settings.isPublic) && players.length > 0;
    if (!shouldList) {
      cancelPubDisconnect();
      if (roomMeta.lastPubSig !== "REMOVED") {
        roomMeta.lastPubSig = "REMOVED";
        remove(ref(d, `publicRooms/${roomId}`)).catch(() => {});
      }
      return;
    }
    const hostP = (roomMeta.players && roomMeta.players[uid]) || players.find((p) => p.role === "host") || players[0];
    const st = roomMeta.state || {};
    const entry = {
      roomId,
      hostUid: uid,
      hostName: sanitizeName((hostP && hostP.name) || (myInfo && myInfo.name) || "ホスト", "ホスト"),
      playerCount: Math.max(1, Math.min(6, players.length)),
      maxPlayers: settings.maxPlayers,
      phase: st.phase === "PLAYING" ? "PLAYING" : "LOBBY",
      chatEnabled: settings.chatEnabled,
      vibe: settings.vibe,
      locked: settings.locked,
      gameId: sanitizeGameId(st.gameId || "reversi"),
      createdAt: roomMeta.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const sig = JSON.stringify({
      roomId: entry.roomId,
      hostUid: entry.hostUid,
      hostName: entry.hostName,
      playerCount: entry.playerCount,
      maxPlayers: entry.maxPlayers,
      phase: entry.phase,
      chatEnabled: entry.chatEnabled,
      vibe: entry.vibe,
      locked: entry.locked,
      gameId: entry.gameId,
      createdAt: typeof roomMeta.createdAt === "number" ? roomMeta.createdAt : 0,
    });
    if (players.length <= 1) {
      if (!pubDiscHandle) {
        try {
          const dcPub = onDisconnect(ref(d, `publicRooms/${roomId}`));
          dcPub.remove().catch(() => {});
          pubDiscHandle = dcPub;
        } catch {}
      }
    } else {
      cancelPubDisconnect();
    }
    if (sig === roomMeta.lastPubSig) return;
    roomMeta.lastPubSig = sig;
    set(ref(d, `publicRooms/${roomId}`), entry).catch(() => {});
  }

  function stopActionWatch() {
    if (actionUnsub) {
      try { actionUnsub(); } catch {}
      actionUnsub = null;
    }
  }

  function startActionWatch(roomId) {
    stopActionWatch();
    if (!roomId || !roomCallbacks || !roomCallbacks.onAction) return;
    const d = getDb();
    actionUnsub = onChildAdded(ref(d, `rooms/${roomId}/actions`), (snap) => {
      const val = snap.val();
      const key = snap.key;
      remove(ref(d, `rooms/${roomId}/actions/${key}`)).catch(() => {});
      if (val && currentRole === "host") roomCallbacks.onAction(val, key);
    });
  }

  async function clearListeners() {
    stopActionWatch();
    roomCallbacks = null;
    for (const u of unsubs) { try { u(); } catch {} }
    unsubs = [];
    if (connUnsub) { try { connUnsub(); } catch {} connUnsub = null; }
    await cancelPubDisconnect();
    for (const d of discHandles) { try { await d.cancel(); } catch {} }
    discHandles = [];
    resetRoomMeta();
  }

  // 切断(リロード・スマホで画面を離れた時など)は「切断中」の印だけを付け、席は残す。
  // 戻らない人は、ホストが猶予の後に部屋から外す(online.js)。
  async function syncDisconnectPolicy(playerCount = 1) {
    for (const d of discHandles) { try { await d.cancel(); } catch {} }
    discHandles = [];
    if (!currentRoomId || !uid) return;
    const d = getDb();
    try {
      const dcP = onDisconnect(ref(d, `rooms/${currentRoomId}/players/${uid}`));
      const dcC = onDisconnect(ref(d, `rooms/${currentRoomId}/cursors/${uid}`));
      await Promise.all([dcP.update({ offline: true, offlineAt: serverTimestamp() }), dcC.remove()]);
      discHandles.push(dcP, dcC);
    } catch (e) {
      console.warn("[Firebase] syncDisconnectPolicy error:", e);
    }
  }

  // つながり直した時: 切断の予約を付け直し、自分の席を「接続中」に戻す。
  // 席が消されていたら(猶予切れ)、空いている席に入り直す。
  let myInfo = null, mySlotCache = -1, connUnsub = null, wasConnected = false;
  async function restorePresence() {
    if (!currentRoomId || !uid) return;
    const d = getDb(), roomId = currentRoomId;
    await cancelPubDisconnect();
    await syncDisconnectPolicy();
    const pRef = ref(d, `rooms/${roomId}/players/${uid}`);
    const snap = await get(pRef).catch(() => null);
    if (roomId !== currentRoomId) return;
    if (snap && snap.exists()) {
      const v = snap.val() || {};
      if (typeof v.slot === "number") mySlotCache = v.slot;
      if (v.offline) await update(pRef, { offline: null, offlineAt: null }).catch(() => {});
      if (currentRole === "host") {
        roomMeta.lastPubSig = null;
        syncPublicRoomEntry();
      }
      return;
    }
    const room = await get(ref(d, `rooms/${roomId}`)).catch(() => null);
    if (!room || !room.exists() || roomId !== currentRoomId) return;
    const roomVal = room.val() || {};
    if ((roomVal.kicked && roomVal.kicked[uid]) || (roomVal.banned && roomVal.banned[uid])) return;
    const players = roomVal.players || {};
    const used = new Set(Object.values(players).map((p) => (p && typeof p.slot === "number" ? p.slot : -1)));
    let slot = mySlotCache >= 0 && !used.has(mySlotCache) ? mySlotCache : -1;
    for (let s2 = 0; slot < 0 && s2 < 6; s2++) if (!used.has(s2)) slot = s2;
    if (slot < 0) return;
    mySlotCache = slot;
    const info = myInfo || {};
    await set(pRef, {
      uid, name: sanitizeName(info.name), slot, role: "guest", proto: info.proto || 2, rules: String(info.rules || "").slice(0, 256),
      avatar: Number.isInteger(info.avatar) ? info.avatar : null, spectating: false, autoCpu: false,
      wolfKey: info.wolfKey || null, joinedAt: serverTimestamp(),
    }).catch(() => {});
    roomCallbacks && roomCallbacks.onRejoined && roomCallbacks.onRejoined(slot);
  }
  function watchConnection() {
    if (connUnsub) return;
    wasConnected = false;
    connUnsub = onValue(ref(getDb(), ".info/connected"), (snap) => {
      const on = snap.val() === true;
      if (on && wasConnected === false && currentRoomId) restorePresence().catch(() => {});
      wasConnected = on;
    });
  }

  const DEFAULT_ROOM_SETTINGS = {
    isPublic: false,
    chatEnabled: true,
    maxPlayers: 6,
    locked: false,
    vibe: "ボチボチ",
  };

  function normalizeRoomSettings(raw) {
    const s = raw || {};
    const maxPlayers = Math.max(2, Math.min(6, Number(s.maxPlayers) || 6));
    const vibe = ["ガチ", "ボチボチ", "まったり"].includes(s.vibe) ? s.vibe : "ボチボチ";
    return {
      isPublic: !!s.isPublic,
      chatEnabled: s.chatEnabled !== false,
      maxPlayers,
      locked: !!s.locked,
      vibe,
    };
  }

  function extractPublicRoomSummaries(all) {
    const now = Date.now();
    const d = getDb();
    const list = [];
    for (const [id, r] of Object.entries(all || {})) {
      if (!r || typeof r !== "object" || !/^\d{4}$/.test(String(id))) continue;
      const createdAt = typeof r.createdAt === "number" ? r.createdAt : 0;
      if (createdAt > 0 && now - createdAt >= ROOM_TTL_MS) {
        remove(ref(d, `publicRooms/${id}`)).catch(() => {});
        continue;
      }
      const playerCount = Number(r.playerCount) || 0;
      if (playerCount < 1) continue;
      list.push({
        roomId: String(r.roomId || id),
        playerCount: Math.max(1, Math.min(6, Math.floor(playerCount))),
        maxPlayers: Math.max(2, Math.min(6, Number(r.maxPlayers) || 6)),
        phase: r.phase === "PLAYING" ? "PLAYING" : "LOBBY",
        chatEnabled: r.chatEnabled !== false,
        vibe: ["ガチ", "ボチボチ", "まったり"].includes(r.vibe) ? r.vibe : "ボチボチ",
        locked: !!r.locked,
        gameId: sanitizeGameId(r.gameId || "reversi"),
        hostName: sanitizeName(r.hostName || "ホスト", "ホスト"),
        createdAt,
      });
    }
    list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return list;
  }

  // 後方互換フォールバック用: 旧 Rules で /publicRooms が拒否された場合のみ /rooms から抽出
  function extractPublicRooms(all) {
    const now = Date.now();
    const list = [];
    for (const [id, r] of Object.entries(all || {})) {
      if (!r || typeof r !== "object") continue;
      const createdAt = typeof r.createdAt === "number" ? r.createdAt : 0;
      if (createdAt > 0 && now - createdAt >= ROOM_TTL_MS) continue;
      const settings = normalizeRoomSettings(r.settings);
      if (!settings.isPublic) continue;
      const players = Object.values(r.players || {}).filter((p) => p && p.uid && !p.offline);
      if (!players.length) continue;
      const st = r.state || {};
      const hostP = (r.hostUid && r.players && r.players[r.hostUid]) || players.find((p) => p.role === "host") || players[0];
      list.push({
        roomId: String(r.roomId || id),
        playerCount: players.length,
        maxPlayers: settings.maxPlayers,
        phase: st.phase === "PLAYING" ? "PLAYING" : "LOBBY",
        chatEnabled: settings.chatEnabled,
        vibe: settings.vibe,
        locked: settings.locked,
        gameId: sanitizeGameId(st.gameId || "reversi"),
        hostName: sanitizeName((hostP && hostP.name) || "ホスト", "ホスト"),
        createdAt,
      });
    }
    list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return list;
  }

  function watchRoom(roomId, callbacks) {
    const d = getDb();
    roomCallbacks = callbacks || {};
    get(ref(d, `rooms/${roomId}/createdAt`)).then((snap) => {
      if (roomId === currentRoomId && snap.exists() && typeof snap.val() === "number") {
        roomMeta.createdAt = snap.val();
        syncPublicRoomEntry();
      }
    }).catch(() => {});
    const uPlayers = onValue(ref(d, `rooms/${roomId}/players`), (snap) => {
      const val = snap.val() || {};
      roomMeta.players = val;
      syncPublicRoomEntry();
      callbacks.onPlayers && callbacks.onPlayers(val);
    });
    const uState = onValue(ref(d, `rooms/${roomId}/state`), (snap) => {
      const val = snap.val();
      roomMeta.state = val;
      syncPublicRoomEntry();
      callbacks.onState && callbacks.onState(val);
    });
    const uSettings = onValue(ref(d, `rooms/${roomId}/settings`), (snap) => {
      const val = normalizeRoomSettings(snap.val());
      roomMeta.settings = val;
      syncPublicRoomEntry();
      callbacks.onSettings && callbacks.onSettings(val);
    });
    const uCursors = onValue(ref(d, `rooms/${roomId}/cursors`), (snap) => {
      callbacks.onCursors && callbacks.onCursors(snap.val() || {});
    });
    const uRoot = onValue(ref(d, `rooms/${roomId}/hostUid`), (snap) => {
      if (!snap.exists()) callbacks.onRoomRemoved && callbacks.onRoomRemoved();
      else callbacks.onHostUid && callbacks.onHostUid(snap.val());
    });
    unsubs.push(uPlayers, uState, uSettings, uCursors, uRoot);
    watchConnection();
    if (uid) {
      const uBanned = onValue(ref(d, `rooms/${roomId}/banned/${uid}`), (snap) => {
        if (snap.exists()) callbacks.onBanned && callbacks.onBanned(snap.val());
      });
      const uKicked = onValue(ref(d, `rooms/${roomId}/kicked/${uid}`), (snap) => {
        if (snap.exists()) callbacks.onKicked && callbacks.onKicked(snap.val());
      });
      unsubs.push(uBanned, uKicked);
    }
    if (currentRole === "host" && callbacks.onAction) {
      startActionWatch(roomId);
    }
  }

  return {
    get uid() { return uid; },
    get authError() { return authError; },
    get roomId() { return currentRoomId; },
    get role() { return currentRole; },
    ensureAuth,
    syncDisconnectPolicy,

    // ホストとして4桁の部屋を作成(/rooms ルートを全件スキャンせず候補コードごとに確認)
    async createRoom(playerInfo, initialState, callbacks, initialSettings) {
      await clearListeners();
      const myUid = await ensureAuth();
      const d = getDb();
      let roomId = null;
      const now = Date.now();
      for (let i = 0; i < 30; i++) {
        const cand = randomRoomCode();
        const snap = await get(ref(d, `rooms/${cand}`));
        if (!snap.exists()) { roomId = cand; break; }
        const r = snap.val() || {};
        const createdAt = typeof r.createdAt === "number" ? r.createdAt : 0;
        const ps = r.players ? Object.values(r.players).filter((p) => p && p.uid) : [];
        const allOffline = ps.length > 0 && ps.every((p) => p.offline && typeof p.offlineAt === "number" && now - p.offlineAt >= ROOM_IDLE_MS);
        const expired = (createdAt > 0 && now - createdAt >= ROOM_TTL_MS) || ps.length === 0 || (createdAt > 0 && now - createdAt >= ROOM_IDLE_MS && allOffline);
        if (expired) {
          try {
            await remove(ref(d, `publicRooms/${cand}`)).catch(() => {});
            await remove(ref(d, `rooms/${cand}`));
            roomId = cand;
            break;
          } catch {}
        }
      }
      if (!roomId) throw new Error("空いているルームコードが見つかりませんでした");

      const settings = normalizeRoomSettings(initialSettings || DEFAULT_ROOM_SETTINGS);
      const cleanName = sanitizeName(playerInfo && playerInfo.name);
      const roomRef = ref(d, `rooms/${roomId}`);
      const nowTs = serverTimestamp();
      const hostPlayer = {
        uid: myUid,
        name: cleanName,
        slot: 0,
        role: "host",
        proto: (playerInfo && playerInfo.proto) || 2,
        rules: String((playerInfo && playerInfo.rules) || "").slice(0, 256),
        avatar: playerInfo && Number.isInteger(playerInfo.avatar) ? playerInfo.avatar : null,
        spectating: false,
        autoCpu: false,
        wolfKey: (playerInfo && playerInfo.wolfKey) || null,
        joinedAt: nowTs,
      };
      const initStateObj = Object.assign({
        phase: "LOBBY",
        gameId: "reversi",
        options: "",
        round: 0,
        updatedAt: nowTs,
      }, initialState || {});
      await set(roomRef, {
        roomId,
        hostUid: myUid,
        createdAt: nowTs,
        settings,
        players: { [myUid]: hostPlayer },
        state: initStateObj,
      });

      currentRoomId = roomId;
      currentRole = "host";
      myInfo = Object.assign({}, playerInfo, { name: cleanName }); mySlotCache = 0;
      roomMeta.settings = settings;
      roomMeta.players = { [myUid]: hostPlayer };
      roomMeta.state = initStateObj;
      syncPublicRoomEntry();
      await syncDisconnectPolicy(1);
      watchRoom(roomId, callbacks);
      return { roomId, uid: myUid, slot: 0, settings };
    },

    // 4桁の数字を入力して部屋に参加
    async joinRoom(roomIdInput, playerInfo, callbacks) {
      await clearListeners();
      const roomId = String(roomIdInput || "").trim();
      if (!/^\d{4}$/.test(roomId)) throw new Error("4桁の数字を入力してください");
      const myUid = await ensureAuth();
      const d = getDb();
      const roomRef = ref(d, `rooms/${roomId}`);
      const snap = await get(roomRef);
      if (!snap.exists()) throw new Error(`部屋「${roomId}」が見つかりません`);
      const roomVal = snap.val() || {};
      const createdAt = typeof roomVal.createdAt === "number" ? roomVal.createdAt : 0;
      if (createdAt > 0 && Date.now() - createdAt >= ROOM_TTL_MS) {
        await remove(ref(d, `publicRooms/${roomId}`)).catch(() => {});
        await remove(roomRef).catch(() => {});
        throw new Error(`部屋「${roomId}」は有効期限(3時間)が切れています`);
      }
      const bannedMap = roomVal.banned || {};
      if (bannedMap[myUid]) {
        throw new Error("この部屋からBANされているため参加できません");
      }
      const settings = normalizeRoomSettings(roomVal.settings);
      const players = roomVal.players || {};
      const existing = players[myUid];
      const usedSlots = new Set(Object.values(players).map((p) => p && typeof p.slot === "number" ? p.slot : -1));
      if (!existing && settings.locked) throw new Error("この部屋はロックされているため参加できません");
      if (!existing && usedSlots.size >= settings.maxPlayers) throw new Error(`部屋が満員です(最大${settings.maxPlayers}人)`);
      let slot = existing && typeof existing.slot === "number" ? existing.slot : 1;
      if (!existing) {
        for (let s = 0; s < 6; s++) { if (!usedSlots.has(s)) { slot = s; break; } }
      }

      const cleanName = sanitizeName(playerInfo && playerInfo.name, (existing && existing.name) || "プレイヤー");
      const pRef = ref(d, `rooms/${roomId}/players/${myUid}`);
      if (roomVal.kicked && roomVal.kicked[myUid]) {
        await remove(ref(d, `rooms/${roomId}/kicked/${myUid}`)).catch(() => {});
      }
      myInfo = Object.assign({}, playerInfo, { name: cleanName }); mySlotCache = slot;
      if (existing) {
        // 同じ人(リロード・つながり直し)は、席・役割・観戦・CPU委任をそのまま残す
        await update(pRef, {
          name: cleanName,
          avatar: playerInfo && Number.isInteger(playerInfo.avatar) ? playerInfo.avatar : null,
          wolfKey: (playerInfo && playerInfo.wolfKey) || existing.wolfKey || null,
          offline: null, offlineAt: null,
        });
      } else await set(pRef, {
        uid: myUid,
        name: cleanName,
        slot,
        role: "guest",
        proto: (playerInfo && playerInfo.proto) || 2,
        rules: String((playerInfo && playerInfo.rules) || "").slice(0, 256),
        avatar: playerInfo && Number.isInteger(playerInfo.avatar) ? playerInfo.avatar : null,
        spectating: false,
        autoCpu: false,
        wolfKey: (playerInfo && playerInfo.wolfKey) || null,
        joinedAt: serverTimestamp(),
      });

      currentRoomId = roomId;
      currentRole = "guest";
      await syncDisconnectPolicy(Object.keys(players).length + (existing ? 0 : 1));
      watchRoom(roomId, callbacks);
      return { roomId, uid: myUid, slot, hostUid: roomVal.hostUid || null, settings, rejoined: !!existing };
    },

    // 公開ルーム一覧の取得・監視(最小サマリ /publicRooms を優先し、旧 Rules のみ /rooms にフォールバック)
    async listPublicRooms() {
      await ensureAuth();
      const d = getDb();
      try {
        const snap = await get(ref(d, "publicRooms"));
        return extractPublicRoomSummaries(snap.exists() ? snap.val() : {});
      } catch (err) {
        const code = String((err && (err.code || err.message)) || "");
        if (/PERMISSION_DENIED/i.test(code)) {
          const snap = await get(ref(d, "rooms"));
          return extractPublicRooms(snap.exists() ? snap.val() : {});
        }
        throw err;
      }
    },

    watchPublicRooms(callback) {
      const d = getDb();
      let stopped = false;
      let unsub = null;
      ensureAuth().then(() => {
        if (stopped) return;
        unsub = onValue(ref(d, "publicRooms"), (snap) => {
          callback && callback(extractPublicRoomSummaries(snap.exists() ? snap.val() : {}));
        }, (err) => {
          if (stopped) return;
          const code = String((err && (err.code || err.message)) || "");
          if (/PERMISSION_DENIED/i.test(code)) {
            if (unsub) { try { unsub(); } catch {} unsub = null; }
            unsub = onValue(ref(d, "rooms"), (snap) => {
              callback && callback(extractPublicRooms(snap.exists() ? snap.val() : {}));
            }, () => {
              callback && callback([]);
            });
          } else {
            callback && callback([]);
          }
        });
      }).catch(() => {});
      return () => {
        stopped = true;
        if (unsub) { try { unsub(); } catch {} unsub = null; }
      };
    },

    // ホストがルーム設定(公開/チャット/最大人数/ロック/雰囲気)を更新
    async updateRoomSettings(partialSettings) {
      if (!currentRoomId || currentRole !== "host" || !partialSettings) return;
      const d = getDb();
      const next = {};
      if ("isPublic" in partialSettings) next.isPublic = !!partialSettings.isPublic;
      if ("chatEnabled" in partialSettings) next.chatEnabled = partialSettings.chatEnabled !== false;
      if ("maxPlayers" in partialSettings) next.maxPlayers = Math.max(2, Math.min(6, Number(partialSettings.maxPlayers) || 6));
      if ("locked" in partialSettings) next.locked = !!partialSettings.locked;
      if ("vibe" in partialSettings) next.vibe = ["ガチ", "ボチボチ", "まったり"].includes(partialSettings.vibe) ? partialSettings.vibe : "ボチボチ";
      if (!Object.keys(next).length) return;
      await update(ref(d, `rooms/${currentRoomId}/settings`), next);
    },

    // ホストが複数プレイヤーの観戦フラグを一括更新
    async setPlayersSpectating(spectatingByUid) {
      if (!currentRoomId || currentRole !== "host" || !spectatingByUid) return;
      const d = getDb();
      const updates = {};
      for (const [targetUid, val] of Object.entries(spectatingByUid)) {
        if (targetUid) updates[`players/${targetUid}/spectating`] = !!val;
      }
      if (Object.keys(updates).length) await update(ref(d, `rooms/${currentRoomId}`), updates);
    },

    // A preference is advisory; only OnlineRoom's host starts/chooses actual play.
    async chooseGame(gameId, avatar) {
      if (!currentRoomId || !uid) return;
      await update(ref(getDb(), `rooms/${currentRoomId}/players/${uid}`), {
        choice: gameId == null ? null : sanitizeGameId(gameId),
        avatar: Number.isInteger(avatar) ? avatar : null,
      });
    },

    // 自分自身のプレイヤー属性(spectating, autoCpu など)を更新
    async setPlayerFlags(partial) {
      if (!currentRoomId || !uid || !partial) return;
      const clean = Object.assign({}, partial);
      if ("name" in clean) clean.name = sanitizeName(clean.name);
      if ("photo" in clean) clean.photo = okPhoto(clean.photo);
      if (myInfo) for (const k of ["name", "avatar", "photo"]) if (k in clean) myInfo[k] = clean[k];
      await update(ref(getDb(), `rooms/${currentRoomId}/players/${uid}`), clean);
    },

    // ホスト権限を他プレイヤーに移譲(ルームコードは維持)
    async transferHost(targetUid) {
      if (!currentRoomId || !uid || currentRole !== "host" || !targetUid || targetUid === uid) return;
      const roomId = currentRoomId;
      stopActionWatch();
      await cancelPubDisconnect();
      currentRole = "guest";
      const d = getDb();
      await update(ref(d, `rooms/${roomId}`), {
        hostUid: targetUid,
        [`players/${uid}/role`]: "guest",
        [`players/${targetUid}/role`]: "host",
      });
      await syncDisconnectPolicy(2);
    },

    // ゲストがホストを引き継ぐ(明示的な移譲受信またはホスト切断時の自動引き継ぎ)
    async assumeHost(playerCount = 1) {
      if (!currentRoomId || !uid) return;
      const roomId = currentRoomId;
      currentRole = "host";
      const d = getDb();
      await update(ref(d, `rooms/${roomId}`), {
        hostUid: uid,
        [`players/${uid}/role`]: "host",
      });
      startActionWatch(roomId);
      roomMeta.lastPubSig = null;
      syncPublicRoomEntry();
      await syncDisconnectPolicy(playerCount);
    },

    // ホストが指定プレイヤーをキックする(一時退出・再入室可能)
    async kickPlayer(targetUid) {
      if (!currentRoomId || !uid || currentRole !== "host" || !targetUid || targetUid === uid) return;
      const d = getDb();
      await update(ref(d, `rooms/${currentRoomId}`), {
        [`kicked/${targetUid}`]: serverTimestamp(),
        [`players/${targetUid}`]: null,
        [`cursors/${targetUid}`]: null,
      });
    },

    // ホストが指定プレイヤーをBANする(この部屋へ再入室不可)
    async banPlayer(targetUid) {
      if (!currentRoomId || !uid || currentRole !== "host" || !targetUid || targetUid === uid) return;
      const d = getDb();
      await update(ref(d, `rooms/${currentRoomId}`), {
        [`banned/${targetUid}`]: serverTimestamp(),
        [`kicked/${targetUid}`]: null,
        [`players/${targetUid}`]: null,
        [`cursors/${targetUid}`]: null,
      });
    },

    // ホストが、戻らなかった(切断中のまま猶予が切れた)人を部屋から外す
    async removePlayer(targetUid) {
      if (!currentRoomId || !uid || currentRole !== "host" || !targetUid || targetUid === uid) return;
      await update(ref(getDb(), `rooms/${currentRoomId}`), {
        [`players/${targetUid}`]: null,
        [`cursors/${targetUid}`]: null,
      });
    },

    async writeSlideProgress(progress) {
      if (!currentRoomId || !uid || !progress || typeof progress !== "object") return;
      const clean = {
        id: String(progress.id || "").slice(0, 64),
        moves: Number.isFinite(Number(progress.moves)) ? Math.max(0, Math.floor(Number(progress.moves))) : 0,
        tiles: Array.isArray(progress.tiles) ? progress.tiles.slice(0, 36).map((v) => Math.max(0, Math.min(35, Math.floor(Number(v) || 0)))) : [],
        done: !!progress.done,
        elapsedMs: progress.elapsedMs == null ? null : (Number.isFinite(Number(progress.elapsedMs)) ? Math.max(0, Math.floor(Number(progress.elapsedMs))) : 0),
      };
      await set(ref(getDb(), `rooms/${currentRoomId}/players/${uid}/slide`), clean);
    },

    // ホストが rooms/{roomId}/state を更新
    async writeState(partialState) {
      if (!currentRoomId || currentRole !== "host") return;
      const d = getDb();
      await update(ref(d, `rooms/${currentRoomId}/state`), Object.assign({}, partialState, { updatedAt: serverTimestamp() }));
    },

    // ゲストからホストへ操作イベントを送信
    async sendAction(action) {
      if (!currentRoomId || !uid) return;
      const d = getDb();
      const aRef = push(ref(d, `rooms/${currentRoomId}/actions`));
      await set(aRef, Object.assign({}, action, { uid, at: serverTimestamp() }));
    },

    // ポインター(マウス・タッチ)位置を rooms/{roomId}/cursors/{uid} に送信
    async writeCursor(cursorData) {
      if (!currentRoomId || !uid) return;
      const d = getDb();
      const payload = Object.assign({}, cursorData, {
        uid,
        name: sanitizeName(cursorData && cursorData.name),
        updatedAt: serverTimestamp(),
      });
      await set(ref(d, `rooms/${currentRoomId}/cursors/${uid}`), payload);
    },

    // (c) 解散・退出ボタンを押した際も不要になった部屋データを削除
    // mode: 'skip' | 'dissolve' | 'leave' (boolean互換: true -> 'skip', false -> role依存)
    async leaveRoom(mode = "leave") {
      const resolved = mode === true ? "skip" : mode === false ? (currentRole === "host" ? "dissolve" : "leave") : (mode || "leave");
      const roomId = currentRoomId;
      const role = currentRole;
      const myUid = uid;
      currentRoomId = null;
      currentRole = "none";
      await clearListeners();
      if (resolved === "skip" || !roomId || !myUid) return;
      const d = getDb();
      try {
        if (resolved === "dissolve" || (resolved === "auto" && role === "host")) {
          await remove(ref(d, `publicRooms/${roomId}`)).catch(() => {});
          await remove(ref(d, `rooms/${roomId}`));
        } else {
          await Promise.all([
            remove(ref(d, `rooms/${roomId}/players/${myUid}`)).catch(() => {}),
            remove(ref(d, `rooms/${roomId}/cursors/${myUid}`)).catch(() => {}),
          ]);
        }
      } catch (e) {
        console.warn("[Firebase] leaveRoom cleanup error:", e);
      }
    }
  };
}
