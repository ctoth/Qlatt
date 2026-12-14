#!/usr/bin/env node

/**
 * compare-klsyn88.ts
 * ==================
 * Reproducible end-to-end comparison: Qlatt klsyn88 backend vs the klsyn88
 * reference oracle, fed the SAME control targets.
 *
 * Pipeline:
 *   1. Render Qlatt klsyn88 -> tmp/qlatt-klsyn88.wav + tmp/klsyn-track.json
 *      (must be done first; this script assumes the track JSON exists, or pass
 *       --render to run it here).
 *   2. framesToDoc(track) -> tmp/klsyn-oracle/<name>.doc
 *   3. klsyn-oracle.exe -b <name> -> tmp/klsyn-oracle/<name>.wav
 *   4. Measure both wavs (peak/RMS dBFS from raw samples) and print a table.
 *
 * Usage:
 *   node --loader ts-node/esm/transpile-only --experimental-specifier-resolution=node \
 *     scripts/oracle/compare-klsyn88.ts --track tmp/klsyn-track.json --name sheseesadog
 *
 * Caveat: this measures peak/RMS directly from wav samples (sample-accurate,
 * rate-agnostic). For F0/formant/HNR/intensity use `npm run measure -- <wav>`.
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { framesToDoc, type QlattTrackPayload } from "./klatt-frames-to-doc";
import { readWav } from "./wav";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ORACLE_EXE = path.join(HERE, "klsyn88-c", "klsyn-oracle.exe");

interface LevelStats {
  peak: number;
  peakDbfs: number;
  rms: number;
  rmsDbfs: number;
}

function levelStats(filePath: string): LevelStats {
  const wav = readWav(filePath);
  let peak = 0;
  let sumSq = 0;
  for (const s of wav.samples) {
    const a = Math.abs(s);
    if (a > peak) peak = a;
    sumSq += s * s;
  }
  const rms = Math.sqrt(sumSq / wav.samples.length);
  const toDb = (x: number): number => (x > 0 ? 20 * Math.log10(x) : Number.NEGATIVE_INFINITY);
  // readWav normalizes 16-bit to [-1, 1], so dBFS is relative to full scale.
  return { peak, peakDbfs: toDb(peak), rms, rmsDbfs: toDb(rms) };
}

function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const next = argv[i + 1];
    if (next != null && !next.startsWith("--")) {
      out[a.slice(2)] = next;
      i += 1;
    } else {
      out[a.slice(2)] = "true";
    }
  }
  return out;
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const trackPath = args["track"] ?? "tmp/klsyn-track.json";
  const name = args["name"] ?? "sheseesadog";
  const qlattWav = args["qlatt-wav"] ?? "tmp/qlatt-klsyn88.wav";
  const outDir = args["out-dir"] ?? "tmp/klsyn-oracle";

  fs.mkdirSync(outDir, { recursive: true });

  // 2. Convert track -> .doc
  const payload = JSON.parse(fs.readFileSync(trackPath, "utf8")) as QlattTrackPayload;
  const doc = framesToDoc(payload, { name });
  const docPath = path.join(outDir, `${name}.doc`);
  fs.writeFileSync(docPath, doc, "utf8");
  console.error(`[1/3] wrote ${docPath}`);

  // 3. Run oracle. It writes <name>.wav next to <name>.doc; runs in outDir.
  execFileSync(path.resolve(ORACLE_EXE), ["-b", name], {
    cwd: path.resolve(outDir),
    stdio: "ignore",
  });
  const oracleWav = path.join(outDir, `${name}.wav`);
  if (!fs.existsSync(oracleWav)) {
    throw new Error(`E_ORACLE: oracle did not produce ${oracleWav}`);
  }
  console.error(`[2/3] oracle rendered ${oracleWav}`);

  // 4. Measure
  const q = levelStats(qlattWav);
  const o = levelStats(oracleWav);
  const peakGap = o.peakDbfs - q.peakDbfs;
  const rmsGap = o.rmsDbfs - q.rmsDbfs;

  console.error("[3/3] level comparison (raw wav samples, dBFS):");
  const row = (label: string, s: LevelStats): string =>
    `  ${label.padEnd(16)} peak ${s.peakDbfs.toFixed(2)} dBFS   rms ${s.rmsDbfs.toFixed(2)} dBFS`;
  console.error(row("Qlatt klsyn88", q));
  console.error(row("Oracle klsyn88", o));
  console.error(
    `  GAP (oracle - qlatt):  peak ${peakGap >= 0 ? "+" : ""}${peakGap.toFixed(2)} dB   ` +
      `rms ${rmsGap >= 0 ? "+" : ""}${rmsGap.toFixed(2)} dB`,
  );
}

main();
