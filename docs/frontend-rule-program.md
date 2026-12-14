# The frontend is a rule program

Design proposal, revised after independent Claude review, 2026-09-12.
Refines `attribute-model.md`; no implementation or
model-behavior change is implied. The YAML below illustrates semantics, not a
second schema to implement verbatim.

The language package describes how speech is constructed. The engine supplies
the operations needed to execute that description. The frontend host loads a
checked package, supplies text and directions, and requests a track.

Beauty means that a reader can follow a speech decision through a small number
of named definitions. New linguistic behavior should usually change those
definitions. A new primitive must earn its place by making real rules simpler.

## Three building blocks

**Items and relations** hold identity, input facts and derived structure. Reuse
the existing Utterance and HRG. Words, segments, frames and transitions belong
to this one representation; preserve source ownership when expanding items.

**Rules** select items and define attributes or derive structure. CEL supplies
expressions. A definition declares its dependencies; multiple contributions
declare their composition. Structural rules declare their order and commit
through the existing transactions. Ordinary attribute reads do not secretly
insert items or rewrite the graph.

**Kernels** implement reusable operations whose algorithms belong in code:
lookup, transduction, classification, interpolation and numerical models.
Rules supply their data, arguments and placement in the computation. Each
kernel has a typed contract, tracked inputs, deterministic behavior for given
inputs/state, and source attribution. Stateful kernels expose their clock and
state lifetime. These are a finite supported vocabulary, not arbitrary callbacks.

## What belongs in the program

The scope includes transcription, G2P selection, compound recovery, utterance
symbol-mode selection, syllabification and speaker/rate formulas currently
orchestrated in TypeScript. The Utterance already exists before transcription;
use its canonical Tokens rather than introduce another pre-graph representation.
Model-specific choices become definitions over those items. Shared matching and
numeric algorithms remain kernels. Compromise's selected adapter remains an
explicit external algorithm boundary; this design does not replace its tagger.

Pronunciation priority is a composition of definitions:

```yaml
pronunciation:
  first_defined:
    - explicit_pronunciation
    - contextual_pronunciation
    - dictionary_pronunciation
    - morphology_pronunciation
    - lts_pronunciation
```

This example illustrates the operator, not a decision about the final lexical
priority under #65/#214. Each name resolves to a typed definition over the same
Token. Evaluate alternatives in order; only an explicit absent result advances
to the next. Invalid data or execution errors remain errors. Trace attempted
alternatives and the selected result. Empty, zero and false are values.

Composition also nests. Today's `pronounce` is more precisely
`first_defined(dictionary, clitic, compose(first_defined(morphology, lts), stress))`.
Only the generated branch reaches shared stress assignment. Its typed result
retains source layer, morphology and stress hints; composing steps must not strip
that metadata. This is a concrete migration fixture, unlike the future lexical
priority example above. Whitespace handling remains an explicit input case.

Duration is an ordered composition when order affects the answer:

```yaml
duration:
  compose:
    - intrinsic_duration
    - contextual_duration
    - boundary_duration
    - rate_duration
    - final_duration_limits
```

Each step names a definition; its predecessor is an explicit input rather than
a read of an ambiguously mutable final field. The compiler gives intermediate
values distinct identities. Existing per-effect rounding, incompressible floors
and caps stay in their exact positions during migration. A product or sum fold
is available only when its declared numerical semantics actually permit it.
This proposes behavior-preserving ordered composition for #229; it does not
authorize a new duration model or claim floating-point arithmetic is associative.

`resolution: klatt` becomes a named duration transform with the cited existing
floor-relative formula, fallback/clamp observations, and rounding position.
The package defines its formula in CEL and its policy values in YAML; generic
numeric operations execute it. It is not a fifth commutative fold or an engine
branch selected by the language/model name. Prove equivalence against the
current scalar operation, including absent-floor and below-floor cases.

A word's end time is a derived attribute of its final segment. Frame F0 is a
sample of a declared contour at the frame's time. Their source rules and kernels
own the formulas. Neither needs another frontend orchestration function.

## The small engine

The compiler resolves resources, checks schemas and references, expands named
definitions, and emits the checked program. It rejects unresolved writer order
and dependency cycles using the bounded checks already planned in #227.

The runtime has two modes: **execute effects in declared order; evaluate pure
definitions against a fixed graph version**. Structural rewrites, associations,
point/layer insertion and existing scalar writes are effects. Each attempt reads
the existing transaction snapshot; its writes become visible together on commit.
Rejected attempts discard speculative values and observations. Demand reads
never trigger these effects. Existing rules retain their match/commit ordering;
the migration cannot substitute one phase-wide snapshot for per-attempt reads.

Pure definitions can call other pure definitions, with compiler-assigned names
for ordered intermediate values. They are memoized only within that evaluation
snapshot. Start by discarding cached values at every successful graph commit,
including relation-membership or temporal changes. This deliberately avoids
fine-grained invalidation machinery. Each request has its own cache. A later
optimization may reuse values across versions only with dependency evidence
and parity tests. Compiled-expression caches remain a separate existing facility.

Demand evaluation therefore needs no structural scheduler. Eager stages request
their required values; export requests the final outputs. Validation and required
observations are explicit stage obligations, never incidental consequences of
whether a UI happens to ask for an attribute. Cache hits retain ancestry without
duplicating a decision; enabling explain cannot change the requested computation.
#230 owns delivery of these semantics, subject to adoption of this proposal.

Every operation participates in the same dependency and evidence machinery.
Kernel results carry their input ancestry and source; rules supply linguistic
citations and tags. Runtime failures use the existing Diagnostics system.
Explain output follows actual execution, including lookup choices and graph
operations, rather than reconstructing a second explanation afterward.

The host owns resource I/O and API adaptation. Rule evaluation receives prepared
resources and performs no filesystem/network discovery. Standard URL resolution
and the #248 artifact contract remain the boundary. TypeScript and Rust execute
the same checked contracts; native text construction remains explicit work in
#250, separate from the track-to-audio host in #89.

## A practical test for every migration

Can another language or model express a different choice using the same
operations? Can a reviewer find the choice, order and citation in its rules?
Can explain show the inputs that produced the value? Can the old specialized
branch be deleted? If those answers are yes, the frontend has become simpler.

Keep kernels honest: `lookup` and `interpolate` are useful shared mechanisms.
A function named `applyEnglishStress` conceals policy that should be readable
in the package. A real specialist algorithm may remain a kernel when its
contract and evidence justify that boundary; renaming a whole frontend stage
as a primitive does not achieve this design.

## Where today's rule surface goes

Keep the current authoring syntax during migration. Compile its effects into
one checked representation; do not add a parallel set of rule handlers.

| Existing surface | Meaning in the checked program |
|---|---|
| `select`, `match`, `constraint` | Item binding and guards; preserve distinct selection/pattern semantics |
| `define` | Named pure expressions in the selected scope |
| `dispatch` | Ordered guarded application of named rule bodies; preserve call-site evidence |
| `apply` | Ordered effects today; each eligible value becomes demand-evaluated only after conversion to a pure definition |
| `expand_text`, `splice` | Ordered transactional creation/replacement with source ownership |
| `associate`, `disassociate` | Explicit transactional relation edits |
| `associate_tones` | Existing association algorithm with declared constraints; retain as a kernel until a simpler equivalent is demonstrated |
| `insert_point(s)`, `insert_f0_layer` | Explicit item creation; later contour sampling is pure |
| `contour`, `scan`, reset options | Ordered grouping/state traversal with package-declared reset conditions |
| `kind` | Validate compatibility with actual effects; derive execution classification once in the compiler |

`kind` is validated today but does not control runtime dispatch. Retain it as a
checked authoring assertion while deriving the execution category from effects;
do not silently ignore contradictory declarations. This table unifies execution
semantics, not a promise to delete useful syntax. Remove specialized handlers
only after their replacements preserve matching, snapshots and provenance.

Inventory `normalization_aliases` remains lookup-only target selection: preserve
the original rule-visible phone. Postlexical normalization remains an explicit
structural rewrite that changes phone identity at its declared position. The
two cannot be combined or moved earlier just because both use the word normalize.

## Delivery through existing owners

Use pronunciation ordering (#214) as a small example of explicit composition,
and Frame migration (#228, #243–#247) as the proof across timing and output.
Continue in-flight PR #256 rather than create competing Frame foundations.
#227 owns checked definitions and ordering; #229 owns scalar composition;
#230 owns evaluation and evidence. #231 must partition existing duration when
introducing transition items. #141/#248 own prepared resource boundaries.

For each slice, pin current outputs and decision ancestry, express the policy
in the rule program, and remove the replaced branch. Model improvements remain
separate, cited changes. Reuse the current YAML/CEL and HRG implementation while
these slices land; the design needs no new general language or plugin system.

This proposal carries forward the references collected in `attribute-model.md`
for HRG, attribute evaluation and cited numerical kernels. Operator naming,
staging and the migration test above are engineering design choices. In
particular, preserve #228's event Frame timeline, superseding the older
document's periodic-Frame wording.
