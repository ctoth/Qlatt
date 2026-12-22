/** Preserve the Node renderer's SHA-256 seed mapping in both offline hosts. */
export async function buildWorkletProcessorOptionsByNodeId(
  graph: { nodes: Record<string, { type: string }> },
  baseSeed: number | undefined,
): Promise<Record<string, Record<string, unknown>>> {
  if (baseSeed === undefined || !Number.isFinite(baseSeed)) return {};
  const overrides: Record<string, Record<string, unknown>> = {};
  for (const [nodeId, nodeDef] of Object.entries(graph.nodes)) {
    if (nodeDef.type !== "noise-source" && nodeDef.type !== "frication-source") continue;
    const bytes = new TextEncoder().encode(`${Math.trunc(baseSeed)}:${nodeId}`);
    const hash = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    overrides[nodeId] = { seed: new DataView(hash).getUint32(0, true) || 1 };
  }
  return overrides;
}
