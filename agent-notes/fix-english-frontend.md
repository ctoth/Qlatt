<!-- codex-stop: 01a29fbe-6a4e-7de0-a84c-75220797457e -->
- [x] Fix #490 abbreviation context and punctuation | Evidence: g2p-text-normalize.test.ts covers the reported spellings and sentence ends in both voices.
- [x] Fix #491 grouped cardinals | Evidence: both grouped amounts and spaced list control passed.
- [x] Fix #492 meaningful symbols, currencies and fractions | Evidence: symbol and fraction examples plus date controls passed.
- [x] Fix #493 Latin folding and loss diagnostics | Evidence: both voices passed folded words and original UTF-16 offsets after an expansion and a surrogate pair.
- [x] Fix #494 dictionary key collisions | Evidence: all nine word and frontend combinations passed in english-segments.test.ts.
- [x] Fix #495 local directions across pauses | Evidence: both directions on both punctuation cases passed with unchanged pause lengths.
- [x] Fix #500 nucleus scaling | Evidence: My pie at rates 1 and 2 and four initial budget checks passed.
- [x] Fix #501 inactive syllable members | Evidence: annotation-syllable-cluster.test.ts checked the counts and shortening decisions.
- [x] Fix #503 stop deletion | Evidence: Last week and Old man lose their clustered stop and both vowel controls keep it.
- [x] Fix #504 glottalization | Evidence: country, industry and entry retained releases and atlas still glottalized.
- [x] Push and open a linked PR | Evidence: GitHub lists all ten closing references on https://github.com/ctoth/Qlatt/pull/542.
- [x] Follow CI through completion | Evidence: https://github.com/ctoth/Qlatt/actions/runs/51184310814 passed all seven checks after the fixes below.

# Goal
Fix ten open English frontend issues and submit the changes for review.

## State
All ten reports reproduced against master in 62 failing cases. All 218 tests in seven targeted files passed with eight updated track snapshots. The two files with stronger controls then passed all 132 tests, including a fully unsupported word and the exact GS position before L in atlas.
The curly apostrophe in “I can’t.” triggered a false warning in both voices. Moving the one-code-unit apostrophe substitution ahead of source folding preserved offsets and passed all 158 normalization and corpus cases.

## Decisions and why
Use one branch because the reports share recognition, graph and timing behavior.
Exercise reported inputs on the original rules first.

## Surprises
An empty splice needs to close the interval by moving the surviving boundary. The duration scalar rounds each write to whole milliseconds.
Active vowel counts and the earlier nucleus budget change 19 of 20 phrases in each of the ordinary and fast corpora. Maximum absolute time changes were 169 and 143 ms. Six default pitch traces and the eight Qlatt tone tracks changed. The four DECtalk tone tracks held.

CI required updates to the native CEL contract, the source position for doctor, the No. abbreviation control and seeded audio expectations. The two CI renders agreed for all six cases. A comparison with master showed that only ER in world changed duration, from 114 to 139 ms in English and 103 to 120 ms in Beauty.

## Next step
Leave PR #542 open for review once the final apostrophe change passes CI.
