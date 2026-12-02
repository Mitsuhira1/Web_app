"""Chromium checks for the real chest-hair game and its scene/audio lifecycle.

Requires Playwright and Chromium. Start the app separately, for example:
    python3 -m http.server 8918 -d web
    python3 tools/tests/test_munage_browser.py
MUNAGE_URL, MUNAGE_ART and CHROMIUM can override the local URL, output and browser.
Only Firebase transport is replaced by the repository's memory fixture; this is
not a test of production Firebase connectivity. Synthetic local state exercises
expression/finish edge cases; online actions go through the normal game controls.
"""
from pathlib import Path
import json, os, tempfile
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[2]
BASE=os.environ.get('MUNAGE_URL','http://127.0.0.1:8918/pc-firebase/')
ART=Path(os.environ.get('MUNAGE_ART', tempfile.mkdtemp(prefix='munage-browser-')))
ART.mkdir(parents=True,exist_ok=True)
INIT="""localStorage.setItem('asobi30pc',JSON.stringify({firstDone:true}));window.hiddenTest=false;Object.defineProperty(document,'hidden',{get:()=>window.hiddenTest});"""
SYNTH="""({remaining,finish=false,consecutive=true})=>{const s=boardMatch.state; s.pressed='1'.repeat(s.n-remaining)+'0'.repeat(remaining); s.last=Math.max(0,s.n-remaining-1); s.turn=0;s.finish=finish;s.bad=finish?s.last:-1;s.loser=finish?0:-1;s.version+=consecutive?1:2;boardMatch.draw();return s.version;}"""
RECTS="""()=>{const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom}};return {viewport:[innerWidth,innerHeight],scene:box(document.querySelector('.mn-board')),buttons:[...document.querySelectorAll('.mn-btn')].map(box),overflow:document.documentElement.scrollWidth>innerWidth}}"""
class Suite:
 def __init__(self,p):
  self.errors=[];self.logs=[]
  self.b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'])
  self.ctx=self.b.new_context(viewport={'width':1440,'height':900},service_workers='block')
  self.ctx.route('**/js/net.js',lambda r:r.fulfill(path=str(ROOT/'tools/tests/firebase-memory-net.js'),content_type='text/javascript'))
  self.ctx.add_init_script(INIT)
 def page(self,name='検証'):
  pg=self.ctx.new_page();pg.on('pageerror',lambda e:self.errors.append(str(e)));pg.goto(BASE)
  pg.wait_for_function("typeof munageGame!=='undefined' && typeof mainCore!=='undefined' && gInfo('munage')")
  pg.evaluate("name=>{S.set.name=name;S.set.hover=false;S.set.cutin=false;S.set.cursor='全員';}",name)
  return pg
 def start(self,pg,n=24,reduce=False):
  pg.evaluate("({n,reduce})=>{boardMatch.reset();S.set.reduce=reduce;boardMatch.start('munage',false,{buttons:n,cpu:1,first:'player',rule:'lose',pace:'長い'})}",{'n':n,'reduce':reduce})
 def capture(self,pg,name):
  pg.screenshot(path=str(ART/f'{name}.png'))
 def note(self,**value):
  self.logs.append(value);print(json.dumps(value,ensure_ascii=False),flush=True)
 def check_layout(self,pg,w,h,n):
  pg.set_viewport_size({'width':w,'height':h});self.start(pg,n);pg.wait_for_timeout(160)
  metrics=pg.evaluate(RECTS);assert len(metrics['buttons'])==n,metrics
  assert not metrics['overflow'],metrics
  for r in [metrics['scene']]+metrics['buttons']:
   assert r['x']>=-1 and r['y']>=-1 and r['right']<=w+1 and r['bottom']<=h+1,metrics
   assert r['width']>0 and r['height']>0,metrics
  self.capture(pg,f'board-{w}-{n}')
  self.note(layout=[w,h,n],board=metrics['scene'],button_size=metrics['buttons'][0]['width'])
 def finish(self):
  assert not self.errors,self.errors
  self.note(js_errors=self.errors,artifacts=str(ART))
  (ART/'results.json').write_text(json.dumps(self.logs,ensure_ascii=False,indent=2))
  self.b.close()

class Extended(Suite):
 def wait_mood(self,pg,mood,timeout=2500):
  pg.wait_for_function('m=>document.querySelector(".mn-board")?.dataset.mood===m',arg=mood,timeout=timeout)
 def inspect_audio(self,pg):
  pg.evaluate('''()=>{window.audioStarts=[];const orig=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){audioStarts.push({time:Date.now(),duration:this.buffer?.duration});return orig.apply(this,args)};}''')
 def sound(self,pg,enabled=True):
  pg.evaluate('''async enabled=>{S.set.sound=enabled;sfx.enabled=enabled;S.set.master=100;S.set.sfxVol=100;S.set.bgSound=false;if(enabled){const c=uiCtx();await c?.resume();}}''',enabled)
 def hidden(self,pg,hidden):
  pg.evaluate('v=>{window.hiddenTest=v;document.dispatchEvent(new Event("visibilitychange"))}',hidden)
 def check_moods(self,pg):
  pg.set_viewport_size({'width':1440,'height':900});self.start(pg);self.sound(pg)
  self.wait_mood(pg,'worry')
  for remaining,mood in [(23,'worry'),(12,'restless'),(6,'scared'),(2,'panic')]:
   pg.evaluate(SYNTH,{'remaining':remaining})
   self.wait_mood(pg,'relief');self.capture(pg,'relief-'+mood)
   assert pg.locator('.mn-pop').inner_text()=='セーフ!'
   pg.wait_for_timeout(400);assert pg.locator('.mn-board').get_attribute('data-mood')=='relief'
   self.wait_mood(pg,mood);self.capture(pg,'nerve-'+mood)
   assert pg.locator('.mn-board').get_attribute('data-nerve')==mood
  self.note(expressions='safe relief holds, then worry/restless/scared/panic by remaining buttons')
 def check_audio(self,pg):
  self.start(pg);self.sound(pg)
  for event,action in [('mute','S.set.sound=false'),('master zero','S.set.master=0'),('effects zero','S.set.sfxVol=0'),('disabled','sfx.enabled=false')]:
   self.sound(pg);assert pg.evaluate('munageGame.sound.play("flight")')
   assert pg.evaluate('munageGame.sound.active')==1
   pg.evaluate('a=>{eval(a);document.dispatchEvent(new Event("input"))}',action)
   assert pg.evaluate('munageGame.sound.active')==0,event
   count=pg.evaluate('audioStarts.length');pg.wait_for_timeout(1200)
   assert pg.evaluate('audioStarts.length')==count,event
  self.sound(pg);assert pg.evaluate('munageGame.sound.play("flight")')
  pg.evaluate('async()=>await uiCtx().suspend()')
  assert pg.evaluate('munageGame.sound.active')==0
  count=pg.evaluate('audioStarts.length');pg.evaluate('async()=>await AX.resume()');pg.wait_for_timeout(1200)
  assert pg.evaluate('audioStarts.length')==count
  self.sound(pg);assert pg.evaluate('munageGame.sound.play("flight")')
  self.hidden(pg,True);assert pg.evaluate('munageGame.sound.active')==0
  count=pg.evaluate('audioStarts.length');self.hidden(pg,False);pg.wait_for_timeout(1200)
  assert pg.evaluate('audioStarts.length')==count
  assert pg.evaluate('munageGame.sound.play("flight")');pg.evaluate('munageGame.sound.stop()')
  assert pg.evaluate('munageGame.sound.active')==0
  assert pg.evaluate('munageGame.sound.play("press")');pg.wait_for_timeout(350)
  assert pg.evaluate('munageGame.sound.active')==0
  self.note(audio='mute/master/effects/disabled/suspend/hidden/explicit stop and natural end cleanly remove voices; no delayed replay')
 def loss(self,pg):
  pg.evaluate(SYNTH,{'remaining':23,'finish':True})
 def check_skip(self,pg,method):
  self.start(pg)
  pg.evaluate('window.inertBeforeTest=new Map([...document.body.children].map(n=>[n,n.inert]))')
  self.loss(pg);pg.wait_for_selector('.mn-film',state='visible',timeout=4000)
  pg.wait_for_timeout(300)
  for key in ['Shift+Tab','Shift+Tab','Tab','Tab']:
   pg.keyboard.press(key)
   assert pg.evaluate('document.activeElement?.matches(".mf-skip")')
  assert not pg.evaluate('window.__modalPaused()')
  if method=='escape':pg.keyboard.press('Escape')
  elif method=='enter':pg.keyboard.press('Enter')
  elif method.startswith('pad-'):
   pg.evaluate("()=>{PADACT.commonAction('settings');PADACT.commonAction('chat')}")
   assert pg.locator('.mn-film').count()==1 and pg.evaluate('S.screen')=='extraPlay'
   pg.evaluate('a=>PADACT.commonAction(a)',method[4:])
  else:pg.locator('.mf-skip').click()
  pg.wait_for_selector('#result:not([hidden])',timeout=2500)
  assert pg.locator('.mn-film').count()==0
  assert pg.evaluate('S.screen')=='extraPlay'
  assert pg.evaluate('[...inertBeforeTest].every(([n,v])=>!n.isConnected||n.inert===v)')
  assert not pg.evaluate('window.__modalPaused()')
  count=pg.evaluate('audioStarts.length');pg.wait_for_timeout(1200)
  assert pg.evaluate('audioStarts.length')==count
  pg.locator('#result [data-extra-mn-again]').click()
  pg.wait_for_function('!boardMatch.state.finish')
  assert pg.locator('.mn-btn:not([disabled])').count()==24
  assert pg.locator('#result').is_hidden()
  self.note(cinematic=method,result=True,restart=True,no_audio_replay=True)
 def check_hidden(self,pg):
  self.start(pg);self.loss(pg);pg.wait_for_selector('.mn-film',state='visible',timeout=4000)
  pg.wait_for_timeout(1200);self.hidden(pg,True)
  pg.wait_for_selector('#result:not([hidden])',timeout=2500)
  assert pg.locator('.mn-film').count()==0
  count=pg.evaluate('audioStarts.length');self.hidden(pg,False);pg.wait_for_timeout(1600)
  assert pg.locator('.mn-film').count()==0
  assert pg.evaluate('audioStarts.length')==count
  self.start(pg);self.hidden(pg,True);self.loss(pg)
  assert pg.locator('.mn-film').count()==0
  assert pg.locator('#result').is_visible()
  count=pg.evaluate('audioStarts.length');self.hidden(pg,False);pg.wait_for_timeout(1600)
  assert pg.evaluate('audioStarts.length')==count
  self.note(hidden='ongoing scene cancelled; already-hidden finish suppressed; no audio/animation replay')
 def check_reduce(self,pg,kind):
  pg.emulate_media(reduced_motion='reduce' if kind=='media' else 'no-preference')
  self.start(pg,reduce=kind=='setting');self.loss(pg)
  pg.wait_for_selector('#result:not([hidden])',timeout=1500)
  assert pg.locator('.mn-film').count()==0
  self.note(reduced_motion=kind,result=True)
  pg.emulate_media(reduced_motion='no-preference')
 def check_full(self,pg,w,h):
  pg.set_viewport_size({'width':w,'height':h});self.start(pg);self.loss(pg)
  pg.wait_for_selector('.mn-film',state='visible',timeout=4000)
  r=pg.locator('.mn-film').bounding_box()
  assert abs(r['x'])<1 and abs(r['y'])<1 and abs(r['width']-w)<1 and abs(r['height']-h)<1,r
  self.capture(pg,f'cinema-{w}-start')
  for name,time in [('shock',350),('fuse',1100),('impact',1800),('launch',2250),('ascent',3400),('distance',4900),('twinkle',5850),('cutin',6800)]:
   pg.wait_for_function('t=>Number(document.querySelector(".mn-film")?.dataset.time)>=t',arg=time,timeout=5000)
   if name in ['launch','ascent','distance']:
    trail=pg.evaluate('''()=>{const tail=document.querySelector('.mf-tail'),foot=document.querySelector('.mf-foot-anchor');const m=foot.ownerSVGElement.getScreenCTM().inverse().multiply(foot.getScreenCTM()),p=new DOMPoint(0,154).matrixTransform(m);return {opacity:+tail.getAttribute('opacity'),dx:Math.abs(p.x- +tail.dataset.anchorX),dy:Math.abs(p.y- +tail.dataset.anchorY)}}''')
    assert trail['opacity']>.5 and trail['dx']<.1 and trail['dy']<.1,trail
   self.capture(pg,f'cinema-{w}-{name}')
  pg.wait_for_selector('#result:not([hidden])',timeout=20000)
  assert pg.locator('.mn-film').count()==0
  assert 'あなたの負け' in pg.locator('#result').inner_text()
  self.capture(pg,f'cinema-{w}-result')
  self.note(full_cinematic=[w,h],result=True)

 def run_online(self):
  host=self.page('ホスト');guest=self.page('ゲスト')
  host.evaluate("go('room');createFirebaseRoom()");host.wait_for_function('!!fbState.roomId')
  guest.evaluate("go('room');joinFirebaseRoom('4829')");guest.wait_for_function('ost&&ost.mySlot===1')
  host.wait_for_function('Object.keys(fbState.players).length===2')
  host.evaluate("()=>{const orig=crypto.getRandomValues.bind(crypto);crypto.getRandomValues=a=>a.length===1?(a.fill(11),a):orig(a);boardMatch.start('munage',true,{buttons:12,rule:'lose'});crypto.getRandomValues=orig;}")
  guest.wait_for_function("boardMatch.state?.game==='munage'")
  spectator=self.page('途中観戦');spectator.evaluate("go('room');joinFirebaseRoom('4829')")
  spectator.wait_for_function("boardMatch.state?.game==='munage'")
  pages=[host,guest,spectator]
  assert spectator.locator('.mn-btn:not([disabled])').count()==0
  for count in range(12):
   state=host.evaluate('boardMatch.state');version=state['version']
   actor=host if host.evaluate('boardMatch.state.seats[boardMatch.state.turn].id===boardMatch.myId()') else guest
   actor.locator('.mn-btn:not([disabled])').first.click(timeout=5000)
   for pg in pages:pg.wait_for_function('v=>boardMatch.state.version===v',arg=version+1,timeout=5000)
   for pg in [guest,spectator]:assert host.evaluate('boardMatch.state')==pg.evaluate('boardMatch.state')
   assert 'secret' not in host.evaluate('Object.keys(boardMatch.state)')
   assert host.evaluate('boardMatch.state.finish')==(count==11)
   if count<11:host.wait_for_timeout(1350)
  for pg in pages:pg.wait_for_selector('#result:not([hidden])',timeout=20000)
  assert 'ゲストの負け' in spectator.locator('#result').inner_text()
  assert 'あなたの勝ち' in host.locator('#result').inner_text()
  assert 'あなたの負け' in guest.locator('#result').inner_text()
  late=self.page('終了後観戦');late.evaluate("go('room');joinFirebaseRoom('4829')")
  late.wait_for_function('boardMatch.state?.finish',timeout=5000)
  late.wait_for_selector('#result:not([hidden])',timeout=5000)
  assert late.locator('.mn-film').count()==0
  assert late.locator('.mn-btn:not([disabled])').count()==0
  assert late.evaluate('boardMatch.state')==host.evaluate('boardMatch.state')
  guest.evaluate("go('room');boardMatch.resume()")
  guest.wait_for_selector('#result:not([hidden])',timeout=5000)
  assert guest.locator('.mn-film').count()==0
  self.note(online='12 legal host/guest actions synchronized through finish; mid-game spectator watches but cannot play; late spectator and returning guest show result without replay',moves=12)
  for pg in pages+[late]:pg.close()

if __name__=='__main__':
 with sync_playwright() as p:
  s=Extended(p);pg=s.page();s.inspect_audio(pg)
  for w,h in [(1440,900),(390,844),(320,568)]:
   for n in [12,24]:s.check_layout(pg,w,h,n)
  s.check_moods(pg);s.check_audio(pg)
  for w,h in [(1440,900),(390,844),(320,568)]:s.check_full(pg,w,h)
  pg.set_viewport_size({'width':1440,'height':900})
  for method in ['skip','escape','enter','pad-ok','pad-cancel']:s.check_skip(pg,method)
  s.check_hidden(pg)
  for kind in ['setting','media']:s.check_reduce(pg,kind)
  pg.close();s.run_online();s.finish()
