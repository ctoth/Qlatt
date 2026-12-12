# Issue Ordering (issues #31–#99, opened 2026-09-04)

The logic: cheap bugs first so later golden regenerations are honest, then the
enablers every other issue leans on, then audible wins, then the long-horizon
work. Each phase is mostly parallelizable across agents.

Track labels: `declarative`, `dsp-primitive`, `frontend-rules`, `papers`,
`packaging`, `native`, `explainability`. Umbrellas: #74 (packaging), #83 (native).

## Phase 0 — bugs and one-day fixes (all parallel)

- #49, #50, #43 — real bugs, small, each with a clear test.
- #35, #36, #34, #44, #45, #81 — tier-1 "YAML lies about what runs" items and
  the tsconfig gap. All S.
- #99, #73 — docs and library hygiene. Good first issues for a subagent.
- #48 — decide the fate of `klatt-synth.ts` now. Every packaging and golden
  decision downstream is simpler once it is gone.

## Phase 1 — enablers (do before any bulk migration)

- #93 rulepack validation. Without it every YAML migration in later phases can
  silently no-op on a typo.
- #90 citation schema below the rule layer, then #91 provenance past the rule
  layer. These are the explainability principle itself; #95 and #96 are hollow
  without them.
- #47 CEL builtins. Stress, normalization, and allomorph migrations are blocked
  on `floor`, string ops, and safe optional access.
- #31 voice-quality channel table. Unblocks #32 and #33.
- #75, #76, #77, #78 — the four packaging couplings. Each is S or M, and
  removing them makes every frontend and experiment addition cheaper
  immediately, well before any actual split.

## Phase 2 — audible wins from the library (cheap, cited, independent)

- #54 vocal effort: semantics-only, closes the "AV constant, GO constant"
  defect from `notes-sound-quality.md`.
- #61 Klatt 1976 D_min floor: fixes the 22 ms vowels.
- #56 port tracheal / DF1 / tilt into beauty.
- #53 jitter and shimmer.
- #69 sonorant and locus targets.
- #64 duration tables (one PR per table).
- #67 tone association.
- #92 silent-clamp diagnostics: start with the rate clamp, the `SIL` fallback,
  and the WAV clipper.

## Phase 3 — the declarative migrations proper

- #37 stress, #38 normalization readers, #42 engine vocabulary, #39 projection
  table, #32 / #33 affect and Rd, #41 DECtalk dictionary map, #40
  track-analysis data, #46 tracker items as filler.
- #94 coverage report and linter in CI, #96 generated voice spec: land these
  mid-phase so the migration itself is reviewed through them.

## Phase 4 — bigger paper work (pick by mission)

- Beauty mission: #51 frication source, #52 nasal branch, #55 higher-pole
  correction, #63 progressive lengthening, #66 Tilt / Fujisaki, #68 rate
  reduction, #70 transition timing, #72 amplitude contouring, #60 perceptual
  diagnostics.
- Both missions: #65 POS tagging, which also unblocks the stale rules in
  `notes-proposed-frontend-rules.md`.

## Phase 5 — native and packaging endgame

- #84, #85, #86, #87 can start any time after Phase 1 and are independent of
  each other.
- #88 (JS-only primitives to Rust) next.
- #79, #80, then #82 for packaging.
- #89 native host prototype last.

## Long horizon

#57 alternate sources, #58 two-mass, #59 area functions, #62 van Santen,
#71 emotion profiles, #95 explain tool extras, #97 browser explorer,
#98 transaction rollback.

## If you only run three lanes at once

1. Bugs and enablers (Phase 0, then Phase 1).
2. #54, then #61, then #56.
3. #75 to #78.
