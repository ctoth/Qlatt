## Problem
Frontend ids and paths are a static three-entry literal, so a frontend cannot be added, removed, or packaged as a unit. The manifest that exists for exactly this purpose is unused by the resolver. The same gap hides the frontend-to-experiment pairing: nothing records which experiment a frontend targets. `test/test-harness.js` `pairExperimentToFrontend()` selects the experiment whose id equals the frontend id, `scripts/render-phrase.ts:21-22` defaults to `qlatt-english`/`klatt80-baseline`, and callers of `scripts/rendering/backends/node-runtime.ts` pass both ids by hand. `klsyn88` and `stevens91` have no frontend and run on `qlatt-english` frames, which no file states.

## Evidence
- `src/declarative-frontend/rule-pack.ts:53-57`
- `public/rules/frontends/manifest.json` (three entries with `entryPoint`)
- `src/tts-frontend.ts:449` default frontend id literal
- `test/test-harness.js:50-60`, `scripts/render-phrase.ts:21-22`

## Decision
One manifest per synthesizer package is the resolver's source of truth. Each entry names the experiment and the frontend ids that target it, with `entryPoint` per frontend. Backend-only packages (`klsyn88`, `stevens91`) list zero frontends and declare `dependsOn: ["qlatt-english"]`. Id equality is no longer consulted anywhere.

## Acceptance criteria
- Manifest schema: `experiment`, `frontends: [{id, entryPoint}]`, `dependsOn: []`; one manifest per package (`klatt80-baseline`+`qlatt-english`, `dectalk-english`, `qlatt-beauty`, `klsyn88`, `stevens91`, `laine88`, `steinecke95`).
- Frontend resolution reads the manifests and honours each entry's `entryPoint`; adding a directory plus a manifest entry makes a frontend loadable with no TypeScript change; a test adds a fixture frontend at runtime.
- `DEFAULT_FRONTEND_ID` survives as one explicit default, not a map key.
- The harness populates the experiment dropdown from the selected frontend's manifest; `pairExperimentToFrontend()` is deleted.
- `scripts/render-phrase.ts` resolves the experiment from the manifest when `--experiment-id` is omitted; no hardcoded pairing/default-selection maps remain in generic script entry points; model-specific fixtures may name their model.
- Rendering a frontend/backend combination not declared compatible by the package/dependency pairing contract fails with `E_SYNTH_PAIRING` naming both ids.
- `npm run test:golden` output is byte-identical.

Part of #74. Absorbs #139. Effort: M.


## Cross-epic reconciliation (2026-09-08)

Implement discovery/pairing against #248's portable contract, coordinated with #141's resource closure. Include `laine88` and `steinecke95` as backend-only packages, matching #74.

The pairing check must admit an explicitly compatible external frontend supplied through a backend-only package dependency; `frontends: []` describes ownership, not a prohibition on external frontends. #248 resolves and specifies the exact representation before the manifest schema freezes. Do not infer compatibility solely from id equality or mere dependency presence.

## Agreed URL resource boundary (2026-09-09)

Discovery supplies each selected package's base URL, alongside its stable package identity, under #248. Resource references use standard relative URLs; discovery must not implement filesystem path joining or inheritance merging. ESM/package exports may locate packages in JavaScript, but ESM is not the portable resource contract or a native runtime requirement. Explicit cross-package dependencies select the owning package before resolving its resource references. #78 owns resource access.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Additional current caller: scripts/speak-server.ts has DEFAULT_EXPERIMENT_BY_FRONTEND plus a baseline fallback. Include it in manifest pairing migration and test invalid explicit pairings before rendering. Remove hardcoded selection policy from generic CLI/server code; experiment-specific fixtures and reproduction scripts may still explicitly name their model. Rejecting backend-only packages solely because their own frontends list is empty would contradict the approved external pairing contract.
