import type { Translator } from '../../i18n';
import type { ProtocolEdgeRecord } from '../../protocol/protocol-document';

interface QuestionActions {
  count: number;
  folded: boolean;
  toggle(): void;
  add?: () => void;
}

export function mountQuestionActions(node: HTMLElement, t: Translator, actions: QuestionActions): void {
  if (!actions.add && !actions.count) return;
  const bar = node.createDiv({ cls: 'rp-branch-actions' });
  // Native button activation must not also drag or edit the parent card.
  bar.addEventListener('mousedown', event => event.stopPropagation());
  bar.addEventListener('dblclick', event => event.stopPropagation());
  bar.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
  });
  if (actions.add) {
    const label = t('protocolEditor.addAnswer');
    const add = bar.createEl('button', {
      cls: 'rp-branch-add', text: '+', attr: { type: 'button', 'aria-label': label, title: label },
    });
    add.addEventListener('click', actions.add);
  }
  if (actions.count) {
    const label = t(actions.folded ? 'protocolEditor.expandAnswers' : 'protocolEditor.collapseAnswers', { count: String(actions.count) });
    const toggle = bar.createEl('button', {
      cls: 'rp-branch-fold', text: `${actions.folded ? '▸' : '▾'} ${actions.count}`,
      attr: { type: 'button', 'aria-label': label, title: label, 'aria-expanded': String(!actions.folded) },
    });
    toggle.addEventListener('click', actions.toggle);
  }
}

interface Link { edge?: SVGGElement; other: string; outgoing: boolean }

/** Highlight the incoming links and follow answer chains to the next decision.
 * Only touch elements on the old/new paths, not the entire canvas on each hover. */
export class BranchHighlight {
  private links = new Map<string, Link[]>();
  private active = new Set<Element>();
  private hovered?: string;
  private focused?: string;

  constructor(private readonly nodes: ReadonlyMap<string, HTMLElement>) {}

  bind(id: string, card: HTMLElement): void {
    card.addEventListener('mouseenter', () => { this.hovered = id; this.paint(); });
    card.addEventListener('mouseleave', () => { this.hovered = undefined; this.paint(); });
    card.addEventListener('focusin', () => { this.focused = id; this.paint(); });
    card.addEventListener('focusout', () => { this.focused = undefined; this.paint(); });
  }

  connect({ fromNodeId, toNodeId }: ProtocolEdgeRecord, edge?: SVGGElement): void {
    const add = (id: string, other: string, outgoing: boolean) => {
      const links = this.links.get(id) ?? [];
      links.push({ edge, other, outgoing });
      this.links.set(id, links);
    };
    add(fromNodeId, toNodeId, true);
    add(toNodeId, fromNodeId, false);
  }

  resetEdges(): void {
    this.links.clear();
    this.clear();
  }

  private clear(): void {
    for (const element of this.active) element.toggleClass('rp-branch-active', false);
    this.active.clear();
  }

  paint(): void {
    this.clear();
    const root = this.hovered ?? this.focused;
    if (!root) return;
    const queue = new Set([root]);
    for (const id of queue) {
      for (const { edge, other, outgoing } of this.links.get(id) ?? []) {
        if (!outgoing && id !== root) continue;
        const card = this.nodes.get(other);
        if (!card) continue;
        if (edge) this.active.add(edge);
        this.active.add(card);
        if (outgoing && card.getAttribute('data-node-kind') === 'answer') queue.add(other);
      }
    }
    for (const element of this.active) element.toggleClass('rp-branch-active', true);
  }
}
