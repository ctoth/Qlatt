# POS tagger selection for issue #65

Decision, 2026-09-08: use **Compromise 14.16.0, `compromise/two`**, through a pinned, instrumented adapter over canonical Qlatt Tokens. Keep homograph selection and function/content policy in cited frontend YAML/CEL. This selects an implementation direction; no tagger was installed into the application and no production integration is claimed complete.

## Results

| Candidate | Target broad class, lowercase | Homograph subset | Requested grammatical feature | Browser bundle, gzip | Warm browser ms/sentence |
|---|---:|---:|---:|---:|---:|
| Natural 8.1.1 Brill | 49/72 | 15/32 | 4/14 | 676,818 bytes (661 KiB) | 0.011 |
| Compromise 14.16.0 /two | **67/72** | 27/32 | **10/14** | **123,983 bytes (121 KiB)** | 0.231 |
| winkNLP 2.4.0 + wink-eng-lite-web-model 1.8.1 | 63/72 | **28/32** | 5/14 | 1,028,143 bytes (1,004 KiB) | 0.019 |

All three browser bundles built without Node polyfills and matched their Node adapter outputs exactly on all 72 lowercase cases. Preserved-case broad-class scores were 49, 67, and 62 respectively. Node 22.18.0, Chrome 152.0.7977.66, Windows, Ryzen 9 5950X. Timing is the median (upper middle of ten samples) of per-sentence averages over complete corpus passes, after warmup. It includes adapter output extraction/alignment. These are local smoke measurements, not cross-device performance claims; single cold-load timings and raw samples are retained in JSON.

Compromise is slower, but sub-millisecond on these short sentences and substantially smaller. It led overall and exposed useful auxiliary and verb-form tags. Wink won one more case in the 32-case homograph subset, so the choice is not based on claiming uniform accuracy superiority. Natural's English distribution has only 18 listed transformation rules and failed common contextual noun/verb contrasts. Natural's direct runtime-class imports were used rather than bundling its whole NLP suite; the resulting dependency graph still includes both English and Dutch resources.

## Evaluation limits and scoring

`corpus.json` was authored and frozen before running candidates. SHA-256:
`919518685137266770ae8d681e2e9ecdf1828c81a2f5bd2a49f314d122308ca5`.

This is a diagnostic **selection set**, not a representative corpus, not measured pronunciation accuracy, and not a held-out release evaluation for #65. It scores one marked occurrence in each of 72 cases; repeated sentences can intentionally score different occurrences. Gold labels are authored grammatical judgments, not externally adjudicated corpus labels. There are 16 additional alignment probes. No model, lexicon, or tagging rule was tuned. Future implementation must use a separate held-out release set; these cases are now known development/regression material.

The common broad classes are noun, verb, adjective, adverb, and function. Function combines determiner, pronoun, conjunction, adposition, particle, and Compromise's QuestionWord; broad success does not establish the finer class or reduction eligibility. AUX and VERB merge for broad scoring but are distinguished in eight separate feature probes. Six other feature probes concern tense/verb form. Missing feature support counts as unsatisfied, not as an incorrect model prediction; Natural exposes sufficient types for 9/14 probes, Compromise 14/14, wink 8/14.

Raw native tags and the unchanged expected labels remain in `results.json`. Adapter review corrected two representation omissions: Compromise QuestionWord maps to the broad function category, and Natural's Penn MD supplies Auxiliary. The English UD convention labels negation `not` PART rather than Penn RB/adverb; the harmonized score accepts both for that case and also preserves `strictCoarseCorrect`. Without that equivalence wink scores 62/72. These corrections changed scoring adapters, not the frozen corpus or taggers. See [UD English PART](https://universaldependencies.org/en/pos/PART.html) (page explicitly describes the v1 convention).

## Failures retained

Compromise's five broad-class misses:

- actors **bow**: noun rather than verb;
- a **minute** crack: duration noun rather than adjective;
- everyone was **present**: verb rather than adjective;
- the **can**: auxiliary rather than noun;
- wrote a **will**: modal rather than noun.

It also misses past **read**, participial **read** in both `has read` and `she's read`, and lexical **can** in `they can can fish`. Its contraction analysis expands `she's read` as `she is read`, not `she has read`. These outputs must not be treated as resolved homograph evidence merely because a tag exists. Same-POS examples such as the noun readings of lead and bow still need separate pronunciation/meaning evidence; no tested package selects their pronunciation here.

## Token ownership and trace feasibility

Natural accepts our supplied word array, so all 16 probes preserve the probe tokenizer's lexical boundaries. Compromise and wink each preserve exact one-to-one lexical ownership in 10/16 string-input probes. This metric is relative to `shared.mjs`'s inspection tokenizer, not a claim that production Qlatt normalization was exercised. Apostrophe/hyphen splitting or implicit terms are visible in the retained output, not silently joined by spelling.

Compromise's `src/API/inputs.js` also accepts pre-tokenized arrays/JSON. `integration-probe.mjs` passes explicit owner IDs: ordinary/repeated words and hyphenated input retain them, but contraction processing creates replacement terms without owner fields. The production adapter must preserve the parent owner during that expansion; simply passing token IDs is insufficient. Punctuation and sentence boundaries must be supplied according to the frontend, not rebuilt by a competing tokenizer.

Compromise has meaningful lexical/context reasons. A wrapper around `world.methods.one.setTag` captured structured before/after changes without altering output on 72/72 cases. **That hook is incomplete**: initial `_fastTag`, neighbour/fallback fast paths, direct tag-set edits, removals, and contraction replacement require additional instrumentation. `3-[switch] (Noun|Verb)` does not identify which clue-table entry won; instrument that selection rather than infer it afterward. Verbose logging is process/global console output, not a production provenance API. Term IDs can be generated internally; use deterministic host ownership for replay.

Concrete source surfaces inspected in the pinned package:

- `src/API/inputs.js`, `src/API/extend.js`: pre-tokenized handoff and method overrides.
- `src/1-one/tag/methods/setTag.js`, `src/1-one/tag/api/tag.js`: tag additions, conflict removal, and explicit untagging.
- `src/2-two/preTagger/compute/tagger/_fastTag.js`: direct initial assignments.
- `.../3rd-pass/02-neighbours.js`: ordered neighbour-table lookup, coarse reason, fixed heuristic confidence 0.2.
- `.../3rd-pass/05-fallback.js`: default noun, fixed heuristic confidence 0.1.
- `.../3rd-pass/06-switches.js`: contextual clue selection and ad hoc overrides.

Do not interpret Compromise's numeric confidence fields as calibrated probabilities. Preserve a distinguishable fallback/heuristic status. Cite pinned software source and exact rule/data entry honestly; do not attach a paper citation to an upstream heuristic that the paper does not establish.

Wink's public token API provides universal POS and separates AUX/VERB but does not provide tense/participle features used here. Its runtime uses model automata, transformers, and setters (`src/wink-nlp.js:174-184, 304-308`). The inspected API did not expose a comparable named-rule decision trace. Instrumentation may be possible, but this comparison does not claim to have built it.

## License evidence

All package manifests declare MIT. Compromise and both wink package LICENSE files also state MIT. Natural's actual `Brill_POS_Tagger.js`, `Lexicon.js`, and `RuleSet.js` contain GPL-3.0-or-later notices despite the package-level MIT declaration. This is an observed source/manifest discrepancy, not a legal conclusion. Do not adopt or copy those runtime files on the assumption that the root declaration resolves it. This reinforces the technical decision against this Natural distribution; it says nothing against the Brill algorithm itself.

## Implementation choice and boundaries

1. Pin Compromise /two and supply canonical pre-tokenized input. Use an instrumented pinned source dependency or maintained patch if public hooks cannot expose all writes; do not maintain a parallel shadow tagger.
2. Carry deterministic token ownership through every implicit expansion and return analysis to the existing Utterance. Prove coverage of initial assignment, refinements, removals, fallback, and contraction derivation, including exact rule/table evidence and context parents. Existing replay records the decisions without rerunning an unpinned dependency.
3. Keep frontend tag projection, cited corrections, homograph variants/selection, and prosodic policy in YAML/CEL. Do not blindly accept an upstream default noun or broad verb tag as a resolved analysis. Do not reimplement Compromise wholesale in CEL merely to enforce the earlier over-specific issue wording.
4. Preserve Node/browser parity and run future release evaluation on fresh held-out sentences, including fine grammatical distinctions. The known misses above are mandatory regressions or explicit unresolved cases.

This is a concrete choice of Compromise, not an open three-way bake-off. Completion of the required ownership/provenance adapter remains #65 implementation work.

## Reproduce

From this directory, with Node and an installed Chrome (or set `CHROME_PATH`):

```powershell
npm.cmd ci --ignore-scripts --no-audit --no-fund
node compare.mjs
node browser.mjs
node integration-probe.mjs
node verify.mjs
node inspect-results.mjs
```

Package versions and transitive dependencies are pinned by the local lockfile; root application dependencies are unchanged. `results.json`, `browser-results.json`, and `integration-results.json` retain detailed output and failures. Bundles and node_modules are ignored. `probe.mjs` records the initial API inspection. Updating #65 is a separate explicit command (`node update-issue.mjs`), never part of the evaluation commands.

Primary documentation inspected: [Natural Brill](https://naturalnode.github.io/natural/brill_pos_tagger.html), [Compromise](https://github.com/spencermountain/compromise), [wink language models](https://winkjs.org/wink-nlp/language-models.html). Runtime source evidence comes from the exact installed package versions above.
