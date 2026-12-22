/** Opt-in real Chrome integration test. Run with the repository's ts-node loader. */
import assert from "node:assert/strict";
import { browserRenderOptions } from "../src/rendering/backends/browser-runtime.ts";
import { createNodeRuntimeBackend } from "../src/rendering/backends/node-runtime.ts";
import {
  type BrowserRenderDiagnostic,
  openBrowserSession,
} from "../src/rendering/browser-session.ts";
import type { RenderRequest } from "../src/rendering/types.ts";

const request: RenderRequest = {
  repoRoot: process.cwd(),
  phrase: "Fish ☃.",
  frontendId: "qlatt-english",
  experimentId: "klatt80-baseline",
  engine: "runtime",
  sampleRate: 22050,
  leadTime: 0.02,
  tailTime: 0.05,
  includeTrack: false,
  noiseSeed: 87,
  persistWav: true,
  allowBrowserRender: true,
  renderHost: "node",
};
const node = await createNodeRuntimeBackend().render(request);
const session = await openBrowserSession({ repoRoot: request.repoRoot, engine: "runtime" });
function warnings(entries: BrowserRenderDiagnostic[] = []) {
  return entries
    .filter((entry) => entry.level === "warn")
    .map(({ code, message }) => ({ code, message }));
}
try {
  const options = browserRenderOptions(request);
  const first = await session.render(options);
  const replay = await session.render(options);
  const other = await session.render({ ...options, noiseSeed: 91 });
  const expected = warnings(node.diagnostics as BrowserRenderDiagnostic[]);
  assert(expected.some((w) => w.code === "NORMALIZATION_UNSUPPORTED_CHARACTER"));
  const samples = Buffer.from(new Float32Array(first.samples).buffer);
  const same = samples.equals(Buffer.from(new Float32Array(replay.samples).buffer));
  const different = !samples.equals(Buffer.from(new Float32Array(other.samples).buffer));
  console.log(session.browserVersion, {
    same,
    different,
    expected,
    actual: warnings(first.diagnostics),
  });
  assert(same && different);
  assert.deepEqual(warnings(first.diagnostics), expected);
} finally {
  await session.close();
}
