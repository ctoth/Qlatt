// Diagnose the spy's [!!] warnings: SW=1 frames with weak AF, and "voiced"
// frames with weak AV. For each suspect frame, report its phoneme + whether it
// sits at a segment boundary (transition/ramp frame) vs mid-segment (a real
// hole). Boundary frames are benign ramps; mid-segment holes are real bugs.
import { textToKlattTrack } from "../src/tts-frontend";

const phrase = process.argv.slice(2).join(" ") || "hello world this is dectalk sort of";
const track = textToKlattTrack(phrase, 110, 30, {
  frontendId: "dectalk-english",
  speaker: "betty",
});

function p(f: (typeof track)[number], k: string): number {
  return (f.params?.[k] as number) ?? 0;
}

// A frame is a "boundary" frame if its phoneme differs from the previous or
// next frame's phoneme (i.e. it's at/adjacent to a segment edge).
function isBoundary(i: number): boolean {
  const ph = track[i].phoneme;
  const prev = i > 0 ? track[i - 1].phoneme : null;
  const next = i < track.length - 1 ? track[i + 1].phoneme : null;
  return ph !== prev || ph !== next;
}

let swWeakAf = 0,
  swWeakAfBoundary = 0;
let voicedWeakAv = 0,
  voicedWeakAvBoundary = 0;
const examples: string[] = [];

for (let i = 0; i < track.length; i++) {
  const f = track[i];
  const sw = p(f, "SW");
  const af = p(f, "AF");
  const av = p(f, "AV");
  // SW=1 (parallel on) but weak frication
  if (sw >= 0.5 && af < 20) {
    swWeakAf++;
    if (isBoundary(i)) swWeakAfBoundary++;
    else if (examples.length < 6)
      examples.push(
        `MID-SEG SW=1 weak-AF: ${f.phoneme} AV=${av.toFixed(0)} AF=${af.toFixed(0)} t=${f.time.toFixed(3)}`,
      );
  }
  // "voiced" (AV present-ish) but weak AV — DECtalk voiced vowels ~AV 60
  if (av > 0 && av < 40 && (f.phoneme ?? "SIL") !== "SIL") {
    voicedWeakAv++;
    if (isBoundary(i)) voicedWeakAvBoundary++;
    else if (examples.length < 12)
      examples.push(
        `MID-SEG voiced weak-AV: ${f.phoneme} AV=${av.toFixed(0)} t=${f.time.toFixed(3)}`,
      );
  }
}

console.log(
  JSON.stringify(
    {
      phrase,
      frames: track.length,
      swWeakAf,
      swWeakAf_atBoundary: swWeakAfBoundary,
      swWeakAf_midSegment: swWeakAf - swWeakAfBoundary,
      voicedWeakAv,
      voicedWeakAv_atBoundary: voicedWeakAvBoundary,
      voicedWeakAv_midSegment: voicedWeakAv - voicedWeakAvBoundary,
      verdict_swAf:
        swWeakAf - swWeakAfBoundary === 0
          ? "ALL boundary (benign ramp)"
          : "MID-SEGMENT holes exist (real)",
      verdict_av:
        voicedWeakAv - voicedWeakAvBoundary === 0
          ? "ALL boundary (benign ramp)"
          : "MID-SEGMENT holes exist (real)",
    },
    null,
    2,
  ),
);
for (const e of examples) console.log("  " + e);
