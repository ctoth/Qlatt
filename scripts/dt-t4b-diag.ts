// Diagnostic: dump frontendPhones (phoneme, type, stress) for the t4b probe
// words so we can see exactly what `prev`/`next`/`current.stress` a scalar rule
// observes around the special_coartic targets.
import { textToKlattTrackDetailed } from "../src/tts-frontend";

for (const w of ["we", "two", "ease", "dwell", "see", "weed"]) {
  const d = textToKlattTrackDetailed(w, undefined, 30, { frontendId: "dectalk-english" });
  console.log(`\n"${w}":`);
  for (const p of d.frontendPhones as Array<Record<string, unknown>>) {
    console.log(
      `  phoneme=${p.phoneme} type=${p.type ?? "?"} stress=${p.stress ?? "-"}`,
    );
  }
}
process.exit(0);
