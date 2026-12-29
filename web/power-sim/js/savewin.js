/* 保存・読込の窓(2〜10号機共通。2026-12-30)。1号機の窓(rbmk.html・js/app.js)と同じ中身にそろえる:
 *   5 つの枠(保存した日時・模擬時刻・出力、保存・読込・消す)/ 巻き戻し(模擬時間 5 分ごとに自動で取り、直近 12 点)/ ファイルに書き出す・ファイルから読む。
 * 号機ごとの違いは setup に渡す物だけ:
 *   plant … ファイルの印と名前 / key(i) … 枠 i(0〜4)の置き場所の名前(前の版の保存がそのまま読める)
 *   make() … 今の状態 {meta, data, …}(meta は前の版の画面が読む 1 行) / load(o) … 読んで入れ替える。壊れていたら false を返し、盤の状態を変えない
 *   now() … {t: 模擬時刻[s], mw: 出力} */
(function () {
  'use strict';
  var C = null, modal, body, msg, snaps = [], last = null, EVERY = 300, MAX = 12;
  function T(ja, en, ru) { var l = (document.documentElement.getAttribute('data-plang') || document.documentElement.lang || 'ja').toLowerCase(); return l.indexOf('ru') === 0 ? ru : l.indexOf('en') === 0 ? en : ja; }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function clock(t) { t = Math.floor(t || 0); return two(Math.floor(t / 3600)) + ':' + two(Math.floor(t / 60) % 60) + ':' + two(t % 60); }
  function num(x) { return typeof x === 'number' && isFinite(x); }
  function mwTxt(x) { return num(x) ? Math.round(x).toLocaleString('en-US') + ' MW' : '---'; }
  function read(i) { try { return JSON.parse(localStorage.getItem(C.key(i)) || 'null'); } catch (e) { return null; } }
  function pack() { var o = C.make(), n = C.now(); o.v = 1; o.plant = C.plant; o.savedAt = Date.now(); o.t = n.t; o.mw = n.mw; return o; }
  // 前の版の保存には日時・時刻・出力の欄がない。1 行の説明(「00:12:30 1150MW」など)から読める分だけ出す
  function info(o) {
    var d = num(o.savedAt) ? new Date(o.savedAt) : null, m = /^(\d+:\d\d:\d\d)\s+(-?[\d,.]+)\s*MW/.exec(o.meta || '');
    return [d ? two(d.getMonth() + 1) + '/' + two(d.getDate()) + ' ' + two(d.getHours()) + ':' + two(d.getMinutes()) : m ? '---' : String(o.meta || o.label || '---').replace(/[<>&]/g, '').slice(0, 24),
      num(o.t) ? clock(o.t) : m ? m[1] : '---', num(o.mw) ? mwTxt(o.mw) : m ? m[2] + ' MW' : '---'];
  }
  function err(t) { msg.textContent = t || ''; }
  function draw() {
    var h = '<table class="alm"><thead><tr><th>' + [T('番号', 'NO.', '№'), T('保存した日時', 'SAVED', 'СОХРАНЕНО'), T('模擬時刻', 'SIM TIME', 'ВРЕМЯ МОД.'), T('出力', 'OUTPUT', 'МОЩНОСТЬ'), ''].join('</th><th>') + '</th></tr></thead><tbody>', i, o, f;
    for (i = 0; i < 5; i++) {
      o = read(i); f = o ? info(o) : [T('空き', 'EMPTY', 'ПУСТО'), '', ''];
      h += '<tr><td>' + (i + 1) + '</td><td' + (o ? '' : ' style="opacity:.5"') + '>' + f.join('</td><td>') + '</td><td><button data-sw="save" data-i="' + i + '">' + T('保存', 'SAVE', 'СОХР.') + '</button> <button data-sw="load" data-i="' + i + '"' + (o ? '' : ' disabled') + '>' + T('読込', 'LOAD', 'ЗАГР.') +
        '</button> <button data-sw="del" data-i="' + i + '"' + (o ? '' : ' disabled') + '>' + T('消す', 'DELETE', 'УДАЛИТЬ') + '</button></td></tr>';
    }
    h += '</tbody></table><div id="btHead">' + T('巻き戻し', 'BACKTRACK', 'ОТКАТ') + '</div><div id="btWrap"><table class="alm"><thead><tr><th>' + T('模擬時刻', 'SIM TIME', 'ВРЕМЯ МОД.') + '</th><th>' + T('出力', 'OUTPUT', 'МОЩНОСТЬ') + '</th><th></th></tr></thead><tbody>';
    for (i = snaps.length - 1; i >= 0; i--) h += '<tr><td>' + clock(snaps[i].t) + '</td><td>' + mwTxt(snaps[i].mw) + '</td><td><button data-sw="back" data-i="' + i + '">' + T('戻る', 'GO BACK', 'ВЕРНУТЬСЯ') + '</button></td></tr>';
    if (!snaps.length) h += '<tr><td>---</td><td>---</td><td><button disabled>' + T('戻る', 'GO BACK', 'ВЕРНУТЬСЯ') + '</button></td></tr>';
    h += '</tbody></table></div><div class="brow" style="margin-top:10px"><button data-sw="out">' + T('ファイルに書き出す', 'EXPORT FILE', 'В ФАЙЛ') + '</button> <button data-sw="in">' + T('ファイルから読む', 'IMPORT FILE', 'ИЗ ФАЙЛА') + '</button></div>';
    body.innerHTML = h;
  }
  function open() { err(''); draw(); modal.classList.add('act'); var c = document.getElementById('saveCloseBtn'); if (c) c.focus(); }
  function close() { if (!modal.classList.contains('act')) return; modal.classList.remove('act'); var b = document.getElementById('saveOpenBtn'); if (b) b.focus(); }
  function load(o) { var ok = false; try { ok = !!o && (!o.plant || o.plant === C.plant) && C.load(o) !== false; } catch (e) { ok = false; } if (!ok) err(T('読み込めなかった', 'Could not load', 'Не удалось загрузить')); return ok; }
  function tick() {   // 巻き戻しの点。初期条件を選び直して時刻が戻った時は空にする
    var n; try { n = C.now(); } catch (e) { return; } if (!n || !num(n.t)) return;
    if (last == null || n.t < last.t - 1) { snaps = []; last = { t: n.t, at: n.t }; }
    last.t = n.t;
    if (n.t - last.at >= EVERY) { last.at = n.t; try { snaps.push({ t: n.t, mw: n.mw, s: JSON.stringify(C.make()) }); if (snaps.length > MAX) snaps.shift(); } catch (e) {} }
  }
  function press(b) {
    var k = b.dataset.sw, i = +b.dataset.i, n;
    if (k === 'save') { try { localStorage.setItem(C.key(i), JSON.stringify(pack())); err(''); } catch (e) { err(T('保存できなかった', 'Could not save', 'Не удалось сохранить')); } draw(); }
    else if (k === 'del') { try { localStorage.removeItem(C.key(i)); } catch (e) {} draw(); }
    else if (k === 'load') { if (load(read(i))) { snaps = []; last = null; close(); } }
    else if (k === 'back') { n = snaps[i]; if (n && load(JSON.parse(n.s))) { snaps = snaps.slice(0, i + 1); last = { t: n.t, at: n.t }; close(); } }
    else if (k === 'out') {
      var u = URL.createObjectURL(new Blob([JSON.stringify(pack())], { type: 'application/json' })), a = document.createElement('a');
      a.href = u; a.download = C.plant + '-' + clock(C.now().t).replace(/:/g, '') + '.json'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 500);
    } else if (k === 'in') modal.querySelector('input[type=file]').click();
  }
  window.PPSaveWin = {
    setup: function (c) {
      C = c; modal = document.getElementById('saveModal');
      if (!modal) {   // 4〜7号機
        modal = document.createElement('div'); modal.id = 'saveModal';
        modal.innerHTML = '<div class="sbox"><div class="shd"><span>保存・読込 (' + c.title + ')</span><button class="nosq" id="saveCloseBtn">×</button></div><div id="saveSlots"></div></div>'; document.body.appendChild(modal);
        var mb = document.getElementById('menuBtn'), sb = document.createElement('button'); sb.id = 'saveOpenBtn'; sb.setAttribute('data-ui', '1'); sb.textContent = '保存・読込'; mb.parentNode.insertBefore(sb, mb.nextSibling);
      }
      modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true');
      body = document.getElementById('saveSlots'); body.className = ''; body.setAttribute('data-nolang', '');
      msg = document.createElement('div'); msg.id = 'saveMsg'; msg.setAttribute('role', 'status'); msg.setAttribute('aria-live', 'polite'); msg.setAttribute('data-nolang', ''); body.parentNode.insertBefore(msg, body.nextSibling);
      var f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json'; f.hidden = true; modal.appendChild(f);
      f.addEventListener('change', function () { var x = f.files && f.files[0]; if (!x) return; var r = new FileReader(); r.onload = function () { var o = null; try { o = JSON.parse(r.result); } catch (e) {} if (load(o && o.plant === C.plant ? o : null)) { snaps = []; last = null; close(); } f.value = ''; }; r.readAsText(x); });
      document.getElementById('saveOpenBtn').addEventListener('click', open);
      document.getElementById('saveCloseBtn').addEventListener('click', close);
      modal.addEventListener('click', function (e) { if (e.target === modal) { close(); return; } var b = e.target.closest('[data-sw]'); if (b && !b.disabled) press(b); });
      document.addEventListener('keydown', function (e) {
        if (!modal.classList.contains('act')) return;
        if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); return; }
        if (e.key !== 'Tab') return;
        var L = [].filter.call(modal.querySelectorAll('button:not([disabled])'), function (x) { return x.offsetParent; }), a = L[0], z = L[L.length - 1], on = document.activeElement, inn = modal.contains(on);
        if (e.shiftKey ? on === a || !inn : on === z || !inn) { e.preventDefault(); (e.shiftKey ? z : a).focus(); }
      }, true);
      setInterval(tick, 500); tick();
    },
    snaps: function () { return snaps; }, tick: tick
  };
})();
