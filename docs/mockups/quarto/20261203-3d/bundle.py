"""Rebuild the portable sample from its source; no app files are changed."""
from pathlib import Path
import base64,mimetypes,re,json
root=Path(__file__).resolve().parent

def uri(p):
 p=p.resolve()
 if not p.is_file(): raise FileNotFoundError(p)
 return 'data:'+ (mimetypes.guess_type(str(p))[0] or 'application/octet-stream')+';base64,'+base64.b64encode(p.read_bytes()).decode()
def css_inline(path):
 text=path.read_text()
 def sub(m):
  url=m[1].strip(' \"\'')
  if url.startswith(('data:','#','http:','https:')): return m[0]
  return 'url("'+uri(path.parent/url.split('?')[0])+'")'
 return re.sub(r'url\(([^)]+)\)',sub,text)
html=(root/'index.html').read_text()
html=re.sub(r'<link rel="stylesheet" href="([^"]+)">',lambda m:'<style>'+css_inline(root/m[1])+'</style>',html)
html=re.sub(r'((?:src|href)=")([^"]+)(")',lambda m:m[1]+uri(root/m[2])+m[3] if not m[2].startswith(('data:','http:','https:','#')) else m[0],html)
vendor=base64.b64encode((root/'vendor/three.module.js').read_bytes()).decode()
scene=base64.b64encode((root/'scene.mjs').read_bytes()).decode()
license_text=(root/'vendor/LICENSE.three.txt').read_text()
prelude=f'''/* {license_text} */
const decode=b=>new TextDecoder().decode(Uint8Array.from(atob(b),c=>c.charCodeAt(0)));
const vendorURL=URL.createObjectURL(new Blob([decode('{vendor}')],{{type:'text/javascript'}}));
const sceneText=decode('{scene}').replace("'./vendor/three.module.js'",JSON.stringify(vendorURL));
const sceneURL=URL.createObjectURL(new Blob([sceneText],{{type:'text/javascript'}}));
const scene=await import(sceneURL);'''
html=html.replace("import * as scene from './scene.mjs';",prelude)
(root/'sample-standalone.html').write_text(html)
print('portable bytes:',len(html.encode()))
