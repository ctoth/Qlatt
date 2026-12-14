# Housekeeping: stale worktrees and root notes

## Goal
Remove stale worktrees without losing work, move loose root files of the main checkout into this worktree's branch (housekeeping/root-notes), report Dependabot PRs. No GitHub writes.

## State
Parts A, B, C done (see below). Part A in detail: Scripts: scripts/worktree-candidates.py (classify), scripts/salvage-worktree.py (commit one worktree).
Salvage commits made (hook ran normally): Qlatt-frame-clock(2), Qlatt-frontend-model-validation(13), Qlatt-issue-67(2), Qlatt-issue-67-base(3, salvage/ branch), Qlatt-issue-93(3), Qlatt-page-vtm(15), Qlatt-vtm(3).
Salvage BLOCKED by husky pre-commit (lint-staged biome errors on scratch scripts; not bypassed): Qlatt-campaign-164-trace (4 files, now on branch salvage/Qlatt-campaign-164-trace, files staged), Qlatt-dectalk-phrase-profile (12 files, branch lazy-rule-definitions). These stay unremoved.

## Decisions and why

## Surprises

## Next step
A: worktree list and open issue/PR check.

## Part A table

| path | branch | files committed | outcome |
|---|---|---|---|
| C:/Users/Q/code/Qlatt | master | 0 | skipped: protected list |
| C:/Users/Q/code/Qlatt-campaign-164-trace | (detached) | 0 | skipped: pre-commit hook (lint-staged biome) rejected salvage commit; hook not bypassed |
| C:/Users/Q/code/Qlatt-campaign-316 | campaign/issue-316 | 0 | skipped: protected list |
| C:/Users/Q/code/Qlatt-campaign-76-packages | campaign/issue-76-packages | 0 | skipped: open issue 76 |
| C:/Users/Q/code/Qlatt-campaign-90-audit | campaign/issue-90-audit | 0 | skipped: open issue 90 |
| C:/Users/Q/code/Qlatt-cel-validation | fix/cel-load-validation | 0 | removed |
| C:/Users/Q/code/Qlatt-dectalk-phrase-profile | lazy-rule-definitions | 0 | skipped: pre-commit hook (lint-staged biome) rejected salvage commit; hook not bypassed |
| C:/Users/Q/code/Qlatt-directions | directions-2-5 | 0 | skipped: protected list |
| C:/Users/Q/code/Qlatt-epic-38 | epic-38-normalization | 0 | removed |
| C:/Users/Q/code/Qlatt-frame-clock | lts/dectalk-camera-plural | 2 | removed |
| C:/Users/Q/code/Qlatt-frontend-model-validation | fix/frontend-model-validation | 13 | removed |
| C:/Users/Q/code/Qlatt-housekeeping | housekeeping/root-notes | 0 | skipped: protected list |
| C:/Users/Q/code/Qlatt-investigate-383-acquisition | campaign/investigate-383-acquisition | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-131 | issue-131-midpoint-policy | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-133 | issue-133-same-word | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-135 | issue-135-acoustic-eligibility | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-140 | fix/issue-140-frontend-vocabulary | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-140-base | (detached) | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-142 | issue-142-source-recognition | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-15 | issue-15-normalization-pattern-preconditions | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-161 | issue-161-observable-substitutions | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-163 | fix/issue-163 | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-17 | issue-17-speaker-formants | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-19 | issue-19-fallback-policy | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-19-ci-base | fix-dectalk-intonation-filter-expectation | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-206 | issue-206-scalar-policy | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-236 | issue-236-warm-render-assets | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-243 | issue-243-frame-foundation | 0 | skipped: protected list |
| C:/Users/Q/code/Qlatt-issue-243-baseline | (detached) | 0 | skipped: open issue 243 |
| C:/Users/Q/code/Qlatt-issue-243/.worktrees/frame-control-447d28f5 | (detached) | 0 | skipped: protected list |
| C:/Users/Q/code/Qlatt-issue-31 | issue-31-vq-channels | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-31-base | fix-intonation-filter-fixture | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-32 | issue-32-affect-presets | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-34 | issue-34-declarative-conversion-constants | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-34-base | (detached) | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-35 | issue-35-open-voice-quality-presets | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-35-base | (detached) | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-36 | issue-36-plstep-policy | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-42 | issue-42-inventory-conventions | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-43 | issue-43-declarative-allomorphs | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-43-current | fix/issue-43-morphology | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-44 | fix/issue-44-native-binding | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-45 | fix/issue-45-profile-fields | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-49 | issue-49-affect-pause-scale | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-50 | issue-50-pitch-routing | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-50-base | (detached) | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-51 | issue-51-frication | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-52 | issue-52-nasal-side-branch | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-52-control | (detached) | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-54 | issue-54-vocal-effort | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-56 | issue-56-voice-quality | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-58 | issue-58-two-mass-source | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-59 | issue-59-area-formants | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-61 | fix/issue-61 | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-61-control | (detached) | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-64 | issue-64-duration-tables | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-64-crystal | issue-64-crystal-table-vi | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-64-peterson | issue-64-peterson-table-i | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-64-vot | issue-64-klatt-vot | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-67 | issue-67-tone-association | 2 | removed |
| C:/Users/Q/code/Qlatt-issue-67-base | (detached) | 3 | removed |
| C:/Users/Q/code/Qlatt-issue-70 | issue-70-target-transition | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-84 | issue-84-native-dsp | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-85 | spike/issue-85-rust-cel | 0 | skipped: protected list |
| C:/Users/Q/code/Qlatt-issue-88 | issue-88-rust-primitives | 0 | removed |
| C:/Users/Q/code/Qlatt-issue-93 | issue-93-rulepack-validation | 3 | removed |
| C:/Users/Q/code/Qlatt-issue-98 | fix/issue-98-atomic-commit | 0 | removed |
| C:/Users/Q/code/Qlatt-issue33 | issue-33-rd-policy | 0 | removed |
| C:/Users/Q/code/Qlatt-issue37 | issue-37-lexical-stress | 0 | removed |
| C:/Users/Q/code/Qlatt-issue40 | issue-40-track-conformance | 0 | removed |
| C:/Users/Q/code/Qlatt-issue75 | issue-75-builtins | 0 | removed |
| C:/Users/Q/code/Qlatt-issue80 | issue-80-workspace-build | 0 | removed |
| C:/Users/Q/code/Qlatt-js-yaml-fix | fix-js-yaml-5-import | 0 | removed |
| C:/Users/Q/code/Qlatt-page-vtm | text/dectalk-word-pause-sent | 15 | removed |
| C:/Users/Q/code/Qlatt-pages-trace-output | fix/pages-trace-output | 0 | removed |
| C:/Users/Q/code/Qlatt-pr-104 | pr-104 | 0 | removed |
| C:/Users/Q/code/Qlatt-pr-105 | pr-105 | 0 | removed |
| C:/Users/Q/code/Qlatt-pr-109 | pr-109 | 0 | removed |
| C:/Users/Q/code/Qlatt-setup-probe | setup-probe | 0 | removed |
| C:/Users/Q/code/Qlatt-verify | combine/next | 0 | removed |
| C:/Users/Q/code/Qlatt-vtm | text/dectalk-punct-pass | 3 | removed |
| C:/Users/Q/code/Qlatt/.claude/worktrees/agent-a52a688c3eb775945 | issue-69-sonorant-liquid-locus-targets | 0 | skipped: open issue 69 |
| C:/Users/Q/code/Qlatt/.claude/worktrees/agent-a6249b3d887073791 | issue-98-transaction-rollback | 10 | removed |
| C:/Users/Q/code/Qlatt/.claude/worktrees/agent-a6b9c939152818881 | issue-61-klatt76-incompressibility | 3 | removed |
| C:/Users/Q/code/Qlatt/.claude/worktrees/agent-a8b35826fe22358d2 | issue-75-builtin-functions-no-io | 16 | removed |
| C:/Users/Q/code/Qlatt/.claude/worktrees/agent-aad3b6a4ca40e27fc | issue-92-silent-clamps-diagnostics | 0 | skipped: open issue 92 |
| C:/Users/Q/code/Qlatt/.claude/worktrees/agent-ad3c55e03316136bb | issue-84-native-rlib | 37 | removed |
| C:/Users/Q/code/Qlatt/.claude/worktrees/agent-ad3ef245a0871a7bb | issue-57-glottal-source-shapes | 11 | removed |
| C:/Users/Q/code/Qlatt/.claude/worktrees/agent-ad951b71 | worktree-agent-ad951b71 | 1 | removed |
| C:/Users/Q/code/Qlatt/.claude/worktrees/agent-ae0c6f28 | worktree-agent-ae0c6f28 | 5 | removed |
| C:/Users/Q/code/Qlatt/.claude/worktrees/agent-afb474a1c49c7958b | issue-31-voice-quality-yaml | 8 | removed |

Part A notes: removal left 6 empty dirs holding only junctions (node_modules/target pointing at other worktrees); deleted the junctions with Directory.Delete (targets untouched), then the empty dirs. Salvage commits sit on each branch (no branches deleted); detached Qlatt-issue-67-base got salvage/Qlatt-issue-67-base. Not touched: ~/code/Qlatt/.claude/worktrees/agent-a8ef43ee0b157865f and agent-aabdab090d412791d (dirs, not registered worktrees); new worktree Qlatt-issue-238 appeared during the run (other session).
Final: 16 worktrees listed after run. Removed 70 (77 targeted incl. 6 junction leftovers; 2 blocked by hook).

## Part B result
Moved (copied, committed in 6 groups, then originals deleted only after byte-compare): 345 files. Manifest: scripts/root-move-manifest.json. Script: scripts/root-move.py.
Left in main checkout for Q: .config/ (auth0 CLI config.json, tenant audiom, scopes list, install_id; credential material, not copied), bash.exe.stackdump (crash dump), hosts/nvda/addon/synthDrivers/__pycache__/, pyghidra_mcp_projects/ (chromadb sqlite), knowledge/ (nested git repo with sidecar/propstore.sqlite), investigations/pos-tagger-comparison/node_modules (104 MB; includes 15 MB wordnet data.noun; non-node_modules files moved), scripts/measure/.venv (ignored, 33 MB pyd; rest moved). Mangled "C<U+F03A>Users..." files renamed to agent-notes/claude-plan-validated-growing-lecun-agent-a0984d6064523d26f.md and agent-notes/claude-exploration-notes.md. Root notes landed in agent-notes/. Fresh git status of main: only the six paths above untracked, nothing tracked changed.

## Part C result (Dependabot, report only)
- #3 form-data 4.0.2->4.0.4: lockfile only, CONFLICTING, no CI. master lock has no form-data: superseded; close.
- #8 basic-ftp 5.1.0->5.2.0: lockfile only, CONFLICTING, no CI. master lock has no basic-ftp: superseded; close.
- #10 picomatch 4.0.3->4.0.4: CONFLICTING, no CI, and the PR carries 9 unrelated source/test files (prosodic-annotator etc). master has picomatch 4.0.7: superseded; close.
- #477 six dev deps (biome 2.6.3->2.6.8, lint-staged 17.6.0->17.6.1, playwright-core 1.64.1->1.65.1, typescript 5.9.3->6.0.3, vite 8.3.5->8.3.8, vitest 5.0.5->5.1.0): master still at the old versions, so not superseded. MERGEABLE but UNSTABLE; CI (run from 2026-11-19) failed test (2) and (4) shards (voice-quality-port render hash mismatches). Major TypeScript 6 bump needs its own typecheck. Needs rebase plus green CI; consider splitting typescript out.
- #478 js-yaml 5.5.0->5.5.1: master at 5.5.0, not superseded. MERGEABLE, UNSTABLE; CI 2026-12-10 failed test (2) and (4): same voice-quality-port hash mismatches plus two-mass-render assertion. Master CI is green at 9edcc6de, so the failures on this branch are unexplained here; needs a rerun/diagnosis before merge.

## Next step
Job complete; this note holds all findings (Parts A, B, C above). Open decision for Q: Qlatt-campaign-164-trace (4 files, branch salvage/Qlatt-campaign-164-trace, files staged) and Qlatt-dectalk-phrase-profile (12 files, branch lazy-rule-definitions) are unremoved because the husky pre-commit (lint-staged biome) rejects their scratch scripts. Either permit a hook-bypassing salvage commit, or leave them. Also for Q: the files listed under Part B "Left in main checkout", and Dependabot actions in Part C (close #3, #8, #10; rebase/diagnose #477, #478). Nothing was pushed.
