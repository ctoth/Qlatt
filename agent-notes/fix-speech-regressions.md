<!-- codex-stop: 01a29fbe-6a4e-7de0-a84c-75220797457e -->
- [x] Merge #543 | Evidence: two-parent merge on master and all ten linked issues closed.
- [x] #496 Align pitch points with output silence | Evidence: Zero and 30 ms controls pass. Refreshed six pitch hashes, eight track snapshots and both 20-phrase corpus summaries.
- [x] #497 Sample the preceding accent for onset perturbations | Evidence: The first vowel in hello world uses 110 times 1.08. The long voiced-stop case stays at or above 95 percent of the local contour.
- [x] #505 Carry sung pitch between clauses | Evidence: 668 of 668 stock pitch packets match including the second clause.
- [x] #526 Trigger the plosive step on amplitude changes | Evidence: The AF detector emits a single pulse on P in pat fan in all five experiments.
- [x] #527 Apply voice quality and scale the air band once | Evidence: Offset 0.5 changes LF output. The HF sum follows a 10 dB change within half a dB.
- [x] #537 Match DECtalk high notes, flutter and integer arithmetic | Evidence: All three stock pitch comparisons passed, including high notes and extreme range.
- [x] #538 Apply emphatic stress before duration and flapping | Evidence: All four exclamation cases match stock pitch and length.
- [x] #539 Respect clause boundaries, written durations and syllabic N | Evidence: All four phrases and the control have identical packet counts and pitch.
- [x] #540 Limit excessive DECtalk frication gain with a warning | Evidence: All audible GF 80 frames survive at 82 and 87 with one warning each. GF 80 matches the stock WAV.
- [x] #541 Use rounded frication levels and remove stale DECtalk policy | Evidence: The shoe fell gives SH 50/36 and rate 2.2 emits no obsolete warning.
- [x] Publish a linked pull request | Evidence: GitHub lists all ten closing references on PR #544.
- [x] Follow CI and resolve failures | Evidence: Run 51199474324 exposed stale peak, point, audio and evaluator fixtures. The six changed targets are onset perturbations. Refreshed the four hashes from the seeded CI audio and checked the pitch and evaluator fixtures with 30 Vitest cases and two Rust tests.

# Goal
Fix ten more open correctness reports and iterate on the PR.

## State
PR #544 links all ten reports. The first stock packet comparison reproduced 12 failures and passed three controls. All 16 cases now pass. Controller state includes terminal silence. A rewritten nasal retains its own stress without assigning it back to TX. GF 82 and 87 reproduced table faults, while GF 80 matches all samples.

## Decisions and why
Compare DECtalk to the stock program and exercise graph changes on audio. Both aspiration detectors reject 48 dB and trigger once at 49 dB. All 40 corpus durations match, including voiced, unvoiced and silence totals. Across 14 compared tracks only pitch changed at matching times and phones. Stevens91 prepares after overriding absent parallel gains and binding the inherited nasal controls. No manifest pairing changed.

## Surprises
The shared locus branch has programmatic consumers in hrg-lowering-locus-transitions.test.ts. Keep that tested capability and remove the unused DECtalk tables.

## Next step
Check the latest run on PR #544 for the final CI verdict. Leave this batch open for Q.
