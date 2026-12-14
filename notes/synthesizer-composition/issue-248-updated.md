Parents: #74 and #83; compiler owner #227. Bounded contract/design delivery, not a second package loader or compiler.

## Problem
#76/#78/#82 describe JavaScript package discovery and paths, while #227/#241 describe checked frontend artifacts. No single contract connects resource ownership, package dependencies, artifact compatibility and source identities across browser, Node and Rust hosts. `import.meta.url` is a JavaScript adapter detail, not the portable resource identity.

## Fixed direction
- One logical package/resource contract consumed by host adapters. Synthesizer packages carry data; core provides mechanisms and registered kernels. No per-synthesizer executable plugin system.
- Stable package ids and resource roles; references resolve relative to their owning package, with dependencies explicit. Moving an installation must not change source/citation identity or require repository CWD.
- Preserve declared compatible frontend/backend pairings, including backend-only packages depending on an external frontend. Pairing compatibility must not be inferred from id equality or ownership alone.
- Version the checked frontend artifact separately from package identity. Declare required kernel capabilities and reject incompatible schema/artifact versions or missing capabilities before execution. Artifact loading checks its envelope/compatibility without rerunning the source DSL compiler.
- TypeScript owns source include/extends resolution, macro expansion and static checking. #227 owns the checked frontend format. Native consumes it; no raw-CEL fallback or native macro compiler.
- Backend document delivery must also define how experiment inheritance and registry/semantics resources reach #89. Do not accidentally force the backend prototype to wait for the completed frontend artifact.

## Deliverable and acceptance
1. Write a concise normative contract with concrete examples for a full synthesizer, a backend-only package and an inherited package. Cover all seven packages listed in #74.
2. Specify manifest fields/types, dependency selection, frontend/backend pairing resolution, resource identity/path rules, artifact version/capability behavior, and source-map identity after relocation. Resolve choices explicitly in a decision table; the issue does not close with unresolved material choices.
3. Define fixtures for relocation, an external frontend pairing, missing dependencies/resources, unsupported artifact version/kernel, and preservation of citations/document spans. Assign each fixture to its implementation owner.
4. Record one ownership/dependency map: #76 discovery/pairing; #141 resource closure; #78 host asset adapters; #82 distribution; #227 checked frontend format; #89 backend consumer; #241 frontend consumer; #96 generated spec consumer.
5. Resolve the contract with Q before opening implementation follow-ups for any still-material choice. This issue authorizes investigation and a reviewable design, not adoption of an unreviewed format.

## Ordering and exclusions
Contract work proceeds now, before final #82 extraction and before consumer formats freeze. #141 cleanup and #238/#86/backend prototype work may proceed against their existing boundaries. Do not gate backend work on #228-#231 or multilingual implementation. No package manager, archive format, dynamic native loader, host switch, or runtime implementation is included here.


## Synthesizer composition follow-ups

- [ ] #251 One resolver and multi-generation configuration inheritance.
- [ ] #252 Validate expanded graphs and semantic bindings before audio allocation.
- [ ] #253 Prove owned component replacement, explicit imports/exports and flat artifacts.
- [ ] #254 Audit historical model identities/capabilities and update source notes before final extraction.
- [ ] ctoth/bacon#7 Strengthen flat-graph structural validation.
- [ ] ctoth/bacon#8 Define reusable graph interfaces and flattening from the consumer proofs.

Sequence: #251/#252 establish the checked preparation path; #253 and ctoth/bacon#8 establish the composition contract together. #254 audits fidelity alongside this work. Generic graph composition belongs in Bacon; speech semantics and model compatibility belong in Qlatt. These are bounded prerequisites/proofs, not a requirement to complete all model migrations before the existing native backend prototype.

