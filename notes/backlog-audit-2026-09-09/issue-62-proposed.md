## Problem
van Santen 1994 is cited three times, only for accent interactions. The duration model itself (r = 0.93, 73 percent listener preference over Klatt rules) is not implemented. The Klatt path should stay available for A/B comparison.

## Papers (notes.md already extracted)
- `papers/vanSanten_1994_SegmentalDurationTTS`: sums-of-products definition; Klatt restated as a special case; 8-factor vowel model (32 params); intervocalic-consonant model; piecewise multiplicative correction; category tree; directional invariance; position encoded as word-initial plus word-final; speaking-rate table; Table 1 stress-ratio consonant durations.
- `papers/vanSanten_1993_SegmentalDuration`, `papers/vanSanten_1997_ProsodicModeling`.

## Acceptance criteria
- A `duration_model:` policy switch in `frontend.yaml` selecting `klatt` or `sums_of_products`.
- The SoP model as YAML tables (factor levels and S values) with the paper's parameter values where published, engineering-estimate labels where not.
- Provenance records name the factor terms that contributed to each segment duration.
- A corpus comparison of the two models against Crystal and House 1988 class means, recorded in the PR.

Effort: L.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Current duration is an ordered series of effects with per-effect rounding, Klatt floors, standard total-duration rate multiplication, and final floors/caps (hrg/rule-engine.ts and qlatt-english/phases/duration.yaml). Coordinate composition with #229 rather than adding a parallel duration engine. The vanSanten_1994_SegmentalDurationTTS notes explicitly say the fitted parameter set is not published in full. First deliver a factor/parameter availability table, cited supported model subset, and explicit estimate/calibration provenance; paper-reported accuracy/preference is not this implementation's acceptance score. Define the corpus and class mapping before comparison. Preserve the Klatt control path and rate/floor semantics; selecting a new model must not apply both duration models.
