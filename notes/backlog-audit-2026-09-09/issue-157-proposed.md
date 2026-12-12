Render blank verse and play scripts with author-specified meter, line breaks, per-character voices, and stage-direction affect, on every frontend.

Formant synthesis takes explicit prosodic control literally, and verse is the one text genre where the author already knows the stress pattern. The Direction Track (design/beauty-synthesis/13) is the input contract; the script format lifts into it and is never the source of truth. A voice is an entry in whichever frontend's `speakers:` registry is selected; nothing here is specific to one frontend's voice set.

Children, in dependency order:

1. #152 Direction Track: syllable anchor unit and a stress direction
2. #153 Score: line boundaries and caesurae as prosodic units
3. #154 Lexicon: Early Modern English addenda and grave-accent -èd expansion
4. #155 Voice selection from the Direction Track through the frontend registry
5. #156 Play-script format with scansion lines and a meter lint

#152 is the one that changes the sound; #153 and #154 are independent of it and of each other; #155 is independent of all three; #156 depends on all four.

Done when a marked-up speech from Hamlet renders on all three frontends with the authored meter audible and every stress, break, and voice decision visible in `explain` provenance.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

#152 is implemented (PR #184); keep its syllable-stress/source-ancestry tests as the foundation. Remaining children are #153-#156. Add @render_options@ as the shared rendering handoff needed by #156, and #205 for reliable syllabification. #154 addenda and #167 varieties must follow #141/#248 resource ownership. Original Pronunciation remains outside this epic's current acceptance.
