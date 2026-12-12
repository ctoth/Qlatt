# Phase 0 findings: Duffing-lattice collision test

Date: 2026-08-08. Code: `duffing-lattice.ts` + `run-phase0.ts` (this directory);
raw numbers in `report.md` / `results.json`. Parameters empirically anchored to
Kirkham (2025) (k=592 s⁻², b=0.264 s⁻¹, under-damped) and Sorensen & Gafos
(2016) (soft-spring cubic, d ∈ {0, 0.7k, 0.95k}); coupling C swept as μ=C/k ∈
{0.05, 0.1, 0.2} (free parameter, no empirical anchor). N=11 sites, free ends,
150 ms Kroger-ramped activations, RK4 dt=0.05 ms.

## Headline result

**The two-gesture collision response at empirically-anchored parameters is
~99% linear superposition.** Overlapping gestures produce measurable landmark
shifts (peak-velocity shifts up to −4.2 ms, target-attainment shifts up to
−9.1 ms at μ=0.2, heavy overlap — above the ~2 ms EMA floor), and identity is
preserved (shape correlation ≥ 0.99 against isolated baselines in every
non-diverged condition). But the **nonlinear excess** — the difference between
the cubic (d=0.7k) and linear (d=0) lattice responses, which is the only
component a soliton reading can claim — is ≤ 0.35 ms in peak-velocity shift,
≤ 1.05 ms in attainment shift, ≤ 0.01 in end displacement. **The
soliton-diagnostic component of the collision observable is below the
measurement floor**, even where the total shift is measurable.

Mechanistic reason: with Kirkham's virtual target (T_v = (x₀+T)/2, Eq. 24),
the oscillation amplitude in normalized units is ~0.5, so the cubic force
correction d·e³/k·e ≈ 0.7·(0.5)² ≈ 17% at the extremes and far less over most
of the cycle; coupling perturbations from the neighbor are smaller still. The
nonlinearity never gets large enough during an interaction to produce
phenomenology distinguishable from linear coupling.

## Secondary results

1. **Carrier question (outline §7.2) answered: no usable carrier.** Under-damped
   dynamics do ring (ω₀ ≈ 24.3 rad/s, period ~258 ms), but a 150 ms gesture is
   ~half a cycle — carrier and envelope are the same timescale, so the NLS
   envelope reduction is inapplicable. φ⁴/CGL (real-valued) is the only viable
   regime, as the outline suspected.

2. **Virtual target is load-bearing (new constraint on the framework).**
   Driving the equation with the empirical target over-swings to ~2T and, with
   the always-on soft spring, exits the cubic basin (escape radius
   √(k/d) ≈ 1.03–1.20) at deactivation → finite-time blow-up in the
   neutral-attractor lattice. Kirkham's virtual-target discovery is not a
   curiosity; it is the only configuration in which under-damping + soft
   spring + neutral attractor is stable. E1: under-damped + T_v soft-lands at
   0.97–0.99 of the empirical target; critically damped + T_v stalls at 0.43
   (Saltzman-Munhall damping is incompatible with virtual targets).
   At d=0.95k the neutral basin is only metastable: residual post-gesture
   ringing escapes it at t ≈ 400–570 ms in some low-overlap conditions.

3. **Influence decay along ξ is monotonic at every coupling strength, in both
   lattice variants** (gated per Kirkham Eq. 27 literal, and neutral-attractor).
   No oscillatory-in-ξ profile anywhere in the sweep. In the outline's own
   §3.3/§6.1 terms, the model at these parameters sits in the
   diffusive/evanescent corner — the regime the outline concedes "may not
   support elastic collisions" in the soliton sense. (The lattice dispersion
   relation ω² = k + 4C sin²(q/2) puts sub-band forcing in the evanescent
   regime: influence decays without spatial oscillation.)

4. **Basin depth does behave like DAC.** Miss distance (undershoot of A's
   empirical target) grows smoothly with coupling (0.10 → 0.41 across μ), and
   deeper cubic (larger d) shallows the effective basin: the d=0.95k lattice is
   the least stable. The outline's DAC-as-basin-depth story survives as a
   qualitative reading; nothing here requires soliton dynamics for it.

## Verdict against the outline's failure modes (§9)

- Not (f) "phase shifts below measurement floor" as written — total shifts ARE
  measurable (2–9 ms). The sharper, unlisted failure: **the observable is not
  diagnostic**. A plain linear coupled-oscillator lattice predicts the same
  shifts to within ~1 ms. Any EMA experiment that finds these shifts confirms
  linear coupling, not solitons.
- Partially (d): the ξ-profile is monotonic/evanescent (diffusive-like), and
  the "elastic" identity preservation observed is trivial linear
  superposition, not soliton elasticity.
- The framework is not killed as physics — it is rendered **empirically idle**
  at speech-realistic amplitudes: its distinctive predictions live in the
  ≲1 ms / ≲1% residuals.

## What would rescue it (honest list)

- Empirical demonstration that gesture amplitudes engage the cubic much more
  strongly than the virtual-target picture implies (i.e., |x−T_eq| routinely
  approaching √(k/d)) — e.g., in hyperarticulated or phrase-edge gestures.
- A principled, empirically-anchored C much larger than μ=0.2 (the sweep's
  strong end), moving collisions out of the perturbative regime — but E2 shows
  μ=0.4 already drags passive neighbors ~0.3–0.5 of a target-distance, which
  is likely already unrealistically strong coarticulation.
- A different collision geometry (e.g., shared-articulator graph coupling,
  outline §3.4 candidate 2) with genuinely stronger interaction.

Absent one of these, Phase 0 says: the outline's Phase 1–3 program would spend
corpus-scale effort chasing residuals an order of magnitude below its own
stated measurement floor.
