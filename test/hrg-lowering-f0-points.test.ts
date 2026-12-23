import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { FeatureSchema, HrgSchema, Item, LowerOptions } from "../src/declarative-frontend/hrg";
import { lowerToFrames, readLowerOptions, Utterance } from "../src/declarative-frontend/hrg";
import { withFrameSchema } from "../src/declarative-frontend/hrg/frame";
import {
  loadBundledRulepackSpec,
  loadInventorySpecFromPath,
} from "../src/declarative-frontend/rule-pack";
import { textToKlattTrackDetailed } from "../src/tts-frontend";
import { isPlainObject } from "../src/yaml-loader";
import { historicalLoweringColumns } from "./historical-lowering-columns";

const META = {
  ruleId: "fixture",
  phase: "prosody",
  tag: "f0",
  reason: "captured point-contour fixture",
  citations: ["O'Shaughnessy 1976"],
};

type BaselinePoint = {
  id: string;
  tag?: string;
  timeMs: number;
  valueHz: number;
};

type BaselineSegment = {
  duration: number;
  id: string;
  params: Record<string, number>;
  phoneme: string;
  type: string;
};

type ProductionFrame = {
  params: Record<string, number>;
  phoneme?: string;
  time: number;
};

function latestFeature(item: Readonly<Record<string, unknown>>, key: string): unknown {
  if (!isPlainObject(item.features)) throw new Error("baseline Item features missing");
  const history = item.features[key];
  if (!Array.isArray(history) || history.length === 0) throw new Error(`baseline ${key} missing`);
  const write = history[history.length - 1];
  if (!isPlainObject(write)) throw new Error(`baseline ${key} history invalid`);
  return write.value;
}

function schemaFor(columns: readonly string[]): HrgSchema {
  const segmentFeatures: Record<string, FeatureSchema> = {
    active: { kind: "boolean" },
    duration: { kind: "number" },
    phoneme: { kind: "string" },
    type: { kind: "string" },
  };
  for (const column of columns) segmentFeatures[column] = { kind: "number" };
  return {
    itemTypes: {
      f0Point: {
        features: {
          tag: { kind: "string" },
          value: { kind: "number" },
        },
      },
      segment: { features: segmentFeatures },
    },
    relations: {
      F0Point: { kind: "list", itemTypes: ["f0Point"] },
      Segment: { kind: "list", itemTypes: ["segment"] },
    },
  };
}

function readFixture(): {
  points: BaselinePoint[];
  policy: LowerOptions;
  productionFrames: ProductionFrame[];
  segments: BaselineSegment[];
} {
  const parsed: unknown = JSON.parse(
    readFileSync(
      new URL("./fixtures/hrg-convergence-baseline/qlatt-english-fricatives.json", import.meta.url),
      "utf8",
    ),
  );
  const spec = loadBundledRulepackSpec("qlatt-english");
  if (
    !isPlainObject(parsed) ||
    !isPlainObject(parsed.reconstructedGraph) ||
    !Array.isArray(parsed.reconstructedGraph.items) ||
    !isPlainObject(parsed.oldProduction) ||
    !isPlainObject(parsed.oldProduction.controlScore) ||
    !Array.isArray(parsed.oldProduction.controlScore.f0_points) ||
    !Array.isArray(parsed.oldProduction.sourceFrames) ||
    !isPlainObject(spec.resources) ||
    typeof spec.resources.inventory !== "string" ||
    !isPlainObject(spec.output)
  ) {
    throw new Error("point-contour fixture/spec invalid");
  }
  const currentPolicy = readLowerOptions(spec.output.lowering);
  const policy = {
    ...currentPolicy,
    columns: historicalLoweringColumns(parsed, currentPolicy.columns),
  };
  const inventory = loadInventorySpecFromPath(spec.resources.inventory).phoneme_targets;
  const segments = parsed.reconstructedGraph.items.flatMap((item): BaselineSegment[] => {
    if (!isPlainObject(item) || item.type !== "segment" || typeof item.id !== "string") return [];
    const phoneme = latestFeature(item, "phoneme");
    const duration = latestFeature(item, "dur_ms");
    if (typeof phoneme !== "string" || typeof duration !== "number") {
      throw new Error("baseline Segment invalid");
    }
    const target = inventory[phoneme] ?? inventory[`${phoneme}0`] ?? inventory[`${phoneme}1`];
    if (!target || typeof target.type !== "string")
      throw new Error(`inventory type missing for ${phoneme}`);
    const params: Record<string, number> = {};
    for (const column of policy.columns) {
      const value = latestFeature(item, column);
      if (typeof value !== "number") throw new Error(`baseline '${column}' invalid`);
      params[column] = value;
    }
    return [{ duration, id: item.id, params, phoneme, type: target.type }];
  });
  const points = parsed.oldProduction.controlScore.f0_points.map((point): BaselinePoint => {
    if (
      !isPlainObject(point) ||
      typeof point.id !== "string" ||
      !isPlainObject(point.timing) ||
      point.timing.kind !== "absolute" ||
      typeof point.timing.time_ms !== "number" ||
      typeof point.value_hz !== "number"
    ) {
      throw new Error("baseline F0 point invalid");
    }
    return {
      id: point.id,
      timeMs: point.timing.time_ms,
      valueHz: point.value_hz,
      ...(typeof point.tag === "string" ? { tag: point.tag } : {}),
    };
  });
  const productionFrames = parsed.oldProduction.sourceFrames.map((frame): ProductionFrame => {
    if (!isPlainObject(frame) || typeof frame.time !== "number" || !isPlainObject(frame.params)) {
      throw new Error("production frame invalid");
    }
    const params: Record<string, number> = {};
    for (const [key, value] of Object.entries(frame.params)) {
      if (typeof value === "number") params[key] = value;
    }
    return typeof frame.phoneme === "string"
      ? { params, phoneme: frame.phoneme, time: frame.time }
      : { params, time: frame.time };
  });
  return { points, policy, productionFrames, segments };
}

function effectiveDuration(segment: BaselineSegment, policy: LowerOptions): number {
  const release = segment.type === "stop_release" || segment.type === "stop_aspiration";
  const floor = release
    ? policy.timeline.duration_floors.stop_release_ms.value
    : policy.timeline.duration_floors.default_ms.value;
  return Math.max(segment.duration, floor);
}

function buildUtterance(
  segments: readonly BaselineSegment[],
  points: readonly BaselinePoint[],
  policy: LowerOptions,
): Utterance {
  const utterance = new Utterance(withFrameSchema(schemaFor(policy.columns)));
  const build = utterance.beginTransaction(META);
  const segmentItems = segments.map((entry) => {
    const item = build.createItem("segment", entry.id);
    build.set(item, "phoneme", entry.phoneme);
    build.set(item, "type", entry.type);
    build.set(item, "duration", entry.duration);
    build.set(item, "active", true);
    for (const column of policy.columns) build.set(item, column, entry.params[column]);
    build.append("Segment", item);
    return item;
  });
  build.partitionAnchors(segmentItems, utterance.axis.start.id, utterance.axis.end.id);
  build.commit();

  const timing = utterance.beginTransaction({ ...META, ruleId: "timing", tag: "timing" });
  const spans: Array<{ endMs: number; item: Item; startMs: number }> = [];
  let cursorMs = 0;
  segmentItems.forEach((item, index) => {
    const anchor = utterance.intervalAnchor(item);
    const segment = segments[index];
    if (!anchor || !segment) throw new Error("fixture timing missing");
    const startMs = cursorMs;
    timing.resolveMarkTime(anchor.leftMarkId, startMs);
    cursorMs += effectiveDuration(segment, policy);
    timing.resolveMarkTime(anchor.rightMarkId, cursorMs);
    spans.push({ endMs: cursorMs, item, startMs });
  });
  timing.commit();

  const prosody = utterance.beginTransaction(META);
  for (const point of points) {
    const span = spans.find(
      (candidate) =>
        point.timeMs >= candidate.startMs - 1e-6 && point.timeMs <= candidate.endMs + 1e-6,
    );
    if (!span) throw new Error(`F0 point ${point.id} lies outside the temporal axis`);
    const anchor = utterance.intervalAnchor(span.item);
    if (!anchor) throw new Error("fixture point span missing");
    const pointItem = prosody.createItem("f0Point", point.id);
    prosody.set(pointItem, "value", point.valueHz);
    if (point.tag) prosody.set(pointItem, "tag", point.tag);
    prosody.append("F0Point", pointItem);
    const ratio =
      span.endMs === span.startMs ? 0 : (point.timeMs - span.startMs) / (span.endMs - span.startMs);
    prosody.anchorPoint(pointItem, anchor.leftMarkId, anchor.rightMarkId, ratio);
  }
  prosody.commit();
  return utterance;
}

describe("HRG lowering explicit F0 points", () => {
  it.each([0, 30])("aligns a point to its segment after %i ms of silence", (silence) => {
    const { segments: source, policy } = readFixture();
    const segments = source.filter((s) => s.type === "vowel").slice(0, 2);
    const options = {
      ...policy,
      timeline: { ...policy.timeline, initial_silence_ms: { value: silence } },
    };
    const boundary = effectiveDuration(segments[0]!, options);
    const graph = buildUtterance(
      segments,
      [
        { id: "start", timeMs: 0, valueHz: 110 },
        { id: "boundary", timeMs: boundary, valueHz: 150 },
      ],
      options,
    );
    const { frames } = lowerToFrames(graph, options);
    const first = frames.find((f) => f.segmentId === segments[0]!.id)!;
    const second = frames.find((f) => f.segmentId === segments[1]!.id)!;
    expect(first.time * 1000).toBeCloseTo(silence);
    expect(first.params.F0).toBeCloseTo(110);
    expect(second.time * 1000).toBeCloseTo(boundary + silence);
    expect(second.params.F0).toBeCloseTo(150);
  });
  it.each([
    "hello world",
    "Bad dogs dug big beds beside dead gardens and began barking behind Bob's bigger garden bed.",
  ])(
    "samples the underlying contour before each onset in %s",
    (text) => {
      const { utterance } = textToKlattTrackDetailed(text, 110, 30, {
        frontendId: "qlatt-english",
      });
      const points = utterance
        .relation("F0Point")
        .listItems()
        .map((item) => ({
          time: utterance.resolveAnchorTime(item)!,
          value: Number(item.get("value")),
          tag: item.get("tag"),
        }));
      const onsets = points.filter((p) => p.tag === "f0_onset_perturbation");
      expect(onsets.length).toBeGreaterThan(text === "hello world" ? 0 : 5);
      for (const onset of onsets) {
        const preceding = points
          .slice(0, points.indexOf(onset))
          .filter((p) => p.tag !== "f0_onset_perturbation");
        if (text === "hello world") expect(preceding.some((p) => p.time > onset.time)).toBe(true);
        const base = preceding
          .filter((p) => p.time <= onset.time)
          .sort((a, b) => a.time - b.time)
          .at(-1)!;
        if (text === "hello world")
          expect(onset.value).toBeCloseTo(Math.min(190, base.value * 1.08));
        expect(onset.value).toBeGreaterThanOrEqual(base.value * 0.95);
      }
    },
    30000,
  );
  it("matches every qlatt-English emitted contour cell against production", () => {
    const baseline = readFixture();
    // This historical capture stores absolute output times. Convert them
    // to segment-relative positions before replaying the old track (#496).
    const lead = baseline.policy.timeline.initial_silence_ms.value;
    const relative = baseline.points.map((p) => ({ ...p, timeMs: Math.max(0, p.timeMs - lead) }));
    const utterance = buildUtterance(baseline.segments, relative, baseline.policy);
    const lowered = lowerToFrames(utterance, baseline.policy);
    const segmentFrames = lowered.frames.filter((frame) => frame.segmentId != null);

    expect(segmentFrames.some((frame) => Math.abs(frame.time - 0.44975) <= 1e-9)).toBe(true);
    expect(segmentFrames.some((frame) => Math.abs(frame.time - 0.38) <= 1e-9)).toBe(false);
    expect(utterance.diagnostics.getEntries()).toContainEqual(
      expect.objectContaining({
        code: "F0_POINT_COINCIDENT_OVERRIDE",
        data: expect.objectContaining({ droppedHz: 122, keptHz: 190, timeMs: 380 - lead }),
      }),
    );
    for (const frame of segmentFrames) {
      const production = baseline.productionFrames.find(
        (candidate) =>
          candidate.phoneme === frame.phoneme && Math.abs(candidate.time - frame.time) <= 1e-9,
      );
      if (!production)
        throw new Error(`production event missing for ${frame.phoneme ?? ""}@${frame.time}`);
      expect(frame.params.F0, `${frame.segmentId}@${frame.time}.F0`).toBeCloseTo(
        production.params.F0,
        9,
      );
    }
    const knownDecisions = new Set(
      utterance.provenance.getDecisions().map((decision) => decision.id),
    );
    for (const frame of segmentFrames) {
      for (const key of Object.keys(frame.params)) {
        const decisionId = frame.provenance?.[key];
        expect(decisionId, `${frame.segmentId}@${frame.time}.${key} provenance`).toBeTypeOf(
          "string",
        );
        expect(
          knownDecisions.has(decisionId ?? ""),
          `${frame.segmentId}@${frame.time}.${key} decision`,
        ).toBe(true);
      }
    }
  });

  it("rejects an unresolved explicit point instead of inventing its time", () => {
    const baseline = readFixture();
    const utterance = buildUtterance(baseline.segments, baseline.points, baseline.policy);
    const point = utterance.createItem("f0Point", "unresolved-point");
    point.set("value", 200, META);
    utterance.relation("F0Point").append(point, META);

    expect(() => lowerToFrames(utterance, baseline.policy)).toThrowError(
      /E_HRG_LOWER_F0_POINT_REQUIRED/,
    );
    expect(utterance.diagnostics.getEntries()).toContainEqual(
      expect.objectContaining({
        code: "HRG_LOWER_F0_POINT_REQUIRED",
      }),
    );
  });
});
