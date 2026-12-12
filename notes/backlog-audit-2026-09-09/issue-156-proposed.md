**Context.** With #152, #153, #154, and #155 in place, a play script is a thin lifting layer over (score, direction track) per speech, the same shape as `src/input/inline.ts`, and stays out of the source-of-truth position that design/beauty-synthesis/13 reserves for the Direction Track.

**Decisions.** Format, `src/input/script.ts`, `parseScript(text): ScriptSpeech[]` where each speech is `{ character, input: DirectionInput }`:

```
HAMLET (voice: paul, affect: sad@0.5)
  x /  x /   x  /  x  /  x  /
  To be, or not to be, | that is the question:
  [aside, soft]
  Whether 'tis nobler in the mind to suffer
```

- A speaker header is an all-caps name followed by an optional parenthesised binding list. `voice:` sets `global.voice.name` (resolved against the selected frontend's registry, #155); `affect:` sets `global.affect`. Bindings persist for that character across the script.
- A scansion line contains only `x`, `/`, `\`, and whitespace, and applies to the next text line. `/` writes stress 1, `\` stress 2, `x` stress 0, one mark per syllable in order, via syllable-anchored stress directions (#152). Text lines without a scansion line get dictionary stress.
- `[...]` on its own line is a stage direction: comma-separated affect preset names, gesture names (sigh, breath, creak), or `preset@degree`, applied as a local Direction Track span, an overlay anchored to the next line (anchor unit: the line's token range; see docs/frontend-document-model.md decision 9).
- Newlines and `|` pass through to the score (#153).
- Meter lint: for every scansion line, the mark count must equal the syllabifier's syllable count for the text line. Mismatch is `E_METER_SYLLABLE_COUNT` naming the line, both counts, and the per-word syllable counts so the author can see where to elide or expand. Scansion is authored, never inferred; the machine only checks.
- CLI: `scripts/render-script.ts --frontend-id X --script file.txt --out dir` renders one WAV per speech plus a concatenated WAV, and writes each speech's lifted direction track as JSON beside it so the lifting is inspectable.
- Fixture: `test/fixtures/verse/` with three speeches (one per frontend in the golden corpus) and the lint's expected counts.

**Acceptance.** The fixture renders on all three frontends; provenance for any stressed vowel traces to the scansion line and column; a deliberate 11-count line fails the lint with the per-word breakdown.

Related: #99 (tts-dsl docs), #95 (explain tool), #121.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

The shared RenderRequest/backends currently drop speaker, voice-quality and Direction Track inputs: depend on @render_options@ for forwarding rather than implement a separate script synthesizer. Use #153 line-to-canonical-token mapping and #152's existing syllable anchors, after actual selected-frontend syllabification (#205). Literal gesture/preset names must resolve through the selected resources; do not assume the illustrative soft/aside/sigh names are implemented or silently ignore unknown names. Preserve source locations of scansion and directives. The all-frontend fixture must use available voices or a neutral registry-free control; it cannot require Paul on a frontend without that registry.
