## Problem and current architecture
There is no contextual POS tagger or homograph selector in the frontend. Function words already live in declarative `sets.function_words` in `public/rules/frontends/qlatt-english/pipeline.yaml`; `mark_function_words` in `phases/annotation.yaml` still classifies Segments by spelling alone. Ordinary dictionary lookup returns one pronunciation, and the DECtalk builder collapses pronunciation variants while discarding parsed POS.

`src/transcribe-text.ts` already creates canonical Token Items and runs the declared orthography phase before pronunciation lookup. Add lexical analysis on those Items after orthographic rewriting and before ordinary pronunciation selection, rather than introducing a separate string tokenizer between `normalizeText()` and `transcribeText()`. Preserve the single Utterance and the opt-in source-recognition handoff introduced by PR #158.

## Sources and model limits
- `papers/Allen_1987_MITalk_TTS/notes.md` and `chunks/chunk-160-199.md`, Appendix A pp.177-178: morphology-based candidate POS analyses and grammatical features. Chapter 4 supplies parser context; Table 10-1 p.101 supplies the later POS-to-accent mapping. The initial candidate generator is not a complete contextual tagger.
- `papers/Liu_2008_HomographDisambiguationTTBL/notes.md`: interpretable ordered transformations and error-driven template learning. Its reported 80-90% results are for Mandarin polyphones and assume an existing POS tagger; they are not an English accuracy target. Training TTBL is outside the initial implementation.
- Yarowsky (1994), *Homograph disambiguation in speech synthesis*, SSW 2, pp.244-247: local syntax and more distant collocational evidence in decision lists. Primary source: https://www.isca-archive.org/ssw_1994/yarowsky94_ssw.html . Extract the specific procedure before implementing it; distinguish manual engineering rules from learned rules.
- Price (1991) supports the separate syntactic-phrasing follow-up #174. POS labels alone are not a syntactic parse.

POS alone cannot resolve every example: record and live have useful cross-POS contrasts; read requires tense/context within verbs; lead and bow can require meaning/context within nouns. V1 supports a declared inventory and cited contextual rules, with explicit unresolved outcomes, not unrestricted semantic disambiguation.

## Scope and acceptance
### Canonical lexical analysis
- Declare POS/context phases, tag vocabulary, lexical candidates, grammatical features, and contextual rules in included frontend-owned YAML/CEL. Use existing loader, CEL/macros, HRG transactions, and rule scheduling; no second interpreter or runtime plugin registry.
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

1. Lexical analysis representation, schema, candidate/context rules, and canonical identity handoff.
2. Contextual pronunciation selection and fallback/precedence contracts.
3. Function-word integration, complete provenance/replay verification, frozen evaluation and compatibility/golden review.

Separate follow-ups: #173 (accent priority) and #174 (syntactic phrasing). Full parsing, learned-model training, unrestricted word-sense disambiguation, and general NLP service infrastructure are outside this implementation.
