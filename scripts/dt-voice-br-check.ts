// dt-voice-br: verify per-voice breathiness is stamped onto frames and reaches
// the KLGLOTT88 aturb path. Build + render the dectalk track per voice and report
// the frame breathiness value plus a rendered aperiodicity/noise proxy.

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

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sampleRate = 22050;
const leadTime = 0.05;
const tailTime = 0.2;
const baseSeed = 20260214;

type Frame = { time: number; params: Record<string, number> };

async function render(track: Frame[]): Promise<Float32Array> {
  const totalTime = (track.length ? track[track.length - 1].time : 0) + leadTime + tailTime;
  const length = Math.max(1, Math.ceil(totalTime * sampleRate));
  const ctx = new OfflineAudioContext(1, length, sampleRate);
  const config = await loadExperimentConfig("dectalk-english");
  const assetLoader = await createNodeRuntimeAssetLoader(path.join(repoRoot, "public", "worklets"));
  const overrides: Record<string, Record<string, unknown>> = {};
  for (const [nodeId, nodeDef] of Object.entries(
    (config.graph as { nodes: Record<string, { type: string }> }).nodes,
  )) {
    if (nodeDef.type === "noise-source") {
      const bytes = createHash("sha256").update(`${baseSeed}:${nodeId}`).digest();
      overrides[nodeId] = { seed: bytes.readUInt32LE(0) || 1 };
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

// Harmonic-to-noise proxy: render twice with different noise seeds; the part that
// varies between renders is aperiodic (breathiness/turbulence). Higher variance =
// more breath. Here we instead use a simple spectral-flatness-ish proxy: ratio of
// short-frame energy variance (rough). Simpler + robust: rms of the residual after
// a 1-sample comb (period-agnostic high-freq noise proxy already used elsewhere).
function noiseProxy(x: Float32Array): number {
  let hp = 0;
  let e = 0;
  for (let i = 1; i < x.length; i += 1) {
    const d = x[i] - x[i - 1];
    hp += d * d;
    e += x[i] * x[i];
  }
  return e > 0 ? hp / e : 0;
}

async function main() {
  const writeWavs = process.argv.includes("--wav");
  const outDir = path.join(repoRoot, "test", "tmp");
  if (writeWavs) fs.mkdirSync(outDir, { recursive: true });
  for (const speaker of ["paul", "betty", "harry", "kit", "wendy"]) {
    const { track } = textToKlattTrackDetailed("hello world", undefined, 30, {
      frontendId: "dectalk-english",
      speaker,
    });
    const t = track as unknown as Frame[];
    const br = new Set<number>();
    for (const f of t) if (f.params.breathiness != null) br.add(f.params.breathiness);
    const samples = await render(t);
    let peak = 0;
    let rms = 0;
    for (const v of samples) {
      const a = Math.abs(v);
      if (a > peak) peak = a;
      rms += v * v;
    }
    rms = Math.sqrt(rms / samples.length);
    console.log(
      `${speaker.padEnd(7)} breathiness={${[...br].join(",")}} ` +
        `peak=${peak.toFixed(4)} rms=${rms.toFixed(5)} noiseProxy=${noiseProxy(samples).toFixed(4)}`,
    );
    if (writeWavs) {
      const wavPath = path.join(outDir, `dt-voice-${speaker}.wav`);
      writeWav(wavPath, samples, sampleRate);
      console.log(`  wav -> ${wavPath}`);
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
