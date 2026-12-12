**Context.** `phases/postlexical.yaml` in qlatt-english is General American: t-flapping, d-flapping, t-glottalization, to-reduction. Fitt 1999 shows the variety-specific processes as slash-context rewrites keyed to accent, for example post-vocalic r-deletion before a consonant or pause for non-rhotic varieties, and NURSE resolution differing between GA and RP. Those are CEL rules in the existing engine; what is missing is the split between shared and per-variety rules.

**Decisions.**

- Split the current file into `phases/postlexical.yaml` (processes shared by all three first varieties) and `varieties/gam/postlexical.yaml` (flapping, GA to-reduction). The split is a move, not a rewrite: `gam` golden stays byte-identical.
- `varieties/ssb/postlexical.yaml`: r-deletion before consonant and pause, linking r before a vowel across a word boundary, intrusive r off by policy flag, BATH lengthening keyed on `lexical_set == "BATH"`, t-glottalization restricted to pre-consonantal and final positions, yod retention keyed on the yod tag. Each rule cites Fitt 1999 or Wells 1982 by section.
- `varieties/sco/postlexical.yaml`: rhotic (no deletion), Scottish Vowel Length Rule as a duration rule keyed on a following voiced fricative, /r/, or morpheme boundary, FOOT/GOOSE merger and LOT/THOUGHT merger as phoneme rewrites, no BATH lengthening. Cites Wells 1982 vol. 2 and Scobbie, Hewlett and Turk 1999.
- Rule ordering: variety rules run after the shared file within the same phase. Ordering is declared in the bundle, not inferred.
- Consonantal processes GA and SSB share (palatalization patterns, d-deletion) stay in the shared file.

**Acceptance.** "car park" renders with no /r/ in `ssb` and with /r/ in `gam` and `sco`; "far away" renders a linking r in `ssb`; "bath" is long in `ssb`, short in `gam`; "brewed" is longer than "brood" in `sco` and equal in `gam`. Each traced to a cited rule.

Citations: Fitt 1999; Fitt & Isard 1998; Wells 1982; Scobbie, Hewlett and Turk 1999.
Related: #168, #42, #46.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Depends on #167 overlay selection and #168 per-vowel/lexical metadata. Preserve original General American rule order when splitting files: include concatenation does not replace an existing phase and duplicate phases fail validation. Scottish Vowel Length Rule needs morpheme-boundary evidence; current G2P morphology hints are not automatically Segment boundary features. Trace/preserve that evidence (including brewed vs brood) rather than test spelling in postlexical rules. Duration effects execute in the duration phase; inventory/phone rewrites execute before structural materialization. Validate all selected inventories and inherited schemas.
