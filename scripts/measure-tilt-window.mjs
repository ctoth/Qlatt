// Measure the spectral effect of source tilt on a single vowel WINDOW only,
// isolating it from surrounding bursts/consonants. Compares two render JSONs
// (same phrase, different per-phoneme TL on the vowel) over a time window and
// reports band energy above a cutoff via DFT (Goertzel-free naive band sum) plus
// spectral centroid. DECtalk source tilt is a lowpass: higher TL => lower HF
// band energy and lower centroid within the voiced vowel.
//
// Usage: node scripts/measure-tilt-window.mjs <lowTL.json> <highTL.json> \
//          <winStartSec> <winEndSec> <cutoffHz>
import { readFileSync } from "node:fs";

const [, , fa, fb, ws, we, cut] = process.argv;
const winStart = Number(ws ?? 0.115),
  winEnd = Number(we ?? 0.21),
  cutoff = Number(cut ?? 1500);

function load(f) {
  const d = JSON.parse(readFileSync(f, "utf8"));
  return { s: d.samples || [], sr: d.sampleRate || 22050 };
}

// naive real DFT magnitude spectrum over the window, then band stats.
function analyze(samples, sr) {
  const i0 = Math.floor(winStart * sr),
    i1 = Math.floor(winEnd * sr);
  const win = samples.slice(i0, i1);
  const N = win.length;
  // Hann window to reduce edge leakage.
  const w = win.map((x, n) => x * (0.5 - 0.5 * Math.cos((2 * Math.PI * n) / (N - 1))));
  // analyze up to Nyquist in coarse bins (every ~50 Hz) — enough for band ratio.
  const binHz = 50;
  const nyq = sr / 2;
  let bandAbove = 0,
    totalE = 0,
    centNum = 0,
    centDen = 0,
    nan = 0;
  for (let f = binHz; f < nyq; f += binHz) {
    let re = 0,
      im = 0;
    const k = (2 * Math.PI * f) / sr;
    for (let n = 0; n < N; n++) {
      re += w[n] * Math.cos(k * n);
      im -= w[n] * Math.sin(k * n);
    }
    const mag2 = re * re + im * im;
    if (!Number.isFinite(mag2)) {
      nan++;
      continue;
    }
    totalE += mag2;
    centNum += f * mag2;
    centDen += mag2;
    if (f >= cutoff) bandAbove += mag2;
  }
  return {
    samples: N,
    nan,
    fracAbove: totalE > 0 ? bandAbove / totalE : 0,
    absAbove: bandAbove,
    centroidHz: centDen > 0 ? centNum / centDen : 0,
  };
}

const A = load(fa),
  B = load(fb);
const ra = analyze(A.s, A.sr),
  rb = analyze(B.s, B.sr);
const fmt = (r) =>
  `frac>${cutoff}Hz=${r.fracAbove.toFixed(5)} abs>${cutoff}=${r.absAbove.toExponential(3)} centroid=${r.centroidHz.toFixed(1)}Hz (N=${r.samples}, NaN=${r.nan})`;
console.log(`window ${winStart}-${winEnd}s, cutoff ${cutoff}Hz`);
console.log("low-TL  :", fa, "\n          ", fmt(ra));
console.log("high-TL :", fb, "\n          ", fmt(rb));
const dir =
  rb.fracAbove < ra.fracAbove && rb.centroidHz < ra.centroidHz
    ? "DECtalk direction (more tilt -> less HF, lower centroid)"
    : rb.fracAbove < ra.fracAbove
      ? "frac down (HF reduced) but centroid not lower"
      : "NOT in tilt direction";
console.log("verdict :", dir);
