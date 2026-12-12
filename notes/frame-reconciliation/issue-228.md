Parent: #226 (`docs/attribute-model.md`, decisions 2 and 3). Delivery umbrella for Frame items and declarative frame rules.

## Authoritative groomed contract
This body and its linked delivery slices supersede the earlier staged implementation comment wherever they differ. All five slices are required to close this issue; the foundation alone does not satisfy the rule migration.

## Problem
Lowering already carries source provenance, but its imperative per-frame transformations do not consistently create their own derived evaluation records and complete transformation ancestry. DECtalk controller policy also resides in core lowering.

## Decisions
- Represent every existing emitted event row as a typed Frame in `Frames`, associated with its Segment where applicable. Preserve segment starts, control boundaries, transition knots, F0 anchors, and silence edges; do not replace the current event schedule with uniform intervals.
- Distinguish control milliseconds (including initial silence), segment offsets/ratios, and affect-scaled output milliseconds. Emission retains seconds and stable equal-output-time ordering. Temporal anchors must agree with the control-time origin, including zero-duration and silence cases.
- Evaluate cited pure Frame definitions after finalize/speaker stamping/timeline preparation, with tags `frame_copy`, `transition`, `control_window`, `f0_sample`, and `affect`. Protect finalized Segment timing, anchors, and structure across separate engine invocations and indirect effects.
- Clock creation is a separate effect from pure value derivation. Evaluator-owned records preserve actual intermediate dependencies; no per-derived-value transactions or utterance-wide union of unrelated sources.
- Frontend rules own selection, precedence, exclusions, clamps, and DECtalk controller policy. Shared CEL kernels provide cited mathematics and reusable preparation; moving a policy closure behind a builtin or renaming it is insufficient.
- Preserve clamp/fallback diagnostics, initial/final silence distinctions and control interactions, layered silence F0, and source ancestry.
- Performance measurements guide evaluator optimization, including WASM if necessary. There is no imperative frame-copy/policy fallback. Interpreter acceleration is follow-up work unless required for the delivery gate; coordinate existing #238-#242 rather than duplicating them.

## Delivery sequence
- [ ] #243: Frame foundation: preserve the event timeline and prove derived values
- [ ] #244: Frame rules: enforce finalized-clock isolation and migrate parameter copying
- [ ] #245: Frame rules: migrate transitions and control windows with explicit precedence
- [ ] #246: Frame F0: move sampling and DECtalk controller policy into rules
- [ ] #247: Frame affect: migrate projections, preserve diagnostics, and complete lowering deletion

## Final acceptance
- Exact synthesis-output compatibility for all three frontends: all fields, optional-field absence, parameter key order, timestamps and equal-time ordering. Only provenance identities are excluded from hashes. Corpus hashes, tone-association snapshots and existing golden/DECtalk/voice-quality/HRG gates remain unchanged.
- Every emitted parameter points to a final Frame evaluation record with producer id, tag and citations. Representative chains prove actual source and intermediate transformation dependencies; `npm run explain -- "hello world" --stage rules` shows Frame subjects. Strict-citation checks pass.
- Frame rules cannot mutate the finalized segment clock, including through a separate engine call or indirect effects.
- Existing clamp/fallback diagnostics and meaningful payloads remain observable.
- No `dectalk` string remains in `lowering.ts`; review additionally confirms controller policy moved to dectalk-english rules. Replaced per-frame closures are deleted.
- Browser ordinary-execution median corpus-total text-to-track time is <=2x the pinned baseline for each frontend. Use the linguistic corpus at F0 110/transition 30 ms, fixed default speaker/affect, preloaded assets/WASM, one warm-up corpus pass and five measured passes on the same recorded machine/browser/build mode. Report tooling-enabled execution separately; also record Node timing, CEL counters, provenance/journal growth, and available heap metrics. The foundation slice owns the runnable harness and frozen baseline. Each slice records measurements; final closure requires the gate.

## Boundaries
Transition items (#231), full scalar redesign (#229), remaining accumulator migration (#230), and native-host adoption remain separately owned. This umbrella consumes the bounded #230 evaluator foundation {{SUBSTRATE}} before Frame numeric migration. Coordinate checked compiler/schema work with #227 and profile roles with #207. Do not change frame schedule, numerical constants, output columns or public synthesis fields during this migration.

Related: #74, #91, #164. This is a multi-PR delivery umbrella; no fixed calendar estimate is a commitment.


## Cross-epic reconciliation (2026-09-08)

Dependency clarification: #241 requires completion of #228, so neither #241 nor its dependent #242 can be a prerequisite for this issue's <=2x browser gate. If required, optimize a bounded evaluator/kernel component (including Rust/WASM where suitable) without depending on the full native frontend. Reuse compatible components as they become available; no imperative policy fallback.

## Adopted Frame evaluation boundary (2026-09-12)

Reconciles decisions 1 and 8 of the attribute model with merged #220/#221 and the existing HRG. Transactions retain ordered observable effects: construction/rewrites, associations, temporal edits, point/layer insertion and unconverted scalar rules. Converted Frame attributes are pure checked definitions evaluated against a fixed graph version; they return values and actual dependency evidence without feature writes, undo entries or journal transactions. Demand reads never execute graph effects.

Preserve per-attempt snapshot visibility, exact arithmetic/rounding/floors, conditional absence, source identity, required diagnostics and rollback of actual effects. Explain follows evaluation nodes, including named intermediate definitions; do not require synthetic latestWrite records for derived values. Keep ordinary public provenance pointers meaningful. Values-only execution is explicit and numerically identical.

The bounded evaluator foundation is {{SUBSTRATE}}, under #230 with #227-owned checked identities. It precedes revised #243/#244; full #229 scalar migration and the native frontend are not prerequisites for the first Frame-copy proof. Remaining broader rule-program proposals are not adopted by this reconciliation.

The transaction-heavy #256 is compatibility/performance evidence, not the final value representation. Retain its timeline, associations, schemas and harness; revise its numeric path through {{SUBSTRATE}}. Every final output parameter must be a derived evaluation with cited producer/tag and actual source/intermediate ancestry. No derived numeric evaluation creates a transaction. Journal/replay remains for effects; derived evidence reconstructs from the same checked definitions and versioned inputs. Compare the same logical pipeline, allowing deliberate write-to-definition identity/representation changes, not synthesis differences. Do not merge #256 solely on its old CI result before revision against this contract.
