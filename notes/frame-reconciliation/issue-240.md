## Problem
CEL arithmetic parity does not implement the frontend. Navigation, inventory, vocabulary, timing anchors and prosodic helpers depend on stable HRG identity and versioned reads; plain JSON copies would lose the provenance and transaction behavior required by AGENTS.md.

## Decision and scope
- Implement the context bindings enumerated by the #85 catalog against Rust typed items, relations and transactions, preserving shared identity by stable IDs.
- Cover navigation/path/associations, selected inventory targets, vocabulary lookup, temporal anchors, scans, structural word/syllable helpers and trajectory-control projection.
- Preserve missing-target behavior, active-item filtering, scan order, numeric coercion and source/selection distinctions from `buildEvaluationContext` in `src/declarative-frontend/hrg/rule-engine.ts`.
- Integrate read dependencies through the generic accumulator owned by #230; do not establish a competing permanent provenance system. Source spans and citations come from #227's checked artifact.
- This is the callback/state substrate tested using supplied graphs. Rule selection/execution and complete utterance lowering belong to the checked-rulepack executor follow-up.

## Acceptance
- Each registered context function and arity has a normative definition and a TypeScript/Rust differential fixture; the catalog coverage check fails when a binding is missing.
- Fixtures exercise missing relations/items, shared views through multiple relations, suppressed items, repeated equal-spelling word runs, forward/backward scans, association updates and temporal anchors.
- Values, selected item IDs and versioned read dependencies match. Inventory/vocabulary failures emit matching diagnostic codes; successful decisions preserve citations, source origins and parent dependencies.
- Tests show rejected transactions leave no committed writes or false success provenance. No detached item copies substitute for live graph identity.
- The adapter has no hidden global current-context owner; independent utterances cannot leak bindings or provenance into each other.

Parent #83 / #226. Depends on #238, #239, and the compiler/accumulator contracts from #227 and #230. This is not a second implementation of the rulepack compiler.

Effort: L, bounded to HRG state and CEL bindings.


## Cross-epic reconciliation (2026-09-08)

Before freezing the binding catalog, use #249's adopted dispositions to distinguish surviving generic navigation/math kernels from speech helpers that become declared function features. Do not establish a permanent native port of helpers explicitly retired by the adopted design. Existing callback fixtures still define compatibility while migration is incomplete.

Use #248's artifact/source identities and #227's checked source map; preserve #230 ownership of dependency accumulation. This does not make #240 a prerequisite for #228.

## Adopted Frame evaluation boundary (2026-09-12)

Reconciles decisions 1 and 8 of the attribute model with merged #220/#221 and the existing HRG. Transactions retain ordered observable effects: construction/rewrites, associations, temporal edits, point/layer insertion and unconverted scalar rules. Converted Frame attributes are pure checked definitions evaluated against a fixed graph version; they return values and actual dependency evidence without feature writes, undo entries or journal transactions. Demand reads never execute graph effects.

Preserve per-attempt snapshot visibility, exact arithmetic/rounding/floors, conditional absence, source identity, required diagnostics and rollback of actual effects. Explain follows evaluation nodes, including named intermediate definitions; do not require synthetic latestWrite records for derived values. Keep ordinary public provenance pointers meaningful. Values-only execution is explicit and numerically identical.

The bounded evaluator foundation is {{SUBSTRATE}}, under #230 with #227-owned checked identities. It precedes revised #243/#244; full #229 scalar migration and the native frontend are not prerequisites for the first Frame-copy proof. Remaining broader rule-program proposals are not adopted by this reconciliation.

Bind pure definition reads against the fixed graph version and effectful operations against ordered transactions. Preserve actual navigation/failed-lookup evidence through #230/{{SUBSTRATE}}; do not port per-derived-Frame write/undo machinery as the permanent native contract. Effect rollback, live identity and source attribution remain required.
