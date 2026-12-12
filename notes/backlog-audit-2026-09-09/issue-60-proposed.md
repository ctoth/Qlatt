## Problem
Silent parameter mistakes (formants closer than the perceptual merge distance, bandwidths outside measured ranges, nasalization below audibility, breathiness below threshold) produce no diagnostic. The diagnostics system exists for exactly this, per AGENTS.md section 3.

## Papers (notes.md already extracted)
- `papers/Chistovich_1979_CenterGravityEffectVowel`: critical distance 3.0 to 3.5 Bark; Bark formula; merging weighted by A2/A1.
- `papers/Stevens_1972_QuantalNatureSpeech`, `papers/Stevens_1989_QuantalNatureSpeech`: nasalization audibility 6 to 9 dB; breathiness H1 +5 to 8 dB; critical spacing.
- `papers/Iseli_2007_VoiceSourceAgeSexVowel`: bandwidth estimator `Bi = 80 + 120 * Fi / 5000`; formant and bandwidth tables by vowel, sex, and age.
- `papers/deCheveigne_1999_FormantBandwidthCompetingVowels`: the 4x bandwidth, 10 dB amplitude, 6 percent F0 equivalence.

## Acceptance criteria
- Track-level diagnostics (warn) for: adjacent formants within 3.5 Bark; bandwidth more than a stated factor from the Iseli estimate; nasal pole-zero pair below the audibility threshold; each with the citation in the message.
- A `bandwidth_estimate` realize rule usable as a cited default replacing engineering-estimate bandwidths in the inventory.
- `npm run lint:audio` surfaces the new diagnostics on the corpus.

Effort: S.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

The current track contains synthesizer controls, not measured H1/H2 or nasal audibility. Do not equate formant spacing with an invalid vowel, or a pole/zero frequency difference with a dB audibility measurement. Before numerical warnings, specify the observable quantity, model applicability, conditioning, and cited threshold; unsupported measurements must be reported unavailable, not guessed. Source notes attribute B = 80 + 120*F/5000 to Mannell 1998 as used by Iseli for harmonic correction, not a universal physiological bandwidth validity bound. Keep model target retuning out of diagnostics; a backend realize value cannot retroactively replace frontend inventory targets. #210 owns common classification/analysis policy; #165 owns the tracked lint entry point and clipping. Required source/measurement disposition belongs in this issue before implementation; no new arbitrary multiplier is approved.
