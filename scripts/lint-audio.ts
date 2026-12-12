/**
 * Audio lint: voiced-periodicity check (the "KLGLOTT88 detector").
 *
 * Where the track says voiced (AV > 0 || AVS > 0 — the same predicate as
 * src/analysis/track-metrics.ts), the rendered waveform must actually contain
 * periodicity, as detected by the independent measurement sidecar
 * (scripts/measure/, Praat pitch tracking per Boersma 1993).
 *
 * Motivating incident (2026-05-31): the KLGLOTT88 source was voiced under the
 * node backend but silent in the browser because params never reached the
 * worklet. Every intent-layer check passed; only a human ear caught it. This
 * lint makes that class of failure mechanically detectable on any render.
 *
 * Usage:
 *   npm run lint:audio -- --wav out.wav --json out.json
 * where out.json is a render-phrase payload written with --include-track 1
 * (falls back to an aggregate-only check against trackSummary without it).
 *
 * Exit codes: 0 pass, 1 lint failure, 2 usage/input error.
 *
 * Thresholds below are engineering estimates calibrated on healthy node-backend
 * renders (2026-06-11: interior detection 0.6-0.9; whole-utterance detected/intended
 * voiced-time ratio ~0.68 — Praat is conservative at voicing onsets/offsets).
 */

import fs from "node:fs";
import { isVoicedFrame } from "../src/analysis/track-metrics";
import { type MeasureResult, measureWav } from "./measure/measure";

// Engineering estimates — see header note.
const MIN_INTERVAL_SEC = 0.06; // need several 10 ms pitch frames to judge an interval
const EDGE_TRIM_SEC = 0.015; // skip onset/offset frames where trackers are unreliable
const MIN_DETECTED_FRACTION = 0.3; // interval fails below this interior detection rate
const AGGREGATE_MIN_RATIO = 0.4; // whole-utterance detected/intended voiced time floor

interface TrackFrame {
  time: number;
  phoneme?: string;
  params?: Record<string, number>;
}

interface RenderPayloadLike {
  phrase?: string;
  leadTime?: number;
  track?: TrackFrame[];
  trackSummary?: { voicedTime?: number; f0Min?: number; f0Max?: number };
}

interface VoicedInterval {
  startSec: number;
  endSec: number;
  phonemes: string[];
}

interface IntervalVerdict extends VoicedInterval {
  framesChecked: number;
  framesDetected: number;
  detectedFraction: number;
  pass: boolean;
}

export interface VoicingLintReport {
  lint: "voiced-periodicity";
  wav: string;
  phrase?: string;
  pass: boolean;
  intervals: IntervalVerdict[];
  aggregate: {
    intendedVoicedSec: number;
    detectedVoicedSec: number;
    ratio: number | null;
    pass: boolean;
  };
  settings: {
    minIntervalSec: number;
    edgeTrimSec: number;
    minDetectedFraction: number;
    aggregateMinRatio: number;
    pitchFloorHz: number;
    pitchCeilingHz: number;
  };
  notes: string[];
}

/** Frame i spans [time[i], time[i+1]); the final frame carries no duration (matches track-metrics). */
function voicedIntervals(track: TrackFrame[]): VoicedInterval[] {
  const intervals: VoicedInterval[] = [];
  let current: VoicedInterval | null = null;
  for (let i = 0; i < track.length - 1; i += 1) {
    const frame = track[i];
    const start = Number(frame.time);
    const end = Number(track[i + 1].time);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
    if (isVoicedFrame(frame)) {
      if (current && Math.abs(current.endSec - start) < 1e-9) {
        current.endSec = end;
        if (frame.phoneme && !current.phonemes.includes(frame.phoneme))
          current.phonemes.push(frame.phoneme);
      } else {
        current = { startSec: start, endSec: end, phonemes: frame.phoneme ? [frame.phoneme] : [] };
        intervals.push(current);
      }
    } else {
      current = null;
    }
  }
  return intervals;
}

/** Wide pitch bounds from the track's intended F0 range, so tracker settings never mask a real failure. */
function pitchBounds(payload: RenderPayloadLike): { floorHz: number; ceilingHz: number } {
  const f0Min = payload.trackSummary?.f0Min ?? 0;
  const f0Max = payload.trackSummary?.f0Max ?? 0;
  const floorHz = f0Min > 0 ? Math.max(40, 0.5 * f0Min) : 60;
  const ceilingHz = f0Max > 0 ? Math.min(600, Math.max(2 * f0Max, floorHz + 100)) : 400;
  return { floorHz, ceilingHz };
}

export async function lintVoicedPeriodicity(
  wavPath: string,
  payload: RenderPayloadLike,
): Promise<VoicingLintReport> {
  const leadTime = Number(payload.leadTime ?? 0);
  const { floorHz, ceilingHz } = pitchBounds(payload);
  const notes: string[] = [];

  const measured: MeasureResult = await measureWav(wavPath, {
    pitchFloorHz: floorHz,
    pitchCeilingHz: ceilingHz,
  });
  const measuredFrames = measured.frames ?? [];
  const detectedVoicedSec =
    measuredFrames.filter((f) => f.f0Hz !== null).length * measured.settings.timeStepSec;

  const track = Array.isArray(payload.track) ? payload.track : null;
  const verdicts: IntervalVerdict[] = [];
  if (track) {
    for (const interval of voicedIntervals(track)) {
      if (interval.endSec - interval.startSec < MIN_INTERVAL_SEC) continue;
      const windowStart = interval.startSec + leadTime + EDGE_TRIM_SEC;
      const windowEnd = interval.endSec + leadTime - EDGE_TRIM_SEC;
      const inWindow = measuredFrames.filter((f) => f.t >= windowStart && f.t <= windowEnd);
      const detected = inWindow.filter((f) => f.f0Hz !== null).length;
      const fraction = inWindow.length > 0 ? detected / inWindow.length : 0;
      verdicts.push({
        ...interval,
        framesChecked: inWindow.length,
        framesDetected: detected,
        detectedFraction: Number(fraction.toFixed(4)),
        pass: fraction >= MIN_DETECTED_FRACTION,
      });
    }
    if (verdicts.length === 0)
      notes.push("no voiced intervals >= minIntervalSec; per-interval check vacuous");
  } else {
    notes.push("payload has no track (render with --include-track 1); aggregate check only");
  }

  const intendedVoicedSec = payload.trackSummary?.voicedTime ?? 0;
  const ratio = intendedVoicedSec > 0 ? detectedVoicedSec / intendedVoicedSec : null;
  const aggregatePass = ratio === null ? true : ratio >= AGGREGATE_MIN_RATIO;
  if (ratio === null) notes.push("track intends no voicing; aggregate check vacuous");

  return {
    lint: "voiced-periodicity",
    wav: wavPath,
    phrase: payload.phrase,
    pass: aggregatePass && verdicts.every((v) => v.pass),
    intervals: verdicts,
    aggregate: {
      intendedVoicedSec: Number(intendedVoicedSec.toFixed(4)),
      detectedVoicedSec: Number(detectedVoicedSec.toFixed(4)),
      ratio: ratio === null ? null : Number(ratio.toFixed(4)),
      pass: aggregatePass,
    },
    settings: {
      minIntervalSec: MIN_INTERVAL_SEC,
      edgeTrimSec: EDGE_TRIM_SEC,
      minDetectedFraction: MIN_DETECTED_FRACTION,
      aggregateMinRatio: AGGREGATE_MIN_RATIO,
      pitchFloorHz: floorHz,
      pitchCeilingHz: ceilingHz,
    },
    notes,
  };
}

function printReport(report: VoicingLintReport): void {
  console.log(
    `lint:audio voiced-periodicity — ${report.wav}${report.phrase ? ` ("${report.phrase}")` : ""}`,
  );
  const failed = report.intervals.filter((v) => !v.pass);
  console.log(`  intervals checked: ${report.intervals.length}, failed: ${failed.length}`);
  for (const v of failed) {
    console.log(
      `  FAIL ${v.startSec.toFixed(3)}-${v.endSec.toFixed(3)}s [${v.phonemes.join(" ")}]: ` +
        `periodicity in ${v.framesDetected}/${v.framesChecked} frames (need ${MIN_DETECTED_FRACTION})`,
    );
  }
  const agg = report.aggregate;
  console.log(
    `  aggregate: intended voiced ${agg.intendedVoicedSec}s, detected ${agg.detectedVoicedSec}s` +
      (agg.ratio === null ? "" : ` (ratio ${agg.ratio}, floor ${AGGREGATE_MIN_RATIO})`) +
      ` — ${agg.pass ? "ok" : "FAIL"}`,
  );
  for (const note of report.notes) console.log(`  note: ${note}`);
  console.log(`RESULT: ${report.pass ? "PASS" : "FAIL"}`);
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const get = (flag: string): string | undefined => {
    const index = argv.indexOf(flag);
    return index !== -1 ? argv[index + 1] : undefined;
  };
  const wavPath = get("--wav");
  const jsonPath = get("--json");
  if (!wavPath || !jsonPath) {
    console.error(
      "usage: npm run lint:audio -- --wav render.wav --json render.json [--report-json out.json]",
    );
    process.exit(2);
  }
  let payload: RenderPayloadLike;
  try {
    payload = JSON.parse(fs.readFileSync(jsonPath, "utf8")) as RenderPayloadLike;
  } catch (error) {
    console.error(
      `cannot read payload ${jsonPath}: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(2);
    return;
  }
  const report = await lintVoicedPeriodicity(wavPath, payload);
  const reportPath = get("--report-json");
  if (reportPath) fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n");
  printReport(report);
  process.exit(report.pass ? 0 : 1);
}

const isMain =
  process.argv[1] !== undefined &&
  process.argv[1].replace(/\\/g, "/").endsWith("scripts/lint-audio.ts");
if (isMain) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(2);
  });
}
