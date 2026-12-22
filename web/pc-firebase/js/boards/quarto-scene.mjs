import * as THREE from '../vendor/three.module.js';

// All distances are in board units. The approved camera, lacquer, lighting and
// lift curve come from docs/mockups/quarto/20261203-3d/scene.mjs.
const UP = new THREE.Vector3(0, 1, 0);
const DEFAULT_YAW = .24;
const DEFAULT_PITCH = .71;
const CELL_PITCH = 1.4;
// 運ぶ駒の足の高さ。盤の上の一番高い駒(井戸の底 .37 + 背の高い駒 1.28)より上。
const CLEAR_Y = 1.82;
const clamp = THREE.MathUtils.clamp;

function roundedRectangle(width, depth, radius) {
  const s = new THREE.Shape();
  const x = -width / 2, y = -depth / 2, right = width / 2, top = depth / 2;
  s.moveTo(x + radius, y);
  s.lineTo(right - radius, y);
  s.quadraticCurveTo(right, y, right, y + radius);
  s.lineTo(right, top - radius);
  s.quadraticCurveTo(right, top, right - radius, top);
  s.lineTo(x + radius, top);
  s.quadraticCurveTo(x, top, x, top - radius);
  s.lineTo(x, y + radius);
  s.quadraticCurveTo(x, y, x + radius, y);
  return s;
}

function makeWood(color, vertical = false) {
  const material = new THREE.MeshPhysicalMaterial({
    color, roughness: .39, metalness: 0, clearcoat: .22, clearcoatRoughness: .42, envMapIntensity: .32,
  });
  // Grain stays attached to the wood when the piece tilts, lifts or turns.
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 woodP;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nwoodP = position;');
    const coords = vertical ? 'vec2(woodP.x+woodP.y*.63,woodP.z)' : 'vec2(woodP.y,woodP.x)';
    shader.fragmentShader = 'varying vec3 woodP;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
      vec2 wp = ${coords};
      float flow = wp.x*68.0 + sin(wp.y*1.6+wp.x*2.1)*1.3 + sin(wp.y*4.1)*.25;
      float grain = sin(flow)*.028 + sin(flow*2.17+wp.y*.7)*.018 + sin(flow*5.3)*.009;
      float pores = pow(max(0.0,sin(flow*1.3)),18.0)*.022;
      diffuseColor.rgb *= 1.0 + grain - pores;`);
  };
  material.customProgramCacheKey = () => vertical ? 'grain-long' : 'grain-cross';
  return material;
}

function extrude(shape, depth, bevel = .035) {
  return new THREE.ExtrudeGeometry(shape, {
    depth, steps: 1, bevelEnabled: true, bevelThickness: bevel,
    bevelSize: bevel, bevelSegments: 3, curveSegments: 20,
  });
}

function solid(parent, geometry, material) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function ring(parent, radius, width, material) {
  const mesh = new THREE.Mesh(new THREE.RingGeometry(radius, radius + width, 48), material);
  mesh.rotation.x = -Math.PI / 2;
  parent.add(mesh);
  return mesh;
}

function slab(parent, width, depth, height, y, material, radius, wells = []) {
  const shape = roundedRectangle(width, depth, radius);
  for (const center of wells) {
    const hole = new THREE.Path();
    hole.absarc(center.x, -center.z, .51, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  const mesh = solid(parent, extrude(shape, height), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
}

function makePiece(id, materials) {
  const square = !!(id & 4), hollow = !!(id & 8);
  const height = id & 2 ? 1.28 : .76;
  const shape = square ? roundedRectangle(.62, .62, .055) : new THREE.Shape();
  if (!square) shape.absarc(0, 0, .335, 0, Math.PI * 2, false);
  if (hollow) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, .148, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  const piece = new THREE.Group();
  const body = solid(piece, extrude(shape, height - .06, .028), materials.woods[id & 1]);
  body.rotation.x = -Math.PI / 2;
  body.position.y = .03;
  if (hollow) {
    const floor = solid(piece, new THREE.CylinderGeometry(.15, .15, .04, 40), materials.bores[id & 1]);
    floor.position.y = height - .29;
  }
  piece.userData.height = height;
  piece.userData.quartoId = id;
  return piece;
}

function dropShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(24,12,4,.5)');
  g.addColorStop(.4, 'rgba(24,12,4,.24)');
  g.addColorStop(1, 'rgba(24,12,4,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

// Reflections of two broad studio windows; no external textures or HDR loading.
function studioEnvironment(renderer) {
  const studio = new THREE.Scene();
  studio.background = new THREE.Color('#bba58a');
  for (const [position, size, color, strength] of [
    [[-4, 5, 2], [5, 5], 0xffedd0, 3], [[5, 4, -3], [3, 4], 0xc9dfff, 1.2],
  ]) {
    const panel = solid(studio, new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({color}));
    panel.material.color.multiplyScalar(strength);
    panel.position.set(...position);
    panel.lookAt(0, 0, 0);
  }
  const generator = new THREE.PMREMGenerator(renderer);
  try { return generator.fromScene(studio, .1); }
  finally {
    generator.dispose();
    studio.children.forEach(panel => { panel.geometry.dispose(); panel.material.dispose(); });
  }
}

function setupWorld(scene) {
  const materials = {
    woods: [makeWood('#e6ba7b', true), makeWood('#603923', true)],
    bores: [makeWood('#987344', true), makeWood('#291b14', true)],
    maple: makeWood('#bb884e'), edge: makeWood('#51301f'), floors: makeWood('#775135'),
  };
  const board = new THREE.Group(), rack = new THREE.Group(), stand = new THREE.Group();
  scene.add(board, rack, stand);
  const cellCenters = Array.from({length: 16}, (_, i) =>
    new THREE.Vector3((i % 4 - 1.5) * CELL_PITCH, .37, ((i >> 2) - 1.5) * CELL_PITCH));
  slab(board, 6.8, 6.8, .27, .02, materials.edge, .35);
  slab(board, 6.66, 6.66, .07, .28, materials.maple, .32);
  slab(board, 6.5, 6.5, .18, .35, materials.maple, .29, cellCenters);
  const border = roundedRectangle(6.38, 6.38, .28);
  border.holes.push(new THREE.Path(roundedRectangle(6.34, 6.34, .26).getPoints(24)));
  const trim = new THREE.Mesh(new THREE.ShapeGeometry(border), new THREE.MeshStandardMaterial({color: 0x70462a, roughness: .5}));
  trim.rotation.x = -Math.PI / 2;
  trim.position.y = .568;
  board.add(trim);
  const wellBottom = new THREE.CylinderGeometry(.505, .505, .025, 48);
  const winMaterial = new THREE.MeshBasicMaterial({color: 0xfbd05c});
  const win = cellCenters.map(center => {
    const disk = solid(board, wellBottom, materials.floors);
    disk.position.set(center.x, .35, center.z);
    const winner = ring(board, .52, .045, winMaterial);
    winner.position.set(center.x, .569, center.z);
    winner.visible = false;
    return winner;
  });

  slab(rack, 3.35, 4.65, .14, .025, materials.edge, .23);
  slab(rack, 3.23, 4.53, .08, .17, materials.maple, .2);
  const rackCenters = Array.from({length: 16}, (_, i) =>
    new THREE.Vector3((i % 4 - 1.5) * .78, .29, ((i >> 2) - 1.5) * 1.03));
  const ringMaterial = new THREE.MeshStandardMaterial({color: 0x957147, roughness: .55});
  rackCenters.forEach(p => ring(rack, .32, .015, ringMaterial).position.set(p.x, .291, p.z));

  slab(stand, 1.6, 1.6, .12, .035, materials.edge, .23);
  slab(stand, 1.48, 1.48, .08, .16, materials.maple, .2);
  const chosenRing = ring(stand, .56, .02, new THREE.MeshBasicMaterial({
    color: 0xeac181, transparent: true, opacity: .22, depthWrite: false,
  }));
  chosenRing.position.y = .284;
  // 狙っている所の印。細い金の輪だけでは見えにくかった(QA)ので、太い輪と明るい円で井戸ごと光らせる。
  const focus = new THREE.Group();
  const focusGlow = new THREE.Mesh(new THREE.CircleGeometry(.5, 48), new THREE.MeshBasicMaterial({
    color: 0xffa000, transparent: true, opacity: .5, depthWrite: false,
  }));
  focusGlow.rotation.x = -Math.PI / 2;
  focus.add(focusGlow);
  ring(focus, .49, .12, new THREE.MeshBasicMaterial({color: 0xff8a00}));
  focus.userData.glow = focusGlow;
  focus.visible = false;
  scene.add(focus);

  const pieces = Array.from({length: 16}, (_, i) => makePiece(i, materials));
  scene.add(...pieces);
  const shadowTex = dropShadowTexture();
  const shadowGeometry = new THREE.PlaneGeometry(1.2, 1.2);
  const shadows = pieces.map(() => {
    const mesh = new THREE.Mesh(shadowGeometry, new THREE.MeshBasicMaterial({
      map: shadowTex, transparent: true, depthWrite: false, opacity: .65,
    }));
    mesh.rotation.x = -Math.PI / 2;
    scene.add(mesh);
    return mesh;
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({color: 0x120904, opacity: .28}));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -.04;
  floor.receiveShadow = true;
  scene.add(floor);
  return {board, rack, stand, win, chosenRing, cellCenters, rackCenters, pieces, shadows, shadowTex, focus};
}

// -1 is the chosen stand; the other destinations are the board cell (0–15)
// or that piece's reserved place in the rack (16–31).
function destinations(board) {
  const result = Array.from({length: 16}, (_, i) => 16 + i);
  board.board.forEach((id, cell) => { if (id >= 0) result[id] = cell; });
  if (board.chosenPiece >= 0) result[board.chosenPiece] = -1;
  return result;
}

export function createQuartoScene(host, {onLayout, onOrbit, onContextLost, onPickPiece} = {}) {
  const renderer = new THREE.WebGLRenderer({antialias: true, alpha: true, powerPreference: 'high-performance'});
  const canvas = renderer.domElement;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, .1, 100);
  const key = new THREE.DirectionalLight(0xffedcf, 3.6);
  const events = new AbortController();
  let observer, world, environment, frameId = 0, disposed = false, contextLost = false;
  let width = 0, height = 0, compact = false, yaw = DEFAULT_YAW, pitch = DEFAULT_PITCH;
  let hoverPiece = -1;
  let previous, activePointer = null, focusType, focusId, actionStart = false;
  let cameraDirty = true, layout, deckBounds = [];
  const focusTarget = new THREE.Vector3(.25, .25, .2);
  const cells = [], rack = [], chosen = new THREE.Vector3();
  const flights = new Map();
  const raycaster = new THREE.Raycaster();

  // The top and sides of tall pieces extend past the compact keyboard targets.
  function pickVisiblePiece(event) {
    const rect = canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      (event.clientX - rect.left) / rect.width * 2 - 1,
      1 - (event.clientY - rect.top) / rect.height * 2
    );
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(world.pieces, true)[0];
    if (hit) onPickPiece?.(hit.object.parent.userData.quartoId);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    events.abort();
    cancelAnimationFrame(frameId);
    flights.clear();
    glowMaterials.forEach(material => material.dispose());
    observer?.disconnect();
    const geometries = new Set(), materials = new Set();
    scene.traverse(item => {
      if (item.geometry) geometries.add(item.geometry);
      if (item.material) materials.add(item.material);
    });
    geometries.forEach(mesh => mesh.dispose());
    materials.forEach(material => material.dispose());
    world?.shadowTex.dispose();
    key.shadow.dispose();
    environment?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }

  // スマホの横向き: 盤と駒を押しやすい大きさにするため、縦向きと同じく上から見て、枠いっぱいに寄せる
  const phone = () => !!host.closest('.mp');

  function arrange() {
    // 横向きのスマホは、置き場の横の間を広げて、隣の駒と押し間違えないようにする
    const kx = !compact && phone() ? 1.28 : 1, rx = 3.8 + 1.73*(kx-1);
    world.rack.scale.x = kx;
    world.board.position.set(compact ? 0 : -1.65, 0, compact ? -1.85 : 0);
    world.rack.position.set(compact ? -.8 : rx, 0, compact ? 4.05 : -.3);
    world.stand.position.set(compact ? 2.4 : rx, 0, compact ? 4 : 3.5);
    focusTarget.set(compact ? 0 : .25 + (kx-1)*1.73, .25, compact ? 1.2 : phone() ? .5 : .2);
    world.cellCenters.forEach((p, i) => cells[i] = p.clone().add(world.board.position));
    world.rackCenters.forEach((p, i) => rack[i] = p.clone().setX(p.x*kx).add(world.rack.position));
    chosen.copy(world.stand.position).y = .31;
    // Physical bounding corners including the tallest pieces, used to fit every camera angle.
    deckBounds = [];
    for (const [base, x, z] of [[world.board.position, 3.46, 3.46], [world.rack.position, 1.73*kx, 2.38], [world.stand.position, .85, .85]]) {
      for (const i of [-1, 1]) for (const j of [-1, 1]) for (const y of [0, 1.55]) {
        deckBounds.push(new THREE.Vector3(base.x + i*x, y, base.z + j*z).sub(focusTarget));
      }
    }
    if (previous) settle();
    updateFocus();
  }

  function destination(code) {
    if (code === -1) return chosen;
    return code < 16 ? cells[code] : rack[code - 16];
  }

  function settle() {
    flights.clear();
    world.pieces.forEach((piece, id) => {
      piece.position.copy(destination(previous[id]));
      piece.rotation.set(0, 0, 0);
    });
  }

  function resize() {
    if (disposed || !host.isConnected) return;
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h || (width === w && height === h)) return;
    const nextCompact = w/h < 1.05;
    const first = !cells.length;
    width = w;
    height = h;
    camera.aspect = w/h;
    // At narrow widths group the rack below the board to keep each piece tappable.
    if (first || compact !== nextCompact) {
      compact = nextCompact;
      yaw = compact || phone() ? .07 : DEFAULT_YAW;
      pitch = compact || phone() ? .92 : DEFAULT_PITCH;
      arrange();
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 650 ? 1.35 : 1.6));
    renderer.setSize(w, h, false);
    camera.updateProjectionMatrix();
    cameraDirty = true;
    requestDraw();
  }

  function attach(nextHost) {
    if (disposed) return;
    if (nextHost !== host || canvas.parentNode !== nextHost) {
      observer.disconnect();
      host = nextHost;
      host.append(canvas);
      observer.observe(host);
      width = height = 0;
    }
    resize();
    // The overlay may have been rebuilt although the canvas dimensions are unchanged.
    if (layout && !cameraDirty) onLayout?.(layout);
  }

  function project(position) {
    const pt = position.clone().project(camera);
    return {x: (pt.x+1)*50, y: (1-pt.y)*50};
  }

  function hitRect(pos, radius, halfHeight = 0) {
    const center = project(pos);
    const points = [];
    for (const dx of [-radius,radius]) for (const dz of [-radius,radius]) {
      for (const dy of halfHeight ? [-halfHeight,halfHeight] : [0])
        points.push(project(new THREE.Vector3(pos.x+dx, pos.y+dy, pos.z+dz)));
    }
    return {...center,
      w: Math.max(...points.map(p => p.x))-Math.min(...points.map(p => p.x)),
      h: Math.max(...points.map(p => p.y))-Math.min(...points.map(p => p.y))};
  }

  function updateView() {
    const direction = new THREE.Vector3(Math.sin(yaw)*Math.cos(pitch), Math.sin(pitch), Math.cos(yaw)*Math.cos(pitch));
    const right = new THREE.Vector3().crossVectors(UP, direction).normalize();
    const up = new THREE.Vector3().crossVectors(direction, right);
    const slope = Math.tan(camera.fov * Math.PI/360);
    let distance = compact || phone() ? 0 : 16.4;
    for (const p of deckBounds) {
      distance = Math.max(distance, p.dot(direction) + Math.max(
        Math.abs(p.dot(right)) / (camera.aspect*slope*.95),
        Math.abs(p.dot(up)) / (slope*.94)));
    }
    camera.position.copy(focusTarget).addScaledVector(direction, distance);
    camera.lookAt(focusTarget);
    camera.updateMatrixWorld();
    layout = {
      cells: cells.map(p => hitRect(new THREE.Vector3(p.x,.565,p.z), .45)),
      rack: rack.map((p, id) => {
        const center = p.clone();
        center.y += world.pieces[id].userData.height * .58;
        return !compact && phone() ? hitRect(center, .46, .1) : hitRect(center, .28, .15);
      }),
      chosen: hitRect(chosen, .56),
    };
    cameraDirty = false;
    onLayout?.(layout);
  }

  // 置き場の駒は隣の駒と近く、下の輪が隠れるので、駒そのものを橙色に光らせる。
  const glowMaterials = new Map();
  function tint(id, on) {
    if (id < 0) return;
    world.pieces[id].traverse(mesh => {
      if (!mesh.isMesh) return;
      if (on) {
        const base = mesh.userData.baseMaterial || mesh.material;
        mesh.userData.baseMaterial = base;
        if (!glowMaterials.has(base)) {
          const glow = base.clone();
          glow.onBeforeCompile = base.onBeforeCompile; // 木目は clone で引き継がれない
          if (glow.emissive) { glow.emissive.set(0xff8a00); glow.emissiveIntensity = .7; }
          glowMaterials.set(base, glow);
        }
        mesh.material = glowMaterials.get(base);
      } else if (mesh.userData.baseMaterial) mesh.material = mesh.userData.baseMaterial;
    });
  }

  function setFocus(type, id) {
    if (focusType === type && focusId === id) return;
    focusType = type;
    focusId = id;
    updateFocus();
    requestDraw();
  }

  function updateFocus() {
    const p = focusType === 'rack' ? rack[focusId] : focusType === 'cell' ? cells[focusId] : null;
    world.focus.visible = !!p;
    if (p) {
      world.focus.position.copy(p).y = focusType === 'rack' ? .296 : .571;
      // 置き場の駒は円の上に立つので、円は駒の外に出る大きさにし、駒そのものも少し持ち上げる。
      world.focus.scale.setScalar(focusType === 'rack' ? .92 : 1);
      world.focus.userData.glow.visible = focusType !== 'rack';
    }
    const nextHover = focusType === 'rack' ? previous?.indexOf(16 + focusId) ?? -1 : -1;
    if (nextHover !== hoverPiece) { tint(hoverPiece, false); tint(nextHover, true); hoverPiece = nextHover; }
  }

  function update(board, {animate = false, reduce = false, speed = 1} = {}) {
    if (disposed || contextLost) return 0;
    if (!cells.length) arrange();
    const next = destinations(board);
    const changes = next.flatMap((code, id) => previous && code !== previous[id] ? [id] : []);
    // Identical state also arrives on hover, preference changes and network acknowledgements.
    const moved = changes.length === 1 ? changes[0] : -1;
    const forward = moved >= 0 && (
      (previous[moved] >= 16 && next[moved] === -1) ||
      (previous[moved] === -1 && next[moved] >= 0 && next[moved] < 16));
    let duration = 0;
    const old = previous;
    previous = next;
    if (animate && !reduce && !document.hidden && forward) {
      const handing = next[moved] === -1;
      duration = Math.round((handing ? 900 : 1050) * speed); // 長すぎた(QA)ので 2.1〜2.45 秒から短くした
      flights.set(moved, {from: world.pieces[moved].position.clone(), to: destination(next[moved]).clone(),
        start: performance.now(), duration, landing: !handing});
    } else if (!old || changes.length || (reduce && flights.size)) {
      settle();
    }
    world.chosenRing.material.opacity = board.chosenPiece >= 0 ? .7 : .22;
    world.win.forEach((ring, i) => { ring.visible = !!board.winLine?.includes(i); });
    requestDraw();
    return duration;
  }

  function movePieces(now) {
    for (const [id, flight] of flights) {
      const piece = world.pieces[id];
      const t = clamp((now-flight.start) / flight.duration, 0, 1);
      // 真上に持ち上げ → 一番高い駒より上を横に運ぶ → 真下に下ろす。
      // 以前は弧の高さが足りず、横に動きながら上がり下がりするので、背の高い駒を突き抜けることがあった(QA)。
      const smooth = x => { x = clamp(x, 0, 1); return x**3 * (x * (6*x-15) + 10); };
      const end = flight.landing ? .93 : 1;
      const rise = smooth(t / .26), across = smooth((t-.22) / (.76-.22)), fall = smooth((t-.72) / (end-.72));
      const top = CLEAR_Y + Math.max(0, Math.max(flight.from.y, flight.to.y) - .37);
      piece.position.x = flight.from.x + (flight.to.x-flight.from.x) * across;
      piece.position.z = flight.from.z + (flight.to.z-flight.from.z) * across;
      piece.position.y = t < .72 ? flight.from.y + (top-flight.from.y) * rise : top + (flight.to.y-top) * fall;
      const sway = Math.sin(Math.PI * across);
      piece.rotation.set(sway*.03, sway*.1, -sway*.03);
      if (flight.landing && t > end) {
        const settleFraction = (t-end) / (1-end);
        piece.rotation.z = Math.sin(settleFraction * 2*Math.PI)*.018*(1-settleFraction)**2;
      }
      if (t >= 1) {
        piece.position.copy(flight.to);
        piece.rotation.set(0,0,0);
        flights.delete(id);
      }
    }
  }

  function draw(now) {
    frameId = 0;
    if (disposed || contextLost || document.hidden || !width || !height) return;
    if (cameraDirty) updateView();
    movePieces(now);
    // 置き場で狙っている駒を少し持ち上げる(なめらかに上げ下げ)。
    let lifting = false;
    world.pieces.forEach((piece, id) => {
      if (flights.has(id) || !previous || previous[id] < 16) return;
      const want = destination(previous[id]).y + (id === hoverPiece ? .28 : 0);
      const dy = want - piece.position.y;
      if (Math.abs(dy) < .002) piece.position.y = want;
      else { piece.position.y += dy * .3; lifting = true; }
    });
    world.shadows.forEach((shadow, id) => {
      const p = world.pieces[id].position;
      const onBoard = Math.abs(p.x-world.board.position.x) <= 3.4 && Math.abs(p.z-world.board.position.z) <= 3.4;
      const base = onBoard ? .565 : .291;
      const lift = Math.max(0,p.y-base);
      shadow.position.set(p.x, base+.003, p.z);
      shadow.scale.setScalar(1+lift*.35);
      shadow.material.opacity = .45/(1+lift*1.4);
    });
    renderer.render(scene,camera);
    if (flights.size || lifting) requestDraw();
  }

  function requestDraw() {
    if (!disposed && !contextLost && !frameId && !document.hidden && width && height)
      frameId = requestAnimationFrame(draw);
  }

  function setup() {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.VSMShadowMap;
    key.position.set(-4,10,5);
    key.castShadow = true;
    Object.assign(key.shadow.camera, {left:-9, right:9, top:8, bottom:-8, near:1, far:30});
    key.shadow.mapSize.set(1024,1024);
    key.shadow.normalBias = .025;
    key.shadow.bias = -.00015;
    key.shadow.radius = 4;
    key.shadow.blurSamples = 8;
    scene.add(key, new THREE.HemisphereLight(0xe0ecff,0x654329,1.5));
    const fill = new THREE.DirectionalLight(0xc0d8ff,.65);
    fill.position.set(6,4,-5);
    scene.add(fill);
    environment = studioEnvironment(renderer);
    scene.environment = environment.texture;
    world = setupWorld(scene);
    canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab';
    canvas.setAttribute('aria-hidden','true');
    const options = {signal: events.signal};
    canvas.addEventListener('pointerdown', e => {
      if (activePointer || e.button !== 0) return;
      activePointer = {id:e.pointerId, x:e.clientX, y:e.clientY};
      actionStart = true;
      canvas.setPointerCapture(e.pointerId);
    }, options);
    canvas.addEventListener('pointermove', e => {
      if (activePointer?.id !== e.pointerId) return;
      const dx = e.clientX-activePointer.x, dy = e.clientY-activePointer.y;
      if (actionStart && Math.hypot(dx,dy) < 4) return;
      actionStart = false;
      canvas.style.cursor = 'grabbing';
      yaw = clamp(yaw-dx*.004,-.65,.65);
      pitch = clamp(pitch+dy*.003,.55,1.18);
      activePointer.x=e.clientX;
      activePointer.y=e.clientY;
      cameraDirty=true;
      onOrbit?.();
      requestDraw();
    }, options);
    canvas.addEventListener('pointerup', e => {
      if (activePointer?.id === e.pointerId && actionStart) pickVisiblePiece(e);
    }, options);
    canvas.addEventListener('lostpointercapture', () => {
      activePointer = null;
      canvas.style.cursor = 'grab';
    }, options);
    canvas.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      contextLost = true;
      cancelAnimationFrame(frameId);
      onContextLost?.();
    }, options);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        cancelAnimationFrame(frameId);
        frameId = 0;
        if (previous) settle();
      } else requestDraw();
    }, options);
    observer = new ResizeObserver(resize);
    attach(host);
  }
  try { setup(); }
  catch (error) { dispose(); throw error; }
  return {update, attach, setFocus, dispose};
}
