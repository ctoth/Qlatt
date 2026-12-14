## Problem
Three processors are compiled and loaded at runtime but omitted from the dedicated audio typecheck project, because the audio tsconfig is a hand-maintained allowlist that drifted from the emitting project.

## Evidence
- `tsconfig.audio.json` lists 19 processors and omits `dynamics-compressor-processor.ts`, `biquad-notch-processor.ts`, `reconstruction-filter-processor.ts`
- `tsconfig.worklets.json` emits all of them via a glob

## Acceptance criteria
- `tsconfig.audio.json` uses the same glob as `tsconfig.worklets.json`.
- `npm run typecheck:audio` passes with every processor covered; any surfaced errors fixed, not suppressed.

Effort: S.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Current emitting project already typechecks emitted TypeScript; this issue repairs the dedicated typecheck:audio coverage gap, not a claim that these files are never checked anywhere. Use the processor glob and required shared worklet declarations/helpers consistently; preserve src/worklets/sample-processor.ts coverage introduced by the native primitive migration.
