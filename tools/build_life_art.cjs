/* 人生すごろくの家 7 軒・車 6 色の小さい絵(札・選ぶ画面・決算・平面の盤で使う)を、立体の部品(js/boards/life-models.mjs)から作る。
 * 部品の形・色を変えたら作り直す: python3 -m http.server -d web 8400 を動かしてから  node tools/build_life_art.cjs
 * 出力: web/pc-firebase/assets/life/house-0〜6.webp・car-0〜5.webp */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '../web/pc-firebase/assets/life'), BASE = process.env.BASE || 'http://localhost:8400/pc-firebase/';
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 400, height: 300 } }); p.on('pageerror', (e) => console.error(e.message)); await p.goto(BASE + 'licenses.html');
  const list = await p.evaluate(async (base) => {
    const T = await import(base + 'js/boards/table3d.mjs'), K = await import(base + 'js/boards/life-models.mjs'), { THREE } = T, out = [];
    const shot = (build, w, h, o) => {
      const R = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }), q = 3; R.setSize(w * q, h * q, false); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; const s = new THREE.Scene(), g = new THREE.Group(); build(g); s.add(g);
      const L = new THREE.DirectionalLight('#fff3df', 2.6); L.position.set(-3, 6, 5); L.castShadow = true; Object.assign(L.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2 }); L.shadow.mapSize.set(1024, 1024); L.shadow.bias = -.001; L.shadow.normalBias = .02; s.add(L, new THREE.HemisphereLight('#fffaf0', '#c9b48e', 1.75));
      const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), cam = new THREE.PerspectiveCamera(16, w / h, .1, 100), dir = new THREE.Vector3(Math.sin(o.yaw) * Math.cos(o.pitch), Math.sin(o.pitch), Math.cos(o.yaw) * Math.cos(o.pitch)); let d = 6;
      for (let k = 0; k < 20; k++) { cam.position.copy(c).addScaledVector(dir, d); cam.lookAt(c); cam.updateMatrixWorld(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; g.traverse((m) => { if (!m.isMesh) return; m.updateMatrixWorld(); const P = m.geometry.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < P.count; i += 3) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } }); const hh = Math.tan(8 * Math.PI / 180) * d, rt = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1); c.addScaledVector(rt, (x0 + x1) / 2 * hh * w / h).addScaledVector(up, (y0 + y1) / 2 * hh); d *= Math.max((x1 - x0) / 2, (y1 - y0) / 2) / .97; }
      R.render(s, cam); const a = document.createElement('canvas'); a.width = w; a.height = h; const x = a.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(R.domElement, 0, 0, w, h); const u = a.toDataURL('image/webp', .9); R.dispose(); R.forceContextLoss(); return u;
    };
    K.HOUSE.forEach((f, i) => out.push(['house-' + i, shot((g) => { const B = new K.Bag(); f(B); B.mesh(null, { parent: g }); }, 264, 220, { yaw: -.42, pitch: .5 })]));
    K.CARS.forEach((col, i) => out.push(['car-' + i, shot((g) => { const B = new K.Bag(); K.carBody(B, col); B.in(.06, .225, .095); K.peg(B, col, ['#4a332a', '#2e2825', '#7a4e2c', '#a8703f', '#5b4030', '#8a5a2c'][i]); B.out(); for (const [x, z] of [[.27, .2], [.27, -.2], [-.27, .2], [-.27, -.2]]) { B.in(x, .095, z); B.m.multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)); K.carWheel(B); B.out(); } B.mesh(null, { parent: g }); }, 160, 100, { yaw: .5, pitch: .36 })]));
    return out;
  }, BASE);
  fs.mkdirSync(OUT, { recursive: true }); for (const [n, u] of list) fs.writeFileSync(path.join(OUT, n + '.webp'), Buffer.from(u.split(',')[1], 'base64')); console.log(list.length + ' 枚'); await b.close();
})();
