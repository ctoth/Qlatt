// dt-voice-f5: verify F5/B5 are now stamped per-voice. Build the dectalk track
// for several voices and print the F5/B5 seen on voiced frames.
import { textToKlattTrackDetailed } from "../src/tts-frontend.ts";

type Frame = { time: number; params: Record<string, number> };

function f5b5(track: Frame[]): { f5: Set<number>; b5: Set<number> } {
  const f5 = new Set<number>();
  const b5 = new Set<number>();
  for (const fr of track) {
    if (fr.params.F5 != null) f5.add(fr.params.F5);
    if (fr.params.B5 != null) b5.add(fr.params.B5);
  }
  return { f5, b5 };
}

function main() {
  for (const speaker of ["paul", "kit", "harry", "rita", "betty"]) {
    const { track } = textToKlattTrackDetailed("hello world", undefined, 30, {
      frontendId: "dectalk-english",
      speaker,
    });
    const { f5, b5 } = f5b5(track as unknown as Frame[]);
    console.log(`${speaker.padEnd(7)} F5={${[...f5].join(",")}} B5={${[...b5].join(",")}}`);
  }
}

main();
