# Issue 316: compile frame CEL expressions

## Goal
Compile the frame-program and frame-rule CEL expressions to JavaScript closures once per rulepack, with values, errors, diagnostics and provenance unchanged (issue #316 Acceptance).

## State
Implemented on campaign/issue-316 from 9edcc6de; committed, not pushed, no PR.

- src/declarative-frontend/cel-compiler.ts compiles a checked cel-js AST (checked in a separate environment so the interpreter's ASTs are untouched) for: value, id, `.`, `[]`, `?:`, `&&`, `||`, `!`, unary `-`, `== != < <= > >= + - * / % in`, list and map literals, calls to the catalog's pure and context functions and `size`. Anything else returns null and is interpreted.
- rule-pack.ts builds `frameExpressionPlan(spec)` when a rulepack is compiled (recordDiagnostics): rule unit/when/set, program outputs, group start/totals, features, tail_frames. The plan has an info diagnostic (code CEL_EXPRESSION_PLAN) with the counts in its own Diagnostics.
- Counts: dectalk-english 769 compiled, 0 interpreted; qlatt-english and qlatt-beauty 0/0 (no frame programs). The inventory's 771 also counted program `unit` and `frame_ms`, which are not in the plan.
- Corpus compare before (9edcc6de) vs after (wiring commit; later commits touch no src): 11004 vs 11004 lines, 0 differing in every column (track, decisions, diagnostics, frames, messages, missing); the files are byte-identical; 3668 texts each for the three frontends (scratchpad i316/compare.txt).
- Tests: test/cel-compiler.test.ts (operator x run-time type matrix against cel-js, 16 tests), test/frame-expression-compile.test.ts (every compiled unit-feature evaluation compared live with the interpreter on 99 frame-gate phrases, covering all 110 unit-feature and tail_frames expressions; all 659 frame-machine expressions evaluated through both on up to 2500 recorded frame contexts). Mutations of the compiler (int==double, `!` on non-bool, `<` as `<=`) make them fail.
- Gates: frame gate 9 files, sweep gate 5 files, plus the two new tests and hrg-frame-program, hrg-lowering-intonation, hrg-parameter-scopes, voice-rule-fields, hrg-rule-engine-definitions: 21 files, 1284 tests passed. `npm run typecheck` clean. `npm run check` clean except a warning in scripts/frication-spectrum.ts that this branch does not touch.
- Timing (scripts/measure-frame-gate-time.ts, 919 phrases, before = git archive of 9edcc6de in scratchpad i316/before-tree), mean / median ms per phrase, rounds alternating:
  - r1 before 258.5/220.1, after 209.1/180.4
  - r2 before 289.0/251.1, after 217.1/189.0
  - r3 before 229.2/194.2, after 242.2/211.4 (reversed; other agents share the machine)
  - r4 before 226.8/194.3 (CPU 275.1), after 192.2/167.6 (CPU 243.7)
  - r5 before 217.5/188.2 (CPU 262.7), after 188.7/162.1 (CPU 240.4)
  - r6 before 217.4/187.7 (CPU 268.8), after 187.1/162.2 (CPU 234.2)
  Rounds 4-6: about 13% less wall time and 11% less CPU per phrase. Not profiled after the change, so where the rest of the time goes is not known.

## Decisions and why
- Compile when every node is supported, else interpret; decided once per rulepack and counted (supervisor's decision).
- Errors: inside a closure an error is a symbol sentinel (`&&`/`||` absorb it like cel-js); when an error leaves the closure the interpreter evaluates the expression again so the thrown error is cel-js's own text; if the interpreter returns a value instead, E_CEL_COMPILED_MISMATCH is thrown. On the feature surface that re-run calls the HRG helpers a second time on the error path only.
- Function arguments and list elements are evaluated last to first, as cel-js does, because context functions record reads.
- The plan's diagnostic is not written to utterance diagnostics: the corpus compare requires diagnostics/messages unchanged.
- Compiled evaluations still increment getCelEvalCount; the per-expression timing profile (setCelTimingEnabled) does not see compiled evaluations.

## Surprises
- cel-js types every unlisted variable dyn, so overloads are chosen at run time from debugTypeDeep(value).wrappedType; `==`/`!=` fall back to `===` when no overload matches.
- build.ps1 rewrites tracked public/worklets/*.wasm; restored with git checkout.
- `npm ci` wiped node_modules then failed EALLOWSCRIPTS preparing the @bacon/core git dependency: the user ~/.npmrc `allow-scripts` leaks into npm's nested install (npm/cli #9488, #9783). Reinstalled with `npm_config_userconfig=<scratch copy of ~/.npmrc without allow-scripts and token> npm ci`. ~/.npmrc is unchanged, so any `npm ci` with a git dependency on this machine hits the same failure.
- The `vi.mock` factory in frame-expression-compile.test.ts cannot read FRAME_FUNCTIONS (circular import while loading); the test sets it from its own import.

## Next step
None inside this issue; push/PR await the supervisor.
