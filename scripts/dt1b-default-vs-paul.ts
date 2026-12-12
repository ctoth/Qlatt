// dt-1b probe: does the dectalk-english NO-speaker default differ from explicit
// speaker:"paul" in actual F0 output? Renders a phrase both ways and compares
// the F0 contour frame-by-frame. If identical, making default=Paul is a no-op
// for F0 and not worth baseline churn; if different, dt-1b matters.
import { textToKlattTrack } from "../src/tts-frontend";

const phrase = "hello world.";

function f0Series(track: ReturnType<typeof textToKlattTrack>): number[] {
  return track.map((f) => (f as { params?: Record<string, number> }).params?.F0 ?? 0);
}

const def = textToKlattTrack(phrase, 110, 30, { frontendId: "dectalk-english" });
const paul = textToKlattTrack(phrase, 110, 30, { frontendId: "dectalk-english", speaker: "paul" });

const a = f0Series(def);
const b = f0Series(paul);

let maxAbs = 0;
let nDiff = 0;
const n = Math.min(a.length, b.length);
for (let i = 0; i < n; i++) {
  const d = Math.abs(a[i] - b[i]);
  if (d > 1e-6) nDiff++;
  if (d > maxAbs) maxAbs = d;
}

const summarize = (xs: number[]) => {
  const nz = xs.filter((x) => x > 0);
  const min = nz.length ? Math.min(...nz) : 0;
  const max = nz.length ? Math.max(...nz) : 0;
  return {
    frames: xs.length,
    voicedFrames: nz.length,
    f0Min: +min.toFixed(2),
    f0Max: +max.toFixed(2),
  };
};

console.log(
  JSON.stringify(
    {
      phrase,
      default: summarize(a),
      paul: summarize(b),
      framesCompared: n,
      framesDiffering: nDiff,
      maxAbsF0Delta: +maxAbs.toFixed(4),
      verdict: nDiff === 0 ? "IDENTICAL -> dt-1b is a no-op for F0" : "DIFFERENT -> dt-1b matters",
    },
    null,
    2,
  ),
);
