// Spectral centroid + low/high band energy of a rendered phrase JSON.
// A one-pole lowpass (TILT) lowers the spectral centroid and the
// high/low band-energy ratio. These are level-independent shape measures,
// robust to the output compressor renormalizing overall gain.
//
// Usage: node spectral-stats.mjs <render.json> [splitHz]
import fs from "node:fs";

const file = process.argv[2];
const splitHz = Number(process.argv[3] ?? 2000);
const j = JSON.parse(fs.readFileSync(file, "utf8"));
const samples = j.samples;
const sr = j.sampleRate;

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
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

let n = 1;
while (n < samples.length) n <<= 1;
const re = new Float64Array(n), im = new Float64Array(n);
for (let i = 0; i < samples.length; i++) re[i] = samples[i];
fft(re, im);

const binHz = sr / n;
let num = 0, den = 0, low = 0, high = 0;
for (let k = 1; k < n / 2; k++) {
  const f = k * binHz;
  const mag = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
  num += f * mag;
  den += mag;
  if (f < splitHz) low += mag; else high += mag;
}
console.log(JSON.stringify({
  file, splitHz,
  spectralCentroidHz: num / den,
  highOverLow: high / low,
}, null, 2));
