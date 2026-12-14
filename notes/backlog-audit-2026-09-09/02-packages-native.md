
# 74: Umbrella: split each synthesizer into its own installable package

## Goal
Each synthesizer becomes an independently installable package over a shared core. The DECtalk convergence mission in `goal.md` requires that `qlatt-beauty` and `dectalk-english` cannot pollute each other; a package boundary is how that is enforced rather than promised.

## What a synthesizer is
Five components, with no file tying them together today:
1. **Experiment (backend)**: `public/experiments/<id>/` with `registry.yaml`, `graph.yaml`, `semantics.yaml`, optional `tests.yaml` and `reference/`. Children `extends` a parent: semantics and registry merge child-over-parent, graph replaces.
2. **Frontend rulepack**: `public/rules/frontends/<id>/`. Its only contract with the experiment is `output.lowering.columns`, the frame-param names it emits. Nothing validates those against the experiment's `params`.
3. **Voices**: `dectalk-english` owns `speakers/` and its source contour inside the frontend; `qlatt-english` and `qlatt-beauty` read shared `public/rules/policy/*` and `public/rules/affect/presets.yaml`.
4. **Lexicon**: `public/cmu-dictionary.json` and `public/dectalk-dictionary.json`, at the `public/` root, outside both package directories.
5. **DSP primitives**: 19 crates (wasm + worklet pairs), 5 JS-only worklets (#88), and `f0-filters.wasm` loaded outside the registry. A shared pool; no crate is owned by an experiment.

Pairing is a naming convention, not data: `test/test-harness.js` matches experiment id to frontend id, `scripts/render-phrase.ts` defaults to `qlatt-english`/`klatt80-baseline`. `klsyn88` and `stevens91` have no frontend and run on `qlatt-english` frames. So one package is not one experiment plus one frontend.

## Placement rule (decided 2026-09-07)
**Core owns every mechanism. Packages own only data.** The enforceable form: **core imports nothing under `public/`**; whatever core needs from a synthesizer, the package passes in. Every coupling listed below is one bug in different clothes: a mechanism in core carrying one synthesizer's data as a default.

| Thing | Home |
|---|---|
| All of `src/`, all crates, all worklets (incl. the 5 JS-only), `f0-filters.wasm`, voice selector, speaker-profile and source-contour machinery, render backends, `render-phrase` and `run-golden` | core |
| A crate bound by only one experiment | core (one Cargo workspace; native build #83) |
| DECtalk controller-clock policy in `lowering.ts` | `dectalk-english` rules (#228/#246); shared mathematical kernels remain core. Renaming a policy branch does not satisfy placement. |
| Experiment directory, its frontends, their `speakers/`, their dictionary, `reference/`, golden fixtures and tests that pin that data, scripts that only make sense against that data | that synthesizer's package |
| `public/rules/policy/*`, `public/rules/affect/presets.yaml` | `qlatt-english` package; `qlatt-beauty` inherits via `extends` |
| `scripts/oracle/`, `scripts/dt-*`, `scripts/*dectalk*` | `dectalk-english` package |
| `design/beauty-synthesis/` | `qlatt-beauty` package |
| `klsyn88`, `stevens91`, `laine88`, `steinecke95` | backend-only packages (one experiment, zero frontends) depending on the `qlatt-english` frontend package |
| `test-inherit` | core test fixture, not a synthesizer |
| `papers/`, `plans/`, `investigations/` | repo root, unowned |

Dependency direction, checked in CI: packages depend on core; backend-only packages may depend on a frontend package; core depends on nothing.

Packages: `klatt80-baseline`+`qlatt-english` (one package), `dectalk-english`, `qlatt-beauty`, `klsyn88`, `stevens91`, `laine88`, `steinecke95` (the last two added 2026-09-08, same shape as `klsyn88`).

## Sequence
- [x] #75 Break `builtin-functions.ts` dependency on `klatt80-baseline`
- [ ] #76 Resolve frontends and frontend-to-experiment pairing from per-package manifests
- [x] #77 Remove `qlatt-english` defaults from `src/g2p/`
- [ ] #78 Package-relative asset resolution
- [ ] #79 Move render backends from `scripts/` into `src/rendering/`
- [x] #80 Generate the WASM build from the Cargo workspace and validate registry bindings
- [ ] #81 Fix the tsconfig coverage gap
- [x] #140 Validate frontend columns against experiment params at load
- [ ] #141 Declare `resources:` and build the one frontend resolver; drop import-time loads (no prerequisites; before #78, which then threads one asset root through one resolver)
- [ ] #82 Declare the package layout and adopt workspaces (last; records the rule above in `docs/packaging.md`)

Related: #48 (decide the fate of `klatt-synth.ts` before splitting), #44 (registry-driven native node construction), #83 (native build umbrella), #88 (JS-only worklets to crates), #40 (closed; its fix left the `track-analysis.ts` loads that #141 removes).

Design references: `docs/attribute-model.md` (what a value is) and `docs/frontend-document-model.md` (what a frontend is; its decision 6 proposes a language package row for this table, not yet decided).


## Cross-epic reconciliation (2026-09-08)

Shared portable package/resource/artifact contract: #248. Proposal disposition and language/voice ownership: #249. These are bounded design tasks; the document-model and language proposals are not approved wholesale by this reconciliation.

Packaging and native backend delivery proceed alongside each other. #141 makes resource closure explicit; #78 supplies host adapters; #76 supplies manifest discovery/pairings; #82 performs final extraction after relevant ownership/contract decisions. Rust track-to-audio #89 does not wait for #228-#231 or multilingual implementation.

Use the same logical package identities/resources in browser, Node and native hosts. Host-specific URL/filesystem anchors are adapters. Core kernels may be shared; synthesizer selection, exclusions, precedence and controller policy belong in package rules. #228/#246 own DECtalk policy migration.

The opening inventory is historical problem evidence; closed #140 now owns column compatibility validation and closed #88 delivered the JS-only primitive migration. #76 absorbed #139; its closure was scope consolidation, not evidence that package manifests shipped.


## Synthesizer composition follow-ups

- [ ] #251 One resolver and multi-generation configuration inheritance.
- [ ] #252 Validate expanded graphs and semantic bindings before audio allocation.
- [ ] #253 Prove owned component replacement, explicit imports/exports and flat artifacts.
- [ ] #254 Audit historical model identities/capabilities and update source notes before final extraction.
- [ ] ctoth/bacon#7 Strengthen flat-graph structural validation.
- [ ] ctoth/bacon#8 Define reusable graph interfaces and flattening from the consumer proofs.

Sequence: #251/#252 establish the checked preparation path; #253 and ctoth/bacon#8 establish the composition contract together. #254 audits fidelity alongside this work. Generic graph composition belongs in Bacon; speech semantics and model compatibility belong in Qlatt. These are bounded prerequisites/proofs, not a requirement to complete all model migrations before the existing native backend prototype.




# 76: Resolve frontends from manifest.json instead of a hardcoded map

## Problem
Frontend ids and paths are a static three-entry literal, so a frontend cannot be added, removed, or packaged as a unit. The manifest that exists for exactly this purpose is unused by the resolver. The same gap hides the frontend-to-experiment pairing: nothing records which experiment a frontend targets. `test/test-harness.js` `pairExperimentToFrontend()` selects the experiment whose id equals the frontend id, `scripts/render-phrase.ts:21-22` defaults to `qlatt-english`/`klatt80-baseline`, and callers of `scripts/rendering/backends/node-runtime.ts` pass both ids by hand. `klsyn88` and `stevens91` have no frontend and run on `qlatt-english` frames, which no file states.

## Evidence
- `src/declarative-frontend/rule-pack.ts:53-57`
- `public/rules/frontends/manifest.json` (three entries with `entryPoint`)
- `src/tts-frontend.ts:449` default frontend id literal
- `test/test-harness.js:50-60`, `scripts/render-phrase.ts:21-22`

## Decision
One manifest per synthesizer package is the resolver's source of truth. Each entry names the experiment and the frontend ids that target it, with `entryPoint` per frontend. Backend-only packages (`klsyn88`, `stevens91`) list zero frontends and declare `dependsOn: ["qlatt-english"]`. Id equality is no longer consulted anywhere.

## Acceptance criteria
- Manifest schema: `experiment`, `frontends: [{id, entryPoint}]`, `dependsOn: []`; one manifest per package (`klatt80-baseline`+`qlatt-english`, `dectalk-english`, `qlatt-beauty`, `klsyn88`, `stevens91`, `laine88`, `steinecke95`).
- Frontend resolution reads the manifests and honours each entry's `entryPoint`; adding a directory plus a manifest entry makes a frontend loadable with no TypeScript change; a test adds a fixture frontend at runtime.
- `DEFAULT_FRONTEND_ID` survives as one explicit default, not a map key.
- The harness populates the experiment dropdown from the selected frontend's manifest; `pairExperimentToFrontend()` is deleted.
- `scripts/render-phrase.ts` resolves the experiment from the manifest when `--experiment-id` is omitted; no hardcoded default ids remain in `scripts/`.
- Rendering with a frontend whose manifest does not list the requested experiment fails with `E_SYNTH_PAIRING` naming both ids.
- `npm run test:golden` output is byte-identical.

Part of #74. Absorbs #139. Effort: M.


## Cross-epic reconciliation (2026-09-08)

Implement discovery/pairing against #248's portable contract, coordinated with #141's resource closure. Include `laine88` and `steinecke95` as backend-only packages, matching #74.

The pairing check must admit an explicitly compatible external frontend supplied through a backend-only package dependency; `frontends: []` describes ownership, not a prohibition on external frontends. #248 resolves and specifies the exact representation before the manifest schema freezes. Do not infer compatibility solely from id equality or mere dependency presence.

## Agreed URL resource boundary (2026-09-09)

Discovery supplies each selected package's base URL, alongside its stable package identity, under #248. Resource references use standard relative URLs; discovery must not implement filesystem path joining or inheritance merging. ESM/package exports may locate packages in JavaScript, but ESM is not the portable resource contract or a native runtime requirement. Explicit cross-package dependencies select the owning package before resolving its resource references. #78 owns resource access.



# 78: Replace CWD probing with explicit package-relative asset resolution

## Problem
Node asset resolution probes `process.cwd()/public`, which only works when the CWD is the repo root. Any installed package or invocation from a subdirectory breaks. One loader bypasses the abstraction entirely with a literal `/public/` path, and the same path strings carry both a Vite `BASE_URL` concern and a filesystem concern.

## Evidence
- `src/path-utils.ts` (`resolveFileFromFsSync` probes `process.cwd()`); `src/experiments/load-experiment-config.ts:90`; `src/cmu-dictionary-loader.ts:13`
- `src/f0-filters-loader.ts:85` (`readBinaryFromFsSync("/public/worklets/f0-filters.wasm")`)
- `src/klatt-runtime.ts:388`, `src/runtime-assets/browser-loader.ts:10`

## Acceptance criteria
- One explicit asset root is threaded through the loaders, defaulting to a package-relative anchor (`import.meta.url`) rather than `process.cwd()`.
- A test renders successfully with the CWD set to a temp directory.
- `f0-filters-loader.ts` goes through `RuntimeAssetLoader`; no source file outside the loaders contains the literal `/public/`.

Effort: M.


## Cross-epic reconciliation (2026-09-08)

Follow #248's resource identity and dependency rules. `import.meta.url` is the Node/JavaScript package anchor; native hosts resolve the same logical resource through their filesystem/embedded-resource adapter. No separate native package schema or repository-CWD fallback.

#141 precedes the frontend path-threading work so this issue adapts one resource resolver. Include relocation coverage and inherited/cross-package resource resolution once #248 specifies those cases. This issue does not own manifest semantics or a new compiler.

## Agreed URL resource boundary (2026-09-09)

Use standard URLs for resource placement: browser HTTPS bases, Windows file:///C:/... bases and Unix file:///... bases. Resolve relative references with JavaScript URL and Rust's established url crate in the native consumer; use platform path-to-file-URL conversion at filesystem entry boundaries, not hand-built file URLs. Discovery (#76) supplies package base URLs; a document's declared references resolve against that document's URL, including inherited resources.

Use existing filesystem/HTTP facilities behind the resource access interface. Do not invent path resolution, a URL scheme, or a virtual filesystem. Browser loading uses fetch; Node file resources use filesystem APIs and HTTP resources use fetch. #89 owns native consumption using the same URL contract. No new storage framework dependency, cloud backend, archive or embedded-resource format is required by this scope.

Keep physical URLs separate from relocation-stable package/resource source identities (#248). Add file/HTTP resolution fixtures covering relative parent segments, spaces/escaping, Windows file URL conversion, browser subpath deployment, changed CWD, and relocation. Distinguish an absent optional resource from malformed content, permission failures and transport errors. #141 still precedes frontend loader integration; the URL contract and backend adapter work need not wait for frontend migration.



# 79: Move render backends from scripts/ into src/rendering/

## Problem
Library-grade render backends live under `scripts/` and import `src` through triple-dot relative `.ts` paths, contradicting the plan they were built from and preventing the render path from being packaged.

## Evidence
- `scripts/rendering/backends/node-runtime.ts:4-11` (eight `../../../src/*.ts` imports)
- `plans/node-offline-runtime-render-plan.md` specifies `src/rendering/backends/*` and `src/rendering/select-backend.ts`
- `src/rendering/` today holds only `types.ts`, `track-summary.ts`, `write-wav.ts`

## Acceptance criteria
- Backends and `select-backend.ts` live under `src/rendering/`; `scripts/render-phrase.ts` is a thin argument parser.
- No `../../../src/` import remains under `scripts/rendering/`.
- `npm run test:golden` and `npm run typecheck` pass.

Effort: S.



# 81: tsconfig.audio.json omits three shipped worklet processors

## Problem
Three processors are compiled and loaded at runtime but never typechecked, because the audio tsconfig is a hand-maintained allowlist that drifted from the emitting project.

## Evidence
- `tsconfig.audio.json` lists 19 processors and omits `dynamics-compressor-processor.ts`, `biquad-notch-processor.ts`, `reconstruction-filter-processor.ts`
- `tsconfig.worklets.json` emits all of them via a glob

## Acceptance criteria
- `tsconfig.audio.json` uses the same glob as `tsconfig.worklets.json`.
- `npm run typecheck:audio` passes with every processor covered; any surfaced errors fixed, not suppressed.

Effort: S.



# 82: Declare the package layout and adopt workspaces

## Problem
`private: true` with no `exports` means there is no boundary to split along, and nothing enforces which packages may depend on which. Sibling-repo dependencies (`../cel2js` in `vite.config.ts`, `../bacon` for schema validation) are undeclared. The `node-web-audio-api` dependency is pinned to a personal fork tarball URL, a single point of failure for every headless render and CI run.

## Evidence
- `package.json` (no `exports`, `files`, `bin`, `workspaces`); `vite.config.ts` `server.fs.allow`
- `docs/host-contract.md` section 1 references `../bacon`
- `package.json` `node-web-audio-api` pinned to `codeload.github.com/ctoth/node-web-audio-api/tar.gz/4d1fa9f`

## Acceptance criteria
- A short design doc (`docs/packaging.md`) records the placement rule and package list decided in #74 (core owns mechanism, packages own data, core imports nothing under `public/`) and the dependency direction: packages -> core; backend-only packages -> `qlatt-english` frontend package; core -> nothing.
- A dependency-direction check fails in CI on a violation.
- Sibling-repo dependencies declared in `package.json` or removed; the fork tarball replaced by a published version or vendored.
- Do this last; it is meaningless until #76-#79, #81, #140-#141 land.

Effort: M.




## Cross-epic reconciliation (2026-09-08)

Final extraction additionally requires #248's portable contract and the relevant ownership dispositions from #249. It does not require implementing all proposed languages or completing #241.

Record package-to-package direction separately from third-party dependencies: 'core depends on nothing' means no synthesizer/language data package dependency, not a ban on the CEL/schema/runtime libraries used by core. Preserve one shared Rust DSP workspace; browser worklets/WASM and native rlibs are host build products of shared mechanisms, not duplicated implementations in voice packages.

Use #74's complete seven-package inventory. Package conformance must exercise installed/relocated resources, not just monorepo-relative imports. #248 owns the cross-host examples; this issue owns distribution and dependency enforcement.



# 83: Umbrella: native (non-browser) build of each synthesizer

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


## Cross-epic reconciliation (2026-09-08)

Track three distinct milestones:
1. Track -> audio: #238 semantics + #86 fixtures + #89 graph/scheduler/rendering; no JavaScript/WebAudio at execution.
2. Typed graph -> frames -> audio: #240/#241 after the adopted #227-#231 model; TypeScript may supply input graphs for this milestone's tests.
3. Text -> audio: native recognition/transcription/input construction, scoped by #250. Milestone 2 does not complete this goal.

#248 owns the package/resource/artifact contract shared with #74; #249 dispositions the additional frontend/language proposals. Native backend prototype work may proceed alongside packaging cleanup and frontend migration; final #82 extraction and multilingual work are not its prerequisites.

#242 remains the full integrated benchmark/adoption assessment and does not automatically switch browser/Node/NVDA. Backend correctness and useful stage-specific measurements can land earlier. #228 performance work must not depend on #241/#242, which follow #228.

## Agreed URL resource boundary (2026-09-09)

Resource placement uses standard file/HTTPS URLs with relative references, shared across JavaScript and native through #248. #76 discovers package bases; #78 owns access; Rust uses established URL resolution rather than porting JavaScript path/CWD probing.

Backend preparation is #251 inheritance resolution -> #252 macro expansion/checking -> #248 portable backend delivery -> #89 native consumption. TypeScript preparation at build time is compatible with the no-JavaScript execution goal; distributed native rendering consumes prepared data. No native inheritance resolver, ESM runtime or new virtual filesystem is required. #89 retains its explicit-resolved-bundle development allowance and independence from the checked frontend milestone.



# 85: Audit CEL dialect parity between cel-js and a native CEL implementation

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


## Cross-epic reconciliation (2026-09-08)

Host-contract wording must distinguish CEL integer evaluation from host conversion: the current TypeScript semantics evaluator retains integer literals/integer-only arithmetic, supplies mixed int/double overloads, converts numeric host-function arguments at the call boundary, and converts final integer results to host numbers. Do not globally lower integer literals to doubles. #238 owns differential coverage.

When publishing the audit, update the old host-contract 'not audited' note to distinguish recorded spike evidence from integrated production conformance. This reconciliation does not mark the local spike published or close this issue.



# 86: Extract a frontend-independent track-in / audio-out conformance fixture set

## Problem
A native host has no way to prove conformance without re-running the TypeScript frontend, even though the host contract declares track-to-audio the backend boundary and says a new host should first reproduce the golden renders.

## Evidence
- `docs/host-contract.md` sections 2 and 7; `test/golden/ling-N-track.json` files are already the right shape.

## Acceptance criteria
- A fixture set of tracks, reference WAVs, experiment ids, sample rates, noise seeds, and stated numeric tolerances, covering at least `klatt80-baseline` and `klsyn88`.
- A runner that accepts any backend implementing track-to-audio; the Node backend passes it.
- The browser host's unseeded `noise-source` (`notes/dectalk-parity-backlog.md:188`) is seeded so both existing hosts pass.

Effort: M.



# 89: Prototype a Rust native host for one experiment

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


## Cross-epic reconciliation (2026-09-08)

Backend-only dependency boundary: after reusable semantics #238 and existing primitive/scheduler/fixture prerequisites, this issue can deliver track-to-WAV independently of #228-#231, #241 and final #82 packaging.

Consume resolved experiment resources via #248's backend document contract. Do not duplicate frontend compilation, create a synthesizer-specific native package loader, or require checked frontend artifacts to render a track. Backend prototype development can use an explicit resolved resource bundle while the portable contract is finalized; conform its public resource interface before closure.

## Agreed URL resource boundary (2026-09-09)

Consume prepared backend resources from #251/#252 under #248. Discovery provides the installation base URL; standard relative URL resolution (Rust url crate) locates resources, with existing filesystem/HTTP facilities for supported transports. #78 owns the shared URL/access contract. No synthesizer-specific path resolver, repository-CWD probing, ESM dependency, Rust inheritance resolver or runtime macro compiler.

Add native consumption coverage for a relocated prepared backend bundle, preserving effective configuration and package-relative source identity, alongside the existing track-to-WAV conformance fixtures. Native rendering must work without invoking JavaScript; preparation can occur at build time. The native host consumes the same prepared meaning as browser/Node, with semantics execution still owned by #238. An explicit resolved bundle remains sufficient for prototype development; conform the public interface to #248 before closure, without waiting for #227/#241.



# 238: Rust CEL: implement semantics evaluation with differential frame tests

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


## Cross-epic reconciliation (2026-09-08)

Numeric contract clarification: preserve CEL integer literals and integer-only arithmetic; convert numeric host-function arguments at their call boundary and final semantics integer results to host numbers, matching `src/semantics/cel-evaluator.ts`. Context numbers remain binary64. Add paired `5 / 2` and `x / 2` (x supplied as 5.0) fixtures to make the distinction explicit. The host-contract rounding/modulo paragraph describes builtin argument conversion, not a global literal rewrite.

This backend semantics module does not depend on #228-#231, native transcription, final package extraction or the full native frontend. Source identities/resource bindings coordinate with the shared package contract; #89 remains its first audio-host consumer.



# 239: Rust CEL: match Qlatt string, collection and ECMAScript regex builtins

## Problem
The #85 spike found missing join and custom string/regex functions, plus a concrete Unicode mismatch: `size('😀')` is 1 in the TypeScript reference and 4 in pinned cel-rust. Frontend normalization cannot use an approximate replacement for its ECMAScript behavior.

## Decision and scope
- Extend the Rust CEL compatibility layer from #238 with the pure string/collection/presence surface listed by `CEL_FUNCTION_CATALOG` and the #85 normative binding contract.
- Preserve the distinction between CEL string conversion/code-point size and ECMAScript String coercion/UTF-16 substring positions.
- Implement isTrue, lower, get, split, substring, concat, matches, regexReplace, regexSplit, literalPattern, and join with their exact reference contracts; retain native receiver macros where differential fixtures prove parity.
- Regex operations preserve ECMAScript matching, flags, replacement substitutions and captured split delimiters. This remains native Rust code; do not shell out to JavaScript or silently substitute an RE2-only contract.
- Pure CEL values only here. Inventory/vocabulary provenance, item identity and transaction-dependent callbacks belong to the HRG binding issue.

## Acceptance
- Differential TDD fixtures cover absent/null/false/zero/empty properties, inherited-property exclusion, invalid argument types, list-vs-string concatenation, empty separators, substring swapping/clamping and supplementary Unicode characters.
- Regex fixtures cover the patterns in all bundled normalization rules, lookahead, capture replacement, first/global replacement, flags, invalid patterns, captured split delimiters and escaped literal alternatives.
- CEL comprehension fixtures cover map/filter/all/exists/exists_one, nested binder scope and receiver arities; code-point size and UTF-16 slicing have separate assertions.
- The test report names every required pure builtin and supported arity, with no unclassified or silently skipped entry. Shared fixtures are usable by both TypeScript and Rust in CI.
- No production frontend switch or linguistic rule rewrite is included.

Parent #83. Depends on #238 and the published #85 contract. Reuses #142/#143 normalization behavior and fixtures; does not duplicate their host actions.

Effort: L, bounded to pure compatibility functions.



# 240: Rust frontend: implement transaction-aware HRG CEL bindings

## Problem
CEL arithmetic parity does not implement the frontend. Navigation, inventory, vocabulary, timing anchors and prosodic helpers depend on stable HRG identity and versioned reads; plain JSON copies would lose the provenance and transaction behavior required by AGENTS.md.

## Decision and scope
- Implement the context bindings enumerated by the #85 catalog against Rust typed items, relations and transactions, preserving shared identity by stable IDs.
- Cover navigation/path/associations, selected inventory targets, vocabulary lookup, temporal anchors, scans, structural word/syllable helpers and trajectory-control projection.
- Preserve missing-target behavior, active-item filtering, scan order, numeric coercion and source/selection distinctions from `buildEvaluationContext` in `src/declarative-frontend/hrg/rule-engine.ts`.
- Integrate read dependencies through the generic accumulator owned by #230; do not establish a competing permanent provenance system. Source spans and citations come from #227's checked artifact.
- This is the callback/state substrate tested using supplied graphs. Rule selection/execution and complete utterance lowering belong to the checked-rulepack executor follow-up.

## Acceptance
- Each registered context function and arity has a normative definition and a TypeScript/Rust differential fixture; the catalog coverage check fails when a binding is missing.
- Fixtures exercise missing relations/items, shared views through multiple relations, suppressed items, repeated equal-spelling word runs, forward/backward scans, association updates and temporal anchors.
- Values, selected item IDs and versioned read dependencies match. Inventory/vocabulary failures emit matching diagnostic codes; successful decisions preserve citations, source origins and parent dependencies.
- Tests show rejected transactions leave no committed writes or false success provenance. No detached item copies substitute for live graph identity.
- The adapter has no hidden global current-context owner; independent utterances cannot leak bindings or provenance into each other.

Parent #83 / #226. Depends on #238, #239, and the compiler/accumulator contracts from #227 and #230. This is not a second implementation of the rulepack compiler.

Effort: L, bounded to HRG state and CEL bindings.


## Cross-epic reconciliation (2026-09-08)

Before freezing the binding catalog, use #249's adopted dispositions to distinguish surviving generic navigation/math kernels from speech helpers that become declared function features. Do not establish a permanent native port of helpers explicitly retired by the adopted design. Existing callback fixtures still define compatibility while migration is incomplete.

Use #248's artifact/source identities and #227's checked source map; preserve #230 ownership of dependency accumulation. This does not make #240 a prerequisite for #228.



# 241: Rust frontend: execute checked rulepacks and prove frame/provenance parity

## Problem
#83 still has an unspecified later native-frontend item. The adopted attribute model (#226, `docs/attribute-model.md` decision 9) requires a native engine over checked compiler output, not a Rust port of YAML parsing and macro expansion.

## Decision and scope
- Build the native executor over #227's checked expression/rulepack form, mapping that form into the cel-rust evaluation substrate. TypeScript remains the compiler for YAML, includes, inheritance, macro expansion and static validation; Rust does not accept unchecked CEL text as a frontend rulepack substitute.
- Execute the declared structure/order, scalar folds/composition, frame rules and transition rules delivered under #226, using the transaction-aware bindings from #240 and generic accumulator from #230.
- Input is a checked frontend artifact plus a typed utterance graph; output is lowered frames plus diagnostics and explain/provenance records. Tests construct the input graph from the TypeScript frontend before rule execution. Native text transcription/dictionary/LTS loading remains a separate later #83 milestone.
- Retain source spans through compiled-expression adaptation and every decision. Keep synthesizer-specific speech policy in the checked artifact.

## Acceptance
- Run all three bundled frontends on a frozen differential corpus. Compare final frames, selected rule order, structural changes, scalar results, diagnostic codes, citation-bearing provenance DAGs and UTF-16 source spans against the TypeScript execution of the same checked artifact.
- Tests cover successful and rejected transactions, absent fields, nested macros already expanded by the compiler, normalization list expansion, temporal anchors and replay/read-set behavior.
- Integer/discrete structure matches exactly. Any numerical tolerance is explicit and justified by the owning operation; unexplained differences fail the test rather than refreshing goldens.
- Input schema/version mismatches fail with a source-aware diagnostic. No native YAML/macro validator is introduced, and no raw-expression fallback bypasses the checked contract.
- Automated tests and reproduction scripts exercise the actual Rust executor. Production host switching and performance claims await the benchmark follow-up.

Parent #83 / #226. Depends on #240 and completion of #227, #228, #229, #230 and #231 so this port follows the adopted attribute model. Backend track-to-audio remains #89.

Effort: L, bounded to checked-artifact/graph-in and frames/explain-out.


## Cross-epic reconciliation (2026-09-08)

This is milestone 2 of #83 (typed graph -> frames), not full native text-to-speech. #250 owns the missing text/input-construction handoff; agree graph schema/source-span boundaries without duplicating normalization execution.

Consume #248's compatible checked frontend artifact with #227-owned source maps. Existing #227-#231 dependencies remain. In particular this full executor cannot be a dependency of #228's performance gate; a smaller evaluator optimization is separate work if measured necessary.



# 242: Native Rust: benchmark validated semantics and frontend execution before host adoption

## Problem
The #85 spike establishes compatibility work, not speed. A native implementation must not be called faster or switched into a host based on parser microbenchmarks while startup, cache population or complete utterance costs dominate.

## Decision and scope
- Add a reusable benchmark harness for TypeScript and Rust using the same experiments, input corpus, sample rates and output-validation fixtures.
- Report cold process startup, document/checked-artifact load, expression preparation, warm cached semantics, complete frontend execution and native track-to-audio rendering separately.
- Measure compile/cache/runtime cost, memory and utterance latency distributions in release builds. Record hardware, toolchains, exact commits, corpus sizes, sample counts and raw measurements.
- This issue records the adoption assessment. It does not invent a universal latency target, claim an unmeasured speedup, or automatically switch existing browser/Node/NVDA hosts.

## Acceptance
- Required parity suites from #238, #241 and #89 pass on the exact measured candidate before comparing performance.
- A checked-in script runs warmup plus repeated trials, reports distributions and retains raw samples. Startup and warm execution are not averaged together.
- Results compare equivalent work and verify outputs; no benchmark deletes diagnostics/provenance from only one implementation.
- A report states where Rust improves/regresses, the observed limits, and whether a separate production integration change is justified. Integration remains an explicitly scoped follow-up.
- Timing variability does not make functional CI flaky: correctness is required in CI; benchmark data is reported rather than asserted against wall-clock thresholds.

Parent #83. Depends on #238, #241 and #89. Existing speak-server latency #236 remains independent and should not wait for this native work.

Effort: M.


## Cross-epic reconciliation (2026-09-08)

This full-stack assessment follows #241 and therefore follows #228. It must not block #228's own browser gate or serve as a dependency for delivering that migration. #243/#247 own its browser baseline and <=2x acceptance; smaller evaluator measurements/optimizations may occur earlier. This issue retains report-only cross-host benchmark results and separately scoped production adoption.



# 248: Package/host contract: define portable resources and checked-artifact compatibility

Parents: #74 and #83; compiler owner #227. Bounded contract/design delivery, not a second package loader or compiler.

## Problem
#76/#78/#82 describe JavaScript package discovery and paths, while #227/#241 describe checked frontend artifacts. No single contract connects resource ownership, package dependencies, artifact compatibility and source identities across browser, Node and Rust hosts. `import.meta.url` is a JavaScript adapter detail, not the portable resource identity.

## Fixed direction
- One logical package/resource contract consumed by host adapters. Synthesizer packages carry data; core provides mechanisms and registered kernels. No per-synthesizer executable plugin system.
- Stable package ids and resource roles; references resolve relative to their owning package, with dependencies explicit. Moving an installation must not change source/citation identity or require repository CWD.
- Preserve declared compatible frontend/backend pairings, including backend-only packages depending on an external frontend. Pairing compatibility must not be inferred from id equality or ownership alone.
- Version the checked frontend artifact separately from package identity. Declare required kernel capabilities and reject incompatible schema/artifact versions or missing capabilities before execution. Artifact loading checks its envelope/compatibility without rerunning the source DSL compiler.
- TypeScript owns source include/extends resolution, macro expansion and static checking. #227 owns the checked frontend format. Native consumes it; no raw-CEL fallback or native macro compiler.
- Backend document delivery must also define how experiment inheritance and registry/semantics resources reach #89. Do not accidentally force the backend prototype to wait for the completed frontend artifact.

## Deliverable and acceptance
1. Write a concise normative contract with concrete examples for a full synthesizer, a backend-only package and an inherited package. Cover all seven packages listed in #74.
2. Specify manifest fields/types, dependency selection, frontend/backend pairing resolution, resource identity/path rules, artifact version/capability behavior, and source-map identity after relocation. Resolve choices explicitly in a decision table; the issue does not close with unresolved material choices.
3. Define fixtures for relocation, an external frontend pairing, missing dependencies/resources, unsupported artifact version/kernel, and preservation of citations/document spans. Assign each fixture to its implementation owner.
4. Record one ownership/dependency map: #76 discovery/pairing; #141 resource closure; #78 host asset adapters; #82 distribution; #227 checked frontend format; #89 backend consumer; #241 frontend consumer; #96 generated spec consumer.
5. Resolve the contract with Q before opening implementation follow-ups for any still-material choice. This issue authorizes investigation and a reviewable design, not adoption of an unreviewed format.

## Ordering and exclusions
Contract work proceeds now, before final #82 extraction and before consumer formats freeze. #141 cleanup and #238/#86/backend prototype work may proceed against their existing boundaries. Do not gate backend work on #228-#231 or multilingual implementation. No package manager, archive format, dynamic native loader, host switch, or runtime implementation is included here.


## Synthesizer composition follow-ups

- [ ] #251 One resolver and multi-generation configuration inheritance.
- [ ] #252 Validate expanded graphs and semantic bindings before audio allocation.
- [ ] #253 Prove owned component replacement, explicit imports/exports and flat artifacts.
- [ ] #254 Audit historical model identities/capabilities and update source notes before final extraction.
- [ ] ctoth/bacon#7 Strengthen flat-graph structural validation.
- [ ] ctoth/bacon#8 Define reusable graph interfaces and flattening from the consumer proofs.

Sequence: #251/#252 establish the checked preparation path; #253 and ctoth/bacon#8 establish the composition contract together. #254 audits fidelity alongside this work. Generic graph composition belongs in Bacon; speech semantics and model compatibility belong in Qlatt. These are bounded prerequisites/proofs, not a requirement to complete all model migrations before the existing native backend prototype.

## Agreed URL resource boundary (2026-09-09)

Agreed placement mechanism: standard URLs plus relative resource references. Discovery maps stable package identities to installation base URLs (#76). Physical bases may be HTTPS or file URLs; JavaScript URL and Rust url::Url provide standard relative resolution. ESM/import.meta is a JavaScript discovery detail, not a cross-host contract. Do not invent a URL scheme, filesystem abstraction, or package manager.

Resolve each reference against the document that declared it. Preserve package identity plus package-relative resource path for provenance separately from physical URLs, so relocation does not rewrite citation/source identity. The normative contract must enumerate reference-bearing fields and specify dependency ownership before resolution; ordinary strings must not be treated as resource references.

Backend handoff: #251 produces serializable resolved backend data with origins/override records; #252 expands existing macros and validates graph/bindings. This issue owns the portable backend envelope, resource table and compatibility contract consumed by #89, separately from #227's checked frontend artifact consumed by #241. Preparation may use TypeScript at build time; native execution must require neither JavaScript nor source inheritance resolution. Do not label #251 output checked before #252 validation.

Fixture owners: #78 URL/access and relocation cases; #251 inherited-reference, deterministic resolved-data round-trip and origin preservation cases; #252 prepared graph/binding checks; #89 native backend bundle consumption and conformance. #83 tracks this handoff. Native backend development may continue with explicit resolved bundles while this envelope is finalized; it does not wait for the frontend compiler or final package extraction.



# 250: Native transcription: define the text-to-typed-graph handoff and delivery slices

Parent #83. Native rule execution remains #241; portable resource contract #248; language/overlay disposition #249.

## Problem
#241 starts with a typed utterance graph supplied by TypeScript. Delivering it and #89 still does not deliver #83's JavaScript-free text-to-audio goal. Native recognition/transcription, dictionary/LTS integration and request/Direction Track handling remain an unbounded later milestone.

## Scope
Design the missing handoff and bounded implementation plan. Inventory current recognition, normalization, dictionary/variant lookup, morphology/LTS, syllabification, input/voice/affect handling and typed graph construction. Assign each operation once to compiler preparation, native input construction, checked-rule execution (#241), or package data. Resolve where normalization executes: #241 covers normalization rule behavior, so do not duplicate it in a native tokenizer.

## Acceptance
- Specify a concrete typed input graph contract with stable identities, schema version, source text, half-open UTF-16 spans, associations and request data. Include non-ASCII input, whitespace/punctuation, dictionary misses, explicit phonemes and local/global Direction Track inputs.
- Map every current text-to-graph operation to its owner; distinguish offline compilation from runtime work so a native text call requires neither Node nor a hidden TypeScript preprocessing service.
- Define text-to-frame/provenance/diagnostic parity fixtures for all three bundled frontends, including dictionary/LTS fallback and error behavior. Native text-to-audio acceptance composes these with #89's track-to-audio conformance.
- Produce ordered, independently verifiable implementation slices and identify dependencies on adopted language/overlay decisions. Resolve material choices with Q before filing dependent implementation issues.
- Update #83's three milestones without claiming typed-graph execution is full native TTS.

This is a bounded design/handoff task, not authorization to implement an unresolved native transcription architecture. It may be investigated before #241 finishes; final implementation follows the agreed compiler/resource contracts. No new language or production host switch is included.



# 251: Synthesizer resolution: share one loader and support multi-generation inheritance

Parent: #74. Contract owner: #248. Coordinate discovery with #76 and resource adapters with #78/#141.

## Problem
`src/experiments/load-experiment-config.ts` and `test/harness/experiment.js` independently load one raw parent. A grandparent is never resolved. Node merges constants one nested level; the browser harness recursively merges them, so identical authored configurations can produce different effective data.

## Scope
One host-independent resolution mechanism, with browser/filesystem resource access supplied through adapters. Recursive single-parent configuration inheritance; graph replacement remains whole-document replacement in this issue. Topology composition belongs to the separate component spike.

Define the fold explicitly: resolve ancestors bottom-up; child params, realize entries and primitive definitions replace whole entries by key; constants merge recursively only when both values are plain mappings, while arrays/scalars replace as values. Omitted documents inherit. Do not deep-merge graph internals or adopt the unapproved frontend document model.

## Acceptance
- Start with failing regressions for three generations and the existing nested-constants/array discrepancy.
- Browser harness and Node use the same resolver; remove the duplicate merge implementation.
- All shipped manifest entries resolve equivalently through both adapters. Existing effective configurations remain unchanged; any exposed difference is investigated and repaired explicitly.
- Reject missing parents, duplicate/unknown identities and inheritance cycles with the complete reference chain and source resource.
- Resolve inherited relative references against their originating resource, not the child's directory; preserve origin/override records for nodes and semantic definitions.
- Test array replacement, whole-entry replacement, omitted documents, missing resources and a relocated three-generation fixture.
- Keep resolved parents immutable so loading a child cannot contaminate another experiment.
- Run focused regressions and existing configuration/frontend compatibility checks.

No package extraction, component schema, Rust inheritance implementation, or DSP-feedback policy is included.

## Agreed URL resource boundary (2026-09-09)

This is also a preparation prerequisite for native epic #83, with #89 as the backend consumer. Use #248's standard URL resource contract and #78's access boundary. Package discovery (#76) supplies base URLs; references resolve against their declaring document, using standard URL resolution. ESM may share the TypeScript implementation but is not required to consume its output.

Additional acceptance:
- Produce serializable resolved backend data with preserved package-relative source identities and origin/override records. No executable JavaScript values or unresolved inheritance remain in this representation. Physical installation URLs must not become permanent source identities.
- Enumerate the actual reference-bearing fields in agreement with #248; preserve the owning document for each inherited reference. Do not interpret arbitrary strings as references.
- Add deterministic serialization and deserialize/serialize round-trip coverage, plus a relocated three-generation fixture proving equivalent effective values, references and source/override identity. The in-memory result and serialized result describe the same configuration.
- Only an absent optional document may inherit. Malformed YAML, empty invalid documents, permission failures and transport errors must surface with source context rather than being swallowed by loadYamlDocumentOrNull.

#252 consumes this resolved representation for macro expansion and validation; #248 owns the final portable envelope. #89 consumes the prepared backend data without a Rust inheritance implementation or a JavaScript runtime. Rust execution/parity tests belong to #89, not this issue. Browser and Node use the same preparation resolver; the architecture permits distributed hosts to load the prepared result. No checked frontend artifact or #227 completion is needed for backend preparation.



# 252: Synthesizer validation: check expanded graphs and reject unresolved bindings before audio

Parents: #74 and #248. Related: #203 (formant-bank naming audit), #90 (structured citations), #86 (backend conformance).

## Reproduction
`node ../bacon/dist/cli.js check public/experiments/klatt80-baseline/graph.yaml` exits 1 at `/connections/41/from`: unknown node `cascadeF1`. The node is generated by the formant-bank macro at runtime. The connection is intentional; deleting it would hide the failure and change the model.

## Scope
Create one preparation/checking path that resolves configuration, expands existing macros, checks the resulting Bacon graph/registry, and validates Qlatt bindings before any AudioNode/WASM allocation. Both host paths must execute the checked result rather than separately expanding an unchecked graph.

Bacon owns structural node/port/parameter checks. Qlatt owns expression environments, semantic dependencies, frontend/model vocabulary and realization compatibility. Do not teach Bacon CEL or speech policy.

## Acceptance
- TDD: reproduce the macro-generated endpoint case and an actually missing endpoint; the former passes after expansion, the latter fails before host allocation.
- Add a reusable checked-in experiment validation script and an automated test covering every manifest entry, including inherited configurations.
- Reject unresolved bindings and invalid semantic references with experiment, resource and field/source attribution; retain existing specialized diagnostics.
- Derive semantic dependency/reachability information from checked expression references. Live intermediate realization rules must not be rejected for lacking a direct graph consumer. Check authored dependency declarations against actual references.
- Report unreachable definitions with their owners for migration; do not silently prune them or weaken vocabulary validation. Component replacement's removal guarantee belongs to the component spike.
- Preserve intended connections and wire exposed supported controls to actual consumers. Unsupported capabilities must be explicitly attributed to the correct model, not silently accepted or discarded.
- Validate on an isolated resolved copy: repeated preparation cannot mutate cached source documents or expand a macro twice.
- Correct documentation claiming all raw graphs pass; document the authored versus expanded validation boundary.
- Preserve existing deterministic rendering behavior and run relevant graph, semantics, frontend compatibility and rendering regressions.

Does not add multiple formant banks (#203), finalize the portable artifact envelope (#248), or perform historical model renaming.


Structural checker repairs are tracked in ctoth/bacon#7; use #251's shared resolver. Generic graph composition is coordinated through #253 and ctoth/bacon#8. Preserve the intended macro-generated wiring while validating the expanded result.

## Agreed URL resource boundary (2026-09-09)

Consume #251's serializable resolved backend representation and retain its relocation-stable origins through macro expansion and checking. The prepared output is the backend data handed to #89 under #248, and must be serializable without executable JavaScript values. The final envelope/version design remains #248-owned.

Browser/Node execution and native #89 should consume the same prepared graph/registry/semantics meaning; native must not repeat source inheritance or Qlatt macro expansion. Keep backend semantics evaluation with #238, and keep this backend preparation independent of #227's checked frontend compilation. Preserve resource ownership and source attribution when preparing a relocated bundle.



# 253: Spike: prove owned synthesizer components with checked replacement across three generations

Parents: #74 and #248. Related: #203, #86, #89, #249. Bounded prototype and contract evidence; not approval of a general Bacon module/slot syntax.

## Problem
Replacing graph nodes alone leaves inherited private params, constants and realization formulas behind. Current source-routing controls also drive parallel-tract consumers, so merely dividing a graph into source and tract does not establish safe ownership.

## Fixed direction
- Configuration inheritance selects component instances and overrides; explicit composition assembles topology.
- Each component owns its graph fragment and private semantic definitions. Each definition has exactly one owner.
- Cross-owner access requires an explicit export and mapped import, including type/unit/scheduling semantics. Model-owned shared policy uses this same contract, not ambient global lookup.
- Replacement removes the previous owned bundle atomically and must satisfy surviving imports. Named ports and explicit edges retain existing summation behavior.
- Derive actual dependencies from checked expressions/bindings; do not rely on a duplicated manual requires list or direct-consumer-only liveness.
- Flatten before execution, preserving logical resource/source identity and deterministic state/noise identity. Core owns mechanisms; packages contain data.
- No runtime plugins, live state migration, speculative buses, arbitrary graph patch language or universal all-model chassis.

## Proof and acceptance
1. Use the shared resolver and expanded-graph validation path. Build a three-generation fixture: base composition, child excitation replacement, grandchild parameter override.
2. Extract one real excitation boundary. Assign every touched node/param/constant/rule an owner and inventory remaining model-level definitions explicitly.
3. Trace `sourceBypassSwitch`, `sourceDirectSwitch`, `sourceDiffSwitch` and their parallel-branch consumers. Give shared policy one owner and explicit imports; demonstrate no duplication, accidental capture or stranded consumer.
4. Reject missing exports, private-node/private-definition escapes, signature/type/unit/rate mismatches, unresolved imports, flattened identity collisions and inheritance/reference cycles before audio allocation. Errors name both producer and consumer resources.
5. Prove old private definitions disappear on replacement; required public exports cannot disappear silently; live transitive semantic intermediates survive.
6. Emit a plain Bacon-checkable graph and checked Qlatt semantics with per-node/per-rule origins. Establish deterministic flattening and preserve or map seeded source identity.
7. Compare fixed-track renders before/after extraction on the same deterministic host and show the untouched tract is structurally/behaviorally preserved. Cross-host comparisons use #86 tolerances.
8. Prove a second boundary using an actual parallel-branch or nasal-stage topology replacement. A constants-only override is insufficient.
9. Exercise browser/Node resolution parity and resource relocation.
10. Deliver concrete prototype fixtures, test results and a final decision table for ownership, interface representation, flattening and migration. Record the adopted contract in #248; identify the smallest justified Bacon follow-up. Do not close with material choices unresolved.

Unsupported DSP feedback must fail explicitly in the prototype; do not conflate it with invalid inheritance cycles or impose a permanent all-cycle ban. Current extended baseline fixtures are not claims of historical Klatt80 fidelity. Historical capability auditing is separate.

The prototype may remain Qlatt-owned while it proves the interface. Final package extraction waits for the proven ownership contract; the existing native track-to-audio work need not wait for a full component migration.


## Concrete dependencies and Bacon ownership

Use #251 for shared recursive resolution and #252 for checked expanded graphs. Coordinate generic graph interfaces/flattening with ctoth/bacon#8; Bacon can and should be improved, rather than leaving a permanent parallel graph system in Qlatt. Structural validator repairs are ctoth/bacon#7. #254 owns historical fidelity; the spike must not implicitly rename the extended baseline.




# 254: Audit synthesizer identities and capabilities against primary sources before package extraction

Parent: #74. Contract/pairing owners: #248/#76. Related: #86 (audio fixtures), #90 (citation schema), #73 (paper notes).

## Problem
The current declarative `klatt80-baseline` includes later extensions. The current `klsyn88` configuration also exposes later source features, so directory names and inherited parameter names are insufficient evidence of historical compatibility. Packaging these unchanged as faithful historical implementations would preserve the ambiguity.

## Bounded deliverable
A cited model/capability and migration audit for every shipped supported model: klatt80-baseline, klsyn88, stevens91, laine88, steinecke95, dectalk-english and qlatt-beauty. Classify test-inherit as a fixture. This issue delivers the audit and concrete scoped follow-ups, not a simultaneous rewrite of all models.

## Acceptance
- Read existing paper notes first, then reread relevant primary-paper passages/source implementations to verify disputed claims. Cite pages/equations or source files/functions; distinguish published model, implementation evidence and engineering extension.
- For each model, inventory topology, source types, parameter meanings/units/ranges, acoustic realization, supported frontend pairing and extensions. Trace declarations through actual formula and graph consumers, not just matching names.
- Explicitly adjudicate Klatt80 versus historical KLSYN88 versus later implementing versions. Do not infer an inheritance chain from publication years.
- Keep shared linguistic frontend behavior distinct from model-specific acoustic realization. Identify explicit adapters needed for each supported pairing; a package dependency alone cannot establish compatibility.
- Update repository paper notes and model documentation wherever this audit exposes inconsistencies or improves implementation guidance, with source evidence.
- Produce a concrete disposition for every mismatch: faithful model behavior, separately named extension/configuration, explicit conversion, or unsupported capability that must fail. Preserve useful later features in their implementing model; do not delete them to silence validation.
- Record naming/compatibility migration and fixture requirements, preserving existing extended configurations without silently relabeling them as historical implementations.
- Identify precise per-model implementation follow-ups with source-backed expected behavior and negative unsupported-control tests. Existing reference implementations are evidence, not an unquestioned oracle.
- Feed corrected package identities/ownership into #74/#248 and explicit pairings into #76 before #82 final extraction.

This audit does not assert that no historical implementation exists anywhere in the repository, does not move the paper library into packages, and does not gate the existing native backend prototype on completion of every model migration.

