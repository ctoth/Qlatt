/**
 * The compiled closure of an expression against the cel-js interpreter, for
 * every supported operator over operands of every run-time type a context can
 * hold, as variables and as literals (issue #316).
 */
import { describe, expect, it } from "vitest";
import { compileCelExpression } from "../src/declarative-frontend/cel-compiler";
import {
  coerceCelResult,
  evaluateExpression,
  ItemViewType,
} from "../src/declarative-frontend/cel-expressions";
import { FRAME_FUNCTIONS } from "../src/declarative-frontend/hrg/frame-program";

function itemView(id: string): unknown {
  const view = Object.create(ItemViewType.prototype) as Record<string, unknown>;
  view.id = id;
  view.ph = "aa";
  return view;
}

const SAMPLES: Record<string, unknown> = {
  d: 1.5,
  dz: 0,
  dn: -2,
  i: 2n,
  iz: 0n,
  imax: 9223372036854775807n,
  bt: true,
  bf: false,
  s: "a",
  se: "",
  nul: null,
  ld: [1.5, 2],
  li: [2n],
  ls: ["a", "b"],
  le: [],
  m: { k: 1.5, a: "x" },
  me: {},
  mm: new Map<unknown, unknown>([["k", 1.5]]),
  v1: itemView("s1"),
  v1b: itemView("s1"),
  v2: itemView("s2"),
  fn: () => 1,
};

const LITERALS = [
  "2",
  "0",
  "1.5",
  "0.0",
  '"a"',
  "true",
  "null",
  "[1.5, 2]",
  '["a"]',
  "[]",
  '{"k": 1.5}',
  "{}",
];

type Outcome = { ok: true; value: unknown; type: string } | { ok: false };

function interpret(expression: string, functions: Record<string, unknown> | null): Outcome {
  try {
    const value = evaluateExpression(expression, SAMPLES, functions);
    return { ok: true, value, type: typeof value };
  } catch {
    return { ok: false };
  }
}

function compiled(
  expression: string,
  functions: Record<string, unknown> | null,
): Outcome | "uncompiled" {
  const closure = compileCelExpression(expression);
  if (!closure) return "uncompiled";
  try {
    const value = coerceCelResult(closure(SAMPLES, functions));
    return { ok: true, value, type: typeof value };
  } catch {
    return { ok: false };
  }
}

function compare(expressions: string[], functions: Record<string, unknown> | null = null) {
  const mismatches: string[] = [];
  let checked = 0;
  for (const expression of expressions) {
    const mine = compiled(expression, functions);
    if (mine === "uncompiled") continue;
    checked += 1;
    const theirs = interpret(expression, functions);
    const same =
      mine.ok === theirs.ok &&
      (!mine.ok ||
        (theirs.ok &&
          mine.type === theirs.type &&
          (Object.is(mine.value, theirs.value) || safeEqual(mine.value, theirs.value))));
    if (!same) {
      mismatches.push(`${expression}: compiled ${show(mine)}, interpreter ${show(theirs)}`);
    }
  }
  return { mismatches, checked };
}

function safeEqual(a: unknown, b: unknown): boolean {
  try {
    expect(a).toStrictEqual(b);
    return true;
  } catch {
    return false;
  }
}

function show(outcome: Outcome): string {
  if (!outcome.ok) return "error";
  try {
    return `${outcome.type} ${JSON.stringify(outcome.value, (_k, v) => (typeof v === "bigint" ? `${v}n` : v))}`;
  } catch {
    return `${outcome.type} ${String(outcome.value)}`;
  }
}

const names = Object.keys(SAMPLES);
const operands = [...names, ...LITERALS];

describe("compiled CEL closures match the cel-js interpreter", () => {
  it.each(["==", "!=", "<", "<=", ">", ">=", "+", "-", "*", "/", "%", "in"])(
    "binary %s over every operand type",
    (op) => {
      const expressions: string[] = [];
      for (const left of operands) {
        for (const right of operands) {
          if (LITERALS.includes(left) && LITERALS.includes(right)) continue;
          expressions.push(`${left} ${op} ${right}`);
        }
      }
      const { mismatches, checked } = compare(expressions);
      expect(checked).toBeGreaterThan(0);
      expect(mismatches).toEqual([]);
    },
  );

  it("unary, ternary, logical and access over every operand type", () => {
    const expressions: string[] = [];
    for (const name of operands) {
      expressions.push(`!${name}`, `-${name}`, `${name} ? 1 : 2.5`, `${name}.k`, `${name}.id`);
      for (const other of operands) {
        expressions.push(`${name}[${other}]`);
        expressions.push(`${name} && ${other}`, `${name} || ${other}`);
      }
      // Errors on either side of a logical operator.
      expressions.push(`m.missing && ${name}`, `${name} && m.missing`);
      expressions.push(`m.missing || ${name}`, `${name} || m.missing`);
      expressions.push(`undefinedVariable || ${name}`, `${name} && undefinedVariable`);
    }
    const { mismatches, checked } = compare(expressions);
    expect(checked).toBeGreaterThan(0);
    expect(mismatches).toEqual([]);
  });

  it("list and map literals, nesting and integer overflow", () => {
    const expressions = [
      "[d, i, s][1]",
      "[d, i, s][3]",
      "{s: d, 'b': i}",
      "{s: d}[s]",
      "{1: d}[1]",
      "{1: d}[1.0]",
      "imax + 1",
      "imax * 2",
      "-imax - 2",
      "i / iz",
      "i % iz",
      "7 / 2",
      "-7 % 3",
      "ld + ld",
      "ld + li",
      "[d] == [1.5]",
      "[i] == [2.0]",
      "m == {'k': 1.5, 'a': 'x'}",
      "m == mm",
      "mm == mm",
      "v1 == v1b",
      "v1 == v2",
      "v1 in [v1b]",
      "v1 != v2",
      "s in m",
      "'k' in mm",
      "2 in li",
      "2.0 in li",
      "fn == 1",
      "fn",
      "[fn][0]",
      "size(s)",
      "size(ld)",
      "size(m)",
      "size(d)",
      "size(mm)",
      "size('héllo')",
    ];
    const { mismatches } = compare(expressions);
    expect(mismatches).toEqual([]);
  });

  it("catalog and frame functions", () => {
    const expressions: string[] = [];
    for (const name of operands) {
      expressions.push(
        `floor(${name})`,
        `ceil(${name})`,
        `round(${name})`,
        `get(${name}, "k", 0)`,
        `get(m, ${name}, 0)`,
        `isTrue(${name}, "k")`,
        `max(${name}, 1)`,
        `min(${name}, d)`,
        `abs(${name})`,
        `pow(${name}, 2)`,
        `regexReplace(${name}, "a", "b", "g")`,
        `mod(${name}, 3)`,
        `exp(${name})`,
      );
    }
    const { mismatches, checked } = compare(
      expressions,
      FRAME_FUNCTIONS as Record<string, unknown>,
    );
    expect(checked).toBeGreaterThan(0);
    expect(mismatches).toEqual([]);
  });

  it("does not compile what it does not support", () => {
    expect(compileCelExpression("ld.map(x, x * 2)")).toBeNull();
    expect(compileCelExpression("has(m.k)")).toBeNull();
    expect(compileCelExpression("m.?k")).toBeNull();
    expect(compileCelExpression("s.startsWith('a')")).toBeNull();
    expect(compileCelExpression("1u")).toBeNull();
    expect(compileCelExpression("'a' + 1")).toBeNull();
    expect(compileCelExpression("u.x + 1 > 2 && r.y")).not.toBeNull();
  });
});
