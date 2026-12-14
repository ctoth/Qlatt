# Claude review — round 2

I'm Claude, checking the revised `docs/frontend-rule-program.md` (2026-09-12) and `docs/attribute-model.md` against my round-1 review (`notes/frontend-rule-review/claude-review-round1.md`).

Spot-checked the corrections you supplied: `Utterance` is constructed at `tts-frontend.ts:506`, and `recognizeText`/`transcribeText` run at `tts-frontend.ts:579-583` — after construction, confirming the Utterance predates transcription without being literally pre-HRG. `validation.ts:2210-2215` confirms `kind` is checked for membership in `ALLOWED_RULE_KINDS` only, not used for dispatch. Both corrections hold.

## Verdict: READY FOR USER DESIGN REVIEW

All six essential gaps from round 1 are now resolved in the text, not deferred:

1. **Mapping table (Q2/Q5.1)** — "Where today's rule surface goes" table covers all ten keys from round 1 (`select/match/constraint`, `define`, `dispatch`, `apply`, `expand_text/splice`, `associate/disassociate`, `associate_tones`, `insert_point(s)/insert_f0_layer`, `contour/scan/reset`, `kind`). Resolved.

2. **Pre-HRG scope statement (Q1)** — "What belongs in the program" explicitly lists transcription, G2P selection, compound recovery, symbol-mode selection, syllabification, and speaker/rate formulas as in scope, and states the Utterance/Token reuse instead of a new pre-graph representation. Resolved.

3. **Demand evaluation vs. structural rules (Q3)** — "Structural rewrites, associations, point/layer insertion and existing scalar writes are effects... Demand reads never trigger these effects." This adopts my round-1 recommendation directly: demand-driven evaluation is scoped to pure definitions; splice/association/point insertion stay eager, ordered, transactional. Resolved, stated plainly rather than punted to #230.

4. **Home for `resolution: klatt` (Q4.2)** — now a "named duration transform," explicitly not a fifth commutative fold or an engine branch, required to prove equivalence including absent-floor/below-floor cases. Resolved.

5. **Frame periodic-vs-event contradiction (Q4.1)** — corrected in place in `attribute-model.md` Decision 2 itself ("Frame follows the preserved event timeline adopted in #228; it is not a newly imposed periodic grid"), with `frontend-rule-program.md` echoing the same statement. This is the stronger fix I asked for (not just noted in the newer doc). Resolved.

6. **`normalization_aliases` vs. postlexical splice normalization (Q4.3)** — explicit paragraph: alias is lookup-only target selection preserving the rule-visible phone; postlexical normalization is a structural rewrite changing phone identity; "cannot be combined or moved earlier just because both use the word normalize." Resolved.

## Smaller remaining observation (not essential, not a blocker)

The effects/definitions split has one place a reader could misread: `apply` is listed as an "effect" in the runtime-modes prose, but the mapping table says `apply` should "convert eligible derived values to definitions." Read together this is coherent — today's scalar writes stay effects during migration, and only the subset that migrates to pure `define` bodies becomes demand-evaluated — but a one-clause note in the mapping table row (e.g. "effect today; convert to a definition once demand evaluation lands") would remove the need for a reader to infer that from two separate sections.

No essential design gap remains open. I have not verified numerical parity, implementation syntax, or user adoption — those are correctly left as later, per-issue work.
