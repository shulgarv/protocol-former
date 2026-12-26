import { Menu, setIcon } from 'obsidian';
import type { Translator } from '../../i18n';
import type { LayoutDirection } from './geometry';

interface ShellActions {
  selfCheck(): void;
  conclusion(): void;
  layout(direction: LayoutDirection): void;
  scenarioMode: boolean;
  toggleScenario(): boolean;
  overview(): void;
}

function formatZoom(zoom: number): string {
  return `${Math.round(zoom * 100)}%`;
}

export function createEditorShell(
  container: HTMLElement, t: Translator, title: string | null, readOnly: boolean, zoom: number, actions: ShellActions,
): { workspace: HTMLElement; viewport: HTMLElement; surface: HTMLElement; svg: SVGSVGElement; zoomPill: HTMLElement } {
  container.empty();
  const rootEl = container.createDiv({ cls: 'rp-protocol-editor' });
  const workspace = rootEl.createDiv({ cls: 'rp-protocol-editor-workspace' });

  const floatingActions = workspace.createDiv({ cls: 'rp-protocol-editor-floating-actions' });
  function action(label: string, icon: string, click: (event: MouseEvent) => void): HTMLButtonElement {
    const button = floatingActions.createEl('button', {
      cls: 'rp-protocol-editor-floating-action',
      attr: { type: 'button', 'aria-label': label },
    });
    setIcon(button, icon);
    button.addEventListener('click', click);
    return button;
  }

  action(t('selfCheck.title'), 'list-checks', actions.selfCheck);
  action(t('protocolEditor.conclusionDraftTitle'), 'pencil', actions.conclusion);
  const builder = action(t('protocolEditor.scenarioMode'), 'list-tree', () => {
    builder.setAttr('aria-pressed', String(actions.toggleScenario()));
  });
  builder.setAttr('aria-pressed', String(actions.scenarioMode));
  action(t('protocolEditor.overview'), 'compass', actions.overview);
  action(t('protocolEditor.autoLayout'), 'layout', event => {
    const menu = new Menu();
    menu.addItem((item) => item
      .setTitle(t('protocolEditor.autoLayoutVertical'))
      .setIcon('arrow-down')
      .onClick(() => actions.layout('TB')));
    menu.addItem((item) => item
      .setTitle(t('protocolEditor.autoLayoutHorizontal'))
      .setIcon('arrow-right')
      .onClick(() => actions.layout('LR')));
    menu.showAtMouseEvent(event);
  });

  workspace.createDiv({
    cls: 'rp-protocol-editor-canvas-title',
    text: title ?? t('protocolEditor.emptyTitle'),
  });
  // Slice 8 — read-only banner for library-managed protocols. The banner
  // conveys the state; drag/resize gestures stay silent (no Notice noise).
  if (readOnly) {
    const banner = workspace.createDiv({ cls: 'rp-protocol-editor-library-banner' });
    banner.createEl('span', { cls: 'radi-library-managed-badge', text: t('library.managedBadge') });
    banner.createEl('span', { text: t('library.readOnlyBanner') });
  }
  const viewport = workspace.createDiv({ cls: 'rp-protocol-editor-viewport' });
  const surface = viewport.createDiv({ cls: 'rp-protocol-editor-surface' });
  const svg = viewport.createSvg('svg', { cls: 'rp-protocol-editor-edges' });
  const zoomPill = workspace.createDiv({
    cls: 'rp-protocol-editor-zoom-pill',
    text: formatZoom(zoom),
    attr: { 'aria-hidden': 'true' },
  });
  if (title === null) {
    surface.createDiv({ cls: 'rp-protocol-editor-empty', text: t('protocolEditor.emptyState') });
  }
  return { workspace, viewport, surface, svg, zoomPill };
}
