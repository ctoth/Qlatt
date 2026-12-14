"""Publish the approved issue-46 split; save bodies and IDs for resumable edits."""
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).parent
STATE = ROOT / "notes-issue-46-children.json"
REPO = "ctoth/Qlatt"

def gh(*args):
    return subprocess.check_output(["gh", *args, "--repo", REPO], text=True, encoding="utf-8").strip()

COMMON = """
Parent: #46. This child covers only the scope below; it does not close the parent tracker.

Use existing YAML loaders, CEL/HRG, diagnostics and provenance contracts. Cite speech policy or label engineering estimates explicitly. Preserve unrelated behavior and extending frontend declarations. Implementation requires focused failing regressions, fixes, and the applicable repository gates.
"""

ISSUES = [
    ("amplitude", "Formant banks: declare amplitude ranges/defaults and reject missing PFE coefficients", """
## Problem
Generated A{N} parameters in src/formant-bank.ts use a hardcoded [0, 80] dB range and 0 default. Direct calls to src/semantics/pfe-codegen.ts silently substitute ndbScale=0 and sign=1.

## Acceptance
- Add ampRange and ampDefault to each parallel formant declaration; require both whenever parallelSource is present. Reject nonfinite/reversed ranges, defaults outside the range, and parallel-only fields on cascade-only formants before expansion mutates its inputs.
- Generate A{N} parameter ranges/defaults from those declarations. Migrate every bundled bank and affected fixture, preserving current values with explicit engineering-estimate attribution.
- PFE generation rejects missing/nonfinite ndbScale and missing/invalid sign, with an identifiable error, rather than substituting acoustic coefficients. Preserve valid positive/negative-sign calculations.
- Test custom authored values, missing fields, invalid declarations, cascade-only behavior, and bundled expansion/interpreter integration.
- Document the authored amplitude contract. Bank cardinality and namespacing are excluded and remain separately tracked under #46.
"""),
    ("bank_audit", "Design audit: classify the single-formant-bank compiler constraint", """
## Scope
Read-only design audit of src/formant-bank.ts's exactly-one-bank check. Generated names such as F1, A1 and cascadeF1 currently share a namespace. Removing the check alone risks collisions.

## Deliverable and acceptance
- Trace generated node/parameter/rule names and all consumers; demonstrate the collision behavior for two banks using concrete source references or a disposable probe.
- Distinguish an acoustic policy restriction from a compiler naming constraint. Record the compatibility cost and required ownership of any namespace change.
- Produce a reviewable recommendation for retaining/documenting the constraint or adding multiple banks, with a complete proposed naming/caller migration contract if expansion is recommended.
- This issue delivers an audit only. It does not authorize a namespace redesign, and closing it does not complete the bank-cardinality item in #46. Record the adopted decision and any implementation follow-up in the parent before that item is checked off.
"""),
    ("frontend", "Frontend: declare residual rate defaults, transition overrides and parameter exclusions", """
## Scope
src/tts-frontend.ts still uses rate ?? 1, clamp limits 0.5/2, transitionMs=30 at public entry points, and excludes dur/SW/type by literal name while deriving parameter keys.

## Acceptance
- Move default rate and normalized rate bounds into cited frontend policy; runtime reads the selected frontend's values. Preserve current bundled values and explicit caller overrides.
- Use the existing lowering.transitions.default_transition_ms declaration when the caller omits an override, rather than overwriting it with a TypeScript default. Preserve configured transition scaling and fallback reporting already required by #70.
- Declare the excluded parameter names in the owning configuration, or derive them from existing schema metadata where that already expresses the same distinction. No frontend-name branches or second registry.
- Validate finite defaults/bounds and required declarations, and test changed policy values, omission, explicit overrides, inherited frontends and unchanged controls.
- Coordinate with #160: that issue owns rate/reference diagnostics and removal of 8/5 Hz continuation fallbacks; this child owns the remaining declarative defaults/bounds and parameter-selection policy. Avoid duplicate diagnostics or competing rate configuration.
"""),
    ("syllables", "Frontend: require syllabification tables and remove the nucleus-counting fallback", """
## Problem
src/tts-frontend.ts:createStructure still substitutes nucleus counting when syllabification tables are absent, assigning every role onset and only/medial positions. DECtalk declares tables; Qlatt relies on the fallback.

## Acceptance
- Every bundled frontend supplies or inherits cited syllabification tables consumed by the existing syllabifyWord implementation. Author Qlatt phone mappings against its own inventory; do not blindly copy incompatible DECtalk symbols.
- Require valid tables when loading an executable frontend, in synchronous and asynchronous paths. Keep low-level programmatic rule fixtures independent of unrelated frontend resources.
- Remove the fallback and preserve shared Word/Syllable/Segment identity and source ancestry.
- Test multisyllabic words, onset/nucleus/coda roles, first/medial/last/only positions, missing/malformed tables, and inherited qlatt-beauty loading. Include a second word so local phone indexing cannot accidentally read the first word's segments.
- Identify intended annotation corrections explicitly; run affected input-anchor, schema, single-parse and frontend regressions.
"""),
    ("scalars", "HRG scalars: declare rounding and incompressibility fallback policy", """
## Scope
src/declarative-frontend/hrg/rule-engine.ts rounds whenever the field name is duration and chooses incompressibility_ratio_vowel/consonant using runtime linguistic classification.

## Acceptance
- Derive rounding from declared scalar metadata rather than the literal duration field name. Preserve bundled millisecond behavior and demonstrate an unrelated scalar with the same declared behavior.
- Express the class-ratio fallback through existing cited rulepack policy/CEL and the declared floor field; remove host selection of linguistic ratio keys. Preserve per-phone floor precedence and the fallback diagnostic's requested/applied evidence.
- Validate every referenced item feature and inherited relation declaration. Do not replace the existing CEL engine or scalar resolver with another interpreter.
- Test configured non-duration scalars, unrounded values, per-phone floors, fallback floors, missing policy and vowel/consonant controls. Run schema and inherited single-parse checks plus Klatt duration regressions.
"""),
    ("lowering", "HRG lowering: declare profile roles and pause eligibility", """
## Scope
The old MIN_TRANSITION_EDGE_MS literal has already moved to lowering.transitions.min_transition_edge_ms on current master. Remaining evidence is the profilePoints three-role requirement in src/declarative-frontend/hrg/lowering.ts and the type == silence pauseScale gate.

## Acceptance
- Make pause-scale eligibility use the selected inventory/rulepack's declared silence identity or an authored eligibility expression, preserving punctuation pauses and ordinary-segment controls.
- Declare the profile role order and count in the owning F0 model schema, and validate against the consuming model's contract before lowering. Preserve the DECtalk model's existing voiceless/plosive/stressed ordering; do not silently generalize a fixed DSP ABI.
- Verify the configured minimum transition edge is consumed, and record existing evidence rather than duplicating its completed migration.
- Test renamed silence symbols/types, pauseScale controls, malformed/missing/reordered profile declarations and valid DECtalk rendering. Include initial-silence offsets in time assertions.
- Coordinate with #164 for transition/time-projection diagnostics; that broader observation work is excluded.
"""),
    ("inline", "Inline input: declare marker syntax, emphasis mapping and affect precedence", """
## Scope
src/input/inline.ts hardcodes two regexes, excludes digits/hyphens from preset names, maps emphasis only to strong, and selects the first global affect marker.

## Acceptance
- Add a validated inline_markers table in the input-policy owner, consumed by the existing convenience serializer. The Direction Track remains the authoritative input representation.
- Declare marker delimiters, emphasis mapping and global-affect selection policy. Preserve existing syntax and first-global-wins behavior in bundled defaults; support preset names containing digits and hyphens without restricting the preset vocabulary in TypeScript.
- Treat configured delimiters as literals, including regex metacharacters. Validate malformed declarations and handle unmatched markers as ordinary score text.
- Test configurable delimiters/levels, multiple global markers, numeric/hyphenated presets, degree parsing, malformed text and stable word anchors. No new inline-first authoring model.
"""),
    ("lts", "LTS: declare input categories, case, boundaries and prosodic markers", """
## Scope
src/g2p/lts-engine.ts fixes A-Z, NUMBER/PUNCT, uppercase conversion, space padding and prosodic markers in TypeScript, and silently skips unmatched input.

## Acceptance
- Put input case mode, boundary marker, category membership/fallback and filtered prosodic markers in the cited LTS resource. Use Unicode rule keys instead of assuming only A-Z can own rules.
- Validate policy at load, cache compiled categories/marker sets with the rule resource, and migrate both bundled LTS tables without changing current English pronunciations.
- Emit bounded diagnostics for unmatched real input, identifying the original word, character and position; distinguish generated boundary markers from dropped user input. Wire diagnostics through pronounce/transcription into the existing frontend collector.
- Test Unicode rule keys, alternate categories/boundaries/case, configurable marker filtering, unmatched characters, no-rule categories and unchanged bundled words. Keep symbol normalization in its existing HRG phase.
- Local exploratory failing tests were started during #46 delivery and saved outside the clean PR; they are examples, not an approved public schema or implementation.
"""),
    ("metrics", "Track analysis: share declared voicing, silence and warning policy", """
## Scope
src/analysis/track-metrics.ts and src/track-analysis.ts disagree on voicing; the former hardcodes SIL and the latter encodes switch/source-mode vocabularies and warning thresholds.

## Acceptance
- Add a cited metrics policy in the owning experiment/analysis configuration, including voicing_params and silence_phoneme. Both analyzers use the same selected policy for voiced/silent interval classification.
- Declare source-mode/switch interpretation and warning thresholds, using existing experiment metadata where possible. Preserve unrelated numerical measurement algorithms.
- Expose policy input through tracked callers so analysis follows the selected experiment; no frontend-name switch or parallel default registry.
- Test disagreement cases (AV and AVS separately), renamed voicing params/silence, configured thresholds/modes, nonfinite/missing parameters and duration-weighted classification with unchanged controls.
- Document any intentional change to previously inconsistent reported metrics and retain structured diagnostic evidence.
"""),
    ("transcription", "Transcription: declare compound recovery and dictionary adapter conventions", """
## Scope
src/transcribe-text.ts contains maxCompoundSpan=4, compound joiners, empty-pronunciation 50 ms duration, CMU-specific candidate ordering, slash diagnostic delimiters, and pronunciation-layer citation strings.

## Acceptance
- Declare compound span/joiners and empty-pronunciation timing in cited transcription policy; retain current bundled values and test altered values plus no-match controls.
- Move dictionary candidate conventions to the owning dictionary/transcription resource, preserving current CMU ordering. Test exact entries, leading/trailing apostrophe recovery, trailing-dot recovery and alternate pronunciations without labeling CMU behavior frontend-neutral.
- Declare diagnostic-symbol delimiters and layer provenance attribution in the same existing resource system. Keep exact vocabulary entry/source parents through pronunciation.
- Validate malformed/missing required policy before execution, migrate bundled frontends and test inherited loading. Explicitly report any fallback to an empty pronunciation using existing diagnostics.
- Normalization abbreviation/initialism/table matching delivered under #149 is excluded; compound recovery after transcription remains here.
"""),
    ("direction_audit", "Design audit: reconcile Direction Track rate, vocabulary and composition policy", """
## Scope
Audit src/input/parse.ts and src/input/direction-track.ts before migrating their residual policy: punctuation regex versus TranscriptionConfig.punctuation_tokens; local durationScale=1/rate versus frontend rate scaling; intensity defaults; SpeakerSex/emphasis/ToBI unions; and VQ composition algebra.

## Deliverable and acceptance
- Trace global and span-local rate application end to end with a concrete numeric example, including reference normalization, per-class duration effects and transition/F0 scaling. Determine whether rates are composed twice or operate at distinct scopes; record compatibility expectations.
- Map punctuation and frozen vocabularies to existing transcription, speaker, break/accent and voice-quality policy owners. Identify which symbols are protocol discriminants and which are extensible speech vocabulary.
- Inventory intensity defaults and additive/multiplicative neutral/composition algebra, with existing source citations or explicit engineering-estimate attribution.
- Produce a bounded implementation specification stating the canonical rate contract, ownership, provenance parents and focused acceptance fixtures. Preserve the direct local-affect-to-global-affect edge.
- This is a design audit only. Do not change input semantics under an unresolved rate contract. Closing the audit does not check off the corresponding residual implementation item in #46; record the adopted design and implementation follow-up there.
"""),
    ("input_citations", "Input provenance: source attribution from owning policy resources", """
## Scope
src/input/parse.ts embeds attribution strings for normalization/directions/affect/voice operations rather than using the configured policy resource's citations.

## Acceptance
- Inventory each embedded attribution and connect it to the existing policy resource or an explicitly labeled host engineering contract. No invented paper citation for a software convention.
- Carry authored citations and exact preset/vocabulary entry evidence into the existing provenance records; keep record subjects, stages and direct parent contracts intact.
- Validate required source attribution at the owning resource boundary, and test alternate configured citations, missing attribution, global/local affect and preset application ancestry.
- Run test/input.test.ts and applicable source-provenance regressions. Changes to rate algebra or vocabulary semantics belong to the separate Direction Track design/implementation work.
"""),
    ("g2p_order", "G2P: declare pronunciation layer priority", """
## Scope
src/g2p/index.ts fixes dictionary, clitic, morphology and LTS priority as control flow.

## Acceptance
- Declare the ordered pronunciation layers in the cited frontend transcription/G2P resource and validate supported operations without freezing linguistic priority in TypeScript.
- Preserve the bundled dictionary -> clitic -> morphology -> LTS order; test an alternate declared priority where multiple layers can succeed.
- Keep generated pronunciations routed through the shared lexical-stress stage exactly once, retaining source layer, morphology hints and provenance ancestry. Dictionary pronunciations retain their existing stress.
- Test invalid/duplicate layers, missing required fallback resources, dictionary success, clitic/morphology success and LTS fallback. Use existing loaders and pronunciation implementations, not another plugin or rule engine.
- Coordinate with the transcription-policy child for shared resource fields and citation attribution.
"""),
]

state = json.loads(STATE.read_text(encoding="utf-8")) if STATE.exists() else {}
for key, title, body in ISSUES:
    body_path = ROOT / f"notes-issue-46-child-{key}.md"
    body_path.write_text(COMMON.strip() + "\n\n" + body.strip() + "\n", encoding="utf-8")
    if key not in state:
        url = gh("issue", "create", "--title", title, "--body-file", str(body_path))
        state[key] = {"number": int(url.rsplit("/", 1)[-1]), "url": url, "title": title}
        STATE.write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")
    print(key, state[key]["url"], flush=True)

parent = json.loads(gh("issue", "view", "46", "--json", "body"))["body"]
if "## Split delivery map" not in parent:
    (ROOT / "notes-issue-46-parent-before.md").write_text(parent, encoding="utf-8")
    mappings = [
        "#202", "#203 (bank audit), #202 (PFE coefficients)", "#204 and existing #160",
        "#205", "#206", "#207", "#208", "#209", "#210", "#211",
        "#212 (design audit; implementation remains outstanding)", "#213", "#214",
    ]
    lines = parent.splitlines()
    index = 0
    updated = []
    for line in lines:
        if line.startswith("- [ ] "):
            if index == 1:
                updated.append('- [ ] `src/formant-bank.ts`: "exactly one formant bank" compiler constraint. Audit: #203; implementation disposition remains outstanding.')
                updated.append('- [ ] `src/semantics/pfe-codegen.ts`: silent `ndbScale ?? 0` and `sign ?? 1` fallbacks. Delivery: #202.')
            else:
                updated.append(line + " Delivery: " + mappings[index] + ".")
            index += 1
        else:
            updated.append(line)
    if index != len(mappings):
        raise RuntimeError(f"Expected 13 original checklist items, found {index}; review before editing")
    updated.extend(["", "## Split delivery map", "",
        "Split authorized on 2026-09-08. #202 is the first implementation delivery. This tracker stays open until every residual item is delivered or explicitly resolved with evidence. Issue filing alone completes no checklist item.", "",
        "#203 and #212 are bounded design audits, not authorization to implement an unresolved bank namespace or rate/input contract. Their closure alone does not complete the corresponding parent item; record adopted decisions and implementation follow-ups here.", "",
        "| Child | Scope |", "| --- | --- |"])
    updated.extend(f'| #{entry["number"]} | {entry["title"]} |' for entry in state.values())
    updated.extend(["| #160 (existing) | Rate/reference diagnostics and required continuation-rise policy |", "",
        "Current-source audit: the old MIN_TRANSITION_EDGE_MS literal is already represented by lowering.transitions.min_transition_edge_ms; #207 verifies that existing migration and owns the remaining profile/pause policy. #149 is closed; normalization ownership stays with the #38 delivery rather than being duplicated here.", ""])
    body_path = ROOT / "notes-issue-46-parent-split.md"
    body_path.write_text("\n".join(updated), encoding="utf-8")
    gh("issue", "edit", "46", "--body-file", str(body_path))
    print("Updated parent #46", flush=True)

def api(*args):
    return subprocess.check_output(["gh", "api", *args], text=True, encoding="utf-8").strip()

endpoint = f"repos/{REPO}/issues/46/sub_issues"
linked = {entry["number"] for entry in json.loads(api(endpoint))}
for entry in state.values():
    number = entry["number"]
    if number not in linked:
        issue_id = json.loads(api(f"repos/{REPO}/issues/{number}"))["id"]
        api(endpoint, "--method", "POST", "-F", f"sub_issue_id={issue_id}")
        print(f"Linked #{number} as a sub-issue", flush=True)
