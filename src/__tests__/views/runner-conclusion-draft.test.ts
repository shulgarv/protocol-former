import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { makeEl, type MockEl, type MockEvent } from '../runner/runner-renderer-host-fixtures';
import { defaultT } from '../../i18n';
import { RunnerConclusionDraft } from '../../views/runner-conclusion-draft';

function setup(getShortcuts?: ConstructorParameters<typeof RunnerConclusionDraft>[5]) {
  const container = makeEl();
  const onInsert = vi.fn();
  const onChange = vi.fn();
  const draft = new RunnerConclusionDraft(container as unknown as HTMLElement, defaultT, onInsert, onChange, undefined, getShortcuts);
  const find = (cls: string) => container.querySelector(`.rp-runner-draft-${cls}`)!;
  const rows = () => container.querySelectorAll('.rp-runner-draft-row');
  const type = (text: string, element = find('input')) => {
    element.value = text;
    element.dispatchEvent({ type: 'input' });
  };
  const commit = (text: string) => {
    type(text);
    find('input').dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault: vi.fn() });
  };
  return { container, draft, onInsert, onChange, find, rows, type, commit };
}

function dragEvent(element: MockEl, type: string, dataTransfer: ReturnType<typeof transfer>, clientY = 18, relatedTarget?: MockEl) {
  const preventDefault = vi.fn();
  Object.assign(element, { getBoundingClientRect: () => ({ top: 0, height: 24 }) });
  element.dispatchEvent({ type, dataTransfer, clientY, relatedTarget, preventDefault } as MockEvent);
  return preventDefault;
}

function transfer() {
  const values = new Map<string, string>();
  return {
    effectAllowed: '',
    get types() { return [...values.keys()]; },
    setData: (type: string, value: string) => { values.set(type, value); },
    getData: (type: string) => values.get(type) ?? '',
  };
}

describe('RunnerConclusionDraft', () => {
  it('adds one block at a time, focuses the title and uses live alternative shortcuts without committing input', () => {
    const overrides: { 'add-block'?: string[] } = {};
    const s = setup(() => overrides);
    s.commit('One');
    s.type('pending');
    const titles = () => s.container.querySelectorAll('.rp-draft-title');
    const press = (target: MockEl, code: string, extra = {}) => {
      const preventDefault = vi.fn();
      s.container.querySelector('.rp-draft-sections')!.dispatchEvent({ type: 'keydown', target, code, altKey: true,
        ...extra, preventDefault, stopPropagation: vi.fn() } as MockEvent);
      return preventDefault;
    };
    expect(press(s.find('input'), 'Enter', { isComposing: true })).not.toHaveBeenCalled();
    expect(press(s.find('input'), 'Enter')).toHaveBeenCalledOnce();
    expect(titles()).toHaveLength(2);
    expect(titles()[1]!.focusCount).toBe(1);
    press(titles()[1]!, 'Enter', { repeat: true });
    expect(titles()).toHaveLength(2);
    overrides['add-block'] = ['Alt+B', 'Alt+N'];
    expect(press(titles()[1]!, 'Enter')).not.toHaveBeenCalled();
    press(titles()[1]!, 'KeyN');
    press(s.find('line'), 'KeyB');
    expect(titles()).toHaveLength(4);
    expect(titles()[3]!.focusCount).toBe(1);
    expect(s.find('input').value).toBe('pending');
    expect(s.rows()).toHaveLength(1);
    expect(s.draft.getText()).toBe('One\npending');
    expect(s.onInsert).not.toHaveBeenCalled();
    s.draft.destroy();
  });

  it('moves only committed items, once per keypress, and respects removed aliases', () => {
    const s = setup(() => ({ 'move-up': ['Alt+Shift+ArrowUp', 'Alt+Shift+U'] }));
    s.commit('One\nTwo\nThree');
    const press = (target: MockEl, code: string, repeat = false) => {
      s.container.querySelector('.rp-draft-sections')!.dispatchEvent({ type: 'keydown', target, code, altKey: true,
        shiftKey: true, repeat, preventDefault: vi.fn(), stopPropagation: vi.fn() } as MockEvent);
    };
    const line = (index: number) => s.container.querySelectorAll('.rp-runner-draft-line')[index]!;
    press(s.find('input'), 'ArrowUp');
    press(line(2), 'KeyK');
    expect(s.draft.getText()).toBe('One\nTwo\nThree');
    press(line(2), 'KeyU');
    press(line(1), 'KeyU', true);
    expect(s.draft.getText()).toBe('One\nThree\nTwo');
    press(line(1), 'ArrowUp');
    expect(s.draft.getText()).toBe('Three\nOne\nTwo');
    s.draft.destroy();
  });

  it('moves between lines and blocks without changing the preset or stealing ordinary arrows', () => {
    const s = setup();
    s.draft.setPresetBlocks([{ title: 'Result', items: ['One', 'Two'] }, { title: 'Next', items: ['Three'] }]);
    const sections = s.container.querySelector('.rp-draft-sections')!;
    const [one, two, three] = s.container.querySelectorAll('.rp-runner-draft-line');
    const move = (target: MockEl, code: string, shiftKey = false, altKey = true) => {
      const preventDefault = vi.fn();
      sections.dispatchEvent({ type: 'keydown', target, code, shiftKey, altKey, preventDefault, stopPropagation: vi.fn() } as MockEvent);
      return preventDefault;
    };
    expect(move(s.find('input'), 'ArrowUp', false, false)).not.toHaveBeenCalled();
    expect(move(s.find('input'), 'ArrowUp')).toHaveBeenCalledOnce();
    expect(two!.focusCount).toBe(1);
    move(two!, 'KeyK');
    expect(one!.focusCount).toBe(1);
    move(one!, 'KeyJ');
    expect(two!.focusCount).toBe(2);
    move(two!, 'PageDown');
    expect(three!.focusCount).toBe(1);
    move(three!, 'PageUp');
    expect(one!.focusCount).toBe(2);
    expect(s.draft.hasUninsertedText()).toBe(false);
    s.draft.destroy();
  });

  it('moves a focused item with arrows and J/K across folded blocks and retains selection and pending inputs', () => {
    const s = setup();
    s.draft.setPresetBlocks([{ title: 'Result', items: ['One', 'Two'] }, { title: 'Next', items: [] }]);
    const sections = s.container.querySelector('.rp-draft-sections')!;
    const fold = s.container.querySelectorAll('.rp-draft-fold')[1]!;
    fold.click();
    s.type('pending');
    const lines = () => s.container.querySelectorAll('.rp-runner-draft-line');
    const move = (target: MockEl, code: string) => {
      sections.dispatchEvent({ type: 'keydown', target, code, shiftKey: true, altKey: true,
        preventDefault: vi.fn(), stopPropagation: vi.fn() } as MockEvent);
    };
    const first = lines()[0]!;
    first.setSelectionRange(1, 3, 'backward');
    move(first, 'ArrowUp');
    expect(lines()[0]).toBe(first);
    move(first, 'ArrowDown');
    expect(s.draft.getText()).toBe('Result\nTwo\nOne\npending');
    expect(lines()[1]).toMatchObject({ focusCount: 1, selectionStart: 1, selectionEnd: 3, selectionDirection: 'backward' });
    move(lines()[1]!, 'KeyJ');
    expect(fold.getAttribute('aria-expanded')).toBe('true');
    expect(s.draft.getText()).toBe('Result\nTwo\npending\n\nNext\nOne');
    expect(lines()[1]!.focusCount).toBe(1);
    move(lines()[1]!, 'KeyK');
    move(lines()[1]!, 'ArrowUp');
    expect(s.draft.getText()).toBe('Result\nOne\nTwo\npending');
    s.type('');
    expect(s.draft.hasUninsertedText()).toBe(false);
    s.draft.destroy();
  });

  it('uses one theme-based control height and centers the insert button', () => {
    const css = readFileSync(new URL('../../styles/runner-session.css', import.meta.url), 'utf8');
    expect(css).toMatch(/--rp-runner-draft-control-height:[^;]*var\(--input-height,\s*30px\)[^;]*var\(--rp-draft-scale,\s*1\)/);
    expect(css).toMatch(/\.rp-runner-draft-line\s*\{[^}]*min-height:\s*var\(--rp-runner-draft-control-height\)/);
    expect(css).toMatch(/\.rp-runner-draft-delete\s*\{[^}]*height:\s*var\(--rp-runner-draft-control-height\)/);
    expect(css).toMatch(/\.rp-runner-draft-insert\s*\{\s*align-self:\s*center/);
    expect(css).not.toMatch(/\.rp-runner-draft-(?:up|down|help|controls)\b/);
  });

  it('reserves the draft scrollbar gutter so measured width equals rendered width', () => {
    const css = readFileSync(new URL('../../styles/runner-session.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.rp-runner-draft-container\s*\{[^}]*scrollbar-gutter:\s*stable/);
  });

  it('measures a line only once its row is complete', () => {
    const s = setup();
    const list = s.container.querySelector('.rp-runner-draft-list')!;
    const reads: boolean[] = [];
    const createDiv = list.createDiv.bind(list);
    list.createDiv = (opts) => {
      const row = createDiv(opts);
      const createEl = row.createEl.bind(row);
      row.createEl = (tag, elOpts) => {
        const el = createEl(tag, elOpts);
        if (tag === 'textarea') {
          // A row measured before its delete button exists resolves the editor's
          // `minmax(0, 1fr)` column one control wider and clips wrapped lines.
          Object.defineProperty(el, 'scrollHeight', {
            get: () => {
              reads.push(row.children.some(child => child.hasClass('rp-runner-draft-delete')));
              return 24;
            },
          });
        }
        return el;
      };
      return row;
    };
    s.commit('One\nTwo');
    expect(reads.length).toBeGreaterThan(0);
    expect(reads.every(Boolean)).toBe(true);
  });

  it('re-measures every field once the rebuild settles, once per task', () => {
    vi.useFakeTimers();
    try {
      const s = setup();
      s.commit('Wrapped one\nWrapped two');
      const lines = s.container.querySelectorAll('.rp-runner-draft-line');
      const fields = [s.find('input'), ...lines];
      s.type(' pending', s.find('input'));
      // Two rebuild/measure triggers, one pending pass.
      expect(vi.getTimerCount()).toBe(1);
      for (const field of fields) {
        // Heights as recorded mid-rebuild: too short for the settled width.
        field.setCssProps({ height: '30px' });
        field.scrollHeight = 96;
        field.offsetHeight = 92;
        field.clientHeight = 90;
      }
      expect(fields.map(field => field.style.height)).toEqual(['30px', '30px', '30px']);
      vi.advanceTimersByTime(0);
      expect(fields.map(field => field.style.height)).toEqual(['98px', '98px', '98px']);
      expect(vi.getTimerCount()).toBe(0);
      s.draft.destroy();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('accounts for borders and remeasures on width changes, disconnecting on destroy', () => {
    let resize!: (entries: Array<{ contentRect: { width: number } }>) => void;
    const disconnect = vi.fn();
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: typeof resize) { resize = callback; }
      observe(): void {}
      disconnect = disconnect;
    });
    try {
      const s = setup();
      s.commit('Wrapped line');
      const line = s.find('line');
      line.scrollHeight = 90;
      line.clientHeight = 88;
      line.offsetHeight = 90;
      resize([{ contentRect: { width: 240 } }]);
      expect(line.style.height).toBe('92px');
      line.scrollHeight = 120;
      resize([{ contentRect: { width: 160 } }]);
      expect(line.style.height).toBe('122px');
      s.draft.destroy();
      expect(disconnect).toHaveBeenCalledOnce();
    } finally { vi.unstubAllGlobals(); }
  });

  it('starts clean and blank; whitespace does not produce entries or enable insertion', () => {
    const s = setup();
    expect(s.draft.getText()).toBe('');
    expect(s.draft.hasUninsertedText()).toBe(false);
    expect(s.find('insert').disabled).toBe(true);
    s.commit(' \n\t ');
    expect(s.rows()).toHaveLength(0);
    expect(s.draft.getText()).toBe('');
    expect(s.draft.hasUninsertedText()).toBe(false);
    s.find('insert').dispatchEvent({ type: 'click' });
    expect(s.onInsert).not.toHaveBeenCalled();
  });

  it('seeds protocol preset lines as a baseline without clobbering typed text', () => {
    const s = setup();
    s.draft.setPresetLines(['  First  ', '', 'Second']);
    expect(s.rows()).toHaveLength(2);
    expect(s.container.querySelectorAll('.rp-runner-draft-line').map((line) => line.value)).toEqual(['First', 'Second']);
    expect(s.draft.getText()).toBe('First\nSecond');
    expect(s.draft.hasUninsertedText()).toBe(false);
    expect(s.find('insert').disabled).toBe(false);

    // A later preset application must not overwrite the seeded draft.
    s.draft.setPresetLines(['Replacement']);
    expect(s.draft.getText()).toBe('First\nSecond');

    // Editing after seeding is user work again.
    s.type('Changed', s.find('line'));
    expect(s.draft.hasUninsertedText()).toBe(true);

    const typed = setup();
    typed.type('Typed before load');
    typed.draft.setPresetLines(['Preset']);
    expect(typed.rows()).toHaveLength(0);
    expect(typed.draft.getText()).toBe('Typed before load');
  });

  it('keeps pending inputs on reorder and moves individual lines across blocks, including empty targets', () => {
    const s = setup();
    const preset = [{ title: 'A:', items: ['One', 'Two'] }, { title: 'B:', items: [] }];
    s.draft.setPresetBlocks(preset);
    expect(s.draft.getText()).toBe('A:\nOne\nTwo');
    expect(s.draft.hasUninsertedText()).toBe(false);
    const root = s.container.querySelector('.rp-runner-draft')!;
    const inputs = s.container.querySelectorAll('.rp-runner-draft-input');
    Object.assign(s.container.querySelectorAll('.rp-runner-draft-list')[1]!, { getBoundingClientRect: () => ({ top: 0, bottom: 0 }) });
    const data = transfer();
    dragEvent(s.find('drag'), 'dragstart', data);
    root.dispatchEvent({ type: 'drop', target: inputs[1], dataTransfer: data, clientY: 10, preventDefault() {} } as MockEvent);
    expect(s.draft.getText()).toBe('A:\nTwo\n\nB:\nOne');
    expect(s.draft.hasUninsertedText()).toBe(true);
    s.type('pending', inputs[1]);
    const down = s.container.querySelectorAll('.rp-draft-arrange')[1]!;
    down.dispatchEvent({ type: 'click' });
    expect(s.draft.getText()).toBe('B:\nOne\npending\n\nA:\nTwo');
    expect(preset[0]!.items).toEqual(['One', 'Two']);
    expect(preset[1]!.items).toEqual([]);
    s.draft.destroy();
  });

  it('allows session-only blocks and does not replace them with a late preset', () => {
    const s = setup();
    s.container.querySelector('.rp-draft-add-block')!.dispatchEvent({ type: 'click' });
    s.draft.setPresetBlocks([{ title: 'Late', items: ['Preset'] }]);
    const titles = s.container.querySelectorAll('.rp-draft-title');
    expect(titles).toHaveLength(2);
    s.type('Header:', titles[1]);
    expect(s.draft.getText()).toBe('');
    s.type('Value', s.container.querySelectorAll('.rp-runner-draft-input')[1]);
    expect(s.draft.getText()).toBe('Header:\nValue');
    s.draft.destroy();
  });

  it('ignores an empty preset', () => {
    const s = setup();
    s.draft.setPresetLines([]);
    s.draft.setPresetLines([' ', '\t']);
    expect(s.rows()).toHaveLength(0);
    expect(s.draft.getText()).toBe('');
    expect(s.draft.hasUninsertedText()).toBe(false);
  });

  it('commits each nonblank pasted line on plain Enter, retaining useful whitespace', () => {
    const s = setup();
    s.commit('  First  \r\n\nSecond\n \t\nThird');
    expect(s.rows()).toHaveLength(3);
    expect(s.find('input').value).toBe('');
    expect(s.draft.getText()).toBe('  First  \nSecond\nThird');
    s.type(' pending\ntext ');
    expect(s.draft.getText()).toBe('  First  \nSecond\nThird\n pending\ntext ');
    expect(s.draft.hasUninsertedText()).toBe(true);
    expect(s.onChange).toHaveBeenCalled();
    s.find('insert').dispatchEvent({ type: 'click' });
    expect(s.onInsert).toHaveBeenCalledOnce();
  });

  it('leaves Shift+Enter, modifiers and IME composition to the textarea', () => {
    const s = setup();
    s.type('First');
    for (const extra of [{ shiftKey: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }, { isComposing: true }]) {
      const preventDefault = vi.fn();
      s.find('input').dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault, ...extra });
      expect(preventDefault).not.toHaveBeenCalled();
    }
    expect(s.rows()).toHaveLength(0);
    expect(s.draft.getText()).toBe('First');
  });

  it('edits, auto-grows and deletes individual rows without losing other content', () => {
    const s = setup();
    s.commit('First\nSecond');
    const line = s.find('line');
    line.scrollHeight = 96;
    s.type('  Revised\nwrapped  ', line);
    expect(line.style.height).toBe('96px');
    const preview = s.find('preview');
    expect(preview.textContent).toBe('  Revised wrapped  ');
    expect(preview.getAttribute('aria-hidden')).toBe('true');
    expect(s.draft.getText()).toBe('  Revised\nwrapped  \nSecond');
    s.find('delete').dispatchEvent({ type: 'click' });
    expect(s.draft.getText()).toBe('Second');
    expect(s.rows()).toHaveLength(1);
    s.type('   ', s.find('line'));
    expect(s.draft.getText()).toBe('');
    expect(s.find('insert').disabled).toBe(true);
  });

  it('acknowledges successful snapshots, including writes completed after newer edits', () => {
    const s = setup();
    s.commit('First');
    s.draft.markInserted('First');
    expect(s.draft.getText()).toBe('First');
    expect(s.draft.hasUninsertedText()).toBe(false);
    s.type('Revised', s.find('line'));
    expect(s.draft.hasUninsertedText()).toBe(true);
    s.draft.markInserted('First');
    expect(s.draft.hasUninsertedText()).toBe(true);
    s.type('First', s.find('line'));
    expect(s.draft.hasUninsertedText()).toBe(false);
    s.type('pending');
    s.draft.markInserted('First\npending');
    expect(s.draft.hasUninsertedText()).toBe(false);
    s.find('input').dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault: vi.fn() });
    expect(s.draft.hasUninsertedText()).toBe(false);
  });

  it('blocks insertion while busy but preserves concurrent editing and snapshot dirtiness', () => {
    const s = setup();
    s.type('Before');
    s.draft.setBusy(true);
    expect(s.find('insert').disabled).toBe(true);
    s.find('insert').dispatchEvent({ type: 'click' });
    expect(s.onInsert).not.toHaveBeenCalled();
    s.type('After');
    s.draft.markInserted('Before');
    s.draft.setBusy(false);
    expect(s.find('insert').disabled).toBe(false);
    expect(s.draft.getText()).toBe('After');
    expect(s.draft.hasUninsertedText()).toBe(true);
  });

  it('keeps the draft minimal and labels controls without Obsidian hover tooltips', () => {
    const s = setup();
    s.commit('One\nTwo\nThree');
    expect(s.container.querySelector('h3')).toBeNull();
    for (const removed of ['help', 'up', 'down']) expect(s.find(removed)).toBeNull();
    for (const control of [s.find('input'), ...s.container.querySelectorAll('.rp-runner-draft-line'),
      ...s.container.querySelectorAll('.rp-runner-draft-drag'), ...s.container.querySelectorAll('.rp-runner-draft-delete')]) {
      expect(control.getAttribute('aria-label')).toBeNull();
      expect(control.getAttribute('title')).toBeNull();
      const labelId = control.getAttribute('aria-labelledby');
      expect(labelId).toBeTruthy();
      const label = s.container.querySelectorAll('span').find(el => el.getAttribute('id') === labelId);
      expect(label?.hasClass('rp-sr-only')).toBe(true);
      expect(label?.textContent).toBeTruthy();
    }
  });

  it('reorders by handle drag only within the owning component', () => {
    const a = setup();
    const b = setup();
    a.commit('One\nTwo');
    a.draft.markInserted(a.draft.getText());
    b.commit('Foreign\nOther');
    const data = transfer();
    dragEvent(a.find('drag'), 'dragstart', data);
    expect(data.effectAllowed).toBe('move');
    expect(dragEvent(a.rows()[1]!, 'dragover', data)).toHaveBeenCalled();
    expect(dragEvent(b.rows()[1]!, 'drop', data)).not.toHaveBeenCalled();
    expect(b.draft.getText()).toBe('Foreign\nOther');
    dragEvent(a.rows()[1]!, 'drop', data);
    expect(a.draft.getText()).toBe('Two\nOne');
    expect(a.draft.hasUninsertedText()).toBe(true);
    const back = transfer();
    dragEvent(a.find('drag'), 'dragstart', back);
    dragEvent(a.rows()[1]!, 'drop', back);
    expect(a.draft.getText()).toBe('One\nTwo');
    expect(a.draft.hasUninsertedText()).toBe(false);
    const again = transfer();
    dragEvent(a.find('drag'), 'dragstart', again);
    dragEvent(a.rows()[1]!, 'drop', again);
    const plain = transfer();
    plain.setData('text/plain', 'Injected');
    // MockEl does not bubble events: exercise the root guard explicitly too.
    expect(dragEvent(a.container.querySelector('.rp-runner-draft')!, 'drop', plain)).toHaveBeenCalled();
    expect(dragEvent(a.rows()[0]!, 'drop', plain)).not.toHaveBeenCalled();
    expect(a.draft.getText()).toBe('Two\nOne');
    // Even an active local drag must not accept another component's payload.
    dragEvent(a.find('drag'), 'dragstart', transfer());
    const foreign = transfer();
    dragEvent(b.find('drag'), 'dragstart', foreign);
    expect(dragEvent(a.rows()[1]!, 'dragover', foreign)).not.toHaveBeenCalled();
    expect(dragEvent(a.rows()[1]!, 'drop', foreign)).not.toHaveBeenCalled();
    expect(a.draft.getText()).toBe('Two\nOne');
    dragEvent(a.find('drag'), 'dragend', foreign);
    expect(dragEvent(a.rows()[1]!, 'drop', data)).not.toHaveBeenCalled();
  });

  it('uses the same insertion boundary for the cue and the drop, without rearranging on hover', () => {
    const s = setup();
    s.commit('One\nTwo\nThree\nFour');
    const [one, two, three, four] = s.rows();
    const data = transfer();
    const handle = s.find('drag');
    dragEvent(handle, 'dragstart', data);
    expect(s.container.querySelector('.is-dragging')).not.toBeNull();
    expect(one!.hasClass('is-drag-source')).toBe(true);
    dragEvent(two!, 'dragover', data, 5);
    expect(s.container.querySelector('.is-drop-before')).toBeNull(); // Original slot.
    dragEvent(two!, 'dragover', data, 18);
    expect(s.container.querySelector('.is-drop-before')).toBe(three);
    dragEvent(three!, 'dragover', data, 5);
    expect(s.container.querySelector('.is-drop-before')).toBe(three); // Same boundary.
    expect(s.draft.getText()).toBe('One\nTwo\nThree\nFour');
    const root = s.container.querySelector('.rp-runner-draft')!;
    dragEvent(root, 'dragleave', data, 0, four);
    expect(s.container.querySelector('.is-drop-before')).toBe(three);
    dragEvent(root, 'dragleave', data);
    expect(s.container.querySelector('.is-drop-before')).toBeNull();
    dragEvent(four!, 'dragover', data, 18);
    expect(s.container.querySelector('.is-drop-after')).toBe(four);
    dragEvent(three!, 'dragover', data, 5);
    dragEvent(three!, 'drop', data, 5);
    expect(s.draft.getText()).toBe('Two\nOne\nThree\nFour');
    expect(s.container.querySelector('.is-drop-before')).toBeNull();
    expect(s.container.querySelector('.is-drop-after')).toBeNull();
    expect(s.container.querySelector('.is-dragging')).toBeNull();

    const cancel = transfer();
    const currentHandle = s.find('drag');
    dragEvent(currentHandle, 'dragstart', cancel);
    dragEvent(s.rows()[2]!, 'dragover', cancel);
    dragEvent(currentHandle, 'dragend', cancel);
    expect(s.container.querySelector('.is-drop-before')).toBeNull();
    expect(s.container.querySelector('.is-dragging')).toBeNull();
    expect(s.draft.getText()).toBe('Two\nOne\nThree\nFour');
  });

  it('keeps the end slot active over the pending field after the list scrolls up', () => {
    const s = setup();
    s.commit('One\nTwo\nThree');
    s.type('Pending');
    const root = s.container.querySelector('.rp-runner-draft')!;
    Object.assign(s.find('list'), { getBoundingClientRect: () => ({ top: 20, bottom: 92 }) });
    const data = transfer();
    dragEvent(s.find('drag'), 'dragstart', data);
    expect(dragEvent(root, 'dragover', data, 95)).toHaveBeenCalledOnce();
    expect(s.container.querySelector('.is-drop-after')).toBe(s.rows()[2]);
    dragEvent(root, 'drop', data, 95);
    expect(s.draft.getText()).toBe('Two\nThree\nOne\nPending');
    expect(s.container.querySelector('.is-dragging')).toBeNull();
  });

  it('re-measures fields when the draft scale changes without rebuilding or mutating the draft', () => {
    const s = setup();
    s.commit('Original');
    const line = s.find('line');
    line.scrollHeight = 75;
    s.onChange.mockClear();
    s.draft.updateScale(175);
    expect(s.container.querySelector('.rp-runner-draft')?.style['--rp-draft-scale']).toBe('1.75');
    expect(s.find('line')).toBe(line);
    expect(line.style.height).toBe('75px');
    expect(s.draft.getText()).toBe('Original');
    expect(s.onChange).not.toHaveBeenCalled();
  });

  it('removes only its own DOM on destroy and suppresses insertion and notifications', () => {
    const s = setup();
    const sibling = s.container.createDiv({ text: 'Host content' });
    const insert = s.find('insert');
    s.type('Retained');
    s.onChange.mockClear();
    s.draft.destroy();
    s.draft.destroy();
    expect(s.container.children).toEqual([sibling]);
    insert.dispatchEvent({ type: 'click' });
    s.draft.markInserted('Retained');
    expect(s.onInsert).not.toHaveBeenCalled();
    expect(s.onChange).not.toHaveBeenCalled();
  });
});
