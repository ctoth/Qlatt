## Problem
#83 still has an unspecified later native-frontend item. The adopted attribute model (#226, `docs/attribute-model.md` decision 9) requires a native engine over checked compiler output, not a Rust port of YAML parsing and macro expansion.

## Decision and scope
- Build the native executor over #227's checked expression/rulepack form, mapping that form into the cel-rust evaluation substrate. TypeScript remains the compiler for YAML, includes, inheritance, macro expansion and static validation; Rust does not accept unchecked CEL text as a frontend rulepack substitute.
- Execute the declared structure/order, scalar folds/composition, frame rules and transition rules delivered under #226, using the transaction-aware bindings from #240 and generic accumulator from #230.
- Input is a checked frontend artifact plus a typed utterance graph; output is lowered frames plus diagnostics and explain/provenance records. Tests construct the input graph from the TypeScript frontend before rule execution. Native text transcription/dictionary/LTS loading remains a separate later #83 milestone.
- Retain source spans through compiled-expression adaptation and every decision. Keep synthesizer-specific speech policy in the checked artifact.

## Acceptance
- Run all three bundled frontends on a frozen differential corpus. Compare final frames, selected rule order, structural changes, scalar results, diagnostic codes, citation-bearing provenance DAGs and UTF-16 source spans against the TypeScript execution of the same checked artifact.
- Tests cover successful and rejected transactions, absent fields, nested macros already expanded by the compiler, normalization list expansion, temporal anchors and replay/read-set behavior.
- Integer/discrete structure matches exactly. Any numerical tolerance is explicit and justified by the owning operation; unexplained differences fail the test rather than refreshing goldens.
- Input schema/version mismatches fail with a source-aware diagnostic. No native YAML/macro validator is introduced, and no raw-expression fallback bypasses the checked contract.
- Automated tests and reproduction scripts exercise the actual Rust executor. Production host switching and performance claims await the benchmark follow-up.

Parent #83 / #226. Depends on #240 and completion of #227, #228, #229, #230 and #231 so this port follows the adopted attribute model. Backend track-to-audio remains #89.

Effort: L, bounded to checked-artifact/graph-in and frames/explain-out.
