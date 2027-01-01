// 立体の麻雀牌に貼る絵の一覧(assets/table3d/mj.webp、10 列×4 段)のもと(atlas.png)を作る。
// 牌の絵: FluffyStuff/riichi-mahjong-tiles(CC0)の Regular フォルダ。使い方: node tools/mahjong_tiles/atlas.cjs <Regular フォルダ>
// できた atlas.png を webp にして置き、tools/mahjong_tiles/tiles.py で小さな牌の画像を作り直す
const SRC=process.argv[2];
const {chromium}=require("playwright"),fs=require("fs"),{execFileSync}=require("child_process");
const F=[...[1,2,3,4,5,6,7,8,9].map(i=>"Man"+i),...[1,2,3,4,5,6,7,8,9].map(i=>"Pin"+i),...[1,2,3,4,5,6,7,8,9].map(i=>"Sou"+i),"Ton","Nan","Shaa","Pei","Haku","Hatsu","Chun","Man5-Dora","Pin5-Dora","Sou5-Dora"];
const fix=f=>{let s=fs.readFileSync(SRC+"/"+f+".svg","utf8");if(/^(Ton|Nan|Shaa|Pei)$/.test(f))s=s.replace(/#[0-9a-f]{6}/gi,c=>{const[r,g,b]=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));return b>90&&r<80&&g<90?"#17171d":c});return s};
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1600,height:856},deviceScaleFactor:1.5});
await p.setContent(`<body style="margin:0;background:transparent"><div style="display:grid;grid-template-columns:repeat(10,160px)">${F.map(f=>`<div style="width:160px;height:214px;display:grid;place-items:center"><img style="width:134px;height:184px;object-fit:contain" src="data:image/svg+xml;base64,${Buffer.from(fix(f)).toString("base64")}"></div>`).join("")}</div>`);
await p.waitForTimeout(800);await p.screenshot({path:"atlas.png",omitBackground:true});await p.evaluate(()=>document.body.style.background="#f6efdc");await p.screenshot({path:"atlas-v.png"});await b.close()})()
