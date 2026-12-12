
# 90: 740 semantics and registry artifacts carry no structured citations; the DSP equations are invisible to provenance

## Problem
Rule-level citation discipline is complete: all 201 rules across the three rulepacks carry a structured `citations:` array. Everything below the rule layer has none. The `realize:` expressions, `params:`, `constants:`, and registry primitives are where the actual Klatt equations live, and AGENTS.md asks only for a `# Fant 1960 Table 2.34-1` comment on them. A comment cannot flow into `ProvenanceCollector`, so none of it reaches `explain` output or `--strict-citations`. Separately, 188 citation instances point at reverse-engineered DECtalk C source (`ph_aloph.c`, `p_us_tim.c`, oracle traces). Those are legitimate primary sources, but nothing distinguishes them from published papers, so it is impossible to ask "which rules rest on published research and which rest on someone else's binary."

## Evidence (audit of 67 YAML files)
| Artifact class | Total | With citations | Uncited |
|---|---|---|---|
| Rules | 201 | 201 | 0 |
| `realize:` entries | 191 | 0 | 191 |
| `params:` + `constants:` | 240 | 0 | 240 |
| Registry primitives / graph nodes | 309 | 0 | 309 |
- Citations naming papers absent from `papers/`: Turk & Shattuck-Hufnagel 2007 and Goldman-Eisler 1968 (`qlatt-english/phases/duration.yaml`), Lindblom 1963 and Moon & Lindblom 1994 (`phases/formant.yaml`), Labov, Ash & Boberg 2006 (`phases/normalize.yaml`).
- One citation with no source: "Standard diphthong decomposition for formant synthesis" in `phases/structural.yaml`.
- 20 distinct engineering-estimate labels (25 instances); the same pitch-ceiling clamp estimate appears four times across two frontends.

## Acceptance criteria
- The semantics schema (`src/semantics/types.ts`) and registry schema accept `citations:` on realize rules, params, constants, and primitives; the loader rejects a realize rule without one (or with an explicit `engineering estimate` marker).
- A citation schema that distinguishes `kind: paper | source-code | oracle-trace | engineering-estimate`, with `paper` entries validated against `papers/` folder names at load time.
- Every semantics realize evaluation carries its citations into provenance once the semantics stage emits decisions.
- The five missing papers are added to `papers-to-find.md` or their citations corrected.
- `scripts/audit-citations.ts` (checked in) reports the table above so the count is tracked.

Effort: M for schema and loader, L for filling in 740 citations (can be done per experiment).



# 91: Four of seven provenance stages emit nothing; frame lowering onward is dark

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



# 92: Umbrella: make clamps, fallbacks, and degraded audio execution observable

## Problem
Survivable clamps, substitutions, failed realization, and dropped audio work must be observable through structured diagnostics. Normal cited policy choices need provenance and, where appropriate, info diagnostics; they are not automatically degradation warnings. A provenance record does not substitute for a warning about degraded output.

This umbrella replaces the old line-number checklist with six bounded deliveries. The previous blanket estimate of S per bullet and acceptance of "warn or provenance" did not distinguish these contracts.

## Children
- [ ] #160 — Frontend: report rate clamping and resolve missing rate/F0 policy values
- [ ] #161 — Frontend: make pronunciation and inventory substitutions observable
- [ ] #162 — Semantics and interpreter: report realization failures and scheduling omissions
- [ ] #163 — Runtime: report incomplete graph construction and unresolved bindings
- [ ] #164 — HRG lowering: explain transition truncation and time projection
- [ ] #165 — Rendering: report pre-encoding clipping and fail audio lint on clipping

## Evidence and original-checklist disposition
Source observations were made in local checkout 7d1fcdc6 on 2026-09-08; remote master was newer. Recheck the candidate before implementing. Historical diagnostic call counts and line numbers are not current evidence.

| Original category | Owner / disposition |
| --- | --- |
| Requested speech-rate clamp | #160; include reference-rate normalization |
| Unknown inventory phone becomes SIL | Removed in inspected source: now E_INVENTORY_PHONEME_UNKNOWN; preserve regression in #161 |
| Stress target swap and consonant variant chain | #161; secondary-stress projection already has diagnostics/provenance and must not be duplicated |
| Interpreter ramp/step choice | #91 normal policy tracing; coordinate #87 |
| CEL errors at frame scheduling and graph initialization | #162; report the actual fallback/omission, not an assumed default |
| Missing AF / PLSTEP | #162 contract check; current interpreter branch concerns telemetry, physical burst processing is in the graph; coordinate #36 |
| Malformed final frame / zero duration | #162 |
| Dropped connections and unresolved bindings | #163 |
| Port and channel-count defaults | #163 validates missing/invalid versus intentional defaults; #91 traces valid choices |
| Continuation-rise 8/5 Hz defaults and undershoot floor | #160; required-policy validation versus intended nonnegative formula |
| Dropped/shortened transitions, spans, carry-over, trajectory windows, contour bounds, negative times | #164; explicit F0-point clamp and coincident-point warnings already exist |
| Experiment childGraph or parentGraph selection | #91: normal inheritance provenance |
| PFE ndbScale/sign defaults | #91: establish reachability before tracing; parallel-formant schema already requires both, so do not assume active degradation |
| WAV hard clipping and lint gate | #165; measure before PCM encoding |
| Transcription console.warn | #161; distinguish ordinary G2P fallback from empty pronunciation becoming silence |

## Shared acceptance and closure
- Each child uses existing Diagnostics/ProvenanceCollector with stable codes, structured affected-object context, requested/applied values where meaningful, and cited policy ancestry where relevant.
- Warnings describe survivable degradation; normal choices receive provenance/info as appropriate; invalid required configuration fails explicitly.
- Each distinct behavior has a triggering regression and a normal-path control asserting actual output/failure as well as reporting. Tests must not merely count logger calls.
- Repeated per-frame events are bounded within a run and retain useful counts/context rather than crowding unrelated observations out of the 200-entry buffer.
- All original categories remain accounted for above. Close when the six children are complete and preserved/removed paths are supported by candidate evidence. Normal-choice provenance work is explicitly owned by #91 and is not a hidden dependency for closing these diagnostics deliveries.

## Order and related ownership
Start with #160/#161, then #162/#163. Give #164 a separate boundary-contract review. #165 can proceed independently after establishing its tracked lint baseline; the inspected lint script was untracked and must not be silently adopted.

#91 owns broad stage/normal-choice provenance and consumes child-owned substitution/boundary records without a second collector. #87 owns host-neutral scheduling, #36 PLSTEP policy, #124 diagnostic presentation, and #79 render-backend placement. This umbrella does not require their wholesale implementation.



# 94: Rule coverage report, rulepack linter, and a full-corpus citation gate in CI

## Problem
There is no rule linter, no rule-coverage report, no dead-rule detection, and the citation gate runs against three phrases in CI. The raw material for coverage exists: `utterance.ruleAttempts()` records every attempt with `fired` or a specific failure status, and `whyNotRule` exposes it per item, but nothing aggregates it. `scripts/check-strict-citations.ts` has no `package.json` script and no workflow step; it reaches CI only through `test/strict-citations-check.test.ts` with `--limit 3`.

## Evidence
- `src/declarative-frontend/hrg/utterance.ts:512-518` (`ruleAttempts`); `hrg/tooling.ts:69` (`whyNotRule`)
- `scripts/check-strict-citations.ts`; `test/strict-citations-check.test.ts`; `.github/workflows/ci.yml:27-37` (no rule step)
- `--strict-citations` in `scripts/explain-phrase.ts:433` inspects only the filtered output window, so it passes trivially with `--stage` or `--range`.

## Acceptance criteria
- `scripts/rule-coverage.ts` runs a corpus through each frontend and reports, per rule: fire count, attempt count, and the most common failure status; rules with zero fires are listed. Report checked in under `reports/` and regenerated by a script.
- `scripts/lint-rules.ts` runs `validateDslSpec` on every frontend and prints warnings; exits non-zero under `--strict`.
- `npm run check:citations` runs the full linguistic corpus; CI runs it and `lint-rules --strict`.
- `--strict-citations` evaluates all decisions regardless of filters.

Effort: M.

## Normalization ownership (#38)
#38 will add normalization rules and fixtures, with final coverage reconciliation in #149. Include those phases/readers in this issue's eventual coverage/lint/citation tooling. Repository-wide reporting and CI remain owned here; normalization children must provide their own focused provenance/validation proof.



# 95: Explain tool: answer questions about parameters and time, render the DAG, link citations to notes, show CEL source, diff runs

## Problem
The explain CLI answers "why did decision d000045 happen." Users ask "why is F0 142 Hz at 340 ms." A 6000-node DAG is printed as a flat list. Citations are strings that resolve to `papers/<folder>` about 90 percent of the time but are not linked. The rule's CEL source is available to the engine and never printed. There is no way to see what moved when a policy value changes. The most valuable existing flag, `--why-not <rule> --item <id>`, is undocumented.

## Evidence
- `scripts/explain-phrase.ts:102-191` (flags); undocumented: `--phrase`, `--frontend`, `--speaker`, `--item`, `--field`, `--field-phase`, `--field-boundary`, `--why-not`, `--phase-views`, `--verify-replay`, `--tooling-only`.
- `src/declarative-frontend/hrg/provenance-query.ts` already has `whyParamAt`, `whyFeature`, `decisionChain`.
- Arg parser is positional-greedy (`:113-119`): a flag consumes the next token unless it starts with `--`.

## Acceptance criteria
- `--why-param <P> --at <ms>`: walks from the scheduled value at that time back through frame, realize expression, lowering decision, and the rules that set the segment feature (depends on the provenance-coverage issue for the semantics and interpreter hops).
- `--format dot` and `--format html` render the decision DAG with stage coloring; the HTML view is self-contained.
- Citations resolve to `papers/<folder>/notes.md` links in HTML and JSON output; unresolved citations are flagged.
- `--why` prints the rule's CEL `select`, `where`, and `apply` source.
- `--diff <a.json> <b.json>` reports decisions added, removed, and changed in value, grouped by rule.
- The arg parser accepts `--flag=value` and does not swallow the phrase.
- AGENTS.md and `docs/README.md` document every flag.

Effort: M. Split per bullet.



# 96: Auto-generate "the grammar of this voice": a cited spec document from each rulepack

## Problem
All 201 rules have citations, tags, phase membership, CEL source, and policy params, and the phase order is data in `pipeline.yaml`. A generated specification document per frontend (phases in order, each rule with its condition in prose or CEL, its effects, its tag, and its citations linked to `papers/<folder>/notes.md`; the inventory; the policy params with their citations; the engineering estimates collected in one appendix) is nearly free and would be the best artifact for reviewing a frontend and for comparing `qlatt-english` with `dectalk-english`.

## Acceptance criteria
- `scripts/generate-voice-spec.ts <frontend-id>` writes `docs/voices/<frontend-id>.md` (and optionally HTML).
- The document is regenerated in CI and a stale copy fails the build, so it cannot drift.
- Engineering estimates and source-code citations are listed in separate appendices so the research debt is visible at a glance.
- The same generator produces a synthesizer spec per experiment (params, constants, realize rules with citations, graph nodes) once semantics citations exist.

Effort: S to M.


## Cross-epic reconciliation (2026-09-08)

Generate from the resolver/compiler's resolved representation and source map (#141/#227/#224); do not implement another include/extends/overlay resolver. Show effective inherited/overridden definitions with their declaring document spans, citations and package identities. #248 supplies relocation-stable source identity.

Frontend generation follows #227's stable introspection surface; backend generation follows structured citations #90 and the resolved experiment representation. No native host or complete language-package implementation is required. The generated document is a view of the executable specification, not a second normative policy source. Add a fixture with inheritance/overrides to prove that the generated value and source are the ones execution consumes.



# 97: In-browser provenance explorer in the dev harness

## Problem
`index.html` offers a single read-only Diagnostics textarea; `test/test-harness.js` has no reference to provenance, explain, citations, or decisions. Nothing anywhere renders decisions, citations, or the DAG. The CLI already emits the JSON an explorer needs.

## Evidence
- `index.html:70` (Diagnostics textarea), `:82` (loads `test/test-harness.js`); `test/test-harness.js` (106 lines).

## Acceptance criteria
- After a Speak, the harness shows the decision list filterable by stage, rule, subject, and time; clicking a decision shows its ancestry, citations (linked to notes), and the rule's CEL source.
- A parameter timeline (F0, F1 to F3, AV, AF, AH) where clicking a point runs the "why is this value here" query.
- Accessible: keyboard-navigable tree and table, live-region status, no color-only encoding (the owner uses a screen reader).
- Built from the same JSON as the CLI; no second provenance format.

Effort: M.



# 99: Stale explainability docs: nonexistent module, undocumented flags, phantom tts-dsl subcommands, PowerShell `--` footgun

## Problem
The explainability documentation references things that do not exist and omits things that do.

## Checklist
- [ ] AGENTS.md line 17 references `src/tts-frontend-provenance.ts`, which does not exist.
- [ ] `docs/README.md:20` advertises `tts-dsl` subcommands `run`, `validate`, and `diff`; `scripts/tts-dsl.ts:43-55` implements only `phases`, `field`, `why-not`, `replay`, `explain`.
- [ ] AGENTS.md's explain flag table omits `--why-not`, `--item`, `--field`, `--field-phase`, `--field-boundary`, `--phase-views`, `--verify-replay`, `--tooling-only`, `--frontend`, `--speaker`, `--phrase`.
- [ ] From PowerShell, `npm run explain -- "hi" --format json` loses the bare `--` (PowerShell consumes it as its own end-of-parameters marker), so the script receives `hi json` and synthesizes the word "json". From Git Bash the flags pass through correctly. Document the `--%` stop-parsing token or a `pwsh`-safe wrapper, and add a check in `explain-phrase.ts` that warns when the phrase looks like it swallowed a flag value.
- [ ] `--strict-citations` is documented as a gate but only checks the filtered window (see the coverage issue).



# 118: Epic: improve GUI tooling with logical components and effective controls

## Outcome
Turn the current `index.html` synth harness into useful GUI tooling: a clear primary speech workflow, logical UI components, expandable advanced sections, and settings that demonstrably affect the selected synthesis path.

This is a planning epic. Implementation, branches, commits, and PRs are not part of this planning task.

## Audit basis
Source audit at `d6432b67cd512c68b3f99d47a93046d0d5cf320a`; browser interactions and audio were not exercised.
- `index.html` loads `test/test-harness.js`; its flat control grid, diagnostics textarea, and canvas have no disclosure hierarchy.
- `test/harness/controls.js` already separates control rendering, but its input listener only updates the displayed number. `runtime.js` builds speech options from rate, frontend, and speaker and schedules the resulting track.
- The hardcoded control catalog differs from `public/experiments/klatt80-baseline/semantics.yaml`: f0/F0, rd/Rd, FNZ/FZ, AB ranges, and sourceMode choices. Defaults bind before backend semantics load.
- Existing modules for runtime, experiments, speakers, diagnostics, and spectrogram are useful starting boundaries; this is not a claim that everything is one script.
- `src/tts-frontend.ts` exposes voiceQuality, speaker overrides, directionTrack, diagnostics, captureTooling, and a detailed result containing utterance and resolved speaker. The form exposes only a subset.
- Existing #97 owns the provenance explorer and parameter timeline. Reuse it.

## Proposed interaction and component plan
Keep phrase, frontend/backend/voice selection, Speak, transport state, and errors readily available. Group advanced controls into independently expandable sections for voice/prosody, source, formants/nasal/parallel parameters, settings, diagnostics, and analysis. Give each section explicit state inputs, actions, and cleanup ownership rather than reaching into a shared DOM/state singleton.

Use the existing declarative metadata and effective configuration as authority. Distinguish synthesis parameters from derived outputs and observation-only values. Show units, defaults, applicability, and when edits take effect. Do not imply a slider changes audio when its target is unsupported or unwired.

Recommended implementation order: component/state contracts and runtime lifecycle; effective parameter binding; voice/prosody and reproducible settings; diagnostic/analysis integration and #97. These are dependencies for future work, not authorization to start it.

## Child work
- [ ] #119 Accessible components and disclosures
- [ ] #122 Configuration loading and audio lifecycle
- [ ] #120 Effective backend parameter bindings
- [ ] #121 Voice, speaker, and direction controls
- [ ] #123 Reproducible settings, reset, and configuration sharing
- [ ] #124 Run-aware diagnostics and spectrogram
- [ ] #97 Existing provenance explorer and parameter timeline (reused, not duplicated)

## Completion contract
- All visible editable controls have a verified end-to-end effect or an explicit unavailable explanation; no cosmetic-only sliders.
- Native keyboard-operable disclosures, associated labels, meaningful headings, sensible focus retention, and concise status announcements. Plot information has a textual/table equivalent.
- Selection changes, repeated Speak, Stop, and failed loading cannot silently leave settings, audio, and displayed results describing different runs.
- Settings can be reset and reproduced without implicitly starting audio; per-run results retain their effective input/configuration snapshot.
- Provenance uses the existing collector/query formats and citations; runtime observations remain distinguishable from causal explanations.
- Focused component/integration checks cover actual control-to-engine contracts, async races, disclosure/focus behavior, and settings round trips. Browser acceptance covers supported frontends/backends, keyboard use, and actual audio behavior. Follow repository build prerequisites for full tests during implementation.

## Boundaries
No framework migration is prescribed. No new synthesis research, arbitrary DSP constants, backend rewrite, or external-repository work. Expose existing capabilities with their existing validation; any missing engine capability requires a separately scoped decision. The audit identifies source-level gaps and race risks, not runtime reproductions.




# 119: GUI: organize the harness into accessible components and disclosures

Parent: #118

## Problem and source evidence
At `d6432b67cd512c68b3f99d47a93046d0d5cf320a`, `index.html` places speech selection and a flat generated control grid in one panel, followed by diagnostics and spectrogram. `test/harness/controls.js::renderControls` creates labels without associating them with the generated input IDs. `test/harness/state.js` constructs AudioContext and captures DOM nodes at module import. Existing harness modules already separate some responsibilities, but share mutable state and DOM ownership.

## Scope
Build a coherent GUI shell around those existing responsibilities: speech/transport, frontend/backend/voice selection, advanced synthesis controls, voice/prosody, settings, diagnostics, and analysis. Extract explicit component inputs/actions and mount/dispose contracts. Keep run state separate from UI disclosure state and from runtime resources. Framework choice is not dictated by this issue; preserve the existing stack unless a concrete need is established.

## Acceptance
- Primary speech actions and current status remain easy to find; advanced sections expand/collapse independently with native details/summary or equivalent accessible semantics.
- Collapsing a section preserves its edits and does not change synthesis; reopening does not add duplicate listeners or restart audio.
- Every control has an associated accessible label; groups have meaningful headings, numeric values expose units, and modes use named choices instead of unexplained integer sliders.
- Focus remains predictable after disclosure, selection changes, and errors. Keyboard users can operate the complete workflow; status updates avoid flooding live regions.
- Layout works at narrow viewport widths; analysis has textual/table alternatives rather than canvas-only meaning.
- Components own and dispose listeners/subscriptions explicitly; no additional import-time audio initialization.
- Focused DOM checks exercise disclosure state, accessible names, focus retention, and mount/dispose behavior; browser acceptance verifies the real keyboard workflow.

Coordinate shared state contracts with the lifecycle and control-binding children of #118. Do not mark a control functional merely because this shell renders it.



# 120: GUI: bind parameter controls to effective backend configuration

Parent: #118

## Problem and source evidence
Source audit at `d6432b67cd512c68b3f99d47a93046d0d5cf320a`: `test/harness/controls.js::bindControls` changes a label on input. `runtime.js::speak` reads phrase/baseF0/rate/frontend/speaker and `speakWithNewRuntime` schedules the generated track without applying the slider catalog. `bindControls` runs before experiment semantics are loaded.

The hardcoded catalog also diverges from `public/experiments/klatt80-baseline/semantics.yaml`: f0 versus F0, rd versus Rd, FNZ/BNZ versus FZ/BZ, AB -70..70 versus 0..80, and sourceMode 0..1 versus 0..2. Some current controls name runtime/derived values rather than declared input parameters. Aliasing everything by capitalization would be incorrect.

## Scope
Replace the cosmetic catalog with explicit, capability-aware bindings for the active effective configuration. Inventory each retained control's input or runtime target, units, range, default, source, and application time. Use resolved semantics/graph metadata, including inherited and generated formant-bank parameters, rather than another hardcoded backend schema. Keep derived outputs read-only unless an existing supported override boundary exists.

## Acceptance
- Every editable control reaches a supported synthesis boundary. Unsupported controls are omitted or disabled with a reason; no silent no-ops.
- Show effective versus requested values, reset-to-effective-default behavior, and whether an edit affects the next utterance or a supported live parameter.
- Define precedence among frontend-generated frames, speaker settings, and explicit overrides. Preserve automatic contours by default; an intentional override is visible and traceable, not a blanket replacement of frame parameters.
- Numeric inputs and sliders agree, enforce the declared domain, and use canonical parameter names. No invented ranges or magic defaults where metadata is absent.
- Switching experiments recomputes available controls/defaults and visibly handles incompatible overrides; initialization order cannot leave initial fallback values pretending to be backend defaults.
- Group source, formant/bandwidth, nasal, and parallel controls through the component shell. Provide access to supported parameters missing from the old catalog without exposing internal derived values as knobs.
- Tests change representative controls and inspect the resulting scheduling/parameter boundary, including an unchanged default control case, invalid values, and backend switching. Audio acceptance demonstrates the intended effect; label updates alone are insufficient evidence.

Depends on shared component/run-state contracts in #119 and the lifecycle child of #118. Preserve the existing scheduling semantics and provenance/diagnostic requirements.



# 121: GUI: expose supported voice, speaker, and direction controls

Parent: #118

## Problem and evidence
At `d6432b67cd512c68b3f99d47a93046d0d5cf320a`, `src/tts-frontend.ts::TextToKlattTrackOptions` accepts voiceQuality, directionTrack, and either a named speaker or SpeakerProfileOverride. Its detailed result includes utterance and resolvedSpeaker. `src/speaker-profile.ts` declares base_f0_hz, formant_scale, rd_default, and spectral_tilt_offset_db. The current `test/harness/runtime.js::speak` supplies only rate, frontendId, and an optional named speaker; transition duration is fixed at 30 in the call.

`src/input/direction-track.ts` already supplies parseDirectionTrack and canonical serialization, plus global and anchored direction types. This is an existing engine surface, not a request to invent another prosody language.

## Scope
Add a collapsible voice/prosody component exposing supported voice quality and speaker-profile options, transition timing, and validated direction-track input. Start direction-track tooling with a usable validated import/editor and summary of global/anchored directives; a graphical timeline authoring system is not required here.

## Acceptance
- Discover voice-quality choices and applicable profile fields from existing frontend/configuration authorities; do not assume arbitrary strings or every frontend supports the same controls.
- Respect the current named-speaker-versus-override union. Show which mode is active and the resolved profile; do not silently combine incompatible API modes or discard the selected named voice.
- Make base F0/profile precedence clear. Validate against existing authorities, show defaults/units, and support reset without silently retaining stale overrides.
- Direction JSON uses the existing parser/serializer; present actionable validation errors and an accessible summary of scope/anchors. A phrase edit that invalidates anchors must be reported before playback.
- The actual speech request receives the chosen values; unavailable combinations are explained. Default settings reproduce the current request behavior.
- Retain the effective options, resolved speaker, and existing provenance with the run, so users can understand why the result changed.
- Focused tests inspect the submitted frontend options and resolved outputs, named/profile switching, rejected direction data, and unchanged-default behavior. Browser acceptance exercises real controls with applicable frontend configurations.

Depends on #119 and coordinates with #120 for parameter ownership and precedence. No new synthesis algorithms, affect model, or custom numeric domains are authorized by this issue.



# 122: GUI: make configuration loading and audio lifecycle explicit and reliable

Parent: #118

## Problem and source evidence
At `d6432b67cd512c68b3f99d47a93046d0d5cf320a`, `test/harness/state.js` creates AudioContext on import. `runtime.js::stop` suspends that context, while speech completion and spectrogram use independent timeouts. `experiment.js::onExperimentChange` clears the initialization promise and runtime/config references; `speaker.js::refreshSpeakerOptions` asynchronously replaces the current dropdown without a request-generation check. The entrypoint auto-pairs frontend/backend via dispatched change events.

These are source-level stale-result and lifecycle risks; this audit did not reproduce a race in a browser. Existing `test/harness-runtime-lifecycle.test.ts` covers diagnostic destruction on runtime replacement and should be preserved.

## Scope
Give audio resources, configuration loading, selected frontend/backend/voice, and each speech run explicit lifecycle ownership. Separate requested selection from the effective loaded selection and retain a stable run snapshot.

## Acceptance
- UI exposes idle/loading/ready/playing/suspended/error states as appropriate, with valid actions and recoverable errors; initialize audio under a user action.
- Define and label Stop versus suspend/resume behavior. Stopping or replacing a run cannot leave old scheduled work, completion callbacks, visualization timers, or diagnostics modifying the new run.
- Rapid frontend/backend/voice changes accept only results for the latest requested selection. Dispose resources from stale initialization rather than publishing them into active state.
- Automatic frontend/backend pairing is visible and has a defined relationship to explicit backend selection; do not silently present one selection while playing another.
- Manifest and voice-load failures have visible recovery behavior; loading cannot leave stale enabled controls or an unhandled rejection as the only indication.
- Repeated Speak has an explicit replacement/queue policy shown in the UI; choose and document it before implementation rather than allowing accidental overlapping scheduling.
- Run snapshots include the effective phrase, frontend, experiment, speaker, rate, and overrides, and are the source for diagnostics/results after settings change.
- Deterministic tests use controlled delayed resolutions to cover selection races, initialization failure/retry, repeated playback, and Stop/config replacement during a run. Preserve the existing teardown regression. Browser checks verify actual audio and status behavior.

Coordinates with #119 and is a prerequisite for reliable #120/#121 and settings/results integration. This issue is harness lifecycle work, not an engine rewrite.



# 123: GUI: add reproducible settings, reset, and explicit configuration sharing

Parent: #118

## Problem and evidence
At `d6432b67cd512c68b3f99d47a93046d0d5cf320a`, `test/harness/controls.js::applyUrlParams` restores phrase, baseF0, and known sliders. It does not restore rate, frontend, experiment, or voice. Slider defaults are applied before backend loading. `runtime.js` stores only phrase/baseF0/track/sessionId/startTime in lastRun. The current page has no complete settings reset, save, or reproducible run configuration.

## Scope
Provide settings that can be reset, saved locally, and explicitly exported/imported or shared, using the effective configuration and run snapshot contracts. Keep layout/disclosure preferences separate from synthesis configuration.

## Acceptance
- A versioned configuration includes phrase and effective frontend/backend/voice or speaker override, rate/base F0, supported advanced options, and explicit parameter overrides. Reuse canonical direction serialization from #121 rather than inventing a parallel format.
- Define and test default, saved-setting, and URL/import precedence. Restore selection first, load its capabilities, validate dependent settings, then allow synthesis; never silently clamp incompatible data or present partial restoration as complete.
- Reset an individual group or the full configuration to the selected configuration's defaults, with a visible resulting state. Resetting layout preferences cannot change audio settings.
- Save/restore failures and obsolete versions produce actionable feedback. Unknown or unavailable frontend/voice/parameter values are reported and handled explicitly.
- Restoring or importing settings never starts audio. Sharing phrase/content is an explicit user action; layout persistence alone does not imply phrase persistence.
- Export and copy the configuration associated with a completed run, not whatever edited controls happen to contain later. Include sufficient configuration identity/version information to disclose when exact reproduction cannot be guaranteed.
- Focused round-trip tests compare effective inputs before and after restoration; cover async configuration loading, malformed/obsolete data, unsupported options, reset, and absence of autoplay.

Depends on #119, #120, #121, and #122 for stable state/configuration contracts. No accounts, cloud preset service, or new persistence backend.



# 124: GUI: make diagnostics and spectrogram useful, accessible, and run-aware

Parent: #118

## Problem and source evidence
At `d6432b67cd512c68b3f99d47a93046d0d5cf320a`, `index.html` has one diagnostics textarea and a spectrogram canvas with Clear. `test/harness/diagnostics.js::updateDiagnostics` writes the legacy display without synchronizing lastDiagnostics, while the Copy handler copies lastDiagnostics. `runtime.js` attempts an automatic clipboard write after playback, and constructs diagnostic context with sliderParams: {}. `spectrogram.js` fixes FFT size to 1024 and advances the canvas by one pixel per animation frame, so there is no calibrated displayed time axis. These are source observations, not browser reproductions.

## Scope
Make existing runtime observations and analysis useful through collapsible, run-bound components. Reuse the diagnostic engine and telemetry; coordinate with existing #97 for causal provenance and the parameter timeline rather than implementing a competing explorer.

## Acceptance
- Present a readable summary and expandable detailed diagnostics, with applicable filtering from available structured data, visible errors/fallbacks, and bounded rendering. Keep observed telemetry distinct from causal provenance.
- Diagnostics consume the effective run configuration and real supported parameter context. Changing form controls afterward must not relabel an earlier run.
- Copy/export uses exactly the selected displayed run/report. Handle clipboard rejection visibly, remove automatic clipboard writes, and make Clear affect the intended view/data with defined behavior during playback.
- Spectrogram has meaningful time/frequency labeling tied to sample/audio time, useful view controls derived from analyser capabilities, a textual summary, and explicit freeze/clear behavior. Rendering stops or pauses when disposed/hidden as appropriate and remains synchronized with the run lifecycle.
- Provide a path from run/parameter observations into #97's existing provenance explorer and shared parameter timeline. Do not create a second decision schema or independently reconstructed causal explanation.
- Tests cover display/copy equality for both diagnostic modes, run identity, late callbacks after Clear/replacement, missing telemetry, and visualization cleanup. Browser/keyboard acceptance checks readable disclosure behavior and non-canvas access to essential information.

Depends on #119 and #122, consumes #120/#123 effective configuration, and integrates with #97. No new acoustic research metrics, recording subsystem, or benchmark dashboard is required here.



# 164: HRG lowering: explain transition truncation and time projection

Parent: #92

## Problem and scope
src/declarative-frontend/hrg/lowering.ts contains shortened or dropped leading/trailing transitions in addLinearTransition, sonorant/locus interval caps, carry-over limits, trajectory-window clamps, contour endpoint selection, and output-time projection. The original #92 line numbers predate refactoring.

Explicit F0-point clamping to the axis origin already emits HRG_LOWER_VALUE_CLAMPED and coincident points have a warning. Preserve these instead of adding duplicate events.

## Acceptance
- Inventory every original lowering category: short-segment transition drops; sonorant/locus interval truncation; shortened carry-over; stacked trajectory-window clamps; contour lookup pinning; explicit and mapped/output negative-time handling.
- For each, distinguish intended interpolation/domain boundaries from lost requested behavior. Trace cited normal policy; warn when a requested transition/window/time is materially altered or dropped. Do not emit a warning for every ordinary interpolation endpoint.
- Report Item identity, transition/contour kind, requested and applied window/interval/time, and limiting reason. Where time projection causes collisions, establish resulting ordering/override behavior and report loss.
- Preserve existing explicit F0 clamp/collision coverage and validate remaining output-time projection paths separately.
- Test short and sufficient segments, truncated and intact carry-over/windows, in-range and out-of-range contour/time cases, and collision/order outcomes. Include initial-silence offsets in absolute-time assertions and use configured-policy plus unchanged-policy controls.
- Keep reporting bounded by meaningful affected events rather than one warning per sampled interpolation point. No acoustic-model retuning or wholesale lowering refactor is required.

Effort: M-L. Normal stage-wide provenance remains #91; this child owns records needed to explain these specific boundary operations.

## Shared acceptance
- Use the existing Diagnostics and ProvenanceCollector contracts. Give diagnostic events stable codes and structured affected-object context; include requested/applied values where meaningful.
- Emit warnings for survivable degradation, cited provenance for normal policy decisions, and explicit errors for invalid required configuration. A provenance record does not replace a degradation warning. Normal defaults may warrant info diagnostics without being warnings.
- Test each distinct behavior with a triggering regression and a normal-path control, asserting the actual output or failure as well as the diagnostic/provenance. Preserve existing behavior unless this issue explicitly resolves an invalid-input contract.
- Bound repeated reporting within a run, retain affected counts/context, and avoid flooding the existing 200-entry diagnostic buffer. Do not introduce a second diagnostic or provenance framework.
- Recheck the candidate source before implementation. Grooming evidence below was inspected in local checkout 7d1fcdc6 on 2026-09-08, not certified against the newer remote master.

Naming: these are intervals on the temporal axis, not Direction Track spans, source spans, or document spans. See docs/frontend-document-model.md decision 9.



# 165: Rendering: report pre-encoding clipping and fail audio lint on clipping

Parent: #92

## Problem and scope
src/rendering/write-wav.ts toInt16 clamps samples to [-1, 1] before PCM conversion, losing evidence of the original peak and number of clipped samples. The encoded WAV alone cannot recover either value exactly.

At grooming, package.json references lint:audio but scripts/lint-audio.ts and supporting measurement work are untracked in the inspected checkout. Establish the tracked candidate baseline before implementing this child; do not overwrite or silently adopt unrelated local work.

## Acceptance
- Measure the absolute peak and count of finite samples outside [-1, 1] before conversion. Samples exactly at -1 or +1 do not count as clipped.
- Define explicit handling/reporting of NaN and infinities rather than silently converting them into PCM. Distinguish invalid samples from finite clipping.
- Return or propagate clipping statistics into the render report and emit one structured summary diagnostic for a clipped render. Preserve the existing PCM mapping for valid samples.
- Make npm run lint:audio fail when pre-encoding evidence reports clipping. Preserve any existing audio checks. Define how evidence is associated with its WAV/render and how missing evidence is reported; a WAV-only invocation must not claim exact pre-encoding clearance.
- Test no clipping, exact full scale, positive and negative overrange, peak/count accuracy, nonfinite samples, report propagation, and CLI pass/fail/missing-evidence behavior. Do not change gain or normalize audio to hide clipping.

Effort: M. Can proceed independently after resolving the lint baseline; coordinate render ownership with #79. No new perceptual metric or benchmark dashboard.

## Shared acceptance
- Use the existing Diagnostics and ProvenanceCollector contracts. Give diagnostic events stable codes and structured affected-object context; include requested/applied values where meaningful.
- Emit warnings for survivable degradation, cited provenance for normal policy decisions, and explicit errors for invalid required configuration. A provenance record does not replace a degradation warning. Normal defaults may warrant info diagnostics without being warnings.
- Test each distinct behavior with a triggering regression and a normal-path control, asserting the actual output or failure as well as the diagnostic/provenance. Preserve existing behavior unless this issue explicitly resolves an invalid-input contract.
- Bound repeated reporting within a run, retain affected counts/context, and avoid flooding the existing 200-entry diagnostic buffer. Do not introduce a second diagnostic or provenance framework.
- Recheck the candidate source before implementation. Grooming evidence below was inspected in local checkout 7d1fcdc6 on 2026-09-08, not certified against the newer remote master.

