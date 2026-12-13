import { describe, expect, it } from 'vitest';
import { AnswerDrafts } from '../../runner/answer-text';

describe('AnswerDrafts', () => {
  it('keeps whitespace verbatim without protecting it, and clears errors on edit', () => {
    const drafts = new AnswerDrafts();
    drafts.edit('a', 'text');
    drafts.edit('a', ' \n\t');
    expect(drafts.get('a')).toBe(' \n\t');
    expect(drafts.hasUnsubmitted()).toBe(false);
    expect(drafts.validate('a', drafts.get('a'))).toBe(false);
    expect(drafts.isInvalid('a')).toBe(true);
    drafts.edit('a', '  first\nsecond  ');
    expect(drafts.isInvalid('a')).toBe(false);
    expect(drafts.get('a')).toBe('  first\nsecond  ');
    expect(drafts.hasUnsubmitted()).toBe(true);
  });

  it('checks the live payload but consumes only the accepted answer', () => {
    const drafts = new AnswerDrafts();
    drafts.edit('a', 'first');
    drafts.edit('b', 'second');
    expect(drafts.validate('a', undefined)).toBe(false);
    expect(drafts.validate('b', 'updated')).toBe(true);
    expect(drafts.get('b')).toBe('second');
    drafts.accept('b');
    expect(drafts.get('b')).toBe('');
    expect(drafts.get('a')).toBe('first');
    expect(drafts.isInvalid('a')).toBe(true);
    expect(drafts.hasUnsubmitted()).toBe(true);
    drafts.clear();
    expect(drafts.get('a')).toBe('');
    expect(drafts.isInvalid('a')).toBe(false);
    expect(drafts.hasUnsubmitted()).toBe(false);
  });
});
