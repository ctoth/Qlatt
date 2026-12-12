## Problem
No Rust graph executor exists; the only implementation is 965 lines of WebAudio-typed TypeScript that a native host cannot reuse. The runtime has partial host injection (`audioWorkletNodeCtor`, `assetLoader`, duck-typed AudioParam) but stops at "another WebAudio implementation", not "no WebAudio".

## Evidence
- `src/klatt-runtime.ts:155,185-197,205-212,329,359-365,591-631,767-832`; `docs/host-contract.md` section 1; `../bacon` is TypeScript-only validation.

## Acceptance criteria
- A `crates/qlatt-host` binary: track JSON plus experiment id in, WAV out.
- Implements host-contract section 5 automation and section 6 rendering (128-sample quantum, k-rate params, unity fan-in summing, no hidden latency, explicit seeds).
- Passes the conformance fixture set for `klatt80-baseline`.
- Depends on the rlib, CEL parity, fixture, and JS-primitive issues.

Effort: L.

## Rust CEL delivery plan (2026-09-08)

The Rust CEL decision is now pinned by #85: use cel-rust plus Qlatt compatibility bindings. Depend on #238 for the reusable semantics evaluator and its experiment-wide differential tests; do not implement another evaluator inside qlatt-host.

Existing dependencies remain #84, #86, #87 and #88. This issue owns the graph/scheduler/render integration and klatt80-baseline track-to-WAV conformance. Frontend execution is #241; performance/adoption assessment is #242. A successful native parse is not sufficient semantics acceptance.
