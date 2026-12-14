"use strict";
/* ======================================================================
 * Fourier Web版
 * Android版 (Kotlin + Jetpack Compose) の移植。数学・文言・配色は原作どおり。
 * ビルドなし・外部ライブラリなしの静的Webアプリ (GitHub Pages想定)。
 * ====================================================================== */

/* ------------------------------------------------------------------
 *  波形の定義 (Fourier.kt)
 * ------------------------------------------------------------------ */

const WaveKind = {
  SQUARE: "SQUARE", SAW: "SAW", TRIANGLE: "TRIANGLE", PULSE: "PULSE",
  HALF: "HALF", FULL: "FULL", PARABOLA: "PARABOLA", DRAWN: "DRAWN",
};
const WAVE_LABEL = {
  SQUARE: "矩形波", SAW: "のこぎり波", TRIANGLE: "三角波", PULSE: "パルス波",
  HALF: "半波整流", FULL: "全波整流", PARABOLA: "放物線波", DRAWN: "指でなぞる",
};
const WAVE_ORDER = ["SQUARE", "SAW", "TRIANGLE", "PULSE", "HALF", "FULL", "PARABOLA", "DRAWN"];
const PeriodMode = { TWO_PI: "TWO_PI", ONE_SEC: "ONE_SEC", CUSTOM: "CUSTOM" };

function defaultParams() {
  return {
    kind: WaveKind.SQUARE, amp: 1.0, periodMode: PeriodMode.TWO_PI,
    customPeriod: 0.5, duty: 0.25, maxN: 15, drawn: null, drawnPeriod: 2.0,
  };
}
function periodOf(p) {
  if (p.kind === WaveKind.DRAWN) return p.drawnPeriod;
  if (p.periodMode === PeriodMode.TWO_PI) return 2 * Math.PI;
  if (p.periodMode === PeriodMode.ONE_SEC) return 1.0;
  return p.customPeriod;
}
function frac(x) { return x - Math.floor(x); }

/** u = t / T (周期で正規化した時間) における波形の値 */
function evalWave(p, u) {
  const a = p.amp;
  const v = frac(u);
  switch (p.kind) {
    case WaveKind.SQUARE: return v < 0.5 ? a : -a;
    case WaveKind.SAW: return a * (2 * frac(u + 0.5) - 1);
    case WaveKind.TRIANGLE:
      return a * (v < 0.25 ? 4 * v : v < 0.75 ? 2 - 4 * v : 4 * v - 4);
    case WaveKind.PULSE: return v < p.duty ? a : 0.0;
    case WaveKind.HALF: return v < 0.5 ? a * Math.sin(2 * Math.PI * v) : 0.0;
    case WaveKind.FULL: return a * Math.sin(Math.PI * v);
    case WaveKind.PARABOLA: {
      const x = 2 * frac(u + 0.5) - 1;
      return a * x * x;
    }
    case WaveKind.DRAWN: {
      const arr = p.drawn;
      if (!arr || arr.length === 0) return 0.0;
      const m = arr.length;
      const x = v * m;
      const i0 = Math.min(Math.max(Math.floor(x), 0), m - 1);
      const i1 = (i0 + 1) % m;
      const t = x - Math.floor(x);
      return arr[i0] * (1 - t) + arr[i1] * t;
    }
  }
  return 0.0;
}

/** ホーム画面のカード用プレビュー(2周期, -1..1 に正規化) */
function previewValues(kind, points) {
  points = points || 181;
  const out = new Float64Array(points);
  if (kind === WaveKind.DRAWN) {
    for (let i = 0; i < points; i++) {
      const t = 2.0 * i / (points - 1);
      out[i] = 0.55 * Math.sin(2 * Math.PI * t) + 0.3 * Math.sin(6 * Math.PI * t + 1) + 0.15 * Math.cos(10 * Math.PI * t);
    }
    return out;
  }
  const p = defaultParams(); p.kind = kind;
  let lo = Infinity, hi = -Infinity;
  const raw = new Float64Array(points);
  for (let i = 0; i < points; i++) {
    raw[i] = evalWave(p, 2.0 * i / (points - 1));
    if (raw[i] < lo) lo = raw[i];
    if (raw[i] > hi) hi = raw[i];
  }
  const span = Math.max(hi - lo, 1e-9);
  for (let i = 0; i < points; i++) out[i] = 2 * (raw[i] - lo) / span - 1;
  return out;
}

/* ------------------------------------------------------------------
 *  フーリエ係数
 *  f(t) = a0/2 + Σ ( an cos nω0t + bn sin nω0t ),  ω0 = 2π/T
 * ------------------------------------------------------------------ */

function computeCoeffs(p) {
  const n = p.maxN;
  const a = new Float64Array(n + 1);
  const b = new Float64Array(n + 1);
  const amp = p.amp;
  let dc = 0.0;
  switch (p.kind) {
    case WaveKind.SQUARE:
      for (let k = 1; k <= n; k++) if (k % 2 === 1) b[k] = 4 * amp / (k * Math.PI);
      break;
    case WaveKind.SAW:
      for (let k = 1; k <= n; k++) b[k] = (k % 2 === 1 ? 1.0 : -1.0) * 2 * amp / (k * Math.PI);
      break;
    case WaveKind.TRIANGLE:
      for (let k = 1; k <= n; k++) if (k % 2 === 1) {
        const sign = ((k - 1) / 2) % 2 === 0 ? 1.0 : -1.0;
        b[k] = sign * 8 * amp / (k * k * Math.PI * Math.PI);
      }
      break;
    case WaveKind.PULSE: {
      const d = p.duty;
      dc = amp * d;
      for (let k = 1; k <= n; k++) {
        a[k] = amp * Math.sin(2 * Math.PI * k * d) / (k * Math.PI);
        b[k] = amp * (1 - Math.cos(2 * Math.PI * k * d)) / (k * Math.PI);
      }
      break;
    }
    case WaveKind.HALF:
      dc = amp / Math.PI;
      if (n >= 1) b[1] = amp / 2;
      for (let k = 2; k <= n; k++) if (k % 2 === 0) a[k] = -2 * amp / (Math.PI * (k * k - 1));
      break;
    case WaveKind.FULL:
      dc = 2 * amp / Math.PI;
      for (let k = 1; k <= n; k++) a[k] = -4 * amp / (Math.PI * (4.0 * k * k - 1));
      break;
    case WaveKind.PARABOLA:
      dc = amp / 3;
      for (let k = 1; k <= n; k++) a[k] = (k % 2 === 0 ? 1.0 : -1.0) * 4 * amp / (k * k * Math.PI * Math.PI);
      break;
    case WaveKind.DRAWN: {
      // なぞった1周期を等間隔サンプルとして数値積分(離散フーリエ変換)。
      // cos/sin は (k·j) mod m の表引きにして三角関数の呼び出しを m 回に抑える
      const arr = p.drawn || new Float32Array(1);
      const m = arr.length;
      const cosT = new Float64Array(m), sinT = new Float64Array(m);
      for (let i = 0; i < m; i++) {
        cosT[i] = Math.cos(2 * Math.PI * i / m);
        sinT[i] = Math.sin(2 * Math.PI * i / m);
      }
      let s0 = 0.0;
      for (let j = 0; j < m; j++) s0 += arr[j];
      dc = s0 / m;
      for (let k = 1; k <= n; k++) {
        let sa = 0.0, sb = 0.0, idx = 0;
        for (let j = 0; j < m; j++) {
          sa += arr[j] * cosT[idx];
          sb += arr[j] * sinT[idx];
          idx += k;
          if (idx >= m) idx -= m;
        }
        a[k] = 2 * sa / m;
        b[k] = 2 * sb / m;
      }
      break;
    }
  }
  // 丸め誤差で残る極小値を 0 にする
  // なぞった波形は Float で記録しているので、それ以下の誤差は 0 とみなす
  const eps = p.kind === WaveKind.DRAWN ? 1e-5 : 1e-12 * Math.max(amp, 1e-6);
  if (Math.abs(dc) < eps) dc = 0.0;
  for (let k = 1; k <= n; k++) {
    if (Math.abs(a[k]) < eps) a[k] = 0.0;
    if (Math.abs(b[k]) < eps) b[k] = 0.0;
  }
  return { dc, a, b };
}

/** 足し合わせる1項。n = 0 は定数項(a に値を持つ) */
class Step {
  constructor(n, a, b) { this.n = n; this.a = a; this.b = b; }
  get amp() { return this.n === 0 ? Math.abs(this.a) : Math.hypot(this.a, this.b); }
  value(u) {
    if (this.n === 0) return this.a;
    const th = 2 * Math.PI * this.n * u;
    return this.a * Math.cos(th) + this.b * Math.sin(th);
  }
  /**
   * target 付近で、この項が最大になる u を返す(番号バッジの位置)。
   * 表示範囲 lo..hi に山が無いときは target をそのまま返す(曲線上に置く)
   */
  peakU(target, lo, hi) {
    lo = lo === undefined ? 0.03 : lo;
    hi = hi === undefined ? 1.97 : hi;
    if (this.n === 0) return target;
    const phi = Math.atan2(this.a, this.b);
    const per = 1.0 / this.n;
    const u0 = (Math.PI / 2 - phi) / (2 * Math.PI * this.n);
    const m = Math.round((target - u0) / per);
    let u = u0 + m * per;
    if (u < lo) u += per;
    if (u > hi) u -= per;
    return (u >= lo && u <= hi) ? u : target;
  }
  get label() { return String(this.n); }
}

/** 画面表示用の解析結果 */
class Analysis {
  constructor(p) {
    this.p = p;
    this.n = p.maxN;
    this.coeffs = computeCoeffs(p);
    this.steps = [];
    if (this.coeffs.dc !== 0.0) this.steps.push(new Step(0, this.coeffs.dc, 0.0));
    for (let k = 1; k <= this.n; k++) {
      if (this.coeffs.a[k] !== 0.0 || this.coeffs.b[k] !== 0.0) {
        this.steps.push(new Step(k, this.coeffs.a[k], this.coeffs.b[k]));
      }
    }
    /** n → steps のインデックス(無ければ -1) */
    this.stepOfN = new Int32Array(this.n + 1).fill(-1);
    this.steps.forEach((s, i) => { this.stepOfN[s.n] = i; });

    const stepCount = this.steps.length;
    this._sN = new Int32Array(stepCount);
    this._sA = new Float64Array(stepCount);
    this._sB = new Float64Array(stepCount);
    this.steps.forEach((s, i) => { this._sN[i] = s.n; this._sA[i] = s.a; this._sB[i] = s.b; });

    // 周期関数なので1周期を細かく見れば足りる。全段階の誤差と範囲を1回の走査で求める
    const m = 1024;
    const e2 = new Float64Array(stepCount + 1);
    let lo = 0.0, hi = 0.0;
    for (let j = 0; j < m; j++) {
      const u = j / m;
      const f = evalWave(p, u);
      if (f < lo) lo = f;
      if (f > hi) hi = f;
      e2[0] += f * f;
      let run = 0.0;
      this._forEachTerm(u, stepCount, (idx, v) => {
        run += v;
        const d = f - run;
        e2[idx + 1] += d * d;
        if (run < lo) lo = run;
        if (run > hi) hi = run;
      });
    }
    this.rms = new Float64Array(stepCount + 1);
    for (let i = 0; i <= stepCount; i++) this.rms[i] = Math.sqrt(e2[i] / m);
    const span = Math.max(hi - lo, 1e-6);
    this.yMin = lo - span * 0.08;
    this.yMax = hi + span * 0.08;
    let maxAmp = 1.0;
    if (stepCount > 0) {
      maxAmp = 0;
      for (const s of this.steps) if (s.amp > maxAmp) maxAmp = s.amp;
    }
    this.maxAmp = Math.max(maxAmp, 1e-9);
  }

  /**
   * u における各項の値を、項の順に emit(インデックス, 値) で渡す(limit 項まで)。
   * cos(nθ), sin(nθ) は回転の漸化式で求めるので、三角関数は1点につき1組だけ
   */
  _forEachTerm(u, limit, emit) {
    const stepCount = this.steps.length;
    const end = limit < stepCount ? limit : stepCount;
    if (end <= 0) return;
    const th = 2 * Math.PI * u;
    const c1 = Math.cos(th), s1 = Math.sin(th);
    let c = 1.0, s = 0.0, order = 0;
    for (let i = 0; i < end; i++) {
      const target = this._sN[i];
      while (order < target) {
        const c2 = c * c1 - s * s1;
        s = s * c1 + c * s1;
        c = c2;
        order++;
      }
      emit(i, target === 0 ? this._sA[i] : this._sA[i] * c + this._sB[i] * s);
    }
  }

  /** u における最初の k 項の和 */
  partialSum(u, k) {
    let sum = 0.0;
    this._forEachTerm(u, k, (i, v) => { sum += v; });
    return sum;
  }

  /**
   * u0 から span 周期を pts 点で評価する。
   * base = 最初の count−1 項の和、term = count 番目の項(count = 0 なら両方 0)
   */
  fillSums(u0, span, pts, count, base, term) {
    const last = count - 1;
    for (let i = 0; i < pts; i++) {
      const u = u0 + span * i / (pts - 1);
      let b = 0.0, t = 0.0;
      this._forEachTerm(u, count, (idx, v) => { if (idx === last) t = v; else b += v; });
      base[i] = b;
      term[i] = t;
    }
  }

  /** steps[from until count] の各項を out[idx − from] に評価する */
  fillTerms(u0, span, pts, from, count, out) {
    for (let i = 0; i < pts; i++) {
      const u = u0 + span * i / (pts - 1);
      this._forEachTerm(u, count, (idx, v) => { if (idx >= from) out[idx - from][i] = v; });
    }
  }
}

/* ------------------------------------------------------------------
 *  文字列表示 (Fourier.kt)
 * ------------------------------------------------------------------ */

function fmt(x, digits) {
  const s = x.toFixed(digits);
  if (s.startsWith("-") && /^[0.]+$/.test(s.slice(1))) return s.slice(1);
  return s;
}
function isTwoPi(t) { return Math.abs(t - 2 * Math.PI) < 1e-9; }
function isOneSec(t) { return Math.abs(t - 1.0) < 1e-12; }
function periodText(t) { return isTwoPi(t) ? "2π" : fmt(t, 2) + " s"; }
function omegaText(t) {
  return isTwoPi(t) ? "ω₀ = 2π/T = 1" : "ω₀ = 2π/T = " + fmt(2 * Math.PI / t, 4) + " rad/s";
}
/** sin(…) の中身。T=2π なら nt、T=1 なら 2nπt、それ以外は nω₀t */
function argStr(n, t) {
  if (isTwoPi(t)) return n === 1 ? "t" : n + "t";
  if (isOneSec(t)) return n === 1 ? "2πt" : (2 * n) + "πt";
  return n === 1 ? "ω₀t" : n + "ω₀t";
}
function stepParts(st, period, digits) {
  if (st.n === 0) return [{ neg: st.a < 0, body: fmt(Math.abs(st.a), digits) }];
  const parts = [];
  if (st.a !== 0.0) parts.push({ neg: st.a < 0, body: fmt(Math.abs(st.a), digits) + " cos(" + argStr(st.n, period) + ")" });
  if (st.b !== 0.0) parts.push({ neg: st.b < 0, body: fmt(Math.abs(st.b), digits) + " sin(" + argStr(st.n, period) + ")" });
  return parts;
}
/** 先頭は符号のみ、2つ目以降は " + " / " − " でつなぐ */
function joinParts(parts, leading) {
  let s = "";
  parts.forEach((pt, i) => {
    if (i === 0 && leading) {
      if (pt.neg) s += "−";
    } else {
      s += pt.neg ? " − " : " + ";
    }
    s += pt.body;
  });
  return s;
}
function definitionText(kind) {
  switch (kind) {
    case WaveKind.SQUARE: return "f(t) = A (0≤t<T/2),  −A (T/2≤t<T)";
    case WaveKind.SAW: return "f(t) = 2At/T  (−T/2<t<T/2)";
    case WaveKind.TRIANGLE: return "f(t) = 4At/T (|t|≤T/4) で折り返す三角波";
    case WaveKind.PULSE: return "f(t) = A (0≤t<dT),  0 (dT≤t<T)";
    case WaveKind.HALF: return "f(t) = A sin(ω₀t) (0≤t<T/2),  0 (T/2≤t<T)";
    case WaveKind.FULL: return "f(t) = A |sin(πt/T)|";
    case WaveKind.PARABOLA: return "f(t) = A (2t/T)²  (−T/2<t<T/2)";
    case WaveKind.DRAWN: return "指でなぞった1周期(値は −1〜1)";
  }
  return "";
}
function paramText(p) {
  if (p.kind === WaveKind.DRAWN) return "T = " + periodText(periodOf(p));
  if (p.kind === WaveKind.PULSE) {
    return "A = " + fmt(p.amp, 1) + ",  T = " + periodText(periodOf(p)) + ",  d = " + fmt(p.duty, 2);
  }
  return "A = " + fmt(p.amp, 1) + ",  T = " + periodText(periodOf(p));
}
function coefficientLines(kind) {
  switch (kind) {
    case WaveKind.SQUARE: return ["a₀ = 0,  aₙ = 0", "bₙ = 4A/(nπ)   (n が奇数)", "bₙ = 0   (n が偶数)"];
    case WaveKind.SAW: return ["a₀ = 0,  aₙ = 0", "bₙ = (−1)ⁿ⁺¹ · 2A/(nπ)"];
    case WaveKind.TRIANGLE: return ["a₀ = 0,  aₙ = 0", "bₙ = (−1)^((n−1)/2) · 8A/(n²π²)   (n が奇数)", "bₙ = 0   (n が偶数)"];
    case WaveKind.PULSE: return ["a₀/2 = A·d", "aₙ = A·sin(2πnd) / (nπ)", "bₙ = A·(1 − cos 2πnd) / (nπ)"];
    case WaveKind.HALF: return ["a₀/2 = A/π", "b₁ = A/2,  bₙ = 0 (n ≥ 2)", "aₙ = −2A / {π(n²−1)}   (n が偶数)", "aₙ = 0   (n が奇数)"];
    case WaveKind.FULL: return ["a₀/2 = 2A/π", "aₙ = −4A / {π(4n²−1)}", "bₙ = 0"];
    case WaveKind.PARABOLA: return ["a₀/2 = A/3", "aₙ = (−1)ⁿ · 4A/(n²π²)", "bₙ = 0"];
    case WaveKind.DRAWN: return [
      "なぞった波形を数値積分して算出",
      "aₙ = (2/T) ∫ f(t) cos(nω₀t) dt",
      "bₙ = (2/T) ∫ f(t) sin(nω₀t) dt",
    ];
  }
  return [];
}
function symbolicSeries(kind) {
  switch (kind) {
    case WaveKind.SQUARE: return ["f(t) = (4A/π) Σ (1/n) sin(nω₀t)", "        n = 1, 3, 5, …"];
    case WaveKind.SAW: return ["f(t) = (2A/π) Σ ((−1)ⁿ⁺¹/n) sin(nω₀t)", "        n = 1, 2, 3, …"];
    case WaveKind.TRIANGLE: return ["f(t) = (8A/π²) Σ ((−1)^((n−1)/2) / n²) sin(nω₀t)", "        n = 1, 3, 5, …"];
    case WaveKind.PULSE: return [
      "f(t) = A·d",
      "     + Σ (A/(nπ)) [ sin(2πnd) cos(nω₀t)",
      "                   + (1 − cos 2πnd) sin(nω₀t) ]",
      "        n = 1, 2, 3, …",
    ];
    case WaveKind.HALF: return [
      "f(t) = A/π + (A/2) sin(ω₀t)",
      "     − (2A/π) Σ cos(nω₀t) / (n²−1)",
      "        n = 2, 4, 6, …",
    ];
    case WaveKind.FULL: return ["f(t) = 2A/π − (4A/π) Σ cos(nω₀t) / (4n²−1)", "        n = 1, 2, 3, …"];
    case WaveKind.PARABOLA: return ["f(t) = A/3 + (4A/π²) Σ ((−1)ⁿ/n²) cos(nω₀t)", "        n = 1, 2, 3, …"];
    case WaveKind.DRAWN: return ["f(t) = a₀/2 + Σ ( aₙ cos nω₀t + bₙ sin nω₀t )", "        n = 1, 2, 3, …"];
  }
  return [];
}
/** 数値の級数(コピー用プレーンテキスト) */
function numericSeriesPlain(an, digits) {
  let s = "f(t) ≈ ";
  if (an.steps.length === 0) s += "0";
  an.steps.forEach((st, i) => {
    if (i > 0) s += "\n     ";
    s += joinParts(stepParts(st, periodOf(an.p), digits), i === 0);
  });
  return s;
}

/* ------------------------------------------------------------------
 *  配色 (Theme.kt) と破線パターン
 * ------------------------------------------------------------------ */

const DarkPalette = {
  dark: true, bg: "#0F1115", surf: "#181B22", line: "#2A2E37", text: "#E8EAED",
  sub: "#A6ABB5", faint: "#6B717D", target: "#8A909C", sum: "#FFFFFF", grid: "#262A33",
  badgeText: "#0F1115", priBg: "#E8EAED", priFg: "#0F1115", idle: "#3A3F4A",
  draw: "#F48FB1", rec: "#FF6B6B",
  harmonics: ["#4FC3F7", "#FFB74D", "#F48FB1", "#AED581", "#FFF176", "#CE93D8", "#80CBC4", "#FF8A65"],
};
const LightPalette = {
  dark: false, bg: "#F6F7F9", surf: "#FFFFFF", line: "#DADDE3", text: "#1A1C20",
  sub: "#5C6270", faint: "#9AA0AB", target: "#7A808C", sum: "#111318", grid: "#E6E8EC",
  badgeText: "#FFFFFF", priBg: "#1A1C20", priFg: "#FFFFFF", idle: "#D3D6DC",
  draw: "#C2185B", rec: "#D32F2F",
  harmonics: ["#0277BD", "#E65100", "#C2185B", "#558B2F", "#8D6E00", "#7B1FA2", "#00796B", "#BF360C"],
};
const DashPatterns = [
  [8, 4], [4, 3], [1.5, 3], [8, 3, 2, 3],
  [12, 3], [2, 2], [8, 3, 2, 3, 2, 3], [5, 5],
];
function stepColor(pal, i) { return pal.harmonics[i % pal.harmonics.length]; }
/** 8項ごとに色と破線の組み合わせをずらし、64項まで同じ組み合わせが出ないようにする */
function dashOf(i) { return DashPatterns[(i + Math.floor(i / 8)) % DashPatterns.length]; }
function hexAlpha(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  return "rgba(" + r + "," + g + "," + b + "," + alpha + ")";
}

/* ------------------------------------------------------------------
 *  グラフの表示範囲 (GraphView.kt)
 * ------------------------------------------------------------------ */

/** 縦軸の表示状態。zoom 倍に拡大し、中心を shift(値の単位)だけずらす */
class YView {
  constructor() { this.zoom = 1; this.shift = 0.0; }
  get isDefault() { return this.zoom === 1 && this.shift === 0.0; }
  reset() { this.zoom = 1; this.shift = 0.0; }
  /** 既定の範囲 lo..hi に対する現在の表示範囲 [下端, 上端] */
  range(lo, hi) {
    const c = (lo + hi) / 2 + this.shift;
    const half = (hi - lo) / 2 / this.zoom;
    return [c - half, c + half];
  }
  transform(lo, hi, panPx, factor, fracPos, heightPx) {
    if (heightPx <= 0) return;
    const r = this.range(lo, hi);
    const half = (r[1] - r[0]) / 2;
    const vAtFinger = r[1] - fracPos * 2 * half;
    const newZoom = Math.min(Math.max(this.zoom * factor, 0.5), 40);
    const newHalf = (hi - lo) / 2 / newZoom;
    let top = vAtFinger + fracPos * 2 * newHalf;
    top += panPx / heightPx * 2 * newHalf;
    // 中心が既定の範囲(lo..hi)の外へ出ないようにして、何も映らない状態を防ぐ
    const center = Math.min(Math.max(top - newHalf, lo), hi);
    this.zoom = newZoom;
    this.shift = center - (lo + hi) / 2;
  }
}

/** 合成グラフと成分グラフで共有する時間軸の表示状態(単位: 周期 T) */
class GraphViewState {
  constructor() {
    this.uStart = 0.0;
    this.uSpan = 2.0; // DEFAULT_SPAN
    this.main = new YView();
    this.comp = new YView();
  }
  get zoomX() { return 2.0 / this.uSpan; }
  get isDefault() {
    return Math.abs(this.uStart) < 1e-9 && Math.abs(this.uSpan - 2.0) < 1e-9 &&
      this.main.isDefault && this.comp.isDefault;
  }
  reset() {
    this.uStart = 0.0;
    this.uSpan = 2.0;
    this.main.reset();
    this.comp.reset();
  }
  transformX(panPx, factor, fracPos, widthPx) {
    if (widthPx <= 0) return;
    const uAtFinger = this.uStart + this.uSpan * fracPos;
    const newSpan = Math.min(Math.max(this.uSpan / factor, 0.05), 10.0);
    let s = uAtFinger - newSpan * fracPos;
    s -= panPx / widthPx * newSpan;
    this.uSpan = newSpan;
    this.uStart = Math.min(Math.max(s, -1000.0), 1000.0);
  }
}

/* 目盛り (GraphView.kt) */
function niceStep(raw) {
  if (raw <= 0.0 || Number.isNaN(raw)) return 1.0;
  const base = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / base;
  const k = m <= 1.0 ? 1.0 : m <= 2.0 ? 2.0 : m <= 5.0 ? 5.0 : 10.0;
  return k * base;
}
function ticks(lo, hi, step) {
  const out = [];
  let v = Math.ceil(lo / step - 1e-9) * step;
  let guard = 0;
  while (v <= hi + 1e-9 && guard < 200) {
    out.push(Math.abs(v) < step * 1e-6 ? 0.0 : v);
    v += step;
    guard++;
  }
  return out;
}
function trimNumber(x, maxDigits) {
  let s = fmt(x, maxDigits === undefined ? 3 : maxDigits);
  if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
  return s.replace("-", "−");
}
/** 時間軸の目盛り表示(周期 T の倍数) */
function timeLabel(u) {
  if (Math.abs(u) < 1e-9) return "0";
  const r = Math.round(u);
  if (Math.abs(u - r) < 1e-9) {
    if (r === 1) return "T";
    if (r === -1) return "−T";
    return trimNumber(r) + "T";
  }
  return trimNumber(u) + "T";
}
/** 縦軸の目盛り表示。step に合わせて桁数を決める */
function valueLabel(v, step) {
  const digits = Math.min(Math.max(0, -Math.floor(Math.log10(step))), 6);
  return fmt(v, digits).replace("-", "−");
}
/** 時間軸の目盛り。整数周期かどうかも返す */
function timeTicks(u0, span) {
  const step = niceStep(span / 5);
  return ticks(u0, u0 + span, step).map(v => [v, Math.abs(v - Math.round(v)) < 1e-9]);
}

function speedText(v) {
  if (v < 0.75) return "0.5×";
  if (v < 1.5) return "1×";
  return "2×";
}

/* Nodeでの数値検証用に公開(ブラウザでは使わない) */
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    WaveKind, PeriodMode, defaultParams, periodOf, evalWave, previewValues,
    computeCoeffs, Step, Analysis, fmt, periodText, omegaText, argStr,
    stepParts, joinParts, definitionText, paramText, coefficientLines,
    symbolicSeries, numericSeriesPlain, dashOf, YView, GraphViewState,
    niceStep, ticks, trimNumber, timeLabel, valueLabel, timeTicks, speedText,
  };
}

/* ======================================================================
 *  ここからブラウザ用UI
 * ====================================================================== */
if (typeof document !== "undefined") {

/* ---------- 設定 (AppState.kt AppSettings / localStorageに保存) ---------- */
const SETTINGS_KEY = "fourier-settings";
const settings = {
  theme: 2,        // 0 = ライト, 1 = ダーク, 2 = 端末に合わせる
  tapSound: true,
  speed: 1,
  interval: 1.5,   // 1項を足す間隔(秒)
  overlay: true,   // 合成グラフに今足した項を重ねる
  digits: 4,
  drawDuration: 2, // 指でなぞるときの1周期の長さ(秒)
};
try {
  const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null");
  if (saved && typeof saved === "object") {
    for (const k of Object.keys(settings)) {
      if (typeof saved[k] === typeof settings[k]) settings[k] = saved[k];
    }
  }
} catch (e) { /* 保存が読めなければ既定値 */ }
function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* 無視 */ }
}

const systemDarkMq = window.matchMedia("(prefers-color-scheme: dark)");
function isDark() {
  return settings.theme === 0 ? false : settings.theme === 1 ? true : systemDarkMq.matches;
}
let pal = isDark() ? DarkPalette : LightPalette;
function applyTheme() {
  pal = isDark() ? DarkPalette : LightPalette;
  document.documentElement.dataset.theme = pal.dark ? "dark" : "light";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", pal.bg);
}
systemDarkMq.addEventListener("change", () => {
  if (settings.theme === 2) { applyTheme(); redrawCurrent(); }
});

/* ---------- タップ音 (WebAudioの短いクリック音で代替) ---------- */
let audioCtx = null;
function tapSound() {
  if (!settings.tapSound) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1800, t);
    osc.frequency.exponentialRampToValueAtTime(900, t + 0.03);
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + 0.05);
  } catch (e) { /* 音が出せなくても操作は続ける */ }
}

/* ---------- アニメーション状態 (AppState.kt AnimState) ---------- */
const MORPH_RATIO = 0.45;
const HOLD = 1e6;
class AnimState {
  constructor(total, autoplay) {
    this.total = total;
    this.count = autoplay ? Math.min(1, total) : total;
    this.phase = autoplay ? 0 : HOLD;
    this.playing = autoplay && total > 0;
  }
  alpha(morph) {
    const x = Math.min(Math.max(this.phase / morph, 0), 1);
    return x * x * (3 - 2 * x); // smoothstep
  }
  tick(dt, interval) {
    const morph = interval * MORPH_RATIO;
    if (this.playing) {
      this.phase += dt;
      if (this.phase >= interval) {
        if (this.count < this.total) {
          this.count++;
          this.phase = 0;
        } else {
          this.playing = false;
        }
      }
    } else if (this.phase < morph) {
      this.phase = Math.min(morph, this.phase + dt);
    }
  }
  play(interval) {
    if (this.total === 0) return;
    if (this.count >= this.total) {
      this.count = 1;
      this.phase = 0;
    } else if (this.count === 0) {
      this.count = 1;
      this.phase = 0;
    } else {
      this.phase = Math.min(this.phase, interval * MORPH_RATIO);
    }
    this.playing = true;
  }
  pause() { this.playing = false; }
  next() {
    this.playing = false;
    if (this.count < this.total) {
      this.count++;
      this.phase = 0;
    }
  }
  prev() {
    this.playing = false;
    if (this.count > 0) {
      this.count--;
      this.phase = HOLD;
    }
  }
  restart() {
    this.playing = false;
    this.count = 0;
    this.phase = 0;
  }
  /** スライダーで項数を直接指定(モーフィングなし) */
  scrubTo(c) {
    this.playing = false;
    this.count = Math.min(Math.max(c, 0), this.total);
    this.phase = HOLD;
  }
  jumpTo(c) {
    this.playing = false;
    this.count = Math.min(Math.max(c, 0), this.total);
    this.phase = 0;
  }
}

/* ---------- 画面スタック ---------- */
const app = {
  params: defaultParams(),
  lastDrawn: null,
  stack: [{ type: "home" }],
};
function topScreen() { return app.stack[app.stack.length - 1]; }

let navDirection = "forward";
function pushScreen(scr) {
  app.stack.push(scr);
  navDirection = "forward";
  try { history.pushState({ depth: app.stack.length - 1 }, ""); } catch (e) { /* 無視 */ }
  render();
}
function popScreen() {
  if (app.stack.length <= 1) return;
  app.stack.pop();
  navDirection = "back";
  render();
}
function replaceTop(scr) {
  app.stack[app.stack.length - 1] = scr;
  navDirection = "forward";
  render();
}
function goBack() {
  // ブラウザの戻ると同じ経路を通す(popstateで実際に戻る)
  if (app.stack.length > 1) history.back();
}
window.addEventListener("popstate", () => {
  if (dialogOpen) { closeDialog(); try { history.pushState({ depth: app.stack.length - 1 }, ""); } catch (e) {} return; }
  if (app.stack.length > 1) popScreen();
});

/* ---------- 小さなDOMヘルパー ---------- */
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/* アイコン (Common.kt GlyphIcon の自前描画をSVGに移植。座標は原作の比率どおり) */
function glyphSvg(g, sizePx) {
  const sw = 2; // 24単位系での線幅(原作 2dp / アイコン約18dp ≒ 比率換算)
  const st = 'fill="none" stroke="currentColor" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round"';
  const f = 'fill="currentColor"';
  let inner = "";
  const P = v => (v * 24).toFixed(2);
  switch (g) {
    case "gear": {
      for (let i = 0; i < 8; i++) {
        const th = i * Math.PI / 4, dx = Math.cos(th), dy = Math.sin(th);
        inner += '<line x1="' + (12 + dx * 24 * 0.26) + '" y1="' + (12 + dy * 24 * 0.26) +
          '" x2="' + (12 + dx * 24 * 0.42) + '" y2="' + (12 + dy * 24 * 0.42) +
          '" stroke="currentColor" stroke-width="' + (sw * 1.8) + '" stroke-linecap="round"/>';
      }
      inner += '<circle cx="12" cy="12" r="' + (24 * 0.28) + '" fill="none" stroke="currentColor" stroke-width="' + (sw * 1.3) + '"/>';
      inner += '<circle cx="12" cy="12" r="' + (24 * 0.1) + '" fill="none" stroke="currentColor" stroke-width="' + sw + '"/>';
      break;
    }
    case "restart": {
      const r = 24 * 0.32;
      // 中心(12,12) 半径r、-60°から300°の円弧(上側を少し空ける)
      const a0 = -60 * Math.PI / 180, a1 = 240 * Math.PI / 180;
      const x0 = 12 + r * Math.cos(a0), y0 = 12 + r * Math.sin(a0);
      const x1 = 12 + r * Math.cos(a1), y1 = 12 + r * Math.sin(a1);
      inner += '<path d="M' + x0 + ' ' + y0 + ' A' + r + ' ' + r + ' 0 1 1 ' + x1 + ' ' + y1 + '" ' + st + '/>';
      const ex = 12 - 0.5 * r, ey = 12 - 0.866 * r;
      const a = 3.5;
      inner += '<path d="M' + (ex + 0.866 * a * 1.4) + ' ' + (ey - 0.5 * a * 1.4) +
        ' L' + (ex + 0.5 * a) + ' ' + (ey + 0.866 * a) +
        ' L' + (ex - 0.5 * a) + ' ' + (ey - 0.866 * a) + ' Z" ' + f + '/>';
      break;
    }
    case "back":
      inner = '<path d="M' + P(0.62) + ' ' + P(0.18) + ' L' + P(0.28) + ' ' + P(0.5) + ' L' + P(0.62) + ' ' + P(0.82) + '" ' + st + '/>';
      break;
    case "play":
      inner = '<path d="M' + P(0.26) + ' ' + P(0.15) + ' L' + P(0.86) + ' ' + P(0.5) + ' L' + P(0.26) + ' ' + P(0.85) + ' Z" ' + f + '/>';
      break;
    case "pause":
      inner = '<rect x="' + P(0.22) + '" y="' + P(0.16) + '" width="' + P(0.2) + '" height="' + P(0.68) + '" rx="1" ' + f + '/>' +
              '<rect x="' + P(0.58) + '" y="' + P(0.16) + '" width="' + P(0.2) + '" height="' + P(0.68) + '" rx="1" ' + f + '/>';
      break;
    case "prev":
      inner = '<line x1="' + P(0.22) + '" y1="' + P(0.2) + '" x2="' + P(0.22) + '" y2="' + P(0.8) + '" stroke="currentColor" stroke-width="' + sw + '" stroke-linecap="round"/>' +
        '<path d="M' + P(0.82) + ' ' + P(0.2) + ' L' + P(0.34) + ' ' + P(0.5) + ' L' + P(0.82) + ' ' + P(0.8) + ' Z" ' + f + '/>';
      break;
    case "next":
      inner = '<line x1="' + P(0.78) + '" y1="' + P(0.2) + '" x2="' + P(0.78) + '" y2="' + P(0.8) + '" stroke="currentColor" stroke-width="' + sw + '" stroke-linecap="round"/>' +
        '<path d="M' + P(0.18) + ' ' + P(0.2) + ' L' + P(0.66) + ' ' + P(0.5) + ' L' + P(0.18) + ' ' + P(0.8) + ' Z" ' + f + '/>';
      break;
    case "copy":
      inner = '<rect x="' + P(0.36) + '" y="' + P(0.36) + '" width="' + P(0.5) + '" height="' + P(0.5) + '" rx="2" ' + st + '/>' +
        '<path d="M' + P(0.18) + ' ' + P(0.68) + ' L' + P(0.18) + ' ' + P(0.18) + ' L' + P(0.68) + ' ' + P(0.18) + '" ' + st + '/>';
      break;
    case "minus":
      inner = '<line x1="' + P(0.2) + '" y1="12" x2="' + P(0.8) + '" y2="12" stroke="currentColor" stroke-width="' + sw + '" stroke-linecap="round"/>';
      break;
    case "plus":
      inner = '<line x1="' + P(0.2) + '" y1="12" x2="' + P(0.8) + '" y2="12" stroke="currentColor" stroke-width="' + sw + '" stroke-linecap="round"/>' +
        '<line x1="12" y1="' + P(0.2) + '" x2="12" y2="' + P(0.8) + '" stroke="currentColor" stroke-width="' + sw + '" stroke-linecap="round"/>';
      break;
    case "expand": {
      const a = 0.18, b = 0.4, c = 0.6, d = 0.82;
      inner =
        '<path d="M' + P(a) + ' ' + P(b) + ' L' + P(a) + ' ' + P(a) + ' L' + P(b) + ' ' + P(a) + '" ' + st + '/>' +
        '<path d="M' + P(c) + ' ' + P(a) + ' L' + P(d) + ' ' + P(a) + ' L' + P(d) + ' ' + P(b) + '" ' + st + '/>' +
        '<path d="M' + P(d) + ' ' + P(c) + ' L' + P(d) + ' ' + P(d) + ' L' + P(c) + ' ' + P(d) + '" ' + st + '/>' +
        '<path d="M' + P(b) + ' ' + P(d) + ' L' + P(a) + ' ' + P(d) + ' L' + P(a) + ' ' + P(c) + '" ' + st + '/>';
      break;
    }
    case "collapse": {
      const a = 0.18, b = 0.4, c = 0.6, d = 0.82;
      inner =
        '<path d="M' + P(a) + ' ' + P(b) + ' L' + P(b) + ' ' + P(b) + ' L' + P(b) + ' ' + P(a) + '" ' + st + '/>' +
        '<path d="M' + P(c) + ' ' + P(a) + ' L' + P(c) + ' ' + P(b) + ' L' + P(d) + ' ' + P(b) + '" ' + st + '/>' +
        '<path d="M' + P(d) + ' ' + P(c) + ' L' + P(c) + ' ' + P(c) + ' L' + P(c) + ' ' + P(d) + '" ' + st + '/>' +
        '<path d="M' + P(b) + ' ' + P(d) + ' L' + P(b) + ' ' + P(c) + ' L' + P(a) + ' ' + P(c) + '" ' + st + '/>';
      break;
    }
    case "rotate":
      inner = '<rect x="' + P(0.12) + '" y="' + P(0.28) + '" width="' + P(0.76) + '" height="' + P(0.44) + '" rx="3" ' + st + '/>' +
        '<line x1="' + P(0.76) + '" y1="' + P(0.42) + '" x2="' + P(0.76) + '" y2="' + P(0.58) + '" stroke="currentColor" stroke-width="' + sw + '" stroke-linecap="round"/>';
      break;
    case "fit":
      inner = '<rect x="' + P(0.16) + '" y="' + P(0.16) + '" width="' + P(0.68) + '" height="' + P(0.68) + '" rx="2" ' + st + '/>' +
        '<line x1="' + P(0.38) + '" y1="12" x2="' + P(0.62) + '" y2="12" stroke="currentColor" stroke-width="' + sw + '" stroke-linecap="round"/>' +
        '<line x1="12" y1="' + P(0.38) + '" x2="12" y2="' + P(0.62) + '" stroke="currentColor" stroke-width="' + sw + '" stroke-linecap="round"/>';
      break;
  }
  return '<svg width="' + sizePx + '" height="' + sizePx + '" viewBox="0 0 24 24" aria-hidden="true">' + inner + "</svg>";
}

function iconBtn(glyph, desc, opts, onClick) {
  opts = opts || {};
  const size = opts.size || 44;
  const b = el("button", "iconbtn " + (opts.primary ? "primary" : opts.outlined ? "outlined" : "plain"));
  b.style.width = size + "px";
  b.style.height = size + "px";
  b.setAttribute("aria-label", desc);
  b.title = desc;
  b.innerHTML = glyphSvg(glyph, Math.round(size * 0.42));
  if (opts.enabled === false) b.disabled = true;
  b.addEventListener("click", () => { tapSound(); onClick(); });
  return b;
}
function pill(text, selected, opts, onClick) {
  opts = opts || {};
  const b = el("button", "pill" + (selected ? " selected" : "") + (opts.mono ? " mono" : ""), text);
  if (opts.height) { b.style.height = opts.height + "px"; b.style.borderRadius = (opts.height / 2) + "px"; }
  if (opts.enabled === false) b.disabled = true;
  b.setAttribute("aria-pressed", selected ? "true" : "false");
  b.addEventListener("click", () => { tapSound(); onClick(); });
  return b;
}
function bigButton(text, primary, enabled, onClick) {
  const b = el("button", "bigbtn" + (primary ? " primary" : ""), text);
  if (!enabled) b.disabled = true;
  b.addEventListener("click", () => { tapSound(); onClick(); });
  return b;
}
function segmented(options, selected, onSelect, opts) {
  opts = opts || {};
  const wrap = el("div", "segmented" + (opts.onBg ? " on-bg" : ""));
  options.forEach((s, i) => {
    const b = el("button", i === selected ? "selected" : "", s);
    if (opts.fontSize) b.style.fontSize = opts.fontSize + "px";
    b.setAttribute("aria-pressed", i === selected ? "true" : "false");
    b.addEventListener("click", () => { tapSound(); onSelect(i); });
    wrap.appendChild(b);
  });
  return wrap;
}
function squareBtn(glyph, desc, enabled, onClick) {
  const b = el("button", "squarebtn");
  b.setAttribute("aria-label", desc);
  b.title = desc;
  b.innerHTML = glyphSvg(glyph, 16);
  if (!enabled) b.disabled = true;
  b.addEventListener("click", () => { tapSound(); onClick(); });
  return b;
}
function stepper(value, onMinus, onPlus, canMinus, canPlus) {
  const wrap = el("div", "stepper");
  wrap.appendChild(squareBtn("minus", "減らす", canMinus !== false, onMinus));
  wrap.appendChild(el("span", "val", value));
  wrap.appendChild(squareBtn("plus", "増やす", canPlus !== false, onPlus));
  return wrap;
}
function appSwitch(checked, onChange, label) {
  const b = el("button", "switch");
  b.setAttribute("role", "switch");
  b.setAttribute("aria-checked", checked ? "true" : "false");
  if (label) b.setAttribute("aria-label", label);
  b.addEventListener("click", () => { tapSound(); onChange(!checked); });
  return b;
}
function appSlider(value, min, max, step, onChange, label) {
  const input = el("input", "appslider");
  input.type = "range";
  input.min = min; input.max = max; input.step = step; input.value = value;
  if (label) input.setAttribute("aria-label", label);
  const paint = () => {
    const f = (parseFloat(input.value) - min) / (max - min) * 100;
    input.style.setProperty("--fill", f + "%");
  };
  paint();
  input.addEventListener("input", () => { paint(); onChange(parseFloat(input.value)); });
  input._paint = paint;
  return input;
}
function numBadge(label, color, size) {
  const b = el("span", "numbadge", label);
  b.style.background = color;
  if (size) { b.style.width = size + "px"; b.style.height = size + "px"; }
  return b;
}
function dashSample(color, dash, thick, width) {
  const c = el("canvas", "dashsample");
  const w = width || 30, h = 8;
  c.style.width = w + "px"; c.style.height = h + "px";
  const dpr = window.devicePixelRatio || 1;
  c.width = w * dpr; c.height = h * dpr;
  const ctx = c.getContext("2d");
  ctx.scale(dpr, dpr);
  ctx.strokeStyle = color;
  ctx.lineWidth = thick || 2;
  ctx.lineCap = dash && dash[0] < 2 ? "round" : "butt";
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();
  return c;
}
function topBar(title, onBack, onSettings) {
  const bar = el("div", "topbar");
  if (onBack) bar.appendChild(iconBtn("back", "戻る", {}, onBack));
  else bar.appendChild(el("div", "spacer"));
  bar.appendChild(el("div", "title", title));
  if (onSettings) bar.appendChild(iconBtn("gear", "設定", {}, onSettings));
  else bar.appendChild(el("div", "spacer"));
  return bar;
}

/* ---------- トースト / ダイアログ ---------- */
let toastTimer = 0;
function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 1800);
}
let dialogOpen = false;
function closeDialog() {
  dialogOpen = false;
  document.getElementById("dialog-root").innerHTML = "";
}
/** 秒数を入力するダイアログ(min より大きく max 以下を受け付ける) */
function periodDialog(opts) {
  const min = opts.min === undefined ? 0.0 : opts.min;
  const max = opts.max === undefined ? 1000.0 : opts.max;
  const root = document.getElementById("dialog-root");
  root.innerHTML = "";
  dialogOpen = true;
  const backdrop = el("div", "dialog-backdrop");
  const dlg = el("div", "dialog");
  dlg.setAttribute("role", "dialog");
  dlg.setAttribute("aria-modal", "true");
  dlg.appendChild(el("h2", "", opts.title || "周期 T を入力"));
  const field = el("div", "field");
  const input = el("input");
  input.type = "text";
  input.inputMode = "decimal";
  input.value = fmt(opts.initial, 2);
  input.setAttribute("aria-label", opts.title || "周期 T を入力");
  field.appendChild(input);
  field.appendChild(el("span", "suffix", "s"));
  dlg.appendChild(field);
  const support = el("div", "support", trimNumber(min) + " より大きく " + trimNumber(max) + " 以下");
  dlg.appendChild(support);
  const actions = el("div", "actions");
  const cancel = el("button", "", "キャンセル");
  const ok = el("button", "", "OK");
  actions.appendChild(cancel);
  actions.appendChild(ok);
  dlg.appendChild(actions);
  backdrop.appendChild(dlg);
  root.appendChild(backdrop);

  function parse() {
    const v = parseFloat(input.value.trim().replace(",", "."));
    return Number.isFinite(v) && String(input.value).trim() !== "" ? v : null;
  }
  function validate() {
    const v = parse();
    const valid = v !== null && v > min && v <= max;
    ok.disabled = !valid;
    field.classList.toggle("error", !valid);
    support.classList.toggle("error", !valid);
    return valid ? v : null;
  }
  input.addEventListener("input", validate);
  input.addEventListener("keydown", e => {
    if (e.key === "Enter") { const v = validate(); if (v !== null) { tapSound(); closeDialog(); opts.onOk(v); } }
    if (e.key === "Escape") { closeDialog(); }
  });
  cancel.addEventListener("click", () => { tapSound(); closeDialog(); });
  ok.addEventListener("click", () => {
    const v = validate();
    if (v !== null) { tapSound(); closeDialog(); opts.onOk(v); }
  });
  backdrop.addEventListener("pointerdown", e => { if (e.target === backdrop) closeDialog(); });
  validate();
  setTimeout(() => { input.focus(); input.select(); }, 30);
}

/* ---------- Canvasヘルパー ---------- */
function fitCanvas(canvas) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}
const MONO_FONT = 'ui-monospace,"SF Mono",Menlo,Consolas,monospace';
function canvasLabel(ctx, text, x, y, color, size, anchor, bold, mono) {
  ctx.font = (bold ? "bold " : "") + (size || 10) + "px " + (mono === false ? "sans-serif" : MONO_FONT);
  ctx.fillStyle = color;
  ctx.textAlign = anchor === 1 ? "center" : anchor === 2 ? "right" : "left";
  ctx.textBaseline = "top";
  ctx.fillText(text, x, y);
}
function canvasBadge(ctx, cx, cy, text, color) {
  const r = 9;
  ctx.beginPath(); ctx.arc(cx, cy, r + 1.5, 0, Math.PI * 2);
  ctx.fillStyle = pal.surf; ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = color; ctx.fill();
  ctx.font = "bold 10px " + MONO_FONT;
  ctx.fillStyle = pal.badgeText;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, cx, cy + 0.5);
}
function plotPath(ctx, count, xOf, yOf) {
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const x = xOf(i), y = yOf(i);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
}

/* ------------------------------------------------------------------
 *  グラフのジェスチャー (GraphView.kt graphGestures の移植 + ホイール)
 *  1本指/マウスドラッグ: 移動 / 2本指: 横に広げると時間軸、縦に広げると縦軸を拡大
 *  ダブルタップ/ダブルクリック: 元に戻す
 *  ホイール: 時間軸の拡大縮小(Ctrl+ホイールで縦軸、Shift+ホイールで左右スクロール)
 * ------------------------------------------------------------------ */
function attachGraphGestures(canvas, onTransform, onDoubleTap) {
  const pointers = new Map();
  let moved = false, multi = false;
  let totalX = 0, totalY = 0;
  let downTime = 0, downX = 0, downY = 0;
  let lastTapTime = 0, lastTapX = 0, lastTapY = 0;
  const SLOP = 10, MIN_SPAN = 24, TAP_DIST = 48;

  function pos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
  }
  canvas.addEventListener("pointerdown", e => {
    canvas.setPointerCapture(e.pointerId);
    const p = pos(e);
    pointers.set(e.pointerId, p);
    if (pointers.size === 1) {
      moved = false; multi = false; totalX = 0; totalY = 0;
      downTime = e.timeStamp; downX = p.x; downY = p.y;
    } else {
      multi = true; moved = true;
    }
  });
  canvas.addEventListener("pointermove", e => {
    if (!pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId);
    const cur = pos(e);
    if (pointers.size >= 2) {
      const others = [...pointers.entries()].filter(([id]) => id !== e.pointerId);
      const other = others[0][1];
      const pdx = Math.abs(prev.x - other.x), cdx = Math.abs(cur.x - other.x);
      const pdy = Math.abs(prev.y - other.y), cdy = Math.abs(cur.y - other.y);
      const zx = pdx > MIN_SPAN && cdx > MIN_SPAN ? cdx / pdx : 1;
      const zy = pdy > MIN_SPAN && cdy > MIN_SPAN ? cdy / pdy : 1;
      const pcx = (prev.x + other.x) / 2, pcy = (prev.y + other.y) / 2;
      const ccx = (cur.x + other.x) / 2, ccy = (cur.y + other.y) / 2;
      onTransform(ccx - pcx, ccy - pcy, zx, zy, ccx, ccy, cur.w, cur.h);
    } else {
      const dx = cur.x - prev.x, dy = cur.y - prev.y;
      totalX += dx; totalY += dy;
      if (!moved && Math.hypot(totalX, totalY) > SLOP) {
        moved = true;
        onTransform(totalX, totalY, 1, 1, cur.x, cur.y, cur.w, cur.h);
      } else if (moved) {
        onTransform(dx, dy, 1, 1, cur.x, cur.y, cur.w, cur.h);
      }
    }
    pointers.set(e.pointerId, cur);
  });
  function endPointer(e) {
    if (!pointers.has(e.pointerId)) return;
    const p = pos(e);
    pointers.delete(e.pointerId);
    if (pointers.size === 0 && !moved && !multi && e.timeStamp - downTime < 300) {
      const t = e.timeStamp;
      if (t - lastTapTime < 350 && Math.hypot(p.x - lastTapX, p.y - lastTapY) < TAP_DIST) {
        onDoubleTap();
        lastTapTime = 0;
      } else {
        lastTapTime = t; lastTapX = p.x; lastTapY = p.y;
      }
    }
  }
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);
  canvas.addEventListener("wheel", e => {
    e.preventDefault();
    const p = pos(e);
    const delta = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    if (e.shiftKey) {
      onTransform(-delta, 0, 1, 1, p.x, p.y, p.w, p.h);
    } else if (e.ctrlKey || e.metaKey) {
      onTransform(0, 0, 1, Math.exp(-delta * 0.0015), p.x, p.y, p.w, p.h);
    } else {
      onTransform(0, 0, Math.exp(-delta * 0.0015), 1, p.x, p.y, p.w, p.h);
    }
  }, { passive: false });
}

/* ======================================================================
 *  ホーム画面 (HomeScreen.kt)
 * ====================================================================== */
function renderHome(root) {
  const params = app.params;
  const screen = el("div", "screen home" + (navDirection === "back" ? " back" : ""));

  const head = el("div", "home-head");
  const titles = el("div", "titles");
  titles.appendChild(el("h1", "", "Fourier"));
  titles.appendChild(el("div", "subtitle", "フーリエ級数を目で見る"));
  head.appendChild(titles);
  head.appendChild(iconBtn("gear", "設定", { outlined: true }, () => pushScreen({ type: "settings" })));
  screen.appendChild(head);

  const waveSection = el("div");
  waveSection.appendChild(el("div", "section-label", "波形を選ぶ"));
  const grid = el("div", "wave-grid");
  for (const kind of WAVE_ORDER) {
    const card = el("button", "wave-card" + (params.kind === kind ? " selected" : ""));
    card.setAttribute("aria-pressed", params.kind === kind ? "true" : "false");
    const cv = el("canvas");
    card.appendChild(cv);
    card.appendChild(el("span", "name", WAVE_LABEL[kind]));
    card.addEventListener("click", () => {
      tapSound();
      app.params = Object.assign({}, app.params, { kind });
      render();
    });
    grid.appendChild(card);
    requestAnimationFrame(() => drawPreview(cv, kind));
  }
  waveSection.appendChild(grid);
  screen.appendChild(waveSection);

  screen.appendChild(paramPanel());

  const actions = el("div", "home-actions");
  if (params.kind === WaveKind.DRAWN) {
    const last = app.lastDrawn;
    const prev = bigButton("前回の波形", false, last !== null, () => {
      if (last) pushScreen(makeViewer(Object.assign({}, last, { maxN: app.params.maxN }), true, 0));
    });
    prev.classList.add("grow1");
    const start = bigButton("なぞり始める", true, true, () => pushScreen({ type: "draw" }));
    start.classList.add("grow16");
    actions.appendChild(prev);
    actions.appendChild(start);
  } else {
    const coef = bigButton("係数を見る", false, true, () =>
      pushScreen(makeViewer(Object.assign({}, app.params), false, 1)));
    coef.classList.add("grow1");
    const start = bigButton("アニメーション開始", true, true, () =>
      pushScreen(makeViewer(Object.assign({}, app.params), true, 0)));
    start.classList.add("grow16");
    actions.appendChild(coef);
    actions.appendChild(start);
  }
  screen.appendChild(actions);
  root.appendChild(screen);
}

function drawPreview(canvas, kind) {
  if (!canvas.isConnected) return;
  const values = previewValues(kind);
  const { ctx, w, h } = fitCanvas(canvas);
  if (w <= 0 || h <= 0) return;
  ctx.strokeStyle = pal.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();
  ctx.strokeStyle = kind === WaveKind.DRAWN ? pal.draw : pal.text;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  plotPath(ctx, values.length,
    i => w * i / (values.length - 1),
    i => h / 2 - values[i] * h * 0.4);
  ctx.stroke();
}

function paramPanel() {
  const params = app.params;
  const panel = el("div", "panel param-panel");
  const titleWrap = el("div");
  titleWrap.appendChild(el("div", "param-title", WAVE_LABEL[params.kind] + "の設定"));
  titleWrap.appendChild(el("div", "param-def", definitionText(params.kind)));
  panel.appendChild(titleWrap);

  if (params.kind !== WaveKind.DRAWN) {
    const ampRow = el("div", "param-row");
    ampRow.appendChild(el("span", "label", "振幅 A"));
    ampRow.appendChild(stepper(
      fmt(params.amp, 1),
      () => { app.params = Object.assign({}, app.params, { amp: Math.max(params.amp - 0.5, 0.5) }); render(); },
      () => { app.params = Object.assign({}, app.params, { amp: Math.min(params.amp + 0.5, 5.0) }); render(); },
      params.amp > 0.5 + 1e-9,
      params.amp < 5.0 - 1e-9
    ));
    panel.appendChild(ampRow);

    const perRow = el("div", "param-row");
    perRow.appendChild(el("span", "label", "周期 T"));
    const pills = el("div", "pills");
    pills.appendChild(pill("2π", params.periodMode === PeriodMode.TWO_PI, { mono: true }, () => {
      app.params = Object.assign({}, app.params, { periodMode: PeriodMode.TWO_PI });
      render();
    }));
    pills.appendChild(pill("1 s", params.periodMode === PeriodMode.ONE_SEC, { mono: true }, () => {
      app.params = Object.assign({}, app.params, { periodMode: PeriodMode.ONE_SEC });
      render();
    }));
    const custom = params.periodMode === PeriodMode.CUSTOM;
    pills.appendChild(pill(custom ? fmt(params.customPeriod, 2) + " s" : "任意", custom, { mono: custom }, () => {
      periodDialog({
        initial: app.params.customPeriod,
        onOk: v => {
          app.params = Object.assign({}, app.params, { periodMode: PeriodMode.CUSTOM, customPeriod: v });
          render();
        },
      });
    }));
    perRow.appendChild(pills);
    panel.appendChild(perRow);
  } else {
    panel.appendChild(el("div", "drawn-note",
      "時間は自動で左から右へ進み、指の上下の位置がそのまま波形の値になります。端まで進むと、その1周期をフーリエ級数に展開します。"));
  }

  // デューティ比(パルス波のときだけ有効。それ以外はグレーアウトして常時表示)
  const dutyEnabled = params.kind === WaveKind.PULSE;
  const dutyBlock = el("div", "duty-block" + (dutyEnabled ? "" : " disabled"));
  const dutyHead = el("div", "duty-head");
  dutyHead.appendChild(el("span", "label", "デューティ比 d"));
  const dutyVal = el("span", "duty-val", Math.round(params.duty * 100) + " %");
  dutyHead.appendChild(dutyVal);
  dutyBlock.appendChild(dutyHead);
  const dutySlider = appSlider(params.duty, 0.05, 0.95, 0.05, v => {
    app.params = Object.assign({}, app.params, { duty: Math.round(v * 20) / 20.0 });
    dutyVal.textContent = Math.round(app.params.duty * 100) + " %";
  }, "デューティ比 d");
  dutySlider.disabled = !dutyEnabled;
  dutyBlock.appendChild(dutySlider);
  panel.appendChild(dutyBlock);

  const maxnBlock = el("div", "maxn-block");
  const maxnHead = el("div", "maxn-head");
  const maxnLabels = el("div", "label");
  maxnLabels.appendChild(el("div", "", "最大次数 N"));
  maxnLabels.appendChild(el("div", "sub", "n = 1 〜 N までの正弦波を足し合わせる"));
  maxnHead.appendChild(maxnLabels);
  const maxnVal = el("span", "maxn-val", String(params.maxN));
  maxnHead.appendChild(maxnVal);
  maxnBlock.appendChild(maxnHead);
  maxnBlock.appendChild(appSlider(params.maxN, 1, 50, 1, v => {
    app.params = Object.assign({}, app.params, { maxN: Math.min(Math.max(Math.round(v), 1), 50) });
    maxnVal.textContent = String(app.params.maxN);
  }, "最大次数 N"));
  const scale = el("div", "slider-scale");
  scale.appendChild(el("span", "", "1"));
  scale.appendChild(el("span", "sp"));
  scale.appendChild(el("span", "", "50"));
  maxnBlock.appendChild(scale);
  panel.appendChild(maxnBlock);

  return panel;
}

/* ======================================================================
 *  設定画面 (SettingsScreen.kt)
 * ====================================================================== */
function renderSettings(root) {
  const screen = el("div", "screen settings" + (navDirection === "back" ? " back" : ""));
  screen.appendChild(topBar("設定", goBack, null));

  function section(title, panel) {
    const sec = el("div", "section");
    sec.appendChild(el("div", "section-title", title));
    sec.appendChild(panel);
    return sec;
  }
  function settingRow(title, subtitle, trailing) {
    const row = el("div", "setting-row");
    const labels = el("div", "labels");
    labels.appendChild(el("div", "t", title));
    if (subtitle) labels.appendChild(el("div", "s", subtitle));
    row.appendChild(labels);
    row.appendChild(trailing);
    return row;
  }
  function divider() { return el("div", "setting-divider"); }

  // 表示
  const themePanel = el("div", "panel");
  themePanel.appendChild(el("div", "", "テーマ"));
  themePanel.children[0].style.fontSize = "15px";
  themePanel.appendChild(segmented(["ライト", "ダーク", "端末に合わせる"], settings.theme, i => {
    settings.theme = i;
    saveSettings();
    applyTheme();
    render();
  }, { onBg: true, fontSize: 13 }));
  screen.appendChild(section("表示", themePanel));

  // 音 (Android標準クリック音 → WebAudioの短いクリック音に代替)
  const soundPanel = el("div", "panel");
  soundPanel.style.padding = "10px 14px";
  const soundRow = el("div", "setting-row");
  const soundLabels = el("div", "labels");
  soundLabels.appendChild(el("div", "t", "タップ音"));
  soundLabels.appendChild(el("div", "s", "ボタンを押したときにクリック音を鳴らす"));
  soundLabels.appendChild(el("div", "s2", "※ ブラウザの音声が有効なときに鳴ります"));
  soundRow.appendChild(soundLabels);
  soundRow.appendChild(appSwitch(settings.tapSound, v => {
    settings.tapSound = v;
    saveSettings();
    render();
  }, "タップ音"));
  soundPanel.appendChild(soundRow);
  screen.appendChild(section("音", soundPanel));

  // アニメーション
  const animPanel = el("div", "panel");
  animPanel.style.padding = "4px 14px";
  animPanel.style.gap = "0";
  const speedPills = el("div");
  speedPills.style.display = "flex";
  speedPills.style.gap = "6px";
  for (const v of [0.5, 1, 2]) {
    speedPills.appendChild(pill(speedText(v), speedText(settings.speed) === speedText(v),
      { mono: true, height: 34 }, () => {
        settings.speed = v;
        saveSettings();
        render();
      }));
  }
  animPanel.appendChild(settingRow("再生の速さ", null, speedPills));
  animPanel.appendChild(divider());
  animPanel.appendChild(settingRow("1項を足す間隔", null, stepper(
    fmt(settings.interval, 1) + " s",
    () => { settings.interval = Math.max(settings.interval - 0.5, 0.5); saveSettings(); render(); },
    () => { settings.interval = Math.min(settings.interval + 0.5, 4); saveSettings(); render(); },
    settings.interval > 0.5 + 1e-4,
    settings.interval < 4 - 1e-4
  )));
  animPanel.appendChild(divider());
  animPanel.appendChild(settingRow("足した正弦波も重ねて表示", "合成グラフに今足した項を破線で出す",
    appSwitch(settings.overlay, v => {
      settings.overlay = v;
      saveSettings();
      render();
    }, "足した正弦波も重ねて表示")));
  screen.appendChild(section("アニメーション", animPanel));

  // 係数の表示
  const digitsPanel = el("div", "panel");
  digitsPanel.style.padding = "4px 14px";
  digitsPanel.style.gap = "0";
  digitsPanel.appendChild(settingRow("小数の桁数", null, stepper(
    settings.digits + " 桁",
    () => { settings.digits = Math.max(settings.digits - 1, 2); saveSettings(); render(); },
    () => { settings.digits = Math.min(settings.digits + 1, 6); saveSettings(); render(); },
    settings.digits > 2,
    settings.digits < 6
  )));
  screen.appendChild(section("係数の表示", digitsPanel));

  screen.appendChild(el("div", "version", "Fourier  バージョン 0.2.0"));
  root.appendChild(screen);
}

/* ======================================================================
 *  合成アニメーション / 係数・級数 (ViewerScreen.kt)
 * ====================================================================== */
const SHOW_LAST = 6;
/* グラフ領域の余白(合成と成分で揃えて、時間軸の位置を一致させる) */
const PAD_L = 6, PAD_R = 40, PAD_TOP = 10, PAD_BOT = 18;

function makeViewer(params, autoplay, startTab) {
  const analysis = new Analysis(params);
  return {
    type: "viewer",
    params,
    analysis,
    anim: new AnimState(analysis.steps.length, autoplay),
    tab: startTab,
    symbolic: false,
    view: new GraphViewState(),
    fullscreen: false,
    landscape: false,
    spectrumLog: false,
    spectrumSlot: 30,
    _raf: 0,
    _els: null,
  };
}

function viewerTitle(scr) {
  return scr.params.kind === WaveKind.DRAWN ? "なぞった波形" : WAVE_LABEL[scr.params.kind];
}

/** 全画面を閉じる。成分グラフの縦軸は全画面で動かしたままだと迷子になるので既定に戻す */
function exitFullscreenState(scr) {
  scr.fullscreen = false;
  scr.landscape = false;
  scr.view.comp.reset();
}

function renderViewer(root, scr) {
  stopViewerLoop(scr);
  if (scr.fullscreen && scr.analysis.steps.length > 0) {
    renderFullscreen(root, scr);
  } else {
    const screen = el("div", "screen viewer" + (navDirection === "back" ? " back" : ""));
    screen.appendChild(topBar(viewerTitle(scr), goBack, () => pushScreen({ type: "settings" })));
    screen.appendChild(segmented(["合成アニメーション", "係数・級数"], scr.tab, i => {
      scr.tab = i;
      render();
    }));
    if (scr.tab === 0) buildAnimPane(screen, scr);
    else buildCoeffPane(screen, scr);
    root.appendChild(screen);
  }
  startViewerLoop(scr);
  requestAnimationFrame(() => drawViewerGraphs(scr));
}

/* ---------- アニメーション再生ループ(再生中かモーフィング中だけ回す) ---------- */
function startViewerLoop(scr) {
  stopViewerLoop(scr);
  if (topScreen() !== scr || scr.tab !== 0) return;
  let last = 0;
  const step = now => {
    scr._raf = 0;
    if (topScreen() !== scr) return;
    const dt = last === 0 ? 0 : Math.min((now - last) / 1000, 0.1);
    last = now;
    const beforeCount = scr.anim.count;
    const beforePlaying = scr.anim.playing;
    scr.anim.tick(dt * settings.speed, settings.interval);
    drawViewerGraphs(scr);
    if (scr.anim.count !== beforeCount || scr.anim.playing !== beforePlaying) {
      updateViewerChrome(scr);
    }
    if (scr.anim.playing || scr.anim.phase < settings.interval * MORPH_RATIO) {
      scr._raf = requestAnimationFrame(step);
    }
  };
  if (scr.anim.playing || scr.anim.phase < settings.interval * MORPH_RATIO) {
    scr._raf = requestAnimationFrame(step);
  }
}
function stopViewerLoop(scr) {
  if (scr._raf) cancelAnimationFrame(scr._raf);
  scr._raf = 0;
}
function kickViewer(scr) {
  drawViewerGraphs(scr);
  updateViewerChrome(scr);
  startViewerLoop(scr);
}

/* ---------- 合成アニメーション画面の部品 ---------- */
function buildAnimPane(screen, scr) {
  const an = scr.analysis;
  if (an.steps.length === 0) {
    const panel = el("div", "panel empty-panel");
    panel.appendChild(el("div", "", "この波形には足し合わせる成分がありません(すべての係数が 0 です)。"));
    screen.appendChild(panel);
    scr._els = null;
    return;
  }
  const els = {};
  scr._els = els;

  els.status = el("div", "status-row");
  screen.appendChild(els.status);

  const mainPanel = el("div", "panel graph-panel");
  const legendRow = el("div", "legend-row");
  els.legend = el("div", "legend");
  legendRow.appendChild(els.legend);
  els.fitBtn = iconBtn("fit", "表示を元に戻す", { size: 34 }, () => {
    scr.view.reset();
    drawViewerGraphs(scr);
    updateViewerChrome(scr);
  });
  legendRow.appendChild(els.fitBtn);
  legendRow.appendChild(iconBtn("expand", "全画面で表示", { size: 34 }, () => enterFullscreen(scr)));
  mainPanel.appendChild(legendRow);
  els.mainCanvas = el("canvas", "graph-canvas");
  mainPanel.appendChild(els.mainCanvas);
  els.viewInfo = el("div", "view-info");
  mainPanel.appendChild(els.viewInfo);
  screen.appendChild(mainPanel);

  const compPanel = el("div", "panel comp-panel");
  els.compHeader = el("div", "comp-header");
  compPanel.appendChild(els.compHeader);
  els.compCanvas = el("canvas", "comp-canvas");
  compPanel.appendChild(els.compCanvas);
  screen.appendChild(compPanel);

  els.termList = buildTermList(scr);
  screen.appendChild(els.termList);

  els.footer = buildFooter(scr);
  screen.appendChild(els.footer);

  attachViewerGestures(scr);
  updateViewerChrome(scr);
  scrollTermList(scr, false);
}

function buildFullscreenParts(scr) {
  const els = {};
  scr._els = els;

  const mainPanel = el("div", "panel graph-panel fs-main");
  const legendRow = el("div", "legend-row");
  els.legend = el("div", "legend");
  legendRow.appendChild(els.legend);
  mainPanel.appendChild(legendRow);
  els.mainCanvas = el("canvas", "graph-canvas");
  mainPanel.appendChild(els.mainCanvas);
  els.viewInfo = el("div", "view-info");
  mainPanel.appendChild(els.viewInfo);

  const compPanel = el("div", "panel comp-panel fs-comp");
  els.compHeader = el("div", "comp-header");
  compPanel.appendChild(els.compHeader);
  els.compCanvas = el("canvas", "comp-canvas");
  compPanel.appendChild(els.compCanvas);

  els.status = el("div", "status-row");
  els.footer = buildFooter(scr);
  attachViewerGestures(scr);
  return { mainPanel, compPanel };
}

function renderFullscreen(root, scr) {
  const screen = el("div", "screen viewer fs-layout");
  const { mainPanel, compPanel } = buildFullscreenParts(scr);
  const els = scr._els;

  const head = el("div", "fs-head");
  head.appendChild(el("div", "title", viewerTitle(scr)));
  els.fitBtn = iconBtn("fit", "表示を元に戻す", { size: 40 }, () => {
    scr.view.reset();
    drawViewerGraphs(scr);
    updateViewerChrome(scr);
  });
  head.appendChild(els.fitBtn);
  els.rotateBtn = iconBtn("rotate", scr.landscape ? "縦向きにする" : "横向きにする", { size: 40 }, () => {
    scr.landscape = !scr.landscape;
    els.rotateBtn.setAttribute("aria-label", scr.landscape ? "縦向きにする" : "横向きにする");
    els.rotateBtn.title = scr.landscape ? "縦向きにする" : "横向きにする";
    // 横向き固定は端末・ブラウザにより可否が分かれるため、失敗しても表示はそのまま使う
    try {
      if (scr.landscape && screen.orientation && screen.orientation.lock) {
        const r = screen.orientation.lock("landscape");
        if (r && r.catch) r.catch(() => {});
      } else if (screen.orientation && screen.orientation.unlock) {
        screen.orientation.unlock();
      }
    } catch (e) { /* 無視 */ }
  });
  head.appendChild(els.rotateBtn);
  head.appendChild(iconBtn("collapse", "全画面を閉じる", { size: 40 }, () => leaveFullscreen(scr)));
  els.fsHead = head;

  const graphs = el("div", "fs-graphs");
  graphs.appendChild(mainPanel);
  graphs.appendChild(compPanel);
  const side = el("div", "fs-side");
  side.appendChild(head);
  side.appendChild(els.status);
  const hint = el("div", "gesture-hint",
    "2本指を横に広げると時間軸、縦に広げると縦軸を拡大。1本指でスクロール、ダブルタップで元に戻ります。");
  side.appendChild(hint);
  side.appendChild(els.footer);
  // 縦向き(狭い画面)では head/status/グラフ/hint/footer の順に積む
  screen.appendChild(graphs);
  screen.appendChild(side);
  root.appendChild(screen);
  updateViewerChrome(scr);
}

function enterFullscreen(scr) {
  scr.fullscreen = true;
  render();
  const appEl = document.getElementById("app");
  if (appEl.requestFullscreen) {
    const r = appEl.requestFullscreen();
    if (r && r.catch) r.catch(() => { /* 全画面APIが使えなくてもレイアウトは全画面相当で表示 */ });
  }
}
function leaveFullscreen(scr) {
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
    // 実際の後始末は fullscreenchange 側で行う
  } else {
    exitFullscreenState(scr);
    render();
  }
}
document.addEventListener("fullscreenchange", () => {
  const scr = topScreen();
  if (!document.fullscreenElement && scr && scr.type === "viewer" && scr.fullscreen) {
    exitFullscreenState(scr);
    render();
  }
  requestAnimationFrame(() => {
    const s2 = topScreen();
    if (s2 && s2.type === "viewer") drawViewerGraphs(s2);
  });
});

function attachViewerGestures(scr) {
  const els = scr._els;
  const view = scr.view;
  const an = scr.analysis;
  attachGraphGestures(els.mainCanvas,
    (panX, panY, zx, zy, cx, cy, w, h) => {
      const gw = w - PAD_L - PAD_R, gh = h - PAD_TOP - PAD_BOT;
      view.transformX(panX, zx, Math.min(Math.max((cx - PAD_L) / gw, 0), 1), gw);
      view.main.transform(an.yMin, an.yMax, panY, zy, Math.min(Math.max((cy - PAD_TOP) / gh, 0), 1), gh);
      drawViewerGraphs(scr);
      updateViewInfo(scr);
    },
    () => { view.reset(); drawViewerGraphs(scr); updateViewerChrome(scr); });
  const lim = an.maxAmp * 1.2;
  attachGraphGestures(els.compCanvas,
    (panX, panY, zx, zy, cx, cy, w, h) => {
      const gw = w - PAD_L - PAD_R, gh = h - PAD_TOP - 8;
      view.transformX(panX, zx, Math.min(Math.max((cx - PAD_L) / gw, 0), 1), gw);
      view.comp.transform(-lim, lim, panY, zy, Math.min(Math.max((cy - PAD_TOP) / gh, 0), 1), gh);
      drawViewerGraphs(scr);
      updateViewInfo(scr);
    },
    () => { view.reset(); drawViewerGraphs(scr); updateViewerChrome(scr); });
}

/* ---------- 状態表示の更新(レイアウトを跳ねさせない) ---------- */
function updateViewerChrome(scr) {
  const els = scr._els;
  if (!els) return;
  const an = scr.analysis;
  const count = scr.anim.count;
  const total = an.steps.length;

  // ステータス行
  if (els.status) {
    els.status.innerHTML = "";
    const text = el("div", "status-text");
    if (count === 0) {
      text.appendChild(el("span", "", "▶ を押すと正弦波を1つずつ足していきます"));
    } else {
      const k = count - 1;
      const st = an.steps[k];
      text.appendChild(el("span", "", "第" + count + "段階 —"));
      text.appendChild(numBadge(st.label, stepColor(pal, k), 18));
      text.appendChild(el("span", "", st.n === 0 ? "定数項を足しました" : "を足しました"));
    }
    els.status.appendChild(text);
    if (total <= 14) {
      const dots = el("div", "dots");
      for (let i = 0; i < total; i++) {
        const d = el("span", "dot" + (i === count - 1 ? " current" : ""));
        d.style.background = i < count ? stepColor(pal, i) : pal.idle;
        dots.appendChild(d);
      }
      els.status.appendChild(dots);
    } else {
      const track = el("div", "progress-track");
      const fill = el("div", "progress-fill");
      fill.style.width = (count / total * 100) + "%";
      fill.style.background = count > 0 ? stepColor(pal, count - 1) : pal.idle;
      track.appendChild(fill);
      els.status.appendChild(track);
    }
  }

  // 凡例(「今足した」は常時表示し、無いときは薄くする)
  if (els.legend) {
    els.legend.innerHTML = "";
    const mk = (label, sample, dim) => {
      const item = el("span", "legend-item" + (dim ? " dim" : ""));
      item.appendChild(sample);
      item.appendChild(el("span", "", label));
      return item;
    };
    els.legend.appendChild(mk("元の波形", dashSample(pal.target, [0.5, 4], 2, 20), false));
    els.legend.appendChild(mk("合成", dashSample(pal.sum, null, 3, 20), false));
    const k = Math.max(count - 1, 0);
    els.legend.appendChild(mk("今足した",
      dashSample(stepColor(pal, k), dashOf(k), 2, 20),
      !(settings.overlay && count > 0)));
  }

  // 成分ヘッダー + RMS
  if (els.compHeader) {
    els.compHeader.innerHTML = "";
    const note = count > SHOW_LAST ? "(直近" + SHOW_LAST + "項)" : "";
    els.compHeader.appendChild(el("span", "label", "足し合わせている正弦波" + note));
    els.compHeader.appendChild(el("span", "rms-label", "RMS誤差 "));
    els.compHeader.appendChild(el("span", "rms-val", fmt(an.rms[count], 3)));
  }

  updateViewInfo(scr);
  if (els.fitBtn) els.fitBtn.disabled = scr.view.isDefault;
  updateTermList(scr);
  updateFooter(scr);
}

function updateViewInfo(scr) {
  const els = scr._els;
  if (!els || !els.viewInfo) return;
  const view = scr.view;
  els.viewInfo.textContent = view.isDefault
    ? "ピンチで拡大(横=時間・縦=値)/ドラッグで移動/ダブルタップで戻す"
    : "表示 " + timeLabel(view.uStart) + " 〜 " + timeLabel(view.uStart + view.uSpan) + "   " +
      "横×" + trimNumber(view.zoomX, 1) + "  縦×" + trimNumber(view.main.zoom, 1);
  if (els.fitBtn) els.fitBtn.disabled = view.isDefault;
}

/* ---------- 項の一覧 ---------- */
function buildTermList(scr) {
  const an = scr.analysis;
  const list = el("div", "term-list");
  list.setAttribute("role", "list");
  const period = periodOf(an.p);
  scr._termRows = an.steps.map((st, i) => {
    const col = stepColor(pal, i);
    const row = el("button", "term-row");
    row.appendChild(numBadge(st.label, col));
    row.appendChild(dashSample(col, dashOf(i), 2, 30));
    row.appendChild(el("span", "expr",
      joinParts(stepParts(st, period, settings.digits), true)));
    row.appendChild(el("span", "note", ""));
    row.addEventListener("click", () => {
      tapSound();
      scr.anim.jumpTo(i + 1);
      kickViewer(scr);
      scrollTermList(scr, true);
    });
    list.appendChild(row);
    return row;
  });
  return list;
}
function updateTermList(scr) {
  if (!scr._termRows) return;
  const an = scr.analysis;
  const count = scr.anim.count;
  scr._termRows.forEach((row, i) => {
    const col = stepColor(pal, i);
    const current = i === count - 1;
    row.style.opacity = i < count ? "1" : i === count ? "0.5" : "0.28";
    row.style.background = current ? hexAlpha(col, 0.14) : "transparent";
    row.style.borderColor = current ? hexAlpha(col, 0.5) : "transparent";
    const note = current ? "今足した" : i === count ? "次" : an.steps[i].n === 0 ? "定数項" : "";
    row.querySelector(".note").textContent = note;
  });
}
function scrollTermList(scr, smooth) {
  const els = scr._els;
  if (!els || !els.termList || !scr._termRows) return;
  const idx = Math.max(scr.anim.count - 2, 0);
  const row = scr._termRows[idx];
  if (!row) return;
  const list = els.termList;
  const target = row.offsetTop - list.offsetTop;
  list.scrollTo({ top: Math.max(target - 2, 0), behavior: smooth ? "smooth" : "auto" });
}

/* ---------- フッター(項数スライダー・再生操作) ---------- */
function buildFooter(scr) {
  const an = scr.analysis;
  const total = an.steps.length;
  const footer = el("div", "footer");

  const sliderRow = el("div", "footer-slider");
  sliderRow.appendChild(el("span", "label", "項数"));
  const slider = appSlider(scr.anim.count, 0, total, 1, v => {
    scr.anim.scrubTo(Math.round(v));
    drawViewerGraphs(scr);
    updateViewerChrome(scr);
  }, "項数");
  sliderRow.appendChild(slider);
  const countLabel = el("span", "count", scr.anim.count + " / " + total);
  sliderRow.appendChild(countLabel);
  footer.appendChild(sliderRow);

  const controls = el("div", "footer-controls");
  const speed = pill(speedText(settings.speed), false, { mono: true, height: 44 }, () => {
    settings.speed = settings.speed < 0.75 ? 1 : settings.speed < 1.5 ? 2 : 0.5;
    saveSettings();
    updateFooter(scr);
  });
  speed.classList.add("speed-pill");
  controls.appendChild(speed);
  controls.appendChild(el("span", "sp"));
  const center = el("div", "center");
  const prevBtn = iconBtn("prev", "1項戻す", { size: 48, outlined: true, enabled: scr.anim.count > 0 }, () => {
    scr.anim.prev();
    kickViewer(scr);
    scrollTermList(scr, true);
  });
  const playBtn = iconBtn(scr.anim.playing ? "pause" : "play",
    scr.anim.playing ? "一時停止" : "再生", { size: 60, primary: true }, () => {
      if (scr.anim.playing) scr.anim.pause();
      else scr.anim.play(settings.interval);
      kickViewer(scr);
    });
  const nextBtn = iconBtn("next", "1項進める", { size: 48, outlined: true, enabled: scr.anim.count < total }, () => {
    scr.anim.next();
    kickViewer(scr);
    scrollTermList(scr, true);
  });
  center.appendChild(prevBtn);
  center.appendChild(playBtn);
  center.appendChild(nextBtn);
  controls.appendChild(center);
  controls.appendChild(el("span", "sp"));
  controls.appendChild(iconBtn("restart", "最初から", { outlined: true }, () => {
    scr.anim.restart();
    kickViewer(scr);
    scrollTermList(scr, true);
  }));
  footer.appendChild(controls);

  scr._footerEls = { slider, countLabel, speed, prevBtn, playBtn, nextBtn };
  return footer;
}
function updateFooter(scr) {
  const f = scr._footerEls;
  if (!f) return;
  const total = scr.analysis.steps.length;
  const count = scr.anim.count;
  if (document.activeElement !== f.slider) f.slider.value = count;
  f.slider._paint();
  f.countLabel.textContent = count + " / " + total;
  f.speed.textContent = speedText(settings.speed);
  f.prevBtn.disabled = count <= 0;
  f.nextBtn.disabled = count >= total;
  const glyph = scr.anim.playing ? "pause" : "play";
  if (f.playBtn.dataset.glyph !== glyph) {
    f.playBtn.dataset.glyph = glyph;
    f.playBtn.innerHTML = glyphSvg(glyph, Math.round(60 * 0.42));
    const desc = scr.anim.playing ? "一時停止" : "再生";
    f.playBtn.setAttribute("aria-label", desc);
    f.playBtn.title = desc;
  }
}

/* ---------- グラフ描画 ---------- */
function drawViewerGraphs(scr) {
  const els = scr._els;
  if (!els || !els.mainCanvas || !els.mainCanvas.isConnected) return;
  drawMainGraph(scr, els.mainCanvas);
  drawComponentsGraph(scr, els.compCanvas);
}

function drawMainGraph(scr, canvas) {
  const an = scr.analysis;
  const count = scr.anim.count;
  const view = scr.view;
  const { ctx, w: cw, h: ch } = fitCanvas(canvas);
  const w = cw - PAD_L - PAD_R;
  const h = ch - PAD_TOP - PAD_BOT;
  if (w <= 0 || h <= 0) return;
  const u0 = view.uStart, span = view.uSpan;
  const r = view.main.range(an.yMin, an.yMax);
  const lo = r[0], hi = r[1];
  const pts = Math.min(Math.max(Math.floor(w / 1.5), 120), 900);
  const target = new Float64Array(pts);
  for (let i = 0; i < pts; i++) target[i] = evalWave(an.p, u0 + span * i / (pts - 1));
  const base = new Float64Array(pts);
  const term = new Float64Array(pts);
  an.fillSums(u0, span, pts, count, base, term);
  const alpha = scr.anim.alpha(settings.interval * MORPH_RATIO);

  const xOf = i => PAD_L + w * i / (pts - 1);
  const xOfU = u => PAD_L + (u - u0) / span * w;
  const yOf = v => PAD_TOP + (hi - v) / (hi - lo) * h;
  const yStep = niceStep((hi - lo) / 4);
  const yTicks = ticks(lo, hi, yStep);
  const tTicks = timeTicks(u0, span);

  ctx.save();
  ctx.beginPath();
  ctx.rect(PAD_L, PAD_TOP, w, h);
  ctx.clip();
  ctx.lineWidth = 1;
  for (const v of yTicks) {
    ctx.strokeStyle = v === 0.0 ? pal.idle : pal.grid;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(PAD_L, yOf(v));
    ctx.lineTo(PAD_L + w, yOf(v));
    ctx.stroke();
  }
  for (const [u, whole] of tTicks) {
    ctx.strokeStyle = whole ? pal.idle : pal.grid;
    ctx.setLineDash(whole ? [] : [2, 4]);
    ctx.beginPath();
    ctx.moveTo(xOfU(u), PAD_TOP);
    ctx.lineTo(xOfU(u), PAD_TOP + h);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // 元の波形(灰色の点線)
  ctx.strokeStyle = pal.target;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.setLineDash([0.5, 4]);
  plotPath(ctx, pts, xOf, i => yOf(target[i]));
  ctx.stroke();
  ctx.setLineDash([]);

  if (count > 0) {
    const k = count - 1;
    const col = stepColor(pal, k);
    if (settings.overlay) {
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 1.6;
      ctx.lineCap = "butt";
      ctx.setLineDash(dashOf(k));
      plotPath(ctx, pts, xOf, i => yOf(term[i] * alpha));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = pal.sum;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    plotPath(ctx, pts, xOf, i => yOf(base[i] + alpha * term[i]));
    ctx.stroke();
    if (settings.overlay) {
      const st = an.steps[k];
      const targetU = u0 + span * (0.15 + (k * 0.29) % 0.7);
      const u = st.peakU(targetU, u0 + span * 0.04, u0 + span * 0.96);
      canvasBadge(ctx, xOfU(u), yOf(st.value(u) * alpha), st.label, col);
    }
  }
  ctx.restore();

  for (const v of yTicks) {
    canvasLabel(ctx, valueLabel(v, yStep), cw - 2, yOf(v) - 6, pal.sub, 9, 2);
  }
  for (const [u] of tTicks) {
    canvasLabel(ctx, timeLabel(u), xOfU(u), PAD_TOP + h + 3, pal.sub, 9, 1);
  }
}

function drawComponentsGraph(scr, canvas) {
  const an = scr.analysis;
  const count = scr.anim.count;
  const view = scr.view;
  const { ctx, w: cw, h: ch } = fitCanvas(canvas);
  const w = cw - PAD_L - PAD_R;
  const h = ch - PAD_TOP - 8;
  if (w <= 0 || h <= 0) return;
  const u0 = view.uStart, span = view.uSpan;
  const lim = an.maxAmp * 1.2;
  const r = view.comp.range(-lim, lim);
  const lo = r[0], hi = r[1];
  const xOfU = u => PAD_L + (u - u0) / span * w;
  const yOf = v => PAD_TOP + (hi - v) / (hi - lo) * h;

  ctx.save();
  ctx.beginPath();
  ctx.rect(PAD_L, PAD_TOP, w, h);
  ctx.clip();
  ctx.lineWidth = 1;
  ctx.strokeStyle = pal.idle;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(PAD_L, yOf(0.0));
  ctx.lineTo(PAD_L + w, yOf(0.0));
  ctx.stroke();
  for (const [u, whole] of timeTicks(u0, span)) {
    ctx.strokeStyle = whole ? pal.idle : pal.grid;
    ctx.setLineDash(whole ? [] : [2, 4]);
    ctx.beginPath();
    ctx.moveTo(xOfU(u), PAD_TOP);
    ctx.lineTo(xOfU(u), PAD_TOP + h);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();

  if (count === 0) {
    canvasLabel(ctx, "まだ何も足していません", cw / 2, ch / 2 - 9, pal.sub, 12, 1, false, false);
    return;
  }
  const pts = Math.min(Math.max(Math.floor(w / 1.5), 120), 900);
  const from = Math.max(0, count - SHOW_LAST);
  const rows = count - from;
  const values = [];
  for (let i = 0; i < rows; i++) values.push(new Float64Array(pts));
  an.fillTerms(u0, span, pts, from, count, values);
  const xOf = i => PAD_L + w * i / (pts - 1);
  const alpha = scr.anim.alpha(settings.interval * MORPH_RATIO);

  ctx.save();
  ctx.beginPath();
  ctx.rect(PAD_L, PAD_TOP, w, h);
  ctx.clip();
  for (let k = from; k < count; k++) {
    const a = k === count - 1 ? alpha : 1;
    const vals = values[k - from];
    ctx.strokeStyle = stepColor(pal, k);
    ctx.globalAlpha = k === count - 1 ? 1 : 0.8;
    ctx.lineWidth = k === count - 1 ? 2.4 : 1.8;
    ctx.lineCap = dashOf(k)[0] < 2 ? "round" : "butt";
    ctx.lineJoin = "round";
    ctx.setLineDash(dashOf(k));
    plotPath(ctx, pts, xOf, i => yOf(vals[i] * a));
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  for (let k = from; k < count; k++) {
    const a = k === count - 1 ? alpha : 1;
    const st = an.steps[k];
    const targetU = u0 + span * (0.08 + (k * 0.29) % 0.84);
    const u = st.peakU(targetU, u0 + span * 0.03, u0 + span * 0.97);
    canvasBadge(ctx, xOfU(u), yOf(st.value(u) * a), st.label, stepColor(pal, k));
  }
  ctx.restore();
}

/* ---------- 係数・級数 ---------- */
function buildCoeffPane(screen, scr) {
  scr._els = null;
  const an = scr.analysis;
  const d = settings.digits;
  const pane = el("div", "coeff-pane");

  const defPanel = el("div", "panel");
  defPanel.style.gap = "6px";
  defPanel.appendChild(el("div", "panel-caption", "算出したフーリエ係数"));
  defPanel.appendChild(el("div", "def-line", definitionText(an.p.kind)));
  defPanel.appendChild(el("div", "param-line",
    paramText(an.p) + ",  " + omegaText(periodOf(an.p))));
  const spacer = el("div");
  spacer.style.height = "2px";
  defPanel.appendChild(spacer);
  const lines = el("div", "coef-lines");
  lines.textContent = coefficientLines(an.p.kind).join("\n");
  lines.style.whiteSpace = "pre-wrap";
  defPanel.appendChild(lines);
  pane.appendChild(defPanel);

  // 振幅スペクトル
  const specPanel = el("div", "panel spectrum-panel");
  const specHead = el("div", "spectrum-head");
  const specTitles = el("div", "titles");
  specTitles.appendChild(el("div", "t1", "振幅スペクトル  cₙ = √(aₙ² + bₙ²)"));
  specTitles.appendChild(el("div", "t2", "2本指で横に拡大・1本指でスクロール"));
  specHead.appendChild(specTitles);
  specHead.appendChild(pill("対数", scr.spectrumLog, { height: 30 }, () => {
    scr.spectrumLog = !scr.spectrumLog;
    render();
  }));
  specPanel.appendChild(specHead);
  const specScroll = el("div", "spectrum-scroll");
  const specCanvas = el("canvas");
  specScroll.appendChild(specCanvas);
  specPanel.appendChild(specScroll);
  pane.appendChild(specPanel);
  attachSpectrumGestures(scr, specScroll, specCanvas);
  requestAnimationFrame(() => drawSpectrum(scr, specCanvas));

  pane.appendChild(coefTable(scr));

  // 展開した級数
  const seriesPanel = el("div", "panel");
  seriesPanel.style.gap = "8px";
  const sHead = el("div", "series-head");
  sHead.appendChild(el("span", "label", "展開した級数"));
  const controls = el("div", "controls");
  controls.appendChild(pill("数値", !scr.symbolic, { height: 32 }, () => {
    scr.symbolic = false;
    render();
  }));
  controls.appendChild(pill("記号", scr.symbolic, { height: 32 }, () => {
    scr.symbolic = true;
    render();
  }));
  controls.appendChild(iconBtn("copy", "コピー", { size: 32, outlined: true }, () => {
    const text = scr.symbolic
      ? symbolicSeries(an.p.kind).concat(coefficientLines(an.p.kind)).join("\n")
      : numericSeriesPlain(an, d);
    copyText(text);
  }));
  sHead.appendChild(controls);
  seriesPanel.appendChild(sHead);

  if (scr.symbolic) {
    const body = el("div", "symbolic-body");
    body.textContent = symbolicSeries(an.p.kind).join("\n");
    seriesPanel.appendChild(body);
    seriesPanel.appendChild(el("div", "param-line",
      "T = " + periodText(periodOf(an.p)) + ",  " + omegaText(periodOf(an.p))));
  } else {
    const body = el("div", "series-body");
    // f(t) ≈ の後に、各項を項の色で表示する
    body.appendChild(document.createTextNode("f(t) ≈ "));
    if (an.steps.length === 0) body.appendChild(document.createTextNode("0"));
    an.steps.forEach((st, i) => {
      if (i > 0) body.appendChild(document.createTextNode("\n     "));
      const span = el("span", "", joinParts(stepParts(st, periodOf(an.p), d), i === 0));
      span.style.color = stepColor(pal, i);
      span.style.fontWeight = "500";
      body.appendChild(span);
    });
    seriesPanel.appendChild(body);
    seriesPanel.appendChild(el("div", "series-note", "N = " + an.n + " まで、値が 0 の項は省略"));
  }
  pane.appendChild(seriesPanel);

  const bottom = el("div");
  bottom.style.height = "4px";
  bottom.style.flex = "none";
  pane.appendChild(bottom);
  screen.appendChild(pane);
}

function copyText(text) {
  const done = () => toast("コピーしました");
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
  } else {
    fallbackCopy(text, done);
  }
}
function fallbackCopy(text, done) {
  const ta = el("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand("copy");
    done();
  } catch (e) {
    toast("コピーできませんでした");
  }
  ta.remove();
}

function spectrumAmps(an) {
  const amps = new Float64Array(an.n + 1);
  for (let k = 0; k <= an.n; k++) {
    amps[k] = k === 0 ? Math.abs(an.coeffs.dc) : Math.hypot(an.coeffs.a[k], an.coeffs.b[k]);
  }
  return amps;
}
function drawSpectrum(scr, canvas) {
  if (!canvas.isConnected) return;
  const an = scr.analysis;
  const n = an.n;
  const slot = scr.spectrumSlot;
  canvas.style.width = (slot * (n + 1) + 16) + "px";
  const { ctx, w: cw, h: ch } = fitCanvas(canvas);
  const amps = spectrumAmps(an);
  // 対数表示の下限: 最大値の 1/10000 か、0 でない最小値の半分
  let minNz = Infinity;
  for (const c of amps) if (c > 0 && c < minNz) minNz = c;
  const logMin = Math.max(an.maxAmp * 1e-4, (minNz === Infinity ? an.maxAmp : minNz) * 0.5);
  const base = ch - 18;
  const topPad = 16;
  const hh = base - topPad;
  const barW = slot * 0.66;
  const lMin = Math.log10(logMin);
  const lMax = Math.log10(an.maxAmp);
  const barH = c => {
    if (scr.spectrumLog) {
      if (c <= 0) return 0;
      return Math.min(Math.max((Math.log10(c) - lMin) / Math.max(lMax - lMin, 1e-9) * hh, 0), hh);
    }
    return c / an.maxAmp * hh;
  };
  ctx.strokeStyle = pal.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, base);
  ctx.lineTo(cw, base);
  ctx.stroke();
  const labelEvery = slot < 18 ? 5 : slot < 24 ? 2 : 1;
  for (let k = 0; k <= n; k++) {
    const c = amps[k];
    const si = an.stepOfN[k];
    const x = 8 + slot * k + (slot - barW) / 2;
    const bh = si >= 0 ? Math.max(2, barH(c)) : 2;
    ctx.fillStyle = si >= 0 ? stepColor(pal, si) : pal.idle;
    const r = Math.min(3, bh / 2, barW / 2);
    ctx.beginPath();
    ctx.roundRect(x, base - bh, barW, bh, r);
    ctx.fill();
    if (si >= 0 && slot >= 24) {
      const txt = c >= 0.01 ? fmt(c, 2) : "<.01";
      canvasLabel(ctx, txt, x + barW / 2, base - bh - 13, pal.text, 8.5, 1);
    }
    if (k % labelEvery === 0) {
      canvasLabel(ctx, String(k), x + barW / 2, base + 3, pal.sub, 10, 1);
    }
  }
}
function attachSpectrumGestures(scr, scrollEl, canvas) {
  // 2本指のピンチで横に拡大、1本指/マウスドラッグでスクロール、Ctrl+ホイールでも拡大
  const pointers = new Map();
  let dragStartX = 0, dragStartScroll = 0, dragging = false;
  canvas.addEventListener("pointerdown", e => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1 && e.pointerType === "mouse") {
      dragging = true;
      dragStartX = e.clientX;
      dragStartScroll = scrollEl.scrollLeft;
    }
  });
  canvas.addEventListener("pointermove", e => {
    if (!pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId);
    if (pointers.size >= 2) {
      const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)[1];
      const pd = Math.abs(prev.x - other.x);
      const cd = Math.abs(e.clientX - other.x);
      if (pd > 20 && cd > 20) {
        scr.spectrumSlot = Math.min(Math.max(scr.spectrumSlot * cd / pd, 14), 90);
        drawSpectrum(scr, canvas);
      }
      e.preventDefault();
    } else if (dragging) {
      scrollEl.scrollLeft = dragStartScroll - (e.clientX - dragStartX);
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  const end = e => { pointers.delete(e.pointerId); if (pointers.size === 0) dragging = false; };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("wheel", e => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
      scr.spectrumSlot = Math.min(Math.max(scr.spectrumSlot * Math.exp(-delta * 0.0015), 14), 90);
      drawSpectrum(scr, canvas);
    }
  }, { passive: false });
}

function coefTable(scr) {
  const an = scr.analysis;
  const d = settings.digits;
  const panel = el("div", "panel coef-table");
  const head = el("div", "coef-row head");
  head.appendChild(el("span", "n-cell", "n"));
  head.appendChild(el("span", "v", "aₙ"));
  head.appendChild(el("span", "v", "bₙ"));
  head.appendChild(el("span", "v", "cₙ"));
  panel.appendChild(head);
  panel.appendChild(el("div", "table-divider"));
  for (let k = 0; k <= an.n; k++) {
    const a = k === 0 ? an.coeffs.dc : an.coeffs.a[k];
    const b = k === 0 ? 0.0 : an.coeffs.b[k];
    const c = k === 0 ? Math.abs(a) : Math.hypot(a, b);
    const rowVals = [
      a === 0.0 ? "0" : fmt(a, d),
      k === 0 ? "—" : b === 0.0 ? "0" : fmt(b, d),
      c === 0.0 ? "0" : fmt(c, d),
    ];
    const si = an.stepOfN[k];
    const fg = si >= 0 ? pal.text : pal.faint;
    const row = el("div", "coef-row");
    const nCell = el("span", "n-cell");
    const dot = el("span", "coef-dot");
    dot.style.background = si >= 0 ? stepColor(pal, si) : pal.idle;
    nCell.appendChild(dot);
    const nText = el("span", "", String(k));
    nText.style.color = fg;
    nCell.appendChild(nText);
    row.appendChild(nCell);
    for (const v of rowVals) {
      const cell = el("span", "v", v);
      cell.style.color = fg;
      row.appendChild(cell);
    }
    panel.appendChild(row);
  }
  panel.appendChild(el("div", "table-divider"));
  panel.appendChild(el("div", "table-note", "n = 0 の行は直流分 a₀/2(定数項)"));
  return panel;
}

/* ======================================================================
 *  指でなぞる (DrawScreen.kt)
 * ====================================================================== */
/** 指でなぞった値を時間スロットに記録する */
class DrawRecorder {
  constructor() {
    this.slots = 512;
    this.data = new Float32Array(this.slots);
    this.state = 0; // 0 = 待機, 1 = 記録中, 2 = 完了
    this.t = 0;
    this.filled = -1;
    this.lastY = 0;
  }
  reset() {
    this.state = 0;
    this.t = 0;
    this.filled = -1;
  }
  start(y) {
    this.data[0] = y;
    this.lastY = y;
    this.filled = 0;
    this.t = 0;
    this.state = 1;
  }
  /** @return 規定時間に達したら true */
  advance(dt, duration, y) {
    this.t = Math.min(duration, this.t + dt);
    const yy = y === null || y === undefined ? this.lastY : y;
    const idx = Math.min(this.slots - 1, Math.floor(this.t / duration * this.slots));
    const f0 = this.filled;
    if (idx > f0) {
      const y0 = this.lastY;
      for (let j = f0 + 1; j <= idx; j++) {
        const s = (j - f0) / (idx - f0);
        this.data[j] = y0 + (yy - y0) * s;
      }
      this.filled = idx;
    } else if (f0 >= 0) {
      this.data[f0] = yy;
    }
    this.lastY = yy;
    return this.t >= duration;
  }
  /** 記録した区間を1周期として slots 点に等間隔で並べ直す */
  result() {
    const f = this.filled;
    if (f >= this.slots - 1) return Float32Array.from(this.data);
    const len = f + 1;
    const out = new Float32Array(this.slots);
    for (let j = 0; j < this.slots; j++) {
      const src = j * len / this.slots;
      const i0 = Math.min(Math.max(Math.floor(src), 0), f);
      const i1 = Math.min(i0 + 1, f);
      const r = src - i0;
      out[j] = this.data[i0] * (1 - r) + this.data[i1] * r;
    }
    return out;
  }
}

const MIN_DRAW_SEC = 0.5;
const MAX_DRAW_SEC = 60;
/** ±0.5 s 刻みで動かす。半端な値(任意入力)からは近い 0.5 の倍数へそろえる */
function stepDuration(cur, dir) {
  const snapped = dir > 0
    ? Math.floor(cur / 0.5 + 1e-4) * 0.5 + 0.5
    : Math.ceil(cur / 0.5 - 1e-4) * 0.5 - 0.5;
  return Math.min(Math.max(snapped, MIN_DRAW_SEC), MAX_DRAW_SEC);
}

function renderDraw(root, scr) {
  if (!scr.rec) {
    scr.rec = new DrawRecorder();
    scr.finger = null;
    scr._raf = 0;
  }
  const rec = scr.rec;
  const duration = settings.drawDuration;
  const screen = el("div", "screen draw-screen" + (navDirection === "back" ? " back" : ""));
  screen.appendChild(topBar("指でなぞる", goBack, null));
  screen.appendChild(el("div", "draw-desc",
    "時間は左から右へ自動で進みます。下の枠の中で指を上下に動かすと、その高さが記録されます。端まで進むと1周期として展開します。"));

  const recRow = el("div", "rec-row");
  const recDot = el("span", "rec-dot" + (rec.state === 1 ? " on" : ""));
  recRow.appendChild(recDot);
  const recLabel = el("span", "rec-label", rec.state === 1 ? "記録中" : "待機中(指を置くと開始)");
  recRow.appendChild(recLabel);
  const elapsed = el("span", "elapsed", fmt(rec.t, 2) + " / " + fmt(duration, 2) + " s");
  recRow.appendChild(elapsed);
  screen.appendChild(recRow);

  const progress = el("div", "rec-progress");
  const progressFill = el("div", "fill");
  progressFill.style.width = (Math.min(Math.max(rec.t / duration, 0), 1) * 100) + "%";
  progress.appendChild(progressFill);
  screen.appendChild(progress);

  const panel = el("div", "panel draw-panel");
  const canvas = el("canvas", "draw-canvas");
  panel.appendChild(canvas);
  const placeholder = el("div", "draw-placeholder", "ここに指を置くと記録が始まります");
  placeholder.style.display = rec.state === 0 ? "flex" : "none";
  panel.appendChild(placeholder);
  screen.appendChild(panel);

  const editable = rec.state !== 1;
  const durRow = el("div", "draw-duration-row");
  const durLabels = el("div", "labels");
  durLabels.appendChild(el("div", "", "1周期の長さ"));
  durLabels.appendChild(el("div", "sub", "記録する時間 = 展開する周期 T"));
  durRow.appendChild(durLabels);
  durRow.appendChild(stepper(
    trimNumber(duration, 2) + " s",
    () => { settings.drawDuration = stepDuration(settings.drawDuration, -1); saveSettings(); render(); },
    () => { settings.drawDuration = stepDuration(settings.drawDuration, +1); saveSettings(); render(); },
    editable && duration > MIN_DRAW_SEC + 1e-4,
    editable && duration < MAX_DRAW_SEC - 1e-4
  ));
  screen.appendChild(durRow);

  const presets = el("div", "draw-presets");
  for (const d of [1, 2, 4, 8]) {
    presets.appendChild(pill(d + " s", Math.abs(duration - d) < 1e-4,
      { mono: true, enabled: editable, height: 34 }, () => {
        settings.drawDuration = d;
        saveSettings();
        render();
      }));
  }
  const isPreset = [1, 2, 4, 8].some(d => Math.abs(duration - d) < 1e-4);
  presets.appendChild(pill("任意", !isPreset, { enabled: editable, height: 34 }, () => {
    periodDialog({
      initial: settings.drawDuration,
      title: "1周期の長さを入力",
      min: 0.1,
      max: MAX_DRAW_SEC,
      onOk: v => {
        settings.drawDuration = v;
        saveSettings();
        render();
      },
    });
  }));
  screen.appendChild(presets);

  const actions = el("div", "draw-actions");
  const retry = bigButton("やり直す", false, true, () => {
    rec.reset();
    scr.finger = null;
    stopDrawLoop(scr);
    render();
  });
  retry.classList.add("grow1");
  const canStop = rec.state === 1 && rec.filled >= 16;
  const stopBtn = bigButton("ここで止めて展開", true, canStop, () => finishDraw(scr));
  stopBtn.classList.add("grow16");
  actions.appendChild(retry);
  actions.appendChild(stopBtn);
  screen.appendChild(actions);

  root.appendChild(screen);
  scr._drawEls = { canvas, recDot, recLabel, elapsed, progressFill, placeholder, stopBtn };

  const PAD = 24;
  function normY(y) {
    const h = canvas.clientHeight;
    return Math.min(Math.max(1 - 2 * (y - PAD) / (h - 2 * PAD), -1), 1);
  }
  scr._normY = normY;
  canvas.addEventListener("pointerdown", e => {
    canvas.setPointerCapture(e.pointerId);
    const r = canvas.getBoundingClientRect();
    scr.finger = { x: e.clientX - r.left, y: e.clientY - r.top };
    if (rec.state === 0) {
      rec.start(normY(scr.finger.y));
      render();
      startDrawLoop(scr);
    }
    drawDrawCanvas(scr);
  });
  canvas.addEventListener("pointermove", e => {
    if (!scr.finger) return;
    const r = canvas.getBoundingClientRect();
    scr.finger = { x: e.clientX - r.left, y: e.clientY - r.top };
    if (rec.state !== 1) drawDrawCanvas(scr);
  });
  const endFinger = () => { scr.finger = null; drawDrawCanvas(scr); };
  canvas.addEventListener("pointerup", endFinger);
  canvas.addEventListener("pointercancel", endFinger);

  requestAnimationFrame(() => drawDrawCanvas(scr));
  if (rec.state === 1) startDrawLoop(scr);
}

function finishDraw(scr) {
  const rec = scr.rec;
  if (rec.state !== 1) return;
  const duration = settings.drawDuration;
  const period = rec.filled >= rec.slots - 1 ? duration : rec.t;
  rec.state = 2;
  stopDrawLoop(scr);
  const wp = Object.assign(defaultParams(), {
    kind: WaveKind.DRAWN,
    amp: 1.0,
    drawn: rec.result(),
    drawnPeriod: period,
    maxN: app.params.maxN,
  });
  app.lastDrawn = wp;
  replaceTop(makeViewer(wp, true, 0));
}

function startDrawLoop(scr) {
  stopDrawLoop(scr);
  let last = 0;
  const step = now => {
    scr._raf = 0;
    if (topScreen() !== scr || scr.rec.state !== 1) return;
    const dt = last === 0 ? 0 : Math.min((now - last) / 1000, 0.1);
    last = now;
    const fy = scr.finger ? scr._normY(scr.finger.y) : null;
    const done = scr.rec.advance(dt, settings.drawDuration, fy);
    updateDrawChrome(scr);
    drawDrawCanvas(scr);
    if (done) {
      finishDraw(scr);
      return;
    }
    scr._raf = requestAnimationFrame(step);
  };
  scr._raf = requestAnimationFrame(step);
}
function stopDrawLoop(scr) {
  if (scr._raf) cancelAnimationFrame(scr._raf);
  scr._raf = 0;
}
function updateDrawChrome(scr) {
  const els = scr._drawEls;
  if (!els) return;
  const rec = scr.rec;
  const duration = settings.drawDuration;
  els.elapsed.textContent = fmt(rec.t, 2) + " / " + fmt(duration, 2) + " s";
  els.progressFill.style.width = (Math.min(Math.max(rec.t / duration, 0), 1) * 100) + "%";
  els.stopBtn.disabled = !(rec.state === 1 && rec.filled >= 16);
}

function drawDrawCanvas(scr) {
  const els = scr._drawEls;
  if (!els || !els.canvas.isConnected) return;
  const rec = scr.rec;
  const duration = settings.drawDuration;
  const { ctx, w: cw, h: ch } = fitCanvas(els.canvas);
  const left = 16, right = cw - 16, top = 24, bot = ch - 24;
  const w = right - left;
  if (w <= 0 || bot - top <= 0) return;
  const yOf = v => top + (1 - v) / 2 * (bot - top);
  const xOfSlot = j => left + w * j / rec.slots;

  ctx.lineWidth = 1;
  ctx.strokeStyle = pal.grid;
  ctx.setLineDash([]);
  for (let q = 1; q <= 3; q++) {
    const x = left + w * q / 4;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bot);
    ctx.stroke();
  }
  ctx.strokeStyle = pal.idle;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(left, yOf(0));
  ctx.lineTo(right, yOf(0));
  ctx.stroke();
  ctx.strokeStyle = pal.line;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 4]);
  for (const v of [1, -1]) {
    ctx.beginPath();
    ctx.moveTo(left, yOf(v));
    ctx.lineTo(right, yOf(v));
    ctx.stroke();
  }
  ctx.setLineDash([]);
  canvasLabel(ctx, "+1", left + 4, yOf(1) - 15, pal.sub, 10, 0);
  canvasLabel(ctx, "−1", left + 16, yOf(-1) + 3, pal.sub, 10, 0);
  canvasLabel(ctx, "0", left, bot + 6, pal.sub, 10, 0);
  canvasLabel(ctx, "T", right, bot + 6, pal.sub, 10, 2);
  canvasLabel(ctx, "時間 →", (left + right) / 2, bot + 6, pal.sub, 10, 1, false, false);

  const cursorX = left + w * Math.min(Math.max(rec.t / duration, 0), 1);
  if (rec.state === 1) {
    ctx.fillStyle = hexAlpha(pal.bg, 0.35);
    ctx.fillRect(cursorX, top, right - cursorX, bot - top);
  }
  const f = rec.filled;
  if (f >= 0) {
    if (f >= 1) {
      ctx.strokeStyle = pal.draw;
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      plotPath(ctx, f + 1, i => xOfSlot(i), i => yOf(rec.data[i]));
      ctx.stroke();
    }
    ctx.strokeStyle = hexAlpha(pal.text, 0.6);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cursorX, top);
    ctx.lineTo(cursorX, bot);
    ctx.stroke();
    const pen = { x: xOfSlot(f), y: yOf(rec.data[f]) };
    const fp = scr.finger;
    if (fp) {
      ctx.strokeStyle = hexAlpha(pal.draw, 0.8);
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(pen.x, pen.y);
      ctx.lineTo(fp.x, pen.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(fp.x, fp.y, 22, 0, Math.PI * 2);
      ctx.fillStyle = hexAlpha(pal.text, 0.12);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(fp.x, fp.y, 22, 0, Math.PI * 2);
      ctx.strokeStyle = pal.text;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(pen.x, pen.y, 8, 0, Math.PI * 2);
    ctx.fillStyle = pal.surf;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(pen.x, pen.y, 6, 0, Math.PI * 2);
    ctx.fillStyle = pal.draw;
    ctx.fill();
  }
}

/* ======================================================================
 *  画面描画の振り分け・初期化
 * ====================================================================== */
function render() {
  const root = document.getElementById("app");
  const scr = topScreen();
  // 離れる画面のアニメーションを止める
  for (const s of app.stack) {
    if (s !== scr && s.type === "viewer") stopViewerLoop(s);
    if (s !== scr && s.type === "draw") stopDrawLoop(s);
  }
  root.innerHTML = "";
  if (scr.type === "home") renderHome(root);
  else if (scr.type === "settings") renderSettings(root);
  else if (scr.type === "draw") renderDraw(root, scr);
  else if (scr.type === "viewer") renderViewer(root, scr);
  navDirection = "forward";
}
function redrawCurrent() {
  render();
}

let resizeTimer = 0;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const scr = topScreen();
    if (scr.type === "viewer") {
      if (scr.tab === 0) drawViewerGraphs(scr);
      else render();
    } else if (scr.type === "draw") {
      drawDrawCanvas(scr);
    } else if (scr.type === "home") {
      render();
    }
  }, 120);
});

applyTheme();
try { history.replaceState({ depth: 0 }, ""); } catch (e) { /* 無視 */ }
render();

/* 検証用フック(自動テストから状態を読み取るため。表示には影響しない) */
window.__fourier = { app, settings, topScreen, makeViewer, pushScreen, render };

} // typeof document !== "undefined"
