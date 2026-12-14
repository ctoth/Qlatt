import { describe, expect, it } from "vitest";
import { validateExpressionSyntax } from "../src/declarative-frontend/cel-expressions";
import { compileRuleEngineSpec } from "../src/declarative-frontend/rule-pack";

describe("CEL load-time validation", () => {
  for (const options of [{}, { variables: ["current"] }]) {
    it.each([
      "has(current.?A10) ? current.A10 : 0",
      "has(current)",
      "has(current['A10'])",
      "true ? 1 : (has(current.?A10) ? 2 : 0)",
      "[1].map(x, has(current.?A10))",
      "1 + true",
      "size(1)",
    ])(`rejects invalid expression %s with ${JSON.stringify(options)}`, (expression) => {
      expect(validateExpressionSyntax(expression, options)).not.toBeNull();
    });

    it.each([
      "has(current.A10) ? current.A10 : 0",
      "has(current.?parent.A10)",
      "current.duration * 2 + 1.5",
      "[1,2].map(x, x + 1)",
      "current.daughters.map(d, d.duration * 2)",
    ])(`keeps valid dynamic expressions %s with ${JSON.stringify(options)}`, (expression) => {
      expect(validateExpressionSyntax(expression, options)).toBeNull();
    });
  }

  function fixture(fallback: string) {
    return {
      relations: { phone: { type: "base", scalars: { A10: {} } } },
      rules: {
        burst: {
          kind: "scalar",
          select: { relation: "phone", where: "true" },
          apply: [
            {
              field: "A10",
              op: "set",
              tag: "stress",
              dispatch: [{ when: "true", value: "1" }, { default: fallback }],
            },
          ],
          citations: ["engineering estimate: validation fixture"],
        },
      },
      phases: [{ name: "formant", rules: ["burst"] }],
    };
  }

  it("rejects an invalid unreachable dispatch fallback when compiling a rulepack", () => {
    expect(() => compileRuleEngineSpec(fixture("has(current.?A10) ? current.A10 : 0"))).toThrow(
      /has\(\).*invalid argument/,
    );
  });

  it("accepts the same rulepack with an ordinary has member access", () => {
    expect(() =>
      compileRuleEngineSpec(fixture("has(current.A10) ? current.A10 : 0")),
    ).not.toThrow();
  });
});
