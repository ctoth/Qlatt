import { readFileSync } from "node:fs";
import { Environment } from "@marcbachmann/cel-js";
import { describe, expect, it } from "vitest";
import { collectExpressions, constructs } from "../scripts/audit-cel-constructs";
import { CEL_FUNCTION_CATALOG } from "../src/declarative-frontend/cel-expressions";
import { parseDslSpec } from "../src/declarative-frontend/parser";
import { registerNumericBuiltins } from "../src/semantics/register-builtins";

describe("CEL source audit", () => {
  it("covers predicate, normalization, macro, and structural expressions without metadata", () => {
    const expressions = collectExpressions({
      predicates: { p: "current.x > 1", q: { all: ["current.y", { predicate: "p" }] } },
      functions: { helper: { body: "x + 2" } },
      text_recognition: {
        rules: [{ pattern: "[A-Z]+", speak: "lower(text)", citations: ["Do not parse this"] }],
      },
      rules: {
        r: {
          define: { value: "current.z" },
          select: { relation: "Segment", where: "p(current)" },
          splice: {
            type: "replace_range",
            insert: [
              {
                copy_from: "current",
                copy_fields: ["phoneme"],
                phoneme: "'A'",
                duration: "current.duration / 2",
              },
              { segment: { fields: { type: "'vowel'" } } },
            ],
          },
          apply: [
            {
              field: "duration",
              op: "set",
              value: { label: "'x'", amount: "3 * 4" },
              tag: "duration",
            },
          ],
        },
      },
    }).map((entry) => entry.expression);
    expect(expressions).toEqual([
      "current.x > 1",
      "current.y",
      "x + 2",
      "lower(text)",
      "current.z",
      "p(current)",
      "'A'",
      "current.duration / 2",
      "'vowel'",
      "'x'",
      "3 * 4",
    ]);
  });

  it("extracts AST constructs, not fake calls/operators inside strings", () => {
    const env = new Environment({ unlistedVariablesAreDyn: true, enableOptionalTypes: true });
    expect(constructs(env.parse("['fake(x) + y'].map(x, x + 'z')").ast)).toEqual([
      "literal:string",
      "operator:+",
      "operator:id",
      "operator:list",
      "receiver:map/2",
    ]);
    expect(constructs(env.parse("has(obj.?x)").ast)).toContain("operator:.?");
  });

  it("audits quoted CEL scan conditions too", () => {
    const env = new Environment({ unlistedVariablesAreDyn: true });
    const found = constructs(env.parse(`look_back_where(current, 3, 'candidate.x % 2 == 0')`).ast);
    expect(found).toContain("operator:%");
    expect(found).toContain("operator:==");
  });

  it("uses production template expansion before recording expressions", () => {
    const expanded = parseDslSpec({
      rules: {
        r: {
          kind: "scalar",
          apply: [{ for_each_field: ["F1", "F2"], field: "{field}", value: "current.{field} + 1" }],
        },
      },
    });
    const expressions = collectExpressions({ rules: expanded.rules }).map(
      (entry) => entry.expression,
    );
    expect(expressions).toContain("current.F1 + 1");
    expect(expressions).toContain("current.F2 + 1");
    expect(expressions.some((entry) => entry.includes("{field}"))).toBe(false);
  });

  it("documents every function in both production catalogs", () => {
    const definitions = readFileSync(
      new URL("../investigations/cel-prototype-rust/builtins.md", import.meta.url),
      "utf8",
    );
    const names: string[] = CEL_FUNCTION_CATALOG.map((entry) => entry.name);
    registerNumericBuiltins({
      evaluate: () => 0,
      references: () => [],
      registerFunction: (name) => {
        names.push(name);
      },
    });
    for (const name of names)
      expect(definitions, `Missing normative definition: ${name}`).toMatch(
        new RegExp(`\\b${name}\\b`),
      );
  });
});
