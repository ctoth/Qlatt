"""File the approved Rust follow-ups and update existing ownership trackers.

Run with --apply to publish. Without it, write reviewable drafts only.
Uses body files, saves original issue bodies, and reuses exact-title matches.
"""
import argparse
import json
import difflib
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REPO = "ctoth/Qlatt"


def gh(*args):
    return subprocess.check_output(["gh", *args, "--repo", REPO], text=True, encoding="utf-8").strip()


ISSUES = [
    ("semantics", "Rust CEL: implement semantics evaluation with differential frame tests", """## Problem
#85's pinned spike establishes a viable cel-rust foundation, but it is not a native semantics evaluator. Every realized parameter needs Qlatt's numeric dialect, document-owned builtins and dependency ordering before #89 can render a track correctly.

## Decision and scope
- Implement a reusable Rust semantics module using `cel = 0.14.5` with a committed lockfile, shared by the native host. Use the existing evaluator rather than writing a second narrow evaluator.
- Match `src/semantics/cel-evaluator.ts`, `register-builtins.ts`, `topological-evaluator.ts`, and host-contract section 4: parameters/defaults/constants/sampleRate, frame overrides, dependencies, realized-value references and passthrough values.
- Keep context numbers as binary64; retain CEL integer literals and integer division. Lower mixed numeric operations to typed compatibility helpers while preserving integer arithmetic, string/list addition, short circuiting and error order. Do not globally convert integer literals to doubles. Arithmetic in the pinned Rust interpreter bypasses ordinary function-overload registration; named helpers were demonstrated by the spike.
- Enable optional syntax where CEL source is compiled. Retain original expression identity and source information through adaptation.
- Register numeric functions using the owning semantics document's amplitude tables and domains, including dbToLinear, dbToLinearKlsyn, proximity and resonatorMagnitudeDb. Preserve finite-input checks, rounding, truncating `%`, floored `mod`, zero-divisor errors, and diagnostic behavior.
- This issue owns realized parameter evaluation and its differential harness. Graph execution/audio scheduling remain #89/#87; frontend string/regex and HRG execution are separate follow-ups.

## Acceptance
- TDD regressions fail before each implemented compatibility behavior and pass afterward. Cover both mixed operand orders, integer-only division, double remainder, rounding ties, signed/zero modulo, invalid inputs, missing fields, dead branches and dependency cycles.
- A reusable script produces TypeScript reference cases and compares Rust realized values for every semantics.yaml experiment, including inheritance, defaults, overrides, branch boundaries and invalid documents. Every experiment is named in the report; no silent skips.
- Discrete results/errors match exactly. Numerical comparisons use explicit per-operation tolerances justified in the fixture contract, with raw values retained; no blanket tolerance hides a dialect mismatch.
- The corpus comparison runs in automated tests and identifies experiment, expression, frame and source for each mismatch. Runtime errors/clamps/defaults retain the host contract's diagnostics and source attribution.
- Native host consumption requires no JavaScript runtime. Document the API and reproduction commands.

## Dependencies and evidence
Parent #83; follows publication of #85's spike and the load-time validation correction discovered by it. Blocks #89's semantics integration. Reference source is the merged TypeScript implementation, not the pre-fix malformed fallback.
Local evidence awaiting publication: spike `686556bf` on `spike/issue-85-rust-cel`; validation fix `b0a8e04a` on `fix/cel-load-validation`. Artifact paths: `investigations/cel-prototype-rust/{README.md,report.md,builtins.md,input.json,results.json}`.

Effort: L, bounded to semantics and differential tests.
"""),
    ("strings", "Rust CEL: match Qlatt string, collection and ECMAScript regex builtins", """## Problem
The #85 spike found missing join and custom string/regex functions, plus a concrete Unicode mismatch: `size('😀')` is 1 in the TypeScript reference and 4 in pinned cel-rust. Frontend normalization cannot use an approximate replacement for its ECMAScript behavior.

## Decision and scope
- Extend the Rust CEL compatibility layer from @semantics@ with the pure string/collection/presence surface listed by `CEL_FUNCTION_CATALOG` and the #85 normative binding contract.
- Preserve the distinction between CEL string conversion/code-point size and ECMAScript String coercion/UTF-16 substring positions.
- Implement isTrue, lower, get, split, substring, concat, matches, regexReplace, regexSplit, literalPattern, and join with their exact reference contracts; retain native receiver macros where differential fixtures prove parity.
- Regex operations preserve ECMAScript matching, flags, replacement substitutions and captured split delimiters. This remains native Rust code; do not shell out to JavaScript or silently substitute an RE2-only contract.
- Pure CEL values only here. Inventory/vocabulary provenance, item identity and transaction-dependent callbacks belong to the HRG binding issue.

## Acceptance
- Differential TDD fixtures cover absent/null/false/zero/empty properties, inherited-property exclusion, invalid argument types, list-vs-string concatenation, empty separators, substring swapping/clamping and supplementary Unicode characters.
- Regex fixtures cover the patterns in all bundled normalization rules, lookahead, capture replacement, first/global replacement, flags, invalid patterns, captured split delimiters and escaped literal alternatives.
- CEL comprehension fixtures cover map/filter/all/exists/exists_one, nested binder scope and receiver arities; code-point size and UTF-16 slicing have separate assertions.
- The test report names every required pure builtin and supported arity, with no unclassified or silently skipped entry. Shared fixtures are usable by both TypeScript and Rust in CI.
- No production frontend switch or linguistic rule rewrite is included.

Parent #83. Depends on @semantics@ and the published #85 contract. Reuses #142/#143 normalization behavior and fixtures; does not duplicate their host actions.

Effort: L, bounded to pure compatibility functions.
"""),
    ("hrg", "Rust frontend: implement transaction-aware HRG CEL bindings", """## Problem
CEL arithmetic parity does not implement the frontend. Navigation, inventory, vocabulary, timing anchors and prosodic helpers depend on stable HRG identity and versioned reads; plain JSON copies would lose the provenance and transaction behavior required by AGENTS.md.

## Decision and scope
- Implement the context bindings enumerated by the #85 catalog against Rust typed items, relations and transactions, preserving shared identity by stable IDs.
- Cover navigation/path/associations, selected inventory targets, vocabulary lookup, temporal anchors, scans, structural word/syllable helpers and trajectory-control projection.
- Preserve missing-target behavior, active-item filtering, scan order, numeric coercion and source/selection distinctions from `buildEvaluationContext` in `src/declarative-frontend/hrg/rule-engine.ts`.
- Integrate read dependencies through the generic accumulator owned by #230; do not establish a competing permanent provenance system. Source spans and citations come from #227's checked artifact.
- This is the callback/state substrate tested using supplied graphs. Rule selection/execution and complete utterance lowering belong to the checked-rulepack executor follow-up.

## Acceptance
- Each registered context function and arity has a normative definition and a TypeScript/Rust differential fixture; the catalog coverage check fails when a binding is missing.
- Fixtures exercise missing relations/items, shared views through multiple relations, suppressed items, repeated equal-spelling word runs, forward/backward scans, association updates and temporal anchors.
- Values, selected item IDs and versioned read dependencies match. Inventory/vocabulary failures emit matching diagnostic codes; successful decisions preserve citations, source origins and parent dependencies.
- Tests show rejected transactions leave no committed writes or false success provenance. No detached item copies substitute for live graph identity.
- The adapter has no hidden global current-context owner; independent utterances cannot leak bindings or provenance into each other.

Parent #83 / #226. Depends on @semantics@, @strings@, and the compiler/accumulator contracts from #227 and #230. This is not a second implementation of the rulepack compiler.

Effort: L, bounded to HRG state and CEL bindings.
"""),
    ("executor", "Rust frontend: execute checked rulepacks and prove frame/provenance parity", """## Problem
#83 still has an unspecified later native-frontend item. The adopted attribute model (#226, `docs/attribute-model.md` decision 9) requires a native engine over checked compiler output, not a Rust port of YAML parsing and macro expansion.

## Decision and scope
- Build the native executor over #227's checked expression/rulepack form, mapping that form into the cel-rust evaluation substrate. TypeScript remains the compiler for YAML, includes, inheritance, macro expansion and static validation; Rust does not accept unchecked CEL text as a frontend rulepack substitute.
- Execute the declared structure/order, scalar folds/composition, frame rules and transition rules delivered under #226, using the transaction-aware bindings from @hrg@ and generic accumulator from #230.
- Input is a checked frontend artifact plus a typed utterance graph; output is lowered frames plus diagnostics and explain/provenance records. Tests construct the input graph from the TypeScript frontend before rule execution. Native text transcription/dictionary/LTS loading remains a separate later #83 milestone.
- Retain source spans through compiled-expression adaptation and every decision. Keep synthesizer-specific speech policy in the checked artifact.

## Acceptance
- Run all three bundled frontends on a frozen differential corpus. Compare final frames, selected rule order, structural changes, scalar results, diagnostic codes, citation-bearing provenance DAGs and UTF-16 source spans against the TypeScript execution of the same checked artifact.
- Tests cover successful and rejected transactions, absent fields, nested macros already expanded by the compiler, normalization list expansion, temporal anchors and replay/read-set behavior.
- Integer/discrete structure matches exactly. Any numerical tolerance is explicit and justified by the owning operation; unexplained differences fail the test rather than refreshing goldens.
- Input schema/version mismatches fail with a source-aware diagnostic. No native YAML/macro validator is introduced, and no raw-expression fallback bypasses the checked contract.
- Automated tests and reproduction scripts exercise the actual Rust executor. Production host switching and performance claims await the benchmark follow-up.

Parent #83 / #226. Depends on @hrg@ and completion of #227, #228, #229, #230 and #231 so this port follows the adopted attribute model. Backend track-to-audio remains #89.

Effort: L, bounded to checked-artifact/graph-in and frames/explain-out.
"""),
    ("bench", "Native Rust: benchmark validated semantics and frontend execution before host adoption", """## Problem
The #85 spike establishes compatibility work, not speed. A native implementation must not be called faster or switched into a host based on parser microbenchmarks while startup, cache population or complete utterance costs dominate.

## Decision and scope
- Add a reusable benchmark harness for TypeScript and Rust using the same experiments, input corpus, sample rates and output-validation fixtures.
- Report cold process startup, document/checked-artifact load, expression preparation, warm cached semantics, complete frontend execution and native track-to-audio rendering separately.
- Measure compile/cache/runtime cost, memory and utterance latency distributions in release builds. Record hardware, toolchains, exact commits, corpus sizes, sample counts and raw measurements.
- This issue records the adoption assessment. It does not invent a universal latency target, claim an unmeasured speedup, or automatically switch existing browser/Node/NVDA hosts.

## Acceptance
- Required parity suites from @semantics@, @executor@ and #89 pass on the exact measured candidate before comparing performance.
- A checked-in script runs warmup plus repeated trials, reports distributions and retains raw samples. Startup and warm execution are not averaged together.
- Results compare equivalent work and verify outputs; no benchmark deletes diagnostics/provenance from only one implementation.
- A report states where Rust improves/regresses, the observed limits, and whether a separate production integration change is justified. Integration remains an explicitly scoped follow-up.
- Timing variability does not make functional CI flaky: correctness is required in CI; benchmark data is reported rather than asserted against wall-clock thresholds.

Parent #83. Depends on @semantics@, @executor@ and #89. Existing speak-server latency #236 remains independent and should not wait for this native work.

Effort: M.
"""),
]


def main():
    apply = argparse.ArgumentParser()
    apply.add_argument("--apply", action="store_true")
    publish = apply.parse_args().apply
    existing = json.loads(gh("issue", "list", "--state", "all", "--limit", "500", "--json", "number,title"))
    ids = {}
    for key, title, template in ISSUES:
        body = template
        for dependency, number in ids.items():
            body = body.replace(f"@{dependency}@", f"#{number}")
        draft = ROOT / f"{key}.md"
        draft.write_text(body, encoding="utf-8", newline="\n")
        match = next((issue for issue in existing if issue["title"] == title), None)
        if match:
            ids[key] = match["number"]
        elif publish:
            url = gh("issue", "create", "--title", title, "--body-file", str(draft))
            ids[key] = int(url.rsplit("/", 1)[1])
            print(url, flush=True)
        else:
            ids[key] = key.upper()
        (ROOT / "created.json").write_text(json.dumps(ids, indent=2) + "\n", encoding="utf-8")

    links = "\n".join(f"- [ ] #{ids[key]} {title}" for key, title, _ in ISSUES)
    marker = "## Rust CEL delivery plan (2026-09-08)"
    for number in [85, 83, 89, 227, 226]:
        issue = json.loads(gh("issue", "view", str(number), "--json", "body,title,state"))
        backup = ROOT / f"issue-{number}-before.json"
        if not backup.exists():
            backup.write_text(json.dumps(issue, indent=2) + "\n", encoding="utf-8")
        body = json.loads(backup.read_text(encoding="utf-8"))["body"].replace("\r\n", "\n").split(marker)[0].rstrip()
        if number == 85:
            body = body.replace("The frontend rule engine adds a second, larger CEL surface (43 context functions).", "The frontend rule engine adds a second, larger CEL surface, including normalization, collections and transaction-dependent HRG functions; use the current CEL_FUNCTION_CATALOG rather than a fixed function count.")
            addition = f"""The recorded direction is **adopt cel-rust with a Qlatt compatibility layer**, not a second narrow evaluator. The Rust crate is pinned as `cel = 0.14.5`.

Local spike commit `686556bf` (`spike/issue-85-rust-cel`) contains `scripts/audit-cel-constructs.ts` and `investigations/cel-prototype-rust/` with the report, complete binding contract, source inventory, native results and decision. At that snapshot: 67 YAML files, 2,956 occurrences, 1,632 expressions and 97 constructs; 1,623 expressions compile natively. Valid optional access works with `enable_optional_syntax(true)`.

The nine rejected expressions were malformed `has(current.?A2)` through A10 fallback variants; the A10 probe also errored in the reference. Local TDD fix `b0a8e04a` (`fix/cel-load-validation`) propagates all CEL check failures during load and corrects the shared template; 260 focused tests, core typecheck and lint passed. Re-run the audit on the integrated candidate rather than treating the old counts as post-fix evidence.

Measured native gaps: mixed numeric arithmetic, double remainder, Unicode string size, join and required host functions. Named Rust mixed-add/mod/round bindings passed bounded probes; complete native frame/frontend parity has not been demonstrated.

**Delivery status:** both commits are local and have no published PR in this session. Keep this audit open until its artifacts are published and merged. The production implementation is tracked separately:

{links}

Backend semantics is the first deliverable. The frontend consumes #227's checked expression/rulepack artifact under #226; it does not port the YAML compiler. Filing these follow-ups does not complete their acceptance criteria."""
        elif number == 83:
            body = body.replace("The only stated gap is CEL dialect parity.", "The CEL audit now establishes the compatibility work below; a production Rust evaluator and host remain to be delivered.")
            body = body.replace("But every crate is `cdylib`-only, built only for `wasm32-unknown-unknown`.", "Native linkability is tracked by the now-closed #84.")
            body = body.replace("Missing: a Rust graph executor, a Rust automation scheduler, a Rust CEL evaluator, crates for the five JavaScript-only primitives, and a frontend-independent conformance fixture set.", "Still needed: a Rust graph executor/scheduler integration, a production Rust CEL evaluator, and the frontend-independent conformance fixture set. Native primitive work #88 and the host-neutral scheduler extraction #87 are closed; their integration belongs to #89.")
            for done in (84, 87, 88):
                body = body.replace(f"- [ ] #{done} ", f"- [x] #{done} ")
            body = body.replace("- [ ] Later: native frontend (CEL rule engine over the HRG, YAML, CMU dict); sequence after the backend, consuming tracks from the TypeScript frontend meanwhile", f"- [ ] Native checked-rulepack frontend execution: #{ids['executor']} after the backend and #226; TypeScript supplies typed input graphs initially\n- [ ] Later: native text transcription, dictionary and LTS integration; separate from checked-rulepack execution")
            addition = f"""Use cel-rust with explicit Qlatt compatibility bindings. #85's audit and the validation correction are local commits awaiting publication, not a completed native host.

{links}

Sequence: semantics differential parity first, then #89 baseline track-to-audio conformance. Frontend work follows the checked-artifact/attribute model in #226/#227, with native transcription kept separate. Benchmark the correct integrated candidate before proposing production host adoption. #86 remains the audio-fixture owner."""
        elif number == 89:
            addition = f"""The Rust CEL decision is now pinned by #85: use cel-rust plus Qlatt compatibility bindings. Depend on #{ids['semantics']} for the reusable semantics evaluator and its experiment-wide differential tests; do not implement another evaluator inside qlatt-host.

Existing dependencies remain #84, #86, #87 and #88. This issue owns the graph/scheduler/render integration and klatt80-baseline track-to-WAV conformance. Frontend execution is #{ids['executor']}; performance/adoption assessment is #{ids['bench']}. A successful native parse is not sufficient semantics acceptance."""
        elif number == 227:
            addition = f"""Native consumer: #{ids['executor']}, supported by #{ids['hrg']}. Preserve `docs/attribute-model.md` decision 9: emit a checked expression form with source spans, not raw unchecked CEL text requiring a second runtime DSL validator. The Rust consumer maps that checked form into the pinned cel-rust evaluation substrate.

Keep macro/include/inheritance resolution, static validation and source attribution compiler-owned. Preserve expression/source identity through any numeric compatibility lowering. #85 remains the dialect evidence; #{ids['semantics']} owns the backend numeric semantics implementation. Coordinate this compiler output contract with the native consumer rather than creating a parallel artifact format."""
        else:
            addition = f"""The later native frontend is now bounded by #{ids['hrg']} (transaction-aware CEL bindings) and #{ids['executor']} (checked-artifact/typed-graph-in, frames/explain-out). The latter depends on #227–#231 and preserves the compiler/native split and generic accumulator. It is not a direct port of the pre-attribute-model lowering implementation.

The independent backend semantics step is #{ids['semantics']}; #{ids['strings']} supplies pure frontend compatibility and #{ids['bench']} measures the completed native path. Native transcription remains a separate later #83 milestone."""
        body += f"\n\n{marker}\n\n{addition}\n"
        draft = ROOT / f"issue-{number}-after.md"
        draft.write_text(body, encoding="utf-8", newline="\n")
        if publish:
            gh("issue", "edit", str(number), "--body-file", str(draft))
            updated = json.loads(gh("issue", "view", str(number), "--json", "body"))["body"]
            if updated.replace("\r\n", "\n").rstrip() != body.replace("\r\n", "\n").rstrip():
                print("\n".join(list(difflib.unified_diff(body.splitlines(), updated.splitlines(), fromfile="draft", tofile="remote"))[:55]))
                raise RuntimeError(f"Remote body verification failed for #{number}")
            print(f"Updated and verified #{number}", flush=True)
    if publish:
        for key, title, _ in ISSUES:
            issue = json.loads(gh("issue", "view", str(ids[key]), "--json", "title,body,state,url"))
            if issue["title"] != title or "## Acceptance" not in issue["body"] or "@semantics@" in issue["body"]:
                raise RuntimeError(f"Child verification failed: {key}")
            print(f"Verified {issue['url']}", flush=True)


if __name__ == "__main__":
    main()
