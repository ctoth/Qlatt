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

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Reuse #251/#252 for preparation and #76 for pairing; this UI issue owns stale-load rejection and audio/run lifecycle, not a third loader. The shared preparation API must return immutable effective data that can be associated with a selection generation before publishing it. Repeated Speak and Stop semantics remain an explicit product decision in this existing scope; no framework migration is required.
