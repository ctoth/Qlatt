// Read-only runtime probes for backlog #225/#229. No production mutation.
import assert from "node:assert/strict";
import { Utterance } from "../src/declarative-frontend/hrg/index.ts";
import { runGraphRuleEngine } from "../src/declarative-frontend/hrg/rule-engine.ts";
import { compileRuleEngineSpec, QLATT_ENGLISH_RULEPACK } from "../src/declarative-frontend/rule-pack.ts";

const source = { reason: "backlog scalar probe", citations: ["Engineering test fixture"] };
function probe(unit: string, effects: Array<{ op: string; value: number }>, initial: number) {
  const utterance = new Utterance({
    itemTypes: { segment: { features: { energy: { kind: "number" } } } },
    relations: { Segment: { kind: "list", itemTypes: ["segment"] } },
  });
  const item = utterance.createItem("segment", "sample");
  item.set("energy", initial, source);
  utterance.segments.append(item, source);
  const spec = compileRuleEngineSpec({
    parameters: QLATT_ENGLISH_RULEPACK.parameters,
    relations: { Segment: { type: "base", scalars: { energy: { unit, resolution: "standard" } } } },
    rules: {
      probe: {
        kind: "scalar", select: { relation: "Segment", where: "true" },
        apply: effects.map(effect => ({ field: "energy", ...effect, tag: "fixture" })),
        citations: source.citations,
      },
    },
    phases: [{ name: "duration", rules: ["probe"] }],
  });
  runGraphRuleEngine(utterance, spec);
  return item.get("energy");
}

for (const [op, value, initial, expected] of [
  ["max", 10.6, 5, 11], ["min", 10.4, 20, 10],
] as const) {
  assert.equal(probe("ms", [{ op, value }], initial), expected);
  assert.equal(probe("dB", [{ op, value }], initial), value);
  console.log(`#225 ${op}: ms=${expected}; non-ms=${value}; current source already rounds`);
}
const forward = probe("ms", [{ op: "mul", value: 0.5 }, { op: "mul", value: 1.5 }], 1);
const reverse = probe("ms", [{ op: "mul", value: 1.5 }, { op: "mul", value: 0.5 }], 1);
assert.notEqual(forward, reverse);
console.log(`#229 per-effect rounding is order-dependent: 1 * 0.5 * 1.5 => ${forward}; reversed => ${reverse}`);
