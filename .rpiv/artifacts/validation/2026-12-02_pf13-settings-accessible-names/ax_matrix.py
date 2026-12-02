"""Bounded real-host Settings AX before/after matrix, synthetic vault only.
Phase before uses the baseline installed build; after uses explicitly installed
fixed assets. Locale configuration here is fixture setup, not keyboard coverage.
"""
import collections
import hashlib
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parent
REPO = Path('/home/hermes/projects/protocol-former')
PHASE = sys.argv[1]
assert PHASE in ['before','after']
RESULTS = ROOT / (PHASE + '-ax-results.jsonl')
assert not RESULTS.exists(), RESULTS
KEYS = ['useSidebarRunner','enableRunnerDraft','runnerKeyHints','textExpansionEnabled','textExpansionInEditor']

with sync_playwright() as pw:
    browser = pw.chromium.connect_over_cdp('http://127.0.0.1:9233')
    context = browser.contexts[0]
    main = next(p for p in context.pages if p.url.startswith('app://obsidian.md'))
    assert main.evaluate('app.vault.adapter.basePath') == str(ROOT / 'vault')
    trust = main.get_by_role('button',name='Trust author and enable plugins',exact=True)
    if trust.count():
        trust.click()
    main.wait_for_function('app.setting.pluginTabs.some(t=>t.id==="radiprotocol")')
    assets = {name:hashlib.sha256((ROOT / 'vault/.obsidian/plugins/radiprotocol' / name).read_bytes()).hexdigest() for name in ['main.js','styles.css','manifest.json']}
    if PHASE == 'before':
        assert assets['main.js'] == '0ebadea23b7352628f7a6d0fa1454842f7ca35f2f4e9d6089c3411ed79ee7bee'
    else:
        for name in assets:
            assert assets[name] == hashlib.sha256((REPO/name).read_bytes()).hexdigest(), name
    data = ROOT / 'vault/.obsidian/plugins/radiprotocol/data.json'
    before = data.read_bytes()
    errors = []
    context.on('page',lambda p:p.on('pageerror',lambda e:errors.append(str(e))))
    main.on('pageerror',lambda e:errors.append(str(e)))
    for popout in [True,False]:
        mode = 'popout' if popout else 'same-window'
        for locale in ['en','ru']:
            main.evaluate('''({popout,locale}) => {
              app.setting.close();app.vault.setConfig('settingsPopoutWindow',popout);
              const p=app.plugins.plugins.radiprotocol;p.settings.locale=locale;p.i18n.setLocale(locale);
              app.setting.open();app.setting.openTabById('radiprotocol');
            }''',{'popout':popout,'locale':locale})
            main.wait_for_function('app.setting.activeTab?.id === "radiprotocol"')
            main.wait_for_timeout(250)
            page = next(p for p in context.pages if p != main and 'Settings' in p.title()) if popout else main
            page.bring_to_front()
            main.evaluate('''popout => {
              const w=require('@electron/remote').BrowserWindow.getAllWindows().find(w=>w.getTitle().startsWith('Settings -')===popout);w.focus();
            }''',popout)
            dropdown = page.locator('.setting-item-control select').first
            dropdown.focus()
            page.wait_for_timeout(100)
            assert dropdown.evaluate('e=>e.isActiveElement()'), 'Host focus precondition'
            client = context.new_cdp_session(page)
            nodes = client.send('Accessibility.getFullAXTree')['nodes']
            controls = [{'role':n.get('role',{}).get('value'),'name':n.get('name',{}).get('value',''),'backendDOMNodeId':n.get('backendDOMNodeId')} for n in nodes if n.get('role',{}).get('value') in ['checkbox','combobox']]
            assert collections.Counter(c['role'] for c in controls) == {'checkbox':5,'combobox':2}, controls
            if PHASE == 'before':
                assert all(not c['name'] for c in controls), controls
            else:
                settings = json.loads((REPO / ('src/i18n/locales/' + locale + '.json')).read_text())['settings']
                assert sorted(c['name'] for c in controls if c['role']=='checkbox') == sorted(settings[k] for k in KEYS), controls
                assert sorted(c['name'] for c in controls if c['role']=='combobox') == sorted([settings['languageLabel'],settings['textSeparator']]), controls
            dom = page.evaluate('''() => [...document.querySelectorAll('.setting-item')].flatMap(row => {
              const controls=[...row.querySelectorAll('select:not([aria-hidden="true"]),.checkbox-container')];
              return controls.map(e=>({label:row.querySelector('.setting-item-name')?.textContent,name:e.getAttribute('aria-label'),element:e.tagName}));
            })''')
            assert len(dom)==7, dom
            if PHASE == 'after':
                assert all(c['label']==c['name'] for c in dom), dom
            output={'phase':PHASE,'mode':mode,'locale':locale,'controls':controls,'domNames':dom,'assets':assets,'hostTitle':main.title(),'observedPageerrors':errors}
            assert data.read_bytes()==before, 'Rendering-only matrix saved plugin settings'
            path=ROOT/(PHASE+'-'+mode+'-'+locale+'-ax.json')
            assert not path.exists(), path
            path.write_text(json.dumps(output,ensure_ascii=False,indent=2)+'\n')
            row={'name':PHASE+'/'+mode+'/'+locale+'/seven-control-ax-names','result':'OBSERVED_UNNAMED' if PHASE=='before' else 'PASS','detail':{'names':[c['name'] for c in controls],'settingsFileUnchanged':True}}
            with RESULTS.open('a') as f:f.write(json.dumps(row,ensure_ascii=False)+'\n')
            print(json.dumps(row,ensure_ascii=False),flush=True)
            client.detach()
    assert not errors, errors
    main.evaluate('() => {app.setting.close();}')
