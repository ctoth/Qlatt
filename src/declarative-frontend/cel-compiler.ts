/**
 * Compiles a CEL expression to a JavaScript closure (issue #316).
 *
 * The rule engine evaluates the expressions of frame programs once per
 * control frame (hrg/frame-program.ts) and their unit features once per unit;
 * walking the cel-js AST each time was a third of the DECtalk frontend's
 * time. An expression is compiled when every node of its checked AST is one
 * this file supports; any other expression keeps the cel-js interpreter. Which
 * one an expression gets is decided once, when the rulepack's plan is built
 * (`buildCelExpressionPlan`), and counted there; nothing is decided while
 * frames run.
 *
 * A compiled closure computes what cel-js 8.0.0 computes for the same
 * expression in the environment of cel-expressions.ts: every variable is
 * `dyn`, so an operator chooses its overload by the run-time types of its
 * operands (`lib/operators.js` handleBinary, `lib/overloads.js`, the mixed
 * int/double overloads cel-expressions.ts registers). Integer literals are
 * BigInt and stay BigInt through int-only arithmetic; a result is coerced the
 * way `evaluateExpression` coerces it. Function arguments and list elements
 * are evaluated last to first, as cel-js resolves them, because a context
 * function may record what it reads.
 *
 * Errors: inside a closure an error is thrown as `CEL_ERROR` (no message, no
 * stack); `&&` and `||` absorb it the way cel-js absorbs an operand error.
 * When an error leaves the closure, the caller evaluates the expression again
 * with the interpreter, so the error thrown is the interpreter's own, with its
 * text and position; if the interpreter returns a value instead, that is a
 * compiler defect and is thrown as E_CEL_COMPILED_MISMATCH.
 * test/cel-compiler.test.ts holds the operator-by-type comparison with cel-js
 * and test/frame-expression-compile.test.ts the comparison over every bundled
 * frame expression on recorded frame contexts.
 */

import type { ASTNode } from "@marcbachmann/cel-js";
import { createDiagnostics, type Diagnostics } from "../diagnostics";
import {
  CEL_FUNCTION_CATALOG,
  checkExpressionForCompilation,
  coerceCelResult,
  countCelEvaluation,
  ItemViewType,
  PURE_CEL_FUNCTIONS,
} from "./cel-expressions";

export type CelFunctionTable = Readonly<Record<string, unknown>> | null;

/** A compiled expression: the values of its variables and the context functions. */
export type CelClosure = (
  values: Readonly<Record<string, unknown>>,
  functions: CelFunctionTable,
) => unknown;

type Node = (values: Readonly<Record<string, unknown>>, functions: CelFunctionTable) => unknown;

/** Thrown inside a closure for any CEL error; see the file comment. */
const CEL_ERROR: unique symbol = Symbol("CEL_ERROR");

/** cel-js lib/globals.js MAX_INT and MIN_INT: the CEL int range. */
const MAX_INT = 9223372036854775807n;
const MIN_INT = -9223372036854775808n;

class Unsupported extends Error {}

const CONTEXT_FUNCTIONS: ReadonlySet<string> = new Set(
  CEL_FUNCTION_CATALOG.filter((entry) => entry.binding === "context").map((entry) => entry.name),
);

function fail(): never {
  throw CEL_ERROR;
}

function isList(value: unknown): value is unknown[] | Set<unknown> {
  if (typeof value !== "object" || value === null) return false;
  const ctor = (value as object).constructor;
  return ctor === Array || ctor === Set;
}

function isMap(value: unknown): boolean {
  if (typeof value !== "object" || value === null) return false;
  const ctor = (value as object).constructor;
  return ctor === undefined || ctor === Object || ctor === Map;
}

function isItemView(value: unknown): boolean {
  return (
    typeof value === "object" && value !== null && (value as object).constructor === ItemViewType
  );
}

/** cel-js `debugType`: a value it has a type for, or an error. */
function typable(value: unknown): void {
  switch (typeof value) {
    case "string":
    case "bigint":
    case "number":
    case "boolean":
      return;
    case "object": {
      if (value === null) return;
      const ctor = (value as object).constructor;
      if (
        ctor === undefined ||
        ctor === Object ||
        ctor === Map ||
        ctor === Array ||
        ctor === Set ||
        ctor === ItemViewType
      )
        return;
      fail();
      break;
    }
    default:
      fail();
  }
}

/** cel-js `debugTypeDeep`: the first element of a list or entry of a map typed as well. */
function typableDeep(value: unknown): void {
  typable(value);
  if (typeof value !== "object" || value === null) return;
  if (value instanceof Map) {
    const first = value.entries().next().value as [unknown, unknown] | undefined;
    if (first) {
      typableDeep(first[0]);
      typableDeep(first[1]);
    }
    return;
  }
  if (Array.isArray(value)) {
    if (value[0] !== undefined) typableDeep(value[0]);
    return;
  }
  if (value instanceof Set) {
    const first = value.values().next().value;
    if (first !== undefined) typableDeep(first);
    return;
  }
  if (isItemView(value)) return;
  for (const key in value as Record<string, unknown>) {
    typableDeep((value as Record<string, unknown>)[key]);
    return;
  }
}

function verifyInt(value: bigint): bigint {
  if (value <= MAX_INT && value >= MIN_INT) return value;
  return fail();
}

/** CEL int == double: cel-js compares a BigInt and a number with `==`, which is exact. */
function intEqualsDouble(a: unknown, b: unknown): boolean {
  // biome-ignore lint/suspicious/noDoubleEquals: the loose comparison is the cel-js semantics
  return a == b;
}

/** cel-js lib/overloads.js isEqual: equality of list elements and map values. */
function isEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  switch (typeof a) {
    case "undefined":
    case "string":
    case "boolean":
      return false;
    case "bigint":
      return typeof b === "number" ? intEqualsDouble(a, b) : false;
    case "number":
      return typeof b === "bigint" ? intEqualsDouble(a, b) : false;
    case "object": {
      if (typeof b !== "object") return false;
      typable(a);
      typable(b);
      if (a === null || b === null) return false;
      if (isList(a)) return isList(b) && listEqual(a, b);
      if (isItemView(a)) return isItemView(b) && itemViewEqual(a, b);
      if (isMap(a)) return isMap(b) && mapEqual(a, b);
      return false;
    }
  }
  return fail();
}

/** cel-js `list<V> == list<V>`. */
function listEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let index = 0; index < a.length; index += 1) {
      if (!isEqual(a[index], b[index])) return false;
    }
    return true;
  }
  if (a instanceof Set && b instanceof Set) {
    if (a.size !== b.size) return false;
    for (const value of a) if (!b.has(value)) return false;
    return true;
  }
  const array = a instanceof Set ? b : a;
  const set = (a instanceof Set ? a : b) as Set<unknown>;
  if (!Array.isArray(array)) return false;
  if (array.length !== set.size) return false;
  for (const value of array) if (!set.has(value)) return false;
  return true;
}

/** cel-js `map<K, V> == map<K, V>`. */
function mapEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a instanceof Map && b instanceof Map) {
    if (a.size !== b.size) return false;
    for (const [key, value] of a) if (!(b.has(key) && isEqual(value, b.get(key)))) return false;
    return true;
  }
  if (a instanceof Map || b instanceof Map) {
    const object = (a instanceof Map ? b : a) as Record<string, unknown>;
    const map = (a instanceof Map ? a : b) as Map<unknown, unknown>;
    const keys = Object.keys(object);
    if (map.size !== keys.length) return false;
    for (const [key, value] of map) {
      if (!((key as string) in object && isEqual(value, object[key as string]))) return false;
    }
    return true;
  }
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  if (keys.length !== Object.keys(right).length) return false;
  for (const key of keys) if (!(key in right && isEqual(left[key], right[key]))) return false;
  return true;
}

/** cel-expressions.ts registers `ItemView == ItemView`. */
function itemViewEqual(a: unknown, b: unknown): boolean {
  const left = a as { id?: unknown };
  const right = b as { id?: unknown };
  return left === right || (typeof left.id === "string" && left.id === right.id);
}

/** `==` on two operands of any run-time type (the dyn dispatch of cel-js). */
function equals(a: unknown, b: unknown): boolean {
  const ta = typeof a;
  const tb = typeof b;
  if (ta === "number") {
    if (tb === "number") return a === b;
    if (tb === "bigint") return intEqualsDouble(a, b);
    typable(b);
    return false;
  }
  if (ta === "string" || ta === "boolean") {
    if (tb !== "object" || b === null) {
      typable(b);
      return a === b;
    }
    typableDeep(b);
    return false;
  }
  if (ta === "bigint") {
    if (tb === "bigint") return a === b;
    if (tb === "number") return intEqualsDouble(a, b);
    typableDeep(b);
    return false;
  }
  typableDeep(a);
  typableDeep(b);
  if (a === null || b === null) return a === b;
  if (tb !== "object") return false;
  if (isList(a)) return isList(b) ? listEqual(a, b) : false;
  if (isItemView(a)) return isItemView(b) ? itemViewEqual(a, b) : false;
  if (isMap(a)) return isMap(b) ? mapEqual(a, b) : false;
  return a === b;
}

function arithmetic(op: string): (a: unknown, b: unknown) => unknown {
  switch (op) {
    case "+":
      return (a, b) => {
        if (typeof a === "number") {
          if (typeof b === "number") return a + b;
          if (typeof b === "bigint") return a + Number(b);
        } else if (typeof a === "bigint") {
          if (typeof b === "bigint") return verifyInt(a + b);
          if (typeof b === "number") return Number(a) + b;
        } else if (typeof a === "string") {
          if (typeof b === "string") return a + b;
        } else if (isList(a) && isList(b)) {
          typableDeep(a);
          typableDeep(b);
          return [...a, ...b];
        }
        return fail();
      };
    case "-":
      return (a, b) => {
        if (typeof a === "number") {
          if (typeof b === "number") return a - b;
          if (typeof b === "bigint") return a - Number(b);
        } else if (typeof a === "bigint") {
          if (typeof b === "bigint") return verifyInt(a - b);
          if (typeof b === "number") return Number(a) - b;
        }
        return fail();
      };
    case "*":
      return (a, b) => {
        if (typeof a === "number") {
          if (typeof b === "number") return a * b;
          if (typeof b === "bigint") return a * Number(b);
        } else if (typeof a === "bigint") {
          if (typeof b === "bigint") return verifyInt(a * b);
          if (typeof b === "number") return Number(a) * b;
        }
        return fail();
      };
    case "/":
      return (a, b) => {
        if (typeof a === "number") {
          if (typeof b === "number") return a / b;
          if (typeof b === "bigint") return a / Number(b);
        } else if (typeof a === "bigint") {
          if (typeof b === "bigint") return b === 0n ? fail() : a / b;
          if (typeof b === "number") return Number(a) / b;
        }
        return fail();
      };
    case "%":
      return (a, b) => {
        if (typeof a === "number") {
          if (typeof b === "number") return a % b;
          if (typeof b === "bigint") return a % Number(b);
        } else if (typeof a === "bigint") {
          if (typeof b === "bigint") return b === 0n ? fail() : a % b;
          if (typeof b === "number") return Number(a) % b;
        }
        return fail();
      };
  }
  throw new Unsupported(op);
}

function ordered(a: unknown, b: unknown): boolean {
  const ta = typeof a;
  const tb = typeof b;
  if (ta === "number" || ta === "bigint") return tb === "number" || tb === "bigint";
  return (ta === "string" || ta === "boolean") && ta === tb;
}

function comparison(op: string): (a: unknown, b: unknown) => boolean {
  type Cmp = (a: unknown, b: unknown) => boolean;
  let cmp: Cmp;
  switch (op) {
    case "<":
      cmp = (a, b) => (a as number) < (b as number);
      break;
    case "<=":
      cmp = (a, b) => (a as number) <= (b as number);
      break;
    case ">":
      cmp = (a, b) => (a as number) > (b as number);
      break;
    case ">=":
      cmp = (a, b) => (a as number) >= (b as number);
      break;
    default:
      throw new Unsupported(op);
  }
  return (a, b) => {
    if (typeof a === "number" && typeof b === "number") return cmp(a, b);
    return ordered(a, b) ? cmp(a, b) : fail();
  };
}

/** cel-js `V in list<V>` and `K in map<K, V>`. */
function membership(value: unknown, collection: unknown): boolean {
  typableDeep(value);
  typableDeep(collection);
  if (Array.isArray(collection)) {
    if (typeof value === "string") {
      for (const entry of collection) if (entry === value) return true;
      return false;
    }
    for (const entry of collection) if (isEqual(value, entry)) return true;
    return false;
  }
  if (collection instanceof Set) {
    if (collection.has(value)) return true;
    for (const entry of collection) if (isEqual(value, entry)) return true;
    return false;
  }
  if (collection instanceof Map) return collection.get(value) !== undefined;
  if (isMap(collection)) {
    const map = collection as Record<string, unknown>;
    const key = value as string;
    return Object.hasOwn(map, key) ? map[key] !== undefined : false;
  }
  return fail();
}

/** cel-js fieldAccess (dyn left operand) and the list/map field rules it uses. */
function access(left: unknown, key: unknown): unknown {
  if (typeof left === "object" && left !== null) {
    const ctor = (left as object).constructor;
    if (ctor === Object || ctor === undefined) {
      const value = Object.hasOwn(left, key as string)
        ? (left as Record<string, unknown>)[key as string]
        : undefined;
      if (value !== undefined) {
        typable(value);
        return value;
      }
      return fail();
    }
    if (ctor === Array || ctor === Set) {
      let index: number;
      if (typeof key === "bigint") index = Number(key);
      else if (typeof key === "number") index = key;
      else return fail();
      let value: unknown;
      if (ctor === Array) value = (left as unknown[])[index];
      else {
        let position = 0;
        for (const entry of left as Set<unknown>) {
          if (position++ === index) {
            value = entry;
            break;
          }
        }
      }
      if (value === undefined) return fail();
      typable(value);
      return value;
    }
    if (ctor === Map) {
      const value = (left as Map<unknown, unknown>).get(key);
      if (value === undefined) return fail();
      typable(value);
      return value;
    }
    if (ctor === ItemViewType) {
      const value = (left as Record<string, unknown>)[key as string];
      if (value === undefined) return fail();
      typable(value);
      return value;
    }
    return fail();
  }
  return fail();
}

function size(value: unknown): bigint {
  if (typeof value === "string") {
    // cel-js stringSize: code points.
    let count = 0;
    for (const _ of value) count += 1;
    return BigInt(count);
  }
  typableDeep(value);
  if (Array.isArray(value)) return BigInt(value.length);
  if (value instanceof Set || value instanceof Map) return BigInt(value.size);
  if (value instanceof Uint8Array) return BigInt(value.length);
  if (isMap(value)) return BigInt(Object.keys(value as object).length);
  return fail();
}

function safeKey(key: unknown): boolean {
  return key !== "__proto__" && key !== "constructor" && key !== "prototype";
}

function compileNode(node: ASTNode): Node {
  const args = node.args as unknown;
  switch (node.op) {
    case "value": {
      const value = args;
      if (
        value === null ||
        typeof value === "string" ||
        typeof value === "number" ||
        typeof value === "bigint" ||
        typeof value === "boolean"
      ) {
        return () => value;
      }
      throw new Unsupported("literal");
    }
    case "id": {
      const name = args as string;
      return (values) => {
        const value = values[name];
        if (value === undefined) return fail();
        if (typeof value === "object" && value !== null) typable(value);
        else if (typeof value === "function" || typeof value === "symbol") fail();
        return value;
      };
    }
    case ".": {
      const [leftNode, key] = args as [ASTNode, string];
      const left = compileNode(leftNode);
      return (values, functions) => access(left(values, functions), key);
    }
    case "[]": {
      const [leftNode, keyNode] = args as [ASTNode, ASTNode];
      const left = compileNode(leftNode);
      const key = compileNode(keyNode);
      return (values, functions) => {
        const object = left(values, functions);
        return access(object, key(values, functions));
      };
    }
    case "?:": {
      const [conditionNode, thenNode, elseNode] = args as [ASTNode, ASTNode, ASTNode];
      const condition = compileNode(conditionNode);
      const then = compileNode(thenNode);
      const otherwise = compileNode(elseNode);
      return (values, functions) => {
        const test = condition(values, functions);
        if (test === true) return then(values, functions);
        if (test === false) return otherwise(values, functions);
        return fail();
      };
    }
    case "&&":
    case "||": {
      const [leftNode, rightNode] = args as [ASTNode, ASTNode];
      const left = compileNode(leftNode);
      const right = compileNode(rightNode);
      // cel-js: an error or non-bool on the left is absorbed when the right
      // decides the result; otherwise it is the error.
      const decisive = node.op === "||";
      return (values, functions) => {
        let leftValue: unknown;
        try {
          leftValue = left(values, functions);
        } catch {
          leftValue = CEL_ERROR;
        }
        if (leftValue === decisive) return decisive;
        if (leftValue === !decisive) {
          const rightValue = right(values, functions);
          return typeof rightValue === "boolean" ? rightValue : fail();
        }
        return right(values, functions) === decisive ? decisive : fail();
      };
    }
    case "!_": {
      const operand = compileNode(args as ASTNode);
      return (values, functions) => {
        const value = operand(values, functions);
        return typeof value === "boolean" ? !value : fail();
      };
    }
    case "-_": {
      const operand = compileNode(args as ASTNode);
      return (values, functions) => {
        const value = operand(values, functions);
        if (typeof value === "number") return -value;
        if (typeof value === "bigint") return -value;
        return fail();
      };
    }
    case "==":
    case "!=": {
      const [leftNode, rightNode] = args as [ASTNode, ASTNode];
      const left = compileNode(leftNode);
      const right = compileNode(rightNode);
      if (node.op === "==") {
        return (values, functions) => equals(left(values, functions), right(values, functions));
      }
      return (values, functions) => !equals(left(values, functions), right(values, functions));
    }
    case "<":
    case "<=":
    case ">":
    case ">=": {
      const [leftNode, rightNode] = args as [ASTNode, ASTNode];
      const left = compileNode(leftNode);
      const right = compileNode(rightNode);
      const compare = comparison(node.op);
      return (values, functions) => compare(left(values, functions), right(values, functions));
    }
    case "+":
    case "-":
    case "*":
    case "/":
    case "%": {
      const [leftNode, rightNode] = args as [ASTNode, ASTNode];
      const left = compileNode(leftNode);
      const right = compileNode(rightNode);
      const apply = arithmetic(node.op);
      return (values, functions) => apply(left(values, functions), right(values, functions));
    }
    case "in": {
      const [leftNode, rightNode] = args as [ASTNode, ASTNode];
      const left = compileNode(leftNode);
      const right = compileNode(rightNode);
      return (values, functions) => membership(left(values, functions), right(values, functions));
    }
    case "list": {
      const elements = (args as ASTNode[]).map(compileNode);
      return (values, functions) => {
        const result = new Array<unknown>(elements.length);
        for (let index = elements.length - 1; index >= 0; index -= 1) {
          result[index] = (elements[index] as Node)(values, functions);
        }
        return result;
      };
    }
    case "map": {
      const entries = (args as [ASTNode, ASTNode][]).map(
        ([key, value]) => [compileNode(key), compileNode(value)] as const,
      );
      return (values, functions) => {
        const result: Record<string, unknown> = {};
        for (const [key, value] of entries) {
          const k = key(values, functions);
          const v = value(values, functions);
          if (!safeKey(k)) continue;
          result[k as string] = v;
        }
        return result;
      };
    }
    case "call":
      return compileCall(node);
    default:
      throw new Unsupported(node.op);
  }
}

function compileCall(node: ASTNode): Node {
  const [name, argNodes] = node.args as unknown as [string, ASTNode[]];
  const argsOf = argNodes.map(compileNode);
  const arity = argsOf.length;
  const evaluateArgs = (
    values: Readonly<Record<string, unknown>>,
    functions: CelFunctionTable,
  ): unknown[] => {
    const resolved = new Array<unknown>(arity);
    for (let index = arity - 1; index >= 0; index -= 1) {
      resolved[index] = (argsOf[index] as Node)(values, functions);
    }
    for (let index = 0; index < arity; index += 1) typableDeep(resolved[index]);
    return resolved;
  };
  if (name === "size" && arity === 1) {
    const [argument] = argsOf as [Node];
    return (values, functions) => size(argument(values, functions));
  }
  const pure = Object.hasOwn(PURE_CEL_FUNCTIONS, name) ? PURE_CEL_FUNCTIONS[name] : undefined;
  if (pure) {
    if (arity === 1) {
      const [only] = argsOf as [Node];
      return (values, functions) => {
        const value = only(values, functions);
        typableDeep(value);
        return pure(value);
      };
    }
    return (values, functions) => pure(...evaluateArgs(values, functions));
  }
  if (CONTEXT_FUNCTIONS.has(name)) {
    return (values, functions) => {
      const resolved = evaluateArgs(values, functions);
      const fn = functions?.[name];
      if (typeof fn !== "function") return fail();
      return (fn as (...args: unknown[]) => unknown)(...resolved);
    };
  }
  throw new Unsupported(`call ${name}`);
}

/**
 * The closure of an expression, or null when the expression has a node the
 * compiler does not support or does not check in the dyn environment (it is
 * then interpreted).
 */
export function compileCelExpression(expression: string): CelClosure | null {
  const ast = checkExpressionForCompilation(expression);
  if (!ast) return null;
  try {
    return compileNode(ast);
  } catch (error) {
    if (error instanceof Unsupported) return null;
    throw error;
  }
}

/**
 * Run a closure as `evaluateExpression` would run its expression: the result
 * coerced the same way, and any error the interpreter's (`interpret`).
 */
export function runCelClosure(
  closure: CelClosure,
  expression: string,
  values: Readonly<Record<string, unknown>>,
  functions: CelFunctionTable,
  interpret: () => unknown,
): unknown {
  countCelEvaluation();
  let result: unknown;
  try {
    result = closure(values, functions);
  } catch {
    const value = interpret();
    throw new Error(
      `E_CEL_COMPILED_MISMATCH: '${expression}' failed compiled but the interpreter gave ${String(value)}`,
    );
  }
  return coerceCelResult(result);
}

/** Which expressions of a rulepack run compiled and which interpreted. */
export interface CelExpressionPlan {
  readonly compiled: ReadonlyMap<string, CelClosure>;
  readonly interpreted: ReadonlySet<string>;
  /** One info entry with the counts (and the interpreted expressions). */
  readonly diagnostics: Diagnostics;
}

/** Compile every expression once; record the split as an info diagnostic. */
export function buildCelExpressionPlan(
  expressions: Iterable<string>,
  label: string,
): CelExpressionPlan {
  const compiled = new Map<string, CelClosure>();
  const interpreted = new Set<string>();
  for (const expression of expressions) {
    if (compiled.has(expression) || interpreted.has(expression)) continue;
    const closure = compileCelExpression(expression);
    if (closure) compiled.set(expression, closure);
    else interpreted.add(expression);
  }
  const diagnostics = createDiagnostics();
  diagnostics.info(
    `${label}: ${compiled.size} expressions compiled, ${interpreted.size} interpreted`,
    { compiled: compiled.size, interpreted: [...interpreted] },
    "CEL_EXPRESSION_PLAN",
  );
  return Object.freeze({ compiled, interpreted, diagnostics });
}
