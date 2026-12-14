#!/usr/bin/env node

/**
 * run-klatt80-oracle.ts
 * =====================
 * Drive the ORIGINAL Klatt 1980 FORTRAN reference (handsy.exe) on a Qlatt
 * klatt80-baseline track and emit a measurable WAV.
 *
 * Pipeline:
 *   1. Read the Qlatt klatt80 render payload (tmp/klatt80-track.json).
 *   2. Split into <=985 ms windows (handsy WSIZE=10050 core-array limit at
 *      SR=10000). Each window -> a PARAM.DOC via framesToParamDoc().
 *   3. For each window: copy handsy.exe + PARAM.DOC into a throwaway temp dir
 *      (handsy REWRITES PARAM.DOC on save, so we must not run in the source
 *      tree), run `handsy.exe` with stdin "Q\nQ\n", read WAVE.RAW.
 *   4. Concatenate window raws and wrap as a 16-bit mono WAV at SR=10000.
 *
 * We NEVER modify anything under C:\Users\Q\src\klatt80. We copy the prebuilt
 * handsy.exe out and run it in os.tmpdir().
 *
 * handsy stdin protocol (HANDSY.FOR):
 *   prompt "PRINT AND/OR CHANGE CONFIGURATION (Y,Q):" -> "Q" (skip edits)
 *   prompt "NAME OF PARAMETER TRACK TO BE MODIFIED (QUIT=\"Q\"):" -> "Q" (synth)
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  framesToParamDoc,
  type QlattTrackPayload,
  readFrames,
} from "./klatt-frames-to-paramdoc.js";

const KLATT80_DIR = "C:\\Users\\Q\\src\\klatt80";
// The prebuilt C:\Users\Q\src\klatt80\handsy.exe depends on gfortran runtime
// DLLs that are absent here (STATUS_ENTRYPOINT_NOT_FOUND). We rebuild a
// STATICALLY-linked handsy.exe from the (unmodified) sources into a build dir
// outside the source tree, then run THAT. We never write under KLATT80_DIR.
const BUILD_DIR = path.join(os.tmpdir(), "klatt80-oracle-build");
const HANDSY_EXE = path.join(BUILD_DIR, "handsy.exe");

const FOR_SOURCES = ["HANDSY.FOR", "COEWAV.FOR", "GETAMP.FOR", "PARCOE.FOR", "SETABC.FOR"];

/** Build a self-contained static handsy.exe from the unmodified FORTRAN. */
function ensureHandsy(): void {
  if (fs.existsSync(HANDSY_EXE)) return;
  fs.mkdirSync(BUILD_DIR, { recursive: true });
  for (const f of FOR_SOURCES) {
    fs.copyFileSync(path.join(KLATT80_DIR, f), path.join(BUILD_DIR, f));
  }
  const flags = [
    "-g",
    "-O",
    "-fimplicit-none",
    "-fbounds-check",
    "-std=legacy",
    "-ffixed-line-length-none",
    "-fallow-argument-mismatch",
    "-static",
    "-static-libgfortran",
    "-static-libgcc",
  ];
  execFileSync("gfortran", [...flags, ...FOR_SOURCES, "-o", "handsy.exe"], {
    cwd: BUILD_DIR,
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (!fs.existsSync(HANDSY_EXE)) {
    throw new Error(`E_BUILD: gfortran did not produce ${HANDSY_EXE}`);
  }
}

interface RunOptions {
  inPath: string;
  outWav: string;
  sampleRate: number;
  nws: number;
}

/** Run handsy once in a throwaway dir on a single PARAM.DOC; return WAVE.RAW. */
function runHandsyChunk(paramDoc: string): Buffer {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "klatt80-oracle-"));
  try {
    fs.copyFileSync(HANDSY_EXE, path.join(work, "handsy.exe"));
    fs.writeFileSync(path.join(work, "PARAM.DOC"), paramDoc, "utf8");
    // handsy expects two "Q" answers on stdin; it reads PARAM.DOC from CWD.
    execFileSync(path.join(work, "handsy.exe"), [], {
      cwd: work,
      input: "Q\nQ\n",
      stdio: ["pipe", "pipe", "pipe"],
    });
    const rawPath = path.join(work, "WAVE.RAW");
    if (!fs.existsSync(rawPath)) {
      throw new Error(`E_NO_WAVE: handsy produced no WAVE.RAW in ${work}`);
    }
    return fs.readFileSync(rawPath);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/** Wrap raw 16-bit signed LE mono PCM as a WAV (44-byte RIFF header). */
function rawToWav(pcm: Buffer, sampleRate: number): Buffer {
  const header = Buffer.alloc(44);
  const dataSize = pcm.length;
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16); // fmt chunk size
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28); // byte rate (mono, 2 bytes/sample)
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits/sample
  header.write("data", 36, "ascii");
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, pcm]);
}

function run(opts: RunOptions): void {
  ensureHandsy();
  const payload = JSON.parse(fs.readFileSync(opts.inPath, "utf8")) as QlattTrackPayload;
  const frames = readFrames(payload);
  const lastEventMs = frames[frames.length - 1].time * 1000;

  const denom = Math.floor(opts.sampleRate / 10);
  const deltaMs = Math.floor((opts.nws * 100) / denom);
  const maxDurMs = Math.floor((10050 / opts.nws) * deltaMs) - 20;
  // Use a safe chunk a touch under MAXDUR, aligned to the DELTAT grid.
  const chunkMs = Math.floor((maxDurMs - deltaMs) / deltaMs) * deltaMs;

  const pcmChunks: Buffer[] = [];
  let startMs = 0;
  let chunkNo = 0;
  while (startMs < lastEventMs) {
    const endMs = Math.min(startMs + chunkMs, Math.ceil(lastEventMs));
    const { text, uttDurMs, nrows } = framesToParamDoc(payload, {
      startMs,
      endMs,
      sampleRate: opts.sampleRate,
      nws: opts.nws,
    });
    const raw = runHandsyChunk(text);
    // handsy renders UTTDUR+20 ms then 20 ms of decay tail; trim the trailing
    // 20 ms decay on every chunk except the last so joins stay seamless.
    const isLast = endMs >= Math.ceil(lastEventMs);
    const usefulSamples = isLast ? raw.length / 2 : Math.round((uttDurMs / 1000) * opts.sampleRate);
    const usefulBytes = Math.min(raw.length, usefulSamples * 2);
    pcmChunks.push(raw.subarray(0, usefulBytes));
    process.stderr.write(
      `chunk ${chunkNo}: [${startMs}..${endMs}]ms UTTDUR=${uttDurMs} ` +
        `rows=${nrows} rawSamples=${raw.length / 2} kept=${usefulBytes / 2}\n`,
    );
    startMs = endMs;
    chunkNo += 1;
  }

  const pcm = Buffer.concat(pcmChunks);
  const wav = rawToWav(pcm, opts.sampleRate);
  fs.mkdirSync(path.dirname(path.resolve(opts.outWav)), { recursive: true });
  fs.writeFileSync(opts.outWav, wav);
  process.stderr.write(
    `wrote ${opts.outWav}: ${pcm.length / 2} samples @ ${opts.sampleRate} Hz ` +
      `(${(pcm.length / 2 / opts.sampleRate).toFixed(3)} s), ${chunkNo} chunk(s)\n`,
  );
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

const isMain =
  process.argv[1] != null && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  run({
    inPath: args["in"] ?? "tmp/klatt80-track.json",
    outWav: args["out"] ?? "tmp/klatt80-oracle/sheseesadog.wav",
    sampleRate: args["sr"] != null ? Number(args["sr"]) : 10000,
    nws: args["nws"] != null ? Number(args["nws"]) : 50,
  });
}
