import fs from "node:fs";

const [beforePath, afterPath, outputPath, ciStatus = "CI is running on 44b0ff2e."] = process.argv.slice(2);
const before = JSON.parse(fs.readFileSync(beforePath, "utf8"));
const after = JSON.parse(fs.readFileSync(afterPath, "utf8"));
const rounded = (value) => value.toFixed(1);
const pair = (distribution) => `${rounded(distribution.p50Ms)} / ${rounded(distribution.p95Ms)}`;
const rows = [
  `| Startup to hello | ${pair(before.startup)} | ${pair(after.startup)} |`,
  `| First OK. request | ${pair(before.coldOK)} | ${pair(after.coldOK)} |`,
  ...after.warm.map((row, i) => `| ${row.phrase} | ${pair(before.warm[i].elapsed)} | ${pair(row.elapsed)} |`),
];
const stages = Object.keys(after.warm[0].stages).map((stage) =>
  `| ${stage} | ${after.warm.map((row) => rounded(row.stages[stage].p50Ms)).join(" | ")} |`);
const conciseReport = (report) => ({
  ...report,
  trials: report.trials.map(({ startupMs, cold, warm }) => ({ startupMs, cold, warm })),
});
const body = `Retain experiment configuration, transformed worklet sources, and WASM bytes across speech requests. Freeze the cached configuration template and give each runtime a private copy: formant-bank expansion mutates graph nodes and realize rules. Contexts, interpreters, diagnostics, parameters, and seeded processor state remain isolated per request. Failed initialization can be retried; shutdown disposes resources after queued work completes. Restarting the owner invalidates the configuration snapshot.

Closes #236

This completes safe asset reuse and measurement. It does not meet the 150/400 ms responsiveness targets or establish a substantial end-to-end speedup. Persistent offline sessions and the remaining latency work are tracked in #260. Backend relocation and prepared-data/macro ownership remain with #79, #251, and #252.

Replace the timing-order CI assertion with deterministic coverage: concurrent A/B and A replay produce the same audio hashes and tracks as fresh renders, changed options and failed requests do not contaminate protocol replay, and tests cover immutable templates, key separation, initialization sharing, failure recovery, owner replacement, and disposal.

The benchmark reports startup and first-request distributions across ${after.processes} independent server processes and ${after.rounds} warm trials per phrase per process (${after.warm[0].elapsed.count} observations per phrase). It preserves raw elapsed observations and adds opt-in runtime stage timing on stderr without changing the speech protocol. The small-sample percentiles describe this run, not a latency guarantee.

Back-to-back measurements on the same Windows machine: baseline ad9c73d5 and candidate 44b0ff2e, with the same benchmark script and tracked worklets. Values below are p50 / p95 in milliseconds.

| Measurement | Before | After |
| --- | ---: | ---: |
${rows.join("\n")}

Warm runtime breakdown, p50 milliseconds. The runtime.* rows are components of runtimeTotal, not additional costs. Worklet registration includes worker startup; the current host does not expose separate startup timing.

| Stage | OK. | Hello world. | 44-character sentence |
| --- | ---: | ---: | ---: |
${stages.join("\n")}

The fitted fixed cost changed from ${rounded(before.fittedEstimate.fixedMs)} to ${rounded(after.fittedEstimate.fixedMs)} ms. This is a descriptive regression across three phrases, not a direct measurement of fixed work; measured stage values are reported separately.

Validation:

- TDD: nested mutation and shared-template assertions failed before isolation; freezing exposed mutating formant-bank expansion; private per-request copies pass the real-render regressions. Distribution summaries have deterministic numeric fixtures.
- Focused suite: 6 files / 12 tests passed, including the protocol, resource lifetime, real render isolation, WASM buffer independence, timing summaries, and existing node schedule test.
- npm run typecheck; npm run check (one pre-existing warning); git diff --check.
- ${ciStatus}
- Benchmark: node --loader ts-node/esm/transpile-only --experimental-specifier-resolution=node scripts/measure-speak-latency.ts --rounds=5 --processes=3. Run from each checkout, using the candidate script for both. The old server has no stage instrumentation, so its stages are empty.

<details>
<summary>Before: benchmark distributions and raw elapsed observations</summary>

\`\`\`json
${JSON.stringify(conciseReport(before), null, 2)}
\`\`\`

</details>

<details>
<summary>After: benchmark distributions and raw elapsed observations</summary>

\`\`\`json
${JSON.stringify(conciseReport(after), null, 2)}
\`\`\`

</details>

Individual per-render stage records are omitted from these excerpts; their distributions are included. The script also emits those individual records for reproduction.
`;
fs.writeFileSync(outputPath, body);
console.log(`${body.length} characters written to ${outputPath}`);
