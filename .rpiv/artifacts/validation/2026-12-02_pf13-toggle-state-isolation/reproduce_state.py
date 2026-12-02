"""Real stock ToggleComponent state/AX isolation. Synthetic host only.

Run from a fresh synthetic scratch fixture seeded by launch_host.py and
install_probe.py with its local probe trusted/enabled. Only a diagnostic:
OBSERVED means the asserted host value/callback/DOM/AX facts were recorded,
not that accessibility acceptance passed. Does not load Protocol Former.
"""
import collections
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
VAULT = ROOT/'vault'
RESULTS = ROOT/'state-results.jsonl'
assert not RESULTS.exists(), 'Refuse replacing results'
IDS = ['stock-false','stock-true','named-true','direct-true']
SNAPSHOT = r'''() => {
  const probe = window.opener?.pf13Probe ?? window.pf13Probe;
  return [...document.querySelectorAll('[data-probe-id]')].map(e => {
    const id=e.dataset.probeId, input=e.matches('input')?e:e.querySelector('input');
    const c=probe?.controls[id];
    return {id,publicValue:c?c.getValue():null,visualEnabled:c?e.classList.contains('is-enabled'):null,
      checked:input.checked,focused:e===document.activeElement,html:e.outerHTML};
  });
}'''

with sync_playwright() as pw:
    browser = pw.chromium.connect_over_cdp('http://127.0.0.1:9233')
    context = browser.contexts[0]
    main = next(p for p in context.pages if p.url.startswith('app://obsidian.md'))
    assert main.evaluate('app.vault.adapter.basePath') == str(VAULT)
    assert main.evaluate('Object.keys(app.plugins.plugins)') == ['pf13-toggle-probe']
    assert main.evaluate('pf13Probe.apiVersion') == '1.15.1'
    errors=[]
    main.on('pageerror', lambda e: errors.append(str(e)))
    context.on('page',lambda p:p.on('pageerror',lambda e:errors.append(str(e))))

    for popout in [False, True]:
        mode = 'popout' if popout else 'same-window'
        main.evaluate('''popout => {app.setting.close();app.vault.setConfig('settingsPopoutWindow',popout);app.setting.open();app.setting.openTabById('pf13-toggle-probe');}''',popout)
        main.wait_for_function('app.setting.activeTab?.id==="pf13-toggle-probe"')
        main.wait_for_timeout(300)
        page = next(p for p in context.pages if p != main and 'Settings' in p.title()) if popout else main
        page.bring_to_front()
        main.evaluate('''popout => {const w=require('@electron/remote').BrowserWindow.getAllWindows().find(w=>w.getTitle().startsWith('Settings -')===popout);if(!w)throw Error('Missing native window');w.focus();}''',popout)
        probe=page.locator('[data-probe-id="stock-false"]')
        probe.focus()
        page.wait_for_timeout(100)
        assert probe.evaluate('e=>e.isActiveElement()'), 'Host focus precondition'
        client=context.new_cdp_session(page)

        def snapshot(phase, id=None, expected=None, callback_delta=None):
            # Get public values from the authoritative main-window probe, even
            # if the Settings DOM belongs to a native popout document.
            dom=page.evaluate(SNAPSHOT)
            public=main.evaluate('() => Object.fromEntries(Object.entries(pf13Probe.controls).map(([k,c])=>[k,c.getValue()]))')
            for row in dom:
                if row['id'] in public:
                    row['publicValue']=public[row['id']]
                    assert row['visualEnabled']==row['publicValue'], row
            tree=client.send('Accessibility.getFullAXTree')['nodes']
            ax=[]
            for node in tree:
                if node.get('role',{}).get('value')!='checkbox':
                    continue
                attrs=client.send('DOM.describeNode',{'backendNodeId':node['backendDOMNodeId']})['node'].get('attributes',[])
                attrs=dict(zip(attrs[0::2],attrs[1::2]))
                # Native input sits under the public label; map its backend
                # DOM identity to the fixture id without relying on AX order.
                resolved=client.send('DOM.resolveNode',{'backendNodeId':node['backendDOMNodeId']})['object']['objectId']
                identity=client.send('Runtime.callFunctionOn',{'objectId':resolved,'functionDeclaration':'function(){return this.closest("[data-probe-id]")?.dataset.probeId;}','returnByValue':True})['result'].get('value')
                client.send('Runtime.releaseObject',{'objectId':resolved})
                ax.append({'id':identity,'name':node.get('name',{}).get('value',''),'checked':next(p['value']['value'] for p in node.get('properties',[]) if p['name']=='checked'),'backendDOMNodeId':node['backendDOMNodeId']})
            assert collections.Counter(r['id'] for r in ax)=={i:1 for i in IDS+['html-true']}, ax
            for row in dom:
                a=next(a for a in ax if a['id']==row['id'])
                assert a['checked']==str(row['checked']).lower(), (a,row)
            changes=main.evaluate('pf13Probe.changes')
            row=next((r for r in dom if r['id']==id),None)
            if expected is not None:
                assert row['publicValue']==expected,(phase,row)
            if callback_delta is not None:
                assert len(changes)==callback_delta['before']+callback_delta['count'],(phase,changes,callback_delta)
                if callback_delta['count']:
                    assert changes[-1]=={'id':id,'value':expected},(phase,changes)
            result={'name':f'{mode}/{phase}', 'result':'OBSERVED', 'mode':mode,'phase':phase,'target':id,'dom':dom,'ax':ax,'callbacks':changes,'nativeMismatchIds':[r['id'] for r in dom if r['publicValue'] is not None and r['publicValue']!=r['checked']]}
            assert not (ROOT/(mode+'-'+phase+'-ax.json')).exists()
            (ROOT/(mode+'-'+phase+'-ax.json')).write_text(json.dumps(tree,ensure_ascii=False,indent=2)+'\n')
            with RESULTS.open('a') as f:f.write(json.dumps(result,ensure_ascii=False)+'\n')
            print(json.dumps({k:result[k] for k in ['name','result','nativeMismatchIds']}) ,flush=True)
            return result

        snapshot('initial')
        for id in IDS:
            # Public setValue and real host input are separate observations.
            for value in [False, True, True]:
                before=main.evaluate('pf13Probe.changes.length')
                old=main.evaluate('id=>pf13Probe.controls[id].getValue()',id)
                main.evaluate('({id,value})=>{pf13Probe.controls[id].setValue(value);}',{'id':id,'value':value})
                suffix='repeat-true' if value and old else str(value).lower()
                snapshot(id+'-set-'+suffix,id,value,{'before':before,'count':int(old!=value)})
            for key in ['Space','Space','Enter','Enter']:
                n=main.evaluate('pf13Probe.changes.length')
                old=main.evaluate('id=>pf13Probe.controls[id].getValue()',id)
                target=page.locator('[data-probe-id="'+id+'"]')
                target.focus()
                assert target.evaluate('e=>e.isActiveElement()')
                page.keyboard.press(key)
                page.wait_for_timeout(40)
                # Space/Enter is delivered through the actual native window.
                snapshot(id+'-'+key.lower()+'-'+str(n),id,not old,{'before':n,'count':1})
            for index in range(2):
                n=main.evaluate('pf13Probe.changes.length')
                old=main.evaluate('id=>pf13Probe.controls[id].getValue()',id)
                page.locator('[data-probe-id="'+id+'"]').click()
                page.wait_for_timeout(40)
                snapshot(id+'-mouse-'+str(index),id,not old,{'before':n,'count':1})

        plain=page.locator('input[data-probe-id="html-true"]')
        assert plain.is_checked()
        plain.click()
        assert not plain.is_checked()
        snapshot('html-mouse-false')
        plain.focus()
        assert plain.evaluate('e=>e.isActiveElement()')
        page.keyboard.press('Space')
        assert plain.is_checked()
        snapshot('html-space-true')
        page.screenshot(path=str(ROOT/(mode+'-synthetic-probe.png')))
        client.detach()
    assert not errors,errors
    summary={'host':main.evaluate('pf13Probe.apiVersion'),'plugins':main.evaluate('Object.keys(app.plugins.plugins)'),'pageerrors':errors,'vault':str(VAULT)}
    (ROOT/'host-final.json').write_text(json.dumps(summary,indent=2)+'\n')
    main.evaluate('() => {app.setting.close();}')

rows=[json.loads(line) for line in RESULTS.read_text().splitlines()]
assert len(rows)==len({r['name'] for r in rows})==78,len(rows)
summary={'observations':len(rows),'byMode':dict(collections.Counter(r['mode'] for r in rows)),'observationsWithMismatch':sum(bool(r['nativeMismatchIds']) for r in rows),'classification':'Stock host discrepancy; OBSERVED is not accessibility acceptance'}
(ROOT/'summary.json').write_text(json.dumps(summary,indent=2)+'\n')
print(json.dumps(summary,indent=2))
