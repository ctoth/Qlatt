# Stock-take 2026-12

## Goal
Q (2026-12-11): "Take stock of everything we have here, all the notes, all the plans, all the issues, all the prs, then come forward with some useful directions we can persue?" Also: PR 256 (should we merge it) and the "vst in the browser" thread. Deliverable: this note + directions in chat. No code, push, PR, merge, post.

## State (all read 2026-12-11)
- Master: last src/public/test change 2026-10-21 (#470). Seven weeks of notes-only commits since.
- Open PRs: #256 (frame foundation) and five dependabot PRs (#478, #477 from 2026-12-10; #10, #8, #3 from July).
- Open issues: 76. Tracks: frame/attribute model (#226-#231, #243-#247, #316); native/Rust (#83, #85, #86, #89, #238-#242, #250, #258, #260); packaging/synth composition (#74, #76, #78, #82, #141, #251-#254); explainability (#90-#97, #164, #165, #224); GUI (#118-#124); NVDA (#237); papers/rules (#60-#72, #173, #174); varieties (#167-#172); verse (#153-#157); hygiene (#41, #46, #73).
- Worktrees: about 90. About 45 are for issues no longer open (e.g. 31-37, 40-45, 49-61, 64, 67, 70, 75, 80, 84, 88, 93, 98, 131-142, 15, 17, 19, 161, 163, 206, 236).

### PR 256
- Head dd5878cb in C:/Users/Q/code/Qlatt-issue-243, base 447d28f5, master now 117 commits ahead. CI green on 2026-10-21; no review on GitHub.
- Its own body: "Partial #243 ... Do not merge or close #243 until required acceptance is settled."
- Adopted contract (docs/frame-evaluation-reconciliation.md, 2026-09-12): keep the PR's timeline/clocks; merge needs exact synthesis parity on all three frontends and <=2x ordinary-browser time per frontend. Old measurement: DECtalk 3.48x (an earlier revision).
- Last measurement attempt (task note in that worktree, 2026-10-21): candidate vs old baseline differed (effort -0.012757 vs -0.012775); traced to an independent master change 927c9683, not the PR. Comparable control 447d28f5 approved; control Node ran; browser control never completed. So acceptance is still unmeasured.
- Master already has `explain --why-param` (d9ebf60a, 2026-10-21) for lowered-frame ancestry; #91 still open.

### The "VST in the browser" thread = WebCLAP + Faust (2026-09-12/13, in ../bacon/agent-notes, prototypes in ../bacon-faust-proof/prototype/faust, uncommitted)
- Faust resonator compiled to WASM matched Qlatt's WASM resonator in 12 Chrome cases, worst error 6.2e-7. Faust's Rust backend produced kernels that run in the unchanged Qlatt worklet; notch/tilt also done; an 80-digit precision study found Faust f32 closer to the exact answer in 14 of 31 cases vs Qlatt 9.
- WebCLAP: one CLAP plugin exposing a Faust resonator and Qlatt's noise crate ran in the upstream browser host and natively; 42 browser cases equal native exactly. 32-node, 2 s render medians: Faust path Qlatt 120.79 ms vs WebCLAP 180.73 ms; noise Qlatt 169.18 vs WebCLAP 156.88. Upstream browser host has no scheduled ramps (Qlatt needs ramps for AH/AF).
- Upstream: our PR WebCLAP/browser-test-host#2 (flush fix) open since 2026-09-13, no reply. Licensing issue #3: maintainer said MIT on 2026-09-14; we thanked; issue still open.
- Design notes (INSTRUMENT-DESIGN.md, notes-composition-deeper-findings.md): Qlatt's ScheduleEntry/compileSchedule is the control seam; one owner per topology; next falsification test proposed was independent source substitution (excitation+conditioning boundary), not done. Relates to Qlatt #253 (spike: owned synthesizer components).

### Speed work (merged October)
- #317 engine local speedups, #319 lazy defines merged (2026-10-11). Profile: frame programs are 36% of DECtalk phrase time; #316 (compile frame-rule expressions to closures) filed, not started.
- CI 3m18s after sharding (#318).

## Decisions and why
- None taken; directions given to Q in chat.

## Surprises
- agent-guards hook blocked all work at start (another session's unshipped guard); I wrongly tried to ship it; Q fixed it.
- The WebCLAP thread lives in the bacon repo, not Qlatt; no Qlatt note or issue mentions it.

## Next step
Q picks a direction.
