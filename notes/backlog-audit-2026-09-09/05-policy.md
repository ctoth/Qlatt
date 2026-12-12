
# 46: Tracking: residual uncited literals and frozen vocabulary in the frontend pipeline

## Problem
Track residual hardcoded speech policy from the `src/` sweep. Each speech-policy literal or closed vocabulary belongs in YAML with a citation or an explicit engineering-estimate label; compiler/protocol constraints require an explicit documented disposition. The work is split into bounded children below. Check items off only as implementation or an adopted disposition lands.

## Checklist
- [x] `src/formant-bank.ts:407-412`: generated `A{N}` params get a hardcoded `[0, 80]` dB range and `0` default while `F{N}`/`B{N}` read `freqRange`/`bwRange` from the bank. Add `ampRange`/`ampDefault` to `formantSchema` (`:53`), required whenever `parallelSource` is set. Delivery: #202. Delivered by PR #215.
- [ ] `src/formant-bank.ts`: "exactly one formant bank" compiler constraint. Audit: #203; implementation disposition remains outstanding.
- [x] `src/semantics/pfe-codegen.ts`: silent `ndbScale ?? 0` and `sign ?? 1` fallbacks. Delivery: #202. Delivered by PR #215.
- [ ] `src/tts-frontend.ts:594` rate clamp `[0.5, 2.0]` uncited; `:681,683` fallback continuation rises of 8 Hz and 5 Hz; `:791,800` `transitionMs = 30`; `:213` skipped param names `dur`, `SW`, `type`; `:589` `rate ?? 1`. Delivery: #204 and existing #160.
- [ ] `src/tts-frontend.ts:384-407`: fallback nucleus-counting syllabifier that always reports role `onset` and position `only`/`medial`; only `dectalk-english/pipeline.yaml:26` declares `syllabification:` tables. Every frontend should declare tables or fail at load. Delivery: #205.
- [ ] `src/declarative-frontend/hrg/rule-engine.ts:878` rounding triggered by the literal field name `duration`; `:898` incompressibility ratio key chosen by a TS test on the type string. Delivery: #206.
- [ ] `src/declarative-frontend/hrg/lowering.ts:32` `MIN_TRANSITION_EDGE_MS = 20` (estimate, documented `:24-31`); `:714-716` `profilePoints` must be exactly three with hardcoded roles; `:1533` `typeKey === "silence"` pause-scale gate. Delivery: #207.
- [ ] `src/input/inline.ts:21-22`: inline markup grammar is two regexes; preset names with digits or hyphens are impossible; `*word*` can only mean `strong` (`:55`); "first global affect wins" at `:30-37`. Declare an `inline_markers:` table. Delivery: #208.
- [ ] `src/g2p/lts-engine.ts:117` alphabet `A-Z` and category names in TS so accented letters become punctuation; `:214` `PROSODIC_MARKERS` rebuilt per call; `:179` space boundary and upper-casing; `:188-191,205-208` unmatched characters silently skipped with no diagnostic. Delivery: #209.
- [ ] `src/analysis/track-metrics.ts:31-35` and `src/track-analysis.ts:293-298,378` disagree on what counts as voiced; `track-metrics.ts:74` hardcodes `phoneme === "SIL"`; `track-analysis.ts:220,324,540-577` (`sw === 1`, `lfMode` universe, warning thresholds). Declare a `metrics:` block naming `voicing_params` and `silence_phoneme`. Delivery: #210.
- [ ] `src/transcribe-text.ts:366` `maxCompoundSpan = 4` with a hand-wave "citation anchor" at `:364-365`; `:382` compound joiners; `:485` bare 50 ms duration for a word with no phonemes; `:95-116` CMUdict-specific variant search order in a function documented as frontend-neutral; `:219` `/` as phonemic delimiter; `:31-39` layer citation strings. Delivery: #211.
- [ ] `src/input/parse.ts:211` `PHRASE_BOUNDARY = /[.,;:!?]/` while `TranscriptionConfig.punctuation_tokens` exists; `:527` `durationScale = 1/rate` vs `src/tts-frontend.ts:767` exponent-based rate law (two rate models); `:408,499,572` and `direction-track.ts:151` `?? 1` intensity defaults; `direction-track.ts:131,180,186` frozen vocab unions (`SpeakerSex`, emphasis levels, ToBI strength) that `policy/break-policy.yaml` and `policy/accent-policy.yaml` already cover; `direction-track.ts:313-324,346-357` uncited composition algebra. Delivery: #212 (design audit; implementation remains outstanding).
- [ ] `src/input/parse.ts:268-269,294,510,535,553` hardcoded citation attribution strings. Delivery: #213.
- [ ] `src/g2p/index.ts:31-38` G2P layer order as control flow. Delivery: #214.

Effort: S each.

## Normalization ownership (#38)
#38 has been split into a CEL/HRG normalization epic with eight child issues. Abbreviations, initialisms and table-matching conventions are included in #149; this issue retains its existing LTS, compound-recovery, inline-input and other residual-policy checklist. No checklist item here is completed by issue filing.

## Split delivery map

Split authorized on 2026-09-08. #202 is the first implementation delivery. This tracker stays open until every residual item is delivered or explicitly resolved with evidence. Issue filing alone completes no checklist item.

#203 and #212 are bounded design audits, not authorization to implement an unresolved bank namespace or rate/input contract. Their closure alone does not complete the corresponding parent item; record adopted decisions and implementation follow-ups here.

| Child | Scope |
| --- | --- |
| #202 | Formant banks: declare amplitude ranges/defaults and reject missing PFE coefficients |
| #203 | Design audit: classify the single-formant-bank compiler constraint |
| #204 | Frontend: declare residual rate defaults, transition overrides and parameter exclusions |
| #205 | Frontend: require syllabification tables and remove the nucleus-counting fallback |
| #206 | HRG scalars: declare rounding and incompressibility fallback policy |
| #207 | HRG lowering: declare profile roles and pause eligibility |
| #208 | Inline input: declare marker syntax, emphasis mapping and affect precedence |
| #209 | LTS: declare input categories, case, boundaries and prosodic markers |
| #210 | Track analysis: share declared voicing, silence and warning policy |
| #211 | Transcription: declare compound recovery and dictionary adapter conventions |
| #212 | Design audit: reconcile Direction Track rate, vocabulary and composition policy |
| #213 | Input provenance: source attribution from owning policy resources |
| #214 | G2P: declare pronunciation layer priority |
| #160 (existing) | Rate/reference diagnostics and required continuation-rise policy |

Current-source audit: the old MIN_TRANSITION_EDGE_MS literal is already represented by lowering.transitions.min_transition_edge_ms; #207 verifies that existing migration and owns the remaining profile/pause policy. #149 is closed; normalization ownership stays with the #38 delivery rather than being duplicated here.

First delivery: PR #215 merged as `6b470360ec7975f639ab668031746aed43dbaec9` and closed #202. Only amplitude parameter configuration and PFE coefficient fallbacks are complete; all other checklist items remain open.



# 203: Design audit: classify the single-formant-bank compiler constraint

Parent: #46. This child covers only the scope below; it does not close the parent tracker.

Use existing YAML loaders, CEL/HRG, diagnostics and provenance contracts. Cite speech policy or label engineering estimates explicitly. Preserve unrelated behavior and extending frontend declarations. Implementation requires focused failing regressions, fixes, and the applicable repository gates.

## Scope
Read-only design audit of src/formant-bank.ts's exactly-one-bank check. Generated names such as F1, A1 and cascadeF1 currently share a namespace. Removing the check alone risks collisions.

## Deliverable and acceptance
- Trace generated node/parameter/rule names and all consumers; demonstrate the collision behavior for two banks using concrete source references or a disposable probe.
- Distinguish an acoustic policy restriction from a compiler naming constraint. Record the compatibility cost and required ownership of any namespace change.
- Produce a reviewable recommendation for retaining/documenting the constraint or adding multiple banks, with a complete proposed naming/caller migration contract if expansion is recommended.
- This issue delivers an audit only. It does not authorize a namespace redesign, and closing it does not complete the bank-cardinality item in #46. Record the adopted decision and any implementation follow-up in the parent before that item is checked off.



# 204: Frontend: declare residual rate defaults, transition overrides and parameter exclusions

Parent: #46. This child covers only the scope below; it does not close the parent tracker.

Use existing YAML loaders, CEL/HRG, diagnostics and provenance contracts. Cite speech policy or label engineering estimates explicitly. Preserve unrelated behavior and extending frontend declarations. Implementation requires focused failing regressions, fixes, and the applicable repository gates.

## Scope
src/tts-frontend.ts still uses rate ?? 1 and transitionMs=30 at public entry points, and excludes dur/SW/type by literal name while deriving parameter keys. (The 0.5/2 rate clamp was removed on 2026-09-08; there are no rate bounds to declare.)

## Acceptance
- Move the default rate into cited frontend policy; runtime reads the selected frontend's value. Preserve current bundled values and explicit caller overrides. Do not introduce rate bounds.
- Use the existing lowering.transitions.default_transition_ms declaration when the caller omits an override, rather than overwriting it with a TypeScript default. Preserve configured transition scaling and fallback reporting already required by #70.
- Declare the excluded parameter names in the owning configuration, or derive them from existing schema metadata where that already expresses the same distinction. No frontend-name branches or second registry.
- Validate finite defaults/bounds and required declarations, and test changed policy values, omission, explicit overrides, inherited frontends and unchanged controls.
- Coordinate with #160: that issue owns rate/reference diagnostics and removal of 8/5 Hz continuation fallbacks; this child owns the remaining declarative defaults/bounds and parameter-selection policy. Avoid duplicate diagnostics or competing rate configuration.




# 205: Frontend: require syllabification tables and remove the nucleus-counting fallback

Parent: #46. This child covers only the scope below; it does not close the parent tracker.

Use existing YAML loaders, CEL/HRG, diagnostics and provenance contracts. Cite speech policy or label engineering estimates explicitly. Preserve unrelated behavior and extending frontend declarations. Implementation requires focused failing regressions, fixes, and the applicable repository gates.

## Problem
src/tts-frontend.ts:createStructure still substitutes nucleus counting when syllabification tables are absent, assigning every role onset and only/medial positions. DECtalk declares tables; Qlatt relies on the fallback.

## Acceptance
- Every bundled frontend supplies or inherits cited syllabification tables consumed by the existing syllabifyWord implementation. Author Qlatt phone mappings against its own inventory; do not blindly copy incompatible DECtalk symbols.
- Require valid tables when loading an executable frontend, in synchronous and asynchronous paths. Keep low-level programmatic rule fixtures independent of unrelated frontend resources.
- Remove the fallback and preserve shared Word/Syllable/Segment identity and source ancestry.
- Test multisyllabic words, onset/nucleus/coda roles, first/medial/last/only positions, missing/malformed tables, and inherited qlatt-beauty loading. Include a second word so local phone indexing cannot accidentally read the first word's segments.
- Identify intended annotation corrections explicitly; run affected input-anchor, schema, single-parse and frontend regressions.



# 207: HRG lowering: declare profile roles and pause eligibility

Parent: #46. This child covers only the scope below; it does not close the parent tracker.

Use existing YAML loaders, CEL/HRG, diagnostics and provenance contracts. Cite speech policy or label engineering estimates explicitly. Preserve unrelated behavior and extending frontend declarations. Implementation requires focused failing regressions, fixes, and the applicable repository gates.

## Scope
The old MIN_TRANSITION_EDGE_MS literal has already moved to lowering.transitions.min_transition_edge_ms on current master. Remaining evidence is the profilePoints three-role requirement in src/declarative-frontend/hrg/lowering.ts and the type == silence pauseScale gate.

## Acceptance
- Make pause-scale eligibility use the selected inventory/rulepack's declared silence identity or an authored eligibility expression, preserving punctuation pauses and ordinary-segment controls.
- Declare the profile role order and count in the owning F0 model schema, and validate against the consuming model's contract before lowering. Preserve the DECtalk model's existing voiceless/plosive/stressed ordering; do not silently generalize a fixed DSP ABI.
- Verify the configured minimum transition edge is consumed, and record existing evidence rather than duplicating its completed migration.
- Test renamed silence symbols/types, pauseScale controls, malformed/missing/reordered profile declarations and valid DECtalk rendering. Include initial-silence offsets in time assertions.
- Coordinate with #164 for transition/time-projection diagnostics; that broader observation work is excluded.



# 208: Inline input: declare marker syntax, emphasis mapping and affect precedence

Parent: #46. This child covers only the scope below; it does not close the parent tracker.

Use existing YAML loaders, CEL/HRG, diagnostics and provenance contracts. Cite speech policy or label engineering estimates explicitly. Preserve unrelated behavior and extending frontend declarations. Implementation requires focused failing regressions, fixes, and the applicable repository gates.

## Scope
src/input/inline.ts hardcodes two regexes, excludes digits/hyphens from preset names, maps emphasis only to strong, and selects the first global affect marker.

## Acceptance
- Add a validated inline_markers table in the input-policy owner, consumed by the existing convenience serializer. The Direction Track remains the authoritative input representation.
- Declare marker delimiters, emphasis mapping and global-affect selection policy. Preserve existing syntax and first-global-wins behavior in bundled defaults; support preset names containing digits and hyphens without restricting the preset vocabulary in TypeScript.
- Treat configured delimiters as literals, including regex metacharacters. Validate malformed declarations and handle unmatched markers as ordinary score text.
- Test configurable delimiters/levels, multiple global markers, numeric/hyphenated presets, degree parsing, malformed text and stable word anchors. No new inline-first authoring model.



# 209: LTS: declare input categories, case, boundaries and prosodic markers

Parent: #46. This child covers only the scope below; it does not close the parent tracker.

Use existing YAML loaders, CEL/HRG, diagnostics and provenance contracts. Cite speech policy or label engineering estimates explicitly. Preserve unrelated behavior and extending frontend declarations. Implementation requires focused failing regressions, fixes, and the applicable repository gates.

## Scope
src/g2p/lts-engine.ts fixes A-Z, NUMBER/PUNCT, uppercase conversion, space padding and prosodic markers in TypeScript, and silently skips unmatched input.

## Acceptance
- Put input case mode, boundary marker, category membership/fallback and filtered prosodic markers in the cited LTS resource. Use Unicode rule keys instead of assuming only A-Z can own rules.
- Validate policy at load, cache compiled categories/marker sets with the rule resource, and migrate both bundled LTS tables without changing current English pronunciations.
- Emit bounded diagnostics for unmatched real input, identifying the original word, character and position; distinguish generated boundary markers from dropped user input. Wire diagnostics through pronounce/transcription into the existing frontend collector.
- Test Unicode rule keys, alternate categories/boundaries/case, configurable marker filtering, unmatched characters, no-rule categories and unchanged bundled words. Keep symbol normalization in its existing HRG phase.
- Local exploratory failing tests were started during #46 delivery and saved outside the clean PR; they are examples, not an approved public schema or implementation.



# 210: Track analysis: share declared voicing, silence and warning policy

Parent: #46. This child covers only the scope below; it does not close the parent tracker.

Use existing YAML loaders, CEL/HRG, diagnostics and provenance contracts. Cite speech policy or label engineering estimates explicitly. Preserve unrelated behavior and extending frontend declarations. Implementation requires focused failing regressions, fixes, and the applicable repository gates.

## Scope
src/analysis/track-metrics.ts and src/track-analysis.ts disagree on voicing; the former hardcodes SIL and the latter encodes switch/source-mode vocabularies and warning thresholds.

## Acceptance
- Add a cited metrics policy in the owning experiment/analysis configuration, including voicing_params and silence_phoneme. Both analyzers use the same selected policy for voiced/silent interval classification.
- Declare source-mode/switch interpretation and warning thresholds, using existing experiment metadata where possible. Preserve unrelated numerical measurement algorithms.
- Expose policy input through tracked callers so analysis follows the selected experiment; no frontend-name switch or parallel default registry.
- Test disagreement cases (AV and AVS separately), renamed voicing params/silence, configured thresholds/modes, nonfinite/missing parameters and duration-weighted classification with unchanged controls.
- Document any intentional change to previously inconsistent reported metrics and retain structured diagnostic evidence.



# 211: Transcription: declare compound recovery and dictionary adapter conventions

Parent: #46. This child covers only the scope below; it does not close the parent tracker.

Use existing YAML loaders, CEL/HRG, diagnostics and provenance contracts. Cite speech policy or label engineering estimates explicitly. Preserve unrelated behavior and extending frontend declarations. Implementation requires focused failing regressions, fixes, and the applicable repository gates.

## Scope
src/transcribe-text.ts contains maxCompoundSpan=4, compound joiners, empty-pronunciation 50 ms duration, CMU-specific candidate ordering, slash diagnostic delimiters, and pronunciation-layer citation strings.

## Acceptance
- Declare compound span/joiners and empty-pronunciation timing in cited transcription policy; retain current bundled values and test altered values plus no-match controls.
- Move dictionary candidate conventions to the owning dictionary/transcription resource, preserving current CMU ordering. Test exact entries, leading/trailing apostrophe recovery, trailing-dot recovery and alternate pronunciations without labeling CMU behavior frontend-neutral.
- Declare diagnostic-symbol delimiters and layer provenance attribution in the same existing resource system. Keep exact vocabulary entry/source parents through pronunciation.
- Validate malformed/missing required policy before execution, migrate bundled frontends and test inherited loading. Explicitly report any fallback to an empty pronunciation using existing diagnostics.
- Normalization abbreviation/initialism/table matching delivered under #149 is excluded; compound recovery after transcription remains here.



# 212: Design audit: reconcile Direction Track rate, vocabulary and composition policy

Parent: #46. This child covers only the scope below; it does not close the parent tracker.

Use existing YAML loaders, CEL/HRG, diagnostics and provenance contracts. Cite speech policy or label engineering estimates explicitly. Preserve unrelated behavior and extending frontend declarations. Implementation requires focused failing regressions, fixes, and the applicable repository gates.

## Scope
Audit src/input/parse.ts and src/input/direction-track.ts before migrating their residual policy: punctuation regex versus TranscriptionConfig.punctuation_tokens; local durationScale=1/rate versus frontend rate scaling; intensity defaults; SpeakerSex/emphasis/ToBI unions; and VQ composition algebra.

## Deliverable and acceptance
- Trace global and span-local rate application end to end with a concrete numeric example, including reference normalization, per-class duration effects and transition/F0 scaling. Determine whether rates are composed twice or operate at distinct scopes; record compatibility expectations.
- Map punctuation and frozen vocabularies to existing transcription, speaker, break/accent and voice-quality policy owners. Identify which symbols are protocol discriminants and which are extensible speech vocabulary.
- Inventory intensity defaults and additive/multiplicative neutral/composition algebra, with existing source citations or explicit engineering-estimate attribution.
- Produce a bounded implementation specification stating the canonical rate contract, ownership, provenance parents and focused acceptance fixtures. Preserve the direct local-affect-to-global-affect edge.
- This is a design audit only. Do not change input semantics under an unresolved rate contract. Closing the audit does not check off the corresponding residual implementation item in #46; record the adopted design and implementation follow-up there.



# 213: Input provenance: source attribution from owning policy resources

Parent: #46. This child covers only the scope below; it does not close the parent tracker.

Use existing YAML loaders, CEL/HRG, diagnostics and provenance contracts. Cite speech policy or label engineering estimates explicitly. Preserve unrelated behavior and extending frontend declarations. Implementation requires focused failing regressions, fixes, and the applicable repository gates.

## Scope
src/input/parse.ts embeds attribution strings for normalization/directions/affect/voice operations rather than using the configured policy resource's citations.

## Acceptance
- Inventory each embedded attribution and connect it to the existing policy resource or an explicitly labeled host engineering contract. No invented paper citation for a software convention.
- Carry authored citations and exact preset/vocabulary entry evidence into the existing provenance records; keep record subjects, stages and direct parent contracts intact.
- Validate required source attribution at the owning resource boundary, and test alternate configured citations, missing attribution, global/local affect and preset application ancestry.
- Run test/input.test.ts and applicable source-provenance regressions. Changes to rate algebra or vocabulary semantics belong to the separate Direction Track design/implementation work.



# 214: G2P: declare pronunciation layer priority

Parent: #46. This child covers only the scope below; it does not close the parent tracker.

Use existing YAML loaders, CEL/HRG, diagnostics and provenance contracts. Cite speech policy or label engineering estimates explicitly. Preserve unrelated behavior and extending frontend declarations. Implementation requires focused failing regressions, fixes, and the applicable repository gates.

## Scope
src/g2p/index.ts fixes dictionary, clitic, morphology and LTS priority as control flow.

## Acceptance
- Declare the ordered pronunciation layers in the cited frontend transcription/G2P resource and validate supported operations without freezing linguistic priority in TypeScript.
- Preserve the bundled dictionary -> clitic -> morphology -> LTS order; test an alternate declared priority where multiple layers can succeed.
- Keep generated pronunciations routed through the shared lexical-stress stage exactly once, retaining source layer, morphology hints and provenance ancestry. Dictionary pronunciations retain their existing stress.
- Test invalid/duplicate layers, missing required fallback resources, dictionary success, clitic/morphology success and LTS fallback. Use existing loaders and pronunciation implementations, not another plugin or rule engine.
- Coordinate with the transcription-policy child for shared resource fields and citation attribution.



# 225: Round max and min effects on millisecond scalars like every other op

## Problem
`src/declarative-frontend/hrg/rule-engine.ts` rounds a millisecond scalar (`round = scalarConfig?.unit === "ms"` after #220) for `set`, `add`, and `mul` effects, but `max` and `min` return `applyScalarOp` unrounded. A floor or cap whose operand is fractional therefore leaves a non-integer duration that the next `set`, `add`, or `mul` silently rounds, so the rounding point depends on which op happened to run last. #218 converted `duration_cap` to `op: min` and stays round-neutral only because its operand (`inherentDuration * 2.0`) is integer-valued.

## Evidence
- `rule-engine.ts` `case "max"` / `case "min"` versus `case "add"` / `case "mul"` and the default branch.
- `scripts/audit-rulepack-conflicts.ts` (2026-09-08 run) lists `duration_floor_stop_release` and `duration_floor_default` as `max` writers of `duration` after every rounded op.

## Decision
Rounding is a property of the declared scalar, not of the op. When a scalar's declared unit rounds, every effect on it rounds its result, including `max` and `min`. The post-op clamp block (`min`/`max` keys and the Klatt floor) already rounds via `roundValue`, so the change is confined to the two switch cases.

## Acceptance
- A regression on a `unit: ms` scalar shows `max` and `min` with fractional operands producing integers, and a non-rounded scalar left untouched.
- `npm run test:golden`, the corpus goldens, and the tone-association snapshots are byte-identical, or the review script in `scripts/review-restored-rule-goldens.ts` is rerun against the pre-change goldens and the changes are recorded in `docs/`.

Effort: S. Related: #206 (closed by #220; this asymmetry was noted there after that branch was cut), #218.

