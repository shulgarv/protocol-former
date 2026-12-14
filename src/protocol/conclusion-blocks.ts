export interface ConclusionBlock {
  title: string;
  items: string[];
}

function presetItems(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string').map(item => item.trim()).filter(Boolean);
}

/** An unlabelled single block is the original V1 preset. Never mutate the source document. */
export function readConclusionBlocks(doc: { conclusionDraftBlocks?: unknown; conclusionDraftItems?: unknown }): ConclusionBlock[] {
  const blocks: ConclusionBlock[] = [];
  if (Array.isArray(doc.conclusionDraftBlocks)) {
    for (const raw of doc.conclusionDraftBlocks as unknown[]) {
      if (!raw || typeof raw !== 'object' || !('items' in raw) || !Array.isArray(raw.items)) continue;
      const title = 'title' in raw && typeof raw.title === 'string' ? raw.title.trim() : '';
      blocks.push({ title, items: presetItems(raw.items) });
    }
  }
  return blocks.length ? blocks : [{ title: '', items: presetItems(doc.conclusionDraftItems) }];
}

export function conclusionPresetFields(blocks: ConclusionBlock[]) {
  const single = blocks.length === 1 && !blocks[0]!.title.trim() ? blocks[0] : undefined;
  return {
    conclusionDraftItems: single?.items.length ? single.items : undefined,
    conclusionDraftBlocks: single || !blocks.length ? undefined : blocks,
  };
}

/** The same projection defines the insertion snapshot and close protection. */
export function formatConclusion(blocks: ConclusionBlock[]): string {
  return blocks.map(block => {
    const items = block.items.filter(item => item.trim());
    if (!items.length) return '';
    const title = block.title.trim();
    return title ? [title, ...items].join('\n') : items.join('\n');
  }).filter(Boolean).join('\n\n');
}
