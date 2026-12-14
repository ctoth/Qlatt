Parent: #226 (`docs/attribute-model.md`, decision 3). Child scope only. After the Frame-items child.

## Problem
Formant transitions are computed inside lowering as interpolation between adjacent segments, with their duration taken from `transition_ms` (restored by #219) or the Holmes table. Hertz 1991 shows transitions are durationally stable units while steady states stretch, and Hertz 1992 assigns nucleus duration as a whole and distributes it across phones with transitions fixed. Neither can be expressed while transitions are not items: the Hertz nucleus rule in `duration.yaml` reserves transition time by subtracting neighbour durations, which is the workaround.

## Decision
- A `Transition` item type in the Segment relation between each pair of adjacent non-silence segments, created by a structural rule in a `transitions` phase after `structural`, carrying `duration` (from the per-class policy, Stevens & House 1956) and the formant endpoints as features.
- Duration rules that today subtract neighbour durations (`hertz_nucleus_timing`) read the Transition items instead; the nucleus budget becomes a fold over the nucleus relation with transitions held fixed, citing Hertz 1992 p.1173.
- Lowering samples Transition items like any other item on the frame clock; the Holmes truncation logic (#164) becomes a rule on Transition items with a diagnostic.

## Acceptance
- Total timeline budgets preserved with transition ownership explicitly partitioned; goldens reviewed with `scripts/review-restored-rule-goldens.ts` (transition metrics may move, timing may not) and recorded in `docs/`.
- `hertz_nucleus_timing` no longer reads `tail.duration`; the audit script's same-phase cross-item reads for it drop to zero.
- #164's truncation diagnostic emitted from the Transition rule.

Effort: L. Related: #164, #207.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Current finalize/lowering sum Segment durations. Inserting positive-duration Transition Items while preserving every existing Segment duration necessarily adds time; do not claim both total-time invariance and additional duration ownership without a partition. This issue must specify one canonical timing budget, how transitions partition/overlap it, and when endpoints become available after formant rules. Preserve total utterance/word/syllable budgets and zero-duration/silence handling; explicitly identify changed steady-state allocations rather than insist each segment scalar remains unchanged. Structural creation before duration can establish identity, but final formant endpoints must be derived after their producers. #245 owns current interpolation migration, #164 boundary observations, and #229 duration composition. Resolve that timing design against docs/attribute-model.md before implementation; no implicit double counting is approved.
