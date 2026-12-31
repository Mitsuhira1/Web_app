/* スマホのマニュアル(部屋番号で開く)。
 * - 紙面の元は PC の窓と同じ docs/html/*.html(tools/manual/build.js が作る)。A4 の頁のままだと字が小さいので、読み込んでスマホの幅に組み直す。原稿は 1 つだけ
 * - 部屋の人数(6 人の枠)には数えない。部屋の hostUid・state の plant・run・man(前の版の PC のために snap/man も)だけを読む
 * - チェックはホストの PC が持ち(js/multiplayer.js の manState)、部屋の state/man に { r: まっさらにした時刻, c: {綴り: "1.4.7"} }(その綴りの何番目の欄か)で配られる。運転を始める前のロビーでも同じ。スマホからの付け外しは下の「チェック」
 * - 部屋番号なし(ひとり用。2026-12-28): 初めの画面の一覧から号機を選ぶ。通信はしない。チェックはこの端末だけに、号機ごとに残す(solo)
 * - 部屋番号は端末に残さない(2026-12-31 ユーザーの指示)。覚えるのは開いているタブの間だけで、読み込み直した時にだけ使う。リンクから開くと番号は空
 * - ひとり用の途中で、上の帯の「部屋番号」から部屋に入れる。読んでいる所はそのまま、付けたチェックは部屋の物に加える(brought)
 * - 画面の場所は #/綴り/文書番号。端末の「戻る」がそのまま使える */
(function () {
  "use strict";
  var FB = window.PPS_FIREBASE_CONFIG, CDN = "https://www.gstatic.com/firebasejs/11.0.1", TTL = 3 * 60 * 60 * 1000;
  var BOOKS = [["overview", "概要", "Overview"], ["emergency", "非常時運転手順書", "Emergency Operating Procedures"], ["alarm", "警報処置手順書", "Alarm Response Procedures"],
    ["quickstart", "起動・停止手順書", "Startup and Shutdown Procedures"], ["manual", "運転技術規程", "Operating Standards"], ["guide", "シミュレータの操作説明", "Simulator Guide"]];
  var $ = function (q, r) { return (r || document).querySelector(q); }, $$ = function (q, r) { return [].slice.call((r || document).querySelectorAll(q)); };
  var ls = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} } };
  var ss = { get: function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) {} } };
  var ROOM = "pps-man-room", lang = ls.get("pps-lang") || (/^ja/i.test(navigator.language || "ja") ? "ja" : "en"); if (lang !== "ja") lang = "en";
  var T = function (ja, en) { return lang === "en" ? en : ja; };
  var main = $("#main"), top = $("#top"), net = $("#net");
  var SOLO = "pps-man-solo", solo = false, room = null, unit = null, checks = [], pend = {}, stack = [], pos = {}, seq = 0, brought = null, over = false;   // brought: ひとり用から部屋へ持って行くチェック。over: 読んでいる途中で部屋番号の画面を出している

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function put(p) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; }

  /* ---------- 部屋 ---------- */
  var S = null, offs = [], started = null;
  function err(ja, en) { var e = new Error(T(ja, en)); e.say = true; return e; }
  function connect() {
    if (!started) started = Promise.all(["app", "auth", "database"].map(function (n) { return import(CDN + "/firebase-" + n + ".js"); })).then(function (m) {
      var app = m[0].initializeApp(FB, "manual"), auth;   // 名前を分けて、同じブラウザで開いている盤とは別の人として入る(盤の人の席を書き換えないため)
      try { auth = m[1].initializeAuth(app, { persistence: [m[1].indexedDBLocalPersistence, m[1].browserLocalPersistence, m[1].inMemoryPersistence] }); } catch (e) { auth = m[1].getAuth(app); }
      return auth.authStateReady().then(function () { return auth.currentUser || m[1].signInAnonymously(auth); }).then(function () { S = { m: m[2], db: m[2].getDatabase(app), uid: auth.currentUser.uid }; });
    }).catch(function (e) { started = null; throw e; });
    return started;
  }
  function ref(path) { return S.m.ref(S.db, "powersim/rooms/" + room + (path ? "/" + path : "")); }
  function alone(u, keep) {   // ひとり用: 部屋を使わずに号機を開く。keep = 読み込み直した時に、読んでいた文書のまま開く
    seq++; solo = true; unit = plant(u); ls.set(SOLO, unit); stack = []; pos = {}; checks = (ls.get(SOLO + "-" + unit) || "").split(".").filter(Boolean); say("");
    if (!keep && location.hash.length > 2) history.replaceState(null, "", location.pathname); route();
  }
  function leave() {
    if (solo) { solo = false; unit = null; checks = []; stack = []; ls.set(SOLO, null); history.replaceState(null, "", location.pathname); return; }
    if (seated) ["cursors/", "players/"].forEach(function (p) { S.m.remove(ref(p + S.uid)).catch(function () {}); });
    clearTimeout(tm); clearTimeout(turnT); ls.set(PEND, null); drop(); seated = null; wrote = live = band.was = false; run = 0; man = room1 = null; old = { r: 1, c: {} };
    offs.forEach(function (f) { f(); }); offs = []; room = unit = null; checks = []; stack = []; say(""); ss.set(ROOM, null); brought = null; manIn = false; history.replaceState(null, "", location.pathname);
  }
  function say(s, ms) { clearTimeout(say.t); net.textContent = s; net.hidden = !s; if (ms) say.t = setTimeout(say, ms, ""); }
  function limit(p) { return Promise.race([p, new Promise(function (_, no) { setTimeout(no, 16000, err("つながりません。通信を確かめてください。", "Could not connect. Check your connection.")); })]); }
  function join(code) {
    var my = ++seq, sw = 0;
    return limit(connect().then(function () {
      var prevFail = !!ls.get("firebase:previous_websocket_failure");
      if (S.m.goOnline) try { S.m.goOnline(S.db); } catch (e) {}
      if (!live && S.m.goOffline && S.m.goOnline) {
        sw = setTimeout(function () {
          if (live || my !== seq) return;
          ls.set("firebase:previous_websocket_failure", prevFail ? null : "true");
          try { S.m.goOffline(S.db); S.m.goOnline(S.db); } catch (e) {}
        }, 6500);
      }
      var at = function (p) { return S.m.get(S.m.ref(S.db, "powersim/rooms/" + code + "/" + p)).then(function (s) { return s.val(); }); };
      return Promise.all([at("hostUid"), at("createdAt"), at("state/plant")]).finally(function () { clearTimeout(sw); });
    })).then(function (v) {
      if (my !== seq) return;
      if (!v[0]) throw err("部屋 " + code + " は見つかりません。", "Room " + code + " was not found.");
      if (v[1] && Date.now() - v[1] >= TTL) throw err("部屋 " + code + " は期限（3 時間）が切れています。", "Room " + code + " has expired (3 hours).");
      var was = solo ? unit : null; brought = null;
      room = code; unit = plant(v[2]); ss.set(ROOM, code); ls.set(SOLO, null);
      if (was) {   // ひとり用から移った: 同じ号機なら、読んでいた所もチェックもそのまま
        solo = false;
        if (was === unit) { brought = checks; ls.set(SOLO + "-" + unit, null); } else { stack = []; pos = {}; history.replaceState(null, "", location.pathname); }
        checks = [];
      }
      recall();
      var on = function (r, f) { offs.push(S.m.onValue(r, function (s) { f(s.val()); }, function () {})); };
      on(ref("hostUid"), function (h) { if (h) return; leave(); entry(T("部屋は閉じられました。", "The room was closed.")); });
      on(ref("state/plant"), function (p) { if (!p || plant(p) === unit) return; unit = plant(p); drop(); marks(); stack = []; if (location.hash.length > 2) location.replace("#/"); else route(); });   // 部屋の号機が変わった
      on(ref("state/run"), function (r) { old.r = r || 1; turn(); });
      on(ref("state/snap/man"), function (c) { old.c = c || {}; turn(); });
      on(ref("state/man"), function (m) { room1 = m; manIn = true; turn(); });
      on(S.m.ref(S.db, ".info/connected"), function (c) { live = !!c; seated = null; if (live) band.was = true; if (since) since = Date.now(); flush(); });
      route();
    });
  }
  function plant(p) { return PPSManuals.findUnit(p || "rbmk").id; }
  /* ---------- チェック ----------
   * 押した印は、部屋に届く前でもこの端末に残す(pend。端末にも覚えて、読み直しても消えない)。通信が切れている間に付けた分も、つながった時に届ける。
   * 届け方: 見学者の席(icon d:manual。PC の一覧や人数には出ない)を借り、自分のカーソルに頼みを書く。ホストが受けて全員に配り、それが返ってくるまで繰り返す */
  var manIn = false, room1 = null, old = { r: 1, c: {} };   // 部屋の man と、前の版の PC が配る形
  var man = null, live = false, run = 0, PEND = "pps-man-pend", RETRY = 3000;
  var HOLD = 3000, hit = {}, fast = {};   // hit: 押した時刻。fast: 続けて押した印は、最後に押してから HOLD の間は待つのをやめない(前の付け外しが、後から配られて戻ることがある)
  var pendRun = 0, sent = {}, since = 0, tm = 0, turnT = 0, seated = null, wrote = false;
  function keep() { ls.set(PEND, Object.keys(pend).length ? JSON.stringify({ room: room, unit: unit, run: pendRun, p: pend }) : null); }
  function drop() { pend = {}; sent = {}; fast = {}; pendRun = since = 0; }
  function recall() { drop(); try { var o = JSON.parse(ls.get(PEND)); if (o && o.room === room && o.unit === unit) { pend = o.p || {}; pendRun = o.run || 0; } } catch (e) {} }
  function has(k) { return checks.indexOf(k) >= 0; }
  function isOn(k) { return pend[k] === undefined ? has(k) : pend[k]; }
  function holding(k) { return fast[k] && Date.now() - hit[k] < HOLD; }
  function same(k) { return pend[k] === has(k) && sent[k] === undefined; }
  function settle() { if (!man) return; Object.keys(pend).forEach(function (k) { if (has(k) === sent[k]) delete sent[k]; if (same(k) && !holding(k)) { delete pend[k]; delete fast[k]; } }); if (!Object.keys(pend).length) drop(); keep(); }
  function marks() { var v = (man || {})["quickstart-" + unit]; checks = typeof v === "string" && v ? v.split(".") : []; settle(); draw(); band(); }
  function setChecks(keys, on) {
    if (solo) { checks = checks.filter(function (k) { return keys.indexOf(k) < 0; }).concat(on ? keys : []); ls.set(SOLO + "-" + unit, checks.join(".") || null); draw(); return; }
    keys.forEach(function (k) { var t = Date.now(); if (hit[k] && t - hit[k] < HOLD) fast[k] = true; hit[k] = t; pend[k] = on; }); if (!since) since = Date.now(); if (!pendRun) pendRun = run; keep(); draw(); flush(); }
  function turn() {   // 配られた(読む所が 3 つあるので、そろってから見る)
    clearTimeout(turnT); turnT = setTimeout(function () {
      if (!room) return;
      run = room1 ? room1.r : old.r; man = (room1 ? room1.c : old.c) || {};
      if (pendRun && run !== pendRun) drop();   // ロビーへ戻ると、チェックはまっさらから
      if (Object.keys(pend).length && !pendRun) { pendRun = run; keep(); }
      if (brought && manIn && (room1 || old.r !== 1)) { var bk = brought; brought = null; marks(); bk = bk.filter(function (k) { return !isOn(k); }); if (bk.length) setChecks(bk, true); }
      marks(); flush();
    }, 30);
  }
  function seat() {
    return seated || (seated = (function () {
      var p = ref("players/" + S.uid), c = ref("cursors/" + S.uid);
      return Promise.all([S.m.onDisconnect(p).remove(), S.m.onDisconnect(c).remove()]).then(function () { return S.m.set(p, { uid: S.uid, name: "MANUAL", slot: 5, role: "observer", icon: "d:manual", joinedAt: Date.now() }); });
    })());
  }
  function flush() {
    clearTimeout(tm); if (!room || !live) { band(); return; }
    if (Date.now() - (flush.at || 0) >= RETRY) settle();
    var W = Object.keys(pend), K = W.filter(function (k) { return !(holding(k) && same(k)); }), on = [], off = [], n = 0; band();
    if (!K.length && W.length) { since = Date.now(); tm = setTimeout(function () { settle(); flush(); }, 500); return; }   // 配られた形は合っている。頼みを消さずに、変わらないかを見る
    if (!K.length) { draw(); if (wrote) { wrote = false; S.m.remove(ref("cursors/" + S.uid)).catch(function () {}); } return; }
    K.forEach(function (k) { if ((n += k.length + 1) > 160) return; (pend[k] ? on : off).push(k); });   // 規則で 200 字まで。残りは、返ってきてから次に送る
    var a = "man|" + unit + "|" + on.join(".") + "|" + off.join("."), at = room; flush.at = Date.now(); on.concat(off).forEach(function (k) { sent[k] = pend[k]; });
    seat().then(function () { if (room !== at) return; wrote = true; return S.m.set(ref("cursors/" + S.uid), { x: 0, y: 0, active: false, at: Date.now(), a: a }); }).catch(function (e) { seated = null; console.warn(e); });
    tm = setTimeout(flush, RETRY);
  }
  function band() {
    if (!room) return;
    if (!live) { if (band.was) say(T("通信が切れています", "Connection lost")); return; }
    var late = since && Object.keys(pend).length && Date.now() - since > 8000;
    say(late ? T("PC に届いていません。PC のシミュレータを開き直してください。", "Not reaching the PC. Reload the simulator on the PC.") : "");
  }

  /* ---------- 紙面を読んで組み直す ---------- */
  var cache = {};
  function book(b) {
    var url = "../" + PPSManuals.docFile(unit, b, lang);
    return cache[url] || (cache[url] = fetch(url).then(function (r) { if (!r.ok) throw new Error(url + " " + r.status); return r.text(); }).then(function (h) {
      var d = new DOMParser().parseFromString(h, "text/html"), docs = [], cur = null;
      $$("i.ck", d).forEach(function (e, i) { e.dataset.k = i; });   // docs/html/proc.js と同じ番号
      $$(".page", d).forEach(function (p) {
        if (p.id) docs.push(cur = { id: p.id, title: $(".ttl", p).textContent, pages: [], keys: [] });
        cur.pages.push($(".bd", p)); $$("i.ck", p).forEach(function (e) { cur.keys.push(e.dataset.k); });
      });
      return docs;
    }).catch(function (e) { delete cache[url]; throw e; }));
  }
  function build(doc, b) {
    var out = el("article", "dc"), pr = null, last = null;
    function table(t, first) {
      var head = t.tHead ? t.tHead.innerHTML : "";
      if (first && last && last.head === head && last.cols === $$("col", t).length) { [].slice.call(t.tBodies[0].rows).forEach(function (r) { last.t.tBodies[0].appendChild(r); }); return null; }   // 頁で切れた表の続き
      var w = el("div", "tw"), cols = $$("col", t), all = cols.length; t.removeAttribute("style");
      if (t.classList.contains("am")) {   // 警報窓の並び: 番号は一覧に出ているので、窓の名前をそのまま押せるようにする
        cols.forEach(function (c) { c.remove(); }); all = t.rows[0].cells.length; if (all > 7) t.classList.add("am8");
        $$("td", t).forEach(function (c) { var a = $("a", c), q = a && a.closest(".q"); if (!a) return; (q || a).remove(); a.textContent = ""; $$("br", c).forEach(function (n) { n.replaceWith(" "); }); a.textContent = c.textContent.trim().replace(/\//g, "/\u200b"); c.textContent = ""; c.appendChild(a); });
      }
      else if (all > 3) t.classList.add("wide"); else cols.forEach(function (c, i) { var mm = parseFloat(c.style.width); c.style.width = mm ? Math.round(mm / 1.62) + "%" : ""; });
      w.appendChild(t); last = { t: t, head: head, cols: all }; return w;
    }
    doc.pages.forEach(function (bd, pi) {
      [].slice.call(bd.cloneNode(true).children).forEach(function (e, i) {
        if (e.classList.contains("go")) return;
        if (e.classList.contains("st")) {
          if (!pr) out.appendChild(pr = el("div", "pr"));
          $$("tr", e).forEach(function (r) {
            var c = r.cells; if (c[0].tagName === "TH") return;
            if (c[0].classList.contains("w")) { var w = el("div", "wn" + (c[0].classList.contains("c") ? " c" : "")); w.innerHTML = c[0].innerHTML; pr.appendChild(w); return; }
            if (r.className === "s") { if (!r.id) return; var h = el("h3", "sh"), s = el("span"); s.innerHTML = c[1].innerHTML; h.id = r.id; pr.appendChild(put(h, el("span", "n", c[0].textContent), s)); return; }
            var a = el("div", "ac"), x = el("div", "tx"), l = el("div"), ck = $("i.ck", c[2]); l.innerHTML = c[1].innerHTML; put(x, l);
            if (ck) {
              var k = el("button", "ckb"); k.type = "button"; k.dataset.k = ck.dataset.k; k.setAttribute("role", "checkbox"); k.setAttribute("aria-label", T("確認", "Check") + " " + l.textContent.slice(0, 40)); put(k, el("i")); put(a, x, k);
            } else {
              if (c[2].textContent.trim()) { var g = el("div", "ng"), gt = el("div"); gt.innerHTML = c[2].innerHTML; put(x, put(g, el("small", "", T("期待する状態にならない時", "If not as expected")), gt)); x.className = "tx two"; }
              put(a, x);
            }
            pr.appendChild(a);
          });
          last = null; return;
        }
        pr = null;
        if (e.classList.contains("t")) { e = table(e, pi && !i); if (!e) return; } else { last = null; $$("table.t", e).forEach(function (t) { var p = t.parentNode, s = t.nextSibling; p.insertBefore(table(t), s); last = null; }); }
        out.appendChild(e);
      });
    });
    $$(".a,.i,ol.k li", out).forEach(function (e) {   // a.・(1) を決まった幅にして、折り返した行の頭をそろえる
      var t = e.firstChild, m = t && t.nodeType === 3 && /^([a-z]\.|\(\d+\)|・)[\s\u2002\u3000]*/.exec(t.data); if (!m) return;
      t.data = t.data.slice(m[0].length); e.insertBefore(el("span", "lb", m[1]), t);
    });
    $$("img", out).forEach(function (i) { i.src = "../docs/html/" + i.getAttribute("src"); });
    links(out, b); return out;
  }
  function links(r, b) {
    $$("a[href]", r).forEach(function (a) { var m = /^(?:([a-z]+)-[a-z0-9]+(?:-en)?\.html)?#(.+)$/.exec(a.getAttribute("href")); if (m) { a.href = "#/" + (m[1] || b) + "/" + m[2]; a.removeAttribute("data-book"); } });
  }

  /* ---------- 画面 ---------- */
  function bar(title, sub, back, count) {
    var w = el("div"), t = el("div", "tt"); top.innerHTML = "";
    if (back) { var k = el("button", "bk"); k.type = "button"; k.setAttribute("aria-label", T("戻る", "Back")); k.innerHTML = '<svg viewBox="0 0 20 20"><path d="M13 3 6 10l7 7" fill="none" stroke="#000" stroke-width="2"/></svg>'; k.onclick = goBack; put(w, k); }
    put(t, sub ? el("small", "", sub) : null, el("b", "", title)); put(w, t);
    if (count) { var c = el("span", "ct"); c.dataset.n = count.join(" "); put(w, c); }
    if (solo) { var rb = el("button", "rn"); rb.type = "button"; rb.innerHTML = T("部屋<br>番号", "Room<br>no."); rb.setAttribute("aria-label", T("部屋番号を入れる", "Enter room number")); rb.onclick = function () { over = true; seq++; entry(""); scrollTo(0, 0); }; put(w, rb); }
    put(top, w); top.hidden = false;
  }
  function goBack() { if (stack.length > 1) history.back(); else { stack = []; location.replace("#/" + (/^#\/\w+\/./.test(location.hash) ? location.hash.split("/")[1] : "")); } }
  function langs() {
    var w = el("div", "lg");
    [["ja", "日本語"], ["en", "English"]].forEach(function (l) { var b = el("button", "", l[1]); b.type = "button"; b.setAttribute("aria-pressed", lang === l[0]); b.onclick = function () { lang = l[0]; ls.set("pps-lang", lang); if ((room || solo) && !over) route(); else entry(""); }; put(w, b); });
    return w;
  }
  function setLang() { document.documentElement.lang = lang; document.title = T("運転マニュアル", "Operating Manual"); }
  function entry(msg, code) {
    setLang(); top.hidden = true; main.innerHTML = "";
    var w = el("div", "en"), h = el("h1"), lb = el("label"), inp = el("input"), ce = el("div", "ce"), ms = el("p", "ms", msg || ""), cl = el("button", "dl", T("番号を消す", "Clear number"));
    put(h, el("small", "", T("発電所運転シミュレータ", "Power Plant Simulator")), document.createTextNode(T("運転マニュアル", "Operating Manual")));
    for (var i = 0; i < 4; i++) put(ce, el("i"));
    inp.type = "text"; inp.inputMode = "numeric"; inp.autocomplete = "off"; inp.id = "code"; ms.setAttribute("role", "status");
    function show() { $$("i", ce).forEach(function (c, i) { c.textContent = inp.value[i] || ""; c.className = i === Math.min(3, inp.value.length) ? "cur" : ""; }); cl.style.visibility = inp.value ? "" : "hidden"; }
    cl.type = "button"; cl.onclick = function () { seq++; inp.disabled = false; inp.value = ""; ms.textContent = ""; ss.set(ROOM, null); show(); inp.focus(); };   // つないでいる途中でもやめられる
    function go() {
      var c = inp.value; inp.disabled = true; ms.textContent = T("部屋を開いています", "Opening the room");
      join(c).catch(function (e) { if (!e.say) console.warn(e); inp.disabled = false; inp.value = ""; show(); ms.textContent = e.say ? e.message : T("つながりません。通信を確かめてください。", "Could not connect. Check your connection."); if (!code) inp.focus(); });
    }
    inp.oninput = function () { inp.value = inp.value.replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/\D/g, "").slice(0, 4); ms.textContent = ""; show(); if (inp.value.length === 4) go(); };
    put(lb, el("span", "", T("部屋番号", "Room number")), inp, ce); var un = el("div", "un"), ul = el("ul", "li"); put(un, el("h2", "", T("ひとりで使う（部屋番号なし）", "Use alone (no room number)")), ul);
    PPSManuals.LIST.forEach(function (u) { var b = el("button"); b.type = "button"; put(b, el("span", "no", T(u.unitNo + "号機", "Unit " + u.unitNo)), el("span", "ti", T(u.shortJa, u.shortEn))); b.onclick = function () { alone(u.id); }; put(ul, put(el("li"), b)); });
    if (over) { un = el("button", "rm", T("ひとりで続ける", "Continue alone")); un.type = "button"; un.onclick = function () { seq++; route(); }; }
    put(w, h, lb, cl, ms, un, langs()); put(main, w); show();
    if (code) { inp.value = code; show(); go(); }
  }
  function shelf() {
    var u = PPSManuals.findUnit(unit), ul = el("ul", "li bk");
    bar(T(u.unitNo + "号機 " + u.shortJa, "Unit " + u.unitNo + " " + u.shortEn), solo ? "" : T("部屋 ", "Room ") + room);
    BOOKS.forEach(function (b) { var a = el("a", "", T(b[1], b[2])); a.href = "#/" + b[0]; put(ul, put(el("li"), a)); });
    var r = el("button", "rm", solo ? T("号機を選び直す", "Change unit") : T("部屋番号を消す", "Clear room number")); r.type = "button"; r.onclick = function () { seq++; leave(); entry(""); };
    main.innerHTML = ""; put(main, ul, r, langs());
  }
  function overview() {
    var f = el("iframe", "frm"); f.title = T("概要", "Overview"); f.src = "../overview.html?u=" + unit + "&l=" + lang; main.innerHTML = ""; put(main, f);
    var fit = function () { f.style.height = innerHeight - top.offsetHeight - 4 + "px"; }; fit(); window.onresize = fit;
  }
  function list(b, docs) {
    var ul = el("ul", "li"); main.innerHTML = "";
    docs.forEach(function (d) {
      if (d.id === "top") return;
      var a = el("a"); a.href = "#/" + b + "/" + d.id; put(a, el("span", "no", d.id), el("span", "ti", d.title));
      if (d.keys.length) { var c = el("span", "ct"); c.dataset.n = d.keys.join(" "); put(a, c); }
      put(ul, put(el("li"), a));
    });
    put(main, ul);
    var am = docs[0].id === "top" && docs[0].pages.map(function (p) { return $(".am", p); }).filter(Boolean)[0];   // 警報窓の並び
    if (am) { var x = build({ pages: [put(el("div"), am.cloneNode(true))] }, b); main.insertBefore(x, ul); x.style.padding = "0 0 14px"; }
  }
  /* 次のページ・前のページ(2026-12-28 ユーザーの依頼)。目次の並び。「戻る」で目次へ戻れるように、履歴は積まずに置き換える */
  function turnPage(b, d, docs) {
    var L = docs.filter(function (x) { return x.id !== "top"; }), i = L.indexOf(d), w = el("nav", "pg");
    [[L[i - 1], T("前のページ", "Previous page"), "pv"], [i >= 0 && L[i + 1], T("次のページ", "Next page"), "nx"]].forEach(function (q) {
      if (!q[0]) return;
      var k = el("button", q[2]); k.type = "button"; put(k, el("b", "", q[1]), el("small", "", q[0].id + "　" + q[0].title)); k.onclick = function () { stack.pop(); pos["#/" + b + "/" + q[0].id] = 0; location.replace("#/" + b + "/" + q[0].id); }; put(w, k);
    });
    return w.children.length ? w : null;
  }
  function page(b, d, docs) {
    main.innerHTML = ""; var x = build(d, b); put(main, x, turnPage(b, d, docs));
    if (!d.keys.length) return;
    var cl = el("div", "cl"); put(x, cl);
    (function ask(on) {
      cl.innerHTML = "";
      var add = function (s, f) { var k = el("button", "", s); k.type = "button"; k.onclick = f; put(cl, k); };
      if (!on) add(T("この文書のチェックを全部消す", "Clear all checks in this document"), function () { ask(true); });
      else { add(T("全部消す", "Clear all"), function () { setChecks(d.keys, false); ask(false); }); add(T("やめる", "Cancel"), function () { ask(false); }); }
    })(false);
    cl.dataset.n = d.keys.join(" ");
  }
  /* チェックの印と数だけを書き直す(読んでいる所は動かさない) */
  function draw() {
    $$(".ckb").forEach(function (b) { b.setAttribute("aria-checked", isOn(b.dataset.k)); });
    $$("[data-n]").forEach(function (e) { var k = e.dataset.n.split(" "), n = k.filter(isOn).length; if (e.className === "cl") e.hidden = !n; else e.textContent = n + "／" + k.length; });
  }
  /* 頁を替えた直後は、決めた位置に留める(2026-12-27 ユーザーの指摘「戻るボタンを押すと目次の一番下に飛ぶ」)。
   * 指を離した後の惰性の送りは、中身を替えても止まらず、替えた後の目次を一番下まで送ってしまう。1 秒の間か、指が触れるまで、動いた分を戻す */
  var held = 0, last = "";
  function hold(y) {
    var my = held = performance.now(), root = document.documentElement;
    scrollTo(0, y); pos[route.at] = y; root.style.overflow = "hidden";   // 送れなくすると惰性が止まる
    (function step() {
      if (held !== my) return;
      if (Math.abs(scrollY - Math.min(y, root.scrollHeight - innerHeight)) > 1) scrollTo(0, y);
      if (performance.now() - my > 60) root.style.overflow = "";
      if (performance.now() - my < 1000) requestAnimationFrame(step); else held = 0;
    })();
  }
  function free() { held = 0; document.documentElement.style.overflow = ""; }
  ["touchstart", "wheel", "keydown", "mousedown"].forEach(function (t) { addEventListener(t, free, { passive: true, capture: true }); });
  function route() {
    if (!room && !solo) return;
    over = false;
    var h = location.hash || "#/", p = h.split("/"), b = p[1] || "", id = p[2] || "", B = BOOKS.filter(function (x) { return x[0] === b; })[0], my = ++seq;
    var back = stack.length > 1 && stack[stack.length - 2] === h; if (back) stack.pop(); else if (stack[stack.length - 1] !== h) stack.push(h);
    var keep = back || route.at === h; route.at = h; setLang(); window.onresize = null;
    var from = !id && b && last.indexOf("#/" + b + "/") === 0 ? last : ""; if (id) last = h;   // 目次へ戻る前に読んでいた文書
    var done = function () {
      draw(); var y = keep ? pos[h] || 0 : 0;
      if (from && pos[h] == null) { var a = $('.li a[href="' + from + '"]', main); if (a) { a = a.getBoundingClientRect(); y = Math.max(0, a.top + scrollY - (innerHeight - a.height) / 2); } }   // 目次を見た覚えが無い時(読み直した後など)は、その文書の所
      hold(y);
    };
    if (!B) { shelf(); done(); return; }
    var name = T(B[1], B[2]);
    if (b === "overview") { bar(name, "", true); overview(); return; }
    book(b).then(function (docs) {
      if (my !== seq || !(room || solo)) return;
      var d = id && docs.filter(function (x) { return x.id === id; })[0];
      if (d) { bar(d.title, d.id === "top" ? name : d.id, true, d.keys.length ? d.keys : null); page(b, d, docs); } else { bar(name, "", true); list(b, docs); }
      done();
    }).catch(function (e) { console.warn(e); if (my !== seq) return; bar(name, "", true); main.innerHTML = ""; var r = el("button", "rm", T("読み込めませんでした。もう一度読む", "Could not load. Try again")); r.type = "button"; r.onclick = route; put(main, r); });
  }
  main.addEventListener("click", function (e) { var k = e.target.closest(".ckb"); if (k) setChecks([k.dataset.k], k.getAttribute("aria-checked") !== "true"); });
  addEventListener("scroll", function () { if ((room || solo) && !over && !held && route.at === (location.hash || "#/")) pos[route.at] = scrollY; }, { passive: true });
  addEventListener("hashchange", route);
  history.scrollRestoration = "manual";
  ls.set(ROOM, null);   // 前の版が端末に残した番号
  var nav = (performance.getEntriesByType("navigation")[0] || {}).type, saved = nav !== "navigate" || location.hash.length > 2 ? ss.get(ROOM) : null, mine = ls.get(SOLO);
  if (!/^\d{4}$/.test(saved || "")) { saved = ""; ss.set(ROOM, null); }
  if (!saved && mine) alone(mine, true); else entry("", saved);
})();
