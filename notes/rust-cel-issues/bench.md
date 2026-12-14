## Problem
The #85 spike establishes compatibility work, not speed. A native implementation must not be called faster or switched into a host based on parser microbenchmarks while startup, cache population or complete utterance costs dominate.

## Decision and scope
- Add a reusable benchmark harness for TypeScript and Rust using the same experiments, input corpus, sample rates and output-validation fixtures.
- Report cold process startup, document/checked-artifact load, expression preparation, warm cached semantics, complete frontend execution and native track-to-audio rendering separately.
- Measure compile/cache/runtime cost, memory and utterance latency distributions in release builds. Record hardware, toolchains, exact commits, corpus sizes, sample counts and raw measurements.
- This issue records the adoption assessment. It does not invent a universal latency target, claim an unmeasured speedup, or automatically switch existing browser/Node/NVDA hosts.

## Acceptance
- Required parity suites from #238, #241 and #89 pass on the exact measured candidate before comparing performance.
- A checked-in script runs warmup plus repeated trials, reports distributions and retains raw samples. Startup and warm execution are not averaged together.
- Results compare equivalent work and verify outputs; no benchmark deletes diagnostics/provenance from only one implementation.
- A report states where Rust improves/regresses, the observed limits, and whether a separate production integration change is justified. Integration remains an explicitly scoped follow-up.
- Timing variability does not make functional CI flaky: correctness is required in CI; benchmark data is reported rather than asserted against wall-clock thresholds.

Parent #83. Depends on #238, #241 and #89. Existing speak-server latency #236 remains independent and should not wait for this native work.

Effort: M.
