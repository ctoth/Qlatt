## Problem
The explain CLI answers "why did decision d000045 happen." Users ask "why is F0 142 Hz at 340 ms." A 6000-node DAG is printed as a flat list. Citations are strings that resolve to `papers/<folder>` about 90 percent of the time but are not linked. The rule's CEL source is available to the engine and never printed. There is no way to see what moved when a policy value changes. The most valuable existing flag, `--why-not <rule> --item <id>`, is undocumented.

## Evidence
- `scripts/explain-phrase.ts:102-191` (flags); undocumented: `--phrase`, `--frontend`, `--speaker`, `--item`, `--field`, `--field-phase`, `--field-boundary`, `--why-not`, `--phase-views`, `--verify-replay`, `--tooling-only`.
- `src/declarative-frontend/hrg/provenance-query.ts` already has `whyParamAt`, `whyFeature`, `decisionChain`.
- Arg parser is positional-greedy (`:113-119`): a flag consumes the next token unless it starts with `--`.

## Acceptance criteria
- `--why-param <P> --at <ms>`: walks from the scheduled value at that time back through frame, realize expression, lowering decision, and the rules that set the segment feature (depends on the provenance-coverage issue for the semantics and interpreter hops).
- `--format dot` and `--format html` render the decision DAG with stage coloring; the HTML view is self-contained.
- Citations resolve to `papers/<folder>/notes.md` links in HTML and JSON output; unresolved citations are flagged.
- `--why` prints the rule's CEL `select`, `where`, and `apply` source.
- `--diff <a.json> <b.json>` reports decisions added, removed, and changed in value, grouped by rule.
- The arg parser accepts `--flag=value` and does not swallow the phrase.
- AGENTS.md and `docs/README.md` document every flag.

Effort: M. Split per bullet.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Use hrg/provenance-query.ts whyParamAt with its seconds contract (convert the CLI's stated milliseconds once). It currently selects lowered frame provenance; it cannot explain interpolation/realized scheduling without #91's interpreter/semantics records. Distinguish requested frame values, realized binding values and scheduled values in output. Match diffs by stable source/rule/item occurrence identity, not sequential decision IDs that shift between runs. Source-code/oracle/estimate citations are legitimate and must not be falsely flagged missing from papers/ (#90). Coordinate CLI parsing/docs with #99 / open PR #104, and GUI DAG consumers with #97, so shared query/data formats have one owner.
