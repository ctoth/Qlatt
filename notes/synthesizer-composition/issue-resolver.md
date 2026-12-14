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
