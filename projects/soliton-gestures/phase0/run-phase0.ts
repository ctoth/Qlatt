/**
 * Phase 0 experiment runner (outline.md, Execution strategy, steps 3-7).
 *
 * E1  Regime check (carrier question, outline 7.2): single gesture,
 *     Kirkham under-damped b vs Saltzman-Munhall critical damping.
 * E2  Influence decay along the lattice (model-side analog of the
 *     coupling-locality gate 6.1): profile of passive-site displacement
 *     vs distance in xi; monotonic vs oscillatory.
 * E3  Two-gesture collision (outline 4.3): different targets, same tract
 *     variable, overlapping activations. Measures landmark phase shifts,
 *     shape correlation vs isolated baselines, capture events, and
 *     trajectory-energy change. Linear (d=0) vs cubic (d=0.7k, 0.95k).
 *
 * Run:
 *   node --loader ts-node/esm/transpile-only --experimental-specifier-resolution=node \
 *     projects/soliton-gestures/phase0/run-phase0.ts
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import {
  LatticeParams, Gesture, SimResult,
  simulate, firstVelPeakTime, nearestApproachTime, shapeCorrelation, gestureEnergy,
} from "./duffing-lattice";

const HERE = path.dirname(fileURLToPath(import.meta.url));

// Kirkham (2025) discovered parameters; see duffing-lattice.ts header for provenance.
const K = 592;                   // s^-2
const B_UNDER = 0.264;           // s^-1
const B_CRIT = 2 * Math.sqrt(K); // s^-1, ~48.66

const BASE: Omit<LatticeParams, "d" | "C"> = {
  N: 11,
  k: K,
  b: B_UNDER,
  dt: 5e-5,   // 0.05 ms
  tMax: 0.6,  // 600 ms
};

const ACT_MS = 150;   // gesture activation duration; ~consonant/vowel gesture scale
const RAMP_MS = 20;   // Kroger ramp

const ms = (s: number) => s * 1000;
const fmt = (v: number, digits = 2) => (Number.isFinite(v) ? v.toFixed(digits) : "n/a");

/**
 * Build a gesture from its EMPIRICAL target. The equation target is the
 * virtual target T_v = x0 + (T - x0)/2 (Kirkham 2025 Eq. 24; x0 = 0 here):
 * under-damped dynamics swing through T_v and reach the empirical target at
 * the velocity zero-crossing. Driving the equation with the empirical target
 * over-drives the oscillator to 2T and (with the always-on soft spring)
 * escapes the cubic basin at deactivation.
 */
function gesture(site: number, empiricalTarget: number, tOnMs: number): Gesture {
  return {
    site, target: empiricalTarget / 2,
    tOn: tOnMs / 1000, tOff: (tOnMs + ACT_MS) / 1000, rampMs: RAMP_MS,
  };
}
const empirical = (g: Gesture) => 2 * g.target;

const report: string[] = [];
const out = (line = "") => { report.push(line); console.log(line); };
const results: Record<string, unknown> = {};

// ---------------------------------------------------------------- E1: regime
out("# Phase 0 results: finite Duffing lattice (N=11, free ends)");
out();
out(`Parameters: k=${K} s^-2, b_under=${B_UNDER} s^-1, b_crit=${fmt(B_CRIT)} s^-1, ` +
    `activation ${ACT_MS} ms (Kroger ramp ${RAMP_MS} ms), dt=0.05 ms.`);
out();
out("## E1: regime check (carrier question)");
out();

out("Single gesture, C=0, equation driven by the virtual target T_v = T/2");
out("(Kirkham Eq. 24). 'Attained' = first crossing of the EMPIRICAL target T=1.");
out();
interface E1Row { label: string; attainMs: number; peak: number; xEnd: number; crossings: number }
const e1rows: E1Row[] = [];
for (const [label, b] of [["under-damped (Kirkham)", B_UNDER], ["critically damped (S&M)", B_CRIT]] as const) {
  for (const dRel of [0, 0.7]) {
    const p: LatticeParams = { ...BASE, b, d: dRel * K, C: 0, variant: "gated" };
    const g = gesture(5, 1, 0);
    const T = empirical(g);
    const res = simulate(p, [g]);
    let attain = NaN, peak = -Infinity, crossings = 0, xEnd = NaN;
    for (let i = 1; i < res.t.length && res.t[i] <= g.tOff; i++) {
      const prev = res.x[5][i - 1] - T, cur = res.x[5][i] - T;
      if (prev < 0 && cur >= 0 || prev > 0 && cur <= 0) {
        crossings++;
        if (Number.isNaN(attain)) attain = res.t[i];
      }
      peak = Math.max(peak, res.x[5][i]);
      xEnd = res.x[5][i];
    }
    e1rows.push({ label: `${label}, d=${dRel}k`, attainMs: ms(attain), peak, xEnd, crossings });
  }
}
out("| Condition | empirical T attained (ms) | peak x (frac of T) | x at act end | T crossings in 150 ms |");
out("|---|---|---|---|---|");
for (const r of e1rows) {
  out(`| ${r.label} | ${fmt(r.attainMs, 1)} | ${fmt(r.peak)} | ${fmt(r.xEnd)} | ${r.crossings} |`);
}
results.e1 = e1rows;
out();

// ------------------------------------------------------- E2: influence decay
out("## E2: influence decay along xi (coupling profile)");
out();
out("Single gesture at site 5 (T=+1). Peak |displacement| induced at passive sites");
out("during 0-300 ms, by distance. Oscillatory-in-xi vs monotonic decay is the");
out("model-side discriminant mirroring gate 6.1.");
out();

const muSweep = [0.01, 0.05, 0.1, 0.2, 0.4];
const e2: Record<string, number[]> = {};
out(`| variant | mu = C/k | dist 1 | dist 2 | dist 3 | dist 4 | dist 5 | monotonic? |`);
out("|---|---|---|---|---|---|---|---|");
for (const variant of ["gated", "neutral"] as const) {
  for (const mu of muSweep) {
    const p: LatticeParams = { ...BASE, d: 0.7 * K, C: mu * K, variant };
    const res = simulate(p, [gesture(5, 1, 0)]);
    const peaks: number[] = [];
    for (let dist = 1; dist <= 5; dist++) {
      const site = 5 + dist;
      let peak = 0;
      for (let i = 0; i < res.t.length && res.t[i] <= 0.3; i++) {
        peak = Math.max(peak, Math.abs(res.x[site][i]));
      }
      peaks.push(peak);
    }
    const monotonic = peaks.every((v, i) => i === 0 || v <= peaks[i - 1] + 1e-12);
    e2[`${variant}|mu=${mu}`] = peaks;
    out(`| ${variant} | ${mu} | ${peaks.map(v => fmt(v, 3)).join(" | ")} | ${monotonic ? "yes" : "NO"} |`);
  }
}
results.e2 = e2;
out();

// ----------------------------------------------------------- E3: collisions
out("## E3: two-gesture collision (different targets, same tract variable)");
out();
out("A: site 5, T=+1, active 0-150 ms. B: site 6, T=-1, onset swept (overlap");
out("100%..20%). Baselines: each gesture alone at identical timing. Shifts are");
out("overlap-vs-isolated landmark time differences for gesture A; EMA floor ~2 ms.");
out();

interface E3Row {
  variant: string; d: string; mu: number; onsetMs: number; overlapPct: number;
  pvShiftMs: number; attainShiftMs: number; missDist: number;
  shapeR: number; endDisp: number; energyRatio: number;
  captured: boolean; diverged: boolean; divergedAtMs: number;
}
const e3rows: E3Row[] = [];

for (const variant of ["neutral", "gated"] as const) {
  for (const dRel of [0, 0.7, 0.95]) {
    for (const mu of [0.05, 0.1, 0.2]) {
      for (const onsetMs of [0, 40, 80, 120]) {
        const p: LatticeParams = { ...BASE, d: dRel * K, C: mu * K, variant };
        const gA = gesture(5, +1, 0);
        const gB = gesture(6, -1, onsetMs);
        const iso = simulate(p, [gA]);
        const both = simulate(p, [gA, gB]);

        const overlapPct = Math.max(0, (ACT_MS - onsetMs)) / ACT_MS * 100;
        const w0 = gA.tOn, w1 = gA.tOff;
        const diverged = both.diverged || iso.diverged;

        if (diverged) {
          e3rows.push({
            variant, d: `${dRel}k`, mu, onsetMs, overlapPct,
            pvShiftMs: NaN, attainShiftMs: NaN, missDist: NaN,
            shapeR: NaN, endDisp: NaN, energyRatio: NaN,
            captured: false, diverged: true,
            divergedAtMs: ms(both.diverged ? both.divergedAt : iso.divergedAt),
          });
          continue;
        }

        const pvShift = ms(firstVelPeakTime(both, 5, w0, w1) - firstVelPeakTime(iso, 5, w0, w1));
        const naIso = nearestApproachTime(iso, 5, empirical(gA), w0, w1);
        const naBoth = nearestApproachTime(both, 5, empirical(gA), w0, w1);
        const shapeR = shapeCorrelation(both, iso, 5, w0, w1);
        // displacement at activation end relative to isolated run
        const endIdx = Math.min(Math.floor(w1 / p.dt), both.t.length - 1);
        const endDisp = both.x[5][endIdx] - iso.x[5][endIdx];
        // capture: A ends nearer B's empirical target than its own
        const xEnd = both.x[5][endIdx];
        const captured = Math.abs(xEnd - empirical(gB)) < Math.abs(xEnd - empirical(gA));
        const eIso = gestureEnergy(iso, p, gA, w1 - 0.001);
        const eBoth = gestureEnergy(both, p, gA, w1 - 0.001);

        e3rows.push({
          variant, d: `${dRel}k`, mu, onsetMs, overlapPct,
          pvShiftMs: pvShift,
          attainShiftMs: ms(naBoth.time - naIso.time),
          missDist: naBoth.dist,
          shapeR, endDisp,
          energyRatio: eBoth / eIso,
          captured, diverged: false, divergedAtMs: NaN,
        });
      }
    }
  }
}

out("| variant | d | mu | overlap % | peak-vel shift (ms) | attain shift (ms) | miss dist | shape r | end disp | E ratio | captured | diverged at (ms) |");
out("|---|---|---|---|---|---|---|---|---|---|---|---|");
for (const r of e3rows) {
  out(`| ${r.variant} | ${r.d} | ${r.mu} | ${fmt(r.overlapPct, 0)} | ${fmt(r.pvShiftMs, 2)} | ` +
      `${fmt(r.attainShiftMs, 2)} | ${fmt(r.missDist, 3)} | ${fmt(r.shapeR, 4)} | ` +
      `${fmt(r.endDisp, 3)} | ${fmt(r.energyRatio, 3)} | ${r.captured ? "YES" : "no"} | ${r.diverged ? fmt(r.divergedAtMs, 0) : "-"} |`);
}
results.e3 = e3rows;
out();

// --------------------------------------------------- E3b: nonlinearity delta
out("## E3b: nonlinear excess (cubic minus linear collision response)");
out();
out("In a linear lattice (d=0) perturbations superpose exactly; any *difference*");
out("between the d>0 and d=0 collision responses is the genuinely nonlinear part —");
out("the quantity a soliton reading needs to be nonzero (and structured).");
out();
out("| mu | overlap % | pv-shift delta (ms) | attain-shift delta (ms) | end-disp delta |");
out("|---|---|---|---|---|");
const byKey = new Map(e3rows.map(r => [`${r.d}|${r.mu}|${r.onsetMs}`, r]));
for (const mu of [0.05, 0.1, 0.2]) {
  for (const onsetMs of [0, 40, 80, 120]) {
    const lin = byKey.get(`0k|${mu}|${onsetMs}`)!;
    const cub = byKey.get(`0.7k|${mu}|${onsetMs}`)!;
    out(`| ${mu} | ${fmt(cub.overlapPct, 0)} | ${fmt(cub.pvShiftMs - lin.pvShiftMs, 2)} | ` +
        `${fmt(cub.attainShiftMs - lin.attainShiftMs, 2)} | ${fmt(cub.endDisp - lin.endDisp, 3)} |`);
  }
}
out();

fs.writeFileSync(path.join(HERE, "results.json"), JSON.stringify(results, null, 2));
fs.writeFileSync(path.join(HERE, "report.md"), report.join("\n") + "\n");
console.log(`\nWrote ${path.join(HERE, "results.json")} and report.md`);
