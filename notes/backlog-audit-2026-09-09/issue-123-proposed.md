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

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Resource/configuration identities come from #248 and effective settings from #120/#122. Persist logical package/voice identity and user settings, not repository CWD or file URLs as portable identity. Exact reproduction also needs effective configuration/version identity and deterministic seeds where supported. Reporting a missing dependency or changed configuration is required; saved settings do not authorize hidden resource substitution.
