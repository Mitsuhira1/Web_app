/* 押した機器が一瞬で変わらないかの検査(全号機・全ボタン。2026-12-27 ユーザーの指示「瞬間で起動するのは例外なく絶対NG」)
 *   python3 -m http.server -d web 8400 を動かしてから: node tools/test_ramp_browser.js [号機…] [--ic 初期条件] [--part 1/3] [--all]
 * 実際の画面で、起動・停止・開閉のボタンを 1 つずつ押し、0.1 秒ごとに計算の全部の値を見る。押してから 30 秒の間の変わりの半分より多くが 1 回(0.1 秒)で変わった値を「一瞬」として出す。
 * --screen を付けると、タブを 1 つずつ開き、そのタブに出ている数字(7 セグの窓・配管図の数)を見る。計算はなめらかでも、画面の式が「運転 ? 値 : 0」だと一瞬で変わる物を見つける
 * 時計を差し替えて進めるので、待ち時間はかからない。ボタンごとに同じ状態から始める。 */
"use strict";
const { chromium } = require("playwright");
const arg = process.argv.slice(2), opt = n => arg.includes(n) ? arg[arg.indexOf(n) + 1] : null, IC = opt("--ic") || "rated", PART = (opt("--part") || "1/1").split("/").map(Number);
const ALL = ["rbmk", "pwr", "bwr", "bn800", "candu6", "vver1200", "gthtr300", "steam", "gtcc", "hydro"], U = arg.filter(a => ALL.includes(a));
const BASE = process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/";
const fake = () => {
  let now = 1000, id = 1, raf = new Map(), T = new Map(), epoch = Date.now(); const D = Date;
  performance.now = () => now; Date.now = () => epoch + now;
  window.requestAnimationFrame = f => { raf.set(++id, f); return id; }; window.cancelAnimationFrame = i => raf.delete(i);
  window.setTimeout = (f, ms, ...a) => { T.set(++id, { f, at: now + (+ms || 0), a }); return id; }; window.setInterval = (f, ms, ...a) => { T.set(++id, { f, at: now + (+ms || 0), a, ev: Math.max(10, +ms || 0) }); return id; };
  window.clearTimeout = window.clearInterval = i => T.delete(i);
  window.__tick = ms => { now += ms; for (const [i, t] of [...T]) { if (t.at > now || !T.has(i)) continue; if (t.ev) t.at = now + t.ev; else T.delete(i); try { typeof t.f === "function" && t.f(...t.a); } catch (e) { console.log("timer " + e.message); } }
    const L = [...raf.values()]; raf.clear(); L.forEach(f => { try { f(now); } catch (e) { console.log("raf " + e.message); } }); };
  const real = window.MessageChannel; const ch = new real(); window.__auto = true; ch.port1.onmessage = () => { if (window.__auto) { window.__tick(20); ch.port2.postMessage(0); } }; ch.port2.postMessage(0);
};
const audit = ([part, of, screen]) => {
  window.__auto = false; const H = PPSHooks, base = H.saveState();
  const flat = (o, p, out, d) => { if (typeof o === "number") { if (isFinite(o)) out[p] = o; } else if (o && typeof o === "object" && d < 8) for (const k in o) flat(o[k], p ? p + "." + k : k, out, d + 1); };
  const P = s => { if (typeof s === "string" && /^[[{]/.test(s)) { try { return JSON.parse(s); } catch (e) {} } return s; };
  let els = [];   // 今のタブに出ている、数字だけの字
  const own = e => { let s = ""; for (const c of e.childNodes) if (c.nodeType === 3) s += c.data; return s.replace(/[\s,\u2212]/g, m => m === "\u2212" ? "-" : ""); };
  const collect = () => { els = [...document.querySelectorAll("#app *,#panel *,#board *,#simStage *")].filter(e => (e.offsetWidth || e.getBBox && e.getBoundingClientRect().width) && !e.closest("button,#simbar,#sysBar,.dcs-top,.w7") && /^[-+]?\d+(\.\d+)?$/.test(own(e))); };
  const nm = e => { const p = e.closest("[id]"), q = e.dataset && (e.dataset.v || e.dataset.bv || e.dataset.k); return (q || (p ? p.id : "?")) + "#" + els.indexOf(e); }, dec = {};
  const readS = () => { const o = {}; for (const e of els) { const t = own(e); if (/^[-+]?\d+(\.\d+)?$/.test(t)) { const k = nm(e); o[k] = +t; dec[k] = Math.max(dec[k] || 0, (t.split(".")[1] || "").length); } } return o; };
  const readC = () => { const s = H.getSnapshot(), o = {}; flat({ s: s.state, sim: P(s.sim), bop: P(s.bop), g: window.PPSSound && PPSSound.simState && PPSSound.simState() }, "", o, 0); return o; };
  const seen = new Set(), all = [...document.querySelectorAll("button[data-bact],button[data-act],button[id]")].filter(b => {
    if (b.closest("#simbar,.w7,.w7menu,#mpRoot,#tabs,.tabs,.tabbar,#settings,.modal,.dcs-top,.dcs-tab,#sysBar,.cntpan") || !b.closest("#app,#panel,#board,#simStage")) return false;
    const k = b.dataset.bact || b.dataset.act || b.id; if (seen.has(k) || /^(ack|ack-all|alm-test|buzzer|tab|menu|ic|pg|page|rec|log|theme|save|load|lang|snd|scale|pause|cnt|lamp)/i.test(k) || /tab|menu|almTest|manual|lampTest|Buzz|Ack|print/i.test(b.id || "")) return false; seen.add(k); return true; });
  const PAIR = [["start", "stop"], ["open", "close"], ["on", "off"], ["Start", "Stop"], ["Open", "Close"], ["On", "Off"], ["up", "dn"], ["Up", "Dn"]];
  let L = all; const find = k => all.find(b => (b.dataset.bact || b.dataset.act || b.id) === k);
  const OPP = k => { for (const [x, y] of PAIR) for (const [f, t] of [[x, y], [y, x]]) { const r = new RegExp(/[A-Z]/.test(f) ? f + "(?![a-z])" : "(^|-)" + f + "(?=-|$)"); if (r.test(k)) { const o = k.replace(r, m => m.replace(f, t)); if (find(o)) return o; } } return null; };
  const res = [], SKIP = /(\.|^)(t|tt|time|lastT|tStart|seq|at|_t|tickT|T0|tOn|tOff|ts|clock|age|elapsed|timer)$|(cps|periodS|\.phase|\.set|\.pset|air\.ld|air\.sup|gridDemandMW|\.cwN)$|rodWorth|hist|Hist|log\b|Log|events|alarm|rng|seed|msg|_mb|__|_fill\.ph|\.ph$/;
  const read = screen ? readS : readC, one = (b, n) => {
    if (n % of !== part - 1) return; const key = b.dataset.bact || b.dataset.act || b.id;
    H.loadState(base); for (let i = 0; i < 5; i++) window.__tick(100);
    // 今の状態で押しても変わらない側(起動中に起動)は、先に反対を押して止めておく
    let a = read(); const first = a, mx = {}, mn = {}, mv = {}, at = {}; for (const k in a) mx[k] = mn[k] = a[k];
    const hit = b => { for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) b.dispatchEvent(new (/pointer/.test(t) ? PointerEvent : MouseEvent)(t, { bubbles: true, cancelable: true, button: 0, pointerId: 1, detail: 1 })); };
    const cmdOf = () => { const s = H.getSnapshot(); return s.vars + ""; };
    const drv = () => window.PPDrive ? PPDrive.pack().replace(/[24]/g, x => x === "2" ? "1" : "3") : "";
    const d0 = drv(); hit(b); window.__tick(100);
    const anti = OPP(key);
    if (drv() === d0 && anti) {   // 押しても変わらない側だった: 反対を押して落ち着かせてから、もう一度
      const c = find(anti); H.loadState(base); for (let i = 0; i < 5; i++) window.__tick(100);
      if (c) { hit(c); for (let i = 0; i < (screen ? 250 : 450); i++) window.__tick(100); }
    } else { H.loadState(base); for (let i = 0; i < 5; i++) window.__tick(100); }
    a = read(); for (const k in a) { first[k] = mx[k] = mn[k] = a[k]; }
    hit(b);
    for (let i = 0; i < (screen ? 120 : 300); i++) { window.__tick(100); const c = read(); for (const k in c) { if (a[k] === undefined) { mx[k] = mn[k] = c[k]; continue; } const d = Math.abs(c[k] - a[k]); if (d > (mv[k] || 0)) { mv[k] = d; at[k] = i; } if (c[k] > mx[k]) mx[k] = c[k]; if (c[k] < mn[k]) mn[k] = c[k]; } a = c; }
    const bad = Object.keys(mv).filter(k => { const r = mx[k] - mn[k]; return !SKIP.test(k) && r > (screen ? 2.5 * Math.pow(10, -(dec[k] || 0)) : 1e-6) + (screen ? 0.1 : 0.03) * Math.max(Math.abs(mx[k]), Math.abs(mn[k])) && mv[k] > 0.5 * r; }).map(k => `${k} ${first[k] === undefined ? "-" : +first[k].toPrecision(4)}:${+mn[k].toPrecision(4)}~${+mx[k].toPrecision(4)} @${(at[k] / 10).toFixed(1)}`);
    res.push([tab + key, (b.textContent || "").trim().replace(/\s+/g, ""), bad]);
  };
  let tab = "";
  if (!screen) L.forEach(one);
  else for (const t of [...document.querySelectorAll("#tabs button,.dcs-tab,.tabbtn")].filter((e, i, a) => a.indexOf(e) === i && e.offsetWidth)) {
    H.loadState(base); t.click(); for (let i = 0; i < 10; i++) window.__tick(100);
    collect(); tab = t.textContent.trim() + " › "; L = all.filter(b => b.offsetWidth); L.forEach(one);
  }
  return [L.length, res];
};
(async () => {
  const br = await chromium.launch(); let bad = 0;
  await Promise.all((U.length ? U : ALL).map(async u => {
    const p = await br.newPage({ viewport: { width: 1600, height: 900 } }); p.on("pageerror", e => console.log("誤り " + u + " " + e.message)); await p.addInitScript(fake);
    await p.goto(BASE + (u === "rbmk" ? "rbmk.html?style=c&scale=1&noprofile=1" : u + "/?noprofile=1&ic=" + IC)); await p.waitForTimeout(3000);
    if (u === "rbmk") { await p.evaluate(ic => document.querySelector(`[data-ic="${ic}"]`).click(), IC); await p.waitForTimeout(1500); }
    const [n, res] = await p.evaluate(audit, [PART[0], PART[1], arg.includes("--screen")]);
    console.log(`== ${u} ボタン ${n} (見た ${res.length})`); res.forEach(([k, t, b]) => { if (b.length) { bad++; console.log(`${u}\t${k}\t${t}\t${b.join(" | ")}`); } });
  }));
  await br.close(); console.log(bad ? "一瞬で変わる物があるボタン " + bad : "すべて ok"); process.exit(bad ? 1 : 0);
})();
