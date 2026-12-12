# Synthesizer composition review

Status: design proposal, 2026-09-08. No implementation or schema approval implied.
Independent review: `claude-review.md`; request: `claude-review-prompt.md`.

## Verified current behavior

- Bacon (`../bacon/src/types.ts`, `schemas/graph.schema.json`) describes flat
  graphs, primitive registries, and endpoint references. It has no subsystem,
  slot, or graph inheritance construct. Its external inputs/outputs are lists
  of endpoints, not named component interfaces.
- Ordered registry layers replace whole primitive definitions. Bacon explicitly
  leaves parameter realization and expression environments to its consumer.
- `src/experiments/load-experiment-config.ts` resolves only one parent. Graphs
  replace wholesale; params and realization entries replace by key. Constants
  merge one nested level. `test/harness/experiment.js` independently resolves
  one parent but recursively merges constants. These must become one resolver.
- `src/formant-bank.ts` generates semantics as well as topology. Therefore,
  replacing nodes alone cannot remove a subsystem's old controls or formulas.
- Bacon's unknown parameters and parameter targets are warnings; missing params
  without defaults are informational. Named-port validation is incomplete when
  no port map exists, and graph external endpoints receive weaker validation.
  Passing the current checker does not establish an executable model contract.
- Qlatt already defines unity-gain fan-in summation in `docs/host-contract.md`.
  A new bus abstraction must preserve that behavior explicitly, not silently
  substitute a different mixer or scheduling policy.

## Proposed boundary

Qlatt owns synthesizer definitions: historical identity, frontend compatibility,
acoustic realization, inheritance, citations, and subsystem selection. Bacon
owns generic graph structure and primitive endpoint validation. Reusable graph
composition could become a Bacon facility after a small Qlatt proof establishes
the necessary interface; CEL and speech controls must stay outside Bacon.

Use recursive **single-parent** inheritance for successive configurations and
explicit component composition for orthogonal changes. Do not infer a historical
inheritance tree from publication dates. Each historical model needs a cited
capability audit; a shared component does not make two model versions equivalent.

A replaceable subsystem is an owned bundle: graph fragment, private parameters,
constants, realization rules, and exported interface. External references use
exports rather than private node names. Replacement removes the prior bundle
atomically, preserves declared public connections, and checks the replacement's
contract. Shared model-level controls remain explicitly owned outside the slot.
An acoustic-realization adapter must be checked against the selected model;
matching parameter names alone does not establish matching units or meanings.

Start with named ports and explicit edges. Add buses only if concrete graphs
need shared routing, with explicit summation and channel rules. Do not introduce
a runtime plugin registry or dynamic replacement/state migration for this work.

Compile the selected model to a deterministic flat graph plus checked semantics,
resolved resources, capabilities, and source mappings. Browser, Node, and future
Rust hosts consume the same resolved result. Composition does not require a
second native YAML/CEL compiler. Preserve logical source identities separately
from flattened node identifiers; Bacon identifiers cannot contain dots/slashes.

Reject inheritance/reference cycles. Treat DSP feedback separately: its validity
depends on explicit delay and host execution contracts, not inheritance rules.

## Bounded proof before package extraction

1. Consolidate resolution, with tests exposing the existing browser/Node merge
   discrepancy; define map-entry replacement and array behavior explicitly.
2. Resolve a three-generation fixture, retaining parent resource origins and
   recording override provenance. Reject missing parents and cycles with paths.
3. Extract one real excitation bundle and its tract boundary. Replace excitation
   in a child and apply a parameter override in a grandchild. Verify the tract
   is unchanged and old private controls/formulas are absent.
4. Reject missing exports, private references, incompatible control units/rates,
   unresolved bindings, collisions, and frontend/model mismatches before audio
   allocation. Diagnostics identify model, component, resource, and field.
5. Render fixed tracks before/after extraction with deterministic seeds to prove
   unchanged configurations retain behavior. An intentionally incompatible
   replacement must fail; do not delete controls merely to satisfy validation.
6. Exercise relocation and resolution parity through browser/Node adapters.

Do not declare the architecture general until a second, tract-oriented change
works without special cases. Use a parallel-branch or nasal-stage replacement
that actually changes topology, rather than only a constants override.

## Existing issue ownership

- #248 owns the portable package/checked-artifact contract and concrete examples.
- #76 owns discovery and explicit compatible pairing.
- #141 owns frontend resource closure; #249 owns outstanding frontend document
  and language-package decisions. Neither needs to absorb generic graph syntax.
- #74/#82 own final package extraction after these contracts are proven.
- #83/#86 cover native execution and backend conformance; consume the resolved
  artifact rather than inherit another implementation of authoring semantics.

Any Bacon composition change needs a separately bounded Bacon proposal with
schema and checker tests; it is not implicitly authorized by Qlatt's epic.

## Validation performed

Existing Bacon suite: `npm.cmd test -- --run`, 3 files / 25 tests passed.
This is baseline evidence only, not coverage of the proposed composition model.
Direct check reproduced Claude's finding:
`node ../bacon/dist/cli.js check public/experiments/klatt80-baseline/graph.yaml`
exits 1 at `/connections/41/from`: unknown node `cascadeF1`. That node is macro
generated; the fix is to check the expanded graph, preserving the intended edge.
The existing host-contract claim that all raw graphs pass is inaccurate. This
note records the correction without modifying that independently edited file.

## Disposition of Claude's independent review

The report identifies itself as Claude (Fable 5.1), completed read-only.

Accepted: distinguish document inheritance from topology composition; expose
named, checked interfaces; use explicit routing nodes; put macro expansion
before the final graph check; consolidate core primitive registry declarations;
stamp ownership per node and rule; deliver a flat artifact to native hosts.
Use a configuration chain to select/override component instances, not recursive
deep merging of arbitrary graph internals. The same source module may be shared
by distinct historical model topologies without making them one universal model.

Not adopted wholesale:

- Claude proposes global bind names plus a manually duplicated `requires` list.
  Prefer deriving actual imports from checked expressions/bindings and giving
  private definitions component ownership. Explicit public control mappings
  prevent accidental capture. Matching the string F0 does not prove equivalent
  source-control semantics. A manifest declaration may document the public
  contract but must be checked against actual use.
- A realize rule can feed another realize rule. Unused-definition analysis must
  trace transitive dependencies from graph bindings and other declared outputs,
  not require every rule to bind directly to a node. Replacement must remove the
  old owned definitions; a warning-only consumer report is not that guarantee.
- Requiring all historical variants to use passthrough slots could accumulate
  speculative extension points. Prove the source boundary and a tract boundary
  before choosing a general chassis/interface schema. Different topologies may
  compose shared modules without deriving from the same chassis.
- Do not adopt the unapproved frontend document-overlay proposal indirectly.
  #249 owns its disposition; share an operator only after its semantics agree.
- Do not ban all audio cycles as a substitute for a host execution contract.
  The first spike can reject unsupported feedback explicitly; future delayed
  feedback is a distinct capability, unlike an invalid inheritance cycle.
- Exact binary audio equality is appropriate only for an unchanged deterministic
  host with preserved evaluation/state ordering. Cross-host acceptance belongs
  to #86's stated tolerances. Renaming nodes may affect seeded source identity;
  preserve or map that identity explicitly in equivalence tests.
- Claude's examples describe the current extended baseline, not a corrected
  historical Klatt80. They must not be published as historical source contracts.

Immediate work should therefore establish one resolver and a checked expanded
graph, then prove component ownership and interfaces in a bounded fixture. A
large Bacon schema extension is a later decision supported by that evidence.

## Second review: explicit cross-component ownership

See `claude-followup.md`. Claude accepted the transitive-consumer, private
ownership, historical-identity, and proof-before-schema corrections. Its
remaining concern is addressed by the following proposed contract:

- Every definition has exactly one owner: a component instance or the enclosing
  model. Private definitions are accessible only within that owner. Any external
  use requires an explicit export and an explicitly mapped import, with checked
  type, unit, and scheduling/rate semantics. There is no implicit global lookup.
- Model-owned shared controls are exported through the same interface mechanism;
  model ownership does not turn them into an ambient namespace. An exported
  component-owned value can instead be imported by another component. Replacement
  must satisfy all surviving import edges or fail before execution.
- In the source spike, audit `sourceBypassSwitch`, `sourceDirectSwitch`, and
  `sourceDiffSwitch` and their parallel-branch consumers. Assign their shared
  source-routing policy one explicit owner, then map both components' imports.
  Test that replacement neither duplicates nor strands this policy and that a
  removed required export fails with both producer and consumer source paths.
- Assign every definition touched by the first extraction to its owner; inventory
  the remaining model-level definitions explicitly rather than claiming full
  migration of the flat namespace. Expand the ownership audit with each migrated
  subsystem. The final package cannot claim complete isolation before that audit.
- Compute semantic reachability from checked expression references. Verify any
  authored dependency list against those references rather than trusting it as
  the sole source of liveness information.

The follow-up's broad claim that no Klatt80 artifact exists anywhere in the repo
is not established by this audit. What is established is that the current
declarative baseline includes later extensions, so it cannot itself serve as a
faithful historical contract without the separate cited capability audit.
