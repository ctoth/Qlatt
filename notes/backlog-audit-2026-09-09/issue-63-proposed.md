## Problem
`pre_boundary_lengthening` applies a boundary-strength-scaled multiplier uniformly across the final word. The roadmap notes deferred progressive lengthening as future work. The library now has the formalism: rhyme segments lengthen more than onsets, IP-final and word-final lengthening are separate effects, and word-final lengthening should not be implemented at all.

## Papers (notes.md already extracted)
- `papers/Campbell_Isard_1991_SegmentDurationsSyllable`: z-score elasticity, syllable-duration solve for k, progressive weighting `0.75^(n-i)`, Table I z-means by position.
- `papers/Byrd_2003_ElasticPhraseBoundaryLengthening`: pi-gesture clock slowing with boundary strength 0 to 1.
- `papers/Beckman_1990_LengtheningsShorteningsProsodic`: IP-final 30 to 50 percent rate-independent; word-final 10 to 20 percent speaker-dependent.
- `papers/Turk_2000_WordBoundaryDurationPatterns`: word-final lengthening not supported; word-initial onset lengthening supported; accentual lengthening asymmetric.

## Current state
- `public/rules/frontends/qlatt-english/phases/duration.yaml:182`.

## Acceptance criteria
- Progressive lengthening within the final syllable using the Campbell and Isard weighting, expressed as a scalar rule (or a new `syllable_elastic` rule kind if CEL cannot reach the rhyme), cited.
- IP-final and word-initial effects declared separately per Beckman and Turk; no word-final rule.
- Duration goldens regenerated with the per-position changes summarized.

Effort: M.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

The opening uniform-final-word claim is stale: current pre_boundary_lengthening already restricts to the final syllable and distinguishes boundary strength and obstruents. The remaining change is progressive within-syllable allocation. Existing current.syllable and SylStructure navigation can reach syllable membership; reuse scalar/CEL machinery rather than introduce syllable_elastic merely for navigation. Specify normalized per-position weights, interaction with current boundary multipliers, floors/caps, and fixed transition time; do not double-apply lengthening. #205 supplies reliable Qlatt syllable roles; #231 owns transition-item timing. A source-backed allocation formula and controlled onset/nucleus/coda plus non-final-syllable fixtures must precede tuning. Cite constants in params.policy.duration and validate all inherited Segment declarations.
