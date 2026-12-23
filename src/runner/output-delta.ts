import type { AccumulatorDelta } from './runner-output';
import type { RunnerState } from './runner-state';
import type { TextSeparator } from './text-accumulator';

export function accumulatedText(state: RunnerState): string {
  switch (state.status) {
    case 'at-node':
    case 'awaiting-loop-pick':
    case 'awaiting-snippet-pick':
    case 'awaiting-snippet-fill':
      return state.accumulatedText;
    case 'complete':
      return state.finalText;
    case 'idle':
    case 'error':
      return '';
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}

export function outputDelta(before: string, after: string, initialSeparator: TextSeparator): AccumulatorDelta | null {
  // History navigation or replacement is not an append.
  if (after.length <= before.length || !after.startsWith(before)) return null;
  const text = after.slice(before.length);
  // Only later chunks have a generated separator. Leading whitespace in the
  // first chunk is authored and must survive joining to an existing note.
  if (!before) return { text, separator: initialSeparator, hasSyntheticLeadingSeparator: false };
  return { text, separator: text.startsWith('\n') ? '\n' : ' ', hasSyntheticLeadingSeparator: true };
}

/** The opening owns the note boundary; the advance already includes its own separator. */
export function withOpening(opening: AccumulatorDelta | null, advance: AccumulatorDelta | null): AccumulatorDelta | null {
  if (!opening || !advance) return opening ?? advance;
  return { ...opening, text: opening.text + advance.text };
}
