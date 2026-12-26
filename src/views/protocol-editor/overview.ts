import type { Translator } from '../../i18n';
import type { ProtocolNodeRecord } from '../../protocol/protocol-document';
import { createModalBackdropCloseGuard } from './modal-backdrop';
import { nodeTitle } from './node-renderer';

export interface OverviewItem {
  id: string;
  kind: string;
  title: string;
}

export function overviewKindLabel(kind: string, t: Translator): string {
  if (kind === 'untyped') return t('protocolEditor.untyped');
  if (kind === 'loop-start' || kind === 'loop-end') return kind;
  return t(`protocolEditor.nodeKind.${kind}`);
}

export function overviewItems(nodes: readonly ProtocolNodeRecord[], t: Translator): OverviewItem[] {
  return nodes.map(node => ({ id: node.id, kind: node.kind ?? 'untyped', title: nodeTitle(node, t) }));
}

export function filterOverviewItems(items: readonly OverviewItem[], query: string, t: Translator): OverviewItem[] {
  const needle = query.trim().toLowerCase();
  if (needle === '') return [...items];
  return items.filter(item =>
    item.title.toLowerCase().includes(needle) || overviewKindLabel(item.kind, t).toLowerCase().includes(needle));
}

export interface OverviewHost {
  t: Translator;
  /** Rendered nodes in document order; read on demand so a refresh cannot go stale. */
  items(): OverviewItem[];
  fit(): void;
  select(id: string): void;
  close(): void;
}

/** A compact search-and-jump popover anchored under the toolbar. Clicking a
 *  node centers it; "Show all" fits the visible graph into the viewport. */
export function openEditorOverview(workspace: HTMLElement, host: OverviewHost): () => void {
  const { t } = host;
  const backdrop = workspace.createDiv({ cls: 'rp-protocol-editor-overview-backdrop' });
  const popover = workspace.createDiv({ cls: 'rp-protocol-editor-overview' });
  popover.setAttr('role', 'dialog');
  popover.setAttr('aria-label', t('protocolEditor.overview'));
  const search = popover.createEl('input', {
    cls: 'rp-protocol-editor-overview-search',
    type: 'search',
    attr: {
      placeholder: t('protocolEditor.overviewSearchPlaceholder'),
      'aria-label': t('protocolEditor.overviewSearchPlaceholder'),
    },
  });
  const list = popover.createDiv({ cls: 'rp-protocol-editor-overview-list' });

  let activators: Array<{ element: HTMLButtonElement; run: () => void }> = [];

  const addButton = (fill: () => void): HTMLButtonElement => {
    const button = list.createEl('button', { cls: 'rp-protocol-editor-overview-item', attr: { type: 'button' } });
    button.addEventListener('click', fill);
    activators.push({ element: button, run: fill });
    return button;
  };

  const renderList = (): void => {
    list.empty();
    activators = [];
    const query = search.value;
    if (query.trim() === '') {
      const fit = addButton(() => host.fit());
      fit.addClass('rp-protocol-editor-overview-fit');
      fit.setText(t('protocolEditor.overviewFitAll'));
    }
    const items = filterOverviewItems(host.items(), query, t);
    if (items.length === 0 && query.trim() !== '') {
      list.createDiv({ cls: 'rp-protocol-editor-overview-empty', text: t('protocolEditor.overviewNoMatches') });
      return;
    }
    for (const item of items) {
      const button = addButton(() => host.select(item.id));
      button.createSpan({ cls: 'rp-protocol-editor-overview-node-title', text: item.title });
      button.createSpan({ cls: 'rp-protocol-editor-overview-node-kind', text: overviewKindLabel(item.kind, t) });
    }
  };

  const guard = createModalBackdropCloseGuard(backdrop);
  backdrop.addEventListener('pointerdown', guard.onPointerDown);
  backdrop.addEventListener('click', (event: MouseEvent) => {
    if (guard.shouldCloseOnClick(event)) host.close();
  });

  search.addEventListener('input', renderList);
  search.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Enter') {
      const first = activators[0];
      if (first !== undefined) {
        event.preventDefault();
        first.run();
      }
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      activators[0]?.element.focus();
    }
  });
  popover.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      host.close();
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const target = event.target as Node | null;
    const current = activators.findIndex(entry => target !== null && (entry.element === target || entry.element.contains(target)));
    event.preventDefault();
    const offset = event.key === 'ArrowDown' ? 1 : -1;
    const next = current < 0 ? activators[0] : activators[Math.min(activators.length - 1, Math.max(0, current + offset))];
    next?.element.focus();
  });

  renderList();
  search.focus();

  return () => {
    backdrop.remove();
    popover.remove();
  };
}
