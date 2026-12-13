import { describe, it, expect } from 'vitest';
import type { SnippetPlaceholder } from '../snippets/snippet-model';
import { renderMdTemplateSnippet, slugifyLabel, snippetForInsertion, tokenizeMdTemplate } from '../snippets/snippet-model';

describe('snippetForInsertion', () => {
  const file = { name: 'test', path: 'test.md' };
  it('returns Markdown verbatim and distinguishes an empty template from a prompt', () => {
    expect(snippetForInsertion({ ...file, kind: 'md', content: ' {{literal}}\n' })).toBe(' {{literal}}\n');
    expect(snippetForInsertion({ ...file, kind: 'md-template', template: '', placeholders: [], validationError: null })).toBe('');
  });

  it('returns the original template when placeholders are declared', () => {
    const snippet = {
      ...file, kind: 'md-template' as const, template: '{{value}}', validationError: null,
      placeholders: [{ id: 'value', label: 'Value', type: 'free-text' as const }],
    };
    expect(snippetForInsertion(snippet)).toBe(snippet);
  });
});

describe('SnippetPlaceholder interface (SNIP-02, D-16)', () => {
  it('has optional options field for choice', () => {
    const p: SnippetPlaceholder = {
      id: 'laterality', label: 'Side', type: 'choice',
      options: ['Left', 'Right', 'Bilateral'],
    };
    expect(p.options).toHaveLength(3);
  });

  it('has optional separator field for choice placeholders (D-02)', () => {
    const p = {
      id: 'findings', label: 'Findings', type: 'choice',
      options: ['cyst', 'mass'], separator: ' and ',
    } as unknown as SnippetPlaceholder & { separator: string };
    expect(p.separator).toBe(' and ');
  });
});

describe('renderMdTemplateSnippet', () => {
  const template = 'Age: {{age}}. Side: {{laterality}}.';
  it('substitutes free-text placeholder tokens', () => {
    const result = renderMdTemplateSnippet(tokenizeMdTemplate(template), new Map([['age', '45'], ['laterality', 'Left']]));
    expect(result).toBe('Age: 45. Side: Left.');
  });

  it('leaves declared blanks empty and preserves the exact spelling of undeclared tokens', () => {
    const result = renderMdTemplateSnippet(tokenizeMdTemplate('{{ age }} / {{ AGE }}'), new Map([['age', '']]));
    expect(result).toBe(' / {{ AGE }}');
  });

  it('inserts pre-joined choice values verbatim (caller pre-joins with separator)', () => {
    const result = renderMdTemplateSnippet(tokenizeMdTemplate('Choice: {{f}}.'), new Map([['f', 'A and B']]));
    expect(result).toBe('Choice: A and B.');
  });
});

describe('slugifyLabel (D-04)', () => {
  it('converts "Patient age" to "patient-age"', () => {
    expect(slugifyLabel('Patient age')).toBe('patient-age');
  });

  it('converts "Size (mm)" to "size-mm"', () => {
    expect(slugifyLabel('Size (mm)')).toBe('size-mm');
  });

  it('converts Cyrillic label to cyrillic slug', () => {
    expect(slugifyLabel('Возраст пациента')).toBe('возраст-пациента');
  });
});