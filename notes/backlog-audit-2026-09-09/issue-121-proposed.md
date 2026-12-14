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

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Coordinate named Direction Track voice precedence with #155; it is currently not consumed by frontend voice resolution. GUI work must not imply global.voice.name already selects a registry voice. Shared headless option forwarding is @render_options@. Preserve the selected frontend's available speaker registry rather than requiring new qlatt/beauty voice registries in this GUI issue.
