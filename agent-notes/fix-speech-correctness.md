<!-- codex-stop: 01a29fbe-6a4e-7de0-a84c-75220797457e -->
- [x] Merge #542 | Evidence: two parents on origin/master and ten closed issues.
- [x] #489 Recover NVDA speech after server exit | Evidence: 15 driver tests pass, including killing the test child between utterances.
- [x] #506 Respect long DECtalk note durations | Evidence: Stock and traced say.exe agree. Qlatt now matches all 411 and 521 packets sample for sample, up from 393 each.
- [x] #511 Correct STOI resampling phases | Evidence: 3 kHz tone exceeds 50 dB SNR at all four test rates.
- [x] #512 Reject unknown CLI options, stages and unmatched bounds | Evidence: 47 explain tests pass and render rejects --out.
- [x] #515 Confine Node worklet reads to the asset directory | Evidence: both outside reads return 404 and node-loader-cache passes.
- [x] #517 Preserve CEL integers and boundary provenance | Evidence: hrg-rule-engine-read-set passes on mixed extrema, rejection, and boundary parents.
- [x] #520 Bypass reconstruction at and below 10 kHz | Evidence: Both rates produced finite non-silent Node audio and one worklet info event.
- [x] #521 Change impulse timing at cycle boundaries | Evidence: Native falling-pitch test and all 22 primitive port tests pass. Only three impulse vectors changed.
- [x] #528 Honor browser render seeds and diagnostics | Evidence: Chrome 159 replay matched byte for byte, changed seed differed and Node and Chrome reported the same warning.
- [x] #532 Correct unknown-word consonants and dictionary comments | Evidence: All 56 LTS tests pass. Exactly 22 of 135155 dictionary values changed, all by removing comments.
- [ ] Push and open linked PR
- [ ] Follow CI to completion

# Goal
Merge #542 and correct ten more reproducible speech and tooling errors.

## State
All ten fixes have targeted regression coverage. The two Rust crates pass seven tests. The build regenerated the two affected WASM binaries and reconstruction worklet.

## Decisions and why
Use the issue examples for failing tests and exercise each production path.
Keep the second PR open for review.

## Surprises
The bundled npm 11.13 rejected its own Git subprocess cutoff. The installed npm 11.21.3 installed the lockfile under Node 24 with the age policy preserved.

## Next step
Open the PR and follow CI.
