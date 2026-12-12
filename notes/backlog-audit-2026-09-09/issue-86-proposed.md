## Problem
A native host has no way to prove conformance without re-running the TypeScript frontend, even though the host contract declares track-to-audio the backend boundary and says a new host should first reproduce the golden renders.

## Evidence
- `docs/host-contract.md` sections 2 and 7; `test/golden/ling-N-track.json` files are already the right shape.

## Acceptance criteria
- A fixture set of tracks, reference WAVs, experiment ids, sample rates, noise seeds, and stated numeric tolerances, covering at least `klatt80-baseline` and `klsyn88`.
- A runner that accepts any backend implementing track-to-audio; the Node backend passes it.
- The browser host's unseeded `noise-source` (`notes/dectalk-parity-backlog.md:188`) is seeded so both existing hosts pass.

Effort: M.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

RenderRequest currently requires phrase and node-runtime runs the frontend internally. This issue must expose a reusable resolved-config plus prebuilt-track rendering entry point, retain the existing phrase wrapper, and test that the conformance runner never calls textToKlattTrackDetailed. Reuse #251/#252 prepared resources without duplicating their resolver. Seeded Rust noise and the shared sample worklet already exist after #88; the gap is consistent per-node seed injection in every host, including generated node identities. Pin effective config, sample rate, per-node seeds, initial/tail silence, scheduling policy and fixture digests. Compare both waveform and schedule behavior with explicit tolerances; #89 consumes the baseline subset and @native_matrix@ extends model coverage.
