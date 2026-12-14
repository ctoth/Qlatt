#!/usr/bin/env node
/**
 * klatt-frames-to-paramdoc.ts
 * ===========================
 * Bridge: convert a Qlatt "klatt80-baseline" backend render (event-based Klatt
 * frames) into a Klatt 1980 `PARAM.DOC` parameter file consumable by the
 * ORIGINAL FORTRAN reference oracle (handsy.exe, C:\Users\Q\src\klatt80).
 *
 * WHY THIS EXISTS
 * ---------------
 * Qlatt's klatt80-baseline peaks ~14 dB LOUDER than its klsyn88 backend on the
 * same phrase. klsyn88 was already proven faithful to the real klsyn88. The open
 * question: is klatt80-baseline ALSO faithful (i.e. Klatt 1980 is just a louder
 * engine), or is it the loud OUTLIER (a gain bug)? To answer, we feed the same
 * per-frame control targets into the REAL Klatt 1980 FORTRAN and measure its
 * output level.
 *
 * WHY handsy (FORTRAN) AND NOT THE chdh TS PORT
 * ---------------------------------------------
 * handsy IS Klatt 1980, byte-for-byte the same DSP and the same dB conventions
 * as Qlatt's klatt80-baseline (which is also literally Klatt 1980). For a
 * LOUDNESS comparison the dB conventions must match natively, so we pass AV/AF/
 * A1.. dB values STRAIGHT THROUGH — no conversion, no scaling. Inventing a
 * conversion here would manufacture a confidently-wrong loudness number.
 *
 * THE PARAM.DOC FORMAT (reverse-engineered from C:\Users\Q\src\klatt80\HANDSY.FOR
 * label 1060 read + label 2600 write, verified against docs/PARAM.DOC bytes):
 *
 *   1. CONFIG BLOCK: 13 lines, FORTRAN FORMAT (1X,3(A5,A3,I2,I5)).
 *      Per line: 1 leading space, then 3 groups of
 *        [A5 dummy=5 spaces][A3 name][I2 varpar flag][I5 default value].
 *      The 39 params are laid out COLUMN-MAJOR: line M (M=1..13) carries params
 *      at indices M, M+13, M+26 in the canonical NAMES order. varpar flag:
 *        0 = constant, 1 = variable (its column appears in the varied table),
 *        2 = "actually varied" (handsy upgrades 1->2 internally). We emit 1 for
 *        every param we put in the varied table, 0 otherwise. The config block
 *        READ at label 1060 OVERRIDES handsy's compiled-in VARPAR defaults, so
 *        WE fully control which params vary.
 *   2. UTTDUR line: FORMAT (1X,I5) — utterance length in ms.
 *   3. "Varied Parameters" header: FORMAT ('     ',26A5) — 5 spaces then each
 *      varied param name right-justified in A5. handsy collects varied params by
 *      scanning NAMES in order keeping VARPAR!=0 (label 1740 NVAR loop), so OUR
 *      header column order MUST equal NAMES order filtered to the varied set.
 *   4. DATA ROWS: FORMAT (I5,26I5) — time(ms) then each varied value, one row
 *      every DELTAT ms. handsy reads UTTDUR/DELTAT rows (label 2048).
 *
 * TIMING (label 1740): NSAMP=NWS, DENOM=SR/10, DELTAT=(NSAMP*100)/DENOM.
 *   With SR=10000, NWS=50 -> DELTAT = (50*100)/1000 = 5 ms/frame.
 *
 * CORE-ARRAY LIMIT (HANDSY.FOR WSIZE=10050): the waveform array holds 10050
 * samples total, so MAXDUR = (WSIZE/NSAMP)*DELTAT - 20 = 985 ms at SR=10000.
 * The phrase "she sees a dog" spans ~1459 ms, EXCEEDING this. We therefore
 * support a [startMs,endMs] window so a long phrase can be rendered in chunks
 * (<=985 ms each) and the raw outputs concatenated by the runner. Each chunk is
 * a self-contained utterance starting at t=0 (resonator state resets per run),
 * which introduces a small boundary transient at chunk joins — acceptable for a
 * peak/RMS loudness measurement and flagged in the report.
 *
 * MAPPING (Qlatt frame field -> Klatt 1980 param), all rounded to int and
 * clamped to handsy's MINVAL/MAXVAL (HANDSY.FOR DATA statements):
 *   AV<-AV  AF<-AF  AH<-AH  AVS<-AVS  F0<-F0
 *   F1<-F1  F2<-F2  F3<-F3  F4<-F4
 *   AN<-AN  A1<-A1  A2<-A2  A3<-A3  A4<-A4  A5<-A5  A6<-A6  AB<-AB
 *   B1<-B1  B2<-B2  B3<-B3  B4<-B4  B5<-B5
 *   SW<-SW  FGP<-FGP  BGP<-BGP  FGZ<-FGZ  BGZ<-BGZ  BGS<-BGS
 *   F5<-F5  G0<-GO  NFC<-NFC
 * Params Qlatt does not carry (FNZ, F6, B6, FNP, BNP, BNZ, SR, NWS) keep the
 * template defaults below as CONSTANTS.
 *
 * CONVENTION NOTE: dB values pass straight through (same engine). AVS<-AVS: Qlatt
 * emits AVS=-70 (quasi-sinusoidal voicing OFF); handsy MINVAL(AVS)=0, so this
 * clamps to 0, which is also "off". SW is per-frame in Qlatt; handsy reads it as
 * a varied param fine. A2 occasionally -18 in Qlatt -> clamps to handsy min 0.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// ---------------------------------------------------------------------------
// The 39 Klatt 1980 control params in canonical NAMES order (HANDSY.FOR DATA
// NAMES), each with its handsy MINVAL/MAXVAL and a template default value.
// MIN/MAX taken verbatim from HANDSY.FOR DATA MINVAL/MAXVAL. The default value
// column ("val") is used for any param NOT driven by the Qlatt track.
// ---------------------------------------------------------------------------
interface ParamSpec {
  sym: string;
  /** Qlatt track field name to read, or null if held at the template default. */
  src: string | null;
  min: number;
  max: number;
  /** Template default (used when src is null, or as resample fallback). */
  val: number;
}

// Canonical 39-param order. Defaults mirror HANDSY.FOR DATA VALUES where the
// param is not Qlatt-driven (FNZ, F6, B6, FNP, BNP, BNZ, SR, NWS, and the
// time/sample constants).
const PARAMS: ParamSpec[] = [
  { sym: "AV", src: "AV", min: 0, max: 80, val: 0 },
  { sym: "AF", src: "AF", min: 0, max: 80, val: 0 },
  { sym: "AH", src: "AH", min: 0, max: 80, val: 0 },
  { sym: "AVS", src: "AVS", min: 0, max: 80, val: 0 },
  { sym: "F0", src: "F0", min: 0, max: 500, val: 0 },
  { sym: "F1", src: "F1", min: 150, max: 900, val: 450 },
  { sym: "F2", src: "F2", min: 500, max: 2500, val: 1450 },
  { sym: "F3", src: "F3", min: 1000, max: 3800, val: 2450 },
  { sym: "F4", src: "F4", min: 2500, max: 4500, val: 3300 },
  { sym: "FNZ", src: null, min: 200, max: 700, val: 250 },
  { sym: "AN", src: "AN", min: 0, max: 80, val: 0 },
  { sym: "A1", src: "A1", min: 0, max: 80, val: 0 },
  { sym: "A2", src: "A2", min: 0, max: 80, val: 0 },
  { sym: "A3", src: "A3", min: 0, max: 80, val: 0 },
  { sym: "A4", src: "A4", min: 0, max: 80, val: 0 },
  { sym: "A5", src: "A5", min: 0, max: 80, val: 0 },
  { sym: "A6", src: "A6", min: 0, max: 80, val: 0 },
  { sym: "AB", src: "AB", min: 0, max: 80, val: 0 },
  { sym: "B1", src: "B1", min: 40, max: 1000, val: 50 },
  { sym: "B2", src: "B2", min: 40, max: 1500, val: 70 },
  { sym: "B3", src: "B3", min: 40, max: 2000, val: 110 },
  { sym: "SW", src: "SW", min: 0, max: 1, val: 0 },
  { sym: "FGP", src: "FGP", min: 0, max: 600, val: 0 },
  { sym: "BGP", src: "BGP", min: 100, max: 2000, val: 100 },
  { sym: "FGZ", src: "FGZ", min: 0, max: 5000, val: 1500 },
  { sym: "BGZ", src: "BGZ", min: 100, max: 10000, val: 6000 },
  { sym: "B4", src: "B4", min: 100, max: 3000, val: 250 },
  { sym: "F5", src: "F5", min: 3500, max: 4900, val: 3750 },
  { sym: "B5", src: "B5", min: 150, max: 4000, val: 200 },
  { sym: "F6", src: null, min: 4000, max: 4999, val: 4900 },
  { sym: "B6", src: null, min: 200, max: 2000, val: 1000 },
  { sym: "FNP", src: null, min: 200, max: 500, val: 250 },
  { sym: "BNP", src: null, min: 50, max: 500, val: 100 },
  { sym: "BNZ", src: null, min: 50, max: 500, val: 100 },
  { sym: "BGS", src: "BGS", min: 100, max: 1000, val: 200 },
  { sym: "SR", src: null, min: 5000, max: 20000, val: 10000 },
  { sym: "NWS", src: null, min: 1, max: 200, val: 50 },
  { sym: "G0", src: "GO", min: 0, max: 80, val: 47 },
  { sym: "NFC", src: "NFC", min: 4, max: 6, val: 5 },
];

export interface QlattFrame {
  time: number; // seconds
  params: Record<string, number>;
}

export interface QlattTrackPayload {
  // The klatt80 render writes `track` as an object keyed "0".."N" OR an array.
  track: Record<string, QlattFrame> | QlattFrame[];
  [key: string]: unknown;
}

export interface FramesToParamDocOptions {
  /** Window start in ms (inclusive). Frames are shifted so startMs -> t=0. */
  startMs?: number;
  /** Window end in ms (exclusive upper bound for emitted rows). */
  endMs?: number;
  /** Sample rate (SR param). Default 10000 — the Klatt 1980 default. */
  sampleRate?: number;
  /** Samples per frame (NWS). Default 50 (=> 5 ms grid at SR=10000). */
  nws?: number;
}

/** Normalize the track payload (object-keyed or array) into a sorted array. */
export function readFrames(payload: QlattTrackPayload): QlattFrame[] {
  const raw = Array.isArray(payload.track)
    ? payload.track
    : Object.keys(payload.track)
        .sort((a, b) => Number(a) - Number(b))
        .map((k) => (payload.track as Record<string, QlattFrame>)[k]);
  return [...raw].sort((a, b) => a.time - b.time);
}

/** Step-hold resample: value of the most recent event at-or-before tMs. */
function stepHoldValue(frames: QlattFrame[], src: string, tMs: number, fallback: number): number {
  let value = fallback;
  for (const f of frames) {
    if (f.time * 1000 <= tMs + 1e-6) {
      const v = f.params[src];
      if (typeof v === "number" && Number.isFinite(v)) value = v;
    } else {
      break;
    }
  }
  return value;
}

function pad(s: string, width: number): string {
  return s.length >= width ? s : " ".repeat(width - s.length) + s;
}

function clampInt(spec: ParamSpec, raw: number): number {
  const v = Math.round(raw);
  if (v < spec.min) return spec.min;
  if (v > spec.max) return spec.max;
  return v;
}

export interface ParamDocResult {
  text: string;
  /** DELTAT in ms (grid spacing). */
  deltaMs: number;
  /** UTTDUR in ms actually emitted. */
  uttDurMs: number;
  /** Number of varied data rows emitted. */
  nrows: number;
}

/**
 * Build a Klatt 1980 PARAM.DOC string from a Qlatt klatt80-baseline track.
 * Optionally windowed to [startMs, endMs) so a long phrase fits handsy's
 * WSIZE=10050 core-array limit (<=985 ms per chunk at SR=10000).
 */
export function framesToParamDoc(
  payload: QlattTrackPayload,
  opts: FramesToParamDocOptions = {},
): ParamDocResult {
  const sampleRate = opts.sampleRate ?? 10000;
  const nws = opts.nws ?? 50;
  // DELTAT = (NSAMP*100)/(SR/10), integer FORTRAN arithmetic.
  const denom = Math.floor(sampleRate / 10);
  const deltaMs = Math.floor((nws * 100) / denom);
  if (deltaMs <= 0) throw new Error("E_BAD_GRID: DELTAT computed as 0");

  const allFrames = readFrames(payload);
  if (allFrames.length === 0) throw new Error("E_EMPTY_TRACK: track has no frames");

  const lastEventMs = allFrames[allFrames.length - 1].time * 1000;
  const startMs = opts.startMs ?? 0;
  const endMs = opts.endMs ?? lastEventMs;

  // handsy WSIZE=10050; MAXDUR = (WSIZE/NSAMP)*DELTAT - 20.
  const maxDurMs = Math.floor((10050 / nws) * deltaMs) - 20;
  const windowMs = endMs - startMs;
  if (windowMs <= 0) throw new Error("E_BAD_WINDOW: endMs <= startMs");
  if (windowMs > maxDurMs) {
    throw new Error(
      `E_WINDOW_TOO_LONG: window ${windowMs}ms exceeds handsy MAXDUR ` +
        `${maxDurMs}ms at SR=${sampleRate},NWS=${nws}. Use --start/--end chunking.`,
    );
  }

  // UTTDUR must be a multiple of DELTAT; handsy reads UTTDUR/DELTAT rows.
  const nrows = Math.max(1, Math.ceil(windowMs / deltaMs));
  const uttDurMs = nrows * deltaMs;

  // Step-hold resample every Qlatt-driven param onto the DELTAT grid for this
  // window. series[sym][i] = clamped int value at row i.
  const driven = PARAMS.filter((p) => p.src !== null);
  const series = new Map<string, number[]>();
  for (const p of driven) {
    const col: number[] = [];
    for (let i = 0; i < nrows; i += 1) {
      const globalMs = startMs + i * deltaMs;
      const raw = stepHoldValue(allFrames, p.src as string, globalMs, p.val);
      col.push(clampInt(p, raw));
    }
    series.set(p.sym, col);
  }

  // Classify: a driven param goes in the VARIED TABLE only if it actually
  // changes across this window; otherwise it is a config-block CONSTANT held at
  // its (single) value. handsy caps the varied table at 26 columns (NVAR1, the
  // 26A5/26I5 FORMAT). Holding non-varying params constant keeps us well under.
  const variedSyms = new Set<string>();
  const constValue = new Map<string, number>();
  for (const p of driven) {
    const col = series.get(p.sym) as number[];
    const allSame = col.every((v) => v === col[0]);
    if (allSame) constValue.set(p.sym, col[0]);
    else variedSyms.add(p.sym);
  }
  const varied = PARAMS.filter((p) => variedSyms.has(p.sym)); // NAMES order
  if (varied.length > 26) {
    throw new Error(
      `E_TOO_MANY_VARIED: ${varied.length} time-varying params in window ` +
        `[${startMs}..${endMs}]ms exceeds handsy's 26-column limit.`,
    );
  }

  // ---- Config block (13 lines, column-major, 3 params per line) ----
  // flag: 1 if in varied table, else 0. value: constant value if held constant
  // (Qlatt-driven or template default), else the template default (overwritten
  // per-frame by the varied table anyway).
  const lines: string[] = [];
  const fmtConfig = (p: ParamSpec): string => {
    // VARPAR flag: 0 = constant, 2 = varied (read from the varied table).
    // handsy's varied-table reader (HANDSY.FOR label 2044) only ingests params
    // flagged ==2; flag 1 means "variable but held at default" and would yield
    // "ILLEGAL CONFIG, NO VARIABLE PARAMS". So every table column gets flag 2.
    const flag = variedSyms.has(p.sym) ? 2 : 0;
    const value = constValue.has(p.sym) ? (constValue.get(p.sym) as number) : p.val;
    // FORMAT (A5,A3,I2,I5): A5 dummy (5 spaces), A3 name, I2 flag, I5 value.
    return "     " + pad(p.sym, 3) + pad(String(flag), 2) + pad(String(value), 5);
  };
  for (let m = 0; m < 13; m += 1) {
    const a = PARAMS[m];
    const b = PARAMS[m + 13];
    const c = PARAMS[m + 26];
    lines.push(" " + fmtConfig(a) + fmtConfig(b) + fmtConfig(c));
  }

  // ---- UTTDUR line, FORMAT (1X,I5) ----
  lines.push(" " + pad(String(uttDurMs), 5));

  // ---- Varied header, FORMAT ('     ',26A5) ----
  lines.push("     " + varied.map((p) => pad(p.sym, 5)).join(""));

  // ---- Data rows, FORMAT (I5,26I5) ----
  for (let i = 0; i < nrows; i += 1) {
    const localMs = i * deltaMs;
    const cells: string[] = [pad(String(localMs), 5)];
    for (const p of varied) {
      cells.push(pad(String((series.get(p.sym) as number[])[i]), 5));
    }
    lines.push(cells.join(""));
  }

  // handsy was built on/for DOS-style line endings; match the reference
  // PARAM.DOC (CRLF) to be safe with the FORTRAN sequential reader.
  return {
    text: lines.join("\r\n") + "\r\n",
    deltaMs,
    uttDurMs,
    nrows,
  };
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------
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
  const inPath = args["in"] ?? args["track"];
  const outPath = args["out"];
  if (!inPath || !outPath) {
    console.error(
      "Usage: klatt-frames-to-paramdoc --in track.json --out PARAM.DOC " +
        "[--start MS] [--end MS] [--sr 10000] [--nws 50]",
    );
    process.exit(1);
  }
  const payload = JSON.parse(fs.readFileSync(inPath, "utf8")) as QlattTrackPayload;
  const res = framesToParamDoc(payload, {
    startMs: args["start"] != null ? Number(args["start"]) : undefined,
    endMs: args["end"] != null ? Number(args["end"]) : undefined,
    sampleRate: args["sr"] != null ? Number(args["sr"]) : undefined,
    nws: args["nws"] != null ? Number(args["nws"]) : undefined,
  });
  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  fs.writeFileSync(outPath, res.text, "utf8");
  console.error(
    `wrote ${outPath}: DELTAT=${res.deltaMs}ms UTTDUR=${res.uttDurMs}ms ` + `rows=${res.nrows}`,
  );
}
