import { describe, expect, it } from "vitest";
import { textToKlattTrackDetailed } from "../src/tts-frontend";

function phones(text: string, frontendId = "qlatt-english") {
  return textToKlattTrackDetailed(text, undefined, undefined, { frontendId })
    .utterance.segments.listItems()
    .filter((item) => item.get("active") !== false && item.get("phoneme") !== "SIL")
    .map((item) => String(item.get("phoneme")));
}

describe.each(["qlatt-english", "qlatt-beauty", "dectalk-english"])(
  "%s word lookup",
  (frontendId) => {
    it.each(["constructor", "constructors", "__proto__"])("speaks %s", (word) => {
      expect(phones(word, frontendId).length).toBeGreaterThan(0);
    });
  },
);

describe("English postlexical stops", () => {
  it.each([
    ["Last week.", "T"],
    ["Old man.", "D"],
  ])("deletes the clustered stop in %s", (text, stop) => {
    expect(phones(text).filter((phone) => phone === stop || phone.startsWith(stop + "_"))).toEqual(
      [],
    );
  });
  it.each([
    ["Last apple.", "T"],
    ["Old apple.", "D"],
  ])("retains the stop before a vowel in %s", (text, stop) => {
    expect(phones(text)).toContain(stop + "_CL");
  });
  it.each(["country", "industry", "entry"])("keeps an onset T in %s", (word) => {
    const segments = phones(word);
    expect(segments).toEqual(expect.arrayContaining(["T_CL", "T_REL"]));
    expect(segments[segments.indexOf("T_REL") - 1]).toBe("T_CL");
    expect(segments).not.toContainEqual("T");
  });
  it("glottalizes coda T in atlas", () => {
    const segments = phones("atlas");
    expect(segments[segments.indexOf("L") - 1]).toBe("GS");
    expect(segments).not.toContain("T_CL");
  });
});

describe.each(["hello there, banana now", "hello there. Banana now."])(
  "directions across %s",
  (text) => {
    it.each([{ rate: 2 }, { affect: { preset: "angry" } }])(
      "keeps the pause outside %j",
      (direction) => {
        const pause = (track: ReturnType<typeof textToKlattTrackDetailed>["track"]) => {
          const start = track.findIndex(
            (frame) => frame.phoneme === "SIL" && frame.segmentId != null,
          );
          expect(start).toBeGreaterThan(0);
          const end = track.findIndex((frame, index) => index > start && frame.phoneme !== "SIL");
          expect(end).toBeGreaterThan(start);
          return track[end].time - track[start].time;
        };
        const directed = textToKlattTrackDetailed(text, undefined, undefined, {
          directionTrack: {
            version: "1",
            spans: [{ id: "local", anchor: { unit: "word", start: 0 }, ...direction }],
          },
        });
        expect(pause(directed.track)).toBeCloseTo(pause(textToKlattTrackDetailed(text).track), 6);
      },
    );
  },
);
