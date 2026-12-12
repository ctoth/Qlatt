# Draft issues: verse and dramatic-script support

Five issues plus an umbrella. Voice wording is frontend-neutral throughout: a
voice is an entry in the selected frontend's `speakers:` registry
(`getVoiceRegistry` reads that block from any frontend spec), not a DECtalk
concept. Today only dectalk-english populates the block.

---

## Umbrella: verse and dramatic-script rendering

Labels: enhancement, frontend-rules

Render blank verse and play scripts with author-specified meter, line breaks,
per-character voices, and stage-direction affect, on every frontend.

Formant synthesis takes explicit prosodic control literally, and verse is the
one text genre where the author already knows the stress pattern. The
Direction Track (design/beauty-synthesis/13) is the input contract; the script
format lifts into it and is never the source of truth.

Children, in dependency order:

1. Syllable anchors and a `stress` direction (#A)
2. Line and caesura boundaries in the score (#B)
3. Early Modern English lexicon addenda and `-èd` expansion (#C)
4. Voice selection from the Direction Track through the frontend registry (#D)
5. Play-script format with scansion lines and a meter lint (#E)

Done when a marked-up speech from Hamlet renders on all three frontends with
the authored meter audible and every stress, break, and voice decision visible
in `explain` provenance.

---

## A. Direction Track: `syllable` anchor unit and a `stress` direction

Labels: enhancement, frontend-rules, declarative

**Context.** Every frontend's intonation and duration rules key on the
phone-level `stress` feature: dectalk-english hat rise, stress impulses, and
terminal gestures fire on `current.stress == 1`; qlatt-english and qlatt-beauty
gate `isAccented` on `stress == 1` plus content-word status
(`policy/accent-policy.yaml`). Stress comes only from dictionary digits or the
Hunnicutt fallback. Nothing lets an author promote or demote a syllable, which
is exactly what meter does ("to" strong, "I" weak in "Shall I compare thee to a
summer's day"). The existing `emphasis` span lowers to a track-level F0 and
duration scale in HRG lowering and never touches `stress`, so it does not drive
the stress-keyed rules. DECtalk's `dectalk_emphasis_lengthening` reads
`stress == 3`, which nothing sets.

**Decisions.**

- Add `syllable` to `AnchorUnit`: `{ unit: "syllable", word: N, start: k, end?: k2 }`,
  indices into the syllable items the frontend's syllabifier produced for word N.
- Add `stress?: { level: 0 | 1 | 2 | 3 }` to `DirectionSpan`. Level 3 is
  emphasis and wires the dormant DECtalk rule.
- The stress direction is a feature write, not a delta: it sets `stress` on the
  syllable item and on its nucleus segment, then the existing onset-consonant
  stress rules propagate as they do for dictionary stress. It emits a
  `DecisionRecord` with the span id as parent.
- `attachDirectionsToUtterance` moves before the `annotation` phase run in
  tts-frontend.ts (it currently runs after), so the write is visible to accent
  assignment. Delta directions are consumed in lowering and are unaffected.
- `accent-policy.yaml` gains `metrical_stress_overrides_word_class: true`:
  a segment whose stress was written by a direction is accent-eligible
  regardless of `isFunctionWord`. The rule reads the provenance tag, not a new
  boolean.
- Word-level `emphasis` spans keep their current meaning. No change.

**Acceptance.** A test in test/input.test.ts anchors `stress: {level: 1}` on
syllable 0 of "to" and level 0 on "I"; the annotated utterance shows the
override in provenance and the accent carrier moves accordingly on all three
frontends. Level 3 on a DECtalk word adds the cited 19 ms and 38 ms.

Related: #37 (lexical stress), #42 (stress markers frozen in engine), #72
(stress cue weighting), #63.

---

## B. Score: line boundaries and caesurae as prosodic units

Labels: enhancement, frontend-rules

**Context.** `tokenizeScore` splits on `\s+` and derives phrases only from
`. , ; : ! ?`. A verse line ending without punctuation (enjambment) is
indistinguishable from mid-line whitespace, and there is no mid-line caesura
unit. Verse needs a light line-end boundary (lengthening, small pause, no F0
reset) and a lighter caesura.

**Decisions.**

- The score keeps newlines. `tokenizeScore` records `lines: TokenRange[]`
  alongside `phrases`; `line` becomes an anchor unit.
- A `|` token in the score is a caesura marker. It is removed from the word
  list and recorded as a caesura position on the line record. It is score
  syntax, not markup: it names a structural position the way punctuation does.
- Lowering: each line end that is not already a punctuation phrase boundary
  gets an implicit `break: { strength: 2 }` direction; each caesura gets
  `strength: 1`. Both are `DecisionRecord`s citing Selkirk 1984 and Turk and
  Shattuck-Hufnagel 2000 on boundary strength and pre-boundary lengthening.
- Break strength lowers to `breakIndex` on the last segment before the
  boundary, which the annotation phases already consume. No frontend rule
  changes are needed for strength 1 and 2; the existing breakIndex rules in
  each frontend decide what they do with it.
- Plain prose input has no newlines after normalization and is unchanged.

**Acceptance.** A two-line enjambed couplet produces one breakIndex 2 at the
line end and no phrase-boundary F0 reset there. A `|` produces breakIndex 1.
Golden renders for existing prose corpora are byte-identical.

Related: #63 (phrase-final lengthening), #49 (pauseScale), #67.

---

## C. Lexicon: Early Modern English addenda and grave-accent `-èd` expansion

Labels: enhancement, frontend-rules

**Context.** CMU already covers thee, thy, hath, doth, 'tis, ne'er, o'er. It
does not have the metrically expanded past participles (banishèd, blessèd,
wingèd) or the elided forms verse uses (heav'n, e'er, 'gainst, i' th'), and
`transcribeText` only handles CMU-style leading and trailing apostrophes.
Syllable count is the whole game in meter, so these must be right.

**Decisions.**

- A frontend-neutral addenda file `public/lexicon/early-modern-english.json`
  in CMU JSON shape, listed in each frontend.yaml under a new
  `lexicon_addenda: [path, ...]` key. `loadFrontendResources` layers addenda
  over the frontend dictionary before `makeDictLookup`; addenda entries win.
  Provenance reason names the addenda file.
- A grave accent on a final `-èd` is an orthographic instruction, handled in
  `rewriteOrthographyTokens`: look up the unaccented word, strip a final `T`
  or `D` from the transcription, append `IH0 D`. Decision type
  `metrical_expansion_applied`. Words where the base already ends in `IH0 D`
  (wanted, needed) pass through unchanged.
- Elided spellings with an internal apostrophe (heav'n, o'erthrown, ta'en)
  go in the addenda file rather than a rule; the list is finite.
- The addenda file carries a citation header (Crystal, Shakespeare's Words;
  Kökeritz 1953 for the -èd convention).

**Acceptance.** "banishèd" syllabifies to 3, "banished" to 2, on all
frontends. "heav'n" is one syllable. The dictionary-miss audit script reports
zero misses on a 200-line verse sample.

Related: #41 (dictionary build data), #77.

---

## D. Voice selection from the Direction Track through the frontend registry

Labels: enhancement, frontend-rules

**Context.** A voice is an entry in the selected frontend's `speakers:`
registry (frontend.yaml `speakers.dir` + `speakers.voices`, read by
`getVoiceRegistry`). Today only `options.speaker` selects one. The Direction
Track's `global.voice` is lowered to a `voice_identity` direction and attached
to the utterance, but nothing reads it, so a track that names a voice renders
with the default. A script with a cast needs the voice to travel with the
speech, not the API call.

**Decisions.**

- `global.voice.name` resolves against the selected frontend's registry in
  tts-frontend.ts, before speaker-profile resolution. It overrides
  `options.speaker`; both are recorded in the `speaker_profile_selected`
  decision.
- An unknown name throws `E_VOICE_UNKNOWN` listing the registry's voices, as
  `resolveVoice` does now. A frontend without a registry throws
  `E_VOICE_REGISTRY_MISSING` naming the frontend; a direction track with no
  voice name is unchanged.
- `global.voice.baseF0Hz` and `sex` continue to apply as overrides on top of
  the resolved voice, in that order: registry voice, then identity fields.
- Voice is utterance-scoped. Mid-utterance voice change is not supported; a
  script splits at speaker changes (issue E).
- Registries for qlatt-english and qlatt-beauty are out of scope here; this
  issue makes name resolution frontend-neutral so they work when added.

**Acceptance.** A direction track with `global.voice.name` renders the named
voice with no `speaker` option on dectalk-english; provenance shows the
override; the two error paths are tested.

Related: #121 (GUI voice, speaker, direction controls), #45 (speaker profile
fields).

---

## E. Play-script format with scansion lines and a meter lint

Labels: enhancement, frontend-rules, explainability

**Context.** With A through D in place, a play script is a thin lifting layer
over (score, direction track) per speech, the same shape as
`src/input/inline.ts`, and stays out of the source-of-truth position that
design doc 13 reserves for the Direction Track.

**Decisions.** Format, `src/input/script.ts`, `parseScript(text): ScriptSpeech[]`
where each speech is `{ character, input: DirectionInput }`:

```
HAMLET (voice: paul, affect: sad@0.5)
  x /  x /   x  /  x  /  x  /
  To be, or not to be, | that is the question:
  [aside, soft]
  Whether 'tis nobler in the mind to suffer
```

- A speaker header is an all-caps name followed by an optional parenthesised
  binding list. `voice:` sets `global.voice.name`; `affect:` sets
  `global.affect`. Bindings persist for that character across the script.
- A scansion line is a line containing only `x`, `/`, `\`, and whitespace,
  and applies to the next text line. `/` writes stress 1, `\` stress 2, `x`
  stress 0, one mark per syllable in order, via syllable-anchored stress
  directions. Text lines without a scansion line get dictionary stress.
- `[...]` on its own line is a stage direction: comma-separated affect preset
  names, gesture names (sigh, breath, creak), or `preset@degree`, applied as a
  local affect or gesture span on the next line.
- Newlines and `|` pass through to the score (issue B).
- Meter lint: for every scansion line, the mark count must equal the
  syllabifier's syllable count for the text line. Mismatch is
  `E_METER_SYLLABLE_COUNT` naming the line, both counts, and the per-word
  syllable counts so the author can see where to elide or expand. Scansion is
  authored, never inferred; the machine only checks.
- CLI: `scripts/render-script.ts --frontend-id X --script file.txt --out dir`
  renders one WAV per speech plus a concatenated WAV, and writes each speech's
  lifted direction track as JSON beside it so the lifting is inspectable.
- Fixture: `test/fixtures/verse/` with three speeches (one per frontend in the
  golden corpus) and the lint's expected counts.

**Acceptance.** The fixture renders on all three frontends; provenance for any
stressed vowel traces to the scansion line and column; a deliberate 11-count
line fails the lint with the per-word breakdown.

Related: #99 (tts-dsl docs), #95 (explain tool), #121.
