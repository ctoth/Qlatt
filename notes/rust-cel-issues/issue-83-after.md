## Goal
A native binary or library that takes a track (or text) plus an experiment id and writes a WAV, with no WebAudio and no JavaScript, for each synthesizer. `docs/host-contract.md` already names "Rust + miniaudio" as the intended third host, defines the track-to-audio conformance boundary, and pins the automation and rendering models precisely enough to port. The CEL audit now establishes the compatibility work below; a production Rust evaluator and host remain to be delivered.

## Current state
- The DSP layer is already portable: every crate is plain Rust over `core::f32` with `#[repr(C)]` state and `extern "C"` entry points, no wasm-bindgen. Native linkability is tracked by the now-closed #84.
- Headless rendering already works in Node via `node-web-audio-api` running the real worklets and WASM (the plan in `plans/node-offline-runtime-render-plan.md` is done).
- Still needed: a Rust graph executor/scheduler integration, a production Rust CEL evaluator, and the frontend-independent conformance fixture set. Native primitive work #88 and the host-neutral scheduler extraction #87 are closed; their integration belongs to #89. `../bacon` validates documents but does not execute them; `investigations/cel-prototype-go` is a rule-engine spike, not a semantics host.

## Sequence
- [x] #84 Make DSP crates linkable natively (`rlib`)
- [ ] #85 Audit CEL dialect parity (cel-js vs cel-rust)
- [ ] #86 Extract a track-in / audio-out conformance fixture set
- [x] #87 Make the automation scheduler host-neutral and testable
- [x] #88 Port the five JavaScript-only primitives to Rust crates
- [ ] #89 Prototype a Rust native host for one experiment
- [ ] Native checked-rulepack frontend execution: #241 after the backend and #226; TypeScript supplies typed input graphs initially
- [ ] Later: native text transcription, dictionary and LTS integration; separate from checked-rulepack execution

Related: #34 (conversion constants a native host must read), #36 (PLSTEP policy), #47 (new CEL builtins widen the parity audit), #74 (packaging umbrella).

## Rust CEL delivery plan (2026-09-08)

Use cel-rust with explicit Qlatt compatibility bindings. #85's audit and the validation correction are local commits awaiting publication, not a completed native host.

- [ ] #238 Rust CEL: implement semantics evaluation with differential frame tests
- [ ] #239 Rust CEL: match Qlatt string, collection and ECMAScript regex builtins
- [ ] #240 Rust frontend: implement transaction-aware HRG CEL bindings
- [ ] #241 Rust frontend: execute checked rulepacks and prove frame/provenance parity
- [ ] #242 Native Rust: benchmark validated semantics and frontend execution before host adoption

Sequence: semantics differential parity first, then #89 baseline track-to-audio conformance. Frontend work follows the checked-artifact/attribute model in #226/#227, with native transcription kept separate. Benchmark the correct integrated candidate before proposing production host adoption. #86 remains the audio-fixture owner.
