#!/usr/bin/env node
/**
 * klatt-frames-to-doc.ts
 * =======================
 * Bridge: convert a Qlatt "klsyn88" backend render (event-based Klatt frames)
 * into a Klatt `.doc` parameter file consumable by the klsyn88 reference
 * oracle (scripts/oracle/klsyn88-c/klsyn-oracle.exe).
 *
 * WHY THIS EXISTS
 * ---------------
 * Qlatt's klsyn88 experiment renders ~14 dB quieter at peak than klatt80 (a
 * confirmed defect). To learn what the REAL klsyn88 does with the same control
 * targets, we feed the same per-frame formant/amplitude targets into the
 * reference C implementation and measure its output level.
 *
 * THE .doc FORMAT (reverse-engineered from C:\Users\Q\src\klsyn\doc\test.doc
 * and shUt.doc, which are real klsyn88 inputs):
 *   - Optional boilerplate header lines (the parser ignores them).
 *   - A line `    49 parameters`.
 *   - A "CURRENT CONFIGURATION" block: TWO params per line, columns
 *       SYM V/C MIN VAL MAX   SYM V/C MIN VAL MAX
 *     49 params in a FIXED order (see PARAM_ORDER below). The V/C flag char:
 *       'C' = fixed config (sr, nf, du, ss, ui, rs, os),
 *       'v' = variable-but-held-at-default (uses VAL),
 *       'V' = time-varying (its column appears in the Varied table).
 *     MIN/VAL/MAX are integers.
 *   - A blank line, then `Varied Parameters:`.
 *   - A header row: `time <name> <name> ...` for every param flagged 'V'.
 *   - Exactly nframes rows: `<time_ms> <int> <int> ...`. nframes = du / ui.
 *
 * STRATEGY: reuse test.doc's config block verbatim for every param's
 * MIN/VAL/MAX. We only (a) override VAL for sr/du/ui/ss/nf/rs/os, (b) flip the
 * mapped params to flag 'V', and (c) emit their varied table. This guarantees
 * a parser-valid file with sane ranges.
 *
 * ----------------------------------------------------------------------------
 * MAPPING DECISIONS (fidelity-sensitive — divergence hides here)
 * ----------------------------------------------------------------------------
 * Constants:
 *   sr = 16000   (Qlatt renders at 22050, but klsyn caps at 20000; 16000 is a
 *                 standard klsyn rate and within range. The oracle synthesizes
 *                 at sr; we measure both wavs with Praat which is rate-agnostic,
 *                 so the absolute rate only affects bandwidth headroom, not the
 *                 loudness comparison we care about.)
 *   ss = 2       (KLGLOTT88 / "natural" voicing — the closest klsyn source to
 *                 Qlatt's LF source. ss=1 is the impulsive/cascade source.)
 *   nf = 5       (5 formants, matches Qlatt's cascade F1..F5.)
 *   ui = 5 ms    (update interval; default. klsyn requires UNIFORM frames.)
 *   rs = 1       (random seed; deterministic.)
 *   os = 0       (output sample offset; none.)
 *
 * Per-frame VARIED mapping (Qlatt param -> klsyn param), all rounded to int:
 *   f0 <- F0      av <- AV
 *   F1 <- F1   b1 <- B1     F2 <- F2   b2 <- B2     F3 <- F3   b3 <- B3
 *   F4 <- F4   b4 <- B4     F5 <- F5   b5 <- B5
 *   af <- AF      ap <- AH     an <- AN
 *   a1..a6 <- A1..A6        ab <- AB
 *   tl <- TL      g0 <- GO
 *
 * NON-OBVIOUS DECISIONS / CAVEATS:
 *   - OQ: Qlatt leaves OQ=0 in the track because it derives glottal shape from
 *     its LF source (Rd/lfMode), NOT from klsyn's open-quotient knob. Passing
 *     oq=0 to klsyn would be a degenerate (closed) glottis. We therefore DO NOT
 *     map OQ; oq stays at klsyn's default VAL=50 as a fixed 'v' param. This is
 *     the single biggest source-model divergence: Qlatt LF vs klsyn KLGLOTT88.
 *   - ap <- AH: klsyn's aspiration knob is `ap` (column 'ap' in test.doc). klsyn
 *     also has an `ah` config slot, but the time-varying aspiration param in the
 *     ordered table is `ap`. We map Qlatt AH -> ap. (`ah` left at default.)
 *   - g0 <- GO: GO is Qlatt's overall gain (constant 47 in this render). klsyn's
 *     g0 default is 60. Mapping GO->g0 carries Qlatt's gain intent into klsyn so
 *     the comparison reflects the SAME requested overall level, not klsyn's
 *     louder default. (If you want klsyn's native default instead, drop GO from
 *     the map; documented as a knob via opts.mapGO.)
 *   - A1..A6 / AB: in this cascade render (SW=0) these are 0. They only matter
 *     for the parallel branch; we still map them so a parallel render would
 *     carry through. Mapped but typically 0 here.
 *   - SW (cascade/parallel switch): klsyn has no per-frame SW in this param set;
 *     its branch routing is governed internally by which amplitudes are nonzero.
 *     We do NOT map SW. Frication still arrives via af; vowels via av+formants.
 *   - Bandwidths b6/bz/bp and parallel poles p1..p6, fp/fz, sk, db, dF, at:
 *     left at test.doc defaults (held 'v'). Qlatt either does not expose them or
 *     uses its own mechanisms.
 *
 * RESAMPLING: Qlatt frames are EVENT-BASED ({time:sec, params}). klsyn needs a
 * uniform ui-ms grid. We use STEP-HOLD (piecewise-constant): each output frame
 * at time t takes the value of the most recent event at-or-before t. This is
 * the faithful reading of Klatt frames — a param holds until the next event
 * changes it. du = ceil(maxTime_sec * 1000); nframes = du / ui.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// ---------------------------------------------------------------------------
// Config block: the 49 params in fixed order, with default MIN/VAL/MAX taken
// verbatim from C:\Users\Q\src\klsyn\doc\test.doc, plus the default V/C flag.
// ---------------------------------------------------------------------------
interface ParamSpec {
  sym: string;
  flag: "C" | "v" | "V";
  min: number;
  val: number;
  max: number;
}

// Order matters: this is the canonical 49-param order klsyn writes/reads.
const DEFAULT_PARAMS: ParamSpec[] = [
  { sym: "sr", flag: "C", min: 5000, val: 11025, max: 20000 },
  { sym: "nf", flag: "C", min: 1, val: 5, max: 8 },
  { sym: "du", flag: "C", min: 30, val: 500, max: 5000 },
  { sym: "ss", flag: "C", min: 1, val: 1, max: 2 },
  { sym: "ui", flag: "C", min: 1, val: 5, max: 20 },
  { sym: "rs", flag: "C", min: 1, val: 1, max: 99 },
  { sym: "f0", flag: "v", min: 0, val: 100, max: 500 },
  { sym: "av", flag: "v", min: 0, val: 60, max: 80 },
  { sym: "F1", flag: "v", min: 180, val: 500, max: 1300 },
  { sym: "b1", flag: "v", min: 30, val: 60, max: 1000 },
  { sym: "F2", flag: "v", min: 550, val: 1500, max: 3000 },
  { sym: "b2", flag: "v", min: 40, val: 90, max: 1000 },
  { sym: "F3", flag: "v", min: 1200, val: 2500, max: 4800 },
  { sym: "b3", flag: "v", min: 60, val: 150, max: 1000 },
  { sym: "F4", flag: "v", min: 2400, val: 3250, max: 4990 },
  { sym: "b4", flag: "v", min: 100, val: 200, max: 1000 },
  { sym: "F5", flag: "v", min: 3000, val: 3700, max: 4990 },
  { sym: "b5", flag: "v", min: 100, val: 200, max: 1500 },
  { sym: "f6", flag: "v", min: 3000, val: 4990, max: 4990 },
  { sym: "b6", flag: "v", min: 100, val: 500, max: 4000 },
  { sym: "fz", flag: "v", min: 180, val: 280, max: 800 },
  { sym: "bz", flag: "v", min: 40, val: 90, max: 1000 },
  { sym: "fp", flag: "v", min: 180, val: 280, max: 500 },
  { sym: "bp", flag: "v", min: 40, val: 90, max: 1000 },
  { sym: "ah", flag: "v", min: 0, val: 0, max: 80 },
  { sym: "oq", flag: "v", min: 10, val: 50, max: 80 },
  { sym: "at", flag: "v", min: 0, val: 0, max: 80 },
  { sym: "tl", flag: "v", min: 0, val: 0, max: 34 },
  { sym: "af", flag: "v", min: 0, val: 0, max: 80 },
  { sym: "sk", flag: "v", min: 0, val: 0, max: 100 },
  { sym: "a1", flag: "v", min: 0, val: 0, max: 80 },
  { sym: "p1", flag: "v", min: 30, val: 80, max: 1000 },
  { sym: "a2", flag: "v", min: 0, val: 0, max: 80 },
  { sym: "p2", flag: "v", min: 40, val: 200, max: 1000 },
  { sym: "a3", flag: "v", min: 0, val: 0, max: 80 },
  { sym: "p3", flag: "v", min: 60, val: 350, max: 1000 },
  { sym: "a4", flag: "v", min: 0, val: 0, max: 80 },
  { sym: "p4", flag: "v", min: 100, val: 500, max: 1000 },
  { sym: "a5", flag: "v", min: 0, val: 0, max: 80 },
  { sym: "p5", flag: "v", min: 100, val: 600, max: 1500 },
  { sym: "a6", flag: "v", min: 0, val: 0, max: 80 },
  { sym: "p6", flag: "v", min: 100, val: 800, max: 4000 },
  { sym: "an", flag: "v", min: 0, val: 0, max: 80 },
  { sym: "ab", flag: "v", min: 0, val: 0, max: 80 },
  { sym: "ap", flag: "v", min: 0, val: 0, max: 80 },
  { sym: "os", flag: "C", min: 0, val: 0, max: 20 },
  { sym: "g0", flag: "v", min: 0, val: 60, max: 80 },
  { sym: "dF", flag: "v", min: 0, val: 0, max: 100 },
  { sym: "db", flag: "v", min: 0, val: 0, max: 400 },
];

// Mapping: klsyn param symbol <- Qlatt track param key.
// These are the params we flip to 'V' (time-varying) and emit in the table.
const VARIED_MAP: Array<{ sym: string; src: string }> = [
  { sym: "f0", src: "F0" },
  { sym: "av", src: "AV" },
  { sym: "F1", src: "F1" },
  { sym: "b1", src: "B1" },
  { sym: "F2", src: "F2" },
  { sym: "b2", src: "B2" },
  { sym: "F3", src: "F3" },
  { sym: "b3", src: "B3" },
  { sym: "F4", src: "F4" },
  { sym: "b4", src: "B4" },
  { sym: "F5", src: "F5" },
  { sym: "b5", src: "B5" },
  { sym: "af", src: "AF" },
  { sym: "ap", src: "AH" },
  { sym: "an", src: "AN" },
  { sym: "a1", src: "A1" },
  { sym: "a2", src: "A2" },
  { sym: "a3", src: "A3" },
  { sym: "a4", src: "A4" },
  { sym: "a5", src: "A5" },
  { sym: "a6", src: "A6" },
  { sym: "ab", src: "AB" },
  { sym: "tl", src: "TL" },
  { sym: "g0", src: "GO" },
];

export interface FrameParams {
  [key: string]: number;
}

export interface QlattFrame {
  time: number; // seconds
  params: FrameParams;
}

export interface QlattTrackPayload {
  track: QlattFrame[];
  [key: string]: unknown;
}

export interface FramesToDocOptions {
  /** Update interval in ms (uniform grid). Default 5. */
  uiMs?: number;
  /** Sample rate in Hz for the oracle synth. Default 16000. */
  sampleRate?: number;
  /** Source switch (1=impulsive, 2=KLGLOTT88/natural). Default 2. */
  ss?: number;
  /** Number of formants. Default 5. */
  nf?: number;
  /** Map Qlatt GO -> klsyn g0. Default true. If false, g0 stays at default 60. */
  mapGO?: boolean;
  /** Output filename stem written into the boilerplate header. Default "render". */
  name?: string;
}

/** Step-hold resample: value of the most recent event at-or-before tMs. */
function stepHoldValue(frames: QlattFrame[], src: string, tMs: number, fallback: number): number {
  let value = fallback;
  for (const f of frames) {
    if (f.time * 1000 <= tMs + 1e-9) {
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

/**
 * Build a klsyn88 `.doc` string from a Qlatt klsyn88 track payload.
 * Returns the full file text.
 */
export function framesToDoc(payload: QlattTrackPayload, opts: FramesToDocOptions = {}): string {
  const uiMs = opts.uiMs ?? 5;
  const sampleRate = opts.sampleRate ?? 16000;
  const ss = opts.ss ?? 2;
  const nf = opts.nf ?? 5;
  const mapGO = opts.mapGO ?? true;
  const name = opts.name ?? "render";

  const frames = [...payload.track].sort((a, b) => a.time - b.time);
  if (frames.length === 0) throw new Error("E_EMPTY_TRACK: track has no frames");

  const maxTimeMs = frames[frames.length - 1].time * 1000;
  // du must be a multiple of ui (nframes = du/ui). Round up to the grid.
  const nframes = Math.max(1, Math.ceil(maxTimeMs / uiMs) + 1);
  const du = nframes * uiMs;

  // Build the active varied map (optionally drop GO).
  const variedMap = VARIED_MAP.filter((m) => mapGO || m.sym !== "g0");
  const variedSyms = new Set(variedMap.map((m) => m.sym));

  // Clone defaults and apply config overrides + V flags.
  const params: ParamSpec[] = DEFAULT_PARAMS.map((p) => ({ ...p }));
  const set = (sym: string, val: number): void => {
    const p = params.find((x) => x.sym === sym);
    if (p) p.val = val;
  };
  set("sr", sampleRate);
  set("nf", nf);
  set("du", du);
  set("ss", ss);
  set("ui", uiMs);
  set("rs", 1);
  set("os", 0);
  for (const p of params) {
    if (variedSyms.has(p.sym)) p.flag = "V";
  }

  // Clamp helper to keep emitted ints within each param's MIN/MAX.
  const clamp = (spec: ParamSpec, raw: number): number => {
    const v = Math.round(raw);
    if (v < spec.min) return spec.min;
    if (v > spec.max) return spec.max;
    return v;
  };

  // ---- Render config block (two params per line) ----
  const lines: string[] = [];
  lines.push(`\t\t\tSynthesis specification for file:    '${name}.wav'`);
  lines.push("");
  lines.push("  CURRENT CONFIGURATION:");
  lines.push("    49 parameters");
  lines.push("");
  lines.push("       SYM V/C  MIN   VAL   MAX       SYM V/C  MIN   VAL   MAX");
  lines.push("       ------------------------       ------------------------");

  const fmtParam = (p: ParamSpec): string =>
    `${pad(p.sym, 5)} ${p.flag}  ${pad(String(p.min), 4)} ${pad(
      String(p.val),
      5,
    )} ${pad(String(p.max), 5)}`;

  for (let i = 0; i < params.length; i += 2) {
    const left = fmtParam(params[i]);
    const right = i + 1 < params.length ? "   " + fmtParam(params[i + 1]) : "";
    lines.push("       " + left + right);
  }
  lines.push("");

  // ---- Varied Parameters table ----
  lines.push("Varied Parameters:");
  const header = "time" + variedMap.map((m) => pad(m.sym, 5)).join("");
  lines.push(header);

  // For each varied param, its spec (for clamping).
  const specBySym = new Map(params.map((p) => [p.sym, p]));

  for (let i = 0; i < nframes; i += 1) {
    const tMs = i * uiMs;
    const cells: string[] = [pad(String(tMs), 4)];
    for (const m of variedMap) {
      const spec = specBySym.get(m.sym)!;
      const fallback = spec.val;
      const raw = stepHoldValue(frames, m.src, tMs, fallback);
      cells.push(pad(String(clamp(spec, raw)), 5));
    }
    lines.push(cells.join(""));
  }

  return lines.join("\n") + "\n";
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
      "Usage: klatt-frames-to-doc --in track.json --out render.doc " +
        "[--ui 5] [--sr 16000] [--ss 2] [--name render] [--no-map-go]",
    );
    process.exit(1);
  }
  const payload = JSON.parse(fs.readFileSync(inPath, "utf8")) as QlattTrackPayload;
  const doc = framesToDoc(payload, {
    uiMs: args["ui"] != null ? Number(args["ui"]) : undefined,
    sampleRate: args["sr"] != null ? Number(args["sr"]) : undefined,
    ss: args["ss"] != null ? Number(args["ss"]) : undefined,
    nf: args["nf"] != null ? Number(args["nf"]) : undefined,
    name: args["name"],
    mapGO: args["no-map-go"] ? false : undefined,
  });
  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  fs.writeFileSync(outPath, doc, "utf8");
  console.error(
    `wrote ${outPath} (${doc.split("\n").length} lines, ` +
      `${payload.track.length} events -> resampled grid)`,
  );
}
