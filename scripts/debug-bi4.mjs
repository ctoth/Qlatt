import { textToKlattTrackDetailed } from "../src/tts-frontend.ts";

const result = await textToKlattTrackDetailed("The cat sat on the mat.", { baseF0: 110 });

console.log("durations of AE in mat and AE in cat from track:");
// Just print track segments
const track = result.track ?? result;
for (const seg of track.segments ?? []) {
  if (seg.phoneme === "AE") {
    console.log(seg);
  }
}
