## Problem
Survivable clamps, substitutions, failed realization, and dropped audio work must be observable through structured diagnostics. Normal cited policy choices need provenance and, where appropriate, info diagnostics; they are not automatically degradation warnings. A provenance record does not substitute for a warning about degraded output.

This umbrella replaces the old line-number checklist with six bounded deliveries. The previous blanket estimate of S per bullet and acceptance of "warn or provenance" did not distinguish these contracts.

## Children
- [ ] #160 — Frontend: rate_reference normalization contract and continuation-rise policy values
- [x] #161 — Frontend: make pronunciation and inventory substitutions observable
- [x] #162 — Semantics and interpreter: report realization failures and scheduling omissions
- [x] #163 — Runtime: report incomplete graph construction and unresolved bindings
- [ ] #164 — HRG lowering: explain transition truncation and time projection
- [ ] #165 — Rendering: report pre-encoding clipping and fail audio lint on clipping

## Evidence and original-checklist disposition
Source observations were made in local checkout 7d1fcdc6 on 2026-09-08; remote master was newer. Recheck the candidate before implementing. Historical diagnostic call counts and line numbers are not current evidence.

| Original category | Owner / disposition |
| --- | --- |
| Requested speech-rate/reference policy | #160; rate is intentionally not clamped; include reference-rate normalization |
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

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

At audited master #161 (PR #191), #162 (PR #187), and #163 (PR #180) are merged. Preserve their regression contracts. #160 has no speech-rate-clamp work: rate is intentionally unclamped; it owns reference normalization and missing continuation policy. #164/#165 remain open. No parent closure is implied by this checklist reconciliation.
