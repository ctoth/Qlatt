# Host Contract: Executing a Qlatt Synthesizer Outside the Reference Runtime

This document defines what a *host* must implement to execute a Qlatt
synthesizer definition and produce conforming audio. The declarative documents
(Bacon IR graph/registry, semantics, frontend rule packages) are the
specification of *what* to compute; this contract specifies the small set of
execution semantics that the documents themselves cannot carry. A host that
implements this contract can run every synthesizer in `public/experiments/`
without reading the TypeScript reference implementation.

Reference hosts today: the browser (WebAudio + AudioWorklet,
`src/klatt-runtime.ts` / `src/klatt-interpreter.ts`) and Node
(`node-web-audio-api`, `src/rendering/backends/node-runtime.ts`). A native
host (e.g. Rust + miniaudio) is the intended third.

## 1. Document set

A synthesizer is defined by:

| Document | Schema owner | Contents |
|----------|--------------|----------|
| `registry.yaml` | Bacon IR (`../bacon`) | Primitive node types: params, ports, implementation bindings |
| `graph.yaml` | Bacon IR | Node instances, connections, literal/bound param values |
| `semantics.yaml` | Qlatt | Input params, constants, CEL realize rules, scheduling flags |
| Frontend packages (`public/rules/frontends/`) | Qlatt | Text→frames pipeline (out of scope here; the frames boundary below is the cut) |

Backends may `extends` a parent endpoint (see `public/packages/*.json`);
registries, graphs, and semantics merge child-over-parent
(`src/experiments/load-experiment-config.ts`). Each semantics document's
`realize_each` templates (§4) are expanded before that merge.

A frontend is played through one backend. Its package entry declares a
`defaultBackend` endpoint (`dectalk-english` names its `dectalk-vtm` backend)
for omitted selection. An explicit selection is retained; the backend-owning
package must declare that frontend/backend combination in `supportedPairs`.
Unsupported pairs fail with `E_SYNTH_PAIRING`; neither matching ids nor a
dependency declaration implies compatibility. See
[the package contract](package-resource-contract.md). A backend must also
declare every column the frontend lowers
(`src/experiments/frontend-vocabulary.ts`), including columns it does not read.

## 2. The frames boundary

The interchange format between frontend and backend is the `KlattFrame` track
(`src/klatt-interpreter.ts`):

```typescript
interface KlattFrame {
  time: number;                     // seconds from utterance start
  phoneme?: string;                 // label, non-normative
  word?: string;                    // label, non-normative
  params: Record<string, number>;   // Klatt parameter values
}
```

Frames are sorted by ascending `time`. A backend host consumes a track and the
three synthesizer documents; it does not need the frontend. This is the
conformance boundary: frontend conformance is text→track, backend conformance
is track→audio.

## 3. Primitive ownership rule

Registry entries carry implementation *bindings*: `wasm`, `worklet`, `native`.
These are hints for a particular host, not definitions.

**Rule: every primitive must have exactly one spec-owned definition — either a
Rust crate in `crates/` (compiled to WASM for browser/Node hosts, compiled
natively elsewhere) or a written formula in this section. A `native` binding is
an optimization a host MAY use only when the host-native node conforms to the
owned definition.**

Written definitions for the primitives that currently carry only a `native`
binding:

- `gain`: `out[n] = in[n] * gain`. (WebAudio `GainNode` conforms.)
- `constant-source`: `out[n] = offset`. (WebAudio `ConstantSourceNode`
  conforms.)

All other primitives are owned by their crate under `crates/` (the doc comment
at the top of each crate is the normative description; the crate's behavior is
the normative definition). History note: `dynamics-compressor` was bound to the
WebAudio `DynamicsCompressorNode` until 2026-07-22; it is now owned by
`crates/dynamics-compressor` precisely because the native node's semantics
(lookahead pre-delay, automatic makeup gain) were host-defined rather than
spec-owned.

## 4. Semantics evaluation

**Rounding and modulo (both CEL catalogs).** Arguments must be finite numbers;
CEL integer literals are converted to the host's binary64 number representation.
Wrong types and non-finite arguments are errors. Results are numbers.

| Builtin | Normative definition |
| --- | --- |
| `floor(x)` | Largest integer less than or equal to `x`. |
| `ceil(x)` | Smallest integer greater than or equal to `x`. |
| `round(x)` | Nearest integer, with ties away from zero (C99 `round`, Fortran `NINT`): `round(-2.5) == -3`. Zero results are positive zero. |
| `mod(a, b)` | Floored modulo, mathematically `a - b * floor(a / b)`. A nonzero result has the divisor's sign; a zero divisor is an error. Compute a truncating remainder first and add `b` only when the signs differ, to avoid losing a small remainder to rounding. Normalize zero to positive zero. |

The `%` operator remains the truncating remainder, distinct from `mod`:
`-1 % 12 == -1`, while `mod(-1, 12) == 11`. Both evaluators also accept
double/double operands for `%`, in addition to integer and mixed operands.

**String and optional-field builtins (rule-engine catalog).** String arguments
use ECMAScript `String` conversion. String positions are UTF-16 code units.

| Builtin | Normative definition |
| --- | --- |
| `split(s, separator)` | Split at every literal separator, retaining empty leading/trailing parts. An empty separator splits into UTF-16 code units. |
| `substring(s, start[, end])` | ECMAScript `String.prototype.substring`: truncate finite numeric indices toward zero, clamp to `[0, length]`, default `end` to length, swap the indices if start exceeds end, and exclude the end position. |
| `concat(a, b[, c[, d]])` | Accept two to four arguments. If all are lists, concatenate their elements by one level; otherwise concatenate their string conversions without a separator. |
| `matches(s, pattern)` | True if any substring matches an ECMAScript regular expression with no flags. Use anchors for a whole-string match. Invalid patterns are errors; this is not a literal-substring operation or an RE2 contract. |
| `get(obj, field, fallback)` | Convert `field` to a string and return the object's own property if it is present and neither null nor undefined. Otherwise return `fallback`, including for null and non-object receivers. Preserve `false`, `0`, and the empty string. Never return inherited properties. |

Pass the optional field by name: `get(current, 'stress', 0)`. Arguments are
evaluated normally, so `get(current.missing, 'stress', 0)` does not protect
the earlier missing-field access. Nest `get` calls for optional parents.

The rule catalog also permits native CEL list construction and receiver macros:
`xs.map(x, expr)` transforms each element; `xs.map(x, predicate, expr)` transforms
only matching elements; `xs.filter(x, predicate)` preserves matching elements;
`all`, `exists`, and `exists_one` respectively test every, at least one, and
exactly one element. `xs.join([separator])` joins string elements (default empty
separator), and `s.startsWith(prefix)` / `s.endsWith(suffix)` test literal affixes.
These retain the CEL evaluator's receiver syntax and lexical binding semantics.

**Rulepack functions.** Declare named CEL expressions in a root or included
rulepack. Includes merge function names and reject duplicates. Expansion happens
after include/inheritance resolution and before normal rule validation:

```yaml
functions:
  is_vowel:
    params: [item]
    body: item.type == 'vowel'
    citations: [Peterson & Barney 1952]
rules:
  example:
    # Other required rule fields omitted here.
    select: { relation: Segment, where: 'is_vowel(current)' }
```

Each definition accepts `params` (default empty), required nonempty `body`,
optional `citations`, and optional `description`. Names and parameters must be
identifiers; parameter names must be unique. Catalog names cannot be shadowed.
Bodies may call other functions and reference the ambient rule context. Cycles,
wrong arities, malformed bodies, and unknown definition fields are errors.
The declared block remains available for introspection.

Expansion substitutes bare parameter identifiers, preserves string literals and
member names, and parenthesizes compound arguments and expanded bodies. Direct
item-field paths remain visible to existing schema validators. User-defined
bodies cannot contain comprehension binders: textual substitution cannot safely
rename their lexical variables. Use comprehensions at the call site instead.
Macros may expand repeatedly evaluated arguments; they are expressions, not
runtime function calls with evaluation-once guarantees.

Only executable rule, predicate, and pattern surfaces are expanded. Literal
parameter data, string sets, maps, and descriptive metadata remain unchanged.
Called macros' citations, including nested macro dependencies and referenced
predicates/patterns, are added to the calling rule's citations for provenance.
Rules still require their own citations and application tags. A native host
consuming the expanded, validated rulepack needs no runtime macro facility;
a host loading raw YAML must perform equivalent expansion and validation.

**`realize_each` (load-time expansion).** A semantics document may write a
family of realize rules that differ only in one scalar index once, under the
optional top-level key `realize_each`
(reference implementation: `src/semantics/realize-each.ts`):

```yaml
realize_each:
  - index: n
    over: [2, 3, 4]
    rules:
      "gain{n}":
        expr: "active ? dbToLinear(A{n}) : a{n}Linear"
        deps: [active, "A{n}", "a{n}Linear"]
        ramp: true
```

A host loading raw YAML must expand it before step 3 below; a host given an
already-expanded document needs no such facility. For each entry, for each
value in `over`, in order:

- Substitute the placeholder `{<index>}` textually in the rule name and in
  every string field of the rule (`expr`, each `deps` item, `description`).
  Copy non-string fields (`ramp`, `step`) unchanged. A rule may be a bare CEL
  string, as under `realize`. `over` values are finite numbers or non-empty
  strings and are substituted in their string form.
- Add the generated rule to the document's `realize` map and drop the
  `realize_each` key. Generated rules follow the authored ones, in entry
  order, then rule order, then `over` order. Nothing downstream may
  distinguish a generated rule from an authored one.

Expansion is per document and precedes the `extends` merge (§1): a child
experiment's concrete rule overrides a parent's generated rule by key, and a
child's generated rule overrides a parent's rule of the same name.

An entry has exactly the keys `index` (an identifier), `over` and `rules`.
There is one index per entry; ranges, map-valued items and nesting are not
part of the construct. A placeholder is a brace pair around one identifier,
so CEL map literals (`{a: 1}`) pass through. These are load errors:

| Code | Condition |
| --- | --- |
| `E_REALIZE_EACH_SHAPE` | `realize_each` is not a list; an entry is not a mapping, has an unknown key, a non-identifier `index`, or an empty or non-mapping `rules`; a rule is neither a string nor a mapping with a string `expr`; `deps` is not a list of strings |
| `E_REALIZE_EACH_OVER` | `over` is missing, not a list, or empty; an item is not a finite number or non-empty string |
| `E_REALIZE_EACH_NAME` | A rule name does not contain the entry's placeholder |
| `E_REALIZE_EACH_PLACEHOLDER` | A string in the entry contains `{name}` for a name other than the entry's `index` |
| `E_REALIZE_EACH_COLLISION` | A generated name is already authored under `realize` in the same document, or was already generated in it (a repeated `over` value included) |

Per frame, the host derives realized parameter values from the semantics
document:

1. Build the static context once: `constants` + each param's `default` +
   `sampleRate`.
2. Per frame, overlay `frame.params` onto a copy of the static context
   (frame values win).
3. Evaluate `realize` rules as CEL expressions in topological order of their
   declared `deps`. Rules may reference params, constants, builtins, and
   previously realized values.
4. A parameter name with a realize rule binds its realized value; a name
   without one binds the frame value directly (passthrough).

**CEL dialect**: the reference evaluator is `cel-js`
(`src/semantics/cel-evaluator.ts`). Expressions used by the shipped semantics
documents are limited to arithmetic, comparisons, ternaries, member access,
and registered function calls — a port must support at least that subset.

**Required builtins** (reference implementation: `src/builtin-functions.ts`):

The conversion domains are data, not host defaults. Before registering these
builtins, load `ndbCor`, `ndbCorBinHz`, `ndbCorMinHz`, `ndbCorMaxHz`,
`klsynAmpTable`, `klsynAmpScale`, `dbFloorDb`, `dbCeilingDb`, and
`dbPerDoubling` from the owning semantics document. The shared reference values
are in `klatt80-baseline/semantics.yaml`; standalone semantics documents that
carry the tables carry the same domain constants. Reject the document unless
`ndbCor.length == (ndbCorMaxHz - ndbCorMinHz) / ndbCorBinHz` and that quotient
is an integer.

- `dbToLinear(db)`: `0` if `db <= dbFloorDb`, else
  `2^(min(db, dbCeilingDb) / dbPerDoubling)` (Klatt 1980 PARCOE.FOR).
- `dbToLinearKlsyn(db)`: `klsynAmpTable[floor(db)] * klsynAmpScale`, with the
  existing table-bound clamping (klsyn88 `parwvt.h`).
- `proximity(delta)`: `ndbCor[floor((delta - ndbCorMinHz) / ndbCorBinHz)]`;
  return `0` outside `[ndbCorMinHz, ndbCorMaxHz)` (Klatt 1980 PARCOE.FOR
  `NDBCOR`).
- `resonatorGainDb(...)` and the other exports of `builtin-functions.ts` as
  referenced by the semantics documents in use.
- The `ndbScale` constant table (source amplitude offsets incl. G0
  compensation) is carried in the owning semantics document and referenced by
  semantics expressions.

## 5. Automation model

The interpreter compiles the track into a flat schedule of events
`(time, target-param, value, mode)` where `mode ∈ {step, ramp}`:

- **Mode resolution** per bound name, in precedence order: a realize rule's
  `step: true` forces step; else `ramp: true` forces ramp; else the document's
  `defaultScheduling` applies (`ramp` in the shipped documents — Klatt 1980:
  all parameters linearly interpolated between update frames).
- **Anchor**: the first frame of a track always schedules as step, even for
  ramp-mode params (establishes the automation start value).
- **step** semantics: the parameter holds its previous value until `time`,
  then jumps to `value` (zero-order hold). WebAudio equivalent:
  `setValueAtTime`.
- **ramp** semantics: the parameter interpolates linearly from its value at
  the previous event to `value`, arriving exactly at `time`. WebAudio
  equivalent: `linearRampToValueAtTime`.

Binary switches (e.g. cascade/parallel branch gains) must be step —
intermediate values are acoustically invalid (see `docs/parameter-scheduling.md`).

The executable reference is `createKlattScheduleCompiler` in
`src/klatt-interpreter.ts`. It needs semantics, a binding map, and a numeric
sample rate; no audio context or runtime nodes are required:

```typescript
const compiler = createKlattScheduleCompiler({ semantics, bindingMap, sampleRate: 44100 });
const schedule = compiler.compileSchedule(track, 0); // start time in seconds, default 0
// { time, target: { nodeId, paramName }, value, mode: "step" | "ramp" }[]
```

Events retain frame and binding order, including multiple targets for one
semantic name and equal-time events. The result is JSON-serializable. Compilation
validates timing before evaluation and retains realization diagnostics and PLSTEP
telemetry. An omitted `defaultScheduling` uses step mode. `createKlattInterpreter`
resolves available WebAudio targets and executes this same compiler's events in
both browser and Node hosts. Contract tests in `test/automation-schedule.test.ts`
check modes and rendered values; `test/node-backend-schedule.test.ts` compares the
Node backend's actual parameter writes with the compiler's schedule.

## 6. Rendering model

### Source and radiation sample ABI

`impulse-train`, `noise-source`, `differentiator`, `chalker-radiation`, and
`glottal-mod` are owned by their corresponding Rust crates. Browser and Node
worklets invoke the same WASM exports. Native hosts may link the crates or load
their WASM modules. Each module exposes the functions below, with `processor`
replaced by its name using underscores (for example, `noise_source_new`).
Distinct export names also allow native hosts to link all five crates together.

- `processor_new(sample_rate: f64, seed: u32) -> state`: allocate one channel;
  returns null for a nonpositive or nonfinite sample rate.
- `processor_sample(state, input: f64, a: f64, b: f64, c: f64) -> f64`:
  advance one sample using the arguments below.
- `processor_free(state)`: release a live state (null is harmless). Reset by
  freeing and recreating with the original rate and seed.

| Primitive | input | a | b | c |
| --- | --- | --- | --- | --- |
| impulse-train | unused | f0 | gain | openPhaseRatio |
| noise-source | modulation (1 if disconnected) | gain | cutoff | unused |
| differentiator | signal | unused | unused | unused |
| chalker-radiation | signal | unused | unused | unused |
| glottal-mod | unused | f0 | oq | unused |

Use zero for unused arguments. Signal arithmetic and recurrence state use f64
to preserve the original JavaScript behavior; round each output to f32 before
graph mixing. Filters require a separate state per channel. The three sources
emit mono. `f0` and `gain` retain a-rate automation; `openPhaseRatio`, `cutoff`,
and `oq` are sampled at block start. Impulse-train preserves its original
period-triggered open-phase update and pauses its state when unvoiced.

Noise takes an explicit seed in both hosts: the worklet accepts
`processorOptions.seed`, truncates it to u32, and maps zero to one. If omitted,
the worklet chooses one random seed at construction and passes it to Rust.
Native callers supply u32 directly. The stream is the existing Qlatt LCG
`state = (1664525 * state + 1013904223) mod 2^32`, mapped to `[-1, 1)` before
the one-pole filter; reset repeats it. No per-sample host RNG is used. Existing
render backends continue to derive per-node seeds from the render seed.

The Chalker crate preserves Qlatt's discrete approximation, whose error is
not established by the paper's aperture-dependent impedance measurements.

### Block execution

- Audio is processed in blocks; the reference hosts use the WebAudio render
  quantum of 128 samples.
- Node parameters are k-rate: sampled once per block (the value in effect at
  the block start). A conforming host may use a different block size; the
  conformance tolerances below absorb sub-block timing differences.
- Connections sum when fan-in > 1 (WebAudio mixing semantics: unity-gain
  summing junction).
- **No hidden latency**: a primitive must not impose lookahead or other
  pre-delay unless its owned definition declares it. (This is a synthesizer
  for screen-reader use; end-to-end latency is a feature.)
- Noise-generating primitives take an explicit seed (`noise-source` derives
  per-node seeds from a base seed; see
  `src/rendering/backends/node-runtime.ts`) so renders are reproducible.

## 7. Conformance

- `npm run test:golden` — golden corpus under `test/golden/` (rendered via the
  Node host; `scripts/render-phrase.ts --write-golden 1` regenerates).
- `npm run lint:audio` — voiced-periodicity check: where the track says voiced,
  independent pitch tracking must detect periodicity.
- `scripts/compare-wav-levels.ts` — peak/RMS/lag A/B comparison for
  host-vs-host or before/after DSP swaps.

A new host should first reproduce the golden phrase renders within the
tolerances used by `render-phrase.ts` golden comparison, then pass
`lint:audio` on the corpus.

## Validation

### Runtime structural failures

`createKlattRuntime` accepts the existing `Diagnostics` collector; callers can
also read the runtime-owned collector through `getDiagnostics()`. The Node
render host includes these events in its diagnostic report.

- Unknown primitive types/categories or unavailable preloaded WASM omit the node with
  `runtime.node_omitted`. Missing connection endpoints or destination AudioParams
  drop the edge with `runtime.connection_dropped`. These existing recoverable
  paths continue with warnings identifying both endpoints and primitive types.
- A missing parameter target warns with `runtime.binding_target_missing`.
  Unresolved, nonnumeric, or nonfinite parameter values warn with
  `runtime.binding_unresolved` and leave the AudioParam unchanged. Reports carry
  the requested value and the observed retained value when available; a registry
  default is not evidence of a worklet's current value. Each failure code/target
  pair reports once per runtime, including its affected count, so repeated input
  updates cannot fill the diagnostic buffer. Later valid updates still apply.
- Invalid supplied counts or ports, unsupported native bindings, missing required worklet/WASM declarations,
  failed WASM loading, and WebAudio connection exceptions emit errors and reject
  construction. Connection exceptions dispose the constructed graph. Missing
  graph outputs or an omitted output node reject `connectToDestination` with
  `runtime.invalid_output`.
- Registry input/output counts may be omitted (default one); supplied counts
  must be nonnegative integers and worklets cannot have both counts zero.
  Omitted ports select port zero. Named ports require a matching registry port
  with a direction and integer index within the declared count. AudioParam
  destinations cannot also specify an input port. Worklet outputs retain the
  existing one-channel-per-output convention. Explicit graph output ports are
  honored when connecting to the destination.

Failed CEL realization reporting is separate from these structural diagnostics.
Normal default selection and its provenance are unchanged.

Authored graphs may reference macro-generated nodes and do not necessarily pass
standalone `bacon check`. `loadExperimentConfig` resolves inheritance, then
`prepareExperimentConfig` clones the result, expands Qlatt macros, checks Bacon
structure and Qlatt semantic references/bindings, and checks realization order.
Explicit dependencies preserve prior-input reads where an input and realization
share a name; absent dependency lists are inferred from unambiguous realization
references. The runtime consumes that prepared plain config;
it does not expand it again. Audio-rate parameter destinations remain
`to: { node, param }`. Invalid static bindings fail before audio allocation;
failures caused by runtime input values retain their existing diagnostics.

Run `node --loader ts-node/esm/transpile-only --experimental-specifier-resolution=node
scripts/check-experiments.ts` to check every manifest entry, including inherited
experiments. The report lists unreachable definitions and their owners without
pruning them. Source attribution follows authored documents through composition
and expansion. This does not define #248's portable envelope or URL identities.

The current `stevens91` entry is rejected: its cascade-only formants 7–10 do not
declare parallel amplitude inputs `A7`–`A10` or realizations `a7Linear`–`a10Linear`,
but inherited baseline `fricA7`–`fricA10` and their linear rules reference them.
The first diagnostic names the baseline `realize_each` expression at line 1119
and expanded field `/realize/fricA7/expr`. The report exits nonzero for this
invalid entry; it does not claim every bundled model is valid. Model repair is
tracked separately in #254. Its authored formant bank and inherited PLSTEP
policy retain independent unit coverage, without an unchecked runtime route.

Each `meta.formantBanks.*.formants[]` entry with `parallelSource` must declare
`ampRange: [minimum, maximum]` and `ampDefault`, alongside `ndbScale` and `sign`.
The range must be finite and ordered, and the finite default must fall inside
it. Expansion copies these values into the generated `A{index}` parameter in
dB. Cascade-only entries omit all parallel-only fields. Invalid declarations
fail before graph or semantics mutation. Direct PFE code generation also
rejects missing or invalid scale/sign coefficients instead of supplying them.

Bundled graphs explicitly retain `[0, 80]` and `0` as engineering estimates
preserving their previous amplitude controls. Authors may choose other cited
ranges/defaults without changing the compiler.

## Frontend tone association

The frontend host also implements the structural `associate_tones` action and
optional point `tone` selector specified in [Declarative tone association](tone-association.md).
These operate on HRG Items, associations and transaction provenance before
lowering; a native frontend host must preserve their ordered mapping, atomic
rejection, alignment validation and replay semantics.

## Self-oscillating vocal-fold source

The `steinecke95` experiment extends `klatt80-baseline` and defaults to
`sourceMode: 3`. Modes 0–2 retain the inherited impulse/LF/bypass choices.
An explicit track value takes precedence: `qlatt-english` emits mode 1, so
override frame `sourceMode` to 3 when rendering that frontend (as demonstrated
by `test/two-mass-render.test.ts`). Pressure and Q can likewise be supplied as
frame parameters; setting the experiment alone does not rewrite frontend frames.
Its explicit graph includes the baseline tract plus these connections:

```text
aeroModel output 8 (Ps, cm H2O) -> twoMassSource input 0
twoMassSource (U, cm³/ms) -> twoMassGain -> sourceSum -> tract
```

`aerodynamic-model-processor` output 8 exposes its `ps` input, including when
the HL amplitude approximation is disabled. The experiment declares nine
outputs; existing eight-output nodes keep their original layout. This signal
is **subglottal pressure**, not intraoral pressure, transglottal pressure, or an
audio waveform. A disconnected two-mass input means zero pressure and zero flow.

`two-mass-source` is a WASM-backed mono worklet with `enable` and `asymmetry`
AudioParams (both k-rate). `subglottalPressure` defaults to 8 cm H2O and
`foldAsymmetry` defaults to 1. The YAML bounds pressure to 0–30 cm H2O
(engineering operating limit) and asymmetry to 0.4–1 (the studied Q domain),
with range diagnostics. Invalid raw worklet controls silence affected samples,
reset state, and emit an error message. Hosts must forward worklet errors to
their diagnostic sink and handle the standard ready/ping/dispose protocol.

The mechanical solver implements Steinecke & Herzel (1995), pp.1875–1876,
Eqs.1–10, with right-fold mass/stiffness scaling from Eq.38 (p.1879). It uses
the standard table in cm/g/ms and the inherited 1.4-cm length from
[Ishizaka & Flanagan (1972), p.1250](../papers/Ishizaka_1972_TwoMassModelVocalCords/notes.md).
The pressure conversion is 1 cm H2O = 0.000980665 g/(cm ms²). A bounded-step
RK4 integrator (maximum 0.025 ms, engineering choice) advances continuous state
across render blocks. Enabling the source or restoring positive pressure after
zero reapplies the paper's initial perturbation to avoid an exact numerical
equilibrium. Disabled sources reset and output zero.

F0 emerges from the mechanical motion; the `F0`, `Rd`, jitter, and diplophonia
controls do not set this source's period. Mode 3 disables both parametric source
gates and bypasses their glottal pulse-shaping filters. The existing tract,
voice-amplitude envelope, and radiation stages remain downstream. Flow is in
cm³/ms without adaptive normalization; this is not an absolute SPL calibration.

Native regressions check Fig.5's onset bracket (Ps=0.002 below, 0.003 above)
and Figs.8–9's 1:1/2:2 regimes (Ps=0.0145, Q=0.6/0.57), using lower-fold
maxima as in the paper. Eq.24 describes an equilibrium branch and must not be
used as the coupled model's Hopf-onset formula. For the bifurcation examples,
set `subglottalPressure` to approximately 14.786 cm H2O. Worklet and full-graph
tests cover pressure routing, block continuity, silence, recovery, and disposal.

This is the paper's simplified model: it excludes acoustic feedback from the
tract, viscous glottal losses, cubic tissue springs, and a body-cover layer.
It provides self-oscillation and asymmetry-driven period doubling; it does not
implement Story's three-mass model or the bilateral tract of Ishizaka–Flanagan.
See the [corrected Steinecke–Herzel notes](../papers/Steinecke_Herzel_1995_BifurcationsAsymmetricVocalFold/notes.md).

## DECtalk synthesizer node

The `dectalk-vtm` experiment is one node, `dectalk-vtm`, with no inputs: the
per-packet path of DECtalk 4.63's VTM thread (hlsyn, the `vtmiont.c`
overrides, the integer vocal tract model), ported in `crates/dectalk-vtm`.
The doc comment of `crates/dectalk-vtm/src/backend.rs` is the normative
definition; this section is what a host has to do.

**Track.** A frame carries DECtalk's PH packet words and the speaker
definition, each the 16-bit word itself, an integer. Index, meaning and scale
of every word are in `scripts/oracle/dectalk-debug/ph-contract.md`. The node's
parameters have DECtalk's names (`OUT_F1`, `OUT_AG`, ..., `SPD_R4CB`, ...).
The track keys of the packet words are the `dectalk-english` frontend's
columns: the `OUT_` name without its prefix (`F1`, `AG`, `PS`, ...), except
`A2_CODE` for `OUT_A2` and `AREA_N` for `OUT_AN` (whose plain names are Klatt
dB levels in that frontend), and `F0` in Hz, from which the semantics
document's one realize rule forms `OUT_T0 = round(F0 * 10)`. The speaker
definition words keep their `SPD_*` names. Frame `n` is at `n * 71 / 11025` s
(DECtalk's frame, 71 samples at 11025 Hz). `run` is 1 on every frame and 0 on
a final frame after the last packet. `speaker_epoch` counts the speaker
definition packets sent so far. Every parameter is scheduled as a step.
`src/dectalk-vtm-track.ts` builds such a track from recorded packets.

**Speaker from the frontend.** The `dectalk-english` frontend gives the node
the selected voice's speaker definition by the path every voice value takes:
each voice file (`public/rules/frontends/dectalk-english/speakers/`) has the
packet's words as fields named like the node's parameters, the frontend
declares them in `speakers.rule_fields`, and its articulation frame program
emits them on every frame. `scripts/oracle/import-dectalk-voices.ts` derives
the values from DECtalk's voice definitions and tuning tables as `setspdef()`
does, and `test/dectalk-speaker-packets.test.ts` holds them to the packets
DECtalk's `say.exe` sent for each voice. The frontend takes one voice per
utterance, so the definition is loaded once per run and no `speaker_epoch` is
emitted. A track that carries no speaker words gets the semantics defaults,
which are Paul's.

**Parameters are a-rate.** Unlike the k-rate rule of section 6, this node
reads its parameters at single output samples, so a host must make a scheduled
step visible at its own sample. `run` going high starts a run at that sample,
from DECtalk's start-up state. Counting output samples `m` from there at rate
`R`, frame `n`'s packet is the parameter values at
`m = floor(n * 71 * R / 11025) + 2`. At the first frame, and at any frame where
`speaker_epoch` differs from the value last loaded, the speaker definition is
loaded first, as DECtalk does for a speaker packet. `run` read low at a frame
instant ends the run.

**Declared latency.** Output sample `m` of a run is DECtalk's signal at input
position `(m - delay) * 11025 / R`, with `delay = 2` samples at 11025 Hz and
`2 + ceil(16 * R / 11025)` samples otherwise (66 at 44100 Hz, 72 at 48000 Hz,
1.5 ms). The 2 samples let a step scheduled for a frame boundary land whichever
way the host rounded its time (engineering estimate); the rest is the
lookahead of the sample-rate converter.

**Sample rate.** DECtalk produces 11025 Hz and that is where exactness against
`say.exe` is defined: at a context rate of 11025 Hz the node's output is
DECtalk's 16-bit samples divided by 32768. At a higher whole-number rate the
samples are converted by band-limited interpolation, a Kaiser-windowed sinc
with its zero crossings on the input samples (Smith & Gossett 1984; Kaiser
1974), 16 input samples on each side and designed for 80 dB (both engineering
estimates); see `crates/dectalk-vtm/src/resample.rs`. Rates below 11025 Hz and
fractional rates are not supported: the node is silent and reports
`dectalk-vtm.unsupported_sample_rate`.

**Faults and fallbacks.** Where DECtalk's C would read a table out of bounds
or divide by zero, the frame is silent and the model is put back to its state
before the frame; a speaker definition that faults is not loaded. A parameter
that is not an integer is rounded; one that is not finite or does not fit a
16-bit word silences the frame. Each of these is posted on the node's port as
`{ type: "diagnostic", level, code, message, node, data }` with a
`dectalk-vtm.*` code, once per code and run with a summary of repeats at the
end of the run, and a host must forward such messages to its diagnostic sink
(`createKlattRuntime` does). The node also reports each run start (rate,
delay, conversion method with its citations) and each speaker definition load
at level `info`; `src/rendering/dectalk-vtm-render.ts` turns those into
provenance decisions. The run start carries `startFrame`, the number of
samples the node had produced when the run began: hosts round a scheduled
start time to a sample differently (for a start at 551.25 samples the Node
host begins the run at sample 551, Chrome at 552), so the run's position in
the output is the node's to state.

`test/dectalk-vtm-wasm.test.ts` holds the wasm32 build to DECtalk's frames and
samples; `test/dectalk-vtm-render.test.ts` renders the recorded packets
through this contract on the Node host and requires the stock WAV at 11025 Hz;
`scripts/render-dectalk-packets.ts` measures the converted output.

## Text normalization actions and CEL operations

Text normalization uses the existing HRG rule engine. `text_recognition.rules`
is ordered: each recognizer scans the original string left to right, accepting
nonoverlapping spans not claimed by earlier recognizers. An ineligible candidate
leaves its input available to subsequent recognizers. Offsets are half-open
UTF-16 code-unit positions, independent of acoustic anchors. Named regex captures
are strings or null; `captures` declares their destination feature names.
Unmatched text, including whitespace, remains in the source graph.

A recognizer can declare `table`, `prefix`, and `suffix` instead of `pattern`.
The host escapes every table key as a literal and constructs a named `key`
capture in table insertion order. Prefix, suffix, case flags, and capture bindings
remain explicit data. Empty matches are rejected; this is not longest matching.

`expand_text: {output: <CEL>, allowed_types: [...], tag: <vocabulary tag>}`
replaces the selected normalization item with ordered records:

- `{type: 'terminal', text: <nonempty word without whitespace>}`
- `{type: 'request', kind: <nonempty string>, payload: <string-valued map>}`

The host validates the entire list before staging writes. An empty list is valid.
The source item remains with `active: false`; new items inherit source coordinates
and have a `normalization_source` association. IDs are
`<source-id>:<rule-id>:<output-index>`. Creation, suppression, insertion and feature
writes use the existing transaction journal and replay. They require no temporal
anchors. Matches are collected once per rule; later rules consume produced
requests. `normalization.phases` selects the bounded phase sequence. No recursive
expansion or fixed-point scheduling occurs. Unresolved requests at transcription
handoff are errors. Each terminal item becomes one canonical Token.

The CEL context exposes the selected `transcription` declaration, so lexical
normalization and transcription share `transcription.punctuation_tokens`.
Reading a current normalization item's features tracks its source value writes;
explicit neighbor navigation also tracks list-order writes. Merely reading its
text does not import preceding spans as pronunciation ancestors.

The following operations are part of the host surface for the native CEL audit:

| Operation | Normative behavior |
|---|---|
| `vocabulary(table, key)` | Both arguments are strings. Reads the exact string-valued entry from the selected rulepack's `maps`; missing entries are errors. Emits `normalization_vocabulary_lookup` with loader-derived resource, table, key, value, rule ID, citations and source parents; the writing transaction depends on this decision. Programmatic specs identify the resource as `<programmatic rulepack>`. Ordinary `maps` access does not claim this evidence. |
| `regexReplace(text, pattern, replacement, flags)` | ECMAScript `String.replace(new RegExp(pattern, flags), replacement)`, including capture replacement syntax and explicit global/case flags. Invalid regexes throw. |
| `regexSplit(text, pattern)` | ECMAScript `String.split(new RegExp(pattern))`, including captured delimiters. |
| `literalPattern(strings)` | Requires a nonempty list of nonempty strings. Escapes regex metacharacters in each string and joins alternatives with `\|`, preserving list order. |

Examples exercised by the fixtures: `regexReplace('a:B a:c', '(a):([a-z])',
'$2-$1', 'gi')` yields `B-a c-a`; literal table keys `a+b.` and `x[0]` match
those exact spellings. See [normalization components](text-normalization.md) for
the reader composition and retained legacy edge behavior.

## Native CEL audit (2026-09-08)

The [Rust spike and adoption decision](../investigations/cel-prototype-rust/README.md)
audit the corpus against pinned `cel = 0.14.5`. The decision is to adopt cel-rust
with a Qlatt compatibility layer. Mixed numeric arithmetic, double remainder,
Unicode string size, join, and the custom host bindings still
require integration work; this is not a production native evaluator.

The [construct report](../investigations/cel-prototype-rust/report.md) records
support and runtime evidence. The [binding contract](../investigations/cel-prototype-rust/builtins.md)
lists the numeric, string, normalization, and HRG functions a native host must
provide, including their provenance and diagnostic responsibilities.
