/* 原稿の手順の行を全部並べる(試験・見直し用)。node tools/manual/rows.js [号機…] → 号機 文書番号 [行の文, 期待する状態, ならない時] */
"use strict";
const fs = require("fs"), path = require("path"), UNITS = ["rbmk", "pwr", "bwr", "bn800", "candu6", "vver1200", "gthtr300", "steam", "gtcc", "hydro"];
function rows(u) {
  const out = [], id = (...a) => a, D = { h: id, h3: id, p: id, L: id, raw: id, draw: id, fig: id, N: id, C: id, tbl: (c, h, r) => ({ tbl: r, head: h }), S: (t, acts) => ({ s: t, acts }), proc: r => ({ proc: r }) };
  const dir = path.join(__dirname, u), idx = require(path.join(dir, "index.js"));
  for (const f of ["om", "op", "arp", "eop", "sim"]) { let m; try { m = require(path.join(dir, f + ".js")); } catch (e) { continue; }
    let d; try { d = m(D, idx); } catch (e) { out.err = f + " " + e.message; continue; }
    for (const x of Array.isArray(d) ? d : d.docs || []) for (const b of x.blocks || []) if (b && b.proc) b.proc.forEach(r => (r && r.acts || []).forEach(a => out.push({ u, f, no: x.no, step: r.s, a: [].concat(a) }))); }
  return out;
}
module.exports = { rows, UNITS };
if (require.main === module) for (const u of process.argv.slice(2).length ? process.argv.slice(2) : UNITS) { const r = rows(u); if (r.err) console.log("ERR", u, r.err); r.forEach(x => console.log([u, x.no, x.step, ...x.a].join("\t"))); }
