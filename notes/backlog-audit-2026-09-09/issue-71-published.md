## Problem
The affect presets are engineering estimates plus scattered citations. Scherer, Banse, and Mozziconacci give per-emotion acoustic profiles stated jointly in loudness, F0 range, and voice quality, which cannot be expressed until the vocal-effort param exists. Once it does, the presets can be re-derived from cited profiles.

## Papers
- `papers/Scherer_1986_VocalAffectExpressionReview`, `papers/Banse_1996_VocalEmotionAcousticProfiles`, `papers/Mozziconacci_2002_ProsodyEmotions`, `papers/Mozziconacci_1998_SpeechEmotionProsody`, `papers/Burkhardt_2005_GermanEmotionalSpeechDatabase`, `papers/Goudbeek_2010_ValencePotencyVocalEmotion`, `papers/Juslin_2003_CommunicationEmotionsVocalExpression`.

## Acceptance criteria
- Each emotion preset in the (by then declarative) preset YAML cites the profile row it was derived from, with effort, F0 mean, F0 range, rate, and voice quality fields filled from the paper.
- Engineering-estimate labels removed where a published profile now supplies the value.

Effort: M. Depends on the vocal-effort and affect-preset issues.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

The prerequisites are present: qlatt-english prosody has vocal_effort, klatt80-baseline semantics realizes effort coupling, and public/rules/affect/presets.yaml is declarative. This issue owns the evidence-to-preset mapping, not a second effort implementation. Distinguish measured dimensional correlations from exact synthesizer parameter values; retain engineering-estimate labels for any conversion not supplied by the paper. Check supported backend controls and avoid double-counting effort-induced F0/AV/TL changes alongside direct preset boosts. #141 owns resource placement; #247 owns behavior-preserving frame projection. Neutral degree and unavailable-model controls need regressions.
