## Problem
Synthesizer-owned data lives at core paths, and core modules load it by absolute path, six of them at import. Under the #74 placement rule core imports nothing under `public/`. `docs/frontend-document-model.md` decision 3 gives the rule its enforceable form: a frontend declares its resources, one resolver loads them, and no other code in `src/` loads anything. Today one synthesizer's data is the silent default for every other: `dectalk-english` resolves voices against `qlatt-english`'s speaker profile, and every frontend shares one affect vocabulary none of them declares.

This issue is decision 3 of the document model and nothing else. Schema-as-data, function features, declared references, the overlay operator, and the language package are separate work.

## Evidence (verified on master `72df9d66`, 2026-09-08)
Import-time loads in core:
- `src/transcribe-text.ts:83` top-level `await preloadCmuDictionaryFromPath(DEFAULT_CMU_DICTIONARY_PATH)`: the 4 MB CMU dictionary loads on import, separately from the per-frontend load at `src/tts-frontend.ts:515`.
- `src/declarative-frontend/rule-pack.ts:696` top-level `await preloadBundledRulepackSpec(DEFAULT_FRONTEND_ID)`: the whole `qlatt-english` rulepack compiles on import; consumed by `transcribe-text.ts` and ten tests.
- `src/input/rd-policy.ts:28`, `src/input/vq-channels.ts:78`: `/rules/policy/vq-channels.yaml` parsed on import into `RD_POLICY`, `VQ_CHANNELS`, `VQ_FIELDS`, `VQ_NEUTRAL`, `VQ_PARAM_CHANNELS`; consumed by `hrg/lowering.ts:17,23`, `input/parse.ts:42`, `input/direction-track.ts:35`, `input/apply-affect.ts:44-45`.
- `src/input/affect-presets.ts:131`: `/rules/affect/presets.yaml` parsed on import into `AFFECT_LIBRARY`; consumed by `input/affect.ts:35`.
- `src/track-analysis.ts:131-132,499-502`: `klatt80-baseline` reference table, semantics, and graph loaded on import (residue of #40).

Core defaults naming one synthesizer's data:
- `src/cmu-dictionary-loader.ts:13` `DEFAULT_CMU_DICTIONARY_PATH`; `src/speaker-profile.ts:3` `DEFAULT_SPEAKER_PROFILE_PATH`; `src/source-contour.ts:5` `DEFAULT_SOURCE_CONTOUR_PATH`.
- `src/tts-frontend.ts:530,558` and `src/experiments/frontend-vocabulary.ts:45` fall back to those defaults when `frontend.yaml` omits the key.
- `src/dectalk-voice.ts:104` `resolveVoice(registry, name, profileSpec = loadSpeakerProfileSync())`: `dectalk-english` declares no `speaker_profile_path`, so this default is live.
- `qlatt-english/frontend.yaml` declares no `dictionary_path`.

Loaders outside the resolver: `src/declarative-frontend/inventory.ts:297,317,588`, `src/source-contour.ts:229,238`, `src/speaker-profile.ts:106`, `src/tts-frontend.ts:516`. Twenty-four load call sites in eleven core files outside the loader modules.

Files at core paths: `public/cmu-dictionary.json` (4 MB, `qlatt-english` only), `public/dectalk-dictionary.json` (384 KB), `public/rules/policy/{speaker-profile,source-contour,vq-channels}.yaml`, `public/rules/affect/presets.yaml`.

Callers pinned to the old locations: `scripts/build-cmudict.ts` (writes `public/cmu-dictionary.json`), `scripts/evaluate-lexical-stress.ts:59`, `scripts/verify-dectalk-dict.ts:35`, `scripts/profile-tts.ts:34`, `scripts/scan-dictionary-misses.ts:115`; `test/policy-paths.test.ts`, `test/source-contour.test.ts`, `test/speaker-profile-schema.test.ts`, `test/speaker-projection.test.ts:19`.

## Decision
1. **`resources:` in `frontend.yaml`.** A map from role to path. Roles: `inventory`, `lexicon`, `lts`, `morphology`, `phonotactics`, `syllabification`, `stress_policy`, `speaker_profile`, `source_contour`, `vq_channels`, `affect_presets`, `voices`. The existing top-level `*_path` keys are read as aliases for one release and reported as `W_FRONTEND_RESOURCE_ALIAS`; the bundled frontends are migrated in this issue.
2. **One resolver.** `rule-pack.ts`'s `extends` and `include` machinery and `inventory.ts`'s `loadFrontendResources` merge into one resolver that loads the closure of `extends`, `include`, and `resources` into an immutable, typed `FrontendResources` holding parsed documents. It is the only code outside `yaml-loader.ts`, `cmu-dictionary-loader.ts`, and `runtime-assets/` that calls a load function.
3. **Parse-only modules.** `rd-policy.ts`, `vq-channels.ts`, `affect-presets.ts`, `speaker-profile.ts`, `source-contour.ts` export parse functions and functions that take the parsed document. `RD_POLICY`, `VQ_*`, `AFFECT_LIBRARY`, `QLATT_ENGLISH_RULEPACK`, and every `DEFAULT_*_PATH` are deleted. `transcribeText` takes the dictionary map and compiled rulepack as options; `resolveVoice` takes the profile. Tests that used `QLATT_ENGLISH_RULEPACK` call the resolver.
4. **Files move under their owners.** `qlatt-english/cmu-dictionary.json`, `dectalk-english/dectalk-dictionary.json`, and `qlatt-english/policy/{speaker-profile,source-contour,vq-channels,affect-presets}.yaml`; `build:dict` writes the new location. `qlatt-beauty` inherits through `extends`.
5. **`dectalk-english` gets its own `policy/speaker-profile.yaml`**, byte-identical at the move, so a DECtalk-fidelity edit can never move `qlatt-english` (`goal.md`). It declares no `vq_channels` or `affect_presets`.
6. **A missing role is an error, not a default.** A request needing a role the frontend does not declare fails with `E_FRONTEND_CONFIG` naming the frontend and the role. A frontend without `lexicon` transcribes by LTS and says so with `I_FRONTEND_NO_LEXICON`.
7. **`track-analysis.ts` takes the experiment config and reference document as arguments**, supplied by the render script and `test/harness/runtime.js` from the paired experiment.
8. **Ownership test replaces `test/policy-paths.test.ts`.** For every shipped frontend, every resource resolves under that frontend's directory or an `extends` ancestor's directory. `dectalk-english`'s `stress_policy` into `qlatt-english` is the one listed exception until the language package (document model decision 6) is decided.

## Acceptance criteria
- `scripts/check-import-time-loads.ts`, wired into `npm test`: no string literal under `src/` (worklets excluded) contains `/experiments/`, `/rules/`, `/cmu-dictionary`, `/dectalk-dictionary`, or `/public/`; no top-level `await`; no load call outside the loader modules and the resolver. It carries an explicit temporary allowlist of the bundled path-map entries #76 owns and #76 empties it.
- `public/` root holds only `experiments/`, `rules/`, `worklets/`, `diagnostics/`.
- One Vitest file globs every non-worklet `src/**/*.ts`, stubs `yaml-loader` and `cmu-dictionary-loader` to throw, and imports each module successfully.
- `npm run test:golden` byte-identical for every shipped pair, `dectalk-english` included.
- A fixture frontend without `affect_presets` rejects `--affect tender` with `E_FRONTEND_CONFIG`.
- The ownership test passes for all three shipped frontends.
- The five scripts and four tests above read locations from the resolved frontend; no dictionary or policy path literal remains in `scripts/`.

## Ordering
Depends on nothing open; #77 is closed. #78 is not a prerequisite: this issue changes what is loaded and when, #78 changes how a path string reaches the filesystem. Do this first so #78 threads one asset root through one resolver instead of eleven files. #82's dependency check is meaningless until this lands.

Part of #74. Reference: `docs/frontend-document-model.md` decision 3. Effort: L.


## Cross-epic reconciliation (2026-09-08)

This issue adopts only its declared resource-resolver scope. #249 owns disposition of schema-as-data, derived features, generic references, language ownership and unified overlays; do not quietly implement that whole proposal here.

The immutable resolved document/resource graph is the shared input to #227 compilation and #96 generated specification. #248 owns portable resource identities and dependency semantics; #78 adapts resource access per host. Preserve the stated temporary stress-policy exception until its ownership disposition lands; do not block this cleanup on multilingual implementation.

## Agreed URL resource boundary (2026-09-09)

Resource declarations remain data and use standard relative URL references under #248/#78. The closure resolver retains the declaring document's base and stable package-relative source identity when inheriting a resource. Moving the child must not rebase an ancestor's references. Cross-package references use explicitly selected dependencies; preserve the existing ownership constraints and temporary stress-policy exception.

Reuse the common URL/resource-access boundary with #251 while keeping frontend and backend merge semantics with their respective owners. This does not authorize generic overlays or additional frontend document-model features.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

The current bundled frontend path map has three entries, not two. Scope the temporary #76 allowlist by exact symbol/entry with source evidence, not an obsolete line count. The resource closure must also absorb G2P runtime loads in lts-engine.ts, morphology.ts, syllabify.ts and stress policy dependencies; removing import-time loads alone does not satisfy the existing no-load-outside-resolver contract. Separate resource acquisition from synchronous execution so HTTP resources are loaded before pronunciation. New lexicon addenda and lexical-set metadata (#154/#168) share this access boundary but retain distinct data schemas. No new blanket exception for runtime G2P loading.
