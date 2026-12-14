// Generate the `loci:`, `loci_female:` and `vowel_category:` YAML block for the
// dectalk-english frontend lowering spec from the DECtalk-extracted us_loci.yaml.
//
// Source data: extracted by dectalk repo scripts/extract_loci.py (us_maleloc[]
// MALE/Paul + us_femloc[] FEMALE locus tables). This script only re-shapes that
// data into the indented YAML that lives under output.lowering.transitions in
// frontend.yaml. Loci are DATA; this generator is a one-time reshape, kept for
// reproducibility.
//
// Usage: node scripts/gen-dectalk-loci-yaml.mjs <path-to-us_loci.yaml>
import { readFileSync } from "node:fs";
import yaml from "js-yaml";

const src = process.argv[2] ?? "C:/Users/Q/src/dectalk/463/output/us_loci.yaml";
const data = yaml.load(readFileSync(src, "utf8"));

const indent = "      "; // 6 spaces: under transitions: (4) -> loci: (6)
const out = [];

function emitLociBlock(key, table, headerLines) {
  for (const line of headerLines) out.push(`${indent}# ${line}`);
  out.push(`${indent}${key}:`);
  const obstruents = Object.keys(table).sort();
  for (const ph of obstruents) {
    out.push(`${indent}  ${ph}:`);
    for (const sx of [1, 2, 3]) {
      const block = table[ph][sx];
      if (!block) continue;
      out.push(`${indent}    "${sx}":`);
      for (const f of ["F1", "F2", "F3"]) {
        const e = block[f];
        out.push(
          `${indent}      ${f}: { locus_hz: ${e.locus_hz}, prcnt: ${e.prcnt}, durtran_ms: ${e.durtran_ms} }`,
        );
      }
    }
  }
}

emitLociBlock("loci", data.loci, [
  "Obstruent->sonorant formant LOCUS tables (DATA), extracted from",
  "DECtalk 4.63 PH/p_us_rom.h us_maleloc[] (Paul / male voice) via the",
  "dectalk repo scripts/extract_loci.py, reshaped by",
  "scripts/gen-dectalk-loci-yaml.mjs. setloc indexing:",
  "  ploc = us_plocu[obstruent_code + 59*(sontyx-1)]; if 0 -> no locus",
  "  ploc += 3*(formant); {locus_hz, prcnt, durtran_ms} = us_maleloc[ploc..ploc+2]",
  "  bouval = locus_hz + prcnt*(curval - locus_hz)/100",
  "sontyx (vowel category): 1=front-unrounded, 2=back-unrounded, 3=back-rounded.",
  "Citation: DECtalk 4.63 ph_sttr2.c:71-329 (setloc); p_us_rom.h:4449 (us_maleloc).",
  "NOTE: the two setloc prcnt adjustments (ph_sttr2.c:294-307, rounded-soncon",
  "and F2 back-cavity) are DEFERRED to a later chunk; the core locus pull is exact.",
]);

emitLociBlock("loci_female", data.loci_female, [
  "FEMALE locus table from us_femloc[] (p_us_rom.h:5366), same shape + same",
  "us_plocu index as `loci`. Selected by the chosen voice's `sex: female` field",
  "(generic, no per-voice-name branches). Female loci are ABSOLUTE female Hz",
  "(higher than male, e.g. B F2 1350 vs 900) and are NOT formant-scaled: the",
  "vowel curval is already formant_scale'd, matching DECtalk's absolute femloc.",
  "Citation: DECtalk 4.63 ph_sttr2.c:159-169 (setloc malfem); p_us_rom.h:5366.",
]);

out.push(`${indent}# Sonorant vowel-category (sontyx) per phoneme per edge (DATA), from`);
out.push(`${indent}# us_begtyp[] (forward / segment-start edge) and us_endtyp[] (backward /`);
out.push(`${indent}# segment-end edge), clamped per setloc (rounded-soncon->3, low->2).`);
out.push(`${indent}# Citation: DECtalk 4.63 p_us_rom.h us_begtyp/us_endtyp; ph_sttr2.c:95-145.`);
out.push(`${indent}vowel_category:`);
const sonorants = Object.keys(data.vowel_category).sort();
for (const ph of sonorants) {
  const c = data.vowel_category[ph];
  const parts = [];
  if (c.forward != null) parts.push(`forward: ${c.forward}`);
  if (c.backward != null) parts.push(`backward: ${c.backward}`);
  out.push(`${indent}  ${ph}: { ${parts.join(", ")} }`);
}

process.stdout.write(out.join("\n") + "\n");
