import { expect, it } from "vitest";
import { createDiagnostics } from "../src/diagnostics";
import { textToKlattTrackDetailed } from "../src/tts-frontend";
import cases from "./fixtures/dectalk-pitch-regressions.json";

// Stock say.exe pitch packets from scripts/oracle/export-pitch-regressions.ts.
it.each(cases)(
  "matches each DECtalk pitch packet for $text",
  ({ text, f0prime }) => {
    const { track } = textToKlattTrackDetailed(text, undefined, 30, {
      frontendId: "dectalk-english",
      speaker: "paul",
    });
    const packet = 71 / 11025;
    expect(track.at(-1)!.time / packet).toBeCloseTo(f0prime.length, 6);
    let cursor = 0;
    const differences = f0prime.flatMap((expected, i) => {
      while (cursor + 1 < track.length && track[cursor + 1].time <= i * packet + 1e-9) cursor++;
      const actual = Math.round(track[cursor].params.F0 * 10);
      return actual === expected ? [] : [{ i, expected, actual }];
    });
    expect(differences.length, JSON.stringify(differences.slice(0, 12))).toBe(0);
  },
  30000,
);

it("rounds SH before UW and accepts a ported high speaking rate", () => {
  const options = { frontendId: "dectalk-english" };
  const { track } = textToKlattTrackDetailed("The shoe fell.", undefined, 30, options);
  const sh = track.find((f) => f.phoneme === "SH");
  expect(sh?.params).toMatchObject({ A4: 50, A6: 36 });
  const diagnostics = createDiagnostics();
  textToKlattTrackDetailed("Hello.", undefined, 30, { ...options, rate: 2.2, diagnostics });
  expect(diagnostics.getEntries().map((d) => d.code)).not.toContain("W_RATE_RULES_NOT_PORTED");
});
