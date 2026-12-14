**Context.** CMU already covers thee, thy, hath, doth, 'tis, ne'er, o'er. It does not have the metrically expanded past participles (banishèd, blessèd, wingèd) or the elided forms verse uses (heav'n, e'er, 'gainst, i' th'), and `transcribeText` only handles CMU-style leading and trailing apostrophes. Syllable count is the whole game in meter, so these must be right.

**Decisions.**

- A frontend-owned addenda resource (physical placement follows #141/#248) in CMU JSON shape, listed in each `frontend.yaml` under a new `lexicon_addenda: [path, ...]` key. `loadFrontendResources` layers addenda over the frontend dictionary before `makeDictLookup`; addenda entries win. Provenance reason names the addenda file.
- A grave accent on a final `-èd` is an orthographic instruction, recognized as source-preserving orthographic metadata and applied after selected-frontend pronunciation lookup: look up the unaccented word, strip a final `T` or `D` from the transcription, append `IH0 D`. Decision type `metrical_expansion_applied`. Words whose base already ends in `IH0 D` (wanted, needed) pass through unchanged.
- Elided spellings with an internal apostrophe (heav'n, o'erthrown, ta'en) go in the addenda file rather than a rule; the list is finite.
- The addenda file carries a citation header (Crystal, *Shakespeare's Words*; Kökeritz 1953 for the -èd convention).

**Acceptance.** "banishèd" syllabifies to 3, "banished" to 2, on all frontends. "heav'n" is one syllable. The dictionary-miss audit script reports zero misses on a 200-line verse sample.

Related: #41 (dictionary build data), #77.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Do not place new data at public/lexicon or add a competing global loader: use frontend-owned resources under #141 and #248, with explicit selected-frontend phoneme conventions. Current dictionaries are spelling-to-string maps, so a citation header cannot masquerade as a pronunciation entry; retain attribution in resource metadata. Orthographic -èd handling needs the selected pronunciation, which is not available in a pre-lookup text rewrite. Separate recognition of the orthographic instruction from post-lookup pronunciation transformation, preserve source identity and stress, and coordinate precedence with #65/#211/#214. Do not duplicate the suffix when the pronunciation already contains the syllabic ending. Freeze the 200-line corpus and distinguish legitimate LTS fallback from missing required addenda; a zero-miss claim requires actual sourced entries.
