import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildDifferentialFixtures,
  classifyReferenceError,
  FIXTURE_DIR,
  serializeFixture,
} from "../scripts/semantics-differential";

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
      expect(
        readFileSync(join(FIXTURE_DIR, name), "utf8").replaceAll("\r\n", "\n"),
        `${name} is stale; run scripts/semantics-differential.ts`,
      ).toBe(serializeFixture(fixture));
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
