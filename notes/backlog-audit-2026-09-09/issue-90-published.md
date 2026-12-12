## Problem
Rule-level citation discipline is complete: all 201 rules across the three rulepacks carry a structured `citations:` array. Everything below the rule layer has none. The `realize:` expressions, `params:`, `constants:`, and registry primitives are where the actual Klatt equations live, and AGENTS.md asks only for a `# Fant 1960 Table 2.34-1` comment on them. A comment cannot flow into `ProvenanceCollector`, so none of it reaches `explain` output or `--strict-citations`. Separately, 188 citation instances point at reverse-engineered DECtalk C source (`ph_aloph.c`, `p_us_tim.c`, oracle traces). Those are legitimate primary sources, but nothing distinguishes them from published papers, so it is impossible to ask "which rules rest on published research and which rest on someone else's binary."

## Evidence (audit of 67 YAML files)
| Artifact class | Total | With citations | Uncited |
|---|---|---|---|
| Rules | 201 | 201 | 0 |
| `realize:` entries | 191 | 0 | 191 |
| `params:` + `constants:` | 240 | 0 | 240 |
| Registry primitives / graph nodes | 309 | 0 | 309 |
- Citations naming papers absent from `papers/`: Turk & Shattuck-Hufnagel 2007 and Goldman-Eisler 1968 (`qlatt-english/phases/duration.yaml`), Lindblom 1963 and Moon & Lindblom 1994 (`phases/formant.yaml`), Labov, Ash & Boberg 2006 (`phases/normalize.yaml`).
- One citation with no source: "Standard diphthong decomposition for formant synthesis" in `phases/structural.yaml`.
- 20 distinct engineering-estimate labels (25 instances); the same pitch-ceiling clamp estimate appears four times across two frontends.

## Acceptance criteria
- The semantics schema (`src/semantics/types.ts`) and registry schema accept `citations:` on realize rules, params, constants, and primitives; the loader rejects a realize rule without one (or with an explicit `engineering estimate` marker).
- A citation schema that distinguishes `kind: paper | source-code | oracle-trace | engineering-estimate`, with `paper` entries validated against `papers/` folder names at load time.
- Every semantics realize evaluation carries its citations into provenance once the semantics stage emits decisions.
- The five missing papers are added to `papers-to-find.md` or their citations corrected.
- `scripts/audit-citations.ts` (checked in) reports the table above so the count is tracked.

Effort: M for schema and loader, L for filling in 740 citations (can be done per experiment).

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Use the current src/semantics/types.ts shapes as the migration boundary: constants are raw CEL values, realize entries may be strings, and metadata must not turn a number/array/mapping into a different CEL value. Carry literal citation metadata separately or normalize it before context construction, retaining origin paths and whole-entry inheritance behavior. Structured citation lookup must use a build-time source catalog carried with the artifact, not require an installed browser/native host to contain papers/. #224 owns spans; #248 owns portable identity/envelope; Bacon owns generic registry/graph metadata validation. Preserve existing string-citation consumers through an explicit normalization boundary. The historical 740 count must be regenerated; partial per-model migration does not complete this issue.
