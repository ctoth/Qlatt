## Goal
Bring the frontend rule engine and lowering to the model the backend already uses: every value is an attribute on a typed item at some clock, defined once by a cited expression or kernel, computed on demand. The decisions, the rejected alternatives, the audit evidence, and the citation table are in `docs/attribute-model.md` (merged in #221). This umbrella sequences the work.

## Why
- Provenance for lowering and per-frame values (#91, #164) falls out of the model instead of being added stage by stage.
- The native frontend (#83, later item) becomes a data-driven engine over a checked rulepack, the Festival-to-Flite split.
- Rule conflicts and cycles become compile-time checks. The 2026-09-08 audit (`scripts/audit-rulepack-conflicts.ts`) found zero cycles and every conflict resolvable by disjoint conditions, declared priority, or an ordered chain.

## Sequence
- [ ] Checked rulepack compile with write-order and cycle checks (M)
- [ ] Frame items and a `frame` phase; lowering sub-steps as rules; DECtalk clock out of core (L)
- [ ] Declared folds and ordered composition per field (M)
- [ ] Generic accumulator in the evaluator; hand-placed provenance removed (M)
- [ ] Transitions as items (L, after Frame items)
- [ ] Native engine over the checked rulepack: #89 and the later frontend item in #83

## Not being built
Tabled Datalog, argumentation frameworks, SMT disjointness, contexts with lifting rules, causal or subjective-logic explanations. Reasons and evidence in `docs/attribute-model.md`. Reopen only with a rulepack that demonstrates the need.

Related: #74, #83, and the #46 children #207 and #214, which land as declarations in this model. #206 was closed by #220; its remaining rounding asymmetry is #225.

## Rust CEL delivery plan (2026-09-08)

The later native frontend is now bounded by #240 (transaction-aware CEL bindings) and #241 (checked-artifact/typed-graph-in, frames/explain-out). The latter depends on #227–#231 and preserves the compiler/native split and generic accumulator. It is not a direct port of the pre-attribute-model lowering implementation.

The independent backend semantics step is #238; #239 supplies pure frontend compatibility and #242 measures the completed native path. Native transcription remains a separate later #83 milestone.
