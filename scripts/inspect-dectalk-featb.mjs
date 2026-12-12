// Decode DECtalk 4.63 us_featb[] (p_us_rom.h:1047-1149) into the TILT phone
// classes used by us_gettar PTILT branch (p_us_st1.c:250-294), to confirm the
// per-phoneme TL target for each port phoneme.
//
// Feature bit flags (ph_defs.h):
const FVOICD = 0o2; // 0000002
const FOBST = 0o40; // 0000040
const FPLOSV = 0o100; // 0000100
const FNASAL = 0o200; // 0000200
const FDUMMY_VOWEL = 0o4000; // 004000

// US phoneme codes (l_all_ph.h:61-119). index -> name.
const codes = {
  0: "SIL",
  1: "IY",
  2: "IH",
  3: "EY",
  4: "EH",
  5: "AE",
  6: "AA",
  7: "AY",
  8: "AW",
  9: "AH",
  10: "AO",
  11: "OW",
  12: "OY",
  13: "UH",
  14: "UW",
  15: "RR",
  16: "YU",
  17: "AX",
  18: "IX",
  19: "IR",
  20: "ER",
  21: "AR",
  22: "OR",
  23: "UR",
  24: "W",
  25: "Y",
  26: "R",
  27: "LL",
  28: "HX",
  29: "RX",
  30: "LX",
  31: "M",
  32: "N",
  33: "NX",
  34: "EL",
  35: "DZ",
  36: "EN",
  37: "F",
  38: "V",
  39: "TH",
  40: "DH",
  41: "S",
  42: "Z",
  43: "SH",
  44: "ZH",
  45: "P",
  46: "B",
  47: "T",
  48: "D",
  49: "K",
  50: "G",
  51: "DX",
  52: "TX",
  53: "Q",
  54: "CH",
  55: "JH",
  56: "DF",
  57: "TZ",
  58: "CZ",
};

// us_featb[] values transcribed from p_us_rom.h:1049-1148 (index 0..58 used).
const featb = [
  16, 31, 31, 31, 31, 31, 31, 31, 31, 31, 31, 31, 31, 31, 31, 31, 1055, 31, 31, 31, 31, 31, 31, 31,
  1850, 1818, 1818, 1818, 272, 794, 794, 9626, 9626, 9626, 27, 10594, 9371, 288, 290, 288, 290, 288,
  290, 288, 290, 10592, 10594, 10592, 10594, 10592, 10594, 8482, 10594, 0, 10528, 10530, 8482, 288,
  288,
];

// USP_JH for the affricate special-case (port symbol JH). USP_HX = 'h' = HH.
const USP_JH_NAME = "JH";
const USP_HX_NAME = "HX"; // maps to port HH

function tiltClass(idx) {
  const name = codes[idx];
  const f = featb[idx] ?? 0;
  // p_us_st1.c PTILT branch, in order. CRITICAL: the FDUMMY_VOWEL test at :265
  // reads pDph_t->allofeats[] (the DYNAMIC structural/prosodic array), NOT the
  // static phone_feature/us_featb table this script holds. FDUMMY_VOWEL is set
  // ONLY on synthesis-time-INSERTED dummy-vowel segments
  // (ph_inton1.c:1818  allofeats[nphon+1] = allofeats[nphon] | FDUMMY_VOWEL) —
  // i.e. plosive-release placeholder segments that have NO port phoneme. The
  // real B/D/G phone segments never carry it dynamically, so they fall through
  // to the FOBST branch and hit TL=40 ("Max tilt for [b,d,g]", :276). Therefore
  // we must NOT consult the static FDUMMY_VOWEL bit here; it would wrongly route
  // every stop to TL=10. The :269 FOBST test uses phone_feature (us_featb), which
  // IS what this script holds — so that branch is decoded correctly.
  if (idx === 0) return { tl: 0, why: "GEN_SIL" };
  if (name === USP_HX_NAME) return { tl: 20, why: "USP_HX (/h/)" };
  // (static FDUMMY_VOWEL bit deliberately IGNORED — see comment above)
  if (f & FOBST) {
    if (f & FVOICD && (f & FPLOSV || name === USP_JH_NAME)) {
      return { tl: 40, why: "FOBST & FVOICD & (FPLOSV|JH) -> max tilt b/d/g/jh" };
    }
    return { tl: 7, why: "FOBST (non voiced-plosive)" };
  }
  if (f & FNASAL) return { tl: 6, why: "FNASAL (+6)" };
  // female front vowel (begtyp/endtyp==1) is a runtime VOICE condition (+6),
  // not a static phone class -> static default is the vowel/sonorant else branch.
  return { tl: 3, why: "else (vowel/glide/liquid, +3)" };
}

const rows = [];
for (let i = 0; i <= 58; i++) {
  const name = codes[i];
  if (!name) continue;
  const f = featb[i] ?? 0;
  const c = tiltClass(i);
  rows.push({
    idx: i,
    name,
    featb: f,
    voicd: !!(f & FVOICD),
    obst: !!(f & FOBST),
    plosv: !!(f & FPLOSV),
    nasal: !!(f & FNASAL),
    dummy: !!(f & FDUMMY_VOWEL),
    tl: c.tl,
    why: c.why,
  });
}

console.log("idx  name  featb   V O P N D  -> TL  (why)");
for (const r of rows) {
  console.log(
    String(r.idx).padStart(3),
    r.name.padEnd(5),
    String(r.featb).padStart(6),
    [r.voicd, r.obst, r.plosv, r.nasal, r.dummy].map((b) => (b ? "1" : ".")).join(" "),
    "->",
    String(r.tl).padStart(2),
    " ",
    r.why,
  );
}

// group by TL
const byTl = {};
for (const r of rows) {
  byTl[r.tl] ??= [];
  byTl[r.tl].push(r.name);
}
console.log("\nBy TL target:");
for (const tl of Object.keys(byTl).sort((a, b) => a - b)) {
  console.log(`  TL=${tl}: ${byTl[tl].join(", ")}`);
}
