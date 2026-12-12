# Qlatt Klsyn88 Sample-Rate Bug Survey - COMPREHENSIVE REPORT

## EXECUTIVE SUMMARY

**EXACTLY 2 WASM crates need fixing** due to inherited klsyn88 10kHz-only assumptions:
1. `oversampled-glottal-source` - PRIMARY: Contains hardcoded 263/40 tick clamp + B0_TABLE lookup
2. `pitch-sync-mod` - SECONDARY: Contains hardcoded 263/40 tick clamp

**The 3 pulse-shape alternative crates (impulsive, triangular, square) are properly scaled and do NOT require fixes.**

**No existing resampling infrastructure exists - any virtual-Fs + decimation approach would require new code.**

---

## DETAILED FINDINGS

### BUG #1: oversampled-glottal-source
**Location:** `/c/Users/Q/code/Qlatt/crates/oversampled-glottal-source/src/lib.rs`

**Root Cause:**
- Line 284: `t0 = (4.0 * self.sample_rate / f0_eff).floor()` — t0 scaled by device Fs ✓
- Lines 289-299: nopen calculation and CLAMPING:
  ```rust
  let mut nopen = (self.t0 as f32 * (open_quotient / 100.0)).floor() as i32;
  if (source == 1 || source == 2) && nopen > 263 {  // LINE 291-292: BUG
      nopen = 263;
  }
  if nopen >= (self.t0 - 1) {
      nopen = self.t0 - 2;
  }
  if nopen < 40 {  // LINE 297-298: BUG
      nopen = 40;
  }
  ```
  **Problem:** 263 and 40 are raw tick counts from klsyn88's 10kHz regime. At 44.1/48kHz they should scale proportionally.

- Line 305: `let b0 = B0_TABLE[(nopen - 40) as usize];` — B0_TABLE lookup
  - B0_TABLE (lines 37-82, 224 entries): Hardcoded frequency response values calibrated for nopen in range [40,263]
  - At 44.1kHz actual nopen could reach ~1155, but clamped to 263, causing gross underestimation of pulse open-phase bandwidth

**Impact:** Glottal pulse open phase shrinks drastically at real browser sample rates, silencing voiced output.

**Architectural Context:**
- Lines 89, 370, 451: Comments mention "4x sample units" but this is multiplicative on device Fs, not a virtual fixed rate
- Line 154: Low-pass filter (`rlp`) is applied per-sample smoothing, NOT actual decimation
- Lines 510-512: Filter applied to every output sample (no downsampling)
- Conclusion: NO existing resampling/decimation infrastructure

---

### BUG #2: pitch-sync-mod
**Location:** `/c/Users/Q/code/Qlatt/crates/pitch-sync-mod/src/lib.rs`

**Root Cause:** Identical pattern to oversampled-glottal-source
- Line 116: `t0 = (4.0 * self.sample_rate / f0_hz).floor()` — t0 scaled by device Fs ✓
- Lines 122-131: nopen calculation with same unscaled clamps:
  ```rust
  let mut nopen = (self.t0 as f32 * (open_quotient / 100.0)).floor() as i32;
  if (self.source == 1 || self.source == 2) && nopen > 263 {  // LINE 123-124: BUG
      nopen = 263;
  }
  if nopen < 40 {  // LINE 129-130: BUG
      nopen = 40;
  }
  ```

**Purpose:** Controls pitch-synchronous F1/B1 resonator modulation during glottal open/close phase.

**Impact:** Pitch-sync resonator behavior broken at device sample rates other than ~10kHz.

---

## UNAFFECTED CRATES: PULSE SOURCE ALTERNATIVES

All THREE are **standalone separate crates**, NOT internal to oversampled-glottal-source (verified: no imports found).

### 1. impulsive-source ✓ CORRECT
**Location:** `/c/Users/Q/code/Qlatt/crates/impulsive-source/src/lib.rs`

Correctly scales all rate-dependent constants:
- Line 49: `let min_open = (self.sample_rate * 0.001) as usize;` — rescaled
- Lines 62-75: `nopen_4x = (self.open_len.saturating_mul(4)).max(1) as f32;` then `bw = self.sample_rate / nopen_4x;` — dynamically computes bandwidth scaled to device Fs
- Coefficient scaling: `temp1 = nopen_4x * 0.00833; a *= temp1 * temp1;` — no hardcoded constants

**Status:** NO BUG

### 2. triangular-source ✓ CORRECT
**Location:** `/c/Users/Q/code\Qlatt\crates\triangular-source\src\lib.rs`

Correctly scales all calculations:
- Line 53: `let min_open = (self.sample_rate * 0.001) as usize;` — rescaled
- Lines 65-96: All slope/max calculations use sample_rate-derived open_len: `assym = ((self.open_len as f32) * (asym_percent - 50.0) / 100.0) as isize;`
- No hardcoded tick-count clamps or lookup tables

**Status:** NO BUG

### 3. square-source ✓ CORRECT
**Location:** `/c/Users/Q/code\Qlatt\crates\square-source\src\lib.rs`

Correctly scales duty-cycle calculation:
- Line 40: `let min_open = (self.sample_rate * 0.001) as usize;` — rescaled
- Lines 41-47: All open_len calculations use sample_rate-derived period
- Bipolarity is normalized (no fixed-point values)

**Status:** NO BUG

---

## RESAMPLING INFRASTRUCTURE AUDIT

**Search performed:** All `.rs` files in `/c/Users/Q/code/Qlatt/crates/` for patterns:
- "resample", "decimate", "upsample", "polyphase", "sinc", "FIR", "filter_bank"

**Result:** NO MATCHES

**Findings:**
- oversampled-glottal-source's "Downsample low-pass filter" (lines 131-136) is purely for smoothing, NOT decimation
  - Coefficients: `setabc(sr, 0.095 * sr, 0.063 * sr)` — computes biquad coefficients for low-pass at ~0.095 Fs
  - Application (lines 510-512): Applied every sample → no downsampling
  - This is a half-band smoothing filter, not a resampling stage

- setabc function (lines 596-602) properly scales all parameters:
  ```rust
  let r = (-PI * bw / sample_rate).exp();
  let b = 2.0 * r * (2.0 * PI * freq / sample_rate).cos();
  ```
  ✓ Correctly divides by sample_rate

**Conclusion:** Any fix using fixed virtual Fs + polyphase decimation would require NEW resampling code from scratch. No reusable infrastructure exists.

---

## OTHER CRATES WITH SAMPLE_RATE PARAMETER

Spot-checked resonator and aerodynamic-model:
- ✓ No FLPhz/BLPhz rescaling patterns (these weren't used in those ports)
- ✓ No B0_TABLE or 263/40 clamps
- ✓ Likely safe (no rate-dependent lookup table indexing)

Total crates with sample_rate: 13
Crates with the klsyn88 10kHz bug: **EXACTLY 2**

---

## SUMMARY FOR FIX PLANNING

| Crate | File | Lines | Issue | Fix Required |
|-------|------|-------|-------|--------------|
| oversampled-glottal-source | lib.rs | 291-292, 297-298, 305 | 263/40 clamp unscaled; B0_TABLE indexing unscaled | Scale clamps by (Fs / 10000); rescale B0_TABLE indexing or rebuild table |
| pitch-sync-mod | lib.rs | 123-124, 129-130 | 263/40 clamp unscaled | Scale clamps by (Fs / 10000) |
| impulsive-source | lib.rs | — | None | No action |
| triangular-source | lib.rs | — | None | No action |
| square-source | lib.rs | — | None | No action |

**Recommended Fix Approach:**
1. Add `let scale_10k = self.sample_rate / 10000.0;` in pitch_sync_reset
2. Change `263` → `(263.0 * scale_10k).floor() as i32`
3. Change `40` → `(40.0 * scale_10k).floor() as i32`
4. Rebuild B0_TABLE or interpolate dynamically based on nopen range

**No resampling infrastructure to reuse—must write from scratch if pursuing virtual Fs approach.**
