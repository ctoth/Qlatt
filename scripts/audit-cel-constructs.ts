/** Reproducible source inventory and native dialect spike for #85.
 * Run: node --loader ts-node/esm/transpile-only --experimental-specifier-resolution=node scripts/audit-cel-constructs.ts
 */

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { type ASTNode, Environment } from "@marcbachmann/cel-js";
import { load } from "js-yaml";
import {
  CEL_FUNCTION_CATALOG,
  evaluateExpression,
} from "../src/declarative-frontend/cel-expressions";
import { parseDslSpec } from "../src/declarative-frontend/parser";
import { createCelEvaluator } from "../src/semantics/cel-evaluator";
import { registerNumericBuiltins } from "../src/semantics/register-builtins";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const output = resolve(root, "investigations/cel-prototype-rust");
const parser = new Environment({
  unlistedVariablesAreDyn: true,
  homogeneousAggregateLiterals: false,
  enableOptionalTypes: true,
});
function artifact(name: string, content: string): void {
  const path = resolve(output, name);
  if (process.argv.includes("--check")) {
    if (readFileSync(path, "utf8") !== content)
      throw new Error(`Stale CEL audit artifact: ${name}`);
  } else writeFileSync(path, content);
}
type RecordValue = Record<string, unknown>;
const record = (value: unknown): value is RecordValue =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const slash = (path: string) => path.replaceAll("\\", "/");
const cell = (value: unknown) => String(value).replaceAll("|", "\\|").replaceAll("\n", " ");
function files(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const path = resolve(directory, entry.name);
      return entry.isDirectory() ? files(path) : /\.ya?ml$/.test(entry.name) ? [path] : [];
    })
    .sort();
}
export type Occurrence = { file: string; path: string; expression: string };

// Executable leaves mirror parser.ts, hrg/rule-engine.ts evaluateStructured,
// and text-recognition.ts. Data tables, citations, regex recognizers and tags
// outside expression-valued structures are deliberately not parsed as CEL.
const leaves = new Set([
  "expr",
  "where",
  "when",
  "value",
  "default",
  "at",
  "fields",
  "duration_frames",
  "range_left",
  "range_right",
  "boundary",
  "target",
  "output",
  "speak",
  "vocabulary_keys",
  "body",
  "start_ms",
  "end_ms",
  "start_ratio",
  "end_ratio",
  "prefix_ms",
  "suffix_ms",
]);
const structures = new Set(["define", "params"]);
export function collectExpressions(
  value: unknown,
  path = "",
  structured = false,
): { path: string; expression: string }[] {
  if (typeof value === "string") return value.trim() ? [{ path, expression: value }] : [];
  if (Array.isArray(value))
    return value.flatMap((entry, i) => collectExpressions(entry, `${path}[${i}]`, structured));
  if (!record(value)) return [];
  return Object.entries(value).flatMap(([key, entry]) => {
    const child = path ? `${path}.${key}` : key;
    if (structured) return collectExpressions(entry, child, true);
    if (path === "predicates") return collectExpressions(entry, child);
    if (key === "insert" && path.endsWith(".splice") && Array.isArray(entry)) {
      return entry.flatMap((item, index) => {
        if (!record(item)) return [];
        const segment = record(item.segment) ? item.segment : item;
        return Object.entries(segment).flatMap(([field, expression]) =>
          ["copy_from", "copy_fields"].includes(field)
            ? []
            : collectExpressions(
                expression,
                `${child}[${index}].${record(item.segment) ? "segment." : ""}${field}`,
                true,
              ),
        );
      });
    }
    if (leaves.has(key) || structures.has(key))
      return collectExpressions(
        entry,
        child,
        structures.has(key) || key === "value" || key === "default",
      );
    if (record(entry) || Array.isArray(entry)) {
      if (
        [
          "citations",
          "description",
          "copy_fields",
          "allowed_types",
          "params",
          "for_each_field",
        ].includes(key)
      )
        return [];
      return collectExpressions(entry, child);
    }
    return [];
  });
}

export function constructs(ast: ASTNode): string[] {
  const found = new Set<string>();
  function visit(value: unknown): void {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (!record(value) || typeof value.op !== "string") return;
    const node = value as unknown as ASTNode;
    if (node.op === "value") found.add(`literal:${node.args === null ? "null" : typeof node.args}`);
    else if (node.op === "call") {
      found.add(`call:${node.args[0]}/${node.args[1].length}`);
      // These host helpers evaluate a quoted CEL condition in a scan context.
      const argument =
        node.args[1][
          node.args[0] === "look_back_where" ? 2 : node.args[0] === "find_within_word" ? 1 : -1
        ];
      if (argument?.op === "value" && typeof argument.args === "string")
        visit(parser.parse(argument.args).ast);
    } else if (node.op === "rcall") found.add(`receiver:${node.args[0]}/${node.args[2].length}`);
    else found.add(`operator:${node.op}`);
    visit(node.args);
  }
  visit(ast);
  return [...found].sort();
}

type Probe = {
  id: string;
  expression: string;
  context: RecordValue;
  surface?: "semantics";
  bindings?: string;
  referenceExpression?: string;
};
const probes: Probe[] = [];
function probe(
  id: string,
  expression: string,
  context: RecordValue = {},
  extra: Partial<Probe> = {},
): void {
  probes.push({ id, expression, context, ...extra });
}
const operatorProbes: Record<string, string> = {
  "literal:bigint": "1",
  "literal:number": "1.5",
  "literal:string": "'a'",
  "literal:boolean": "true",
  "literal:null": "null",
  "operator:id": "x",
  "operator:.": "obj.x",
  "operator:[]": "[3, 4][1]",
  "operator:list": "[1, 'a', null]",
  "operator:map": "{'a': 1}",
  "operator:?:": "true ? 1 : 2",
  "operator:||": "false || true",
  "operator:&&": "true && false",
  "operator:!_": "!true",
  "operator:-_": "-2",
  "operator:+": "1 + 2",
  "operator:-": "3 - 2",
  "operator:*": "3 * 2",
  "operator:/": "5 / 2",
  "operator:%": "5 % 2",
  "operator:==": "1 == 1",
  "operator:!=": "1 != 2",
  "operator:<": "1 < 2",
  "operator:<=": "1 <= 2",
  "operator:>": "2 > 1",
  "operator:>=": "2 >= 1",
  "operator:in": "1 in [1, 2]",
  "operator:.?": "obj.?missing.orValue(0)",
};
for (const [id, expression] of Object.entries(operatorProbes))
  probe(id, expression, { x: 3, obj: { x: 4 } });
const nativeProbes: Record<string, string> = {
  "call:has/1": "has(obj.missing)",
  "call:size/1": "size([1,2])",
  "call:double/1": "double('2.5')",
  "call:string/1": "string(2)",
  "receiver:map/2": "[1,2].map(x, x * 2)",
  "receiver:map/3": "[1,2].map(x, x > 1, x * 2)",
  "receiver:filter/2": "[1,2].filter(x, x > 1)",
  "receiver:all/2": "[1,2].all(x, x > 0)",
  "receiver:exists/2": "[1,2].exists(x, x == 2)",
  "receiver:exists_one/2": "[1,2].exists_one(x, x == 2)",
  "receiver:join/0": "['a','b'].join()",
  "receiver:join/1": "['a','b'].join('-')",
  "receiver:startsWith/1": "'abc'.startsWith('ab')",
  "receiver:endsWith/1": "'abc'.endsWith('bc')",
};
for (const [id, expression] of Object.entries(nativeProbes)) probe(id, expression, { obj: {} });
for (const op of ["+", "-", "*", "/", "%", "==", "!=", "<", "<=", ">", ">="]) {
  probe(`mixed:${op}`, `x ${op} 2`, { x: 5.5 });
  probe(`mixed-reverse:${op}`, `2 ${op} x`, { x: 5.5 });
}
probe("double-remainder", "5.5 % 2.0");
probe("short-circuit", "false && obj.missing", { obj: {} });
probe("missing-field", "obj.missing", { obj: {} });
probe("null-presence", "has(obj.x)", { obj: { x: null } });
probe("corpus-optional-has", "has(current.?A10) ? current.A10 : 0", { current: { A10: 1 } });
probe("map-scope", "[1,2].map(x, [3].map(x, x)[0] + x)");
probe("host-round", "round(-2.5)", {}, { bindings: "spike" });
probe("explicit-number-adapter", "double(x) + double(2)", { x: 5.5 });
probe("regex-lookahead", "matches('ab', 'a(?=b)')");
probe("utf16-substring", "substring('😀x', 2)");
probe("regex-replacement", "regexReplace('ab12', '([a-z]+)([0-9]+)', '$2-$1', 'g')");
probe("regex-split", "regexSplit('a1b', '([0-9])')");
probe("literal-pattern", "literalPattern(['a.b', 'c+d'])");
probe("size-unicode", "size('😀')");
probe("mixed-equal", "x == 2", { x: 2 });
probe("mixed-equal-reverse", "2 == x", { x: 2 });
probe(
  "bound-mixed-add",
  "qlattAdd(x, 2)",
  { x: 5.5 },
  { bindings: "spike", referenceExpression: "x + 2" },
);
probe("bound-int-add", "qlattAdd(1, 2)", {}, { bindings: "spike", referenceExpression: "1 + 2" });
probe("bound-mod", "mod(-1, 12)", {}, { bindings: "spike" });
probe("bound-mod-zero", "mod(1, 0)", {}, { bindings: "spike" });
for (const [id, expression] of Object.entries({
  "call:isTrue/2": "isTrue({}, 'x')",
  "call:lower/1": "lower('AB')",
  "call:get/3": "get({}, 'x', 1)",
  "call:floor/1": "floor(1.5)",
  "call:ceil/1": "ceil(1.5)",
  "call:round/1": "round(-2.5)",
  "call:mod/2": "mod(-1,12)",
  "call:split/2": "split('a,b', ',')",
  "call:substring/2": "substring('abc', 1)",
  "call:substring/3": "substring('abc', 0, 2)",
  "call:matches/2": "matches('abc', 'b')",
  "call:regexReplace/4": "regexReplace('a', 'a', 'b', 'g')",
  "call:regexSplit/2": "regexSplit('a1b', '[0-9]')",
  "call:literalPattern/1": "literalPattern(['a.b'])",
}))
  probe(id, expression);
for (const [id, expression] of Object.entries({
  "call:dbToLinear/1": "dbToLinear(60)",
  "call:dbToLinearKlsyn/1": "dbToLinearKlsyn(60)",
  "call:proximity/1": "proximity(100)",
  "call:min/1": "min(3)",
  "call:min/2": "min(3,2)",
  "call:max/1": "max(3)",
  "call:max/2": "max(3,2)",
  "call:pow/2": "pow(2,3)",
  "call:exp/1": "exp(1)",
  "call:sqrt/1": "sqrt(4)",
  "call:abs/1": "abs(-2)",
  "call:log/1": "log(1)",
  "call:resonatorMagnitudeDb/4": "resonatorMagnitudeDb(500,500,60,22050)",
}))
  probe(id, expression, {}, { surface: "semantics" });

function main(): void {
  const referencePackage = JSON.parse(
    readFileSync(resolve(root, "node_modules/@marcbachmann/cel-js/package.json"), "utf8"),
  );
  if (referencePackage.version !== "8.0.0")
    throw new Error(
      `Reference version changed: expected cel-js 8.0.0, got ${referencePackage.version}; review and repin the audit`,
    );
  const occurrences: Occurrence[] = [];
  const macros = new Set<string>();
  const sources = [
    ...files(resolve(root, "public/experiments")).filter((path) => path.endsWith("semantics.yaml")),
    ...files(resolve(root, "public/rules")),
  ];
  for (const file of sources) {
    const document = load(readFileSync(file, "utf8"));
    if (!record(document)) continue;
    if (record(document.functions))
      for (const name of Object.keys(document.functions)) macros.add(name);
    const surface: RecordValue = {};
    if (file.endsWith("semantics.yaml")) surface.realize = document.realize;
    else {
      // Use production template expansion, but preserve unexpanded function
      // definitions: includes may supply macro names in a different file.
      const expanded = parseDslSpec({ ...document, functions: undefined });
      for (const key of ["rules", "predicates", "patterns", "text_recognition"])
        surface[key] = (expanded as RecordValue)[key];
      if (record(document.functions))
        surface.functions = Object.fromEntries(
          Object.entries(document.functions).map(([name, definition]) => [
            name,
            record(definition) ? { body: definition.body } : definition,
          ]),
        );
    }
    for (const entry of collectExpressions(surface))
      occurrences.push({ file: slash(relative(root, file)), ...entry });
  }
  const unique = new Map<string, Occurrence[]>();
  for (const occurrence of occurrences)
    unique.set(occurrence.expression, [...(unique.get(occurrence.expression) ?? []), occurrence]);
  const expressions = [...unique]
    .sort(([a], [b]) => a.localeCompare(b, "en"))
    .map(([expression, locations], i) => {
      try {
        return {
          id: `e${i}`,
          expression,
          locations: locations.map(({ file, path }) => ({ file, path })),
          constructs: constructs(parser.parse(expression).ast),
        };
      } catch (error) {
        throw new Error(
          `CEL extraction failed at ${locations[0].file}:${locations[0].path}: ${expression}`,
          { cause: error },
        );
      }
    });
  const semantics = createCelEvaluator();
  registerNumericBuiltins(semantics);
  const reference = probes.map((entry) => {
    try {
      const value =
        entry.surface === "semantics"
          ? semantics.evaluate(entry.referenceExpression ?? entry.expression, {
              params: entry.context,
              constants: {},
            } as never)
          : evaluateExpression(entry.referenceExpression ?? entry.expression, entry.context, {});
      return {
        ...entry,
        value: JSON.parse(
          JSON.stringify(value, (_key, x) =>
            typeof x === "bigint" ? Number(x) : x instanceof Map ? Object.fromEntries(x) : x,
          ),
        ),
      };
    } catch (error) {
      return { ...entry, error: String(error) };
    }
  });
  const numericNames: string[] = [];
  registerNumericBuiltins({
    evaluate: () => 0,
    references: () => [],
    registerFunction: (name) => {
      numericNames.push(name);
    },
  });
  const knownFunctions = new Set([
    ...CEL_FUNCTION_CATALOG.map((entry) => entry.name),
    ...numericNames,
    ...macros,
  ]);
  for (const expression of expressions)
    for (const construct of expression.constructs) {
      if (
        /^(call|receiver):/.test(construct) &&
        !knownFunctions.has(construct.split(":")[1].split("/")[0])
      )
        throw new Error(`Unclassified function: ${construct}`);
    }
  artifact(
    "input.json",
    `${JSON.stringify(
      {
        sources: sources.map((path) => ({
          path: slash(relative(root, path)),
          sha256: createHash("sha256")
            .update(readFileSync(path, "utf8").replaceAll("\r\n", "\n"))
            .digest("hex"),
        })),
        expressions,
        probes: reference,
      },
      null,
      2,
    )}\n`,
  );
  const rust = spawnSync(
    "cargo",
    [
      "run",
      "--release",
      "--quiet",
      "--locked",
      "--manifest-path",
      resolve(output, "Cargo.toml"),
      "--",
      resolve(output, "input.json"),
    ],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  if (rust.status !== 0) throw new Error(rust.stderr || rust.error?.message || "Rust spike failed");
  const results = JSON.parse(rust.stdout);
  artifact("results.json", `${JSON.stringify(results, null, 2)}\n`);
  const matrix = [...new Set(expressions.flatMap((entry) => entry.constructs))]
    .sort()
    .map((construct) => {
      const expected = reference.find((entry) => entry.id === construct);
      const actual = results.probes.find((entry: { id: string }) => entry.id === construct);
      const numericGap = /^operator:[+*/%-]$/.test(construct);
      const unicodeGap = construct === "call:size/1";
      const supported =
        !numericGap &&
        !unicodeGap &&
        expected &&
        actual &&
        !("error" in expected) &&
        !actual.error &&
        JSON.stringify(expected.value) === JSON.stringify(actual.value);
      const name = construct.split(":")[1].split("/")[0];
      const evidence = numericGap
        ? "Same-type probe passes; mixed operands fail (see execution probes)"
        : unicodeGap
          ? "Lists pass; Unicode string size fails"
          : expected
            ? construct
            : macros.has(name)
              ? "Authored macro: expand before native compilation"
              : "Requires Qlatt host binding; see builtins.md";
      return {
        construct,
        status: supported ? "supported" : "unsupported",
        evidence,
        expressions: expressions.filter((entry) => entry.constructs.includes(construct)).length,
      };
    });
  const lines = [
    "# CEL construct audit",
    "",
    "Generated by `scripts/audit-cel-constructs.ts`; cel-rust crate `cel = 0.14.5` with enable_optional_syntax(true); cel-js 8.0.0 with Qlatt's environment configuration.",
    "",
    `${sources.length} YAML files scanned; ${occurrences.length} executable occurrences; ${expressions.length} distinct expressions.`,
    "",
    "Raw source inventory after production foreach expansion; includes/inheritance are covered by scanning every file, including abstract parents. Macro calls and bodies are both retained. Source paths and full expressions are in input.json. A native compile success is syntax evidence only, never proof of host-function support.",
    "",
    "Supported means the representative native execution probe matches the Qlatt reference. Unsupported means a host binding, preprocessing or dialect adaptation is required. Numeric mixed-type exceptions are recorded separately below and qualify operator support.",
    "",
    "| Construct | Status | Expressions | Evidence |",
    "| --- | --- | ---: | --- |",
    ...matrix.map(
      (row) =>
        `| \`${cell(row.construct)}\` | ${row.status} | ${row.expressions} | ${cell(row.evidence)} |`,
    ),
    "",
    "## Execution probes",
    "",
    "| Probe | Parity | Qlatt | Rust |",
    "| --- | --- | --- | --- |",
  ];
  for (const expected of reference) {
    const actual = results.probes.find((entry: { id: string }) => entry.id === expected.id);
    const parity =
      "error" in expected
        ? Boolean(actual.error)
        : !actual.error && JSON.stringify(expected.value) === JSON.stringify(actual.value);
    lines.push(
      `| ${cell(expected.id)} | ${parity ? "pass" : "FAIL"} | ${"error" in expected ? "error" : cell(JSON.stringify(expected.value))} | ${cell(actual.error ?? JSON.stringify(actual.value))} |`,
    );
  }
  const failures = results.compilation.filter((entry: { compiled: boolean }) => !entry.compiled);
  lines.push(
    "",
    `Rust syntax: ${results.compilation.length - failures.length}/${results.compilation.length} compiled. Failures are recorded verbatim in results.json.`,
    "",
    "The corpus-optional-has probe also errors in the reference; error/value parity does not establish equivalent error messages or timing. Valid optional access is tested separately with Rust's optional-syntax setting enabled.",
    "",
    "| Rejected expression | First source location |",
    "| --- | --- |",
    ...failures.map((failure: { id: string }) => {
      const expression = expressions.find((entry) => entry.id === failure.id)!;
      return `| \`${cell(expression.expression)}\` | ${cell(expression.locations[0].file)}:${cell(expression.locations[0].path)} |`;
    }),
    "",
    "## Registered rule catalog",
    "",
    "Includes unused entries so native registration is not limited to the current corpus.",
    "",
    "| Function | Arities | Owner |",
    "| --- | --- | --- |",
    ...CEL_FUNCTION_CATALOG.map(
      (entry) => `| ${entry.name} | ${entry.arities.join(", ")} | ${entry.binding} |`,
    ),
  );
  lines.push(
    "",
    "## Semantics numeric registry",
    "",
    numericNames.map((name) => `\`${name}\``).join(", "),
    "",
    "Normative definitions for both registries are in [builtins.md](builtins.md). Macro definitions are retained with source locations in input.json.",
  );
  artifact("report.md", `${lines.join("\n")}\n`);
  console.log(
    `${expressions.length} expressions, ${matrix.length} constructs; ${failures.length} Rust parse failures. Report: investigations/cel-prototype-rust/report.md`,
  );
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
