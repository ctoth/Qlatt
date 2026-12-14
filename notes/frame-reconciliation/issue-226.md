## Goal
Bring the frontend rule engine and lowering to the model the backend already uses: every value is an attribute on a typed item at some clock, defined once by a cited expression or kernel, computed on demand. The decisions, the rejected alternatives, the audit evidence, and the citation table are in `docs/attribute-model.md` (merged in #221). This umbrella sequences the work.

## Why
- Provenance for lowering and per-frame values (#91, #164) falls out of the model instead of being added stage by stage.
- The native frontend (#83, later item) becomes a data-driven engine over a checked rulepack, the Festival-to-Flite split.
- Rule conflicts and cycles become compile-time checks. The 2026-09-08 audit (`scripts/audit-rulepack-conflicts.ts`) found zero cycles and every conflict resolvable by disjoint conditions, declared priority, or an ordered chain.

## Sequence
- [ ] Checked rulepack compile with write-order and cycle checks (M)
- [ ] Bounded pure-definition evaluator and evidence foundation: {{SUBSTRATE}} under #230
- [ ] Revised Frame foundation #243 / PR #256, then #244–#247; DECtalk clock out of core
- [ ] Declared folds and ordered composition per field (M)
- [ ] Generic accumulator in the evaluator; hand-placed provenance removed (M)
- [ ] Transitions as items (L, after Frame items)
- [ ] Native engine over the checked rulepack: #240/#241; #89 separately consumes tracks

## Not being built
Tabled Datalog, argumentation frameworks, SMT disjointness, contexts with lifting rules, causal or subjective-logic explanations. Reasons and evidence in `docs/attribute-model.md`. Reopen only with a rulepack that demonstrates the need.

Related: #74, #83, and the #46 children #207 and #214, which land as declarations in this model. #206 was closed by #220. #225 was closed as not planned after a source/runtime probe showed max/min already share millisecond rounding.

## Rust CEL delivery plan (2026-09-08)

The later native frontend is now bounded by #240 (transaction-aware CEL bindings) and #241 (checked-artifact/typed-graph-in, frames/explain-out). The latter depends on #227–#231 and preserves the compiler/native split and generic accumulator. It is not a direct port of the pre-attribute-model lowering implementation.

The independent backend semantics step is #238; #239 supplies pure frontend compatibility and #242 measures the completed native path. Native transcription remains a separate later #83 milestone.


## Cross-epic reconciliation (2026-09-08)

Two lanes proceed concurrently: resource/compiler contracts and frontend attribute migration (#141/#227-#231), and native backend semantics/conformance (#238/#86/#89). #89 consumes tracks and does not depend on the frontend migration.

Shared package/artifact contract: #248. The broader document/language proposals require explicit disposition under #249; this adopted attribute-model umbrella does not approve them by implication. #96 renders the resolved compiler representation rather than creating another resolver.

Full native graph-to-frame execution #241 waits for #227-#231. Therefore #228 cannot depend on #241 or #242 to meet its browser performance gate. Optimize a bounded evaluator/kernel component if needed, preserving the rule/provenance contract; do not add an imperative policy fallback.

Native text-to-graph remains a separate handoff/design task: #250.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Replace the obsolete #89-as-frontend sequence entry with #240/#241; #89 is independently track-to-audio. The five implementation owners are #227, #228 (children #243-#247), #229, #230 and #231; #224 supplies document spans. docs/attribute-model.md still calls Frame periodic, whereas #228's adopted event-row contract explicitly supersedes that: #243 must reconcile the document without changing the event schedule. #229 requires the rounding/floor/ordered-composition correction identified by the current-source probe; a mathematical commutative product is not automatically the existing runtime operation. #231 must account for transition duration without increasing total time. Preserve #228 independence from the native benchmark cycle.

Demand-driven value memoization is part of #230, alongside its generic accumulator; compiled-expression and topological-order caches do not satisfy that requirement.

## Adopted Frame evaluation boundary (2026-09-12)

Reconciles decisions 1 and 8 of the attribute model with merged #220/#221 and the existing HRG. Transactions retain ordered observable effects: construction/rewrites, associations, temporal edits, point/layer insertion and unconverted scalar rules. Converted Frame attributes are pure checked definitions evaluated against a fixed graph version; they return values and actual dependency evidence without feature writes, undo entries or journal transactions. Demand reads never execute graph effects.

Preserve per-attempt snapshot visibility, exact arithmetic/rounding/floors, conditional absence, source identity, required diagnostics and rollback of actual effects. Explain follows evaluation nodes, including named intermediate definitions; do not require synthetic latestWrite records for derived values. Keep ordinary public provenance pointers meaningful. Values-only execution is explicit and numerically identical.

The bounded evaluator foundation is {{SUBSTRATE}}, under #230 with #227-owned checked identities. It precedes revised #243/#244; full #229 scalar migration and the native frontend are not prerequisites for the first Frame-copy proof. Remaining broader rule-program proposals are not adopted by this reconciliation.

Delivery order: the bounded #227/#230 foundation ({{SUBSTRATE}}), revised #243 / existing PR #256, then #244–#247. #229 proceeds alongside with explicit numerical stage identities where needed. #230 stays open until its remaining evaluator/evidence migration is complete; #228 stays open until all Frame migration and its per-frontend <=2x browser gate pass. #231 and full native execution remain later work. The detailed reconciliation is published in this issue's discussion.
