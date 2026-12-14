// Verify the per-phoneme TL data path (inventory -> frame TL -> tilt-filter)
// produces a monotone high-frequency rolloff, isolating ONE vowel by sweeping
// its inventory TL value and rendering the same word each time. This exercises
// the exact mechanism chunk tilt-b adds (per-phoneme TL in inventory.yaml),
// replicating tilt-a's sustained-vowel monotonicity result through the
// per-phoneme data path rather than a base_params bump.
//
// Non-destructive: backs up inventory.yaml, edits the AA0/AA1 TL line, renders,
// restores the original on exit (and on error).

import { execSync } from "node:child_process";
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";

const INV = "public/rules/frontends/dectalk-english/inventory.yaml";
const BAK = "tmp-tilt-b/inventory.sweep-bak.yaml";
const PHRASE = "calm"; // K K_REL AA M — contains the AA vowel we sweep
const SWEEP = [0, 7, 14, 31]; // dB tilt to test
const original = readFileSync(INV, "utf8");
copyFileSync(INV, BAK);

function renderHF(tag) {
  const json = `tmp-tilt-b/sweep_${tag}.json`;
  const wav = `tmp-tilt-b/sweep_${tag}.wav`;
  execSync(
    `node --loader ts-node/esm/transpile-only --experimental-specifier-resolution=node ` +
      `scripts/render-phrase.ts --phrase "${PHRASE}" --frontend-id dectalk-english ` +
      `--experiment-id dectalk-english --host node --compare-golden 0 ` +
      `--out-wav ${wav} --out-json ${json}`,
    { stdio: "ignore" },
  );
  const d = JSON.parse(readFileSync(json, "utf8"));
  const sr = d.sampleRate || 22050;
  // Measure ONLY the AA vowel window (from the track dump of "calm": AA spans
  // ~0.107..0.22s) so the K burst frication and M don't swamp the source tilt.
  const all = d.samples || [];
  const i0 = Math.floor(0.115 * sr),
    i1 = Math.floor(0.21 * sr);
  const s = all.slice(i0, i1);
  const rc = 1 / (2 * Math.PI * 3000),
    dt = 1 / sr,
    a = rc / (rc + dt);
  let pin = s[0] ?? 0,
    pout = 0,
    hp = 0,
    tot = 0,
    nan = 0;
  for (let i = 1; i < s.length; i++) {
    const x = s[i];
    if (!Number.isFinite(x)) nan++;
    const y = a * (pout + x - pin);
    hp += y * y;
    tot += x * x;
    pin = x;
    pout = y;
  }
  return { hpFrac: tot > 0 ? hp / tot : 0, absHp: hp, nan, samples: s.length };
}

try {
  const results = [];
  for (const tl of SWEEP) {
    // set every "AA0:"/"AA1:" block's TL line to tl (the vowel /ah/ maps to AA*)
    const txt = original.replace(/( {2}AA[01]:\n {4}TL: )\d+/g, `$1${tl}`);
    if (txt === original && tl !== 0) {
      throw new Error("TL line for AA0/AA1 not found/replaced — aborting");
    }
    writeFileSync(INV, txt);
    const r = renderHF(`tl${tl}`);
    results.push({ tl, ...r });
  }
  console.log("phrase:", PHRASE, "(maps to AA vowel). Sweeping inventory TL:");
  console.log("  TL   samples  NaN   >3kHz energy frac   abs>3kHz");
  for (const r of results) {
    console.log(
      "  " + String(r.tl).padStart(2),
      String(r.samples).padStart(8),
      String(r.nan).padStart(4),
      "   " + r.hpFrac.toFixed(6).padStart(10),
      "   " + r.absHp.toFixed(2).padStart(12),
    );
  }
  // monotonicity check on absolute >3kHz energy
  let mono = true;
  for (let i = 1; i < results.length; i++) {
    if (results[i].absHp > results[i - 1].absHp + 1e-9) mono = false;
  }
  console.log("\nmonotone non-increasing abs>3kHz as TL rises:", mono ? "YES" : "NO");
} finally {
  copyFileSync(BAK, INV);
  console.log("inventory.yaml restored from backup.");
}
