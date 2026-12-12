Parents: #74 and #226. Related shared contract: #248.

## Problem
`docs/attribute-model.md` is adopted; `docs/frontend-document-model.md` and `docs/language-package.md` explicitly remain proposals. #141 adopts a bounded resource-resolver subset, but schema-as-data, function features, generic references, overlay behavior and language ownership are not all separately assigned or approved. Physical extraction could otherwise harden a provisional voice/language split.

## Scope
Read the proposals against current source and #141/#227/#229/#230/#228, #172 and #46's children. Produce a decision matrix for schema-as-data, derived function features, generic foreign-key references, compile-time versus request-time overlays, and language/variety/voice ownership. Identify which parts are already adopted, which are implementation work under existing issues, and which require Q's decision.

## Required analysis
- Recommend a concrete schema/compiler ownership boundary; do not create a competing runtime validator or language-specific compiler.
- Specify how request-time overlays preserve immutability of loaded documents while producing utterance-local values, ordered composition and source ancestry. Do not equate every operation to a commutative fold.
- Recommend the minimal language/voice boundary before #82 extraction. Preserve DECtalk fidelity replacements and explain the existing shared stress-policy exception. Multilingual implementation is not a packaging prerequisite.
- Trace resource-role and inventory-schema differences across the two proposals and #141. Map each adopted change to exactly one implementation owner; identify effects on the native HRG binding catalog without requiring a port of speech helpers that will be deleted.

## Acceptance
- Checked-in decision matrix and dependency map with source evidence, explicit recommendations, compatibility controls, and bounded implementation scopes.
- Obtain Q's disposition on remaining material choices before marking them adopted or publishing implementation issues that depend on them. Filing this audit does not approve either proposal wholesale.
- After disposition, update document status and affected existing issue contracts consistently; only file missing bounded implementation work.
- Final #82 ownership/layout depends on the relevant ownership decisions, not completion of Mandarin/Esperanto/Klingon/Vietnamese or the entire frontend redesign.

Non-goals: implement schemas, language packages, overlays, or native bindings; rewrite the adopted attribute model; create another umbrella.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Concrete current-source blockers to resolve with the existing decision matrix: #167 treats duplicate-rejecting include as an override engine and incorrectly selects request-specific variety at cached load time; #168 conflates pronunciation addenda with per-vowel lexical metadata; #154 proposes another shared public/lexicon path. Reconcile these with #141/#248 without silently approving a universal overlay operator. Identify request-local cache identity and precedence over immutable compiled base data. Scientific target/tune availability remains with #170/#171, not solved by an overlay schema.
