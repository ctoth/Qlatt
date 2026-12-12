## Problem
`src/declarative-frontend/hrg/rule-engine.ts` rounds a millisecond scalar (`round = scalarConfig?.unit === "ms"` after #220) for `set`, `add`, and `mul` effects, but `max` and `min` return `applyScalarOp` unrounded. A floor or cap whose operand is fractional therefore leaves a non-integer duration that the next `set`, `add`, or `mul` silently rounds, so the rounding point depends on which op happened to run last. #218 converted `duration_cap` to `op: min` and stays round-neutral only because its operand (`inherentDuration * 2.0`) is integer-valued.

## Evidence
- `rule-engine.ts` `case "max"` / `case "min"` versus `case "add"` / `case "mul"` and the default branch.
- `scripts/audit-rulepack-conflicts.ts` (2026-09-08 run) lists `duration_floor_stop_release` and `duration_floor_default` as `max` writers of `duration` after every rounded op.

## Decision
Rounding is a property of the declared scalar, not of the op. When a scalar's declared unit rounds, every effect on it rounds its result, including `max` and `min`. The post-op clamp block (`min`/`max` keys and the Klatt floor) already rounds via `roundValue`, so the change is confined to the two switch cases.

## Acceptance
- A regression on a `unit: ms` scalar shows `max` and `min` with fractional operands producing integers, and a non-rounded scalar left untouched.
- `npm run test:golden`, the corpus goldens, and the tone-association snapshots are byte-identical, or the review script in `scripts/review-restored-rule-goldens.ts` is rerun against the pre-change goldens and the changes are recorded in `docs/`.

Effort: S. Related: #206 (closed by #220; this asymmetry was noted there after that branch was cut), #218.

## Source audit disposition (2026-09-09)

The reported behavior is not reproducible at master ad9c73d5968e3491e98e9cccf7979703900e2e4e. After the switch, the common numeric scalar block always executes `resolved = roundValue(numericResolved)` before updateNestedValue. Therefore max/min on a declared millisecond scalar already round, including when no floor/cap changes the value. Inspecting the switch alone missed that common block.

Runtime probe against the unchanged production engine:
- max(5, 10.6), unit ms -> 11; unit dB -> 10.6.
- min(20, 10.4), unit ms -> 10; unit dB -> 10.4.

Evidence: [common scalar resolution](https://github.com/ctoth/Qlatt/blob/ad9c73d5968e3491e98e9cccf7979703900e2e4e/src/declarative-frontend/hrg/rule-engine.ts#L1055), with the existing fixture construction in test/hrg-scalar-policy.test.ts. The reusable audit probe is retained locally in scripts/probe-backlog-scalars.ts; no production code was changed.

Close as not planned because there is no remaining rounding repair here. #229 must preserve existing per-effect rounding during any fold/composition refactor, including max/min and non-ms controls; a separate probe shows multiplication order is observable under rounding. This closure does not resolve #229's design.
