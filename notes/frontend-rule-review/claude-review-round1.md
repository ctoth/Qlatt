# Independent Claude Design Review — Frontend Rule Program Proposal

*This is a review deliverable, not an implementation plan. No code changes are proposed by this task; it is read-only. This file is the requested report — hand it to the user as-is; there is nothing further to "execute."*

I am Claude, reviewing `docs/frontend-rule-program.md` (2026-09-09, "Design proposal") and
`docs/attribute-model.md` (2026-09-08, "design decision") against the current implementation
in `src/tts-frontend.ts`, `src/g2p/index.ts`, `src/transcribe-text.ts`,
`src/declarative-frontend/hrg/rule-engine.ts`, `src/declarative-frontend/hrg/lowering.ts`, and
representative rule YAML. Authored by OpenAI Codex; reviewed independently here.

## Verdict

Directionally sound, not yet ready for issue grooming. The three-primitive core
(items/relations, rules, kernels) plus the closed composition-operator set
(`first_defined`, `compose`, declared folds, `extends`) is a real simplification of how
*scalar attribute* rules compose, and it correctly avoids inventing a new general-purpose
language or scheduler. But the proposal is silent on the two places where today's actual
complexity lives — structural mutation (splice-based phoneme expansion) and pre-HRG
orchestration (G2P layer selection, compound recovery, symbol-mode gating) — and it openly
defers the hardest question (how demand evaluation coexists with structural rewriting) to a
future issue (#230). Ship the scalar-attribute half now; do not authorize demand evaluation
or the frame/kernel machinery until that gap has a stated answer.

## Q1 — Does it remove policy or relocate it?

**Relocates, and says so.** The docs are candid about this: "#206..., #207..., and #214...
land as declarations in the forms above, not as YAML knobs read by imperative code"
(`attribute-model.md:176-178`); "express the policy in the rule program, and remove the
replaced branch" (`frontend-rule-program.md:126-127`). Relocating imperative TS policy into
named, cited, declarative rules *is* the point of "beauty first," and it's the right goal —
just don't read it as policy reduction.

**Primitive-boundary gap — pre-HRG orchestration is untouched.** The items/relations/rules/
kernels model describes the HRG rule engine. Real, non-trivial policy runs *before* the HRG
even exists and is not mentioned anywhere in either doc:
- G2P layer priority — dictionary → clitic → morphology → LTS — is hardcoded control flow
  (`src/g2p/index.ts:32-78`), not data.
- Compound-word recovery (span cap of 4, greedy longest match) is a bespoke algorithm
  (`src/transcribe-text.ts:383-408`).
- Diagnostic-symbol-mode is an all-or-nothing gate over the whole utterance
  (`src/transcribe-text.ts:356-358`).
- The inline syllable-nucleus fallback and lexical-stress-merge rule are hand-written
  phonology in TS (`src/tts-frontend.ts:417-467`).
- Rate/formant/F0 "power-law" *formulas* are TS even where their coefficients are YAML
  (`src/tts-frontend.ts:759, 792, 899`).

None of this maps onto item/relation/rule/kernel. If it stays in TS, the redesign only
touches the part of the pipeline that is already the more disciplined half (the rule engine),
while the messier half (transcription orchestration) is left exactly as-is. **The proposal
needs an explicit scope statement**: is pre-HRG orchestration in scope, or deliberately
deferred? Silence here is the biggest source of "relocated, not removed" risk.

**Kernel boundary is self-acknowledged as fuzzy.** `frontend-rule-program.md:111-115` warns
against a kernel named `applyEnglishStress` "concealing policy," but the only enforcement is
a four-question qualitative test (lines 105-109), not a mechanical check. Recommend turning
that test into a literal PR checklist item (see Q5).

## Q2 — Can a rule author avoid learning a second language?

**No new general-purpose language is proposed** — CEL stays the expression language; the new
vocabulary is a small closed set of composition operators (`first_defined`, `compose`,
declared folds, `extends`), explicit and repeated (`frontend-rule-program.md:128-129`,
`attribute-model.md:87-92`). Good; matches the prompt's "no new general scheduler" guidance.

**But today's engine already has an undocumented second language**, and the proposal doesn't
show it's being retired. `rule-engine.ts` currently dispatches on ~10 independently handled
optional YAML keys (`select`/`match`, `define`, `constraint`, `dispatch`, `apply`,
`associate`/`disassociate`, `associate_tones`, `expand_text`, `splice`, `insert_point(s)`/
`insert_f0_layer`), plus a separate `contour`/`scan` phrase-grouping mini-DSL
(`rule-engine.ts:1139-1291`) with its own `reset_where`/`reset_break_index` escape hatch. Five
declared rule `kind`s (`scalar`, `postlexical`, `point`, `structural`, `f0_layer`) exist in
YAML but **are never read by the engine or compiler** — dispatch is purely shape-based
(`isStructuralRule`, `rule-engine.ts:1981-1994`, duplicates by hand what `kind:` already
claims to say). A rule author today already has to learn this whole surface, which is a de
facto second language even without general-purpose programming. **The proposal should include
an explicit mapping table**: which of these ten keys become "rules define attributes," which
become "rules derive structure," which become kernels, and which get deleted outright. Without
it, "beauty" is unverifiable — the reviewer can't tell whether the new taxonomy actually
shrinks the surface or just adds a fourth name (`kernel`) on top of the existing five.

## Q3 — Are demand evaluation, mutation, ordering, caching, explanation coherent?

**Provenance/explanation: already strong, formalization is low-risk.** Every commit already
requires non-empty citations (`transaction.ts:38-49`), every write is versioned with a
decision id (`utterance.ts:160-166`, `192-210`), and `dependOn`/`read` already build the DAG
edges the proposal calls "the smallest form of Green/Karvounarakis/Tannen 2007"
(`attribute-model.md:82-85`). Formalizing this as a generic accumulator is a reasonable, mostly
mechanical refactor of what already works. Resist expanding it into a full provenance-semiring
algebra beyond "the smallest form" — there's no concrete rule need for that yet.

**Ordering: the proposed design (Decisions 5 and 7) is a real improvement** over today's manual
`!has(current.field)` guards and ad hoc issue-numbered overrides (see the `resolution: klatt`
special case below). Declared order by name, plus compile-time-detected unordered overlap, is
the right shape and should be adopted for scalar fields.

**Demand evaluation is the one genuinely unresolved risk, and the proposal admits it.**
`frontend-rule-program.md:84-90` states plainly: "Demand evaluation cannot reorder observable
rewrites... Start with correct evaluation; optimize its implementation without changing the
program's meaning. #230 owns that contract." But today's structural rules (`splice`) don't
just define attributes — they rewrite the relation itself: `applySplice`
(`rule-engine.ts:1390-1527`) suppresses old items (`active:false`), inserts new ones, and
later phases (`finalizePhase`, `compute_times`) depend on that rewrite having already
happened, enforced by an `E_FINALIZE_DIRTY` guard (`rule-engine.ts:2120-2124`) if a structural
rule fires too late. "Attributes computed on demand" is a natural model for pure scalar
derivation (duration, F0, amplitude); it is not obviously a natural model for "insert three
new Segment items replacing this one, in this order, before anything downstream reads them."
The docs never show how these coexist — they just note the constraint and defer it.

**Recommendation, to keep this from becoming a new general scheduler**: don't try to make
structural derivation demand-driven at all. Keep the existing eager, phase-ordered,
transactional splice model exactly as it is today — it already has correct atomicity and
provenance and there is no evidence it needs to change. Scope "demand-driven, memoized"
evaluation strictly to the ~120 scalar + 19 f0_layer + 24 point attribute rules, where CEL
expressions are already pure reads-of-features producing a single field write, and where the
current engine's real, measurable waste is confirmed: no expression-compilation cache, and
`activeItems(...)` is re-derived from scratch on every single rule's `select`/`match`
(`rule-engine.ts:1808, 1876`). This is exactly the shape `src/semantics/topological-evaluator.ts`
already solves for the backend — the proposal's own stated inspiration
(`attribute-model.md:18-20`) — so reuse that pattern rather than designing a new one.

**Caching gap**: "committed writes invalidate affected values" (`frontend-rule-program.md:87-88`)
only covers field-level writes. Structural rewriting changes relation *membership*, not just
field values. If demand evaluation is later extended past scalar rules, invalidation must be
defined as "a relation-membership change invalidates every memoized attribute whose
`select`/`where` evaluated over that relation" — not just "the field it wrote." Flag as an
explicit gap in #230, not an implicit assumption.

## Q4 — What concrete existing behavior breaks the proposal?

Facts (not proposed-design opinions), each separated from what the docs claim:

1. **Internal contradiction, not yet resolved for implementers.** `attribute-model.md:31-32`
   states "Frame is a periodic clock at the lowering interval." `frontend-rule-program.md:134-135`
   says to "preserve #228's event Frame timeline, superseding the older document's
   periodic-Frame wording." A reader of `attribute-model.md` alone gets the superseded model.
   Fact: the two docs disagree on Frame's clock kind as currently written.
2. **`resolution: klatt` has no home in the proposed fold taxonomy.** Today's scalar `mul`
   effect has a bounded/clamped special case implementing the Klatt 1976 incompressible-duration
   floor (`rule-engine.ts:977-1030`, added for issue #218, with `W_DURATION_CLAMP`/
   `W_DURATION_FLOOR_FALLBACK` diagnostics). The proposed multi-writer composition model
   (Decision 4) covers exactly four commutative monoids: add, mul, max, min. A clamped/floored
   multiply is not one of those four. Fact: this is real, currently-shipped, cited behavior; the
   docs don't show where it lives after the redesign.
3. **Two distinct normalization mechanisms exist today and the docs mention neither.**
   `normalize.yaml` postlexical rules (e.g. `normalize_schwa`, `normalize.yaml:12-40`) do
   phonological rewriting via `splice.replace_range` — they change the segment's `phoneme`
   identity and insert a new item. `normalization_aliases` (`inventory.ts:175-197, 442`) is a
   separate, inventory-level, lookup-only acoustic aliasing that explicitly does *not* change the
   rule-visible `phoneme` field — `AGENTS.md` already warns implementers not to conflate the two
   ("do not silently move normalization earlier by mapping straight to the final target").
   Fact: this seam is already flagged in the project's own house rules as easy to get wrong, and
   the proposal doesn't mention it.
4. **The declared `kind:` field is dead today.** Five kinds are declared in YAML (counts: 120
   scalar, 25 postlexical, 24 point, 23 structural, 19 f0_layer) but neither `rule-engine.ts`
   nor `rule-pack.ts` ever reads `rule.kind` — dispatch is inferred structurally
   (`isStructuralRule`, `rule-engine.ts:1981-1994`). Fact: any new kind-based dispatch design
   must account for this drift risk explicitly, since it has already happened once silently.

## Q5 — Essential vs. implementation detail vs. omit

**Essential before issue grooming:**
1. An explicit mapping table from every current rule key/kind to the new primitive taxonomy
   (Q2) — without it, "smaller surface" is unverifiable.
2. A scope statement on pre-HRG orchestration (Q1) — in scope, or explicitly deferred and why.
3. A plain statement (not a punt to #230) of whether demand evaluation applies to structural
   (splice) rules at all, or is scoped to scalar/point attributes only (Q3's recommendation).
4. A stated home for `resolution: klatt` and any other existing bounded/clamped scalar
   operations in the fold/compose taxonomy (Q4.2).
5. Resolve the Frame periodic-vs-event contradiction into one current statement (Q4.1).
6. State explicitly how `normalization_aliases` and postlexical splice-based normalization each
   map onto the new model — are both kernels, is one retired (Q4.3)?

**Implementation detail — fine to leave to individual issues:**
- Exact `first_defined`/`compose` YAML syntax.
- Exact kernel contract shape/interface.
- Checked-rulepack artifact format for native hosts (#248).
- Compile-error message wording for unordered-overlap detection.

**Tempting machinery to omit:**
- An SMT solver for condition disjointness — the docs already reject this in favor of syntactic
  subsumption (`attribute-model.md:100-117`); keep it rejected.
- A new general scheduler for demand evaluation — already disclaimed; keep the eager,
  phase-ordered transaction model for structural rules (Q3).
- Provenance-semiring generality beyond "the smallest form" — today's DAG + citations already
  works; don't let the formalism outrun a concrete rule need.
- Letting `kernel` become a dumping ground for renamed stages — turn the doc's own
  four-question test (`frontend-rule-program.md:105-109`) into a literal PR gate: every new
  kernel PR must name the TS function/stage it replaces and show that replacement deleted, not
  left as a parallel path.

## Two concrete walkthroughs

**Duration** (`public/rules/frontends/qlatt-english/phases/duration.yaml:3-18, 40-89`):
`hertz_nucleus_floor` is a plain `kind: scalar` rule setting `durationFloor` from
`params.policy.duration.default_floor_ms`, cited to Hertz & Huffman 1992. This is exactly the
kind of pure, memoizable scalar-attribute rule the proposal's demand evaluation should target —
low risk, clear win. But `hertz_nucleus_timing` and the engine's own `resolution: klatt`
handling for `mul` effects (`rule-engine.ts:977-1030`) apply a Klatt 1976 incompressible-floor
formula, not a plain fold. Before this migrates, the proposal needs to state whether that
becomes a fifth fold primitive, a kernel, or an inline exception — right now it would silently
fall through the cracks of the four-op fold taxonomy.

**Normalization** (`public/rules/frontends/qlatt-english/phases/normalize.yaml:12-40` vs.
`src/declarative-frontend/inventory.ts:175-197, 442`): `normalize_schwa` is a postlexical rule
that, via `splice.replace_range`, deletes the AX segment and inserts a new AH segment with a
different `phoneme` value — structural mutation with phonological consequence, cited to Elovitz
1976. `normalization_aliases` is a completely different mechanism: a static inventory table that
lets a phoneme keep its own identity in rule-visible state while borrowing another target's
acoustic parameters at lookup time only. If the redesign's "kernel" for `lookup` absorbs
`normalization_aliases` (plausible, per attribute-model.md Decision 6's lexicon-lookup-as-kernel
framing) but leaves `normalize_schwa`-style phonological rewriting as "structure derivation,"
that's a coherent split — but the docs need to say so explicitly, because AGENTS.md already
treats this exact seam as a known trap for implementers.

## Specific edits to the proposal

- Add a scope section to `frontend-rule-program.md` stating whether `src/transcribe-text.ts`
  and `src/g2p/index.ts` orchestration is in scope for this design, or explicitly deferred.
- Add the rule-key → primitive mapping table (Q2/Q5.1) as a new section, ideally before any
  further issue grooming — this is the single most load-bearing missing piece.
- In `attribute-model.md` Decision 4 (folds), either add a fifth op for clamped/floored
  multiply or explicitly route `resolution: klatt` to a named kernel; don't leave it unstated.
- Reconcile the Frame periodic-vs-event language between the two docs into one canonical
  statement, with the superseded doc corrected in place rather than only noted in the newer one.
- Add a short paragraph naming `normalization_aliases` explicitly and stating its fate.
- Turn the four-question "practical test" (`frontend-rule-program.md:105-109`) into an
  explicit required PR checklist for any new kernel, not prose guidance.
