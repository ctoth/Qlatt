# Qlatt backlog source audit — 2026-09-09

Audited master/local HEAD: `ad9c73d5968e3491e98e9cccf7979703900e2e4e`.

Reviewed all 95 originally open issues. Updated 60 existing bodies, closed #225 as not planned, opened #257 and #258. Final remote bodies verified against saved published copies.

## Readiness and limits

This is source-backed grooming, not an implementation certification. Scientific model changes retain explicit source/calibration prerequisites; this pass inspected repository paper notes, not every primary-paper passage. Implementation gates must run in each candidate checkout. No production code or tracked documentation was changed by this audit.

- #48 and #229 await user decisions requested during grooming; their bodies were left unchanged.
- #230 explicitly owns demand evaluation, value-cache invalidation and cache-hit provenance required by the adopted attribute model.
- #236 has PR #255; #243 has PR #256; #99 has PR #104. Continue those deliveries rather than duplicate them.
- Native baseline #89 consumes tracks independently of frontend migration; #258 covers the remaining shipped models. #250 owns native text construction.
- Resource placement uses standard URLs and adapters under #78/#248, shared inheritance #251 and validation #252. ESM module resolution alone does not supply native resource preparation.
- #257 supplies the missing shared-renderer forwarding of already-supported speaker and Direction Track options.

## Runtime evidence

`scripts/probe-backlog-scalars.ts` ran against unchanged current source: max yields ms=11/non-ms=10.6; min yields ms=10/non-ms=10.4. Both already round millisecond fields. Ordered multiplication yields 2 versus 1 in the reversed case, disproving an automatic equivalence to a commutative product fold.

## Per-issue disposition

### 01-models

**[#41](https://github.com/ctoth/Qlatt/issues/41) — Updated: DECtalk dictionary build encodes phoneme merges and mapping tables in TypeScript literals**

Current consumer #65 needs preserved pronunciation candidates; discard logs cannot supply them. Keep ordinary dictionary output compatible and preserve POS-conditioned alternatives with stable candidate identity, source POS mapping and lexical stress in an explicit candidate artifact/adapter agreed with #65. Include repeated spelling/different POS and same-POS variants. Coordinate resource placement with #141 rather than adding another shared root. The existing hardcoded tables and collapse remain in scripts/build-dectalk-dict.ts; a data move must not silently choose new phonological merges.

**[#48](https://github.com/ctoth/Qlatt/issues/48) — Retained after review: Delete src/klatt-synth.ts, the dead parallel synthesizer**

Decision pending: retire legacy KlattSynth while preserving useful fixtures, or retain it as a documented reference. No disposition presumed.

**[#60](https://github.com/ctoth/Qlatt/issues/60) — Updated: Quantal and perceptual validation diagnostics (Chistovich 3.5 Bark, Iseli bandwidth estimator, Stevens thresholds)**

The current track contains synthesizer controls, not measured H1/H2 or nasal audibility. Do not equate formant spacing with an invalid vowel, or a pole/zero frequency difference with a dB audibility measurement. Before numerical warnings, specify the observable quantity, model applicability, conditioning, and cited threshold; unsupported measurements must be reported unavailable, not guessed. Source notes attribute B = 80 + 120*F/5000 to Mannell 1998 as used by Iseli for harmonic correction, not a universal physiological bandwidth validity bound. Keep model target retuning out of diagnostics; a backend realize value cannot retroactively replace frontend inventory targets. #210 owns common classification/analysis policy; #165 owns the tracked lint entry point and clipping. Required source/measurement disposition belongs in this issue before implementation; no new arbitrary multiplier is approved.

**[#62](https://github.com/ctoth/Qlatt/issues/62) — Updated: van Santen sums-of-products duration model as a selectable alternative to the Klatt rules**

Current duration is an ordered series of effects with per-effect rounding, Klatt floors, standard total-duration rate multiplication, and final floors/caps (hrg/rule-engine.ts and qlatt-english/phases/duration.yaml). Coordinate composition with #229 rather than adding a parallel duration engine. The vanSanten_1994_SegmentalDurationTTS notes explicitly say the fitted parameter set is not published in full. First deliver a factor/parameter availability table, cited supported model subset, and explicit estimate/calibration provenance; paper-reported accuracy/preference is not this implementation's acceptance score. Define the corpus and class mapping before comparison. Preserve the Klatt control path and rate/floor semantics; selecting a new model must not apply both duration models.

**[#63](https://github.com/ctoth/Qlatt/issues/63) — Updated: Syllable-level and progressive phrase-final lengthening (Campbell and Isard 1991, Byrd 2003, Beckman 1990, Turk 2000)**

The opening uniform-final-word claim is stale: current pre_boundary_lengthening already restricts to the final syllable and distinguishes boundary strength and obstruents. The remaining change is progressive within-syllable allocation. Existing current.syllable and SylStructure navigation can reach syllable membership; reuse scalar/CEL machinery rather than introduce syllable_elastic merely for navigation. Specify normalized per-position weights, interaction with current boundary multipliers, floors/caps, and fixed transition time; do not double-apply lengthening. #205 supplies reliable Qlatt syllable roles; #231 owns transition-item timing. A source-backed allocation formula and controlled onset/nucleus/coda plus non-final-syllable fixtures must precede tuning. Cite constants in params.policy.duration and validate all inherited Segment declarations.

**[#66](https://github.com/ctoth/Qlatt/issues/66) — Updated: Tilt (Taylor 2000) and Fujisaki command-response F0 generators as selectable contour models**

Current lowering.ts already renders PhraseCommand/Tilt relations through renderLayeredF0 and crates/f0-filters; DECtalk actively uses layered commands. Relation names do not prove Taylor Tilt or the complete Fujisaki phrase/accent equations are implemented. Audit the existing kernel equations against the named models, then add only missing kernels and cited model-owned command generation. Reuse output.lowering.f0 renderer/model selection and coordinate its declarative migration with #246; do not add an independent contour_model switch that can disagree with it. Preserve point and DECtalk controls. #73 owns resonator naming/docs; crates/fujisaki-resonator already documents klsyn88 history compensation. Separate model-generation fixtures from mathematical kernel fixtures.

**[#68](https://github.com/ctoth/Qlatt/issues/68) — Updated: Rate-dependent and casual-speech reduction beyond duration scaling (Gay 1978, van Son 1997)**

The uniform-rate premise is stale: speech_rate_scaling now derives per-class elasticity from Crystal & House 1982 paired tempo means and uses resolution: standard on total duration; rate is intentionally unclamped. vowel_rate_undershoot is bounded to weight <=1. Preserve those contracts and #160/#212 rate ownership. Remaining work is the cited articulatory/casual-speech model, not simply swapping one global coefficient. Establish which study conditions support each change, how transition-onset movement differs from steady-target undershoot, and interaction with lexical stress and #231 transition budgets before changing output. Keep the existing model as a quantitative control; new constants need source or estimate attribution.

**[#69](https://github.com/ctoth/Qlatt/issues/69) — Updated: Sonorant, liquid, and locus targets from measurement (Dalston 1975, Delattre 1955)**

Target values already live in frontend policy/inventory; this is a cited acoustic-model change, not just declarative cleanup. Trace speaker scaling, current sonorant/locus rules and structural stop budgets before replacing entries. Select matching study population/context and table rows; do not replace every differing value merely because another study reports a different number. The proposed closure/transition ratio must preserve the owning total-duration contract and coordinate with #231; verify the source meaning before coding it. Test steady targets and transition geometry separately, with neutral speaker controls and an explicit golden delta report.

**[#71](https://github.com/ctoth/Qlatt/issues/71) — Updated: Expressive voice-quality profiles from the emotion literature (Scherer 1986, Banse 1996, Mozziconacci 2002)**

The prerequisites are present: qlatt-english prosody has vocal_effort, klatt80-baseline semantics realizes effort coupling, and public/rules/affect/presets.yaml is declarative. This issue owns the evidence-to-preset mapping, not a second effort implementation. Distinguish measured dimensional correlations from exact synthesizer parameter values; retain engineering-estimate labels for any conversion not supplied by the paper. Check supported backend controls and avoid double-counting effort-induced F0/AV/TL changes alongside direct preset boosts. #141 owns resource placement; #247 owns behavior-preserving frame projection. Neutral degree and unavailable-model controls need regressions.

**[#72](https://github.com/ctoth/Qlatt/issues/72) — Updated: Amplitude contouring and stress cue weighting (Fry 1958; notes-sound-quality.md issue 4)**

Current vocal_effort and backend effort realization already couple F0 and amplitude, and stress_spectral_tilt already exists. Audit the four claimed misses against that path before adding boosts. A transition must be visible at the interpreter's scheduling boundary; changing an AV target in a scalar rule alone does not create a ramp. Coordinate geometry with #245/#231 and existing defaultScheduling/ramp/step metadata, preserving instantaneous branch switches. Fry's stress-perception results do not by themselves supply an AV ramp duration or glottalization algorithm; attribute those independently. Keep this issue's explicit glottalization disposition rather than silently adding an uncited rule.

**[#73](https://github.com/ctoth/Qlatt/issues/73) — Updated: Paper library and crate hygiene: loose PDFs, misnamed crate, missing module citations, stale rule notes**

Recount against current source rather than treating historical counts as acceptance. crates/fujisaki-resonator already starts with a klsyn88 compensation citation; prefer clarifying its non-intonation role over a gratuitous crate/registry/ABI rename. Several listed crates now have module citations; verify each before editing. Paper folders contain extracted notes even when PDF retrieval is incomplete; preserve source identities and verify acquisition status. #254 owns model-fidelity/source adjudication; this issue owns library hygiene and the reusable coverage report. Do not move papers out of the shared library as part of package extraction.

### 02-packages-native

**[#74](https://github.com/ctoth/Qlatt/issues/74) — Retained after review: Umbrella: split each synthesizer into its own installable package**

Package umbrella remains applicable. Existing resource/pairing owners #248/#76 and inheritance #251/#252 avoid a second packaging abstraction.

**[#76](https://github.com/ctoth/Qlatt/issues/76) — Updated: Resolve frontends from manifest.json instead of a hardcoded map**

Additional current caller: scripts/speak-server.ts has DEFAULT_EXPERIMENT_BY_FRONTEND plus a baseline fallback. Include it in manifest pairing migration and test invalid explicit pairings before rendering. Remove hardcoded selection policy from generic CLI/server code; experiment-specific fixtures and reproduction scripts may still explicitly name their model. Rejecting backend-only packages solely because their own frontends list is empty would contradict the approved external pairing contract.

**[#78](https://github.com/ctoth/Qlatt/issues/78) — Retained after review: Replace CWD probing with explicit package-relative asset resolution**

Existing URL/file transport contract remains applicable; discovery supplies a base URL, #248 supplies portable identity, #251 resolves inheritance.

**[#79](https://github.com/ctoth/Qlatt/issues/79) — Updated: Move render backends from scripts/ into src/rendering/**

Current RenderRequest is phrase-in and node-runtime invokes textToKlattTrackDetailed internally; moving files does not create the track-in conformance boundary required by #86. Keep #79 a placement/import migration. Shared frontend-option forwarding is #257; track-in rendering is #86. Coordinate with in-flight #236 / PR #255 so relocation preserves cache lifetime/disposal changes instead of duplicating the backend. Consumers include scripts/speak-server.ts, not only render-phrase.ts.

**[#81](https://github.com/ctoth/Qlatt/issues/81) — Updated: tsconfig.audio.json omits three shipped worklet processors**

Current emitting project already typechecks emitted TypeScript; this issue repairs the dedicated typecheck:audio coverage gap, not a claim that these files are never checked anywhere. Use the processor glob and required shared worklet declarations/helpers consistently; preserve src/worklets/sample-processor.ts coverage introduced by the native primitive migration.

**[#82](https://github.com/ctoth/Qlatt/issues/82) — Updated: Declare the package layout and adopt workspaces**

Current fork pin is ce3ed1d487a9c2ad4d3090119c208f386a3123f0, not the old abbreviated hash. A Vite server.fs.allow entry is permission, not proof of an active sibling import: establish reachability before declaring a dependency. Preserve required fork behavior until the published/vendored replacement passes actual node-runtime conformance; a package-version substitution alone is not evidence. #86 owns those fixtures. The layout decision must also account for the new shared backend preparation and source/resource tables from #248/#251/#252.

**[#83](https://github.com/ctoth/Qlatt/issues/83) — Updated: Umbrella: native (non-browser) build of each synthesizer**

Baseline native rendering (#89) does not cover every synthesizer in this epic's goal. #258 owns the remaining shipped backend conformance matrix after the baseline. #250 remains the text-construction design owner; #241 alone is typed-graph execution, not native text-to-speech. Keep these completion conditions distinct and do not close the umbrella after the baseline prototype.

**[#85](https://github.com/ctoth/Qlatt/issues/85) — Updated: Audit CEL dialect parity between cel-js and a native CEL implementation**

At audited master the spike and validation-fix branches exist locally but their audit artifacts are absent from master. Preserve the publication prerequisite and rebase/re-run their focused evidence against the integrated source. Do not copy spike expression counts into production acceptance. Source code still distinguishes CEL integer literals from supplied JS doubles; #238's numeric fixtures remain required. #227's checked frontend form must carry that distinction into native execution.

**[#86](https://github.com/ctoth/Qlatt/issues/86) — Updated: Extract a frontend-independent track-in / audio-out conformance fixture set**

RenderRequest currently requires phrase and node-runtime runs the frontend internally. This issue must expose a reusable resolved-config plus prebuilt-track rendering entry point, retain the existing phrase wrapper, and test that the conformance runner never calls textToKlattTrackDetailed. Reuse #251/#252 prepared resources without duplicating their resolver. Seeded Rust noise and the shared sample worklet already exist after #88; the gap is consistent per-node seed injection in every host, including generated node identities. Pin effective config, sample rate, per-node seeds, initial/tail silence, scheduling policy and fixture digests. Compare both waveform and schedule behavior with explicit tolerances; #89 consumes the baseline subset and #258 extends model coverage.

**[#89](https://github.com/ctoth/Qlatt/issues/89) — Retained after review: Prototype a Rust native host for one experiment**

Baseline native prototype remains independent of frontend migration; #258 now owns remaining model coverage.

**[#238](https://github.com/ctoth/Qlatt/issues/238) — Retained after review: Rust CEL: implement semantics evaluation with differential frame tests**

Semantics differential execution remains bounded; JS-number/CEL-integer distinction and prepared resources are explicit prerequisites.

**[#239](https://github.com/ctoth/Qlatt/issues/239) — Retained after review: Rust CEL: match Qlatt string, collection and ECMAScript regex builtins**

Pure string/collection/ECMAScript regex parity remains separate from transaction-aware HRG bindings.

**[#240](https://github.com/ctoth/Qlatt/issues/240) — Retained after review: Rust frontend: implement transaction-aware HRG CEL bindings**

Transaction-aware HRG CEL bindings remain prerequisite to checked native graph execution, not native transcription.

**[#241](https://github.com/ctoth/Qlatt/issues/241) — Retained after review: Rust frontend: execute checked rulepacks and prove frame/provenance parity**

Checked graph-to-frame/provenance parity remains separate from text construction #250; consumes #230 evaluator contract.

**[#242](https://github.com/ctoth/Qlatt/issues/242) — Retained after review: Native Rust: benchmark validated semantics and frontend execution before host adoption**

Native benchmark remains after validated execution; cannot gate browser Frame migration in a dependency cycle.

**[#248](https://github.com/ctoth/Qlatt/issues/248) — Updated: Package/host contract: define portable resources and checked-artifact compatibility**

Citation catalogs/source indexes must be portable build artifacts; installed hosts cannot depend on a repository papers/ directory (#90/#224). Define backend serialization for nested constant mappings/arrays without changing their CEL shapes (#251), and name the checked expression representation actually consumed by #227/#241. Discovery selects dependency identity/version once; URL joining is not package dependency resolution. #258 owns all-model backend conformance beyond #89.

**[#250](https://github.com/ctoth/Qlatt/issues/250) — Retained after review: Native transcription: define the text-to-typed-graph handoff and delivery slices**

Existing design/handoff issue owns native text-to-typed-graph delivery slices; graph execution alone does not complete native TTS.

**[#251](https://github.com/ctoth/Qlatt/issues/251) — Updated: Synthesizer resolution: share one loader and support multi-generation inheritance**

src/semantics/types.ts currently types constants as scalar or one nested scalar mapping; acceptance includes arbitrary nested mappings and arrays. Widen the shared data type/normalization boundary as part of resolution and test the semantics context consumers, rather than cast arrays to records or stop at JSON serialization. Preserve null/scalar/array replacement exactly. Source provenance must follow winning definitions without modifying their runtime CEL values; #224 supplies detailed document spans and #90 structured citation metadata.

**[#252](https://github.com/ctoth/Qlatt/issues/252) — Updated: Synthesizer validation: check expanded graphs and reject unresolved bindings before audio**

Do not make all unrelated historical-model tuning a prerequisite for the preparation mechanism. Reject invalid expanded graph/bindings with sources, report unsupported/dead controls explicitly, and feed model-specific repairs to #254. Reuse current formant-bank expansion and the Bacon checker; raw authored graph validation cannot reject intentionally macro-generated nodes before expansion. Fixed-track preparation parity is the relevant control, independently of full frontend migration.

**[#253](https://github.com/ctoth/Qlatt/issues/253) — Retained after review: Spike: prove owned synthesizer components with checked replacement across three generations**

Existing three-generation component spike remains the bounded proof after resource/validation contracts; no second component system added.

**[#254](https://github.com/ctoth/Qlatt/issues/254) — Updated: Audit synthesizer identities and capabilities against primary sources before package extraction**

Keep the audit anchored to effective configurations after #251/#252 and record each supported native kernel requirement for #258. Existing extended baseline behavior is a compatibility control, not proof of historical identity. Acoustic-data issues #60/#62/#63/#66/#68/#69/#71/#72 and variety #170/#171 have specific source/mapping constraints; do not resolve them by renaming models or deleting exposed features during packaging.

### 03-explain-gui

**[#90](https://github.com/ctoth/Qlatt/issues/90) — Updated: 740 semantics and registry artifacts carry no structured citations; the DSP equations are invisible to provenance**

Use the current src/semantics/types.ts shapes as the migration boundary: constants are raw CEL values, realize entries may be strings, and metadata must not turn a number/array/mapping into a different CEL value. Carry literal citation metadata separately or normalize it before context construction, retaining origin paths and whole-entry inheritance behavior. Structured citation lookup must use a build-time source catalog carried with the artifact, not require an installed browser/native host to contain papers/. #224 owns spans; #248 owns portable identity/envelope; Bacon owns generic registry/graph metadata validation. Preserve existing string-citation consumers through an explicit normalization boundary. The historical 740 count must be regenerated; partial per-model migration does not complete this issue.

**[#91](https://github.com/ctoth/Qlatt/issues/91) — Updated: Four of seven provenance stages emit nothing; frame lowering onward is dark**

Current source is no longer dark after transcription: normalization and lexical-stress ancestry are present; lowering has provenanceByFrame and whyParamAt; #161/#162/#163 diagnostic deliveries are merged. The outstanding Frame transformation chain is #228/#243-#247, inheritance origin records #251, source spans #224, and generic dependency accumulation #230. Consume those owners' records rather than retrofit a second collector. This issue retains normal semantics/interpreter/runtime decisions, stage classification and compact CLI event integration. whyParamAt currently queries lowered track values, not interpolated scheduled AudioParams: #95 must expose that distinction until interpreter tracing exists. Citation completion coordinates with #90; failure diagnostics alone are not successful-choice provenance.

**[#92](https://github.com/ctoth/Qlatt/issues/92) — Updated: Umbrella: make clamps, fallbacks, and degraded audio execution observable**

At audited master #161 (PR #191), #162 (PR #187), and #163 (PR #180) are merged. Preserve their regression contracts. #160 has no speech-rate-clamp work: rate is intentionally unclamped; it owns reference normalization and missing continuation policy. #164/#165 remain open. No parent closure is implied by this checklist reconciliation.

**[#94](https://github.com/ctoth/Qlatt/issues/94) — Updated: Rule coverage report, rulepack linter, and a full-corpus citation gate in CI**

Current validation.ts already emits W_RULE_DEAD and W_PHASE_WRITE_CONFLICT; reuse and improve those diagnostics rather than claim no dead-rule detection exists. The conflict warning is conservative and emitted for intentional ordered writers, so blindly promoting every warning to a strict failure is not a usable clean gate. Disposition intentional warnings with explicit rule/source evidence and coordinate #227 conflict classification; do not weaken strict validation globally. The citation script currently has no frontend selector: add all bundled/inherited frontend coverage, including normalization. Runtime zero-fire coverage is not proof of an unreachable rule. Keep full-decision citation checks independent of display filters; test a hidden uncited decision and an empty selected window.

**[#95](https://github.com/ctoth/Qlatt/issues/95) — Updated: Explain tool: answer questions about parameters and time, render the DAG, link citations to notes, show CEL source, diff runs**

Use hrg/provenance-query.ts whyParamAt with its seconds contract (convert the CLI's stated milliseconds once). It currently selects lowered frame provenance; it cannot explain interpolation/realized scheduling without #91's interpreter/semantics records. Distinguish requested frame values, realized binding values and scheduled values in output. Match diffs by stable source/rule/item occurrence identity, not sequential decision IDs that shift between runs. Source-code/oracle/estimate citations are legitimate and must not be falsely flagged missing from papers/ (#90). Coordinate CLI parsing/docs with #99 / open PR #104, and GUI DAG consumers with #97, so shared query/data formats have one owner.

**[#96](https://github.com/ctoth/Qlatt/issues/96) — Updated: Auto-generate "the grammar of this voice": a cited spec document from each rulepack**

The backend portion additionally consumes #251/#252 prepared configuration and #90 citations. A source-only inspection view may precede the final artifact, but must use the same resolver/compiler output; it cannot call the frontend artifact complete or generate a separate inheritance implementation. Stable output excludes physical installation paths and records overrides from #248 identities.

**[#97](https://github.com/ctoth/Qlatt/issues/97) — Updated: In-browser provenance explorer in the dev harness**

Depends on #118/#122 run lifecycle for retaining the exact utterance/track/provenance snapshot and rejecting stale callbacks. Reuse #95 query semantics and #90 citation resolution; distinguish lowered parameter values from scheduled binding values. A changed dropdown must not relabel an old trace. Provide bounded/paged tables and keyboard-operable ancestry navigation for large DAGs; a CLI JSON export alone does not wire captureTooling into Speak.

**[#99](https://github.com/ctoth/Qlatt/issues/99) — Updated: Stale explainability docs: nonexistent module, undocumented flags, phantom tts-dsl subcommands, PowerShell `--` footgun**

Open PR #104 already targets this issue: review/rebase that delivery instead of opening another implementation. #94 owns fixing the filtered-window strict-citation gate; docs must describe current behavior until that lands. Verify PowerShell command forwarding on the supported shell/npm versions with a deterministic argv check; do not guess that an ordinary phrase ending in json is malformed. Preserve legitimate phrase text. AGENTS.md and CLAUDE.md both contain the stale module reference and must stay consistent.

**[#118](https://github.com/ctoth/Qlatt/issues/118) — Updated: Epic: improve GUI tooling with logical components and effective controls**

The source findings remain present on audited master in controls.js, state.js and runtime.js. #119/#122 establish shared component/run ownership; #120 consumes prepared effective configuration from #251/#252; #121 consumes the existing frontend API and #155 direction-voice precedence. #123 settings identity follows #248; #124 integrates #97 rather than duplicating provenance. Resolve the stated repeated-Speak/Stop and settings-precedence choices before their implementation; these are product decisions, not permission to start overlapping runs accidentally.

**[#119](https://github.com/ctoth/Qlatt/issues/119) — Retained after review: GUI: organize the harness into accessible components and disclosures**

Accessible harness decomposition remains bounded; controls.js and harness state/runtime supply the existing migration surface.

**[#120](https://github.com/ctoth/Qlatt/issues/120) — Updated: GUI: bind parameter controls to effective backend configuration**

Effective generated parameter metadata must come from #251/#252 preparation, before allocating audio, rather than another harness merge or expansion. Resolve override precedence against the existing frontend request contract and #212 rate composition; do not use nodeParameterOverrides as a general voice/prosody API because it overwrites every frame. #76 owns valid frontend/backend pairing. Backend capability changes from #254 must be reflected in the controls, not masked by fallback sliders.

**[#121](https://github.com/ctoth/Qlatt/issues/121) — Updated: GUI: expose supported voice, speaker, and direction controls**

Coordinate named Direction Track voice precedence with #155; it is currently not consumed by frontend voice resolution. GUI work must not imply global.voice.name already selects a registry voice. Shared headless option forwarding is #257. Preserve the selected frontend's available speaker registry rather than requiring new qlatt/beauty voice registries in this GUI issue.

**[#122](https://github.com/ctoth/Qlatt/issues/122) — Updated: GUI: make configuration loading and audio lifecycle explicit and reliable**

Reuse #251/#252 for preparation and #76 for pairing; this UI issue owns stale-load rejection and audio/run lifecycle, not a third loader. The shared preparation API must return immutable effective data that can be associated with a selection generation before publishing it. Repeated Speak and Stop semantics remain an explicit product decision in this existing scope; no framework migration is required.

**[#123](https://github.com/ctoth/Qlatt/issues/123) — Updated: GUI: add reproducible settings, reset, and explicit configuration sharing**

Resource/configuration identities come from #248 and effective settings from #120/#122. Persist logical package/voice identity and user settings, not repository CWD or file URLs as portable identity. Exact reproduction also needs effective configuration/version identity and deterministic seeds where supported. Reporting a missing dependency or changed configuration is required; saved settings do not authorize hidden resource substitution.

**[#124](https://github.com/ctoth/Qlatt/issues/124) — Retained after review: GUI: make diagnostics and spectrogram useful, accessible, and run-aware**

Diagnostics/spectrogram run ownership remains bounded; coordinate lifecycle #122 and current diagnostic subscriptions.

**[#164](https://github.com/ctoth/Qlatt/issues/164) — Retained after review: HRG lowering: explain transition truncation and time projection**

Existing lowering transition/time diagnostics scope remains valid; integrate with #243-#247 rather than duplicate Frame provenance.

**[#165](https://github.com/ctoth/Qlatt/issues/165) — Retained after review: Rendering: report pre-encoding clipping and fail audio lint on clipping**

Pre-encoding clipping diagnostics remain distinct from acoustic validity. Existing lint script is untracked locally, not proof of delivery.

### 04-language

**[#65](https://github.com/ctoth/Qlatt/issues/65) — Updated: Part-of-speech tagging and homograph disambiguation stage**

Corrected canonical normalization integration; Compromise selection remains the existing approved decision. #41 owns candidate preservation.

**[#132](https://github.com/ctoth/Qlatt/issues/132) — Retained after review: Replace DECtalk duration's repeated lookahead predicate with CEL exists**

CEL exists rewrite remains a local equivalent transformation of DECtalk duration lookahead; preserve predicates, citations and timing.

**[#134](https://github.com/ctoth/Qlatt/issues/134) — Retained after review: Adopt CEL get for equivalent optional defaults and burst field templates**

CEL get migration remains bounded by equivalent missing/default semantics and existing burst field templates.

**[#141](https://github.com/ctoth/Qlatt/issues/141) — Updated: Move synthesizer-owned data out of core paths and drop import-time loads**

The current bundled frontend path map has three entries, not two. Scope the temporary #76 allowlist by exact symbol/entry with source evidence, not an obsolete line count. The resource closure must also absorb G2P runtime loads in lts-engine.ts, morphology.ts, syllabify.ts and stress policy dependencies; removing import-time loads alone does not satisfy the existing no-load-outside-resolver contract. Separate resource acquisition from synchronous execution so HTTP resources are loaded before pronunciation. New lexicon addenda and lexical-set metadata (#154/#168) share this access boundary but retain distinct data schemas. No new blanket exception for runtime G2P loading.

**[#153](https://github.com/ctoth/Qlatt/issues/153) — Updated: Score: line boundaries and caesurae as prosodic units**

Current tokenizeScore discards all whitespace structure via split(/\s+/); normalization runs separately through Source/Token Items. Preserve line/caesura source offsets before normalization, then map to canonical terminal Token/Word occurrences, including number expansion, punctuation, CRLF and empty lines. Extend AnchorUnit, ResolvedScore, parser/schema/serialization and resolveAnchor together; an added lines property alone is insufficient. Test actual BI1/BI2 pause/F0 behavior on all frontends rather than assuming no rule change is needed. #212 owns punctuation/rate reconciliation; #174 consumes authored boundary precedence. Default prose behavior must remain unchanged; do not retokenize by spelling.

**[#154](https://github.com/ctoth/Qlatt/issues/154) — Updated: Lexicon: Early Modern English addenda and grave-accent -èd expansion**

Do not place new data at public/lexicon or add a competing global loader: use frontend-owned resources under #141 and #248, with explicit selected-frontend phoneme conventions. Current dictionaries are spelling-to-string maps, so a citation header cannot masquerade as a pronunciation entry; retain attribution in resource metadata. Orthographic -èd handling needs the selected pronunciation, which is not available in a pre-lookup text rewrite. Separate recognition of the orthographic instruction from post-lookup pronunciation transformation, preserve source identity and stress, and coordinate precedence with #65/#211/#214. Do not duplicate the suffix when the pronunciation already contains the syllabic ending. Freeze the 200-line corpus and distinguish legitimate LTS fallback from missing required addenda; a zero-miss claim requires actual sourced entries.

**[#155](https://github.com/ctoth/Qlatt/issues/155) — Updated: Voice selection from the Direction Track through the frontend registry**

Wire selection before resolveVoice/resolveSpeakerProfile, preserving the named-speaker versus override union and the declared precedence with global.voice fields. Current Direction Track voice.name is data without this selection consumer. Test voice identity in resolved speaker and resulting frames, not just a provenance message. Frontends lacking registries use explicit error/neutral controls as already scoped. #257 carries this existing frontend contract into headless script rendering; #76 owns package pairing.

**[#156](https://github.com/ctoth/Qlatt/issues/156) — Updated: Play-script format with scansion lines and a meter lint**

The shared RenderRequest/backends currently drop speaker, voice-quality and Direction Track inputs: depend on #257 for forwarding rather than implement a separate script synthesizer. Use #153 line-to-canonical-token mapping and #152's existing syllable anchors, after actual selected-frontend syllabification (#205). Literal gesture/preset names must resolve through the selected resources; do not assume the illustrative soft/aside/sigh names are implemented or silently ignore unknown names. Preserve source locations of scansion and directives. The all-frontend fixture must use available voices or a neutral registry-free control; it cannot require Paul on a frontend without that registry.

**[#157](https://github.com/ctoth/Qlatt/issues/157) — Updated: Umbrella: verse and dramatic-script rendering**

#152 is implemented (PR #184); keep its syllable-stress/source-ancestry tests as the foundation. Remaining children are #153-#156. Add #257 as the shared rendering handoff needed by #156, and #205 for reliable syllabification. #154 addenda and #167 varieties must follow #141/#248 resource ownership. Original Pronunciation remains outside this epic's current acceptance.

**[#160](https://github.com/ctoth/Qlatt/issues/160) — Retained after review: Frontend: rate_reference normalization contract and continuation-rise policy values**

Rate-reference normalization remains policy-owned; current rate intentionally has no clamp.

**[#167](https://github.com/ctoth/Qlatt/issues/167) — Updated: Varieties: selection contract and bundle layout (regional accent as a policy layer)**

Current include semantics in rule-pack.ts reject duplicate keyed definitions and do not implement a general overlay of params/inventory. Do not claim existing include merging implements varieties. Selection cannot happen only once at cached frontend load: options.variety and Direction Track voice are request-specific. Resolve a request-local immutable effective view, preserving the stated precedence and keeping cached base data uncontaminated; test alternating varieties and concurrent utterances. #249 owns the adopted overlay/language boundary, #248 resource identity and #141 closure. Prepare bundle data at load time, select the effective variety per request. Do not create a second general overlay engine here.

**[#168](https://github.com/ctoth/Qlatt/issues/168) — Updated: Varieties: Wells lexical-set overlay for the distinctions General American neutralizes**

The pronunciation-addenda dictionary shape cannot hold arbitrary lexical-set metadata; share resource access with #154/#141 but use a separately typed lexical metadata role. Tag individual vowel occurrences, not every vowel of a listed multisyllabic word with one word-wide set. Yod retention is a separate consonantal/lexical property. Add explicit ambiguous/unknown lexical-set outcomes rather than claiming a merged GA phone uniquely identifies every lexical set. Rhyme generation produces review candidates, not automatically true membership. Define word/phone alignment through compounds and explicit pronunciation variants with #65; declare the added features in all consuming runtime/YAML schemas.

**[#169](https://github.com/ctoth/Qlatt/issues/169) — Updated: Varieties: split postlexical rules into shared and per-variety files (SSB, GAm, Scottish)**

Depends on #167 overlay selection and #168 per-vowel/lexical metadata. Preserve original General American rule order when splitting files: include concatenation does not replace an existing phase and duplicate phases fail validation. Scottish Vowel Length Rule needs morpheme-boundary evidence; current G2P morphology hints are not automatically Segment boundary features. Trace/preserve that evidence (including brewed vs brood) rather than test spelling in postlexical rules. Duration effects execute in the duration phase; inventory/phone rewrites execute before structural materialization. Validate all selected inventories and inherited schemas.

**[#170](https://github.com/ctoth/Qlatt/issues/170) — Updated: Varieties: per-variety vowel inventory overlays from measured formant tables**

The cited Ferragne_2010_FormantFrequenciesVowels13 notes describe primarily normalized Bark/z-score plots and explicitly flag the need to locate raw-Hz data. The claimed ready-made Table 3 Hz medians are not established by the extraction. Do not average normalized Glasgow/Highlands coordinates into absolute-Hz targets or label that a measured Scottish Standard English table. First establish the actual numerical source, units, population and conversion with a cited data manifest; unsupported values remain explicit estimates. #249/#167 own overlay semantics. Test authored inventory targets separately from rendered midpoint formants, which also include speaker scaling/coarticulation; the 10% rendered test requires controlled context and a defined estimator.

**[#171](https://github.com/ctoth/Qlatt/issues/171) — Updated: Varieties: per-variety nuclear tune weights, fall shape, and vowel-reduction scale**

The Grabe_2004 notes list Cambridge, Leeds, Newcastle and Belfast for compression/truncation, and seven nuclear-tune dialects without Glasgow. The current attribution of Scottish truncation/Glasgow weights is unsupported by that source. Obtain and approve a matching source or explicitly attributed engineering policy before implementing those Scottish values; Cambridge fallback is not measured Scottish evidence. The original acceptance asks for higher Scottish nPVI while its rationale says lower; the 0.85 multiplier does not establish either result. Define the actual duration transformation (duration and spectral reduction have different units/semantics), then compare controlled corpus metrics with source-matched evidence. Shared accent placement is this bounded policy choice, not a universal no-variety-placement law. #249/#167 must settle overlay ownership first.

**[#172](https://github.com/ctoth/Qlatt/issues/172) — Updated: Umbrella: regional varieties as a policy layer (SSB, GAm, Scottish)**

Current children #167-#171 are not all implementation-ready: include is not an override engine, lexical metadata needs vowel-occurrence alignment, and Scottish target/tune claims require numerical source correction. #249 owns the shared overlay/language disposition; #167 consumes that decision per request. Preserve the selected gam/ssb/sco scope and unchanged gam control, but do not certify Scottish fidelity using unsupported tables. Track source readiness per child before feature implementation; no new language-package infrastructure is approved by this grooming.

**[#173](https://github.com/ctoth/Qlatt/issues/173) — Retained after review: Prosody: select accent priority from contextual POS analysis**

Contextual accent selection depends on #65 analysis output; POS-to-prosody policy remains frontend-owned.

**[#174](https://github.com/ctoth/Qlatt/issues/174) — Retained after review: Prosody: derive phrase boundaries from explicit syntactic analysis**

Syntax-based phrasing needs explicit syntactic analysis; POS tags alone do not satisfy it.

### 05-policy

**[#46](https://github.com/ctoth/Qlatt/issues/46) — Updated: Tracking: residual uncited literals and frozen vocabulary in the frontend pipeline**

Marked delivered scalar-policy child #206 complete with PR #220; remaining policy children retain ownership.

**[#203](https://github.com/ctoth/Qlatt/issues/203) — Retained after review: Design audit: classify the single-formant-bank compiler constraint**

Existing design audit correctly owns the single-formant-bank classification; no unsupported generalization selected here.

**[#204](https://github.com/ctoth/Qlatt/issues/204) — Updated: Frontend: declare residual rate defaults, transition overrides and parameter exclusions**

Current no-clamp contract supersedes residual references to bounds: validate finite positive rate defaults and finite transition defaults; do not add min/max rate policy. #160 owns reference normalization; #212 owns cross-scope rate algebra. Preserve explicit zero/nonfinite handling according to the existing API, and audit all default-bearing call sites, including the render/server wrapper, so a wrapper does not overwrite the selected frontend default.

**[#205](https://github.com/ctoth/Qlatt/issues/205) — Retained after review: Frontend: require syllabification tables and remove the nucleus-counting fallback**

Required syllabification tables and fallback removal remain current; downstream #63 requires reliable syllable roles.

**[#207](https://github.com/ctoth/Qlatt/issues/207) — Updated: HRG lowering: declare profile roles and pause eligibility**

Split integration ownership within the existing issue: pause eligibility and timeline geometry must survive #243-#247; DECtalk profile role declarations feed #246. Changes that alter current output are outside the behavior-preserving Frame migration. Declare profile roles with the existing filter ABI constraints, and retain correct source/initial-silence ancestry when reusing them.

**[#208](https://github.com/ctoth/Qlatt/issues/208) — Retained after review: Inline input: declare marker syntax, emphasis mapping and affect precedence**

Inline marker syntax, emphasis and affect precedence remain current policy work in input parsing.

**[#209](https://github.com/ctoth/Qlatt/issues/209) — Retained after review: LTS: declare input categories, case, boundaries and prosodic markers**

LTS character categories and boundary policy remain current declarative migration work; resource acquisition also belongs to #141.

**[#210](https://github.com/ctoth/Qlatt/issues/210) — Retained after review: Track analysis: share declared voicing, silence and warning policy**

Analysis policy remains shared owner for voicing/silence/warning definitions; #60 cannot independently invent acoustic thresholds.

**[#211](https://github.com/ctoth/Qlatt/issues/211) — Updated: Transcription: declare compound recovery and dictionary adapter conventions**

#65's contextual variants and #154's explicit orthographic/addenda instructions join the same pronunciation selection path; coordinate precedence with #214 instead of independently adding three competing first-match orders. #38/#149 normalization is delivered and must not be reintroduced in transcription. Resource parameters and attribution stay selected-frontend-owned under #141.

**[#212](https://github.com/ctoth/Qlatt/issues/212) — Retained after review: Design audit: reconcile Direction Track rate, vocabulary and composition policy**

Existing design audit owns Direction Track rate composition, not a new global rate clamp.

**[#213](https://github.com/ctoth/Qlatt/issues/213) — Retained after review: Input provenance: source attribution from owning policy resources**

Input citation attribution remains owning-resource work; preserve local-to-global affect ancestry.

**[#214](https://github.com/ctoth/Qlatt/issues/214) — Retained after review: G2P: declare pronunciation layer priority**

Current dictionary/clitic/morphology/LTS ordering remains hardcoded; existing policy issue is the correct owner.

**[#225](https://github.com/ctoth/Qlatt/issues/225) — Closed: not planned: Round max and min effects on millisecond scalars like every other op**

Common post-operation rounding already handles min/max; source and runtime probe contradict the reported defect.

### 06-attributes

**[#224](https://github.com/ctoth/Qlatt/issues/224) — Updated: Document spans: position-preserving YAML load carried through compile into validator errors and explain output**

src/yaml-loader.ts currently calls loadYaml(source) without an explicit schema. Pin actual parser versions/options and compare parsed values/types across all documents instead of assuming parser defaults are identical. With yaml.parseDocument, inspect document.errors before toJS; parse recovery must never turn malformed input into valid configuration or optional absence (#251). Cover aliases/merge keys, duplicate keys, multiline scalars and key versus value spans. Spans need stable document/resource identity in addition to role/key path (#248); role alone is not unique across includes. Preserve both macro call-site and definition spans (#227), and document the decision-to-compiled-expression join so explain can find literal origins without relying on ephemeral object identity. See https://eemeli.org/yaml/#documents for parser error behavior.

**[#226](https://github.com/ctoth/Qlatt/issues/226) — Updated: Umbrella: the attribute model for the frontend rule engine and lowering**

Replace the obsolete #89-as-frontend sequence entry with #240/#241; #89 is independently track-to-audio. The five implementation owners are #227, #228 (children #243-#247), #229, #230 and #231; #224 supplies document spans. docs/attribute-model.md still calls Frame periodic, whereas #228's adopted event-row contract explicitly supersedes that: #243 must reconcile the document without changing the event schedule. #229 requires the rounding/floor/ordered-composition correction identified by the current-source probe; a mathematical commutative product is not automatically the existing runtime operation. #231 must account for transition duration without increasing total time. Preserve #228 independence from the native benchmark cycle.

**[#227](https://github.com/ctoth/Qlatt/issues/227) — Updated: Checked rulepack compile with write-order and cycle checks**

Current executable phases already contain ordered rule lists; a negative 'two executable rules without order' fixture must specify the representation that genuinely lacks required precedence, not remove scheduling so neither rule runs. Reuse validation.ts warnings and scripts/audit-rulepack-conflicts.ts, but derive checked dependency analysis from expressions/targets; substring scans are not a sound cycle proof. Versioned sequential reads must be distinguished from simultaneous attribute dependency cycles. Define accepted cyclic versus ordered cases against existing rule behavior before strengthening rejection. Macro attribution preserves both definition and call-site through #224, rather than choosing incompatible single origins in the two issues. Static checking should remain source-owned, with artifact compatibility checked at load.

**[#228](https://github.com/ctoth/Qlatt/issues/228) — Retained after review: Frame items and a frame phase: lowering sub-steps as rules**

Event-row Frame plan remains adopted; #243-#247 provide bounded slices. Periodic wording correction is assigned to #243.

**[#229](https://github.com/ctoth/Qlatt/issues/229) — Retained after review: Declare folds and ordered composition per scalar field**

Decision pending: per-effect rounding makes duration multiplication order-dependent (1*0.5*1.5 gives 2, reversed gives 1). No commutative fold approved.

**[#230](https://github.com/ctoth/Qlatt/issues/230) — Updated: Generic accumulator in the evaluator; remove hand-placed provenance**

Current HRG transactions track feature, relation/topology, association and temporal reads, plus inventory/vocabulary evidence. An accumulator over expression variables alone is insufficient: navigation, short-circuiting, failed lookups and rollback must contribute the same dependencies as today. Reuse hrg-rule-engine-read-set tests and transaction/replay fixtures; keep no-provenance execution numerically identical. A new accumulator must not remove successful-choice provenance for host operations that are not expression evaluation (#91). Compare equivalent pipeline versions: Frame migration changes legitimate traces, so pin the baseline after required migration rather than compare against an obsolete pre-Frame dump. Where-source spans remain separate (#224).

**[#231](https://github.com/ctoth/Qlatt/issues/231) — Updated: Transitions as items (Hertz 1991, 1992)**

Current finalize/lowering sum Segment durations. Inserting positive-duration Transition Items while preserving every existing Segment duration necessarily adds time; do not claim both total-time invariance and additional duration ownership without a partition. This issue must specify one canonical timing budget, how transitions partition/overlap it, and when endpoints become available after formant rules. Preserve total utterance/word/syllable budgets and zero-duration/silence handling; explicitly identify changed steady-state allocations rather than insist each segment scalar remains unchanged. Structural creation before duration can establish identity, but final formant endpoints must be derived after their producers. #245 owns current interpolation migration, #164 boundary observations, and #229 duration composition. Resolve that timing design against docs/attribute-model.md before implementation; no implicit double counting is approved.

**[#236](https://github.com/ctoth/Qlatt/issues/236) — Updated: speak-server: cut the ~0.8 s fixed cost per utterance by keeping assets and config warm**

Implementation is already in open PR #255; groom/verify that candidate rather than duplicate caching. Current assets/configuration may be shared only when immutable; per-request diagnostics, context, graph, interpreter, seed state and speaker/direction inputs must remain isolated. Add functional cache-hit/invalidation/disposal and concurrent-request tests. A second request being faster than the first is not a deterministic unit assertion: measure repeated warm/cold distributions in the latency script on the same machine. OfflineAudioContext is rendered once; runtime reuse would require a separately justified reset/lifecycle design, not reusing an already rendered offline context. #79 owns relocation; #251 prepared-data immutability must survive warm caching.

**[#237](https://github.com/ctoth/Qlatt/issues/237) — Updated: NVDA driver: one render per utterance with index markers, character mode, breaks, slider curves**

The server schema and RenderRequest currently carry neither marker requests nor scoped character/rate/pitch instructions. Own the protocol/schema/capability extension here and use #257 to forward existing frontend options. Represent scoped commands explicitly; do not invent a text wrapper for spelling or discard mid-utterance RateCommand/PitchCommand while combining chunks. Specify UTF-16 source offsets at the Python/JS boundary and map through canonical Source/Token identity to output samples, including normalization expansion, repeated identical words, astral characters, punctuation-only/trailing indexes and indexes at the same sample. wordMarkers currently deduplicates by spelling, which must not lose occurrence boundaries. Marker times are nondecreasing, not strictly increasing when offsets coincide. Padding is per utterance; explicit timed breaks retain their requested silence without punctuation substitution. Cancellation/replacement must suppress callbacks from old runs. Python driver tests are required in addition to TypeScript server tests and live NVDA acceptance; no timing-only unit tests.

**[#243](https://github.com/ctoth/Qlatt/issues/243) — Updated: Frame foundation: preserve the event timeline and stamp Frame values**

Open PR #256 already implements this foundation; review its exact candidate against the full existing contract instead of starting another branch. Reconcile docs/attribute-model.md's older periodic-Frame wording with the adopted event-row schedule. Foundation completion does not close #228 or replace #244-#247.

**[#244](https://github.com/ctoth/Qlatt/issues/244) — Retained after review: Frame rules: enforce finalized-clock isolation and migrate parameter copying**

Finalized clock isolation and parameter copying remain bounded after #243.

**[#245](https://github.com/ctoth/Qlatt/issues/245) — Retained after review: Frame rules: migrate transitions and control windows with explicit precedence**

Transition/control-window precedence remains bounded after Frame foundation; coordinate #231 duration accounting.

**[#246](https://github.com/ctoth/Qlatt/issues/246) — Retained after review: Frame F0: move sampling and DECtalk controller policy into rules**

F0 sampling/controller migration remains bounded; #66 adds supported named model generation separately.

**[#247](https://github.com/ctoth/Qlatt/issues/247) — Retained after review: Frame affect: migrate projections, preserve diagnostics, and complete lowering deletion**

Affect projection and lowering deletion remain last Frame migration slice, preserving diagnostics and neutral output.

**[#249](https://github.com/ctoth/Qlatt/issues/249) — Updated: Design disposition: reconcile frontend document, overlay and language-package proposals**

Concrete current-source blockers to resolve with the existing decision matrix: #167 treats duplicate-rejecting include as an override engine and incorrectly selects request-specific variety at cached load time; #168 conflates pronunciation addenda with per-vowel lexical metadata; #154 proposes another shared public/lexicon path. Reconcile these with #141/#248 without silently approving a universal overlay operator. Identify request-local cache identity and precedence over immutable compiled base data. Scientific target/tune availability remains with #170/#171, not solved by an overlay schema.

## New work

- [#257](https://github.com/ctoth/Qlatt/issues/257): supported frontend option forwarding through shared rendering backends.
- [#258](https://github.com/ctoth/Qlatt/issues/258): native track-to-audio conformance beyond the baseline.

## Evidence files

Before/after snapshots, per-issue published bodies, the publication ledger, and #225 closure evidence are alongside this report. `scripts/audit-open-issues.py`, `scripts/groom-backlog.py`, `scripts/close-disproved-scalar-issue.py`, and `scripts/finalize-backlog-audit.py` make the inspection and publication checks reviewable. Unrelated dirty/untracked workspace content was preserved.
