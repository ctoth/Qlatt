Parent: #74. Contract owner: #248. Coordinate discovery with #76 and resource adapters with #78/#141.

## Problem
`src/experiments/load-experiment-config.ts` and `test/harness/experiment.js` independently load one raw parent. A grandparent is never resolved. Node merges constants one nested level; the browser harness recursively merges them, so identical authored configurations can produce different effective data.

## Scope
One host-independent resolution mechanism, with browser/filesystem resource access supplied through adapters. Recursive single-parent configuration inheritance; graph replacement remains whole-document replacement in this issue. Topology composition belongs to the separate component spike.

Define the fold explicitly: resolve ancestors bottom-up; child params, realize entries and primitive definitions replace whole entries by key; constants merge recursively only when both values are plain mappings, while arrays/scalars replace as values. Omitted documents inherit. Do not deep-merge graph internals or adopt the unapproved frontend document model.

## Acceptance
- Start with failing regressions for three generations and the existing nested-constants/array discrepancy.
- Browser harness and Node use the same resolver; remove the duplicate merge implementation.
- All shipped manifest entries resolve equivalently through both adapters. Existing effective configurations remain unchanged; any exposed difference is investigated and repaired explicitly.
- Reject missing parents, duplicate/unknown identities and inheritance cycles with the complete reference chain and source resource.
- Resolve inherited relative references against their originating resource, not the child's directory; preserve origin/override records for nodes and semantic definitions.
- Test array replacement, whole-entry replacement, omitted documents, missing resources and a relocated three-generation fixture.
- Keep resolved parents immutable so loading a child cannot contaminate another experiment.
- Run focused regressions and existing configuration/frontend compatibility checks.

No package extraction, component schema, Rust inheritance implementation, or DSP-feedback policy is included.

## Agreed URL resource boundary (2026-09-09)

This is also a preparation prerequisite for native epic #83, with #89 as the backend consumer. Use #248's standard URL resource contract and #78's access boundary. Package discovery (#76) supplies base URLs; references resolve against their declaring document, using standard URL resolution. ESM may share the TypeScript implementation but is not required to consume its output.

Additional acceptance:
- Produce serializable resolved backend data with preserved package-relative source identities and origin/override records. No executable JavaScript values or unresolved inheritance remain in this representation. Physical installation URLs must not become permanent source identities.
- Enumerate the actual reference-bearing fields in agreement with #248; preserve the owning document for each inherited reference. Do not interpret arbitrary strings as references.
- Add deterministic serialization and deserialize/serialize round-trip coverage, plus a relocated three-generation fixture proving equivalent effective values, references and source/override identity. The in-memory result and serialized result describe the same configuration.
- Only an absent optional document may inherit. Malformed YAML, empty invalid documents, permission failures and transport errors must surface with source context rather than being swallowed by loadYamlDocumentOrNull.

#252 consumes this resolved representation for macro expansion and validation; #248 owns the final portable envelope. #89 consumes the prepared backend data without a Rust inheritance implementation or a JavaScript runtime. Rust execution/parity tests belong to #89, not this issue. Browser and Node use the same preparation resolver; the architecture permits distributed hosts to load the prepared result. No checked frontend artifact or #227 completion is needed for backend preparation.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

src/semantics/types.ts currently types constants as scalar or one nested scalar mapping; acceptance includes arbitrary nested mappings and arrays. Widen the shared data type/normalization boundary as part of resolution and test the semantics context consumers, rather than cast arrays to records or stop at JSON serialization. Preserve null/scalar/array replacement exactly. Source provenance must follow winning definitions without modifying their runtime CEL values; #224 supplies detailed document spans and #90 structured citation metadata.
