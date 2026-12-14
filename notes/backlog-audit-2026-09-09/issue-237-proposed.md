## Problem
The NVDA driver in `hosts/nvda` speaks (first live load 2026-09-09, NVDA 2025.3.2) but is rough. The reported symptoms are "sluggish" (latency, tracked separately) and "weird". The mechanisms in the driver that produce audible weirdness, independent of the synthesizer's own voice quality:

1. Every NVDA text chunk becomes its own render with its own 20 ms lead and 50 ms tail silence and its own phrase-level prosody, so a screen-reader utterance like "Settings dialog, list, item 3 of 12" is spoken as several disconnected phrases with gaps and a declination reset at each `IndexCommand`.
2. `CharacterModeCommand` is ignored, so spelled text is read as words.
3. Rate maps to `2 ** ((slider - 50) / 50)` and pitch to one octave around 110 Hz; neither mapping has been listened to at the extremes.
4. `BreakCommand` becomes a comma.

## Decision
- The driver sends the whole sequence between speech starts as one utterance and passes index positions as character offsets; the server returns `index` markers at the sample of the first frame whose source span starts at or after each offset, alongside word markers. `IndexCommand` handling in `speak()` then raises `synthIndexReached` from marker positions during playback (`WavePlayer.feed(..., onDone=...)` per marker segment), not from chunk boundaries. Lead and tail padding move behind a request flag the driver sets to 0 for all but the first and last chunk.
- `CharacterModeCommand(True)` wraps the affected text so the frontend spells it (the normalization rulepack's letter-name path from `spelling_mode_letter_names`).
- Rate and pitch mappings are listened to at 0, 25, 75, 100 and adjusted; the chosen curves are cited or labelled engineering estimates in the driver.
- `BreakCommand(time)` becomes a silence of that length in the request, not punctuation.

## Acceptance
- One NVDA utterance with three indexes produces one render and three `synthIndexReached` notifications in input order at nondecreasing sample times, verified by a unit test of the marker-to-index mapping in `test/speak-server.test.ts` and by the log in a live session.
- Spelling in NVDA reads letter names.
- README status updated after a second live session.

Effort: M. Related: #234, the latency issue.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

The server schema and RenderRequest currently carry neither marker requests nor scoped character/rate/pitch instructions. Own the protocol/schema/capability extension here and use @render_options@ to forward existing frontend options. Represent scoped commands explicitly; do not invent a text wrapper for spelling or discard mid-utterance RateCommand/PitchCommand while combining chunks. Specify UTF-16 source offsets at the Python/JS boundary and map through canonical Source/Token identity to output samples, including normalization expansion, repeated identical words, astral characters, punctuation-only/trailing indexes and indexes at the same sample. wordMarkers currently deduplicates by spelling, which must not lose occurrence boundaries. Marker times are nondecreasing, not strictly increasing when offsets coincide. Padding is per utterance; explicit timed breaks retain their requested silence without punctuation substitution. Cancellation/replacement must suppress callbacks from old runs. Python driver tests are required in addition to TypeScript server tests and live NVDA acceptance; no timing-only unit tests.
