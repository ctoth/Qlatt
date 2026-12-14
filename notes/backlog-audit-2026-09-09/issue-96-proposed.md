## Problem
All 201 rules have citations, tags, phase membership, CEL source, and policy params, and the phase order is data in `pipeline.yaml`. A generated specification document per frontend (phases in order, each rule with its condition in prose or CEL, its effects, its tag, and its citations linked to `papers/<folder>/notes.md`; the inventory; the policy params with their citations; the engineering estimates collected in one appendix) is nearly free and would be the best artifact for reviewing a frontend and for comparing `qlatt-english` with `dectalk-english`.

## Acceptance criteria
- `scripts/generate-voice-spec.ts <frontend-id>` writes `docs/voices/<frontend-id>.md` (and optionally HTML).
- The document is regenerated in CI and a stale copy fails the build, so it cannot drift.
- Engineering estimates and source-code citations are listed in separate appendices so the research debt is visible at a glance.
- The same generator produces a synthesizer spec per experiment (params, constants, realize rules with citations, graph nodes) once semantics citations exist.

Effort: S to M.


## Cross-epic reconciliation (2026-09-08)

Generate from the resolver/compiler's resolved representation and source map (#141/#227/#224); do not implement another include/extends/overlay resolver. Show effective inherited/overridden definitions with their declaring document spans, citations and package identities. #248 supplies relocation-stable source identity.

Frontend generation follows #227's stable introspection surface; backend generation follows structured citations #90 and the resolved experiment representation. No native host or complete language-package implementation is required. The generated document is a view of the executable specification, not a second normative policy source. Add a fixture with inheritance/overrides to prove that the generated value and source are the ones execution consumes.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

The backend portion additionally consumes #251/#252 prepared configuration and #90 citations. A source-only inspection view may precede the final artifact, but must use the same resolver/compiler output; it cannot call the frontend artifact complete or generate a separate inheritance implementation. Stable output excludes physical installation paths and records overrides from #248 identities.
