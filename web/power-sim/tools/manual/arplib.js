/* 警報処置手順書(ARP)の共通の組み方。窓の並び・図・一覧表 */
"use strict";
module.exports = ({ h, p, L, raw, proc }, { unit, panel, cols, rows, ord, rev = 0 }) => {
  const docs = [], names = [], R = [...Array(rows).keys()], K = [...Array(cols).keys()];
  // A(窓の id, 窓の字, 検出, [[色, 設定値]…], [自動動作…], [原因…], [手順…], 参照)
  const A = (id, win, det, sets, auto, cause, acts, ref) => {
    const i = ord.indexOf(id), no = `ARP-${unit}-` + String(i + 1).padStart(2, "0"); if (i < 0) throw new Error("窓が無い " + id);
    const g = R.map(r => "<tr>" + K.map(c => `<td${r * cols + c === i ? ' class="on"' : ""}></td>`).join("") + "</tr>").join("");
    const t = win.replace(/<br>/g, " "); names[i] = [no, t];
    docs[i] = { no, title: t, rev, alarm: id, blocks: [
      raw(`<div class="al"><div class="wd">${win}</div><table class="wg">${g}</table><table class="t"><colgroup><col style="width:20mm"><col></colgroup><tr><th>盤</th><td>${panel}　${Math.floor(i / cols) + 1} 段 ${i % cols + 1} 列</td></tr><tr><th>検出</th><td>${det}</td></tr>${sets.map(([c, v], k) => `<tr><th>${k ? "" : "設定値"}</th><td>${c}　${v}</td></tr>`).join("")}</table></div>`),
      h("自動動作"), auto.length ? L(auto) : p("なし"),
      h("考えられる原因"), L(cause),
      h("処置"), proc(acts),
      ...(ref ? [h("参照"), p(ref)] : [])] };
  };
  const map = () => { if (docs.length !== ord.length || ord.some((x, i) => !docs[i])) throw new Error("書いていない窓がある"); return raw("<table class=\"t am\"><tr><th></th>" + K.map(c => `<th>${c + 1} 列</th>`).join("") + "</tr>" + R.map(r => `<tr><th>${r + 1} 段</th>` + K.map(c => { const n = names[r * cols + c]; return `<td class="m">${n ? n[1] + "<br>" + n[0] : ""}</td>`; }).join("") + "</tr>").join("") + "</table>"); };
  return { A, docs, map };
};
