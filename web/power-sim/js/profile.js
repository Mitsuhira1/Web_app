/* 運転員プロフィール(表示名とアイコン)。全号機とメニュー共通。2026-12-12 ユーザーの指示:
 * - 自分の表示名とアイコンを付けられる。初回起動時に設定画面を出す(スキップ可)。Windows 7 風。
 * - あとから［設定］の「プロフィール」で変えられる。
 * - アイコンは自分で画像を選び、位置・拡大・回転して切り抜ける。初期アイコン(仕事用 6 種・かわいい系 3 種)も選べる。
 * - 変えたら、マルチプレイ中でも自分と相手の画面にすぐ反映する(js/multiplayer.js が "pps-profile-change" を受ける)。
 * 保存: localStorage "pps-profile" = { name, icon, done }。icon は "d:<初期アイコン名>" か、96px の JPEG の data URL。 */
(function () {
  "use strict";
  var KEY = "pps-profile", MAXN = 16, MAXIC = 15000;
  var SVG = {
    plant: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 100\"><defs><linearGradient id=\"avPlSky\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#22406e\"/><stop offset=\".62\" stop-color=\"#c9825c\"/><stop offset=\"1\" stop-color=\"#f0c48e\"/></linearGradient><linearGradient id=\"avPlTw\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop offset=\"0\" stop-color=\"#55575e\"/><stop offset=\".5\" stop-color=\"#8a8c92\"/><stop offset=\"1\" stop-color=\"#4a4c52\"/></linearGradient></defs><rect width=\"100\" height=\"100\" fill=\"url(#avPlSky)\"/><ellipse cx=\"30\" cy=\"30\" rx=\"16\" ry=\"9\" fill=\"#fff\" opacity=\".75\"/><ellipse cx=\"38\" cy=\"22\" rx=\"12\" ry=\"7\" fill=\"#fff\" opacity=\".55\"/><ellipse cx=\"55\" cy=\"34\" rx=\"13\" ry=\"8\" fill=\"#fff\" opacity=\".65\"/><path d=\"M16 84 C21 68 21 56 19 42 L39 42 C37 56 37 68 42 84Z\" fill=\"url(#avPlTw)\"/><path d=\"M43 84 C47 70 47 60 45 48 L61 48 C59 60 59 70 63 84Z\" fill=\"url(#avPlTw)\"/><rect x=\"66\" y=\"64\" width=\"24\" height=\"20\" fill=\"#7a7f88\"/><path d=\"M66 64 A12 11 0 0 1 90 64Z\" fill=\"#9aa0a8\"/><rect x=\"74\" y=\"50\" width=\"3\" height=\"16\" fill=\"#5b6068\"/><rect x=\"0\" y=\"84\" width=\"100\" height=\"16\" fill=\"#262c36\"/><rect x=\"70\" y=\"72\" width=\"3\" height=\"2\" fill=\"#ffd27a\"/><rect x=\"78\" y=\"72\" width=\"3\" height=\"2\" fill=\"#ffd27a\"/><rect x=\"84\" y=\"76\" width=\"3\" height=\"2\" fill=\"#ffd27a\"/></svg>",
    tower: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 100\"><defs><linearGradient id=\"avTwSky\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#3f7fc0\"/><stop offset=\"1\" stop-color=\"#cfe4f6\"/></linearGradient></defs><rect width=\"100\" height=\"100\" fill=\"url(#avTwSky)\"/><g stroke=\"#2a3038\" stroke-width=\"1.6\" fill=\"none\"><path d=\"M28 96 L46 14 M72 96 L54 14 M46 14 L54 14\"/><path d=\"M22 30 L78 30 M18 46 L82 46 M26 62 L74 62\"/><path d=\"M44 22 L56 30 L42 38 L58 46 L38 54 L62 62 L34 72 L66 80 L31 88 L69 96\"/><path d=\"M56 22 L44 30 M58 38 L42 46\"/></g><g stroke=\"#1d2228\" stroke-width=\".7\"><path d=\"M0 34 Q12 40 22 30 M78 30 Q90 40 100 34 M0 50 Q10 55 18 46 M82 46 Q92 55 100 50\"/></g><rect y=\"94\" width=\"100\" height=\"6\" fill=\"#4f6b3a\"/></svg>",
    helmet: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 100\"><defs><radialGradient id=\"avHmBg\" cx=\".35\" cy=\".3\" r=\".9\"><stop offset=\"0\" stop-color=\"#2f5a8a\"/><stop offset=\"1\" stop-color=\"#14263f\"/></radialGradient><linearGradient id=\"avHmShell\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ffffff\"/><stop offset=\".6\" stop-color=\"#e4e7ea\"/><stop offset=\"1\" stop-color=\"#b9bec4\"/></linearGradient></defs><rect width=\"100\" height=\"100\" fill=\"url(#avHmBg)\"/><path d=\"M22 64 C20 36 80 36 78 64Z\" fill=\"url(#avHmShell)\"/><rect x=\"44\" y=\"34\" width=\"12\" height=\"30\" rx=\"5\" fill=\"#d7dbe0\"/><rect x=\"14\" y=\"62\" width=\"72\" height=\"9\" rx=\"4.5\" fill=\"#cfd4da\"/><rect x=\"14\" y=\"62\" width=\"72\" height=\"3\" rx=\"1.5\" fill=\"#fff\" opacity=\".7\"/><rect x=\"27\" y=\"50\" width=\"12\" height=\"7\" rx=\"1.5\" fill=\"#1d4f91\"/><path d=\"M30 55 L33 51 L36 55\" stroke=\"#fff\" stroke-width=\"1.2\" fill=\"none\"/></svg>",
    worker: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 100\"><rect width=\"100\" height=\"100\" fill=\"#58697e\"/><path d=\"M16 100 C18 74 82 74 84 100Z\" fill=\"#d6dbe2\"/><path d=\"M40 72 L50 84 L60 72\" fill=\"#3c5f8f\"/><circle cx=\"50\" cy=\"48\" r=\"16\" fill=\"#d6dbe2\"/><path d=\"M32 42 C32 22 68 22 68 42Z\" fill=\"#f2c230\"/><rect x=\"28\" y=\"40\" width=\"44\" height=\"5\" rx=\"2.5\" fill=\"#d9a915\"/><rect x=\"47\" y=\"25\" width=\"6\" height=\"16\" rx=\"3\" fill=\"#e0b222\"/></svg>",
    meter: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 100\"><rect width=\"100\" height=\"100\" fill=\"#2c3036\"/><rect x=\"10\" y=\"20\" width=\"80\" height=\"60\" rx=\"5\" fill=\"#15171a\"/><rect x=\"15\" y=\"25\" width=\"70\" height=\"50\" rx=\"2\" fill=\"#efe9d8\"/><circle cx=\"18.5\" cy=\"50\" r=\"1.6\" fill=\"#888\"/><circle cx=\"81.5\" cy=\"50\" r=\"1.6\" fill=\"#888\"/><path d=\"M24 64 A30 30 0 0 1 76 64\" stroke=\"#222\" stroke-width=\"1.4\" fill=\"none\"/><path d=\"M66 46 A30 30 0 0 1 76 64\" stroke=\"#c0392b\" stroke-width=\"3\" fill=\"none\"/><g stroke=\"#222\" stroke-width=\"1\"><path d=\"M24 64 L28 62 M31 49 L34 51 M41 40 L42.5 43.5 M50 36 L50 40 M59 40 L57.5 43.5 M69 49 L66 51 M76 64 L72 62\"/></g><path d=\"M50 66 L63 43\" stroke=\"#111\" stroke-width=\"1.6\"/><circle cx=\"50\" cy=\"66\" r=\"3\" fill=\"#333\"/><text x=\"50\" y=\"74\" font-size=\"6\" text-anchor=\"middle\" fill=\"#333\" font-family=\"sans-serif\">MWe</text></svg>",
    atom: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 100\"><defs><linearGradient id=\"avAtBg\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"#1166b8\"/><stop offset=\"1\" stop-color=\"#062f5e\"/></linearGradient></defs><rect width=\"100\" height=\"100\" fill=\"url(#avAtBg)\"/><g fill=\"none\" stroke=\"#e9f2fb\" stroke-width=\"2.4\"><ellipse cx=\"50\" cy=\"50\" rx=\"34\" ry=\"12\"/><ellipse cx=\"50\" cy=\"50\" rx=\"34\" ry=\"12\" transform=\"rotate(60 50 50)\"/><ellipse cx=\"50\" cy=\"50\" rx=\"34\" ry=\"12\" transform=\"rotate(-60 50 50)\"/></g><circle cx=\"50\" cy=\"50\" r=\"6\" fill=\"#ffcf3f\"/><circle cx=\"84\" cy=\"50\" r=\"2.6\" fill=\"#9fd3ff\"/><circle cx=\"33\" cy=\"20.6\" r=\"2.6\" fill=\"#9fd3ff\"/></svg>",
    bolt: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 100\"><rect width=\"100\" height=\"100\" fill=\"#ffe08a\"/><path d=\"M58 8 L26 56 L46 56 L38 92 L76 38 L55 38 L64 8Z\" fill=\"#ff9a1f\" stroke=\"#d8700c\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><circle cx=\"47\" cy=\"46\" r=\"3.2\" fill=\"#2b1d10\"/><circle cx=\"58\" cy=\"46\" r=\"3.2\" fill=\"#2b1d10\"/><circle cx=\"48\" cy=\"45\" r=\"1\" fill=\"#fff\"/><circle cx=\"59\" cy=\"45\" r=\"1\" fill=\"#fff\"/><path d=\"M48 53 Q52.5 57 57 53\" stroke=\"#2b1d10\" stroke-width=\"1.8\" fill=\"none\" stroke-linecap=\"round\"/><ellipse cx=\"42\" cy=\"52\" rx=\"3\" ry=\"2\" fill=\"#ff6f6f\" opacity=\".6\"/><ellipse cx=\"63\" cy=\"52\" rx=\"3\" ry=\"2\" fill=\"#ff6f6f\" opacity=\".6\"/></svg>",
    ctower: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 100\"><rect width=\"100\" height=\"100\" fill=\"#bfe3fb\"/><circle cx=\"40\" cy=\"20\" r=\"11\" fill=\"#fff\"/><circle cx=\"54\" cy=\"16\" r=\"13\" fill=\"#fff\"/><circle cx=\"66\" cy=\"23\" r=\"9\" fill=\"#fff\"/><path d=\"M26 92 C34 72 34 54 30 34 L70 34 C66 54 66 72 74 92Z\" fill=\"#eef2f6\" stroke=\"#8fa0b3\" stroke-width=\"2\"/><circle cx=\"42\" cy=\"60\" r=\"3.4\" fill=\"#2b3442\"/><circle cx=\"58\" cy=\"60\" r=\"3.4\" fill=\"#2b3442\"/><path d=\"M44 69 Q50 75 56 69\" stroke=\"#2b3442\" stroke-width=\"2\" fill=\"none\" stroke-linecap=\"round\"/><ellipse cx=\"37\" cy=\"68\" rx=\"4\" ry=\"2.4\" fill=\"#ff9aa8\" opacity=\".7\"/><ellipse cx=\"63\" cy=\"68\" rx=\"4\" ry=\"2.4\" fill=\"#ff9aa8\" opacity=\".7\"/><rect y=\"92\" width=\"100\" height=\"8\" fill=\"#8cc26a\"/></svg>",
    cat: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 100\"><rect width=\"100\" height=\"100\" fill=\"#ffdfe6\"/><path d=\"M28 50 L30 26 L44 40Z M72 50 L70 26 L56 40Z\" fill=\"#f0a05a\"/><circle cx=\"50\" cy=\"62\" r=\"27\" fill=\"#f4ab66\"/><path d=\"M27 44 C27 22 73 22 73 44Z\" fill=\"#f2c230\"/><rect x=\"22\" y=\"42\" width=\"56\" height=\"6\" rx=\"3\" fill=\"#d9a915\"/><circle cx=\"40\" cy=\"60\" r=\"3.6\" fill=\"#2a1d14\"/><circle cx=\"60\" cy=\"60\" r=\"3.6\" fill=\"#2a1d14\"/><path d=\"M47 67 L53 67 L50 70Z\" fill=\"#c4566a\"/><path d=\"M50 70 Q46 75 42 72 M50 70 Q54 75 58 72\" stroke=\"#2a1d14\" stroke-width=\"1.4\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M30 66 L20 64 M30 70 L20 72 M70 66 L80 64 M70 70 L80 72\" stroke=\"#2a1d14\" stroke-width=\"1\"/></svg>"
  };
  var WORK = ["plant", "tower", "helmet", "worker", "meter", "atom"], CUTE = ["bolt", "ctower", "cat"];
  var NAMES = {
    plant: ["発電所", "Power plant", "Электростанция"], tower: ["送電鉄塔", "Pylon", "Опора ЛЭП"], helmet: ["ヘルメット", "Hard hat", "Каска"],
    worker: ["運転員", "Operator", "Оператор"], meter: ["指示計", "Meter", "Прибор"], atom: ["原子", "Atom", "Атом"],
    bolt: ["稲妻", "Bolt", "Молния"], ctower: ["冷却塔", "Cooling tower", "Градирня"], cat: ["ヘルメット猫", "Hard-hat cat", "Кот в каске"]
  };
  var DEF_ICON = "d:worker";
  var $ = function (q, r) { return (r || document).querySelector(q); };
  var lang = function () { return (document.documentElement.getAttribute("data-plang") || document.documentElement.lang || "ja").toLowerCase(); };
  var T = function (ja, en, ru) { var l = lang(); return l.indexOf("ja") === 0 ? ja : (l.indexOf("ru") === 0 && ru ? ru : en); };
  var defName = function () { return T("運転員", "Operator", "Оператор"); };

  function cleanName(s) { return String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, MAXN); }
  function validIcon(ic) {
    if (typeof ic !== "string") return false;
    var m = /^d:([a-z]{2,12})$/.exec(ic);
    if (m) return !!SVG[m[1]];
    return ic.length <= MAXIC && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(ic);
  }
  function load() {
    var p = null;
    try { p = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) {}
    if (!p || typeof p !== "object") p = {};
    var nm = cleanName(p.name);
    if (!nm) { try { nm = cleanName(localStorage.getItem("pps-mp-name")); } catch (e) {} }
    return { name: nm, icon: validIcon(p.icon) ? p.icon : DEF_ICON, done: !!p.done };
  }
  var cur = load();
  function save(p, silent) {
    cur = { name: cleanName(p.name) || defName(), icon: validIcon(p.icon) ? p.icon : DEF_ICON, done: true };
    try { localStorage.setItem(KEY, JSON.stringify(cur)); localStorage.setItem("pps-mp-name", cur.name); } catch (e) {}
    if (!silent) { try { window.dispatchEvent(new CustomEvent("pps-profile-change", { detail: { name: cur.name, icon: cur.icon } })); } catch (e) {} }
    paintAll();
  }
  function iconSrc(ic) {
    if (!validIcon(ic)) ic = DEF_ICON;
    var m = /^d:(\w+)$/.exec(ic);
    return m ? "data:image/svg+xml;charset=utf-8," + encodeURIComponent(SVG[m[1]]) : ic;
  }
  /* アイコンの <img>。角丸の四角(Windows 7 のユーザー画像に合わせる) */
  function iconEl(ic, size, alt) {
    var im = document.createElement("img");
    im.className = "ppf-av"; im.src = iconSrc(ic); im.width = size; im.height = size; im.alt = alt || ""; im.draggable = false;
    im.style.width = im.style.height = size + "px"; im.style.borderRadius = Math.max(2, Math.round(size * 0.1)) + "px";
    return im;
  }
  function iconHTML(ic, size, alt) { var d = document.createElement("div"); d.appendChild(iconEl(ic, size, alt)); return d.innerHTML; }
  // 画面のあちこちに置いた [data-ppf-me] を今のプロフィールで描き直す
  function paintAll() {
    [].forEach.call(document.querySelectorAll("[data-ppf-me]"), function (el) {
      var sz = +el.getAttribute("data-ppf-me") || 24;
      if (el.tagName === "BUTTON") { var tl = T("プロフィール", "Profile", "Профиль"); el.title = tl; el.setAttribute("aria-label", tl + ": " + (cur.name || defName())); }
      el.innerHTML = ""; el.appendChild(iconEl(cur.icon, sz, ""));
      if (el.hasAttribute("data-ppf-name")) { var s = document.createElement("span"); s.textContent = cur.name || defName(); el.appendChild(s); }
    });
  }

  /* ---------- ウィンドウ ---------- */
  var IC_APP = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="8" cy="5" r="3" fill="#dfe6ef" stroke="#3d4654" stroke-width=".8"/><path d="M2.5 15c.5-4 10.5-4 11 0z" fill="#dfe6ef" stroke="#3d4654" stroke-width=".8"/><path d="M4.8 4.6c0-3 6.4-3 6.4 0z" fill="#f2c230"/></svg>';
  function btn(txt, cls) { var b = document.createElement("button"); b.type = "button"; b.className = "ppf-b" + (cls ? " " + cls : ""); b.textContent = txt; return b; }
  function mkWin(title, wide) {
    var ov = document.createElement("div"); ov.className = "ppf-ov"; ov.setAttribute("data-nolang", "");
    var w = document.createElement("div"); w.className = "ppf-win" + (wide ? " ppf-wide" : ""); w.setAttribute("role", "dialog"); w.setAttribute("aria-modal", "true"); w.setAttribute("aria-label", title);
    w.innerHTML = '<div class="ppf-tb"><span class="ppf-ic">' + IC_APP + '</span><span class="ppf-tt"></span><span class="ppf-cap"><button type="button" class="ppf-x"><i></i></button></span></div><div class="ppf-cl"></div>';
    $(".ppf-tt", w).textContent = title;
    var x = $(".ppf-x", w); x.title = T("閉じる", "Close", "Закрыть"); x.setAttribute("aria-label", x.title);
    ov.appendChild(w); document.body.appendChild(ov);
    // タイトル帯で動かす
    $(".ppf-tb", w).addEventListener("pointerdown", function (e) {
      if (e.target.closest(".ppf-cap") || e.button !== 0) return; e.preventDefault();
      var sx = e.clientX, sy = e.clientY, ox = parseFloat(w.style.left) || 0, oy = parseFloat(w.style.top) || 0;
      function mv(ev) { w.style.left = (ox + ev.clientX - sx) + "px"; w.style.top = (oy + ev.clientY - sy) + "px"; }
      function up() { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); }
      window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up);
    });
    var me = { ov: ov, win: w, cl: $(".ppf-cl", w), x: x, onEsc: null };
    me.layer = { el: ov, isOpen: function () { return ov.isConnected; }, close: function () { if (me.onEsc) me.onEsc(); } };
    if (window.PPSWin && PPSWin.raiseLayer) PPSWin.raiseLayer(me.layer);
    else ov.style.zIndex = 9000;
    ov.style.zIndex = Math.max(9000, +ov.style.zIndex || 0);
    ov.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && me.onEsc) { e.preventDefault(); e.stopPropagation(); me.onEsc(); }
      if (e.key !== "Tab") return;
      var f = [].filter.call(w.querySelectorAll("button:not([disabled]),input:not([disabled]):not([type=file]),[tabindex='0']"), function (el) { return el.offsetParent !== null; });
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    me.close = function () { if (window.PPSWin && PPSWin.removeLayer) PPSWin.removeLayer(me.layer); ov.remove(); };
    return me;
  }

  /* ---------- プロフィールの窓(初回起動 / 設定) ---------- */
  var open1 = null;
  function openProfile(mode, opener) {
    if (open1) { try { $("input", open1.win).focus(); } catch (e) {} return; }
    var first = mode === "first";
    var W = mkWin(first ? T("発電所運転シミュレータ", "Power Plant Simulator", "Симулятор электростанции") : T("プロフィール", "Profile", "Профиль"), !first);
    open1 = W;
    var draft = { name: cur.name || "", icon: cur.icon }, srcImg = null, cropState = null;
    var cl = W.cl; cl.classList.add(first ? "ppf-wiz" : "ppf-set");
    var body = document.createElement("div"); body.className = "ppf-body";
    var h = document.createElement("h1"); h.className = "ppf-h"; h.textContent = first ? T("運転員プロフィールを設定してください", "Set up your operator profile", "Настройте профиль оператора") : T("プロフィール", "Profile", "Профиль");
    body.appendChild(h);
    var p = document.createElement("p"); p.className = "ppf-p";
    p.textContent = T("表示名とアイコンは、マルチプレイでほかの運転員の画面にも表示されます。あとから［設定］の［プロフィール］でいつでも変更できます。",
      "Your display name and icon are shown to other operators in multiplayer. You can change them any time in Settings > Profile.",
      "Имя и значок видны другим операторам в сетевой игре. Их можно изменить в Настройки > Профиль.");
    body.appendChild(p);
    var row = document.createElement("div"); row.className = "ppf-row"; body.appendChild(row);
    var left = document.createElement("div"); left.className = "ppf-left"; row.appendChild(left);
    var big = document.createElement("div"); big.className = "ppf-big"; left.appendChild(big);
    var fi = document.createElement("input"); fi.type = "file"; fi.accept = "image/*"; fi.hidden = true; left.appendChild(fi);
    var bPick = btn(T("画像を選択...", "Choose image...", "Выбрать...")); left.appendChild(bPick);
    var bCrop = btn(T("切り抜きを調整...", "Adjust crop...", "Обрезка...")); left.appendChild(bCrop);
    var right = document.createElement("div"); right.className = "ppf-right"; row.appendChild(right);
    var nid = "ppfName" + Date.now();
    right.insertAdjacentHTML("beforeend", '<label class="ppf-l" for="' + nid + '"></label><input class="ppf-tb2" type="text" id="' + nid + '" maxlength="' + MAXN + '" autocomplete="off"><span class="ppf-hint"></span>');
    $(".ppf-l", right).textContent = T("表示名", "Display name", "Имя");
    var nin = $("input", right); nin.value = draft.name; nin.placeholder = defName();
    $(".ppf-hint", right).textContent = T("16文字まで。ほかの運転員にはこの名前で表示されます。", "Up to 16 characters. Others will see you by this name.", "До 16 символов. Так вас увидят другие.");
    right.insertAdjacentHTML("beforeend", '<div class="ppf-sep"><span></span><i></i></div>');
    $(".ppf-sep span", right).textContent = T("アイコンを選ぶ", "Choose an icon", "Выберите значок");
    var grid = document.createElement("div"); grid.className = "ppf-grid"; grid.setAttribute("role", "radiogroup"); grid.setAttribute("aria-label", T("アイコン", "Icon", "Значок")); right.appendChild(grid);
    var tiles = [];
    WORK.concat(CUTE).forEach(function (k) {
      var t = btn("", "ppf-tile"); t.setAttribute("role", "radio"); var nm = NAMES[k]; t.title = T(nm[0], nm[1], nm[2]); t.setAttribute("aria-label", t.title);
      t.appendChild(iconEl("d:" + k, 52, "")); t.dataset.ic = "d:" + k;
      t.addEventListener("click", function () { draft.icon = "d:" + k; refresh(); });
      grid.appendChild(t); tiles.push(t);
    });
    var tImg = btn("", "ppf-tile ppf-tadd"); tImg.title = T("画像から作る", "From an image", "Из изображения"); tImg.setAttribute("aria-label", tImg.title);
    tImg.innerHTML = '<span class="ppf-addbox"><svg width="28" height="24" aria-hidden="true"><path d="M2 5 L10 5 L12 8 L26 8 L26 22 L2 22Z" fill="#f7d77a" stroke="#c9a23a"/><path d="M14 12 L14 19 M10.5 15.5 L17.5 15.5" stroke="#3a6ea5" stroke-width="2"/></svg></span>';
    grid.appendChild(tImg);
    // 相手からの見え方(設定の時だけ)
    var pv = null;
    if (!first) {
      body.insertAdjacentHTML("beforeend", '<div class="ppf-sep"><span></span><i></i></div>');
      $(".ppf-sep:last-of-type span", body).textContent = T("ほかの運転員からの見え方", "How others see you", "Как вас видят другие");
      pv = document.createElement("div"); pv.className = "ppf-pv"; body.appendChild(pv);
    }
    cl.appendChild(body);
    var cmd = document.createElement("div"); cmd.className = "ppf-cmd"; cl.appendChild(cmd);
    var bOk, bCancel, bApply, bSkip;
    if (first) {
      var note = document.createElement("span"); note.className = "ppf-note";
      note.textContent = T("スキップすると「運転員」と既定のアイコンで始めます。", "If you skip, you start as \"Operator\" with the default icon.", "При пропуске будут имя «Оператор» и значок по умолчанию.");
      cmd.appendChild(note);
      bSkip = btn(T("スキップ", "Skip", "Пропустить")); cmd.appendChild(bSkip);
      bOk = btn(T("完了", "Finish", "Готово"), "ppf-def"); cmd.appendChild(bOk);
    } else {
      bOk = btn("OK", "ppf-def"); cmd.appendChild(bOk);
      bCancel = btn(T("キャンセル", "Cancel", "Отмена")); cmd.appendChild(bCancel);
      bApply = btn(T("適用", "Apply", "Применить")); cmd.appendChild(bApply);
    }
    function dirty() { return cleanName(nin.value) !== (cur.name || "") || draft.icon !== cur.icon; }
    function refresh() {
      big.innerHTML = ""; big.appendChild(iconEl(draft.icon, 104, T("今のアイコン", "Current icon", "Текущий значок")));
      tiles.forEach(function (t) { var on = t.dataset.ic === draft.icon; t.classList.toggle("on", on); t.setAttribute("aria-checked", on ? "true" : "false"); });
      var custom = draft.icon.indexOf("data:") === 0;
      tImg.classList.toggle("on", custom); tImg.setAttribute("aria-checked", custom ? "true" : "false");
      bCrop.disabled = !srcImg;
      if (bApply) bApply.disabled = !dirty();
      if (pv) {
        var nm = cleanName(nin.value) || defName();
        pv.innerHTML = '<div class="ppf-roster"><div class="ppf-rh"></div><div class="ppf-rr ppf-me"></div><div class="ppf-rr ppf-ot"></div></div><div class="ppf-chat"><div class="ppf-msg"><span class="ppf-mi"></span><div class="ppf-bub"><b></b><span></span></div></div><div class="ppf-info"></div></div>';
        $(".ppf-rh", pv).textContent = T("参加中の運転員(2)", "Operators online (2)", "В сети (2)");
        var r1 = $(".ppf-me", pv); r1.appendChild(iconEl(draft.icon, 32, "")); r1.insertAdjacentHTML("beforeend", "<span></span><em></em>"); $("span", r1).textContent = nm; $("em", r1).textContent = T("1号機", "Unit 1", "Блок 1");
        var r2 = $(".ppf-ot", pv); r2.appendChild(iconEl("d:helmet", 32, "")); r2.insertAdjacentHTML("beforeend", "<span></span><em></em>"); $("span", r2).textContent = T("相手の運転員", "Other operator", "Другой оператор"); $("em", r2).textContent = T("3号機", "Unit 3", "Блок 3");
        $(".ppf-mi", pv).appendChild(iconEl(draft.icon, 24, ""));
        $(".ppf-bub b", pv).textContent = nm; $(".ppf-bub span", pv).textContent = T("1号機、出力を上げます。", "Unit 1, raising power.", "Блок 1, поднимаю мощность.");
        $(".ppf-info", pv).textContent = T("マルチプレイ中でも、［OK］か［適用］を押すと自分と相手の画面にすぐ反映されます。", "Even during multiplayer, OK or Apply updates your screen and others' right away.", "Даже в сетевой игре «ОК» или «Применить» сразу обновляют экраны всех.");
      }
    }
    nin.addEventListener("input", refresh);
    function close() { W.close(); open1 = null; if (opener && opener.isConnected) { try { opener.focus(); } catch (e) {} } }
    function commit() { save({ name: nin.value, icon: draft.icon }); refresh(); }
    bOk.addEventListener("click", function () { commit(); close(); });
    if (bSkip) bSkip.addEventListener("click", function () { save({ name: defName(), icon: DEF_ICON }); close(); });
    if (bCancel) bCancel.addEventListener("click", close);
    if (bApply) bApply.addEventListener("click", function () { commit(); });
    W.x.addEventListener("click", function () { if (first) save({ name: cur.name || defName(), icon: cur.icon }); close(); });
    W.onEsc = function () { if (cropOpen) return; if (first) return; close(); };
    function pickFile() { fi.value = ""; fi.click(); }
    bPick.addEventListener("click", pickFile);
    tImg.addEventListener("click", function () { if (srcImg) openCrop(); else pickFile(); });
    bCrop.addEventListener("click", function () { if (srcImg) openCrop(); });
    fi.addEventListener("change", function () {
      var f = fi.files && fi.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var im = new Image();
        im.onload = function () { srcImg = im; cropState = null; openCrop(); };
        im.onerror = function () { alertBox(T("この画像は読み込めませんでした。JPEG・PNG などの画像を選んでください。", "This image could not be read. Please choose a JPEG or PNG image.", "Не удалось прочитать изображение. Выберите JPEG или PNG.")); };
        im.src = rd.result;
      };
      rd.readAsDataURL(f);
    });
    var cropOpen = false;
    function openCrop() {
      cropOpen = true;
      Crop(srcImg, cropState, function (res, st) {
        cropOpen = false; cropState = st;
        if (res) { draft.icon = res; }
        refresh();
        try { bPick.focus(); } catch (e) {}
      });
    }
    function alertBox(msg) {
      var A = mkWin(T("プロフィール", "Profile", "Профиль"));
      A.cl.innerHTML = '<div class="ppf-body ppf-al"><svg width="32" height="32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="#2f6fc0"/><rect x="14.5" y="13" width="3" height="11" fill="#fff"/><rect x="14.5" y="7.5" width="3" height="3" fill="#fff"/></svg><p></p></div><div class="ppf-cmd"></div>';
      $("p", A.cl).textContent = msg;
      var ok = btn("OK", "ppf-def"); $(".ppf-cmd", A.cl).appendChild(ok);
      var done = function () { A.close(); try { bPick.focus(); } catch (e) {} };
      ok.addEventListener("click", done); A.x.addEventListener("click", done); A.onEsc = done; ok.focus();
    }
    refresh();
    setTimeout(function () { try { nin.focus(); nin.select(); } catch (e) {} }, 30);
  }

  /* ---------- 切り抜き(位置・拡大・回転) ---------- */
  var VIEW = 300, BOX = 220, OUT = 96;
  function Crop(img, st, done) {
    var W = mkWin(T("アイコンの切り抜き", "Crop icon", "Обрезка значка"), true);
    var s = st ? { z: st.z, r: st.r, x: st.x, y: st.y } : { z: 1, r: 0, x: 0, y: 0 };
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    var base = BOX / Math.min(iw, ih);
    W.cl.classList.add("ppf-crop");
    W.cl.innerHTML = '<div class="ppf-body ppf-crow"><div class="ppf-stage"><canvas width="' + VIEW + '" height="' + VIEW + '" tabindex="0"></canvas><span class="ppf-sh"></span></div>'
      + '<div class="ppf-ctl"><span class="ppf-l ppf-pvt"></span><div class="ppf-pvs"></div>'
      + '<label class="ppf-l ppf-zl"></label><div class="ppf-sl"><svg width="16" height="16" aria-hidden="true"><circle cx="6.5" cy="6.5" r="5" fill="none" stroke="#333" stroke-width="1.5"/><path d="M10 10 L15 15" stroke="#333" stroke-width="2"/><path d="M4 6.5 L9 6.5" stroke="#333" stroke-width="1.4"/></svg><input type="range" class="ppf-z" min="100" max="400" step="1"><svg width="16" height="16" aria-hidden="true"><circle cx="6.5" cy="6.5" r="5" fill="none" stroke="#333" stroke-width="1.5"/><path d="M10 10 L15 15" stroke="#333" stroke-width="2"/><path d="M4 6.5 L9 6.5 M6.5 4 L6.5 9" stroke="#333" stroke-width="1.4"/></svg><span class="ppf-v ppf-zv"></span></div>'
      + '<label class="ppf-l ppf-rl"></label><div class="ppf-sl"><input type="range" class="ppf-r" min="-180" max="180" step="1"><span class="ppf-v ppf-rv"></span></div>'
      + '<div class="ppf-rb"></div></div></div><div class="ppf-cmd"></div>';
    var cv = $("canvas", W.cl), cx = cv.getContext("2d");
    $(".ppf-sh", W.cl).textContent = T("ドラッグで位置、ホイールで拡大", "Drag to move, wheel to zoom", "Перетащите; колесо — масштаб");
    $(".ppf-pvt", W.cl).textContent = T("プレビュー", "Preview", "Просмотр");
    var zIn = $(".ppf-z", W.cl), rIn = $(".ppf-r", W.cl);
    var zl = $(".ppf-zl", W.cl), rl = $(".ppf-rl", W.cl);
    zIn.id = "ppfZ" + Date.now(); rIn.id = "ppfR" + Date.now();
    zl.setAttribute("for", zIn.id); rl.setAttribute("for", rIn.id);
    zl.textContent = T("拡大", "Zoom", "Масштаб"); rl.textContent = T("回転", "Rotate", "Поворот");
    cv.setAttribute("aria-label", T("切り抜く範囲。矢印キーで位置、＋/−で拡大", "Crop area. Arrow keys move, +/− zoom", "Область. Стрелки — сдвиг, +/− — масштаб"));
    var pvs = $(".ppf-pvs", W.cl), pcs = [96, 48, 24].map(function (n) { var c = document.createElement("canvas"); c.width = c.height = n; c.style.width = c.style.height = n + "px"; c.style.borderRadius = Math.round(n * 0.1) + "px"; c.className = "ppf-pc"; pvs.appendChild(c); return c; });
    var rb = $(".ppf-rb", W.cl);
    var bL = btn("", "ppf-sq"), bR = btn("", "ppf-sq"), bRe = btn(T("元に戻す", "Reset", "Сбросить"));
    bL.title = T("左に90°回転", "Rotate 90° left", "Повернуть влево"); bR.title = T("右に90°回転", "Rotate 90° right", "Повернуть вправо");
    bL.setAttribute("aria-label", bL.title); bR.setAttribute("aria-label", bR.title);
    bL.innerHTML = '<svg width="16" height="16" aria-hidden="true"><path d="M4 9 A5 5 0 1 0 6 4.5" fill="none" stroke="#1e3287" stroke-width="1.8"/><path d="M2 3 L7 3 L5 8Z" fill="#1e3287"/></svg>';
    bR.innerHTML = '<svg width="16" height="16" aria-hidden="true"><path d="M12 9 A5 5 0 1 1 10 4.5" fill="none" stroke="#1e3287" stroke-width="1.8"/><path d="M14 3 L9 3 L11 8Z" fill="#1e3287"/></svg>';
    bRe.classList.add("ppf-push"); rb.appendChild(bL); rb.appendChild(bR); rb.appendChild(bRe);
    var cmd = $(".ppf-cmd", W.cl), bOk = btn("OK", "ppf-def"), bCa = btn(T("キャンセル", "Cancel", "Отмена"));
    cmd.appendChild(bOk); cmd.appendChild(bCa);
    function wrapR(r) { r = ((r + 180) % 360 + 360) % 360 - 180; return Math.round(r); }
    function drawTo(c, size, cut) {
      // cut: 切り抜く四角の一辺を size に合わせる。表示用は窓全体(VIEW)に四角(BOX)を中央に置く
      var g = c.getContext("2d"), k = size / (cut ? BOX : VIEW);
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = "#3a3a3a"; g.fillRect(0, 0, size, size);
      g.save(); g.translate(size / 2 + s.x * k, size / 2 + s.y * k); g.rotate(s.r * Math.PI / 180);
      var sc = base * s.z * k; g.scale(sc, sc); g.imageSmoothingQuality = "high"; g.drawImage(img, -iw / 2, -ih / 2); g.restore();
    }
    function draw() {
      drawTo(cv, VIEW, false);
      var o = (VIEW - BOX) / 2, rr = 22;
      cx.save(); cx.fillStyle = "rgba(0,0,0,.55)"; cx.beginPath(); cx.rect(0, 0, VIEW, VIEW);
      cx.moveTo(o + rr, o); cx.arcTo(o + BOX, o, o + BOX, o + BOX, rr); cx.arcTo(o + BOX, o + BOX, o, o + BOX, rr); cx.arcTo(o, o + BOX, o, o, rr); cx.arcTo(o, o, o + BOX, o, rr); cx.closePath();
      cx.fill("evenodd");
      cx.strokeStyle = "#fff"; cx.lineWidth = 2; cx.beginPath();
      cx.moveTo(o + rr, o); cx.arcTo(o + BOX, o, o + BOX, o + BOX, rr); cx.arcTo(o + BOX, o + BOX, o, o + BOX, rr); cx.arcTo(o, o + BOX, o, o, rr); cx.arcTo(o, o, o + BOX, o, rr); cx.closePath(); cx.stroke();
      cx.strokeStyle = "rgba(255,255,255,.45)"; cx.lineWidth = 1; cx.beginPath();
      [1, 2].forEach(function (i) { var p = o + BOX * i / 3 + .5; cx.moveTo(p, o); cx.lineTo(p, o + BOX); cx.moveTo(o, p); cx.lineTo(o + BOX, p); });
      cx.stroke(); cx.restore();
      pcs.forEach(function (c) { drawTo(c, c.width, true); });
      zIn.value = Math.round(s.z * 100); rIn.value = s.r;
      $(".ppf-zv", W.cl).textContent = Math.round(s.z * 100) + "%"; $(".ppf-rv", W.cl).textContent = s.r + "°";
    }
    zIn.addEventListener("input", function () { s.z = (+zIn.value) / 100; draw(); });
    rIn.addEventListener("input", function () { s.r = +rIn.value; draw(); });
    bL.addEventListener("click", function () { s.r = wrapR(s.r - 90); draw(); });
    bR.addEventListener("click", function () { s.r = wrapR(s.r + 90); draw(); });
    bRe.addEventListener("click", function () { s = { z: 1, r: 0, x: 0, y: 0 }; draw(); });
    cv.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return; e.preventDefault(); cv.focus();
      var k = VIEW / (cv.getBoundingClientRect().width || VIEW), sx = e.clientX, sy = e.clientY, ox = s.x, oy = s.y;
      try { cv.setPointerCapture(e.pointerId); } catch (er) {}
      function mv(ev) { s.x = ox + (ev.clientX - sx) * k; s.y = oy + (ev.clientY - sy) * k; draw(); }
      function up() { cv.removeEventListener("pointermove", mv); cv.removeEventListener("pointerup", up); cv.removeEventListener("pointercancel", up); }
      cv.addEventListener("pointermove", mv); cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    });
    cv.addEventListener("wheel", function (e) { e.preventDefault(); s.z = Math.max(1, Math.min(4, s.z * Math.exp(-e.deltaY * 0.0015))); draw(); }, { passive: false });
    cv.addEventListener("keydown", function (e) {
      var d = e.shiftKey ? 10 : 2, hit = true;
      if (e.key === "ArrowLeft") s.x -= d; else if (e.key === "ArrowRight") s.x += d;
      else if (e.key === "ArrowUp") s.y -= d; else if (e.key === "ArrowDown") s.y += d;
      else if (e.key === "+" || e.key === "=") s.z = Math.min(4, s.z * 1.1); else if (e.key === "-") s.z = Math.max(1, s.z / 1.1);
      else hit = false;
      if (hit) { e.preventDefault(); draw(); }
    });
    function finish(ok) {
      var res = null;
      if (ok) {
        var c = document.createElement("canvas"); c.width = c.height = OUT; drawTo(c, OUT, true);
        var q = 0.88; res = c.toDataURL("image/jpeg", q);
        while (res.length > MAXIC && q > 0.3) { q -= 0.12; res = c.toDataURL("image/jpeg", q); }
        if (!validIcon(res)) res = null;
      }
      W.close(); done(res, { z: s.z, r: s.r, x: s.x, y: s.y });
    }
    bOk.addEventListener("click", function () { finish(true); });
    bCa.addEventListener("click", function () { finish(false); });
    W.x.addEventListener("click", function () { finish(false); });
    W.onEsc = function () { finish(false); };
    draw(); cv.focus();
  }

  /* ---------- 設定のウィンドウの「プロフィール」の行(2〜6号機・1号機) ---------- */
  function hookSettings() {
    if (!window.PPSWin || !PPSWin.addSettingsRow || hookSettings.done) return;
    hookSettings.done = true;
    PPSWin.addSettingsRow(function (T2) {
      var row = document.createElement("div"); row.className = "w7row ppf-srow";
      var me = document.createElement("span"); me.className = "ppf-sme"; me.setAttribute("data-ppf-me", "32"); me.setAttribute("data-ppf-name", "");
      row.appendChild(me);
      var b = document.createElement("button"); b.type = "button"; b.className = "w7b"; b.textContent = T2("変更...", "Change...", "Изменить...");
      b.setAttribute("data-w7key", "ppf:edit");
      b.addEventListener("click", function () { openProfile("settings", b); });
      row.appendChild(b);
      setTimeout(paintAll, 0);
      return { g: "prof", el: row, sync: paintAll };
    });
  }

  function start() {
    hookSettings();
    paintAll();
    window.addEventListener("storage", function (e) { if (e.key === KEY) { cur = load(); paintAll(); } });
    new MutationObserver(paintAll).observe(document.documentElement, { attributes: true, attributeFilter: ["lang", "data-plang"] });
    if (!cur.done && !/[?&]noprofile=1/.test(location.search)) setTimeout(function () { openProfile("first"); }, 400);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();

  window.PPSProfile = {
    get: function () { return { name: cur.name || defName(), icon: cur.icon }; },
    open: function (opener) { openProfile("settings", opener); },
    setName: function (n) { var c = cleanName(n); if (c && c !== cur.name) save({ name: c, icon: cur.icon }); },
    openFirst: function () { openProfile("first"); },
    iconSrc: iconSrc, iconEl: iconEl, iconHTML: iconHTML, validIcon: validIcon, cleanName: cleanName,
    defaults: WORK.concat(CUTE), paint: paintAll
  };
})();
