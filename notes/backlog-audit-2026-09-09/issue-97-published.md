## Problem
`index.html` offers a single read-only Diagnostics textarea; `test/test-harness.js` has no reference to provenance, explain, citations, or decisions. Nothing anywhere renders decisions, citations, or the DAG. The CLI already emits the JSON an explorer needs.

## Evidence
- `index.html:70` (Diagnostics textarea), `:82` (loads `test/test-harness.js`); `test/test-harness.js` (106 lines).

## Acceptance criteria
- After a Speak, the harness shows the decision list filterable by stage, rule, subject, and time; clicking a decision shows its ancestry, citations (linked to notes), and the rule's CEL source.
- A parameter timeline (F0, F1 to F3, AV, AF, AH) where clicking a point runs the "why is this value here" query.
- Accessible: keyboard-navigable tree and table, live-region status, no color-only encoding (the owner uses a screen reader).
- Built from the same JSON as the CLI; no second provenance format.

Effort: M.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Depends on #118/#122 run lifecycle for retaining the exact utterance/track/provenance snapshot and rejecting stale callbacks. Reuse #95 query semantics and #90 citation resolution; distinguish lowered parameter values from scheduled binding values. A changed dropdown must not relabel an old trace. Provide bounded/paged tables and keyboard-operable ancestry navigation for large DAGs; a CLI JSON export alone does not wire captureTooling into Speak.
