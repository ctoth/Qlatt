Make a speaker's regional variety (SSB, General American, Scottish Standard English first) a declarative policy layer over one lexicon, on every frontend. In this codebase `accent` means pitch accent, so the regional sense is called **variety** throughout.

The design follows Unisyn (Fitt and Isard 1998, 1999; Fitt 1999): one lexicon, a Wells lexical-set tag where General American neutralizes a distinction, and a per-variety post-lexical rule file. Vowel targets come from measured tables (Ferragne and Pellegrino 2010, Deterding 1997). Prosody follows Grabe 2004 and Grabe, Kochanski and Coleman 2005: accent placement is shared, only tune shape varies. Rhythm follows Grabe and Low 2002 and Ferragne and Pellegrino 2004: a continuous vowel-reduction scale, no isochrony mechanism. All eleven papers are in `papers/` with notes; Wells 1982 and the Unisyn user guide are listed in papers-to-find.md.

Children, in dependency order:

1. #167 selection contract and bundle layout
2. #168 lexical-set overlay
3. #169 shared vs per-variety postlexical rules
4. #170 vowel inventory overlays
5. #171 tune weights, fall shape, vowel-reduction scale

#167 first. #168 and #170 are independent of each other; #169 depends on #168; #171 depends only on #167.

Decisions already made: first varieties are `ssb`, `gam`, `sco`; `gam` is the empty bundle and must stay byte-identical; Original Pronunciation for the verse track (#157) waits until Crystal 2016 is in hand; US regional shifts (Clopper 2005) wait for a raw-Hz source.

Done when the Wells keyword sentence list renders in all three varieties on all three frontends with every difference traced to a cited table or rule.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Current children #167-#171 are not all implementation-ready: include is not an override engine, lexical metadata needs vowel-occurrence alignment, and Scottish target/tune claims require numerical source correction. #249 owns the shared overlay/language disposition; #167 consumes that decision per request. Preserve the selected gam/ssb/sco scope and unchanged gam control, but do not certify Scottish fidelity using unsupported tables. Track source readiness per child before feature implementation; no new language-package infrastructure is approved by this grooming.
