
## Shared delivery contract
Parent: #228; design: `docs/attribute-model.md`, decisions 2 and 3.
Preserve synthesis output for qlatt-english, qlatt-beauty, and dectalk-english at every slice. Compare every synthesis field, field absence, parameter insertion order, and stable equal-time row ordering; exclude only provenance identities. Keep corpus hashes, tone-association snapshots, `npm run test:golden`, DECtalk, voice-quality, and relevant HRG lowering regressions unchanged. Build required WASM in the candidate checkout before the full test gate.
Every new rule needs citations and effect tags. Preserve diagnostics and dependency ancestry. Coordinate compiled expression/schema surfaces with #227; do not introduce an alternate DSL. Each slice records cost against the baseline from the first slice. Performance does not authorize an imperative policy fallback.

Depends on #246.

## Scope and decisions
Migrate affect projections to cited `affect` rules, retaining ordered F0 variance/scale, Rd projection, parameter add/scale, and floors. Remove remaining replaced per-frame policy closures; lowering builds the timeline and emits Frame rows using cited reusable preparation/sampling kernels.
- Rules own effect selection and ordered composition. Kernels may implement cited mathematics, but cannot hide the old affect policy wholesale.
- Preserve existing clamp/fallback diagnostic codes and material payloads, including requested/clamped values, and missing-producer errors. CEL `max()` alone is not sufficient when the current clamp emits a diagnostic.
- Provenance must retain the input value, winning affect directive, and actual projection/clamp; preserve direct local-to-global affect ancestry required by `test/input.test.ts`.
- Keep all numerical floors/epsilons unchanged, with source citations or explicit engineering-estimate labels. Preserve neutral-input behavior and optional parameter absence.
- Complete the browser <=2x gate defined by the foundation slice. If optimization is required, optimize evaluator execution, potentially WASM, while preserving the rule/provenance contract. Do not retain imperative frame-copy or other policy as a performance escape. Reuse/coordinate #238-#242 where applicable rather than opening a duplicate interpreter project speculatively.

## Acceptance
- Neutral, non-neutral, overlapping local/global affect, F0 variance, Rd and clamp fixtures pass with exact output and meaningful diagnostic/ancestry assertions.
- Every emitted parameter's final Frame evaluation record has producer id, tag and citations; representative queries reach complete source chains. Explain output shows Frame subjects and strict citations pass for the acceptance phrase set.
- All replaced per-frame policy paths are removed; reusable core kernels contain no synthesizer-owned policy.
- Full all-frontend compatibility gates pass without regenerated acceptance snapshots; final browser median ratios are <=2x per frontend. Publish baseline/candidate timings and memory/provenance growth.
- #228 remains open until this complete contract, including any required evaluator optimization, is met.


## Cross-epic reconciliation (2026-09-08)

Do not introduce a dependency cycle through native work: #241 and #242 follow #228. Any acceleration required for this issue's browser gate must be bounded evaluator/kernel work deliverable before the full native frontend. The <=2x gate and declarative/provenance contract remain unchanged.

## Adopted Frame evaluation boundary (2026-09-12)

Reconciles decisions 1 and 8 of the attribute model with merged #220/#221 and the existing HRG. Transactions retain ordered observable effects: construction/rewrites, associations, temporal edits, point/layer insertion and unconverted scalar rules. Converted Frame attributes are pure checked definitions evaluated against a fixed graph version; they return values and actual dependency evidence without feature writes, undo entries or journal transactions. Demand reads never execute graph effects.

Preserve per-attempt snapshot visibility, exact arithmetic/rounding/floors, conditional absence, source identity, required diagnostics and rollback of actual effects. Explain follows evaluation nodes, including named intermediate definitions; do not require synthetic latestWrite records for derived values. Keep ordinary public provenance pointers meaningful. Values-only execution is explicit and numerically identical.

The bounded evaluator foundation is {{SUBSTRATE}}, under #230 with #227-owned checked identities. It precedes revised #243/#244; full #229 scalar migration and the native frontend are not prerequisites for the first Frame-copy proof. Remaining broader rule-program proposals are not adopted by this reconciliation.

Affect is explicit pure composition of named intermediate values, preserving global/local winner ancestry including test/input.test.ts's direct local-to-global edge. Required clamp/fallback observations are explicit stage obligations: publish deterministically once under existing success/failure behavior regardless of demand/explain mode. Cache hits retain ancestry without repeating decisions or warnings. Final Frame emission has no per-derived-value writes or journal/undo records. Run the existing exact-output corpus and report evaluation/evidence counts, latency and heap; full output still needs all output numbers, so laziness is not a claimed speedup. The <=2x ordinary-browser gate remains measured, not waived.
