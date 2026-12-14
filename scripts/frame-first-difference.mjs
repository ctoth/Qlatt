import { createServer } from "vite";

// Bounded #243 diagnosis: inspect original Segment writes, not Frame synthesis writes.
const root = process.argv[2];
if (!root) throw new Error("Usage: node scripts/frame-first-difference.mjs WORKTREE");
const server = await createServer({ root, server: { middlewareMode: true } });
try {
  const { preloadBundledRulepackSpec } = await server.ssrLoadModule(
    "/src/declarative-frontend/rule-pack.ts",
  );
  const { textToKlattTrackDetailed } = await server.ssrLoadModule("/src/tts-frontend.ts");
  await preloadBundledRulepackSpec("qlatt-english");
  const result = textToKlattTrackDetailed("The quick brown fox jumps over the lazy dog.", 110, 30, {
    frontendId: "qlatt-english",
    captureTooling: true,
  });
  const rows = result.utterance
    .relation("Segment")
    .listItems()
    .map((item) => ({
      phone: item.get("phoneme"),
      word: item.get("word"),
      duration: item.writes("duration").map(({ value, ruleId, tag }) => ({ value, ruleId, tag })),
      effort: item.writes("effort").map(({ value, ruleId, tag }) => ({ value, ruleId, tag })),
      clusterPosition: item.get("cluster_position"),
      syllablePhones: item
        .node("SylStructure")
        ?.parent?.daughters.map((node) => node.item.get("phoneme")),
    }));
  console.log(JSON.stringify({ root, firstFrameEffort: result.track[1].params.effort }));
  for (const row of rows) {
    if (["N:brown", "V:over", "Z:lazy"].includes(`${row.phone}:${row.word}`)) {
      console.log(JSON.stringify(row));
    }
  }
} finally {
  await server.close();
}
