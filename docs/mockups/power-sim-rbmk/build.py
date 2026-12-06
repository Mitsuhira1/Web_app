# 見本を作る: 本物の rbmk.html を写し、増やす画面を差し込む
import re,os
here=os.path.dirname(os.path.abspath(__file__))
src=open(os.path.join(here,'../../../web/power-sim/rbmk.html'),encoding='utf-8').read()
parts=open(os.path.join(here,'parts.html'),encoding='utf-8').read()
P='../../../web/power-sim/'
s=re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>\n','',src)
s=s.replace('href="css/','href="'+P+'css/').replace('src="js/','src="'+P+'js/')
s=s.replace('</head>','<link rel="stylesheet" href="mock.css">\n</head>')
def rep(a,b):
    global s
    assert s.count(a)==1,a[:60]; s=s.replace(a,b)
# 上の帯: 保存・読込
rep('<button id="gearBtn"','<button id="mkSaveBtn">保存・読込</button>\n    <button id="gearBtn"')
# タブ
rep('<button data-view="diagram" id="tabDiagram">','<button data-mk="mk-fuel">炉心・燃料</button><button data-mk="mk-feed">給水・復水</button><button data-mk="mk-turb">タービン・復水器</button>\n    <button data-view="diagram" id="tabDiagram">')
rep('<button data-view="aux" id="tabAux">補助</button>','<button data-view="aux" id="tabAux" style="display:none">補助</button><button data-mk="mk-maint">記録・保守</button>')
# 主盤面: SKALA に燃焼度・LOG N
rep('<span class="lab">CPS冷却水</span><span class="dig">42 <span class="unit">℃</span></span><span class="lab">周期 T</span><span class="dig" data-bind="period">∞ s</span></div>',
    '<span class="lab">CPS冷却水</span><span class="dig">42 <span class="unit">℃</span></span><span class="lab">周期 T</span><span class="dig" data-bind="period">∞ s</span></div><div class="kv"><span class="lab">燃焼度</span><span class="dig">11.2 <span class="unit">MWd/kg</span></span><span class="lab">LOG N</span><span class="dig">-0.12</span></div>')
# 制御棒: 出力設定
rep('<button data-act="feed-minus">－</button><button data-act="feed-plus">＋</button>\n          </div>',
    '<button data-act="feed-minus">－</button><button data-act="feed-plus">＋</button>\n          </div>\n          <div class="brow" style="display:flex;gap:4px;margin-top:4px;align-items:center"><span class="lab">出力設定 <span class="tagplate">33-01</span></span><button style="flex:none;width:34px">－</button><span class="dig" style="min-width:96px">75.0 <span class="unit">%</span></span><button style="flex:none;width:34px">＋</button><span class="lab" style="margin-left:6px">熱出力補正</span><button class="on" style="flex:none;width:40px">入</button></div>')
# タービン: 回転数・遮断器
rep('<span class="dig" id="msivVal">開</span></div>',
    '<span class="dig" id="msivVal">開</span></div>\n          <div class="kv" style="margin-top:2px"><span class="lab">回転数</span><span class="dig" style="min-width:96px">3000 <span class="unit">rpm</span></span><span class="lab">真空</span><span class="dig" style="min-width:86px">96 <span class="unit">kPa</span></span><span class="lab">遮断器</span><span><i class="lamp gn"></i> <span class="lab">投入</span></span></div>')
# ECCS
ecc='''
        <div class="panel" style="flex:1">
          <div class="pttl">ECCS <span class="tagplate">61-01</span><span style="margin-left:auto" class="lab">注入</span><span class="dig" style="min-width:96px">0 <span class="unit">t/h</span></span></div>
          <div class="eccrow"><span class="pn">電動 P-1</span><i class="lamp"></i><button>起動</button><button>停止</button><span class="dig">0 <span class="unit">t/h</span></span></div>
          <div class="eccrow"><span class="pn">電動 P-2</span><i class="lamp"></i><button>起動</button><button>停止</button><span class="dig">0 <span class="unit">t/h</span></span></div>
          <div class="eccrow"><span class="pn">ディーゼル</span><i class="lamp"></i><button>起動</button><button>停止</button><span class="dig">0 <span class="unit">rpm</span></span></div>
          <div class="eccrow"><span class="pn">注入弁</span><button class="on">自動</button><button>開</button><button>閉</button><span class="dig">0 <span class="unit">%</span></span></div>
        </div>'''
rep('''            <button data-act="az-reset" id="azResetBtnC" style="flex:1" disabled>復帰</button>
          </div>
        </div>''','''            <button data-act="az-reset" id="azResetBtnC" style="flex:1" disabled>復帰</button>
          </div>
        </div>'''+ecc)
# 画面を差し込む
sec,modal=parts.split('<!--SAVE-->')
rep('    <!-- ================= SETTINGS ================= -->',sec+'\n    <!-- ================= SETTINGS ================= -->')
rep('<div id="app">','<div id="app" style="position:relative">')
rep('  <div id="almStrip">',modal+'\n  <div id="almStrip">')
s=s.replace('</body>','<script src="mock.js"></script>\n</body>')
open(os.path.join(here,'index.html'),'w',encoding='utf-8').write(s)
print('ok')
