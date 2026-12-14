
# 224: Document spans: position-preserving YAML load carried through compile into validator errors and explain output

## Problem
`docs/attribute-model.md` decision 8 carries where-provenance (Buneman, Khanna & Tan 2001) as a document span through every compile step. No such span exists. `src/yaml-loader.ts` parses with `js-yaml` `load`, which returns plain objects with no positions. `src/declarative-frontend/rule-pack.ts` tracks origin per file only (`MAP_ORIGINS`, `RULE_ORIGINS` hold a file label per rule and per map). A validator error names a key path; a provenance record names a rule id and a file. Neither can say which line a number came from, and after `extends`, `include`, and macro expansion nothing records which file's value won.

## Naming
A document span is `{ role, key path, line, column, end line, end column }` in one loaded YAML document. It is one of four coordinate systems that shared the word "span" until 2026-09-08; `docs/frontend-document-model.md` decision 9 fixes the four names (document span, source span, anchor, interval). #164 and #156 were reworded accordingly.

## Decision
1. Add the `yaml` package (eemeli) and parse with `parseDocument` plus `LineCounter`. `js-yaml` stays until golden output is byte-identical under the new parser for every bundled rulepack, experiment, and policy document, then is removed. Both parsers target YAML 1.2 core; any document whose value differs between them is fixed in the document, not papered over in the loader.
2. Spans live in a side index keyed by document role and key path, not on the parsed objects. Parsed documents stay plain objects, so `graphDigest` and replay digests are untouched.
3. Spans survive composition. After `extends` and `include`, the winning source's span is kept per key path. After macro expansion (`cel-macros.ts`), an expanded expression carries the call-site span with the macro body's span as its parent. `MAP_ORIGINS` and `RULE_ORIGINS` are replaced by the span index; a rule's origin is the span of its declaration.
4. Consumers. Every validator diagnostic carries the span of the offending node and prints it as `<path>:<line>:<col>`. The explain tool prints the span of the rule and of each cited literal that produced a value. Decision records do not gain a field; the explain tool joins decision id to span through the compile-time index, so record shape and digests are unchanged.
5. The checked rulepack of attribute-model decision 9 includes the span index, so a native host reports the same locations.

## Acceptance
- A loader test asserts line and column for a nested mapping key, a block-sequence element, and a flow-sequence element in a fixture document.
- `E_RULE_FIELD_UNKNOWN`, `E_PHONEME_UNKNOWN`, `E_CEL_INVALID`, and `E_POLICY_LITERAL_CRITICAL` messages include `<path>:<line>:<col>`; existing validator tests assert the suffix.
- A child frontend that overrides one policy value through `extends` reports the child's span for that key and the parent's span for an untouched sibling key.
- A rule expression that calls a macro reports the call-site span, with the macro body span reachable as its parent.
- `npm run explain -- "hello world" --why <id>` prints the span of the matched rule and of every cited literal in its value expression.
- `npm run test:golden` byte-identical; replay digests unchanged; `js-yaml` removed from `package.json`.

Related: #91 (stage provenance), #95 (explain tool), #99 (explainability docs). Reference: `docs/attribute-model.md` decision 8, `docs/frontend-document-model.md` decision 9. Effort: M.



# 226: Umbrella: the attribute model for the frontend rule engine and lowering

## Goal
Bring the frontend rule engine and lowering to the model the backend already uses: every value is an attribute on a typed item at some clock, defined once by a cited expression or kernel, computed on demand. The decisions, the rejected alternatives, the audit evidence, and the citation table are in `docs/attribute-model.md` (merged in #221). This umbrella sequences the work.

## Why
- Provenance for lowering and per-frame values (#91, #164) falls out of the model instead of being added stage by stage.
- The native frontend (#83, later item) becomes a data-driven engine over a checked rulepack, the Festival-to-Flite split.
- Rule conflicts and cycles become compile-time checks. The 2026-09-08 audit (`scripts/audit-rulepack-conflicts.ts`) found zero cycles and every conflict resolvable by disjoint conditions, declared priority, or an ordered chain.

## Sequence
- [ ] Checked rulepack compile with write-order and cycle checks (M)
- [ ] Frame items and a `frame` phase; lowering sub-steps as rules; DECtalk clock out of core (L)
- [ ] Declared folds and ordered composition per field (M)
- [ ] Generic accumulator in the evaluator; hand-placed provenance removed (M)
- [ ] Transitions as items (L, after Frame items)
- [ ] Native engine over the checked rulepack: #89 and the later frontend item in #83

## Not being built
Tabled Datalog, argumentation frameworks, SMT disjointness, contexts with lifting rules, causal or subjective-logic explanations. Reasons and evidence in `docs/attribute-model.md`. Reopen only with a rulepack that demonstrates the need.

Related: #74, #83, and the #46 children #207 and #214, which land as declarations in this model. #206 was closed by #220; its remaining rounding asymmetry is #225.

## Rust CEL delivery plan (2026-09-08)

The later native frontend is now bounded by #240 (transaction-aware CEL bindings) and #241 (checked-artifact/typed-graph-in, frames/explain-out). The latter depends on #227–#231 and preserves the compiler/native split and generic accumulator. It is not a direct port of the pre-attribute-model lowering implementation.

The independent backend semantics step is #238; #239 supplies pure frontend compatibility and #242 measures the completed native path. Native transcription remains a separate later #83 milestone.


## Cross-epic reconciliation (2026-09-08)

Two lanes proceed concurrently: resource/compiler contracts and frontend attribute migration (#141/#227-#231), and native backend semantics/conformance (#238/#86/#89). #89 consumes tracks and does not depend on the frontend migration.

Shared package/artifact contract: #248. The broader document/language proposals require explicit disposition under #249; this adopted attribute-model umbrella does not approve them by implication. #96 renders the resolved compiler representation rather than creating another resolver.

Full native graph-to-frame execution #241 waits for #227-#231. Therefore #228 cannot depend on #241 or #242 to meet its browser performance gate. Optimize a bounded evaluator/kernel component if needed, preserving the rule/provenance contract; do not add an imperative policy fallback.

Native text-to-graph remains a separate handoff/design task: #250.



# 227: Checked rulepack compile with write-order and cycle checks

Parent: #226 (`docs/attribute-model.md`, decision 9). Child scope only.

## Problem
Every host that loads a rulepack re-runs macro expansion, include and `extends` resolution, and the 3.8k-line validator, and the native frontend (#83) would have to port all of it. Rule-level conflict and circularity properties are not checked anywhere: two `set` writers whose conditions overlap on the same item are resolved by rule order inside a phase, silently.

## Decision
- A `rulepack compile` command (`scripts/compile-rulepack.ts`, wired as `npm run compile:rulepack`) emits one checked JSON document per bundled frontend: macros expanded, includes and `extends` resolved, validator passed, and every rule, predicate, and map value carrying its YAML source span (`rulepackMapOrigins` and `rulepackRuleOrigins` become spans, not just paths). Loading a checked document skips parsing and validation.
- The compiler adds two checks the validator lacks. (a) Two `set` effects on the same field whose selection conditions are not syntactically disjoint (different `type` or `phoneme` literals) and whose rules have no declared order fail with `E_RULE_WRITE_ORDER`. (b) A cross-item read of a field written in the same phase forms a dependency edge, and a cycle fails with `E_RULE_CYCLE`. Declared order is the existing phase rule list; the check reports where it is load-bearing.
- `scripts/audit-rulepack-conflicts.ts` becomes a report over the compiled form rather than a second parser.

## Acceptance
- Checked documents for qlatt-english, dectalk-english, and qlatt-beauty are produced deterministically (byte-identical on repeat) and the runtime loads them with identical golden output.
- Fixtures: an overlapping-set pair without order fails; the same pair with distinct `type` conditions passes; a two-rule same-phase cycle fails; the three real same-phase cross-item reads in qlatt-english (Hertz nucleus timing, nasal murmur targets, VCV coarticulation) pass.
- Spans survive macro expansion: a rule whose body came through a `functions:` macro reports the macro's declaring line.

Effort: M. Related: #85 (hosts consume the checked form), #89.

## Rust CEL delivery plan (2026-09-08)

Native consumer: #241, supported by #240. Preserve `docs/attribute-model.md` decision 9: emit a checked expression form with source spans, not raw unchecked CEL text requiring a second runtime DSL validator. The Rust consumer maps that checked form into the pinned cel-rust evaluation substrate.

Keep macro/include/inheritance resolution, static validation and source attribution compiler-owned. Preserve expression/source identity through any numeric compatibility lowering. #85 remains the dialect evidence; #238 owns the backend numeric semantics implementation. Coordinate this compiler output contract with the native consumer rather than creating a parallel artifact format.


## Cross-epic reconciliation (2026-09-08)

Coordinate the checked-artifact envelope with #248: format version, required kernel capabilities, package/source identities and relocation-stable document spans. #227 remains sole owner of frontend expression/schema compilation. A checked artifact still requires compatibility/envelope checks; 'skips validation' means no repeat source DSL parse, macro expansion or semantic compilation.

Expose one resolved representation and source map to #96; generated specs must describe the same inherited/overridden definitions execution consumes. #224 owns position-preserving source loading. Resolve proposed schema/function-feature changes under #249 before freezing affected native interfaces; do not implement unapproved proposals implicitly.

Do not assume the backend must consume a frontend artifact. #248 specifies backend document/resource delivery separately so #89 can proceed before #228-#231.



# 228: Frame items and a frame phase: lowering sub-steps as rules

Parent: #226 (`docs/attribute-model.md`, decisions 2 and 3). Delivery umbrella for Frame items and declarative frame rules.

## Authoritative groomed contract
This body and its linked delivery slices supersede the earlier staged implementation comment wherever they differ. All five slices are required to close this issue; the foundation alone does not satisfy the rule migration.

## Problem
Lowering already carries source provenance, but its imperative per-frame transformations do not consistently create their own value-producing writes and complete transformation ancestry. DECtalk controller policy also resides in core lowering.

## Decisions
- Represent every existing emitted event row as a typed Frame in `Frames`, associated with its Segment where applicable. Preserve segment starts, control boundaries, transition knots, F0 anchors, and silence edges; do not replace the current event schedule with uniform intervals.
- Distinguish control milliseconds (including initial silence), segment offsets/ratios, and affect-scaled output milliseconds. Emission retains seconds and stable equal-output-time ordering. Temporal anchors must agree with the control-time origin, including zero-duration and silence cases.
- Run ordinary cited scalar rules after finalize/speaker stamping/timeline preparation, with tags `frame_copy`, `transition`, `control_window`, `f0_sample`, and `affect`. Protect finalized Segment timing, anchors, and structure across separate engine invocations and indirect effects.
- Clock creation is a separate operation from value derivation. Current transactions share parents/citations across writes; use bounded value-producing transactions preserving actual intermediate dependencies, not one utterance-wide union of unrelated sources or copies of only final provenance ids.
- Frontend rules own selection, precedence, exclusions, clamps, and DECtalk controller policy. Shared CEL kernels provide cited mathematics and reusable preparation; moving a policy closure behind a builtin or renaming it is insufficient.
- Preserve clamp/fallback diagnostics, initial/final silence distinctions and control interactions, layered silence F0, and source ancestry.
- Performance measurements guide evaluator optimization, including WASM if necessary. There is no imperative frame-copy/policy fallback. Interpreter acceleration is follow-up work unless required for the delivery gate; coordinate existing #238-#242 rather than duplicating them.

## Delivery sequence
- [ ] #243: Frame foundation: preserve the event timeline and stamp Frame values
- [ ] #244: Frame rules: enforce finalized-clock isolation and migrate parameter copying
- [ ] #245: Frame rules: migrate transitions and control windows with explicit precedence
- [ ] #246: Frame F0: move sampling and DECtalk controller policy into rules
- [ ] #247: Frame affect: migrate projections, preserve diagnostics, and complete lowering deletion

## Final acceptance
- Exact synthesis-output compatibility for all three frontends: all fields, optional-field absence, parameter key order, timestamps and equal-time ordering. Only provenance identities are excluded from hashes. Corpus hashes, tone-association snapshots and existing golden/DECtalk/voice-quality/HRG gates remain unchanged.
- Every emitted parameter points to a latest Frame write with producer id, tag and citations. Representative chains prove actual source and intermediate transformation dependencies; `npm run explain -- "hello world" --stage rules` shows Frame subjects. Strict-citation checks pass.
- Frame rules cannot mutate the finalized segment clock, including through a separate engine call or indirect effects.
- Existing clamp/fallback diagnostics and meaningful payloads remain observable.
- No `dectalk` string remains in `lowering.ts`; review additionally confirms controller policy moved to dectalk-english rules. Replaced per-frame closures are deleted.
- Browser ordinary-execution median corpus-total text-to-track time is <=2x the pinned baseline for each frontend. Use the linguistic corpus at F0 110/transition 30 ms, fixed default speaker/affect, preloaded assets/WASM, one warm-up corpus pass and five measured passes on the same recorded machine/browser/build mode. Report tooling-enabled execution separately; also record Node timing, CEL counters, provenance/journal growth, and available heap metrics. The foundation slice owns the runnable harness and frozen baseline. Each slice records measurements; final closure requires the gate.

## Boundaries
No transition items (#231), fold redesign (#229), generic accumulator (#230), or native-host adoption is included. Coordinate checked compiler/schema work with #227 and profile roles with #207. Do not change frame schedule, numerical constants, output columns or public synthesis fields during this migration.

Related: #74, #91, #164. This is a multi-PR delivery umbrella; no fixed calendar estimate is a commitment.


## Cross-epic reconciliation (2026-09-08)

Dependency clarification: #241 requires completion of #228, so neither #241 nor its dependent #242 can be a prerequisite for this issue's <=2x browser gate. If required, optimize a bounded evaluator/kernel component (including Rust/WASM where suitable) without depending on the full native frontend. Reuse compatible components as they become available; no imperative policy fallback.



# 229: Declare folds and ordered composition per scalar field

Parent: #226 (`docs/attribute-model.md`, decisions 4 and 5). Child scope only.

## Problem
Multi-writer fields have no declared combining rule. The four scalar ops are commutative, so most contributions fold in any order, but nothing says which fields are folds, which are set-then-fold, and which are ordered chains. The 2026-09-08 audit found vowel F1 and F2 pass through reduction, rate undershoot, and coronal fronting as a chain of affine maps whose order is carried only by the position of rules inside the `formant` phase.

## Decision
- A relation's scalar declaration may state `fold: product | sum | max | min` with an optional `floor_field`, citing the kernel (Klatt 1976 product around the incompressible floor; van Santen 1994 sums of products; Fujisaki sum through filters). A rule contributing to a folded field uses the matching op; any other op on that field is a validation error.
- A scalar may instead declare `compose: [rule, rule, ...]`, the ordered chain of rules allowed to rewrite it, citing why order matters. Rules not in the list may not write it. Vowel F1 and F2 in qlatt-english declare `compose: [vowel_reduction, vowel_rate_undershoot, schwa_coronal_fronting, uw_coronal_fronting]`.
- `set` writers that are folds in disguise are converted, continuing #218: the audit script's remaining `set` writers of `duration` with self-referential values.

## Acceptance
- Validator rejects a wrong op on a folded field and a write to a composed field by a rule outside its chain.
- `duration` in all three frontends declared as a product fold with its floor; goldens byte-identical.
- Audit script reports zero multi-set fields in qlatt-english that are neither disjoint by condition nor declared `compose`.

Effort: M. Related: #218, #225.



# 230: Generic accumulator in the evaluator; remove hand-placed provenance

Parent: #226 (`docs/attribute-model.md`, decision 8). Child scope only.

## Problem
Provenance is recorded by hand: `provenance.add` calls in `tts-frontend.ts` and the stamping in the rule engine reconstruct, per write, the dependency the evaluator already knows. Every new stage must remember to do it (CLAUDE.md principle 1 exists because this is easy to forget), and the explain tool reads a second data structure rather than the evaluation itself.

## Decision
- `evaluateExpression` and the scalar resolver take one generic accumulator parameter (a small interface with `zero`, `unit`, `combine`, and `variable`) and return the accumulated value alongside the result. The reals accumulator returns nothing extra; the provenance accumulator returns the set of decision ids and rule ids read, which is exactly the parents list the stamper writes today. Citation: Green, Karvounarakis & Tannen 2007, in its smallest form.
- The rule engine's read-set tracking (`test/hrg-rule-engine-read-set.test.ts` pins its semantics) is reimplemented as the provenance accumulator; the hand-built parent lists are deleted once the two produce identical traces on the explain corpus.
- Where-provenance stays separate: YAML spans attach to values at compile time (compile child) and are not part of the accumulator.

## Acceptance
- `npm run explain -- "<phrase>" --format json` output identical before and after on the linguistic corpus, for all three frontends.
- `provenance.add` calls in the rule engine and lowering removed; remaining calls are in stages that are not yet rules (transcription, inventory).
- A unit test runs one rule under both accumulators and shows the reals result and the provenance parents agree with the pinned read-set behaviour.

Effort: M. Related: #91.



# 231: Transitions as items (Hertz 1991, 1992)

Parent: #226 (`docs/attribute-model.md`, decision 3). Child scope only. After the Frame-items child.

## Problem
Formant transitions are computed inside lowering as interpolation between adjacent segments, with their duration taken from `transition_ms` (restored by #219) or the Holmes table. Hertz 1991 shows transitions are durationally stable units while steady states stretch, and Hertz 1992 assigns nucleus duration as a whole and distributes it across phones with transitions fixed. Neither can be expressed while transitions are not items: the Hertz nucleus rule in `duration.yaml` reserves transition time by subtracting neighbour durations, which is the workaround.

## Decision
- A `Transition` item type in the Segment relation between each pair of adjacent non-silence segments, created by a structural rule in a `transitions` phase after `structural`, carrying `duration` (from the per-class policy, Stevens & House 1956) and the formant endpoints as features.
- Duration rules that today subtract neighbour durations (`hertz_nucleus_timing`) read the Transition items instead; the nucleus budget becomes a fold over the nucleus relation with transitions held fixed, citing Hertz 1992 p.1173.
- Lowering samples Transition items like any other item on the frame clock; the Holmes truncation logic (#164) becomes a rule on Transition items with a diagnostic.

## Acceptance
- Segment-only durations unchanged; goldens reviewed with `scripts/review-restored-rule-goldens.ts` (transition metrics may move, timing may not) and recorded in `docs/`.
- `hertz_nucleus_timing` no longer reads `tail.duration`; the audit script's same-phase cross-item reads for it drop to zero.
- #164's truncation diagnostic emitted from the Transition rule.

Effort: L. Related: #164, #207.



# 236: speak-server: cut the ~0.8 s fixed cost per utterance by keeping assets and config warm

## Problem
`scripts/speak-server.ts` renders each request from scratch. Measured on 2026-09-09 with the server already running: "OK." 0.86 s, "Hello world." 1.25 s, a 44-character sentence 1.81 s. Roughly 0.8 s of every request is fixed cost independent of text length, which is what makes the NVDA voice feel sluggish; server startup is a separate 2.9 s paid once.

## Evidence
- `scripts/rendering/backends/node-runtime.ts` `render()`: per request it calls `loadExperimentConfig`, `createNodeRuntimeAssetLoader` (reads and compiles every worklet module and WASM), creates an `OfflineAudioContext`, and builds the runtime graph. None of that depends on the text.
- Timing script: the harness in hosts/nvda/test_protocol.py, or the inline timing in the PR that filed this issue.

## Decision
- The server keeps one warm `assetLoader` and experiment config per `(experimentId, frontendId, sampleRate)` and reuses them across requests; only the `OfflineAudioContext`, runtime graph, and interpreter are per request. A `scripts/measure-speak-latency.ts` script reports startup, fixed, and per-second-of-audio cost so the split is visible in the PR.
- Target: "OK." under 150 ms with a warm server on this machine; the sentence under 400 ms. If the graph build itself dominates after caching, the next step is reusing the runtime and clearing state between utterances, not streaming.
- Streaming (feeding PCM before the render finishes) is a separate issue; it needs an online rendering path and is not what the measurements point at.

## Acceptance
- `measure-speak-latency.ts` output in the PR for the three phrases above, before and after.
- `test/speak-server.test.ts` unchanged and passing; a second speak request in the same test must not be slower than the first.

Effort: S. Related: #234, the NVDA driver follow-ups issue.



# 237: NVDA driver: one render per utterance with index markers, character mode, breaks, slider curves

## Problem
The NVDA driver in `hosts/nvda` speaks (first live load 2026-09-09, NVDA 2025.3.2) but is rough. The reported symptoms are "sluggish" (latency, tracked separately) and "weird". The mechanisms in the driver that produce audible weirdness, independent of the synthesizer's own voice quality:

1. Every NVDA text chunk becomes its own render with its own 20 ms lead and 50 ms tail silence and its own phrase-level prosody, so a screen-reader utterance like "Settings dialog, list, item 3 of 12" is spoken as several disconnected phrases with gaps and a declination reset at each `IndexCommand`.
2. `CharacterModeCommand` is ignored, so spelled text is read as words.
3. Rate maps to `2 ** ((slider - 50) / 50)` and pitch to one octave around 110 Hz; neither mapping has been listened to at the extremes.
4. `BreakCommand` becomes a comma.

## Decision
- The driver sends the whole sequence between speech starts as one utterance and passes index positions as character offsets; the server returns `index` markers at the sample of the first frame whose source span starts at or after each offset, alongside word markers. `IndexCommand` handling in `speak()` then raises `synthIndexReached` from marker positions during playback (`WavePlayer.feed(..., onDone=...)` per marker segment), not from chunk boundaries. Lead and tail padding move behind a request flag the driver sets to 0 for all but the first and last chunk.
- `CharacterModeCommand(True)` wraps the affected text so the frontend spells it (the normalization rulepack's letter-name path from `spelling_mode_letter_names`).
- Rate and pitch mappings are listened to at 0, 25, 75, 100 and adjusted; the chosen curves are cited or labelled engineering estimates in the driver.
- `BreakCommand(time)` becomes a silence of that length in the request, not punctuation.

## Acceptance
- One NVDA utterance with three indexes produces one render and three `synthIndexReached` notifications at increasing times, verified by a unit test of the marker-to-index mapping in `test/speak-server.test.ts` and by the log in a live session.
- Spelling in NVDA reads letter names.
- README status updated after a second live session.

Effort: M. Related: #234, the latency issue.



# 243: Frame foundation: preserve the event timeline and stamp Frame values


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



# 244: Frame rules: enforce finalized-clock isolation and migrate parameter copying


## Shared delivery contract
Parent: #228; design: `docs/attribute-model.md`, decisions 2 and 3.
Preserve synthesis output for qlatt-english, qlatt-beauty, and dectalk-english at every slice. Compare every synthesis field, field absence, parameter insertion order, and stable equal-time row ordering; exclude only provenance identities. Keep corpus hashes, tone-association snapshots, `npm run test:golden`, DECtalk, voice-quality, and relevant HRG lowering regressions unchanged. Build required WASM in the candidate checkout before the full test gate.
Every new rule needs citations and effect tags. Preserve diagnostics and dependency ancestry. Coordinate compiled expression/schema surfaces with #227; do not introduce an alternate DSL. Each slice records cost against the baseline from the first slice. Performance does not authorize an imperative policy fallback.

Depends on #243.

## Scope and decisions
Add `frame` execution after finalize, speaker stamping, and Frame timeline preparation. Migrate Segment parameter copying and silence handling into ordinary cited scalar rules tagged `frame_copy`.
- Enforce frame-phase selection and effect restrictions at validation and runtime. Frame rules may write permitted Frame values, but cannot modify Segment timing, anchors, structure, or frozen clock metadata through indirect effects.
- A separate `runGraphRuleEngine` call currently resets `timingFinalized`; retain explicit finalized-clock protection across the call boundary rather than relying on that local boolean.
- Preserve optional-column absence. If per-effect guards are needed, add them with normal strict CEL validation and source dependencies; do not fill missing fields with zero.
- Preserve distinct initial/final silence resources, initial first-Segment boundary and control-window behavior, and provenance. Layered silence F0 is retained until its migration in the F0 slice.
- Introduce builtins only when used, with catalog, runtime binding, validation, and citations together. No speculative unbound catalog entries.

## Acceptance
- Actual rules produce copied frame values and explain output contains Frame rule subjects.
- Malicious/invalid frame rules attempting direct or indirect clock/Segment/structure mutation fail with specific diagnostics, including execution in a separate engine invocation.
- Missing values remain absent; initial and final silence behavior and source ancestry match controls.
- Inherited single-parse/schema tests run in fresh processes; compatibility and measurement contracts pass.



# 245: Frame rules: migrate transitions and control windows with explicit precedence


## Shared delivery contract
Parent: #228; design: `docs/attribute-model.md`, decisions 2 and 3.
Preserve synthesis output for qlatt-english, qlatt-beauty, and dectalk-english at every slice. Compare every synthesis field, field absence, parameter insertion order, and stable equal-time row ordering; exclude only provenance identities. Keep corpus hashes, tone-association snapshots, `npm run test:golden`, DECtalk, voice-quality, and relevant HRG lowering regressions unchanged. Build required WASM in the candidate checkout before the full test gate.
Every new rule needs citations and effect tags. Preserve diagnostics and dependency ancestry. Coordinate compiled expression/schema surfaces with #227; do not introduce an alternate DSL. Each slice records cost against the baseline from the first slice. Performance does not authorize an imperative policy fallback.

Depends on #244.

## Scope and decisions
Replace transition/Holmes sampling and control-window per-frame closures with cited rules tagged `transition` and `control_window`.
- Retain reusable preparation of cross-Segment geometry/windows as cited kernels with source dependencies. Frame rules own selection, ordered overrides, static-field supersession, and window application policy.
- Mathematical sampling/interpolation may be CEL kernels; do not wrap the entire old policy closure and call that declarative migration.
- Preserve current transition ordering, interpolation arithmetic, endpoint epsilons, Holmes overrides, and ordered window operations. `unset` must remove the field, not become zero/null in emitted params.
- Resolved preparation data has declared types and provenance to contributing source writes. Sample results track the frame offset and all contributing curve/window values.
- Preserve initial-silence control-window interactions established by the preceding slice.

## Acceptance
- Focused fixtures cover overlapping windows, add/mul/set/unset, exact boundaries, superseded static fields, linear endpoints, Holmes precedence, and cross-Segment targets.
- Traces explain both the pre-override value and the applied transformation with appropriate citations.
- Replaced closures are deleted once parity passes; all three frontend output and cost checks are recorded.



# 246: Frame F0: move sampling and DECtalk controller policy into rules


## Shared delivery contract
Parent: #228; design: `docs/attribute-model.md`, decisions 2 and 3.
Preserve synthesis output for qlatt-english, qlatt-beauty, and dectalk-english at every slice. Compare every synthesis field, field absence, parameter insertion order, and stable equal-time row ordering; exclude only provenance identities. Keep corpus hashes, tone-association snapshots, `npm run test:golden`, DECtalk, voice-quality, and relevant HRG lowering regressions unchanged. Build required WASM in the candidate checkout before the full test gate.
Every new rule needs citations and effect tags. Preserve diagnostics and dependency ancestry. Coordinate compiled expression/schema surfaces with #227; do not introduce an alternate DSL. Each slice records cost against the baseline from the first slice. Performance does not authorize an imperative policy fallback.

Depends on #245.

## Scope and decisions
Migrate point/layered F0 frame sampling to `f0_sample` rules and DECtalk controller-clock projection to dectalk-english-owned rules executed after finalize and before sampling.
- DECtalk rules own layer/command eligibility, terminal-silence exclusion, controller duration accounting, and rounding policy. Shared kernels provide mathematical operations/filtering; renaming a DECtalk-specific branch is not removal of policy from core.
- Preserve separate command/control/output time units, controller prefix sums, fallback anchoring, frame-period arithmetic, and the filter ABI. No crate behavior changes are required by this migration.
- Preserve point interpolation versus step selection, existing no-contour behavior, unvoiced/silence zeroing for point F0, and layered F0 on silence edges.
- Render layered contours once per utterance/effective input version. Cache identity includes all effective command/model inputs; no stale results across utterances or changed inputs. Dependencies include contributing commands, anchors, and policy.
- Coordinate with #207's profile-role ownership rather than introducing duplicate policy knobs.

## Acceptance
- Point, layered, voiced/unvoiced, silence-edge, and timing-offset fixtures preserve values and ancestry.
- DECtalk `cake`/`the` plus corpus controls prove command timing and F0 parity; test terminal-silence exclusion and controller duration accounting directly.
- Changed commands/policy cannot reuse stale contour results.
- No `dectalk` string remains in `lowering.ts`, and a source review confirms controller selection/exclusions/rounding policy actually belongs to the frontend rules.
- Delete replaced projection/sampling policy paths; compatibility and cost reports pass.



# 247: Frame affect: migrate projections, preserve diagnostics, and complete lowering deletion


## Shared delivery contract
Parent: #228; design: `docs/attribute-model.md`, decisions 2 and 3.
Preserve synthesis output for qlatt-english, qlatt-beauty, and dectalk-english at every slice. Compare every synthesis field, field absence, parameter insertion order, and stable equal-time row ordering; exclude only provenance identities. Keep corpus hashes, tone-association snapshots, `npm run test:golden`, DECtalk, voice-quality, and relevant HRG lowering regressions unchanged. Build required WASM in the candidate checkout before the full test gate.
Every new rule needs citations and effect tags. Preserve diagnostics and dependency ancestry. Coordinate compiled expression/schema surfaces with #227; do not introduce an alternate DSL. Each slice records cost against the baseline from the first slice. Performance does not authorize an imperative policy fallback.

Depends on #246.

## Scope and decisions
Migrate affect projections to cited `affect` rules, retaining ordered F0 variance/scale, Rd projection, parameter add/scale, and floors. Remove remaining replaced per-frame policy closures; lowering builds the timeline and emits Frame rows using cited reusable preparation/sampling kernels.
- Rules own effect selection and ordered composition. Kernels may implement cited mathematics, but cannot hide the old affect policy wholesale.
- Preserve existing clamp/fallback diagnostic codes and material payloads, including requested/clamped values, and missing-producer errors. CEL `max()` alone is not sufficient when the current clamp emits a diagnostic.
- Provenance must retain the input value, winning affect directive, and actual projection/clamp; preserve direct local-to-global affect ancestry required by `test/input.test.ts`.
- Keep all numerical floors/epsilons unchanged, with source citations or explicit engineering-estimate labels. Preserve neutral-input behavior and optional parameter absence.
- Complete the browser <=2x gate defined by the foundation slice. If optimization is required, optimize evaluator execution, potentially WASM, while preserving the rule/provenance contract. Do not retain imperative frame-copy or other policy as a performance escape. Reuse/coordinate #238-#242 where applicable rather than opening a duplicate interpreter project speculatively.

## Acceptance
- Neutral, non-neutral, overlapping local/global affect, F0 variance, Rd and clamp fixtures pass with exact output and meaningful diagnostic/ancestry assertions.
- Every emitted parameter's latest Frame write has producer id, tag and citations; representative queries reach complete source chains. Explain output shows Frame subjects and strict citations pass for the acceptance phrase set.
- All replaced per-frame policy paths are removed; reusable core kernels contain no synthesizer-owned policy.
- Full all-frontend compatibility gates pass without regenerated acceptance snapshots; final browser median ratios are <=2x per frontend. Publish baseline/candidate timings and memory/provenance growth.
- #228 remains open until this complete contract, including any required evaluator optimization, is met.


## Cross-epic reconciliation (2026-09-08)

Do not introduce a dependency cycle through native work: #241 and #242 follow #228. Any acceleration required for this issue's browser gate must be bounded evaluator/kernel work deliverable before the full native frontend. The <=2x gate and declarative/provenance contract remain unchanged.



# 249: Design disposition: reconcile frontend document, overlay and language-package proposals

Parents: #74 and #226. Related shared contract: #248.

## Problem
`docs/attribute-model.md` is adopted; `docs/frontend-document-model.md` and `docs/language-package.md` explicitly remain proposals. #141 adopts a bounded resource-resolver subset, but schema-as-data, function features, generic references, overlay behavior and language ownership are not all separately assigned or approved. Physical extraction could otherwise harden a provisional voice/language split.

## Scope
Read the proposals against current source and #141/#227/#229/#230/#228, #172 and #46's children. Produce a decision matrix for schema-as-data, derived function features, generic foreign-key references, compile-time versus request-time overlays, and language/variety/voice ownership. Identify which parts are already adopted, which are implementation work under existing issues, and which require Q's decision.

## Required analysis
- Recommend a concrete schema/compiler ownership boundary; do not create a competing runtime validator or language-specific compiler.
- Specify how request-time overlays preserve immutability of loaded documents while producing utterance-local values, ordered composition and source ancestry. Do not equate every operation to a commutative fold.
- Recommend the minimal language/voice boundary before #82 extraction. Preserve DECtalk fidelity replacements and explain the existing shared stress-policy exception. Multilingual implementation is not a packaging prerequisite.
- Trace resource-role and inventory-schema differences across the two proposals and #141. Map each adopted change to exactly one implementation owner; identify effects on the native HRG binding catalog without requiring a port of speech helpers that will be deleted.

## Acceptance
- Checked-in decision matrix and dependency map with source evidence, explicit recommendations, compatibility controls, and bounded implementation scopes.
- Obtain Q's disposition on remaining material choices before marking them adopted or publishing implementation issues that depend on them. Filing this audit does not approve either proposal wholesale.
- After disposition, update document status and affected existing issue contracts consistently; only file missing bounded implementation work.
- Final #82 ownership/layout depends on the relevant ownership decisions, not completion of Mandarin/Esperanto/Klingon/Vietnamese or the entire frontend redesign.

Non-goals: implement schemas, language packages, overlays, or native bindings; rewrite the adopted attribute model; create another umbrella.

