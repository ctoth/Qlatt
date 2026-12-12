## Problem
`docs/host-contract.md` names this as its one known gap, and it gates every native semantics evaluation: every realized parameter in every experiment flows through CEL. The frontend rule engine adds a second, larger CEL surface, including normalization, collections and transaction-dependent HRG functions; use the current CEL_FUNCTION_CATALOG rather than a fixed function count.

## Evidence
- `docs/host-contract.md` "Known gaps (2026-07-22)"; `src/semantics/cel-evaluator.ts`; `src/declarative-frontend/cel-expressions.ts:95-141`; `investigations/cel-prototype-go/main.go` (rule-engine spike on cel-go).

## Acceptance criteria
- A script (`scripts/audit-cel-constructs.ts`) enumerates every distinct CEL construct and builtin used across all `semantics.yaml` and rulepack files, and its report is checked in.
- Each construct marked supported or unsupported by `cel-rust` at a pinned version.
- A recorded decision: adopt `cel-rust`, or write a narrow evaluator for the host-contract subset.
- All required builtins listed with normative definitions ready to register in either.

Effort: M.

## Normalization ownership (#38)
#38 reuses the existing rule-engine CEL surface for text normalization. #142 and #143 must document any additional host operation and provide conformance fixtures for this audit. Ordered phases and nonrecursive macros remain the execution model; this does not require a native evaluator before the normalization work can land.

## Rust CEL delivery plan (2026-09-08)

The recorded direction is **adopt cel-rust with a Qlatt compatibility layer**, not a second narrow evaluator. The Rust crate is pinned as `cel = 0.14.5`.

Local spike commit `686556bf` (`spike/issue-85-rust-cel`) contains `scripts/audit-cel-constructs.ts` and `investigations/cel-prototype-rust/` with the report, complete binding contract, source inventory, native results and decision. At that snapshot: 67 YAML files, 2,956 occurrences, 1,632 expressions and 97 constructs; 1,623 expressions compile natively. Valid optional access works with `enable_optional_syntax(true)`.

The nine rejected expressions were malformed `has(current.?A2)` through A10 fallback variants; the A10 probe also errored in the reference. Local TDD fix `b0a8e04a` (`fix/cel-load-validation`) propagates all CEL check failures during load and corrects the shared template; 260 focused tests, core typecheck and lint passed. Re-run the audit on the integrated candidate rather than treating the old counts as post-fix evidence.

Measured native gaps: mixed numeric arithmetic, double remainder, Unicode string size, join and required host functions. Named Rust mixed-add/mod/round bindings passed bounded probes; complete native frame/frontend parity has not been demonstrated.

**Delivery status:** both commits are local and have no published PR in this session. Keep this audit open until its artifacts are published and merged. The production implementation is tracked separately:

- [ ] #238 Rust CEL: implement semantics evaluation with differential frame tests
- [ ] #239 Rust CEL: match Qlatt string, collection and ECMAScript regex builtins
- [ ] #240 Rust frontend: implement transaction-aware HRG CEL bindings
- [ ] #241 Rust frontend: execute checked rulepacks and prove frame/provenance parity
- [ ] #242 Native Rust: benchmark validated semantics and frontend execution before host adoption

Backend semantics is the first deliverable. The frontend consumes #227's checked expression/rulepack artifact under #226; it does not port the YAML compiler. Filing these follow-ups does not complete their acceptance criteria.
