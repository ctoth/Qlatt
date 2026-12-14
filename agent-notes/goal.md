# Goal: Total Convergence onto DECtalk

## The goal

The `dectalk-english` fidelity engine must **become** DECtalk. Given the same input
text, Qlatt's output must be indistinguishable from the reference DECtalk 4.63
`say.exe` — not "inspired by," not "close enough," but convergent to the point where
the difference is below perceptual and measurable resolution.

This is the **fidelity mission**, not the experimental one. "Total convergence"
applies ONLY to the `dectalk-english` frontend + its dedicated DSP experiment. The
experimental "beautiful" synth is a separate project and must not be touched or
polluted by this work. (See memory: two-mission goal, speaker-personality separation.)

## Why this is tractable: the oracle is fully observable

The real DECtalk binary is built and runnable
(`scripts/oracle/adapters/render-dectalk.ts`, `say.exe` at
`C:\Users\Q\src\dectalk\463\samples\SAY\build\us\static\say.exe`). For every phrase it
emits THREE ground-truth artifacts, which decompose convergence into attributable layers:

1. **Phoneme log** (`-lp` → `oracle.phonemes.txt`) — DECtalk's internal phoneme string.
   Example: `"hello world"` → `hxehll' ow  w ' rrlld   .`
2. **Frame trace** (`-lt` → `oracle.trace.jsonl`) — the full per-frame KLSYN parameter
   set DECtalk's frontend hands to its DSP. Each frame exposes:
   `PH, DU, PH2, T0, F1/F2/F3, B1/B2/B3, AV, AP, A2–A6, AB, TLT`.
   This is **supervised ground truth for the synthesizer parameters** — we can see
   exactly what frames DECtalk's frontend produced.
3. **Waveform** (`-w` → `oracle.wav`) — 11025 Hz, 16-bit mono, deterministic.

Because the oracle exposes both its frames AND its audio, every discrepancy is
attributable: if our frames match DECtalk's frames but the audio differs → it's a DSP
bug. If the frames differ → it's a frontend (rules/inventory/semantics) bug. We never
have to guess which half is wrong.

## Convergence is layered, with hard gates

"Bit-exact across two independent codebases" is the wrong bar — it is neither
achievable nor meaningful. The right bar is a layered convergence where each layer is a
hard gate, measured by a real instrument, tracked as a number over time:

- **L0 — Phoneme string: EXACT.** Our transcription/normalization must produce the same
  internal phoneme sequence DECtalk does. Symbolic, cheap, no DSP. This gate must reach
  100% on the corpus before L1 work is meaningful.
- **L1 — Frame parameters: EXACT (or within unit-rounding).** Our assembled Klatt track
  must match DECtalk's `-lt` frame trace, parameter by parameter, frame by frame
  (F0/T0, F1–F3, B1–B3, AV, AP, A2–A6, AB, TLT). This is the **primary declarative
  target** — it is what the YAML rules + inventory + semantics exist to produce.
- **L2 — Acoustic features: within perceptual tolerance.** Praat-measured formant
  tracks, F0 contour, segment durations, and spectral balance (`npm run measure`) must
  fall inside published JND / measurement-noise bounds against the oracle wav.
- **L3 — Waveform: spectral distance below threshold.** After reconciling sample rate
  (DECtalk 11025 Hz vs our default 22050 Hz — render ours at 11025 or resample for
  comparison), the residual (log-spectral distance / windowed RMS / STOI) must be below
  a threshold consistent with "the same utterance from the same synth."

**Total convergence achieved** = L0 exact, L1 exact, L2 inside JND, L3 below threshold,
across the full corpus, held as a regression gate.

## Operating discipline

- **Declarative-first.** Frontend convergence (L0/L1) is achieved by editing YAML
  (inventory, rule phases, semantics) — not by hand-written TS. The only real code is
  DSP primitives (Rust/WASM), and any primitive change must be cited.
- **Cite every move.** Frame-matching parameters trace to DECtalk's behavior; any magic
  number that isn't observed in the trace is labeled `# engineering estimate` until
  sourced. This stays an explainable synth.
- **Verify, don't assert.** Convergence claims are backed by tool output (the harness
  number), never by confidence. Q is blind — proof is a passing gate, not a description.
- **Track a single scoreboard.** One command renders oracle + ours over the corpus and
  reports per-layer, per-phrase, per-parameter error, plus one headline convergence
  number that only goes down.

## Open questions to resolve before/while converging (see chat)

1. Is `say.exe` output byte-deterministic across runs? (Required for L3 exactness.)
2. Does the `-lt` trace expose EVERY parameter our synth needs (F4–F6, higher
   bandwidths, AH/AF, SW/cascade-parallel routing), or are some fixed/defaulted by
   DECtalk and must be inferred?
3. Does `dectalk-english` need its own DSP experiment graph distinct from
   `klatt80-baseline` (DECtalk is a KLSYN-derivative, not literal Klatt 1980)?
4. Exact unit scaling of trace fields (e.g. T0 appears to be period in 0.1-sample
   units; DU/PH semantics) — must be replicated, not approximated.
5. Frame interval / rate: trace is ~6.4 ms/frame (217 frames over 1.389 s). Our track
   assembly must align to the same grid.
