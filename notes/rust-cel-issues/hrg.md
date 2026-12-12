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
