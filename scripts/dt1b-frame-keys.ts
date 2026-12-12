import { textToKlattTrack } from "../src/tts-frontend";

const t = textToKlattTrack("hello world.", 110, 30, { frontendId: "dectalk-english" });
console.log("frame count:", t.length);
console.log("keys of frame[20]:", Object.keys(t[20] as object));
console.log("frame[20]:", JSON.stringify(t[20]));
