/**
 * Frame expressions run as compiled closures (issue #316): every frame
 * expression of the bundled rulepacks compiles, and each gives what the
 * cel-js interpreter gives (value, type, error or not) on frame contexts
 * recorded while the DECtalk frontend speaks phrases of the frame gate's
 * corpora.
 *
 * Two surfaces. The frame machine's expressions (rule unit/when/set, program
 * outputs and group) are evaluated, every one of them, on frame contexts
 * snapshotted during the runs. The unit features and tail_frames, which call
 * the rule engine's Item functions, are compared live: each evaluation the
 * engine makes through a closure is made again through the interpreter's own
 * path on the same context.
 */
import { describe, expect, it, vi } from "vitest";
import * as compiler from "../src/declarative-frontend/cel-compiler";
import { coerceCelResult, evaluateExpression } from "../src/declarative-frontend/cel-expressions";
import {
  FRAME_FUNCTIONS,
  frameProgramExpressions,
} from "../src/declarative-frontend/hrg/frame-program";
import {
  frameExpressionPlan,
  listBundledFrontendIds,
  loadBundledRulepackSpec,
} from "../src/declarative-frontend/rule-pack";
import { textToKlattTrackDetailed } from "../src/tts-frontend";
import { FRAME_GATE_CORPORA } from "./utils/dectalk-frame-gate";

type Snapshot = Record<string, unknown>;

const recorder = vi.hoisted(() => ({
  frameSnapshots: [] as Record<string, unknown>[],
  frameCalls: 0,
  lastFrame: -1,
  liveCompared: new Map<string, number>(),
  liveMismatches: [] as string[],
  // Set below, from the test's own import: inside the mock factory the
  // frame-program module is still loading.
  frameFunctions: null as unknown,
}));

/** One frame context in this many is kept, up to SNAPSHOT_LIMIT. */
const SNAPSHOT_EVERY = 5;
const SNAPSHOT_LIMIT = 2500;

vi.mock("../src/declarative-frontend/cel-compiler", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("../src/declarative-frontend/cel-compiler")>();
  return {
    ...original,
    runCelClosure: (
      closure: compiler.CelClosure,
      expression: string,
      values: Readonly<Record<string, unknown>>,
      functions: compiler.CelFunctionTable,
      interpret: () => unknown,
    ): unknown => {
      if (functions === recorder.frameFunctions) {
        const frame = (values.f as { frame: number }).frame;
        if (frame !== recorder.lastFrame) {
          recorder.lastFrame = frame;
          recorder.frameCalls += 1;
          if (
            recorder.frameCalls % SNAPSHOT_EVERY === 0 &&
            recorder.frameSnapshots.length < SNAPSHOT_LIMIT
          ) {
            recorder.frameSnapshots.push({
              ...values,
              r: { ...(values.r as object) },
              f: { ...(values.f as object) },
              ...(values.g ? { g: { ...(values.g as object) } } : {}),
            });
          }
        }
        return original.runCelClosure(closure, expression, values, functions, interpret);
      }
      // A unit feature or tail_frames: the closure, then the interpreter.
      const mine = outcome(() =>
        original.runCelClosure(closure, expression, values, functions, interpret),
      );
      const theirs = outcome(interpret);
      recorder.liveCompared.set(expression, (recorder.liveCompared.get(expression) ?? 0) + 1);
      if (!sameOutcome(mine, theirs)) {
        recorder.liveMismatches.push(`${expression}: ${show(mine)} vs ${show(theirs)}`);
      }
      if (!mine.ok) throw mine.error;
      return mine.value;
    },
  };
});

recorder.frameFunctions = FRAME_FUNCTIONS;

type Outcome = { ok: true; value: unknown } | { ok: false; error: unknown };

function outcome(run: () => unknown): Outcome {
  try {
    return { ok: true, value: run() };
  } catch (error) {
    return { ok: false, error };
  }
}

function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || typeof a !== "object" || a === null || b === null) return false;
  if (Array.isArray(a)) {
    return (
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((entry, index) => sameValue(entry, b[index]))
    );
  }
  const ca = (a as object).constructor;
  const cb = (b as object).constructor;
  if (ca !== cb || (ca !== Object && ca !== undefined)) return false;
  const ka = Object.keys(a as object);
  const kb = Object.keys(b as object);
  return (
    ka.length === kb.length &&
    ka.every(
      (key) =>
        Object.hasOwn(b as object, key) &&
        sameValue((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
    )
  );
}

function sameOutcome(a: Outcome, b: Outcome): boolean {
  if (a.ok !== b.ok) return false;
  if (a.ok && b.ok) return sameValue(a.value, b.value);
  return true;
}

function show(o: Outcome): string {
  if (!o.ok)
    return `error ${o.error instanceof Error ? o.error.message.split("\n")[0] : String(o.error)}`;
  return `${typeof o.value} ${String(o.value)}`;
}

/** Phrases of every frame-gate corpus: every PHRASE_EVERY-th entry, at least one a corpus. */
const PHRASE_EVERY = 12;

describe("frame expressions compile and match the interpreter", () => {
  it("compiles every frame expression of every bundled rulepack, once, and says so", () => {
    for (const frontendId of listBundledFrontendIds()) {
      const spec = loadBundledRulepackSpec(frontendId);
      const plan = frameExpressionPlan(spec);
      expect(plan, frontendId).toBeDefined();
      if (!plan) continue;
      const distinct = new Set(frameProgramExpressions(spec));
      expect([...plan.interpreted], frontendId).toEqual([]);
      expect(plan.compiled.size, frontendId).toBe(distinct.size);
      const [entry] = plan.diagnostics.getEntries();
      expect(entry?.level).toBe("info");
      expect(entry?.code).toBe("CEL_EXPRESSION_PLAN");
      expect(entry?.data).toEqual({ compiled: distinct.size, interpreted: [] });
      // The plan belongs to the compiled rulepack: the same object every time.
      expect(frameExpressionPlan(loadBundledRulepackSpec(frontendId))).toBe(plan);
    }
    // DECtalk's frame programs: 769 distinct expressions (its program `unit`
    // and `frame_ms`, evaluated once per Item or run, are not in the plan).
    expect(frameExpressionPlan(loadBundledRulepackSpec("dectalk-english"))?.compiled.size).toBe(
      769,
    );
  });

  it("gives the interpreter's value, type and errors on recorded frame contexts", () => {
    let phrases = 0;
    for (const { corpus } of FRAME_GATE_CORPORA) {
      corpus.entries.forEach((entry, index) => {
        if (index % PHRASE_EVERY !== 0) return;
        phrases += 1;
        textToKlattTrackDetailed(entry.text, undefined, corpus.defaults?.transitionMs ?? 30, {
          frontendId: "dectalk-english",
          ...(corpus.defaults?.voiceId ? { speaker: corpus.defaults.voiceId } : {}),
        });
      });
    }
    expect(phrases).toBeGreaterThan(FRAME_GATE_CORPORA.length);

    // Unit features and tail_frames: every one compared, live.
    const spec = loadBundledRulepackSpec("dectalk-english");
    const programs = spec.frame_programs as Record<
      string,
      { features?: Record<string, { value?: unknown }>; tail_frames?: unknown }
    >;
    const unitExpressions = new Set<string>();
    for (const program of Object.values(programs)) {
      for (const declaration of Object.values(program.features ?? {})) {
        if (typeof declaration.value === "string") unitExpressions.add(declaration.value);
      }
      if (typeof program.tail_frames === "string") unitExpressions.add(program.tail_frames);
    }
    expect(recorder.liveMismatches).toEqual([]);
    expect([...unitExpressions].filter((e) => !recorder.liveCompared.has(e))).toEqual([]);

    // The frame machine: every expression on every snapshot.
    const frameExpressions = frameProgramExpressions(spec).filter((e) => !unitExpressions.has(e));
    expect(recorder.frameSnapshots.length).toBeGreaterThan(500);
    const functions = FRAME_FUNCTIONS as Record<string, unknown>;
    const mismatches: string[] = [];
    let compared = 0;
    for (const expression of new Set(frameExpressions)) {
      const closure = compiler.compileCelExpression(expression);
      expect(closure, expression).not.toBeNull();
      if (!closure) continue;
      for (const snapshot of recorder.frameSnapshots as Snapshot[]) {
        const mine = outcome(() => coerceCelResult(closure(snapshot, functions)));
        const theirs = outcome(() => evaluateExpression(expression, snapshot, functions));
        compared += 1;
        if (!sameOutcome(mine, theirs) && mismatches.length < 50) {
          mismatches.push(
            `${expression} @ frame ${(snapshot.f as { frame: number }).frame}: ${show(mine)} vs ${show(theirs)}`,
          );
        }
      }
    }
    expect(mismatches).toEqual([]);
    expect(compared).toBeGreaterThan(0);
  }, 600_000);
});
