/* ===== 表示言語切替 (日本語 / English) ===== */
const I18N={
"メニュー":"MENU","◀ メニュー":"◀ MENU","模擬速度":"SIM RATE","マルチ":"MULTI","⚙ 設定":"⚙ SETTINGS","プラント":"PLANT","汽力":"STEAM","水力":"HYDRO","設定":"SETTINGS","表示言語":"LANGUAGE","1号機 RBMK-1000":"UNIT 1 RBMK-1000",
"初期条件":"INITIAL CONDITION",
"IC-01 定格":"IC-01 RATED","IC-02 低出力":"IC-02 LOW POWER","IC-03 高温待機":"IC-03 HOT STBY","IC-04 冷態停止":"IC-04 COLD STOP","系統図":"SYSTEM DIAGRAM","系統図タブを開く":"OPEN DIAGRAM TAB",
"主操作盤":"MAIN CONTROL","記録・警報":"TREND / ALARMS","トラブル":"TROUBLE",
"AZ リセット":"AZ RESET","AZ-5 作動":"AZ-5 ACTUATE","AZ-5 保護系":"AZ-5 PROTECTION","AZ-5 手動操作: 全制御棒挿入を開始":"AZ-5 MANUAL: ALL ROD INSERTION STARTED","AZ-5 作動（手動）":"AZ-5 ACTUATED (MANUAL)",
"A群":"GROUP A","B群":"GROUP B","BWR (拡張予定)":"BWR (PLANNED)","PWR (拡張予定)":"PWR (PLANNED)",
"CPS冷却水":"CPS COOLING WATER","DSP-601 送電指令":"DSP-601 DISPATCH","LIC-210 分離器水位":"LIC-210 SEPARATOR LEVEL",
"MCP-101 主循環ポンプ":"MCP-101 MAIN CIRC PUMP","SIC-501 制御棒位置":"SIC-501 ROD POSITION",
"MSIV 閉":"MSIV CLOSE","MSIV 開":"MSIV OPEN","ORM 低":"ORM LO","ORM低下: 運転反応度余裕が15本相当未満":"ORM LOW: OPERATIONAL REACTIVITY MARGIN < 15 RODS",
"TG 停止":"TG STOP","TG 復帰":"TG RESET","TG復帰":"TG RESET","Xe 蓄積":"Xe BUILDUP","キセノン135":"XENON-135","キセノン蓄積高":"XENON BUILDUP HI",
"カバー 閉":"COVER CLOSE","カバー 開":"COVER OPEN","カバー":"COVER","タグ":"TAG","タービントリップ":"TURBINE TRIP","タービン回転数":"TURBINE SPEED",
"タービン弁":"TURBINE VALVE","タービン発電機":"TURBINE GENERATOR","ブザー止":"MUTE","ボイド 高":"VOID HI","ボイド率":"VOID FRACTION",
"ポンプ 停止":"PUMP STOP","主循環ポンプ":"MAIN CIRC PUMPS","主蒸気弁":"MSV","主蒸気弁 閉":"MSV CLOSE","主蒸気弁 開":"MSV OPEN",
"低出力・キセノン蓄積 (1986年試験開始相当)":"LOW POWER / Xe BUILDUP (1986 TEST START)","保持":"HOLD",
"保護系による自動AZ (スクラム)":"AUTO AZ BY PROTECTION (SCRAM)","倍率":"RATE","停止":"STOP","起動":"START",
"全棒":"ALL RODS","全棒 平均":"ALL RODS AVG","再循環流量低":"RECIRC FLOW LO","出力 高":"POWER HI","出力が計測範囲を超えて暴走":"POWER EXCURSION BEYOND RANGE",
"分離器圧力":"SEPARATOR PRESS","分離器水位":"SEPARATOR LEVEL","分離器温度":"SEPARATOR TEMP","制御棒":"CONTROL RODS",
"原子炉出力":"REACTOR POWER","原子炉出力高 (>110%)":"REACTOR POWER HI (>110%)","反応度":"REACTIVITY","台 運転":"UNITS RUNNING",
"合計":"TOTAL","周期 T":"PERIOD T","圧力":"PRESS","圧力 高":"PRESS HI","定格":"RATED","定格運転中":"AT RATED POWER",
"崩壊熱":"DECAY HEAT","過トルク":"OVERTORQUE","現場員":"FIELD CREW","出動":"SEND","空気圧縮機":"AIR COMPRESSORS","弁 ＋":"VLV +","弁 －":"VLV -","引抜":"WITHDRAW","復帰":"RESET","復水器真空":"COND VACUUM",
"循環流量":"CIRC FLOW","手動":"MANUAL","指示":"INDICATION","挿入":"INSERT","時刻":"TIME","本":"RODS",
"棒位置":"ROD POSITION","棒位置 セルシン":"ROD POSITION (SELSYN)","気水分離器圧力高":"SEPARATOR PRESS HI",
"気水分離器水位低 (見かけ)":"SEPARATOR LEVEL LO (APPARENT)","水位 低低":"LEVEL LO-LO","流量 低":"FLOW LO","温度 高":"TEMP HI",
"炉心 損傷":"CORE DAMAGE","炉心図":"CORE MAP","炉心損傷 (爆発相当):":"CORE DAMAGE (EXPLOSION LEVEL):","熱出力":"THERMAL POWER",
"燃料温度":"FUEL TEMP","燃料温度/出力が損傷域に到達":"FUEL TEMP / POWER REACHED DAMAGE REGION","燃料温度高":"FUEL TEMP HI",
"状態":"STATUS","発電機出力":"GENERATOR OUTPUT","確認":"ACK","給水":"FEED","給水流量":"FEED FLOW","自動":"AUTO","補助":"AUX",
"記録計":"RECORDER","試験":"TEST","警報":"ALARM","警報履歴":"ALARM HISTORY","負荷設定":"LOAD SETPOINT","送電指令":"DISPATCH",
"運転余裕反応度":"OPERATIONAL REACTIVITY MARGIN","閉":"SHUT","開":"OPEN","電気出力":"ELEC OUTPUT","駆動温度":"DRIVE TEMP",
"制御棒 自動制御 ON":"ROD AUTO CTRL ON",
"21-03 熱出力":"21-03 THERMAL POWER","21-05 電気出力":"21-05 ELEC OUTPUT","23-11 分離器圧力":"23-11 SEPARATOR PRESS",
"23-14 分離器水位":"23-14 SEPARATOR LEVEL","25-02 循環流量":"25-02 CIRC FLOW","27-08 燃料温度":"27-08 FUEL TEMP","初期条件 IC-01（定格）を読み込みました":"INITIAL CONDITION IC-01 (RATED) LOADED",
"蒸気流量":"STEAM FLOW","設備詳細を閉じる":"Close equipment detail","DS-1〜4 共通値":"DS-1–4 Shared"};
const I18N_RE=[[/^MCP-(\d) トリップ（手動）$/,"MCP-$1 TRIP (MANUAL)"],[/^給水ポンプ FWP-(\d) 起動$/,"FWP-$1 START"],[/^負荷設定 ([\d,]+) MW$/,"LOAD SETPOINT $1 MW"],[/^(DS-\d)（DS-1〜4 共通値）$/,"$1 (DS-1–4 Shared)"]];
const I18N_BIDIR=true;
Object.assign(I18N,{"保存・読込":"SAVE / LOAD","炉心・燃料":"CORE / FUEL","給水・復水":"FEED / CONDENSATE","タービン・復水器":"TURBINE / CONDENSER","記録・保守":"RECORDS / MAINT","燃焼度":"BURNUP","出力設定":"POWER SET","熱出力補正":"TH CORR","入":"ON","切":"OFF","回転数":"SPEED","真空":"VACUUM","遮断器":"BREAKER","開放":"OPEN","投入":"CLOSE","注入":"INJECTION","電動 P-1":"MOTOR P-1","電動 P-2":"MOTOR P-2","ディーゼル":"DIESEL","注入弁":"INJ V","炉心 燃料チャンネル":"FUEL CHANNELS","空":"EMPTY","新燃料":"NEW FUEL","集合体":"ASSY","測定子":"PROBE","使用済み":"SPENT","使用 済み":"SPENT","燃料監視":"FUEL MONITOR","チャンネル":"CHANNEL","残り反応度":"REACTIVITY LEFT","チャンネル出力":"CHANNEL POWER","出口温度":"OUTLET TEMP","流量":"FLOW","燃料交換機":"REFUELING MACHINE","待機":"IDLE","接続":"LINK","抜取":"PULL","装荷":"LOAD FUEL","離脱":"OFF","機内":"IN MACHINE","炉全体":"WHOLE CORE","平均燃焼度":"AVG BURNUP","燃焼度 余裕":"BURNUP MARGIN","燃焼度 反応度":"BURNUP REACT","交換 回数":"REFUELED","体":"PCS","13-24 出力分布 偏り":"13-24 PEAKING","出力調整":"POWER REGULATION","自動 SCRAM":"AUTO SCRAM","中性子束":"NEUTRON FLUX","中性子束変化率":"FLUX RATE","停止時冷却":"SHUTDOWN COOLING","ポンプ":"PUMP","入口弁":"INLET V","出口弁":"OUTLET V","ループ 1":"LOOP 1","ループ 2":"LOOP 2","流量 1":"FLOW 1","流量 2":"FLOW 2","冷却材温度":"COOLANT TEMP","燃料 最高":"FUEL MAX","炉ドレン":"REACTOR DRAIN","弁":"VALVE","復水貯蔵タンク":"CONDENSATE STORAGE","41-02 タンク A":"41-02 TANK A","41-03 タンク B":"41-03 TANK B","補給 1":"MAKEUP 1","補給 2":"MAKEUP 2","ホットウェル":"HOTWELL","42-02 水位":"42-02 LEVEL","補給弁":"MAKEUP V","復水ポンプ":"CONDENSATE PUMPS","復水流量":"COND FLOW","復水浄化":"POLISHERS","脱塩器 A":"POLISHER A","脱塩器 B":"POLISHER B","使用":"IN SVC","再生":"REGEN","導電率":"CONDUCTIVITY","脱気器":"DEAERATOR","44-02 水位":"44-02 LEVEL","44-03 圧力":"44-03 PRESS","水位調整弁":"LEVEL VALVE","加熱蒸気":"HEATING STEAM","給水ポンプ":"FEED PUMPS","分離器 水位制御":"SEPARATOR LEVEL CTRL","制御":"CONTROL","1 要素":"1-ELEM","3 要素":"3-ELEM","起動弁":"STARTUP V","主弁":"MAIN V","水位設定":"LEVEL SET","給水弁":"FEED VALVE","主循環ポンプ 弁":"MCP VALVES","タービン補機":"TURBINE AUX","潤滑油":"LUBE OIL","制御油":"CONTROL OIL","ドレン":"DRAINS","グランド蒸気":"GLAND STEAM","所内蒸気":"AUX STEAM","所内蒸気が来ていない":"NO AUX STEAM","ターニング":"TURNING GEAR","振動・伸び差":"VIBRATION / EXPANSION","52-22 振動":"52-22 VIBRATION","52-23 伸び差":"52-23 DIFF EXP","52-24 軸受温度":"52-24 BEARING","52-25 車室温度":"52-25 CASING","昇速制御":"SPEED CONTROL","目標":"TARGET","保持回転数":"HOLD SPEED","昇速率":"RAMP RATE","遅":"SLOW","中":"MED","速":"FAST","圧力設定":"PRESS SET","弁開度":"VALVE POS","発電機":"GENERATOR","同期検定器":"SYNCHROSCOPE","系統":"GRID","電圧":"VOLTAGE","出力":"OUTPUT","復水器":"CONDENSER","55-02 真空":"55-02 VACUUM","循環水 1":"CIRC WATER 1","循環水 2":"CIRC WATER 2","真空ポンプ":"VACUUM PUMP","真空破壊弁":"VACUUM BREAKER","主蒸気ダンプ":"STEAM DUMP","開度":"POSITION","55-12 ダンプ流量":"55-12 DUMP FLOW","現場報告":"FIELD REPORTS","機器":"EQUIPMENT","修理・交換":"REPAIR / REPLACE","収支":"BUDGET","売電":"SALES","使用済み燃料 保管":"SPENT FUEL STORAGE","修理":"REPAIRS","浄化 再生・補給水":"REGEN / MAKEUP WATER","残高":"BALANCE","HEPA フィルタ":"HEPA FILTER","62-02 差圧":"62-02 DIFF PRESS","62-03 排気 放射線":"62-03 STACK RAD","排気 ダンパ":"EXH. DAMPER","燃料の減り":"FUEL BURNUP","進む":"RUN","止める":"FREEZE","故障":"FAILURE","起きる":"ENABLED","起きない":"DISABLED","番号":"NO.","保存した日時":"SAVED AT","模擬時刻":"SIM TIME","ファイルに書き出す":"EXPORT FILE","ファイルから読む":"IMPORT FILE","作業 依頼":"WORK REQ","作業":"WORK","依頼":"REQ","取替":"SWAP","フィルタ":"FILTER","復水器 真空":"CONDENSER VACUUM","脱気器 水位":"DEAERATOR LEVEL","修理中":"REPAIRING","復旧":"RESTORED","復水器 破裂板":"RUPTURE DISK","空気抽出器":"AIR EJECTOR","停止時冷却 熱交換器 1":"SDC HX 1","停止時冷却 熱交換器 2":"SDC HX 2","復水器 細管":"CONDENSER TUBES","ECCS ディーゼル":"ECCS DIESEL","燃料チャンネル 破損":"FUEL CHANNEL BREACH","軸受 過熱":"BEARING HOT","モーター 故障":"MOTOR FAILURE","軸封 漏れ":"SEAL LEAK","漏れ":"LEAK","目詰まり":"CLOGGED","起動 不能":"WON'T START","キャビテーション":"CAVITATION","熱衝撃":"THERMAL SHOCK","燃焼度 上限 超え":"BURNUP LIMIT EXCEEDED","交換":"REPLACE","直らなかった":"NOT FIXED","空き":"FREE","保存":"SAVE","読込":"LOAD","消す":"DELETE","巻き戻し":"BACKTRACK","戻る":"GO BACK","カバーガス":"COVER GAS","He 割合":"He FRACTION","He 調整":"He ADJUST","純水製造":"DEMINERALIZED WATER","40-02 純水タンク":"40-02 DM WATER TANK","40-03 樹脂 残り":"40-03 RESIN LEFT","40-04 導電率":"40-04 CONDUCTIVITY","製造":"PRODUCE","純水タンク 低":"DM WATER TANK LOW","純水 導電率 高":"DM WATER CONDUCTIVITY HIGH","樹脂が尽きている":"RESIN EXHAUSTED","純水製造 樹脂 再生 完了":"DM WATER RESIN REGENERATED","純水製造 停止 (樹脂 寿命)":"DM WATER PLANT STOPPED (RESIN EXHAUSTED)","63-02 黒鉛 温度":"63-02 GRAPHITE TEMP","63-03 湿分":"63-03 MOISTURE","循環機":"CIRCULATOR","カバーガス 循環機":"COVER GAS CIRCULATOR","黒鉛 温度 高":"GRAPHITE TEMP HIGH","カバーガス 湿分 高":"COVER GAS MOISTURE HIGH","破損 (黒鉛 過熱)":"BREACH (GRAPHITE OVERHEAT)","潤滑油が止まっている":"LUBE OIL IS OFF","制御油が止まっている":"CONTROL OIL IS OFF","入口弁が閉まっている":"INLET VALVE IS CLOSED","出口弁を閉めてから起動する":"CLOSE THE OUTLET VALVE BEFORE STARTING","ホットウェルの水位が低い":"HOTWELL LEVEL TOO LOW","脱気器の水位が低い":"DEAERATOR LEVEL TOO LOW","励磁電流":"FIELD CURRENT","水素 圧力":"H2 PRESS","固定子冷却水":"STAT COOL","励磁":"EXCITATION","下げ":"DOWN","上げ":"UP","排気 温度":"EXHAUST TEMP","バイパス弁":"BYPASS VLV","ディーゼル 速度設定":"DG SPEED SET","設定値":"SETPOINT","同期検定器が切":"SYNCHROSCOPE OFF","励磁 高":"EXCITATION HIGH","励磁 低":"EXCITATION LOW","HEPA バイパス 開":"HEPA BYPASS OPEN","熱出力 20% 超では給水起動弁へ戻せない":"STARTUP FEED VALVE BLOCKED ABOVE 20% THERMAL","熱出力 20% 超ではタービン起動弁へ戻せない":"STARTUP TURBINE VALVE BLOCKED ABOVE 20% THERMAL","分離器圧力が 6.0 MPa に達していない":"SEPARATOR PRESSURE BELOW 6.0 MPa","発電機が並列していない":"GENERATOR NOT SYNCHRONIZED","発電機出力が 80 MW に達していない":"GENERATOR OUTPUT BELOW 80 MW","復水器の真空が低い":"CONDENSER VACUUM TOO LOW","ターニングが止まっている":"TURNING GEAR IS OFF","復水ポンプが止まっている":"CONDENSATE PUMP IS OFF","車室の温まりが足りない":"CASING NOT WARM ENOUGH","伸び差が大きい":"DIFF EXPANSION TOO HIGH","ECCS ディーゼルは故障中":"ECCS DIESEL FAILED","回っている間は止められない":"CANNOT STOP WHILE ROTATING","回転数が高い":"SPEED TOO HIGH","タービンが止まっている":"TURBINE IS TRIPPED","発電機は故障中":"GENERATOR FAILED","回転数が低い":"SPEED TOO LOW","空気抽出器は故障中":"AIR EJECTOR FAILED","接続していない":"NOT CONNECTED","このチャンネルは空":"CHANNEL IS EMPTY","先に抜き取る":"EXTRACT FIRST","作業中":"BUSY","再生中":"REGENERATING","燃料交換機は使用中":"REFUELING MACHINE BUSY","故障していない":"NOT FAILED","原子炉を止めて圧力を下げてから":"SHUT DOWN AND DEPRESSURIZE FIRST","ゲストは保存・読込できない":"GUESTS CANNOT SAVE OR LOAD","保存できなかった":"SAVE FAILED","読み込めなかった":"LOAD FAILED","ホットウェル 水位 低":"HOTWELL LEVEL LOW","ホットウェル 水位 高":"HOTWELL LEVEL HIGH","脱気器 水位 低":"DEAERATOR LEVEL LOW","復水貯蔵タンク 低":"CST LOW","真空 低":"VACUUM LOW","振動 大":"VIBRATION HIGH","伸び差 大":"DIFF EXP HIGH","軸受 温度 高":"BEARING TEMP HIGH","導電率 高":"CONDUCTIVITY HIGH","HEPA 差圧 高":"HEPA DP HIGH","放射線 高":"RADIATION HIGH","ECCS 注入":"ECCS INJECTING","脱気器 水位 高":"DEAERATOR LEVEL HIGH 1","脱気器 水位 高高":"DEAERATOR LEVEL HIGH 2","脱気器 水位 高高高":"DEAERATOR LEVEL HIGH 3","分離器 水位 高":"SEPARATOR LEVEL HIGH 1","分離器 水位 高高":"SEPARATOR LEVEL HIGH 2","分離器 水位 高高高":"SEPARATOR LEVEL HIGH 3","分離器 水位 低":"SEPARATOR LEVEL LOW 1","分離器 水位 低低低":"SEPARATOR LEVEL LOW 3","放射線 高高":"RADIATION HIGH 2","放射線 高高高":"RADIATION HIGH 3","ECCS 自動 でない":"ECCS NOT AUTO","出力分布 偏り":"POWER PEAKING","燃焼度 上限":"BURNUP LIMIT","立場":"ROLE","ロール":"ROLE","配管操作":"PIPING"});
/* 所内電源・主循環ポンプの振動・配管と制御棒の修理(2026-12-23) */
/* 系統ごとにまとめた警報の窓(2026-12-26) */
Object.assign(I18N,{"脱気器 ベント弁":"DA VENT V","分離器 水位":"SEP LEVEL","給水 脱気器":"FEED DEAER","復水器 異常":"COND TROUBLE","水質 純水":"WATER QUALITY","主蒸気管 異常":"STM LINE","タービン 異常":"TURB TROUBLE","発電機 励磁":"GEN EXCIT","ECCS 作動":"ECCS ACT","黒鉛 ガス":"GRAPH GAS","排気 HEPA":"EXH HEPA","燃料 監視":"FUEL MONITOR","弁 故障":"VALVE FAULT","機器 故障":"EQUIP FAULT"});
Object.assign(I18N,{"局所出力 高":"LOCAL HIGH","ポンプ振動 高":"PUMP VIBR","所内電源 喪失":"STN PWR LOSS","所内電源":"STATION PWR","受電":"LIVE","炉心入口":"CORE INLET","主循環ポンプ 振動 高":"MCP VIBRATION HIGH","全交流電源 喪失":"LOSS OF ALL AC",
"所内電源 受電":"STATION POWER RESTORED","所内電源 全交流電源 喪失":"STATION PWR: LOSS OF ALL AC","所内電源が来ていない":"NO STATION POWER","冷却材・主蒸気 配管":"COOLANT / STEAM PIPING","制御棒 駆動装置":"ROD DRIVE","漏えい":"LEAKING","固着":"JAMMED"});
I18N_RE.push([/^P-(\d) 起動不可: 所内電源が来ていない$/,"MCP-$1 CANNOT START: NO STATION POWER"]);
/* インターロック 65-01(2026-12-11) */
Object.assign(I18N,{"除外":"BYPASS","タービン 軸受":"TURBINE BEARING","ターニング装置":"TURNING GEAR","焼損 (軸受 温度 高)":"BURNT (BEARING TEMP HIGH)","破損 (回転中に投入)":"DAMAGED (ENGAGED WHILE ROTATING)","破裂 (排気 圧力 高)":"RUPTURED (EXHAUST PRESS HIGH)","キャビテーション (分離器 水位 低)":"CAVITATION (SEP. LEVEL LOW)"});
I18N_RE.push([/^インターロック (.+) 除外$/,"INTERLOCK $1 BYPASSED"],[/^インターロック (.+) 使用$/,"INTERLOCK $1 IN SERVICE"],[/^P-(\d) 起動 阻止 \(分離器 水位 低\)$/,"MCP-$1 START BLOCKED (SEP. LEVEL LOW)"]);
I18N_RE.push([/^(.+) は故障中$/,"$1 FAILED"],[/^熱交換器 (\d) は故障中$/,"SDC HX $1 FAILED"],[/^循環水 (\d)$/,"CIRC WATER $1"],[/^補給 (\d)$/,"MAKEUP $1"]);
Object.assign(I18N,{"ドレン弁":"DRAIN VALVE","タービン":"TURBINE","ホットウェル 水位":"HOTWELL LEVEL","補給弁 開度":"MAKEUP V POS","水位調整弁 開度":"LEVEL V POS","加熱蒸気弁 開度":"HEATING V POS","給水調節弁 開度":"FEED REG V POS","ダンプ弁 開度":"DUMP V POS","ダンプ圧力設定":"DUMP P SET","注入弁 開度":"INJ V POS"});
// 指示計の番号は札(.tno)に分けたので、「NN-NN 名前」の訳から名前だけの訳も作る(2026-12-08)
for(const k in I18N){const m=/^\d\d-\d\d (.+)$/.exec(k),v=/^\d\d-\d\d (.+)$/.exec(I18N[k]);if(m&&v&&!(m[1] in I18N))I18N[m[1]]=v[1];}
const I18N_REV={}; for(const k in I18N) I18N_REV[I18N[k]]=k;
for(const k in window.PPS_EN_MP||{}) if(!(k in I18N)) I18N[k]=PPS_EN_MP[k];   /* マルチプレイの窓の英語 (js/i18n-en-mp.js)。逆引き(I18N_REV)には入れない */
I18N_RE.push(...(window.PPS_EN_MP_RE||[]));
Object.assign(I18N_REV,{"OVERVIEW":"主操作盤","SCHEMATIC":"系統図","REACTOR":"原子炉","POWER":"出力","CORE":"炉心","PUMPS":"ポンプ","GRID":"系統","ALARM LIST":"警報リスト","EVENT LOG":"イベントログ","NO ALARM":"警報なし","NO ALARMS":"警報なし","MAN":"手動","LEVEL":"水位","TEMP":"温度","FLOW":"流量","SPEED":"回転数","VALVE":"弁","ON":"入","OFF":"切",
"PULL":"引抜","RETURN":"復帰","TRIP":"トリップ","DISCH":"吐出","SUCT":"吸込","MODE":"モード","GEN":"発電",
"MAIN CONSOLE — UNIT 8":"主盤 — 8号機","TURBINE CONTROL":"タービン制御","ELECTRICAL":"電気系","ALARMS":"警報",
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
  if(LANG==="en"||LANG==="ru"){ rep=I18N[core]; let tp=false; if(rep==null){ for(const [re,tpl] of I18N_RE){ if(re.test(core)){ rep=core.replace(re,LANG==="ru"?(PPS_ru(tpl)||tpl):tpl); tp=true; break; } } } if(LANG==="ru"&&!tp){ const r=PPS_ru(rep!=null?rep:core); if(r!=null) rep=r; } }
  else if(I18N_BIDIR){ rep=I18N_REV[core]; }
  if(rep==null||rep===core) return orig;
  const m=orig.match(/^(\s*)[\s\S]*?(\s*)$/); return (m?m[1]:"")+rep+(m?m[2]:"");
}
function _trNode(n){
  if(!_orig.has(n)) _orig.set(n,n.nodeValue);
  /* 同じ日本語でも欄が狭い所だけ短い言葉にしたい時は、親に data-en="…"(露は data-ru="…"、無ければ data-en を訳す)を付ける */
  const p=n.parentElement, ov=p&&p.dataset&&p.dataset.en;
  const out=(ov&&(LANG==="en"||LANG==="ru")&&_norm(_orig.get(n)))?(LANG==="ru"?(p.dataset.ru||PPS_ru(ov)||ov):ov):_render(_orig.get(n));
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
  document.documentElement.lang=l; document.documentElement.setAttribute("data-plang",l);   /* 言語属性は実態に揃える(露語は lang="ru") */
  document.title=_render(_titleOrig);
  _walk(document.body);
  document.querySelectorAll(".langbtn").forEach(b=>b.classList.toggle("on",b.dataset.lang===l));
}
/* 置き換えない字: プログラム(script・style)と data-nolang の中(後から読み込まれる script の中身を書き換えると動かなくなる) */
function _skip(n){ const p=n.parentElement; return !p||p.tagName==="SCRIPT"||p.tagName==="STYLE"||!!(p.closest&&p.closest("[data-nolang]")); }
new MutationObserver(ms=>{
  for(const m of ms){
    if(m.type==="characterData"){
      const n=m.target;
      if(_skip(n)) continue;
      if(_self.get(n)===n.nodeValue){ _self.delete(n); continue; }
      _orig.set(n,n.nodeValue); _trNode(n);
    }else if(m.type==="childList"){
      m.addedNodes.forEach(n=>{
        if(n.nodeType===3){ if(_skip(n)) return; _orig.set(n,n.nodeValue); _trNode(n); }
        else if(n.nodeType===1) _walk(n);
      });
    }
  }
}).observe(document.body,{subtree:true,childList:true,characterData:true});
/* 盤のボタンは幅を 44px の段にそろえるので、英語は短く(2026-12-07) */
Object.assign(I18N,{"下げ 0.5":"DN 0.5","上げ 0.5":"UP 0.5","下げ 5":"DN 5","上げ 5":"UP 5","引抜":"OUT","挿入":"IN","タービン発電機":"TURB GEN"}); Object.assign(I18N_REV,{"OUT":"引抜","IN":"挿入","TURB GEN":"タービン発電機"});
(function(){var m={"全棒":"ALL","中心":"CTR","A群":"GR A","B群":"GR B","手動":"MAN","負荷設定":"LOAD SET","弁 －":"TV −","弁 ＋":"TV ＋","熱出力補正":"TH CORR","駆動":"DRIVE","駆動速度":"ROD SPD","棒群":"GROUP","速度":"SPEED","微分価値":"DIFF WORTH","予測 Δρ":"PRED Δρ","中性子計":"NEUTRON MON","計数率":"COUNT RATE","中性子束":"FLUX","LOG FLUX":"LOG FLUX","周期 T":"PERIOD T","周期":"PERIOD","起動率 SUR":"SUR","倍加時間":"DBL TIME","ボイド":"VOID","燃料温度":"FUEL TEMP","冷却材温度":"COOL TEMP","黒鉛先端":"GRAPH TIP","棒位置":"ROD POS","圧力":"PRESS","高圧":"HP","低圧1":"LP1","低圧2":"LP2","低圧3":"LP3","低圧4":"LP4","湿分分離加熱器":"MOISTURE SEP REHEATER","主蒸気":"MAIN STEAM","周波数":"FREQUENCY","電力":"POWER","振動":"VIBRATION","発電機 出力":"GEN OUTPUT","CPS冷却水":"CPS COOLANT","タービン弁":"TURB VALVE","運転":"RUN","冷態停止":"COLD SD","冷態 停止":"COLD SD","高温 待機":"HOT STBY","出力 運転":"PWR OP","高温待機":"HOT STBY","出力運転":"POWER OP","燃焼計算":"BURNUP CALC","故障模擬":"MALFUNCTIONS","IC-04 冷態停止":"IC-04 COLD SD","音":"SOUND","小":"LOW","大":"HIGH","熱出力":"THERMAL PWR","21-03 熱出力":"21-03 THERMAL PWR","23-11 分離器圧力":"23-11 SEP PRESS","23-14 分離器水位":"23-14 SEP LEVEL","分離器圧力":"SEP PRESS","分離器水位":"SEP LEVEL"};Object.assign(I18N,m);Object.keys(m).forEach(function(k){if(!(m[k] in I18N_REV))I18N_REV[m[k]]=k});})();
// 核計装タブ・引抜阻止(2026-12-08 第2段階)
(function(){var m={"核計装":"NUCLEAR INSTR","炉心・核計装":"CORE / NUC INST","給水・タービン":"FEED / TURBINE","高高":"HI-HI","高":"HI","ダウン スケール":"DOWN SCALE","起動レンジ":"SOURCE RANGE","中間レンジ":"INTERMEDIATE RANGE","出力レンジ":"POWER RANGE","引抜阻止":"ROD BLOCK","SR-A 起動率":"SR-A SUR","SR-B 起動率":"SR-B SUR","IR-A 周期":"IR-A PERIOD","IR-B 周期":"IR-B PERIOD","計数時間":"COUNT TIME","計数音":"COUNT AUDIO","分周":"DIVIDER","検出器":"DETECTOR","偏差":"DEV","超過":"OVER","プラント":"PLANT","周期 短":"PERIOD SHORT","起動率 高":"SUR HIGH","中性子束 高":"FLUX HIGH","検出器 異常":"DET FAULT","検出器 故障":"DET FAIL","検出器 偏差":"DET DEV","ORM 不足":"ORM LOW","流量 不足":"FLOW LOW","引抜 阻止":"ROD BLOCK","使用レンジ":"RANGE IN USE","主循環流量":"MAIN CIRC FLOW"};Object.assign(I18N,m);Object.keys(m).forEach(function(k){if(!(m[k] in I18N_REV))I18N_REV[m[k]]=k});})();
// 物理起動・1/M(2026-12-08 第3段階)
(function(){var m={"物理起動":"PHYS STARTUP","基準":"REF","監視":"MONITOR","保持点":"HOLD PT","ECP 偏差":"ECP DEV","自動 許可":"AUTO PERMIT","ECP 基準":"ECP REF","ECP 現在":"ECP NOW","1/M 予測臨界":"1/M PRED. CRIT","保持 安定":"HOLD STABLE","局所出力":"LOCAL FLUX","局所中性子束":"LOCAL NEUTRON FLUX","局所自動制御":"LOCAL AUTO CONTROL","局所自動":"LOCAL AUTO","作動":"ACTIVE","限界":"LIMIT","局所 高":"LOCAL HIGH","径方向 偏り":"RADIAL TILT","軸方向 偏り":"AXIAL OFFSET","最大 局所":"LOCAL MAX","局所棒 I":"LOCAL ROD I","局所棒 II":"LOCAL ROD II","局所棒 III":"LOCAL ROD III","局所棒 IV":"LOCAL ROD IV","局所棒 位置":"LOCAL ROD POS","上部":"UPPER","下部":"LOWER","Xe 上部":"XE UPPER","Xe 下部":"XE LOWER"};Object.assign(I18N,m);Object.keys(m).forEach(function(k){if(!(m[k] in I18N_REV))I18N_REV[m[k]]=k});})();
Object.assign(I18N,{"系統盤":"SYSTEMS","全体監視":"MONITOR","区画":"SECTION","主循環":"MAIN CIRCULATION","主蒸気・タービン":"STEAM / TURBINE","復水・給水":"CONDENSATE / FEED","ECCS・停止時冷却":"ECCS / SHUTDOWN COOLING"});
(function(){var m={"対象:":"TARGET:","対象":"TARGET","号機:":"UNIT:","担当直:":"SHIFT:","件数:":"COUNT:","現場機器異常連絡票（運転日誌）":"FIELD EQUIPMENT TROUBLE LOG","様式 保-64-01":"FORM M-64-01","様式 保-61-01":"FORM M-61-01","第2直 保修班":"SHIFT 2 MAINT.","状態・故障内容":"STATUS / FAULT","検印":"SEAL","未対応報告なし":"NO OPEN REPORT","常時交換可":"REPLACEABLE ANYTIME","正常":"NORMAL"};Object.assign(I18N,m);Object.keys(m).forEach(function(k){if(!(m[k] in I18N_REV))I18N_REV[m[k]]=k});})();
Object.assign(I18N,{"グランド蒸気が入っていない":"GLAND STEAM IS OFF","分離器・主蒸気 安全弁":"SEPARATOR / MAIN STEAM SAFETY VALVES","水を吹いて破損 (ECCS 満水)":"DAMAGED BY WATER (ECCS OVERFILL)","過回転":"OVERSPEED","冠水 (脱気器 水位 非常 高)":"FLOODED (DEAERATOR LEVEL EMERG. HIGH)","復水 pH 低":"CONDENSATE pH LOW","補給水ポンプ 起動失敗":"MAKEUP PUMP START FAILURE","純水タンクの水位が低い":"DM WATER TANK LEVEL TOO LOW","ECCS ディーゼル 回転 高":"ECCS DIESEL SPEED HIGH"});
I18N_RE.push([/^補給水ポンプ (\d) 起動 失敗 \(純水タンク 低\)$/,"MAKEUP PUMP $1 START FAILED (DM WATER TANK LOW)"]);
(function(){
  document.querySelectorAll(".langbtn").forEach(b=>b.addEventListener("click",()=>applyLang(b.dataset.lang)));
  applyLang(LANG);
})();
