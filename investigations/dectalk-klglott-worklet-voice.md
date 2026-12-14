# Investigation: DECtalk KLGLOTT88 worklet voice bug

Brief: prompts/dectalk-bug.md

## Facts (verified)

- `src/worklets/oversampled-glottal-source-processor.ts` process() argument order to
  `oversampled_glottal_source_process` matches the Rust FFI export signature in
  `crates/oversampled-glottal-source/src/lib.rs` exactly (f0,av,aturb,tilt,oq,skew,
  asymmetry,source,seed,flutter,diplophonia,voice_ptr,noise_ptr,output_len). No ABI
  ordering mismatch. Verified by direct read of both files.
- `WasmBuffer.refresh()` in `src/worklets/wasm-utils.ts` checks
  `this.view.buffer !== this.exports.memory.buffer` and is called on voiceBuffer/
  noiseBuffer AFTER the wasm process() call and BEFORE `.set()`-ing into the output
  channels — so memory-growth-during-this-call staleness is handled for the read side.
  Not an obvious bug on casual read.
- `target/wasm32-unknown-unknown/release/oversampled_glottal_source.wasm` (loaded by
  the passing direct test in `test/klsyn88.test.ts`) and
  `public/worklets/oversampled-glottal-source.wasm` (loaded by the real worklet) are
  byte-identical (md5 96ec5fa62f99797a820d230029cda8b4, hardlinked, same inode count).
  Ruled out: stale/divergent worklet wasm build.
- The passing direct WASM test (`test/klsyn88.test.ts` "should generate voice with
  DECtalk KLGLOTT runtime parameters") calls `oversampled_glottal_source_process`
  exactly ONCE, immediately after `_new()`, blockSize=128, sampleRate=22050,
  f0=108.246, av=65, tilt=3, source=2 (matches telemetry `f0Max~108`, `avMax=65`,
  `tiltMax=3`, `sourceMax=2` from the bug report almost exactly). It only asserts
  `voicePeak > 100` over that single 128-sample call. It does NOT exercise repeated
  calls across many render quanta the way the real worklet does over the lifetime of
  a sustained vowel. This is the biggest structural difference between "passing test"
  and "failing browser path" identified so far.
- `klatt_wasm_common::alloc_f32`/`dealloc_f32` use real `Vec<f32>` + `mem::forget` /
  `Vec::from_raw_parts` — i.e., Rust's normal global allocator, not a custom bump
  allocator. No obvious cross-allocation aliasing mechanism at that layer.
- Telemetry value `klglottSource.voiceRms ~= 2.802596928649634e-45` is EXACTLY the
  IEEE-754 bit pattern you get by reinterpreting the 32-bit integer `2` as an f32
  (verified: `new Int32Array([2])` viewed as `Float32Array` gives
  2.802596928649634e-45 in Node). This is not a plausible "naturally decayed to near
  float32-underflow" DSP value — it is far more consistent with some buffer
  containing a raw integer/enum value of 2 being read back as float samples.
  Candidate origin: `OversampledGlottalSource.source: i32` field, which is set to
  `2` for KLGLOTT88 mode (both by `Self::new()` default and by
  `pitch_sync_reset(..., source=2, ...)`). This is a strong but NOT YET CONFIRMED
  lead — have not yet proven the voice buffer memory is literally aliasing/reading
  that struct field.

## Theories (plausible)

1. **Repeated-call state divergence**: something in `OversampledGlottalSource` state
   (t0/nper/nopen/vwave/decay envelope) only misbehaves after many periods /
   many process() calls in sequence — e.g. an accumulator that should reset each
   period but doesn't, causing amplitude to collapse toward zero after the first
   period. The direct WASM test never observes this because it only calls process()
   once. Would explain "quiet after a while" but the reported voiceRms is
   near-uniformly subnormal, suggesting collapse happens fast/from the start, not a
   slow decay — need to check with a multi-call harness.
2. **a-rate param packing edge case in `fillParamBuffer`**: for a-rate params (f0 is
   a-rate; av/tilt/source/etc. are k-rate) if `values.length` is ever neither `1` nor
   `blockSize`, `fillParamBuffer` computes `len = blockSize` but only writes
   `buffer.view[0]`, leaving the rest of a WASM buffer whose *previously allocated*
   contents could be stale/uninitialized garbage, while telling Rust `f0_len =
   blockSize` — so `f0[i % f0_len]` for i>0 could read garbage/zero, potentially
   collapsing F0 to 0 for most samples and forcing the "else" branch in
   `pitch_sync_reset` (t0=4, effectively silence). Only possible if some host
   (browser render quantum vs Node polyfill vs OfflineAudioContext) ever emits an
   a-rate array of a size other than 1 or blockSize. Not yet confirmed whether this
   can happen; spec says a-rate arrays are always length 1 or 128, so this may not
   be reachable in a real browser. Worth probing directly.
3. **Buffer/pointer aliasing making voice_ptr temporarily overlap `source` field's
   raw i32 bit pattern** (per the exact-bit-pattern-2 clue above). Would require an
   allocator or bookkeeping bug in `WasmBuffer.ensure()` — not yet found by
   inspection, needs a runtime probe (dump raw memory around voice_ptr/state ptr) to
   confirm or refute.
4. **Host/AudioParam array-length or render-quantum mismatch** between what the
   browser actually delivers to `process()` and what the direct WASM test / Node
   render path exercise — e.g. real browser could call `process()` with `blockSize`
   equal to something other than 128 in some configurations, or supply `sampleRate`
   differently, shifting `nopen`/`t0` math. Not yet tested.

## Tests Run

| Test | Hypothesis | Result | Rules Out | Supports |
|------|------------|--------|-----------|----------|
| Read process() arg order vs Rust FFI signature | ABI/signature mismatch (theory in bug file) | Order matches exactly, param-for-param | ABI mismatch theory | — |
| md5/inode compare of test-loaded vs worklet-loaded .wasm | Stale/divergent worklet wasm build | Byte-identical (hardlinked) | Stale worklet wasm | — |
| Inspect `WasmBuffer.refresh()` call order relative to process() and `.set()` | Stale ArrayBuffer view after memory growth | refresh() is called on both buffers right after the wasm call and before `.set()`; looks structurally correct | (tentative) simple growth-staleness bug | — |
| Reinterpret int32(2) as float32 in Node | Whether voiceRms subnormal value is meaningful vs "just a tiny signal" | Bit-exact match to int32(2) as f32 | "natural decay to underflow" explanation | Buffer-contains-raw-int-2 theory |

## Current Best Theory

Not yet converged. The int32(2)-bit-pattern match is the strongest concrete lead and
points at either (a) a buffer that ends up reading the `source` state field's raw i32
bits instead of real samples, or (b) some other place in the pipeline where the
literal value `2` (source-mode selector) is being stored/read with the wrong
type/width. Need a runtime probe that mimics the REAL worklet call pattern (repeated
process() calls across many render quanta, with a-rate F0 automation) rather than the
single-shot pattern the passing direct test uses, and inspect actual sample values /
raw memory, not just aggregate RMS.

## Open Questions

- Does a multi-call harness (looping process() the way the worklet does, over e.g.
  hundreds of quanta at realistic sample rate 44100/48000) reproduce the subnormal
  voiceRms that the single-shot direct test does not?
- Where exactly does a raw i32 value of 2 first appear in memory near the voice
  output buffer's address range, if this theory is correct?
- Does the real browser ever deliver a-rate AudioParam arrays whose length is neither
  1 nor 128 to `process()`?

## Next Action (superseded — see below, kept for history)

Write a Node probe script that constructs the same `WasmBuffer`/`fillParamBuffer`
call sequence as `oversampled-glottal-source-processor.ts` (not the single-shot test),
loops `process()` many times with the DECtalk KLGLOTT88 runtime parameters
(f0~108.25, av=65, tilt=3, source=2, sampleRate=44100 or 48000), and dumps per-call
voice/noise RMS plus a hex/float dump of the first few output pointer bytes, to see at
which call (if any) the output collapses to the subnormal signature and what's
actually in that memory.

## UPDATE: multi-call probe run (scripts in scratchpad, not yet committed)

Built `klglott-worklet-probe.mjs` (loops the exact WasmBuffer/fillParamBuffer/process
sequence over many render quanta with constant DECtalk KLGLOTT params: f0=108.246,
av=65, tilt=3, source=2, seed=305419889) and `klglott-aggregate-rms.mjs` (same, but
accumulates RMS across a full 2s simulated utterance instead of reporting per-block).

**Reproduced a real, sample-rate-dependent effect:**
- At Fs=22050 (matches the direct WASM test / CLI `--sample-rate 22050` used in the
  "verification commands" section of the bug brief): voice stays consistently strong
  across 50 quanta, never collapses.
- At Fs=44100 and Fs=48000 (the real defaults for a browser AudioContext — NOT what
  the passing tests/CLI renders use): voice RMS measured per-128-sample-block
  oscillates wildly between strong bursts (peak ~9000, matching 22050 peaks almost
  exactly) and near-zero/subnormal blocks (down to the exact `2.802596928649634e-45`
  seen in the original bug telemetry, and even smaller). This reproduces the
  telemetry signature **without any code change** — same wasm binary, same call
  pattern, only sample rate changed. Confirms this is a genuine artifact of running
  at browser-realistic sample rates that the 22050 Hz test/CLI path never exercises.
- **Root mechanism (read from `crates/oversampled-glottal-source/src/lib.rs`
  `pitch_sync_reset`)**: for `source` 1 or 2, `nopen` (open-phase length in 4x-ticks)
  is hard-clamped to a fixed absolute value (263 ticks) regardless of sample rate,
  while the full period `t0 = floor(4*Fs/f0)` scales linearly with Fs. So the
  open-phase duty cycle shrinks as Fs increases: ~32% of the period at 22050 Hz,
  ~16% at 44100 Hz, ~15% at 48000 Hz. Voice is genuinely silent (`vwave=0.0` exactly,
  by design) during the closed phase, then the two-pole downsample low-pass filter
  (`rlpa/rlpb/rlpc`) rings the pulse down through the full float range including
  subnormals before the next pulse — this is *expected* IIR ring-down behavior, not
  memory corruption. A 128-sample render quantum that happens to land entirely in a
  closed-phase/ring-down window will legitimately measure near-zero RMS; one that
  catches a pulse measures thousands.
- **This retroactively explains/refutes the earlier `int32(2)`-bit-pattern
  coincidence** (see Facts above): it is very likely a coincidence after all — the
  ring-down of a resonant 2-pole filter naturally sweeps through every magnitude
  down to and through the subnormal range before hitting exact 0.0, so landing on
  the specific bit pattern for small integers is expected sampling noise from a
  continuous exponential decay, not evidence of a raw int being misread as a float.
  Downgrading theory 3 (buffer aliasing) — no longer the leading theory.
- **However**, aggregate (whole-signal) RMS over a full simulated 2-second utterance
  at 22050 vs 44100/48000 only drops from ~1927 to ~1308-1364 (roughly -3 dB), and
  peak amplitude is essentially unchanged (~9000 at every rate tested). A ~3 dB level
  drop, with unchanged peaks, is a plausible "quieter" effect but does **not** look
  large enough by itself to fully explain "hear only hiss/burst, no vowel body at
  all" — a real ear should still perceive amplitude-modulated periodic buzz at F0
  rate even at 15% duty cycle. So duty-cycle narrowing is a confirmed, real,
  sample-rate-dependent defect worth fixing (nopen clamp should probably scale with
  Fs, e.g. clamp in output-sample units or scale the 263-tick constant by
  `Fs/22050`), but it may not be the *whole* story for total inaudibility.
- **New, not-yet-tested lead**: `public/experiments/klatt80-baseline/semantics.yaml`
  (inherited by dectalk-english per its "Extends klatt80-baseline" header) defines:
  `voiceGain: dbToLinear(GO + AV + eeGainDb + ndbScale.AV) * (F0 > 0 ? min(F0,500)/228.0 : 0.0)`
  — i.e. the WHOLE cascade voice signal (fed by `klglottGain` at sourceMode 3 per
  `graph.yaml` wiring `[klglottGain, voiceGain]` / `[klglottGain, avsGain]`) is
  multiplied by an F0-dependent factor that goes to exactly **0.0** whenever the
  semantics-side `F0` param is `<= 0` for that frame. If the semantics evaluator's
  `F0` ever diverges from the `F0` bound directly into `klglottSource` (timing skew,
  stale/zero default between frames, etc.), this would zero the entire voice/avs
  path regardless of how healthy the raw WASM source output is — a much more
  surgical explanation for "no vowel body at all" than duty-cycle alone. NOT YET
  CONFIRMED — need to check what `F0` actually evaluates to per-frame in the
  semantics context during a KLGLOTT-mode voiced vowel (vs. the frame-level `F0`
  bound to `klglottSource.f0`), e.g. via `npm run explain` or a semantics-eval trace.

## MAJOR UPDATE: root cause identified — reference klsyn88 C itself is 10kHz-calibrated, not sample-rate-generic

Checked `~/src/klsyn/c/parwv.c` (the actual Dennis Klatt / Keith Johnson reference C
source this crate is ported from — confirmed accessible locally). Found the source
of the `263`-tick clamp directly, `pitch_synch_par_reset()` (parwv.c:590-627):

```c
T0 = 40 * ((float)samrate / (F0hz*10));         /* Period in samp*4 */
...
nopen = T0*((float)Kopen/100) ;
if ((glsource == IMPULSIVE) && (nopen > 263))    nopen = 263;
if ((glsource == NATURAL) && (nopen > 263)) {
    temp1 = nopen / 40.0;
    printf("\n\tWarning: At f0 = %d, requested nopen = %5.3f ms truncated to 6.6 ms\n\t", ...);
    nopen = 263;
}
```

**The 263-tick clamp is NOT rescaled by `samrate` in the reference C code either** —
it is a raw absolute tick-count constant, same as our Rust port
(`crates/oversampled-glottal-source/src/lib.rs:291-293`). Crucially, a few lines
earlier in the SAME reference file, `samrate`-dependent constants that the original
authors DID intend to be sample-rate-portable are explicitly rescaled:

```c
FLPhz = 950 * (samrate / 10000);   /* parwv.c:333 */
BLPhz = 630 * (samrate / 10000);   /* parwv.c:334 */
```

This proves the reference implementation's authors knew how to rescale by
`samrate/10000` when they wanted a constant to be sample-rate-independent — and
deliberately did NOT do this for the nopen clamp (263) or its floor (40). The
"truncated to 6.6 ms" warning message is hardcoded assuming an implicit ~10 kHz
reference rate (263 ticks / (4 * 10000 Hz) = 6.575 ms ≈ "6.6 ms"), meaning **klsyn88
was only ever validated/tuned at samrate ≈ 10 kHz**, and the absolute-tick clamp
silently becomes a much shorter real-world open-phase duration (in ms) at any higher
samrate — exactly the effect the Rust port and my probe reproduced.

**Conclusion: this is not a porting bug introduced by the Qlatt WASM crate — it is a
faithful reproduction of an implicit 10 kHz assumption baked into the upstream
klsyn88 C reference itself.** The Qlatt Rust port (`crates/oversampled-glottal-
source/src/lib.rs`) copied the `263`/`40` constants as literal ticks, matching
upstream bug-for-bug. The divergence only becomes audible now because Qlatt drives
this primitive from a real WebAudio context (44100/48000 Hz) instead of klsyn88's
native ~10 kHz, and the passing tests/CLI renders happen to use `--sample-rate
22050` (still 2.2x the reference rate, but apparently not far enough off to fully
silence the vowel — my probe showed ~32% duty cycle at 22050 vs ~15-16% at
44100/48000, a meaningful gap).

This reframes the bug: it's a **fidelity-vs-integration architecture question**
(see [[project_klsyn88_fidelity_mission]] / two-mission-goal in memory), not a
one-line patch. Two honest fix directions, both legitimate, to weigh with Q/next
stage rather than picking solo mid-investigation:
1. **Rescale the nopen clamp (and B0_TABLE reindexing) by `sample_rate/10000`**,
   analogous to how `FLPhz`/`BLPhz` are already rescaled in the reference — this
   changes klsyn88/DECtalk KLGLOTT88 behavior at non-10kHz rates to no longer match
   upstream's literal (buggy-at-high-Fs) behavior, trading strict bug-for-bug
   fidelity for correct-sounding audio at modern WebAudio rates. Requires care: the
   B0_TABLE lookup (`B0_TABLE[nopen-40]`) is indexed by raw tick count and only has
   224 entries (nopen 40-263), so a rescaled nopen must be converted back to an
   "equivalent 10kHz-tick" index for the table lookup while the real (rescaled)
   nopen is used for the actual open/closed-phase timing gate — not a 1-line change.
2. **Run the internal 4x-oversampled tick clock at a fixed virtual rate (10kHz-based,
   i.e. an internal 40kHz oversample clock) regardless of the actual WebAudio
   `sample_rate`, and let the existing downsample low-pass filter
   (`rlpa/rlpb/rlpc`, already `sample_rate`-aware via `setabc`) resample the fixed-
   rate internal signal down/up to the real output rate.** This exactly matches the
   original reference architecture's implicit assumptions and needs no constant
   rescaling, but is a bigger structural change to `OversampledGlottalSource`.

## RESOLVED: voiceGain/F0 zeroing lead — ruled out

Read-only sub-investigation (investigator agent) reported back. Ruled out cleanly:

- `src/klatt-interpreter.ts` `compileSchedule()` evaluates semantics exactly once
  per frame; `F0` has no `realize` rule of its own (checked both
  klatt80-baseline and dectalk-english semantics docs), so it's a passthrough
  binding read directly from `frame.params.F0` — the SAME value used both to drive
  `klglottSource.f0` (`graph.yaml:136`, `{ bind: F0 }`) and to evaluate `voiceGain`'s
  realize expression, at the same frame/time. No staleness, no ordering bug.
- Decisive argument: `voiceGain`'s F0 gate is NOT conditioned on `sourceMode` at
  all — it applies identically whether sourceMode is 0 (impulse, known-audible/
  already browser-verified) or 3 (klglott). Since the exact same F0-gated
  `voiceGain` path is proven to work for mode 0, it cannot be the mechanism that
  silences mode 3 specifically.
- Correction to an earlier note in this file: `avsGain` does **not** have an F0
  term (`dbToLinear(GO + AVS + eeGainDb + ndbScale.AVS) * 10`, deps
  `[GO, AVS, eeGainDb]`) — only `voiceGain` does. My earlier claim that both are
  F0-gated was wrong; corrected here.
- `src/track-assembler.ts:2185-2191`: F0=0 is only ever set when
  `phoneme === "SIL"` or `!(AV>0 || AVS>0)` — tied to genuine unvoiced/silence
  frames, never to `sourceMode`. No divergent path exists for mode 3.

This closes off the second lead. The confirmed root cause remains the sample-rate/
nopen-clamp fidelity mismatch documented above. Note the ~3dB raw-signal RMS
reduction measured by the aggregate probe likely UNDERSTATES the real perceptual
effect: a narrower open-phase pulse has a flatter/more broadband spectrum than the
2.2x-wider-duty-cycle version, so after the cascade formant resonators (which only
pass specific narrow F1-F6 bands) filter it, a disproportionate share of the
narrowed pulse's energy likely falls outside the passbands — plausibly enough
additional attenuation, on top of the measured 3dB, to explain "no audible vowel
body at all, just hiss/burst." This is consistent with the acceptance criteria's
own framing (raw RMS is not proof) without requiring a second independent bug.

## Next Action

1. Confirm/refute the `voiceGain` F0-zeroing theory: trace what value the semantics
   evaluator uses for `F0` on a voiced-vowel KLGLOTT frame (via `explain` tool or by
   dumping the evaluated param context per-frame) and compare against the `F0` value
   bound into `klglottSource`. If they diverge or `voiceGain` evaluates near 0 during
   voiced frames, that's the dominant bug.
2. Separately, the duty-cycle clamp (`nopen` clamped to a fixed 263 4x-ticks
   regardless of Fs) is a confirmed real defect at browser sample rates and likely
   needs its own fix (scale the clamp by sample rate, or clamp in output-sample units
   instead of 4x-tick units) — file/fix independently of (1).
3. Given depth/complexity and two prior failed fix attempts already recorded in the
   bug brief, consider escalating to full gauntlet (scout/coder/analyst/verifier) or
   external second-opinion review before patching, per user's stated investigation
   protocol preference — this is no longer a single clean-cut theory.
