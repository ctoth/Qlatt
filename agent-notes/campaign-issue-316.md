# Issue 316: compile frame CEL expressions

## Goal
Compile existing frame-phase CEL expressions into reusable JavaScript closures, preserving values, errors, diagnostics, and provenance.

## State
2026-12-11 second attempt started on 9edcc6de with the supervisor's decision: compile when every checked-AST node is supported, otherwise interpret; the choice is made at rulepack compile time and counted (diagnostic + test-visible).

- Before-hash done on unedited 9edcc6de: scratchpad i316/hash-before.tsv (3668 texts, 11004 lines, 5 errors).
- cel-compiler.ts written; test/cel-compiler.test.ts (operator x type matrix vs cel-js, 16 tests) passes; a deliberate mutation (int==double, !non-bool) made 3 tests fail, so the test detects divergence.
- build.ps1 rewrites tracked public/worklets/*.wasm; restored with git checkout, not part of this change.
- Diagnostic placement: the plan's info diagnostic lives in a Diagnostics made when the plan is built (one per rulepack), not in utterance diagnostics, because the corpus compare requires diagnostics/messages unchanged.
- WASM target/ absent in this worktree; build.ps1 needed before frame-gate tests.
- Inventory rerun on 9edcc6de: same 771 expressions; HRG helpers (look_ahead_pred, look_back_pred, path, behind, params_of) appear only in program features/unit (the HRG surface).

- cel-js 8.0.0 semantics read (lib/operators.js, overloads.js, registry.js, errors.js): every unlisted variable is dyn, so operator dispatch happens at run time on debugTypeDeep(value).wrappedType with fallback `==`/`!=` as `===` when no overload; literal operands are static types. Errors carry a position highlight in .message. Logical ops absorb a left error when the right decides.
- Design: new src/declarative-frontend/cel-compiler.ts compiles a parsed AST to a closure for a fixed node set (value, id, ., [], ?:, &&, ||, !_, -_, binary ops, list, map literals, call to catalog/context functions, size). Inside, an error is a cheap sentinel; at top level a closure error re-runs the cel-js interpreter for the exact error object (asserting it also throws), so error texts are the interpreter's own. Type behaviour verified by a matrix test (every operator x runtime type pair, literal and dyn operand forms) against cel-js.

Earlier attempt:
Isolated campaign/issue-316 starts at 2bb4b523. Locked npm ci completed. Source inspection established two execution surfaces: frame machine expressions and per-unit HRG feature expressions. Installed reference and lock both select cel-js 8.0.0. scripts/inventory-frame-cel.ts executed successfully: 771 distinct DECtalk expressions, 24 operators, 16 function names; the other two frontends have no frame expressions. No production compiler or tests written.

## Decisions and why
First inventory expanded bundled ASTs and called functions using a dedicated script. Reuse public parse/check and existing function ownership; no private evaluator access or silent interpreter fallback. Initial bounded estimate: 400-700 production lines plus issue-required differential tests and measurements. Preserve CEL BigInt/mixed numeric behavior, error-aware booleans, optional access, ItemView reads and equality, ordered register writes, and scoped parameters. Report before exceeding twice that estimate or choosing unresolved semantics. No unrelated CI guard or local full-suite runs.

## Surprises
Public AST types omit internal comprehension nodes produced by macro expansion. CEL's logical operators may suppress operand errors when the other operand determines the result. Per-unit features call transaction-bound HRG functions, unlike the frame machine's fixed function registry.

The frame validator (validation.ts checkFrameExpression) accepts the shared CEL language beyond the bundled inventory, including collection macros and optional access. Restricting compilation to the 24 observed operators would break supported programmatic inputs. Public cel-js APIs expose parse/check/AST but not evaluator or overload registry. Recreating its complete compatibility surface exceeds the initial estimate; silently retaining interpretation for unsupported expressions is prohibited. The sibling cel2js compiler consumes its own parser/runtime, not cel-js checked AST, and has not been adopted. Supervisor notified before any expansion.

## Next step
Resolve the compiler compatibility approach with supervisor: a public upstream compilation API or an explicitly approved compatibility strategy is needed before implementation. Existing HRG helper calls can remain as they are; do not expand into compiling scalar/predicate execution. Preserve this investigation and report the incomplete state accurately.
