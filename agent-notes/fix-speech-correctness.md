<!-- codex-stop: 01a29fbe-6a4e-7de0-a84c-75220797457e -->
- [x] Merge #542 | Evidence: two parents on origin/master and ten closed issues.
- [x] #489 Recover NVDA speech after server exit | Evidence: 16 tests pass. The live Node restart test received 40750 and 42028 non-silent PCM bytes through a simulated NVDA player.
- [x] #506 Respect long DECtalk note durations | Evidence: Stock and traced say.exe agree. Qlatt now matches all 411 and 521 packets sample for sample, up from 393 each.
- [x] #511 Correct STOI resampling phases | Evidence: 3 kHz tone exceeds 50 dB SNR at all four test rates.
- [x] #512 Reject unknown CLI options, stages and unmatched bounds | Evidence: 47 explain tests pass and render rejects --out.
- [x] #515 Confine Node worklet reads to the asset directory | Evidence: both outside reads return 404 and node-loader-cache passes.
- [x] #517 Preserve CEL integers and boundary provenance | Evidence: hrg-rule-engine-read-set passes on mixed extrema, rejection, and boundary parents.
- [x] #520 Bypass reconstruction at and below 10 kHz | Evidence: Both rates produced finite non-silent Node audio and one worklet info event.
- [x] #521 Change impulse timing at cycle boundaries | Evidence: Native falling-pitch test and all 22 primitive port tests pass. Only three impulse vectors changed.
- [x] #528 Honor browser render seeds and diagnostics | Evidence: Chrome 159 replay matched byte for byte, changed seed differed and Node and Chrome reported the same warning.
- [x] #532 Correct unknown-word consonants and dictionary comments | Evidence: All 56 LTS tests pass. Exactly 22 of 135155 dictionary values changed, all by removing comments.
- [x] Push and open linked PR | Evidence: GitHub lists all ten closing references on #543 against master.
- [x] Follow CI to completion | Evidence: run 51191330227 completed with three failing shards. The changes below address all nine failed cases. Check the current run on https://github.com/ctoth/Qlatt/pull/543/checks for the result after those fixes.

# Goal
Merge #542 and correct ten more reproducible speech and tooling errors.

## State
All ten fixes have targeted regression coverage. The two Rust crates pass seven tests. The build regenerated the two affected WASM binaries and reconstruction worklet.

## Decisions and why
Use the issue examples for failing tests and exercise each production path.
Keep the second PR open for review.

The seed alone left 1258 differing Chrome samples with an absolute difference of at most 2.8e-9. Pairwise sums for seeded browser runs removed the remaining differences.

The first CI run caught locked outputs affected by the zero floor in #517. Compared to the merged base, seven phrases per tempo move anticipatory nasal coupling onto short vowels. The other 13 tracks at each tempo are identical excluding provenance. Total, voiced, silent and unvoiced speech times are unchanged. The four pitch controls retain the same F0 at shared timestamps. The new corpus test checks the first window starts at zero in “Ship shape, sheep shop, and cheap chips.”

DECtalk structural.yaml uses max(0, asp_window_ah). Only AH changed on “Gag, gang; go!” and “Dot and then it rained.”, on three frames each. The latter now matches every recorded AP value, so the frame gate requires that match.

## Surprises
The bundled npm 11.13 rejected its own Git subprocess cutoff. The installed npm 11.21.3 installed the lockfile under Node 24 with the age policy preserved.

## Next step
Follow the checks on the updated PR through completion. Shutdown now serializes with replacement alone so a worker waiting for speech cannot block termination. The stalled worker test, live restart test and 27 track tests pass.
