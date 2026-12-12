/**
 * Phase 0: finite Duffing lattice simulation for the soliton-gestures outline
 * (projects/soliton-gestures/outline.md, Section 7.2 and Execution strategy).
 *
 * Model: per-site gated Duffing oscillator with nearest-neighbor coupling.
 *
 *   x''_n = -a_n(t) [ b x'_n + k (x_n - T_n) - d (x_n - T_n)^3 ]
 *           + C (x_{n+1} - 2 x_n + x_{n-1})
 *
 * Local dynamics: Kirkham (2025) Cognitive Science 49:e70064, Eq. 27
 *   (cubic soft spring; the -d(x-T)^3 term weakens the restoring force far
 *   from target — Sorensen & Gafos 2016, who use d up to 0.95k).
 * Activation ramp: Kroger et al. (1995) as reproduced in Kirkham (2025) Eq. 5.
 * Lattice coupling + boundary conditions: outline.md Section 7.2 / 3.8.
 *
 * Parameters (Kirkham 2025, papers/Kirkham_2025_DynamicalLawsSpeechGestures/notes.md):
 *   k = 592 s^-2   (median discovered stiffness)
 *   b = 0.264 s^-1 (discovered damping; dramatically under-damped, b/b_crit ~ 0.005)
 *   b_crit = 2*sqrt(k) ~ 48.66 s^-1 (Saltzman & Munhall 1989 critical-damping baseline)
 *   d in {0, 0.7k, 0.95k} (Sorensen & Gafos 2016 Fig. 19 values; x normalized
 *        so that target displacement = 1)
 *   C: free parameter (coarticulatory coupling); swept, reported as mu = C/k.
 *
 * Units: time in seconds, displacement normalized to unit target distance.
 */

export interface LatticeParams {
  N: number;          // number of gesture sites (5-15 per outline 3.8)
  k: number;          // stiffness, s^-2
  b: number;          // damping, s^-1
  d: number;          // cubic coefficient (soft spring), units of k
  C: number;          // inter-site coupling, s^-2
  dt: number;         // integrator step, s
  tMax: number;       // total simulated time, s
  /**
   * "gated": Kirkham (2025) Eq. 27 as written — activation gates the entire
   *   local force, so inactive sites are free masses (no restoring force,
   *   no damping). Faithful to the published equation, but the passive
   *   lattice rings without bound.
   * "neutral": local force always on, with the target blended by activation
   *   toward a neutral rest posture: T_eff = a(t)*T_gesture (Saltzman &
   *   Munhall 1989 neutral-attractor concept). More physical for connected
   *   speech; used as the primary variant for collision measurements.
   */
  variant: "gated" | "neutral";
}

export interface Gesture {
  site: number;
  target: number;     // T_n in normalized units
  tOn: number;        // activation onset, s
  tOff: number;       // activation offset, s
  rampMs: number;     // Kroger ramp duration, ms
}

export interface SimResult {
  t: Float64Array;                 // time axis
  x: Float64Array[];               // x[site][step]
  v: Float64Array[];               // v[site][step]
  diverged: boolean;
  divergedAt: number;              // time of divergence, s (NaN if none)
}

/** Kroger et al. (1995) sinusoidal ramp, Kirkham (2025) Eq. 5. */
export function activation(t: number, g: Gesture): number {
  const r = g.rampMs / 1000;
  if (t < g.tOn || t >= g.tOff) return 0;
  if (t < g.tOn + r) return Math.sin((Math.PI / 2) * (t - g.tOn) / r);
  if (t >= g.tOff - r) return Math.sin((Math.PI / 2) * (g.tOff - t) / r);
  return 1;
}

const DIVERGENCE_LIMIT = 5; // |x| beyond 5 target-distances = basin escape / blow-up

export function simulate(p: LatticeParams, gestures: Gesture[]): SimResult {
  const steps = Math.floor(p.tMax / p.dt) + 1;
  const t = new Float64Array(steps);
  const xOut: Float64Array[] = [], vOut: Float64Array[] = [];
  for (let n = 0; n < p.N; n++) {
    xOut.push(new Float64Array(steps));
    vOut.push(new Float64Array(steps));
  }

  const bySite: (Gesture | undefined)[] = new Array(p.N).fill(undefined);
  for (const g of gestures) bySite[g.site] = g;

  // State: [x_0..x_{N-1}, v_0..v_{N-1}]
  const state = new Float64Array(2 * p.N); // rest position x=0 everywhere
  const deriv = (time: number, s: Float64Array, out: Float64Array) => {
    for (let n = 0; n < p.N; n++) {
      const x = s[n], v = s[p.N + n];
      // Free ends: missing neighbor contributes nothing (utterance edge, outline 3.7/3.8)
      const xm = n > 0 ? s[n - 1] : x;
      const xp = n < p.N - 1 ? s[n + 1] : x;
      const g = bySite[n];
      let local = 0;
      if (p.variant === "gated") {
        if (g) {
          const a = activation(time, g);
          if (a > 0) {
            const e = x - g.target;
            local = -a * (p.b * v + p.k * e - p.d * e * e * e);
          }
        }
      } else {
        // neutral variant: restoring force and damping always on; activation
        // blends the target between neutral rest (0) and the gesture target.
        const a = g ? activation(time, g) : 0;
        const e = x - (g ? a * g.target : 0);
        local = -(p.b * v + p.k * e - p.d * e * e * e);
      }
      out[n] = v;
      out[p.N + n] = local + p.C * (xp - 2 * x + xm);
    }
  };

  // Classic RK4, fixed step
  const k1 = new Float64Array(2 * p.N), k2 = new Float64Array(2 * p.N);
  const k3 = new Float64Array(2 * p.N), k4 = new Float64Array(2 * p.N);
  const tmp = new Float64Array(2 * p.N);
  let diverged = false, divergedAt = NaN;

  for (let i = 0; i < steps; i++) {
    const time = i * p.dt;
    t[i] = time;
    for (let n = 0; n < p.N; n++) {
      xOut[n][i] = state[n];
      vOut[n][i] = state[p.N + n];
      if (Math.abs(state[n]) > DIVERGENCE_LIMIT && !diverged) {
        diverged = true;
        divergedAt = time;
      }
    }
    if (diverged) break;

    deriv(time, state, k1);
    for (let j = 0; j < tmp.length; j++) tmp[j] = state[j] + 0.5 * p.dt * k1[j];
    deriv(time + 0.5 * p.dt, tmp, k2);
    for (let j = 0; j < tmp.length; j++) tmp[j] = state[j] + 0.5 * p.dt * k2[j];
    deriv(time + 0.5 * p.dt, tmp, k3);
    for (let j = 0; j < tmp.length; j++) tmp[j] = state[j] + p.dt * k3[j];
    deriv(time + p.dt, tmp, k4);
    for (let j = 0; j < tmp.length; j++) {
      state[j] += (p.dt / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]);
    }
  }
  return { t, x: xOut, v: vOut, diverged, divergedAt };
}

// ---------- measurement helpers ----------

export function windowIndices(t: Float64Array, t0: number, t1: number): [number, number] {
  let i0 = 0, i1 = t.length - 1;
  while (i0 < t.length && t[i0] < t0) i0++;
  while (i1 > 0 && t[i1] > t1) i1--;
  return [i0, i1];
}

/** Time of peak |velocity| within a window. */
export function peakVelTime(res: SimResult, site: number, t0: number, t1: number): number {
  const [i0, i1] = windowIndices(res.t, t0, t1);
  let best = i0;
  for (let i = i0; i <= i1; i++) {
    if (Math.abs(res.v[site][i]) > Math.abs(res.v[site][best])) best = i;
  }
  return res.t[best];
}

/**
 * Time of the FIRST local maximum of |v| that reaches at least half the
 * window's global maximum. Robust against later oscillation lobes narrowly
 * beating the first peak (which shows up as spurious ~90 ms "shifts").
 */
export function firstVelPeakTime(res: SimResult, site: number, t0: number, t1: number): number {
  const [i0, i1] = windowIndices(res.t, t0, t1);
  let vmax = 0;
  for (let i = i0; i <= i1; i++) vmax = Math.max(vmax, Math.abs(res.v[site][i]));
  for (let i = i0 + 1; i < i1; i++) {
    const v = Math.abs(res.v[site][i]);
    if (v >= 0.5 * vmax &&
        v >= Math.abs(res.v[site][i - 1]) && v > Math.abs(res.v[site][i + 1])) {
      return res.t[i];
    }
  }
  return res.t[i1];
}

/** Time of nearest approach to target within a window. */
export function nearestApproachTime(
  res: SimResult, site: number, target: number, t0: number, t1: number,
): { time: number; dist: number } {
  const [i0, i1] = windowIndices(res.t, t0, t1);
  let best = i0;
  for (let i = i0; i <= i1; i++) {
    if (Math.abs(res.x[site][i] - target) < Math.abs(res.x[site][best] - target)) best = i;
  }
  return { time: res.t[best], dist: Math.abs(res.x[site][best] - target) };
}

/** Pearson correlation of two trajectories over a window (identity preservation). */
export function shapeCorrelation(
  a: SimResult, b: SimResult, site: number, t0: number, t1: number,
): number {
  const [i0, i1] = windowIndices(a.t, t0, t1);
  let sa = 0, sb = 0, n = 0;
  for (let i = i0; i <= i1; i++) { sa += a.x[site][i]; sb += b.x[site][i]; n++; }
  const ma = sa / n, mb = sb / n;
  let cov = 0, va = 0, vb = 0;
  for (let i = i0; i <= i1; i++) {
    const da = a.x[site][i] - ma, db = b.x[site][i] - mb;
    cov += da * db; va += da * da; vb += db * db;
  }
  return cov / Math.sqrt(va * vb);
}

/**
 * Per-gesture trajectory energy at a time point:
 * E = v^2/2 + k e^2/2 - d e^4/4 (soft-spring potential), e = x - T.
 * Candidate token-level conserved quantity (outline Section 4.4).
 */
export function gestureEnergy(res: SimResult, p: LatticeParams, g: Gesture, time: number): number {
  const [i0] = windowIndices(res.t, time, time);
  const e = res.x[g.site][i0] - g.target;
  const v = res.v[g.site][i0];
  return 0.5 * v * v + 0.5 * p.k * e * e - 0.25 * p.d * e ** 4;
}
