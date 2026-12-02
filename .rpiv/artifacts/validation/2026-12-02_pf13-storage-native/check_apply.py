"""Native Settings Apply actions with explicitly injected failure boundaries."""
import hashlib
import json
import os
import re
from playwright.sync_api import expect
from host import DATA, REPO, ROOT, host

RUN = os.environ['PF13_STORAGE_RUN']
assert re.fullmatch(r'[a-z0-9-]+', RUN)
OUT = ROOT / RUN
LOCALE = json.loads((REPO/'src/i18n/locales/en.json').read_text())['settings']
KEYS = ('protocolFolderPath', 'snippetFolderPath')
BASE = ['Protocols', 'Snippets']
STATUS = '[data-rp-storage-status]'
FAULT = '''() => {
  const p=app.plugins.plugins.radiprotocol;
  if (window.__pf13Apply) throw Error('Probe already attached');
  const hooks={}, own={};
  for (const k of ['saveData','saveStoragePaths','rebuildLibraryServices']) {
    own[k]=Object.getOwnPropertyDescriptor(p,k); hooks[k]=p[k];
  }
  const pair=()=>[p.settings.protocolFolderPath,p.settings.snippetFolderPath];
  const servicePair=()=>[p.libraryService.settings.protocolFolderPath,p.libraryService.settings.snippetFolderPath];
  let baseline=[p.libraryService,p.registryClient];
  const f=window.__pf13Apply={mode:'pass',save:0,write:0,rebuild:0,actualRebuildErrors:0,writes:[],release:null,
    refresh(){ baseline=[p.libraryService,p.registryClient]; },
    read(){return {save:f.save,write:f.write,rebuild:f.rebuild,actualRebuildErrors:f.actualRebuildErrors,writes:f.writes,
      memory:pair(),service:servicePair(),oldService:p.libraryService===baseline[0],oldClient:p.registryClient===baseline[1],
      coherent:p.libraryService.registryClient===p.registryClient,waiting:!!f.release};},
    restore(){
      if(f.release) f.release();
      for(const k of Object.keys(hooks)) {
        if(own[k]) Object.defineProperty(p,k,own[k]); else delete p[k];
        if(p[k]!==hooks[k]) throw Error('Hook restoration failed: '+k);
      }
      delete window.__pf13Apply;
    }};
  p.saveStoragePaths=async function(...args) { f.save++; return hooks.saveStoragePaths.apply(this,args); };
  p.saveData=async function(data) {
    f.write++; f.writes.push([data.protocolFolderPath,data.snippetFolderPath]);
    if(f.mode==='prewrite') throw Error('PF13_SYNTHETIC_PRIVATE_PREWRITE');
    if(f.mode==='gate') await new Promise(resolve=>{f.release=()=>{f.release=null;resolve();};});
    const result=await hooks.saveData.call(this,data);
    if(f.mode==='postwrite') throw Error('PF13_SYNTHETIC_PRIVATE_POSTWRITE');
    return result;
  };
  p.rebuildLibraryServices=async function(...args) {
    f.rebuild++;
    if(f.mode!=='rebuild') return hooks.rebuildLibraryServices.apply(this,args);
    // Fault *inside* the actual rebuild before service publication. Only the
    // synchronous translation-bind access used for constructing the new service
    // fails; restore the inherited method before the Settings catch renders.
    const descriptor=Object.getOwnPropertyDescriptor(this.i18n,'t');
    const tr=this.i18n.t;
    this.i18n.t=new Proxy(tr,{get(target,key,rcv){
      if(key==='bind') throw Error('PF13_SYNTHETIC_PRIVATE_SERVICE_CONSTRUCTION');
      return Reflect.get(target,key,rcv);
    }});
    try { return await hooks.rebuildLibraryServices.apply(this,args); }
    catch(e){if(!String(e).includes('PF13_SYNTHETIC_PRIVATE_SERVICE_CONSTRUCTION')) throw e; f.actualRebuildErrors++; throw e;}
    finally {if(descriptor) Object.defineProperty(this.i18n,'t',descriptor); else delete this.i18n.t;}
  };
}'''


def record(name, **detail):
    row = {'name': name, 'result': 'PASS', **detail}
    line = json.dumps(row, ensure_ascii=False)
    with (OUT/'results.jsonl').open('a') as f:
        f.write(line+'\n')
    print(line, flush=True)


def disk(label):
    raw=DATA.read_bytes()
    with (OUT/f'data-{label}.json').open('xb') as f:
        f.write(raw)
    parsed=json.loads(raw)
    return {'roots':[parsed[k] for k in KEYS], 'sha256':hashlib.sha256(raw).hexdigest()}


def settings(page):
    page.evaluate('() => {app.setting.open(); app.setting.openTabById("radiprotocol");}')
    page.wait_for_function('app.setting.activeTab?.id === "radiprotocol"')
    fields=[page.get_by_role('textbox', name=LOCALE[k], exact=True) for k in ('protocolFolder','snippetFolder')]
    apply=page.get_by_role('button',name=LOCALE['storageApply'],exact=True)
    expect(apply).to_be_visible()
    return fields,apply


def fill(fields, roots):
    for field, root in zip(fields,roots):
        if field.input_value() != root:
            field.fill(root)
            if field.page.locator('.suggestion-container:visible').count():
                field.press('Escape')


def status(page, key):
    item=page.locator(STATUS)
    expect(item).to_be_visible()
    expect(item).to_have_text(LOCALE[key])
    assert item.get_attribute('role')=='status' and item.get_attribute('aria-live')=='polite'
    return item.inner_text()


def run():
    OUT.mkdir(exist_ok=False)
    with host() as (context,page):
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        assert page.evaluate('Object.keys(app.plugins.plugins)')==['radiprotocol']
        fields,apply=settings(page)
        state=lambda: page.evaluate('window.__pf13Apply.read()')
        def mode(value):
            page.evaluate('m=>{window.__pf13Apply.mode=m;}',value)
        def ax(label):
            session=context.new_cdp_session(page)
            nodes=session.send('Accessibility.getFullAXTree')
            session.detach()
            with (OUT/f'{label}-ax.json').open('x') as out:
                json.dump(nodes,out)
            statuses=[n for n in nodes['nodes'] if n.get('role',{}).get('value')=='status' and not n.get('ignored')]
            assert statuses, 'No visible AX status'
        def roots(s, mem, service, *, old):
            assert s['memory']==mem and s['service']==service and s['coherent'],s
            assert s['oldService']==s['oldClient']==old,s
        def totals(s, save, write, rebuild):
            assert (s['save'],s['write'],s['rebuild']) == (save,write,rebuild),s
        before=disk('baseline')
        assert before['roots']==BASE and [f.input_value() for f in fields]==BASE
        page.evaluate(FAULT)
        try:
            pre=['StoragePrewriteProtocols','StoragePrewriteSnippets']
            mode('prewrite')
            fill(fields,pre)
            totals(state(),0,0,0)
            apply.click()
            message=status(page,'storageSaveFailed')
            expect(apply).to_be_enabled()
            s=state(); after=disk('pre-rejected')
            totals(s,1,1,0); roots(s,BASE,BASE,old=True)
            assert after==before and [f.input_value() for f in fields]==pre
            ax('pre-rejected')
            record('prewrite-rejection',message=message,state=s,disk=after,draft=pre)
            mode('pass')
            apply.press('Enter')
            message=status(page,'storageApplied'); s=state(); after=disk('pre-retry')
            totals(s,2,2,1); roots(s,pre,pre,old=False)
            assert after['roots']==pre
            record('prewrite-keyboard-retry',message=message,state=s,disk=after)

            page.evaluate('window.__pf13Apply.refresh()')
            post=['StoragePostwriteProtocols','StoragePostwriteSnippets']
            mode('postwrite'); fill(fields,post); apply.click()
            message=status(page,'storageSaveFailed'); s=state(); after=disk('post-rejected')
            totals(s,3,3,1); roots(s,pre,pre,old=True)
            assert after['roots']==post and [f.input_value() for f in fields]==post
            record('postwrite-rejection-unknown-outcome',message=message,state=s,disk=after,draft=post)
            mode('pass'); fill(fields,pre); apply.click()
            message=status(page,'storageApplied'); s=state(); after=disk('post-restore')
            totals(s,4,4,2); roots(s,pre,pre,old=False)
            assert after['roots']==pre and s['writes'][-2:]==[post,pre]
            record('retry-forces-save-of-old-in-memory-roots',message=message,state=s,disk=after)

            page.evaluate('window.__pf13Apply.refresh()')
            failed=['StorageRebuildProtocols','StorageRebuildSnippets']
            mode('rebuild'); fill(fields,failed); apply.click()
            message=status(page,'storageRebuildFailed'); s=state(); saved=disk('rebuild-failed')
            totals(s,5,5,3); roots(s,failed,pre,old=True)
            assert s['actualRebuildErrors']==1 and saved['roots']==failed
            expect(apply).to_be_enabled(); ax('rebuild-failed')
            page.screenshot(path=str(OUT/'rebuild-failed.png'))
            record('rebuild-rejection-after-save',message=message,state=s,disk=saved)
            mode('pass'); apply.click()
            message=status(page,'storageApplied'); s=state(); after=disk('rebuild-retry')
            totals(s,5,5,4); roots(s,failed,failed,old=False)
            assert saved==after
            record('rebuild-only-retry',message=message,state=s,disk=after)

            page.evaluate('window.__pf13Apply.refresh()')
            gated=['StorageGatedProtocols','StorageGatedSnippets']
            newer=['StorageNewerDraftProtocols',gated[1]]
            mode('gate'); fill(fields,gated); apply.click()
            page.wait_for_function('!!window.__pf13Apply.release')
            status(page,'storageApplying'); expect(apply).to_be_disabled()
            s=state(); during=disk('gated-during'); totals(s,6,6,4); roots(s,failed,failed,old=True)
            assert during==after
            page.evaluate('() => {app.setting.close();}')
            fields,apply=settings(page)
            status(page,'storageApplying'); expect(apply).to_be_disabled()
            fill(fields,newer)
            apply.press('Enter')  # a disabled native button cannot submit again
            totals(state(),6,6,4)
            page.evaluate('window.__pf13Apply.release()')
            message=status(page,'storageDraft'); expect(apply).to_be_enabled()
            s=state(); after=disk('gated-complete'); totals(s,6,6,5); roots(s,gated,gated,old=False)
            assert after['roots']==gated and [f.input_value() for f in fields]==newer
            record('gated-save-rerender-no-duplicate-and-newer-draft',message=message,state=s,disk=after,draft=newer)
            mode('pass'); fill(fields,BASE); apply.click(); status(page,'storageApplied')
            s=state(); after=disk('apply-final'); totals(s,7,7,6)
            assert after['roots']==BASE and s['memory']==s['service']==BASE and s['coherent']
        finally:
            page.evaluate('() => {window.__pf13Apply?.restore();}')
        assert page.evaluate('typeof window.__pf13Apply')=='undefined'
        assert not errors,errors


if __name__=='__main__':
    run()
