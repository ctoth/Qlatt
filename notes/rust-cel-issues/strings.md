## Problem
The #85 spike found missing join and custom string/regex functions, plus a concrete Unicode mismatch: `size('😀')` is 1 in the TypeScript reference and 4 in pinned cel-rust. Frontend normalization cannot use an approximate replacement for its ECMAScript behavior.

## Decision and scope
- Extend the Rust CEL compatibility layer from #238 with the pure string/collection/presence surface listed by `CEL_FUNCTION_CATALOG` and the #85 normative binding contract.
- Preserve the distinction between CEL string conversion/code-point size and ECMAScript String coercion/UTF-16 substring positions.
- Implement isTrue, lower, get, split, substring, concat, matches, regexReplace, regexSplit, literalPattern, and join with their exact reference contracts; retain native receiver macros where differential fixtures prove parity.
- Regex operations preserve ECMAScript matching, flags, replacement substitutions and captured split delimiters. This remains native Rust code; do not shell out to JavaScript or silently substitute an RE2-only contract.
- Pure CEL values only here. Inventory/vocabulary provenance, item identity and transaction-dependent callbacks belong to the HRG binding issue.

## Acceptance
- Differential TDD fixtures cover absent/null/false/zero/empty properties, inherited-property exclusion, invalid argument types, list-vs-string concatenation, empty separators, substring swapping/clamping and supplementary Unicode characters.
- Regex fixtures cover the patterns in all bundled normalization rules, lookahead, capture replacement, first/global replacement, flags, invalid patterns, captured split delimiters and escaped literal alternatives.
- CEL comprehension fixtures cover map/filter/all/exists/exists_one, nested binder scope and receiver arities; code-point size and UTF-16 slicing have separate assertions.
- The test report names every required pure builtin and supported arity, with no unclassified or silently skipped entry. Shared fixtures are usable by both TypeScript and Rust in CI.
- No production frontend switch or linguistic rule rewrite is included.

Parent #83. Depends on #238 and the published #85 contract. Reuses #142/#143 normalization behavior and fixtures; does not duplicate their host actions.

Effort: L, bounded to pure compatibility functions.
