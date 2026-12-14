## Problem
`private: true` with no `exports` means there is no boundary to split along, and nothing enforces which packages may depend on which. Sibling-repo dependencies (`../cel2js` in `vite.config.ts`, `../bacon` for schema validation) are undeclared. The `node-web-audio-api` dependency is pinned to a personal fork tarball URL, a single point of failure for every headless render and CI run.

## Evidence
- `package.json` (no `exports`, `files`, `bin`, `workspaces`); `vite.config.ts` `server.fs.allow`
- `docs/host-contract.md` section 1 references `../bacon`
- `package.json` `node-web-audio-api` pinned to `codeload.github.com/ctoth/node-web-audio-api/tar.gz/4d1fa9f`

## Acceptance criteria
- A short design doc (`docs/packaging.md`) records the placement rule and package list decided in #74 (core owns mechanism, packages own data, core imports nothing under `public/`) and the dependency direction: packages -> core; backend-only packages -> `qlatt-english` frontend package; core -> nothing.
- A dependency-direction check fails in CI on a violation.
- Sibling-repo dependencies declared in `package.json` or removed; the fork tarball replaced by a published version or vendored.
- Do this last; it is meaningless until #76-#79, #81, #140-#141 land.

Effort: M.




## Cross-epic reconciliation (2026-09-08)

Final extraction additionally requires #248's portable contract and the relevant ownership dispositions from #249. It does not require implementing all proposed languages or completing #241.

Record package-to-package direction separately from third-party dependencies: 'core depends on nothing' means no synthesizer/language data package dependency, not a ban on the CEL/schema/runtime libraries used by core. Preserve one shared Rust DSP workspace; browser worklets/WASM and native rlibs are host build products of shared mechanisms, not duplicated implementations in voice packages.

Use #74's complete seven-package inventory. Package conformance must exercise installed/relocated resources, not just monorepo-relative imports. #248 owns the cross-host examples; this issue owns distribution and dependency enforcement.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Current fork pin is ce3ed1d487a9c2ad4d3090119c208f386a3123f0, not the old abbreviated hash. A Vite server.fs.allow entry is permission, not proof of an active sibling import: establish reachability before declaring a dependency. Preserve required fork behavior until the published/vendored replacement passes actual node-runtime conformance; a package-version substitution alone is not evidence. #86 owns those fixtures. The layout decision must also account for the new shared backend preparation and source/resource tables from #248/#251/#252.
