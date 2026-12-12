Parent: #226; adopted attribute-model decisions 4 and 5. Reconciled 2026-09-12 against merged #220/#221.

## Problem
Fields need explicit composition, but naming operations add/mul/max/min does not make floating-point execution with per-effect rounding, floors and caps reorderable. The previous unconditional product-fold acceptance for duration is replaced by behavior-preserving ordered transforms.

## Decision and scope
- Declare named ordered composition and compiler-assigned intermediate/input versions. Preserve actual rule-attempt visibility: effects in the same attempt read committed input; subsequent attempts see successful prior commits. Preserve existing disjoint guards and declared priority.
- Keep the authored compose list for vowel F1/F2 (vowel_reduction, vowel_rate_undershoot, schwa_coronal_fronting, uw_coronal_fronting), proving equivalence to the real ordered program rather than assuming every writer reads its predecessor.
- A fold may declare product/sum/max/min only with explicit numeric, ordering and floor semantics that permit it. Validate contributing operations and reject writers outside a declared composition. No claim that JavaScript floating-point arithmetic is associative.
- Preserve #220 floor fallback CEL inputs/citations, exact rounding/clamp positions and diagnostic publication. Preserve #221's per-effect standard-versus-Klatt multiply: the override changes multiplication, not the field's floor policy. The floor-relative formula is a cited ordered duration transform, not a fifth commutative fold or a new model-name engine branch.
- Express the current formula and policy through checked CEL definitions and generic numeric kernels. Convert remaining self-referential set forms only when the replacement reproduces the actual semantics. Citations include Klatt 1976, Crystal & House 1982, van Santen 1994, Fujisaki and Ohman 1966 where their formulas apply.

## Acceptance
- Wrong operations and undeclared composition writers fail with source-aware diagnostics.
- All three frontends preserve exact duration/formant results, per-effect rounding, below/absent-floor behavior and caps. Existing scalar-policy/resolution and golden tests pass unchanged.
- With duration 100, floor 40, factor 0.5, default Klatt yields 70 and standard override yields 50; both retain declared floor enforcement. Include an input where floor clamping matters.
- Pin same-attempt versus next-attempt reads, required diagnostics and actual intermediate ancestry. No unordered fold replaces a behaviorally ordered computation.
- Audit reports multi-set fields as disjoint, explicitly prioritized or composed; a count alone cannot prove equivalence.

## Ownership and sequence
#227 owns checked identities and validation; #230/{{SUBSTRATE}} owns pure evaluation and evidence. Full duration migration proceeds alongside Frame work and does not block a pure Frame-copy proof. No new DSL, parallel resolver or native dependency. Related: #218, #225. The rounding discrepancy owned by #225 remains a separate intentional behavior decision.
