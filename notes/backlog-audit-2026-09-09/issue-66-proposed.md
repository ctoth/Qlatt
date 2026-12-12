## Problem
F0 is generated from ToBI point targets with linear interpolation and a symmetric parabolic sag; `notes-sound-quality.md` asks for smoother contours. Taylor 2000 is uncited and its notes carry the full Tilt to RFC conversions, quadratic contour synthesis, and a ToBI to Tilt mapping table. Fujisaki is cited but no command-response phrase/accent generator exists in any frontend; the `fujisaki-resonator` crate is unrelated (klsyn88 formant history compensation), which will mislead readers.

## Papers (notes.md already extracted)
- `papers/Taylor_2000_TiltModelIntonation`: `A_rise = A_event * (1 + tilt) / 2`, `f0(t) = A_abs + A - 2A(t/D)^2`, ToBI mapping (H* to tilt -1 at 40 ms; L+H* to tilt +1 at -70 ms).
- `papers/Fujisaki_InformationProsodyModeling`: phrase and accent command filters.

## Current state
- `public/rules/frontends/qlatt-english/phases/prosody.yaml` point rules; `f0_layer` rule kind already inserts PhraseCommand and Tilt layers (19 uses), so the layer plumbing may already be half there.

## Acceptance criteria
- A `contour_model:` policy switch selecting `tobi_points`, `tilt`, or `fujisaki`.
- Tilt: each accent point gains `tilt`, `amplitude`, `duration`, `position` from the Taylor mapping table, realized by the existing layer renderer.
- Fujisaki: phrase and accent commands emitted per break index and accent, with alpha and beta constants cited.
- Rename or document `crates/fujisaki-resonator` so nobody concludes the model is done.

Effort: M each.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Current lowering.ts already renders PhraseCommand/Tilt relations through renderLayeredF0 and crates/f0-filters; DECtalk actively uses layered commands. Relation names do not prove Taylor Tilt or the complete Fujisaki phrase/accent equations are implemented. Audit the existing kernel equations against the named models, then add only missing kernels and cited model-owned command generation. Reuse output.lowering.f0 renderer/model selection and coordinate its declarative migration with #246; do not add an independent contour_model switch that can disagree with it. Preserve point and DECtalk controls. #73 owns resonator naming/docs; crates/fujisaki-resonator already documents klsyn88 history compensation. Separate model-generation fixtures from mathematical kernel fixtures.
