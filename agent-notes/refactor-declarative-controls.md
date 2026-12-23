<!-- codex-stop: 01a29fbe-6a4e-7de0-a84c-75220797457e -->
- [x] Merge #544 first | Evidence: GitHub reports MERGED and master has both parents.
- [x] Audit lowering, rules, interpreter and DSP boundaries | Evidence: lowering.ts selects tags, clocks and carry. f0-filters selects flutter, arithmetic and clamp order. dectalk-vtm limits AFcgain. rule-engine.ts already consumes the excluded tag argument and klatt-interpreter.ts reads scheduling and trigger policy from semantics.
- [x] Move model policy into declarative configuration and remove special cases | Evidence: The frontend declares controller roles, state scope, lead, flutter, filter and segment response, and note clamp order. The graph sets the combined gain limit.
- [x] Verify policy changes and compatibility with #544 | Evidence: 37 Rust filter tests passed. All 15 reference pitch traces matched. The 21 intonation tests include renamed boundaries, lifetime, clock, clamp and pole controls. Worklet and frontend tests passed with the graph limit and invalid limits.
- [x] Publish a follow-up PR | Evidence: https://github.com/ctoth/Qlatt/pull/545
- [x] Follow CI and fix failures | Evidence: All seven jobs passed in GitHub Actions run 51212220465.

# Goal
Keep synthesis decisions in declarative data and execute them through shared mechanisms.

## State
PR #545 is open on the merge of #544. Both kernels and the VTM worklet have been rebuilt. The focused tests passed, including two additional arithmetic tests and an opening pause timing assertion. All 37 Rust filter tests passed.

## Decisions and why
Use stock pitch packets and rendered audio controls as compatibility evidence.

## Surprises
The nominal controller clock, profile clock and output clock exclude different frames. A note command and a sung clause have independent flags. Testing clamp order needs both.

## Next step
Leave #545 open after checking the final test changes in CI.
