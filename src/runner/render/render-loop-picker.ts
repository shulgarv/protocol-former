import { orderedOutgoingEdges } from '../../graph/edge-order';
import type { ProtocolGraph, RPEdge } from '../../graph/graph-model';
import { nodeLabel } from '../../graph/node-label';
import { createButton } from '../../utils/dom-helpers';
import type { AwaitingLoopPickState } from '../runner-state';
import { bindOption, type OptionHost } from './render-options';

export interface LoopPickerHost extends OptionHost {
  onChooseLoopBranch(edge: RPEdge, isExit: boolean): void | Promise<void>;
}

export function renderLoopPicker(
  textZone: HTMLElement,
  actionZone: HTMLElement,
  graph: ProtocolGraph | null,
  state: AwaitingLoopPickState,
  host: LoopPickerHost,
): boolean {
  if (graph === null) {
    host.renderError(['Internal error: graph not loaded.']);
    return false;
  }
  const node = graph.nodes.get(state.nodeId);
  if (node === undefined || node.kind !== 'question' || !node.loop) {
    host.renderError([`Looped question "${state.nodeId}" not found in graph.`]);
    return false;
  }
  if (node.questionText !== '') {
    textZone.createEl('p', { text: node.questionText, cls: 'rp-loop-header-text' });
  }

  const list = actionZone.createDiv({ cls: 'rp-loop-picker-list rp-stack-md' });
  // One action per edge, even if several branches lead to the same answer.
  for (const edge of orderedOutgoingEdges(graph, state.nodeId)) {
    const target = graph.nodes.get(edge.toNodeId);
    const exit = edge.isLoopExit === true;
    const targetCaption = target !== undefined ? nodeLabel(target) : edge.toNodeId;
    const accessibleTargetCaption = targetCaption.trim() !== '' ? targetCaption : edge.toNodeId;
    const caption = exit ? edge.label ?? '' : targetCaption;
    const button = createButton(list, {
      cls: exit ? 'rp-loop-exit-btn' : 'rp-loop-body-btn',
      text: caption,
      attr: caption.trim() === '' ? { 'aria-label': accessibleTargetCaption } : undefined,
    });
    bindOption(host, button, () => host.onChooseLoopBranch(edge, exit));
  }
  return true;
}
