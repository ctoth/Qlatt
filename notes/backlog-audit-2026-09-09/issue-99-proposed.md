## Problem
The explainability documentation references things that do not exist and omits things that do.

## Checklist
- [ ] AGENTS.md line 17 references `src/tts-frontend-provenance.ts`, which does not exist.
- [ ] `docs/README.md:20` advertises `tts-dsl` subcommands `run`, `validate`, and `diff`; `scripts/tts-dsl.ts:43-55` implements only `phases`, `field`, `why-not`, `replay`, `explain`.
- [ ] AGENTS.md's explain flag table omits `--why-not`, `--item`, `--field`, `--field-phase`, `--field-boundary`, `--phase-views`, `--verify-replay`, `--tooling-only`, `--frontend`, `--speaker`, `--phrase`.
- [ ] From PowerShell, `npm run explain -- "hi" --format json` loses the bare `--` (PowerShell consumes it as its own end-of-parameters marker), so the script receives `hi json` and synthesizes the word "json". From Git Bash the flags pass through correctly. Document the `--%` stop-parsing token or a `pwsh`-safe wrapper, and add a check in `explain-phrase.ts` that warns when the phrase looks like it swallowed a flag value.
- [ ] `--strict-citations` is documented as a gate but only checks the filtered window (see the coverage issue).

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Open PR #104 already targets this issue: review/rebase that delivery instead of opening another implementation. #94 owns fixing the filtered-window strict-citation gate; docs must describe current behavior until that lands. Verify PowerShell command forwarding on the supported shell/npm versions with a deterministic argv check; do not guess that an ordinary phrase ending in json is malformed. Preserve legitimate phrase text. AGENTS.md and CLAUDE.md both contain the stale module reference and must stay consistent.
