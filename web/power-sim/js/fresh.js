/* 古い版の部品が残っていないかを見る(2026-12-27)。
 * 公開ページの部品は、ブラウザに 10 分間とっておかれる。新しい版を出した直後は、読み直しても古い部品のまま動き、
 * 部屋の中で新しい版の人と古い版の人が混ざって、チェックや操作がそろわなくなる。
 * 開いた時に、部屋の通信に関わる部品だけを公開元の物と比べ、違っていれば全部の部品を取り直して 1 回だけ読み直す。 */
(function () {
  "use strict";
  if (!/^http/.test(location.protocol) || window.parent !== window) return;
  var KEY = "pps-fresh"; try { if (Date.now() - (+sessionStorage.getItem(KEY) || 0) < 60000) return; } catch (e) { return; }
  var all = [].map.call(document.querySelectorAll("script[src],link[rel=stylesheet]"), function (e) { return e.src || e.href; }).filter(function (u) { return u.indexOf(location.origin) === 0; });
  var key = all.filter(function (u) { return /\/(multiplayer|manuals|manwin|snap-delta|mp-plant|app)\.js$/.test(u); }), base = (key[0] || "").replace(/(js|manual)\/[^/]*$/, "");
  if (base) key.push(base + "docs/html/proc.js");
  function tag(u, c) { return fetch(u, { cache: c }).then(function (r) { return r.ok ? r.headers.get("etag") || r.headers.get("last-modified") : ""; }); }
  function look() {
    Promise.all(key.map(function (u) { return tag(u, "force-cache").then(function (a) { return a ? tag(u, "no-cache").then(function (b) { return !!b && a !== b; }) : false; }); })).then(function (d) {
      if (!d.some(Boolean)) return;
      return Promise.all(all.concat(base + "docs/html/proc.js").map(function (u) { return fetch(u, { cache: "reload" }).then(function (r) { return r.arrayBuffer(); }); })).then(function () { sessionStorage.setItem(KEY, Date.now()); location.reload(); });
    }).catch(function () {});
  }
  if (document.readyState === "complete") look(); else addEventListener("load", look);
})();
