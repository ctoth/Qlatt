// dt-voice-hs: bake DECtalk head-size (HS) scaling into each voice's cascade
// F4/F5. DECtalk ph_vset.c:712 fnscale = (200-HS)*41, applied >>12 (/4096), so
// the effective formant is F4 * (200-HS)*41/4096 (struct comment: F4*100/HS).
// ZAPF(6000) sentinels (disabled formant) are exempt (ph_vset.c:713).
//
// Edits the F4:/F5: lines in place (regex, preserving comments/structure).
// Run with --apply to write; otherwise dry-run prints old->new.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(repoRoot, "public", "rules", "frontends", "dectalk-english", "speakers");
const apply = process.argv.includes("--apply");
const ZAPF = 6000;

function scale(value: number, hs: number): number {
  if (value >= ZAPF) return value; // ZAPF sentinel: disabled formant, not scaled
  const fnscale = (200 - hs) * 41; // ph_vset.c:712
  return Math.round((value * fnscale) / 4096); // applied >>12
}

function num(text: string, key: string): number | null {
  const m = text.match(new RegExp(`^\\s*${key}:\\s*(-?\\d+(?:\\.\\d+)?)`, "m"));
  return m ? Number(m[1]) : null;
}

for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".yaml"))) {
  const full = path.join(dir, file);
  let text = fs.readFileSync(full, "utf8");
  const hs = num(text, "head_size");
  const f4 = num(text, "F4");
  const f5 = num(text, "F5");
  if (hs == null || f4 == null || f5 == null) {
    console.log(`${file.padEnd(12)} SKIP (missing HS/F4/F5)`);
    continue;
  }
  const f4n = scale(f4, hs);
  const f5n = scale(f5, hs);
  console.log(
    `${file.padEnd(12)} HS=${String(hs).padStart(3)}  F4 ${f4}->${f4n}  F5 ${f5}->${f5n}` +
      (f4n === f4 && f5n === f5 ? "  (unchanged)" : ""),
  );
  if (apply) {
    text = text.replace(/^(\s*F4:\s*)-?\d+(?:\.\d+)?/m, `$1${f4n}`);
    text = text.replace(/^(\s*F5:\s*)-?\d+(?:\.\d+)?/m, `$1${f5n}`);
    fs.writeFileSync(full, text);
  }
}
console.log(apply ? "APPLIED." : "dry-run (pass --apply to write).");
