import { expect, it } from "vitest";
import { nodeRuntimeBackend } from "../src/rendering/backends/node-runtime";

const sampleRate = 44100;
const leadTime = 0.05;
// Before the first frame the graph holds the steinecke95 semantics defaults
// (sourceMode 3, subglottalPressure 8), so the folds already oscillate in the
// lead. The first frame's pressure is k-rate and lands on the next 128-sample
// render quantum (docs/host-contract.md section 6) while the a-rate gains open
// at the frame's own sample; the folds' output in between rings through the
// tract. Pressure removal is measured after that: from the first quantum
// boundary after the first frame, plus 30 ms for the tract to ring down
// (engineering estimate; measured on web-audio-api 1.8.0: zero-pressure RMS
// 2.0e-3 from the boundary, 4.3e-4 10 ms later, 1.7e-5 30 ms later).
const firstQuantumAfterLead = Math.ceil((leadTime * sampleRate) / 128) * 128;
const measuredFrom = firstQuantumAfterLead + Math.round(0.03 * sampleRate);

function rmsFrom(samples: number[], from: number): number {
  let energy = 0;
  for (let i = from; i < samples.length; i += 1) energy += samples[i] * samples[i];
  return Math.sqrt(energy / (samples.length - from));
}

it("renders mode 3 through the experiment graph and responds to pressure removal", async () => {
  const rms: number[] = [];
  for (const subglottalPressure of [8, 0]) {
    const render = await nodeRuntimeBackend.render({
      repoRoot: process.cwd(),
      frontendId: "qlatt-english",
      experimentId: "steinecke95",
      engine: "runtime",
      phrase: "We owe you.",
      rate: 1,
      transitionMs: 30,
      sampleRate,
      leadTime,
      tailTime: 0.2,
      noiseSeed: 58,
      includeTrack: false,
      persistWav: false,
      allowBrowserRender: false,
      renderHost: "node",
      nodeParameterOverrides: { sourceMode: 3, subglottalPressure, AH: 0, AF: 0, AVS: 0 },
    });
    expect(render.samples.every(Number.isFinite)).toBe(true);
    expect(render.metrics.peak).toBeLessThan(1);
    rms.push(rmsFrom(render.samples, measuredFrom));
  }
  expect(rms[0]).toBeGreaterThan(1e-5);
  expect(rms[1]).toBeLessThan(rms[0] * 0.01);
}, 60000);
