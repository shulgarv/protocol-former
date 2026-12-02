"""Compare a newly observed native checkbox-state limitation on old/fixed builds.
Only swaps exact verified plugin assets inside the authorized synthetic vault;
finally restores the current local build. Not a physical screen-reader test.
"""
import hashlib
import json
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent
REPO=Path('/home/hermes/projects/protocol-former')
OLD=Path('/home/hermes/.hermes/cache/scratch/pf13-popout-20261202/vault/.obsidian/plugins/radiprotocol')
TARGET=ROOT/'vault/.obsidian/plugins/radiprotocol'
assert hashlib.sha256((OLD/'main.js').read_bytes()).hexdigest()=='0ebadea23b7352628f7a6d0fa1454842f7ca35f2f4e9d6089c3411ed79ee7bee'
with sync_playwright() as pw:
    browser=pw.chromium.connect_over_cdp('http://127.0.0.1:9233')
    context=browser.contexts[0]
    main=next(p for p in context.pages if p.url.startswith('app://obsidian.md'))
    assert main.evaluate('app.vault.adapter.basePath')==str(ROOT/'vault')

    def install(source):
        main.evaluate('async () => {app.setting.close();await app.plugins.unloadPlugin("radiprotocol");}')
        for name in ['main.js','styles.css','manifest.json']:
            shutil.copy2(source/name,TARGET/name)
            assert (source/name).read_bytes()==(TARGET/name).read_bytes()
        main.evaluate('async () => {await app.plugins.loadPlugin("radiprotocol");app.setting.open();app.setting.openTabById("radiprotocol");}')
        main.wait_for_function('app.setting.activeTab?.id==="radiprotocol"')
        main.wait_for_timeout(250)

    def snapshot(label):
        page=next(p for p in context.pages if p!=main and 'Settings' in p.title())
        client=context.new_cdp_session(page)
        nodes=client.send('Accessibility.getFullAXTree')['nodes']
        result={
            'label':label,'hash':hashlib.sha256((TARGET/'main.js').read_bytes()).hexdigest(),
            'dom':page.evaluate('''() => [...document.querySelectorAll('.checkbox-container')].map(e=>({label:e.closest('.setting-item').querySelector('.setting-item-name').textContent,visualEnabled:e.classList.contains('is-enabled'),nativeChecked:e.querySelector('input').checked,html:e.outerHTML}))'''),
            'ax':[{'name':n.get('name',{}).get('value',''),'properties':n.get('properties',[])} for n in nodes if n.get('role',{}).get('value')=='checkbox'],
            'settings':main.evaluate('() => {let p=app.plugins.plugins.radiprotocol;return {useSidebarRunner:p.settings.useSidebarRunner,enableRunnerDraft:p.settings.enableRunnerDraft,showRunnerKeyHints:p.settings.showRunnerKeyHints,textExpansionEnabled:p.settings.textExpansionEnabled,textExpansionInEditor:p.settings.textExpansionInEditor};}')
        }
        client.detach()
        return result
    output=[]
    try:
        install(OLD)
        output.append(snapshot('baseline'))
    finally:
        install(REPO)
    output.append(snapshot('fixed'))
    assert [r['visualEnabled'] for r in output[0]['dom']]==[r['visualEnabled'] for r in output[1]['dom']]
    assert any(r['visualEnabled']!=r['nativeChecked'] for r in output[0]['dom'])
    assert any(r['visualEnabled']!=r['nativeChecked'] for r in output[1]['dom'])
    result={'classification':'Pre-existing host-native checked-state discrepancy on both exact builds; names fixed, not full accessibility acceptance','snapshots':output}
    target=ROOT/'checkbox-state-baseline-comparison.json'
    assert not target.exists(),target
    target.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({'classification':result['classification'],'baselineHash':output[0]['hash'],'fixedHash':output[1]['hash'],'baselineState':output[0]['dom'],'fixedState':output[1]['dom']},ensure_ascii=False,indent=2))
    main.evaluate('() => {app.setting.close();}')
