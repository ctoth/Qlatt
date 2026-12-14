"""Prepare, publish and verify the authorized 2026-09-12 Frame issue reconciliation.

Keep exact remote preimages and rendered bodies under notes/frame-reconciliation/.
Refuse changed preimages; publication uses body files and records each completed action.
"""
import argparse
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "notes" / "frame-reconciliation"
REPO = "ctoth/Qlatt"


def gh(*args):
    return subprocess.check_output(["gh", *args, "--repo", REPO], text=True, encoding="utf-8").strip()


def view(number):
    return json.loads(gh("issue", "view", str(number), "--json", "number,title,body,url"))


def replace(body, old, new):
    if body.count(old) != 1:
        raise ValueError(f"Expected one preimage: {old[:100]}")
    return body.replace(old, new)


COMMON = """## Adopted Frame evaluation boundary (2026-09-12)

Reconciles decisions 1 and 8 of the attribute model with merged #220/#221 and the existing HRG. Transactions retain ordered observable effects: construction/rewrites, associations, temporal edits, point/layer insertion and unconverted scalar rules. Converted Frame attributes are pure checked definitions evaluated against a fixed graph version; they return values and actual dependency evidence without feature writes, undo entries or journal transactions. Demand reads never execute graph effects.

Preserve per-attempt snapshot visibility, exact arithmetic/rounding/floors, conditional absence, source identity, required diagnostics and rollback of actual effects. Explain follows evaluation nodes, including named intermediate definitions; do not require synthetic latestWrite records for derived values. Keep ordinary public provenance pointers meaningful. Values-only execution is explicit and numerically identical.

The bounded evaluator foundation is {{SUBSTRATE}}, under #230 with #227-owned checked identities. It precedes revised #243/#244; full #229 scalar migration and the native frontend are not prerequisites for the first Frame-copy proof. Remaining broader rule-program proposals are not adopted by this reconciliation.
"""

EXTRA = {
    226: """Delivery order: the bounded #227/#230 foundation ({{SUBSTRATE}}), revised #243 / existing PR #256, then #244–#247. #229 proceeds alongside with explicit numerical stage identities where needed. #230 stays open until its remaining evaluator/evidence migration is complete; #228 stays open until all Frame migration and its per-frontend <=2x browser gate pass. #231 and full native execution remain later work. The detailed reconciliation is published in this issue's discussion.""",
    227: """Deliver the minimal checked pure-definition contract needed by {{SUBSTRATE}} through this existing compiler: stable artifact/item/definition/ordered-stage identities, checked inputs and source spans. No separate compiler or second DSL. Ordered prior-version reads are not simultaneous dependency cycles. Keep definition and call-site attribution. Coordinate #229 input/output stage identities; two effects in one attempt may share the same committed input and must not become a sequential chain accidentally.""",
    228: """The transaction-heavy #256 is compatibility/performance evidence, not the final value representation. Retain its timeline, associations, schemas and harness; revise its numeric path through {{SUBSTRATE}}. Every final output parameter must be a derived evaluation with cited producer/tag and actual source/intermediate ancestry. No derived numeric evaluation creates a transaction. Journal/replay remains for effects; derived evidence reconstructs from the same checked definitions and versioned inputs. Compare the same logical pipeline, allowing deliberate write-to-definition identity/representation changes, not synthesis differences. Do not merge #256 solely on its old CI result before revision against this contract.""",
    243: """Continue PR #256 on its existing branch. Retain all event-clock, association, schema/navigation, baseline and exact-output coverage. Depend on {{SUBSTRATE}} and prove one source-linked derived Frame parameter through the common evaluator, including memoized repeated reads with zero numeric-write transactions. The remaining imperative producers are explicit temporary migration work owned by #244–#247, not the destination API. A migrated parameter and provenanceByFrame identify the final evaluation record with producer/tag/citations and source ancestry; latestWrite remains for actual stored effects. The old all-parameters-as-Frame-writes assertion is superseded. Reuse before/after reports and record the revised candidate cost; current DECtalk 3.48x is not satisfaction of #228's final budget.""",
    244: """Depend on revised #243 and {{SUBSTRATE}}. Copy values via pure definitions and source dependency edges, not parameter write transactions. Construct/finalize all Frame clocks before numeric evaluation so reads share one stable version. Runtime and compiler reject graph/clock mutations from pure definitions, including indirect kernel operations and separate engine invocations. Repeated reads reuse value/evidence; ordinary output preserves optional absence and distinct silence behavior. No speculative unused builtin registration.""",
    245: """Express transition/Holmes/window stages as named pure definitions with explicit predecessor/source inputs. Prepared curve/window geometry can be shared per immutable input version. Preserve ordered override and unset semantics; output absence is not emitted null. Eliminate manual per-frame endpoint/parent stamping as each producer migrates. Tests must show repeated samples reuse shared preparation and short-circuited branches contribute no false parents.""",
    246: """Keep command/point/layer insertion as explicit ordered effects. Controller projection and contour sampling become pure definitions over finalized inputs. Stateful filter kernels expose their clock and input/state lifetime and produce the same sequence regardless of sample request order. Cache by utterance, checked artifact, effective model/command/parameter environment and graph version. Tests permute requested sample order and mutate commands/anchors/policy; no hidden advancement on a demand read and no stale result reuse.""",
    247: """Affect is explicit pure composition of named intermediate values, preserving global/local winner ancestry including test/input.test.ts's direct local-to-global edge. Required clamp/fallback observations are explicit stage obligations: publish deterministically once under existing success/failure behavior regardless of demand/explain mode. Cache hits retain ancestry without repeating decisions or warnings. Final Frame emission has no per-derived-value writes or journal/undo records. Run the existing exact-output corpus and report evaluation/evidence counts, latency and heap; full output still needs all output numbers, so laziness is not a claimed speedup. The <=2x ordinary-browser gate remains measured, not waived.""",
    240: """Bind pure definition reads against the fixed graph version and effectful operations against ordered transactions. Preserve actual navigation/failed-lookup evidence through #230/{{SUBSTRATE}}; do not port per-derived-Frame write/undo machinery as the permanent native contract. Effect rollback, live identity and source attribution remain required.""",
    241: """Execute the same pure-definition/effect boundary and cache/evidence semantics from #230/{{SUBSTRATE}}. Differential acceptance includes request-order independence, isolated caches, no speculative leakage, and derived explanations from the same logical pipeline. Preserve effect journal/replay; numeric Frame results are not required to manufacture transaction histories. Existing downstream dependencies remain; this executor cannot gate #228's browser completion.""",
    249: """Q authorized the bounded Frame reconciliation to be updated/filed. Adopted for this scope: ordered HRG effects versus pure derived definitions, same-version/request-local memoization, explicit numeric-stage identities, evaluator-owned evidence, and revised Frame delivery sequencing through {{SUBSTRATE}}. This disposition does not adopt the wider untracked frontend-rule-program proposal, schema-as-data, lexical priority, package/language ownership, or selective cross-version cache reuse. Those remaining choices stay within this issue's existing disposition process. No new runtime implementation is claimed.""",
}

NEW_TITLE = "Evaluator foundation: memoized pure definitions and dependency evidence for Frames"
NEW_BODY = """Parent: #230; compiler owner: #227. First bounded delivery of adopted attribute-model decisions 1 and 8, ahead of revised #243 / PR #256 and #244.

## Problem
PR #256 preserves synthesis but realizes derived Frame values through per-value transactions and duplicated provenance. Ordinary DECtalk browser corpus latency is 3.48x its frozen baseline. The target is memoized definitions; optimizing that transaction representation alone does not implement it.

## Scope and decisions
- Add a requested-attribute entry point to the existing evaluator, conceptually evaluate(snapshot, item, definition, accumulator). Use #227's minimal checked-definition/type/source identities, including named ordered intermediate values. No competing compiler, DSL or arbitrary callback system.
- Pure evaluation returns value and compact actual dependency evidence. It creates no feature write, graph version, undo entry or transaction journal record. Existing structural/observable effects and unconverted scalar rules retain their ordered per-attempt transactions.
- Cache only within a fixed committed graph version, one utterance/request and immutable checked artifact plus parameter/overlay environment. Every supported mutation path, including direct construction APIs, participates in version invalidation. Start with whole-version invalidation; selective cross-version reuse is outside this child.
- Attempt-local speculative values and observations cannot escape rejection. Preserve actual pre-attempt reads: two effects currently reading the same committed value cannot become a chain through each other's staged values.
- One generic accumulator covers executed feature, topology, association, temporal and failed-lookup dependencies, short-circuiting and host kernel choices. Retain source spans independently through compilation. Share immutable evidence where appropriate; explain expansion must use original evidence/inputs, not a later mutable graph.
- Cache hits retain ancestry and do not create duplicate linguistic decisions. Explicit values-only execution agrees numerically; evidence-enabled requests cannot receive evidence-free cached results. Do not silently strip public ordinary-mode provenance.
- Required validation and diagnostic-producing computations are explicit deterministic stage obligations, independent of UI demand. Publish observations once under the current successful/rejected attempt semantics. Demand reads never insert points/layers or advance hidden controller state.
- Prototype using supplied typed graphs and checked pure definitions. Production Frame construction/copy migration stays #243/#244; full scalar migration stays #229. This child delivers a shared substrate, not a second Frame foundation.

## Acceptance
- Repeated reads and shared prerequisites evaluate once per version; no derived numeric read adds a transaction/journal entry or mutates graph state.
- Feature, membership, association, anchor, absence and parameter/artifact changes cannot reuse stale values. Requests/utterances are isolated; rejected work cannot expose speculative results.
- Request-order permutations and accumulator modes give identical values. Actual source/intermediate ancestry survives cache hits; unexecuted branches add no false parents.
- Preserve merged #220/#221 scalar fixtures, existing read-set, rollback and replay behavior. Add same-attempt versus subsequent-attempt visibility fixtures; do not change runtime semantics to simplify caching.
- Required diagnostic codes/payloads and ordering are unchanged when requesting fewer attributes, enabling explain or hitting caches.
- Compare requested-output traces with a same-stage uncached reference using stable logical definition/source identity. Do not freeze obsolete transaction IDs as the representation of pure evaluation.
- Record focused evaluation/evidence/transaction counts and timing. No speed claim without measurement; #228's final <=2x browser gate remains with its complete migration.

## Boundaries and completion
References: Taylor, Black & Caley 1998 (function features); Green, Karvounarakis & Tannen 2007 (generic provenance accumulation); Buneman, Khanna & Tan 2001 (where-source identity); docs/attribute-model.md. Snapshot lifetime and staging are engineering decisions of the 2026-09-12 reconciliation.

No persistent graph-copy framework, fine-grained cross-version invalidation, full Rust frontend, broad document-model adoption or model retuning. Completing this child does not close #230, #228, or #243. #230 retains migration of remaining manual evaluator provenance and any separately justified selective-reuse work.
"""

BODY_229 = """Parent: #226; adopted attribute-model decisions 4 and 5. Reconciled 2026-09-12 against merged #220/#221.

## Problem
Fields need explicit composition, but naming operations add/mul/max/min does not make floating-point execution with per-effect rounding, floors and caps reorderable. The previous unconditional product-fold acceptance for duration is replaced by behavior-preserving ordered transforms.

## Decision and scope
- Declare named ordered composition and compiler-assigned intermediate/input versions. Preserve actual rule-attempt visibility: effects in the same attempt read committed input; subsequent attempts see successful prior commits. Preserve existing disjoint guards and declared priority.
- Keep the authored compose list for vowel F1/F2 (vowel_reduction, vowel_rate_undershoot, schwa_coronal_fronting, uw_coronal_fronting), proving equivalence to the real ordered program rather than assuming every writer reads its predecessor.
- A fold may declare product/sum/max/min only with explicit numeric, ordering and floor semantics that permit it. Validate contributing operations and reject writers outside a declared composition. No claim that JavaScript floating-point arithmetic is associative.
- Preserve #220 floor fallback CEL inputs/citations, exact rounding/clamp positions and diagnostic publication. Preserve #221's per-effect standard-versus-Klatt multiply: the override changes multiplication, not the field's floor policy. The floor-relative formula is a cited ordered duration transform, not a fifth commutative fold or a new model-name engine branch.
- Express the current formula and policy through checked CEL definitions and generic numeric kernels. Convert remaining self-referential set forms only when the replacement reproduces the actual semantics. Citations include Klatt 1976, Crystal & House 1982, van Santen 1994, Fujisaki and Ohman 1966 where their formulas apply.

## Acceptance
- Wrong operations and undeclared composition writers fail with source-aware diagnostics.
- All three frontends preserve exact duration/formant results, per-effect rounding, below/absent-floor behavior and caps. Existing scalar-policy/resolution and golden tests pass unchanged.
- With duration 100, floor 40, factor 0.5, default Klatt yields 70 and standard override yields 50; both retain declared floor enforcement. Include an input where floor clamping matters.
- Pin same-attempt versus next-attempt reads, required diagnostics and actual intermediate ancestry. No unordered fold replaces a behaviorally ordered computation.
- Audit reports multi-set fields as disjoint, explicitly prioritized or composed; a count alone cannot prove equivalence.

## Ownership and sequence
#227 owns checked identities and validation; #230/{{SUBSTRATE}} owns pure evaluation and evidence. Full duration migration proceeds alongside Frame work and does not block a pure Frame-copy proof. No new DSL, parallel resolver or native dependency. Related: #218, #225. The rounding discrepancy owned by #225 remains a separate intentional behavior decision.
"""

BODY_230 = """Parent: #226; adopted attribute-model decision 8. Reconciled 2026-09-12.

## Problem
Hand-built provenance reconstructs dependencies already known by evaluation. Parsed-expression and topological-order caches do not cache attribute values: neither the current frontend nor backend delivers the adopted demand/memoization contract. A variable-only accumulator misses navigation, failed lookups and host-operation evidence.

## Delivery
- [ ] {{SUBSTRATE}}: bounded requested-attribute evaluation, same-version memoization and common dependency evidence. Deliver ahead of revised #243/#244 using #227-owned checked definitions; do not wait for the full Frame migration.
- [ ] Migrate remaining rule-engine read-set/manual parent collection to the common accumulator, including host operations and kernels, with same-stage trace parity.
- [ ] Remove replaced hand-placed provenance in rule engine/lowering as definitions migrate. Remaining transcription/inventory stages retain their successful-choice provenance until their own migration.

## Evaluator contract
- evaluateExpression and scalar/definition resolution use one small generic accumulator (zero, unit, combine, variable) alongside the value. Values-only accumulation adds no extra evidence; provenance accumulation records actually executed dependencies and cited producers. Reference: Green, Karvounarakis & Tannen 2007.
- Pure definitions use stable checked artifact/item/definition/ordered-stage identity, immutable request parameters/overlays and one committed graph version. Values are memoized within that version. Every supported committed mutation ends cache eligibility, including direct construction, topology, association and temporal changes. Attempt-local speculative results/observations cannot escape rejection.
- First implementation invalidates conservatively at the version boundary. Preserve reuse on repeated reads within a version. Selective reuse across unrelated commits is deferred and requires separate dependency evidence and parity tests if pursued; it is not required to deliver the bounded first child.
- Demand reads never execute effects. Existing graph changes and unconverted scalar rules preserve per-attempt transaction semantics, rollback/replay and effect ordering. Derived numeric evaluations create no writes/undo/journal entries.
- Accumulate actual feature, topology, association, anchor, inventory/vocabulary and failed-lookup evidence. Preserve short-circuit behavior and host successful-choice provenance (#91). Where-provenance stays separate: source spans survive compilation through #224/#227.
- Cached results retain evidence without duplicate decisions. Explicit values-only mode is numerically identical and cannot silently replace an existing provenance-bearing API. Required validation/diagnostics execute as deterministic stage obligations, independent of optional demand or explain.

## Acceptance
- Use hrg-rule-engine-read-set, transaction rollback/replay, scalar policy/resolution and host-choice fixtures. Both accumulators agree numerically; provenance matches actual executed reads and intermediate definitions.
- Repeated reads reuse values; committed version/input changes prevent stale reuse; requests/artifacts/overlays/utterances are isolated; rejection leaks neither speculative values nor observations.
- Requested-output traces match a same-stage uncached reference. Preserve producer/tag/citations, source spans, logical dependency edges and deterministic exported order. Legitimate write-to-definition representation/ID changes are permitted; do not compare against obsolete pre-Frame dumps or manufacture writes to satisfy old IDs.
- No duplicate diagnostics/linguistic decisions on cache hits or explain requests; required codes and payloads remain observable when optional attributes are not requested.
- Remove replaced provenance.add/manual parent paths in rule engine/lowering. Retain evidence for non-expression host choices and not-yet-migrated transcription/inventory stages.

## Boundaries
Completing {{SUBSTRATE}} alone does not close this issue. Full scalar composition is #229; Frame production migration is #243–#247; compiler/schema is #227; native consumption is #241. Do not make independent track-to-audio host #89 wait for frontend evaluation. Broad language/package proposals and selective cross-version caching are not implicitly adopted.
"""


def render(number, body):
    body = body.replace("\r\n", "\n")
    if number == 229:
        return BODY_229
    if number == 230:
        return BODY_230
    if number == 226:
        body = replace(body, "- [ ] Frame items and a `frame` phase; lowering sub-steps as rules; DECtalk clock out of core (L)", "- [ ] Bounded pure-definition evaluator and evidence foundation: {{SUBSTRATE}} under #230\n- [ ] Revised Frame foundation #243 / PR #256, then #244–#247; DECtalk clock out of core")
    if number == 228:
        body = replace(body, "value-producing writes", "derived evaluation records")
        body = replace(body, "Run ordinary cited scalar rules after finalize/speaker stamping/timeline preparation", "Evaluate cited pure Frame definitions after finalize/speaker stamping/timeline preparation")
        body = replace(body, "Clock creation is a separate operation from value derivation. Current transactions share parents/citations across writes; use bounded value-producing transactions preserving actual intermediate dependencies, not one utterance-wide union of unrelated sources or copies of only final provenance ids.", "Clock creation is a separate effect from pure value derivation. Evaluator-owned records preserve actual intermediate dependencies; no per-derived-value transactions or utterance-wide union of unrelated sources.")
        body = replace(body, "latest Frame write", "final Frame evaluation record")
        body = replace(body, "#243: Frame foundation: preserve the event timeline and stamp Frame values", "#243: Frame foundation: preserve the event timeline and prove derived values")
        body = replace(body, "No transition items (#231), fold redesign (#229), generic accumulator (#230), or native-host adoption is included.", "Transition items (#231), full scalar redesign (#229), remaining accumulator migration (#230), and native-host adoption remain separately owned. This umbrella consumes the bounded #230 evaluator foundation {{SUBSTRATE}} before Frame numeric migration.")
    if number == 243:
        body = replace(body, "Separate clock creation from value-producing transactions. Current transaction parents and citations are transaction-wide; do not use one utterance-wide value transaction that attributes every field to every source. Stamp intermediate transformations with their actual inputs, cited producer and tag, using bounded transactions. Final provenance-map copying is insufficient.", "Separate clock construction effects from pure value evaluation. Use {{SUBSTRATE}} to prove source-linked derived Frame evaluation, with cited producer/tag and actual intermediate inputs. No per-derived-value transaction or union of unrelated parents. Final provenance-map copying is insufficient.")
        body = replace(body, "`provenanceByFrame` points to the Frame write", "`provenanceByFrame` points to the final evaluation record for migrated definitions")
        body = replace(body, "Every emitted parameter resolves to its Frame write and cited source ancestry; representative transition and affect chains include intermediate transformations without unrelated utterance-wide parents.", "Every emitted parameter retains cited source ancestry. The derived-parameter proof resolves to its final evaluator record without a numeric write transaction; representative transition/affect chains preserve intermediate ancestry while their remaining producers migrate under #245–#247.")
    if number == 244:
        body = replace(body, "ordinary cited scalar rules tagged `frame_copy`", "pure cited definitions tagged `frame_copy`")
        body = replace(body, "Frame rules may write permitted Frame values, but cannot modify", "Frame definitions evaluate permitted values without writes and cannot modify")
        body = replace(body, "Actual rules produce copied frame values", "Actual pure definitions produce copied frame values without numeric transactions")
    if number == 247:
        body = replace(body, "Every emitted parameter's latest Frame write", "Every emitted parameter's final Frame evaluation record")
    return body.rstrip() + "\n\n" + COMMON + "\n" + EXTRA[number] + "\n"


TITLES = {
    229: "Declare behavior-preserving ordered scalar composition and numeric folds",
    230: "Demand-driven attribute evaluation, memoization and generic provenance accumulation",
    243: "Frame foundation: preserve the event timeline and prove derived values",
}
NUMBERS = [226, 227, 228, 229, 230, 243, 244, 245, 246, 247, 240, 241, 249]


def prepare():
    OUT.mkdir(parents=True, exist_ok=True)
    if (OUT / "manifest.json").exists():
        raise RuntimeError("Existing preparation must be reviewed, not overwritten")
    snapshots = {}
    for number in NUMBERS:
        current = view(number)
        snapshots[str(number)] = current
        (OUT / f"issue-{number}.md").write_text(render(number, current["body"]), encoding="utf-8")
    (OUT / "new-issue.md").write_text(NEW_BODY, encoding="utf-8")
    (OUT / "manifest.json").write_text(json.dumps(snapshots, indent=2), encoding="utf-8")
    print(f"Prepared {len(snapshots)} issue updates and one bounded child in {OUT}")


def publish():
    snapshots = json.loads((OUT / "manifest.json").read_text(encoding="utf-8"))
    state_path = OUT / "published.json"
    state = json.loads(state_path.read_text(encoding="utf-8")) if state_path.exists() else {"updated": []}
    def save():
        state_path.write_text(json.dumps(state, indent=2), encoding="utf-8")
    def matches_rendered(number, actual):
        if "new" not in state:
            return False
        expected = (OUT / f"issue-{number}.md").read_text(encoding="utf-8").replace("{{SUBSTRATE}}", f"#{state['new']}")
        return (actual["body"].replace("\r\n", "\n").strip() == expected.strip()
                and actual["title"] == TITLES.get(number, snapshots[str(number)]["title"]))
    # Preflight every pending target before publishing any additional action.
    for number in NUMBERS:
        if number not in state["updated"]:
            actual = view(number)
            if matches_rendered(number, actual):
                state["updated"].append(number)
                save()
                print(f"Verified already-published #{number}", flush=True)
            elif actual != snapshots[str(number)]:
                raise RuntimeError(f"Issue #{number} changed since preparation")
    if "new" not in state:
        matches = json.loads(gh("issue", "list", "--state", "all", "--search", NEW_TITLE, "--json", "number,title,url"))
        exact = [item for item in matches if item["title"] == NEW_TITLE]
        if exact:
            raise RuntimeError(f"Possible existing child; inspect before resuming: {exact}")
        url = gh("issue", "create", "--title", NEW_TITLE, "--body-file", str(OUT / "new-issue.md"))
        state["new"] = int(url.rsplit("/", 1)[1])
        save()
        print(url, flush=True)
    ref = f"#{state['new']}"
    for number in NUMBERS:
        if number in state["updated"]:
            continue
        body = (OUT / f"issue-{number}.md").read_text(encoding="utf-8").replace("{{SUBSTRATE}}", ref)
        rendered = OUT / f"published-{number}.md"
        rendered.write_text(body, encoding="utf-8")
        args = ["issue", "edit", str(number), "--body-file", str(rendered)]
        if number in TITLES:
            args += ["--title", TITLES[number]]
        # Repeat the per-target preimage check immediately before its mutation.
        if view(number) != snapshots[str(number)]:
            raise RuntimeError(f"Issue #{number} changed before edit")
        gh(*args)
        actual = view(number)
        if not matches_rendered(number, actual):
            raise RuntimeError(f"Verification failed for #{number}")
        state["updated"].append(number)
        save()
        print(f"Verified #{number}", flush=True)


def discussion():
    state_path = OUT / "published.json"
    state = json.loads(state_path.read_text(encoding="utf-8"))
    if set(state["updated"]) != set(NUMBERS):
        raise RuntimeError("Finish and verify all issue updates first")
    def save():
        state_path.write_text(json.dumps(state, indent=2), encoding="utf-8")
    if "discussion" not in state:
        comment = (ROOT / "docs/frame-evaluation-reconciliation.md").read_text(encoding="utf-8")
        comment_path = OUT / "reconciliation-comment.md"
        comment_path.write_text(comment, encoding="utf-8")
        state["discussion"] = gh("issue", "comment", "226", "--body-file", str(comment_path))
        save()
        print(state["discussion"], flush=True)
    current = json.loads(gh("pr", "view", "256", "--json", "body,title,headRefOid"))
    original_path = OUT / "pr-256-before.json"
    if not original_path.exists():
        original_path.write_text(json.dumps(current, indent=2), encoding="utf-8")
    original = json.loads(original_path.read_text(encoding="utf-8"))
    prefix = f"""## Revision required: adopted evaluation contract (2026-09-12)

This candidate passed the earlier transaction-based foundation contract. The reconciled #243 now depends on #{state['new']}, the bounded evaluator foundation under #230. Retain this PR's event timeline, associations, schemas, exact-output tests and baseline/harness; revise numeric Frame production to pure definitions/evaluation evidence. Prove a source-linked memoized Frame parameter with no numeric-write transaction before treating the revised foundation as complete. #244–#247 own the remaining producer migration.

Transactions remain for ordered effects and unconverted rules. Preserve merged #220/#221 scalar arithmetic, per-attempt snapshots, required diagnostics and structural rollback. Derived values identify evaluation records rather than synthetic latestWrite records. The old green CI is evidence for the existing candidate, not proof of the revised contract. DECtalk's measured 3.48x cost remains above #228's final <=2x budget.

Detailed reconciliation: {state['discussion']}

## Existing implementation and validation

"""
    expected = prefix + original["body"].replace("\r\n", "\n")
    if current["body"].replace("\r\n", "\n") != expected:
        if current != original:
            raise RuntimeError("PR changed since preparation")
        body_path = OUT / "pr-256-body.md"
        body_path.write_text(expected, encoding="utf-8")
        gh("pr", "edit", "256", "--body-file", str(body_path))
    verified = json.loads(gh("pr", "view", "256", "--json", "body,title,headRefOid"))
    if verified["body"].replace("\r\n", "\n").strip() != expected.strip() or verified["headRefOid"] != original["headRefOid"]:
        raise RuntimeError("PR verification failed")
    state["pr_updated"] = True
    save()
    print("Verified PR #256 disposition; implementation head unchanged", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["prepare", "publish", "discussion"])
    action = parser.parse_args().action
    {"prepare": prepare, "publish": publish, "discussion": discussion}[action]()
