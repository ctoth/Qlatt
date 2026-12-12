# Reconcile Frame delivery with demand evaluation

2026-09-12. Adopted for the bounded Frame issue reconciliation on Q's direction.
The evaluator foundation is #261 under #230; related issue contracts are updated.
This records the delivery contract, not an implemented runtime change.
It narrows the existing `frontend-rule-program.md` proposal to Frame delivery.
It does not adopt that proposal's wider transcription or package changes.

## Evidence and correction

Fetched `origin/master` is `ad9c73d5968e3491e98e9cccf7979703900e2e4e`.
PR #256 remains open at `b67cae0656525a0983f83d04d043968f2de05670`.
The local edits to `attribute-model.md` and the untracked rule-program proposal
pre-existed this review and are not merged implementation.

The adopted model's decisions 1 and 8 require derived definitions and
demand-driven memoized evaluation. They do not require eliminating atomic
graph changes. The earlier recommendation to optimize a transaction for every
Frame value confused temporary migration machinery with the target design.
Conversely, saying all scalar writes can immediately become pure attributes
would disregard behavior already shipped in the merged code.

| Current evidence | Constraint on the migration |
| --- | --- |
| #220; `hrg/rule-engine.ts` scalar resolution; `test/hrg-scalar-policy.test.ts` | Preserve floor fallback inputs/citations, exact rounding and clamp positions, and committed diagnostic payloads. |
| #221; `test/hrg-rule-engine-resolution.test.ts` | A per-effect standard multiply changes the multiply formula, not the field's Klatt floor policy. With duration 100, floor 40 and factor 0.5, Klatt gives 70 and standard gives 50. Preserve the distinction. |
| `hrg/transaction.ts` read/set; `hrg/rule-engine.ts` apply/commit | Effects in one attempt read committed input values, not earlier staged writes. Later attempts see earlier successful commits. An ordered pure chain must encode those actual input versions. |
| #166 rollback; #200 normalization; HRG transaction/replay tests | Item creation, replacement, suppression, associations and temporal edits have observable atomic behavior. Demand reads must not perform them. |
| `test/hrg-rule-engine-read-set.test.ts` | Dependencies include actual navigation and short-circuit behavior, not every syntactically mentioned field. |
| `semantics/topological-evaluator.ts` | The backend caches expression/order preparation; it still evaluates realization rules per call. It is not an existing memoized-value implementation to copy wholesale. |
| #256 benchmark artifacts | Exact synthesis matches, but ordinary DECtalk browser time is 3.48x baseline. This measures the current foundation, not the proposed evaluator's cost. |

## One boundary: effects and definitions

Keep the existing HRG identity and transaction implementation for effects:
input/structure construction, association changes, temporal resolution, point
and F0-layer insertion, and existing scalar rules until explicitly converted.
Keep their selection, attempt and commit ordering. No phase-wide transaction
substitutes for the existing per-attempt snapshots.

A converted derived attribute is a pure definition identified by checked
artifact, item, definition and explicit composition stage. Its evaluation
returns a value and dependency evidence; it does not call `set`, create an
undo entry, append a transaction journal entry or advance the graph version.
Do not wrap a whole imperative policy closure as a new CEL builtin. Policy,
selection and precedence remain in named frontend definitions; kernels own
reusable mathematics with tracked input contracts.

For example, a Frame formant can depend on named copy, transition, control and
affect results. These are distinct evaluation nodes with explicit inputs, not
successive writes to one mutable `F1`. Preserve the present precedence and
conditional absence for each frontend; the names do not imply that every
frontend uses an identical pipeline. Copy is a dependency edge to the source
Segment definition/version. It needs explainable ownership, not a second
stored numeric feature with its own transaction.

Ordered composition must preserve the merged runtime's arithmetic. Do not
turn duration into an unordered product simply because its effects are named
`mul`. In particular, do not feed one staged effect's result into another
effect that currently reads the same pre-attempt value. #229 must first name
the real input/output versions, with fixtures for multiple same-field effects.

## Demand, caching and observations

Use a requested-attribute entry point in the existing evaluator, conceptually
`evaluate(snapshot, item, definition, accumulator)`. This is an internal contract,
not a new public DSL. #227 owns definition/type/source identities and #230 owns
execution. #229 owns ordered intermediate identities for converted scalars.

For the first delivery, cache only within a fixed committed graph version and
one utterance/request. Include the checked-artifact and immutable parameter/
overlay environment identity. A commit ends that version's cache eligibility;
do not reuse results against the new graph. Every supported mutation path,
including direct construction APIs, must participate in the same version
boundary; observing transaction commits alone is insufficient. Attempt-local speculative values
and observations cannot escape rejection. Do not add persistent graph copies
or fine-grained invalidation just to implement this policy. Deferred explain
must retain the original immutable evidence/inputs rather than query a later
mutable graph. Existing replay remains available for reconstructing past state.

Create all Frame identities, associations and event clocks before requesting
their numeric attributes. Finalize the required Segment state and controller
inputs, then evaluate the output request against one stable version. A pure
Frame read must not commit and invalidate all other Frame results. Stateful
contour kernels compute a deterministic sequence from explicit inputs and
clock; requesting samples in a different order cannot advance hidden state.

The generic accumulator records actual executed dependencies, including source
features, topology, associations, anchors, absence/failed lookup evidence and
selected branches. Cache hits retain that evidence and do not create duplicate
linguistic decisions. Retain compact evaluation evidence; expand explanatory
records when requested. Values-only execution is an explicit mode and must not
silently remove the existing ordinary API's provenance contract. Caches cannot
return evidence-free results to an evidence-enabled request.

Required validation and diagnostic-producing evaluations are explicit stage
obligations, in deterministic order. They run even when a UI never asks for
the associated feature. Pure evaluation can return observations as data; the
stage publishes them once under the existing success/failure semantics.
Explain requests and cache hits must not repeat or suppress required warnings.

This deliberately defers cross-version selective reuse. #230's acceptance for
preserving caches across unrelated commits needs a later, explicitly bounded
optimization; within-version reuse is the first deliverable. Merely skipping
provenance string formatting does not deliver demand/value evaluation.

## What survives from PR #256

Retain the event timeline, distinct control/output clocks, source associations,
schema/navigation coverage, output ordering/absence fixtures, frozen baseline
and reusable measurement harness. Continue the same PR/branch rather than
creating another Frame foundation.

Replace `FrameValues.derive/write` as the final value-production mechanism.
Replace manually assembled transition/F0/affect parent lists with evaluator
dependencies as those definitions migrate. Retain meaningful intermediate
evaluation nodes; do not collapse their ancestry to a final source ID.

The public row's provenance ID and `provenanceByFrame` should identify its
final evaluation record. That record retains producer, citations, tag and
source/intermediate ancestry. A derived value is not required to satisfy
`latestWrite`; that API remains meaningful for actual stored writes. Update
Frame provenance queries/tests accordingly rather than invent synthetic
transactions to maintain an internal assertion introduced by #256.

Journal/replay still reproduces effects. Derived explanations are reproduced
from the same checked definitions and versioned inputs, with stable logical
identities and deterministic export ordering. Raw transaction counts and
old generated decision IDs are not compatibility requirements for a deliberate
write-to-definition migration. Exact synthesis fields, order and absence are.

## Delivery and issue reconciliation

These contract amendments are reflected in the linked GitHub issues. #261 owns
the bounded evaluator foundation described below; #230 retains the remaining
evaluator/evidence migration. The wider local rule-program proposal remains
unadopted outside this narrow disposition.

| Owner | Reconciled responsibility |
| --- | --- |
| #226 | Sequence a bounded checked-definition/evaluator foundation before completing Frame numeric migration; retain the wider native and transition work separately. |
| #227 | Give pure definitions, source locations and ordered intermediates stable checked identities. Distinguish ordered version reads from true dependency cycles. Reuse the existing compiler. |
| #229 | Preserve per-effect numeric and snapshot semantics through explicit composition. Replace the unconditional “duration is a product fold” acceptance with equivalence to the current ordered transforms. Full duration migration is not a prerequisite for a pure Frame copy proof. |
| #230 | First implement pure requested-value evaluation, same-version memoization and the generic evidence accumulator; then migrate remaining rule-engine provenance. Do not wait for every Frame closure to be rewritten before providing this substrate. |
| #243 / PR #256 | Preserve the timeline/baseline foundation; prove one source-linked derived Frame parameter through the common evaluator. Remove “every emitted parameter must be a latest Frame write” as the destination contract. Remaining imperative producers can exist only as explicit temporary migration work. |
| #244 | Migrate parameter copying to definitions and enforce finalized-clock isolation. No transaction per copied numeric value. |
| #245–#247 | Migrate transitions/control windows, F0/controller policy and affect to definitions and cited kernels; delete replaced closures and manual ancestry. Preserve required observations. |
| #228 | Close only after every output parameter uses the reconciled path and exact-output/performance gates pass. Keep the pinned baseline and <=2x ordinary-browser limit for each frontend. |
| #241 | Consume the same checked evaluator/evidence contract; remain downstream of the required frontend work. Native execution is not a prerequisite for the browser gate. |

Recommended order: bounded #227/#230 definition-and-evaluation contract;
revise #256 with the Frame-copy proof; #244; #245–#247. #229 proceeds alongside
this with explicit numeric-stage identities where needed. Do not close #230
after the bounded first step: its remaining accumulator migration and cache
contract still need their own acceptance evidence.

Do not merge #256 merely because its current CI is green and defer all
architecture reconciliation until after five more transaction-based slices.
Its current results remain useful compatibility/performance evidence while
the replacement is developed. No expected speedup is asserted here.

## Acceptance for the revised path

- Repeated requests for one derived Frame value execute its definition once
  within a version. Shared prerequisites are likewise reused. No numeric
  Frame evaluation adds a transaction/journal entry or advances graph state.
- A committed relevant change creates a fresh evaluation context; rejection
  cannot leak speculative results. Utterances, artifacts and overlays remain
  isolated. Test feature, association, membership, anchor and failed lookup.
- Request-order permutations and evidence modes produce identical numbers.
  Short-circuited branches add no false ancestry; cache hits preserve true
  source and intermediate dependencies without duplicate decisions.
- Merged scalar-resolution, floor-policy, transaction rollback/read-set and
  replay fixtures remain authoritative. New same-attempt versus next-attempt
  fixtures prevent an accidental visibility change during pure conversion.
- Exact all-field synthesis comparisons remain unchanged across all three
  frontends, including equal-time ordering, final silence, absence, source
  association, affect clocks, and controller/F0 behavior.
- Explain identifies actual evaluated definitions and inputs. Required
  diagnostics retain codes, payloads and deterministic publication regardless
  of demand/explain mode. Pin traces against the same logical pipeline, not
  the obsolete transaction representation.
- Reuse the browser/Node harness and report CPU profiles, latency, evaluation
  counts, evidence size and heap. Full export needs all output numbers, so
  laziness alone cannot skip that arithmetic. The expected opportunity is
  eliminating write/journal/undo duplication and sharing evaluation work;
  the <=2x result must still be measured.
