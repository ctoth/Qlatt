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

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

The source findings remain present on audited master in controls.js, state.js and runtime.js. #119/#122 establish shared component/run ownership; #120 consumes prepared effective configuration from #251/#252; #121 consumes the existing frontend API and #155 direction-voice precedence. #123 settings identity follows #248; #124 integrates #97 rather than duplicating provenance. Resolve the stated repeated-Speak/Stop and settings-precedence choices before their implementation; these are product decisions, not permission to start overlapping runs accidentally.
