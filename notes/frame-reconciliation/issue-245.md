
## Shared delivery contract
Parent: #228; design: `docs/attribute-model.md`, decisions 2 and 3.
Preserve synthesis output for qlatt-english, qlatt-beauty, and dectalk-english at every slice. Compare every synthesis field, field absence, parameter insertion order, and stable equal-time row ordering; exclude only provenance identities. Keep corpus hashes, tone-association snapshots, `npm run test:golden`, DECtalk, voice-quality, and relevant HRG lowering regressions unchanged. Build required WASM in the candidate checkout before the full test gate.
Every new rule needs citations and effect tags. Preserve diagnostics and dependency ancestry. Coordinate compiled expression/schema surfaces with #227; do not introduce an alternate DSL. Each slice records cost against the baseline from the first slice. Performance does not authorize an imperative policy fallback.

Depends on #244.

## Scope and decisions
Replace transition/Holmes sampling and control-window per-frame closures with cited rules tagged `transition` and `control_window`.
- Retain reusable preparation of cross-Segment geometry/windows as cited kernels with source dependencies. Frame rules own selection, ordered overrides, static-field supersession, and window application policy.
- Mathematical sampling/interpolation may be CEL kernels; do not wrap the entire old policy closure and call that declarative migration.
- Preserve current transition ordering, interpolation arithmetic, endpoint epsilons, Holmes overrides, and ordered window operations. `unset` must remove the field, not become zero/null in emitted params.
- Resolved preparation data has declared types and provenance to contributing source writes. Sample results track the frame offset and all contributing curve/window values.
- Preserve initial-silence control-window interactions established by the preceding slice.

## Acceptance
- Focused fixtures cover overlapping windows, add/mul/set/unset, exact boundaries, superseded static fields, linear endpoints, Holmes precedence, and cross-Segment targets.
- Traces explain both the pre-override value and the applied transformation with appropriate citations.
- Replaced closures are deleted once parity passes; all three frontend output and cost checks are recorded.

## Adopted Frame evaluation boundary (2026-09-12)

Reconciles decisions 1 and 8 of the attribute model with merged #220/#221 and the existing HRG. Transactions retain ordered observable effects: construction/rewrites, associations, temporal edits, point/layer insertion and unconverted scalar rules. Converted Frame attributes are pure checked definitions evaluated against a fixed graph version; they return values and actual dependency evidence without feature writes, undo entries or journal transactions. Demand reads never execute graph effects.

Preserve per-attempt snapshot visibility, exact arithmetic/rounding/floors, conditional absence, source identity, required diagnostics and rollback of actual effects. Explain follows evaluation nodes, including named intermediate definitions; do not require synthetic latestWrite records for derived values. Keep ordinary public provenance pointers meaningful. Values-only execution is explicit and numerically identical.

The bounded evaluator foundation is {{SUBSTRATE}}, under #230 with #227-owned checked identities. It precedes revised #243/#244; full #229 scalar migration and the native frontend are not prerequisites for the first Frame-copy proof. Remaining broader rule-program proposals are not adopted by this reconciliation.

Express transition/Holmes/window stages as named pure definitions with explicit predecessor/source inputs. Prepared curve/window geometry can be shared per immutable input version. Preserve ordered override and unset semantics; output absence is not emitted null. Eliminate manual per-frame endpoint/parent stamping as each producer migrates. Tests must show repeated samples reuse shared preparation and short-circuited branches contribute no false parents.
