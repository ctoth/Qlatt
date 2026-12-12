# Qlatt Backend/Frontend Separation Exploration

## FINDINGS

### 1. BACKENDS (public/experiments/)
**Location:** `./public/experiments/` (main), `./src/experiments/` (load logic only)

**Complete inventory:**
1. **dectalk-english** - FULL (graph.yaml, registry.yaml, semantics.yaml)
2. **klatt80-baseline** - FULL (graph.yaml, registry.yaml, semantics.yaml)
3. **klsyn88** - FULL (graph.yaml, registry.yaml, semantics.yaml, tests.yaml)
4. **stevens91** - FULL (graph.yaml, registry.yaml, semantics.yaml)
5. **test-inherit** - STUB (semantics.yaml only)

**Backend files:** 
- Load logic: src/experiments/load-experiment-config.ts
- Loads manifest.json from public/experiments/manifest.json
- Backend selection: independent from frontend

### 2. FRONTENDS (public/rules/frontends/)

**Two frontends exist:**

#### qlatt-english
- frontend.yaml (34 KB)
- inventory.yaml (21.9 KB)
- lts-rules.yaml (29.9 KB)
- morphology.yaml, phonotactics.yaml, normalization-*.yaml
- **Phases (8):** annotation, duration, formant, normalize, orthography, postlexical, prosody, structural
- policy/ directory (accent-policy, break-policy, tune-grammar)
- NO speakers/ directory
- NO source-contour.yaml

#### dectalk-english
- frontend.yaml (67.3 KB - MUCH LARGER)
- inventory.yaml (27.5 KB)
- lts-rules.yaml (107.5 KB - MUCH LARGER, 3.6x bigger)
- morphology.yaml, phonotactics.yaml, normalization-*.yaml
- **Phases (6):** annotation, duration, formant, postlexical, prosody, structural
  - **MISSING:** normalize, orthography (compared to qlatt-english!)
- speakers/ directory (qlatt-english lacks this)
- source-contour.yaml (qlatt-english lacks this)

**Key difference:** dectalk-english is significantly larger in rules (3.6x larger lts-rules), has speaker profiles, omits normalize and orthography phases.

### 3. INVENTORY FILES
- **Only TWO:** public/rules/frontends/{qlatt-english,dectalk-english}/inventory.yaml
- Backends do NOT have inventories
- No global public/rules/inventory.yaml
- Inventory is per-frontend, not per-backend

### 4. PAIRING/SELECTION LOGIC (CRITICAL FINDING)

**Frontend selection:**
- Default: "qlatt-english" (src/tts-frontend.ts)
- Independent selection via options.frontendId
- Frontend registry: src/declarative-frontend/rule-pack.ts
  ```
  const BUNDLED_FRONTEND_RULEPACK_PATHS = {
    "qlatt-english": "/rules/frontends/qlatt-english/frontend.yaml",
    "dectalk-english": "/rules/frontends/dectalk-english/frontend.yaml",
  }
  ```

**Backend/Experiment selection:**
- Via experimentId (independent parameter)
- Load logic: src/experiments/load-experiment-config.ts loads from manifest.json
- No discovered DEFAULT experiment in code yet

**INDEPENDENCE CONFIRMED:** frontendId and experimentId are separate parameters, not hardcoded together

### 5. CROSS-CONTAMINATION / ENTANGLEMENT (CRITICAL)

**Found in src/builtin-functions.ts (SHARED CODE):**
```
// Klatt amplitude tables (ndbCor, ndbScale, klsynAmpTable) loaded from
// public/experiments/klatt80-baseline/semantics.yaml at module load time

const KLATT_AMP_TABLES_PATH = "/experiments/klatt80-baseline/semantics.yaml";

klsynAmpTable: number[];
// klsyn88 amplitude lookup table — DBtoLIN(dB) = klsynAmpTable[dB] * 0.001
// Source: klsyn88 parwvt.h
export const klsynAmpTable: number[] = klattAmpTables.klsynAmpTable;
```

**CONTAMINATION 1:** builtin-functions.ts hardcodes loading from klatt80-baseline/semantics.yaml
- This means even when using dectalk-english or klsyn88 backend, klatt80-baseline amplitude table is used!
- klsynAmpTable is exported globally, used by multiple processors

**Found in src/declarative-frontend/engine.ts:**
```
if (raw === "standard" || raw === "klatt") return raw;
if (state.resolution === "klatt") {
  // ... klatt-specific code
}
```

**CONTAMINATION 2:** Resolution type checks for "klatt" in shared engine code
- Suggests some acoustic features are resolution-dependent

**Found in src/declarative-frontend/cel-expressions.ts:**
```
"dectalk_obstruent_profile"  // function exists specifically for dectalk
```

**CONTAMINATION 3:** dectalk_obstruent_profile() is a dectalk-specific builtin function in shared code

**Found in multiple paths:**
- src/declarative-frontend/index.ts: hardcodes '/rules/frontends/qlatt-english/inventory.yaml'
- src/g2p/index.ts: hardcodes '/rules/frontends/qlatt-english/lts-rules.yaml'
- src/g2p/lts-engine.ts: hardcodes lts-rules.yaml path to qlatt-english
- src/g2p/morphology.ts: hardcodes morphology.yaml to qlatt-english
- src/g2p/syllabify.ts: hardcodes phonotactics.yaml to qlatt-english
- src/g2p/text-normalize.ts: hardcodes normalization paths to qlatt-english
- src/accent-policy.ts: hardcodes accent-policy to qlatt-english
- src/break-policy.ts: hardcodes break-policy to qlatt-english
- src/tune-grammar.ts: hardcodes tune-grammar to qlatt-english

**CONTAMINATION 4:** Multiple g2p/ modules have qlatt-english paths as DEFAULTS

### 6. REFERENCE IMPLEMENTATIONS
- Searched for ~/src/klatt80, ~/src/klatt-syn, ~/src/klsyn paths
- Found mentions only in comments and CLAUDE.md
- No active integration in build scripts or golden generation

### SUMMARY OF ENTANGLEMENT

**Files with branching/hardcoding:**
1. src/builtin-functions.ts - Hardcodes klatt80-baseline for amplitude tables (MAJOR)
2. src/declarative-frontend/engine.ts - Checks for "klatt" resolution (minor)
3. src/declarative-frontend/cel-expressions.ts - dectalk_obstruent_profile() builtin (minor, frontend-specific)
4. src/g2p/* - Multiple modules hardcode qlatt-english defaults (MODERATE)
5. src/accent-policy.ts - Hardcoded path to qlatt-english
6. src/break-policy.ts - Hardcoded path to qlatt-english
7. src/tune-grammar.ts - Hardcoded path to qlatt-english

**Key insight:** Frontends CAN be independently selected via frontendId, BUT:
- G2P (text normalization, LTS, morphology) defaults to qlatt-english
- Builtin functions load constants from klatt80-baseline
- This means dectalk-english frontend with klsyn88 backend will still use qlatt-english's g2p rules!

### 7. PHASE DIFFERENCES

**qlatt-english phases (8):**
annotation, duration, formant, normalize, orthography, postlexical, prosody, structural

**dectalk-english phases (6):**
annotation, duration, formant, postlexical, prosody, structural
- Missing: normalize, orthography

This suggests dectalk-english frontend expects different preprocessing or doesn't need those phases.

## NEXT STEPS FOR DEEP ANALYSIS
1. Read src/declarative-frontend/index.ts to understand how frontend selection flows through g2p
2. Read src/tts-frontend.ts to see if frontendId is passed to g2p functions
3. Check if dectalk-english actually passes frontendId to g2p or falls through to defaults
4. Verify if src/builtin-functions.ts loads are parameterizable by backend
