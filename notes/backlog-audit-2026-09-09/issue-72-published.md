## Problem
`notes-sound-quality.md` issue 4 lists four misses: no AV-tracks-F0 correlation, no spectral emphasis on accented vowels, instant AV 0 to 62 dB steps at consonant-vowel boundaries, and possibly missing glottalization at phrase boundaries. Fry 1958 supplies the cue weighting (duration is the primary graded cue, F0 is all-or-none past about 5 Hz, intensity is secondary). `stress_spectral_tilt` already covers the spectral-balance half (Sluijter 1996).

## Papers
- `papers/Fry_1958_PerceptionStress`; the vocal-effort issue supplies the AV to F0 coupling.

## Acceptance criteria
- A consonant-vowel AV transition rule (ramp over a cited duration) in the formant or prosody phase.
- Accent amplitude boost bounded by Fry's intensity-to-duration equivalence, cited.
- A phrase-boundary glottalization rule, or a recorded decision not to add one.
- The four items in `notes-sound-quality.md` issue 4 each closed or explicitly deferred.

Effort: S.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Current vocal_effort and backend effort realization already couple F0 and amplitude, and stress_spectral_tilt already exists. Audit the four claimed misses against that path before adding boosts. A transition must be visible at the interpreter's scheduling boundary; changing an AV target in a scalar rule alone does not create a ramp. Coordinate geometry with #245/#231 and existing defaultScheduling/ramp/step metadata, preserving instantaneous branch switches. Fry's stress-perception results do not by themselves supply an AV ramp duration or glottalization algorithm; attribute those independently. Keep this issue's explicit glottalization disposition rather than silently adding an uncited rule.
