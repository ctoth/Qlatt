## Revision required: adopted evaluation contract (2026-09-12)

This candidate passed the earlier transaction-based foundation contract. The reconciled #243 now depends on #261, the bounded evaluator foundation under #230. Retain this PR's event timeline, associations, schemas, exact-output tests and baseline/harness; revise numeric Frame production to pure definitions/evaluation evidence. Prove a source-linked memoized Frame parameter with no numeric-write transaction before treating the revised foundation as complete. #244–#247 own the remaining producer migration.

Transactions remain for ordered effects and unconverted rules. Preserve merged #220/#221 scalar arithmetic, per-attempt snapshots, required diagnostics and structural rollback. Derived values identify evaluation records rather than synthetic latestWrite records. The old green CI is evidence for the existing candidate, not proof of the revised contract. DECtalk's measured 3.48x cost remains above #228's final <=2x budget.

Detailed reconciliation: https://github.com/ctoth/Qlatt/issues/226#issuecomment-5649899982

## Existing implementation and validation

Establish typed Frame items for the existing automation events, with separate control/output clocks, Segment navigation, and bounded cited value transactions. Emit the existing public rows from those items while preserving source ancestry and all synthesis fields and ordering across the three frontends.

Include reusable Node/browser benchmark scripts and frozen before/after reports. Exact output comparisons pass in both runtimes and tooling modes. Ordinary browser latency ratios are 1.52x for Qlatt English, 1.29x for Beauty, and 3.48x for DECtalk. DECtalk exceeds the final #228 2x budget; this foundation slice records that cost and does not complete the umbrella migration or performance gate. Full results and limitations are in docs/frame-foundation.md.

Validation: WASM built in the candidate checkout; 221 Vitest files / 1885 tests passed; golden tests, bundled schema/single-parse checks, and strict-citation explain passed. Final focused rerun: 14 files / 79 tests passed. Full npm run check, npm run typecheck, and git diff --check passed. Subsequent fixture formatting and benchmark type annotations do not alter the measured synthesis implementation.

Closes #243
