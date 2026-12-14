
## Shared delivery contract
Parent: #228; design: `docs/attribute-model.md`, decisions 2 and 3.
Preserve synthesis output for qlatt-english, qlatt-beauty, and dectalk-english at every slice. Compare every synthesis field, field absence, parameter insertion order, and stable equal-time row ordering; exclude only provenance identities. Keep corpus hashes, tone-association snapshots, `npm run test:golden`, DECtalk, voice-quality, and relevant HRG lowering regressions unchanged. Build required WASM in the candidate checkout before the full test gate.
Every new rule needs citations and effect tags. Preserve diagnostics and dependency ancestry. Coordinate compiled expression/schema surfaces with #227; do not introduce an alternate DSL. Each slice records cost against the baseline from the first slice. Performance does not authorize an imperative policy fallback.

First delivery slice; establish the baseline before behavior migration.

## Problem and scope
`lowerToFrames` emits event-driven rows and uses separate control and affect-scaled output clocks. Establish typed `frame` items in `Frames`, a Segment association, temporal anchors, and an emitter without changing the schedule. This is an intermediate foundation, not completion of #228's declarative migration.

## Contract
- One Frame per currently emitted row, including initial/final silence, control boundaries, transition knots, and F0 anchors. Do not substitute a uniform sampling interval.
- Distinguish control time in milliseconds (including initial silence), segment offset/ratio, and output time in milliseconds; emit `KlattFrame.time` in seconds. Preserve stable insertion order at equal output times. Anchors must resolve consistently with the chosen control-time origin; handle zero-duration segments and silence explicitly without dividing by zero or relying on unresolved START/END times.
- Declare runtime and all three inherited YAML schemas consistently. Navigation through `current.segment` must track association and source-feature dependencies; avoid a stored string feature shadowing that view.
- Separate clock creation from value-producing transactions. Current transaction parents and citations are transaction-wide; do not use one utterance-wide value transaction that attributes every field to every source. Stamp intermediate transformations with their actual inputs, cited producer and tag, using bounded transactions. Final provenance-map copying is insufficient.
- Emit synthesis rows from Frame items, retaining the current public shape. `provenanceByFrame` points to the Frame write; provenance queries retain source ancestry.
- Add reusable baseline/hash and measurement scripts. Capture exact baseline commit and fixture/configuration digests before migration; hash all synthesis fields with only provenance removed.

## Measurement protocol
Use `test/phrase-sets/linguistic.json`, all three frontends, base F0 110 and transition 30 ms, fixed default speaker/affect settings. Record browser version, machine, build mode, and commit. In the browser, preload assets/WASM, run one complete warm-up corpus pass, then five measured passes. Report per-frontend corpus-total text-to-track latency for each pass and their median; run ordinary and tooling-enabled execution separately. The final ordinary-execution median must be <=2x baseline for each frontend on the same machine/browser/configuration. Also report Node corpus timings, CEL counters, decisions, journal size, and available heap measurements (mark unavailable metrics explicitly). These repetition counts are engineering benchmark choices.

## Acceptance
- Baseline artifacts and runnable browser/Node measurement procedures exist, with recorded results before and after this slice.
- Exact output gates pass; targeted fixtures cover coincident times, zero-duration segments, initial-silence offsets, final reset, and affect-scaled timing.
- Every emitted parameter resolves to its Frame write and cited source ancestry; representative transition and affect chains include intermediate transformations without unrelated utterance-wide parents.
- Frame relation/anchor/navigation behavior and all bundled schemas validate.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Open PR #256 already implements this foundation; review its exact candidate against the full existing contract instead of starting another branch. Reconcile docs/attribute-model.md's older periodic-Frame wording with the adopted event-row schedule. Foundation completion does not close #228 or replace #244-#247.
