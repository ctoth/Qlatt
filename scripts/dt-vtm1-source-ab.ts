// dt-vtm1 A/B probe: render the dectalk-english track with the glottal source
// forced to sourceMode 0 (impulse-train) vs sourceMode 3 (KLGLOTT88 oversampled
// crate), and report peak / RMS / brightness so the level + spectral difference
// can be measured headlessly before Q's browser listen.
//
// Renders through the dectalk-english EXPERIMENT graph (not the default
// klatt80-baseline — that mismatch was the prior "0 samples" symptom).
//
// Usage: npx ts-node --esm scripts/dt-vtm1-source-ab.ts "hello world"

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AudioWorkletNode as NodeAudioWorkletNode, OfflineAudioContext } from "node-web-audio-api";
import { loadExperimentConfig } from "../src/experiments/load-experiment-config.ts";
import { createKlattInterpreter } from "../src/klatt-interpreter.ts";
import { createKlattRuntime } from "../src/klatt-runtime.ts";
import { writeWav } from "../src/rendering/write-wav.ts";
import { createNodeRuntimeAssetLoader } from "../src/runtime-assets/node-loader.ts";
import { textToKlattTrackDetailed } from "../src/tts-frontend.ts";

const phrase = process.argv[2] ?? "hello world";
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sampleRate = 22050;
const leadTime = 0.05;
const tailTime = 0.2;
const baseSeed = 20260214;

function deriveNodeNoiseSeed(seed: number, nodeId: string): number {
  const bytes = createHash("sha256")
    .update(`${Math.trunc(seed)}:${nodeId}`)
    .digest();
  return bytes.readUInt32LE(0) || 1;
}

type Frame = { time: number; params: Record<string, number> };

async function render(track: Frame[], experimentId: string): Promise<Float32Array> {
  const totalTime = (track.length ? track[track.length - 1].time : 0) + leadTime + tailTime;
  const length = Math.max(1, Math.ceil(totalTime * sampleRate));
  const ctx = new OfflineAudioContext(1, length, sampleRate);
  const config = await loadExperimentConfig(experimentId);
  const assetLoader = await createNodeRuntimeAssetLoader(path.join(repoRoot, "public", "worklets"));
  const overrides: Record<string, Record<string, unknown>> = {};
  for (const [nodeId, nodeDef] of Object.entries(
    (config.graph as { nodes: Record<string, { type: string }> }).nodes,
  )) {
    if (nodeDef.type === "noise-source") {
      overrides[nodeId] = { seed: deriveNodeNoiseSeed(baseSeed, nodeId) };
    }
  }
  const runtime = await createKlattRuntime({
    audioContext: ctx as unknown as AudioContext,
    graph: config.graph,
    semantics: config.semantics,
    registry: config.registry,
    assetLoader,
    audioWorkletNodeCtor: NodeAudioWorkletNode as unknown as typeof AudioWorkletNode,
    workletProcessorOptionsByNodeId: overrides,
  });
  runtime.connectToDestination();
  const interpreter = createKlattInterpreter({
    audioContext: ctx as unknown as AudioContext,
    runtime,
    semantics: config.semantics,
    bindingMap: runtime.getBindingMap(),
  });
  interpreter.scheduleTrack(track as never, leadTime);
  const buffer = await ctx.startRendering();
  const channel = new Float32Array(buffer.length);
  buffer.copyFromChannel(channel, 0);
  runtime.disconnect();
  await assetLoader.dispose?.();
  return channel;
}

function cloneWithSourceMode(track: Frame[], mode: number): Frame[] {
  return track.map((f) => ({
    time: f.time,
    params: { ...f.params, sourceMode: mode },
  }));
}

function stats(x: Float32Array): { peak: number; rms: number; brightness: number } {
  let peak = 0;
  let rms = 0;
  let hp = 0;
  for (let i = 0; i < x.length; i += 1) {
    const v = x[i];
    const a = Math.abs(v);
    if (a > peak) peak = a;
    rms += v * v;
    if (i > 0) {
      const d = v - x[i - 1]; // first difference = crude high-pass / brightness proxy
      hp += d * d;
    }
  }
  rms = x.length ? Math.sqrt(rms / x.length) : 0;
  hp = x.length ? Math.sqrt(hp / x.length) : 0;
  return { peak, rms, brightness: rms > 0 ? hp / rms : 0 };
}

async function main() {
  const frontend = textToKlattTrackDetailed(phrase, undefined, 30, {
    frontendId: "dectalk-english",
  });
  const track = frontend.track as unknown as Frame[];
  const dist: Record<string, number> = {};
  for (const f of track) {
    const k = String(f.params.sourceMode);
    dist[k] = (dist[k] ?? 0) + 1;
  }
  console.log(
    `phrase="${phrase}" frames=${track.length} sourceMode distribution=${JSON.stringify(dist)}`,
  );

  const writeWavs = process.argv.includes("--wav");
  const outDir = path.join(repoRoot, "test", "tmp");
  if (writeWavs) fs.mkdirSync(outDir, { recursive: true });
  for (const mode of [0, 3]) {
    const t = cloneWithSourceMode(track, mode);
    const samples = await render(t, "dectalk-english");
    const s = stats(samples);
    const nonzero = samples.reduce((n, v) => (v !== 0 ? n + 1 : n), 0);
    console.log(
      `sourceMode=${mode}: peak=${s.peak.toFixed(4)} rms=${s.rms.toFixed(5)} ` +
        `brightness=${s.brightness.toFixed(4)} nonzeroSamples=${nonzero}/${samples.length}`,
    );
    if (writeWavs) {
      const label = mode === 0 ? "impulse" : "klglott88";
      const wavPath = path.join(outDir, `dt-vtm1-source-${mode}-${label}.wav`);
      writeWav(wavPath, samples, sampleRate);
      console.log(`  wav -> ${wavPath}`);
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
