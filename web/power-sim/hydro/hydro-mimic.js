/* 10号機 揚水式水力 奥多々良木型 1,932MW — 揚水水路・上部サージタンク断面模式板 (PPMimic)
 * 黒川ダム(上池) → 取水ゲート/除塵 → 導水路 → 上部サージタンク(±26m 質量振動) →
 * 3条水圧鉄管(PS-1/2/3) → 地下発電所(球形入口弁 IV / ポンプ水車 / 発電電動機 4定速+2可変速DFIM) →
 * 吸出し管・放水路 → 多々良木ダム(下池)。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var W = 746, H = 330, YS = [146, 222, 298];   // YS = 水車 3 組の高さ
  var C = PPMimic.C;
  var M = null, host = null, inner = null;

  function build() {
    var m = PPMimic(W, H), p = m.pipe, tag = m.tag, note = m.note, dig = m.dig;

    // 上部調整池 (黒川ダム)。洪水吐は池の横から川へ
    m.box(10, 44, 120, 66, "#c8c5b5", 2.5); tag("上池 黒川ダム", 18, 50, "eq"); dig("upM", "m", 26, 76, 84, 3, 1);
    p([[40, 110], [40, 176]], C.cw, 5); m.arrow(40, 186, "d", C.cw);
    m.valve("spill", 40, 142, "v", true); tag("洪水吐", 54, 135); note("黒川", 54, 176);

    // 導水路: 取水ゲート → 除塵スクリーン → サージタンク → 水圧鉄管の分岐
    p([[130, 92], [330, 92], [330, YS[2]], [398, YS[2]]], C.water, 8);
    p([[330, YS[0]], [398, YS[0]]], C.water, 8); p([[330, YS[1]], [398, YS[1]]], C.water, 8);
    m.valve("ig", 170, 92, "h"); tag("取水ゲート", 170, 62, "ca");
    m.box(200, 80, 22, 24, "#8d8f8a", 2); m.raw('<path d="M206 82 V102 M211 82 V102 M216 82 V102" stroke="' + m.INK + '" stroke-width="1.4"/>'); tag("除塵", 211, 112, "ca");
    p([[256, 92], [256, 70]], C.water, 8); m.box(236, 14, 40, 56, "#c8c5b5", 2.5); tag("サージタンク", 284, 14); dig("srg", "m", 284, 32, 84, 3, 1);
    m.dirLamp("gen1", 288, 92, "r", "a"); m.dirLamp("pmp1", 310, 92, "l", "b"); note("発電", 288, 108, "ca"); note("揚水", 310, 108, "ca");
    tag("水圧鉄管", 320, 190, "ra");

    // 地下発電所: 入口弁 → ポンプ水車。発電電動機は水車の真上(立軸)。放水路は水車の右から下池へ
    m.raw('<rect x="344" y="' + (YS[0] - 62) + '" width="196" height="' + (YS[2] - YS[0] + 86) + '" fill="none" stroke="#85877f" stroke-width="1.4" stroke-dasharray="7 5"/>');
    tag("地下発電所", 536, YS[0] - 81, "ra");
    YS.forEach(function (y, k) {
      p([[430, y], [580, y]], C.cw, 7);
      m.raw('<path d="M414 ' + (y - 16) + ' V' + (y - 28) + '" stroke="' + m.INK + '" stroke-width="4"/>');
      m.raw('<circle cx="414" cy="' + y + '" r="16" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2.4"/><circle cx="414" cy="' + y + '" r="5" fill="' + m.INK + '"/>');
      m.box(390, y - 46, 48, 18, "#c8c5b5", 2.2); note("GM", 414, y - 43, "ca");
      m.valve("iv" + (k + 1), 366, y, "h"); note("入口弁", 366, y - 23, "ca");
      tag(["No.1-2", "No.3-4", "No.5-6"][k], 446, y - 46); m.lamp("u" + (k + 1), 502, y - 46); dig("mw" + (k + 1), "MW", 446, y - 29, 88, 4);
    });
    p([[580, YS[0]], [580, YS[2]]], C.cw, 8); p([[580, YS[1]], [616, YS[1]]], C.cw, 8); tag("放水路", 590, YS[2] - 14);
    m.box(616, YS[1] - 42, 120, 66, "#c8c5b5", 2.5); tag("下池 多々良木ダム", 624, YS[1] - 36, "eq"); dig("loM", "m", 632, YS[1] - 10, 84, 3, 1);

    // 落差と鉄管の圧力
    tag("有効落差", 616, 14); dig("netH", "m", 616, 32, 96, 4, 1);
    tag("鉄管圧力", 616, 66); dig("prP", "MPa", 616, 84, 96, 3, 2);

    return m;
  }

  function fit() {
    if (!host || !inner) return;
    var k = host.clientWidth / W;
    if (!k) return;
    PPMimic.fit(host, inner, W, H);
  }

  function mount() {
    host = document.querySelector("#view-waterway .wwmimic");
    if (!host) return;
    host.innerHTML = '<div class="mm"></div>';
    inner = host.firstChild;
    M = build();
    inner.innerHTML = M.html();
    M.bind(inner);
    fit();
    if (window.ResizeObserver) new ResizeObserver(fit).observe(host);
    else addEventListener("resize", fit);
  }

  function update(bs) {
    if (!M || !bs) return;
    var st = bs.core, ww = bs.waterway, us = bs.units || [];
    var upM = (st.upperVolumeM3 || 0) / 621000;
    var loM = (st.lowerVolumeM3 || 0) / 668000;
    var prP = ww.penstocks && ww.penstocks[0] ? ww.penstocks[0].pressMPa : 0;
    var gen = st.mode === "generate" && st.flowM3s > 5;
    var pmp = st.mode === "pump" && st.flowM3s < -5;
    var srg = ww.surgeLevelM || 0, run = st.unitRun || [], act = st.mode !== "standby" || st.rotDir > 0;
    function on(k) { return (gen || pmp) && !!(run[k * 2] || run[k * 2 + 1]); }
    function mw(k) { return String(Math.round(act && st.unitShare ? (st.mode === "pump" ? -(st.pumpInputMW || 0) : st.grossMW || 0) * (st.unitShare[k * 2] + st.unitShare[k * 2 + 1]) : 0)); }

    M.set({
      d: {
        upM: upM.toFixed(1),
        loM: loM.toFixed(1),
        srg: (srg >= 0 ? "+" : "") + srg.toFixed(1),
        netH: (st.netHeadM || 0).toFixed(1),
        prP: prP.toFixed(2),
        mw1: mw(0), mw2: mw(1), mw3: mw(2)
      },
      v: {
        ig: !!ww.intakeOpen,
        spill: { pos: Math.max(0, Math.min(1, (ww.spillwayPct || 0) / 100)) },
        iv1: !!(us[0] && us[0].ivOpen) || !!(us[1] && us[1].ivOpen),
        iv2: !!(us[2] && us[2].ivOpen) || !!(us[3] && us[3].ivOpen),
        iv3: !!(us[4] && us[4].ivOpen) || !!(us[5] && us[5].ivOpen)
      },
      s: {
        gen1: { on: gen },
        pmp1: { on: pmp },
        u1: { on: on(0) }, u2: { on: on(1) }, u3: { on: on(2) }
      }
    });

  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
  window.HydroWaterMimic = { update: update, fit: fit, mount: mount, W: W, H: H };
})();
