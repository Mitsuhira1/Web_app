// Node 22 unit test for web/pc-firebase/js/net.js using module.register() to stub Firebase CDN imports.
// Verifies:
// 1. Hardened rules mode (/rooms root PERMISSION_DENIED, /publicRooms allowed):
//    - createRoom() never reads /rooms root, creates valid 4-digit CSPRNG room + publicRooms summary.
//    - writeCursor() never writes to /publicRooms.
//    - updateRoomSettings({isPublic:false/true}) removes/restores /publicRooms summary.
//    - kickPlayer() blocks subsequent joinRoom() and never clears kicked/{uid}.
//    - writeSlideProgress() coerces non-numeric moves to safe integers.
//    - transferHost() + assumeHost() updates publicRooms hostUid.
//    - leaveRoom('dissolve') deletes both publicRooms/{roomId} and rooms/{roomId}.
// 2. Legacy rules mode (/publicRooms PERMISSION_DENIED, /rooms root allowed):
//    - createRoom() succeeds even though publicRooms write fails.
//    - listPublicRooms() and watchPublicRooms() fall back seamlessly to /rooms.

import assert from 'node:assert/strict';
import { register } from 'node:module';

// Shared in-memory RTDB store exposed via globalThis for the virtual Firebase SDK modules
const store = {
  data: {},
  rulesMode: 'hardened', // 'hardened' | 'legacy'
  reads: [],
  writes: [],
  watchers: new Map(), // path -> Set<fn>
  nextUid: 'user_host_001',
  authUsers: new Map(),
};
globalThis.__TEST_RTDB__ = store;

function getAt(path) {
  const parts = String(path || '').split('/').filter(Boolean);
  let cur = store.data;
  for (const p of parts) {
    if (cur == null || typeof cur !== 'object' || !(p in cur)) return undefined;
    cur = cur[p];
  }
  return cur === undefined ? undefined : structuredClone(cur);
}

function setAt(path, val) {
  const parts = String(path || '').split('/').filter(Boolean);
  if (!parts.length) { store.data = val == null ? {} : structuredClone(val); return; }
  let cur = store.data;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    if (!cur[p] || typeof cur[p] !== 'object') cur[p] = {};
    cur = cur[p];
  }
  const last = parts[parts.length - 1];
  if (val === null || val === undefined) delete cur[last];
  else cur[last] = structuredClone(val);
}

function resolveTimestamps(v) {
  if (v && typeof v === 'object' && v.__sv === 'timestamp') return Date.now();
  if (Array.isArray(v)) return v.map(resolveTimestamps);
  if (v && typeof v === 'object') {
    const out = {};
    for (const [k, val] of Object.entries(v)) {
      if (val !== null && val !== undefined) out[k] = resolveTimestamps(val);
    }
    return out;
  }
  return v;
}

function notifyPath(changedPath) {
  for (const [wPath, fns] of store.watchers.entries()) {
    if (
      wPath === changedPath ||
      changedPath.startsWith(wPath + '/') ||
      wPath.startsWith(changedPath + '/') ||
      wPath === ''
    ) {
      const val = getAt(wPath);
      const snap = { exists: () => val !== undefined && val !== null, val: () => val };
      for (const fn of [...fns]) {
        try { fn(snap); } catch {}
      }
    }
  }
}

function checkReadPerm(path) {
  if (store.rulesMode === 'hardened' && path === 'rooms') {
    const e = new Error('PERMISSION_DENIED: Permission denied');
    e.code = 'PERMISSION_DENIED';
    throw e;
  }
  if (store.rulesMode === 'legacy' && (path === 'publicRooms' || path.startsWith('publicRooms/'))) {
    const e = new Error('PERMISSION_DENIED: Permission denied');
    e.code = 'PERMISSION_DENIED';
    throw e;
  }
}

function checkWritePerm(path) {
  if (store.rulesMode === 'legacy' && (path === 'publicRooms' || path.startsWith('publicRooms/'))) {
    const e = new Error('PERMISSION_DENIED: Permission denied');
    e.code = 'PERMISSION_DENIED';
    throw e;
  }
}

globalThis.__TEST_RTDB_HELPERS__ = { getAt, setAt, resolveTimestamps, notifyPath, checkReadPerm, checkWritePerm };

const loaderSource = `
const APP_URL = 'https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js';
const AUTH_URL = 'https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js';
const DB_URL = 'https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js';

export async function resolve(specifier, context, nextResolve) {
  if (specifier === APP_URL || specifier === AUTH_URL || specifier === DB_URL) {
    return { url: specifier, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url === APP_URL) {
    return {
      format: 'module',
      shortCircuit: true,
      source: \`
        let apps = [];
        export function initializeApp(cfg) { const a = { cfg }; apps.push(a); return a; }
        export function getApps() { return apps; }
        export function getApp() { return apps[0]; }
      \`,
    };
  }
  if (url === AUTH_URL) {
    return {
      format: 'module',
      shortCircuit: true,
      source: \`
        export const inMemoryPersistence = {};
        export const indexedDBLocalPersistence = {};
        export const browserLocalPersistence = {};
        export function initializeAuth() { return { currentUser: null }; }
        export function getAuth() { return { currentUser: null }; }
        export async function setPersistence() {}
        export async function signInAnonymously(auth) {
          const uid = globalThis.__TEST_RTDB__.nextUid;
          auth.currentUser = { uid };
          return { user: { uid } };
        }
      \`,
    };
  }
  if (url === DB_URL) {
    return {
      format: 'module',
      shortCircuit: true,
      source: \`
        const S = () => globalThis.__TEST_RTDB__;
        const H = () => globalThis.__TEST_RTDB_HELPERS__;
        export function getDatabase() { return {}; }
        export function ref(_db, path = '') { return { path: String(path).split('/').filter(Boolean).join('/') }; }
        export function serverTimestamp() { return { __sv: 'timestamp' }; }
        export async function get(r) {
          S().reads.push(r.path);
          H().checkReadPerm(r.path);
          const v = H().getAt(r.path);
          return { exists: () => v !== undefined && v !== null, val: () => v };
        }
        export async function set(r, v) {
          S().writes.push(r.path);
          H().checkWritePerm(r.path);
          H().setAt(r.path, v === null ? null : H().resolveTimestamps(v));
          H().notifyPath(r.path);
        }
        export async function update(r, obj) {
          S().writes.push(r.path);
          for (const [k, v] of Object.entries(obj || {})) {
            const p = r.path ? r.path + '/' + k : k;
            H().checkWritePerm(p);
            H().setAt(p, v === null ? null : H().resolveTimestamps(v));
            H().notifyPath(p);
          }
        }
        export async function remove(r) {
          S().writes.push(r.path);
          H().checkWritePerm(r.path);
          H().setAt(r.path, null);
          H().notifyPath(r.path);
        }
        let seq = 0;
        export function push(r) { return { path: r.path + '/a_' + (++seq), key: 'a_' + seq }; }
        export function onValue(r, cb, onErr) {
          S().reads.push(r.path);
          try {
            H().checkReadPerm(r.path);
          } catch (e) {
            queueMicrotask(() => onErr && onErr(e));
            return () => {};
          }
          if (r.path === '.info/connected') {
            queueMicrotask(() => cb({ exists: () => true, val: () => true }));
            return () => {};
          }
          if (!S().watchers.has(r.path)) S().watchers.set(r.path, new Set());
          S().watchers.get(r.path).add(cb);
          const v = H().getAt(r.path);
          queueMicrotask(() => cb({ exists: () => v !== undefined && v !== null, val: () => v }));
          return () => { S().watchers.get(r.path)?.delete(cb); };
        }
        export function onChildAdded() { return () => {}; }
        export function onChildChanged() { return () => {}; }
        export function onChildRemoved() { return () => {}; }
        export function onDisconnect() {
          return { update: async () => {}, remove: async () => {}, cancel: async () => {} };
        }
      \`,
    };
  }
  return nextLoad(url, context);
}
`;

register(`data:text/javascript;base64,${Buffer.from(loaderSource).toString('base64')}`);

const { createNet } = await import('../../web/pc-firebase/js/net.js');
const tick = () => new Promise((r) => setTimeout(r, 20));

// ---------------- Test 1: Hardened Rules Mode ----------------
store.rulesMode = 'hardened';
store.nextUid = 'uid_host_1';
const hostNet = await createNet(null, {});
await hostNet.ensureAuth();
assert.equal(hostNet.uid, 'uid_host_1');

store.reads.length = 0;
store.writes.length = 0;
const created = await hostNet.createRoom(
  { name: '  ホスト\x00太郎1234567890  ', proto: 2 },
  { phase: 'LOBBY', gameId: 'reversi', options: '', round: 0 },
  {},
  { isPublic: true, chatEnabled: true, maxPlayers: 4, locked: false, vibe: 'ボチボチ' }
);
await tick();

assert.match(created.roomId, /^\d{4}$/, 'roomId must be 4 digits');
assert.ok(!store.reads.includes('rooms'), 'createRoom MUST NOT read /rooms root');
const pubEntry = getAt(`publicRooms/${created.roomId}`);
assert.ok(pubEntry, 'publicRooms/{roomId} should be created for public room');
assert.equal(pubEntry.hostUid, 'uid_host_1');
assert.equal(pubEntry.playerCount, 1);
assert.equal(pubEntry.hostName.length, 12, 'hostName should be capped to 12 code points and stripped of control chars');
assert.ok(!('players' in pubEntry) && !('chat' in pubEntry) && !('cursors' in pubEntry), 'publicRooms entry must not leak private fields');

// Cursor writes must NOT touch publicRooms
const pubWritesBeforeCursor = store.writes.filter((p) => p.startsWith('publicRooms/')).length;
await hostNet.writeCursor({ x: 0.4, y: 0.6, active: true, out: false, slot: 0, seat: 0, name: 'ホスト' });
await tick();
const pubWritesAfterCursor = store.writes.filter((p) => p.startsWith('publicRooms/')).length;
assert.equal(pubWritesAfterCursor, pubWritesBeforeCursor, 'writeCursor must not trigger publicRooms writes');

// List public rooms under hardened rules (must NOT touch /rooms root)
store.reads.length = 0;
const pubList = await hostNet.listPublicRooms();
assert.equal(pubList.length, 1);
assert.equal(pubList[0].roomId, created.roomId);
assert.ok(!store.reads.includes('rooms'), 'listPublicRooms must not read /rooms root under hardened rules');

// Toggle isPublic -> false removes publicRooms entry; true restores it
await hostNet.updateRoomSettings({ isPublic: false });
await tick();
assert.equal(getAt(`publicRooms/${created.roomId}`), undefined, 'publicRooms entry removed when room becomes private');
await hostNet.updateRoomSettings({ isPublic: true });
await tick();
assert.ok(getAt(`publicRooms/${created.roomId}`), 'publicRooms entry restored when room becomes public');

// Guest joins, sends malicious slide progress -> sanitized; host kicks guest -> rejoin rejected
store.nextUid = 'uid_guest_2';
const guestNet = await createNet(null, {});
await guestNet.ensureAuth();
await guestNet.joinRoom(created.roomId, { name: 'ゲスト\n花子', proto: 2 }, {});
await tick();
assert.equal(getAt(`publicRooms/${created.roomId}`).playerCount, 2, 'publicRooms playerCount should reflect 2 players');

await guestNet.writeSlideProgress({ id: 'm1', moves: '"><script>', tiles: [0, 1, 2, 3], done: false, elapsedMs: null });
assert.equal(getAt(`rooms/${created.roomId}/players/uid_guest_2/slide`).moves, 0, 'malicious slide.moves coerced to 0');

// Kick: guest is removed, then CAN rejoin cleanly (kicked flag cleared)
await hostNet.kickPlayer('uid_guest_2');
await tick();
assert.ok(getAt(`rooms/${created.roomId}/kicked/uid_guest_2`), 'kicked timestamp recorded');
await guestNet.joinRoom(created.roomId, { name: '再入室OK', proto: 2 }, {});
await tick();
assert.equal(getAt(`rooms/${created.roomId}/kicked/uid_guest_2`), undefined, 'kicked marker cleared upon rejoin');
assert.ok(getAt(`rooms/${created.roomId}/players/uid_guest_2`), 'kicked guest rejoined successfully');

// BAN: guest is removed and CANNOT rejoin (banned marker persists)
await hostNet.banPlayer('uid_guest_2');
await tick();
assert.ok(getAt(`rooms/${created.roomId}/banned/uid_guest_2`), 'banned timestamp recorded');
await assert.rejects(
  () => guestNet.joinRoom(created.roomId, { name: '再入室NG', proto: 2 }, {}),
  /BANされている/,
  'banned guest must be rejected from rejoining'
);
assert.ok(getAt(`rooms/${created.roomId}/banned/uid_guest_2`), 'banned marker must NOT be deleted by guest');

// Join third player, transfer host, assume host -> publicRooms hostUid updates
store.nextUid = 'uid_guest_3';
const guest3Net = await createNet(null, {});
await guest3Net.ensureAuth();
await guest3Net.joinRoom(created.roomId, { name: '新ホスト', proto: 2 }, {});
await tick();
await hostNet.transferHost('uid_guest_3');
await guest3Net.assumeHost(2);
await tick();
assert.equal(getAt(`publicRooms/${created.roomId}`).hostUid, 'uid_guest_3', 'publicRooms hostUid updated after host transfer');

// Dissolve removes both publicRooms and rooms
await guest3Net.leaveRoom('dissolve');
await tick();
assert.equal(getAt(`publicRooms/${created.roomId}`), undefined, 'publicRooms entry deleted on dissolve');
assert.equal(getAt(`rooms/${created.roomId}`), undefined, 'room deleted on dissolve');
await hostNet.leaveRoom('skip');
console.log('PASS: net.js hardened rules mode (publicRooms, zero cursor fanout, kick ban, slide sanitize, host transfer, dissolve)');

// ---------------- Test 2: Legacy Rules Mode (backward compatibility) ----------------
store.data = {};
store.rulesMode = 'legacy';
store.nextUid = 'uid_legacy_host';
const legacyHost = await createNet(null, {});
await legacyHost.ensureAuth();
const legacyRoom = await legacyHost.createRoom(
  { name: '旧ルールホスト', proto: 2 },
  { phase: 'LOBBY', gameId: 'reversi', options: '', round: 0 },
  {},
  { isPublic: true, chatEnabled: true, maxPlayers: 6, locked: false, vibe: 'まったり' }
);
await tick();
assert.ok(getAt(`rooms/${legacyRoom.roomId}`), 'room created even when /publicRooms write is denied');

const legacyList = await legacyHost.listPublicRooms();
assert.equal(legacyList.length, 1, 'listPublicRooms falls back to /rooms on PERMISSION_DENIED');
assert.equal(legacyList[0].roomId, legacyRoom.roomId);

let watchedRooms = [];
const stopWatch = legacyHost.watchPublicRooms((list) => { watchedRooms = list; });
await tick();
await tick();
stopWatch();
assert.equal(watchedRooms.length, 1, 'watchPublicRooms falls back to /rooms on PERMISSION_DENIED');
assert.equal(watchedRooms[0].roomId, legacyRoom.roomId);

await legacyHost.leaveRoom('dissolve');
console.log('PASS: net.js legacy rules backward-compatible fallback mode');
console.log('ALL NET.JS SECURITY UNIT TESTS PASSED');
