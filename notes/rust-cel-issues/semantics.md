## Problem
#85's pinned spike establishes a viable cel-rust foundation, but it is not a native semantics evaluator. Every realized parameter needs Qlatt's numeric dialect, document-owned builtins and dependency ordering before #89 can render a track correctly.

## Decision and scope
- Implement a reusable Rust semantics module using `cel = 0.14.5` with a committed lockfile, shared by the native host. Use the existing evaluator rather than writing a second narrow evaluator.
- Match `src/semantics/cel-evaluator.ts`, `register-builtins.ts`, `topological-evaluator.ts`, and host-contract section 4: parameters/defaults/constants/sampleRate, frame overrides, dependencies, realized-value references and passthrough values.
- Keep context numbers as binary64; retain CEL integer literals and integer division. Lower mixed numeric operations to typed compatibility helpers while preserving integer arithmetic, string/list addition, short circuiting and error order. Do not globally convert integer literals to doubles. Arithmetic in the pinned Rust interpreter bypasses ordinary function-overload registration; named helpers were demonstrated by the spike.
- Enable optional syntax where CEL source is compiled. Retain original expression identity and source information through adaptation.
- Register numeric functions using the owning semantics document's amplitude tables and domains, including dbToLinear, dbToLinearKlsyn, proximity and resonatorMagnitudeDb. Preserve finite-input checks, rounding, truncating `%`, floored `mod`, zero-divisor errors, and diagnostic behavior.
- This issue owns realized parameter evaluation and its differential harness. Graph execution/audio scheduling remain #89/#87; frontend string/regex and HRG execution are separate follow-ups.

## Acceptance
- TDD regressions fail before each implemented compatibility behavior and pass afterward. Cover both mixed operand orders, integer-only division, double remainder, rounding ties, signed/zero modulo, invalid inputs, missing fields, dead branches and dependency cycles.
- A reusable script produces TypeScript reference cases and compares Rust realized values for every semantics.yaml experiment, including inheritance, defaults, overrides, branch boundaries and invalid documents. Every experiment is named in the report; no silent skips.
- Discrete results/errors match exactly. Numerical comparisons use explicit per-operation tolerances justified in the fixture contract, with raw values retained; no blanket tolerance hides a dialect mismatch.
- The corpus comparison runs in automated tests and identifies experiment, expression, frame and source for each mismatch. Runtime errors/clamps/defaults retain the host contract's diagnostics and source attribution.
- Native host consumption requires no JavaScript runtime. Document the API and reproduction commands.

## Dependencies and evidence
Parent #83; follows publication of #85's spike and the load-time validation correction discovered by it. Blocks #89's semantics integration. Reference source is the merged TypeScript implementation, not the pre-fix malformed fallback.
Local evidence awaiting publication: spike `686556bf` on `spike/issue-85-rust-cel`; validation fix `b0a8e04a` on `fix/cel-load-validation`. Artifact paths: `investigations/cel-prototype-rust/{README.md,report.md,builtins.md,input.json,results.json}`.

Effort: L, bounded to semantics and differential tests.
