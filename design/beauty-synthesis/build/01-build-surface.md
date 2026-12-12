# Build-Surface Map — Qlatt "Beauty" Synthesizer

Scout report. READ-ONLY survey. Reference backend = `klatt80-baseline`, reference frontend = `qlatt-english`.
`klsyn88/` and `crates/oversampled-glottal-source/` are being LIVE-edited by another agent — do not touch.

All paths absolute. Line numbers cite the files as read on this branch (`master`).

---

## 1. BACKEND EXPERIMENT FORMAT

A backend ("experiment") is a directory under `public/experiments/<id>/` holding three YAML files: `registry.yaml`, `graph.yaml`, `semantics.yaml`. The `bacon: "0.1"` key tags the IR version.

### 1a. registry.yaml — primitive / node-type definitions

`C:\Users\Q\code\Qlatt\public\experiments\klatt80-baseline\registry.yaml`

Top-level `primitives:` map (line 13). Each primitive declares an implementation category by which key is present:
- `native: GainNode` → a WebAudio native node (lines 18-27, `gain`).
- `worklet: "<x>-processor.js"` + `wasm: "<x>.wasm"` → WASM-backed AudioWorklet (lines 87-108, `resonator`).
- `worklet:` only (no `wasm:`) → pure-JS AudioWorklet (lines 254-272, `impulse-train`; lines 274-288, `noise-source`).

The runtime decides category from these keys: `C:\Users\Q\code\Qlatt\src\klatt-runtime.ts` lines 59-73 (`getPrimitiveCategory`: native→webaudio, worklet+wasm→wasm-worklet, worklet→js-worklet).

A primitive defines:
- `description:` (string)
- `params:` map — each param has `type` (float/int/bool), `default`, optional `unit`, `description`, optional `rate: a|k` (a-rate vs k-rate automation; see `decay-envelope` lines 231-247).
- `options:` map — construction-time options passed as `processorOptions` (e.g. `bypassAtZero`, lines 91-95), NOT AudioParams.
- `inputs:` / `outputs:` — integer port counts (e.g. `signal-switch` has `inputs: 2`, line 206; `lf-source` has `inputs: 0, outputs: 1`, lines 194-195).

Minimal node-type example (resonator, lines 87-108):
```yaml
resonator:
  description: "Two-pole resonator (formant filter) ..."
  worklet: "resonator-processor.js"
  wasm: "resonator.wasm"
  options:
    bypassAtZero: { type: bool, default: false, description: "..." }
  params:
    frequency: { type: float, unit: "Hz", default: 500, description: "Center frequency of the resonance" }
    bandwidth: { type: float, unit: "Hz", default: 100, description: "3dB bandwidth" }
  inputs: 1
  outputs: 1
```

### 1b. graph.yaml — topology

`C:\Users\Q\code\Qlatt\public\experiments\klatt80-baseline\graph.yaml`

Structure:
- `meta:` (lines 3-10) — points to `primitives: ./registry.yaml` and `semantics: ./semantics.yaml`.
- `formantBanks:` (lines 11-115) — a MACRO that auto-generates the cascade/parallel formant chains, proximity-correction realize rules, and parallel formant gains. `main.cascade.input: np`, `main.cascade.output: cascadeOutGain` (lines 13-15). `formants:` is a list (index 1..10) each with `freqRange`, `freqDefault`, `bwRange`, `bwDefault`, `ndbScale`, `sign`, `parallelSource`, optional `bypassAtZero`. This is why F1..F6 nodes and connections are NOT spelled out in the `nodes:`/`connections:` sections — they are expanded by `formantBanks`. Generator code: `C:\Users\Q\code\Qlatt\src\formant-bank.ts`.
- `nodes:` (lines 117-484) — map of nodeId → `{ type: <primitive>, options?: {...}, params: {...} }`. Each param is either a literal (`gain: 1.0`) or a binding `{ bind: <semanticsName> }`. Example minimal node (lines 200-203):
```yaml
lfSourceGain:
  type: gain
  params:
    gain: { bind: lfSourceSwitch }
```
- `connections:` (lines 489-590) — list of `[fromNode, toNode]` pairs. Example: `- [lfSource, lfSourceGain]` (line 493), `- [outputSum, outputLp]` (line 587). Connections into the formant banks are auto-generated (note comments at lines 549, 562).
- `outputs:` (lines 595-596) — list of terminal node IDs. Here just `- outputGain`. This is the node connected to the AudioContext destination (`runtime.connectToDestination()`, `node-runtime.ts` line 99).

### 1c. semantics.yaml — params / constants / realize (CEL)

`C:\Users\Q\code\Qlatt\public\experiments\klatt80-baseline\semantics.yaml`

- `defaultScheduling: ramp` (line 10) — params interpolate via `linearRampToValueAtTime` unless a realize rule sets `step: true`.
- `params:` (lines 13-389) — input parameters the frontend supplies per frame, each `{ type, range, default, unit, description }`. These are the knobs the track can drive.
- `constants:` (lines 392-461) — static lookup tables: `ndbScale` (per-source dB offsets, lines 403-419), `ndbCor` proximity table, `klsynAmpTable`, `parallelSign`, `plstepThreshold: 49`, etc. Constants are referenced in CEL as dotted names, e.g. `ndbScale.AV`.
- `realize:` (lines 464-832) — CEL expressions deriving output values, each `{ expr, deps: [...], description, step?: bool }`. `deps` drives topological evaluation order (`C:\Users\Q\code\Qlatt\src\semantics\topological-evaluator.ts`). A realized name matching a `{ bind: X }` in graph.yaml feeds that AudioParam.

Minimal realize example (lines 757-761):
```yaml
cascadeGain:
  expr: "SW == 1 ? 0 : 1"
  deps: [SW]
  step: true
  description: "Gates cascade branch (off when SW=1 parallel mode)"
```
A load-bearing one — voice gain (lines 710-712):
```yaml
voiceGain:
  expr: "dbToLinear(GO + AV + eeGainDb + ndbScale.AV) * (F0 > 0 ? min(F0, 500) / 228.0 : 0.0)"
  deps: [GO, AV, eeGainDb, F0]
```
CEL builtins (`dbToLinear`, `proximity`, `ndbScale`) come from `C:\Users\Q\code\Qlatt\src\builtin-functions.ts`, registered into the evaluator (`src/semantics/cel-evaluator.ts`).

### 1d. Output node / DAC

The terminal is `outputs: [outputGain]` (graph.yaml lines 595-596). Output chain: `outputSum → outputLp (reconstruction-filter, bypass:true) → masterGain → outputCompressor (DynamicsCompressorNode) → outputGain` (lines 446-484, connections 587-590). `runtime.connectToDestination()` wires the `outputs` node(s) to the AudioContext destination.

### 1e. SAMPLE RATE — where to set 48000

There are TWO independent "sample rate" concepts; do not confuse them:

1. **Actual render sample rate** = the AudioContext's rate. Set at render time, NOT in YAML. In `node-runtime.ts` line 71: `new OfflineAudioContext(1, length, request.sampleRate)`. `request.sampleRate` comes from `scripts/render-phrase.ts` line 28: `const sampleRate = Number(args.get("sample-rate") ?? 22050);` — **default 22050**, override with `--sample-rate 48000`. Worklets read the AudioWorkletGlobalScope `sampleRate` global (e.g. resonator-processor.ts line 134 passes `sampleRate` into WASM; noise-source line 84 uses `sampleRate`). So the live DSP rate is whatever the AudioContext was constructed with.

2. **Semantics `sampleRate` param** (semantics.yaml lines 122-125, default **48000**) — only used to compute `nyquistFrequency` (lines 809-811). This is a derivation input, NOT the audio clock. Changing it does not change the actual render rate.

**To render at 48000 Hz: pass `--sample-rate 48000` to render-phrase.** For a new backend you would also set the semantics `sampleRate` default to 48000 to keep nyquist math consistent. The browser path uses the browser AudioContext rate.

---

## 2. EXPERIMENT REGISTRATION

`C:\Users\Q\code\Qlatt\public\experiments\manifest.json` — top-level `{ "experiments": [ ... ] }` (lines 1-34). Each entry: `{ id, name, description, path? , extends? }`. `path` defaults to `id` if omitted. `extends: "<baseId>"` makes the experiment inherit/override the base's YAML (e.g. `dectalk-english` extends `klatt80-baseline`, lines 27-32; `stevens91` lines 21-26).

Loader: `C:\Users\Q\code\Qlatt\src\experiments\load-experiment-config.ts` (used by node-runtime.ts line 72 `loadExperimentConfig(request.experimentId)`).

**To register `qlatt-beauty`** as a standalone backend, add to the `experiments` array:
```json
{
  "id": "qlatt-beauty",
  "name": "Qlatt Beauty",
  "description": "Experimental beauty-first Klatt synthesizer",
  "path": "qlatt-beauty"
}
```
Then create `public/experiments/qlatt-beauty/{registry.yaml,graph.yaml,semantics.yaml}`. If you want to inherit klatt80-baseline and only override, add `"extends": "klatt80-baseline"` and supply only the changed files (verify the loader's merge semantics in `load-experiment-config.ts` before relying on partial files).

---

## 3. FRONTEND FORMAT

Frontend dir: `C:\Users\Q\code\Qlatt\public\rules\frontends\qlatt-english\`.

### 3a. frontend.yaml — entry point & pipeline config

`...\qlatt-english\frontend.yaml`:
- `version`, `inventory_path`, `lts_path`, `morphology_path`, `speaker_profile_path`, `source_contour_path` (lines 1-6).
- `include:` (lines 7-16) — ordered list of files merged into the config: `pipeline.yaml` then `phases/{orthography,normalize,postlexical,structural,annotation,duration,formant,prosody}.yaml`.
- `parameters:` (lines 17-909) — the big `policy` tree: `policy.duration.*`, `policy.f0.*`, `policy.source_contour.*`, `policy.formant.*`, `policy.nasal.*`, `policy.speaker.*`. Every numeric value is `{ value, citations: [...] }`. Rules reference these as `params.policy.duration.<name>`.
- `output:` (lines 910-961) — track-lowering spec (timeline silences, duration floors, transitions/blend, f0 renderer, overlay order).
- `transcription:` (lines 962-1102) — letter-name pronunciations, diagnostic symbols, punctuation tokens.

### 3b. pipeline.yaml — phase order & stream/predicate definitions

`...\qlatt-english\pipeline.yaml`:
- `predicates:` (lines 2-33) — named CEL predicates reused in rule `where:` clauses (e.g. `is_pausable_consonant`, `is_coda`, `is_voiced`).
- `string_sets:` (lines 34-40), `maps:` (lines 41-118) — lookup tables (`phoneme_release_map`, `place_locus_closure_place`, etc.) referenced in rules as `sets.<name>` and `maps.<name>`.
- `streams:` (lines 119-150) — declares the token streams: `orthography`, `phone` (with `features.type` enum: vowel/stop/stop_closure/stop_release/stop_aspiration/fricative/affricate/silence/liquid/nasal/glide, lines 128-140; scalar `duration` with `floor_field: durationFloor`), `f0` (point stream, Hz).
- `phases:` (lines 151-253) — the ACTUAL run order. Each phase `{ name, rules: [...], after?: [...], resolve_scalars?/resolve_points?/compute_times? }`:
  1. `orthography` — spelling_mode_letter_names
  2. `normalize` — schwa, velar nasal, wh-merger
  3. `postlexical` — the/to reduction, t/d flapping & deletion, glottalization, palatalization, glottal-stop insertion
  4. `structural` — remap_stops_to_closures, expand_affricates, expand_diphthongs, expand_rhotic_vowels, insert release/aspiration segments
  5. `annotation` — syllable_count, cluster_position
  6. `duration` — ~20 rules; ends `resolve_scalars: [duration]`
  7. `formant` (`after: [duration]`) — place loci, dark-l, r-lowering, f1 onset, burst template, vcv coarticulation, vowel reduction, nasal windows, **sw_explicit_override / sw_default_assignment**
  8. `prosody` — ToBI F0 point rules, connected_speech_source_contour, F0 micro-perturbation
  9. `finalize` (`after: [duration, prosody]`) — `compute_times: true`, `resolve_points: [f0]`

Engine: `C:\Users\Q\code\Qlatt\src\declarative-frontend\engine.ts`.

### 3c. inventory.yaml — phoneme → acoustic targets

`...\qlatt-english\inventory.yaml`:
- `base_params:` (lines 21-81) — DEFAULT Klatt params applied to every token before per-phoneme overrides: F1-F6, B1-B6, AV/AF/AH/AVS, F0, sourceMode/lfMode/Rd/RdRef/OQ/TL/flutter/jitter, nasal params, A1-A10, AB, SW, FGP/BGP/FGZ/BGZ/BGS, NFC, GO. (This is the per-frame default knob set.)
- `phoneme_targets:` (line 82+) — per-phoneme `{ F1, F2, F3, B1, B2, B3, AV, dur, type, feature flags..., dac, diph?, ... }`.

Real entries:

Vowel IY1 (lines 95-107):
```yaml
IY1:
  F1: 342
  F2: 2322
  F3: 3000
  B1: 50
  B2: 90
  B3: 120
  AV: 63
  dur: 150
  type: vowel
  hi: true
  front: true
  dac: 3  # Recasens 1997
```
Diphthong EY1 with decomposition (lines 121-136): same shape plus `mid: true, front: true, dac: 2, diph: [EH1, IH1]`.

Stop closures/releases are NOT in the slice I read above the cut at line 160, but the structure is established by `structural.yaml`: a stop `P` is remapped to `P_CL` (type `stop_closure`) then `P_REL` (type `stop_release`) / `P_ASP` (stop_aspiration) are inserted. Their inventory entries carry `voiceless/bilabial/alveolar/velar/postalveolar` feature flags, `inventorySW` (cascade/parallel switch), and AF/AH amplitudes. (To read full stop entries: grep `P_CL:`/`T_REL:`/`S:` in inventory.yaml — file continues well past line 160; I read only the head.)

NOTE: there are TWO inventory files in the repo (qlatt-english + dectalk-english). A new frontend gets its own.

### 3d. Rule kinds — schema + one real example of each

Four `kind:` values (per AGENTS.md and the engine):

**scalar** (modify numeric fields) — `phases/duration.yaml` lines 3-17:
```yaml
non_word_initial_consonant_shortening:
  kind: scalar
  select: { stream: phone, where: { all: [ {predicate: is_pausable_consonant}, {predicate: prev_same_word} ] } }
  apply:
    - field: duration
      op: mul                # set | mul | add
      value: params.policy.duration.non_word_initial_consonant_multiplier
      tag: consonant_position
  citations: [Klatt 1976]
```
Scalar with `dispatch:` (conditional value list) — `phases/formant.yaml` lines 3-21 (`place_f2_locus`, `field: params.F2`, `op: set`, `dispatch: [ {when: ..., value: ...}, ... ]`). Scalar writing a synth param directly — `sw_explicit_override` (formant.yaml lines 532-544): `field: params.SW, op: set, value: current.inventorySW`.

**point** (insert F0 / point-stream targets) — `phases/prosody.yaml` lines 22-34:
```yaml
tobi_baseline_init:
  kind: point
  select: { stream: phone, where: "prev == null" }
  insert_point:
    stream: f0
    at: at_sync(current.sync_left)
    value: params.policy.f0.base_hz
    tag: f0_baseline
  citations: [Pierrehumbert 1980, Ladd 2008]
```

**structural** (expand one token into sub-segments via splice) — `phases/structural.yaml` lines 3-32 (`remap_stops_to_closures`): `select.where: current.phoneme in ['P','T','K','B','D','G']`, `define:` computes `cl_key`/`cl_target = target(cl_key)`, `splice: { type: replace_range, range_left/right, insert: [ {copy_from: current, copy_fields:[stress,word], phoneme:..., type:..., duration:..., params:..., voiceless:..., bilabial:..., inventorySW:...} ] }`. Diphthong expansion at lines 77+.

**postlexical** (splice/replace tokens, supports multi-token `patterns:`) — `phases/postlexical.yaml` lines 26-52 (`the_prevocalic_reduction`): `kind: postlexical`, `select.where: ...`, `define: { ih_target: target("IH0"), ih_params: ih_target.params }`, `splice: { type: replace_range, insert: [ {copy_from: current, copy_fields:[stress,word,duration,inherentDuration,type], phoneme:"\"IH\"", params: ih_params} ] }`. Multi-token sequence matching uses top-level `patterns:` (lines 2-24, `palatalization_dy_pattern` with `sequence: [{capture, where}, ...]`).

Every rule has `citations:` (required) and modification entries carry `tag:` (feeds provenance/diagnostics).

### 3e. Where stress / duration / F0 are produced

- **Stress**: assigned during transcription (`src/g2p/stress.ts`, `assignStress`, used in `src/g2p/index.ts` line 79). Carried on tokens as `current.stress` (0/1). Duration rules read it (`unstressed_consonant_shortening`, duration.yaml lines 34-48; `stress_duration`).
- **Duration**: `dur` from inventory is the inherent duration; the `duration` phase (pipeline.yaml lines 186-208) applies ~20 multiplicative/additive rules (stress, boundary, polysyllabic, cluster, vowel-shortening, VOT) then `resolve_scalars: [duration]` with a `durationFloor` floor field and `max: 500` (pipeline.yaml lines 141-145).
- **F0**: produced as f0-stream POINTS by the `prosody` phase (ToBI model: tobi_baseline_init, tobi_accent, downstep, phrase accents, boundary tones — prosody.yaml) plus micro-perturbation rules; resolved to a contour in `finalize` (`resolve_points: [f0]`, `point_interpolation` renderer per frontend.yaml lines 948-959). Base/range from `policy.f0.base_hz` (110) / `range_hz` (80).

### 3f. Dictionary + LTS location

- **Dictionary**: built from the npm package `cmu-pronouncing-dictionary` into `public/cmu-dictionary.json` by `scripts/build-cmudict.ts` (lines 1-14; `npm run build:dict`). Lookup wired in `src/g2p/index.ts` (line 48 dictionary hit → `source: 'dictionary'`).
- **LTS fallback**: `public/rules/frontends/qlatt-english/lts-rules.yaml` (path from frontend.yaml line 3 and g2p/index.ts line 35 default). Applied via `src/g2p/lts-engine.ts` when a word is not in the dictionary (g2p/index.ts lines 72-80).
- **Morphology**: `public/rules/frontends/qlatt-english/morphology.yaml` (`src/g2p/morphology.ts`).

### 3g. Frontend manifest registration

`C:\Users\Q\code\Qlatt\public\rules\frontends\manifest.json` — `{ "frontends": [ {id, name, description, entryPoint} ] }` (lines 1-16). Two entries today: qlatt-english, dectalk-english.

**To register `qlatt-beauty` frontend:**
```json
{
  "id": "qlatt-beauty",
  "name": "Qlatt Beauty",
  "description": "Beauty-first English TTS frontend",
  "entryPoint": "frontend.yaml"
}
```
Then create `public/rules/frontends/qlatt-beauty/frontend.yaml` (+ its `include`d files / inventory / lts). Render with `--frontend-id qlatt-beauty`.

---

## 3b. FORMANT COUNT + FULL PER-FRAME PARAMETER VOCABULARY

**Formant count: 10 (F1..F10).** Cascade+parallel banks F1-F6 are first-class; **F7-F10 are auto-derived** (Fant neutral spacing F+1000 Hz, Rabiner Q bandwidths) in semantics.yaml realize rules (lines 481-514) and primarily shape the parallel (fricative/burst) branch above 5 kHz (graph.yaml formantBanks lines 80-115). A1..A10 are the parallel formant amplitudes.

The track frame type is `KlattFrame { time, phoneme?, word?, params: Record<string, number> }` (`C:\Users\Q\code\Qlatt\src\tts-frontend-types.ts` lines 332-343). `params` is an open string→number map; defaults come from inventory `base_params` via `fillDefaultParams` (`src/declarative-frontend/inventory.ts`, used by `src/track-assembler.ts` line 10).

**Full knob vocabulary** (union of inventory `base_params` lines 21-81 + semantics `params:` lines 13-389):

Frequencies/bandwidths:
- `F0`
- `F1`..`F6` (explicit), `F7`..`F10` (derivable)
- `B1`..`B6` (explicit), `B7`..`B10` (derivable)

Source amplitudes (dB):
- `GO` (overall gain; alias `G0`), `AV` (voicing), `AH` (aspiration), `AF` (frication), `AVS` (parallel voicing)
- `A1`..`A10` (parallel formant amps), `AN` (nasal), `AB` (bypass)

Switches/mode:
- `SW` (0=cascade,1=parallel), `sourceMode` (0=impulse,1=LF,2=bypass), `parallelScale`, `NFC`

Glottal source / voice quality:
- `Rd`, `RdRef`, `RdPhraseOffset`, `Ra`, `lfMode`, `OQ`, `TL`, `flutter`, `jitter`, `DI`, `EePhraseDb`, `openPhaseRatio`

Glottal resonators: `FGP`, `BGP`, `FGZ`, `BGZ`, `BGS`

Noise: `noiseCutoff`, `fricationCutoff`

Nasal (legacy raw): `FN`, `BN`, `FZ`, `BZ`, `FNP`, `BNP`, `FNZ`, `BNZ`
Nasal (declarative): `nasalCoupling`, `nasalPlaceIndex`, `nasalMurmurStrength`, `nasalPoleBaseHz`, `nasalPoleBwHz`, `nasalZeroBwHz`, `nasalPlaceBwHz`, `nasalPlaceMFnzHz`, `nasalPlaceNFnzHz`, `nasalPlaceNgFnzHz`, `nasalB1AdditionHz`, and the vowel-nasalization endpoint params (semantics lines 271-353).

Output/system: `sampleRate`, `masterGain`, `outputGain`.

There is NO single `TLT`/`Ee` per-frame param: spectral tilt is `TL`; excitation level Ee is derived from Rd via `eeGainDb` (semantics lines 694-702). The LF AudioParams actually consumed by the voicing worklet are exactly: `f0, rd, lfMode, oq, tl, flutter, jitter, di` (lf-source-processor.ts lines 60-67).

---

## 4. RENDER → WAV PATH

Driver: `C:\Users\Q\code\Qlatt\scripts\render-phrase.ts`. No npm alias exists for it — invoke via ts-node loader like the other scripts.

Flags parsed (lines 19-49):
| flag | default | meaning |
|---|---|---|
| `--phrase` | "hello world" | text to speak |
| `--frontend-id` | `qlatt-english` | frontend manifest id |
| `--experiment-id` | `klatt80-baseline` | backend manifest id |
| `--engine` | `runtime` | runtime vs other engines |
| `--host` | `auto` | `node` \| `browser` \| `auto` (backend selection, lines 49,70) |
| `--sample-rate` | `22050` | **audio render rate** (line 28) |
| `--base-f0` | undefined | base F0 Hz |
| `--transition-ms` | 30 | formant transition duration |
| `--rate` | 1 | speaking rate |
| `--out-wav <path>` | golden path | writing this flag sets `persistWav` (lines 32,44) → triggers node-runtime |
| `--out-json <path>` | golden path | persists track/diagnostics JSON |
| `--allow-browser 1` | 0 | permit browser host |
| `--noise-seed` | 20260214 | deterministic noise |
| `--include-track 1` | 0 | embed full track in JSON |

Backend selection: `scripts/rendering/select-backend.ts` → `node-runtime` backend requires `persistWav === true`, `engine === "runtime"`, and host auto|node (`node-runtime.ts` lines 47-51). It uses `node-web-audio-api`'s `OfflineAudioContext` (line 71) at `request.sampleRate`, loads the experiment config (line 72), builds the runtime+interpreter, schedules the track, renders, and `writeWav` emits the file (`render-phrase.ts` line 112, `src/rendering/write-wav.ts`).

Sample rate at render time = `--sample-rate` → OfflineAudioContext rate (see §1e).

**Literal command to render "hello" (qlatt-english + klatt80-baseline) to a WAV** (Bash tool, from repo root):
```bash
node --loader ts-node/esm/transpile-only --experimental-specifier-resolution=node \
  scripts/render-phrase.ts \
  --phrase "hello" \
  --frontend-id qlatt-english \
  --experiment-id klatt80-baseline \
  --host node \
  --sample-rate 48000 \
  --out-wav /c/Users/Q/code/Qlatt/scratch-hello.wav \
  --compare-golden 0
```
(`--compare-golden 0` avoids the golden-mismatch nonzero exit, render-phrase.ts lines 45,115-144. Worklets must be built first — see §8.)

---

## 5. WORKLET + WASM PIPELINE

End-to-end for a WASM-backed node, using `resonator`:

1. **Rust crate**: `C:\Users\Q\code\Qlatt\crates\resonator\src\lib.rs` exports `#[no_mangle] extern "C"` functions (`resonator_new`, `resonator_set_params`, `resonator_set_gain`, `resonator_process`, plus `alloc_f32`/`dealloc_f32` from `klatt-wasm-common`). Pattern confirmed for lf-source: `lf_source_new` etc. (lf-source/src/lib.rs line 396-397).
2. **WASM build**: `build.sh` (Unix) / `build.ps1` (Windows) — both run `cargo build --release --target wasm32-unknown-unknown -p <crate>` for each crate (build.sh lines 7-23), then COPY `target/wasm32-unknown-unknown/release/<crate>.wasm` → `public/worklets/<name>.wasm`, normalizing underscores to hyphens (build.sh lines 26-42; note `lf_source.wasm` → `lf-source.wasm`). Run via `npm run build:wasm` (bash) or `npm run build:wasm:ps` (pwsh) (package.json lines 36-37).
3. **TS worklet processor**: `C:\Users\Q\code\Qlatt\src\worklets\resonator-processor.ts` — an `AudioWorkletProcessor` subclass. Declares `static get parameterDescriptors()` → AudioParams `frequency/bandwidth/gain` with defaults & automationRate (lines 51-57). Constructor loads the wasm (`initWasmModule(wasmUrl, ...)`, lines 78-88) via `resolveWasmUrl("./resonator.wasm")` (line 37). `process()` reads `parameters.frequency?.[0]` etc., calls into wasm, passing the global `sampleRate` (line 134). Ends with `registerProcessor("resonator-processor", ResonatorProcessor)` (line 179).
4. **Compiled worklet JS**: `tsc -p tsconfig.worklets.json` (`npm run build:worklets`, package.json line 27) emits `public/worklets/<name>-processor.js`. This is SEPARATE from the wasm build and runs automatically via `predev`/`prebuild` (lines 22-24) — but NOT before render-phrase, so you must run it manually before offline rendering after editing a processor.
5. **Registry entry → graph node**: registry.yaml maps the primitive name to `worklet: "<name>-processor.js"` + `wasm: "<name>.wasm"`. The runtime collects worklet modules (`getWorkletModules`, klatt-runtime.ts lines 84-91), `ctx.audioWorklet.addModule(moduleUrl)` (line 164), loads wasm (lines 97-127), and instantiates nodes by primitive type. The registered processor name (`"resonator-processor"`) must match the filename minus `.js`. AudioParams declared in `parameterDescriptors` are bound from graph.yaml `params: { frequency: { bind: F1 } }` via the interpreter/bindingMap.

**Steps to add a BRAND-NEW crate as a graph node:**
1. `crates/<x>/src/lib.rs` + `Cargo.toml`; export `#[no_mangle] extern "C"` `<x>_new/_set_params/_process`. Add the crate to the workspace.
2. Add `cargo build ... -p <x>` and the `cp`/`Copy-Item` line to BOTH `build.sh` and `build.ps1` (underscore→hyphen).
3. Create `src/worklets/<x>-processor.ts` with `parameterDescriptors`, wasm init via `resolveWasmUrl("./<x>.wasm")`, and `registerProcessor("<x>-processor", ...)`.
4. Add the primitive to the target backend's `registry.yaml` with `worklet: "<x>-processor.js"`, `wasm: "<x>.wasm"`, `params`, `inputs`, `outputs`.
5. Reference it as a node `type:` in `graph.yaml`, bind its params, add `connections`.
6. Run `npm run build:wasm` (or `:ps`) AND `npm run build:worklets`, then render.

Pure-JS worklets (e.g. `noise-source`, `impulse-train`, `chalker-radiation`) skip steps 1-2 and the `wasm:` key — they only need the TS processor + `build:worklets` + a `worklet:`-only registry entry.

---

## 6. NOISE / SOURCE SITUATION (aspiration AH, frication AF, parallel branch)

There is a **pure-JS noise generator**: primitive `noise-source` (registry.yaml lines 274-288), implemented in `C:\Users\Q\code\Qlatt\src\worklets\noise-source-processor.ts` (NOT a wasm crate). It generates white noise (`Math.random` or a deterministic LCG when seeded, lines 70-81), applies a one-pole lowpass keyed by `cutoff` (`alpha = exp(-2π·cutoff/sampleRate)`, lines 83-87), and multiplies by the `gain` AudioParam AND the audio-rate `mod` input (line 120: `outputChannel[i] = y * gain * mod`). The `mod` input is the glottal-cycle modulation.

In klatt80-baseline graph.yaml there are TWO noise-source instances:
- `noiseSource` (aspiration), `cutoff: { bind: noiseCutoff }` (lines 143-147)
- `fricationSource` (frication), `cutoff: { bind: fricationCutoff }` (lines 149-153)

Both are fed by `glottalMod` (a `glottal-mod` JS worklet, pulsatile OQ envelope synced to F0, registry lines 304-319; graph lines 157-161). Routing (graph connections lines 532-536):
```
- [glottalMod, noiseSource]
- [glottalMod, fricationSource]
- [noiseSource, noiseGain]      # noiseGain.gain = bind aspGain
- [noiseGain, mixer]            # → cascade branch
- [noiseGain, parallelMixer]    # → parallel branch
```
- **AH (aspiration)** → `aspGain = dbToLinear(GO + AH + breathiness + ndbScale.AH)` (semantics lines 714-716) → `noiseGain` → into both cascade `mixer` and parallel `parallelMixer`.
- **AF (frication)** → `fricGain`/`fricGainScaled = dbToLinear(GO + AF + ndbScale.AF) [* parallelScale]` (semantics lines 728-730, 804-806) → `fricationSource` → `parallelFricGain` → `parallelDiffSum` (feeds parallel formants F2-F10) and `parallelBypassGain` (graph lines 559-560, 570-571).

**Parallel branch / SW switch / A2-A10**: SW is gated by realize rules — `cascadeGain = SW==1?0:1` (semantics 757-761) and `parallelVoiceGain = SW==1?1:0` (764-768), both `step: true` (instantaneous, per AGENTS.md SW note). Cascade and parallel outputs are SUMMED at `outputSum` (graph lines 550, 575). Parallel formant amplitudes A1-A10 drive per-formant `parallel*Gain` nodes generated by `formantBanks` (each formant's `parallelSource` routes from `parallelSourceGain`/`parallelDiffSum`/`parallelFricGain`, graph lines 22-115). Frication always flows through the parallel formants even at SW=0; only voicing into the parallel path is gated.

PLSTEP burst (stop release transient): `afEdgeDetector` (fires on AF rise ≥49 dB) → `plstepTriggerSum` → `plstepEnvelope` (decay-envelope) → `outputSum` (graph lines 174-191, 580-582).

For the beauty synth's consonants + HF band, the existing `noise-source` + `glottal-mod` + parallel F2-F10 + PLSTEP machinery is the reusable substrate.

---

## 7. LF SOURCE

Crate: `C:\Users\Q\code\Qlatt\crates\lf-source\src\lib.rs`. Worklet: `src/worklets/lf-source-processor.ts`.

**Inputs (AudioParams, lf-source-processor.ts lines 60-67):** `f0` (a-rate), `rd` (a-rate, voice quality 0.3 pressed → 2.7 breathy), `lfMode` (k-rate, 0=legacy/1=LF-LM/2=LF-CALM — lib.rs lines 17-32), `oq` (a-rate, Klatt 1990 OQ %, 0=derive from Rd), `tl` (a-rate, spectral tilt dB@3kHz, 0=derive), `flutter` (k-rate), `jitter` (k-rate), `di` (k-rate, diplophonia). `inputs: 0, outputs: 1` (registry lines 194-195).

Internally `start_period(f0, rd, oq_override, tl_override)` (lib.rs lines 177-270) computes LF Ra/Rk/Rg from Rd (lines 190-192) — i.e. it takes **Rd and F0 (and optional OQ/TL overrides), NOT an explicit Ee**. Ee (excitation level) is handled OUTSIDE the crate via `voiceGain`/`eeGainDb` scaling in semantics (lines 694-712). `process(f0[], rd[], ..., output[])` (lib.rs lines 291-380) produces the glottal flow derivative sample stream; flutter/jitter perturb F0 per period (lines 279-360).

**How klatt80-baseline wires it (graph.yaml lines 124-134):**
```yaml
lfSource:
  type: lf-source
  params:
    f0: { bind: F0 }
    rd: { bind: Rd }
    lfMode: { bind: lfMode }
    oq: { bind: OQ }
    tl: { bind: TL }
    flutter: { bind: flutter }
    jitter: { bind: jitter }
    di: { bind: DI }
```
Then `lfSource → lfSourceGain (gain=lfSourceSwitch) → sourceSum` (connections lines 493-496). `lfSourceSwitch = sourceMode==1?1:0` (semantics 771-774), and `sourceMode` default is 1 (LF) in inventory base_params line 41. So the baseline voicing source IS the LF crate by default. The impulse-train alternative is gated by `impulseSourceSwitch` (sourceMode≠1).

**oversampled-glottal-source (OFF-LIMITS to edit, but USABLE as a node):** It is already wired as a node in `dectalk-english` (a clean klatt80-baseline-extending backend) — registry block at `public/experiments/dectalk-english/registry.yaml` lines 48-63. It is a 2-output (line 63: `outputs: 2`) WASM worklet. Params (lines 52-61): `f0` (Hz), `av` (dB — gates open-phase noise only, does not scale level), `aturb` (turbulence/aspiration dB), `tilt` (TL dB), `openQuotient` (Kopen %), `skew` (Kskew), `asymmetry` (%), `source` (1=impulse/2=natural KLGLOTT88/3=triangular/4=square), `seed`. The compiled `oversampled-glottal-source-processor.js` + `.wasm` already ship in `public/worklets/`. **Yes, it can be used as-is** by declaring the same registry block + a `type: oversampled-glottal-source` node in qlatt-beauty's graph and binding its params — no crate edit needed. (Do NOT modify the crate or klsyn88 files.)

---

## 8. MINIMAL WORKING RENDER TODAY

Shortest sequence to an audible WAV from a clean checkout (Bash tool, repo root `/c/Users/Q/code/Qlatt`):

```bash
# 1. Build WASM primitives (Rust → public/worklets/*.wasm)
npm run build:wasm           # or: npm run build:wasm:ps  (pwsh)

# 2. Compile TS worklet processors → public/worklets/*-processor.js
npm run build:worklets

# 3. Build the CMU dictionary JSON (first run only)
npm run build:dict

# 4. Render
node --loader ts-node/esm/transpile-only --experimental-specifier-resolution=node \
  scripts/render-phrase.ts \
  --phrase "hello world" \
  --frontend-id qlatt-english \
  --experiment-id klatt80-baseline \
  --host node \
  --sample-rate 48000 \
  --out-wav /c/Users/Q/code/Qlatt/scratch-hello.wav \
  --compare-golden 0
```

Verification gate (per project memory): `npm run test:golden` is the golden-comparison gate; `npm run measure` (Praat sidecar) and `npm run lint:audio` give non-visual acoustic proof.

**Things that look broken / sharp edges to flag for the build:**
- `render-phrase.ts` default `--sample-rate` is **22050**, but semantics `sampleRate` default is **48000** (semantics line 125). They are independent; nyquist math in semantics will assume 48 kHz while audio renders at 22.05 kHz unless `--sample-rate 48000` is passed. For a 48 kHz beauty synth, set BOTH.
- Without `--compare-golden 0`, render-phrase exits nonzero whenever output differs from `test/golden/phrase-hello-world.json` (lines 115-144) — looks like failure but is just golden drift.
- `build:wasm` requires the `wasm32-unknown-unknown` Rust target installed; not verified present in this environment (I did not run cargo).
- klatt80-baseline's `outputLp` reconstruction filter is set `bypass: true` (graph lines 455-459) to let A7-A10 HF fricative energy through; a strict-bandwidth run needs `bypass: false`.
- The HFT formants F7-F10 in cascade "receive negligible signal energy (~82 dB attenuation)" per the in-file note (semantics lines 477-479) — they only matter in the PARALLEL branch.
- No `assembleKlattTrack` symbol exists; track assembly is `textToKlattTrackDetailed` (`src/tts-frontend.ts`) → `src/track-assembler.ts`. AGENTS.md's name is aspirational.

---

## Key file index (absolute paths)

- Backend YAML: `C:\Users\Q\code\Qlatt\public\experiments\klatt80-baseline\{registry,graph,semantics}.yaml`
- Backend manifest: `C:\Users\Q\code\Qlatt\public\experiments\manifest.json`
- Frontend YAML: `C:\Users\Q\code\Qlatt\public\rules\frontends\qlatt-english\{frontend,pipeline,inventory}.yaml` + `phases\*.yaml`
- Frontend manifest: `C:\Users\Q\code\Qlatt\public\rules\frontends\manifest.json`
- Render driver: `C:\Users\Q\code\Qlatt\scripts\render-phrase.ts`
- Node render backend: `C:\Users\Q\code\Qlatt\scripts\rendering\backends\node-runtime.ts`
- Backend selector: `C:\Users\Q\code\Qlatt\scripts\rendering\select-backend.ts`
- Runtime (registry-driven graph builder): `C:\Users\Q\code\Qlatt\src\klatt-runtime.ts`
- Interpreter (track → AudioParams): `C:\Users\Q\code\Qlatt\src\klatt-interpreter.ts`
- Track assembler: `C:\Users\Q\code\Qlatt\src\track-assembler.ts`; frame type `src\tts-frontend-types.ts` (lines 332-343)
- Rule engine: `C:\Users\Q\code\Qlatt\src\declarative-frontend\engine.ts`
- Formant-bank macro expander: `C:\Users\Q\code\Qlatt\src\formant-bank.ts`
- Builtins / CEL: `C:\Users\Q\code\Qlatt\src\builtin-functions.ts`, `src\semantics\{cel-evaluator,topological-evaluator}.ts`
- WASM build: `C:\Users\Q\code\Qlatt\build.sh` / `build.ps1`; worklet TS build: `npm run build:worklets` (`tsconfig.worklets.json`)
- Worklet processors: `C:\Users\Q\code\Qlatt\src\worklets\*-processor.ts`; compiled output `public\worklets\`
- LF crate: `C:\Users\Q\code\Qlatt\crates\lf-source\src\lib.rs`
- G2P / dict / LTS: `C:\Users\Q\code\Qlatt\src\g2p\` ; dict JSON `public\cmu-dictionary.json` ; LTS `public\rules\frontends\qlatt-english\lts-rules.yaml`
