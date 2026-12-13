const {chromium}=require('playwright');const path=require('path');
const F='file:///home/user/Web_app/web/power-sim/fonts/';
const C='file://'+path.resolve('cmp')+'/';
const items=[
 {n:1,k:'直した',t:'3号機 BWR-5 主操作盤のかぶり',d:'棒位置の下の 2 行(SDV 水位・Xe-135)がタービンの区画に隠れていた → 窓 4 つを丸い計器の右に縦に並べた。<br>再循環の「流量制御 自動/手動」が速度 B のボタンに重なっていた → 流量弁と再循環速度の設定器の間へ。',
  q:'この形で良いか',b:['1b_a.png','1b_b.png'],a:['1a_a.png','1a_b.png'],side:true},
 {n:2,k:'直した',t:'2号機 PWR 主操作盤のかぶり',d:'名札(圧力 kPa・出力 % など)が窓の枠にくっついていた → 名札と窓の間をあけた。<br>左の列が下の「原子炉トリップ」の段に少し重なっていた → 炉心図を少し小さく(236→220px)。',
  q:'炉心図を少し小さくしたことで良いか',b:['2b.png'],a:['2a.png'],side:true},
 {n:3,k:'直した',t:'弁の表示(1号機 系統盤の補給弁。全号機の系統図・配管操作)',d:'途中の開度で止まっている時、赤と緑の三角が同時に点いていた → 少しでも開いていれば赤だけ。',
  q:'途中の開度を「赤だけ」にして良いか(開き具合は近くの窓の数字で見る)',b:['3b.png'],a:['3a.png'],side:true,zoom:4},
 {n:4,k:'直した',t:'系統図のタービン(全号機の系統図・配管操作)',d:'盤の地と同じ色で分かりにくかった → 青みのある灰色で塗った。',
  q:'この色で良いか',b:['4b.png'],a:['4a.png'],side:true},
 {n:5,k:'見本',t:'1号機 主操作盤の ECCS(本番は未変更)',d:'「注入弁・注入」の窓を見出しの右からポンプの組の右へ。ポンプの組は左から詰め、欄は中身の高さだけ(下の空きはそのまま)。',
  q:'本番に入れて良いか',b:['5b.png'],a:['5a.png'],side:true},
 {n:6,k:'見本',t:'2号機 主操作盤の下の段(本番は未変更)',d:'原子炉トリップ・安全系を中身の幅に詰めて左から並べた。余熱除去出口・安全注入の窓は、それぞれのボタンの右へ移した(左上の格納容器は窓 1 行になる)。右の空きは埋めない。',
  q:'本番に入れて良いか',b:['6b.png'],a:['6a.png'],side:false},
 {n:7,k:'見本',t:'1号機 給水・復水タブ(本番は未変更)',d:'欄は中身の高さにして行の間を詰めた。復水流量・導電率の窓はボタンの右、分離器 水位制御の窓は切替スイッチの右。左と中の列の下は空けたまま。',
  q:'本番に入れて良いか',b:['7b.png'],a:['7a.png'],side:false},
 {n:8,k:'見本',t:'1号機 核計装タブ(本番は未変更)',d:'左・中の列の欄を中身の高さに詰め、物理起動などの窓は 2 つずつ横に並べた。右の列は元のまま。',
  q:'本番に入れて良いか',b:['8b.png'],a:['8a.png'],side:false},
];
const css=`@font-face{font-family:M;src:url(${F}PowerPanelMaru-Regular-v1-rest.woff2)}@font-face{font-family:M;src:url(${F}PowerPanelMaru-Regular-v1-core.woff2)}
@font-face{font-family:M;font-weight:700;src:url(${F}PowerPanelMaru-Bold-v1-rest.woff2)}@font-face{font-family:M;font-weight:700;src:url(${F}PowerPanelMaru-Bold-v1-core.woff2)}
body{margin:0;background:#20262b;font-family:M,sans-serif;color:#eef}#w{display:inline-block;padding:18px;background:#20262b}
.hd{display:flex;align-items:center;gap:14px;font-size:30px;font-weight:700}.no{background:#fff;color:#111;border-radius:50%;width:46px;height:46px;display:flex;align-items:center;justify-content:center}
.k{font-size:20px;padding:3px 10px;border-radius:4px}.k.f{background:#2e8b57}.k.s{background:#c77a12}
.d{font-size:20px;line-height:1.55;margin:10px 0 8px;max-width:1900px}.q{font-size:22px;font-weight:700;background:#fff3b0;color:#222;padding:8px 14px;border-left:8px solid #e0a800;margin-bottom:14px;display:inline-block}
.row{display:flex;gap:18px;align-items:flex-start}.row.v{flex-direction:column}.pn{display:flex;flex-direction:column;gap:6px}
.lb{font-size:24px;font-weight:700;padding:2px 12px;align-self:flex-start;border-radius:4px}.lb.b{background:#666}.lb.a{background:#1f6fd1}
.pn img{display:block;border:3px solid #556}.pn.a img{border-color:#1f6fd1}`;
(async()=>{const br=await chromium.launch();const p=await br.newPage({viewport:{width:2000,height:1000},deviceScaleFactor:1});
for(const it of items){const im=(arr,z)=>arr.map(f=>`<img src="${C}${f}" ${z?`style="image-rendering:pixelated;zoom:${z}"`:''}>`).join('');
const bz=it.zoom&&it.n==3?1:0;
const html=`<html><head><style>${css}</style></head><body><div id="w"><div class="hd"><span class="no">${it.n}</span><span class="k ${it.k=='直した'?'f':'s'}">${it.k}</span>${it.t}</div>
<div class="d">${it.d}</div><div class="q">決めてほしいこと: ${it.q}</div>
<div class="row ${it.side?'':'v'}"><div class="pn b"><span class="lb b">前</span>${it.n==3?`<img src="${C}3b.png" style="height:240px">`:im(it.b)}</div><div class="pn a"><span class="lb a">後</span>${it.n==3?`<img src="${C}3a.png" style="height:240px;image-rendering:auto">`:im(it.a)}</div></div></div></body></html>`;
require("fs").writeFileSync(path.resolve("cmp/c.html"),html);await p.goto("file://"+path.resolve("cmp/c.html"));await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(300);
await (await p.$('#w')).screenshot({path:`/home/user/Web_app/.preview/判断${it.n}.png`});}
await br.close();})();
