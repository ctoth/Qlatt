#!/usr/bin/env node
/**
 * Differential reference cases for the native semantics evaluator (#238).
 *
 * For every experiment directory under public/experiments this loads the
 * experiment the way the app does (`loadExperimentConfig`: inheritance,
 * `realize_each`, `formantBanks` and preparation checks), then evaluates
 * generated frames with the TypeScript reference — `buildStaticContext`,
 * `buildFrameContext` (src/klatt-interpreter.ts) and the configured
 * topological evaluator (src/semantics/evaluator-factory.ts) — and writes the
 * prepared document, its source attribution, the frames and the reference
 * results as fixtures. crates/qlatt-semantics/tests/differential.rs evaluates
 * the same frames natively and compares. The contract is
 * crates/qlatt-semantics/tests/fixtures/differential/README.md.
 *
 * Usage:
 *   node --loader ts-node/esm/transpile-only --experimental-specifier-resolution=node \
 *     scripts/semantics-differential.ts [--out <dir>]
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { type ASTNode, Environment } from "@marcbachmann/cel-js";
import { createDiagnostics } from "../src/diagnostics";
import { loadExperimentConfig } from "../src/experiments/load-experiment-config";
import { buildFrameContext, buildStaticContext } from "../src/klatt-interpreter";
import { createProvenanceCollector } from "../src/provenance";
import { createConfiguredEvaluator } from "../src/semantics/evaluator-factory";
import type {
  ConstantValue,
  ParamValue,
  RealizationRule,
  SemanticsDocument,
} from "../src/semantics/types";

export const FIXTURE_DIR = "crates/qlatt-semantics/tests/fixtures/differential";
export const CONTRACT_VERSION = 1;
export const SAMPLE_RATE = 44100;

/**
 * Builtins whose results come from a platform math library (pow, exp, log,
 * log10, sin, cos). V8 and the native C library need not round them
 * identically; every other operation the semantics dialect uses (+ - * /,
 * truncating remainder, sqrt, abs, floor, ceil, round, mod, min, max, table
 * lookups) is exactly rounded or exact in both. See the fixture README.
 */
export const TRANSCENDENTAL_FUNCTIONS = new Set([
  "pow",
  "exp",
  "log",
  "dbToLinear",
  "resonatorMagnitudeDb",
]);

/** Per-operation numeric tolerance; see README.md "Tolerances". */
export const TOLERANCES = {
  exact: { relative: 0, absolute: 0 },
  transcendental: { relative: 1e-12, absolute: 1e-12 },
} as const;

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/** Fixture encoding of a reference value (mirrored by `encode_value` in Rust). */
export function encodeValue(value: unknown): Json {
  if (typeof value === "number") {
    if (Number.isNaN(value)) return { $f64: "NaN" };
    if (value === Number.POSITIVE_INFINITY) return { $f64: "Infinity" };
    if (value === Number.NEGATIVE_INFINITY) return { $f64: "-Infinity" };
    if (Object.is(value, -0)) return { $f64: "-0" };
    return value;
  }
  if (typeof value === "bigint") return { $int: value.toString() };
  if (value === null || typeof value === "boolean" || typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(encodeValue);
  if (value instanceof Map) {
    return Object.fromEntries(
      [...value.entries()]
        .map(([key, entry]) => [String(key), encodeValue(entry)] as const)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    );
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (record.constructor?.name === "UnsignedInt" && "value" in record) {
      return { $uint: String(record.value) };
    }
    return Object.fromEntries(
      Object.keys(record)
        .sort()
        .map((key) => [key, encodeValue(record[key])]),
    );
  }
  return { $unsupported: String(value) };
}

export type ErrorKind =
  | "builtin"
  | "unknown_variable"
  | "no_such_key"
  | "division_by_zero"
  | "modulo_by_zero"
  | "integer_overflow"
  | "no_such_overload"
  | "no_matching_overload"
  | "unclassified";

/**
 * Reference side of the error-kind contract (`classify` in
 * crates/qlatt-semantics/src/error.rs). Only the first line is classified:
 * cel-js appends a source excerpt to engine errors.
 */
export function classifyReferenceError(message: string): ErrorKind {
  const line = message.split("\n")[0];
  if (/^[A-Za-z]+ expected finite numeric argument at index \d+$/.test(line)) return "builtin";
  if (line === "mod(a, b): zero divisor") return "builtin";
  if (line.startsWith("Unknown variable: ")) return "unknown_variable";
  if (line.startsWith("No such key: ")) return "no_such_key";
  if (line === "division by zero") return "division_by_zero";
  if (line === "modulo by zero") return "modulo_by_zero";
  if (line.startsWith("integer overflow")) return "integer_overflow";
  if (line.startsWith("found no matching overload for ")) return "no_matching_overload";
  if (
    line.startsWith("no such overload: ") ||
    line.startsWith("Logical operator requires bool operands") ||
    line.startsWith("Ternary condition must be bool")
  ) {
    return "no_such_overload";
  }
  return "unclassified";
}

const parser = new Environment({
  unlistedVariablesAreDyn: true,
  homogeneousAggregateLiterals: false,
  enableOptionalTypes: true,
});

function visitAst(ast: unknown, visit: (node: ASTNode) => void): void {
  if (Array.isArray(ast)) {
    for (const child of ast) visitAst(child, visit);
  } else if (ast && typeof ast === "object" && typeof (ast as ASTNode).op === "string") {
    visit(ast as ASTNode);
    visitAst((ast as ASTNode).args, visit);
  }
}

function ruleOf(rule: RealizationRule | string): RealizationRule {
  return typeof rule === "string" ? { expr: rule } : rule;
}

/**
 * The tolerance class of each rule: transcendental when its expression calls a
 * platform-math builtin or reads a realized value that does.
 */
export function toleranceClasses(
  semantics: SemanticsDocument,
): Record<string, keyof typeof TOLERANCES> {
  const realize = semantics.realize ?? {};
  const memo = new Map<string, boolean>();
  const tainted = (name: string, stack: Set<string>): boolean => {
    const known = memo.get(name);
    if (known !== undefined) return known;
    if (stack.has(name)) return false;
    stack.add(name);
    const { expr } = ruleOf(realize[name]);
    // Identifiers are read conservatively (a comprehension variable that
    // shares a rule's name also taints); unchecked probe expressions parse.
    let result = false;
    const roots = new Set<string>();
    visitAst(parser.parse(expr).ast, (node) => {
      if (node.op === "call" && TRANSCENDENTAL_FUNCTIONS.has(node.args[0] as string)) {
        result = true;
      }
      if (node.op === "id") roots.add(node.args as string);
    });
    if (!result) {
      result = [...roots].some((root) => Object.hasOwn(realize, root) && tainted(root, stack));
    }
    stack.delete(name);
    memo.set(name, result);
    return result;
  };
  return Object.fromEntries(
    Object.keys(realize).map((name) => [
      name,
      tainted(name, new Set()) ? "transcendental" : "exact",
    ]),
  );
}

function nextAfter(x: number, direction: 1 | -1): number {
  if (Number.isNaN(x) || !Number.isFinite(x)) return x;
  if (x === 0) return direction * Number.MIN_VALUE;
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, x);
  const bits = view.getBigUint64(0);
  view.setBigUint64(0, x > 0 === direction > 0 ? bits + 1n : bits - 1n);
  return view.getFloat64(0);
}

function numericOperand(node: ASTNode, constants: Record<string, ConstantValue>): number | null {
  if (node.op === "value") {
    if (typeof node.args === "number") return node.args;
    if (typeof node.args === "bigint") return Number(node.args);
    return null;
  }
  const path: string[] = [];
  let cursor: ASTNode = node;
  while (cursor.op === "." || cursor.op === ".?") {
    path.unshift(cursor.args[1] as string);
    cursor = cursor.args[0] as ASTNode;
  }
  if (cursor.op !== "id" || !Object.hasOwn(constants, cursor.args as string)) return null;
  let value: unknown = constants[cursor.args as string];
  for (const member of path) {
    if (value === null || typeof value !== "object" || !Object.hasOwn(value, member)) return null;
    value = (value as Record<string, unknown>)[member];
  }
  return typeof value === "number" ? value : null;
}

const COMPARISONS = new Set(["<", "<=", ">", ">=", "==", "!="]);

export interface Frame {
  id: string;
  why: string;
  params: Record<string, Json>;
}

/**
 * Frames: the defaults; every ranged input at its range minimum, midpoint and
 * maximum; non-finite inputs; and, for every comparison of an input with a
 * literal or numeric constant, the boundary value and its neighbouring
 * doubles (branch boundaries).
 */
export function generateFrames(semantics: SemanticsDocument): Frame[] {
  const params = semantics.params ?? {};
  const constants = semantics.constants ?? {};
  const ranged = Object.entries(params).filter(([, definition]) => definition.range);
  const frames: Frame[] = [{ id: "defaults", why: "parameter defaults only", params: {} }];
  if (ranged.length > 0) {
    for (const [id, pick] of [
      ["range-min", (range: [number, number]) => range[0]],
      ["range-mid", (range: [number, number]) => (range[0] + range[1]) / 2],
      ["range-max", (range: [number, number]) => range[1]],
    ] as const) {
      frames.push({
        id,
        why: `every ranged input at its ${id.slice(6)}`,
        params: Object.fromEntries(ranged.map(([name, def]) => [name, pick(def.range!)])),
      });
    }
    frames.push({
      id: "nan-inputs",
      why: "every ranged input NaN (invalid builtin inputs, range diagnostics)",
      params: Object.fromEntries(ranged.map(([name]) => [name, encodeValue(Number.NaN)])),
    });
    frames.push({
      id: "infinite-inputs",
      why: "every ranged input +Infinity",
      params: Object.fromEntries(
        ranged.map(([name]) => [name, encodeValue(Number.POSITIVE_INFINITY)]),
      ),
    });
  }
  const boundaries = new Map<string, Set<number>>();
  for (const rule of Object.values(semantics.realize ?? {})) {
    visitAst(parser.parse(ruleOf(rule).expr).ast, (node) => {
      if (!COMPARISONS.has(node.op)) return;
      const [left, right] = node.args as [ASTNode, ASTNode];
      for (const [input, other] of [
        [left, right],
        [right, left],
      ]) {
        if (input.op !== "id" || !Object.hasOwn(params, input.args as string)) continue;
        const boundary = numericOperand(other, constants);
        if (boundary === null || !Number.isFinite(boundary)) continue;
        const name = input.args as string;
        if (!boundaries.has(name)) boundaries.set(name, new Set());
        boundaries.get(name)!.add(boundary);
      }
    });
  }
  for (const [name, values] of [...boundaries].sort(([a], [b]) => (a < b ? -1 : 1))) {
    for (const boundary of [...values].sort((a, b) => a - b)) {
      for (const [label, value] of [
        ["below", nextAfter(boundary, -1)],
        ["at", boundary],
        ["above", nextAfter(boundary, 1)],
      ] as const) {
        frames.push({
          id: `boundary:${name}:${label}:${boundary}`,
          why: `${name} ${label} the compared value ${boundary}`,
          params: { [name]: encodeValue(value) },
        });
      }
    }
  }
  return frames;
}

function decodeNumber(value: Json): number {
  if (typeof value === "number") return value;
  const tag = (value as { $f64?: string }).$f64;
  if (tag === "NaN") return Number.NaN;
  if (tag === "Infinity") return Number.POSITIVE_INFINITY;
  if (tag === "-Infinity") return Number.NEGATIVE_INFINITY;
  if (tag === "-0") return -0;
  throw new Error(`frame parameter is not a number: ${JSON.stringify(value)}`);
}

export interface FrameResult {
  frame: string;
  /** Compared values that differ from the defaults frame (all of them for it). */
  values: Record<string, Json>;
  /** Compared names present in the defaults frame but absent here. */
  absent: string[];
  errors: { rule: string; kind: ErrorKind; message: string }[];
  diagnostics: { code: string; name: string }[];
  provenance: number;
}

/** Evaluate one frame exactly as `createKlattScheduleCompiler` does. */
export function evaluateReference(
  semantics: SemanticsDocument,
  frame: Record<string, number>,
  sampleRate = SAMPLE_RATE,
) {
  const { topoEvaluator } = createConfiguredEvaluator();
  const constants = { ...(semantics.constants ?? {}) };
  const defaults = new Map<string, number>();
  for (const [name, definition] of Object.entries(semantics.params ?? {})) {
    if (typeof definition === "object" && definition !== null && "default" in definition) {
      defaults.set(name, definition.default as number);
    }
  }
  const diagnostics = createDiagnostics({ maxEntries: 100000 });
  const provenance = createProvenanceCollector();
  const result = topoEvaluator.evaluate(semantics, {
    diagnostics,
    provenance,
    params: buildFrameContext(buildStaticContext(constants, defaults, sampleRate), frame) as Record<
      string,
      ParamValue
    >,
    constants: semantics.constants ?? {},
  });
  return { result, diagnostics: diagnostics.getEntries(), provenance: provenance.getDecisions() };
}

export function comparedNames(semantics: SemanticsDocument, frame: Record<string, Json>): string[] {
  return [
    ...new Set([
      ...Object.keys(semantics.params ?? {}),
      ...Object.keys(semantics.realize ?? {}),
      "sampleRate",
      ...Object.keys(frame),
    ]),
  ];
}

export function referenceResults(semantics: SemanticsDocument, frames: Frame[]) {
  let base: Record<string, Json> = {};
  const results: FrameResult[] = [];
  let baseProvenance: { subject: string; citations: string[] }[] = [];
  for (const frame of frames) {
    const params = Object.fromEntries(
      Object.entries(frame.params).map(([name, value]) => [name, decodeNumber(value)]),
    );
    const { result, diagnostics, provenance } = evaluateReference(semantics, params);
    const values: Record<string, Json> = {};
    for (const name of comparedNames(semantics, frame.params)) {
      if (Object.hasOwn(result.values, name)) values[name] = encodeValue(result.values[name]);
    }
    const isBase = results.length === 0;
    if (isBase) {
      base = values;
      baseProvenance = provenance.map((record) => ({
        subject: record.subject,
        citations: record.citations,
      }));
    }
    results.push({
      frame: frame.id,
      values: isBase
        ? values
        : Object.fromEntries(
            Object.entries(values).filter(
              ([name, value]) => JSON.stringify(base[name]) !== JSON.stringify(value),
            ),
          ),
      absent: isBase ? [] : Object.keys(base).filter((name) => !Object.hasOwn(values, name)),
      errors: result.errors.map(({ name, error }) => ({
        rule: name,
        kind: classifyReferenceError(error),
        message: error.split("\n")[0],
      })),
      diagnostics: diagnostics
        .filter((entry) => entry.code !== undefined)
        .map((entry) => ({
          code: entry.code!,
          name: String((entry.data as { name?: unknown } | undefined)?.name ?? ""),
        })),
      provenance: provenance.length,
    });
  }
  return { results, baseProvenance };
}

function experimentIds(root = "public/experiments"): string[] {
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(root, entry.name, "semantics.yaml")))
    .map((entry) => entry.name)
    .sort();
}

/** Plain JSON copy of the prepared document (no undefined members). */
function documentJson(semantics: SemanticsDocument): Json {
  return JSON.parse(JSON.stringify(semantics)) as Json;
}

function realizeSources(sources: Record<string, unknown>): Record<string, Json> {
  return Object.fromEntries(
    Object.entries(sources)
      .filter(([path]) => path === "" || /^\/realize\/[^/]+$/.test(path))
      .map(([path, source]) => {
        const { resource, line, column } = source as {
          resource: string;
          line?: number;
          column?: number;
        };
        return [path, { resource, ...(line ? { line, column: column ?? 0 } : {}) }];
      }),
  );
}

function caseFixture(
  id: string,
  kind: "experiment" | "probe",
  semantics: SemanticsDocument,
  sources: Record<string, Json>,
  frames: Frame[],
): Record<string, Json> {
  const { topoEvaluator } = createConfiguredEvaluator();
  const { results, baseProvenance } = referenceResults(semantics, frames);
  return {
    contract: CONTRACT_VERSION,
    id,
    kind,
    sampleRate: SAMPLE_RATE,
    document: documentJson(semantics),
    sources,
    order: topoEvaluator.getEvaluationOrder(semantics),
    tolerance: toleranceClasses(semantics),
    frames: frames as unknown as Json,
    reference: results as unknown as Json,
    baseProvenance: baseProvenance as unknown as Json,
  };
}

/**
 * Dialect probes: the #238 acceptance behaviors as one synthetic document, so
 * the reference results of tests/dialect.rs are regenerated with the corpus.
 */
export function dialectProbeDocument(domain: Record<string, ConstantValue>): SemanticsDocument {
  const probes: Record<string, string> = {
    mixed_add: "x + 2",
    mixed_add_reverse: "2 + x",
    mixed_subtract: "x - 2",
    mixed_subtract_reverse: "2 - x",
    mixed_multiply: "x * 2",
    mixed_multiply_reverse: "2 * x",
    mixed_divide: "x / 2",
    mixed_divide_reverse: "2 / x",
    mixed_remainder: "x % 2",
    mixed_remainder_reverse: "2 % x",
    integer_division: "5 / 2",
    integer_remainder_negative: "-5 % 3",
    integer_division_by_zero: "5 / 0",
    integer_modulo_by_zero: "5 % 0",
    integer_overflow: "9223372036854775807 + 1",
    integer_literal: "7",
    double_remainder: "x % y",
    double_remainder_negative: "-5.5 % 2.0",
    double_division_by_zero: "x / 0",
    double_remainder_by_zero: "x % 0",
    negate: "-x",
    round_tie_positive: "round(2.5)",
    round_tie_negative: "round(-2.5)",
    round_small_negative: "round(-0.4)",
    round_input: "round(x)",
    floor_negative: "floor(-0.5)",
    ceil_negative: "ceil(-0.5)",
    mod_negative_dividend: "mod(-1, 12)",
    mod_negative_divisor: "mod(1, -12)",
    mod_zero_result: "mod(-12, 12)",
    mod_large_divisor: "mod(1, 1e20)",
    mod_zero_divisor: "mod(1, 0)",
    mod_input: "mod(x, 2)",
    invalid_string_argument: "dbToLinear('a')",
    missing_argument: "pow(1)",
    invalid_input: "sqrt(x)",
    extra_argument: "pow(1, 2, 3)",
    unknown_function: "nosuch(1)",
    ignored_second_argument: "dbToLinear(0, 'ignored')",
    min_zero_signs: "min(0.0, -0.0)",
    max_zero_signs: "max(-0.0, 0.0)",
    min_input: "min(x, y)",
    db_floor: "dbToLinear(-72)",
    db_above_floor: "dbToLinear(-71.9)",
    db_ceiling: "dbToLinear(200)",
    db_input: "dbToLinear(x)",
    klsyn_negative: "dbToLinearKlsyn(-0.5)",
    klsyn_index: "dbToLinearKlsyn(13)",
    klsyn_clamped: "dbToLinearKlsyn(1000)",
    proximity_below: "proximity(49.9)",
    proximity_start: "proximity(50)",
    proximity_end: "proximity(549.9)",
    proximity_above: "proximity(550)",
    resonator: "resonatorMagnitudeDb(1000, 500, 90, sampleRate)",
    missing_field: "m.missing",
    unknown_variable: "undefinedVar",
    has_missing: "has(m.missing) ? 1 : 2",
    optional_missing: "m.?missing.orValue(3)",
    dead_branch: "true ? 1 : undefinedVar",
    dead_and: "false && undefinedVar",
    dead_or: "true || undefinedVar",
    absorbed_or: "undefinedVar || true",
    absorbed_and: "undefinedVar && false",
    unabsorbed_or: "undefinedVar || false",
    non_bool_left: "x || true",
    non_bool_right: "true && x",
    failed_left_non_bool_right: "undefinedVar || x",
    non_bool_condition: "x ? 1 : 2",
    string_concatenation: "'a' + 'b'",
    string_number: "'a' + 1",
    comparison: "x < 6",
    comparison_reverse: "6 < x",
    equality_mixed: "x == 5",
    equality_mixed_reverse: "5 == x",
  };
  return {
    name: "dialect-probes",
    params: { x: { default: 5.5 }, y: { default: 2 } },
    constants: { ...domain, m: { a: 1 } },
    realize: {
      ...Object.fromEntries(Object.entries(probes).map(([name, expr]) => [name, { expr }])),
      realized_input: { expr: "mixed_add * 2", deps: ["mixed_add"], citations: ["probe"] },
    },
  };
}

const DOMAIN_KEYS = [
  "dbFloorDb",
  "dbCeilingDb",
  "dbPerDoubling",
  "ndbCor",
  "ndbCorBinHz",
  "ndbCorMinHz",
  "ndbCorMaxHz",
  "klsynAmpTable",
  "klsynAmpScale",
];

/**
 * Invalid documents. `native: true` cases are load errors the native
 * evaluator owns; `native: false` cases are rejected only by TypeScript
 * preparation (cel-js type checking), which native hosts rely on.
 */
function invalidDocuments(): Record<string, Json> {
  const { celEvaluator, topoEvaluator } = createConfiguredEvaluator();
  const cases: { id: string; why: string; native: boolean; document: SemanticsDocument }[] = [
    {
      id: "syntax-error",
      why: "unparseable expression",
      native: true,
      document: { name: "invalid", realize: { bad: "1 +" } },
    },
    {
      id: "dependency-cycle",
      why: "two rules declare each other",
      native: true,
      document: {
        name: "invalid",
        realize: { a: { expr: "b", deps: ["b"] }, b: { expr: "a", deps: ["a"] } },
      },
    },
    {
      id: "self-dependency",
      why: "a rule declares itself",
      native: true,
      document: { name: "invalid", realize: { s: { expr: "s", deps: ["s"] } } },
    },
    {
      id: "static-type-error",
      why: "ill-typed literal operands; cel-js type checking rejects it during preparation",
      native: false,
      document: { name: "invalid", realize: { t: "'a' + 1" } },
    },
  ];
  return {
    contract: CONTRACT_VERSION,
    cases: cases.map(({ id, why, native, document }) => {
      // prepareExperimentConfig's semantics checks, in its order.
      let rejection: { code: string; message: string } | null = null;
      for (const [name, rule] of Object.entries(document.realize ?? {})) {
        try {
          celEvaluator.references(ruleOf(rule).expr);
        } catch (error) {
          rejection = {
            code: "E_SEMANTICS_EXPRESSION",
            message: `${name}: ${String(error).split("\n")[0]}`,
          };
          break;
        }
      }
      if (!rejection) {
        try {
          topoEvaluator.getEvaluationOrder(document);
        } catch (error) {
          rejection = { code: "E_SEMANTICS_DEPENDENCY", message: (error as Error).message };
        }
      }
      return { id, why, native, document: documentJson(document), reference: rejection };
    }) as unknown as Json,
  };
}

export async function buildDifferentialFixtures(): Promise<Record<string, Record<string, Json>>> {
  const files: Record<string, Record<string, Json>> = {};
  const experiments: Json[] = [];
  let domain: Record<string, ConstantValue> | undefined;
  for (const id of experimentIds()) {
    let prepared: Awaited<ReturnType<typeof loadExperimentConfig>>;
    try {
      prepared = await loadExperimentConfig(id);
    } catch (error) {
      experiments.push({
        id,
        status: "rejected-by-preparation",
        reason: String(error instanceof Error ? error.message : error).split("\n")[0],
      });
      continue;
    }
    const semantics = prepared.semantics;
    if (id === "klatt80-baseline") {
      domain = Object.fromEntries(DOMAIN_KEYS.map((key) => [key, semantics.constants![key]]));
    }
    const frames = generateFrames(semantics);
    files[`${id}.json`] = caseFixture(
      id,
      "experiment",
      semantics,
      realizeSources(prepared.sources.semantics),
      frames,
    );
    experiments.push({ id, status: "compared", file: `${id}.json`, frames: frames.length });
  }
  if (!domain) throw new Error("klatt80-baseline supplies the probe amplitude domain");
  const probes = dialectProbeDocument(domain);
  files["dialect-probes.json"] = caseFixture("dialect-probes", "probe", probes, {}, [
    { id: "defaults", why: "x = 5.5, y = 2", params: {} },
    { id: "x-zero", why: "x = 0", params: { x: 0 } },
    { id: "x-five", why: "x = 5.0 (paired with integer division)", params: { x: 5 } },
    { id: "x-tie", why: "x = 0.49999999999999994", params: { x: 0.49999999999999994 } },
    { id: "x-nan", why: "x = NaN", params: { x: encodeValue(Number.NaN) } },
    { id: "x-infinite", why: "x = -Infinity", params: { x: encodeValue(-Infinity) } },
  ]);
  files["invalid-documents.json"] = invalidDocuments();
  files["index.json"] = {
    contract: CONTRACT_VERSION,
    generator: "scripts/semantics-differential.ts",
    sampleRate: SAMPLE_RATE,
    tolerances: TOLERANCES as unknown as Json,
    transcendentalFunctions: [...TRANSCENDENTAL_FUNCTIONS],
    experiments,
    probes: ["dialect-probes.json"],
    invalidDocuments: "invalid-documents.json",
  };
  return files;
}

export function serializeFixture(fixture: Record<string, Json>): string {
  return `${JSON.stringify(fixture, null, 1)}\n`;
}

async function main(argv: string[]): Promise<void> {
  const outIndex = argv.indexOf("--out");
  const out = outIndex >= 0 ? argv[outIndex + 1] : FIXTURE_DIR;
  if (!out) throw new Error("--out requires a directory");
  const files = await buildDifferentialFixtures();
  mkdirSync(out, { recursive: true });
  for (const [name, fixture] of Object.entries(files)) {
    writeFileSync(join(out, name), serializeFixture(fixture));
  }
  console.log(`Wrote ${Object.keys(files).length} fixture files to ${out}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
