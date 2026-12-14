import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildDifferentialFixtures,
  classifyReferenceError,
  FIXTURE_DIR,
  serializeFixture,
} from "../scripts/semantics-differential";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type ReferenceFrame = { values: Record<string, Json>; absent: string[]; [key: string]: Json };

// A fresh reference run equals the committed fixture under the fixture
// contract's own tolerance classes (crates/qlatt-semantics/tests/fixtures/
// differential/README.md, "Tolerances"): `exact` values must be identical,
// `transcendental` ones within 1e-12 + 1e-12 * max(|a|, |b|), because
// ECMAScript does not require pow/exp/log to be correctly rounded and V8
// versions differ in the last bits (Node 22.18 and Node 24.16 do on
// dectalk-english a3Linear). Later reference frames list only the values that
// differ from the first frame, so each frame is compared as its full value set.
function staleness(stored: Json, fresh: Json): string[] {
  const isCase = (f: Json): f is { [key: string]: Json } =>
    typeof f === "object" && f !== null && !Array.isArray(f) && "reference" in f;
  if (!isCase(stored) || !isCase(fresh)) {
    return JSON.stringify(stored) === JSON.stringify(fresh) ? [] : ["fixture differs"];
  }
  const problems: string[] = [];
  for (const key of new Set([...Object.keys(stored), ...Object.keys(fresh)])) {
    if (key === "reference") continue;
    if (JSON.stringify(stored[key]) !== JSON.stringify(fresh[key])) problems.push(`${key} differs`);
  }
  const tolerance = (stored.tolerance ?? {}) as Record<string, string>;
  const a = stored.reference as unknown as ReferenceFrame[];
  const b = fresh.reference as unknown as ReferenceFrame[];
  if (a.length !== b.length) return [...problems, "reference frame count differs"];
  const full = (frames: ReferenceFrame[], i: number) => {
    const values = { ...frames[0].values, ...(i === 0 ? {} : frames[i].values) };
    for (const name of frames[i].absent) delete values[name];
    return values;
  };
  for (let i = 0; i < a.length; i++) {
    const { values: _va, ...restA } = a[i];
    const { values: _vb, ...restB } = b[i];
    if (JSON.stringify(restA) !== JSON.stringify(restB)) problems.push(`frame ${i} differs`);
    const va = full(a, i);
    const vb = full(b, i);
    const names = new Set([...Object.keys(va), ...Object.keys(vb)]);
    for (const n of names) {
      const x = va[n];
      const y = vb[n];
      const close =
        tolerance[n] === "transcendental" && typeof x === "number" && typeof y === "number"
          ? Math.abs(x - y) <= 1e-12 + 1e-12 * Math.max(Math.abs(x), Math.abs(y))
          : JSON.stringify(x) === JSON.stringify(y);
      if (!close) problems.push(`frame ${i} ${n}: ${JSON.stringify(x)} vs ${JSON.stringify(y)}`);
    }
  }
  return problems;
}

// The native evaluator (crates/qlatt-semantics, #238) is compared against these
// committed reference results by `cargo test`; they must be the current
// reference's results for the current documents.
describe("semantics differential fixtures", () => {
  it("match a fresh run of the TypeScript reference", { timeout: 300_000 }, async () => {
    const files = await buildDifferentialFixtures();
    const committed = readdirSync(FIXTURE_DIR)
      .filter((name) => name.endsWith(".json"))
      .sort();
    expect(committed).toEqual(Object.keys(files).sort());
    for (const [name, fixture] of Object.entries(files)) {
      const stored = JSON.parse(readFileSync(join(FIXTURE_DIR, name), "utf8")) as Json;
      const fresh = JSON.parse(serializeFixture(fixture)) as Json;
      expect(
        staleness(stored, fresh),
        `${name} is stale; run scripts/semantics-differential.ts`,
      ).toEqual([]);
    }
  });

  it("classifies reference errors by their first line", () => {
    expect(classifyReferenceError("Unknown variable: x\n\n>    1 | x\n         ^")).toBe(
      "unknown_variable",
    );
    expect(classifyReferenceError("pow expected finite numeric argument at index 1")).toBe(
      "builtin",
    );
    expect(classifyReferenceError("mod(a, b): zero divisor")).toBe("builtin");
    expect(classifyReferenceError("Logical operator requires bool operands, got 'double'")).toBe(
      "no_such_overload",
    );
    expect(classifyReferenceError("found no matching overload for 'f(int)'")).toBe(
      "no_matching_overload",
    );
    expect(classifyReferenceError("something new")).toBe("unclassified");
  });
});
