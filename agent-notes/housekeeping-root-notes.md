# Housekeeping: stale worktrees and root notes

## Goal
Remove stale worktrees without losing work, move loose root files of the main checkout into this worktree's branch (housekeeping/root-notes), report Dependabot PRs. No GitHub writes.

## State
Part A in progress. Scripts: scripts/worktree-candidates.py (classify), scripts/salvage-worktree.py (commit one worktree).
Salvage commits made (hook ran normally): Qlatt-frame-clock(2), Qlatt-frontend-model-validation(13), Qlatt-issue-67(2), Qlatt-issue-67-base(3, salvage/ branch), Qlatt-issue-93(3), Qlatt-page-vtm(15), Qlatt-vtm(3).
Salvage BLOCKED by husky pre-commit (lint-staged biome errors on scratch scripts; not bypassed): Qlatt-campaign-164-trace (4 files, now on branch salvage/Qlatt-campaign-164-trace, files staged), Qlatt-dectalk-phrase-profile (12 files, branch lazy-rule-definitions). These stay unremoved.

## Decisions and why

## Surprises

## Next step
A: worktree list and open issue/PR check.
