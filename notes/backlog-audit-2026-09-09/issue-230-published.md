Parent: #226 (`docs/attribute-model.md`, decision 8). Child scope only.

## Problem
Provenance is recorded by hand: `provenance.add` calls in `tts-frontend.ts` and the stamping in the rule engine reconstruct, per write, the dependency the evaluator already knows. Every new stage must remember to do it (CLAUDE.md principle 1 exists because this is easy to forget), and the explain tool reads a second data structure rather than the evaluation itself.

## Decision
- `evaluateExpression` and the scalar resolver take one generic accumulator parameter (a small interface with `zero`, `unit`, `combine`, and `variable`) and return the accumulated value alongside the result. The reals accumulator returns nothing extra; the provenance accumulator returns the set of decision ids and rule ids read, which is exactly the parents list the stamper writes today. Citation: Green, Karvounarakis & Tannen 2007, in its smallest form.
- The rule engine's read-set tracking (`test/hrg-rule-engine-read-set.test.ts` pins its semantics) is reimplemented as the provenance accumulator; the hand-built parent lists are deleted once the two produce identical traces on the explain corpus.
- Where-provenance stays separate: YAML spans attach to values at compile time (compile child) and are not part of the accumulator.

## Acceptance
- `npm run explain -- "<phrase>" --format json` output identical before and after on the linguistic corpus, for all three frontends.
- `provenance.add` calls in the rule engine and lowering removed; remaining calls are in stages that are not yet rules (transcription, inventory).
- A unit test runs one rule under both accumulators and shows the reals result and the provenance parents agree with the pinned read-set behaviour.

Effort: M. Related: #91.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Current HRG transactions track feature, relation/topology, association and temporal reads, plus inventory/vocabulary evidence. An accumulator over expression variables alone is insufficient: navigation, short-circuiting, failed lookups and rollback must contribute the same dependencies as today. Reuse hrg-rule-engine-read-set tests and transaction/replay fixtures; keep no-provenance execution numerically identical. A new accumulator must not remove successful-choice provenance for host operations that are not expression evaluation (#91). Compare equivalent pipeline versions: Frame migration changes legitimate traces, so pin the baseline after required migration rather than compare against an obsolete pre-Frame dump. Where-source spans remain separate (#224).

### Demand evaluation and value-cache completion
Decision 8 in docs/attribute-model.md also requires demand-driven, memoized attribute values. This is not already delivered by the backend: src/semantics/cel-evaluator.ts caches parsed expressions and topological-evaluator.ts caches evaluation order but executes realization rules for each evaluation. The frontend compiled-callback cache is likewise not a value cache.

This issue owns completion of that adopted evaluator contract as well as accumulation. Before implementation, specify the requested-attribute entry point, versioned ordered-stage identity from #227/#229, cache lifetime, and invalidation for feature, topology, association, temporal and failed-lookup dependencies. Preserve transaction rollback/replay and required diagnostics/decision records when demand changes evaluation order. A cache hit must retain dependency evidence; it must not manufacture a new linguistic decision or omit ancestry. Keep caches isolated between utterances and immutable checked-artifact versions.

Acceptance must demonstrate repeated reads reuse a value, relevant committed writes invalidate it, unrelated writes preserve it where the dependency contract permits, rollback cannot expose speculative values, and provenance-enabled and disabled execution agree numerically. Compare full requested-output traces with the same-stage uncached reference. A generic accumulator alone does not complete decision 8. Coordinate the contract with #241; do not make the independent baseline track-to-audio host #89 wait for this frontend delivery.
