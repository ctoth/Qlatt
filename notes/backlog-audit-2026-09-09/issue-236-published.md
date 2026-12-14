## Problem
`scripts/speak-server.ts` renders each request from scratch. Measured on 2026-09-09 with the server already running: "OK." 0.86 s, "Hello world." 1.25 s, a 44-character sentence 1.81 s. Roughly 0.8 s of every request is fixed cost independent of text length, which is what makes the NVDA voice feel sluggish; server startup is a separate 2.9 s paid once.

## Evidence
- `scripts/rendering/backends/node-runtime.ts` `render()`: per request it calls `loadExperimentConfig`, `createNodeRuntimeAssetLoader` (reads and compiles every worklet module and WASM), creates an `OfflineAudioContext`, and builds the runtime graph. None of that depends on the text.
- Timing script: the harness in hosts/nvda/test_protocol.py, or the inline timing in the PR that filed this issue.

## Decision
- The server keeps one warm `assetLoader` and experiment config per `(experimentId, frontendId, sampleRate)` and reuses them across requests; only the `OfflineAudioContext`, runtime graph, and interpreter are per request. A `scripts/measure-speak-latency.ts` script reports startup, fixed, and per-second-of-audio cost so the split is visible in the PR.
- Target: "OK." under 150 ms with a warm server on this machine; the sentence under 400 ms. If the graph build itself dominates after caching, the next step is reusing the runtime and clearing state between utterances, not streaming.
- Streaming (feeding PCM before the render finishes) is a separate issue; it needs an online rendering path and is not what the measurements point at.

## Acceptance
- `measure-speak-latency.ts` output in the PR for the three phrases above, before and after.
- `test/speak-server.test.ts` remains passing, extended with deterministic cache-reuse/isolation coverage; latency is measured over repeated trials rather than asserted as second-request <= first-request timing.

Effort: S. Related: #234, the NVDA driver follow-ups issue.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Implementation is already in open PR #255; groom/verify that candidate rather than duplicate caching. Current assets/configuration may be shared only when immutable; per-request diagnostics, context, graph, interpreter, seed state and speaker/direction inputs must remain isolated. Add functional cache-hit/invalidation/disposal and concurrent-request tests. A second request being faster than the first is not a deterministic unit assertion: measure repeated warm/cold distributions in the latency script on the same machine. OfflineAudioContext is rendered once; runtime reuse would require a separately justified reset/lifecycle design, not reusing an already rendered offline context. #79 owns relocation; #251 prepared-data immutability must survive warm caching.
