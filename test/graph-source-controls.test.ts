import path from "node:path";
import { AudioWorkletNode as NodeAudioWorkletNode, OfflineAudioContext } from "node-web-audio-api";
import { expect, it } from "vitest";
import { createDiagnostics } from "../src/diagnostics";
import { loadExperimentConfig } from "../src/experiments/load-experiment-config";
import { createKlattInterpreter, type KlattFrame } from "../src/klatt-interpreter";
import { createKlattRuntime } from "../src/klatt-runtime";
import { createNodeRuntimeAssetLoader } from "../src/runtime-assets/node-loader";
import { textToKlattTrack } from "../src/tts-frontend";

const rate = 44100;
async function tap(id: string, node: string, track: KlattFrame[]) {
  const config = structuredClone(await loadExperimentConfig(id));
  const assetLoader = await createNodeRuntimeAssetLoader(
    path.join(process.cwd(), "public", "worklets"),
  );
  try {
    const ctx = new OfflineAudioContext(1, Math.ceil(rate * track.at(-1)!.time), rate);
    const audioContext = ctx as unknown as AudioContext;
    const runtime = await createKlattRuntime({
      audioContext,
      config,
      assetLoader,
      diagnostics: createDiagnostics(),
      audioWorkletNodeCtor: NodeAudioWorkletNode as unknown as typeof AudioWorkletNode,
    });
    try {
      runtime.getNode(node)!.connect(audioContext.destination);
      const interpreter = createKlattInterpreter({
        audioContext,
        runtime,
        semantics: config.semantics,
        bindingMap: runtime.getBindingMap(),
      });
      interpreter.scheduleTrack(track, 0);
      return (await ctx.startRendering()).getChannelData(0);
    } finally {
      runtime.disconnect();
    }
  } finally {
    await assetLoader.dispose?.();
  }
}

it.each(["klatt80-baseline", "qlatt-beauty", "stevens91", "steinecke95", "dectalk-english"])(
  "%s triggers once at the P release in pat",
  async (id) => {
    const track = textToKlattTrack("pat fan", 110);
    const release = track.find((f) => f.params.AF >= 49)!;
    expect(release.phoneme).toMatch(/^P/);
    const samples = await tap(id, "afEdgeDetector", track);
    const start = Math.round(release.time * rate);
    expect(samples.slice(0, start + 2).filter((v) => v > 0).length).toBe(1);
    expect(samples.slice(start - 1, start + 2)).toContain(1);
  },
  30000,
);

it.each(["stevens91", "dectalk-english"])(
  "%s detects a 49 dB aspiration step and ignores a 48 dB step",
  async (id) => {
    // Klatt 1980 PLSTEP threshold, with a return to baseline between edges.
    const track = [0, 48, 0, 49, 0].map((AH, i) => ({ time: i * 0.02, params: { AH } }));
    const samples = await tap(id, "ahEdgeDetector", track);
    expect(samples.filter((v) => v > 0).length).toBe(1);
    expect(samples.indexOf(1)).toBeCloseTo(0.06 * rate, 0);
  },
  30000,
);

function sustained(AV: number, RdPhraseOffset: number) {
  return [0, 0.2].map((time) => ({
    time,
    params: {
      F0: 150,
      AV,
      GO: 47,
      Rd: 1,
      RdPhraseOffset,
      flutter: 0,
      jitter: 0,
      shimmer: 0,
      AH: 0,
      brilliance: 1,
    },
  }));
}
it("the phrase Rd offset changes the LF waveform", async () => {
  const flat = await tap("qlatt-beauty", "lfSource", sustained(60, 0));
  const offset = await tap("qlatt-beauty", "lfSource", sustained(60, 0.5));
  expect(flat.some((v) => v !== 0)).toBe(true);
  expect(offset.some((v, i) => v !== flat[i])).toBe(true);
}, 30000);
it("the air shelf follows a 10 dB voice change once", async () => {
  const level = async (av: number) => {
    const samples = await tap("qlatt-beauty", "hfAirSum", sustained(av, 0));
    return Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
  };
  const loud = await level(60);
  expect(loud).toBeGreaterThan(0);
  expect(20 * Math.log10(loud / (await level(50)))).toBeCloseTo(10, 0);
}, 30000);
