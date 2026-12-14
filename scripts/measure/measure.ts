/**
 * Node wrapper for the acoustic measurement sidecar (scripts/measure/measure.py).
 *
 * The sidecar is an independent instrument: Praat algorithms via parselmouth
 * (Boersma 1993 pitch/HNR; Burg formants; Jadoul et al. 2018 bindings),
 * sharing no code with the synthesizer. This wrapper spawns it through uv,
 * which owns the Python environment (scripts/measure/pyproject.toml + uv.lock),
 * and parses the versioned JSON contract.
 *
 * API:   const result = await measureWav("render.wav", { pitchCeilingHz: 300 });
 * CLI:   npm run measure -- render.wav [--pitch-ceiling 300] [--json]
 */

import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const MEASURE_DIR = path.dirname(fileURLToPath(import.meta.url));
const CONTRACT = "qlatt-measure/1";

export interface MeasureFrame {
  t: number;
  f0Hz: number | null;
  formantsHz: Array<number | null>;
  bandwidthsHz: Array<number | null>;
  intensityDb?: number | null;
}

export interface MeasureResult {
  contract: string;
  instrument: {
    library: string;
    parselmouthVersion: string;
    praatVersion: string;
    pythonVersion: string;
  };
  input: {
    path: string;
    sampleRateHz: number;
    durationSec: number;
    channels: number;
  };
  settings: {
    timeStepSec: number;
    pitchFloorHz: number;
    pitchCeilingHz: number;
    maxFormantHz: number;
    formantCount: number;
  };
  summary: {
    f0: {
      meanHz: number | null;
      medianHz: number | null;
      minHz: number | null;
      maxHz: number | null;
      voicedFraction: number;
    };
    formantsVoicedMedianHz: Array<number | null>;
    intensity: { meanDb: number | null; maxDb: number | null };
    voiceQuality: {
      meanHnrDb: number | null;
      jitterLocal: number | null;
      shimmerLocal: number | null;
    };
  };
  warnings: string[];
  citations: string[];
  frames?: MeasureFrame[];
}

export interface MeasureOptions {
  timeStepSec?: number;
  pitchFloorHz?: number;
  /** For synthetic voices, ~2.5x the base F0 avoids octave-error tracking artifacts. */
  pitchCeilingHz?: number;
  maxFormantHz?: number;
  formantCount?: number;
  summaryOnly?: boolean;
}

function optionFlags(options: MeasureOptions): string[] {
  const flags: string[] = [];
  if (options.timeStepSec !== undefined) flags.push("--time-step", String(options.timeStepSec));
  if (options.pitchFloorHz !== undefined) flags.push("--pitch-floor", String(options.pitchFloorHz));
  if (options.pitchCeilingHz !== undefined)
    flags.push("--pitch-ceiling", String(options.pitchCeilingHz));
  if (options.maxFormantHz !== undefined) flags.push("--max-formant", String(options.maxFormantHz));
  if (options.formantCount !== undefined)
    flags.push("--formant-count", String(options.formantCount));
  if (options.summaryOnly) flags.push("--summary-only");
  return flags;
}

export async function measureWav(
  wavPath: string,
  options: MeasureOptions = {},
): Promise<MeasureResult> {
  const args = [
    "run",
    "--project",
    MEASURE_DIR,
    "python",
    path.join(MEASURE_DIR, "measure.py"),
    path.resolve(wavPath),
    ...optionFlags(options),
  ];
  const { stdout, stderr, code } = await runProcess("uv", args);
  if (code !== 0) {
    throw new Error(`measure sidecar exited ${code}: ${stderr.trim() || stdout.trim()}`);
  }
  const result = JSON.parse(stdout) as MeasureResult;
  if (result.contract !== CONTRACT) {
    throw new Error(`measure contract mismatch: expected ${CONTRACT}, got ${result.contract}`);
  }
  return result;
}

function runProcess(
  command: string,
  args: string[],
): Promise<{ stdout: string; stderr: string; code: number }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
    child.on("error", (error) =>
      reject(new Error(`failed to spawn ${command} (is uv installed?): ${error.message}`)),
    );
    child.on("close", (code) => resolve({ stdout, stderr, code: code ?? -1 }));
  });
}

function formatHz(value: number | null): string {
  return value === null ? "—" : `${value.toFixed(0)} Hz`;
}

function printSummary(result: MeasureResult): void {
  const { input, summary, settings, warnings } = result;
  console.log(`measured ${input.path}`);
  console.log(
    `  duration ${input.durationSec.toFixed(3)} s @ ${input.sampleRateHz} Hz (Praat ${result.instrument.praatVersion})`,
  );
  const f0 = summary.f0;
  console.log(
    `  F0: median ${formatHz(f0.medianHz)}, mean ${formatHz(f0.meanHz)}, range ${formatHz(f0.minHz)}–${formatHz(f0.maxHz)}, voiced ${(f0.voicedFraction * 100).toFixed(1)}%` +
      ` (floor ${settings.pitchFloorHz}, ceiling ${settings.pitchCeilingHz})`,
  );
  const medians = summary.formantsVoicedMedianHz
    .map((value, index) => `F${index + 1} ${formatHz(value)}`)
    .join(", ");
  console.log(`  formant medians (voiced frames): ${medians}`);
  console.log(
    `  intensity: mean ${summary.intensity.meanDb ?? "—"} dB, max ${summary.intensity.maxDb ?? "—"} dB`,
  );
  const vq = summary.voiceQuality;
  console.log(
    `  voice quality: HNR ${vq.meanHnrDb ?? "—"} dB, jitter ${vq.jitterLocal ?? "—"}, shimmer ${vq.shimmerLocal ?? "—"}`,
  );
  for (const warning of warnings) console.log(`  warning: ${warning}`);
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  if (argv.length === 0 || argv[0].startsWith("--")) {
    console.error(
      "usage: npm run measure -- <wav> [--pitch-floor Hz] [--pitch-ceiling Hz] [--max-formant Hz] [--formant-count N] [--time-step s] [--json]",
    );
    process.exit(1);
  }
  const wavPath = argv[0];
  const json = argv.includes("--json");
  const options: MeasureOptions = { summaryOnly: !json };
  const numeric: Array<[flag: string, key: keyof MeasureOptions]> = [
    ["--time-step", "timeStepSec"],
    ["--pitch-floor", "pitchFloorHz"],
    ["--pitch-ceiling", "pitchCeilingHz"],
    ["--max-formant", "maxFormantHz"],
    ["--formant-count", "formantCount"],
  ];
  for (const [flag, key] of numeric) {
    const index = argv.indexOf(flag);
    if (index !== -1 && argv[index + 1] !== undefined) {
      (options as Record<string, unknown>)[key] = Number(argv[index + 1]);
    }
  }
  const result = await measureWav(wavPath, options);
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    printSummary(result);
  }
}

const isMain =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
