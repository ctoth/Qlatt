/** Stock DECtalk 4.63 PH/ph_claus.c:695-744, one F0 word per 71 samples. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseDectalkTraceFile } from "./dectalk-trace";

const directory = mkdtempSync(join(tmpdir(), "qlatt-pitch-"));
try {
  const cases = [
    "[:phoneme arpabet speak on][m<100>uw<700,20>n<250>] now. The cat [m<300>uw<400,25>n<150>] sat.",
    "[:phoneme arpabet speak on][m<100>uw<700,37>n<250>].",
    "[:phoneme arpabet speak on][m<100>uw<700,20>n<250>]. The cat sat on the mat. The cat sat on the mat.",
    "[:dv hr 100 sr 100] The cat sat on the mat. No!",
    "Never!",
    "It is the end!",
    "Sit!",
    "What a photo!",
    "We agree, to a point.",
    "We go, to a point.",
    "[:phoneme arpabet speak on] Say [k'aa<400>r] now.",
    "The button now makes a noise.",
    "We agreed, to a point.",
    "I never knew.",
    "The cat sat on the mat.",
  ].map((text, i) => {
    const log = join(directory, i + ".jsonl");
    execFileSync(
      process.env.DECTALK_SAY_EXE!,
      ["-w", join(directory, "speech.wav"), "-lt", log, "[:np] [:ra 180] " + text],
      { cwd: process.env.DECTALK_WORKDIR },
    );
    const { frames } = parseDectalkTraceFile(log);
    if (!frames.length) throw new Error(text);
    console.log(frames.length, text);
    return { text, f0prime: frames.map((f) => f.f0prime) };
  });
  writeFileSync(
    "test/fixtures/dectalk-pitch-regressions.json",
    "[\n" + cases.map((c) => JSON.stringify(c)).join(",\n") + "\n]\n",
  );
} finally {
  rmSync(directory, { recursive: true });
}
