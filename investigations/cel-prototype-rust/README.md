# Rust CEL parity spike — #85

Decision: **adopt cel-rust as the native parser/interpreter foundation, with a
Qlatt compatibility layer. Do not write a second, narrow evaluator.** This is
an implementation-direction decision, not a production evaluator replacement.

The spike pins the project's current crate name, `cel = 0.14.5`, with a standalone
Cargo.lock. This is the [cel-rust project](https://github.com/cel-rust/cel-rust);
`cel-interpreter = 0.10.0` is its older crate name/release. The reference is the
installed, locked `@marcbachmann/cel-js = 8.0.0` with Qlatt's actual bindings.

## Evidence

The [generated report](report.md) covers all 8 semantics.yaml files and all 59
YAML files under public/rules, including abstract/inherited parents, normalization,
templates, predicates and authored macro bodies. It records 2,956 executable
occurrences, 1,632 distinct expressions and 97 distinct AST constructs/call
signatures. [input.json](input.json) preserves every source path, YAML path,
expression and source-file digest; [results.json](results.json) preserves native
compiler results and execution probe output. Digests normalize CRLF to LF.

- Native Rust compiles 1,623 of 1,632 expressions. Compilation does not resolve
  custom function bindings or establish runtime correctness.
- All nine failures use optional member syntax inside `has(current.?A10)` and
  related amplitude-field variants. The reference accepts their syntax but evaluating the equivalent
  expression also throws `has() invalid argument`. This is a pre-existing
  reference incompatibility, not evidence that their authored fallback works.
  Separately, valid optional access (`obj.?missing.orValue(0)`) returns 0 in both
  evaluators when Rust uses `Parser::new().enable_optional_syntax(true)` and
  `Context::resolve`. `Program::compile` uses the default-disabled setting.
  Both default and configured compile outcomes are recorded. These findings do
  not justify silently rewriting the rulepack in this spike.
- Same-type arithmetic, comparisons, nested list comprehensions, short circuiting
  and missing/present-null distinction pass representative execution probes.
- Mixed numeric arithmetic in both orders and double remainder fail natively.
  String `size('😀')` is 1 in the reference and 4 in Rust. List `join` is absent.
- Host bindings for mixed addition, floored modulo and rounding work in the
  actual Rust interpreter. Integer-plus-integer remains integer. The modulo
  zero-divisor error is preserved. The named mixed-add helper is a feasibility
  probe; automatic expression lowering is not implemented.
- Qlatt numeric, string, regex and HRG functions require host bindings. The
  [complete binding contract](builtins.md) distinguishes pure math, ECMAScript
  behavior, authored macros and transaction-dependent HRG operations. Regex
  fixtures exercise lookahead, captures, replacement and Unicode; passing a
  regex crate's tests would not establish Qlatt's ECMAScript contract.

## Why adopt it

The existing parser/interpreter supplies the common expression structure,
lexical scopes, comprehensions, short circuiting and typed values. The frontend
already exceeds the small arithmetic-only subset. A new narrow evaluator would
create another parser/error contract to maintain and would still need all the
Qlatt bindings. Named Rust host functions demonstrably bridge the numerical
boundary. The failures are explicit compatibility requirements, not a reason to
assume CEL implementations are interchangeable.

This decision does not assert that cel-rust is faster, fully conformant, or
ready to process a whole utterance. The experiment measures compatibility;
there is no throughput or real-time performance claim.

## Native integration work established by the spike

1. Preserve original expression/source IDs when lowering mixed numeric operators
   to typed host helpers; retain integer division, string/list addition and
   evaluation/error order. Do not replace every integer literal with a double.
   In 0.14.5 `objects.rs` dispatches arithmetic directly through value traits,
   before ordinary environment overload lookup, so registering `_+_` is not a
   demonstrated operator override. The tested named helper is the viable seam;
   implement AST lowering or contribute the operator extension upstream.
2. Resolve the `has(optional-member)` reference defect separately. Enable Rust's
   optional syntax in the parser as the spike does, matching the reference's
   environment configuration.
3. Register the numeric document tables and all bindings in builtins.md. For
   string/regex operations preserve ECMAScript semantics and CEL code-point
   size separately from UTF-16 substring indices. Implement join explicitly.
4. Keep macro/include expansion, ordered phases, atomic transactions, identity,
   diagnostic events and provenance in the host. The evaluator receives the
   transaction's views; it does not replace the HRG engine.
5. Before any production switch, compare complete realized frames and graph-rule
   outcomes with real contexts, including branch/error boundaries, normalization
   fixtures, provenance DAGs and source spans. Then measure compile/cache/runtime
   costs. This spike does not claim those integration checks have passed.

## Reproduction

From the repository root, with the package-lock dependencies installed and Rust
available (crate MSRV 1.86):

```powershell
node --loader ts-node/esm/transpile-only --experimental-specifier-resolution=node scripts/audit-cel-constructs.ts
node --loader ts-node/esm/transpile-only --experimental-specifier-resolution=node scripts/audit-cel-constructs.ts --check
npm.cmd exec vitest run test/audit-cel-constructs.test.ts
cargo test --locked --manifest-path investigations/cel-prototype-rust/Cargo.toml
cargo clippy --locked --manifest-path investigations/cel-prototype-rust/Cargo.toml -- -D warnings
```

The first command writes the three artifacts; `--check` verifies them without
rewriting them. Rust executes with `--release --locked`. A debug corpus run on
Windows overflowed the default process stack; release succeeded. This is an
observed integration constraint, not a stack-size recommendation. No dependency
or code is added to the production WASM workspace.

## Scope of the audit

The scanner follows executable YAML surfaces rather than searching strings for
function-looking text. It uses the production foreach/for_each_field expansion,
walks CEL ASTs, and parses quoted conditions passed to scan helpers. It scans
raw macro calls and their bodies, rather than duplicating every expanded macro
at every call site. Literal policy tables and regex recognizer patterns are data.
Source locations in normalized template arrays identify expanded indices, not
raw YAML line numbers. The matrix conservatively marks an operator unsupported
if Qlatt's required mixed-type behavior fails, even when its same-type probe
passes. Error parity compares error-versus-value, not diagnostic text/precedence.

This is a corpus construct audit plus bounded runtime probes, not exhaustive CEL
conformance. It does not run a Rust TTS frontend, render audio, or test every HRG
callback against live transactions. The handwritten builtin contract is checked
against both registration catalogs so new names cannot silently go undocumented.
