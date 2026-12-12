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

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Effective generated parameter metadata must come from #251/#252 preparation, before allocating audio, rather than another harness merge or expansion. Resolve override precedence against the existing frontend request contract and #212 rate composition; do not use nodeParameterOverrides as a general voice/prosody API because it overwrites every frame. #76 owns valid frontend/backend pairing. Backend capability changes from #254 must be reflected in the controls, not masked by fallback sliders.
