# Independent architecture review

You are Claude, reviewing a proposal authored by OpenAI Codex. Identify yourself in your response. Read-only investigation; do not edit files, publish issues, or implement. Return your review as text; the caller saves it.

Repositories: C:/Users/Q/code/Qlatt and C:/Users/Q/code/bacon. Preserve all local edits. Read their guidance if present.

User wants portable standalone synthesizer packages, accurate historical versions (Klatt80, historical klsyn88, later Klatt90 extensions), shared core mechanisms, and explicit frontend/backend realizations. They asked for multi-generation inheritance, smarter replaceable slots, and possibly pluggable buses, and explicitly asked to consult Claude and inspect Bacon.

Tentative proposal to challenge: recursive single-parent inheritance plus reusable subgraphs with declared ports; replace source/tract subsystems atomically, flatten composition before execution, validate bindings and track source ancestry. Avoid runtime plugins and implicit bus summing. Do NOT assume this is the right abstraction.

Inspect especially:
- Bacon README.md, schemas/*, src/types.ts, src/checks/graph.ts, src/checks/registry.ts, src/cli.ts, tests.
- Qlatt src/experiments/load-experiment-config.ts, test/harness/experiment.js (duplicated loader), src/formant-bank.ts, src/klatt-runtime.ts, docs/host-contract.md.
- Actual baseline, klsyn88, stevens91, steinecke95, laine88 graph/semantics/registry definitions.
- Qlatt issues #74, #76, #82, #83, #86, #141, #248, #249 if gh is available. Core owns mechanisms, packages data. #248 owns shared portable package/artifact contract; #249 frontend/language proposal disposition. No wholesale proposal adoption.

Answer with source pointers:
1. What Bacon already supports, what Qlatt adds, and actual gaps.
2. Smallest sufficient composition model: ports vs slots vs buses, inheritance vs composition. What belongs to Bacon vs Qlatt? Are arbitrary patch operations needed?
3. Precise replacement semantics, external interface/control contracts, resource identities, provenance, deterministic flattening, cycle rules, and feedback/state implications. Do not conflate dependency cycles with legitimate DSP feedback.
4. How to replace an excitation subsystem without inheriting stale realization rules/defaults or deleting unrelated tract nodes. Include a small schematic example and an invalid replacement.
5. How to preserve model fidelity and avoid a massive compatibility framework, dynamic plugin system, or forced all-model super-schema.
6. Relation to the existing epics and a bounded first spike with measurable acceptance. Highlight unresolved design decisions and flaws in the initial proposal.

Be critical, concrete, and proportionate. We want a buildable design, not speculative perfection. Do not silently change Bacon's existing graph/registry-only scope to own Qlatt CEL speech semantics.
