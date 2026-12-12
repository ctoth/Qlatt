## Problem
Library-grade render backends live under `scripts/` and import `src` through triple-dot relative `.ts` paths, contradicting the plan they were built from and preventing the render path from being packaged.

## Evidence
- `scripts/rendering/backends/node-runtime.ts:4-11` (eight `../../../src/*.ts` imports)
- `plans/node-offline-runtime-render-plan.md` specifies `src/rendering/backends/*` and `src/rendering/select-backend.ts`
- `src/rendering/` today holds only `types.ts`, `track-summary.ts`, `write-wav.ts`

## Acceptance criteria
- Backends and `select-backend.ts` live under `src/rendering/`; `scripts/render-phrase.ts` is a thin argument parser.
- No `../../../src/` import remains under `scripts/rendering/`.
- `npm run test:golden` and `npm run typecheck` pass.

Effort: S.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Current RenderRequest is phrase-in and node-runtime invokes textToKlattTrackDetailed internally; moving files does not create the track-in conformance boundary required by #86. Keep #79 a placement/import migration. Shared frontend-option forwarding is @render_options@; track-in rendering is #86. Coordinate with in-flight #236 / PR #255 so relocation preserves cache lifetime/disposal changes instead of duplicating the backend. Consumers include scripts/speak-server.ts, not only render-phrase.ts.
