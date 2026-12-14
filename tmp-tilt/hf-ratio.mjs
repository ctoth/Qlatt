// Compute high-frequency energy ratio of a rendered phrase JSON.
// TILT is a one-pole lowpass on the source, so as TL rises, energy above a
// cutoff should DROP relative to total. Non-visual, quantified evidence.
//
// Usage: node hf-ratio.mjs <render.json> [cutoffHz]
import fs from "node:fs";

const file = process.argv[2];
const cutoffHz = Number(process.argv[3] ?? 3000);
const j = JSON.parse(fs.readFileSync(file, "utf8"));
const samples = j.samples;
const sr = j.sampleRate;

// Naive DFT over a windowed mid-segment is too slow for 30k samples; use a
// power-of-two FFT (Cooley-Tukey) on the whole signal zero-padded.
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cwr = 1, cwi = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k];
        const vr = re[i + k + len / 2] * cwr - im[i + k + len / 2] * cwi;
        const vi = re[i + k + len / 2] * cwi + im[i + k + len / 2] * cwr;
        re[i + k] = ur + vr; im[i + k] = ui + vi;
        re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        const ncwr = cwr * wr - cwi * wi;
        cwi = cwr * wi + cwi * wr; cwr = ncwr;
      }
    }
  }
}

// next pow2 >= len
let n = 1;
while (n < samples.length) n <<= 1;
const re = new Float64Array(n), im = new Float64Array(n);
for (let i = 0; i < samples.length; i++) re[i] = samples[i];
fft(re, im);

let total = 0, hf = 0;
const binHz = sr / n;
for (let k = 1; k < n / 2; k++) {
  const mag2 = re[k] * re[k] + im[k] * im[k];
  total += mag2;
  if (k * binHz >= cutoffHz) hf += mag2;
}
const ratio = hf / total;
console.log(JSON.stringify({ file, cutoffHz, hfEnergyRatio: ratio, totalEnergy: total }, null, 2));
