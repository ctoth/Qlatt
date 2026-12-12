## Problem
Rate changes scale durations and apply a single undershoot coefficient that is an explicit engineering estimate. Gay 1978 gives the rate-invariant-target rule with explicit compressions (nucleus about 0.77, closure 0.90 to 0.95, transition 0.85 to 0.90) and a 40 to 80 Hz transition-onset shift for fast speech, and separates stress effects from rate. van Son 1997 gives the casual-speech reduction pattern and the finding that w, l, j, r do not reduce.

## Papers (notes.md already extracted)
- `papers/Gay_1978_SpeakingRateFormantMovements`, `papers/vanSon_1997_ConsonantReduction`, `papers/Crystal_1982_SegmentalDurationsConnectedSpeech`. In-repo: `notes-speech-rate-research.md`, `notes-speech-rate-impl.md`.

## Current state
- `duration.yaml:333,347` (`speech_rate_scaling`, `pause_rate_scaling`); `formant.yaml:450` (`vowel_rate_undershoot`); `frontend.yaml:21-24` (0.3 estimate).

## Acceptance criteria
- Per-class rate compressions from Gay replace the uniform multiplier; the undershoot coefficient is replaced by Gay's transition-onset shift, both cited.
- A `casual` register policy applies van Son reductions with the sonorant exemption.
- The 0.3 engineering estimate is gone.

Effort: M.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

The uniform-rate premise is stale: speech_rate_scaling now derives per-class elasticity from Crystal & House 1982 paired tempo means and uses resolution: standard on total duration; rate is intentionally unclamped. vowel_rate_undershoot is bounded to weight <=1. Preserve those contracts and #160/#212 rate ownership. Remaining work is the cited articulatory/casual-speech model, not simply swapping one global coefficient. Establish which study conditions support each change, how transition-onset movement differs from steady-target undershoot, and interaction with lexical stress and #231 transition budgets before changing output. Keep the existing model as a quantitative control; new constants need source or estimate attribution.
