/* 10号機 揚水式水力 奥多々良木型 1,932MW — 揚水水路・上部サージタンク断面模式板 (PPMimic)
 * 黒川ダム(上池) → 取水ゲート/除塵 → 導水路 → 上部サージタンク(±26m 質量振動) →
 * 3条水圧鉄管(PS-1/2/3) → 地下発電所(球形入口弁 IV / ポンプ水車 / 発電電動機 4定速+2可変速DFIM) →
 * 吸出し管・放水路 → 多々良木ダム(下池)。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var W = 460, H = 206;
  var C = PPMimic.C;
  var M = null, host = null, inner = null;

  function build() {
    var m = PPMimic(W, H), p = m.pipe, tag = m.tag, note = m.note, dig = m.dig;

    // 地下岩盤の境界線(薄い破線)
    m.raw('<path d="M210 18 L242 50 L328 56 L362 100" fill="none" stroke="#858374" stroke-width="1.2" stroke-dasharray="5 4"/>');

    // 上部調整池 (黒川ダム)
    m.box(8, 20, 92, 54, "#c8c5b5", 2);
    m.raw('<rect id="hmUpWater" x="10" y="34" width="88" height="38" fill="#5e92b8" fill-opacity="0.45"/>');
    tag("上池 黒川ダム", 12, 4);
    dig("upM", "m", 14, 44, 78, 3, 1);

    // 洪水吐 (上池上端から余水放流)
    p([[42, 74], [42, 102], [116, 102]], C.cw, 3.5);
    m.valve("spill", 74, 102, "h", true, 5);
    note("洪水吐", 54, 114);

    // 導水路 + 取水ゲート + 除塵スクリーン
    p([[100, 56], [202, 56]], C.water, 7);
    m.valve("ig", 126, 56, "h", false, 6.5);
    note("取水ゲート", 104, 34);
    m.raw('<rect x="150" y="48" width="12" height="16" fill="#d8d4c4" stroke="' + m.INK + '" stroke-width="1.2"/>'
      + '<path d="M153 50 V62 M156 50 V62 M159 50 V62" stroke="' + m.INK + '" stroke-width="1"/>');
    note("除塵", 146, 70);

    // 上部サージタンク (±26m 質量振動立坑)
    m.box(192, 16, 38, 72, "#e8e4d4", 2);
    m.raw('<rect id="hmSurgeWater" x="194" y="48" width="34" height="38" fill="#4f89b5" fill-opacity="0.58"/>');
    m.raw('<line x1="192" y1="52" x2="230" y2="52" stroke="#8a3824" stroke-width="1" stroke-dasharray="3 2"/>');
    tag("サージタンク", 162, 1);
    dig("srg", "m", 236, 20, 74, 3, 1);
    note("偏差", 236, 8);

    // 3条水圧鉄管 (斜坑 → 地下発電所)
    p([[202, 88], [202, 114], [250, 152], [292, 152]], C.water, 7.5);
    p([[202, 106], [250, 134], [292, 134]], C.water, 4.5);
    p([[202, 122], [250, 170], [292, 170]], C.water, 4.5);
    m.dirLamp("gen1", 230, 122, "r", "a");
    m.dirLamp("pmp1", 252, 110, "l", "b");
    note("3条水圧鉄管", 136, 126);
    note("PS-1〜3", 148, 140);

    // 地下発電所区画
    m.raw('<rect x="276" y="102" width="102" height="88" fill="#d5d1c0" fill-opacity="0.6" stroke="#5d6058" stroke-width="1.4" stroke-dasharray="5 3"/>');
    tag("地下発電所", 282, 88);

    // 入口弁 IV (3条代表) + ポンプ水車 + 発電電動機
    m.valve("iv1", 294, 134, "h", false, 5);
    m.valve("iv2", 294, 152, "h", false, 5);
    m.valve("iv3", 294, 170, "h", false, 5);
    note("IV", 288, 114);

    // ポンプ水車 + 主軸 + 発電電動機箱
    m.raw('<circle cx="332" cy="152" r="14" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="1.8"/>');
    m.raw('<circle cx="332" cy="152" r="5" fill="#d3d0c1" stroke="' + m.INK + '" stroke-width="1.2"/>');
    m.raw('<line x1="332" y1="138" x2="332" y2="120" stroke="' + m.INK + '" stroke-width="2.6"/>');
    m.box(314, 106, 36, 16, "#c8c5b5", 1.6);
    note("GM×6", 318, 108);
    m.lamp("uon", 360, 132);
    note("1-4定 / 5-6変", 304, 178);

    // 吸出し管・放水路 → 下部調整池 (多々良木ダム)
    p([[346, 158], [392, 158]], C.cw, 6.5);
    m.box(386, 124, 68, 66, "#c8c5b5", 2);
    m.raw('<rect id="hmLoWater" x="388" y="148" width="64" height="40" fill="#5e92b8" fill-opacity="0.45"/>');
    tag("下池 多々良木", 386, 108);
    dig("loM", "m", 390, 164, 60, 3, 1);

    // 有効落差・圧力表示 (右上)
    note("有効落差", 342, 8);
    dig("netH", "m", 342, 20, 74, 4, 1);
    note("鉄管圧力", 342, 46);
    dig("prP", "MPa", 342, 58, 74, 3, 2);

    // 凡例 (左下)
    m.raw('<rect x="10" y="168" width="10" height="10" fill="#151715" stroke="#4a4e49"/><polygon points="12,170 18,173 12,176" fill="#ffaa26"/>');
    note("発電方向", 24, 168);
    m.raw('<rect x="10" y="184" width="10" height="10" fill="#151715" stroke="#4a4e49"/><polygon points="18,186 12,189 18,192" fill="#4fc3ff"/>');
    note("揚水方向", 24, 184);

    return m;
  }

  function fit() {
    if (!host || !inner) return;
    var k = host.clientWidth / W;
    if (!k) return;
    inner.style.transform = "scale(" + k.toFixed(4) + ")";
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
    var srg = ww.surgeLevelM || 0;

    M.set({
      d: {
        upM: upM.toFixed(1),
        loM: loM.toFixed(1),
        srg: (srg >= 0 ? "+" : "") + srg.toFixed(1),
        netH: (st.netHeadM || 0).toFixed(1),
        prP: prP.toFixed(2)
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
        uon: { on: gen || pmp }
      }
    });

    // 水位面アニメ (上池 / サージタンク / 下池)
    var upR = inner && inner.querySelector("#hmUpWater");
    if (upR) {
      var uh = Math.max(4, Math.min(48, (st.upperLevelFrac || 0) * 48));
      upR.setAttribute("y", (72 - uh).toFixed(1));
      upR.setAttribute("height", uh.toFixed(1));
    }
    var loR = inner && inner.querySelector("#hmLoWater");
    if (loR) {
      var lh = Math.max(4, Math.min(58, (st.lowerLevelFrac || 0) * 58));
      loR.setAttribute("y", (188 - lh).toFixed(1));
      loR.setAttribute("height", lh.toFixed(1));
    }
    var sgR = inner && inner.querySelector("#hmSurgeWater");
    if (sgR) {
      var sh = Math.max(6, Math.min(66, 36 + (srg / 26) * 28));
      sgR.setAttribute("y", (86 - sh).toFixed(1));
      sgR.setAttribute("height", sh.toFixed(1));
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
  window.HydroWaterMimic = { update: update, fit: fit, mount: mount, W: W, H: H };
})();
