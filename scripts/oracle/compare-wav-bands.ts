#!/usr/bin/env node

/**
 * compare-wav-bands.ts
 * ====================
 * Engineering comparison of a candidate WAV against a reference WAV that were
 * rendered from the SAME control track (e.g. Qlatt klatt80-baseline vs the
 * FORTRAN handsy oracle, or Qlatt klsyn88 vs klsyn-oracle.exe).
 *
 * Both signals are resampled to a common rate, aligned on their amplitude
 * envelopes (waveform phase differs between implementations, so raw
 * cross-correlation is not a usable alignment signal), then compared:
 *   - overall level gap (dB)
 *   - long-term band levels in fixed-width bands, each relative to its own
 *     signal's total power, so the table shows spectral-balance error rather
 *     than the overall level gap
 *   - short-time level track agreement (per-frame dB, correlation and error)
 *   - STOI (Taal et al. 2011) via src/metrics/stoi.ts
 *
 * This is a measurement tool, not a gate: exit code is always 0.
 *
 * Usage:
 *   node --loader ts-node/esm/transpile-only --experimental-specifier-resolution=node \
 *     scripts/oracle/compare-wav-bands.ts --reference ref.wav --candidate cand.wav \
 *     [--rate 10000] [--band-hz 500] [--frame-ms 20] [--max-lag-ms 150]
 */

import FFT from "fft.js";
import { resampleOct, stoi } from "../../src/metrics/stoi.ts";
import { alignByLag, correlation, estimateLag, readWav } from "./wav.ts";

function parseArgs(argv: string[]): Map<string, string> {
  const out = new Map<string, string>();
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (!key.startsWith("--")) continue;
    const next = argv[i + 1];
    if (next != null && !next.startsWith("--")) {
      out.set(key.slice(2), next);
      i += 1;
    } else {
      out.set(key.slice(2), "true");
    }
  }
  return out;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function resample(samples: Float64Array, fromRate: number, toRate: number): Float64Array {
  if (fromRate === toRate) return samples.slice();
  const divisor = gcd(toRate, fromRate);
  const up = toRate / divisor;
  // resampleOct normalizes its FIR to unity DC gain and does not restore the
  // 1/up loss from zero-stuffing (STOI is scale-invariant so it does not care).
  // Absolute levels matter here, so restore it.
  return resampleOct(samples, up, fromRate / divisor).map((value) => value * up);
}

function rms(samples: Float64Array): number {
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) sum += samples[i] * samples[i];
  return samples.length ? Math.sqrt(sum / samples.length) : 0;
}

function toDb(power: number): number {
  return power > 0 ? 10 * Math.log10(power) : Number.NEGATIVE_INFINITY;
}

/** Rectified, moving-average envelope used only to estimate the alignment lag. */
function envelope(samples: Float64Array, windowSamples: number): Float64Array {
  const out = new Float64Array(samples.length);
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) {
    sum += Math.abs(samples[i]);
    if (i >= windowSamples) sum -= Math.abs(samples[i - windowSamples]);
    out[i] = sum / Math.min(i + 1, windowSamples);
  }
  return out;
}

/** Welch-style averaged power spectrum (Hann window, 50% overlap). */
function averagedPowerSpectrum(samples: Float64Array, size: number): Float64Array {
  const fft = new FFT(size);
  const spectrum = fft.createComplexArray();
  const input = new Array<number>(size).fill(0);
  const power = new Float64Array(size / 2 + 1);
  const hop = size / 2;
  let frames = 0;
  for (let start = 0; start + size <= samples.length; start += hop) {
    for (let n = 0; n < size; n += 1) {
      input[n] = samples[start + n] * (0.5 - 0.5 * Math.cos((2 * Math.PI * n) / (size - 1)));
    }
    fft.realTransform(spectrum, input);
    for (let k = 0; k <= size / 2; k += 1) {
      power[k] += spectrum[2 * k] ** 2 + spectrum[2 * k + 1] ** 2;
    }
    frames += 1;
  }
  if (frames === 0) throw new Error("Signal shorter than one analysis frame");
  for (let k = 0; k < power.length; k += 1) power[k] /= frames;
  return power;
}

function bandFractionsDb(power: Float64Array, rate: number, bandHz: number): number[] {
  const size = (power.length - 1) * 2;
  const bandCount = Math.ceil(rate / 2 / bandHz);
  const bands = new Array<number>(bandCount).fill(0);
  let total = 0;
  for (let k = 0; k < power.length; k += 1) {
    const hz = (k * rate) / size;
    const index = Math.min(bandCount - 1, Math.floor(hz / bandHz));
    bands[index] += power[k];
    total += power[k];
  }
  return bands.map((value) => toDb(value / total));
}

function frameLevelsDb(samples: Float64Array, frameSamples: number): number[] {
  const levels: number[] = [];
  for (let start = 0; start + frameSamples <= samples.length; start += frameSamples) {
    levels.push(toDb(rms(samples.subarray(start, start + frameSamples)) ** 2));
  }
  return levels;
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const referencePath = args.get("reference");
  const candidatePath = args.get("candidate");
  if (!referencePath || !candidatePath) {
    throw new Error(
      "Usage: compare-wav-bands --reference ref.wav --candidate cand.wav [--rate 10000] [--band-hz 500] [--frame-ms 20] [--max-lag-ms 150]",
    );
  }
  const rate = Number(args.get("rate") ?? 10000);
  const bandHz = Number(args.get("band-hz") ?? 500);
  const frameMs = Number(args.get("frame-ms") ?? 20);
  const maxLagMs = Number(args.get("max-lag-ms") ?? 150);

  const referenceWav = readWav(referencePath);
  const candidateWav = readWav(candidatePath);
  const referenceFull = resample(referenceWav.samples, referenceWav.sampleRate, rate);
  const candidateFull = resample(candidateWav.samples, candidateWav.sampleRate, rate);

  const envelopeWindow = Math.max(1, Math.round(rate * 0.005));
  const lag = estimateLag(
    envelope(referenceFull, envelopeWindow),
    envelope(candidateFull, envelopeWindow),
    Math.round((maxLagMs / 1000) * rate),
  );
  const aligned = alignByLag(referenceFull, candidateFull, lag);
  const reference = aligned.reference;
  const candidate = aligned.candidate;

  const referenceRms = rms(reference);
  const candidateRms = rms(candidate);

  const fftSize = 512;
  const referenceBands = bandFractionsDb(averagedPowerSpectrum(reference, fftSize), rate, bandHz);
  const candidateBands = bandFractionsDb(averagedPowerSpectrum(candidate, fftSize), rate, bandHz);

  const frameSamples = Math.max(1, Math.round((frameMs / 1000) * rate));
  const referenceLevels = frameLevelsDb(reference, frameSamples);
  const candidateLevels = frameLevelsDb(candidate, frameSamples);
  // Frames below this floor relative to each signal's own peak frame are
  // silence; their dB values are dominated by quantization, so exclude them.
  const floorDb = 40;
  const referencePeak = Math.max(...referenceLevels);
  const candidatePeak = Math.max(...candidateLevels);
  const referenceActive: number[] = [];
  const candidateActive: number[] = [];
  const frameErrors: { timeSec: number; deltaDb: number }[] = [];
  for (let i = 0; i < referenceLevels.length; i += 1) {
    const r = referenceLevels[i] - referencePeak;
    const c = candidateLevels[i] - candidatePeak;
    if (r < -floorDb && c < -floorDb) continue;
    const rClamped = Math.max(r, -floorDb);
    const cClamped = Math.max(c, -floorDb);
    referenceActive.push(rClamped);
    candidateActive.push(cClamped);
    frameErrors.push({ timeSec: (i * frameSamples) / rate, deltaDb: cClamped - rClamped });
  }
  const meanAbsFrameError =
    frameErrors.reduce((sum, frame) => sum + Math.abs(frame.deltaDb), 0) /
    Math.max(1, frameErrors.length);
  const worstFrames = [...frameErrors]
    .sort((a, b) => Math.abs(b.deltaDb) - Math.abs(a.deltaDb))
    .slice(0, 8)
    .sort((a, b) => a.timeSec - b.timeSec);

  const stoiResult = stoi(reference, candidate, rate);

  const report = {
    reference: { path: referencePath, sampleRate: referenceWav.sampleRate },
    candidate: { path: candidatePath, sampleRate: candidateWav.sampleRate },
    comparisonRate: rate,
    lagMs: (lag / rate) * 1000,
    alignedSeconds: reference.length / rate,
    referenceRmsDbfs: toDb(referenceRms ** 2),
    candidateRmsDbfs: toDb(candidateRms ** 2),
    referencePeak: reference.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0),
    candidatePeak: candidate.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0),
    levelGapDb: toDb((candidateRms / referenceRms) ** 2),
    waveformCorrelation: correlation(reference, candidate),
    stoi: stoiResult.score,
    frameLevel: {
      frameMs,
      activeFrames: frameErrors.length,
      correlation: correlation(
        Float64Array.from(referenceActive),
        Float64Array.from(candidateActive),
      ),
      meanAbsErrorDb: meanAbsFrameError,
      worstFrames,
    },
    bands: referenceBands.map((referenceDb, index) => ({
      lowHz: index * bandHz,
      highHz: Math.min((index + 1) * bandHz, rate / 2),
      referenceDb,
      candidateDb: candidateBands[index],
      deltaDb: candidateBands[index] - referenceDb,
    })),
  };
  console.log(
    JSON.stringify(
      report,
      (_key, value) => (typeof value === "number" ? Number(value.toFixed(3)) : value),
      2,
    ),
  );
}

main();
