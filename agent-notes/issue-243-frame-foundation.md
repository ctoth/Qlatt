# Goal
Revise existing PR #256 for the adopted #243 pure Frame evaluation boundary.

## State
Verified the protected worktree clean at b67cae06 before normal integration of
origin/master 1fca5759. Resolved conflicts preserving current schema/resource
ownership, channel-driven affect, pause identity and DECtalk output-clock ratio.
The candidate completes clock/metadata/Frames effects before evaluating numeric
events in their original enumeration order. Emission uses stable output order.
FrameValues now records imperative computations without numeric Item writes.
The shared authored frame_copy definitions use assoc and the common checked
requested evaluator for F1; immutable evidence projects to ordinary provenance
records, deduplicated by evidence identity. Existing programmatic lowerers that
do not supply a checked program keep imperative copying; no fake checked handle.
Existing Frame fixtures now distinguish clock writes from evaluated numbers and
exercise memoization, source spans, actual dependency ancestry and public IDs.
No local CI, browser runs or measurements have been executed.
Initial hosted quality job 119258167959 reported four formatting/import-order
errors in lowering and two existing fixtures. Applied its exact layouts; no
production behavior changed by this correction. Test shards still pending.
Replacement quality reached typecheck and rejected readonly citations; copy the
array at the existing mutable DecisionRecord boundary. Initial test shards
exposed unsupported indexed has() in the new definition; installed cel-js
macros.js requires a member chain rooted in an identifier. A named frame_segment
definition retains optional absence using supported has(frame_segment.F1).
Integrated newer frame-program fixtures now declare Frame schema. The F0 search
oracle retains exact numeric comparisons and includes both interpolation parents.
Keyed-shadow fixtures enumerate actual authored pipeline keys, not transitive
includes, and retain exact updated source coordinate assertions.

Claude reviewed all 35 initial PR files in two passes, conversation
67c0fa5b-00d4-4eaa-8dcb-15c89018c4af. Accepted the concrete fixture caller correction,
removed stale parameterOrder, directed revised measurement output to a separate
directory, and included actual phoneme/silence decision sources in pause gating.
Clarified that programmatic lowering still requires the explicit Frame schema;
no general undeclared-schema fallback was promised. Corrected stale lowering
comments. No new guards or speculative NaN machinery were added. Historical
binary artifacts remain unchanged and revised measurement acceptance is pending.

## Decisions and why
- Approved timeout investigation correction: replace the existing edge-history
  map with source-keyed buckets of the same edge histories (25–40 production
  lines plus8–15 existing fixture lines), preserving order, digest and rollback.
  Reuse outputTimingByItem for duration (3–6lines). No second index/cache or
  timeout increase; measured attribution remains unknown.
- Smallest approved revision: 240–340 production lines including deletions,
  15–25 YAML, 100–150 existing fixture lines and 20–35 documentation lines.
- Complete event/clock/metadata/Frames effects before numeric evaluation; retain
  original numeric event enumeration separately from sorted output order.
- One authored F1 copy uses the common checked requested-attribute evaluator.
  Remaining imperative producers retain explicit provenance, pending #244–#247.
- No numeric transactions, synthetic latestWrite records, new DSL or record shape.
- Preserve historical baselines. Revised measurement acceptance remains pending;
  the old DECtalk 3.48x result is not a measurement of this revision.
- Other agents own other work; preserve current master and unrelated edits.

## Surprises
Normal integration conflicted in lowering, TTS, rule-engine and seven existing
fixtures. Newer frame-program outputs also write the existing parameter maps;
the emitter retains their actual source IDs without requiring synthetic writes.

## Next step
Claude resumed conversation67c0fa5b and reviewed all subsequent semantic changes
through f0bd137f, including eight added files: union43 PR files. No new actionable
findings; accepted that response. Observations without real failing producers do
not justify new guards or machinery. Historical measurements remain unchanged.
Normally integrated origin/master447d28f5 with no conflicts, preserving the
prepared backend boundary and owner-based F0 loading. The revised browser
baseline harness now supplies createBrowserRuntimeAssetLoader to preloadF0Filters;
its runner only produces frontend tracks and has no backend configuration caller.
No local CI, browser execution or measurements were run for this integration.
Completed f0bd shard1 showed the audit still rejected pure definitions: I had
treated every inert normalized field as null, but normalizeConditionSpec keeps
an absent constraint undefined. Accept both nullish representations on the same
explicit inert keys. Shard4's12-text signed-number corpus test exceeded its
existing30000ms limit; reported the actual timeout without changing the limit.
The source of that timing result is not established; performance remains open.
Implemented source-keyed association history without duplicate storage; latest
queries visit only that source's edges. Existing replay fixture now interleaves
sources and names, checks inactive/order-preserving results and exact digest;
rollback fixture checks empty latest history after undo. Existing output timing
entries carry the original duration for ratio calculation. No local tests run.
Hosted quality119276089181 requested the outputTimingByItem type-argument wrap;
applied the exact emitted formatting. Same Claude conversation reviewing delta.
The revised candidate and accepted Claude response are published. Initial shard1
also exposed manifests missing the new shared include and a newer control-window
fixture expecting the old direct source ID. Added the actual acquired paths and
used the existing ancestry assertion, retaining numeric and diagnostic checks.
The supervisor approved explicit host-requested accounting in the existing
unphased audit: shared FRAME_COPY_RULE names the real TTS consumer; only the
normalized pure definition shape is exempt. Effects, constraints and unknown
fields still require phase membership. Existing audit fixture covers plain,
explicitly requested, scalar-effect and structural-delete cases.
Shard4 also exposed two replay fixtures using the pre-Frame schema and a numeric
declaration assertion still targeting stored Frame fields. Replay now uses the
same schema as construction; emitted columns are checked against their actual
selected output declaration, retaining event-schema/no-numeric-write assertions.
Await replacement hosted results and the pending loader integration.
Hosted quality119268495296 requested one wrap correction in the normalized-shape
predicate; applied its exact formatter output. Resuming the same Claude review
for the eight added files and semantic corrections, completing43-file coverage.
The completed 66d shard1 resource diff records only Beauty's own relative shared
include, not the base spelling. Removed that extra manifest path; the earlier
async base-path failure was fallback after the missing child fixture resource.
Measurement acceptance remains outstanding; do not merge or close #243 on the
strength of old baseline reports or hosted correctness checks alone.

## Fresh measurement state (2026-10-21)
Candidate dd5878cb passed all seven hosted checks and complete Claude/root review. The existing #243 benchmark was authorized as the requested measurement deliverable, not a local CI gate. Baseline ad9c73d5 and candidate dd5878cb stayed frozen; original baseline harness and previously built baseline WASM files were preserved.
Fresh baseline Node and browser runs completed sequentially with one warm-up and five measured passes per frontend/mode. Reports are C:/temp/qlatt-frame-revision-20261021/baseline-node.json and baseline-browser.json, with round-trip-verified gzip copies from the existing pack script. All three frontend hashes match across Node/browser and ordinary/tooling modes.
Candidate Node command: `node scripts/frame-baseline.mjs node C:/temp/qlatt-frame-revision-20261021/after-node.json.gz C:/temp/qlatt-frame-revision-20261021/baseline-node.json.gz`. All measurement passes finished, but exact comparison failed. The following is a transcription of exec session61288 tool-result chunk ede16e, not a separately captured process log:
```text
Error: Output differs: qlatt-english, tooling=false, phrase 0: The quick brown fox jumps over the lazy dog.
track.1.params.effort: -0.012756909992912827 -> -0.012775017743080198
    at file:///C:/Users/Q/code/Qlatt-issue-243/scripts/frame-baseline.mjs:177:19
Node.js v22.18.0
```
Exit1; the harness writes only after comparison, so no after-node report exists. Candidate browser was not started. No baseline substitution, threshold change or rerun. Source inspection shows effort is copied unchanged from Segment and produced by the phrase contour duration ratio; exact upstream cause is not yet established. Next isolate that first difference through bounded evidence before any further measurement. Historical reports remain unchanged; #243 is not accepted for merge.

## First-difference diagnosis (2026-10-21)
Q explicitly authorized investigation, fixing and continuation. The diagnostic script scripts/frame-first-difference.mjs uses existing Vite SSR and TTS entry points to print original Segment duration/effort writes and focused tree inputs. My first baseline probe incorrectly retained candidate cwd, so the old loader read candidate YAML and rejected newer declarations; correcting cwd to the selected worktree fixed the probe setup. That failed setup is not comparison evidence.
Both successful probes reproduce the benchmark effort difference in the original vocal_effort Segment write, before Frame copying. The first DH duration remains72ms. Final N/brown duration changes66→65ms, V/over67→66ms, Z/lazy70→68ms, each at cluster_shortening; other final Segment durations agree. Their cluster_position changes0→1. Baseline N's syllable lists B,R,AW,N,B_CL,AE1,W,B_REL,R; candidate lists B,B_CL,B_REL,R,R,AW,AE1,W,N. This is the actual positional tree change implemented by independent commit927c9683. Its docs/splice-tree-golden-review.md explicitly records this phrase's voicedTime2.822→2.818 and resulting effort contour change. The same unchanged contour formula gives -36/2822=-0.012756909992912827 and -36/2818=-0.012775017743080198.
Captured compact stdout was persisted through apply_patch under C:/temp/qlatt-frame-revision-20261021/first-phrase-{baseline,candidate}-stdout.txt; focused candidate tree output is first-phrase-candidate-clusters-stdout.txt. These are captured tool stdout, not separately redirected process logs. Vite's candidate dependency pre-scan warned that @bacon/core was not installed; the bounded frontend SSR probe nevertheless completed exit0. No backend or browser execution claim.
The frozen ad9 control predates the intentionally merged tree correction; comparing it with the integrated candidate cannot isolate Frame parity or performance. Supervisor independently verified the evidence and approved comparable control447d28f57b2e26f026686ded7c227a806dd66a72, the actual git merge-base of dd5878cb and origin/master and the second parent of the branch's d3d8ebc6 integration. Preserve old reports and baseline; use a separately labeled control worktree/output directory. No production rollback or relaxed equality/tolerance. Next provision that control and run sequential Node/browser control/candidate measurements with the existing one-warm-up/five-pass harness.

Aligned control Node completed exit0 into control-node.json.gz. Browser control failed before measurements: inherited candidate node_modules lacked @bacon/core pinned in package/lock394603ae; Vite's optimizer reload destroyed page.evaluate's execution context (exec39941, terminal chunk2a30b9). Reusing installed dependencies without reconciling the integrated lock was my setup mistake. Supervisor authorized npm ci in candidate, shared by nested control, then repeat comparable measurements. Preserve the pre-provision Node report as incomplete-environment evidence and use locked-control/locked-candidate names for replacements. Existing native artifact is from installed package ce3ed1d (node_modules/.package-lock.json), SHA25606EDB9BCAC123EA4A1BC3A59EA77908412D23DD2D64B301609C6E93A5FF93E03; preserve before npm ci. This verifies package association and copied bytes, not an independently attested native build.

npm ci completed successfully; Bacon is present and installed versions are Vite8.3.4, yaml2.9.1, Playwright1.63.0, CEL8.0.0 on Node22.18.0. Native artifact retained its verified hash without restoration. Locked control Node completed exit0. I then incorrectly passed its Node report to the browser control: harness lines154–162 reject different mode/browserVersion before serialization. Correct invocation contract: controls have no comparison argument; candidate Node compares locked-control-node, candidate browser compares locked-control-browser. Let the erroneous invocation finish and retain its terminal failure; then repeat only browser control with the correct command. Do not change source or label this as synthesis mismatch.

## Measurement 2026-12
Goal: verdict for PR #256 — MERGE only if every synthesis field is exactly identical
to a control at the merged origin/master and ordinary-browser time is at most 2x the
control for every frontend; otherwise NOT MERGE with the numbers. Output directory
C:/temp/qlatt-frame-revision-202612/. Control worktree
C:/Users/Q/code/Qlatt-issue-243-control-dec (detached at the merged origin/master).
Plan: commit pending note/script; merge origin/master; npm ci, WASM build,
typecheck, check, touched tests; control worktree; control node/browser, candidate
node/browser; alternating browser timing rounds (>=3 each).

### Progress
- Started 2026-12-11. Committed pending note and scripts/frame-first-difference.mjs.
- Merging origin/master 9edcc6de (120 commits past dd5878cb; merge base 447d28f5).
  Conflicts only in the three generated resources.json manifests: master added
  /packages/*.json entries, the PR added the frame-schema.yaml include. Resolved as
  the union in sorted order; to be checked with
  scripts/build-frontend-resource-manifests.ts --check.
- npm ci failed: git dependency @bacon/core preparation runs a nested
  `npm install`, which rejects the user-level `allow-scripts` setting with
  EALLOWSCRIPTS ("--allow-scripts is not allowed in project-scoped installs").
  npm 11.19.1, Node 22.18.0. Known npm defect (persistent allow-scripts exported
  as npm_config_allow_scripts into git-dep preparation; npm/cli#9783, #9937).
  Fix used for this install only: `npm ci --userconfig=<copy of ~/.npmrc without
  the allow-scripts line>`. The lockfile fixes versions; npm ci succeeded in both
  candidate and control with the same lockfile (package-lock.json is identical:
  the merge took master's unchanged). ~/.npmrc was not modified.
- Merge committed (5121dcd8 message "Merge commit '9edcc6de...'").
  build-frontend-resource-manifests.ts --check: "resource manifests are current".
- Control worktree C:/Users/Q/code/Qlatt-issue-243-control-dec detached at 9edcc6de;
  npm ci and build.ps1 exit 0 in both.
- typecheck: exit 0. `npm run check` in the candidate fails only on config
  discovery: biome finds the untracked nested old control worktree
  .worktrees/frame-control-447d28f5/biome.json ("nested root configuration").
  The same biome check over the configured include paths (src scripts test and
  root config files): 769 files, 1 warning (scripts/frication-spectrum.ts
  noApproximativeNumericConstant), the same single warning master gives in the
  control worktree (761 files, 1 warning). No candidate-specific lint findings.
- vitest, 22 files (every PR-touched test file plus resource-manifest and
  rulepack single-parse): 22 passed, 243 tests passed, 138.8s.
- Harness scripts/frame-baseline.mjs and frame-baseline-run.ts copied untracked
  into the control (sha256 identical: c00462b0..., b32c428c...). Master has every
  API they import. package-lock.json and node_modules/.package-lock.json are
  byte-identical between candidate and control.
- Control Node run (9edcc6de): exit 0, 12m45s wall. Median ms (ordinary / tooling):
  qlatt-english 5996.1 / 32034.0; qlatt-beauty 4949.7 / 23966.3;
  dectalk-english 12040.5 / 36744.5. Track hashes: qlatt-english 9f27ac4b...,
  qlatt-beauty 8579d597..., dectalk-english 584e400c... (same for both modes).
- Candidate Node run (merge head) against control-node.json.gz: exit 0, 18m17s
  wall. Exact comparison passed: every track hash equals the control's for all
  three frontends and both modes. Median ms (ordinary / tooling) and ratio to
  control: qlatt-english 8445.0 (1.41x) / 46264.8 (1.44x); qlatt-beauty 9688.1
  (1.96x) / 38111.8 (1.59x); dectalk-english 31252.8 (2.60x) / 42519.5 (1.16x).
  Node runs were sequential, not alternated, while other agents loaded the
  machine (32 logical CPUs); Node timing is not the acceptance measure.
- Browser rounds: control rN then candidate rN (candidate compares control rN),
  N = 1..3, driven by a scratch loop script; outputs control-browser-rN.json.gz,
  candidate-browser-rN.json.gz with matching .log files.
- Browser round 1: control exit 0 (17:41:58-17:49:52), candidate exit 0
  (17:49:52-17:58:20). Exact comparison passed against control-browser-r1: track
  hashes equal the Node hashes above for all three frontends, both modes.
  Candidate/control ordinary ratios r1: qlatt-english 1.28x, qlatt-beauty 0.85x,
  dectalk-english 1.58x.
- Browser rounds 2 and 3 both exit 0 (r2 17:58:20-18:13:43, r3 18:13:43-18:28:09),
  Chrome 158.0.8127.108 headless, candidate commit 422b6bce (merge plus note only).
  Exact comparison passed in every round, every frontend, both modes.
  Ordinary-browser medians ms, control -> candidate (ratio):
  | frontend | r1 | r2 | r3 |
  |---|---|---|---|
  | qlatt-english | 1825.9 -> 2329.6 (1.276) | 2099.9 -> 2386.5 (1.136) | 2043.7 -> 2376.2 (1.163) |
  | qlatt-beauty | 2413.0 -> 2050.7 (0.850) | 1704.5 -> 2202.1 (1.292) | 1857.9 -> 2015.2 (1.085) |
  | dectalk-english | 4471.7 -> 7068.9 (1.581) | 4496.8 -> 7861.5 (1.748) | 4401.9 -> 6528.5 (1.483) |
  Median of round medians: qlatt-english 1.163x, qlatt-beauty 1.104x,
  dectalk-english 1.581x. Worst single round 1.748x (dectalk r2). Tooling-mode
  browser ratios 0.84-1.19x. Full per-pass numbers:
  C:/temp/qlatt-frame-revision-202612/browser-rounds-summary.txt.
  Machine-load caveat: other agents ran concurrently (a 12-job corpus hash among
  them); alternation spreads that load across both sides but does not remove it.
- Counts per pass (identical across browser/Node and modes), control -> candidate:
  decisions qlatt-english 120825 -> 289419, qlatt-beauty 103308 -> 202617,
  dectalk-english 120561 -> 874327; journal entries 11479 -> 18895,
  9129 -> 14009, 11617 -> 55245; CEL evaluations 108616 -> 113998,
  107651 -> 111131, 1854607 -> 1887085. Browser usedJSHeapSize after run
  108.7 MB -> 158.0 MB (r1). Not collected: CPU profiles, evidence byte size
  (harness reports neither). Which journal entries the candidate adds was not
  traced.
- Verdict against the stated criterion (exact output, ordinary browser <= 2x):
  MERGE. Nothing merged, pushed or posted by this measurement.
- WASM build outputs: build.ps1 (rustc 1.98.1) rewrote all 24 tracked
  public/worklets/*.wasm in both worktrees. `git diff 9edcc6de HEAD -- crates
  public/worklets build.ps1 Cargo.toml Cargo.lock` is empty, so the branch's
  committed bytes are master's; the control (a plain master checkout) showed the
  same 24 modified files, and candidate and control rebuilt bytes were
  byte-identical. The difference from the committed bytes therefore comes only
  from the local build. The measured frontend tracks do not run WASM. After the
  measurements I ran `git restore -- public/worklets` in both worktrees to return
  them to the committed bytes; nothing from the rebuild was committed.
