"""Bounded Protocol Former audio acceptance. Native Obsidian, synthetic only."""
import json
import os
import re
import subprocess as sp
import sys
import time
import urllib.request
from pathlib import Path

from isolated_reader import Reader
from playwright.sync_api import Error as PlaywrightError, expect, sync_playwright

sys.dont_write_bytecode = True
REPO = Path(sp.check_output(['git','rev-parse','--show-toplevel'],text=True).strip())
TMP = Path(os.environ['TMPDIR']).resolve()
sys.path.insert(0,str(REPO/'.rpiv/artifacts/validation/2026-12-02_pf13-sidebar-flow-native'))
import native_sidebar_flow as suite
from native_close import ARCHIVE, ARCHIVE_SHA, ENDPOINT, HOST, assets, dump, port_free, sha

TITLE = 'Synthetic speech flow'
QUESTION = 'Synthetic speech prompt'
FIELD = 'Describe synthetic finding'
CHECKS = ('Review synthetic summary','Review synthetic close')
NOTE = 'Synthetic speech note.md'
START = 'Synthetic note before keyboard test.\n'
ANSWER = 'Synthetic spoken trial result'
BOUND = 'Protocols/'+TITLE+'.rp.json'
L = suite.LOCALE['protocolRunner']
CASES = ('runner-entry','blank-submit','valid-submit','review-checkbox-label','review-checkbox-state')


def seed(root):
    vault, verified, _ = suite.seed(root,root.parent.name)
    with (vault/NOTE).open('x') as f:
        f.write(START)
    nodes = [('start','start',{}),('question','question',{'questionText':QUESTION}),
             ('free','answer',{'displayLabel':FIELD,'answerText':'Not appended', 'freeText':True})]
    dump(vault/BOUND,dict(schema='radiprotocol.protocol',version=1,id='pf13-speech-'+root.parent.name,
            title=TITLE,createdAt=suite.STAMP,updatedAt=suite.STAMP,selfCheckEnabled=True,selfCheckItems=CHECKS,
            nodes=[dict(id=k,kind=kind,x=i*280,y=0,width=220,height=100,fields=fields) for i,(k,kind,fields) in enumerate(nodes)],
            edges=[dict(id=f'e{i}',fromNodeId=a[0],toNodeId=b[0]) for i,(a,b) in enumerate(zip(nodes,nodes[1:]))]))
    return vault, verified


def focus(page):
    return page.evaluate('''() => {const e=document.activeElement;return {tag:e?.tagName, text:e?.innerText?.slice(0,200),label:e?.getAttribute('aria-label'),html:e?.outerHTML?.slice(0,480),windowFocused:document.hasFocus()}}''')


def exercise(reader,page,vault,out):
    runner = page.locator(suite.ROOT+':visible')
    field = runner.get_by_role('textbox',name=FIELD,exact=True)
    review = runner.get_by_role('checkbox',name=CHECKS[0],exact=True)
    rows = []

    def observe(case, action, speech, assertion, seconds=4):
        data = reader.capture(case,action,seconds)
        state = assertion()
        result=dict(**data,expectedSpeech=speech,focus=focus(page),state=state)
        assert result['focus']['windowFocused'], result
        rows.append(result)
        return result

    def entry():
        expect(field).to_be_focused()
        expect(runner.get_by_text(QUESTION,exact=True)).to_be_visible()
        assert (vault/NOTE).read_text()==START
        return {'focusedField':FIELD,'question':QUESTION,'noteUnchanged':True}

    def blank():
        expect(field).to_be_focused()
        expect(field).to_have_attribute('aria-invalid','true')
        expect(runner.get_by_role('alert')).to_have_text(L['freeTextBlankError'])
        assert (vault/NOTE).read_text() == START
        return {'invalid':True,'alert':L['freeTextBlankError'],'noteUnchanged':True}

    def completed():
        expect(runner.get_by_role('heading',name='Protocol complete',exact=True)).to_be_visible()
        expect(review).not_to_be_checked()
        assert (vault/NOTE).read_text()==START+ANSWER
        return {'completeVisible':True,'firstReviewChecked':False,'noteAppended':True}

    def review_focus(checked):
        expect(review).to_be_focused()
        (expect(review).to_be_checked if checked else expect(review).not_to_be_checked)()
        return {'reviewFocused':CHECKS[0],'reviewChecked':checked}

    suite.open_note(page,vault,NOTE)
    reader.activate(r'Obsidian 1\.15\.1$')
    page.get_by_role('button',name=suite.LOCALE['pluginMenu']['runProtocol'],exact=True).click()
    prompt=page.locator('.prompt:visible .prompt-input')
    expect(prompt).to_be_focused()
    prompt.fill(TITLE)
    expect(page.locator('.prompt:visible .suggestion-item small')).to_have_text(BOUND)
    time.sleep(4)
    observe('runner-entry',lambda:reader.key('Return'),FIELD,entry)
    observe('blank-submit',lambda:reader.key('shift+Return'),L['freeTextBlankError'],blank)
    reader.call(reader.bin/'xdotool','type','--clearmodifiers','--delay','4',ANSWER)
    expect(field).to_have_value(ANSWER)
    expect(runner.get_by_role('alert')).to_have_count(0)
    time.sleep(4)
    observe('valid-submit',lambda:reader.key('shift+Return'),'Protocol complete',completed,seconds=12)
    (out/'completion-before-tab.html.txt').write_text(runner.evaluate('e=>e.outerHTML'))
    assert runner.evaluate('e=>document.activeElement===e'), focus(page)
    observe('review-checkbox-label',lambda:reader.key('Tab'),CHECKS[0]+' check box not checked.',lambda:review_focus(False))
    observe('review-checkbox-state',lambda:reader.key('space'),'checked',lambda:review_focus(True))
    assert tuple(row['case'] for row in rows)==CASES and len({row['case'] for row in rows})==len(CASES)
    return rows


def main(sdk,out):
    assert out.resolve() == out and out.parent.parent==TMP and out.name.startswith('n.')
    assert sha(ARCHIVE)==ARCHIVE_SHA
    assert sha(HOST)=='9fe7374d07a24245f0964c6ae6cca45f6153d5facfd149790f963b6e75cb83ed'
    asar=HOST.parent/'resources/obsidian.asar'
    assert sha(asar)=='42bf7f34782752f159d63c17ac6bac4ad01dd55709578f9879f76f8295abb2eb'
    port_free()
    with Reader(sdk,out) as reader:
        reader.start()
        root=out/'app'
        vault, verified=seed(root)
        plugin=vault/'.obsidian/plugins/radiprotocol'
        assert assets(plugin)==verified
        settings=(plugin/'data.json').read_bytes()
        protocol=(vault/BOUND).read_bytes()
        env=dict(reader.env, HOME=str(root/'home'),XDG_CONFIG_HOME=str(root/'config'),XDG_CACHE_HOME=str(root/'cache'))
        command=[HOST,'--user-data-dir='+str(root/'config/obsidian'),'--remote-debugging-address=127.0.0.1','--remote-debugging-port=9233',
                 '--disable-gpu','--no-first-run','--no-proxy-server','--host-resolver-rules=EXCLUDE 127.0.0.1, EXCLUDE localhost, MAP * ~NOTFOUND']
        proc=reader.launch('obsidian',command,env=env)
        def cdp_ready():
            try:
                with urllib.request.urlopen(ENDPOINT+'/json/version',timeout=1) as r:
                    return json.load(r)
            except OSError:
                return None
        cdp=reader.wait('loopback CDP',cdp_ready,25)
        dump(out/'launch.json',dict(archive=ARCHIVE_SHA,executable=sha(HOST),asar=sha(asar),assets=verified,command=list(map(str,command)),source=sp.check_output(['git','rev-parse','HEAD'],text=True).strip(),display=env['DISPLAY'],cdp=cdp,pid=proc.pid,run=out.name))
        with sync_playwright() as pw:
            browser=pw.chromium.connect_over_cdp(ENDPOINT,timeout=8000)
            context,=browser.contexts
            page=reader.wait('native app page',lambda:next((p for p in context.pages if p.url.startswith('app://obsidian.md/index.html')),None))
            page.set_default_timeout(7000)
            errors, http=[], []
            page.on('pageerror',lambda e: errors.append(str(e)))
            page.on('request',lambda r:http.append(r.url) if r.url.startswith(('http://','https://')) else None)
            net=context.new_cdp_session(page)
            net.send('Network.enable')
            net.send('Network.emulateNetworkConditions',dict(offline=True,latency=0,downloadThroughput=0,uploadThroughput=0))
            page.wait_for_function('path=>window.app?.vault?.adapter?.basePath===path',arg=str(vault),timeout=20000)
            assert page.title().endswith('Obsidian 1.15.1'),page.title()
            try:
                page.get_by_role('button',name='Trust author and enable plugins',exact=True).click(timeout=15000)
                page.evaluate('() => {app.setting.open(); app.setting.openTabById("community-plugins");}')
                page.locator('.setting-item[data-plugin-id="radiprotocol"] label.checkbox-container').click()
                page.wait_for_function('!!app.plugins.plugins.radiprotocol?.settingTab')
                page.evaluate('app.setting.close()')
                page.wait_for_function('''navigator.onLine===false && app.workspace.layoutReady &&
                    !!app.workspace.rightSplit?.children && !!app.workspace.leftSplit?.children''')
                page.locator('.rp-plugin-menu-view').wait_for(state='attached')
                scope=page.evaluate('''() => ({vault:app.vault.adapter.basePath,title:document.title,plugins:Object.keys(app.plugins.plugins),registry:app.plugins.plugins.radiprotocol.registryClient.baseUrls,versions:process.versions,arch:process.arch,theme:document.body.classList.contains('theme-dark')?'dark':'light'})''')
                assert scope['vault']==str(vault) and scope['registry']==[] and scope['plugins']==['radiprotocol'],scope
                dump(out/'host.json',scope)
                rows=exercise(reader,page,vault,out)
                assert assets(plugin)==verified==assets(REPO)
                assert not errors and not http,(errors,http)
            except BaseException:
                if not page.is_closed():
                    dump(out/'failed-focus.json',focus(page))
                    page.screenshot(path=out/'failure.png',timeout=3500)
                raise
            finally:
                dump(out/'renderer.json',dict(errors=errors,httpRequests=http))
                if not page.is_closed() and page.evaluate('path=>window.app?.vault?.adapter?.basePath===path',str(vault)):
                    try:
                        page.evaluate('() => require("@electron/remote").app.quit()')
                    except PlaywrightError as error:
                        if 'closed' not in str(error).lower():
                            raise
        assert proc.wait(timeout=15)==0
        port_free()
        reader.finalized_speech(rows)
        with (out/'cases.jsonl').open('x') as raw:
            for row in rows:
                # The speech payload is delimited by a trailing voice dictionary,
                # not by arbitrary log lines containing the expected token.
                utterances = [m.group(1) for line in row['speech']
                              if (m := re.search(r" - SPEECH OUTPUT: '(.*)' \{",line))]
                expected = row['expectedSpeech'].casefold()
                seen = any((s.casefold()==expected if row['case']=='review-checkbox-state'
                            else expected in s.casefold()) for s in utterances)
                row['verdict'] = 'PASS' if seen and row['peak']>100 and row['voicedFrames']>1000 else 'NOT-CONFIRMED'
                line=json.dumps(row,ensure_ascii=False)
                raw.write(line+'\n')
                print(line,flush=True)
        assert all(row['verdict']=='PASS' for row in rows), [r['case'] for r in rows if r['verdict']!='PASS']
        final=(vault/NOTE).read_bytes()
        assert final==(START+ANSWER).encode() and (vault/BOUND).read_bytes()==protocol and (plugin/'data.json').read_bytes()==settings
        (out/'readback-note.txt').write_bytes(final)
        dump(out/'summary.json',dict(cases=rows,postQuitNote=sha(vault/NOTE),unchangedProtocol=sha(vault/BOUND),unchangedSettings=sha(plugin/'data.json'),hostExit=proc.returncode,cdpFree=True))
    port_free()


if __name__=='__main__':
    main(*map(Path,sys.argv[1:]))
