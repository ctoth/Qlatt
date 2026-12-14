## Problem
`ProvenanceStage` declares seven stages. On the pangram, `rules`, `transcribe`, and `frontend` emit 6173 decisions between them; `prosody`, `semantics`, `interpreter`, and `runtime` emit zero. Only four modules call `provenance.add`. Everything from frame lowering onward contains no occurrence of the string `provenance`. The question AGENTS.md promises to answer, "why is F0 142 Hz at this instant," cannot be answered past the rule layer.

## Evidence
- `src/provenance.ts:1-8` (stage list); callers: `src/input/parse.ts`, `src/transcribe-text.ts`, `src/tts-frontend.ts`, `src/declarative-frontend/hrg/utterance.ts`.
- `prosody` is unreachable by construction: `utterance.ts:158` hardcodes `stage: request.stage ?? "rules"`, so the prosody and annotation phases (`src/tts-frontend.ts:603-619, 672-687`) are stamped `rules` and `--stage prosody` can never return anything.
- Silent: text normalization (`src/g2p/text-normalize.ts:960, 926, 875, 901`), stress assignment (`src/g2p/stress.ts:34`), `syllabify()` (`src/g2p/syllabify.ts:68`), semantics realize (`src/semantics/topological-evaluator.ts:79-133`; CEL failures collect into `result.errors` at `:126` and surface only as a log string), interpreter mode selection and clamps (`src/klatt-interpreter.ts:263, 365, 377, 443`), runtime graph construction and binding (`src/klatt-runtime.ts:542-665, 948-966`; a dropped audio edge reports only via `log()` at `:647`), inventory target fallback (`src/declarative-frontend/inventory.ts:179-232`), formant-bank compilation (`src/formant-bank.ts`), experiment `extends` resolution (`src/experiments/load-experiment-config.ts:107-118`, `graph: childGraph || parentGraph` chooses the whole synth graph with no trace).
- Annotation decisions (function word, break index, accent) exist but as generic `feature_write` records, never typed `accent_assigned` or `break_inserted`.
- Four of the five `COMPACT_PRIORITY_TYPES` in `scripts/explain-phrase.ts:87-93` are never emitted (`rule_rewrite_applied` removed in `be977f92`; `semantics_rule_error_fallback`, `schedule_mode_selected`, `binding_resolved` are real events that are only logged), so the CLI's default view degrades to the first 20 tokenization writes.
- `src/transcribe-text.ts:439` uses a raw `console.warn` instead of `Diagnostics`.

## Acceptance criteria
- `recordVersionedWrite` stamps the actual phase's stage; `--stage prosody` returns the prosody decisions.
- Semantics emits one decision per realize rule per frame (or per change) with the rule's citations; interpreter emits `schedule_mode_selected` and clamp decisions; runtime emits `binding_resolved` and connection decisions; `extends` resolution emits which document won.
- Normalization steps, stress assignment, and syllabification each emit typed decisions with the table or rule that fired.
- Annotation writes gain typed decision types.
- `COMPACT_PRIORITY_TYPES` matches what is actually emitted, and `scripts/explain-summary.ts:77-79` no longer loops over a dead type.
- `--strict-citations` on the pangram still passes with the new decisions.

Effort: L. Split per stage; do the `prosody` label fix and the CLI dead-types fix first (S).

## Normalization ownership (#38)
The normalization portion of this issue is implemented by #38 and its children, especially #143 (typed decisions, exact vocabulary-key evidence and source ancestry) and #149 (complete coverage and pronunciation linkage). Keep all other provenance stages and CLI event work here. Do not independently retrofit a second normalization collector.

## Diagnostics and normal-choice ownership (#92)
#92 now tracks six bounded diagnostic deliveries. Its children own frontend rate/policy handling (#160), pronunciation/inventory substitutions and their associated provenance (#161), semantics/interpreter failures (#162), incomplete runtime graphs/bindings (#163), specific HRG transition/time boundary operations (#164), and clipping/lint (#165). Consume those records instead of adding a competing collector or duplicating events.

This issue retains broad causal stage coverage and normal-choice tracing: schedule mode selection, successful realization/binding/connection decisions, experiment inheritance, and valid port/channel defaults. For PFE ndbScale/sign defaults, establish reachability first: inspected parallel-formant schema validation already requires both. Invalid configuration and degraded execution reporting belong to #92's relevant child, not a second implementation here.

The earlier line-number evidence is historical. At the #92 grooming checkout (7d1fcdc6), unknown inventory phones already throw, secondary-stress projection already has diagnostics/provenance, and explicit F0-point clamping is diagnosed. Preserve these while auditing remaining stage coverage. Normalization ownership above remains unchanged.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Current source is no longer dark after transcription: normalization and lexical-stress ancestry are present; lowering has provenanceByFrame and whyParamAt; #161/#162/#163 diagnostic deliveries are merged. The outstanding Frame transformation chain is #228/#243-#247, inheritance origin records #251, source spans #224, and generic dependency accumulation #230. Consume those owners' records rather than retrofit a second collector. This issue retains normal semantics/interpreter/runtime decisions, stage classification and compact CLI event integration. whyParamAt currently queries lowered track values, not interpolated scheduled AudioParams: #95 must expose that distinction until interpreter tracing exists. Citation completion coordinates with #90; failure diagnostics alone are not successful-choice provenance.
