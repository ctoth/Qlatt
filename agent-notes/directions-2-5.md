# Directions 2-5 (from the 2026-12 stock-take)

## Goal
Q 2026-12-11: "can we handle 2-5? and subagent on the cleanup?" then "Make it so!"
- 2: #316 compile frame-rule expressions to closures; corpus hashes identical; speedup measured.
- 3: PR #256 merged with master, agreed measurement (exact output, <=2x browser per frontend), verdict.
- 4: native build: #238 Rust CEL semantics evaluator with differential tests (Q's choice after I corrected the Faust framing: DSP crates are already native Rust, #84 closed).
- 5: cleanup by a subagent: stale worktrees, root untracked files, dependabot report.
Not included: push, PRs, merge/close #256, dependabot merges, any post.

## State
- 2: agent `compile-frame-closures` in C:/Users/Q/code/Qlatt-campaign-316 (fast-forwarded to origin/master 9edcc6de; prior inventory note campaign-issue-316.md there).
- 3: agent `pr256-measure` in C:/Users/Q/code/Qlatt-issue-243.
- 5: agent `housekeeping` (sonnet), worktree C:/Users/Q/code/Qlatt-housekeeping.
- 4: Q chose "#238 Rust CEL semantics" (question tool, 2026-12-11). Agent `rust-cel-semantics`, worktree C:/Users/Q/code/Qlatt-issue-238. The #85 spike (686556bf) and validation fix (b0a8e04a) were never pushed and are not on master; the agent cherry-picks them.

- 17:34 check: 256 merged master (17 commits), typecheck 0, 22 touched test files pass; control Node run done (ordinary medians ms: english 5996, beauty 4950, dectalk 12041), candidate Node running. Housekeeping: worktrees 93 -> 31, 9 commits; two salvages blocked by the pre-commit lint hook on scratch scripts (campaign-164-trace, dectalk-phrase-profile), not bypassed. 316: 3 commits. 238: 4 commits.

- 5 DONE (verified by me 17:4x): worktrees 93 -> 16; main checkout untracked now only .config/ (auth0 CLI credentials), bash.exe.stackdump, __pycache__, investigations/pos-tagger-comparison (node_modules 104 MB), knowledge/ (nested git repo), pyghidra_mcp_projects/; 345 root files moved onto branch housekeeping/root-notes (11 commits, worktree Qlatt-housekeeping). Agent stopped.
  Dependabot (agent report): #3, #8, #10 superseded by master (close); #477 (incl. TypeScript 6) and #478 not superseded, CI red on voice-quality-port render hashes, need rebase + diagnosis.
  The two worktrees whose scratch scripts failed the pre-commit lint hook: I fixed the lint errors (biome formatting, explicit `any` replaced by declared types, one assignment-in-expression, one unsafe optional chain), committed with the hook passing (lazy-rule-definitions "Preserve the DECtalk phrase profile probes...", salvage/Qlatt-campaign-164-trace), and removed both worktrees. 14 worktrees remain.

- 4 (#238) DONE, branch issue-238-rust-cel-semantics, 10 commits, tree clean; I ran `cargo test -p qlatt-semantics`: 20 dialect + 2 differential pass. Agent report: crate crates/qlatt-semantics (cel =0.14.5); spike 686556bf and validation fix b0a8e04a cherry-picked (master had no equivalent fix); differential over 8 experiments + 75 dialect probes, 0 mismatches, max relative diff 3.8e-15 (tolerance 1e-12 only on pow/exp/log/dbToLinear/resonatorMagnitudeDb rules); stevens91 not compared (TS preparation rejects it on master, E_SEMANTICS_REFERENCE). Data change: klsyn88 semantics.yaml gains the 9 cited amplitude-domain constants (I read the diff). Unverified: klsyn88 snapshot/track hashes (needs full CI); Linux libm. Agent stopped.

- 2 (#316) DONE: agent report read in its note: dectalk-english 769 frame expressions compiled, 0 interpreted; corpus compare 11004 lines, 0 differing; 21 files / 1284 tests; rounds 4-6 about 13% less wall, 11% less CPU per phrase. Agent stopped.
- 3 (PR 256) DONE: master merged; Node and browser exact parity all three frontends; browser ordinary median-of-rounds ratios english 1.163x, beauty 1.104x, dectalk 1.581x (worst round 1.748x); verdict MERGE against the stated criterion. Rebuilt WASM restored, not committed. Agent stopped.
- Q 2026-12-11: "welp pr the work". Pushed issue-238-rust-cel-semantics, housekeeping/root-notes, campaign/issue-316, directions-2-5, issue-243-frame-foundation (updates PR 256). Salvage commits on old branches are preservation only, not PR'd.

## Decisions and why
- The two blocked salvages: hooks are never skipped; the stop hook requires everything committed; so the lint errors were fixed in the scripts instead.
- #316 compatibility: compile an expression when every AST node is supported; otherwise that expression keeps the interpreter, chosen at rulepack compile time, recorded and counted; a test requires every bundled frame expression to compile. Why: the earlier attempt stopped because cel-js exposes no evaluator API and full CEL coverage is out of scope; #316 itself says "A host that ports the engine may keep interpreting."
- Timing runs alternate control/candidate rounds because agents share the machine.

## Surprises
- campaign/issue-316 already existed with an inventory (771 DECtalk expressions, 24 operators, 16 functions) and no code.
- I committed the stock-take note directly on the main checkout's master; the rule says shared-checkout changes go through a worktree. This note lives in worktree Qlatt-directions instead.

## Next step
Check agents every 15 minutes; verify their results against source.
