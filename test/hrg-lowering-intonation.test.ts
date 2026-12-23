import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type {
  FeatureSchema,
  HrgSchema,
  Item,
  LayeredF0ModelConfig,
  LowerOptions,
} from "../src/declarative-frontend/hrg";
import { lowerToFrames, readLowerOptions, Utterance } from "../src/declarative-frontend/hrg";
import { withFrameSchema } from "../src/declarative-frontend/hrg/frame";
import { f0ModelForVoice, renderLayeredF0 } from "../src/declarative-frontend/hrg/lowering";
import {
  loadBundledRulepackSpec,
  loadInventorySpecFromPath,
} from "../src/declarative-frontend/rule-pack";
import { isPlainObject } from "../src/yaml-loader";

const META = {
  ruleId: "fixture",
  phase: "prosody",
  tag: "intonation",
  reason: "captured layered-intonation fixture",
  citations: ["Klatt 1982"],
};

describe("DECtalk segmental profile declaration", () => {
  it.each([
    { field: "profile_roles", value: undefined },
    { field: "profile_roles", value: "voiceless,plosive,stressed,glottal_gesture" },
    { field: "profile_roles", value: ["voiceless", "plosive", "stressed"] },
    { field: "profile_roles", value: ["plosive", "voiceless", "stressed", "glottal_gesture"] },
    { field: "required_profile_count", value: undefined },
    { field: "required_profile_count", value: 4 },
  ])("rejects invalid $field declaration $value even without commands", ({ field, value }) => {
    const { f0Model, speakerParams } = readFixture();
    const segmental = { ...f0Model.layers.segmental };
    Reflect.set(segmental, field, value);
    const model = { ...f0Model, layers: { ...f0Model.layers, segmental } };
    expect(() => renderLayeredF0([], model, 0.1, speakerParams)).toThrow(
      `f0_model.layers.segmental.${field}`,
    );
  });

  it("validates the voice's effective role order", () => {
    const { f0Model, speakerParams } = readFixture();
    const model = f0ModelForVoice(
      {
        ...f0Model,
        by_sex: {
          fixture: {
            layers: {
              segmental: {
                profile_roles: ["plosive", "voiceless", "stressed", "glottal_gesture"],
              },
            },
          },
        },
      },
      "fixture",
    );
    expect(() => renderLayeredF0([], model, 0.1, speakerParams)).toThrow("profile_roles");
  });

  it("renders three flags identically to an explicit zero fourth flag", () => {
    const { f0Model, speakerParams } = readFixture();
    const render = (profilePoints: number[]) =>
      renderLayeredF0(
        [{ layer: "segmental", time: 0, value: 50, durationFrames: 20, profilePoints }],
        f0Model,
        0.1,
        speakerParams,
      );
    const three = render([1, 0, 0]);
    expect(three.length).toBeGreaterThan(0);
    expect(three.every((point) => Number.isFinite(point.f0))).toBe(true);
    expect(render([1, 0, 0, 0])).toEqual(three);
    expect(() => render([1, 0])).toThrow("profilePoints requires 3 to 4");
    expect(() => render([1, 0, 0, 0, 0])).toThrow("profilePoints requires 3 to 4");
  });
});

type BaselineCommand = {
  durationFrames?: number;
  id: string;
  layer: string;
  profilePoints?: number[];
  tag?: string;
  timeMs: number;
  value: number;
};

type BaselineSegment = {
  duration: number;
  id: string;
  params: Record<string, number>;
  phoneme: string;
  type: string;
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
  const commandFeatures = {
    duration_frames: { kind: "number" },
    layer: { kind: "string" },
    profile_points: { kind: "array", items: { kind: "number" } },
    tag: { kind: "string" },
    value: { kind: "number" },
  } as const;
  return {
    itemTypes: {
      phraseCommand: { features: commandFeatures },
      segment: { features: segmentFeatures },
      tilt: { features: commandFeatures },
    },
    relations: {
      PhraseCommand: { kind: "list", itemTypes: ["phraseCommand"] },
      Segment: { kind: "list", itemTypes: ["segment"] },
      Tilt: { kind: "list", itemTypes: ["tilt"] },
    },
  };
}

function readFixture(): {
  commands: BaselineCommand[];
  f0Model: LayeredF0ModelConfig;
  policy: LowerOptions;
  segments: BaselineSegment[];
  speakerParams: Readonly<Record<string, unknown>>;
} {
  const parsed: unknown = JSON.parse(
    readFileSync(
      new URL("./fixtures/hrg-convergence-baseline/dectalk-english-stops.json", import.meta.url),
      "utf8",
    ),
  );
  const spec = loadBundledRulepackSpec("dectalk-english");
  if (
    !isPlainObject(parsed) ||
    !isPlainObject(parsed.reconstructedGraph) ||
    !Array.isArray(parsed.reconstructedGraph.items) ||
    !isPlainObject(parsed.oldProduction) ||
    !isPlainObject(parsed.oldProduction.controlScore) ||
    !Array.isArray(parsed.oldProduction.controlScore.f0_layer_commands) ||
    !isPlainObject(parsed.oldProduction.speakerParams) ||
    !isPlainObject(spec.resources) ||
    typeof spec.resources.inventory !== "string" ||
    !isPlainObject(spec.f0_model) ||
    !isPlainObject(spec.output)
  ) {
    throw new Error("layered-intonation fixture/spec invalid");
  }
  // The recorded graph holds Segment values. A column that only a frame
  // program writes (hrg/frame-program.ts) has none and is not part of what
  // this fixture reconstructs; F4, which a program also writes, stays.
  const fullPolicy = readLowerOptions(spec.output.lowering);
  const programColumns = new Set(
    Object.values(isPlainObject(spec.frame_programs) ? spec.frame_programs : {}).flatMap(
      (program) =>
        isPlainObject(program) && isPlainObject(program.outputs)
          ? Object.keys(program.outputs)
          : [],
    ),
  );
  const firstSegment = parsed.reconstructedGraph.items.find(
    (item) => isPlainObject(item) && item.type === "segment",
  );
  const recorded = (column: string): boolean =>
    isPlainObject(firstSegment) &&
    isPlainObject(firstSegment.features) &&
    Object.hasOwn(firstSegment.features, column);
  const policy = {
    ...fullPolicy,
    columns: fullPolicy.columns.filter((column) => !programColumns.has(column) || recorded(column)),
  };
  const inventory = loadInventorySpecFromPath(spec.resources.inventory).phoneme_targets;
  const segments = parsed.reconstructedGraph.items.flatMap((item): BaselineSegment[] => {
    if (!isPlainObject(item) || item.type !== "segment" || typeof item.id !== "string") return [];
    const phoneme = latestFeature(item, "phoneme");
    const duration = latestFeature(item, "dur_ms");
    if (typeof phoneme !== "string" || typeof duration !== "number")
      throw new Error("baseline Segment invalid");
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
  const commands = parsed.oldProduction.controlScore.f0_layer_commands.map(
    (command): BaselineCommand => {
      if (
        !isPlainObject(command) ||
        typeof command.id !== "string" ||
        !isPlainObject(command.timing) ||
        command.timing.kind !== "absolute" ||
        typeof command.timing.time_ms !== "number" ||
        typeof command.layer !== "string" ||
        typeof command.value !== "number"
      ) {
        throw new Error("baseline layered command invalid");
      }
      const profilePoints = Array.isArray(command.profile_points)
        ? command.profile_points.filter((value): value is number => typeof value === "number")
        : undefined;
      return {
        id: command.id,
        layer: command.layer,
        timeMs: command.timing.time_ms,
        value: command.value,
        ...(typeof command.duration_frames === "number"
          ? { durationFrames: command.duration_frames }
          : {}),
        ...(profilePoints ? { profilePoints } : {}),
        ...(typeof command.tag === "string" ? { tag: command.tag } : {}),
      };
    },
  );
  return {
    commands,
    f0Model: spec.f0_model as unknown as LayeredF0ModelConfig,
    policy,
    segments,
    speakerParams: {
      ...parsed.oldProduction.speakerParams,
      // The historical capture predates the ph_defs.h Q14 conversion fix.
      f0_lp_filter_alpha: Number(parsed.oldProduction.speakerParams.f0_lp_filter) / 16384,
      // The captured native profile is also the unmodified voice reference.
      voice: parsed.oldProduction.speakerParams,
    },
  };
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
  commands: readonly BaselineCommand[],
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
  for (const command of commands) {
    const span = spans.find(
      (candidate) =>
        command.timeMs >= candidate.startMs - 1e-6 && command.timeMs <= candidate.endMs + 1e-6,
    );
    if (!span) throw new Error(`command ${command.id} lies outside the temporal axis`);
    const anchor = utterance.intervalAnchor(span.item);
    if (!anchor) throw new Error("fixture command span missing");
    const phraseCommand = command.layer === "baseline";
    const item = prosody.createItem(phraseCommand ? "phraseCommand" : "tilt", command.id);
    prosody.set(item, "layer", command.layer);
    prosody.set(item, "value", command.value);
    if (command.durationFrames != null)
      prosody.set(item, "duration_frames", command.durationFrames);
    if (command.profilePoints) prosody.set(item, "profile_points", command.profilePoints);
    if (command.tag) prosody.set(item, "tag", command.tag);
    prosody.append(phraseCommand ? "PhraseCommand" : "Tilt", item);
    const ratio =
      span.endMs === span.startMs
        ? 0
        : (command.timeMs - span.startMs) / (span.endMs - span.startMs);
    prosody.anchorPoint(item, anchor.leftMarkId, anchor.rightMarkId, ratio);
  }
  prosody.commit();
  return utterance;
}

describe("HRG lowering layered intonation", () => {
  it("uses the declared clause tag, target lifetime and paused flutter layers", () => {
    const { f0Model, policy, segments, speakerParams } = readFixture();
    const voice = segments.find((segment) => segment.params.AV > 0)!;
    const segment = { ...voice, id: "vowel", duration: 256 };
    const events: BaselineCommand[] = [
      {
        id: "first",
        timeMs: 0,
        layer: "segmental",
        tag: "opening",
        durationFrames: 4,
        value: 0,
        profilePoints: [0, 0, 0],
      },
      {
        id: "phone",
        timeMs: 25.6,
        layer: "segmental",
        durationFrames: 16,
        value: 0,
        profilePoints: [0, 0, 0],
      },
      { id: "note", timeMs: 25.6, layer: "user_target", value: 2000, profilePoints: [1, 1] },
      {
        id: "second",
        timeMs: 153.6,
        layer: "segmental",
        tag: "opening",
        durationFrames: 4,
        value: 0,
        profilePoints: [0, 0, 0],
      },
      {
        id: "vowel2",
        timeMs: 153.6,
        layer: "segmental",
        durationFrames: 16,
        value: 0,
        profilePoints: [0, 0, 0],
      },
      { id: "level", timeMs: 153.6, layer: "baseline", value: 0, profilePoints: [1300, 1300] },
    ];
    const model = {
      ...f0Model,
      controller: { ...f0Model.controller!, clause_start_tag: "opening" },
    };
    const render = (controls: BaselineCommand[], options: LayeredF0ModelConfig) => {
      const result = lowerToFrames(buildUtterance([segment], controls, policy), policy, {
        f0Model: options,
        speakerParams,
      });
      return result.frames.map((f) => f.params.F0);
    };
    const sung = [
      ...events,
      { id: "note2", timeMs: 211.2, layer: "user_target", value: 2200, profilePoints: [1, 1] },
    ];
    const reset = {
      ...model,
      layers: {
        ...model.layers,
        user_target: { ...model.layers.user_target, state_scope: "clause" as const },
      },
    };
    const sustained = render(sung, model);
    const early = render(sung, {
      ...model,
      controller: { ...model.controller, anchor_exclude_tags: ["opening"] },
    });
    expect(early.length).toBe(sustained.length);
    const onset = (values: number[]) => values.findIndex((pitch) => pitch > 180);
    expect(onset(early)).toBeGreaterThanOrEqual(0);
    expect(onset(early)).toBeLessThan(onset(sustained));
    expect(() =>
      render(sung, { ...model, controller: { ...model.controller, timed_layers: ["absent"] } }),
    ).toThrow("E_HRG_LOWER_F0_MODEL: invalid f0_model.controller.timed_layers");
    const restarted = render(sung, reset);
    expect(sustained.some((f, i) => f > 180 && restarted[i] < 60)).toBe(true);
    const continuous = { ...model, flutter: { ...model.flutter!, pause_on_layers: [] } };
    expect(render(events, continuous)).not.toEqual(render(events, model));
    expect(
      render(events, { ...continuous, flutter: { ...continuous.flutter, scope: "clause" } }),
    ).toEqual(render(events, model));
  });

  it("clamps before or after note scaling at the model's request", () => {
    const { f0Model, speakerParams } = readFixture();
    const high = [{ layer: "user_target", time: 0, value: 6000, profilePoints: [1, 1] }];
    const peak = (model: LayeredF0ModelConfig) =>
      Math.max(...renderLayeredF0(high, model, 0.25, speakerParams).map((p) => p.f0));
    expect(peak(f0Model)).toBeGreaterThan(f0Model.output_clamp.max_hz);
    expect(
      peak({ ...f0Model, output_clamp: { ...f0Model.output_clamp, note_stage: "after_scale" } }),
    ).toBeCloseTo(f0Model.output_clamp.max_hz);
  });

  it("uses the declared pole for segmental targets", () => {
    const { f0Model, speakerParams } = readFixture();
    const layer = f0Model.layers.segmental;
    const flat = {
      ...f0Model,
      layers: {
        ...f0Model.layers,
        segmental: { ...layer, response: { ...layer.response!, pole_q14: 0 } },
      },
    };
    const render = (model: LayeredF0ModelConfig, value: number) =>
      renderLayeredF0(
        [
          { layer: "baseline", time: 0, value: 0, profilePoints: [1300, 1300] },
          { layer: "segmental", time: 0, durationFrames: 20, value, profilePoints: [0, 0, 0] },
        ],
        model,
        0.1,
        speakerParams,
      );
    expect(render(flat, 150)).toEqual(render(f0Model, 0));
    expect(render(flat, 150)).not.toEqual(render(f0Model, 150));
  });

  it("projects every emitted PhraseCommand/Tilt F0 cell with provenance", () => {
    const baseline = readFixture();
    const utterance = buildUtterance(baseline.segments, baseline.commands, baseline.policy);
    const lowered = lowerToFrames(utterance, baseline.policy, {
      f0Model: baseline.f0Model,
      speakerParams: baseline.speakerParams,
    });
    const segmentFrames = lowered.frames.filter((frame) => frame.segmentId != null);
    expect(segmentFrames.length).toBeGreaterThan(250);
    const knownDecisions = new Set(
      utterance.provenance.getDecisions().map((decision) => decision.id),
    );
    for (const frame of segmentFrames) {
      expect(Number.isFinite(frame.params.F0), `${frame.segmentId}@${frame.time}.F0`).toBe(true);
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

  it("filters time-zero persistent controls from the first output cell", () => {
    const baseline = readFixture();
    const sourceSegment = baseline.segments.find((segment) => (segment.params.AV ?? 0) > 0);
    if (!sourceSegment) throw new Error("voiced fixture segment missing");
    const segment = { ...sourceSegment, duration: 100, id: "voiced" };
    const commands: BaselineCommand[] = [
      {
        id: "baseline",
        layer: "baseline",
        profilePoints: [1160, 1160],
        timeMs: 0,
        value: 0,
      },
      { id: "hat", layer: "hat", timeMs: 0, value: 100 },
    ];
    const delayed = lowerToFrames(
      buildUtterance([segment], commands, baseline.policy),
      baseline.policy,
      { f0Model: baseline.f0Model, speakerParams: baseline.speakerParams },
    );
    const baselineOnly = lowerToFrames(
      buildUtterance([segment], commands.slice(0, 1), baseline.policy),
      baseline.policy,
      { f0Model: baseline.f0Model, speakerParams: baseline.speakerParams },
    );

    const initialVoicedF0 = (frames: typeof delayed.frames) =>
      frames
        .filter((frame) => frame.segmentId === "voiced")
        .slice(0, 5)
        .map((frame) => frame.params.F0);
    const deltas = initialVoicedF0(delayed.frames).map(
      (f0, index) => f0 - (initialVoicedF0(baselineOnly.frames)[index] ?? f0),
    );
    expect(deltas[0]).toBeGreaterThan(0);
    // Captured speaker coefficient: DECtalk signed-Q14 2100/16384.
    // Integer filtering and output sampling give a 0.4 Hz first response.
    expect(baseline.speakerParams.f0_lp_filter_alpha).toBe(2100 / 16384);
    expect(deltas[0]).toBeCloseTo(0.4);
    expect(deltas.at(-1)).toBeGreaterThan(deltas[0] ?? 0);
  });

  it("keeps speech-relative F0 commands aligned when initial silence changes", () => {
    const baseline = readFixture();
    const sourceSegment = baseline.segments.find((segment) => (segment.params.AV ?? 0) > 0);
    if (!sourceSegment) throw new Error("voiced fixture segment missing");
    const segment = { ...sourceSegment, duration: 100, id: "voiced" };
    const commands: BaselineCommand[] = [
      {
        id: "baseline",
        layer: "baseline",
        profilePoints: [1160, 1160],
        timeMs: 0,
        value: 0,
      },
      { id: "hat", layer: "hat", timeMs: 0, value: 100 },
    ];
    const withoutInitialSilence: LowerOptions = {
      ...baseline.policy,
      timeline: {
        ...baseline.policy.timeline,
        initial_silence_ms: {
          ...baseline.policy.timeline.initial_silence_ms,
          value: 0,
        },
      },
    };
    const outputFramePeriod = baseline.f0Model.output_frame_period_sec;
    if (typeof outputFramePeriod !== "number") throw new Error("layered F0 output period missing");

    const voicedF0 = (policy: LowerOptions, activeCommands: BaselineCommand[]) =>
      lowerToFrames(buildUtterance([segment], activeCommands, policy), policy, {
        f0Model: baseline.f0Model,
        speakerParams: baseline.speakerParams,
      })
        .frames.filter(
          (frame) =>
            frame.segmentId === "voiced" &&
            Math.abs(frame.time / outputFramePeriod - Math.round(frame.time / outputFramePeriod)) <
              1e-9,
        )
        .slice(0, 8)
        .map((frame) => frame.params.F0);
    const commandEffect = (policy: LowerOptions) => {
      const withCommand = voicedF0(policy, commands);
      const withoutCommand = voicedF0(policy, commands.slice(0, 1));
      return withCommand.map((f0, index) => f0 - (withoutCommand[index] ?? f0));
    };

    const withSilence = commandEffect(baseline.policy);
    const withoutSilence = commandEffect(withoutInitialSilence);
    expect(withSilence).toHaveLength(withoutSilence.length);
    withSilence.forEach((f0, index) => {
      expect(Math.abs(f0 - (withoutSilence[index] ?? f0))).toBeLessThanOrEqual(0.11);
    });
  });

  it("keeps DECtalk commands on the controller clock when acoustic timing changes", () => {
    const baseline = readFixture();
    const sourceSegment = baseline.segments.find((segment) => (segment.params.AV ?? 0) > 0);
    if (!sourceSegment) throw new Error("voiced fixture segment missing");
    const outputFramePeriod = baseline.f0Model.output_frame_period_sec;
    if (typeof outputFramePeriod !== "number") throw new Error("layered F0 output period missing");

    const nativeCells = (firstDuration: number) => {
      const segments = [
        { ...sourceSegment, duration: firstDuration, id: "first" },
        { ...sourceSegment, duration: 205, id: "vowel" },
      ];
      const commands: BaselineCommand[] = [
        {
          id: "baseline",
          layer: "baseline",
          profilePoints: [
            1160, 1150, 1140, 1152, 1132, 1140, 1130, 1124, 1110, 1100, 1080, 1060, 1040, 1020, 980,
            960, 950,
          ],
          timeMs: 0,
          value: 0,
        },
        {
          durationFrames: 4,
          id: "initial-silence",
          layer: "segmental",
          profilePoints: [1, 0, 0],
          timeMs: 0,
          value: 50,
        },
        {
          durationFrames: 10,
          id: "initial-consonant",
          layer: "segmental",
          profilePoints: [0, 0, 0],
          timeMs: 0,
          value: 0,
        },
        {
          durationFrames: 15,
          id: "hat",
          layer: "hat",
          timeMs: firstDuration - 51.2,
          value: 190,
        },
        {
          durationFrames: 32,
          id: "vowel-controller",
          layer: "segmental",
          profilePoints: [0, 0, 1],
          timeMs: firstDuration,
          value: 30,
        },
      ];
      return lowerToFrames(buildUtterance(segments, commands, baseline.policy), baseline.policy, {
        f0Model: baseline.f0Model,
        speakerParams: baseline.speakerParams,
      })
        .frames.filter(
          (frame) =>
            Math.abs(frame.time / outputFramePeriod - Math.round(frame.time / outputFramePeriod)) <
            1e-9,
        )
        .slice(0, 30)
        .map((frame) => frame.params.F0);
    };

    expect(nativeCells(59)).toEqual(nativeCells(80));
  });

  it("holds layered F0 cells at interstitial lowerer events", () => {
    const baseline = readFixture();
    const sourceSegment = baseline.segments.find((segment) => (segment.params.AV ?? 0) > 0);
    if (!sourceSegment) throw new Error("voiced fixture segment missing");
    const segments = [
      { ...sourceSegment, duration: 100, id: "first-voiced" },
      { ...sourceSegment, duration: 100, id: "second-voiced" },
    ];
    const commands: BaselineCommand[] = [
      {
        id: "baseline",
        layer: "baseline",
        profilePoints: [1160, 950],
        timeMs: 0,
        value: 0,
      },
    ];

    const lowered = lowerToFrames(
      buildUtterance(segments, commands, baseline.policy),
      baseline.policy,
      { f0Model: baseline.f0Model, speakerParams: baseline.speakerParams },
    );
    const interstitialSegmentStart = lowered.frames.find(
      (frame) => frame.segmentId === "second-voiced",
    );
    if (!interstitialSegmentStart) throw new Error("second voiced segment frame missing");
    const framePeriod = baseline.f0Model.output_frame_period_sec;
    if (typeof framePeriod !== "number") throw new Error("layered F0 output period missing");
    const nativeCells = lowered.frames.filter(
      (frame) => Math.abs(frame.time / framePeriod - Math.round(frame.time / framePeriod)) < 1e-9,
    );
    const previousNativeCell = nativeCells
      .filter((frame) => frame.time < interstitialSegmentStart.time - 1e-9)
      .at(-1);
    const nextNativeCell = nativeCells.find(
      (frame) => frame.time > interstitialSegmentStart.time + 1e-9,
    );

    expect(previousNativeCell?.params.F0).not.toBe(nextNativeCell?.params.F0);
    expect(interstitialSegmentStart.params.F0).toBe(previousNativeCell?.params.F0);
  });

  it("preserves layered F0 controller cells on unvoiced segments", () => {
    const baseline = readFixture();
    const sourceSegment = baseline.segments.find(
      (segment) =>
        segment.phoneme !== "SIL" &&
        (segment.params.AV ?? 0) <= 0 &&
        (segment.params.AVS ?? 0) <= 0,
    );
    if (!sourceSegment) throw new Error("unvoiced fixture segment missing");
    const segment = { ...sourceSegment, duration: 100, id: "unvoiced" };
    const commands: BaselineCommand[] = [
      {
        id: "baseline",
        layer: "baseline",
        profilePoints: [1160, 1160],
        timeMs: 0,
        value: 0,
      },
    ];

    const lowered = lowerToFrames(
      buildUtterance([segment], commands, baseline.policy),
      baseline.policy,
      { f0Model: baseline.f0Model, speakerParams: baseline.speakerParams },
    );
    const f0Cells = lowered.frames
      .filter((frame) => frame.segmentId === "unvoiced")
      .map((frame) => frame.params.F0);
    const segmentStart = lowered.frames.find((frame) => frame.segmentId === "unvoiced");
    const framePeriod = baseline.f0Model.output_frame_period_sec;
    if (!segmentStart || typeof framePeriod !== "number") {
      throw new Error("unvoiced segment timing or layered F0 output period missing");
    }
    const nextNativeCellTime = Math.ceil((segmentStart.time + 1e-9) / framePeriod) * framePeriod;
    const hasNextNativeCell = lowered.frames.some(
      (frame) => frame.segmentId === "unvoiced" && Math.abs(frame.time - nextNativeCellTime) < 1e-9,
    );

    expect(f0Cells.length).toBeGreaterThan(0);
    expect(f0Cells.every((f0) => f0 > 0)).toBe(true);
    expect(hasNextNativeCell).toBe(true);
  });

  it("preserves layered F0 controller cells through initial and terminal silence", () => {
    const baseline = readFixture();
    const sourceSegment = baseline.segments.find((segment) => (segment.params.AV ?? 0) > 0);
    const sourceSilence = baseline.segments.find((segment) => segment.phoneme === "SIL");
    if (!sourceSegment || !sourceSilence)
      throw new Error("voiced or silence fixture segment missing");
    const segment = { ...sourceSegment, duration: 100, id: "voiced" };
    const terminalSilence = { ...sourceSilence, duration: 50, id: "terminal-silence" };
    const policy: LowerOptions = {
      ...baseline.policy,
      timeline: {
        ...baseline.policy.timeline,
        final_silence_ms: {
          ...baseline.policy.timeline.final_silence_ms,
          value: 0,
        },
      },
    };
    const commands: BaselineCommand[] = [
      {
        id: "baseline",
        layer: "baseline",
        profilePoints: [1160, 950],
        timeMs: 0,
        value: 0,
      },
    ];

    const lowered = lowerToFrames(
      buildUtterance([segment, terminalSilence], commands, policy),
      policy,
      { f0Model: baseline.f0Model, speakerParams: baseline.speakerParams },
    );
    const framePeriod = baseline.f0Model.output_frame_period_sec;
    if (typeof framePeriod !== "number") throw new Error("layered F0 output period missing");
    const initialCell = lowered.frames.find((frame) => Math.abs(frame.time - framePeriod) < 1e-9);
    const terminalStart = lowered.frames.find((frame) => frame.segmentId === "terminal-silence");
    if (!terminalStart) throw new Error("terminal silence frame missing");
    const terminalCellTime = Math.ceil((terminalStart.time + 1e-9) / framePeriod) * framePeriod;
    const terminalCell = lowered.frames.find(
      (frame) =>
        frame.segmentId === "terminal-silence" && Math.abs(frame.time - terminalCellTime) < 1e-9,
    );

    expect(initialCell?.segmentId).toBeUndefined();
    expect(initialCell?.params.F0).toBeGreaterThan(0);
    expect(terminalCell?.segmentId).toBe("terminal-silence");
    expect(terminalCell?.params.F0).toBeGreaterThan(0);
  });

  it("keeps the DECtalk baseline clock independent of the terminal segmental controller", () => {
    const baseline = readFixture();
    const sourceSegment = baseline.segments.find((segment) => (segment.params.AV ?? 0) > 0);
    if (!sourceSegment) throw new Error("voiced fixture segment missing");
    const segment = { ...sourceSegment, duration: 102.4, id: "voiced" };
    const commands: BaselineCommand[] = [
      {
        id: "baseline",
        layer: "baseline",
        profilePoints: [1160, 950],
        timeMs: 0,
        value: 0,
      },
      {
        durationFrames: 16,
        id: "segmental",
        layer: "segmental",
        profilePoints: [0, 0, 0],
        timeMs: 0,
        value: 0,
      },
    ];
    const commandsWithTerminalController: BaselineCommand[] = [
      ...commands,
      {
        durationFrames: 94,
        id: "terminal-segmental",
        layer: "segmental",
        profilePoints: [1, 0, 0],
        tag: "f0_segmental_terminal_silence",
        timeMs: 102.4,
        value: 50,
      },
    ];
    const withoutTerminalSilence: LowerOptions = {
      ...baseline.policy,
      timeline: {
        ...baseline.policy.timeline,
        final_silence_ms: {
          ...baseline.policy.timeline.final_silence_ms,
          value: 0,
        },
      },
    };
    const withLongTerminalSilence: LowerOptions = {
      ...baseline.policy,
      timeline: {
        ...baseline.policy.timeline,
        final_silence_ms: {
          ...baseline.policy.timeline.final_silence_ms,
          value: 600,
        },
      },
    };

    const voicedF0 = (controls: BaselineCommand[], policy: LowerOptions) =>
      lowerToFrames(buildUtterance([segment], controls, policy), policy, {
        f0Model: baseline.f0Model,
        speakerParams: baseline.speakerParams,
      })
        .frames.filter((frame) => frame.segmentId === "voiced")
        .map((frame) => frame.params.F0);

    expect(voicedF0(commandsWithTerminalController, withLongTerminalSilence).slice(0, 12)).toEqual(
      voicedF0(commands, withoutTerminalSilence).slice(0, 12),
    );
  });

  it("schedules layered F0 cells on the declared output packet clock", () => {
    const baseline = readFixture();
    const sourceSegment = baseline.segments.find((segment) => (segment.params.AV ?? 0) > 0);
    if (!sourceSegment) throw new Error("voiced fixture segment missing");
    const segment = { ...sourceSegment, duration: 100, id: "voiced" };
    const controlPeriod = baseline.f0Model.frame_period_sec;
    if (typeof controlPeriod !== "number") throw new Error("layered F0 control period missing");
    const outputPacketPeriod = 71 / 11025;
    const f0Model = {
      ...baseline.f0Model,
      output_frame_period_sec: outputPacketPeriod,
    };
    const policy: LowerOptions = {
      ...baseline.policy,
      timeline: {
        ...baseline.policy.timeline,
        final_silence_ms: { ...baseline.policy.timeline.final_silence_ms, value: 0 },
        initial_silence_ms: { ...baseline.policy.timeline.initial_silence_ms, value: 0 },
        event_points: {
          include_segment_start: false,
          include_control_boundaries: false,
          include_f0_anchors: true,
          include_transition_steady_time: false,
        },
      },
    };
    const commands: BaselineCommand[] = [
      {
        id: "baseline",
        layer: "baseline",
        profilePoints: [1160, 950],
        timeMs: 0,
        value: 0,
      },
    ];

    const lowered = lowerToFrames(buildUtterance([segment], commands, policy), policy, {
      f0Model,
      speakerParams: baseline.speakerParams,
    });

    expect(lowered.frames.some((frame) => Math.abs(frame.time - outputPacketPeriod) < 1e-9)).toBe(
      true,
    );
    expect(lowered.frames.some((frame) => Math.abs(frame.time - controlPeriod) < 1e-9)).toBe(false);
  });

  it("rejects layered controls when the selected model is absent", () => {
    const baseline = readFixture();
    const utterance = buildUtterance(baseline.segments, baseline.commands, baseline.policy);

    expect(() => lowerToFrames(utterance, baseline.policy)).toThrowError(/E_HRG_LOWER_F0_MODEL/);
    expect(utterance.diagnostics.getEntries()).toContainEqual(
      expect.objectContaining({
        code: "HRG_LOWER_F0_MODEL_REQUIRED",
      }),
    );
  });
});
