import { runDeclarativeFrontend } from "../src/declarative-frontend/index.js";
import { textToKlattTrack } from "../src/tts-frontend.js";

console.log("=== full pipeline track for 'The cat sat on the mat.' ===");
const track = textToKlattTrack("The cat sat on the mat.", 110);
// Walk the track and print one row per (phoneme, word) transition with start time.
let lastKey = "";
for (const frame of track as any[]) {
  const key = (frame.phoneme ?? "SIL") + "/" + (frame.word ?? "");
  if (key !== lastKey) {
    console.log({ time: frame.time, phoneme: frame.phoneme, word: frame.word });
    lastKey = key;
  }
}
console.log("=== final frame time:", track[track.length - 1]?.time);
console.log();
console.log("=== duration-phase-only on hand-crafted mat. ===");

// Minimal mat. sequence — phones with what the structural phase produces.
const tokens: any[] = [
  { stream: "phone", phoneme: "M", type: "nasal", word: "mat", duration: 80, inherentDuration: 80, status: 1, params: {} },
  { stream: "phone", phoneme: "AE", type: "vowel", word: "mat", stress: 1, duration: 170, inherentDuration: 170, status: 1, params: { F1: 660, F2: 1720, AV: 60 } },
  { stream: "phone", phoneme: "T_CL", type: "stop_closure", word: "mat", duration: 50, inherentDuration: 50, status: 1, params: {} },
  { stream: "phone", phoneme: "T_REL", type: "stop_release", word: "mat", duration: 15, inherentDuration: 15, status: 1, params: { AF: 58, AH: 0 } },
  { stream: "phone", phoneme: "T_ASP", type: "stop_aspiration", word: "mat", duration: 15, inherentDuration: 15, status: 1, params: { AH: 55 } },
  { stream: "phone", phoneme: "SIL", type: "silence", word: ".", punctuationSymbol: ".", duration: 300, inherentDuration: 300, status: 1, params: {} },
];

const result = runDeclarativeFrontend(tokens, { phases: ["duration"], includeTrace: true });
console.log("---tokens after duration phase---");
for (const tok of result.sequence as any[]) {
  if (tok.status === 2) continue;
  console.log({
    phoneme: tok.phoneme,
    word: tok.word,
    duration: tok.duration,
  });
}
console.log("---trace events---");
for (const ev of (result as any).trace?.events ?? []) {
  if (ev.rule?.includes?.("pre_boundary") || ev.type === "rule_match" || ev.type === "rule_apply") {
    console.log(ev);
  }
}
