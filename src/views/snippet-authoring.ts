import { StateEffect, StateField, type EditorState, type TransactionSpec } from '@codemirror/state';
import { history, invertedEffects, isolateHistory } from '@codemirror/commands';
import { slugifyLabel, tokenizeMdTemplate, type SnippetPlaceholder } from '../snippets/snippet-model';

// Keep definitions in editor history, not in the visible text. A cut field can
// be pasted back, but its question disappears when the last occurrence goes.
const defineFields = StateEffect.define<SnippetPlaceholder[]>();
export const definitions = StateField.define<SnippetPlaceholder[]>({
  create: () => [],
  update(previous, tr) {
    for (const effect of tr.effects) if (effect.is(defineFields)) return effect.value;
    return previous;
  },
});

// A hand-authored file may declare questions outside the body. Preserve
// those on round-trip instead of treating them as deletions by the user.
const detached = StateField.define<ReadonlySet<string>>({
  create(state) {
    const ids = new Set(state.field(definitions).map(field => field.id));
    for (const part of tokenizeMdTemplate(state.doc.toString())) {
      if (part.kind === 'placeholder') ids.delete(part.id);
    }
    return ids;
  },
  update: previous => previous,
});

export function authoringHistory(initial: SnippetPlaceholder[]) {
  return [
    definitions.init(() => initial), detached, history(),
    invertedEffects.of(tr => tr.effects.some(effect => effect.is(defineFields))
      ? [defineFields.of(tr.startState.field(definitions))] : []),
  ];
}

export interface FieldRange {
  from: number;
  to: number;
  field?: SnippetPlaceholder;
}

export function readTemplate(state: EditorState) {
  const template = state.doc.toString();
  const catalog = state.field(definitions);
  const byId = new Map(catalog.map(field => [field.id, field]));
  const used = new Set(state.field(detached));
  const ranges: FieldRange[] = [];
  let offset = 0;
  for (const part of tokenizeMdTemplate(template)) {
    const from = offset;
    offset += part.text.length;
    if (part.kind !== 'placeholder') continue;
    used.add(part.id);
    ranges.push({ from, to: offset, field: byId.get(part.id) });
  }
  return { template, ranges, placeholders: catalog.filter(field => used.has(field.id)) };
}

export function fieldCaption(field: SnippetPlaceholder): string {
  return field.type === 'choice' ? field.options?.[0] || field.label : field.label;
}

export function choiceLines(text: string): string[] {
  return text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
}

/** Don't eat the space included by a double click. Never nest fields. */
export function fieldSelection(state: EditorState): FieldRange | null {
  const { from, to } = state.selection.main;
  if (from === to) return { from, to };
  const { ranges, template } = readTemplate(state);
  if (ranges.some(part => part.field && part.from < to && part.to > from)) return null;
  const text = template.slice(from, to);
  if (!text.trim()) return null;
  return { from: to - text.trimStart().length, to: from + text.trimEnd().length };
}

export function fieldTransaction(
  state: EditorState, range: FieldRange, input: Omit<SnippetPlaceholder, 'id'>, position?: number,
): TransactionSpec {
  const catalog = state.field(definitions);
  const { ranges, placeholders } = readTemplate(state);
  const taken = new Set(catalog.map(item => item.id));
  const base = slugifyLabel(input.label) || 'field';
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  const field = { ...input, id: range.field?.id ?? id };
  const next = catalog.filter(item => item.id !== field.id);
  // New questions follow the surrounding text; preserve the author's custom
  // question order on old snippets, including edits to a repeated reference.
  const before = position !== undefined
    ? placeholders.filter(item => item.id !== field.id)[position]
    : ranges.find(item => item.from >= range.to && item.field)?.field;
  const index = range.field && position === undefined ? catalog.indexOf(range.field)
    : before ? next.indexOf(before) : next.length;
  next.splice(index, 0, field);
  const insert = `{{${field.id}}}`;
  return {
    changes: range.field ? undefined : { from: range.from, to: range.to, insert },
    selection: { anchor: range.field ? range.to : range.from + insert.length },
    effects: defineFields.of(next), annotations: isolateHistory.of('full'), scrollIntoView: true,
  };
}
