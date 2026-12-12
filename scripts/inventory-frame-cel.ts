/** Inventory resolved frame-phase CEL, using the production rulepack loader. */
import { parse } from "@marcbachmann/cel-js";
import {
  listBundledFrontendIds,
  loadBundledRulepackSpec,
} from "../src/declarative-frontend/rule-pack.ts";

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

for (const frontend of listBundledFrontendIds()) {
  const spec = loadBundledRulepackSpec(frontend);
  const expressions = new Map<string, string[]>();
  const add = (path: string, value: unknown) => {
    if (typeof value !== "string") return;
    const owners = expressions.get(value) ?? [];
    owners.push(path);
    expressions.set(value, owners);
  };
  for (const [name, rule] of Object.entries(spec.rules)) {
    if (!record(rule) || rule.kind !== "frame") continue;
    add(`rules.${name}.unit`, rule.unit);
    add(`rules.${name}.when`, rule.when);
    if (Array.isArray(rule.set)) {
      for (const effect of rule.set) {
        if (record(effect)) add(`rules.${name}.set.${effect.register}`, effect.value);
      }
    }
  }
  for (const [name, program] of Object.entries(spec.frame_programs ?? {})) {
    if (!record(program)) continue;
    for (const key of ["unit", "frame_ms", "lead_in_frames", "tail_frames"]) {
      add(`programs.${name}.${key}`, program[key]);
    }
    if (record(program.features)) {
      for (const [feature, declaration] of Object.entries(program.features)) {
        if (record(declaration)) add(`programs.${name}.features.${feature}`, declaration.value);
      }
    }
    if (record(program.outputs)) {
      for (const [column, expression] of Object.entries(program.outputs)) {
        add(`programs.${name}.outputs.${column}`, expression);
      }
    }
    if (record(program.group)) {
      add(`programs.${name}.group.start`, program.group.start);
      if (record(program.group.totals)) {
        for (const [total, expression] of Object.entries(program.group.totals)) {
          add(`programs.${name}.group.totals.${total}`, expression);
        }
      }
    }
  }
  const operators = new Map<string, number>();
  const functions = new Map<string, number>();
  const visit = (value: unknown) => {
    if (Array.isArray(value)) {
      for (const child of value) visit(child);
    } else if (record(value)) {
      if (typeof value.op === "string") {
        operators.set(value.op, (operators.get(value.op) ?? 0) + 1);
        if ((value.op === "call" || value.op === "rcall") && Array.isArray(value.args)) {
          const name = String(value.args[0]);
          functions.set(name, (functions.get(name) ?? 0) + 1);
        }
        visit(value.args);
      } else {
        for (const child of Object.values(value)) visit(child);
      }
    }
  };
  for (const expression of expressions.keys()) visit(parse(expression).ast);
  console.log(
    JSON.stringify(
      {
        frontend,
        expressions: expressions.size,
        operators: Object.fromEntries([...operators].sort()),
        functions: Object.fromEntries([...functions].sort()),
        ...(process.argv.includes("--expressions")
          ? { sources: Object.fromEntries(expressions) }
          : {}),
      },
      null,
      2,
    ),
  );
}
