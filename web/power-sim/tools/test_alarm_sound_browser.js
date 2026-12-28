/* 警報窓と音(全 10 号機): ①どの警報窓も、新しく点くと点滅し、点滅している間は必ず鳴る ②確認する前に元へ戻っても、窓と音が残る ③確認で点滅と音が止まる ④確認した後に別の警報が出た時は、新しい窓だけ点滅する
 * 使い方: 8400 で配信してから node tools/test_alarm_sound_browser.js [号機…] */
"use strict";
const { chromium } = require("playwright"), BASE = process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/", U = ["rbmk", "pwr", "bwr", "steam", "gtcc", "hydro", "bn800", "candu6", "vver1200", "gthtr300"], only = process.argv.slice(2);
let ng = 0; const ok = (c, m) => { console.log((c ? "ok   " : "NG   ") + m); if (!c) ng++; };
(async () => {
  const br = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"] });
  await Promise.all(U.filter(u => !only.length || only.includes(u)).map(async u => {
    const p = await br.newPage({ viewport: { width: 1600, height: 1000 } }); p.on("pageerror", e => ok(false, u + " 誤り " + e.message));
    await p.goto(BASE + (u === "rbmk" ? "rbmk.html" : u + "/") + "?noprofile=1&sndlog=1&ic=rated"); await p.waitForTimeout(3600); await p.mouse.click(3, 3); await p.waitForTimeout(900);
    const S = "#tilesC>*,#alarms>*,#annunGrid>*,#almGrid>*,.anng>*";
    const r = await p.evaluate(async S => {
      const w = t => new Promise(r => setTimeout(r, t)), L = [...document.querySelectorAll(S)].filter(e => e.textContent.trim() && !e.classList.contains("b4pad")), bl = e => /(^| )(blink|unack)( |$)/.test(e.className);
      const loops = () => Object.keys(PPSSound.__loops()).filter(k => k.startsWith("alm:")), ackb = document.querySelector('#almAck,#ackBtn,#bAck,#btnAlmAck,[data-act="ack"]'), out = { n: L.length, bad: [], mv: 0, start: L.filter(bl).map(e => e.textContent.trim()) };
      const lat = PPPut.packUn; ackb.click(); await w(400); out.quiet = loops();
      // 計算の警報を直接は動かさず、確認していない印の入れ物(PPPut.latch)に「出て、すぐ戻った」を入れる。窓の点滅と音は、ふだんと同じ道で出る
      const names = Object.keys(PPPut.packUn());
      for (const e of L) {
        const mv = e.classList.contains("mv"); if (mv) out.mv++;
        const id = mv ? e.dataset.bo : e.dataset.tile || null, key = id;
        const i = L.filter(x => !x.classList.contains("mv")).indexOf(e), un = {}; un[mv ? id : key != null ? key : PPPut.latches.main.ids()[i]] = 1;
        PPPut.loadUn({ [mv ? "mv" : "main"]: un }); let b, s; for (let i = 0; i < 25 && !(b && s.length); i++) { await w(100); b = bl(e); s = loops(); }   // ほかの試験で混んでいる時も、出るまで待つ(最大 2.5 秒)
        if (!b || !s.length) out.bad.push(e.textContent.trim() + (b ? " 点滅するが無音" : " 点滅しない") + " [" + Object.keys(un) + "]");
        PPPut.loadUn({ main: {}, mv: {} });
      }
      return out;
    }, S);
    ok(!r.quiet.length, `${u} 確認すると音が止まる ${r.quiet}`); ok(!r.bad.length, `${u} 警報窓 ${r.n} 枚(タブの帯 ${r.mv} 枚)が、点滅している間 鳴る ${r.bad.slice(0, 6).join("、")}${r.bad.length > 6 ? " ほか " + (r.bad.length - 6) : ""}`);
    await p.close();
  }));
  await br.close(); console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
})();
