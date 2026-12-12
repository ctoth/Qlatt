// HF band-energy analyzer for beauty-synth verification.
// Reads a 16-bit PCM mono WAV, computes a Welch-averaged power spectrum
// (Hann window, 4096-pt, 50% overlap), and reports band energy in dB so the
// >5 kHz "air" band can be compared against a baseline render.
// Usage: node scripts/measure/hf-band-energy.mjs <wav> [<wav2> ...]
import { readFileSync } from "node:fs";

function readWav(path) {
  const buf = readFileSync(path);
  // minimal WAV parse: find 'fmt ' and 'data' chunks
  let sampleRate = 0,
    bits = 16,
    channels = 1,
    dataOff = 0,
    dataLen = 0;
  let p = 12;
  while (p + 8 <= buf.length) {
    const id = buf.toString("ascii", p, p + 4);
    const sz = buf.readUInt32LE(p + 4);
    if (id === "fmt ") {
      channels = buf.readUInt16LE(p + 10);
      sampleRate = buf.readUInt32LE(p + 12);
      bits = buf.readUInt16LE(p + 22);
    } else if (id === "data") {
      dataOff = p + 8;
      dataLen = sz;
      break;
    }
    p += 8 + sz + (sz & 1);
  }
  const n = Math.floor(dataLen / (bits / 8) / channels);
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const off = dataOff + i * channels * (bits / 8);
    x[i] = bits === 16 ? buf.readInt16LE(off) / 32768 : buf.readFloatLE(off);
  }
  return { x, sampleRate };
}

// iterative radix-2 FFT (in-place), re/im arrays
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
    const wr = Math.cos(ang),
      wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1,
        ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k,
          b = i + k + len / 2;
        const tr = re[b] * cr - im[b] * ci,
          ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
}

function welch(x, sr, N = 4096) {
  const hop = N / 2;
  const win = new Float64Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
  const psd = new Float64Array(N / 2);
  let frames = 0;
  for (let start = 0; start + N <= x.length; start += hop) {
    const re = new Float64Array(N),
      im = new Float64Array(N);
    // only analyze frames with meaningful energy (skip silence)
    let e = 0;
    for (let i = 0; i < N; i++) {
      e += x[start + i] * x[start + i];
    }
    if (e / N < 1e-7) continue;
    for (let i = 0; i < N; i++) re[i] = x[start + i] * win[i];
    fft(re, im);
    for (let k = 0; k < N / 2; k++) psd[k] += re[k] * re[k] + im[k] * im[k];
    frames++;
  }
  if (frames === 0) frames = 1;
  for (let k = 0; k < N / 2; k++) psd[k] /= frames;
  return { psd, N, sr, frames };
}

function bandDb(psd, N, sr, lo, hi) {
  const k0 = Math.max(1, Math.floor((lo / sr) * N));
  const k1 = Math.min(N / 2 - 1, Math.ceil((hi / sr) * N));
  let s = 0;
  for (let k = k0; k <= k1; k++) s += psd[k];
  return s <= 0 ? -Infinity : 10 * Math.log10(s);
}

const bands = [
  ["0-1k", 0, 1000],
  ["1-2k", 1000, 2000],
  ["2-5k", 2000, 5000],
  ["5-7k", 5000, 7000],
  ["7-11k(natural)", 7000, 10900],
  ["11-16k", 11000, 16000],
  ["16-22k", 16000, 22000],
];

for (const path of process.argv.slice(2)) {
  const { x, sampleRate } = readWav(path);
  const { psd, N, sr, frames } = welch(x, sampleRate);
  let peak = 0;
  for (const v of x) if (Math.abs(v) > peak) peak = Math.abs(v);
  const total = bandDb(psd, N, sr, 0, sr / 2);
  console.log(`\n=== ${path}`);
  console.log(
    `sr=${sampleRate} samples=${x.length} voicedFrames=${frames} peak=${peak.toFixed(4)} totalDb=${total.toFixed(1)}`,
  );
  for (const [name, lo, hi] of bands) {
    const db = bandDb(psd, N, sr, lo, hi);
    const rel = db - total;
    console.log(
      `  ${name.padEnd(16)} ${db === -Infinity ? "  -inf" : db.toFixed(1).padStart(7)} dB   rel ${rel === -Infinity ? "-inf" : rel.toFixed(1).padStart(6)} dB`,
    );
  }
}
