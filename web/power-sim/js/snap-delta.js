/* =====================================================================
 * PPSDelta — マルチプレイの状態の差分配信(2026-12-11)
 *   ホストは前に送った状態と比べ、変わった所だけを Firebase の
 *   複数パス更新(update の "snap/a/b": 値)で書く。ゲストは Firebase が
 *   組み立てた全体を受け取る(手元で足し合わせる処理は要らない)。
 *   一定周期でホストが状態の要約(ハッシュ)を添え、ゲストは受け取った
 *   全体から同じ計算をして比べる(正誤チェック)。
 *
 *   ここでの「状態」は Firebase に置いた時の形で考える:
 *   - 値が null / undefined の所と、空の {} [] は「無い」(Firebase が消すため)
 *   - 配列は 0,1,2… のキーのオブジェクトと同じ(Firebase が化けさせるため)
 *   - 整数でない数は 8 桁に丸めて送る(表示には十分。送る量が半分ほどになる)
 *   2・3・8〜10号機の sim・bop(JSON の文字列)は、送る時だけ項目ごとに分ける(wire)。
 *   ブラウザと Node(試験)の両方で使える。
 * ===================================================================== */
(function (root) {
'use strict';

var FINITE_INF = 999999;
var SIG = 8;                 // 整数でない数の有効桁
var SPLIT_MIN = 200;         // sim の項目がこの字数より大きい物は、もう 1 段分ける
var META = { epoch: 1, seq: 1, at: 1, chk: 1 };

function isObj(v) { return v !== null && typeof v === "object"; }
function num(v) {
  if (!isFinite(v)) return v !== v ? 0 : (v > 0 ? FINITE_INF : -FINITE_INF);
  if (v === Math.floor(v)) return v;
  return +v.toPrecision(SIG);
}
/* Firebase に置いた時の形へ。無い物は undefined を返す */
function norm(v) {
  if (v === null || v === undefined || typeof v === "function") return undefined;
  if (typeof v === "number") return num(v);
  if (!isObj(v)) return v;
  var any = false, out;
  if (Array.isArray(v)) {
    out = new Array(v.length);
    for (var i = 0; i < v.length; i++) { var x = norm(v[i]); if (x !== undefined) { out[i] = x; any = true; } else out[i] = null; }
    while (out.length && out[out.length - 1] === null) out.pop();
  } else {
    out = {};
    var ks = Object.keys(v);
    for (var j = 0; j < ks.length; j++) { var y = norm(v[ks[j]]); if (y !== undefined) { out[ks[j]] = y; any = true; } }
  }
  return any ? out : undefined;
}
function keysOf(v) {
  if (Array.isArray(v)) { var a = []; for (var i = 0; i < v.length; i++) if (v[i] !== null && v[i] !== undefined) a.push(String(i)); return a; }
  return Object.keys(v).filter(function (k) { return v[k] !== null && v[k] !== undefined; });
}
function child(v, k) { var x = v[k]; return x === null ? undefined : x; }
function size(v) { return v === undefined ? 4 : JSON.stringify(v).length; }

/* prev と next(どちらも norm 済み)の差分を ops([パス, 値|null] の並び)に足す。
 * 子の差分の方が、その所を丸ごと送るより大きくなる時は丸ごと送る。 */
function diffInto(prev, next, path, ops) {
  if (next === undefined) { if (prev !== undefined) ops.push([path, null]); return; }
  if (!isObj(next) || !isObj(prev)) {
    if (isObj(next) || prev !== next) ops.push([path, next]);
    return;
  }
  var sub = [], seen = {}, kn = keysOf(next), kp = keysOf(prev), i, k;
  for (i = 0; i < kn.length; i++) { k = kn[i]; seen[k] = 1; diffInto(child(prev, k), child(next, k), path + "/" + k, sub); }
  for (i = 0; i < kp.length; i++) { k = kp[i]; if (!seen[k]) sub.push([path + "/" + k, null]); }
  if (!sub.length) return;
  var cost = 0;
  for (i = 0; i < sub.length; i++) cost += sub[i][0].length + size(sub[i][1]) + 4;
  if (cost > path.length + size(next) + 4) ops.push([path, next]);
  else for (i = 0; i < sub.length; i++) ops.push(sub[i]);
}
function diff(prev, next, base) {
  var ops = [];
  diffInto(prev, next, base, ops);
  return ops;
}

/* 並びに依らない要約(FNV-1a 32bit を 2 本)。配列とオブジェクト、無い物の扱いは norm と同じ */
function canon(v) {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return String(num(v));
  if (!isObj(v)) return JSON.stringify(v);
  var ks = keysOf(v).sort(), s = "", n = 0;
  for (var i = 0; i < ks.length; i++) {
    var c = canon(v[ks[i]]);
    if (c === "") continue;
    s += (n++ ? "," : "") + JSON.stringify(ks[i]) + ":" + c;
  }
  return n ? "{" + s + "}" : "";
}
function hashStr(s) {
  var h1 = 0x811c9dc5, h2 = 0x01000193 ^ s.length;
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0; h2 ^= h2 >>> 13;
  }
  return h1.toString(36) + "." + (h2 >>> 0).toString(36) + "." + s.length.toString(36);
}
function body(snap) {
  var o = {};
  Object.keys(snap || {}).forEach(function (k) { if (!META[k]) o[k] = snap[k]; });
  return o;
}
function hash(snap) { return hashStr(canon(body(snap))); }

/* ---- 2・3・8〜10号機の sim(JSON の文字列)を送る時だけ分ける ---- */
function escKey(k) { return String(k).replace(/[%.#$\[\]\/]/g, function (c) { return "%" + c.charCodeAt(0).toString(16).toUpperCase(); }) || "%00"; }
function unescKey(k) { return k === "%00" ? "" : k.replace(/%([0-9A-F]{2})/g, function (m, h) { return String.fromCharCode(parseInt(h, 16)); }); }
function jsonNum(k, v) { return typeof v === "number" ? num(v) : v; }
function splitJson(str) {
  var o; try { o = JSON.parse(str); } catch (e) { return str; }
  if (!isObj(o) || Array.isArray(o)) return str;
  var out = { "~": 1 };
  Object.keys(o).forEach(function (k) {
    var v = o[k], js = JSON.stringify(v, jsonNum);
    if (js === undefined) return;
    if (isObj(v) && !Array.isArray(v) && js.length > SPLIT_MIN && Object.keys(v).length) {
      var inner = { "~": 1 };
      Object.keys(v).forEach(function (k2) { var j2 = JSON.stringify(v[k2], jsonNum); if (j2 !== undefined) inner[escKey(k2)] = j2; });
      out[escKey(k)] = inner;
    } else out[escKey(k)] = js;
  });
  return out;
}
function joinPart(p) {
  if (typeof p === "string") { try { return JSON.parse(p); } catch (e) { return undefined; } }
  if (isObj(p)) { var o = {}; Object.keys(p).forEach(function (k) { if (k === "~") return; var v = joinPart(p[k]); if (v !== undefined) o[unescKey(k)] = v; }); return o; }
  return undefined;
}
function joinJson(w) {
  if (typeof w === "string" || !isObj(w)) return w;
  return JSON.stringify(joinPart(w));
}
/* ホストの getSnapshot() → 送る形(norm 済み) */
function toWire(snap) {
  var s = {};
  Object.keys(snap || {}).forEach(function (k) { s[k] = snap[k]; });
  if (typeof s.sim === "string") s.sim = splitJson(s.sim);
  if (typeof s.bop === "string") s.bop = splitJson(s.bop);
  return norm(s) || {};
}
/* 受け取った形 → applySnapshot に渡す形 */
function fromWire(w) {
  if (!isObj(w)) return w;
  var s = {};
  Object.keys(w).forEach(function (k) { s[k] = w[k]; });
  if (isObj(s.sim) && s.sim["~"]) s.sim = joinJson(s.sim);
  if (isObj(s.bop) && s.bop["~"]) s.bop = joinJson(s.bop);
  return s;
}

/* Firebase の update と同じ規則で ops を手元の木に当てる(Local の同期と試験用) */
function applyOps(tree, ops, base) {
  tree = isObj(tree) ? tree : {};
  ops.forEach(function (op) {
    var path = op[0];
    if (base) { if (path.indexOf(base + "/") === 0) path = path.slice(base.length + 1); else if (path === base) path = ""; }
    if (path === "") { tree = op[1] === null ? {} : JSON.parse(JSON.stringify(op[1])); return; }
    var parts = path.split("/"), o = tree;
    for (var i = 0; i < parts.length - 1; i++) { if (!isObj(o[parts[i]])) o[parts[i]] = {}; o = o[parts[i]]; }
    var last = parts[parts.length - 1];
    if (op[1] === null) delete o[last]; else o[last] = JSON.parse(JSON.stringify(op[1]));
  });
  return tree;
}

var API = { norm: norm, diff: diff, hash: hash, canon: canon, toWire: toWire, fromWire: fromWire, applyOps: applyOps, splitJson: splitJson, joinJson: joinJson, body: body, META: META };
if (typeof module !== "undefined" && module.exports) module.exports = API;
root.PPSDelta = API;
})(typeof window !== "undefined" ? window : globalThis);
