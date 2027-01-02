/* ドット＆ボックスの立体盤(2026-12-31 案B): オーク机の上に置いたリング綴じ 5mm 方眼ノート(左端に金属ツインリングと綴じ穴)。
 * 3×3 / 4×4 / 5×5 全サイズ対応。空き辺ホバーで自分の色の下書き線、線を引くと端からすっと伸びるインク描画アニメ、
 * 4 辺囲ったマスには淡い斜線塗り＋頭文字が浮かぶ。盤の左端リングを含めて中央に配置。盤の上面が y = 0。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
const { THREE, V, ss } = T;
const TY = -.32, PW = 5.18, PD = 5.56, PAPER_Y = 0, GRID_W = 3.84;

/** 盤面サイズ n ごとの方眼ノートの紙面下地と座標計算 */
function makeNotebookBase(w, h, n) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#fdfbf4'); bg.addColorStop(1, '#f6f1e4');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);

  // ごく繊細な紙目(決定的シード)
  let s = 8821 + n * 97;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 3200; i++) {
    const x = rnd() * w, y = rnd() * h, a = .014 + rnd() * .022;
    g.fillStyle = rnd() > .5 ? `rgba(120,104,80,${a})` : `rgba(255,255,250,${a * 1.4})`;
    g.fillRect(x, y, 1.5, 1.5);
  }

  // 5mm 方眼罫(1 辺を 4 分割して交点に点がぴったり乗るように)
  const scale = w / PW;
  const step = (GRID_W / n) * scale;
  const sub = step / 4;
  const ox = (w - step * n) / 2 + w * .038;
  const oy = (h - step * n) / 2;

  const leftM = w * .088, rightM = w - w * .032, topM = h * .035, botM = h - h * .035;
  g.strokeStyle = 'rgba(104,148,176,.22)';
  g.lineWidth = Math.max(1, scale * .007);
  for (let x = ox - Math.ceil((ox - leftM) / sub) * sub; x <= rightM; x += sub) {
    if (x < leftM) continue;
    g.beginPath(); g.moveTo(x, topM); g.lineTo(x, botM); g.stroke();
  }
  for (let y = oy - Math.ceil((oy - topM) / sub) * sub; y <= botM; y += sub) {
    if (y < topM) continue;
    g.beginPath(); g.moveTo(leftM, y); g.lineTo(rightM, y); g.stroke();
  }
  // 左の赤系マージン縦線
  g.strokeStyle = 'rgba(196,108,102,.28)';
  g.lineWidth = Math.max(1.4, scale * .011);
  g.beginPath(); g.moveTo(leftM, topM); g.lineTo(leftM, botM); g.stroke();

  // 左端のリング用パンチ穴(14個)
  const holeX = w * .044, holeR = w * .012;
  for (let i = 0; i < 14; i++) {
    const hy = h * (.07 + i * (.86 / 13));
    g.fillStyle = '#4e3b2c';
    g.beginPath(); g.arc(holeX, hy, holeR, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(40,26,14,.35)'; g.lineWidth = 2; g.stroke();
  }
  // 左綴じ影
  const sh = g.createLinearGradient(0, 0, w * .07, 0);
  sh.addColorStop(0, 'rgba(45,30,16,.14)'); sh.addColorStop(1, 'rgba(45,30,16,0)');
  g.fillStyle = sh; g.fillRect(0, 0, w * .07, h);

  return { canvas: c, ox, oy, step };
}

/** 盤面ワールド座標(紙面の ox, oy と一致させる) */
function gridMetrics(n) {
  const stepW = GRID_W / n;
  const x0 = -GRID_W / 2 + PW * .038;
  const z0 = -GRID_W / 2;
  return { stepW, x0, z0 };
}

function edgeWorld(n, e) {
  const { stepW, x0, z0 } = gridMetrics(n), hc = n * (n + 1);
  if (e < hc) {
    const r = Math.floor(e / n), c = e % n;
    return { x: x0 + (c + .5) * stepW, z: z0 + r * stepW, h: true, stepW };
  }
  const k = e - hc, r = Math.floor(k / (n + 1)), c = k % (n + 1);
  return { x: x0 + c * stepW, z: z0 + (r + .5) * stepW, h: false, stepW };
}

/** 紙面テクスチャへ獲得マス・引かれた線・ホバー下書き線・黒点を描く */
function drawNotebook(t, b, A, now) {
  const n = b.n || 4;
  const c = t.paperCanvas, g = t.paperCtx, w = c.width, h = c.height;
  const { canvas: base, ox, oy, step } = t.nbBase;
  g.clearRect(0, 0, w, h);
  g.drawImage(base, 0, 0);

  const px = (col) => ox + col * step;
  const py = (row) => oy + row * step;
  const hc = n * (n + 1);
  const anim = t.drawAnim;

  // 1) 獲得済みマス: 淡い塗り＋斜線ハッチング＋頭文字
  for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) {
    const i = r * n + col, o = b.owner[i];
    if (o < 0) continue;
    let alpha = 1;
    if (anim && anim.boxes.has(i)) {
      const u = Math.max(0, Math.min(1, (now - anim.boxAt) / anim.boxDur));
      alpha = ss(0, 1, u);
      if (alpha <= .01) continue;
    }
    const x = px(col), y = py(r), pad = step * .09, bw = step - pad * 2;
    const red = o === 0;
    g.save();
    g.globalAlpha = alpha;
    g.beginPath(); g.roundRect(x + pad, y + pad, bw, bw, step * .04);
    g.fillStyle = red ? 'rgba(218,74,60,.14)' : 'rgba(38,108,210,.13)';
    g.fill();
    g.clip();
    g.strokeStyle = red ? 'rgba(206,56,44,.22)' : 'rgba(34,94,192,.20)';
    g.lineWidth = Math.max(2, step * .018);
    const sp = step * .13;
    for (let d = -bw; d < bw * 2; d += sp) {
      g.beginPath(); g.moveTo(x + pad + d, y + pad + bw); g.lineTo(x + pad + d + bw, y + pad); g.stroke();
    }
    g.restore();
    const ch = (A.name(o) || '')[0] || '';
    if (ch) {
      g.save();
      g.globalAlpha = alpha;
      g.translate(x + step / 2, y + step / 2 + step * .02);
      const sc = .84 + .16 * alpha;
      g.scale(sc, sc);
      g.font = `700 ${Math.round(step * .44)}px "Zen Maru Gothic", sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = red ? '#b6261d' : '#184ba4';
      g.fillText(ch, 0, 0);
      g.restore();
    }
  }

  // 2) ホバー中の空き辺: 手番の色の半透明下書き線
  const hoverE = t.hoverEdge;
  if (hoverE != null && b.edgeBy[hoverE] < 0 && A.view.human && !A.view.outcome) {
    const red = A.view.toMove === 0;
    let x1, y1, x2, y2;
    if (hoverE < hc) {
      const r = Math.floor(hoverE / n), col = hoverE % n;
      x1 = px(col); y1 = py(r); x2 = px(col + 1); y2 = py(r);
    } else {
      const k = hoverE - hc, r = Math.floor(k / (n + 1)), col = k % (n + 1);
      x1 = px(col); y1 = py(r); x2 = px(col); y2 = py(r + 1);
    }
    g.save();
    g.lineCap = 'round';
    g.setLineDash([step * .12, step * .10]);
    g.strokeStyle = red ? 'rgba(203,51,41,.52)' : 'rgba(35,92,187,.52)';
    g.lineWidth = step * .064;
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.restore();
  }

  // 3) 引かれた線(赤・青のインク線。新しい線は端からすっと伸びる)
  const drawStroke = (e, x1, y1, x2, y2, by) => {
    let frac = 1;
    if (anim && anim.edge === e) {
      frac = ss(0, 1, Math.max(0, Math.min(1, (now - anim.at) / anim.dur)));
      if (frac <= .005) return;
    }
    const red = by === 0;
    const ex = x1 + (x2 - x1) * frac, ey = y1 + (y2 - y1) * frac;
    const mx = (x1 + ex) / 2, my = (y1 + ey) / 2;
    const dx = ex - x1, dy = ey - y1, len = Math.hypot(dx, dy) || 1;
    const wob = (T.rnd(e * 19 + 7) - .5) * step * .026 * frac;
    const cx = mx - (dy / len) * wob, cy = my + (dx / len) * wob;
    g.lineCap = 'round';
    if (b.last === e) {
      g.strokeStyle = 'rgba(248,202,68,.50)';
      g.lineWidth = step * .145;
      g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(cx, cy, ex, ey); g.stroke();
    }
    g.strokeStyle = red ? '#cb3329' : '#235cbb';
    g.lineWidth = step * .068;
    g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(cx, cy, ex, ey); g.stroke();
  };
  for (let r = 0; r <= n; r++) for (let col = 0; col < n; col++) {
    const e = r * n + col, by = b.edgeBy[e];
    if (by >= 0) drawStroke(e, px(col), py(r), px(col + 1), py(r), by);
  }
  for (let r = 0; r < n; r++) for (let col = 0; col <= n; col++) {
    const e = hc + r * (n + 1) + col, by = b.edgeBy[e];
    if (by >= 0) drawStroke(e, px(col), py(r), px(col), py(r + 1), by);
  }

  // 4) 交点のくっきりした黒点
  for (let r = 0; r <= n; r++) for (let col = 0; col <= n; col++) {
    const x = px(col), y = py(r), rad = step * .066;
    g.fillStyle = '#202228';
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }

  t.paperTex.needsUpdate = true;
}

const defsCache = {};
export function defOf(n) {
  n = n || 4;
  if (defsCache[n]) return defsCache[n];
  return (defsCache[n] = {
    name: 'dots' + n, phone: 1536, ink: ['#fff6e4', '#ecdcc2'], bg: '#3c5877',
    light: { at: [-5.4, 13, -4.4], key: 2.25, color: '#fff6e8', fill: .64, sky: '#fffdf8', ground: '#c2a478', env: .42, span: 10, soft: 2.8 },
    need() {  },
    build(sc) {
      P.ground(sc, TY, 'twill', '#3c5877');
      const craft = T.std({ color: '#6b533d', roughness: .82 });
      const pageSide = T.std({ color: '#ebe3d0', roughness: .86 });
      const wire = T.std({ color: '#3b3530', metalness: .82, roughness: .28, envMapIntensity: 1.5 });

      // ノートの厚紙裏表紙とページ束
      sc.add(T.mesh(T.slab(T.rectPts(PW + .18, PD + .18), .10, TY, TY + .08, .02), craft));
      sc.add(T.mesh(T.slab(T.rectPts(PW, PD), .04, TY + .08, -.002, .005), pageSide));

      // 最上面の方眼ノートページ(高精細 CanvasTexture)
      const cw = Math.min(1536, Math.round(768 * T.fineness()));
      const ch = Math.round(cw * (PD / PW));
      sc.nbBase = makeNotebookBase(cw, ch, n);
      sc.paperCanvas = document.createElement('canvas');
      sc.paperCanvas.width = cw; sc.paperCanvas.height = ch;
      sc.paperCtx = sc.paperCanvas.getContext('2d');
      sc.paperTex = new THREE.CanvasTexture(sc.paperCanvas);
      sc.paperTex.colorSpace = THREE.SRGBColorSpace;
      sc.paperTex.anisotropy = 16;
      sc.add(T.mesh(T.flat(PW, PD), T.std({ map: sc.paperTex, roughness: .88, envMapIntensity: .2 }), { cast: false, at: [0, PAPER_Y, 0] }));

      // 左端の金属ツインリング(14個)
      const ringGeo = new THREE.TorusGeometry(.16, .026, T.sm(10, 6), T.sm(24, 16));
      const rings = [];
      for (let i = 0; i < 14; i++) {
        const z = -PD / 2 + PD * (.07 + i * (.86 / 13));
        const r1 = ringGeo.clone(); r1.translate(-PW / 2 + .09, (TY + .04) / 2, z - .025); rings.push(r1);
        const r2 = ringGeo.clone(); r2.translate(-PW / 2 + .09, (TY + .04) / 2, z + .025); rings.push(r2);
      }
      sc.add(T.mesh(T.merge(rings), wire));
      sc.hoverEdge = null;
      sc.drawAnim = null;
    },
    view({ port }) {
      const xL = -PW / 2 - .28, xR = PW / 2 + .22, d = PD / 2 + .18;
      return { pitch: port ? 1.38 : 1.30, fov: 16, pts: [[xL, TY, -d], [xR, TY, -d], [xL, TY, d], [xR, TY, d]], pad: [.01, .01, .01, .01], key: `${n}:${port}` };
    },
    cell(ray, t, on, cx, cy) {
      const p = on(cx, cy, .01); if (!p || !t.b) return null;
      const nn = t.b.n || n, { stepW, x0, z0 } = gridMetrics(nn), hc = nn * (nn + 1);
      let best = null, bd = stepW * .36;
      for (let r = 0; r <= nn; r++) for (let c = 0; c < nn; c++) {
        const x = x0 + (c + .5) * stepW, z = z0 + r * stepW;
        if (Math.abs(p.x - x) > stepW * .48) continue;
        const d = Math.hypot((p.x - x) * .65, p.z - z);
        if (d < bd) { bd = d; best = 'e' + (r * nn + c); }
      }
      for (let r = 0; r < nn; r++) for (let c = 0; c <= nn; c++) {
        const x = x0 + c * stepW, z = z0 + (r + .5) * stepW;
        if (Math.abs(p.z - z) > stepW * .48) continue;
        const d = Math.hypot(p.x - x, (p.z - z) * .65);
        if (d < bd) { bd = d; best = 'e' + (hc + r * (nn + 1) + c); }
      }
      return best;
    },
    hover(k, t) {
      const e = k && k[0] === 'e' ? +k.slice(1) : null;
      const valid = e != null && t.legalSet && t.legalSet.has(e) ? e : null;
      if (t.hoverEdge !== valid) {
        t.hoverEdge = valid;
        if (t.b && t.A) { drawNotebook(t, t.b, t.A, performance.now()); t.dirty = true; }
      }
      return null;
    },
    before(R, t) {
      if (!t.hk && t.hoverEdge != null) {
        t.hoverEdge = null;
        if (t.b && t.A) { drawNotebook(t, t.b, t.A, performance.now()); t.dirty = true; }
      }
    },
    tick(t, now) {
      const a = t.drawAnim;
      if (!a || !t.b || !t.A) return false;
      drawNotebook(t, t.b, t.A, now);
      t.dirty = true;
      if (now >= a.end) { t.drawAnim = null; return false; }
      return true;
    },
  });
}

export function render(b, A) {
  const n = b.n || 4, t = T.show(defOf(n), A); if (!t) return false;
  window.BOARDKIT.pair(A, '赤(先手)', '#D8452E', '青(後手)', '#2F6FD0', b.score);
  const human = A.view.human && !A.view.outcome;
  const legal = new Set(human ? A.view.legal : []);
  t.b = b; t.legalSet = legal;

  const now = performance.now(), sp = A.speed;
  const st = t.state && t.state.h === A.handle && t.state.n === n ? t.state : null;
  let newEdge = -1;
  const newBoxes = new Set();
  if (st) {
    for (let e = 0; e < b.edgeBy.length; e++) if (st.edgeBy[e] < 0 && b.edgeBy[e] >= 0) { newEdge = e; break; }
    for (let i = 0; i < b.owner.length; i++) if (st.owner[i] < 0 && b.owner[i] >= 0) newBoxes.add(i);
  }
  if (newEdge >= 0 && !A.reduce) {
    const dur = 240 * sp, boxDur = newBoxes.size ? 220 * sp : 0, boxAt = now + dur * .72;
    const end = newBoxes.size ? boxAt + boxDur : now + dur;
    t.drawAnim = { edge: newEdge, at: now, dur, boxes: newBoxes, boxAt, boxDur, end };
    A.anim((end - now) / sp + 40);
    A.land(0);
  } else {
    t.drawAnim = null;
  }

  const sig = `${A.handle}|${n}|${b.edgeBy.join(',')}|${b.owner.join(',')}|${b.last}|${A.name(0)}|${A.name(1)}|${t.hoverEdge}`;
  if (t.pSig !== sig || t.drawAnim) {
    t.pSig = sig;
    drawNotebook(t, b, A, now);
    t.dirty = true;
  }
  t.state = { h: A.handle, n, edgeBy: b.edgeBy.slice(), owner: b.owner.slice() };
  t.setMarks([], 0);

  // 空き辺のクリック判定(3×3 / 4×4 / 5×5)
  let html = '';
  const totalEdges = b.edgeBy.length;
  for (let e = 0; e < totalEdges; e++) {
    if (b.edgeBy[e] >= 0) continue;
    const ew = edgeWorld(n, e), on = legal.has(e);
    const w = ew.h ? ew.stepW * .82 : ew.stepW * .42;
    const d = ew.h ? ew.stepW * .42 : ew.stepW * .82;
    html += T.hit(`data-e="${e}"`, [ew.x, .01, ew.z, w, d, .10], on, `辺 ${e + 1}`);
  }
  T.board(t, A, html, (d) => { if (d.e != null && legal.has(+d.e)) A.play(+d.e); }, {
    keyOf: (d) => (d.e != null ? 'e' + d.e : null),
  });
  return true;
}
export const defs = (k, v) => [defOf((v && v.n) || 4)];
