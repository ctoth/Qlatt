# Independent Claude design review

You are Claude, reviewing a proposal authored by OpenAI Codex. Identify yourself
as Claude in the report. Work read-only: do not edit files, implement code,
publish issues/comments, or run mutating commands. Return your report on stdout.

Q wants the frontend progressively simpler, with intelligence in a better
rules/YAML system and a small set of reusable primitives. Their direction is
"beauty first" and "design, but not overthink". They now ask for your feedback
before any further issue changes. Aim for the smallest coherent design, not a
catalog of possible features. Be independent and candid.

Read docs/frontend-rule-program.md and docs/attribute-model.md. Inspect the
current implementation where needed, especially src/tts-frontend.ts,
src/g2p/index.ts, src/transcribe-text.ts, src/declarative-frontend/hrg/rule-engine.ts,
src/declarative-frontend/hrg/lowering.ts, and representative duration and
normalization rule YAML. The workspace may have advanced since September 9;
report actual current evidence. Do not treat historical issue/PR status in the
proposal as verified current. No need to audit the whole backlog.

Questions:
1. Does the proposal actually remove frontend policy, or relocate it behind
   grander names? Which primitive boundaries are wrong or missing?
2. Can a rule author understand composition, structural derivation and temporal
   evaluation without learning a second general-purpose programming language?
3. Are demand evaluation, mutation, ordering, caching and explanation coherent?
   Recommend the simplest precise semantics. Avoid a new general scheduler.
4. What concrete existing behavior breaks the proposal, if any? Cite file and
   line evidence and separate facts from proposed design choices.
5. Which changes are essential before issue grooming, which are implementation
   details, and which tempting machinery should be omitted?

Deliver: short verdict; prioritized actionable findings; a concise recommended
design; one or two concrete walkthroughs using actual current behavior; and
specific edits to the proposal. Preserve numerical behavior during migration.
Do not assume that replacing Compromise or implementing every algorithm in CEL
has been authorized. Inspect enough source to earn the verdict, then stop.
