## Problem and current architecture
There is no contextual POS tagger or homograph selector in the frontend. Function words already live in declarative `sets.function_words` in `public/rules/frontends/qlatt-english/pipeline.yaml`; `mark_function_words` in `phases/annotation.yaml` still classifies Segments by spelling alone. Ordinary dictionary lookup returns one pronunciation, and the DECtalk builder collapses pronunciation variants while discarding parsed POS.

`src/transcribe-text.ts` already creates canonical Token Items and runs the declared orthography phase before pronunciation lookup. Add lexical analysis on those Items after orthographic rewriting and before ordinary pronunciation selection, rather than introducing a separate string tokenizer between `normalizeText()` and `transcribeText()`. Preserve the single Utterance and canonical source-recognition handoff introduced by PR #158 and subsequently integrated into normal normalization.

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
- Tag active lexical Token Items after orthography and before ordinary pronunciation lookup. Preserve punctuation boundaries, occurrence identity, and available normalization/source ancestry. Cover the current canonical normalization path and supported programmatic input entry points; do not reintroduce a retired legacy normalization path.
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
- #143 and the #38 normalization migration are delivered. Consume the current normalization expansion and terminal-word-to-Token handoff; these are existing interfaces, not future implementation blockers.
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
