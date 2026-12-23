import type { Translator } from '../../i18n';
import type { ProtocolNodeRecord } from '../../protocol/protocol-document';
import { outputPortSide, type LayoutDirection } from './geometry';
import { inlineValues } from './scenario';

interface CardActions {
  t: Translator;
  direction: LayoutDirection;
  readOnly: boolean;
  edit(node: ProtocolNodeRecord, trigger: HTMLElement): void;
  more(node: ProtocolNodeRecord): void;
  connect(node: ProtocolNodeRecord, row: HTMLElement, port: HTMLElement): void;
}

function isolate(element: HTMLElement): void {
  for (const type of ['mousedown', 'dblclick', 'keydown']) {
    element.addEventListener(type, event => event.stopPropagation());
  }
}

export function mountScenarioCard(card: HTMLElement, question: ProtocolNodeRecord, rows: ProtocolNodeRecord[], actions: CardActions): void {
  const { t } = actions;
  const title = card.querySelector<HTMLElement>('.rp-protocol-editor-node-title') ?? card.createDiv({ cls: 'rp-protocol-editor-node-title' });
  title.setText(inlineValues(question).text || t('protocolEditor.questionTextLabel'));
  if (!actions.readOnly) {
    title.setAttr('role', 'button');
    title.setAttr('tabindex', '0');
    title.setAttr('title', t('protocolEditor.inlineEdit'));
    isolate(title);
    title.addEventListener('click', () => actions.edit(question, title));
    title.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      actions.edit(question, title);
    });
  }
  if (!rows.length) return;
  card.addClass('rp-scenario-card');
  const list = card.createDiv({ cls: 'rp-scenario-list' });
  for (const answer of rows) {
    const row = list.createDiv({ cls: 'rp-scenario-row', attr: { 'data-node-id': answer.id, 'data-node-kind': 'answer' } });
    isolate(row);
    row.addEventListener('focusin', event => event.stopPropagation());
    const { label, text } = inlineValues(answer);
    const caption = label || text || t('protocolEditor.nodeKind.answer');
    const content = row.createEl('button', { cls: 'rp-scenario-caption', attr: { type: 'button', title: text || caption } });
    content.createSpan({ text: caption });
    if (text && text !== caption) content.createSpan({ cls: 'rp-scenario-preview', text });
    content.disabled = actions.readOnly;
    content.addEventListener('click', () => actions.edit(answer, content));
    if (!actions.readOnly) {
      const more = row.createEl('button', { cls: 'rp-scenario-more', text: '…', attr: { type: 'button', 'aria-label': t('protocolEditor.editNode') } });
      more.addEventListener('click', () => actions.more(answer));
    }
    const port = row.createDiv({ cls: 'rp-protocol-editor-port rp-protocol-editor-port-output', attr: {
      'data-node-id': answer.id, 'data-port-kind': 'output', 'data-port-side': outputPortSide(actions.direction),
      'aria-label': t('protocolEditor.outputPortLabel'),
    } });
    actions.connect(answer, row, port);
  }
}

interface InlineHost {
  t: Translator;
  own(dispose: () => void): () => void;
  save(values: ReturnType<typeof inlineValues>): Promise<boolean>;
}

function lockCanvas(form: HTMLElement): () => void {
  const edges = Array.from(form.closest('.rp-protocol-editor-viewport')?.querySelectorAll<SVGGElement>('.rp-protocol-editor-edge-group') ?? []);
  for (const edge of edges) edge.setAttr('tabindex', '-1');
  const blocked: HTMLElement[] = [];
  for (let child: HTMLElement | null = form; child && !child.hasClass('rp-protocol-editor-workspace'); child = child.parentElement) {
    for (const sibling of Array.from(child.parentElement?.children ?? [])) {
      if (sibling !== child && sibling instanceof HTMLElement && !sibling.inert) {
        blocked.push(sibling);
        sibling.inert = true;
      }
    }
  }
  return () => {
    form.remove();
    for (const element of blocked) element.inert = false;
    for (const edge of edges) edge.setAttr('tabindex', '0');
  };
}

function inlineControls(form: HTMLElement, node: ProtocolNodeRecord, t: Translator) {
  const values = inlineValues(node);
  form.createDiv({ cls: 'rp-scenario-prompt', text: t(node.kind === 'answer' ? 'protocolEditor.nodeKind.answer' : 'protocolEditor.nodeKind.question') });
  const label = node.kind === 'answer' ? form.createEl('input', { attr: {
    type: 'text', 'aria-label': t('protocolEditor.buttonLabel'), placeholder: t('protocolEditor.buttonLabel'),
  } }) : null;
  if (label) label.value = values.label;
  const prompt = t(label ? 'protocolEditor.insertText' : 'protocolEditor.questionTextLabel');
  const text = form.createEl('textarea', { attr: { rows: '3', 'aria-label': prompt, placeholder: prompt } });
  text.value = values.text;
  const footer = form.createDiv({ cls: 'rp-scenario-footer' });
  const cancel = footer.createEl('button', { text: t('protocolEditor.cancel'), attr: { type: 'button' } });
  const save = footer.createEl('button', { cls: 'mod-cta', text: t('protocolEditor.save'), attr: { type: 'button' } });
  const first = label ?? text;
  form.addEventListener('input', () => first.setAttr('aria-invalid', 'false'));
  return { first, text, label, cancel, save };
}

/** A local editor, anchored to the card. Other canvas controls cannot tear down
 * the draft while it is being typed or while the write is pending. */
export function editOnCard(card: HTMLElement, node: ProtocolNodeRecord, trigger: HTMLElement, host: InlineHost): void {
  const form = card.createDiv({ cls: 'rp-scenario-edit' });
  isolate(form);
  const close = host.own(lockCanvas(form));
  const { first, label, text, cancel, save } = inlineControls(form, node, host.t);
  let busy = false;
  const discard = () => {
    if (busy) return;
    close();
    trigger.focus({ preventScroll: true });
  };
  const submit = async () => {
    if (busy) return;
    if (!text.value.trim() && !label?.value.trim()) {
      first.setAttr('aria-invalid', 'true');
      first.focus();
      return;
    }
    busy = form.inert = true;
    try {
      if (await host.save({ text: text.value, label: label?.value ?? '' })) close();
    } finally {
      busy = form.inert = false;
      if (form.isConnected) text.focus();
    }
  };
  cancel.addEventListener('click', discard);
  save.addEventListener('click', submit);
  form.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Escape') discard();
    else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) void submit();
    else return;
    event.preventDefault();
  });
  first.focus();
}
