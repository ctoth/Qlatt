## Problem
`place_f2_locus`, `dark_l_allophony`, and `r_f3_lowering` exist but their target values come from policy params. Two uncited papers give synthesis-ready numbers: Dalston tabulates F1 to F3 steady states, steady-state durations, transition durations, and transition rates for w, r, l by adult male, adult female, and child; Delattre gives the F2 loci by place, the F1 locus for voiced stops, and the 50 percent silent-interval rule.

## Papers (notes.md already extracted)
- `papers/Dalston_1975_SonorantAcoustics`, `papers/Delattre_1955_AcousticLociTransitionalCues`.

## Acceptance criteria
- Policy params in `formant.yaml` and the w, r, l entries in `inventory.yaml` cite the specific Dalston and Delattre table rows; values updated where they differ.
- The closure-to-transition ratio rule from Delattre added to the structural phase for voiced stops, cited.
- Goldens regenerated with the changed phonemes listed.

Effort: S.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Target values already live in frontend policy/inventory; this is a cited acoustic-model change, not just declarative cleanup. Trace speaker scaling, current sonorant/locus rules and structural stop budgets before replacing entries. Select matching study population/context and table rows; do not replace every differing value merely because another study reports a different number. The proposed closure/transition ratio must preserve the owning total-duration contract and coordinate with #231; verify the source meaning before coding it. Test steady targets and transition geometry separately, with neutral speaker controls and an explicit golden delta report.
