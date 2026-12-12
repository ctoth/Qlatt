Investigation is complete. Writing the review now.

---

# Independent review: synthesizer composition proposal

Reviewer: Claude (Fable 5.1). Read-only. No files edited, no issues filed. Sources are cited as `path:line` and issue numbers.

## 1. What exists, what is missing

**Bacon owns, and validates, exactly this.** A flat graph of typed nodes, connections between node ports or into node params, positional graph inputs and outputs, and a registry of primitives with params, options, named ports, and implementation bindings. Registry layering exists but only in the CLI, not the library API. There is no subgraph, no graph-level named port, no inheritance, no cycle check, and no semantics, by design.

- `../bacon/README.md:7` fixes the scope: graph plus registry only.
- `../bacon/schemas/graph.schema.json:27-36`: `inputs` and `outputs` are arrays of port refs, unnamed.
- `../bacon/schemas/common.schema.json:105-121`: param-target connections are first class.
- `../bacon/src/cli.ts:92-120`: `meta.primitives` list merge, later wins per primitive. Not exported from `src/index.ts`.
- `../bacon/src/checks/graph.ts`: referential checks only. No cycle, reachability, or duplicate-edge detection.

**Qlatt adds** a semantics document, a one-level `extends` in the manifest, three ad hoc merge rules, a formant-bank macro hidden in `meta`, a binding map, and frontend column validation.

- `src/experiments/load-experiment-config.ts:99-129`: parent is loaded directly, so a grandparent is never resolved. Graph is child-or-parent wholesale. Semantics params and realize are shallow merged, constants one level deep. Registry is per-primitive override. Nothing can delete an inherited entry.
- `test/harness/experiment.js:87-123` duplicates the loader with a fully recursive `deepMerge`, so browser harness and Node backend can disagree on nested constants.
- `src/formant-bank.ts:353-500`: the macro expands at runtime construction (`src/klatt-runtime.ts:442`), mutating the graph and semantics in place, with hard-coded node and param names and exactly one bank allowed. It already has ports in all but name: `cascade.input`, `cascade.output`, `parallel.output`, `parallelSource`, and a `connections` escape hatch for reaching generated nodes.

**Actual gaps, with evidence.**

| Symptom | Evidence |
|---|---|
| Graph reuse is copy-paste | `steinecke95/graph.yaml` is 767 lines to add three nodes and three edges; the diff against baseline is 12 content lines |
| Copies drift | `stevens91/graph.yaml` lacks the tracheal pair, higher-pole correction, pitch-sync F1, and nasal side branch the baseline gained, binds `FNZ` directly, and uses compressor attack 0.003 versus 0. `dectalk-english` diverges by 339 lines. `qlatt-beauty` never used `extends` at all |
| Registry override can change a shared primitive's shape | `aerodynamic-model` is declared with 8 outputs in `stevens91/registry.yaml:62` and 9 in `steinecke95/registry.yaml:62`; `tilt-filter` is declared three times with different unit strings |
| Stale rules cannot be detected | A realize rule with no consumer is silently computed and discarded; a bind with no producer is only a runtime warning (`docs/host-contract.md:333`) |
| The macro leaks past the validator | `bacon check` fails today on `klatt80-baseline/graph.yaml:691` and `qlatt-beauty/graph.yaml` because a top-level connection names generated `cascadeF1`. `docs/host-contract.md:353` says all graphs pass. No test under `test/` runs bacon on shipped graphs |
| No flattened artifact exists | Expansion happens inside `createKlattRuntime`; nothing checked in or emitted is ever the executable graph, which is what #89 needs delivered |
| No cycle policy | Runtime has none; only semantics deps are cycle-checked (`src/semantics/topological-evaluator.ts:56`) |
| Two idioms for the same slot | Baseline selects sources with gain gates; `klsyn88/graph.yaml:54` uses `signal-switch` |

## 2. Smallest sufficient model

**Inheritance for documents, composition for topology.** These are different problems and the proposal conflates them.

The observed diffs between experiments are not "child overrides parent" diffs. They are "put a different thing in this position" and "add an edge into an existing port". Inheritance-with-merge expresses neither cleanly, and it needs delete semantics the moment a child removes anything. It is already producing drift at one level. Recursive single-parent inheritance of graphs should be rejected.

The recommended model has three concepts, two of which Bacon almost has:

- **Module**: a Bacon graph file with named `ports`. Audio ports alias an inner node port. Param ports alias an inner node param, which Bacon's existing param-target connections then reach. A module is closed: nothing outside may name an inner node.
- **Interface**: a registry primitive with `ports` and no implementation. It is the type of a slot. A module declares `implements: <interface>`; the checker verifies the port signature.
- **Chassis**: a Bacon graph whose nodes may have interface types. Those nodes are slots. An experiment is a composition document: a chassis reference, a `fill` table from slot id to module reference plus literal or bind overrides, and its semantics and registry overlays.

Ports are required. Slots are just interface-typed nodes plus a fill table, not a new construct. Buses should be rejected. The six explicit sum nodes in the baseline are the anchors every experiment references by name; named buses would hide exactly the topology that provenance needs to show. Fan-in summing at those nodes is already the host contract (`docs/host-contract.md` section 6) and stays.

Inheritance survives only as the document overlay chain, recursive and single-parent, cycle-checked, applied bottom-up. That is what attribute-model decision 10 and document-model decision 5 already adopt for the frontend, so the backend should use the same operator rather than a second merge.

**Arbitrary patch operations are not needed.** Two composition operations cover every existing derived experiment: `fill` a slot, and `connect` an edge whose endpoints are existing ports. No node deletion, no edge deletion, no insert-on-edge. Where an experiment needs to insert a filter, the chassis author adds a slot with a passthrough default. That is a one-line cited chassis change that leaves the baseline's audio unchanged, and it is visible to every package instead of being a hidden patch. Where an experiment wants to remove a stage, it fills the slot with a passthrough module. Deletion by patch would make the result unvalidatable except against one specific parent version.

**Ownership boundary.** Bacon gets graph-level named ports, a `graph:` implementation hint or `interface: true` on primitives, a `flatten` that is a pure graph-to-graph transform, checker support for module closure, signature match, and cycles, and a library export of registry layering. All of that is graph and registry. Qlatt keeps semantics, the overlay operator, the manifest, the fill table, the formant-bank macro, binding validation, and provenance. Bacon must not learn what `F0` means.

## 3. Replacement semantics and contracts

**Signature.** An interface's signature is the set of (name, kind, direction) where kind is audio or param. Recommend exact match in the first cut. A superset rule can be added later with evidence.

**Fill.** `fill: { slot: { module, params } }`. `params` may override only the module's declared external params. An unfilled slot with no `default` on the interface is `E_SLOT_UNFILLED`. A module naming a chassis node is `E_MODULE_ESCAPE`. A signature mismatch is `E_SLOT_SIGNATURE`. All three are static, before any host runs.

**Binding namespace.** Keep bind names global, as today, because the whole point of the tract is that `F0` is `F0` everywhere. Add `requires: [names]` to modules and check two directions after overlay resolution: every required name is a param or realize in the merged semantics, and every realize rule has at least one consumer in the flattened graph. The second check is what finds stale rules. Start it as a warning with a baseline report, promote to an error once the shipped experiments are clean.

**Resource identity.** Module and chassis references are package-relative resource ids under #248, never filesystem paths. `../klatt80-baseline/registry.yaml` in `stevens91/graph.yaml:6` is the pattern to retire. Numeric port indices like `port: 8` in `steinecke95/graph.yaml:648` should become named ports on the registry primitive so a crate change cannot silently rebind an edge.

**Registry.** Under the #74 rule every crate is core, so the crate registry should be one core document, layered under per-package registries that add only interfaces and module-backed primitives. The triple declaration of `tilt-filter` and the 8-versus-9 output split disappear because packages stop redeclaring core primitives.

**Provenance.** Every flattened node carries `meta: { module, innerId, slot }` and every merged realize rule carries its owning document id. `ProvenanceCollector` gets one `runtime` record per fill naming the module resource and its citations. Diagnostics key on flattened ids. The interesting ancestry question is never "which parent experiment", it is "which document owns this rule or node", and per-item stamping answers it directly.

**Deterministic flattening.** Order is chassis nodes in declaration order, then each slot in chassis order with inner nodes in module order, recursively for nested slots. Flattened ids are `<slot>__<inner>`, with `__` reserved and rejected in authored ids. Connections are chassis edges, then module-internal edges per slot, then fill-level `connect` edges. The result must be a plain Bacon graph that passes `bacon check`. The flattened bundle is graph plus merged registry plus merged semantics plus the ownership map, and it is the answer to #248's requirement that backend documents reach #89 without composition logic in Rust.

**Cycles versus feedback.** A dependency cycle among realize rules is already an error. A cycle in the flattened audio graph should be an error too, because WebAudio mutes any cycle without a delay node and a native host would need an explicit block delay. No shipped graph has one. Steinecke's pressure path is feed-forward; the self-oscillation is inside the two-mass crate. Recursion inside a primitive is not a graph cycle and needs no rule. If tract-to-source acoustic coupling is ever wanted, it must be either one primitive or an edge through a `delay` primitive with declared latency, and that decision should be recorded now rather than discovered later.

**State.** The graph is built once (`docs/adding-a-synthesizer.md:995`). Composition is compile time. Replacing a module means fresh filter state; there is nothing to migrate.

## 4. Replacing the excitation subsystem

Slot boundaries must follow the sum-node anchors, not textbook boxes. The voice source slot is everything upstream of `sourceSum`: `lfSource`, `lfSourceGain`, `impulseSource`, `impulseGain`, `impulseTilt`.

Interface and default module, owned by `klatt80-baseline`:

```yaml
# registry addition
voice-source:
  interface: true
  ports:
    out: { direction: out, kind: audio }

# modules/klatt-dual-source.yaml
bacon: "0.1"
implements: voice-source
requires: [F0, Rd, lfMode, OQ, TL, flutter, jitter, shimmer, DI,
           openPhaseRatio, lfSourceSwitch, impulseSourceSwitch]
nodes:
  lf:      { type: lf-source,     params: { f0: {bind: F0}, rd: {bind: Rd}, ... } }
  lfGain:  { type: gain,          params: { gain: {bind: lfSourceSwitch} } }
  imp:     { type: impulse-train, params: { f0: {bind: F0}, openPhaseRatio: {bind: openPhaseRatio} } }
  impGain: { type: gain,          params: { gain: {bind: impulseSourceSwitch} } }
  tilt:    { type: tilt-filter,   params: { tilt: {bind: TL} } }
  sum:     { type: gain,          params: { gain: 1 } }
connections:
  - [lf, lfGain]
  - [lfGain, sum]
  - [imp, impGain]
  - [impGain, tilt]
  - [tilt, sum]
ports:
  out: { node: sum }
```

Chassis: the baseline graph with those five nodes replaced by one slot node `voiceSource: { type: voice-source }` and one edge `[voiceSource, sourceSum]`.

Steinecke's module nests the default so modes 0 to 2 survive:

```yaml
# steinecke95/modules/two-mass-voice.yaml
implements: voice-source
requires: [twoMassPressure, twoMassAsymmetry, twoMassSourceSwitch]
nodes:
  legacy: { type: voice-source }          # nested slot, filled below
  aero:   { type: aerodynamic-model, params: { enable: 0, ps: {bind: twoMassPressure} } }
  folds:  { type: two-mass-source, params: { asymmetry: {bind: twoMassAsymmetry},
                                              enable: {bind: twoMassSourceSwitch} } }
  gate:   { type: gain, params: { gain: {bind: twoMassSourceSwitch} } }
  sum:    { type: gain, params: { gain: 1 } }
fill:
  legacy: { module: "pkg:klatt80-baseline/modules/klatt-dual-source" }
connections:
  - [{ node: aero, port: ps }, folds]
  - [folds, gate]
  - [gate, sum]
  - [legacy, sum]
ports:
  out: { node: sum }
```

The experiment document is then the chassis reference, `fill: { voiceSource: two-mass-voice }`, and the existing 50-line semantics overlay. The 767-line graph copy is deleted. Nothing in the tract is touched, and no stale rule is inherited: the consumer check reports which baseline realize rules the composed graph reads, and the `sourceMode` default moves from 1 to 3 through the ordinary per-field overlay.

An invalid replacement:

```yaml
# rejected: E_SLOT_SIGNATURE
implements: voice-source
ports:
  out:      { node: folds }
  pressure: { direction: in, kind: audio, node: folds }   # not in the interface
```

The module demands an input the chassis cannot supply. A second invalid form is a module whose connections name `sourceSum` directly, rejected as `E_MODULE_ESCAPE`. A third is `requires: [twoMassPressure]` with no such param or rule after overlays, rejected statically instead of surfacing as `runtime.binding_unresolved`.

## 5. Fidelity without a super-schema

Historical versions are different chassis, not slot fills of one universal chassis. `klsyn88` has Fujisaki-compensated cascade F2 and F3, an eight-stage cascade, a gain-and-polarity output stage, its own amplitude table, and switch-based source selection. Forcing it into the Klatt 80 chassis would require every slot to admit both models, which is the all-model super-schema the prompt warns against.

Fidelity is preserved by three things. Each chassis has its own golden fixture set under #86, and a chassis's default fills must reproduce its golden byte for byte. Modules carry `implements` and citations, so a fill is a cited claim, not a patch. And there are no runtime fills: the module set is closed at flatten time, the native host receives only the flat bundle, and versioning stays with #248's artifact envelope. Shared mechanisms live in crates and in modules that several chassis reference by resource id, for example the radiation module, the PLSTEP module, and the source modules. That is the sharing the user asked for, without a plugin loader or a compatibility layer.

The formant-bank macro is the one parametric piece a static module cannot express. Keep it as a Qlatt macro in the first cut, but run it inside the flattener so its output is bacon-checked, and give it declared ports so the composition treats it as a module. Do not rewrite it in the spike.

## 6. Epics, spike, open decisions, flaws

**Relation to epics.** #248 owns module and chassis resource ids and gains a concrete deliverable, the flattened bundle for #89. #74's placement rule holds: modules and chassis are package data, the flattener and checker are core mechanisms, the crate registry moves to core. #76's manifest entry gains a composition document reference in place of an implied `graph.yaml`, and the extends chain resolves in the same resolver #141 builds. #83 and #89 consume the flat bundle and never see composition. #86 fixtures reference the flattened graph hash.

**First spike, in order, each independently mergeable.**

1. Delete the merge functions in `test/harness/experiment.js` and call `loadExperimentConfig`. Gate: harness and Node backend load identical configs for all eight manifest entries.
2. Add `scripts/check-experiments.ts` that expands the macro and runs bacon schema and checks on every manifest entry, wired into `npm test`. Fix the two `cascadeF1` leaks. Gate: all eight pass, and `docs/host-contract.md:353` becomes true.
3. In Bacon: graph-level `ports`, `interface: true`, `graph:` hint, `flatten`, closure and signature and cycle checks, exported registry layering. Gate: fixture tests for each error code, and flattening a chassis with no slots is the identity.
4. Extract `voiceSource` from `klatt80-baseline` as above; convert `steinecke95` to chassis reference plus fill; delete its graph copy. Leave `stevens91` and `dectalk-english` untouched.

Acceptance for the whole spike: `npm run test:golden` byte-identical; `test/two-mass-render.test.ts` passes; the flattened baseline graph equals today's expanded graph as a set of nodes and edges after id mapping, which is the determinism gate; the unconsumed-realize report shows zero new entries for the baseline; the steinecke95 graph file is gone.

**Decisions Q must make before the spike closes.**

- Global bind namespace with `requires`, or module-local names with fill-time maps. Recommended: global.
- Flattened id separator and whether Bacon's identifier grammar changes.
- Exact versus superset signature matching.
- Whether `stevens91` and `dectalk-english` drift is intended fidelity or rot. Migrating either changes audio, so each needs its own decision and its own golden.
- Where the formant-bank macro lives long term.
- Cycle policy for future acoustic feedback: single primitive or declared delay edge.
- Whether the flattened bundle is generated only or checked in. Recommended: generated, hashed in fixtures.
- Whether semantics overlays adopt the document-model fold operator now or after the frontend does.

**Flaws in the initial proposal.**

- Recursive single-parent inheritance of graphs solves a problem the evidence does not show. The real diffs are fills and edge additions. Inheritance needs delete semantics and is already causing drift at one level.
- "Replace source or tract atomically" has the right instinct but no type. Without an interface, a slot has no signature and replacement cannot be validated. And "tract" is not one subsystem in Klatt 80: cascade and parallel share the bank, the nasal side branch and higher-pole correction are separate stages. Slot granularity must follow the sum-node anchors.
- "Validate bindings" is half the check. The consumer-side check, realize rules nobody reads, is what actually catches stale rules.
- "Track source ancestry" should be per node and per rule, not per experiment. Per-experiment ancestry cannot say which document owns a value.
- "Avoid implicit bus summing" is correct but the wording risks a misread. Fan-in summing at explicit gain nodes is the contract and should stay. The thing to reject is named buses that hide those nodes.
- The proposal does not mention the macro, the two source-selection idioms, the registry duplication, or where Bacon's changes stop. Each of those is a place the design would otherwise be discovered mid-implementation.
