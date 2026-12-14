// settings.ts
import type { App } from 'obsidian';
import { PluginSettingTab, Setting, Notice } from 'obsidian';
import type RadiProtocolPlugin from './main';
import { FolderSuggest } from './views/folder-suggest';
import { getHiddenMenuCommands, PLUGIN_MENU_ACTIONS, type PluginMenuCommandId } from './views/plugin-menu-actions';
import { DONATE_WALLETS } from './donate/wallets';
import { normalizeProtocolFolderPath } from './protocol/protocol-file-resolver';
import { assertNoTraversal } from './library/library-paths';
import {
  countInvalidPhrases,
  DEFAULT_TEXT_EXPANSION_PHRASES,
  isValidTrigger,
  phraseMatchesQuery,
  type ExpansionRule,
} from './expansion/rules';
import { DEFAULT_UI_SCALE, MAX_UI_SCALE, MIN_UI_SCALE, normalizeUiScale } from './utils/ui-scale';

/** Phase 67 (D-05): renamed from InlineRunnerPosition; width/height optional for back-compat (D-06).
 *  Existing on-disk records have only {left, top}; missing width/height fall back to
 *  INLINE_RUNNER_DEFAULT_WIDTH (360) / INLINE_RUNNER_DEFAULT_HEIGHT (240) in the modal layer.
 *  Settings field name `inlineRunnerPosition` is intentionally NOT renamed — preserves
 *  on-disk back-compat per Standing Pitfall #11. */
export interface InlineRunnerLayout {
  left: number;
  top: number;
  width?: number;
  height?: number;
}

export type ButtonScaleSetting = 'menuButtonScale' | 'sidebarButtonScale';
type ScaleSetting = ButtonScaleSetting | 'runnerDraftScale';

export function applyButtonScale(el: HTMLElement, value: unknown): void {
  el.setCssProps({ '--rp-button-scale': String(normalizeUiScale(value) / 100) });
}

export interface RadiProtocolSettings {
  /** Vault-relative path for snippet JSON files (D-15, SNIP-08). Default: .radiprotocol/snippets */
  snippetFolderPath: string;
  /** Phase 33 (D-17): Tree-view expanded-folder paths, persisted across sessions. */
  snippetTreeExpandedPaths: string[];
  /** Vault-relative folder scanned for .rp.json protocol files. Default: '' (empty). */
  protocolFolderPath: string;
  /** Separator inserted before each new text chunk in the runner (D-08, SEP-01). Default: 'newline'. */
  textSeparator: 'newline' | 'space';
  /** Legacy preference for installs predating the presentation selector. */
  useSidebarRunner?: boolean;
  runnerPresentation?: 'floating' | 'sidebar' | 'integrated';
  integratedRunnerFollow?: boolean;
  /** Percentage of the default button size, independent for the two sidebar views. */
  menuButtonScale?: number;
  sidebarButtonScale?: number;
  /** Hidden only in the plugin menu, not in the palette. Missing = all visible. */
  hiddenMenuCommands?: PluginMenuCommandId[];
  /** Show the session-only conclusion scratchpad in the runner. Absent = enabled. */
  enableRunnerDraft?: boolean;
  /** Percentage of the default conclusion draft size in either presentation. */
  runnerDraftScale?: number;
  /** Start each runner session with the keyboard hint row visible. Absent = enabled. */
  showRunnerKeyHints?: boolean;
  /** Phase 60 (D-01): Last dragged inline runner position; Phase 67 (D-05/D-06) extended with optional width/height. */
  inlineRunnerPosition?: InlineRunnerLayout | null;
  /** Phase 84 (I18N-01): UI language. Default 'en' for new installs; existing installs without this key default to 'ru' for backward compat. */
  locale: 'en' | 'ru';
  /** Slice 9 — community library registry endpoint override (advanced).
   *  Empty/undefined → bundled REGISTRY_URLS list.
   *  Non-https/invalid URLs are normalized to '' by the registry client,
   *  which makes the catalog unavailable. */
  libraryRegistryUrl?: string;
  /** Library submission bookkeeping: last submitted release version per packageId,
   *  so the export modal can auto-suggest the next version (+0.0.1). Legacy
   *  advisory field (Stage D): kept for backward compat, superseded by
   *  librarySubmissionBindings as the identity/version source of truth. */
  libraryLastSubmittedVersions?: Record<string, string>;
  /** Stage D — persistent submission identity: binding key
   *  `<registryKey>|<protocolDoc.id>` → { packageId, lastAcceptedVersion? }.
   *  Path is a hint, NOT identity: renaming a protocol file must not create a
   *  new package, and a title change must not re-derive the packageId. Written
   *  only after a confirmed API result (cancel/error never bumps the version). */
  librarySubmissionBindings?: Record<string, { packageId: string; lastAcceptedVersion?: string }>;
  /** Last vault folder used for a local package export (empty = never exported). */
  libraryLastExportFolder?: string;
  /** Typed text expansion (the Substitutions / Text Snippets replacement). Absent = off. */
  textExpansionEnabled?: boolean;
  /** Structured phrase list edited on its own settings page. */
  textExpansionPhrases?: ExpansionRule[];
  /** Also expand inside the note editor. Absent = true. */
  textExpansionInEditor?: boolean;
  /** @deprecated 3.6.21 text format; read once by main.ts and replaced by textExpansionPhrases. */
  textExpansionRules?: string;
  /** @deprecated 3.6.21 global mode; read once by main.ts and replaced by per-phrase modes. */
  textExpansionMode?: 'auto' | 'delimiter';
}

export function runnerPresentation(settings: RadiProtocolSettings) {
  const mode = settings.runnerPresentation;
  return mode === 'sidebar' || mode === 'integrated' || mode === 'floating'
    ? mode : settings.useSidebarRunner === true ? 'sidebar' : 'floating';
}

export const DEFAULT_SETTINGS: RadiProtocolSettings = {
  snippetFolderPath: 'Snippets',
  snippetTreeExpandedPaths: [],
  protocolFolderPath: 'Protocols',
  textSeparator: 'newline',
  useSidebarRunner: false,
  integratedRunnerFollow: true,
  menuButtonScale: DEFAULT_UI_SCALE,
  sidebarButtonScale: DEFAULT_UI_SCALE,
  enableRunnerDraft: true,
  runnerDraftScale: DEFAULT_UI_SCALE,
  showRunnerKeyHints: true,
  inlineRunnerPosition: null,
  locale: 'en',
  libraryRegistryUrl: '',
  libraryLastSubmittedVersions: {},
  librarySubmissionBindings: {},
  libraryLastExportFolder: '',
  textExpansionEnabled: false,
  textExpansionPhrases: DEFAULT_TEXT_EXPANSION_PHRASES.map((phrase) => ({ ...phrase })),
  textExpansionInEditor: true,
};

type SettingsPage = 'main' | 'phrases';

type StoragePaths = Pick<RadiProtocolSettings, 'protocolFolderPath' | 'snippetFolderPath'>;

/** Keep the existing slash/empty semantics, but reject traversal and OS/URI paths. */
function normalizeStoragePath(raw: string): string | null {
  const hasControl = Array.from(raw).some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127);
  if (hasControl || /[:*?"<>|]/.test(raw) || /^\s*(?:\/\/|\\\\)/.test(raw)) return null;
  return assertNoTraversal(normalizeProtocolFolderPath(raw));
}

interface PhraseRowEntry {
  phrase: ExpansionRule;
  rowEl: HTMLElement;
  triggerInputEl: HTMLInputElement;
}

export class RadiProtocolSettingsTab extends PluginSettingTab {
  private readonly plugin: RadiProtocolPlugin;
  private page: SettingsPage = 'main';
  private expansionSaveTimer: ReturnType<typeof setTimeout> | null = null;
  private phrasesStatusEl: HTMLElement | null = null;
  /** Search text; deleting a row re-renders and keeps it, adding a row clears it. */
  private phraseSearchQuery = '';
  private phraseRows: PhraseRowEntry[] = [];
  private phraseNoMatchesEl: HTMLElement | null = null;
  private storagePathDraft: StoragePaths | null = null;
  private storagePathsApplying = false;
  private storagePathsNeedRebuild = false;
  private storagePathsSaveUncertain = false;
  private storagePathStatusKey = 'settings.storageDraft';
  private refreshStoragePathControls: (() => void) | null = null;

  constructor(app: App, plugin: RadiProtocolPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    this.refreshStoragePathControls = null;
    this.phrasesStatusEl = null;
    this.phraseNoMatchesEl = null;
    this.phraseRows = [];

    if (this.page === 'phrases') {
      this.displayPhrasesPage();
      return;
    }
    this.displayMainPage();
  }

  /** Reopening the tab starts on the main page, not on a nested list. */
  hide(): void {
    this.page = 'main';
    this.phraseSearchQuery = '';
    super.hide();
  }

  private displayMainPage(): void {
    const { containerEl } = this;
    const t = (key: string, params?: Record<string, string>) => this.plugin.i18n.t(key, params);

    // Group 0 — Language (Phase 84 I18N-01)
    new Setting(containerEl)
      .setName(this.plugin.i18n.t('settings.language', undefined, 'Language'))
      .setHeading();

    new Setting(containerEl)
      .setName(t('settings.languageLabel'))
      .setDesc(t('settings.languageDesc'))
      .addDropdown(drop => {
        drop.selectEl.setAttribute('aria-label', t('settings.languageLabel'));
        drop
          .addOption('en', t('settings.english'))
          .addOption('ru', t('settings.russian'))
          .setValue(this.plugin.settings.locale)
          .onChange(async (value) => {
            this.plugin.settings.locale = value as 'en' | 'ru';
            this.plugin.i18n.setLocale(this.plugin.settings.locale);
            await this.plugin.saveSettings();
            // Refresh the settings tab so all headings re-render in the new language.
            this.display();
          });
      });

    new Setting(containerEl)
      .setName(t('settings.textSeparator'))
      .setDesc(t('settings.textSeparatorDesc'))
      .addDropdown(drop => {
        drop.selectEl.setAttribute('aria-label', t('settings.textSeparator'));
        drop
          .addOption('newline', t('settings.newline'))
          .addOption('space', t('settings.space'))
          .setValue(this.plugin.settings.textSeparator)
          .onChange(value => {
            this.plugin.settings.textSeparator = value as 'newline' | 'space';
            void this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName(t('settings.runnerPresentation'))
      .setDesc(t('settings.runnerPresentationDesc'))
      .addDropdown(drop => {
        drop.selectEl.setAttribute('aria-label', t('settings.runnerPresentation'));
        drop.addOption('floating', t('settings.runnerFloating'))
          .addOption('sidebar', t('settings.runnerSidebar'))
          .addOption('integrated', t('settings.runnerIntegrated'))
          .setValue(runnerPresentation(this.plugin.settings))
          .onChange(async value => {
            if (value !== 'floating' && value !== 'sidebar' && value !== 'integrated') return;
            this.plugin.settings.runnerPresentation = value;
            this.plugin.settings.useSidebarRunner = value !== 'floating';
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName(t('settings.integratedFollow'))
      .setDesc(t('settings.integratedFollowDesc'))
      .addToggle(toggle => {
        toggle.toggleEl.setAttribute('aria-label', t('settings.integratedFollow'));
        toggle.setValue(this.plugin.settings.integratedRunnerFollow !== false)
          .onChange(async (value) => {
            this.plugin.settings.integratedRunnerFollow = value;
            await this.plugin.saveSettings();
          });
      });

    this.addScaleSetting(containerEl, 'menuButtonScale', t('settings.menuButtonScale'), t('settings.menuButtonScaleDesc'));
    this.addScaleSetting(containerEl, 'sidebarButtonScale', t('settings.sidebarButtonScale'), t('settings.sidebarButtonScaleDesc'));

    new Setting(containerEl)
      .setName(t('settings.enableRunnerDraft'))
      .setDesc(t('settings.enableRunnerDraftDesc'))
      .addToggle(toggle => {
        toggle.toggleEl.setAttribute('aria-label', t('settings.enableRunnerDraft'));
        toggle.setValue(this.plugin.settings.enableRunnerDraft !== false)
          .onChange(async (value) => {
            this.plugin.settings.enableRunnerDraft = value;
            await this.plugin.saveSettings();
          });
      });

    this.addScaleSetting(containerEl, 'runnerDraftScale', t('settings.runnerDraftScale'), t('settings.runnerDraftScaleDesc'));

    new Setting(containerEl)
      .setName(t('settings.runnerKeyHints'))
      .setDesc(t('settings.runnerKeyHintsDesc'))
      .addToggle(toggle => {
        toggle.toggleEl.setAttribute('aria-label', t('settings.runnerKeyHints'));
        toggle.setValue(this.plugin.settings.showRunnerKeyHints !== false)
          .onChange(async (value) => {
            this.plugin.settings.showRunnerKeyHints = value;
            await this.plugin.saveSettings();
          });
      });

    this.renderRunnerKeyReference(containerEl);
    this.renderMenuVisibility(containerEl);

    // Group 1.5 — Typed text expansion (the Substitutions / Text Snippets replacement)
    new Setting(containerEl).setName(t('settings.expansionHeading')).setHeading();

    new Setting(containerEl)
      .setName(t('settings.textExpansionEnabled'))
      .setDesc(t('settings.textExpansionEnabledDesc'))
      .addToggle(toggle => {
        toggle.toggleEl.setAttribute('aria-label', t('settings.textExpansionEnabled'));
        toggle.setValue(this.plugin.settings.textExpansionEnabled === true)
          .onChange(async (value) => {
            this.plugin.settings.textExpansionEnabled = value;
            this.plugin.applyTextExpansionSettings();
            await this.plugin.saveSettings();
          });
      });

    const phrases = this.getPhrases();
    new Setting(containerEl)
      .setName(t('settings.textExpansionPhrases'))
      .setDesc(t('settings.textExpansionPhrasesDesc', { count: String(phrases.length) }))
      .addButton(button => button
        .setButtonText(t('settings.textExpansionManagePhrases'))
        .setIcon('list')
        .onClick(() => {
          this.page = 'phrases';
          this.display();
        }));

    new Setting(containerEl)
      .setName(t('settings.textExpansionInEditor'))
      .setDesc(t('settings.textExpansionInEditorDesc'))
      .addToggle(toggle => {
        toggle.toggleEl.setAttribute('aria-label', t('settings.textExpansionInEditor'));
        toggle.setValue(this.plugin.settings.textExpansionInEditor !== false)
          .onChange(async (value) => {
            this.plugin.settings.textExpansionInEditor = value;
            this.plugin.applyTextExpansionSettings();
            await this.plugin.saveSettings();
          });
      });

    // Group 2 — Storage
    new Setting(containerEl).setName(t('settings.storageHeading')).setHeading();

    this.renderStoragePaths(containerEl);

    // Group — Advanced (Slice 9 — community library)
    new Setting(containerEl).setName(t('settings.advancedHeading')).setHeading();

    new Setting(containerEl)
      .setName(t('settings.libraryRegistryUrl'))
      .setDesc(t('settings.libraryRegistryUrlDesc'))
      .addText(text => {
        text
          .setPlaceholder(t('settings.libraryRegistryUrlPlaceholder'))
          .setValue(this.plugin.settings.libraryRegistryUrl ?? '')
          .onChange(async (value) => {
            this.plugin.settings.libraryRegistryUrl = value.trim();
            await this.plugin.saveSettings();
            // Step 5 C12: recreate the registry client + library service so the
            // override takes effect immediately (baseUrl is captured at construction).
            await this.plugin.rebuildLibraryServices();
          });
      });

    // Quick 260430-s48: relocated to bottom; addresses collapsed behind <details>.
    // Stateless: addresses are hard-coded constants in ./donate/wallets, no settings persistence.
    new Setting(containerEl).setName(t('settings.donateHeading')).setHeading();

    containerEl.createEl('p', {
      text: this.plugin.i18n.t('donate.invitation'),
      cls: 'rp-donate-intro',
    });

    // Quick 260430-s48: addresses collapsed by default to reduce settings-tab clutter.
    const detailsEl = containerEl.createEl('details', { cls: 'rp-donate-details' });
    detailsEl.createEl('summary', {
      text: t('settings.showWalletAddresses'),
      cls: 'rp-donate-summary',
    });

    for (const wallet of DONATE_WALLETS) {
      const desc = wallet.networks ? wallet.networks.join(' · ') : '';
      const { address } = wallet;
      const setting = new Setting(detailsEl)
        .setName(wallet.name)
        .setDesc(desc);
      setting.descEl.createEl('code', {
        text: address,
        cls: 'rp-donate-address',
      });
      setting.addExtraButton(btn => btn
        .setIcon('copy')
        .setTooltip(t('donate.copyAddress'))
        .onClick(() => {
          void navigator.clipboard.writeText(address).then(() => {
            new Notice(t('donate.addressCopied'));
          });
        })
      );
    }
  }

  private renderStoragePaths(containerEl: HTMLElement): void {
    const t = (key: string) => this.plugin.i18n.t(key);
    const draft = this.storagePathDraft ??= {
      protocolFolderPath: this.plugin.settings.protocolFolderPath,
      snippetFolderPath: this.plugin.settings.snippetFolderPath,
    };
    const inputs: Partial<Record<keyof StoragePaths, HTMLInputElement>> = {};
    const fields = [
      ['protocolFolderPath', 'settings.protocolFolder', 'settings.protocolFolderDesc', 'settings.protocolFolderPlaceholder'],
      ['snippetFolderPath', 'settings.snippetFolder', 'settings.snippetFolderDesc', 'settings.snippetFolderPathPlaceholder'],
    ] as const;
    for (const [key, name, desc, placeholder] of fields) {
      new Setting(containerEl).setName(t(name)).setDesc(t(desc)).addText(text => {
        inputs[key] = text.inputEl;
        new FolderSuggest(this.app, text.inputEl);
        text.inputEl.setAttribute('aria-label', t(name));
        text.setPlaceholder(t(placeholder)).setValue(draft[key]).onChange(value => {
          draft[key] = value;
          this.storagePathStatusKey = this.storagePathsSaveUncertain ? 'settings.storageSaveFailed'
            : this.storagePathsNeedRebuild ? 'settings.storageRebuildFailed' : 'settings.storageDraft';
          this.refreshStoragePathControls?.();
        });
      });
    }
    // FolderSuggest dispatches input before delegating to the host selection.
    // Do not race that selection with blur/Enter commits: both fields share an
    // explicit Apply, also natively keyboard-activatable as a standard button.
    const action = new Setting(containerEl).setDesc(t('settings.storageApplyDesc'));
    const status = containerEl.createEl('p', { attr: { 'data-rp-storage-status': 'true', role: 'status', 'aria-live': 'polite' } });
    action.addButton(button => {
      button.setButtonText(t('settings.storageApply')).onClick(() => { void this.applyStoragePaths(); });
      this.refreshStoragePathControls = () => {
        button.setDisabled(this.storagePathsApplying);
        status.setText(t(this.storagePathsApplying ? 'settings.storageApplying' : this.storagePathStatusKey));
        for (const [key] of fields) {
          const input = inputs[key]!;
          if (input.value !== draft[key]) input.value = draft[key];
          input.setAttribute('aria-invalid', String(normalizeStoragePath(draft[key]) === null));
        }
      };
    });
    this.refreshStoragePathControls?.();
  }

  private async applyStoragePaths(): Promise<void> {
    if (this.storagePathsApplying || this.storagePathDraft === null) return;
    const draft = this.storagePathDraft;
    const snapshot = { ...draft };
    const protocol = normalizeStoragePath(snapshot.protocolFolderPath);
    const snippet = normalizeStoragePath(snapshot.snippetFolderPath);
    if (protocol === null || snippet === null) {
      this.storagePathStatusKey = 'settings.storageInvalid';
      this.refreshStoragePathControls?.();
      return;
    }
    const next = { protocolFolderPath: protocol, snippetFolderPath: snippet || 'Snippets' };
    const previous = {
      protocolFolderPath: this.plugin.settings.protocolFolderPath,
      snippetFolderPath: this.plugin.settings.snippetFolderPath,
    };
    const changed = next.protocolFolderPath !== previous.protocolFolderPath
      || next.snippetFolderPath !== previous.snippetFolderPath;
    this.storagePathsApplying = true; // Claim before the first await (including duplicate clicks).
    this.refreshStoragePathControls?.();
    try {
      if (changed || this.storagePathsSaveUncertain) {
        try {
          await this.plugin.saveStoragePaths(next);
          this.storagePathsSaveUncertain = false;
          this.storagePathsNeedRebuild = true;
        } catch {
          // A rejected write can have reached disk: do not claim a rollback.
          this.storagePathsSaveUncertain = true;
          this.storagePathStatusKey = 'settings.storageSaveFailed';
          return;
        }
      }
      if (this.storagePathsNeedRebuild) {
        try {
          await this.plugin.rebuildLibraryServices();
          this.storagePathsNeedRebuild = false;
        } catch {
          // Settings are saved; keep the old service pair intact and allow a
          // rebuild-only retry. No recovery/migration or compensating writes.
          this.storagePathStatusKey = 'settings.storageRebuildFailed';
          return;
        }
      }
      for (const key of ['protocolFolderPath', 'snippetFolderPath'] as const) {
        if (draft[key] === snapshot[key]) draft[key] = next[key];
      }
      this.storagePathStatusKey = draft.protocolFolderPath === next.protocolFolderPath
        && draft.snippetFolderPath === next.snippetFolderPath ? 'settings.storageApplied' : 'settings.storageDraft';
    } finally {
      this.storagePathsApplying = false;
      this.refreshStoragePathControls?.();
    }
  }

  /** The phrase list is a nested page of the same settings tab. */
  private displayPhrasesPage(): void {
    const { containerEl } = this;
    const t = (key: string, params?: Record<string, string>) => this.plugin.i18n.t(key, params);

    const backRow = new Setting(containerEl);
    backRow.settingEl.addClass('rp-settings-back-row');
    backRow.addButton(button => button
      .setButtonText(t('settings.back'))
      .setIcon('arrow-left')
      .onClick(() => {
        this.page = 'main';
        this.phraseSearchQuery = '';
        this.display();
      }));

    new Setting(containerEl)
      .setName(t('settings.textExpansionPhrasesPageTitle'))
      .setHeading();

    containerEl.createEl('p', {
      text: t('settings.textExpansionPhrasesPageDesc'),
      cls: 'rp-phrase-hint',
    });

    if (this.plugin.settings.textExpansionEnabled !== true) {
      containerEl.createEl('p', {
        text: t('settings.textExpansionPhrasesDisabled'),
        cls: 'rp-phrase-hint rp-phrase-disabled-hint',
      });
    }

    const statusEl = containerEl.createEl('p', { cls: 'rp-phrase-status is-hidden' });
    this.phrasesStatusEl = statusEl;

    this.renderPhrasesToolbar(containerEl);

    const listEl = containerEl.createDiv({ cls: 'rp-phrase-list' });
    const phrases = this.getPhrases();
    if (phrases.length === 0) {
      listEl.createEl('p', {
        text: t('settings.textExpansionPhrasesEmpty'),
        cls: 'rp-phrase-empty',
      });
    }
    phrases.forEach((phrase, index) => {
      this.phraseRows.push(this.renderPhraseRow(listEl, phrase, index));
    });
    this.phraseNoMatchesEl = listEl.createEl('p', {
      cls: 'rp-phrase-no-matches is-hidden',
    });
    this.applyPhraseFilter();
    this.updatePhrasesStatus(statusEl, phrases);

    containerEl.createEl('p', {
      text: t('settings.textExpansionHotkeyHint'),
      cls: 'rp-phrase-hint',
    });
  }

  /** Search and add live above the list so a long phrase list needs no scrolling. */
  private renderPhrasesToolbar(containerEl: HTMLElement): void {
    const t = (key: string, params?: Record<string, string>) => this.plugin.i18n.t(key, params);
    const toolbar = new Setting(containerEl);
    toolbar.settingEl.addClass('rp-phrase-toolbar');

    toolbar.addText(text => {
      text.inputEl.type = 'search';
      text.inputEl.addClass('rp-phrase-search');
      text.inputEl.setAttribute('aria-label', t('settings.textExpansionPhraseSearch'));
      text
        .setPlaceholder(t('settings.textExpansionPhraseSearchPlaceholder'))
        .setValue(this.phraseSearchQuery)
        .onChange((value) => {
          this.phraseSearchQuery = value;
          this.applyPhraseFilter();
        });
    });

    toolbar.addButton(button => button
      .setCta()
      .setButtonText(t('settings.textExpansionAddPhrase'))
      .onClick(() => this.addPhrase()));
  }

  /** Adds a blank row at the top, where the search/add toolbar is, and focuses it. */
  private addPhrase(): void {
    this.getPhrases().unshift({ trigger: '', replacement: '', mode: 'auto' });
    this.phraseSearchQuery = '';
    this.persistPhrases();
    this.display();
    this.phraseRows[0]?.triggerInputEl.focus();
  }

  /** Toggles row visibility in place, so typing in the search field keeps focus. */
  private applyPhraseFilter(): void {
    let visible = 0;
    for (const row of this.phraseRows) {
      const matches = phraseMatchesQuery(row.phrase, this.phraseSearchQuery);
      row.rowEl.toggleClass('is-hidden', !matches);
      if (matches) visible += 1;
    }

    const noMatchesEl = this.phraseNoMatchesEl;
    if (noMatchesEl === null) return;
    const show = this.phraseSearchQuery.trim() !== ''
      && this.phraseRows.length > 0
      && visible === 0;
    noMatchesEl.toggleClass('is-hidden', !show);
    noMatchesEl.setText(show
      ? this.plugin.i18n.t('settings.textExpansionPhrasesNoMatches', {
        query: this.phraseSearchQuery.trim(),
      })
      : '');
  }

  private renderPhraseRow(
    parent: HTMLElement,
    phrase: ExpansionRule,
    index: number,
  ): PhraseRowEntry {
    const t = (key: string, params?: Record<string, string>) => this.plugin.i18n.t(key, params);
    const setting = new Setting(parent);
    setting.settingEl.addClass('rp-phrase-row');
    let triggerInputEl: HTMLInputElement | null = null;

    setting.addText(text => {
      triggerInputEl = text.inputEl;
      text.inputEl.addClass('rp-phrase-trigger');
      text.inputEl.setAttribute('aria-label', t('settings.textExpansionPhraseTrigger'));
      text.inputEl.setAttribute('data-rp-phrase-index', String(index));
      const markValidity = (value: string): void => {
        const valid = isValidTrigger(value);
        text.inputEl.toggleClass('rp-phrase-trigger-invalid', !valid);
        text.inputEl.setAttribute('aria-invalid', String(!valid));
      };
      markValidity(phrase.trigger);
      text
        .setPlaceholder(t('settings.textExpansionPhraseTriggerPlaceholder'))
        .setValue(phrase.trigger)
        .onChange((value) => {
          phrase.trigger = value;
          markValidity(value);
          this.onPhrasesEdited();
        });
    });

    setting.addText(text => {
      text.inputEl.addClass('rp-phrase-replacement');
      text.inputEl.setAttribute('aria-label', t('settings.textExpansionPhraseReplacement'));
      text.inputEl.setAttribute('data-rp-phrase-index', String(index));
      text
        .setPlaceholder(t('settings.textExpansionPhraseReplacementPlaceholder'))
        .setValue(phrase.replacement)
        .onChange((value) => {
          phrase.replacement = value;
          this.onPhrasesEdited();
        });
    });

    const isHotkey = phrase.mode === 'hotkey';
    setting.addExtraButton(button => button
      .setIcon(isHotkey ? 'keyboard' : 'zap')
      .setTooltip(isHotkey
        ? t('settings.textExpansionPhraseModeToAuto')
        : t('settings.textExpansionPhraseModeToHotkey'))
      .onClick(() => {
        const toHotkey = phrase.mode !== 'hotkey';
        phrase.mode = toHotkey ? 'hotkey' : 'auto';
        // Update in place so a long list keeps its scroll position.
        button
          .setIcon(toHotkey ? 'keyboard' : 'zap')
          .setTooltip(toHotkey
            ? t('settings.textExpansionPhraseModeToAuto')
            : t('settings.textExpansionPhraseModeToHotkey'));
        this.persistPhrases();
      }));

    setting.addExtraButton(button => button
      .setIcon('trash')
      .setTooltip(t('settings.textExpansionPhraseDelete'))
      .onClick(() => {
        const phrases = this.getPhrases();
        const at = phrases.indexOf(phrase);
        if (at >= 0) phrases.splice(at, 1);
        this.persistPhrases();
        // Keep the current filter: deleting a match should not reset the search.
        this.display();
      }));

    return {
      phrase,
      rowEl: setting.settingEl,
      triggerInputEl: triggerInputEl!,
    };
  }

  /** Show how many rows are invalid; silently ignoring a typo looks like a broken trigger. */
  private updatePhrasesStatus(el: HTMLElement | null, phrases: ExpansionRule[]): void {
    if (el === null) return;
    const invalid = countInvalidPhrases(phrases);
    el.toggleClass('is-hidden', invalid === 0);
    el.setText(invalid === 0
      ? ''
      : this.plugin.i18n.t('settings.textExpansionPhrasesInvalid', { count: String(invalid) }));
  }

  private onPhrasesEdited(): void {
    this.plugin.applyTextExpansionSettings();
    this.updatePhrasesStatus(this.phrasesStatusEl, this.getPhrases());
    this.scheduleExpansionSave();
  }

  private persistPhrases(): void {
    this.plugin.applyTextExpansionSettings();
    void this.plugin.saveSettings();
  }

  /** The phrase inputs change per keystroke; persist them on a short delay. */
  private scheduleExpansionSave(): void {
    if (this.expansionSaveTimer !== null) clearTimeout(this.expansionSaveTimer);
    this.expansionSaveTimer = setTimeout(() => {
      this.expansionSaveTimer = null;
      void this.plugin.saveSettings();
    }, 400);
  }

  private getPhrases(): ExpansionRule[] {
    if (!Array.isArray(this.plugin.settings.textExpansionPhrases)) {
      this.plugin.settings.textExpansionPhrases = DEFAULT_TEXT_EXPANSION_PHRASES.map(
        (phrase) => ({ ...phrase }),
      );
    }
    return this.plugin.settings.textExpansionPhrases;
  }

  private addScaleSetting(containerEl: HTMLElement, key: ScaleSetting, name: string, desc: string): void {
    const setting = new Setting(containerEl).setName(name).setDesc(desc);
    const controls = setting.controlEl.createDiv({ cls: 'rp-button-scale-controls' });
    const attr = {
      min: String(MIN_UI_SCALE), max: String(MAX_UI_SCALE), step: '1', 'aria-label': name,
    };
    const slider = controls.createEl('input', { type: 'range', attr });
    const valueField = controls.createDiv({ cls: 'rp-button-scale-value' });
    const number = valueField.createEl('input', { type: 'number', attr });
    valueField.createEl('span', { text: '%', attr: { 'aria-hidden': 'true' } });

    const sync = (value: number) => {
      slider.value = number.value = String(value);
    };
    const preview = (value: number) => {
      if (key === 'runnerDraftScale') this.plugin.refreshDraftScale(value);
      else this.plugin.refreshButtonScale(key, value);
    };
    const commit = (value: number) => {
      sync(value);
      preview(value);
      if (value === this.plugin.settings[key]) return;
      this.plugin.settings[key] = value;
      void this.plugin.saveSettings();
    };
    const commitNumber = () => {
      const raw = number.value.trim();
      const value = Number(raw);
      if (!raw || !Number.isFinite(value)) {
        sync(normalizeUiScale(this.plugin.settings[key]));
        return;
      }
      commit(Math.min(MAX_UI_SCALE, Math.max(MIN_UI_SCALE, Math.round(value))));
    };
    sync(normalizeUiScale(this.plugin.settings[key]));
    // Preview while dragging without writing a settings file for every pixel.
    slider.addEventListener('input', () => {
      number.value = slider.value;
      preview(Number(slider.value));
    });
    slider.addEventListener('change', () => commit(Number(slider.value)));
    number.addEventListener('change', commitNumber);
    number.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault();
      commitNumber();
    });
  }

  private renderMenuVisibility(containerEl: HTMLElement): void {
    const t = (key: string) => this.plugin.i18n.t(key);
    const details = containerEl.createEl('details', { cls: 'rp-menu-visibility' });
    details.createEl('summary', { text: t('settings.menuVisibility') });
    details.createEl('p', { text: t('settings.menuVisibilityDesc') });
    const list = details.createDiv({ cls: 'rp-menu-visibility-list' });
    const hidden = new Set(getHiddenMenuCommands(this.plugin.settings.hiddenMenuCommands));
    for (const { commandId, labelKey } of PLUGIN_MENU_ACTIONS) {
      const label = list.createEl('label');
      const checkbox = label.createEl('input', { type: 'checkbox' });
      label.createEl('span', { text: t(labelKey) });
      checkbox.checked = !hidden.has(commandId);
      checkbox.addEventListener('change', () => {
        const next = new Set(getHiddenMenuCommands(this.plugin.settings.hiddenMenuCommands));
        if (checkbox.checked) next.delete(commandId);
        else next.add(commandId);
        this.plugin.settings.hiddenMenuCommands = [...next];
        this.plugin.refreshMenuVisibility();
        void this.plugin.saveSettings();
      });
    }
  }

  /** Inline cheat sheet opened from the same place as the visibility toggle. */
  private renderRunnerKeyReference(containerEl: HTMLElement): void {
    const t = (key: string) => this.plugin.i18n.t(key);
    const details = containerEl.createEl('details', { cls: 'rp-runner-keys-reference' });
    details.createEl('summary', {
      text: t('settings.runnerKeysReference'),
      cls: 'rp-runner-keys-summary',
    });

    const table = details.createEl('table', { cls: 'rp-runner-keys-table' });
    const body = table.createEl('tbody');
    const rows: Array<[string, string]> = [
      ['1–9', t('protocolRunner.hintChoose')],
      ['Z / Backspace', t('protocolRunner.hintBack')],
      ['X', t('protocolRunner.hintRedo')],
      ['Ctrl+← / Alt+←', t('settings.runnerKeyLegacyBack')],
      ['Ctrl+→ / Alt+→', t('settings.runnerKeyLegacyRedo')],
      ['S', t('protocolRunner.hintSkip')],
      ['F', t('protocolRunner.hintFreeText')],
      ['C', t('protocolRunner.hintConclusion')],
      ['V', t('protocolRunner.hintInsert')],
      ['Ctrl+Space', t('settings.runnerKeyConfirm')],
      ['Shift+Enter', t('settings.runnerKeyOldConfirm')],
      ['Enter', t('settings.runnerKeyDraftEnter')],
      ['Shift+Enter', t('settings.runnerKeyDraftNewline')],
      ['Tab / Shift+Tab', t('settings.runnerKeyTab')],
      ['j / k / Tab / Shift+Tab', t('settings.runnerKeyPicker')],
      ['H', t('protocolRunner.hintHints')],
      ['Esc', t('protocolRunner.hintClose')],
    ];

    for (const [keys, action] of rows) {
      const row = body.createEl('tr');
      const keyCell = row.createEl('td', { cls: 'rp-runner-keys-key' });
      keyCell.createEl('kbd', { text: keys });
      row.createEl('td', { text: action, cls: 'rp-runner-keys-action' });
    }
  }
}
