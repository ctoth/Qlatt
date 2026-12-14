## Goal
Define reusable graph composition in Bacon, using concrete Qlatt source and tract replacement cases to establish the smallest sufficient generic contract. Bacon is an owned dependency we can improve; a Qlatt prototype must not become a permanent parallel graph system.

Consumer proof: https://github.com/ctoth/Qlatt/issues/253. Portable resources/artifacts: https://github.com/ctoth/Qlatt/issues/248. Structural checker prerequisite: #7.

## Current boundary
Bacon has flat graphs, registry primitives and endpoint references. External graph inputs/outputs are positional lists, not named component interfaces. Registry layering exists in the CLI but is not a reusable library operation. Qlatt independently expands graph macros and carries duplicate graph types.

## Deliverable and acceptance
- Produce a concrete, reviewed graph-composition contract using both an excitation replacement and an actual tract-topology replacement from Qlatt #253. Include valid and invalid executable/prototype fixtures, not only a prose vocabulary.
- Specify named external interfaces, private-node closure, audio versus parameter endpoints, direction/count checking, nested composition and interface compatibility. Use explicit edges and existing summation behavior; introduce buses only if these examples demonstrate a need.
- Specify deterministic flattening, collision-free identities that satisfy Bacon's identifier grammar, source mappings, resource-resolution inputs, and recursion-cycle diagnostics. Keep logical source/state identity distinct from generated names.
- Define one library registry-layering operation used by the CLI and composition path, preserving documented whole-primitive replacement order. Identify and remove duplicated consumer graph types only through a checked compatibility migration.
- Preserve the graph/registry scope: Qlatt owns CEL, linguistic/model capabilities, private semantic definitions, semantic export/import mappings and historical citations. Bacon exposes the structural interface against which the consumer checks those contracts.
- Keep DSP feedback policy distinct from composition/reference recursion. Record what execution capability an expanded feedback graph requires; do not impose an unexplained all-cycle ban.
- Include compatibility/versioning and migration examples for existing flat graphs. Flattening a graph without composition must preserve behavior and endpoint identity.
- Record a final decision table and bounded implementation slices with schema/library/CLI tests. Resolve material format choices before those implementation issues are filed; this issue closes with a settled contract and demonstrated fixtures, not unresolved alternatives.

This is a bounded design/prototype issue. It explicitly permits improving Bacon rather than encoding generic composition permanently in Qlatt metadata. It does not preselect a module/slot syntax, dynamic plugin mechanism, package manager or expression language.
