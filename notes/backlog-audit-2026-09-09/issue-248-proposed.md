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

## Agreed URL resource boundary (2026-09-09)

Agreed placement mechanism: standard URLs plus relative resource references. Discovery maps stable package identities to installation base URLs (#76). Physical bases may be HTTPS or file URLs; JavaScript URL and Rust url::Url provide standard relative resolution. ESM/import.meta is a JavaScript discovery detail, not a cross-host contract. Do not invent a URL scheme, filesystem abstraction, or package manager.

Resolve each reference against the document that declared it. Preserve package identity plus package-relative resource path for provenance separately from physical URLs, so relocation does not rewrite citation/source identity. The normative contract must enumerate reference-bearing fields and specify dependency ownership before resolution; ordinary strings must not be treated as resource references.

Backend handoff: #251 produces serializable resolved backend data with origins/override records; #252 expands existing macros and validates graph/bindings. This issue owns the portable backend envelope, resource table and compatibility contract consumed by #89, separately from #227's checked frontend artifact consumed by #241. Preparation may use TypeScript at build time; native execution must require neither JavaScript nor source inheritance resolution. Do not label #251 output checked before #252 validation.

Fixture owners: #78 URL/access and relocation cases; #251 inherited-reference, deterministic resolved-data round-trip and origin preservation cases; #252 prepared graph/binding checks; #89 native backend bundle consumption and conformance. #83 tracks this handoff. Native backend development may continue with explicit resolved bundles while this envelope is finalized; it does not wait for the frontend compiler or final package extraction.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Citation catalogs/source indexes must be portable build artifacts; installed hosts cannot depend on a repository papers/ directory (#90/#224). Define backend serialization for nested constant mappings/arrays without changing their CEL shapes (#251), and name the checked expression representation actually consumed by #227/#241. Discovery selects dependency identity/version once; URL joining is not package dependency resolution. @native_matrix@ owns all-model backend conformance beyond #89.
