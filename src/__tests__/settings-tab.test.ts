import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, RadiProtocolSettingsTab, type RadiProtocolSettings } from '../settings';
import { countInvalidPhrases, type ExpansionRule } from '../expansion/rules';
import { I18nService } from '../i18n/i18n-service';
import en from '../i18n/locales/en.json';
import ru from '../i18n/locales/ru.json';
import {
  __getMockAbstractInputSuggestInstances,
  __getMockButtonComponents,
  __getMockDropdownComponents,
  __getMockExtraButtonComponents,
  __getMockTextComponents,
  __getMockToggleComponents,
  __resetObsidianMocks,
} from '../__mocks__/obsidian';

describe('Settings defaults (RUN-07)', () => {
  it('RUN-07: no legacy loop-iteration-cap field on DEFAULT_SETTINGS', () => {
    expect('maxLoopIterations' in DEFAULT_SETTINGS).toBe(false);
  });

  it('DEFAULT_SETTINGS: snippetFolderPath defaults to Snippets', () => {
    expect(DEFAULT_SETTINGS.snippetFolderPath).toBe('Snippets');
  });

  it('DEFAULT_SETTINGS: protocolFolderPath defaults to Protocols', () => {
    expect(DEFAULT_SETTINGS.protocolFolderPath).toBe('Protocols');
  });

  it('defaults sidebar presentation to disabled for new and migrated installs', () => {
    expect(DEFAULT_SETTINGS.useSidebarRunner).toBe(false);
  });

  it('defaults the runner conclusion draft and hint row to enabled', () => {
    expect(DEFAULT_SETTINGS.enableRunnerDraft).toBe(true);
    expect(DEFAULT_SETTINGS.showRunnerKeyHints).toBe(true);
  });

  it('defaults text expansion to disabled, editor enabled, with a valid structured phrase list', () => {
    expect(DEFAULT_SETTINGS.textExpansionEnabled).toBe(false);
    expect(DEFAULT_SETTINGS.textExpansionInEditor).toBe(true);
    expect('textExpansionMode' in DEFAULT_SETTINGS).toBe(false);
    expect('textExpansionRules' in DEFAULT_SETTINGS).toBe(false);
    const phrases = DEFAULT_SETTINGS.textExpansionPhrases ?? [];
    expect(phrases.length).toBeGreaterThan(0);
    expect(countInvalidPhrases(phrases)).toBe(0);
  });
});

function makePlugin(settings: Partial<RadiProtocolSettings> = {}) {
  const phrases = (settings.textExpansionPhrases ?? DEFAULT_SETTINGS.textExpansionPhrases ?? [])
    .map((phrase) => ({ ...phrase }));
  return {
    settings: { ...DEFAULT_SETTINGS, ...settings, textExpansionPhrases: phrases },
    saveSettingsCalls: 0,
    rebuildLibraryServicesCalls: 0,
    lifecycle: [] as string[],
    refreshButtonScale: vi.fn(),
    refreshDraftScale: vi.fn(),
    refreshMenuVisibility: vi.fn(),
    openHotkeys: vi.fn<(refresh: () => void) => void>(),
    async saveSettings() {
      this.saveSettingsCalls += 1;
      this.lifecycle.push('save:start');
      await Promise.resolve();
      this.lifecycle.push('save:end');
    },
    async rebuildLibraryServices() {
      this.rebuildLibraryServicesCalls += 1;
      this.lifecycle.push('rebuild');
    },
    async saveStoragePaths(paths: Pick<RadiProtocolSettings, 'protocolFolderPath' | 'snippetFolderPath'>) {
      await this.saveSettings();
      Object.assign(this.settings, paths);
    },
    // Text expansion settings push a parsed snapshot; nothing to assert here.
    applyTextExpansionSettings() {},
    i18n: {
      t: (key: string, _params?: Record<string, string>, fallback?: string) => fallback ?? key,
      setLocale: () => {},
      getLocale: () => 'en' as const,
    },
  };
}

async function flushAsyncChanges(): Promise<void> {
  for (let i = 0; i < 12; i++) await Promise.resolve();
}

function makeApp() {
  return {
    vault: {
      getAllFolders: () => [
        { path: '' },
        { path: 'Protocols' },
        { path: 'Protocols/CT' },
        { path: 'Protocol Former Output' },
        { path: '.radiprotocol/snippets' },
      ],
    },
  };
}

function renderSettings(settings: Partial<RadiProtocolSettings> = {}) {
  __resetObsidianMocks();
  const app = makeApp();
  const plugin = makePlugin(settings);
  const tab = new RadiProtocolSettingsTab(app as never, plugin as never);

  tab.display();

  return {
    app,
    plugin,
    tab,
    containerEl: tab.containerEl,
    textComponents: __getMockTextComponents(),
    suggesters: __getMockAbstractInputSuggestInstances(),
    toggleComponents: __getMockToggleComponents(),
    buttonComponents: __getMockButtonComponents(),
    extraButtonComponents: __getMockExtraButtonComponents(),
  };
}

function openPhrasesPage(settings: Partial<RadiProtocolSettings> = {}) {
  const rendered = renderSettings(settings);
  const manage = rendered.buttonComponents.find(
    (button) => button.text === 'settings.textExpansionManagePhrases',
  );
  expect(manage).toBeDefined();
  manage!.click!();
  // Drop the main-page controls so the returned component lists describe the
  // nested page only; the page itself is kept by `tab.page`.
  __resetObsidianMocks();
  rendered.tab.display();
  return rendered;
}

describe('Settings accessible control names', () => {
  const messages = { en, ru };
  const toggleKeys = [
    'integratedFollow', 'enableRunnerDraft', 'runnerKeyHints',
    'textExpansionEnabled', 'textExpansionInEditor',
  ] as const;

  function expectNames(locale: 'en' | 'ru') {
    const settings = messages[locale].settings;
    expect(__getMockToggleComponents().map(toggle => toggle.toggleEl.getAttribute('aria-label')))
      .toEqual(toggleKeys.map(key => settings[key]));
    expect(__getMockDropdownComponents().map(drop => drop.selectEl.getAttribute('aria-label')))
      .toEqual([settings.languageLabel, settings.textSeparator, settings.runnerPresentation]);
  }

  function renderLocalized(locale: 'en' | 'ru') {
    __resetObsidianMocks();
    const plugin = { ...makePlugin({ locale }), i18n: new I18nService(locale) };
    const tab = new RadiProtocolSettingsTab(makeApp() as never, plugin as never);
    tab.display();
    return { plugin, tab };
  }

  it.each(['en', 'ru'] as const)('names dropdowns and toggles using %s labels without saving', (locale) => {
    const { plugin } = renderLocalized(locale);
    expectNames(locale);
    expect(plugin.saveSettingsCalls).toBe(0);
    expect(plugin.rebuildLibraryServicesCalls).toBe(0);
  });

  it('refreshes all names when the language dropdown changes, preserving existing save behavior', async () => {
    const { plugin } = renderLocalized('en');
    for (const [index, locale] of (['ru', 'en'] as const).entries()) {
      const language = __getMockDropdownComponents()[0]!;
      __resetObsidianMocks();
      await language.trigger(locale);
      expect(plugin.settings.locale).toBe(locale);
      expect(plugin.i18n.getLocale()).toBe(locale);
      expectNames(locale);
      expect(plugin.saveSettingsCalls).toBe(index + 1);
      expect(plugin.rebuildLibraryServicesCalls).toBe(0);
    }
  });
});

describe('Settings button sizes', () => {
  const controls = (container: HTMLElement, type: 'number' | 'range') =>
    Array.from(container.querySelectorAll<HTMLInputElement>(`input[type="${type}"]`));

  it('uses 100% as the default and falls back on invalid stored values without writing', () => {
    const { plugin, containerEl } = renderSettings({ menuButtonScale: 900, runnerDraftScale: 99.5 });
    expect(DEFAULT_SETTINGS.menuButtonScale).toBe(100);
    expect(DEFAULT_SETTINGS.sidebarButtonScale).toBe(100);
    expect(DEFAULT_SETTINGS.runnerDraftScale).toBe(100);
    expect(controls(containerEl, 'range').map(input => input.value)).toEqual(['100', '100', '100']);
    expect(controls(containerEl, 'number').map(input => input.value)).toEqual(['100', '100', '100']);
    expect(plugin.saveSettingsCalls).toBe(0);
  });

  it('applies and saves each surface separately', () => {
    const { plugin, containerEl } = renderSettings({ menuButtonScale: 115, sidebarButtonScale: 85 });
    const [menu, sidebar] = controls(containerEl, 'range');
    const [menuNumber, sidebarNumber] = controls(containerEl, 'number');
    expect([menu?.value, sidebar?.value]).toEqual(['115', '85']);
    expect([menu!.getAttribute('min'), menu!.getAttribute('max'), menu!.getAttribute('step')]).toEqual(['10', '200', '1']);
    const fire = (el: HTMLElement, type: string) => el.dispatchEvent({ type } as Event);
    menu!.value = '10';
    fire(menu!, 'input');
    expect(menuNumber!.value).toBe('10');
    expect(plugin.refreshButtonScale).toHaveBeenLastCalledWith('menuButtonScale', 10);
    expect(plugin.saveSettingsCalls).toBe(0);
    fire(menu!, 'change');
    expect(plugin.settings).toMatchObject({ menuButtonScale: 10, sidebarButtonScale: 85 });
    sidebarNumber!.value = '137';
    fire(sidebarNumber!, 'change');
    expect(sidebar!.value).toBe('137');
    expect(plugin.settings).toMatchObject({ menuButtonScale: 10, sidebarButtonScale: 137 });
    expect(plugin.saveSettingsCalls).toBe(2);
    expect(plugin.rebuildLibraryServicesCalls).toBe(0);
  });

  it('constrains out-of-range edits and restores the current value for empty input', () => {
    const { plugin, containerEl } = renderSettings({ menuButtonScale: 137 });
    const [input] = controls(containerEl, 'number');
    expect(input!.value).toBe('137');
    for (const [raw, expected] of [['', '137'], ['250', '200'], ['0', '10']] as const) {
      input!.value = raw;
      input!.dispatchEvent({ type: 'change' } as Event);
      expect(input!.value).toBe(expected);
      expect(plugin.settings.menuButtonScale).toBe(Number(expected));
    }
    expect(plugin.saveSettingsCalls).toBe(2);
  });
});

describe('Settings draft size', () => {
  it('previews and persists draft size independently from both button sizes', () => {
    const { plugin, containerEl } = renderSettings({ menuButtonScale: 115, sidebarButtonScale: 85, runnerDraftScale: 120 });
    const findScale = (type: 'range' | 'number') => Array.from(containerEl.querySelectorAll<HTMLInputElement>(`input[type="${type}"]`))
      .find(input => input.getAttribute('aria-label') === 'settings.runnerDraftScale')!;
    const slider = findScale('range');
    const field = findScale('number');
    expect([slider.value, field.value]).toEqual(['120', '120']);
    slider.value = '72';
    slider.dispatchEvent({ type: 'input' } as Event);
    expect(field.value).toBe('72');
    expect(plugin.refreshDraftScale).toHaveBeenLastCalledWith(72);
    expect(plugin.settings.runnerDraftScale).toBe(120);
    expect(plugin.saveSettingsCalls).toBe(0);
    slider.dispatchEvent({ type: 'change' } as Event);
    expect(plugin.settings).toMatchObject({ menuButtonScale: 115, sidebarButtonScale: 85, runnerDraftScale: 72 });
    expect(plugin.refreshButtonScale).not.toHaveBeenCalled();
    expect(plugin.saveSettingsCalls).toBe(1);
  });
});

describe('Settings menu visibility', () => {
  it('persists visibility by stable command ID, reapplies it and leaves other items unchanged', () => {
    const id = 'radiprotocol:run-protocol-inline';
    const { plugin, containerEl, tab } = renderSettings();
    const checkboxes = () => Array.from(containerEl.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    expect(checkboxes()).toHaveLength(8);
    expect(checkboxes().every(input => input.checked)).toBe(true);
    const [first] = checkboxes();
    first!.checked = false;
    first!.dispatchEvent({ type: 'change' } as Event);
    expect(plugin.settings.hiddenMenuCommands).toEqual([id]);
    expect(plugin.refreshMenuVisibility).toHaveBeenCalledOnce();
    expect(plugin.saveSettingsCalls).toBe(1);
    tab.display();
    const [hidden, ...rest] = checkboxes();
    expect(hidden!.checked).toBe(false);
    expect(rest.every(input => input.checked)).toBe(true);
    hidden!.checked = true;
    hidden!.dispatchEvent({ type: 'change' } as Event);
    expect(plugin.settings.hiddenMenuCommands).toEqual([]);
    expect(plugin.saveSettingsCalls).toBe(2);
  });
});

describe('Runner presentation', () => {
  it('selects integrated, sidebar and floating independently of the follow preference', async () => {
    const { plugin, toggleComponents } = renderSettings({ useSidebarRunner: false });
    const selector = __getMockDropdownComponents()[2]!;
    for (const mode of ['integrated', 'sidebar', 'floating']) {
      await selector.trigger(mode);
      expect(plugin.settings.runnerPresentation).toBe(mode);
      expect(plugin.settings.useSidebarRunner).toBe(mode !== 'floating');
    }
    expect(toggleComponents[0]!.value).toBe(true);
    await toggleComponents[0]!.trigger(false);
    expect(plugin.settings.integratedRunnerFollow).toBe(false);
    expect(plugin.saveSettingsCalls).toBe(4);
  });
});

describe('Settings runner conclusion draft toggle', () => {
  it.each([undefined, true, false])(
    'renders the persisted value %s (absent means enabled)',
    (enableRunnerDraft) => {
      const { toggleComponents } = renderSettings({ enableRunnerDraft });

      expect(toggleComponents).toHaveLength(5);
      expect(toggleComponents[1]!.value).toBe(enableRunnerDraft !== false);
    },
  );

  it('persists disabling and enabling without changing sidebar presentation', async () => {
    const { plugin, toggleComponents } = renderSettings({ useSidebarRunner: true });

    await toggleComponents[1]!.trigger(false);
    expect(plugin.settings.enableRunnerDraft).toBe(false);
    expect(plugin.saveSettingsCalls).toBe(1);

    await toggleComponents[1]!.trigger(true);
    expect(plugin.settings.enableRunnerDraft).toBe(true);
    expect(plugin.saveSettingsCalls).toBe(2);
    expect(plugin.settings.useSidebarRunner).toBe(true);
    expect(plugin.rebuildLibraryServicesCalls).toBe(0);
  });
});

describe('Settings runner hint row', () => {
  it.each([undefined, true, false])(
    'renders the persisted value %s (absent means enabled)',
    (showRunnerKeyHints) => {
      const { toggleComponents } = renderSettings({ showRunnerKeyHints });
      expect(toggleComponents[2]!.value).toBe(showRunnerKeyHints !== false);
    },
  );

  it('persists the visibility choice', async () => {
    const { plugin, toggleComponents } = renderSettings({ showRunnerKeyHints: true });

    await toggleComponents[2]!.trigger(false);
    expect(plugin.settings.showRunnerKeyHints).toBe(false);
    expect(plugin.saveSettingsCalls).toBe(1);
  });

  it('opens a shortcut reference table in the same section', () => {
    const { containerEl, plugin } = renderSettings();
    const table = containerEl.querySelector('.rp-runner-keys-table');
    expect(table).not.toBeNull();
    const rows = table!.querySelectorAll('tr');
    expect(Array.from(rows, row => row.querySelector('kbd')!.textContent)).toEqual(expect.arrayContaining(['E', 'C', 'Alt+↑ / Alt+K', 'Alt+Shift+↓ / Alt+Shift+J', 'Alt+PageDown', 'Alt+Enter']));
    expect(rows[0]!.querySelector('kbd')!.textContent).toBe('1–9');
    const configure = Array.from(containerEl.querySelectorAll('button')).find(el => el.textContent === 'hotkeys.title')!;
    configure.click();
    plugin.settings.runnerShortcuts = { 'add-block': ['Alt+N', 'Ctrl+B'] };
    plugin.openHotkeys.mock.calls[0]![0]();
    expect(Array.from(table!.querySelectorAll('kbd'), el => el.textContent)).toContain('Alt+N / Ctrl+B');
  });
});

describe('Settings text expansion', () => {
  it.each([undefined, true, false])(
    'renders the persisted enabled value %s (absent means off)',
    (textExpansionEnabled) => {
      const { toggleComponents } = renderSettings({ textExpansionEnabled });
      expect(toggleComponents[3]!.value).toBe(textExpansionEnabled === true);
    },
  );

  it.each([undefined, true, false])(
    'renders the persisted editor value %s (absent means enabled)',
    (textExpansionInEditor) => {
      const { toggleComponents } = renderSettings({ textExpansionInEditor });
      expect(toggleComponents[4]!.value).toBe(textExpansionInEditor !== false);
      expect(toggleComponents).toHaveLength(5);
    },
  );

  it('persists enabling expansion and the editor scope', async () => {
    const { plugin, toggleComponents } = renderSettings();

    await toggleComponents[3]!.trigger(true);
    await toggleComponents[4]!.trigger(false);

    expect(plugin.settings.textExpansionEnabled).toBe(true);
    expect(plugin.settings.textExpansionInEditor).toBe(false);
    expect(plugin.saveSettingsCalls).toBe(2);
  });
});

describe('Settings phrase page', () => {
  it('opens the nested page with a search field and one trigger/insertion pair per phrase', () => {
    const { textComponents } = openPhrasesPage();
    const phrases = DEFAULT_SETTINGS.textExpansionPhrases ?? [];

    expect(textComponents).toHaveLength(phrases.length * 2 + 1);
    expect(textComponents[0]!.inputEl.classList.has('rp-phrase-search')).toBe(true);
    expect(textComponents[1]!.inputEl.value).toBe(phrases[0]!.trigger);
    expect(textComponents[2]!.inputEl.value).toBe(phrases[0]!.replacement);
  });

  it('returns to the main page with the back button', () => {
    const rendered = openPhrasesPage();
    const back = rendered.buttonComponents.find((button) => button.text === 'settings.back');

    expect(back).toBeDefined();
    __resetObsidianMocks();
    back!.click!();

    expect(__getMockTextComponents()).toHaveLength(3);
    expect(__getMockToggleComponents()).toHaveLength(5);
  });

  it('edits a trigger in place and saves after the debounce', async () => {
    vi.useFakeTimers();
    try {
      const { plugin, textComponents } = openPhrasesPage();
      const trigger = textComponents[1]!.inputEl as unknown as {
        value: string;
        dispatchEvent: (event: { type: string }) => boolean;
      };

      trigger.value = ';new';
      trigger.dispatchEvent({ type: 'input' });
      expect(plugin.settings.textExpansionPhrases![0]!.trigger).toBe(';new');

      await vi.advanceTimersByTimeAsync(400);
      expect(plugin.saveSettingsCalls).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('switches a phrase between auto and hotkey with the icon button', () => {
    const { plugin, extraButtonComponents } = openPhrasesPage();

    // The first row's buttons are [mode, delete].
    expect(extraButtonComponents[0]!.icon).toBe('zap');
    extraButtonComponents[0]!.click!();

    expect(plugin.settings.textExpansionPhrases![0]!.mode).toBe('hotkey');
    expect(plugin.saveSettingsCalls).toBe(1);
    // The button updates in place: the list does not re-render, so scroll stays put.
    expect(extraButtonComponents[0]!.icon).toBe('keyboard');
    expect(extraButtonComponents[0]!.tooltip).toBe('settings.textExpansionPhraseModeToAuto');
  });

  it('adds a phrase at the top, clears the filter, and focuses its trigger field', () => {
    const rendered = openPhrasesPage();
    const initial = rendered.plugin.settings.textExpansionPhrases!.length;
    const search = rendered.textComponents[0]!.inputEl as unknown as {
      value: string;
      dispatchEvent: (event: { type: string }) => boolean;
    };

    search.value = 'no such phrase';
    search.dispatchEvent({ type: 'input' });

    const add = rendered.buttonComponents.find(
      (button) => button.text === 'settings.textExpansionAddPhrase',
    );
    expect(add).toBeDefined();
    add!.click!();

    expect(rendered.plugin.settings.textExpansionPhrases).toHaveLength(initial + 1);
    expect(rendered.plugin.settings.textExpansionPhrases![0]).toEqual({
      trigger: '',
      replacement: '',
      mode: 'auto',
    });
    expect(rendered.plugin.saveSettingsCalls).toBe(1);

    // The re-render appends a fresh search field (index 0) and the new blank row.
    const renderedPage = rendered.textComponents.slice(-((initial + 1) * 2 + 1));
    expect(renderedPage[0]!.inputEl.value).toBe('');
    expect(renderedPage[1]!.inputEl.value).toBe('');
    expect(renderedPage[1]!.inputEl.focused).toBe(true);

    // Newest page: first row's delete button.
    const newestButtons = __getMockExtraButtonComponents().slice(-((initial + 1) * 2));
    const deletes = newestButtons.filter((button) => button.icon === 'trash');
    deletes[0]!.click!();
    expect(rendered.plugin.settings.textExpansionPhrases).toHaveLength(initial);
  });

  it('filters rows by trigger or insertion and reports no matches', () => {
    const phrases: ExpansionRule[] = [
      { trigger: ';a', replacement: 'Alpha', mode: 'auto' },
      { trigger: ';b', replacement: 'Beta', mode: 'auto' },
      { trigger: ';c', replacement: 'Gamma', mode: 'auto' },
    ];
    const { containerEl, textComponents } = openPhrasesPage({ textExpansionPhrases: phrases });
    const search = textComponents[0]!.inputEl as unknown as {
      value: string;
      dispatchEvent: (event: { type: string }) => boolean;
    };
    const rows = Array.from(containerEl.querySelectorAll('.rp-phrase-row'));
    const noMatches = containerEl.querySelector('.rp-phrase-no-matches');
    const hiddenRows = (): boolean[] => rows.map(
      (row) => (row.classList as unknown as Set<string>).has('is-hidden'),
    );
    const noMatchesHidden = (): boolean => (
      noMatches!.classList as unknown as Set<string>
    ).has('is-hidden');
    expect(rows).toHaveLength(3);
    expect(noMatches).not.toBeNull();

    search.value = 'BETA';
    search.dispatchEvent({ type: 'input' });
    expect(hiddenRows()).toEqual([true, false, true]);
    expect(noMatchesHidden()).toBe(true);

    search.value = ';c';
    search.dispatchEvent({ type: 'input' });
    expect(hiddenRows()).toEqual([true, true, false]);

    search.value = 'missing';
    search.dispatchEvent({ type: 'input' });
    expect(hiddenRows()).toEqual([true, true, true]);
    expect(noMatchesHidden()).toBe(false);

    search.value = '';
    search.dispatchEvent({ type: 'input' });
    expect(hiddenRows()).toEqual([false, false, false]);
    expect(noMatchesHidden()).toBe(true);
  });

  it('keeps the search and add controls above the phrase list', () => {
    const { containerEl } = openPhrasesPage();
    const toolbar = containerEl.querySelector('.rp-phrase-toolbar');
    const list = containerEl.querySelector('.rp-phrase-list');
    const children = Array.from(containerEl.children);

    expect(toolbar).not.toBeNull();
    expect(list).not.toBeNull();
    expect(children.indexOf(toolbar!)).toBeLessThan(children.indexOf(list!));
  });

  it('shows already stored custom phrases in the same order', () => {
    const phrases: ExpansionRule[] = [
      { trigger: ';a', replacement: 'First', mode: 'hotkey' },
      { trigger: ';b', replacement: 'Second', mode: 'auto' },
    ];
    const { textComponents, extraButtonComponents } = openPhrasesPage({ textExpansionPhrases: phrases });

    expect(textComponents.slice(1).map((component) => component.inputEl.value)).toEqual([
      ';a', 'First', ';b', 'Second',
    ]);
    expect(extraButtonComponents[0]!.icon).toBe('keyboard');
    expect(extraButtonComponents[2]!.icon).toBe('zap');
  });
});

describe('Settings folder autocomplete (SETTINGS-01)', () => {
  beforeEach(() => {
    __resetObsidianMocks();
  });

  it('attaches folder suggesters to Protocol and Snippet fields only', () => {
    const { textComponents, suggesters } = renderSettings();

    // protocol folder, snippet folder, library URL
    expect(textComponents).toHaveLength(3);
    expect(suggesters).toHaveLength(2);
    expect(suggesters.map((suggester: { textInputEl: unknown }) => suggester.textInputEl)).toEqual([
      textComponents[0]!.inputEl,
      textComponents[1]!.inputEl,
    ]);
  });

  function edit(rendered: ReturnType<typeof renderSettings>, index: number, value: string): void {
    const input = rendered.textComponents[index]!.inputEl;
    input.value = value;
    input.dispatchEvent({ type: 'input', bubbles: true });
  }

  function apply(rendered: ReturnType<typeof renderSettings>): void {
    const button = rendered.buttonComponents.find(button => button.text === 'settings.storageApply');
    expect(button).toBeDefined();
    button!.click!();
  }

  function status(rendered: ReturnType<typeof renderSettings>): string | null {
    return rendered.containerEl.querySelector('p[data-rp-storage-status="true"]')?.textContent ?? null;
  }

  it('keeps per-character edits, Enter and blur local until explicit Apply', async () => {
    const rendered = renderSettings();
    for (const value of ['N', 'Ne', 'New', 'New/CT']) edit(rendered, 0, value);
    const input = rendered.textComponents[0]!.inputEl;
    input.dispatchEvent({ type: 'keydown', key: 'Enter' } as never);
    input.dispatchEvent({ type: 'blur' });
    await flushAsyncChanges();
    expect(rendered.plugin.settings.protocolFolderPath).toBe('Protocols');
    expect(rendered.plugin.saveSettingsCalls).toBe(0);
    expect(rendered.plugin.rebuildLibraryServicesCalls).toBe(0);
  });

  it('saves a normalized pair once before one rebuild, and deduplicates another Apply', async () => {
    const rendered = renderSettings();
    edit(rendered, 0, ' /Protocols\\CT/ ');
    edit(rendered, 1, 'New/Snippets');
    apply(rendered);
    apply(rendered);
    await flushAsyncChanges();
    apply(rendered);
    await flushAsyncChanges();
    expect(rendered.plugin.settings.protocolFolderPath).toBe('Protocols/CT');
    expect(rendered.plugin.settings.snippetFolderPath).toBe('New/Snippets');
    expect(rendered.plugin.lifecycle).toEqual(['save:start', 'save:end', 'rebuild']);
    expect(status(rendered)).toBe('settings.storageApplied');
  });

  it('keeps suggestion selection after blur as a draft, then applies the selected value', async () => {
    const rendered = renderSettings();
    edit(rendered, 0, 'Pro');
    rendered.textComponents[0]!.inputEl.dispatchEvent({ type: 'blur' });
    rendered.suggesters[0]!.selectSuggestion('Protocols/MR', {} as KeyboardEvent);
    rendered.suggesters[1]!.selectSuggestion('.radiprotocol/snippets/CT', {} as KeyboardEvent);
    await flushAsyncChanges();
    expect(rendered.plugin.saveSettingsCalls).toBe(0);
    apply(rendered);
    await flushAsyncChanges();
    expect(rendered.plugin.settings.protocolFolderPath).toBe('Protocols/MR');
    expect(rendered.plugin.settings.snippetFolderPath).toBe('.radiprotocol/snippets/CT');
    expect(rendered.plugin.lifecycle).toEqual(['save:start', 'save:end', 'rebuild']);
  });

  it('preserves empty protocol and default snippet semantics without checking folder existence', async () => {
    const rendered = renderSettings({ snippetFolderPath: 'Old' });
    edit(rendered, 0, ' ');
    edit(rendered, 1, '');
    apply(rendered);
    await flushAsyncChanges();
    expect(rendered.plugin.settings.protocolFolderPath).toBe('');
    expect(rendered.plugin.settings.snippetFolderPath).toBe('Snippets');
    edit(rendered, 0, 'Not yet created/CT');
    apply(rendered);
    await flushAsyncChanges();
    expect(rendered.plugin.settings.protocolFolderPath).toBe('Not yet created/CT');
  });

  it.each(['../outside', 'A/../B', './A', 'A/./B', 'C:\\vault', 'https://host/folder', '//server/share', '\\\\server\\share', 'A\u0000B', 'A\nB']) (
    'rejects unsafe path %j without persisting either field', async value => {
      const rendered = renderSettings();
      edit(rendered, 0, 'New');
      edit(rendered, 1, value);
      apply(rendered);
      await flushAsyncChanges();
      expect(rendered.plugin.settings.protocolFolderPath).toBe('Protocols');
      expect(rendered.plugin.settings.snippetFolderPath).toBe('Snippets');
      expect(rendered.plugin.saveSettingsCalls).toBe(0);
      expect(rendered.plugin.rebuildLibraryServicesCalls).toBe(0);
      expect(status(rendered)).toBe('settings.storageInvalid');
      expect(rendered.textComponents[1]!.inputEl.getAttribute('aria-invalid')).toBe('true');
    },
  );

  it('does nothing for unchanged normalized values', async () => {
    const rendered = renderSettings();
    edit(rendered, 0, ' Protocols/ ');
    apply(rendered);
    await flushAsyncChanges();
    expect(rendered.plugin.saveSettingsCalls).toBe(0);
    expect(rendered.plugin.rebuildLibraryServicesCalls).toBe(0);
  });

  it('does not publish drafts through an unrelated settings save or display rebuild', async () => {
    const rendered = renderSettings();
    edit(rendered, 0, 'Unsaved/CT');
    await rendered.toggleComponents[0]!.trigger(true);
    rendered.tab.display();
    expect(rendered.plugin.settings.protocolFolderPath).toBe('Protocols');
    expect(rendered.plugin.rebuildLibraryServicesCalls).toBe(0);
    expect(rendered.textComponents.at(-3)!.inputEl.value).toBe('Unsaved/CT');
  });

  it('keeps old active roots and retryable drafts after an unconfirmed save, without leaking adapter errors', async () => {
    const rendered = renderSettings();
    const save = vi.spyOn(rendered.plugin, 'saveSettings').mockRejectedValueOnce(new Error('private path'));
    edit(rendered, 0, 'New');
    apply(rendered);
    await flushAsyncChanges();
    expect(rendered.plugin.settings.protocolFolderPath).toBe('Protocols');
    expect(rendered.plugin.rebuildLibraryServicesCalls).toBe(0);
    expect(rendered.textComponents[0]!.inputEl.value).toBe('New');
    expect(status(rendered)).toBe('settings.storageSaveFailed');
    apply(rendered);
    await flushAsyncChanges();
    expect(save).toHaveBeenCalledTimes(2);
    expect(rendered.plugin.settings.protocolFolderPath).toBe('New');
    expect(rendered.plugin.rebuildLibraryServicesCalls).toBe(1);
  });

  it('reports saved-but-not-active rebuild failure and retries rebuild without another save', async () => {
    const rendered = renderSettings();
    const rebuild = vi.spyOn(rendered.plugin, 'rebuildLibraryServices').mockRejectedValueOnce(new Error('private path'));
    edit(rendered, 0, 'New');
    apply(rendered);
    await flushAsyncChanges();
    expect(rendered.plugin.settings.protocolFolderPath).toBe('New');
    expect(rendered.plugin.saveSettingsCalls).toBe(1);
    expect(status(rendered)).toBe('settings.storageRebuildFailed');
    apply(rendered);
    await flushAsyncChanges();
    expect(rendered.plugin.saveSettingsCalls).toBe(1);
    expect(rebuild).toHaveBeenCalledTimes(2);
    expect(status(rendered)).toBe('settings.storageApplied');
  });

  it('re-saves even unchanged old paths after a write-then-reject outcome', async () => {
    const rendered = renderSettings();
    let diskPath = 'Protocols';
    const original = rendered.plugin.saveStoragePaths.bind(rendered.plugin);
    const save = vi.spyOn(rendered.plugin, 'saveStoragePaths').mockImplementationOnce(async paths => {
      diskPath = paths.protocolFolderPath;
      throw new Error('synthetic write reached disk');
    });
    edit(rendered, 0, 'New');
    apply(rendered);
    await flushAsyncChanges();
    expect(diskPath).toBe('New');
    expect(rendered.plugin.settings.protocolFolderPath).toBe('Protocols');
    edit(rendered, 0, 'Protocols');
    expect(status(rendered)).toBe('settings.storageSaveFailed');
    save.mockImplementationOnce(async paths => { await original(paths); diskPath = paths.protocolFolderPath; });
    apply(rendered);
    await flushAsyncChanges();
    expect(save).toHaveBeenCalledTimes(2);
    expect(diskPath).toBe('Protocols');
    expect(rendered.plugin.rebuildLibraryServicesCalls).toBe(1);
    expect(status(rendered)).toBe('settings.storageApplied');
  });

  it('keeps a rerendered Apply disabled until a delayed rebuild settles, then can apply later edits', async () => {
    const rendered = renderSettings();
    let resolve!: () => void;
    const rebuild = vi.spyOn(rendered.plugin, 'rebuildLibraryServices').mockImplementationOnce(() => new Promise<void>(r => { resolve = r; }));
    edit(rendered, 0, 'New');
    apply(rendered);
    await flushAsyncChanges();
    rendered.tab.display();
    const latest = rendered.buttonComponents.filter(button => button.text === 'settings.storageApply').at(-1)!;
    expect(latest.disabled).toBe(true);
    latest.click!();
    expect(rebuild).toHaveBeenCalledTimes(1);
    expect(rendered.plugin.saveSettingsCalls).toBe(1);
    resolve();
    await flushAsyncChanges();
    expect(latest.disabled).toBe(false);
    expect(status(rendered)).toBe('settings.storageApplied');
  });

  it('guards both fields during a delayed save and preserves edits made in flight', async () => {
    const rendered = renderSettings();
    let resolve!: () => void;
    const save = vi.spyOn(rendered.plugin, 'saveSettings').mockImplementationOnce(() => new Promise<void>(r => { resolve = r; }));
    edit(rendered, 0, 'New');
    apply(rendered);
    edit(rendered, 0, 'Later');
    apply(rendered);
    expect(save).toHaveBeenCalledTimes(1);
    expect(rendered.plugin.settings.protocolFolderPath).toBe('Protocols');
    resolve();
    await flushAsyncChanges();
    expect(rendered.textComponents[0]!.inputEl.value).toBe('Later');
    expect(status(rendered)).toBe('settings.storageDraft');
    apply(rendered);
    await flushAsyncChanges();
    expect(rendered.plugin.settings.protocolFolderPath).toBe('Later');
    expect(rendered.plugin.rebuildLibraryServicesCalls).toBe(2);
  });
});
