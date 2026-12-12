#!/usr/bin/env node

/**
 * measure-frame-gate-time.ts
 * ==========================
 * Per-phrase time of the dectalk-english frontend on the frame gate's
 * phrases: every entry of every corpus in DECTALK_FRAME_CORPUS_FILES, spoken
 * as test/dectalk-frame-gate*.test.ts speaks it (the corpus's voice and
 * transition, the entry's rate), once each after one warm-up pass over the
 * first ten phrases. Prints one JSON line: phrases, total, mean and median
 * milliseconds per phrase, and process CPU milliseconds per phrase.
 *
 * Usage:
 *   node --no-warnings --loader ts-node/esm/transpile-only \
 *     --experimental-specifier-resolution=node scripts/measure-frame-gate-time.ts [--label <text>]
 *
 * Copied into an exported older tree, it times that tree's sources: compare
 * two trees by running it in each in alternating rounds.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { textToKlattTrackDetailed } from "../src/tts-frontend";
import { DECTALK_FRAME_CORPUS_FILES } from "./oracle/allophones";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/** The frame gate's reference rate (scripts/oracle/frame-gate.ts). */
const REFERENCE_WPM = 180;

type Entry = { id: string; text: string; rate?: number };
type Corpus = { defaults?: { voiceId?: string; transitionMs?: number }; entries: Entry[] };

const labelAt = process.argv.indexOf("--label");
const label = labelAt >= 0 ? process.argv[labelAt + 1] : repoRoot;

const phrases: (() => void)[] = [];
for (const fileName of DECTALK_FRAME_CORPUS_FILES) {
  const corpus = JSON.parse(
    fs.readFileSync(path.join(repoRoot, "test", "oracle-corpora", fileName), "utf8"),
  ) as Corpus;
  for (const entry of corpus.entries) {
    phrases.push(() => {
      textToKlattTrackDetailed(entry.text, undefined, corpus.defaults?.transitionMs ?? 30, {
        frontendId: "dectalk-english",
        ...(corpus.defaults?.voiceId ? { speaker: corpus.defaults.voiceId } : {}),
        ...(entry.rate === undefined ? {} : { rate: entry.rate / REFERENCE_WPM }),
      });
    });
  }
}

for (const phrase of phrases.slice(0, 10)) phrase();

const times: number[] = [];
// Process CPU time as well: it is less moved than wall-clock time by other
// work on the machine.
const cpuStart = process.cpuUsage();
for (const phrase of phrases) {
  const start = performance.now();
  phrase();
  times.push(performance.now() - start);
}
const cpu = process.cpuUsage(cpuStart);
const cpuMs = (cpu.user + cpu.system) / 1000;
const total = times.reduce((sum, time) => sum + time, 0);
const sorted = [...times].sort((a, b) => a - b);
const median =
  sorted.length % 2 === 1
    ? (sorted[(sorted.length - 1) / 2] as number)
    : ((sorted[sorted.length / 2 - 1] as number) + (sorted[sorted.length / 2] as number)) / 2;
console.log(
  JSON.stringify({
    label,
    phrases: times.length,
    total_ms: Math.round(total),
    mean_ms: Number((total / times.length).toFixed(1)),
    median_ms: Number(median.toFixed(1)),
    cpu_ms_per_phrase: Number((cpuMs / times.length).toFixed(1)),
  }),
);
