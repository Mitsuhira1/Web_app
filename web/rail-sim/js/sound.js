/* 音。録音は使わず計算で作る。読み上げだけは、ブラウザに入っている日本語の声を使う。
 * 列車無線 = 三菱デジタル列車無線の標準喚起音(2400 Hz 1 秒 → 切れ目なく 1960 Hz 1 秒、倍音の無い音。ユーザーの録音を tools/tone.py で測った値)
 * 音の高さは、全部この録音の 2 音(HI・LO)と、その 1 オクターブ下だけにする。鳴らし方の違いで聞き分ける。
 * 近い高さの音(前の警報 2000 Hz と無線 1960 Hz)が重なると、うなって濁る。警報と呼出音は重ねず、順番に鳴らす(ユーザーの指示 2026-12-27)
 * 操作のボタン = ピッ(ユーザーの指示 2026-12-26)、受け付けない操作 = ピピッ
 * 指令電話・防災情報・警報の鳴らし方(長さと繰り返し)と室内の音は、実物の資料が見つからなかったので推測で作った(REFERENCES.md) */
(function (root) {
  'use strict';
  var RS = root.RS = root.RS || {}, HI = 2400, LO = 1960, ctx, bz = 0, ring = 0, room = null, q = [], busy = null, say = false;
  var KANA = { 大阪梅田: 'おおさかうめだ', 十三: 'じゅうそう', 神崎川: 'かんざきがわ', 武庫之荘: 'むこのそう', 西宮北口: 'にしのみやきたぐち', 夙川: 'しゅくがわ', 芦屋川: 'あしやがわ', 御影: 'みかげ', 春日野道: 'かすがのみち', 神戸三宮: 'こうべさんのみや', 三ノ宮: 'さんのみや', 塚本信: 'つかもと信号場', 甲子園口: 'こうしえんぐち', 甲南山手: 'こうなんやまて', 摂津本山: 'せっつもとやま', 六甲道: 'ろっこうみち', 摩耶: 'まや', 灘: 'なだ', 鷹取: 'たかとり', 垂水: 'たるみ', 魚住: 'うおずみ', 宝殿: 'ほうでん', 曽根: 'そね', 御着: 'ごちゃく', 相生: 'あいおい',
    上下線: 'じょうげせん', 下り: 'くだり', 上り: 'のぼり', き電: 'きでん', 初列車: 'はつれっしゃ', 転てつ器: 'てんてつき', 割出し: 'わりだし', 断芯: 'だんしん', 引上線: 'ひきあげせん', 手回し: 'てまわし', 架線: 'かせん', 入換: 'いれかえ' };
  var KEYS = Object.keys(KANA).sort(function (a, b) { return b.length - a.length; }), AZ = 'エー ビー シー ディー イー エフ ジー エイチ アイ ジェイ ケー エル エム エヌ オー ピー キュー アール エス ティー ユー ブイ ダブリュー エックス ワイ ゼット'.split(' ');
  /* 読み上げる文に直す(駅名・用語の読み、列車番号の英字) */
  function yomi(s) {
    s = s.replace(/^入(?=\d)/, '入換 ').replace(/km\/h/g, 'キロ'); KEYS.forEach(function (k) { s = s.split(k).join(KANA[k]); });
    return s.replace(/(\d)-(\d)/g, '$1の$2').replace(/—/g, '、').replace(/›/g, 'から').replace(/[A-Z]/g, function (c) { return AZ[c.charCodeAt(0) - 65]; });
  }
  function ac() { if (!ctx) { var A = root.AudioContext || root.webkitAudioContext; if (!A) return null; ctx = new A(); } if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  function vol() { return [0, 0.4, 1, 2][RS.conf.vol] * 0.09; }
  /* 正弦波を 1 つ。f = [周波数, 続く秒] の並び(切れ目なくつなぐ) */
  function tone(t, f, g) {
    var o = ctx.createOscillator(), k = ctx.createGain(), e = t; o.type = 'sine'; f.forEach(function (x) { o.frequency.setValueAtTime(x[0], e); e += x[1]; });
    k.gain.setValueAtTime(0, t); k.gain.linearRampToValueAtTime(g, t + 0.003); k.gain.setValueAtTime(g, e - 0.01); k.gain.linearRampToValueAtTime(0, e); o.connect(k).connect(ctx.destination); o.start(t); o.stop(e + 0.01);
  }
  function pi(d, g) { tone(ctx.currentTime + (d || 0), [[HI, 0.07]], vol() * (g || 1)); }
  function on(k) { return RS.conf.vol && RS.conf[k] && ac(); }
  var CALL = {   // 呼出音。戻り値は続く秒
    radio: function () { if (!on('radio')) return 0; tone(ctx.currentTime + 0.05, [[HI, 1], [LO, 1]], vol()); return 2.1; },
    phone: function () { if (!on('phone')) return 0; [0, 1.5].forEach(function (d) { var f = []; for (var i = 0; i < 32; i++) f.push([i % 2 ? HI / 2 : LO / 2, 1 / 32]); tone(ctx.currentTime + 0.05 + d, f, vol() * 0.6); }); return 2.7; },
    alert: function () { if (!on('phone')) return 0; for (var i = 0; i < 3; i++) tone(ctx.currentTime + 0.05 + i * 0.7, [[HI / 2, 0.3], [LO / 2, 0.3]], vol()); return 2.2; },
    system: function () { if (!on('phone')) return 0; pi(0.05); pi(0.17); return 0.4; }
  };
  /* 声。同じ相手はいつも同じ声・高さにする */
  function voice(from) { var l = speechSynthesis.getVoices().filter(function (v) { return /^ja/i.test(v.lang); }), n = l.filter(function (v) { return /natural|google/i.test(v.name); }), h = 0; if (n.length) l = n; for (var i = 0; i < from.length; i++) h = (h * 31 + from.charCodeAt(i)) % 997; return l.length ? [l[h % l.length], 0.85 + (h % 7) * 0.05] : null; }
  function talk(c, end) {
    var v = on('voice') && RS.getConf('speed') <= 2 && root.speechSynthesis && !/了解$/.test(c.s) ? voice(c.from) : null; if (!v) return end();   // 指令への返事は読まない
    var u = new SpeechSynthesisUtterance(yomi(c.from) + '。' + yomi(c.s)); u.lang = 'ja-JP'; u.voice = v[0]; u.pitch = v[1]; u.rate = 1.1; u.volume = [0, 0.4, 0.8, 1][RS.conf.vol]; say = u;
    u.onend = u.onerror = end; speechSynthesis.speak(u); busy = setTimeout(end, 4000 + c.s.length * 300);
  }
  function next() {
    if (busy || !q.length) return; var c = q.shift(), fin = false;
    var d = ctx ? Math.max(0, bz - ctx.currentTime) : 0; ring = ctx ? bz + 5 : 0;   // 鳴っている警報の切れ目まで待つ
    busy = setTimeout(function () { var L = CALL[c.kind](); ring = ctx ? ctx.currentTime + L : 0; busy = setTimeout(function () { talk(c, function () { if (fin) return; fin = true; clearTimeout(busy); say = false; busy = setTimeout(function () { busy = null; next(); }, 250); }); }, L * 1000); }, d * 1000);
  }
  function kind(f) { return /^\d|^入/.test(f) ? 'radio' : f === '防災情報' ? 'alert' : f === 'システム' ? 'system' : 'phone'; }
  function call(c) { q.push({ from: c.from, s: c.s, kind: kind(c.from) }); while (q.length > 3) q.shift(); next(); }   // 重ねずに 1 つずつ。たまったら古い物を捨てる(文は「通告」に残る)
  function hush() { q = []; ring = 0; clearTimeout(busy); busy = null; say = false; if (root.speechSynthesis) speechSynthesis.cancel(); }
  /* 室内の音: 空調と機器のファン */
  function air(want) {
    if (want === undefined) want = room && room.want; var g = want && on('room') ? vol() * 0.5 : 0; if (!g && !room) { room = { want: want }; return; } if (!ac()) return;
    if (!room || !room.g) {
      var n = ctx.sampleRate * 7, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), y = 0, i, s = ctx.createBufferSource(), k = ctx.createGain(), hum = ctx.createOscillator(), hk = ctx.createGain(), x = ctx.sampleRate;
      for (i = 0; i < n; i++) { y = y * 0.965 + (Math.random() * 2 - 1) * 0.12; d[i] = y; } for (i = 0; i < x; i++) d[i] = d[i] * Math.sqrt(i / x) + d[n - x + i] * Math.sqrt(1 - i / x);   // 終わりを始めに重ねて、継ぎ目を消す
      s.buffer = b; s.loop = true; s.loopEnd = (n - x) / x; hum.frequency.value = 120; hk.gain.value = 0.05; k.gain.value = 0; s.connect(k); hum.connect(hk).connect(k); k.connect(ctx.destination); s.start(); hum.start(); room = { g: k };
    }
    room.want = want; room.g.gain.setTargetAtTime(g, ctx.currentTime, 0.4);
  }
  RS.sound = {
    unlock: ac, yomi: yomi, call: call, hush: hush, room: air,
    click: function () { if (on('click')) pi(); }, deny: function () { if (on('click')) { pi(); pi(0.1); } },
    /* 警報。1 = ふつう(ピーポー、間をあけて繰り返す)、2 = 重い(ピポピポピポ、間が短い)。呼出音の間は待ち、読み上げの間は小さくする */
    buzzer: function (lv) { if (!lv || !on('alarm') || ctx.currentTime < Math.max(bz, ring)) return; var f = lv > 1 ? [[HI, 0.15], [LO, 0.15], [HI, 0.15], [LO, 0.15], [HI, 0.15], [LO, 0.15]] : [[HI, 0.3], [LO, 0.3]]; bz = ctx.currentTime + (lv > 1 ? 1.3 : 1.6); tone(ctx.currentTime + 0.02, f, vol() * (say ? 0.35 : 1)); },
    note: function () { if (on('alarm') && ctx.currentTime >= Math.max(bz, ring)) tone(ctx.currentTime, [[LO, 0.15]], vol() * 0.7); },        // 音の続かない軽い警報が出た
    clear: function () { if (on('alarm') && ctx.currentTime >= ring) tone(Math.max(ctx.currentTime, Math.min(bz, ctx.currentTime + 1)) + 0.1, [[LO, 0.5]], vol() * 0.7); },   // 警報が消えた
    /* 設定を変えた時、その音を 1 回聞かせる */
    conf: function (k, v) {
      air(); if (k === 'vol' && !v || k === 'voice' && !v) hush(); if (!v || busy) return;
      if (k === 'radio') call({ from: '523A', s: '了解' }); if (k === 'phone') call({ from: '駅', s: '了解' }); if (k === 'voice') talkTest(); if (k === 'alarm') { ac(); bz = 0; RS.sound.buzzer(1); }
    }
  };
  function talkTest() { busy = 1; talk({ from: '信号保守', s: '出動します' }, function () { clearTimeout(busy); busy = null; say = false; }); }
  if (root.speechSynthesis) root.speechSynthesis.getVoices();   // 声の一覧は、1 回聞いた後で届く
})(typeof window !== 'undefined' ? window : globalThis);
