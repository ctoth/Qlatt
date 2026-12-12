
## Shared delivery contract
Parent: #228; design: `docs/attribute-model.md`, decisions 2 and 3.
Preserve synthesis output for qlatt-english, qlatt-beauty, and dectalk-english at every slice. Compare every synthesis field, field absence, parameter insertion order, and stable equal-time row ordering; exclude only provenance identities. Keep corpus hashes, tone-association snapshots, `npm run test:golden`, DECtalk, voice-quality, and relevant HRG lowering regressions unchanged. Build required WASM in the candidate checkout before the full test gate.
Every new rule needs citations and effect tags. Preserve diagnostics and dependency ancestry. Coordinate compiled expression/schema surfaces with #227; do not introduce an alternate DSL. Each slice records cost against the baseline from the first slice. Performance does not authorize an imperative policy fallback.

Depends on #245.

## Scope and decisions
Migrate point/layered F0 frame sampling to `f0_sample` rules and DECtalk controller-clock projection to dectalk-english-owned rules executed after finalize and before sampling.
- DECtalk rules own layer/command eligibility, terminal-silence exclusion, controller duration accounting, and rounding policy. Shared kernels provide mathematical operations/filtering; renaming a DECtalk-specific branch is not removal of policy from core.
- Preserve separate command/control/output time units, controller prefix sums, fallback anchoring, frame-period arithmetic, and the filter ABI. No crate behavior changes are required by this migration.
- Preserve point interpolation versus step selection, existing no-contour behavior, unvoiced/silence zeroing for point F0, and layered F0 on silence edges.
- Render layered contours once per utterance/effective input version. Cache identity includes all effective command/model inputs; no stale results across utterances or changed inputs. Dependencies include contributing commands, anchors, and policy.
- Coordinate with #207's profile-role ownership rather than introducing duplicate policy knobs.

## Acceptance
- Point, layered, voiced/unvoiced, silence-edge, and timing-offset fixtures preserve values and ancestry.
- DECtalk `cake`/`the` plus corpus controls prove command timing and F0 parity; test terminal-silence exclusion and controller duration accounting directly.
- Changed commands/policy cannot reuse stale contour results.
- No `dectalk` string remains in `lowering.ts`, and a source review confirms controller selection/exclusions/rounding policy actually belongs to the frontend rules.
- Delete replaced projection/sampling policy paths; compatibility and cost reports pass.

## Adopted Frame evaluation boundary (2026-09-12)

Reconciles decisions 1 and 8 of the attribute model with merged #220/#221 and the existing HRG. Transactions retain ordered observable effects: construction/rewrites, associations, temporal edits, point/layer insertion and unconverted scalar rules. Converted Frame attributes are pure checked definitions evaluated against a fixed graph version; they return values and actual dependency evidence without feature writes, undo entries or journal transactions. Demand reads never execute graph effects.

Preserve per-attempt snapshot visibility, exact arithmetic/rounding/floors, conditional absence, source identity, required diagnostics and rollback of actual effects. Explain follows evaluation nodes, including named intermediate definitions; do not require synthetic latestWrite records for derived values. Keep ordinary public provenance pointers meaningful. Values-only execution is explicit and numerically identical.

The bounded evaluator foundation is {{SUBSTRATE}}, under #230 with #227-owned checked identities. It precedes revised #243/#244; full #229 scalar migration and the native frontend are not prerequisites for the first Frame-copy proof. Remaining broader rule-program proposals are not adopted by this reconciliation.

Keep command/point/layer insertion as explicit ordered effects. Controller projection and contour sampling become pure definitions over finalized inputs. Stateful filter kernels expose their clock and input/state lifetime and produce the same sequence regardless of sample request order. Cache by utterance, checked artifact, effective model/command/parameter environment and graph version. Tests permute requested sample order and mutate commands/anchors/policy; no hidden advancement on a demand read and no stale result reuse.
