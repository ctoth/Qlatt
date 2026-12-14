**Context.** `inventory.yaml` vowel targets are Hillenbrand 1995 adult male averages, which is General American. The collection now has measured targets for other varieties: Ferragne and Pellegrino 2010 Table 3 (median F1/F2 for 11 monophthongs across 13 British Isles accents, male speakers), Deterding 1997 (SSB F1/F2/F3 by sex, connected speech, with a measured centralization relative to citation forms), and Clopper 2005 (six US regions as per-vowel shift directions, no raw table).

**Decisions.**

- `varieties/<id>/inventory-overlay.yaml` carries only the vowel entries that differ, applied through the inventory overlay contract from #249/#167. Each entry cites the table and row it came from.
- `ssb`: F1/F2/F3 from Deterding 1997 Table 2 male connected-speech values, since the synthesizer produces connected speech and Deterding shows connected forms are centralized by a measured amount. Female values come from the speaker's `formant_scale`, as today, not from Deterding's female table; the discrepancy is recorded in the file header as a known simplification.
- `sco`: the proposed Ferragne Table 3 raw-Hz source and averaging procedure are not established by the source notes. Verify the numerical source, units and represented Scottish variety before adopting target values; label any retained GA F3 as an engineering approximation.
- `gam`: no overlay. Clopper 2005 regional shifts are out of scope; they become a follow-up once a raw-Hz source (Clopper 2004 dissertation) is in the collection.
- Diphthongs: Ferragne gives only qualitative trajectories. Keep the GA trajectory shapes and move only the endpoints to the variety's monophthong targets for the matching lexical sets. Recorded as an engineering estimate in the file.
- Bandwidths stay Kent and Vorperian 2018 for all varieties.

**Acceptance.** Rendering the Wells keyword list in `ssb` and `sco` yields measured F1/F2 within 10 percent of the cited table medians at vowel midpoint, checked by the existing track-analysis tooling. `gam` unchanged.

Citations: Ferragne and Pellegrino 2010; Deterding 1997; Clopper, Pisoni and de Jong 2005; Hillenbrand 1995; Kent and Vorperian 2018.
Related: #167, #64, #69.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

The cited Ferragne_2010_FormantFrequenciesVowels13 notes describe primarily normalized Bark/z-score plots and explicitly flag the need to locate raw-Hz data. The claimed ready-made Table 3 Hz medians are not established by the extraction. Do not average normalized Glasgow/Highlands coordinates into absolute-Hz targets or label that a measured Scottish Standard English table. First establish the actual numerical source, units, population and conversion with a cited data manifest; unsupported values remain explicit estimates. #249/#167 own overlay semantics. Test authored inventory targets separately from rendered midpoint formants, which also include speaker scaling/coarticulation; the 10% rendered test requires controlled context and a defined estimator.
