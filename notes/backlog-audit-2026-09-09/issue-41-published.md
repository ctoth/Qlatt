## Problem
`scripts/build-dectalk-dict.ts` decides ten phonological merges (`rr` to `ER`, `ix` to `IH`, `nx` to `NG`, `dz` to `D`, `lx` to `L`, and more) in a literal with no per-row reason, each losing a DECtalk contrast that the convergence goal in `goal.md` depends on. Three 50-plus-row tables transcribed from DECtalk C source, a duplicate vowel list, the `yu` split, stress-mark collapsing, silent character skipping, and a homograph collapse that discards the parsed POS field all live in code.

## Evidence
- `:281` and `:287` (`FIXUP_VOWEL`, `FIXUP_CONS`)
- `:62`, `:125`, `:186` (`ENUM_VALUE`, `USA_ARPA`, `PTAB`)
- `:250` (`VOWEL_RAW`, duplicates `dectalk-english/inventory.yaml`)
- `:305` (`mapToken`, the `yu` split); `:322-341` (`convertPhonemeField`: both stress marks collapse to primary; several marks and unknown chars silently skipped)
- `:369-388` homograph collapse; POS parsed at `:347` and never used

## Acceptance criteria
- A `public/rules/frontends/dectalk-english/dictionary-phoneme-map.yaml` declares the enum, ARPA, and PTAB tables, every merge with a `reason:` and a citation to the DECtalk source file, and the stress-mark and skip policies.
- Unknown characters produce a build diagnostic, not a silent skip.
- POS-conditioned pronunciations are preserved in the built dictionary, or their discard is recorded per entry, so a future POS stage can use them.
- The rebuilt `public/dectalk-dictionary.json` is byte-identical, or the diff is explained.

Effort: S for the fixups, M for the bulk tables.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Current consumer #65 needs preserved pronunciation candidates; discard logs cannot supply them. Keep ordinary dictionary output compatible and preserve POS-conditioned alternatives with stable candidate identity, source POS mapping and lexical stress in an explicit candidate artifact/adapter agreed with #65. Include repeated spelling/different POS and same-POS variants. Coordinate resource placement with #141 rather than adding another shared root. The existing hardcoded tables and collapse remain in scripts/build-dectalk-dict.ts; a data move must not silently choose new phonological merges.
