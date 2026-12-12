Parent: #230; compiler owner: #227. First bounded delivery of adopted attribute-model decisions 1 and 8, ahead of revised #243 / PR #256 and #244.

## Problem
PR #256 preserves synthesis but realizes derived Frame values through per-value transactions and duplicated provenance. Ordinary DECtalk browser corpus latency is 3.48x its frozen baseline. The target is memoized definitions; optimizing that transaction representation alone does not implement it.

## Scope and decisions
- Add a requested-attribute entry point to the existing evaluator, conceptually evaluate(snapshot, item, definition, accumulator). Use #227's minimal checked-definition/type/source identities, including named ordered intermediate values. No competing compiler, DSL or arbitrary callback system.
- Pure evaluation returns value and compact actual dependency evidence. It creates no feature write, graph version, undo entry or transaction journal record. Existing structural/observable effects and unconverted scalar rules retain their ordered per-attempt transactions.
- Cache only within a fixed committed graph version, one utterance/request and immutable checked artifact plus parameter/overlay environment. Every supported mutation path, including direct construction APIs, participates in version invalidation. Start with whole-version invalidation; selective cross-version reuse is outside this child.
- Attempt-local speculative values and observations cannot escape rejection. Preserve actual pre-attempt reads: two effects currently reading the same committed value cannot become a chain through each other's staged values.
- One generic accumulator covers executed feature, topology, association, temporal and failed-lookup dependencies, short-circuiting and host kernel choices. Retain source spans independently through compilation. Share immutable evidence where appropriate; explain expansion must use original evidence/inputs, not a later mutable graph.
- Cache hits retain ancestry and do not create duplicate linguistic decisions. Explicit values-only execution agrees numerically; evidence-enabled requests cannot receive evidence-free cached results. Do not silently strip public ordinary-mode provenance.
- Required validation and diagnostic-producing computations are explicit deterministic stage obligations, independent of UI demand. Publish observations once under the current successful/rejected attempt semantics. Demand reads never insert points/layers or advance hidden controller state.
- Prototype using supplied typed graphs and checked pure definitions. Production Frame construction/copy migration stays #243/#244; full scalar migration stays #229. This child delivers a shared substrate, not a second Frame foundation.

## Acceptance
- Repeated reads and shared prerequisites evaluate once per version; no derived numeric read adds a transaction/journal entry or mutates graph state.
- Feature, membership, association, anchor, absence and parameter/artifact changes cannot reuse stale values. Requests/utterances are isolated; rejected work cannot expose speculative results.
- Request-order permutations and accumulator modes give identical values. Actual source/intermediate ancestry survives cache hits; unexecuted branches add no false parents.
- Preserve merged #220/#221 scalar fixtures, existing read-set, rollback and replay behavior. Add same-attempt versus subsequent-attempt visibility fixtures; do not change runtime semantics to simplify caching.
- Required diagnostic codes/payloads and ordering are unchanged when requesting fewer attributes, enabling explain or hitting caches.
- Compare requested-output traces with a same-stage uncached reference using stable logical definition/source identity. Do not freeze obsolete transaction IDs as the representation of pure evaluation.
- Record focused evaluation/evidence/transaction counts and timing. No speed claim without measurement; #228's final <=2x browser gate remains with its complete migration.

## Boundaries and completion
References: Taylor, Black & Caley 1998 (function features); Green, Karvounarakis & Tannen 2007 (generic provenance accumulation); Buneman, Khanna & Tan 2001 (where-source identity); docs/attribute-model.md. Snapshot lifetime and staging are engineering decisions of the 2026-09-12 reconciliation.

No persistent graph-copy framework, fine-grained cross-version invalidation, full Rust frontend, broad document-model adoption or model retuning. Completing this child does not close #230, #228, or #243. #230 retains migration of remaining manual evaluator provenance and any separately justified selective-reuse work.
