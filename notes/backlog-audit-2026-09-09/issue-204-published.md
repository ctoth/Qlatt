Parent: #46. This child covers only the scope below; it does not close the parent tracker.

Use existing YAML loaders, CEL/HRG, diagnostics and provenance contracts. Cite speech policy or label engineering estimates explicitly. Preserve unrelated behavior and extending frontend declarations. Implementation requires focused failing regressions, fixes, and the applicable repository gates.

## Scope
src/tts-frontend.ts still uses rate ?? 1 and transitionMs=30 at public entry points, and excludes dur/SW/type by literal name while deriving parameter keys. (The 0.5/2 rate clamp was removed on 2026-09-08; there are no rate bounds to declare.)

## Acceptance
- Move the default rate into cited frontend policy; runtime reads the selected frontend's value. Preserve current bundled values and explicit caller overrides. Do not introduce rate bounds.
- Use the existing lowering.transitions.default_transition_ms declaration when the caller omits an override, rather than overwriting it with a TypeScript default. Preserve configured transition scaling and fallback reporting already required by #70.
- Declare the excluded parameter names in the owning configuration, or derive them from existing schema metadata where that already expresses the same distinction. No frontend-name branches or second registry.
- Validate finite defaults and required declarations, and test changed policy values, omission, explicit overrides, inherited frontends and unchanged controls.
- Coordinate with #160: that issue owns rate/reference diagnostics and removal of 8/5 Hz continuation fallbacks; this child owns the remaining declarative defaults and parameter-selection policy. Avoid duplicate diagnostics or competing rate configuration.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Current no-clamp contract supersedes residual references to bounds: validate finite positive rate defaults and finite transition defaults; do not add min/max rate policy. #160 owns reference normalization; #212 owns cross-scope rate algebra. Preserve explicit zero/nonfinite handling according to the existing API, and audit all default-bearing call sites, including the render/server wrapper, so a wrapper does not overwrite the selected frontend default.
