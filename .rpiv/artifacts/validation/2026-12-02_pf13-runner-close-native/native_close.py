"""Exercise real Runner close paths in isolated Obsidian 1.15.1, then restart.

Requires the verified official ARM64 archive/extraction and scratch Playwright
venv documented in PF13 native setup, plus a completed safe repository build.
Run with a fresh $TMPDIR/pf13-close.* directory argument. Only synthetic vaults.
"""
import argparse
import hashlib
import json
import os
import platform
import re
import select
import shutil
import socket
import subprocess
import time
import urllib.request
import zipfile
from contextlib import contextmanager
from pathlib import Path

from playwright.sync_api import Error as PlaywrightError, expect, sync_playwright

REPO = Path('/home/hermes/projects/protocol-former')
TMP = Path(os.environ['TMPDIR']).resolve()
CACHE = TMP/'pf13-native-20261201'
HOST = CACHE/'host-current/obsidian-1.15.1-arm64/obsidian'
ARCHIVE = CACHE/'obsidian-1.15.1-arm64.tar.gz'
ARCHIVE_SHA = 'acc219e57e2630c4936e7655126572b62167ea02c2e66f8c25c948ad072b4e70'
PORT = 9233
ENDPOINT = f'http://127.0.0.1:{PORT}'
SIDEBAR = 'radiprotocol-sidebar-runner'
STAMP = '2026-01-01T00:00:00.000Z'
MATRIX = {'floating':('button', 'window'), 'sidebar':('button','palette','tab-menu','window')}
ROOT_SELECTOR = '.rp-runner-session-root'
LOCALE = json.loads((REPO/'src/i18n/locales/en.json').read_text())
LABELS = LOCALE['runnerDraft']
BOOT_READY = '''path=>window.app?.vault?.adapter?.basePath===path'''


def dump(path, obj):
    with path.open('x') as out:
        out.write(json.dumps(obj,indent=2,ensure_ascii=False)+'\n')


def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()


def assets(where):
    return {f:sha(where/f) for f in ('main.js','manifest.json','styles.css')}


def port_free():
    with socket.socket() as sock:
        sock.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1)
        sock.bind(('127.0.0.1',PORT))


def seed(root, mode, run):
    vault = root/'vault'
    plugin = vault/'.obsidian/plugins/radiprotocol'
    for folder in (root/'home',root/'config/obsidian',root/'cache',plugin,vault/'Protocols'):
        folder.mkdir(parents=True,exist_ok=False)
    verified = assets(REPO)
    for f in verified:
        shutil.copyfile(REPO/f,plugin/f)
    assert assets(plugin)==verified
    dump(root/'config/obsidian/obsidian.json',{'vaults':{'pf13-close':{'path':str(vault),'ts':int(time.time()*1000),'open':True}},'updateDisabled':True})
    dump(vault/'.obsidian/app.json',{'settingsPopoutWindow':False})
    dump(vault/'.obsidian/core-plugins.json',['command-palette'])
    dump(vault/'.obsidian/community-plugins.json',[])
    dump(plugin/'data.json',{'protocolFolderPath':'Protocols','snippetFolderPath':'Snippets','locale':'en','libraryRegistryUrl':'http://127.0.0.1:1','textExpansionEnabled':False,'textExpansionPhrases':[],'enableRunnerDraft':True,'useSidebarRunner':mode=='sidebar'})
    inputs = {}
    for action in MATRIX[mode]:
        marker = f'{run}_{mode}_{action}'.upper().replace('-','_')
        title = f'PF13 Lifecycle {mode} {action}'
        note = f'{title}.md'
        protocol = f'Protocols/{title}.rp.json'
        base = f'SYNTHETIC_BASE_{marker}\n'
        token = f'SYNTHETIC_SAVED_{marker}'
        answer,draft, pending = (f'SYNTHETIC_{name}_{marker}' for name in ('UNSENT_ANSWER','DRAFT_LINE','PENDING_DRAFT'))
        specs = [('s','start',{}),('q1','question',{'questionText':'Synthetic write check'}),
                 ('a1','answer',{'displayLabel':'Write persisted control','answerText':token}),
                 ('q2','question',{'questionText':'Synthetic unsent answer'}),
                 ('a2','answer',{'displayLabel':'Submit synthetic answer','answerText':'Synthetic body','freeText':True})]
        nodes = [dict(id=k,kind=kind,x=i*280,y=0,width=220,height=100,fields=fields) for i,(k,kind,fields) in enumerate(specs)]
        edges = [dict(id=f'e{i}',fromNodeId=a[0],toNodeId=b[0]) for i,(a,b) in enumerate(zip(specs,specs[1:]))]
        dump(vault/protocol,dict(schema='radiprotocol.protocol',version=1,id=f'pf13-{marker.lower()}',title=title,createdAt=STAMP,updatedAt=STAMP,nodes=nodes,edges=edges))
        with (vault/note).open('x') as f:
            f.write(base)
        inputs[action] = dict(note=note,protocol=protocol,title=title,base=base,expected=base+token,answer=answer,draft=draft,pending=pending,protocolSha=sha(vault/protocol))
    dump(root/'fixture.json',inputs)
    return vault,inputs,verified


@contextmanager
def host(root,vault,expected_assets,phase):
    assert assets(vault/'.obsidian/plugins/radiprotocol')==expected_assets==assets(REPO)
    port_free()
    rfd,wfd = os.pipe()
    proc,requested_at,clean = None,None,False
    with (root/f'{phase}-xvfb.log').open('x') as xlog,(root/f'{phase}-obsidian.log').open('x') as log:
        x = subprocess.Popen(['Xvfb','-displayfd',str(wfd),'-screen','0','1280x900x24','-nolisten','tcp'],pass_fds=(wfd,),stdout=xlog,stderr=subprocess.STDOUT)
        os.close(wfd)
        try:
            try:
                assert select.select([rfd],[],[],10)[0], 'No private display'
                display = os.read(rfd,100).decode().strip()
            finally:
                os.close(rfd)
            assert display.isdigit(),display
            env = {**os.environ,'HOME':str(root/'home'),'XDG_CONFIG_HOME':str(root/'config'),'XDG_CACHE_HOME':str(root/'cache'),'DISPLAY':':'+display}
            args = [str(HOST),'--user-data-dir='+str(root/'config/obsidian'),'--remote-debugging-address=127.0.0.1',f'--remote-debugging-port={PORT}','--disable-gpu','--no-first-run','--no-proxy-server','--host-resolver-rules=EXCLUDE 127.0.0.1, EXCLUDE localhost, MAP * ~NOTFOUND']
            proc = subprocess.Popen(args,env=env,stdout=log,stderr=subprocess.STDOUT)
            dump(root/f'{phase}-launch.json',{'pid':proc.pid,'xvfbPid':x.pid,'vault':str(vault),'display':display,'assets':expected_assets,'args':args})
            deadline = time.monotonic()+25
            while time.monotonic()<deadline:
                assert proc.poll() is None,proc.returncode
                try:
                    with urllib.request.urlopen(ENDPOINT+'/json/version',timeout=1) as r:
                        cdp_info = json.load(r)
                    break
                except OSError:
                    time.sleep(.15)
            else:
                raise RuntimeError('No isolated CDP')
            with sync_playwright() as pw:
                browser = pw.chromium.connect_over_cdp(ENDPOINT,timeout=8000)
                context, = browser.contexts
                page = None
                for _ in range(140):
                    page = next((p for p in context.pages if p.url.startswith('app://obsidian.md/index.html')),None)
                    if page:
                        break
                    time.sleep(.15)
                assert page is not None, [p.url for p in context.pages]
                page.set_default_timeout(6000)
                page.wait_for_function(BOOT_READY,arg=str(vault),timeout=20000)
                assert page.title().endswith('Obsidian 1.15.1'),page.title()
                try:
                    if phase=='fresh':
                        page.get_by_role('button',name='Trust author and enable plugins',exact=True).click(timeout=15000)
                        page.evaluate('() => {app.setting.open(); app.setting.openTabById("community-plugins");}')
                        page.locator('.setting-item[data-plugin-id="radiprotocol"] label.checkbox-container').click()
                        page.wait_for_function('!!app.plugins.plugins.radiprotocol?.settingTab')
                        page.evaluate('app.setting.close()')
                    page.wait_for_function('!!app.plugins.plugins.radiprotocol?.settingTab')
                    page.locator('.rp-plugin-menu-view').wait_for(state='attached')
                    identity = page.evaluate('''() => ({title:document.title,vault:app.vault.adapter.basePath,electron:process.versions.electron,chrome:process.versions.chrome,plugins:Object.keys(app.plugins.plugins),sidebar:app.plugins.plugins.radiprotocol.settings.useSidebarRunner,platform:process.platform})''')
                    assert identity['plugins']==['radiprotocol'] and identity['sidebar']==(root.name=='sidebar')
                    dump(root/f'{phase}-host.json',{**identity,'cdp':cdp_info})
                    yield context,page,proc
                    clean = True
                except BaseException:
                    if proc.poll() is None and not page.is_closed():
                        try:
                            page.screenshot(path=root/f'{phase}-failure.png',timeout=2500)
                            dump(root/f'{phase}-failure-dom.json', page.evaluate('''() => ({active:document.activeElement?.outerHTML.slice(0,800), activeView:app.workspace.activeLeaf?.view.getViewType(), titlebar:[...document.querySelectorAll('[class*="titlebar-button"]')].map(e=>e.outerHTML.slice(0,700)), prompts:[...document.querySelectorAll('.prompt,.menu,.modal')].map(e=>e.innerText.slice(0,1800)), commands:Object.values(app.commands.commands).filter(c=>/quit|close.*tab/.test((c.id+' '+c.name).toLowerCase())).map(c=>[c.id,c.name]), body:document.body.innerText.slice(-2500)})'''))
                        except PlaywrightError:
                            pass
                    raise
                finally:
                    if proc.poll() is None and not page.is_closed() and page.evaluate(BOOT_READY,str(vault)):
                        requested_at = 'renderer app.quit cleanup'
                        try:
                            page.evaluate('() => {require("@electron/remote").app.quit();}')
                        except PlaywrightError as error:
                            if 'closed' not in str(error).lower():
                                raise
            proc.wait(timeout=15)
        finally:
            if proc and proc.poll() is None:
                try:
                    proc.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    proc.terminate(); proc.wait(timeout=15)
            x.terminate(); x.wait(timeout=15)
            gone = not any(Path(f'/proc/{p.pid}').exists() for p in (proc,x) if p)
            port_free()
            dump(root/f'{phase}-exit.json',{'hostExit':proc.returncode if proc else None,'cdpFree':True,'ownedPidsGone':gone,'actionsCompleted':clean,'cleanup':requested_at})
            assert gone and (not clean or proc.returncode==0)


def current(page, f):
    return page.evaluate('''note=>{const p=app.plugins.plugins.radiprotocol,w=app.workspace;
      return {floating:[...p.inlineRunners.keys()],sidebar:[...p.sidebarRunnersByNote.keys()],leaves:w.getLeavesOfType('radiprotocol-sidebar-runner').map(l=>l.id),
        menus:w.getLeavesOfType('radiprotocol-plugin-menu').map(l=>l.id),active:w.activeLeaf?.view.getViewType()??null,
        roots:document.querySelectorAll('.rp-runner-session-root').length, buffers:w.getLeavesOfType('markdown').filter(l=>l.view.file?.path===note&&!!l.view.editor).map(l=>l.view.editor.getValue())};
    }''',f['note'])


def readback(page, vault, f, applied=True):
    actual = (vault/f['note']).read_bytes()
    expected = f['expected' if applied else 'base']
    assert actual==expected.encode(),(actual,expected)
    assert sha(vault/f['protocol'])==f['protocolSha']
    state=current(page,f)
    assert state['buffers'] and all(s==expected for s in state['buffers']),state
    return {'state':state,'noteBytes':actual.decode(),'sha256':hashlib.sha256(actual).hexdigest()}


def setup(page,vault,f,mode,capture,applied):
    assert page.evaluate(BOOT_READY,str(vault))
    page.evaluate('''async note=>{
      const p=app.plugins.plugins.radiprotocol,w=app.workspace,a=app.vault;
      if(p.inlineRunners.size||p.sidebarRunnersByNote.size||w.getLeavesOfType('radiprotocol-sidebar-runner').length) throw Error('Prior Runner is still present');
      await p.activatePluginMenuView();
      const file=a.getAbstractFileByPath(note); if(!file) throw Error('Missing fixture');
      let leaf=w.getLeavesOfType('markdown').find(l=>l.view.file===file);
      if (!leaf) {leaf=w.getLeaf(false); await leaf.openFile(file,{active:true});}
      w.setActiveLeaf(leaf,{focus:true});
      if(w.getActiveFile()!==file) throw Error('Wrong active note');
    }''',f['note'])
    page.get_by_role('button',name=LOCALE['pluginMenu']['runProtocol'],exact=True).click()
    prompt=page.locator('.prompt:visible .prompt-input')
    prompt.fill(f['title'])
    expect(page.locator('.prompt:visible .suggestion-item small')).to_have_text(f['protocol'])
    prompt.press('Enter')
    runner=page.locator(ROOT_SELECTOR+':visible')
    expect(runner.get_by_text('Synthetic write check',exact=True)).to_be_visible()
    state=current(page,f)
    if mode=='sidebar':
        assert state['sidebar']==[f['note']] and len(state['leaves'])==1 and not state['floating'],state
    else:
        assert state['floating']==[f['protocol']+'#'+f['note']] and not state['sidebar'] and not state['leaves'],state
    if capture:
        page.evaluate('''([note,path,mode])=>{
          const p=app.plugins.plugins.radiprotocol;
          const wrapper=mode==='sidebar'?p.sidebarRunnersByNote.get(note)?.view:p.inlineRunners.get(path+'#'+note);
          const session=wrapper?.sessionHost;
          if (!session?.isMounted()||!session.targetDeleteEventRef) throw Error('Missing live ownership');
          window.__pf13Close={wrapper,session};
        }''',[f['note'],f['protocol'],mode])
    readback(page,vault,f,applied)
    return runner


def dirty(page,vault,f,mode):
    runner=setup(page,vault,f,mode,capture=True,applied=False)
    runner.locator('button.rp-answer-btn').filter(has_text='Write persisted control').click()
    expect(runner.get_by_text('Synthetic unsent answer',exact=True)).to_be_visible()
    page.wait_for_function('''()=>{const s=window.__pf13Close.session;return !s.output.isWriting()&&!s.output.isBlocked()}''')
    readback(page,vault,f)
    answer=runner.locator('.rp-free-text-answer-textarea')
    answer.fill(f['answer'])
    new=runner.locator('.rp-runner-draft-input')
    new.fill(f['draft']); new.press('Enter'); new.fill(f['pending'])
    proof=retained(page,vault,f,runner)
    return runner,proof


def retained(page,vault,f,runner):
    expect(runner.locator('.rp-free-text-answer-textarea')).to_have_value(f['answer'])
    expect(runner.locator('.rp-runner-draft-line')).to_have_value(f['draft'])
    expect(runner.locator('.rp-runner-draft-input')).to_have_value(f['pending'])
    guarded = page.evaluate('''()=>{const s=window.__pf13Close.session;return {answer:s.unsubmittedAnswers.size,draft:s.hasUninsertedDraft(),guard:s.hasCloseProtection(),writing:s.output.isWriting(),blocked:s.output.isBlocked(),confirm:!!s.closeConfirmation}}''')
    assert guarded==dict(answer=1,draft=True,guard=True,writing=False,blocked=False,confirm=False),guarded
    return {**readback(page,vault,f),'guard':guarded,'answer':f['answer'],'draft':f['draft'],'pending':f['pending']}


def gone(page,vault,f,prior=True):
    expect(page.locator(ROOT_SELECTOR)).to_have_count(0)
    page.wait_for_function('''()=>{const p=app.plugins.plugins.radiprotocol;return !p.inlineRunners.size&&!p.sidebarRunnersByNote.size&&!app.workspace.getLeavesOfType('radiprotocol-sidebar-runner').length;}''')
    expect(page.get_by_text(LABELS['closeTitle'],exact=True)).to_have_count(0)
    out=readback(page,vault,f)
    if prior:
        cleanup=page.evaluate('''()=>{const {session:s,wrapper:w}=window.__pf13Close; delete window.__pf13Close;
          return {mounted:s.isMounted(),guard:s.hasCloseProtection(),listener:!!s.targetDeleteEventRef,draft:!!s.conclusionDraft,confirmation:!!s.closeConfirmation,shellSession:!!w.sessionHost,tabGuard:!!w.removeTabCloseGuard};}''')
        assert not any(cleanup.values()),cleanup
        out['cleanup']=cleanup
    return out


def persistence(vault,inputs,expected_actions,raw,phase):
    # Audit explicit synthetic vault state; no Chromium/system databases or other profiles.
    notes={}
    for action,f in inputs.items():
        text=(vault/f['note']).read_bytes()
        assert text==f['expected' if action in expected_actions else 'base'].encode(),f['note']
        protocol=(vault/f['protocol']).read_bytes()
        assert hashlib.sha256(protocol).hexdigest()==f['protocolSha']
        raw.writestr(phase+'/'+f['note'],text)
        raw.writestr(phase+'/'+f['protocol'],protocol)
        notes[f['note']]={'text':text.decode(),'sha256':hashlib.sha256(text).hexdigest(),'protocolSha':f['protocolSha']}
    jsons={}
    for path in sorted((vault/'.obsidian').rglob('*.json')):
        data=path.read_bytes()
        assert all(f[k].encode() not in data for f in inputs.values() for k in ('answer','draft','pending')),path
        rel=str(path.relative_to(vault))
        raw.writestr(phase+'/'+rel,data)
        jsons[rel]=hashlib.sha256(data).hexdigest()
    assert {'.obsidian/workspace.json','.obsidian/plugins/radiprotocol/data.json'}<=set(jsons),jsons
    layout=json.loads((vault/'.obsidian/workspace.json').read_bytes())
    def states(x):
        if isinstance(x,dict):
            if x.get('type')==SIDEBAR:
                yield x.get('state')
            for n in x.values():
                yield from states(n)
        if isinstance(x,list):
            for n in x:
                yield from states(n)
    persisted=list(states(layout))
    assert all(s in ({},None) for s in persisted),persisted
    return dict(notes=notes,jsons=jsons,matchedDraftMarkers=0,sidebarWorkspaceStates=persisted)


def run(root,archive,raw,ledger,runid,mode):
    case_root=root/mode
    vault, inputs, verified=seed(case_root,mode,runid)
    errors=[]
    with host(case_root,vault,verified,'fresh') as (context,page,proc):
        page.on('pageerror',lambda error: errors.append(str(error)))
        page.evaluate('''title=>{
          const seen=new Set(); window.__pf13Confirmations=0;
          const probe=new MutationObserver(()=>{
            for(const node of document.querySelectorAll('.modal-title')){
              if(node.textContent===title&&!seen.has(node)){seen.add(node);window.__pf13Confirmations++;}
            }
          });
          probe.observe(document.body,{subtree:true,childList:true,characterData:true});
        }''',LABELS['closeTitle'])
        cdp=context.new_cdp_session(page)
        def snapshot(name):
            page.screenshot(path=case_root/(name+'.png'))
            archive.writestr(mode+'-'+name+'.json',json.dumps(cdp.send('Accessibility.getFullAXTree'),ensure_ascii=False))
        for action,f in inputs.items():
            # Restore no runner after the prior case; start from a different note/protocol.
            runner,before=dirty(page,vault,f,mode)
            confirmation=page.locator('.modal:visible').filter(has_text=LABELS['closeTitle'])
            watch_start=page.evaluate('window.__pf13Confirmations')
            data=dict(case=mode+'-'+action,verdict='PASS',before=before)
            if action=='button':
                close=runner.locator('.rp-runner-session-close-btn')
                close.click()
                expect(confirmation.get_by_text(LABELS['closeMessage'],exact=True)).to_be_visible()
                snapshot('guard-dialog')
                confirmation.get_by_role('button',name=LABELS['cancel'],exact=True).click()
                expect(confirmation).to_have_count(0)
                data['cancel']=retained(page,vault,f,runner)
                close.click()
                confirmation.get_by_role('button',name=LABELS['discard'],exact=True).click()
                data['closed']=gone(page,vault,f)
                data['confirmationsObserved']=page.evaluate('window.__pf13Confirmations')-watch_start
                assert data['confirmationsObserved']==2
            elif action=='palette':
                page.evaluate('''note=>{const w=app.workspace,leaf=app.plugins.plugins.radiprotocol.sidebarRunnersByNote.get(note); w.setActiveLeaf(leaf,{focus:true});if(w.activeLeaf!==leaf) throw Error('Runner tab is not active');}''',f['note'])
                name=page.evaluate('app.commands.commands["workspace:close"]?.name')
                assert name and re.search(r'close.*tab',name,re.I),name
                page.keyboard.press('Control+p')
                prompt=page.locator('.prompt:visible .prompt-input')
                prompt.fill(name)
                option=page.locator('.prompt:visible .suggestion-item').get_by_text(name,exact=True)
                expect(option).to_be_visible()
                assert current(page,f)['active']==SIDEBAR
                snapshot('palette-close')
                option.click()
                data.update(control=name,closed=gone(page,vault,f))
                data['confirmationsObserved']=page.evaluate('window.__pf13Confirmations')-watch_start
                assert data['confirmationsObserved']==0
            elif action=='tab-menu':
                header=page.evaluate_handle('''note=>app.plugins.plugins.radiprotocol.sidebarRunnersByNote.get(note).tabHeaderEl''',f['note']).as_element()
                assert header is not None
                header.click(button='right')
                option=page.locator('.menu:visible').get_by_text('Close',exact=True)
                expect(option).to_be_visible()
                snapshot('tab-menu-close')
                option.click()
                data.update(control='Close',closed=gone(page,vault,f))
                data['confirmationsObserved']=page.evaluate('window.__pf13Confirmations')-watch_start
                assert data['confirmationsObserved']==0
            else:
                expect(confirmation).to_have_count(0)
                # Obsidian's real desktop titlebar. Never substitute programmatic
                # detach or a renderer quit hook for this user's desktop action.
                control=page.locator('.titlebar-button.mod-close:visible')
                expect(control).to_have_count(1)
                data['control']=control.evaluate('el=>({className:el.className,text:el.innerText,ariaLabel:el.getAttribute("aria-label")})')
                snapshot('window-before-close')
                try:
                    control.click(no_wait_after=True,timeout=6000)
                except PlaywrightError as error:
                    if 'closed' not in str(error).lower():
                        raise
                assert proc.wait(timeout=20)==0
                assert not errors,errors
                data['exit']=persistence(vault,inputs,set(inputs),raw,mode+'/after-window-close')
                break
            assert not errors,errors
            record(ledger,data)
    with host(case_root,vault,verified,'restart') as (_,page,_proc):
        assert not current(page,f)['leaves']
        # Same profile, same saved note; the startup may restore the Markdown
        # leaf or select a different pane. Open the exact note as setup only.
        await_state=page.evaluate('''async path=>{const w=app.workspace,file=app.vault.getAbstractFileByPath(path); const leaf=w.getLeavesOfType('markdown').find(l=>l.view.file===file)??w.getLeaf(false); if(leaf.view.file!==file) await leaf.openFile(file);return leaf.view.editor.getValue();}''',f['note'])
        assert await_state==f['expected']
        data['startup']=gone(page,vault,f,prior=False)
        runner=setup(page,vault,f,mode,capture=True,applied=True)
        expect(runner.locator('.rp-free-text-answer-textarea')).to_have_count(0)
        expect(runner.locator('.rp-runner-draft-line')).to_have_count(0)
        expect(runner.locator('.rp-runner-draft-input')).to_have_value('')
        assert page.evaluate('!window.__pf13Close.session.hasCloseProtection()')
        runner.locator('.rp-runner-session-close-btn').click()
        data['freshSessionClosed']=gone(page,vault,f)
    data['afterRestartQuit']=persistence(vault,inputs,set(inputs),raw,mode+'/after-restart-quit')
    record(ledger,data)


def record(ledger,data):
    line=json.dumps(data,ensure_ascii=False,sort_keys=True)
    ledger.write(line+'\n'); ledger.flush()
    print(line,flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('--mode',choices=MATRIX)
    args=parser.parse_args()
    root=args.root.resolve(strict=True)
    assert root.parent==TMP and re.fullmatch(r'pf13-close\.[A-Za-z0-9]+',root.name)
    assert platform.machine()=='aarch64' and sha(ARCHIVE)==ARCHIVE_SHA and HOST.is_file()
    modes=(args.mode,) if args.mode else tuple(MATRIX)
    dump(root/'identity.json',dict(base=subprocess.check_output(['git','rev-parse','HEAD'],cwd=REPO,text=True).strip(),archiveSha=ARCHIVE_SHA,matrix={m:MATRIX[m] for m in modes},architecture=platform.machine()))
    with (root/'results.jsonl').open('x') as ledger, zipfile.ZipFile(root/'raw-ax.zip','x',compression=zipfile.ZIP_DEFLATED) as archive, zipfile.ZipFile(root/'raw-readbacks.zip','x',compression=zipfile.ZIP_DEFLATED) as raw:
        for mode in modes:
            run(root,archive,raw,ledger,root.name.split('.',1)[1].lower(),mode)
    lines=[json.loads(line) for line in (root/'results.jsonl').read_text().splitlines()]
    assert [r['case'] for r in lines]==[m+'-'+a for m in modes for a in MATRIX[m]]
    assert all(r['verdict']=='PASS' for r in lines)
