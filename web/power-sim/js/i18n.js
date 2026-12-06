/* ===== 表示言語切替 (日本語 / English) ===== */
const I18N={
"メニュー":"MENU","◀ メニュー":"◀ MENU","模擬速度":"SIM RATE","マルチ":"MULTI","⚙ 設定":"⚙ SETTINGS","プラント":"PLANT","汽力":"STEAM","水力":"HYDRO","設定":"SETTINGS","表示言語":"LANGUAGE","1号機 RBMK-1000":"UNIT 1 RBMK-1000",
"盤面スタイル":"PANEL STYLE","C 操作盤":"C PANEL","B 原作":"B ORIGINAL","初期条件":"INITIAL CONDITION",
"IC-01 定格":"IC-01 RATED","IC-02 低出力":"IC-02 LOW POWER","IC-03 冷態停止":"IC-03 COLD STOP","系統図":"SYSTEM DIAGRAM","系統図タブを開く":"OPEN DIAGRAM TAB",
"主盤面":"MAIN PANEL","記録・警報":"TREND / ALARMS","トラブル":"TROUBLE",
"AZ リセット":"AZ RESET","AZ-5 作動":"AZ-5 ACTUATE","AZ-5 保護系":"AZ-5 PROTECTION","AZ-5 手動操作: 全制御棒挿入を開始":"AZ-5 MANUAL: ALL ROD INSERTION STARTED","AZ-5 作動（手動）":"AZ-5 ACTUATED (MANUAL)",
"A群":"GROUP A","B群":"GROUP B","BWR (拡張予定)":"BWR (PLANNED)","PWR (拡張予定)":"PWR (PLANNED)",
"CPS冷却水":"CPS COOLING WATER","DSP-601 送電指令":"DSP-601 DISPATCH","LIC-210 分離器水位":"LIC-210 SEPARATOR LEVEL",
"MCP-101 主循環ポンプ":"MCP-101 MAIN CIRC PUMP","SIC-501 制御棒位置":"SIC-501 ROD POSITION",
"MSIV 閉":"MSIV CLOSE","MSIV 開":"MSIV OPEN","ORM 低":"ORM LO","ORM低下: 運転反応度余裕が15本相当未満":"ORM LOW: OPERATIONAL REACTIVITY MARGIN < 15 RODS",
"TG 停止":"TG STOP","TG 復帰":"TG RESET","TG復帰":"TG RESET","Xe 蓄積":"Xe BUILDUP","キセノン135":"XENON-135","キセノン蓄積高":"XENON BUILDUP HI",
"カバー 閉":"COVER CLOSE","カバー 開":"COVER OPEN","タグ":"TAG","タービントリップ":"TURBINE TRIP","タービン回転数":"TURBINE SPEED",
"タービン弁":"TURBINE VALVE","タービン発電機":"TURBINE GENERATOR","ブザー止":"BUZZER STOP","ボイド 高":"VOID HI","ボイド率":"VOID FRACTION",
"ポンプ 停止":"PUMP STOP","主循環ポンプ":"MAIN CIRC PUMPS","主蒸気弁":"MSV","主蒸気弁 閉":"MSV CLOSE","主蒸気弁 開":"MSV OPEN",
"低出力・キセノン蓄積 (1986年試験開始相当)":"LOW POWER / Xe BUILDUP (1986 TEST START)","保持":"HOLD",
"保護系による自動AZ (スクラム)":"AUTO AZ BY PROTECTION (SCRAM)","倍率":"RATE","停止":"STOP","起動":"START",
"全棒":"ALL RODS","全棒 平均":"ALL RODS AVG","再循環流量低":"RECIRC FLOW LO","出力 高":"POWER HI","出力が計測範囲を超えて暴走":"POWER EXCURSION BEYOND RANGE",
"分離器圧力":"SEPARATOR PRESS","分離器水位":"SEPARATOR LEVEL","分離器温度":"SEPARATOR TEMP","制御棒":"CONTROL RODS",
"原子炉出力":"REACTOR POWER","原子炉出力高 (>110%)":"REACTOR POWER HI (>110%)","反応度":"REACTIVITY","台 運転":"UNITS RUNNING",
"合計":"TOTAL","周期 T":"PERIOD T","圧力":"PRESS","圧力 高":"PRESS HI","定格":"RATED","定格運転中":"AT RATED POWER",
"崩壊熱":"DECAY HEAT","弁 ＋":"VLV +","弁 －":"VLV -","引抜":"WITHDRAW","復帰":"RESET","復水器真空":"COND VACUUM",
"循環流量":"CIRC FLOW","手動":"MANUAL","指示":"INDICATION","挿入":"INSERT","時刻":"TIME","本":"RODS",
"棒位置":"ROD POSITION","棒位置 セルシン":"ROD POSITION (SELSYN)","気水分離器圧力高":"SEPARATOR PRESS HI",
"気水分離器水位低 (見かけ)":"SEPARATOR LEVEL LO (APPARENT)","水位 低低":"LEVEL LO-LO","流量 低":"FLOW LO","温度 高":"TEMP HI",
"炉心 損傷":"CORE DAMAGE","炉心図":"CORE MAP","炉心損傷 (爆発相当):":"CORE DAMAGE (EXPLOSION LEVEL):","熱出力":"THERMAL POWER",
"燃料温度":"FUEL TEMP","燃料温度/出力が損傷域に到達":"FUEL TEMP / POWER REACHED DAMAGE REGION","燃料温度高":"FUEL TEMP HI",
"状態":"STATUS","発電機出力":"GENERATOR OUTPUT","確認":"ACK","給水":"FEED","給水流量":"FEED FLOW","自動":"AUTO","補助":"AUX",
"記録計":"RECORDER","試験":"TEST","警報":"ALARM","警報履歴":"ALARM HISTORY","負荷設定":"LOAD SETPOINT","送電指令":"DISPATCH",
"運転余裕反応度":"OPERATIONAL REACTIVITY MARGIN","閉":"CLOSE","開":"OPEN","電気出力":"ELEC OUTPUT","駆動温度":"DRIVE TEMP",
"制御棒 自動制御 ON":"ROD AUTO CTRL ON",
"21-03 熱出力":"21-03 THERMAL POWER","21-05 電気出力":"21-05 ELEC OUTPUT","23-11 分離器圧力":"23-11 SEPARATOR PRESS",
"23-14 分離器水位":"23-14 SEPARATOR LEVEL","25-02 循環流量":"25-02 CIRC FLOW","27-08 燃料温度":"27-08 FUEL TEMP","初期条件 IC-01（定格）を読み込みました":"INITIAL CONDITION IC-01 (RATED) LOADED",
"蒸気流量":"STEAM FLOW","設備詳細を閉じる":"Close equipment detail","DS-1〜4 共通値":"DS-1–4 Shared"};
const I18N_RE=[[/^MCP-(\d) トリップ（手動）$/,"MCP-$1 TRIP (MANUAL)"],[/^給水ポンプ FWP-(\d) 起動$/,"FWP-$1 START"],[/^負荷設定 ([\d,]+) MW$/,"LOAD SETPOINT $1 MW"],[/^(DS-\d)（DS-1〜4 共通値）$/,"$1 (DS-1–4 Shared)"]];
const I18N_BIDIR=true;
const I18N_REV={}; for(const k in I18N) I18N_REV[I18N[k]]=k;
Object.assign(I18N_REV,{"OVERVIEW":"主盤面","SCHEMATIC":"系統図","REACTOR":"原子炉","POWER":"出力","CORE":"炉心","PUMPS":"ポンプ","GRID":"系統","ALARM LIST":"警報リスト","EVENT LOG":"イベントログ","NO ALARM":"警報なし","NO ALARMS":"警報なし","MAN":"手動","LEVEL":"水位","TEMP":"温度","FLOW":"流量","SPEED":"回転数","VALVE":"弁","ON":"入","OFF":"切",
"PULL":"引抜","RETURN":"復帰","TRIP":"トリップ","DISCH":"吐出","SUCT":"吸込","MODE":"モード","GEN":"発電",
"MAIN CONSOLE — UNIT 4":"主盤 — 4号機","TURBINE CONTROL":"タービン制御","ELECTRICAL":"電気系","ALARMS":"警報",
"FEEDWATER PUMPS":"給水ポンプ","LOOP 1 — RECIRCULATION PUMPS":"ループ1 — 再循環ポンプ","LOOP 2 — RECIRCULATION PUMPS":"ループ2 — 再循環ポンプ",
"OVERVIEW SCHEMATIC":"概要図","STEAM DRUM FLOWS":"蒸気ドラム流量","ABSORBER ROD CONTROL":"制御棒操作",
"NEUTRON FLUX %FP":"中性子束 %FP","THERMAL POWER MWt":"熱出力 MWt","REACTIVITY pcm":"反応度 pcm","ROD POS %":"棒位置 %",
"ORM RODS":"ORM 本","GRP A POS %":"A群 棒位置 %","GRP B POS %":"B群 棒位置 %","CPS RODS":"CPS 棒数",
"DRUM PRESS kPa":"ドラム圧力 kPa","DRUM LEVEL cm":"ドラム水位 cm","STEAM kg/s":"蒸気 kg/s","FEED kg/s":"給水 kg/s",
"CIRC FLOW %":"循環流量 %","FLOW %":"流量 %","GOV VALVE %":"ガバナ弁 %","GEN MW":"発電機 MW","FREQ Hz":"周波数 Hz",
"SPEED rpm":"回転数 rpm","CTRL VALVE %":"調節弁 %","GEN kV":"発電機 kV","DEMAND MWe":"指令 MWe",
"AUTO: OFF":"自動: 切","VALVE -":"弁 －","VALVE +":"弁 ＋","VALVE −":"弁 －","RUN":"運転","SUM":"合計",
"STEAM FLOW":"蒸気流量","Close equipment detail":"設備詳細を閉じる"});
let LANG="ja"; try{ LANG=localStorage.getItem("pps-lang")||"ja"; }catch(e){}
const _orig=new WeakMap(), _self=new WeakMap(), _attrOrig=new WeakMap();
function _norm(s){return s.replace(/\s+/g," ").trim();}
function _render(orig){
  const core=_norm(orig); if(!core) return orig;
  let rep=null;
  if(LANG==="en"){ rep=I18N[core]; if(rep==null){ for(const [re,tpl] of I18N_RE){ if(re.test(core)){ rep=core.replace(re,tpl); break; } } } }
  else if(I18N_BIDIR){ rep=I18N_REV[core]; }
  if(rep==null||rep===core) return orig;
  const m=orig.match(/^(\s*)[\s\S]*?(\s*)$/); return (m?m[1]:"")+rep+(m?m[2]:"");
}
function _trNode(n){
  if(!_orig.has(n)) _orig.set(n,n.nodeValue);
  const out=_render(_orig.get(n));
  if(out!==n.nodeValue){ _self.set(n,out); n.nodeValue=out; }
}
function _trAttrs(el){
  if(!el||el.nodeType!==1) return;
  if(el.closest&&el.closest("[data-nolang]")) return;
  ["title","aria-label"].forEach(attr=>{
    if(!el.hasAttribute(attr)) return;
    let map=_attrOrig.get(el);
    if(!map){ map={}; _attrOrig.set(el,map); }
    if(!(attr in map)) map[attr]=el.getAttribute(attr);
    const out=_render(map[attr]);
    if(out!==el.getAttribute(attr)) el.setAttribute(attr,out);
  });
}
function _walk(root){
  if(!root) return;
  if(root.nodeType===1){
    _trAttrs(root);
    root.querySelectorAll("[title],[aria-label]").forEach(_trAttrs);
  }
  const tw=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode(n){
    const p=n.parentElement; if(!p) return NodeFilter.FILTER_REJECT;
    if(p.tagName==="SCRIPT"||p.tagName==="STYLE") return NodeFilter.FILTER_REJECT;
    if(p.closest&&p.closest("[data-nolang]")) return NodeFilter.FILTER_REJECT;
    return NodeFilter.FILTER_ACCEPT;}});
  const ns=[]; while(tw.nextNode()) ns.push(tw.currentNode); ns.forEach(_trNode);
}
const _titleOrig=document.title;
function applyLang(l){
  LANG=l; try{ localStorage.setItem("pps-lang",l); }catch(e){}
  document.documentElement.lang=(l==="en"?"en":"ja");
  document.title=_render(_titleOrig);
  _walk(document.body);
  document.querySelectorAll(".langbtn").forEach(b=>b.classList.toggle("on",b.dataset.lang===l));
}
new MutationObserver(ms=>{
  for(const m of ms){
    if(m.type==="characterData"){
      const n=m.target;
      if(_self.get(n)===n.nodeValue){ _self.delete(n); continue; }
      _orig.set(n,n.nodeValue); _trNode(n);
    }else if(m.type==="childList"){
      m.addedNodes.forEach(n=>{
        if(n.nodeType===3){ _orig.set(n,n.nodeValue); _trNode(n); }
        else if(n.nodeType===1) _walk(n);
      });
    }
  }
}).observe(document.body,{subtree:true,childList:true,characterData:true});
(function(){
  document.querySelectorAll(".langbtn").forEach(b=>b.addEventListener("click",()=>applyLang(b.dataset.lang)));
  applyLang(LANG);
})();
