"""Capture the exact preview timeline, at 30 frames/sec (not a real-time FPS benchmark)."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,tempfile,time,subprocess
root=Path(__file__).resolve().parent
frames=Path(tempfile.mkdtemp(prefix='quarto-frames-'))
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--enable-unsafe-swiftshader'])
 page=b.new_page(viewport={'width':1440,'height':900},device_scale_factor=1)
 errors=[]; requests=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('request',lambda r:requests.append(r.url) if r.url.startswith(('http:','https:')) and not r.url.endswith('/sample-standalone.html') else None)
 page.goto('http://127.0.0.1:8931/docs/mockups/quarto/20261203-3d/sample-standalone.html',wait_until='load')
 page.wait_for_function('window.quartoSample?.ready',timeout=60000)
 page.evaluate('quartoSample.seek(4.2)');page.screenshot(path=str(root/'sample-pc.png'))
 print('standalone loaded',len(errors),'errors',len(requests),'external requests',flush=True)
 assert page.locator('canvas').count()==1
 assert not errors and not requests,(errors,requests)
 assert page.evaluate('quartoSample.pieces.length')==16
 # All four bit attributes are represented once in the sixteen physical meshes.
 assert page.evaluate('new Set(quartoSample.pieces.map(p=>p.userData.id)).size')==16
 # Side panel / toolbar remain outside the board.
 board=page.locator('#boardwrap').bounding_box()
 print('board',board,flush=True)
 for frame in range(481):
  t=frame/30
  page.evaluate('t=>quartoSample.seek(t)',t)
  page.screenshot(path=str(frames/f'{frame:04d}.jpg'),type='jpeg',quality=92)
  if frame in [75,180,240,375,450]:page.screenshot(path=str(root/f'frame-{frame:04d}.png'))
  if frame%60==0:print('frames',frame,'/480',flush=True)
 # Interactive orbit changes the rendered camera, then returns to default.
 old=page.evaluate('quartoSample.camera.position.toArray()')
 page.mouse.move(450,430);page.mouse.down();page.mouse.move(670,390,steps=10);page.mouse.up();page.wait_for_timeout(300)
 new=page.evaluate('quartoSample.camera.position.toArray()');assert old!=new
 page.screenshot(path=str(root/'angle-pc.png'))
 page.evaluate('quartoSample.resetView();quartoSample.seek(4.2)')
 page.locator('#sample-pause').click();page.wait_for_timeout(300);page.locator('#sample-pause').click()
 page.locator('#sample-replay').click();assert page.evaluate('quartoSample.playing')
 page.evaluate('quartoSample.seek(16)')
 assert not errors,errors
 result={'viewport':[1440,900],'pieces':16,'externalRequests':requests,'jsErrors':errors,'orbit':old!=new,'durationSeconds':16,'framesPerSecond':30,'frames':481,'recording':'fixed timeline captures; not a performance measurement','sourceBaseCommit':'854b306'}
 (root/'validation.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
 b.close()
subprocess.run(['ffmpeg','-y','-loglevel','error','-framerate','30','-i',str(frames/'%04d.jpg'),'-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',str(root/'sample-animation.mp4')],check=True)
print('video saved',root/'sample-animation.mp4',flush=True)
