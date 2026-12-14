
# 65: Part-of-speech tagging and homograph disambiguation stage

## Problem and current architecture
There is no contextual POS tagger or homograph selector in the frontend. Function words already live in declarative `sets.function_words` in `public/rules/frontends/qlatt-english/pipeline.yaml`; `mark_function_words` in `phases/annotation.yaml` still classifies Segments by spelling alone. Ordinary dictionary lookup returns one pronunciation, and the DECtalk builder collapses pronunciation variants while discarding parsed POS.

`src/transcribe-text.ts` already creates canonical Token Items and runs the declared orthography phase before pronunciation lookup. Add lexical analysis on those Items after orthographic rewriting and before ordinary pronunciation selection, rather than introducing a separate string tokenizer between `normalizeText()` and `transcribeText()`. Preserve the single Utterance and the opt-in source-recognition handoff introduced by PR #158.

## Selected tagger (comparison completed 2026-09-08)

Use **Compromise 14.16.0, the `compromise/two` build**, through a pinned, instrumented adapter over canonical Tokens. Reuse its existing tagger rather than first building a homegrown tagger or porting the whole library to CEL. Qlatt-specific tag projection, contextual corrections, homograph selection and prosodic classification remain cited YAML/CEL. This explicitly refines the earlier requirement that all POS inference itself execute inside our rule engine.

Comparison used a corpus frozen before candidate execution: 72 marked-occurrence diagnostic cases and 16 alignment probes, no tagging-rule/lexicon tuning. Lowercase broad-class results: Compromise **67/72**, winkNLP 2.4.0 + wink-eng-lite-web-model 1.8.1 **63/72**, Natural 8.1.1 Brill **49/72**. The 32-case homograph subset was 27, 28 and 15 respectively; Compromise does not win every subset. Requested tense/auxiliary features were supplied correctly in 10/14, 5/14 and 4/14 probes respectively; absent feature support counts as unsatisfied. These are selection diagnostics, not general POS or pronunciation accuracy and not the held-out release set. Function subclasses merge for broad scoring; UD PART versus Penn/adverb for negation is harmonized, with raw outputs retained.

All three built for browsers without Node polyfills and matched Node outputs on 72/72 cases. Compromise's measured bundle was **123,983 bytes gzip (121 KiB)**, versus wink's 1,028,143 and Natural's 676,818. Local warm Chrome sentence times were approximately 0.231ms, 0.019ms and 0.011ms; Compromise is slower but small and sufficiently fast in this short-sentence probe. Environment: Node 22.18.0, Chrome 152.0.7977.66, Windows/Ryzen 9 5950X. No cross-device performance claim.

Compromise supports pre-tokenized JSON and retained supplied owner IDs for ordinary/repeated words, but contraction expansion creates replacement terms without those IDs. An observer on its public setTag method preserved outputs on 72/72 cases, but misses fastTag and direct tag-set mutations. **The chosen implementation therefore requires ownership propagation and complete structured instrumentation, not a console-log parser or a final-tag-only wrapper.** Cover lexical initialization, contextual refinement, implicit expansion, removals/conflicts, and fallback; expose actual source rule/table entries and context parents. Preserve the upstream algorithm's order and isolate the adapter from frontend policy. A maintained patch/pinned source dependency may be necessary; a new general plugin registry is not.

Known misses retained: noun/verb bow, adjectival minute and present, noun can/will, past/participial read, and lexical can after modal can. The library expands she's read as she is read in the probe. Never equate the presence of a tag with resolution of a homograph. Its fixed heuristic confidence values are not calibrated probabilities, and default-noun outcomes must become explicit unresolved/fallback evidence. Same-POS lead/bow still need pronunciation-specific context.

Source audit found MIT in Compromise and wink package LICENSE files. Natural declares MIT at package level but its Brill_POS_Tagger.js, Lexicon.js and RuleSet.js contain GPL notices; do not assume the manifest resolves that discrepancy. This is an observed distribution concern, not a claim about the Brill algorithm.

Comparison scripts, local lockfile, frozen corpus, raw results, browser results, interface probe and detailed rationale were prepared in `investigations/pos-tagger-comparison/` (local artifacts; not yet committed). Corpus SHA-256: `919518685137266770ae8d681e2e9ecdf1828c81a2f5bd2a49f314d122308ca5`. Production integration remains to be implemented. This corpus is now development/regression material; author a separate held-out release set.

### Accepted dependency and license

The selected dependency is **Compromise 14.16.0, imported through `compromise/two`**, accepted following the comparison above. Its shipped `LICENSE` was checked directly and states **MIT**, copyright (c) 2019 Spencer Kelly. The package manifest also declares MIT.

- Pin the selected version and retain the upstream copyright and MIT permission notice with redistributed copies or substantial portions, including bundled or instrumented source. Include that notice in the distributed third-party license material and preserve it in any maintained patch/vendor copy.
- Keep the dependency/version/license reference with the adapter documentation so the instrumented source remains attributable.
- Implement the token-ownership/provenance adapter and cited YAML/CEL pronunciation policy described above; the choice of tagger is settled.

## Sources and model limits
- `papers/Allen_1987_MITalk_TTS/notes.md` and `chunks/chunk-160-199.md`, Appendix A pp.177-178: morphology-based candidate POS analyses and grammatical features. Chapter 4 supplies parser context; Table 10-1 p.101 supplies the later POS-to-accent mapping. The initial candidate generator is not a complete contextual tagger.
- `papers/Liu_2008_HomographDisambiguationTTBL/notes.md`: interpretable ordered transformations and error-driven template learning. Its reported 80-90% results are for Mandarin polyphones and assume an existing POS tagger; they are not an English accuracy target. Training TTBL is outside the initial implementation.
- Yarowsky (1994), *Homograph disambiguation in speech synthesis*, SSW 2, pp.244-247: local syntax and more distant collocational evidence in decision lists. Primary source: https://www.isca-archive.org/ssw_1994/yarowsky94_ssw.html . Extract the specific procedure before implementing it; distinguish manual engineering rules from learned rules.
- Price (1991) supports the separate syntactic-phrasing follow-up #174. POS labels alone are not a syntactic parse.

POS alone cannot resolve every example: record and live have useful cross-POS contrasts; read requires tense/context within verbs; lead and bow can require meaning/context within nouns. V1 supports a declared inventory and cited contextual rules, with explicit unresolved outcomes, not unrestricted semantic disambiguation.

## Scope and acceptance
### Canonical lexical analysis
- Declare POS/context phase selection, output tag vocabulary/projection, grammatical features, lexical overrides, and Qlatt-specific contextual rules in included frontend-owned YAML/CEL. Use the selected pinned Compromise /two implementation for upstream tagging through the instrumented adapter described above; preserve its algorithm order rather than duplicate its inference in CEL. Use existing loader, CEL/macros, HRG transactions, and scheduling for Qlatt rules; add no general runtime plugin registry.
- Tag active lexical Token Items after orthography and before ordinary pronunciation lookup. Preserve punctuation boundaries, occurrence identity, and available normalization/source ancestry. Both legacy and opt-in normalization paths must work.
- Represent candidate analyses and unknown/unresolved outcomes explicitly. Do not silently label every OOV word as a noun. Keep the output contract stable so another analysis implementation can later supply it without changing consumers.
- Reuse available morphology evidence where sound; preserve PR #150's morphology/stress contracts. If relevant evidence is only computed later in G2P, specify the reusable analysis handoff rather than invoking pronunciation recursively or pretending the evidence exists before it is computed.
- Specify compound-recovery ordering relative to tagging and pronunciation selection. Multi-token recovery must retain the contributing Token ownership and contextual evidence. No spelling-based joins or second tokenization.

### Contextual pronunciation
- Declare pronunciation variants with stable IDs, spelling, POS/grammatical constraints, pronunciation with lexical stress, citations, and contextual selection rules where needed. `{spelling, pos, pronunciation, citations}` alone is insufficient for same-POS ambiguities.
- Define deterministic candidate/rule precedence, conflict handling, and a declared unresolved fallback. Preserve alternatives in evidence when falling back; do not report a default pronunciation as a resolved contextual choice.
- Establish precedence for diagnostic/explicit pronunciation and orthographic instructions, lexicon addenda (#154), contextual variants, ordinary dictionary lookup, and morphology/LTS. Explicit supported pronunciation instructions must not be silently overridden.
- Preserve selected lexical primary/secondary stress through inventory and HRG construction; do not reapply generated-word stress to an already selected cited dictionary pronunciation.
- Validate tag/feature references, variant IDs, pronunciations against the selected frontend's phoneme conventions, citations, and effect tags before execution. Invalid required declarations are errors, not linguistic uncertainty.

### Function/content classification
- Link analysis to canonical Word/Segment structure by identity. `mark_function_words` consumes a declared grammatical-analysis-to-function/content mapping; do not retag at the Segment stage.
- Distinguish relevant auxiliary versus lexical uses and grammatical subclasses. POS is input to prosodic policy, not an unconditional reduction instruction.
- Retain `sets.function_words` as a compatibility fallback when analysis is unavailable/unresolved, with a structured diagnostic and cited fallback evidence. Define normal disabled-stage behavior separately from unexpected degradation and avoid per-phoneme diagnostic flooding.
- Preserve frontend-specific behavior, including beauty's existing accent eligibility. POS-based accent-priority redesign belongs to #173; syntax-driven phrasing belongs to #174; broader casual-speech reduction stays in #68.

### Explainability and evaluation
- Emit occurrence-specific provenance for every final tag, contextual pronunciation choice, and unresolved fallback. Identify exact resource/key/variant, selecting rule and citations, relevant context-token evidence, and parent links to normalization, morphology, and lexical analysis where used. Do not claim a bare maps lookup is automatically traced.
- Use the existing collector and journal; replay reproduces lexical analysis and selected pronunciations with ancestry intact. Use existing Diagnostics with stable codes and structured affected-token context for fallbacks/degradation.
- Check in separate rule-development and frozen held-out sentence sets with expected lexical analyses/pronunciations and explicit ambiguous cases. Provide a reusable evaluation script in `scripts/`.
- Report POS accuracy, homograph pronunciation accuracy, per-homograph results, coverage, unresolved/fallback rate, and current-baseline comparisons with denominators. Do not count abstentions as correct resolutions or tune rules on the held-out set. Retain every failure.
- Supported contrast regressions must pass; held-out homograph pronunciation accuracy must improve over the unchanged baseline on the frozen set. Report other metrics honestly; a small fixture set is not a general English accuracy guarantee.
- Cover record/live cross-POS contrasts, read tense context, lead/bow same-POS contexts and unresolved controls, repeated identical words, punctuation, contractions, compounds, OOVs, explicit pronunciation, addenda precedence, and inherited frontends.
- Review downstream accent/duration and golden changes explicitly. Run affected transcription, morphology/stress, source-recognition, provenance/replay, input and prosody tests, plus fresh bundled/inherited schema and single-parse validation. Build missing required WASM in the candidate checkout before the full repository gate.

## Dependencies and ownership
- Completed #37 / PR #150: morphology-aware lexical stress and secondary-stress ancestry. Completed #142 / PR #158: source recognition and single-Utterance Token handoff. Reuse both.
- Completed #47 / PR #130 and #93 / PR #105: CEL/macros and load-time validation foundations. Extend them, including inherited frontend declarations.
- #41 owns DECtalk dictionary extraction, source POS mapping and variant preservation. Its original preserve-or-record-discard alternative does not satisfy a consumer that needs variants. Agree a versioned candidate artifact or sidecar/adapter contract while preserving ordinary dictionary compatibility. #65 may start with a cited curated lexicon; DECtalk source-derived variant consumption depends on actual preservation from #41, not merely discard logs.
- #143 owns normalization expansion and terminal-word-to-Token handoff. Coordinate that interface; the full #38 migration is not a prerequisite.
- #154 owns lexicon addenda and metrical orthographic instructions; coordinate resource and precedence contracts.
- #161 owns existing G2P/inventory substitution diagnostics. #65 owns the new POS/ambiguity diagnostics and evidence, without duplicating that cleanup.
- #67 owns tone association, #173 owns POS-driven accent priority, and #174 owns syntax-driven phrasing. None is claimed delivered by this issue.
- #77 / #141 retain shared-default removal and resource ownership work. Resolve new resources from the selected frontend now; add no qlatt-english fallback or frontend-name branch in shared mechanisms.
- #98 / PR #166 owns the existing transaction rollback defect. Coordinate that repair before production delivery; do not duplicate it here.

## Delivery
Effort: L (replaces original M to L).

1. Pinned Compromise /two adapter, complete tag-decision instrumentation, lexical analysis schema, and canonical identity handoff including contractions.
2. Contextual pronunciation selection and fallback/precedence contracts.
3. Function-word integration, complete provenance/replay verification, frozen evaluation and compatibility/golden review.

Separate follow-ups: #173 (accent priority) and #174 (syntactic phrasing). Full parsing, learned-model training, unrestricted word-sense disambiguation, and general NLP service infrastructure are outside this implementation.



# 132: Replace DECtalk duration's repeated lookahead predicate with CEL exists

## Problem
`dectalk_non_final_shortening` manually repeats the same later-word test across six lookahead positions. #47/#130 makes call-site list comprehensions available.

## Evidence
[DECtalk duration.yaml:120-144](https://github.com/ctoth/Qlatt/blob/0b0105a477d0cc5c4ccc7411a599452d6b712911/public/rules/frontends/dectalk-english/phases/duration.yaml#L120-L144) binds `a1` through `a6` and repeats null, silence, word-presence, and word-inequality checks in an OR chain.

## Change
Use a list and `.exists(candidate, ...)` at the rule call site to express the repeated predicate once. Retaining the existing lookahead bindings is acceptable; the goal is to remove the duplicated condition.

## Acceptance criteria
- Preserve the exact six-position window, `same_current_word` guard, immediate-boundary logic, and shortening constraint.
- Preserve present behavior when an intermediate lookahead item is SIL; do not turn this cleanup into a boundary-traversal correction.
- Cover qualifying items at the first and last included positions, a qualifying item outside the window, null lookahead, missing word fields, same-word items, and SIL.
- Keep comprehensions at the call site: rulepack macro bodies prohibit comprehension binders.
- Preserve citations, application tags, and duration/provenance behavior. Validate the bundled DECtalk rulepack and focused duration regressions.

No new lookahead policy or change to the linguistic shortening rule is intended.


# 134: Adopt CEL get for equivalent optional defaults and burst field templates

## Problem
Bundled rules repeat optional-field ternaries. #47/#130 provides `get(obj, field, fallback)`, including a direct replacement candidate for the burst-spectrum field template. Adoption requires checking null semantics rather than mechanically replacing every `has` expression.

## Evidence
- [DECtalk duration.yaml:170](https://github.com/ctoth/Qlatt/blob/0b0105a477d0cc5c4ccc7411a599452d6b712911/public/rules/frontends/dectalk-english/phases/duration.yaml#L170): `has(current.stress) ? current.stress : 0`, repeated in other duration rules.
- [Qlatt formant.yaml:385-392](https://github.com/ctoth/Qlatt/blob/0b0105a477d0cc5c4ccc7411a599452d6b712911/public/rules/frontends/qlatt-english/phases/formant.yaml#L385-L392): repeated formant fallbacks.
- [Qlatt formant.yaml:314-327](https://github.com/ctoth/Qlatt/blob/0b0105a477d0cc5c4ccc7411a599452d6b712911/public/rules/frontends/qlatt-english/phases/formant.yaml#L314-L327): the A2..A10 field template defaults with `has(current.?{field}) ? current.{field} : 0`.

## Change
Use `get` for defaults whose contracts make it equivalent, including `get(current, '{field}', 0)` in the existing burst template after checking expansion/validation. Inspect optional numeric defaults across bundled phase files and document retained exceptions.

## Acceptance criteria
- Classify absence versus present null before each migration. `get` falls back for both null and undefined; the old presence ternary can preserve null. Retain expressions where equivalence is not established.
- Preserve false, zero, and empty-string values. Keep strict boolean checks such as `isTrue` where appropriate.
- Do not eagerly evaluate a fallback that the old conditional safely skipped. Do not pass an unsafe nested receiver and assume `get` guards its evaluation.
- Retain range/clamping conditions; field presence and a value being positive are different contracts.
- Verify all expanded burst fields and unchanged fallback/output behavior with missing and zero-valued fields.
- Preserve citations/tags and run focused duration/formant regressions plus bundled and inherited rulepack validation.

This is a behavior-preserving cleanup; changing null policy is outside scope.


# 141: Move synthesizer-owned data out of core paths and drop import-time loads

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
- `scripts/check-import-time-loads.ts`, wired into `npm test`: no string literal under `src/` (worklets excluded) contains `/experiments/`, `/rules/`, `/cmu-dictionary`, `/dectalk-dictionary`, or `/public/`; no top-level `await`; no load call outside the loader modules and the resolver. It carries an allowlist of exactly the two resolver-table lines #76 owns and #76 empties it.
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



# 153: Score: line boundaries and caesurae as prosodic units

**Context.** `tokenizeScore` splits on whitespace and derives phrases only from `. , ; : ! ?`. A verse line ending without punctuation (enjambment) is indistinguishable from mid-line whitespace, and there is no mid-line caesura unit. Verse needs a light line-end boundary (lengthening, small pause, no F0 reset) and a lighter caesura.

**Decisions.**

- The score keeps newlines. `tokenizeScore` records `lines: TokenRange[]` alongside `phrases`; `line` becomes an anchor unit.
- A `|` token in the score is a caesura marker. It is removed from the word list and recorded as a caesura position on the line record. It is score syntax, not markup: it names a structural position the way punctuation does.
- Lowering: each line end that is not already a punctuation phrase boundary gets an implicit `break: { strength: 2 }` direction; each caesura gets `strength: 1`. Both are `DecisionRecord`s citing Selkirk 1984 and Turk & Shattuck-Hufnagel 2000 on boundary strength and pre-boundary lengthening.
- Break strength lowers to `breakIndex` on the last segment before the boundary, which the annotation phases already consume. No frontend rule changes are needed for strength 1 and 2; each frontend's existing breakIndex rules decide what to do with it.
- Plain prose input has no newlines after normalization and is unchanged.

**Acceptance.** A two-line enjambed couplet produces one breakIndex 2 at the line end and no phrase-boundary F0 reset there. A `|` produces breakIndex 1. Golden renders for existing prose corpora are byte-identical.

Related: #63 (phrase-final lengthening), #49 (pauseScale), #67.



# 154: Lexicon: Early Modern English addenda and grave-accent -èd expansion

**Context.** CMU already covers thee, thy, hath, doth, 'tis, ne'er, o'er. It does not have the metrically expanded past participles (banishèd, blessèd, wingèd) or the elided forms verse uses (heav'n, e'er, 'gainst, i' th'), and `transcribeText` only handles CMU-style leading and trailing apostrophes. Syllable count is the whole game in meter, so these must be right.

**Decisions.**

- A frontend-neutral addenda file `public/lexicon/early-modern-english.json` in CMU JSON shape, listed in each `frontend.yaml` under a new `lexicon_addenda: [path, ...]` key. `loadFrontendResources` layers addenda over the frontend dictionary before `makeDictLookup`; addenda entries win. Provenance reason names the addenda file.
- A grave accent on a final `-èd` is an orthographic instruction, handled in `rewriteOrthographyTokens`: look up the unaccented word, strip a final `T` or `D` from the transcription, append `IH0 D`. Decision type `metrical_expansion_applied`. Words whose base already ends in `IH0 D` (wanted, needed) pass through unchanged.
- Elided spellings with an internal apostrophe (heav'n, o'erthrown, ta'en) go in the addenda file rather than a rule; the list is finite.
- The addenda file carries a citation header (Crystal, *Shakespeare's Words*; Kökeritz 1953 for the -èd convention).

**Acceptance.** "banishèd" syllabifies to 3, "banished" to 2, on all frontends. "heav'n" is one syllable. The dictionary-miss audit script reports zero misses on a 200-line verse sample.

Related: #41 (dictionary build data), #77.



# 155: Voice selection from the Direction Track through the frontend registry

**Context.** A voice is an entry in the selected frontend's `speakers:` registry (`frontend.yaml` `speakers.dir` plus `speakers.voices`, read by `getVoiceRegistry` from any frontend spec). Today only `options.speaker` selects one. The Direction Track's `global.voice` is lowered to a `voice_identity` direction and attached to the utterance, but nothing reads it, so a track that names a voice renders with the default. A script with a cast needs the voice to travel with the speech, not the API call.

**Decisions.**

- `global.voice.name` resolves against the selected frontend's registry in `src/tts-frontend.ts`, before speaker-profile resolution. It overrides `options.speaker`; both are recorded in the `speaker_profile_selected` decision.
- An unknown name throws `E_VOICE_UNKNOWN` listing the registry's voices, as `resolveVoice` does now. A frontend without a registry throws `E_VOICE_REGISTRY_MISSING` naming the frontend; a track with no voice name is unchanged.
- `global.voice.baseF0Hz` and `sex` continue to apply as overrides on top of the resolved voice, in that order: registry voice, then identity fields.
- Voice is utterance-scoped. Mid-utterance voice change is not supported; a script splits at speaker changes (see the play-script issue).
- Registries for qlatt-english and qlatt-beauty are out of scope here; this issue makes name resolution frontend-neutral so they work when added.

**Acceptance.** A direction track with `global.voice.name` renders the named voice with no `speaker` option on dectalk-english; provenance shows the override; both error paths are tested.

Related: #121 (GUI voice, speaker, direction controls), #45 (speaker profile fields).



# 156: Play-script format with scansion lines and a meter lint

**Context.** With #152, #153, #154, and #155 in place, a play script is a thin lifting layer over (score, direction track) per speech, the same shape as `src/input/inline.ts`, and stays out of the source-of-truth position that design/beauty-synthesis/13 reserves for the Direction Track.

**Decisions.** Format, `src/input/script.ts`, `parseScript(text): ScriptSpeech[]` where each speech is `{ character, input: DirectionInput }`:

```
HAMLET (voice: paul, affect: sad@0.5)
  x /  x /   x  /  x  /  x  /
  To be, or not to be, | that is the question:
  [aside, soft]
  Whether 'tis nobler in the mind to suffer
```

- A speaker header is an all-caps name followed by an optional parenthesised binding list. `voice:` sets `global.voice.name` (resolved against the selected frontend's registry, #155); `affect:` sets `global.affect`. Bindings persist for that character across the script.
- A scansion line contains only `x`, `/`, `\`, and whitespace, and applies to the next text line. `/` writes stress 1, `\` stress 2, `x` stress 0, one mark per syllable in order, via syllable-anchored stress directions (#152). Text lines without a scansion line get dictionary stress.
- `[...]` on its own line is a stage direction: comma-separated affect preset names, gesture names (sigh, breath, creak), or `preset@degree`, applied as a local Direction Track span, an overlay anchored to the next line (anchor unit: the line's token range; see docs/frontend-document-model.md decision 9).
- Newlines and `|` pass through to the score (#153).
- Meter lint: for every scansion line, the mark count must equal the syllabifier's syllable count for the text line. Mismatch is `E_METER_SYLLABLE_COUNT` naming the line, both counts, and the per-word syllable counts so the author can see where to elide or expand. Scansion is authored, never inferred; the machine only checks.
- CLI: `scripts/render-script.ts --frontend-id X --script file.txt --out dir` renders one WAV per speech plus a concatenated WAV, and writes each speech's lifted direction track as JSON beside it so the lifting is inspectable.
- Fixture: `test/fixtures/verse/` with three speeches (one per frontend in the golden corpus) and the lint's expected counts.

**Acceptance.** The fixture renders on all three frontends; provenance for any stressed vowel traces to the scansion line and column; a deliberate 11-count line fails the lint with the per-word breakdown.

Related: #99 (tts-dsl docs), #95 (explain tool), #121.




# 157: Umbrella: verse and dramatic-script rendering

Render blank verse and play scripts with author-specified meter, line breaks, per-character voices, and stage-direction affect, on every frontend.

Formant synthesis takes explicit prosodic control literally, and verse is the one text genre where the author already knows the stress pattern. The Direction Track (design/beauty-synthesis/13) is the input contract; the script format lifts into it and is never the source of truth. A voice is an entry in whichever frontend's `speakers:` registry is selected; nothing here is specific to one frontend's voice set.

Children, in dependency order:

1. #152 Direction Track: syllable anchor unit and a stress direction
2. #153 Score: line boundaries and caesurae as prosodic units
3. #154 Lexicon: Early Modern English addenda and grave-accent -èd expansion
4. #155 Voice selection from the Direction Track through the frontend registry
5. #156 Play-script format with scansion lines and a meter lint

#152 is the one that changes the sound; #153 and #154 are independent of it and of each other; #155 is independent of all three; #156 depends on all four.

Done when a marked-up speech from Hamlet renders on all three frontends with the authored meter audible and every stress, break, and voice decision visible in `explain` provenance.



# 160: Frontend: rate_reference normalization contract and continuation-rise policy values

Parent: #92

## Problem and scope
In src/tts-frontend.ts, requested rate is divided by a positive rate_reference when present. The [0.5, 2] clamp that used to follow was removed on 2026-09-08 (decision: a requested rate is never clamped; duration floors are the only limit on compression; a non-finite or non-positive rate is E_RATE_INVALID; regression in test/rate-unclamped.test.ts). What remains here is the reference-rate contract. The effective value affects duration, formant undershoot, F0 range, and transitions. continuation_rise_hz and continuation_minor_rise_hz still use hardcoded 8 Hz and 5 Hz fallbacks next to required numeric policy reads.

## Acceptance
- No rate clamp exists and none is added. When a rate_reference normalizes the request, record requested rate, reference rate, and applied rate as a cited provenance decision; an unnormalized rate produces no record.
- Establish finite-input and missing/invalid rate_reference behavior explicitly; distinguish valid omission from malformed supplied policy.
- Resolve continuation-rise values through the declarative required-policy contract. Missing or invalid required values fail explicitly rather than silently substituting 8/5; preserve correctly configured behavior and cite policy sources.
- Classify Math.max(0, (rate - 1) * undershoot) as the intended nonnegative rate policy unless source evidence proves malformed input. Slower speech alone must not cause a degradation warning. Trace normal policy application using the existing provenance contract, coordinating with #91.
- Tests cover reference-rate normalization, an unchanged control, and missing/invalid/configured continuation policy. test/rate-unclamped.test.ts already covers unbounded rates and invalid input. Assert downstream effective values as well as reporting.

Effort: S-M. No new rate-dependent acoustic model; #68 retains that scope.

## Shared acceptance
- Use the existing Diagnostics and ProvenanceCollector contracts. Give diagnostic events stable codes and structured affected-object context; include requested/applied values where meaningful.
- Emit warnings for survivable degradation, cited provenance for normal policy decisions, and explicit errors for invalid required configuration. A provenance record does not replace a degradation warning. Normal defaults may warrant info diagnostics without being warnings.
- Test each distinct behavior with a triggering regression and a normal-path control, asserting the actual output or failure as well as the diagnostic/provenance. Preserve existing behavior unless this issue explicitly resolves an invalid-input contract.
- Bound repeated reporting within a run, retain affected counts/context, and avoid flooding the existing 200-entry diagnostic buffer. Do not introduce a second diagnostic or provenance framework.
- Recheck the candidate source before implementation. Grooming evidence below was inspected in local checkout 7d1fcdc6 on 2026-09-08, not certified against the newer remote master.




# 167: Varieties: selection contract and bundle layout (regional accent as a policy layer)

**Context.** A speaker's regional variety (SSB, General American, Scottish) touches the lexicon, the postlexical rules, the vowel inventory, the tune grammar, and the duration policy, but the frontends have no concept of it. Every frontend is General American by construction: CMU phonemes, `phases/postlexical.yaml` with t-flapping, Hillenbrand vowel targets. Note the naming collision: in this codebase `accent` means pitch accent (`policy/accent-policy.yaml`, `isAccented`). The regional sense is called **variety** everywhere below.

**Decisions.**

- A variety is a bundle directory `public/rules/frontends/<frontend>/varieties/<id>/` containing up to five files, each optional: `lexicon-overlay.yaml` (#168), `postlexical.yaml` (#169), `inventory-overlay.yaml` (#170), `tune-weights.yaml` and `duration-overlay.yaml` (#171). `frontend.yaml` gains `varieties: { dir, default, ids: [...] }` mirroring the `speakers:` block.
- Variety is a property of the voice. Each `speakers/*.yaml` entry gains `variety: <id>`; a voice without one takes the frontend default. `VoiceIdentity` in the Direction Track gains an optional `variety` field that overrides the voice's. `options.variety` overrides both, for tooling.
- Selection happens once, at frontend load, alongside voice resolution (#155), and emits a `variety_selected` decision naming the bundle files that exist. A missing bundle file means "inherit the frontend default", not an error. An unknown id throws `E_VARIETY_UNKNOWN` listing the ids.
- Bundle files are merged over the frontend's own files by the existing `include:` merge semantics, so a variety never duplicates a whole rule file.
- First varieties: `ssb`, `gam`, `sco` (Scottish Standard English). `gam` is the empty bundle: it must render byte-identical to today.

**Acceptance.** `gam` golden renders unchanged. Selecting `ssb` on a voice changes provenance to show the bundle files consulted. Unknown id errors are tested. `explain` output names the variety.

Citations: Fitt & Isard 1999 (accent as a rule layer over one lexicon); Wells 1982.
Related: #155, #121, #45.



# 168: Varieties: Wells lexical-set overlay for the distinctions General American neutralizes

**Context.** CMU is General American surface phonemes. Fitt 1999 Principle I says a distinction must be encoded lexically if it is phonemic in any target variety; Principle II says derive it by rule if predictable from environment, and II wins on conflict. Rhoticity is rule-derivable from GA. The distinctions GA neutralizes are not: BATH vs TRAP (SSB length), NORTH vs FORCE (Scottish, Irish), LOT vs PALM vs CLOTH (GA merges by region), and yod-dropping words (GA "new" /nu/, SSB /nju/). Those need Wells lexical-set tags on the lexicon.

**Decisions.**

- A frontend-neutral overlay `public/lexicon/lexical-sets.yaml`: for each lexical set GA neutralizes, a word list (BATH, CLOTH, PALM, FORCE, yod words). It is the complement of CMU, not a replacement; words absent from it keep their CMU reading. Header cites Wells 1982 and Fitt 1999 with the Principle I/II statement.
- At transcription, a vowel phone of a listed word gets a `lexical_set` feature (`"BATH"`, `"FORCE"`, ...) with a `lexical_set_tagged` decision. Vowels of unlisted words get the set implied by their CMU phoneme via a small phoneme-to-set table in the same file, so every vowel carries a set and rules never test for absence.
- Variety postlexical rules (#169) key on `current.lexical_set`, never on orthography. The tag is data on the token; no rule engine change.
- The `lexicon_addenda` mechanism from #154 loads this file; the two overlays share one loader.
- Scope of the word lists: the Wells keyword lists plus CMU words matching them by rhyme, generated by a script under `scripts/` that emits the YAML with per-entry source, then hand-pruned. Generation is cited offline work, not a runtime step.

**Acceptance.** "bath", "grass", "dance" carry `lexical_set: BATH`; "trap" carries `TRAP` by phoneme default; "force" and "north" carry different sets; "new" carries a yod tag. A dictionary-miss style audit lists CMU words with BATH-like rhymes that are not in the overlay.

Citations: Wells 1982; Fitt 1999; Fitt & Isard 1998.
Related: #154, #41, #77.



# 169: Varieties: split postlexical rules into shared and per-variety files (SSB, GAm, Scottish)

**Context.** `phases/postlexical.yaml` in qlatt-english is General American: t-flapping, d-flapping, t-glottalization, to-reduction. Fitt 1999 shows the variety-specific processes as slash-context rewrites keyed to accent, for example post-vocalic r-deletion before a consonant or pause for non-rhotic varieties, and NURSE resolution differing between GA and RP. Those are CEL rules in the existing engine; what is missing is the split between shared and per-variety rules.

**Decisions.**

- Split the current file into `phases/postlexical.yaml` (processes shared by all three first varieties) and `varieties/gam/postlexical.yaml` (flapping, GA to-reduction). The split is a move, not a rewrite: `gam` golden stays byte-identical.
- `varieties/ssb/postlexical.yaml`: r-deletion before consonant and pause, linking r before a vowel across a word boundary, intrusive r off by policy flag, BATH lengthening keyed on `lexical_set == "BATH"`, t-glottalization restricted to pre-consonantal and final positions, yod retention keyed on the yod tag. Each rule cites Fitt 1999 or Wells 1982 by section.
- `varieties/sco/postlexical.yaml`: rhotic (no deletion), Scottish Vowel Length Rule as a duration rule keyed on a following voiced fricative, /r/, or morpheme boundary, FOOT/GOOSE merger and LOT/THOUGHT merger as phoneme rewrites, no BATH lengthening. Cites Wells 1982 vol. 2 and Scobbie, Hewlett and Turk 1999.
- Rule ordering: variety rules run after the shared file within the same phase. Ordering is declared in the bundle, not inferred.
- Consonantal processes GA and SSB share (palatalization patterns, d-deletion) stay in the shared file.

**Acceptance.** "car park" renders with no /r/ in `ssb` and with /r/ in `gam` and `sco`; "far away" renders a linking r in `ssb`; "bath" is long in `ssb`, short in `gam`; "brewed" is longer than "brood" in `sco` and equal in `gam`. Each traced to a cited rule.

Citations: Fitt 1999; Fitt & Isard 1998; Wells 1982; Scobbie, Hewlett and Turk 1999.
Related: #168, #42, #46.



# 170: Varieties: per-variety vowel inventory overlays from measured formant tables

**Context.** `inventory.yaml` vowel targets are Hillenbrand 1995 adult male averages, which is General American. The collection now has measured targets for other varieties: Ferragne and Pellegrino 2010 Table 3 (median F1/F2 for 11 monophthongs across 13 British Isles accents, male speakers), Deterding 1997 (SSB F1/F2/F3 by sex, connected speech, with a measured centralization relative to citation forms), and Clopper 2005 (six US regions as per-vowel shift directions, no raw table).

**Decisions.**

- `varieties/<id>/inventory-overlay.yaml` carries only the vowel entries that differ, merged over the frontend inventory by the existing include semantics. Each entry cites the table and row it came from.
- `ssb`: F1/F2/F3 from Deterding 1997 Table 2 male connected-speech values, since the synthesizer produces connected speech and Deterding shows connected forms are centralized by a measured amount. Female values come from the speaker's `formant_scale`, as today, not from Deterding's female table; the discrepancy is recorded in the file header as a known simplification.
- `sco`: F1/F2 from Ferragne 2010 Table 3 columns `gla` and `shl`, averaged, with FOOT and GOOSE sharing one target and LOT and THOUGHT sharing one target. F3 is not in Ferragne; keep the GA F3 with a comment.
- `gam`: no overlay. Clopper 2005 regional shifts are out of scope; they become a follow-up once a raw-Hz source (Clopper 2004 dissertation) is in the collection.
- Diphthongs: Ferragne gives only qualitative trajectories. Keep the GA trajectory shapes and move only the endpoints to the variety's monophthong targets for the matching lexical sets. Recorded as an engineering estimate in the file.
- Bandwidths stay Kent and Vorperian 2018 for all varieties.

**Acceptance.** Rendering the Wells keyword list in `ssb` and `sco` yields measured F1/F2 within 10 percent of the cited table medians at vowel midpoint, checked by the existing track-analysis tooling. `gam` unchanged.

Citations: Ferragne and Pellegrino 2010; Deterding 1997; Clopper, Pisoni and de Jong 2005; Hillenbrand 1995; Kent and Vorperian 2018.
Related: #167, #64, #69.



# 171: Varieties: per-variety nuclear tune weights, fall shape, and vowel-reduction scale

**Context.** Two results from the collection settle what a variety may change in prosody. Grabe, Kochanski and Coleman 2005: nuclear accent location is essentially invariant across Cambridge, Newcastle, and Belfast for statements and wh-questions, while nuclear accent shape is maximally variety-specific. Grabe 2004 gives nuclear tune percentages for seven dialects by four sentence types and a per-dialect truncation-versus-compression behavior for falling accents on short words. Grabe and Low 2002 and Ferragne and Pellegrino 2004: vowel-duration variability distinguishes varieties, consonant timing does not, varieties form a continuum, and vowel reduction is the mechanism.

**Decisions.**

- Pitch accent placement rules stay shared. No variety may move accents.
- `varieties/<id>/tune-weights.yaml`: for each sentence type the tune grammar already distinguishes, a weight table over the nuclear tunes in `policy/tune-grammar.yaml`, taken from the Grabe 2004 rows for the nearest measured dialect (`ssb` from Cambridge; `sco` from Glasgow where the IViE corpus reports it, otherwise Cambridge with a comment). Selection is deterministic: the highest-weight tune is chosen. The table is a documented preference order, not a sampler; sampling is a later option, off by default.
- A `falling_accent_short_word: truncate | compress` flag per variety, consumed by the existing F0 target rules where a falling accent lands on a short voiced stretch. `ssb` compresses, `sco` truncates per Grabe 2004.
- `varieties/<id>/duration-overlay.yaml`: one scalar `vowel_reduction_scale` applied to the existing unstressed-vowel duration multipliers and to the schwa-ward spectral reduction, cited to Grabe and Low 2002 as the mechanism. `gam` and `ssb` 1.0; `sco` 0.85 as an initial estimate from Ferragne 2004's lower vowel nPVI for Scottish accents, flagged as an estimate. No isochrony mechanism.
- Belfast-style rising declaratives are out of scope until a Belfast variety exists; the rise-plateau-fall tune is noted in the tune-grammar file as unsupported.

**Acceptance.** The same statement renders with the same accent locations in all three varieties; nuclear tune choice and short-word fall shape differ per the tables; `sco` shows a higher vowel nPVI than `gam` under the existing measure tooling. All three changes are traced to the cited tables.

Citations: Grabe 2004; Grabe, Kochanski and Coleman 2005; Grabe and Low 2002; Ferragne and Pellegrino 2004.
Related: #167, #66, #67, #72.



# 172: Umbrella: regional varieties as a policy layer (SSB, GAm, Scottish)

Make a speaker's regional variety (SSB, General American, Scottish Standard English first) a declarative policy layer over one lexicon, on every frontend. In this codebase `accent` means pitch accent, so the regional sense is called **variety** throughout.

The design follows Unisyn (Fitt and Isard 1998, 1999; Fitt 1999): one lexicon, a Wells lexical-set tag where General American neutralizes a distinction, and a per-variety post-lexical rule file. Vowel targets come from measured tables (Ferragne and Pellegrino 2010, Deterding 1997). Prosody follows Grabe 2004 and Grabe, Kochanski and Coleman 2005: accent placement is shared, only tune shape varies. Rhythm follows Grabe and Low 2002 and Ferragne and Pellegrino 2004: a continuous vowel-reduction scale, no isochrony mechanism. All eleven papers are in `papers/` with notes; Wells 1982 and the Unisyn user guide are listed in papers-to-find.md.

Children, in dependency order:

1. #167 selection contract and bundle layout
2. #168 lexical-set overlay
3. #169 shared vs per-variety postlexical rules
4. #170 vowel inventory overlays
5. #171 tune weights, fall shape, vowel-reduction scale

#167 first. #168 and #170 are independent of each other; #169 depends on #168; #171 depends only on #167.

Decisions already made: first varieties are `ssb`, `gam`, `sco`; `gam` is the empty bundle and must stay byte-identical; Original Pronunciation for the verse track (#157) waits until Crystal 2016 is in hand; US regional shifts (Clopper 2005) wait for a raw-Hz source.

Done when the Wells keyword sentence list renders in all three varieties on all three frontends with every difference traced to a cited table or rule.



# 173: Prosody: select accent priority from contextual POS analysis

## Problem
Qlatt currently gates accents using function/content classification and lexical stress. Contextual POS analysis from #65 enables a more detailed cited accent-priority policy, but POS alone does not determine discourse focus or contrastive prominence.

## Sources
- `papers/Allen_1987_MITalk_TTS/notes.md`, Table 10-1 (p.101): POS accent levels, including auxiliary/lexical verbs and pronoun subclasses.
- `papers/Price_1991_ProsodySyntacticDisambiguation/notes.md`: prominence is not a simple consequence of syntactic structure.
- Read the relevant O'Shaughnessy 1976 and Pierrehumbert/Ladd notes before choosing how priority affects existing accent selection.

## Scope and acceptance
- Consume canonical lexical analysis supplied by #65; do not retag words or join repeated words by spelling.
- Declare the POS/grammatical-feature-to-priority mapping and accent-selection policy in cited YAML/CEL. Cite individual table entries or their shared exact source. Distinguish source-derived values from engineering choices.
- Specify how priority changes accent eligibility and selection within a declared domain. Do not implement an unexplained numeric threshold or assume that the highest-priority word must always be nuclear.
- Define precedence with existing lexical stress, authored stress/focus directions (#152), nuclear selection, and frontend-specific eligibility. POS must not erase explicit supported user direction.
- Unknown/unresolved POS uses a declared compatibility fallback with provenance and a structured diagnostic when analysis is unavailable; reuse #65's evidence without duplicate reporting.
- Record priority selection and resulting accent decisions with exact mapping keys, token/Word identity, citations, and parent links to POS and stress evidence. Verify deterministic replay.
- Tests include auxiliary versus lexical verbs, relevant pronoun subclasses, negative elements, repeated words, unknown analysis, multiple candidate accent sites, and explicit direction controls.
- Review phrase-level accent and golden changes against current behavior. Preserve DECtalk and beauty eligibility unless an intentional frontend policy change is separately documented and tested. Run fresh bundled/inherited schema and single-parse validation.

## Ownership and dependencies
Depends on #65's lexical analysis contract. #65 retains POS tagging, homograph pronunciation, and function/content classification. #67 owns tone association and F0 anchoring; this issue owns prominence selection only. #72 owns acoustic stress-cue weighting. #152 owns the authored stress input. Coordinate those interfaces without requiring their entire features.

Reuse the existing rule engine, CEL macros, HRG transactions, collector, and diagnostics. No second interpreter or frontend-name dispatch in shared code.

Effort: M to L; finalize the accent-selection procedure against the cited sources before implementation.



# 174: Prosody: derive phrase boundaries from explicit syntactic analysis

## Problem
Current punctuation and long-phrase heuristics do not supply syntax-sensitive phrase boundaries. #65 provides contextual lexical analysis, but POS labels alone are not a parse and cannot resolve clause or attachment structure. This follow-up owns the additional syntactic evidence and its mapping to prosodic phrasing.

## Sources and limits
- `papers/Allen_1987_MITalk_TTS/notes.md`: Chapter 4 phrase-level parser and downstream phrasing architecture; inspect the relevant extraction before specifying a parser.
- `papers/Price_1991_ProsodySyntacticDisambiguation/notes.md`: clause/attachment ambiguities and their prosodic cues. Its seven-level break-index scheme is a historical scheme, not an automatic replacement for the current frontend vocabulary. Verify quantitative pause units and conditioning against the primary paper before using extracted numbers.
- `papers/Wightman_1992_SegmentalDurationsProsodic/notes.md` and the Pierrehumbert/Ladd notes: consult for boundary interpretation and downstream realization.

## Scope and acceptance
- Define a bounded, cited syntactic analysis that consumes #65's lexical candidates/features and produces explicit clause/phrase evidence over canonical word identities. Specify supported constructions and unresolved alternatives; do not claim full parsing from POS adjacency alone.
- Declare linguistic parsing/chunking decisions and syntax-to-boundary policy in YAML/CEL using existing HRG machinery. Any necessary generic host operation must be language-independent, validated, and documented.
- Establish an explicit mapping between source-paper boundary categories and the selected frontend's break vocabulary. Distinguish accent domains, intermediate phrases, and intonational phrases; BI1/BI2 must not implicitly reset an IP.
- Define precedence with punctuation, existing long-phrase grouping, and authored score boundaries/caesurae (#153). Record any intentional change to existing boundary behavior.
- For unsupported or ambiguous structure, preserve a declared compatibility/neutral phrasing fallback and explain the unresolved analysis. Do not invent certainty about attachment or semantic intent.
- Every selected syntactic grouping and boundary has stable identity, citations, rule/key evidence, and ancestry to the lexical/source evidence. Verify replay and no loss of repeated-word or normalized multiword ownership.
- Evaluate on a frozen set with development and held-out examples, including contrasting clause structures, attachment ambiguities, punctuation controls, unknown lexical analysis, short/long phrases, and authored boundaries. Report boundary metrics, coverage, unresolved cases, and baseline comparisons; retain all failures.
- Verify downstream pause, duration, and tone-association behavior through their existing contracts. Do not copy Price's observed pause occurrence or duration statistics directly into unconditional synthesis constants. Review golden changes and validate bundled/inherited schemas in a fresh process.

## Ownership and dependencies
Depends on #65's lexical-analysis interface and requires an explicit syntactic-analysis design before implementation. Merged #131 / PR #137 keeps existing phrase grouping policy in CEL; preserve that ownership. Coordinate with #67 for tone domains/association, #63 for boundary duration, and #153 for authored score boundaries. POS-driven accent priority is a separate follow-up; #65 does not deliver this phrasing feature.

No new general parser service, learned model, training corpus, or runtime plugin system is implied. If source review shows that the bounded design needs a larger parser foundation, groom that dependency explicitly rather than hiding it in boundary rules.

Effort: L; parser coverage and evaluation contract require further grooming.

