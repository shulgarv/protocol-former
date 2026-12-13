/** Unweighted hop counts; unreachable nodes have no entry. */
export function shortestDistances(
  adjacency: ReadonlyMap<string, readonly string[]>,
  startNodeId: string,
): { distances: ReadonlyMap<string, number>; maxDistance: number } {
  const distances = new Map([[startNodeId, 0]]);
  let maxDistance = 0;
  // Map iteration visits newly added keys in insertion order, acting as a BFS queue.
  for (const [current, distance] of distances) {
    for (const next of adjacency.get(current) ?? []) {
      if (distances.has(next)) continue;
      distances.set(next, distance + 1);
      maxDistance = Math.max(maxDistance, distance + 1);
    }
  }
  return { distances, maxDistance };
}
