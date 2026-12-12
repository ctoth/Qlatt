
## Shared delivery contract
Parent: #228; design: `docs/attribute-model.md`, decisions 2 and 3.
Preserve synthesis output for qlatt-english, qlatt-beauty, and dectalk-english at every slice. Compare every synthesis field, field absence, parameter insertion order, and stable equal-time row ordering; exclude only provenance identities. Keep corpus hashes, tone-association snapshots, `npm run test:golden`, DECtalk, voice-quality, and relevant HRG lowering regressions unchanged. Build required WASM in the candidate checkout before the full test gate.
Every new rule needs citations and effect tags. Preserve diagnostics and dependency ancestry. Coordinate compiled expression/schema surfaces with #227; do not introduce an alternate DSL. Each slice records cost against the baseline from the first slice. Performance does not authorize an imperative policy fallback.

Depends on #243.

## Scope and decisions
Add `frame` execution after finalize, speaker stamping, and Frame timeline preparation. Migrate Segment parameter copying and silence handling into pure cited definitions tagged `frame_copy`.
- Enforce frame-phase selection and effect restrictions at validation and runtime. Frame definitions evaluate permitted values without writes and cannot modify Segment timing, anchors, structure, or frozen clock metadata through indirect effects.
- A separate `runGraphRuleEngine` call currently resets `timingFinalized`; retain explicit finalized-clock protection across the call boundary rather than relying on that local boolean.
- Preserve optional-column absence. If per-effect guards are needed, add them with normal strict CEL validation and source dependencies; do not fill missing fields with zero.
- Preserve distinct initial/final silence resources, initial first-Segment boundary and control-window behavior, and provenance. Layered silence F0 is retained until its migration in the F0 slice.
- Introduce builtins only when used, with catalog, runtime binding, validation, and citations together. No speculative unbound catalog entries.

## Acceptance
- Actual pure definitions produce copied frame values without numeric transactions and explain output contains Frame rule subjects.
- Malicious/invalid frame rules attempting direct or indirect clock/Segment/structure mutation fail with specific diagnostics, including execution in a separate engine invocation.
- Missing values remain absent; initial and final silence behavior and source ancestry match controls.
- Inherited single-parse/schema tests run in fresh processes; compatibility and measurement contracts pass.

## Adopted Frame evaluation boundary (2026-09-12)

Reconciles decisions 1 and 8 of the attribute model with merged #220/#221 and the existing HRG. Transactions retain ordered observable effects: construction/rewrites, associations, temporal edits, point/layer insertion and unconverted scalar rules. Converted Frame attributes are pure checked definitions evaluated against a fixed graph version; they return values and actual dependency evidence without feature writes, undo entries or journal transactions. Demand reads never execute graph effects.

Preserve per-attempt snapshot visibility, exact arithmetic/rounding/floors, conditional absence, source identity, required diagnostics and rollback of actual effects. Explain follows evaluation nodes, including named intermediate definitions; do not require synthetic latestWrite records for derived values. Keep ordinary public provenance pointers meaningful. Values-only execution is explicit and numerically identical.

The bounded evaluator foundation is {{SUBSTRATE}}, under #230 with #227-owned checked identities. It precedes revised #243/#244; full #229 scalar migration and the native frontend are not prerequisites for the first Frame-copy proof. Remaining broader rule-program proposals are not adopted by this reconciliation.

Depend on revised #243 and {{SUBSTRATE}}. Copy values via pure definitions and source dependency edges, not parameter write transactions. Construct/finalize all Frame clocks before numeric evaluation so reads share one stable version. Runtime and compiler reject graph/clock mutations from pure definitions, including indirect kernel operations and separate engine invocations. Repeated reads reuse value/evidence; ordinary output preserves optional absence and distinct silence behavior. No speculative unused builtin registration.
