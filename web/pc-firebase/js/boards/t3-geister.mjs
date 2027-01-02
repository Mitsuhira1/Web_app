/* ガイスターの立体盤(2026-12-31): オーク机＋紫檀額縁＆真ちゅう細線の 6×6 木製市松盤(四隅に黒檀＋真ちゅう縁の脱出矢印)、
 * 左右(スマホ縦は上下)に藍灰フェルトの捕獲トレイ、磁器調の立体オバケ駒(前=黒い目、背中=真ちゅう台座の青/赤宝石)。
 * 自分の駒は奥向きで背中の宝石が見え、相手の駒はこちら向きで目だけ見える。長さの単位 = 1 マス、盤の上面が y = 0。 */
import * as T from './table3d.mjs';
import * as P from './t3-parts.mjs';
const { THREE, V, ss } = T;
const S = 1.0, B = 3.0, FR = .38, TY = -.46, RT = TY + .12;
const HOME_CELLS = [[25, 26, 27, 28, 31, 32, 33, 34], [1, 2, 3, 4, 7, 8, 9, 10]];
const cellXZ = (j) => [((j % 6) - 2.5) * S, (Math.floor(j / 6) - 2.5) * S];

/** 磁器調の立体オバケ胴体(裾が 7 波に広がる滑らかな形状) */
function buildGhostGeo() {
  const N = T.sm(48, 42), H = T.sm(20, 12), pos = [], ix = [];
  for (let j = 0; j <= H; j++) {
    const v = j / H;
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2;
      let r, y;
      if (v < .48) {
        const t = v / .48 * Math.PI / 2;
        r = Math.sin(t) * .295;
        y = .68 + Math.cos(t) * .285;
      } else {
        const t = (v - .48) / .52;
        r = .295 + t * t * .095 + t * .022 * Math.cos(a * 7);
        y = .68 - t * (.68 - .025 - .048 * (1 + Math.cos(a * 7)));
      }
      pos.push(Math.sin(a) * r, y, Math.cos(a) * r);
    }
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < N; i++) {
    const a = j * N + i, b = j * N + (i + 1) % N;
    ix.push(a, a + N, b, b, a + N, b + N);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

/** 盤面の細いマス境界線と四隅の脱出矢印(明暗どちらのマスでもくっきり見える黒檀＋真ちゅう縁取り) */
function boardOverlay(g) {
  g.strokeStyle = 'rgba(42,28,18,.34)'; g.lineWidth = .024;
  for (let i = -3; i <= 3; i++) {
    g.beginPath(); g.moveTo(i, -3); g.lineTo(i, 3); g.stroke();
    g.beginPath(); g.moveTo(-3, i); g.lineTo(3, i); g.stroke();
  }
  const corners = [[-2.5, -2.5, -Math.PI * .75], [2.5, -2.5, -Math.PI * .25], [-2.5, 2.5, Math.PI * .75], [2.5, 2.5, Math.PI * .25]];
  for (const [cx, cy, ang] of corners) {
    g.save(); g.translate(cx, cy); g.rotate(ang);
    g.fillStyle = 'rgba(54,34,20,.88)';
    g.strokeStyle = 'rgba(222,182,102,.96)';
    g.lineWidth = .042;
    g.beginPath();
    g.moveTo(.28, 0); g.lineTo(.01, -.21); g.lineTo(.01, -.08);
    g.lineTo(-.25, -.08); g.lineTo(-.25, .08); g.lineTo(.01, .08); g.lineTo(.01, .21);
    g.closePath(); g.fill(); g.stroke();
    g.restore();
  }
}

/** 捕獲トレイの置き場所(横長=左右に 2列×4段、縦長=上下に 8体 1列) */
function trayAt(mine, idx, port) {
  if (port) {
    const col = idx % 8, x = (col - 3.5) * .68, z = (mine ? 1 : -1) * (B + FR + .78) + .06;
    return V(x, RT, z);
  }
  const col = idx % 2, row = Math.floor(idx / 2), sx = mine ? 1 : -1;
  const x = sx * (B + FR + 1.0) + (col - .5) * .72;
  const z = (mine ? .55 : -.55) + (row - 1.5) * .80 + .16;
  return V(x, RT, z);
}

/** 捕獲した順番を記憶する(盤データには青/赤の数しか無いため、増えた順に並べて既存駒が動かないようにする) */
const capSeq = new Map();
function seqOf(key, handle, cap) {
  let q = capSeq.get(key);
  if (!q || q.handle !== handle) capSeq.set(key, (q = { handle, list: [] }));
  const cnt = (k) => q.list.filter((x) => x === k).length;
  while (q.list.length && (cnt(1) > cap.blue || cnt(2) > cap.red)) q.list.pop();
  const add = (cap.blue - cnt(1)) + (cap.red - cnt(2));
  if (add > 1) q.list = [];
  while (cnt(1) < cap.blue) q.list.push(1);
  while (cnt(2) < cap.red) q.list.push(2);
  return q.list;
}

const def = {
  name: 'geister', phone: 1536, ink: ['#fff6e4', '#ecdcc2'], bg: '#54406b',
  light: { at: [-5.6, 11.5, 4.8], key: 2.35, color: '#fff5e6', fill: .6, sky: '#fffaf2', ground: '#b99a6a', env: .48, span: 9, soft: 2.5 },
  need() { for (const k of ['walnut', 'maple', 'rosewood', 'felt']) T.tex(k); T.tex('felt-n', { color: false }); },
  build(sc) {
    P.ground(sc, TY, 'twill', '#54406b');
    const w = (name, rep, color, o = {}) => T.phy(Object.assign({ map: T.tex(name, { rep: [rep, rep] }), color, roughness: .46, clearcoat: .26, clearcoatRoughness: .32 }, o));
    const brass = P.brass();
    const rose = w('rosewood', 1, '#c8987a', { roughness: .38, clearcoat: .42, clearcoatRoughness: .22 });
    const felt = T.std({ map: T.tex('felt', { rep: [1.5, 1.5] }), normalMap: T.tex('felt-n', { color: false, rep: [1.5, 1.5] }), color: '#394657', roughness: .95, envMapIntensity: .35 });

    // 6×6 市松木盤
    const sq0 = [], sq1 = [];
    for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) ((r + c) & 1 ? sq1 : sq0).push([c - 2.5, r - 2.5]);
    sc.add(T.mesh(P.tiles(sq0, { s: S, y: 0, uvs: .26 }), w('maple', 1, '#e2cfa8', { roughness: .46, clearcoat: .22 }), { cast: false }));
    sc.add(T.mesh(P.tiles(sq1, { s: S, y: 0, uvs: .26 }), w('walnut', 1, '#9b8d72', { roughness: .50, clearcoat: .18 }), { cast: false }));
    const ov = T.drawn(6, 6, 140, boardOverlay, { mat: (t) => T.std({ map: t, transparent: true, roughness: .45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }) });
    ov.position.y = .003; sc.add(ov);

    // 紫檀の額縁＋真ちゅう細線
    sc.add(T.mesh(P.moulding(6, 6, [[0, -.03], [.005, .022], [.024, .042], [.065, .042], [.082, .026, 1], [.23, .026, 1], [.265, .048], [.315, .032], [FR, -.02], [FR, TY + .09], [FR - .035, TY + .035, 1], [FR - .06, TY]], { r0: .03, r1: .24, seg: 8, uvs: .2 }), rose));
    sc.add(T.mesh(P.moulding(6, 6, [[.088, .027], [.092, .034], [.104, .034], [.108, .027]], { r0: .03, r1: .03, seg: 4 }), brass, { cast: false }));

    // 捕獲トレイ(横長=左右、縦長=上下)
    const mkTray = (tw, td) => {
      const g = new THREE.Group(), e = .14, a = tw - e * 2, b = td - e * 2;
      T.mesh(P.moulding(a, b, [[0, RT - .02], [0, RT + .022], [.014, RT + .046], [.042, RT + .055], [.072, RT + .04], [.082, RT + .016, 1], [.105, RT + .006, 1], [.128, RT - .02], [.14, TY + .05], [.125, TY]], { r0: .05, r1: .18, seg: 8, uvs: .28 }), rose, { parent: g });
      T.mesh(P.moulding(a, b, [[.084, RT + .014], [.088, RT + .022], [.099, RT + .02], [.103, RT + .009]], { r0: .08, r1: .08, seg: 6 }), brass, { parent: g, cast: false });
      const fm = T.flat(a + .02, b + .02), u = fm.attributes.uv;
      for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * a * .45, u.getY(i) * b * .45);
      T.mesh(fm, felt, { parent: g, cast: false, at: [0, RT, 0] });
      sc.add(g); return g;
    };
    sc.wideTrays = [mkTray(1.80, 3.88), mkTray(1.80, 3.88)];
    sc.wideTrays[0].position.set(-(B + FR + 1.0), 0, -.55);
    sc.wideTrays[1].position.set(B + FR + 1.0, 0, .55);
    sc.portTrays = [mkTray(5.85, 1.08), mkTray(5.85, 1.08)];
    sc.portTrays[0].position.set(0, 0, -(B + FR + .78));
    sc.portTrays[1].position.set(0, 0, B + FR + .78);

    // オバケ駒ジオメトリ & 材質(Table インスタンス紐づけで安全破棄)
    sc.gG = {
      body: buildGhostGeo(),
      eye: new THREE.SphereGeometry(.046, T.sm(18, 10), T.sm(12, 7)),
      gem: new THREE.SphereGeometry(.088, T.sm(22, 14), T.sm(14, 9)),
      bezel: new THREE.TorusGeometry(.086, .016, T.sm(10, 6), T.sm(24, 18)),
    };
    sc.gM = {
      body: T.phy({ color: '#f6f0e3', roughness: .38, clearcoat: .32, clearcoatRoughness: .26, side: THREE.DoubleSide }),
      eye: T.phy({ color: '#1c1816', roughness: .18, clearcoat: .6 }),
      blue: T.phy({ color: '#246ee0', roughness: .12, clearcoat: 1.0, clearcoatRoughness: .06 }),
      red: T.phy({ color: '#d4332a', roughness: .12, clearcoat: 1.0, clearcoatRoughness: .06 }),
      brass,
    };
  },
  view({ port }) {
    const e = B + FR;
    if (port) return { pitch: 1.04, fov: 18, pts: [[-e, 0, -(e + 1.42)], [e, 0, -(e + 1.42)], [-e, TY, e + 1.42], [e, TY, e + 1.42], [0, 1.0, -e]], pad: [.01, .01, .01, .01], key: 'p' };
    const wx = e + 1.94;
    return { pitch: .96, fov: 17, pts: [[-wx, TY, e], [wx, TY, e], [-wx, .85, -e], [wx, .85, -e], [0, 1.0, -e]], pad: [.01, .01, .01, .01], key: 'w' };
  },
  cell(ray, t, on, cx, cy) {
    const p = on(cx, cy, .18); if (!p) return null;
    if (Math.abs(p.x) > B || Math.abs(p.z) > B) return null;
    const c = Math.floor(p.x / S + 3), r = Math.floor(p.z / S + 3);
    if (c < 0 || c > 5 || r < 0 || r > 5) return null;
    return 'c' + (r * 6 + c);
  },
  hover(k) {
    if (!k || k[0] !== 'c') return null;
    const [x, z] = cellXZ(+k.slice(1));
    return T.mark('hover', V(x, .012, z), { shape: 'square', s: S * .94 });
  },
  cancel(t) { t.A.sel = null; t.A.redraw(); },
};

function makeGhostMesh(t, gemKind) {
  const g = new THREE.Group();
  T.mesh(t.gG.body, t.gM.body, { parent: g });
  for (const s of [-1, 1]) {
    const e = T.mesh(t.gG.eye, t.gM.eye, { parent: g, cast: false });
    e.position.set(s * .096, .69, .292); e.scale.set(1, 1.38, .42);
  }
  if (gemKind === 1 || gemKind === 2) {
    const bz = T.mesh(t.gG.bezel, t.gM.brass, { parent: g, cast: false });
    bz.position.set(0, .56, -.310);
    const gm = T.mesh(t.gG.gem, gemKind === 1 ? t.gM.blue : t.gM.red, { parent: g, cast: false });
    gm.position.set(0, .56, -.322); gm.scale.set(1, 1, .58);
  }
  return g;
}

export function render(b, A) {
  const t = T.show(def, A); if (!t) return false;
  const Q = window.TWELVE; Q.prep(b, A);
  const port = t.port, flip = b.me === 1, ownSeat = flip ? 1 : 0;
  const setup = b.phase === 'setup', done = !!A.view.outcome, legal = A.legal, sel = A.selected;
  const home = HOME_CELLS[b.me] || [];
  t.wideTrays.forEach((g) => { g.visible = !port; });
  t.portTrays.forEach((g) => { g.visible = port; });

  const toDisp = (i) => (flip ? 35 - i : i);
  const fromDisp = (j) => (flip ? 35 - j : j);
  const mk = (gemKind, s = 1) => () => {
    const g = makeGhostMesh(t, gemKind);
    if (s !== 1) g.scale.setScalar(s);
    return t.piece(g, '', { foot: .78 * s, floor: 0, blobOp: .45 });
  };

  // 目標配置マップ(盤上の駒＋左右/上下トレイの捕獲済み駒)
  const want = new Map();
  for (let i = 0; i < 36; i++) {
    const p = b.board[i]; if (!p) continue;
    const j = toDisp(i), [x, z] = cellXZ(j);
    const isMine = b.owners[i] === ownSeat;
    const gem = p === 1 || p === 2 ? p : 0;
    // 終局公開時は相手駒も少し斜めに向けて背中の宝石が見えるようにする
    const yaw = isMine ? Math.PI : (done || b.me < 0 ? Math.PI * .72 : 0);
    const lift = sel === i && A.canPlay ? .18 : 0;
    want.set('b' + i, { key: 'g' + gem, cell: 'c' + j, pose: { p: V(x, lift, z), q: T.yaw(yaw), floor: 0 }, make: mk(gem, 1) });
  }
  const trayLists = {};
  for (const mine of [false, true]) {
    const seat = mine ? ownSeat : 1 - ownSeat;
    const list = seqOf('geister-t3-' + seat, A.handle, b.captured[seat] || { blue: 0, red: 0 });
    trayLists[seat] = list;
    list.forEach((gem, idx) => {
      const pos = trayAt(mine, idx, port);
      const yaw = mine ? Math.PI + .38 : Math.PI - .38;
      want.set(`t${seat}_${idx}`, { key: 'tg' + gem, cell: null, pose: { p: pos, q: T.yaw(yaw), floor: RT }, make: mk(gem, .84) });
    });
  }

  // ---- 差分アニメ判定(配置入替・通常移動・捕獲飛行・角からの脱出)
  const st = t.state, now = performance.now(), sp = A.speed;
  const fresh = !!(st && st.h === A.handle && st.port === port && st.flip === flip && t.pieces.size > 0);
  const lf = b.lastFrom, lt = b.lastTo;
  const swapped = fresh && setup && st.b.phase === 'setup' && lf >= 0 && lt >= 0 && lf !== lt &&
    b.board[lf] && b.board[lt] && b.board[lf] === st.b.board[lt] && b.board[lt] === st.b.board[lf] &&
    (st.b.board[lf] !== b.board[lf] || st.b.board[lt] !== b.board[lt]);
  const stepped = fresh && !setup && st.mv + 1 === A.view.moves && lf >= 0 && lt >= 0 &&
    st.b.board[lf] && b.board[lt] && !b.board[lf];
  const escaped = fresh && !setup && st.mv + 1 === A.view.moves && lf >= 0 && lt < 0 &&
    st.b.board[lf] && !b.board[lf];

  let capSeat = -1, capIdx = -1;
  if (stepped && st.b.board[lt]) {
    for (const seat of [0, 1]) {
      const prevTot = st.b.captured[seat].blue + st.b.captured[seat].red;
      const curTot = b.captured[seat].blue + b.captured[seat].red;
      if (curTot === prevTot + 1) { capSeat = seat; capIdx = curTot - 1; break; }
    }
  }

  let end = 0;
  const hasAnim = (swapped || stepped || escaped) && !A.reduce;
  T.sync(t, want, {
    fresh, speed: sp * .7, reduce: A.reduce,
    plan: !hasAnim ? null : (c) => {
      if (swapped) {
        const pa = c.take('b' + lf), pb = c.take('b' + lt);
        const wa = c.need('b' + lt), wb = c.need('b' + lf);
        if (pa && pb && wa && wb) {
          c.adopt(pa, 'b' + lt, wa); c.adopt(pb, 'b' + lf, wb);
          const dur = (st.dragged ? 210 : 320) * sp;
          const arcSwap = (sign) => (u, p, a, b2) => {
            const h = ss(0, 1, u), dx = b2.p.x - a.p.x, dz = b2.p.z - a.p.z, l = Math.hypot(dx, dz) || 1;
            const side = Math.sin(Math.PI * h) * .28 * sign;
            p.g.position.set(
              a.p.x + dx * h - (dz / l) * side,
              a.p.y + (b2.p.y - a.p.y) * h + Math.sin(Math.PI * h) * .38,
              a.p.z + dz * h + (dx / l) * side
            );
            p.g.quaternion.copy(b2.q);
          };
          end = Math.max(end, t.go(pa, wa.pose, { at: now, dur, ease: arcSwap(1), land: () => A.sfx('WOOD', 0, { volume: .55, rate: 1.06 }) }));
          end = Math.max(end, t.go(pb, wb.pose, { at: now, dur, ease: arcSwap(-1) }));
        }
        return;
      }
      if (stepped) {
        const mover = c.take('b' + lf), wTo = c.need('b' + lt);
        if (mover && wTo) {
          const dur = (st.dragged ? 165 : 295) * sp;
          let activeMover = mover;
          if (mover.key !== wTo.key) {
            const p0 = mover.g.position.clone(), q0 = mover.g.quaternion.clone();
            t.drop(mover);
            activeMover = c.make('b' + lt, wTo);
            t.put(activeMover, { p: p0, q: q0, floor: 0 });
          } else {
            c.adopt(mover, 'b' + lt, wTo);
          }
          end = Math.max(end, t.go(activeMover, wTo.pose, { at: now, dur, hop: st.dragged ? .08 : .42, land: () => A.sfx('WOOD', 0, { volume: .65, rate: .98 }) }));
        }
        if (capSeat >= 0 && capIdx >= 0) {
          const slotT = `t${capSeat}_${capIdx}`;
          const victim = c.take('b' + lt), wTray = c.need(slotT);
          if (victim && wTray) {
            // 捕獲された相手駒は色が判明した新メッシュへ差し替えて、元のマスからトレイへ弧を描いて飛ぶ
            const startPos = victim.g.position.clone(), startQ = victim.g.quaternion.clone();
            t.drop(victim);
            const np = c.make(slotT, wTray);
            t.put(np, { p: startPos, q: startQ, floor: 0 });
            const far = Math.hypot(startPos.x - wTray.pose.p.x, startPos.z - wTray.pose.p.z);
            const at = now + (st.dragged ? 40 : 120) * sp;
            const dur = (420 + far * 35) * sp;
            end = Math.max(end, t.go(np, wTray.pose, { at, dur, hop: 1.35, ease: 'fly', land: () => A.sfx('WOOD', 0, { volume: .5, rate: 1.15 }) }));
          }
        }
        return;
      }
      if (escaped) {
        const escP = c.take('b' + lf);
        if (escP) {
          escP.slot = null; escP.cell = null;
          const j = toDisp(lf), [x, z] = cellXZ(j);
          const outP = V(x + (x < 0 ? -1.25 : 1.25), .65, z + (z < 0 ? -1.25 : 1.25));
          const dur = 520 * sp;
          end = Math.max(end, t.go(escP, { p: outP, q: escP.g.quaternion.clone(), floor: 0 }, {
            at: now, dur, hop: .55, ease: 'fly',
            land: () => { t.drop(escP); },
          }));
        }
      }
    },
  });
  if (end > now) { A.anim((end - now) / sp + 40); A.land(Math.max(0, (end - now) / sp - 25)); }

  // ---- 盤面マーカー(直前の手・選択枠・移動先/入替先候補・脱出可能角)
  const Mk = [];
  if (!setup && lt >= 0 && b.board[lt]) {
    const [x, z] = cellXZ(toDisp(lt));
    Mk.push(T.mark('last', V(x, .012, z), { shape: 'square', s: S * .92 }));
  }
  if (sel != null && A.canPlay) {
    const [sx, sz] = cellXZ(toDisp(sel));
    Mk.push(T.mark('sel', V(sx, .014, sz), { shape: 'square', s: S * .92 }));
    if (A.hints !== false) {
      if (setup) {
        const a = home.indexOf(sel);
        if (a >= 0) {
          home.forEach((cell, idx) => {
            if (idx === a) return;
            const mv = Math.min(a, idx) * 8 + Math.max(a, idx);
            if (legal.has(mv)) {
              const [tx, tz] = cellXZ(toDisp(cell));
              Mk.push(T.mark('able', V(tx, .016, tz), { shape: 'spot', r: .45, ring: true, color: '#1fb9d8', op: .95 }));
            }
          });
        }
      } else {
        for (const m of legal) {
          if (m < 2000 && Math.floor(m / 36) === sel) {
            const [tx, tz] = cellXZ(toDisp(m % 36));
            Mk.push(T.mark('able', V(tx, .016, tz), { shape: 'spot', r: .26, ring: true, color: '#1fb9d8', op: .95 }));
          }
        }
      }
    }
  }
  if (!setup && A.canPlay) {
    for (const m of legal) {
      if (m >= 2000) {
        const [ex, ez] = cellXZ(toDisp(m - 2000));
        Mk.push(T.mark('win', V(ex, .015, ez), { shape: 'spot', r: .44 }));
      }
    }
  }
  t.setMarks(Mk, end && !A.reduce ? end : 0);
  t.state = { h: A.handle, mv: A.view.moves, b: { phase: b.phase, board: b.board.slice(), captured: b.captured.map((x) => ({ ...x })) }, port, flip, dragged: false };

  // ---- クリック・ドラッグ当たり判定
  const isTargetCell = (i) => {
    if (!A.canPlay || sel == null || sel === i) return false;
    if (setup) {
      const a = home.indexOf(sel), z = home.indexOf(i);
      return a >= 0 && z >= 0 && legal.has(Math.min(a, z) * 8 + Math.max(a, z));
    }
    return legal.has(sel * 36 + i);
  };
  let html = '';
  for (let j = 0; j < 36; j++) {
    const i = fromDisp(j), [x, z] = cellXZ(j);
    const own = b.me >= 0 && b.owners[i] === b.me;
    const on = A.canPlay && (own || isTargetCell(i));
    const kindTxt = b.board[i] === 1 ? '青オバケ' : b.board[i] === 2 ? '赤オバケ' : b.board[i] === 3 ? '相手オバケ' : '空き';
    html += T.hit(`data-src="${i}" data-geister-cell="${i}"`, [x, 0, z, S, S, b.board[i] ? .92 : .16], on, `${Math.floor(j / 6) + 1}行${(j % 6) + 1}列・${kindTxt}`);
  }

  const pickCell = (idx) => {
    if (!A.canPlay) return;
    if (sel != null && sel !== idx) {
      if (setup) {
        const a = home.indexOf(sel), z = home.indexOf(idx);
        const mv = Math.min(a, z) * 8 + Math.max(a, z);
        if (a >= 0 && z >= 0 && legal.has(mv)) return A.play(mv);
      } else {
        const mv = sel * 36 + idx;
        if (legal.has(mv)) return A.play(mv);
      }
    }
    if (b.owners[idx] !== b.me) return;
    A.sel = sel === idx ? null : { kind: 'geister', seat: b.me, moves: A.view.moves, index: idx };
    A.redraw();
  };

  const canMoveFrom = (from) => {
    if (!A.canPlay || b.owners[from] !== b.me) return false;
    if (setup) return home.includes(from);
    for (const m of legal) if (m < 2000 && Math.floor(m / 36) === from) return true;
    return false;
  };
  const drag = A.canPlay ? {
    lift: .42,
    can: (k) => k && k[0] === 'c' && canMoveFrom(fromDisp(+k.slice(1))),
    ok: (k, to) => {
      if (!k || !to || k[0] !== 'c' || to[0] !== 'c') return false;
      const from = fromDisp(+k.slice(1)), dst = fromDisp(+to.slice(1));
      if (from === dst) return false;
      if (setup) {
        const a = home.indexOf(from), z = home.indexOf(dst);
        return a >= 0 && z >= 0 && legal.has(Math.min(a, z) * 8 + Math.max(a, z));
      }
      return legal.has(from * 36 + dst);
    },
    start: (k) => {
      const from = fromDisp(+k.slice(1));
      if (sel !== from) { A.sel = { kind: 'geister', seat: b.me, moves: A.view.moves, index: from }; A.redraw(); }
    },
    cellAt: (p) => {
      if (Math.abs(p.x) > B || Math.abs(p.z) > B) return null;
      const c = Math.floor(p.x / S + 3), r = Math.floor(p.z / S + 3);
      return c < 0 || c > 5 || r < 0 || r > 5 ? null : 'c' + (r * 6 + c);
    },
    drop: (k, to) => {
      const from = fromDisp(+k.slice(1)), dst = fromDisp(+to.slice(1));
      let mv = -1;
      if (setup) {
        const a = home.indexOf(from), z = home.indexOf(dst);
        if (a >= 0 && z >= 0) mv = Math.min(a, z) * 8 + Math.max(a, z);
      } else mv = from * 36 + dst;
      if (!legal.has(mv)) return false;
      t.state.dragged = true;
      A.play(mv);
      return true;
    },
  } : null;

  T.board(t, A, html, (d) => { if (d.src != null) pickCell(Number(d.src)); }, {
    drag,
    keyOf: (d) => (d.src != null ? 'c' + toDisp(Number(d.src)) : null),
  });
  Q.acts(b, A);
  return true;
}
export const defs = () => [def];
