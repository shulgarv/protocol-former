"""Real Tab/Space/select keys and persisted readback, scoped synthetic host.
Initial focus and fixture locale use APIs; changes under test use keyboard.
Toggle value assertions use the host's visible is-enabled class and persisted
settings. Native input.checked/AX checked is independently recorded as an
existing host limitation, not silently counted as validated accessible state.
"""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parent
REPO = Path('/home/hermes/projects/protocol-former')
RESULTS = ROOT/'keyboard-final-results.jsonl'
assert not RESULTS.exists(), RESULTS
DATA = ROOT/'vault/.obsidian/plugins/radiprotocol/data.json'
TOGGLES = [('useSidebarRunner','useSidebarRunner'),('enableRunnerDraft','enableRunnerDraft'),('runnerKeyHints','showRunnerKeyHints'),('textExpansionEnabled','textExpansionEnabled'),('textExpansionInEditor','textExpansionInEditor')]


def record(name,detail):
    row={'name':name,'result':'PASS','detail':detail}
    with RESULTS.open('a') as f:f.write(json.dumps(row,ensure_ascii=False)+'\n')
    print(json.dumps(row,ensure_ascii=False),flush=True)


with sync_playwright() as pw:
    browser=pw.chromium.connect_over_cdp('http://127.0.0.1:9233')
    context=browser.contexts[0]
    main=next(p for p in context.pages if p.url.startswith('app://obsidian.md'))
    assert main.evaluate('app.vault.adapter.basePath')==str(ROOT/'vault')
    errors=[]
    context.on('page',lambda p:p.on('pageerror',lambda e:errors.append(str(e))))
    main.on('pageerror',lambda e:errors.append(str(e)))
    main.evaluate('''() => {
      const p=app.plugins.plugins.radiprotocol,original=p.saveSettings;
      if(window.__pf13A11yProbe)throw Error('Existing probe');
      window.__pf13A11yProbe={started:0,completed:0,restore(){p.saveSettings=original}};
      p.saveSettings=async function(...args){__pf13A11yProbe.started++;const result=await original.apply(this,args);__pf13A11yProbe.completed++;return result;};
    }''')

    def completed():
        return main.evaluate('__pf13A11yProbe.completed')

    def wait_save(expected,key,value):
        main.wait_for_function('n=>__pf13A11yProbe.completed===n',arg=expected)
        state=main.evaluate('() => ({started:__pf13A11yProbe.started,completed:__pf13A11yProbe.completed})')
        assert state['started']==expected and state['completed']==expected,state
        saved=json.loads(DATA.read_text())
        assert saved[key]==value,(key,value,saved.get(key))
        return state

    def tab_to(page,target,reverse=False):
        # Never programmatically focus the target toggle; reach it with real Tab.
        for count in range(64):
            if target.evaluate('e=>e===e.ownerDocument.activeElement'):
                assert target.evaluate('e=>e.isActiveElement()'),'Host focus mismatch'
                return count
            page.keyboard.press('Shift+Tab' if reverse else 'Tab')
        raise AssertionError('Tab did not reach expected control')

    def ax_names(page,locale):
        settings=json.loads((REPO/('src/i18n/locales/'+locale+'.json')).read_text())['settings']
        client=context.new_cdp_session(page)
        nodes=client.send('Accessibility.getFullAXTree')['nodes']
        names=[n.get('name',{}).get('value','') for n in nodes if n.get('role',{}).get('value') in ['checkbox','combobox']]
        client.detach()
        expected=[settings['languageLabel'],settings['textSeparator']]+[settings[key] for key,_ in TOGGLES]
        assert sorted(names)==sorted(expected),(names,expected)
        return names

    try:
        for popout in [True,False]:
            mode='popout' if popout else 'same-window'
            for locale in ['en','ru']:
                settings=json.loads((REPO/('src/i18n/locales/'+locale+'.json')).read_text())['settings']
                main.evaluate('''({popout,locale})=>{
                  app.setting.close();app.vault.setConfig('settingsPopoutWindow',popout);
                  const p=app.plugins.plugins.radiprotocol;p.settings.locale=locale;p.i18n.setLocale(locale);
                  app.setting.open();app.setting.openTabById('radiprotocol');
                }''',{'popout':popout,'locale':locale})
                main.wait_for_function('app.setting.activeTab?.id==="radiprotocol"')
                main.wait_for_timeout(250)
                page=next(p for p in context.pages if p!=main and 'Settings' in p.title()) if popout else main
                page.bring_to_front()
                main.evaluate('''popout=>{require('@electron/remote').BrowserWindow.getAllWindows().find(w=>w.getTitle().startsWith('Settings -')===popout).focus();}''',popout)
                language=page.get_by_role('combobox',name=settings['languageLabel'],exact=True)
                language.focus() # Initial setup only; all toggle targets reached via Tab.
                assert language.evaluate('e=>e.isActiveElement()')
                for name_key,data_key in TOGGLES:
                    checkbox=page.get_by_role('checkbox',name=settings[name_key],exact=True)
                    label=checkbox.locator('..')
                    tabs=tab_to(page,label)
                    old=label.evaluate('e=>e.classList.contains("is-enabled")')
                    start=completed()
                    page.keyboard.press('Space')
                    wait_save(start+1,data_key,not old)
                    assert label.evaluate('e=>e.classList.contains("is-enabled")')==(not old)
                    page.keyboard.press('Space')
                    counts=wait_save(start+2,data_key,old)
                    assert label.evaluate('e=>e.classList.contains("is-enabled")')==old
                    record(mode+'/'+locale+'/tab-space/'+data_key,{'tabSteps':tabs,'changedAndRestored':True,'persistedReadback':True,'stateAssertion':'visible host class + persisted settings, NOT native input.checked/AX checked','saveMethodCounts':counts})
                separator=page.get_by_role('combobox',name=settings['textSeparator'],exact=True)
                # Independent dropdown scenario: reset initial focus; do not
                # claim coverage of the host's whole-window Tab wrap policy.
                page.get_by_role('combobox',name=settings['languageLabel'],exact=True).focus()
                tabs=tab_to(page,separator)
                assert separator.input_value()=='newline'
                start=completed()
                page.keyboard.press('End')
                page.keyboard.press('Enter')
                wait_save(start+1,'textSeparator','space')
                assert separator.input_value()=='space'
                page.keyboard.press('Home')
                page.keyboard.press('Enter')
                counts=wait_save(start+2,'textSeparator','newline')
                assert separator.input_value()=='newline'
                record(mode+'/'+locale+'/separator-native-keys',{'tabSteps':tabs,'changedAndRestored':True,'persistedReadback':True,'saveMethodCounts':counts})
                language=page.get_by_role('combobox',name=settings['languageLabel'],exact=True)
                tabs=tab_to(page,language,reverse=True)
                other='ru' if locale=='en' else 'en'
                start=completed()
                page.keyboard.press('End' if other=='ru' else 'Home')
                page.keyboard.press('Enter')
                wait_save(start+1,'locale',other)
                main.wait_for_function('locale=>app.plugins.plugins.radiprotocol.i18n.getLocale()===locale',arg=other)
                changed_names=ax_names(page,other)
                other_settings=json.loads((REPO/('src/i18n/locales/'+other+'.json')).read_text())['settings']
                language=page.get_by_role('combobox',name=other_settings['languageLabel'],exact=True)
                # Rerender resets focus; set up the separate return-language
                # keyboard action explicitly, not a focus-return acceptance claim.
                language.focus()
                assert language.evaluate('e=>e.isActiveElement()')
                page.keyboard.press('End' if locale=='ru' else 'Home')
                page.keyboard.press('Enter')
                counts=wait_save(start+2,'locale',locale)
                restored_names=ax_names(page,locale)
                record(mode+'/'+locale+'/language-native-keys-and-ax-refresh',{'initialTabSteps':tabs,'changedAndRestored':True,'persistedReadback':True,'otherLanguageNames':changed_names,'restoredNames':restored_names,'saveMethodCounts':counts})
        assert not errors,errors
        record('native/keyboard-no-pageerrors',{'errors':errors,'host':main.title()})
    finally:
        main.evaluate('() => {__pf13A11yProbe.restore();delete window.__pf13A11yProbe;app.setting.close();}')
