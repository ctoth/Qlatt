Parent: #226 (`docs/attribute-model.md`, decision 9). Child scope only.

## Problem
Every host that loads a rulepack re-runs macro expansion, include and `extends` resolution, and the 3.8k-line validator, and the native frontend (#83) would have to port all of it. Rule-level conflict and circularity properties are not checked anywhere: two `set` writers whose conditions overlap on the same item are resolved by rule order inside a phase, silently.

## Decision
- A `rulepack compile` command (`scripts/compile-rulepack.ts`, wired as `npm run compile:rulepack`) emits one checked JSON document per bundled frontend: macros expanded, includes and `extends` resolved, validator passed, and every rule, predicate, and map value carrying its YAML source span (`rulepackMapOrigins` and `rulepackRuleOrigins` become spans, not just paths). Loading a checked document skips parsing and validation.
- The compiler adds two checks the validator lacks. (a) Two `set` effects on the same field whose selection conditions are not syntactically disjoint (different `type` or `phoneme` literals) and whose rules have no declared order fail with `E_RULE_WRITE_ORDER`. (b) A cross-item read of a field written in the same phase forms a dependency edge, and a cycle fails with `E_RULE_CYCLE`. Declared order is the existing phase rule list; the check reports where it is load-bearing.
- `scripts/audit-rulepack-conflicts.ts` becomes a report over the compiled form rather than a second parser.

## Acceptance
- Checked documents for qlatt-english, dectalk-english, and qlatt-beauty are produced deterministically (byte-identical on repeat) and the runtime loads them with identical golden output.
- Fixtures: an overlapping-set pair without order fails; the same pair with distinct `type` conditions passes; a two-rule same-phase cycle fails; the three real same-phase cross-item reads in qlatt-english (Hertz nucleus timing, nasal murmur targets, VCV coarticulation) pass.
- Spans survive macro expansion: a rule whose body came through a `functions:` macro reports the macro's declaring line.

Effort: M. Related: #85 (hosts consume the checked form), #89.

## Rust CEL delivery plan (2026-09-08)

Native consumer: #241, supported by #240. Preserve `docs/attribute-model.md` decision 9: emit a checked expression form with source spans, not raw unchecked CEL text requiring a second runtime DSL validator. The Rust consumer maps that checked form into the pinned cel-rust evaluation substrate.

Keep macro/include/inheritance resolution, static validation and source attribution compiler-owned. Preserve expression/source identity through any numeric compatibility lowering. #85 remains the dialect evidence; #238 owns the backend numeric semantics implementation. Coordinate this compiler output contract with the native consumer rather than creating a parallel artifact format.
