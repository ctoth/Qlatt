# Issue 238: Rust CEL semantics evaluator

## Goal

Implement GitHub issue #238: a reusable Rust semantics evaluator (realized-parameter
evaluation from `semantics.yaml`) that matches the TypeScript evaluator, with a
differential harness over every experiment under `public/experiments`. First consumer
is the native host (#89). Graph execution and audio scheduling are out of scope.
Done = crate + differential script + automated test, committed on branch
`issue-238-rust-cel-semantics`. Not included: push, PR, merge.

## State

- Worktree created from origin/master.
- Spike 686556bf cherry-picked cleanly (auto-merged docs/host-contract.md).
- Read: #238, #89, #83, report.md, builtins.md, spike main.rs, cel-evaluator.ts,
  register-builtins.ts, topological-evaluator.ts, builtin-functions.ts,
  evaluator-factory.ts, host-contract section 4.

- Validation fix b0a8e04a: origin/master does NOT contain an equivalent. Master's
  `validateExpressionSyntax` (src/declarative-frontend/cel-expressions.ts) still only
  type-checks when `options.variables` is given and only rejects "Unknown variable".
  Verified: the fix's test file fails 15 cases against master's cel-expressions.ts.
  Cherry-picked with conflicts: formant.yaml kept master's line (master already replaced
  `has(current.?{field})` with `get(current, '{field}', 0)`); cel-expressions.ts keeps
  master's cached `checkEnvironment` and adds a cached all-dynamic environment for the
  no-variables case, returning every check error. Bundled rulepack schema,
  single-parse, validation-gap, normalization and CEL test files pass (131/132; the
  one failure is the spike's builtins.md missing catalog names added since September).
- node_modules: `npm ci` fails in this worktree (git dependency preparation rejects the
  user-level `allow-scripts` npmrc entry: EALLOWSCRIPTS). Junctioned node_modules to
  C:/Users/Q/code/Qlatt-issue-243/node_modules, whose package-lock.json is identical.

- Committed: spike cherry-pick, validation fix cherry-pick, builtins.md gains
  count_back_pred/count_ahead_pred/look_ahead_where/params_of/number_phonemes (the
  spike's audit test failed on catalog names added to master since September).

- TDD red state (crate with plain cel-rust, no dialect lowering, no builtins):
  crates/qlatt-semantics/tests/dialect.rs 11 of 19 fail: mixed operands, integer vs
  context division, double remainder, round ties, floored mod, invalid-input messages,
  numeric builtins, amplitude builtins/domain, realized values (F0 * 2),
  logical operand with failed left and non-bool right (cel-rust returned the left
  UnknownVariable; cel-js reports the right operand's type). Passing already:
  cycles, order, missing fields, mixed comparisons, string concat, shadowing, ranges,
  parse errors. Every expected value came from probing the TS evaluator.

## Decisions and why

- Crate `crates/qlatt-semantics` (rlib only, so scripts/build-wasm.ts, which selects
  cdylib targets, never builds it for wasm). Added to the root workspace; CI's
  `native` job runs `cargo test --workspace`, so the Rust differential test runs there.
- Differential wiring: a TS script writes a committed fixture (prepared documents plus
  TS reference results per experiment); a Rust integration test compares against it;
  a vitest test regenerates the reference in memory and fails when the committed
  fixture is stale. Both run in CI with no extra job.
- Reference evaluation context (verified in src/klatt-interpreter.ts and
  topological-evaluator.ts): values = param defaults, then the frame context
  (constants + defaults + sampleRate + frame params); CEL sees `{...values,
  ...constants}`, so a constant shadows a param/realized value of the same name.
  A failed rule leaves the prior value in `values` and records `{name, error}`.

- Rust consumes the *prepared* semantics document (inheritance resolved, formantBanks
  and realize_each expanded) as JSON. #89/#83 say: no Rust inheritance resolver or macro
  compiler; TypeScript preparation at build time is compatible with no-JS execution.
- Amplitude tables/domains are loaded from the owning document (host-contract §4),
  not hardcoded; TS hardcodes them in builtin-functions.ts but
  test/builtin-functions-constants.test.ts pins them equal to klatt80-baseline's.

- Rust ordering replicates `toposort@2.0.2` (node_modules/toposort/index.js) plus
  topological-evaluator.ts's unshift of edge-less rules, exactly, because a rule that
  reads a name which is both a param and a realized rule without declaring the dep
  sees whichever value the order gives it. serde_json `preserve_order` keeps JSON key
  order equal to JS `Object.keys`.
- Arithmetic `+ - * / %` lowered to `@qlatt_*` helpers (cel-rust resolves these
  operators natively and bypasses registered overloads). `a || b` / `a && b` lowered
  to `a || @qlatt_logical_operand(b)`: cel-js (lib/operators.js 750-782) absorbs a
  left error/non-bool when the right is the absorbing bool, but rejects a non-bool
  right; cel-rust's native `||` otherwise returns the left error for a non-bool right.
- Error parity contract: error kind exact for every error; message exact for
  Qlatt-owned builtin errors (`<fn> expected finite numeric argument at index N`,
  `mod(a, b): zero divisor`). cel-js and cel-rust engine messages differ in wording, so
  engine errors compare by kind (unknown_variable, no_such_key, division_by_zero,
  modulo_by_zero, integer_overflow, no_such_overload, no_matching_overload) with raw
  messages retained. "unclassified" never matches.
- Static type checking stays preparation-owned: prepareExperimentConfig runs cel-js
  `check()` via `references()`, so prepared documents contain no statically ill-typed
  expression. cel-rust 0.14.5 has no checker. Rust load rejects what it needs to
  execute: parse errors, dependency cycles, malformed rules, invalid amplitude domain.
- stevens91 is rejected by TypeScript preparation on master (E_SEMANTICS_REFERENCE,
  fricA7 reads A7; pinned by test/prepare-experiment-config.test.ts:36). No prepared
  document exists for it; the report names it with that reason.
- klsyn88 is standalone, calls dbToLinear/dbToLinearKlsyn, and carries none of the
  amplitude-domain constants that host-contract §4 says must come from the owning
  document (TS hardcodes them in builtin-functions.ts). Added them (klatt80-baseline
  values, cited) to klsyn88/semantics.yaml; test/builtin-functions-constants.test.ts
  now checks klatt80-baseline, klsyn88 and qlatt-beauty against the builtins.
- Ordering operators `< <= > >=` lowered to helpers with ECMAScript relational
  semantics (cel-js lib/overloads.js binds them to `a < b`): NaN false, exact
  int/double, UTF-16 string order. Found by the corpus differential: every
  experiment's NaN-input frame failed under cel-rust's native comparison.
- Tolerances: exact for everything except rules calling pow/exp/log/dbToLinear/
  resonatorMagnitudeDb or reading such a rule: 1e-12 abs + 1e-12 rel. Measured max
  relative difference 3.8e-15 (Windows, rustc 1.98.1, Node 22.18.0). Justification
  in crates/qlatt-semantics/tests/fixtures/differential/README.md.

## Surprises

- Cherry-picked spike stubs (scripts/audit-cel-constructs.ts, its test) lacked
  `references`, which master added to CelEvaluator: typecheck failed; fixed.

- TS `registerFunction` registers variadic builtins (dbToLinear, min, max, pow, sqrt,
  exp, abs, log, proximity, dbToLinearKlsyn) at arities 1 and 2 only; `pow(x)` with one
  arg calls with y undefined -> requireNumericArg error. Fixed-arity: floor, ceil, round
  (1), mod (2), resonatorMagnitudeDb (4).

## Next step

- Differential harness done: all 8 preparable experiments plus dialect probes match
  with 0 mismatches; stevens91 listed as rejected by preparation; invalid-document
  cases pass. Remaining: crate-level doc comment in lib.rs, commit, final report.
