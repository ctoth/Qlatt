Parent: #226; adopted attribute-model decision 8. Reconciled 2026-09-12.

## Problem
Hand-built provenance reconstructs dependencies already known by evaluation. Parsed-expression and topological-order caches do not cache attribute values: neither the current frontend nor backend delivers the adopted demand/memoization contract. A variable-only accumulator misses navigation, failed lookups and host-operation evidence.

## Delivery
- [ ] {{SUBSTRATE}}: bounded requested-attribute evaluation, same-version memoization and common dependency evidence. Deliver ahead of revised #243/#244 using #227-owned checked definitions; do not wait for the full Frame migration.
- [ ] Migrate remaining rule-engine read-set/manual parent collection to the common accumulator, including host operations and kernels, with same-stage trace parity.
- [ ] Remove replaced hand-placed provenance in rule engine/lowering as definitions migrate. Remaining transcription/inventory stages retain their successful-choice provenance until their own migration.

## Evaluator contract
- evaluateExpression and scalar/definition resolution use one small generic accumulator (zero, unit, combine, variable) alongside the value. Values-only accumulation adds no extra evidence; provenance accumulation records actually executed dependencies and cited producers. Reference: Green, Karvounarakis & Tannen 2007.
- Pure definitions use stable checked artifact/item/definition/ordered-stage identity, immutable request parameters/overlays and one committed graph version. Values are memoized within that version. Every supported committed mutation ends cache eligibility, including direct construction, topology, association and temporal changes. Attempt-local speculative results/observations cannot escape rejection.
- First implementation invalidates conservatively at the version boundary. Preserve reuse on repeated reads within a version. Selective reuse across unrelated commits is deferred and requires separate dependency evidence and parity tests if pursued; it is not required to deliver the bounded first child.
- Demand reads never execute effects. Existing graph changes and unconverted scalar rules preserve per-attempt transaction semantics, rollback/replay and effect ordering. Derived numeric evaluations create no writes/undo/journal entries.
- Accumulate actual feature, topology, association, anchor, inventory/vocabulary and failed-lookup evidence. Preserve short-circuit behavior and host successful-choice provenance (#91). Where-provenance stays separate: source spans survive compilation through #224/#227.
- Cached results retain evidence without duplicate decisions. Explicit values-only mode is numerically identical and cannot silently replace an existing provenance-bearing API. Required validation/diagnostics execute as deterministic stage obligations, independent of optional demand or explain.

## Acceptance
- Use hrg-rule-engine-read-set, transaction rollback/replay, scalar policy/resolution and host-choice fixtures. Both accumulators agree numerically; provenance matches actual executed reads and intermediate definitions.
- Repeated reads reuse values; committed version/input changes prevent stale reuse; requests/artifacts/overlays/utterances are isolated; rejection leaks neither speculative values nor observations.
- Requested-output traces match a same-stage uncached reference. Preserve producer/tag/citations, source spans, logical dependency edges and deterministic exported order. Legitimate write-to-definition representation/ID changes are permitted; do not compare against obsolete pre-Frame dumps or manufacture writes to satisfy old IDs.
- No duplicate diagnostics/linguistic decisions on cache hits or explain requests; required codes and payloads remain observable when optional attributes are not requested.
- Remove replaced provenance.add/manual parent paths in rule engine/lowering. Retain evidence for non-expression host choices and not-yet-migrated transcription/inventory stages.

## Boundaries
Completing {{SUBSTRATE}} alone does not close this issue. Full scalar composition is #229; Frame production migration is #243–#247; compiler/schema is #227; native consumption is #241. Do not make independent track-to-audio host #89 wait for frontend evaluation. Broad language/package proposals and selective cross-version caching are not implicitly adopted.
