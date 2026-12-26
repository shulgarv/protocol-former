import { setIcon } from 'obsidian';
import type { RPNodeKind } from '../../graph/graph-model';
import { defaultT, type Translator } from '../../i18n';
import { isLegacyFreeTextAnswer, type ProtocolNodeRecord } from '../../protocol/protocol-document';
import { inputPortSide, outputPortSide, type LayoutDirection } from './geometry';
import { NODE_KIND_DEFAULTS } from './node-creation';

/** CSS/attribute token for a node kind — always raw "untyped", never i18n. */
export function nodeKindToken(kind: RPNodeKind | null): string {
  return kind ?? 'untyped';
}

export function defaultColorForProtocolEditorNodeKind(kind: RPNodeKind | null): string | undefined {
  if (kind === null) return undefined;
  return NODE_KIND_DEFAULTS[kind]?.color;
}

export function nodeTitle(node: ProtocolNodeRecord, t: Translator = defaultT): string {
  if (typeof node.text === 'string' && node.text.trim() !== '') return node.text.trim();
  if (typeof node.fields['displayLabel'] === 'string') return node.fields['displayLabel'];
  if (typeof node.fields['questionText'] === 'string') return node.fields['questionText'];
  if (typeof node.fields['answerText'] === 'string') return node.fields['answerText'];
  if (typeof node.fields['content'] === 'string') return node.fields['content'];
  return node.kind ?? t('protocolEditor.untyped');
}

export function renderEditorNode(
  surface: HTMLElement, node: ProtocolNodeRecord, direction: LayoutDirection, t: Translator, edit: () => void,
): { nodeEl: HTMLElement; resizeHandle: HTMLElement; outputPort: HTMLElement } {
  surface.querySelector('.rp-protocol-editor-empty')?.remove();

  const nodeEl = surface.createDiv({ cls: 'rp-protocol-editor-node' });
  nodeEl.toggleClass('is-untyped', node.kind === null);
  nodeEl.setAttr('data-node-id', node.id);
  nodeEl.setAttr('data-node-kind', nodeKindToken(node.kind));
  nodeEl.setAttr('tabindex', '0');
  nodeEl.setAttr('role', 'group');
  const kindLabel = node.kind === null ? t('protocolEditor.untyped')
    : node.kind === 'loop-start' || node.kind === 'loop-end' ? node.kind : t(`protocolEditor.nodeKind.${node.kind}`);
  const title = nodeTitle(node, t);
  const displayTitle = title === node.kind || !title.trim() ? '' : title;
  nodeEl.setAttr('aria-label', displayTitle || kindLabel);
  if (node.color === undefined) node.color = defaultColorForProtocolEditorNodeKind(node.kind);

  const inputPort = nodeEl.createDiv({ cls: 'rp-protocol-editor-port rp-protocol-editor-port-input' });
  inputPort.setAttr('data-node-id', node.id);
  inputPort.setAttr('data-port-kind', 'input');
  inputPort.setAttr('data-port-side', inputPortSide(direction));
  inputPort.setAttr('aria-label', t('protocolEditor.inputPortLabel'));

  const outputPort = nodeEl.createDiv({ cls: 'rp-protocol-editor-port rp-protocol-editor-port-output' });
  outputPort.setAttr('data-node-id', node.id);
  outputPort.setAttr('data-port-kind', 'output');
  outputPort.setAttr('data-port-side', outputPortSide(direction));
  outputPort.setAttr('aria-label', t('protocolEditor.outputPortLabel'));

  const showKindLine = displayTitle === '' || node.kind === null;
  if (showKindLine) {
    nodeEl.createDiv({ cls: 'rp-protocol-editor-node-kind', text: kindLabel });
  }
  if (displayTitle && displayTitle !== kindLabel) {
    if (showKindLine) {
      nodeEl.createDiv({ cls: 'rp-protocol-editor-node-title', text: displayTitle });
    } else {
      const head = nodeEl.createDiv({ cls: 'rp-protocol-editor-node-head' });
      const dot = head.createSpan({ cls: 'rp-protocol-editor-node-dot' });
      dot.setAttr('aria-hidden', 'true');
      head.createDiv({ cls: 'rp-protocol-editor-node-title', text: displayTitle });
    }
  }
  if (node.kind === 'question' && node.fields['loop'] === true) {
    const badge = nodeEl.createDiv({ cls: 'rp-protocol-editor-node-loop-badge' });
    setIcon(badge, 'repeat');
    badge.setAttr('aria-label', t('protocolEditor.loopBadgeAriaLabel'));
  }
  if (isLegacyFreeTextAnswer(node)) {
    const badge = nodeEl.createDiv({ cls: 'rp-protocol-editor-node-free-text-badge' });
    setIcon(badge, 'triangle-alert');
    badge.setAttr('aria-label', t('protocolEditor.freeTextBadgeAriaLabel'));
  }
  const resizeHandle = nodeEl.createDiv({ cls: 'rp-protocol-editor-resize-handle' });
  resizeHandle.setAttr('aria-label', t('protocolEditor.resizeNodeLabel'));

  const activate = (event: Event) => {
    if ((event.target as HTMLElement).closest('.rp-protocol-editor-port') !== null) return;
    event.preventDefault();
    event.stopPropagation();
    edit();
  };
  nodeEl.addEventListener('dblclick', activate);
  nodeEl.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') activate(event);
  });
  return { nodeEl, resizeHandle, outputPort };
}
