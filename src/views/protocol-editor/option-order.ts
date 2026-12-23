// Order on-disk outgoing-edge items by the question's `fields.optionOrder`.
// Mirrors `orderedOutgoingEdges` (src/graph/edge-order.ts) but operates on a
// generic `{ id }` item list (the editor works with on-disk records, not the
// runtime ProtocolGraph). Listed ids emit in order (stale + duplicates dropped);
// unlisted items append at the end in original order; absent `optionOrder`
// returns items unchanged (fallback). Stale ids are dropped here so the chip
// list shows only currently-outgoing edges (FR-3/FR-9); the on-disk field is
// rebuilt from the chip draft on save.
export function orderItemsByOptionOrder<T extends { id: string }>(items: T[], optionOrder: string[] | undefined): T[] {
  if (optionOrder === undefined) return items;
  const byId = new Map<string, T>();
  for (const item of items) byId.set(item.id, item);
  const ordered: T[] = [];
  const seen = new Set<string>();
  for (const id of optionOrder) {
    if (typeof id !== 'string') continue;
    const item = byId.get(id);
    if (item === undefined || seen.has(id)) continue;
    seen.add(id);
    ordered.push(item);
  }
  for (const item of items) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    ordered.push(item);
  }
  return ordered;
}
