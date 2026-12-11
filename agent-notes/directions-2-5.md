# Directions 2-5 (from the 2026-12 stock-take)

## Goal
Q 2026-12-11: "can we handle 2-5? and subagent on the cleanup?" then "Make it so!"
- 2: #316 compile frame-rule expressions to closures; corpus hashes identical; speedup measured.
- 3: PR #256 merged with master, agreed measurement (exact output, <=2x browser per frontend), verdict.
- 4: native build. HELD: my stock-take framed it as "with Faust kernels", but the DSP crates are already native Rust (#84 closed); the native blockers are #238 (Rust CEL semantics), #86, #89. Put to Q.
- 5: cleanup by a subagent: stale worktrees, root untracked files, dependabot report.
Not included: push, PRs, merge/close #256, dependabot merges, any post.

## State
- 2: agent `compile-frame-closures` in C:/Users/Q/code/Qlatt-campaign-316 (fast-forwarded to origin/master 9edcc6de; prior inventory note campaign-issue-316.md there).
- 3: agent `pr256-measure` in C:/Users/Q/code/Qlatt-issue-243.
- 5: agent `housekeeping` (sonnet).

## Decisions and why
- #316 compatibility: compile an expression when every AST node is supported; otherwise that expression keeps the interpreter, chosen at rulepack compile time, recorded and counted; a test requires every bundled frame expression to compile. Why: the earlier attempt stopped because cel-js exposes no evaluator API and full CEL coverage is out of scope; #316 itself says "A host that ports the engine may keep interpreting."
- Timing runs alternate control/candidate rounds because agents share the machine.

## Surprises
- campaign/issue-316 already existed with an inventory (771 DECtalk expressions, 24 operators, 16 functions) and no code.
- I committed the stock-take note directly on the main checkout's master; the rule says shared-checkout changes go through a worktree. This note lives in worktree Qlatt-directions instead.

## Next step
Check agents every 15 minutes; verify their results against source.
