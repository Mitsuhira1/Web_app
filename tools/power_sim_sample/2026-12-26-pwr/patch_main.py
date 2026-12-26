# 主操作盤の水位計(pwr/index.html)と縦形の調節計(js/mastation.js)の見本を作る。引数: 出力先
import sys
D=sys.argv[1];W='/home/user/Web_app/web/power-sim/'
def sub(s,a,b,n=1):
    assert s.count(a)==n,(a[:80],s.count(a));return s.replace(a,b)
s=open(W+'pwr/index.html',encoding='utf8').read()
s=sub(s,' ["23-14","加圧器水位","%",0,100,st=>st.pressurizerLevelFrac*100,[[0,15],[85,100]]],\n','')
s=sub(s,',\n ["28-03","SG水位","%",0,150,st=>st.sgLevelFrac*100,[[0,75],[135,150]]]\n','\n')
s=sub(s,'const stripBox=$("strips"),','$("strips").innerHTML=PPLev.html;\nconst stripBox=$("strips"),')
s=sub(s,' stripEls.forEach(o=>{const v',' PPLev.set(st.pressurizerLevelFrac*100,st.sgLevelFrac*100,bop.loops);\n stripEls.forEach(o=>{const v')
s=sub(s,'<script src="../js/mastation.js"></script>','<script src="../js/mastation.js"></script>\n<script>'+open(D+'/pwrlevel.js',encoding='utf8').read()+'</script>')
s=sub(s,'</head>','<link rel="stylesheet" href="../css/rpvlevel.css">\n</head>')
open(D+'/index.html','w',encoding='utf8').write(s)

s=open(W+'js/mastation.js',encoding='utf8').read()
s=sub(s,'  function meterSvg(d, h) {','''  /* 川内1号の縦形の調節計(1LK-120)にならう: 黒い本体、左に白い帯の目盛、右に自動・手動の灯と △▽ のキー、自動にできる物は下に横長の出力目盛。
   * 黒い指針 = 今の値、目盛の右の赤い三角 = 設定値(指令)。LOOK = "led" は、ほかの指示計と同じ黒い窓・LED の棒 */
  var LOOK = window.__maLook || "white";
  function meterSvg(d, h) {
    var g = geo(h), w = 50, led = LOOK === "led", ink = led ? "#e6e4d8" : "#1a1b19", sp = d.kind === "sp", hz = d.kind !== "sp" && d.auto, TB = led ? 29 : 40, t = "", span = g.y1 - g.y0, u = "ma" + (++UID), F = ' font-family="Power Panel Maru,Arial,sans-serif"';
    t += '<rect x="0" y="0" width="' + w + '" height="' + h + '" fill="#0b0c0b"/><rect x="2" y="2" width="' + (w - 4) + '" height="' + (h - 4) + '" fill="' + (led ? "#0b0e0b" : "#efede3") + '"/>';
    if (!led) t += '<rect x="2" y="2" width="' + (w - 4) + '" height="3" fill="#b9b7ab"/><rect x="2" y="' + (h - 5) + '" width="' + (w - 4) + '" height="3" fill="#d6d4c8"/>';
    var labs = sp ? (d.labels || [d.lo, (d.lo + d.hi) / 2, d.hi]) : [0, 50, 100], minor = span / 50 >= 1.9 ? 2 : span / 20 >= 2.4 ? 5 : 10, a = "", b = "", v;
    for (v = 0; v <= 100; v += minor) { var y = Yg(g, v).toFixed(2); if (v % 10 === 0) b += "M" + TB + " " + y + "h-6.5"; else a += "M" + TB + " " + y + "h-3.6"; }
    t += '<path d="' + a + "M" + TB + " " + g.y0 + "V" + g.y1 + '" stroke="' + ink + '" stroke-width=".55" fill="none"/><path d="' + b + '" stroke="' + ink + '" stroke-width=".9"/>';
    labs.forEach(function (n) { var s = lbl(d, n), fs = s.length > 4 ? 6.6 : 8; t += '<path d="M' + TB + " " + Yg(g, frac(d, n)).toFixed(2) + 'h-8.5" stroke="' + ink + '" stroke-width="1.3"/><text x="' + (TB - 10) + '" y="' + (Yg(g, frac(d, n)) + fs * .36).toFixed(2) + '" font-size="' + fs + '" text-anchor="end" fill="' + ink + '"' + F + ">" + s + "</text>"; });
    t += '<text x="' + (sp ? 6 : TB) + '" y="' + (h - 6) + '" font-size="7" text-anchor="' + (sp ? "start" : "middle") + '" fill="' + ink + '"' + F + ">" + (sp ? (d.unit || "") : "閉") + "</text>";
    if (!sp) t += '<text x="' + TB + '" y="12" font-size="7" text-anchor="middle" fill="' + ink + '"' + F + '>開</text><text x="6" y="' + (h - 6) + '" font-size="7" fill="' + ink + '"' + F + ">%</text>";
    if (led) {
      var n = Math.floor(span / 2.90625), P = span / n, e = ""; for (v = 1; v < n; v++) e += "M" + (TB + 2) + " " + (g.y0 + v * P).toFixed(2) + "h8";
      t += '<rect x="' + (TB + 2) + '" y="' + g.y0 + '" width="8" height="' + span + '" fill="#1b2821"/><clipPath id="' + u + '"><rect x="' + (TB + 2) + '" y="' + g.y0 + '" width="8" height="' + span + '"/></clipPath><g clip-path="url(#' + u + ')"><g class="ma-n"' + (sp && !d.pv ? ' display="none"' : "") + '><rect x="' + (TB + 2) + '" y="0" width="8" height="' + (h + 40) + '" fill="#86ffc8"/></g></g><path d="' + e + '" stroke="#0b0e0b" stroke-width=".85"/>';
      t += '<g class="ma-cmd"><path d="M' + (TB + 11.5) + ' 0l6 -3.4v6.8Z" fill="#ffb13d"/></g><rect x="1" y="1" width="' + (w - 2) + '" height="' + (h - 2) + '" fill="none" stroke="#3e413d" stroke-width="2.4"/>';
    } else {
      t += '<g class="ma-n"' + (sp && !d.pv ? ' display="none"' : "") + '><path d="M' + (TB - 9) + ' 0L48 -2.1V2.1Z" fill="#0d0e0d"/></g>';
      t += '<g class="ma-cmd"' + (hz ? ' data-hz="1"' : "") + '><path d="M' + (TB + .8) + ' 0l7.2 -4v8Z" fill="#d0281c" stroke="#7a130b" stroke-width=".4"/></g>';
    }
    return '<svg class="ma-m" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + " " + h + '">' + t + "</svg>";
  }
  function meterSvgOld(d, h) {''')
s=sub(s,'''row([["dn", d.btn ? d.btn[0] : "下げ"], ["up", d.btn ? d.btn[1] : "上げ"]]);''','''row([["up", d.btn ? d.btn[1] : "上げ"], ["dn", d.btn ? d.btn[0] : "下げ"]]);''')
s=sub(s,'''else row([["c", "閉"], ["o", "開"]]);''','''else row([["o", "開"], ["c", "閉"]]);
    // 右の列: 自動・手動の灯(上)と、△▽ のキー(下)
    var kc = document.createElement("div"), box2 = document.createElement("div"); kc.className = "ma-kc"; box2.className = "ma-bd"; el.insertBefore(box2, mw); box2.appendChild(mw); box2.appendChild(kc);
    [].slice.call(el.querySelectorAll(":scope>.ma-row")).forEach(function (r, i, A) { r.className = i === A.length - 1 ? "ma-ud" : "ma-am"; kc.appendChild(r); });
    el.querySelectorAll(".ma-ud button").forEach(function (b, i) { b.insertAdjacentHTML("afterbegin", '<svg viewBox="0 0 12 8"><path d="' + (i ? "M1.5 1.5h9L6 7Z" : "M1.5 6.5h9L6 1Z") + '" fill="none" stroke="#1a1b19" stroke-width="1.1"/></svg>'); });''')
open(D+'/mastation.js','w',encoding='utf8').write(s)
c=open(W+'css/mastation.css',encoding='utf8').read()+'''
/* 見本: 川内1号の縦形の調節計 */
.ma:is(#_,*):is(#_,*):is(#_,*):is(#_,*){background:#191a19;border:1px solid #060706;box-shadow:inset 0 0 0 1px #3a3c39;gap:3px;padding:3px}
.ma-bd{display:flex;flex:1 1 66px;min-height:66px;width:86px;gap:3px;align-self:center}
.ma .ma-bd .ma-mw:is(#_,*):is(#_,*){width:50px!important;flex:none!important;min-height:0;height:auto;align-self:stretch}
.ma-kc{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:0}
.ma-am{display:grid;gap:3px;margin-bottom:auto;padding-top:1px}.ma-ud{display:grid;gap:4px}.ma-ud:first-child{margin:auto 0}
.ma .ma-kc button:is(#_#_#_#_#_#_#_#_#_#_,*){width:30px!important;min-width:0!important;height:26px!important;min-height:0!important;margin:0!important;padding:0!important;font-size:9px!important;line-height:10px!important;display:flex!important;flex-direction:column;align-items:center;justify-content:center;gap:1px;background:#d8d6ca!important;color:#1a1b19!important;border:1px solid #050605!important;border-radius:1px!important;box-shadow:inset 0 1px 0 #f3f1e6,inset 0 -1px 0 #9d9b90!important}
.ma .ma-kc button:is(#_#_#_#_#_#_#_#_#_#_,*):active{background:#bdbbaf!important;box-shadow:inset 0 1px 0 #85837a!important}
.ma .ma-am button:is(#_#_#_#_#_#_#_#_#_#_,*){height:22px!important;background:#4d5a4e!important;color:#dfe2da!important;box-shadow:inset 0 0 0 1px #2c342d!important}
.ma .ma-am button[data-ma-k="m"]:is(#_#_#_#_#_#_#_#_#_#_,*){background:#5e4643!important}
.ma .ma-am button[data-ma-k="a"].on:is(#_#_#_#_#_#_#_#_#_#_,*){background:#54ec72!important;color:#0d1a0f!important}
.ma .ma-am button[data-ma-k="m"].on:is(#_#_#_#_#_#_#_#_#_#_,*){background:#ff6a58!important;color:#1c0906!important}
.ma .ma-am button:is(#_#_#_#_#_#_#_#_#_#_,*)::before,.ma .ma-am button:is(#_#_#_#_#_#_#_#_#_#_,*)::after{background:none!important;box-shadow:none!important;border:0!important}
.ma .ma-kc button svg{width:12px;height:8px;display:block;flex:none}
'''
open(D+'/mastation.css','w',encoding='utf8').write(c)
