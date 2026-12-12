**Context.** Two results from the collection settle what a variety may change in prosody. Grabe, Kochanski and Coleman 2005: nuclear accent location is essentially invariant across Cambridge, Newcastle, and Belfast for statements and wh-questions, while nuclear accent shape is maximally variety-specific. Grabe 2004 gives nuclear tune percentages for seven dialects by four sentence types and a per-dialect truncation-versus-compression behavior for falling accents on short words. Grabe and Low 2002 and Ferragne and Pellegrino 2004: vowel-duration variability distinguishes varieties, consonant timing does not, varieties form a continuum, and vowel reduction is the mechanism.

**Decisions.**

- Pitch accent placement rules stay shared. No variety may move accents.
- `varieties/<id>/tune-weights.yaml`: for each sentence type the tune grammar already distinguishes, a weight table over the nuclear tunes in `policy/tune-grammar.yaml`, taken from the Grabe 2004 rows for the nearest measured dialect (`ssb` from Cambridge; `sco` only after a matching source or explicit engineering policy is adopted; the cited IViE tables do not include Glasgow). Selection is deterministic: the highest-weight tune is chosen. The table is a documented preference order, not a sampler; sampling is a later option, off by default.
- A `falling_accent_short_word: truncate | compress` flag per variety, consumed by the existing F0 target rules where a falling accent lands on a short voiced stretch. `ssb` compression is supported by the Cambridge comparison; Scottish truncation is not established by that source and needs a separate cited disposition.
- `varieties/<id>/duration-overlay.yaml`: one scalar `vowel_reduction_scale` applied to the existing unstressed-vowel duration multipliers and to the schwa-ward spectral reduction, cited to Grabe and Low 2002 as the mechanism. `gam` and `ssb` 1.0; `sco` 0.85 as an initial estimate from Ferragne 2004's lower vowel nPVI for Scottish accents, flagged as an estimate. No isochrony mechanism.
- Belfast-style rising declaratives are out of scope until a Belfast variety exists; the rise-plateau-fall tune is noted in the tune-grammar file as unsupported.

**Acceptance.** The same statement renders with the same accent locations in all three varieties; nuclear tune choice and short-word fall shape differ per the tables; Report vowel nPVI on a controlled corpus against a source-matched expectation; the contradictory higher-versus-lower Scottish criterion is withdrawn pending the numerical source disposition. All three changes are traced to the cited tables.

Citations: Grabe 2004; Grabe, Kochanski and Coleman 2005; Grabe and Low 2002; Ferragne and Pellegrino 2004.
Related: #167, #66, #67, #72.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

The Grabe_2004 notes list Cambridge, Leeds, Newcastle and Belfast for compression/truncation, and seven nuclear-tune dialects without Glasgow. The current attribution of Scottish truncation/Glasgow weights is unsupported by that source. Obtain and approve a matching source or explicitly attributed engineering policy before implementing those Scottish values; Cambridge fallback is not measured Scottish evidence. The original acceptance asks for higher Scottish nPVI while its rationale says lower; the 0.85 multiplier does not establish either result. Define the actual duration transformation (duration and spectral reduction have different units/semantics), then compare controlled corpus metrics with source-matched evidence. Shared accent placement is this bounded policy choice, not a universal no-variety-placement law. #249/#167 must settle overlay ownership first.
