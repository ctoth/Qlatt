Related: #79, #121, #155, #156, #237. Existing frontend behavior only; no new speech-policy language.

## Problem
At master ad9c73d5, src/rendering/types.ts RenderRequest has phrase/rate/baseF0/frontendId but no speaker, voiceQuality or directionTrack. scripts/rendering/backends/node-runtime.ts calls textToKlattTrackDetailed with only frontendId/rate/diagnostics. The verse renderer cannot send its authored directions through the shared headless API. nodeParameterOverrides is a measurement-only per-frame overwrite and is not equivalent.

## Scope and decisions
Add optional speaker, voiceQuality and directionTrack request fields using the existing frontend option types. Keep existing top-level phrase/frontendId/rate/baseF0/transitionMs authoritative; no duplicate options bag with competing precedence. Forward the supported fields consistently through the Node and browser render adapters and preserve the existing frontend's validation and named-speaker/override union. The track-only adapter must preserve the same text-to-track behavior. #155 owns interpreting global.voice.name; this issue forwards it without inventing precedence. #237 owns transport commands/markers; #156 owns script syntax.

## Acceptance
- Focused regressions show named speaker, profile override, voiceQuality and Direction Track reach the frontend and change resolved speaker/frames as the direct API does; default requests remain unchanged.
- Invalid options and unsupported registry names fail through existing frontend contracts; no dropped fields or silent fallback. Preserve source/provenance ancestry.
- Node, browser and track-only text-to-track results match for the same effective inputs (audio comparison uses existing tolerances). Test direction serialization across the browser bridge.
- Report requested/effective frontend options with render results sufficiently for run reproduction, without serializing live collectors or HRG objects.
- Include inherited frontend and alternating-request controls so warm config/assets from #236 never retain another request's speaker/affect/directions.
- Update callers and focused rendering/typechecks. Coordinate #79 relocation rather than duplicate backends. Does not introduce a track-in renderer; #86 owns that independent boundary.
