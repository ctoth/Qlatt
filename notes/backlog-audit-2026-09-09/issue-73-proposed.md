## Problem
The gap analysis turned up housekeeping that will mislead the next reader.

## Checklist
- [ ] `papers/ishizaka1972.pdf` and `papers/rosenberg_JASA_1971.pdf` sit loose with no directory and no `notes.md`; both are prerequisites for the two-mass source and Rosenberg C issues. Run them through the paper-reader and add to `paper-quest.md`.
- [ ] `crates/fujisaki-resonator` implements klsyn88 `parwv.c` formant history compensation, not the Fujisaki intonation model. Rename (e.g. `history-compensated-resonator`) or add a leading `//!` comment saying so.
- [ ] Nine crates have no `//!` module doc comment citing their paper, contrary to AGENTS.md: `resonator`, `antiresonator`, `lf-source`, `oversampled-glottal-source`, `impulsive-source`, `square-source`, `triangular-source`, `tilt-filter`, `aerodynamic-model`.
- [ ] `notes-proposed-frontend-rules.md` lists `t_flapping`, `t_glottalization`, `polysyllabic_shortening`, `f0_downstep`, and `dac_coarticulation_scaling` as remaining; they are implemented (`postlexical.yaml:79,140`, `duration.yaml:156`, `accent-inventory.yaml`, `formant.yaml:374`). Update the note.
- [ ] Hawks and Miller 1995 bandwidth formula is not in the library; add to `papers-to-find.md` under Formant Bandwidth.
- [ ] `papers/Richards_1968_AcousticRadiationFundamentals` appears miscollected (its own notes say so); move to `unused-papers/` or annotate.
- [ ] `papers/Bjorklund_2016_SubglottalPressureSPL` notes flag a PDF retrieval failure; verify the numbers before citing them in code.
- [ ] Of 362 papers with notes, 255 are not referenced from any source file. Add a script (`scripts/paper-coverage.ts`) that reports the referenced and unreferenced sets so this number is tracked.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Recount against current source rather than treating historical counts as acceptance. crates/fujisaki-resonator already starts with a klsyn88 compensation citation; prefer clarifying its non-intonation role over a gratuitous crate/registry/ABI rename. Several listed crates now have module citations; verify each before editing. Paper folders contain extracted notes even when PDF retrieval is incomplete; preserve source identities and verify acquisition status. #254 owns model-fidelity/source adjudication; this issue owns library hygiene and the reusable coverage report. Do not move papers out of the shared library as part of package extraction.
