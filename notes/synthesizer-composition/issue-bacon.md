Related consumer: https://github.com/ctoth/Qlatt/issues/248 (portable checked-artifact contract).

## Problem
`src/checks/graph.ts` reports unknown node params and parameter-connection targets as warnings, and missing params without defaults as informational. Named-port checking is skipped when the primitive has no ports map; implicit default ports and graph inputs/outputs receive weaker checking than indexed connection endpoints. CLI success therefore does not establish structurally valid wiring.

The existing suite passes 25 tests, including a CLI test that accepts an unknown param target as a warning. This is a contract gap, not evidence the wiring is valid.

## Scope
Strengthen the existing flat graph/registry checker and CLI exit contract. Keep expression-language environments and speech-model compatibility in the consuming application. No module/slot/bus or inheritance schema is included.

## Acceptance
- Start with failing library and CLI regressions for unknown node params, unknown param targets, missing params without defaults, unknown named ports both with and without a ports map, wrong direction, out-of-range ports, and omitted port zero on zero-port primitives.
- Apply the same endpoint rules to graph inputs/outputs and connection endpoints, accounting for the external interface direction correctly.
- Reject invalid literal types, non-integral int values and declared enum/range violations as errors; preserve valid bound/expr forms without attempting to resolve the application's binding environment.
- Validate declared named-port indices against input/output counts where applicable; preserve current documented default counts for declarations that omit them.
- CLI exits nonzero for these structurally invalid graphs. Diagnostics identify the exact schema/check path and primitive/node involved.
- Include positive controls for valid default/indexed/named ports, valid param connections, layered registries and literal/bound values.
- Update severity/compatibility documentation and tests explicitly. Do not fix failures by deleting edges, removing parameter declarations or weakening registry metadata.
- Keep existing valid fixtures passing; run the full Bacon test suite and build.

Audio feedback legality is a separate host execution contract; this change must not blanket-reject cycles. Qlatt macro-generated graphs must be checked after expansion by Qlatt, not by adding macro knowledge to Bacon.
