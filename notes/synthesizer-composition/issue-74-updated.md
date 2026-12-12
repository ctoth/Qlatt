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

