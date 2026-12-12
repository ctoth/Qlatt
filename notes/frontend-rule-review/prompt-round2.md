# Claude verification of revised design

Identify yourself as Claude. Return a concise review on stdout; do not enter
planning mode, write a plan file, call subagents, or alter anything. This is a
review deliverable, not a task to implement. You have read/search tools only.

Review the revised docs/frontend-rule-program.md and docs/attribute-model.md
against notes/frontend-rule-review/claude-review-round1.md. Verify whether the
essential design gaps have been resolved. Inspect only focused source needed
to check a disputed point; no broad backlog audit. User wants beauty and a small
coherent design before any issues are changed.

Corrections to first review, supported by current source:
- Utterance exists before recognition/transcription: tts-frontend.ts:506,579-583.
  Transcription policy is in scope, but it is not literally pre-HRG.
- Compiled CEL expression caches exist: cel-expressions.ts:356-369,396-416.
- kind is validated: validation.ts:2210-2215. It does not drive runtime dispatch.
- Point/F0 layer insertion creates items: rule-engine.ts:1537-1618. These are
  effects, not pure scalar evaluation merely because of their kind names.

The revision proposes ordered transactional effects; pure definitions evaluated
within the existing per-attempt snapshot; conservative cache discard on commit;
no demand-triggered structural changes or new scheduler. It maps existing keys,
keeps lexical normalization distinct from inventory aliases, expresses generated
pronunciation's shared stress continuation, and gives Klatt multiplication a home
as a named ordered formula. Canonical Frame/fold wording is corrected too.

Return: READY FOR USER DESIGN REVIEW or NOT READY; unresolved essential issues
only, with evidence; any smaller alternative that materially improves clarity.
Do not require implementation-level syntax or exhaustive contracts at this stage.
Do not claim implementation, numerical parity, or user adoption is complete.
