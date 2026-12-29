#!/usr/bin/env node
/* 7号機 送風機: 主操作盤の「起動」1 回で 4 台が 1 台ずつ(前の台が回り上がってから)起動し、その間「起動」が点滅、「停止」1 回で全部止まる。4〜6号機の給水ポンプは 1 台ずつ動かせる
 *   python3 -m http.server -d web 8400 を動かしてから node tools/test_fan_seq_browser.js */
"use strict";
const { chromium } = require("playwright"), BASE = process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/";
let ng = 0; const ok = (c, m) => { console.log((c ? "ok   " : "NG   ") + m); if (!c) ng++; };
(async () => {
  const br = await chromium.launch();
  await Promise.all([(async () => {
    const p = await br.newPage({ viewport: { width: 1600, height: 1000 } }); p.on("pageerror", e => ok(false, e.message)); await p.goto(BASE + "gthtr300/?noprofile=1&ic=cold"); await p.waitForTimeout(2200);
    const r = await p.evaluate(async () => {
      const w = t => new Promise(r => setTimeout(r, t)), s = gthtrSim(), b = document.getElementById("fnUp"), o = document.getElementById("fnDn"), A = [];
      b.click(); let first = null, prev = 0; const t0 = s.t; await w(400); const mv = b.classList.contains("mv"), w2 = s.fanReq && s.fanReq.slice();
      for (let i = 0; i < 400 && s.precoolFans < 4; i++) { s.step(0.5, 0.5); const n = s.precoolFans; if (n !== prev) { A.push([n, Math.round(s.t - t0), Math.min(1, ...s.fanOn.slice(0, prev).map((x, k) => PPDrive.f(s.fanOn, k)))]); prev = n; } }
      for (let i = 0; i < 60; i++) s.step(0.5, 0.5); await w(400); const end = [b.className, o.className]; o.click(); await w(400); const stop = [s.precoolFans, o.classList.contains("mv")]; return { mv, w2, A, end, stop }; });
    console.log(JSON.stringify(r)); ok(r.mv, "押した後、「起動」が点滅する"); ok(r.A.length === 4 && r.A.every((a, i) => a[0] === i + 1 && a[2] >= 0.94) && r.A[3][1] - r.A[0][1] > 20, "4 台が 1 台ずつ、前の台が回り上がってから起動する"); ok(/\bon\b/.test(r.end[0]) && !/\bmv\b/.test(r.end[0]) && !/\bon\b/.test(r.end[1]), "4 台そろうと「起動」が点灯"); ok(r.stop[0] === 0 && r.stop[1], "「停止」1 回で全部止まり、止まるまで点滅する");
  })(), ...["bn800", "candu6", "vver1200"].map(async u => {
    const p = await br.newPage({ viewport: { width: 1600, height: 1000 } }); p.on("pageerror", e => ok(false, u + e.message)); await p.goto(BASE + u + "/?noprofile=1&ic=rated"); await p.waitForTimeout(2200);
    const r = await p.evaluate(async u => { const w = t => new Promise(r => setTimeout(r, t)), s = window[{ bn800: "bn800Sim", candu6: "candu6Sim", vver1200: "vverSim" }[u]](), on = () => s.fwOn.map(Number).join(""), o = [on()]; document.getElementById("fwpOn2").click(); await w(300); o.push(on(), document.getElementById("fwpOn2").classList.contains("mv")); document.getElementById("fwpOff0").click(); await w(300); o.push(on()); return o; }, u);
    ok(r[0] === "110" && r[1] === "111" && r[2] && r[3] === "011", u + " 給水ポンプを 1 台ずつ起動・停止できる " + r);
  })]);
  await br.close(); console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
})();
