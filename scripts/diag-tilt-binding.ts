// Diagnostic: does the dectalk-english runtime actually instantiate the
// tiltFilter node, expose its `tilt` AudioParam, and register TL -> tiltFilter.tilt
// in the binding map? Decides whether tilt-a's wiring is effective at render time.
// Reusable script (AGENTS.md Principle 4), not a node -e one-liner.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { selectRenderBackend } from "./rendering/select-backend.ts";
import type { RenderRequest } from "../src/rendering/types.ts";

const scriptPath = fileURLToPath(import.meta.url);
const repoRoot = path.resolve(path.dirname(scriptPath), "..");

// Build the runtime the same way render-phrase does, then introspect it.
// We reach the runtime via the node backend's exported helper if available;
// otherwise fall back to constructing the experiment config + runtime directly.
import { loadExperimentConfig } from "../src/experiments/load-experiment-config.ts";

async function main() {
  const experimentId = "dectalk-english";
  const cfg = await loadExperimentConfig(experimentId, {
    basePathPrefix: path.join(repoRoot, "public", "experiments"),
  });
  const graph = cfg.graph as { nodes: Record<string, { type?: string; params?: Record<string, unknown> }>; connections?: unknown[] };
  const reg = cfg.registry as { primitives?: Record<string, unknown> } | undefined;

  console.log("experiment:", experimentId);
  console.log("registry has tilt-filter primitive:",
    !!(reg && reg.primitives && (reg.primitives as Record<string, unknown>)["tilt-filter"]));

  const tf = graph.nodes["tiltFilter"];
  console.log("graph has tiltFilter node:", !!tf, tf ? `(type=${tf.type})` : "");
  console.log("tiltFilter.params:", tf ? JSON.stringify(tf.params) : "(none)");

  // binding map: scan all node params for bind: TL
  const tlBinds: string[] = [];
  for (const [nodeId, nodeDef] of Object.entries(graph.nodes)) {
    const params = nodeDef.params ?? {};
    for (const [pName, pSpec] of Object.entries(params)) {
      if (pSpec && typeof pSpec === "object" && "bind" in (pSpec as Record<string, unknown>) &&
          (pSpec as { bind: string }).bind === "TL") {
        tlBinds.push(`${nodeId}.${pName}`);
      }
    }
  }
  console.log("nodes binding TL:", tlBinds.join(", ") || "(NONE)");

  // Inspect the compiled worklet's parameterDescriptors for the tilt param name.
  console.log("\n-- worklet param descriptor check --");
  const wpath = path.join(repoRoot, "public", "worklets", "tilt-filter-processor.js");
  const src = (await import("node:fs")).readFileSync(wpath, "utf8");
  const m = src.match(/parameterDescriptors[\s\S]{0,400}/);
  console.log("tilt-filter-processor.js parameterDescriptors snippet:\n", m ? m[0].slice(0, 400) : "(not found)");
}

main().catch((e) => { console.error("DIAG ERROR:", e); process.exit(1); });
