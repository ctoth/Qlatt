**Context.** `tokenizeScore` splits on whitespace and derives phrases only from `. , ; : ! ?`. A verse line ending without punctuation (enjambment) is indistinguishable from mid-line whitespace, and there is no mid-line caesura unit. Verse needs a light line-end boundary (lengthening, small pause, no F0 reset) and a lighter caesura.

**Decisions.**

- The score keeps newlines. `tokenizeScore` records `lines: TokenRange[]` alongside `phrases`; `line` becomes an anchor unit.
- A `|` token in the score is a caesura marker. It is removed from the word list and recorded as a caesura position on the line record. It is score syntax, not markup: it names a structural position the way punctuation does.
- Lowering: each line end that is not already a punctuation phrase boundary gets an implicit `break: { strength: 2 }` direction; each caesura gets `strength: 1`. Both are `DecisionRecord`s citing Selkirk 1984 and Turk & Shattuck-Hufnagel 2000 on boundary strength and pre-boundary lengthening.
- Break strength lowers to `breakIndex` on the last segment before the boundary, which the annotation phases already consume. Verify each frontend's existing breakIndex consumers implement the required BI1/BI2 behavior; add only the cited missing boundary integration.
- Preserve source line boundaries before normalization; existing prose without authored line boundaries is unchanged.

**Acceptance.** A two-line enjambed couplet produces one breakIndex 2 at the line end and no phrase-boundary F0 reset there. A `|` produces breakIndex 1. Golden renders for existing prose corpora are byte-identical.

Related: #63 (phrase-final lengthening), #49 (pauseScale), #67.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Current tokenizeScore discards all whitespace structure via split(/\s+/); normalization runs separately through Source/Token Items. Preserve line/caesura source offsets before normalization, then map to canonical terminal Token/Word occurrences, including number expansion, punctuation, CRLF and empty lines. Extend AnchorUnit, ResolvedScore, parser/schema/serialization and resolveAnchor together; an added lines property alone is insufficient. Test actual BI1/BI2 pause/F0 behavior on all frontends rather than assuming no rule change is needed. #212 owns punctuation/rate reconciliation; #174 consumes authored boundary precedence. Default prose behavior must remain unchanged; do not retokenize by spelling.
