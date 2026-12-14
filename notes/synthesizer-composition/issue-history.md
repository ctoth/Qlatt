Parent: #74. Contract/pairing owners: #248/#76. Related: #86 (audio fixtures), #90 (citation schema), #73 (paper notes).

## Problem
The current declarative `klatt80-baseline` includes later extensions. The current `klsyn88` configuration also exposes later source features, so directory names and inherited parameter names are insufficient evidence of historical compatibility. Packaging these unchanged as faithful historical implementations would preserve the ambiguity.

## Bounded deliverable
A cited model/capability and migration audit for every shipped supported model: klatt80-baseline, klsyn88, stevens91, laine88, steinecke95, dectalk-english and qlatt-beauty. Classify test-inherit as a fixture. This issue delivers the audit and concrete scoped follow-ups, not a simultaneous rewrite of all models.

## Acceptance
- Read existing paper notes first, then reread relevant primary-paper passages/source implementations to verify disputed claims. Cite pages/equations or source files/functions; distinguish published model, implementation evidence and engineering extension.
- For each model, inventory topology, source types, parameter meanings/units/ranges, acoustic realization, supported frontend pairing and extensions. Trace declarations through actual formula and graph consumers, not just matching names.
- Explicitly adjudicate Klatt80 versus historical KLSYN88 versus later implementing versions. Do not infer an inheritance chain from publication years.
- Keep shared linguistic frontend behavior distinct from model-specific acoustic realization. Identify explicit adapters needed for each supported pairing; a package dependency alone cannot establish compatibility.
- Update repository paper notes and model documentation wherever this audit exposes inconsistencies or improves implementation guidance, with source evidence.
- Produce a concrete disposition for every mismatch: faithful model behavior, separately named extension/configuration, explicit conversion, or unsupported capability that must fail. Preserve useful later features in their implementing model; do not delete them to silence validation.
- Record naming/compatibility migration and fixture requirements, preserving existing extended configurations without silently relabeling them as historical implementations.
- Identify precise per-model implementation follow-ups with source-backed expected behavior and negative unsupported-control tests. Existing reference implementations are evidence, not an unquestioned oracle.
- Feed corrected package identities/ownership into #74/#248 and explicit pairings into #76 before #82 final extraction.

This audit does not assert that no historical implementation exists anywhere in the repository, does not move the paper library into packages, and does not gate the existing native backend prototype on completion of every model migration.
