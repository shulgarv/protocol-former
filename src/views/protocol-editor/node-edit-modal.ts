import { Notice } from 'obsidian';
import type { Translator } from '../../i18n';
import { isLegacyFreeTextAnswer, type ProtocolDocumentV1, type ProtocolEdgeRecord, type ProtocolNodeRecord } from '../../protocol/protocol-document';
import { orderItemsByOptionOrder } from './option-order';
import { mountOptionOrderChips, type OptionOrderChipItem } from '../option-order-chip-editor';
import { SnippetTreePicker, type SnippetTreePickerOptions, type SnippetTreePickerResult } from '../snippet-tree-picker';
import { mountAnswerDrafts } from './answer-drafts';
import { deriveProtocolEditorEdgeLabel } from './edge-rules';
import { createModalBackdropCloseGuard } from './modal-backdrop';
import { withNodeFields, type NodeEdit } from './node-edit';

interface NodeEditHost {
  t: Translator;
  doc: ProtocolDocumentV1 | null;
  snippetOptions(): Pick<SnippetTreePickerOptions, 'app' | 'snippetService' | 'rootPath'>;
  isCurrent(): boolean;
  isReadOnly(): boolean;
  own(dispose: () => void): () => void;
  commit(edit: NodeEdit): Promise<ProtocolDocumentV1 | null>;
  accept(doc: ProtocolDocumentV1, addedAnswers?: number): void;
  renderDocument(): void;
  reload(): Promise<void>;
  restoreNodeFocus(): void;
}

let nextNodeEditorDialogId = 0;

function optionOrderChipLabel(
  edge: ProtocolEdgeRecord,
  targetNode: ProtocolNodeRecord | undefined,
): string {
  // Authored non-blank edge label wins for all kinds; answer/snippet targets get
  // their default label via deriveProtocolEditorEdgeLabel. Question/text-block/
  // loop targets fall back to kind-aware on-disk fields mirroring `nodeLabel`
  // (node-label.ts) so chip captions match the runner's per-kind captions.
  // Labels are user-authored — never wrapped in t().
  const derived = deriveProtocolEditorEdgeLabel(targetNode, edge.label);
  if (derived !== undefined && derived.trim() !== '') return derived;
  if (targetNode === undefined) return edge.toNodeId;
  const kind = targetNode.kind;
  if (kind === 'question') {
    const qt = targetNode.fields['questionText'];
    if (typeof qt === 'string' && qt.trim() !== '') return qt;
  } else if (kind === 'text-block') {
    const content = targetNode.fields['content'];
    if (typeof content === 'string' && content.trim() !== '') return content.slice(0, 30);
  } else if (kind === 'loop-start') {
    const ll = targetNode.fields['loopLabel'];
    if (typeof ll === 'string' && ll.trim() !== '') return ll;
  }
  if (typeof targetNode.text === 'string' && targetNode.text.trim() !== '') return targetNode.text;
  return targetNode.id;
}

export function normalizeProtocolEditorSnippetFolderSelection(relativePath: string): string | undefined {
  const trimmed = relativePath.trim().replace(/^\/+|\/+$/g, '');
  return trimmed === '' ? undefined : trimmed;
}

function createAdvancedSettings(body: HTMLElement, node: ProtocolNodeRecord, t: Translator, titleId: string): HTMLElement {
  const toggle = body.createEl('button', {
    cls: 'rp-node-settings-toggle', text: t('protocolEditor.advanced'),
    attr: { type: 'button', 'aria-controls': `${titleId}-settings` },
  });
  const settings = body.createDiv({ cls: 'rp-node-settings', attr: { id: `${titleId}-settings` } });
  const expand = (show: boolean) => {
    toggle.setAttr('aria-expanded', String(show));
    settings.toggleClass('is-hidden', !show);
  };
  toggle.addEventListener('click', () => expand(toggle.getAttribute('aria-expanded') !== 'true'));
  expand(node.fields['loop'] === true || node.fields['startPointEnabled'] === true
    || node.fields['separator'] !== undefined || node.fields['snippetSeparator'] !== undefined);
  return settings;
}

export interface NodeEditOptions {
  autofocusFirstTextField?: boolean;
  addAnswer?: boolean;
}

export function openNodeEditModal(
  host: NodeEditHost,
  node: ProtocolNodeRecord,
  options?: NodeEditOptions,
): void {
  // Keep this local overlay: public Modal exposes close/onClose, not a
  // cancellable close request or pointer-origin backdrop contract. Migrating
  // here would change established gesture/lifecycle semantics (PF-08).
  const { t, restoreNodeFocus } = host;

  const modalEl = document.body.createDiv({ cls: 'rp-protocol-editor-modal-backdrop' });
  const modal = modalEl.createDiv({ cls: 'rp-protocol-editor-modal' });

  const header = modal.createDiv({ cls: 'rp-protocol-editor-modal-header' });
  const titleId = `rp-node-editor-title-${++nextNodeEditorDialogId}`;
  const hasContent = node.kind === 'question' || node.kind === 'answer' || node.kind === 'snippet' || node.kind === 'text-block';
  const title = hasContent ? t(`protocolEditor.nodeKind.${node.kind}`) : t('protocolEditor.editNode');
  header.createEl('h3', { text: title, attr: { id: titleId } });
  const closeBtn = header.createEl('button', { cls: 'rp-protocol-editor-modal-close', text: '✕', attr: { 'aria-label': t('protocolEditor.close') } });
  modal.setAttr('role', 'dialog');
  modal.setAttr('aria-modal', 'true');
  modal.setAttr('aria-labelledby', titleId);
  modal.setAttr('tabindex', '-1');
  let disposed = false;
  let busy = false;
  let confirmation: HTMLElement | null = null;
  let cancelConfirmation: (() => void) | null = null;
  const alive = () => !disposed && host.isCurrent();
  const rawControls: Array<() => unknown> = [];
  const snapshot = () => JSON.stringify(rawControls.map(read => read()));
  let baseline = '';
  let requestClose: () => void = () => {};
  let closeActiveSnippetTargetPicker: (() => void) | null = null;
  let optionOrderChipHandle: { destroy(): void } | null = null;
  let refreshBeforeRestore = false;
  // Owner switch/unload is forced teardown, not a cancellable user close.
  const dispose = host.own(() => {
    if (disposed) return;
    disposed = true;
    confirmation?.remove();
    confirmation = null;
    if (closeActiveSnippetTargetPicker !== null) {
      closeActiveSnippetTargetPicker();
      closeActiveSnippetTargetPicker = null;
    }
    optionOrderChipHandle?.destroy();
    optionOrderChipHandle = null;
    modalEl.remove();
    if (!refreshBeforeRestore && host.isCurrent()) restoreNodeFocus();
  });
  const containFocus = (event: KeyboardEvent, root: HTMLElement) => {
    if (event.defaultPrevented) return; // Respect the picker's search/tree handoff.
    const candidates = Array.from(root.querySelectorAll<HTMLElement>('button, input, textarea, select, [tabindex]'))
      .filter(el => !el.hasAttribute('disabled') && el.tabIndex >= 0 && !el.closest('.is-hidden') && !el.closest('[hidden], [inert]') && el.getAttribute('type') !== 'hidden');
    if (candidates.length === 0) { event.preventDefault(); root.focus(); return; }
    const index = candidates.indexOf(document.activeElement as HTMLElement);
    const next = event.shiftKey ? (index <= 0 ? candidates.length - 1 : index - 1) : (index + 1) % candidates.length;
    event.preventDefault(); candidates[next]?.focus();
  };
  modalEl.setAttr('tabindex', '-1');
  modalEl.addEventListener('keydown', (e: KeyboardEvent) => {
    if (!alive()) return;
    if (e.key === 'Tab' && closeActiveSnippetTargetPicker === null && confirmation === null) containFocus(e, modal);
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    if (closeActiveSnippetTargetPicker !== null) {
      closeActiveSnippetTargetPicker();
      return;
    }
    if (confirmation !== null) { cancelConfirmation?.(); return; }
    requestClose();
  });
  closeBtn.addEventListener('click', () => requestClose());

  const body = modal.createDiv({ cls: 'rp-protocol-editor-modal-body' });

  const textControls: Array<{ key: string; value: () => string | boolean | string[] | undefined }> = [];
  const firstEditableField: Array<HTMLInputElement | HTMLTextAreaElement> = [];
  const addInput = (key: string, label: string, value: unknown, multiline = false): void => {
    const field = body.createDiv({ cls: 'rp-protocol-editor-modal-field' });
    const controlId = `${titleId}-${key}`;
    field.createEl('label', { text: label, attr: { for: controlId } });
    const initialValue = typeof value === 'string' ? value : '';
    if (multiline) {
      const input = field.createEl('textarea') as HTMLTextAreaElement;
      input.setAttr('id', controlId);
      input.value = initialValue;
      rawControls.push(() => input.value);
      // Multiline node-body fields (questionText/answerText/content)
      // intentionally preserve an empty string. Empty answerText is a valid
      // skip-like answer, not an instruction to fall back to stale node.text.
      textControls.push({ key, value: () => input.value });
      if (firstEditableField.length === 0) firstEditableField.push(input);
    } else {
      const input = field.createEl('input', { attr: { type: 'text', value: initialValue } }) as HTMLInputElement;
      input.setAttr('id', controlId);
      input.value = initialValue;
      rawControls.push(() => input.value);
      textControls.push({ key, value: () => input.value || undefined });
      if (firstEditableField.length === 0) firstEditableField.push(input);
    }
  };
  const addStartPointCheckbox = (parent: HTMLElement): HTMLInputElement => {
    const field = parent.createDiv({ cls: 'rp-protocol-editor-modal-field rp-protocol-editor-modal-checkbox-field rp-protocol-editor-modal-start-point-field' });
    const label = field.createEl('label');
    const input = label.createEl('input', { attr: { type: 'checkbox' } }) as HTMLInputElement;
    input.checked = node.fields['startPointEnabled'] === true;
    rawControls.push(() => input.checked);
    label.createSpan({ text: t('protocolEditor.startPointEnabledLabel') });
    textControls.push({ key: 'startPointEnabled', value: () => input.checked ? true : undefined });

    // Optional per-node label shown by the "start from specific node" picker
    // instead of the node's own caption. Only persisted while enabled.
    let labelInput: HTMLInputElement | null = null;
    const labelField = parent.createDiv({
      cls: 'rp-protocol-editor-modal-field rp-protocol-editor-modal-start-point-label-field',
    });
    const controlId = `${titleId}-startPointLabel`;
    labelField.createEl('label', { text: t('protocolEditor.startPointCustomLabelLabel'), attr: { for: controlId } });
    labelInput = labelField.createEl('input', {
      attr: {
        id: controlId,
        type: 'text',
        value: typeof node.fields['startPointLabel'] === 'string' ? node.fields['startPointLabel'] as string : '',
        placeholder: t('protocolEditor.startPointCustomLabelPlaceholder'),
      },
    }) as HTMLInputElement;
    rawControls.push(() => labelInput.value);
    if (firstEditableField.length === 0 && input.checked) firstEditableField.push(labelInput);
    textControls.push({
      key: 'startPointLabel',
      value: () => {
        if (!input.checked) return undefined;
        const trimmed = labelInput.value.trim();
        return trimmed === '' ? undefined : trimmed;
      },
    });
    const syncLabelVisibility = () => labelField.toggleClass('is-hidden', !input.checked);
    input.addEventListener('change', syncLabelVisibility);
    syncLabelVisibility();
    return input;
  };

  const addLoopToggle = (parent: HTMLElement) => {
    const field = parent.createDiv({ cls: 'rp-protocol-editor-modal-field rp-protocol-editor-checkbox-field' });
    const label = field.createEl('label');
    const input = label.createEl('input', { attr: { type: 'checkbox' } }) as HTMLInputElement;
    input.checked = node.fields['loop'] === true;
    rawControls.push(() => input.checked);
    label.createSpan({ text: t('protocolEditor.loopToggleLabel') });
    textControls.push({ key: 'loop', value: () => input.checked ? true : undefined });
  };

  const addOptionOrderChips = (nodeRecord: ProtocolNodeRecord) => {
    const outgoing = (host.doc?.edges ?? []).filter((e) => e.fromNodeId === nodeRecord.id);
    if (outgoing.length === 0) return;
    const nodeById = new Map((host.doc?.nodes ?? []).map((n) => [n.id, n] as [string, ProtocolNodeRecord]));
    const items: OptionOrderChipItem[] = outgoing.map((e) => ({
      id: e.id,
      label: optionOrderChipLabel(e, nodeById.get(e.toNodeId)),
    }));
    const optionOrderRaw = nodeRecord.fields['optionOrder'];
    const originalOptionOrder = Array.isArray(optionOrderRaw)
      ? optionOrderRaw.filter((v): v is string => typeof v === 'string')
      : undefined;
    const originallyPresent = originalOptionOrder !== undefined;
    const draft = orderItemsByOptionOrder(items, originalOptionOrder);
    rawControls.push(() => draft.map(item => item.id));
    // FR-5/FR-9/backward-compat: persist only when the user reordered (modified)
    // OR the question already had an optionOrder — so saving a legacy question
    // without reordering does NOT activate the interleaved renderer (existing
    // protocols keep their grouped rendering) and does NOT scrub the field.
    // When the user reorders, preserve any original stale ids (edges since
    // deleted/reassigned) appended after the reordered live ids — stale ids are
    // filtered at render, never cleaned on write (FR-9).
    let modified = false;
    const container = body.createDiv();
    optionOrderChipHandle = mountOptionOrderChips(container, draft, () => { modified = true; }, { t });
    textControls.push({
      key: 'optionOrder',
      value: () => {
        if (!modified && !originallyPresent) return undefined;     // legacy save, no reorder → omit (fallback preserved)
        if (!modified) return originalOptionOrder;                 // originally present, untouched → preserve verbatim (incl. stale ids)
        const draftIds = draft.map((i) => i.id);
        const liveIds = new Set(draftIds);
        const stale = (originalOptionOrder ?? []).filter((id) => !liveIds.has(id));
        return [...draftIds, ...stale];                            // reordered: live ids + preserved stale
      },
    });
  };

  const addSeparator = (parent: HTMLElement, key: string, label: string, value: unknown) => {
    const field = parent.createDiv({ cls: 'rp-protocol-editor-modal-field' });
    const controlId = `${titleId}-${key}`;
    field.createEl('label', { text: label, attr: { for: controlId } });
    const select = field.createEl('select') as HTMLSelectElement;
    select.setAttr('id', controlId);
    const options: Array<[string, string]> = [['', t('protocolEditor.useGlobalSeparator')], ['newline', t('settings.newline')], ['space', t('settings.space')]];
    for (const [optionValue, optionLabel] of options) {
      select.createEl('option', { attr: { value: optionValue }, text: optionLabel });
    }
    select.value = value === 'newline' || value === 'space' ? value : '';
    rawControls.push(() => select.value);
    textControls.push({ key, value: () => (select.value === 'newline' || select.value === 'space') ? select.value : undefined });
  };

  const addSnippetTargetPicker = (folderValue: unknown, fileValue: unknown) => {
    let selectedFolder = normalizeProtocolEditorSnippetFolderSelection(typeof folderValue === 'string' ? folderValue : '');
    let selectedFile = normalizeProtocolEditorSnippetFolderSelection(typeof fileValue === 'string' ? fileValue : '');
    if (selectedFile !== undefined) selectedFolder = undefined;
    rawControls.push(() => [selectedFolder, selectedFile]);
    type SelectedSnippetTarget = { kind: 'folder' | 'file'; path: string } | null;

    const field = body.createDiv({ cls: 'rp-protocol-editor-modal-field rp-protocol-editor-snippet-target-field' });
    const targetLabelId = `${titleId}-snippetTarget`;
    field.createDiv({ cls: 'rp-protocol-editor-modal-field-label', text: t('protocolEditor.snippetTargetLabel'), attr: { id: targetLabelId } });
    field.setAttr('role', 'group');
    field.setAttr('aria-labelledby', targetLabelId);

    const summary = field.createDiv({ cls: 'rp-protocol-editor-snippet-target-summary' });
    const summaryKind = summary.createSpan({ cls: 'rp-protocol-editor-snippet-target-kind' });
    const summaryPath = summary.createSpan({ cls: 'rp-protocol-editor-snippet-target-path' });

    const actions = field.createDiv({ cls: 'rp-protocol-editor-snippet-target-actions' });
    const browseBtn = actions.createEl('button', {
      cls: 'rp-protocol-editor-modal-btn',
      text: t('protocolEditor.browseSnippetTarget'),
      attr: { type: 'button' },
    });
    const clearBtn = actions.createEl('button', {
      cls: 'rp-protocol-editor-modal-btn',
      text: t('protocolEditor.clearSnippetTarget'),
      attr: { type: 'button' },
    });

    const currentTarget = (): SelectedSnippetTarget => {
      if (selectedFile !== undefined) return { kind: 'file', path: selectedFile };
      if (selectedFolder !== undefined) return { kind: 'folder', path: selectedFolder };
      return null;
    };

    const renderSummary = () => {
      const target = currentTarget();
      clearBtn.toggleAttribute('disabled', target === null);
      if (target === null) {
        summaryKind.setText(t('protocolEditor.noSnippetTarget'));
        summaryPath.setText(t('protocolEditor.snippetTargetHelp'));
        summary.toggleClass('is-empty', true);
        return;
      }
      summaryKind.setText(target.kind === 'folder'
        ? t('protocolEditor.snippetFolderTarget')
        : t('protocolEditor.snippetFileTarget'));
      summaryPath.setText(target.path);
      summary.toggleClass('is-empty', false);
    };

    const applySelection = (result: SnippetTreePickerResult) => {
      const normalized = normalizeProtocolEditorSnippetFolderSelection(result.relativePath);
      if (result.kind === 'folder') {
        selectedFolder = normalized;
        selectedFile = undefined;
      } else {
        selectedFile = normalized;
        selectedFolder = undefined;
      }
      renderSummary();
    };

    const openBrowseModal = () => {
      if (!alive() || busy || confirmation !== null || closeActiveSnippetTargetPicker !== null) return;

      const pickerBackdrop = document.body.createDiv({
        cls: 'rp-protocol-editor-modal-backdrop rp-protocol-editor-snippet-target-picker-backdrop',
      });
      pickerBackdrop.setAttr('tabindex', '-1');

      const pickerShell = pickerBackdrop.createDiv({ cls: 'rp-protocol-editor-modal rp-protocol-editor-snippet-target-picker-shell' });
      const pickerTitleId = `${titleId}-picker-${++nextNodeEditorDialogId}`;
      pickerShell.setAttr('role', 'dialog');
      pickerShell.setAttr('aria-modal', 'true');
      pickerShell.setAttr('aria-labelledby', pickerTitleId);
      pickerShell.setAttr('tabindex', '-1');
      const pickerHeader = pickerShell.createDiv({ cls: 'rp-protocol-editor-modal-header' });
      pickerHeader.createEl('h3', { text: t('protocolEditor.browseSnippetTargetTitle'), attr: { id: pickerTitleId } });
      const pickerCloseBtn = pickerHeader.createEl('button', {
        cls: 'rp-protocol-editor-modal-close',
        text: '✕',
        attr: { 'aria-label': t('protocolEditor.close') },
      });

      const pickerBody = pickerShell.createDiv({ cls: 'rp-protocol-editor-modal-body rp-protocol-editor-snippet-target-picker-body' });
      pickerBody.createDiv({ cls: 'rp-protocol-editor-snippet-target-picker-help', text: t('protocolEditor.snippetTargetHelp') });
      const pickerHost = pickerBody.createDiv({ cls: 'rp-stp-modal-host rp-protocol-editor-snippet-target-picker-modal' });

      let picker: SnippetTreePicker | null = null;
      let closed = false;
      const closePicker = (options?: { restoreFocus?: boolean }) => {
        if (closed) return;
        closed = true;
        if (picker !== null) {
          picker.unmount();
          picker = null;
        }
        pickerBackdrop.remove();
        if (closeActiveSnippetTargetPicker === closePicker) closeActiveSnippetTargetPicker = null;
        if (options?.restoreFocus === false) return;
        window.requestAnimationFrame(() => {
          const active = document.activeElement as HTMLElement | null;
          if (active?.isConnected && active !== document.body) return;
          if (alive() && confirmation === null && closeActiveSnippetTargetPicker === null && browseBtn.isConnected) browseBtn.focus({ preventScroll: true });
        });
      };

      picker = new SnippetTreePicker({
        ...host.snippetOptions(),
        container: pickerHost,
        mode: 'both',
        initialSelection: selectedFile ?? selectedFolder,
        t,
        onSelect: (result) => {
          if (closed || !alive() || busy || !modalEl.isConnected) {
            closePicker({ restoreFocus: false });
            return;
          }
          applySelection(result);
          closePicker();
        },
      });
      closeActiveSnippetTargetPicker = closePicker;

      pickerCloseBtn.addEventListener('click', () => closePicker());
      const pickerBackdropGuard = createModalBackdropCloseGuard(pickerBackdrop);
      pickerBackdrop.addEventListener('pointerdown', pickerBackdropGuard.onPointerDown);
      pickerBackdrop.addEventListener('click', (e) => {
        if (pickerBackdropGuard.shouldCloseOnClick(e)) closePicker();
      });
      pickerBackdrop.addEventListener('keydown', (e: KeyboardEvent) => {
        if (closed || !alive()) return;
        if (e.key === 'Tab') containFocus(e, pickerShell);
        if (e.key !== 'Escape') return;
        e.preventDefault();
        e.stopPropagation();
        closePicker();
      });

      pickerCloseBtn.focus({ preventScroll: true });
      void picker.mount();
      window.setTimeout(() => {
        if (closed || !alive() || document.activeElement !== pickerCloseBtn) return;
        const searchInput = pickerBackdrop.querySelector('.rp-stp-search-input') as HTMLElement | null;
        if (pickerBackdrop.isConnected && confirmation === null) (searchInput ?? pickerCloseBtn).focus({ preventScroll: true });
      }, 0);
    };

    browseBtn.addEventListener('click', openBrowseModal);
    clearBtn.addEventListener('click', () => {
      if (!alive() || busy || confirmation !== null) return;
      selectedFolder = undefined;
      selectedFile = undefined;
      renderSummary();
    });

    renderSummary();
    textControls.push({ key: 'subfolderPath', value: () => selectedFolder });
    textControls.push({ key: 'snippetPath', value: () => selectedFile });
  };

  let answers: ReturnType<typeof mountAnswerDrafts> | undefined;
  switch (node.kind) {
    case 'question':
      addInput('questionText', t('protocolEditor.questionTextLabel'), node.fields['questionText'] ?? node.text, true);
      addOptionOrderChips(node);
      answers = mountAnswerDrafts(body, t, titleId, () => alive() && !busy && !confirmation && !host.isReadOnly());
      rawControls.push(answers.read);
      break;
    case 'answer': {
      const legacy = isLegacyFreeTextAnswer(node);
      const label = node.fields['displayLabel'] ?? node.fields['radiprotocol_displayLabel'];
      const text = node.fields['answerText'] ?? node.fields['radiprotocol_answerText'] ?? node.text;
      if (legacy) {
        body.createDiv({ cls: 'rp-protocol-editor-modal-help', text: t('protocolEditor.legacyAnswerHelp') });
        // Only an explicit save converts the node. Never prefill report text from a prompt.
        textControls.push({ key: 'freeText', value: () => undefined }, { key: 'radiprotocol_freeText', value: () => undefined });
      }
      addInput('displayLabel', t('protocolEditor.answerButtonLabelLabel'), legacy ? label || text : label);
      addInput('answerText', t('protocolEditor.answerTextLabel'), legacy ? '' : text, true);
      break;
    }
    case 'text-block':
      addInput('content', t('protocolEditor.contentLabel'), node.fields['content'] ?? node.text, true);
      break;
    case 'snippet':
      addSnippetTargetPicker(node.fields['subfolderPath'], node.fields['snippetPath']);
      addInput('snippetLabel', t('protocolEditor.snippetNodeLabelLabel'), node.fields['snippetLabel']);
      break;
    case 'start':
    case 'loop-start':
    case 'loop-end':
    case null:
      body.createDiv({ cls: 'rp-protocol-editor-modal-help', text: t('protocolEditor.noEditableFields') });
      break;
  }

  const settings = hasContent ? createAdvancedSettings(body, node, t, titleId) : body;
  if (hasContent) {
    if (node.kind === 'question') addLoopToggle(settings);
    if (node.kind === 'answer') addSeparator(settings, 'separator', t('protocolEditor.answerSeparatorLabel'), node.fields['separator']);
    if (node.kind === 'text-block') addSeparator(settings, 'separator', t('protocolEditor.textSeparatorLabel'), node.fields['separator']);
    if (node.kind === 'snippet') addSeparator(settings, 'snippetSeparator', t('protocolEditor.snippetSeparatorLabel'), node.fields['snippetSeparator']);
  }
  addStartPointCheckbox(settings);

  const footer = modal.createDiv({ cls: 'rp-protocol-editor-modal-footer' });
  const deleteBtn = footer.createEl('button', {
    cls: 'rp-protocol-editor-modal-btn rp-protocol-editor-modal-btn-danger',
    text: t('protocolEditor.delete'),
  });
  const actionBtns = footer.createDiv({ cls: 'modal-actions' });
  const cancelBtn = actionBtns.createEl('button', {
    cls: 'rp-protocol-editor-modal-btn',
    text: t('protocolEditor.cancel'),
  });
  const saveBtn = actionBtns.createEl('button', {
    cls: 'rp-protocol-editor-modal-btn rp-protocol-editor-modal-btn-primary',
    text: t(isLegacyFreeTextAnswer(node) ? 'protocolEditor.convertAnswer' : 'protocolEditor.save'),
  });

  cancelBtn.addEventListener('click', () => requestClose());
  if (options?.addAnswer) answers?.append();
  baseline = snapshot();

  const save = async () => {
    if (!alive() || busy || host.isReadOnly()) return;
    if (answers && !answers.validate()) {
      new Notice(t('runnerEdit.emptyAnswer'));
      return;
    }
    const additions = answers?.read();
    const savingSnapshot = snapshot();
    const nextFields: Record<string, unknown> = { ...node.fields };
    for (const control of textControls) {
      const value = control.value();
      if (value === undefined) delete nextFields[control.key];
      else nextFields[control.key] = value;
    }
    const updatedNode = withNodeFields(node, nextFields);

    busy = true;
    try {
      // New branches are append-only. Freeze this batch until acknowledgement so
      // a follow-up save cannot accidentally submit the same drafts twice.
      if (additions?.length) body.inert = true;
      const updated = await host.commit({ type: 'save', node: updatedNode, answers: additions });
      if (updated === null || !alive()) return;
      baseline = savingSnapshot;
      host.accept(updated, additions?.length);
      if (snapshot() !== savingSnapshot) {
        // Project the confirmed write without rebuilding/losing newer form input.
        host.renderDocument();
        return;
      }
      refreshBeforeRestore = true;
      dispose();
      new Notice(t('protocolEditor.nodeSaved'));
      void host.reload().then(restoreNodeFocus);
    } catch (err) {
      if (alive()) new Notice(t('protocolEditor.saveFailed', { error: String(err) }));
    } finally {
      if (additions?.length) body.inert = false;
      busy = false;
    }
  };
  saveBtn.addEventListener('click', async () => { if (confirmation === null) await save(); });

  const showConfirmation = (kind: 'dirty' | 'delete') => {
    if (!alive() || busy || confirmation !== null) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const wrap = document.body.createDiv({ cls: 'rp-protocol-editor-modal-backdrop' });
    const dialog = wrap.createDiv({ cls: 'rp-protocol-editor-modal rp-protocol-editor-dirty-confirm' });
    dialog.setAttr('role', 'dialog');
    dialog.setAttr('aria-modal', 'true');
    dialog.setAttr('tabindex', '-1');
    const title = t(kind === 'dirty' ? 'protocolEditor.unsavedNodeTitle' : 'protocolEditor.deleteNodeConfirm');
    const confirmationTitleId = `rp-node-editor-confirm-title-${++nextNodeEditorDialogId}`;
    dialog.setAttr('aria-labelledby', confirmationTitleId);
    dialog.createEl('h3', { text: title, attr: { id: confirmationTitleId } });
    confirmation = wrap;
    const dismiss = () => {
      if (!alive() || busy || confirmation !== wrap) return;
      wrap.remove(); confirmation = null; cancelConfirmation = null;
      // A backdrop-origin close request must not restore focus outside the dialog.
      if (previousFocus?.isConnected && modal.contains(previousFocus)) previousFocus.focus({ preventScroll: true });
      else closeBtn.focus({ preventScroll: true });
    };
    cancelConfirmation = dismiss;
    const cancel = dialog.createEl('button', { text: t('protocolEditor.cancel') });
    cancel.addEventListener('click', dismiss);
    const confirm = dialog.createEl('button', {
      text: t(kind === 'dirty' ? 'protocolEditor.discardNode' : 'protocolEditor.confirmDelete'),
    });
    confirm.addEventListener('click', async () => {
      if (!alive() || busy || confirmation !== wrap) return;
      if (kind === 'dirty') { dispose(); return; }
      if (host.isReadOnly()) return;
      busy = true;
      try {
        const updated = await host.commit({ type: 'delete', id: node.id });
        if (updated === null || !alive()) return;
        host.accept(updated);
        refreshBeforeRestore = true;
        dispose();
        new Notice(t('protocolEditor.nodeDeleted'));
        void host.reload().then(restoreNodeFocus);
      } catch (err) {
        if (alive()) new Notice(t('protocolEditor.deleteFailed', { error: String(err) }));
      } finally { busy = false; }
    });
    if (kind === 'dirty') {
      const saveConfirm = dialog.createEl('button', { text: t('protocolEditor.save') });
      saveConfirm.addEventListener('click', async () => {
        if (!alive() || busy || confirmation !== wrap) return;
        dismiss();
        await save();
      });
    }
    wrap.addEventListener('keydown', (event: KeyboardEvent) => {
      if (!alive() || confirmation !== wrap) return;
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); dismiss(); }
      if (event.key === 'Tab') containFocus(event, dialog);
    });
    cancel.focus({ preventScroll: true });
  };
  requestClose = () => {
    if (!alive() || busy || confirmation !== null) return;
    if (snapshot() === baseline) dispose();
    else showConfirmation('dirty');
  };
  deleteBtn.addEventListener('click', () => {
    if (!host.isReadOnly()) showConfirmation('delete');
  });

  const backdropGuard = createModalBackdropCloseGuard(modalEl);
  modalEl.addEventListener('pointerdown', backdropGuard.onPointerDown);
  modalEl.addEventListener('click', (e) => {
    if (backdropGuard.shouldCloseOnClick(e)) requestClose();
  });

  // Ordinary editing starts on the safe close control; new-node creation
  // retains its existing select-first-field workflow.
  if (options?.addAnswer && answers) return; // The new answer already owns focus.
  closeBtn.focus({ preventScroll: true });
  if (options?.autofocusFirstTextField && firstEditableField.length > 0) {
    const field = firstEditableField[0]!;
    window.setTimeout(() => {
      if (alive() && confirmation === null && closeActiveSnippetTargetPicker === null && modalEl.isConnected && !field.closest('.is-hidden') && document.activeElement === closeBtn) { field.focus(); field.select(); }
    }, 0);
  }
}
