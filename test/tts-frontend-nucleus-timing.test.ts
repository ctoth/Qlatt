import { describe, expect, it } from "vitest";
import { textToKlattTrackDetailed } from "../src/tts-frontend";

function nucleus(word: string) {
  const result = textToKlattTrackDetailed(word, 110);
  const segments = result.utterance.segments
    .listItems()
    .filter((item) => item.get("active") !== false);
  const start = segments.findIndex((item) => item.get("type") === "vowel");
  if (start < 0) throw new Error("fixture has no vowel");
  return { result, vowel: segments[start], tail: segments[start + 1] };
}

describe("Hertz nucleus timing", () => {
  it("lets rate and phrase position scale both parts of My pie.", () => {
    function durations(rate: number) {
      const segments = textToKlattTrackDetailed("My pie.", 110, undefined, { rate })
        .utterance.segments.listItems()
        .filter(
          (item) =>
            item.get("active") !== false && ["vowel", "glide"].includes(String(item.get("type"))),
        );
      expect(segments).toHaveLength(4);
      return segments.map((item) => Number(item.get("duration")));
    }
    const normal = durations(1);
    const fast = durations(2);
    for (const [index, duration] of fast.entries())
      expect(duration).toBeLessThanOrEqual(normal[index]);
    expect(normal[2] + normal[3]).toBeGreaterThan(normal[0] + normal[1]);
  });
  it.each([
    ["tie", 145],
    ["tied", 200],
    ["pint", 145],
    ["her", 160],
  ] as const)("allocates the cited nucleus budget for %s", (word, expectedMs) => {
    const { vowel, tail } = nucleus(word);
    expect(tail).toBeDefined();
    // The budget is assigned before stress, rate and boundary scaling (#500).
    const allocation = vowel
      .writes("duration")
      .find((write) => write.ruleId === "hertz_nucleus_timing");
    const reserved = tail
      .writes("duration")
      .find((write) => allocation?.parents.includes(write.decisionId));
    // The duration scalar has a one millisecond quantum, including the ER remainder.
    expect(allocation?.value).toBe(Math.round(expectedMs - Number(reserved?.value)));
    expect(vowel.get("nucleus_duration_ms")).toBe(expectedMs);
  });

  it("retains an explainable duration decision", () => {
    const { result } = nucleus("tied");
    expect(
      result.utterance.provenance
        .getDecisions()
        .some(
          (decision) =>
            decision.citations.some((citation) => citation.includes("Hertz")) &&
            decision.reason.includes("hertz_nucleus_timing"),
        ),
    ).toBe(true);
  });
});
