"""Bounded PF13 flow check in the real current native sidebar Runner.

Uses the prior close milestone's isolated host launcher, not its scenarios.
Run from a fresh $TMPDIR/pf13-sidebar-flow.* directory with the original
scratch Playwright venv/verified ARM64 host and a safe local plugin build.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time
import zipfile

prior = Path('/home/hermes/projects/protocol-former/.rpiv/artifacts/validation/2026-12-02_pf13-runner-close-native')
sys.path.insert(0, str(prior))
from native_close import ARCHIVE, ARCHIVE_SHA, BOOT_READY, LOCALE, REPO, STAMP, TMP, assets, dump, expect, host, sha

L = LOCALE['protocolRunner']
TITLE = 'PF13 Synthetic Sidebar Flow'
PROTOCOL = f'Protocols/{TITLE}.rp.json'
SNIPPET = 'Snippets/PF13 sidebar.md'
STARTS = ['Alternate synthetic question', 'Resume at synthetic answer']
CHECK = ['Check synthetic section', 'Check synthetic ending']
FIRST = 'Synthetic first question'
ANSWER = 'Enter standalone synthetic answer'
LOOP = 'Synthetic loop question'
LOOP_FIELD = 'Enter synthetic loop item'
EXIT = 'Exit synthetic loop'
LAST = 'Synthetic final question'
NORMAL = 'SYNTHETIC_ORDINARY_END'
ENTRY = 'SYNTHETIC_ENTRY_LINE_1\nSYNTHETIC_ENTRY_LINE_2'
ITEM = 'SYNTHETIC_LOOP_LINE_1\nSYNTHETIC_LOOP_LINE_2'
VALUE = 'SYNTHETIC_FIELD_VALUE'
SNIPPET_RESULT = f'SNIPPET {VALUE} END'
END = 'SYNTHETIC_FINAL_END'
DRAFT = 'SYNTHETIC_DRAFT_LINE_NEVER_INSERTED'
PENDING = 'SYNTHETIC_PENDING_DRAFT_NEVER_INSERTED'
CASES = ('ordinary-launch', 'clean-completion', 'explicit-start', 'entry-and-history',
         'loop-empty-and-multiline', 'file-snippet-fill', 'dirty-completion')
ROOT = '.rp-runner-session-root'
STATE = '''note=>{const p=app.plugins.plugins.radiprotocol,w=app.workspace;
    const leaf=p.sidebarRunnersByNote.get(note), s=leaf?.view.sessionHost;
    const runtime=s?.runner.getState();
    return {sidebar:[...p.sidebarRunnersByNote.keys()],floating:[...p.inlineRunners.keys()],
      leaves:w.getLeavesOfType('radiprotocol-sidebar-runner').map(l=>l.id), leaf:leaf?.id??null,
      path:s?.options.protocolPath??null, target:s?.options.targetNote.path??null,
      phase:runtime?.status??null,node:runtime?.currentNodeId??runtime?.nodeId??null,
      canBack:runtime?.canStepBack??null,canRedo:runtime?.canRedo??null,
      undo:runtime?.undoStackSize??null,loopDepth:s?.runner.getSerializableState()?.loopContextStack.length??null,
      writing:s?.output.isWriting()??false, blocked:s?.output.isBlocked()??false,
      dirty:s?.hasUninsertedDraft()??false, checked:[...(s?.checkedSelfCheckItems??[])],
      buffers:w.getLeavesOfType('markdown').filter(l=>l.view.file?.path===note&&!!l.view.editor).map(l=>l.view.editor.getValue())};
}'''


def write(path, content):
    with path.open('xb') as f:
        f.write(content.encode())


def seed(root, run):
    vault = root/'vault'
    plugin = vault/'.obsidian/plugins/radiprotocol'
    for folder in (root/'home', root/'config/obsidian', root/'cache', plugin, vault/'Protocols', vault/'Snippets'):
        folder.mkdir(parents=True, exist_ok=False)
    verified = assets(REPO)
    for f in verified:
        shutil.copyfile(REPO/f, plugin/f)
    assert assets(plugin) == verified
    dump(root/'config/obsidian/obsidian.json', {'vaults':{'pf13-sidebar-flow':{'path':str(vault),'ts':int(time.time()*1000),'open':True}}, 'updateDisabled':True})
    dump(vault/'.obsidian/app.json', {'settingsPopoutWindow':False})
    dump(vault/'.obsidian/core-plugins.json', ['command-palette'])
    dump(vault/'.obsidian/community-plugins.json', [])
    dump(plugin/'data.json', {'protocolFolderPath':'Protocols','snippetFolderPath':'Snippets','locale':'en','libraryRegistryUrl':'http://127.0.0.1:1','textExpansionEnabled':False,'textExpansionPhrases':[],'enableRunnerDraft':True,'useSidebarRunner':True})
    specs = [
        ('start','start',{}),
        ('first','question',{'questionText':FIRST,'startPointEnabled':True,'startPointLabel':STARTS[0]}),
        ('ordinary','answer',{'displayLabel':'Finish ordinary run','answerText':NORMAL}),
        ('entry','answer',{'displayLabel':ANSWER,'answerText':'SYNTHETIC_PROMPT_MUST_NOT_BE_WRITTEN','freeText':True,'startPointEnabled':True,'startPointLabel':STARTS[1]}),
        ('loop','question',{'questionText':LOOP,'loop':True}),
        ('loopfree','answer',{'displayLabel':LOOP_FIELD,'answerText':'SYNTHETIC_LOOP_PROMPT_MUST_NOT_BE_WRITTEN','freeText':True}),
        ('snippet','snippet',{'snippetPath':'PF13 sidebar.md','snippetLabel':'Synthetic snippet node'}),
        ('last','question',{'questionText':LAST}),
        ('end','answer',{'displayLabel':'Finish extended run','answerText':END}),
    ]
    nodes = [dict(id=k,kind=kind,x=i*280,y=0,width=220,height=100,fields=fields) for i,(k,kind,fields) in enumerate(specs)]
    links = [('start','first'),('first','ordinary'),('first','entry'),('entry','loop'),('loop','loopfree'),('loopfree','loop'),('loop','snippet'),('snippet','last'),('last','end')]
    edges = [dict(id=f'e{i}',fromNodeId=a,toNodeId=b,**({'isLoopExit':True,'label':EXIT} if b=='snippet' else {})) for i,(a,b) in enumerate(links)]
    dump(vault/PROTOCOL,dict(schema='radiprotocol.protocol',version=1,id=f'pf13-sidebar-flow-{run}',title=TITLE,createdAt=STAMP,updatedAt=STAMP,nodes=nodes,edges=edges,selfCheckEnabled=True,selfCheckItems=CHECK))
    write(vault/SNIPPET, '---\nname: PF13 synthetic sidebar snippet\nplaceholders:\n  - id: value\n    label: Synthetic value\n    type: text\n---\nSNIPPET {{value}} END\n')
    notes = {'ordinary':'Sidebar ordinary.md','fromNode':'Sidebar explicit node.md'}
    base = {k:f'SYNTHETIC_BASE_{k}_{run}\n' for k in notes}
    for k,path in notes.items():
        write(vault/path,base[k])
    expected = {'ordinary':base['ordinary']+NORMAL,'fromNode':base['fromNode']+'\n'.join((ENTRY,ITEM,SNIPPET_RESULT,END))}
    fixture = dict(notes=notes,base=base,expected=expected,inputs={p:sha(vault/p) for p in (PROTOCOL,SNIPPET)},run=run)
    dump(root/'fixture.json',fixture)
    return vault, verified, fixture


def open_note(page, vault, note):
    assert page.evaluate(BOOT_READY,str(vault))
    page.evaluate('''async note=>{
      const p=app.plugins.plugins.radiprotocol,w=app.workspace;
      if(p.inlineRunners.size||p.sidebarRunnersByNote.size||w.getLeavesOfType('radiprotocol-sidebar-runner').length) throw Error('Previous Runner is still present');
      await p.activatePluginMenuView();
      const file=app.vault.getAbstractFileByPath(note); if(!file) throw Error('Missing fixture');
      const leaf=w.getLeaf(false); await leaf.openFile(file,{active:true});
      w.setActiveLeaf(leaf,{focus:true});
      if(w.getActiveFile()!==file||!leaf.view.editor) throw Error('Wrong active note or not editable');
    }''',note)


def protocol_picker(page, key):
    page.get_by_role('button',name=LOCALE['pluginMenu'][key],exact=True).click()
    prompt=page.locator('.prompt:visible .prompt-input')
    prompt.fill(TITLE)
    expect(page.locator('.prompt:visible .suggestion-item small')).to_have_text(PROTOCOL)
    prompt.press('Enter')


def record(out, case, **detail):
    row=dict(case=case,verdict='PASS',**detail)
    line=json.dumps(row,ensure_ascii=False)+'\n'
    with (out/'results.jsonl').open('a') as log:
        log.write(line)
    print(line,end='',flush=True)


def snap(page, vault, readbacks, stage, note, expected, phase, node=None):
    actual=(vault/note).read_bytes()
    persisted=page.evaluate('note=>app.vault.adapter.read(note)',note)
    state=page.evaluate(STATE,note)
    assert actual==expected.encode() and persisted==expected and state['buffers'] and set(state['buffers'])=={expected}, (stage,actual,expected,persisted,state)
    assert state['phase']==phase and state['node']==node and not state['writing'] and not state['blocked'],(stage,state)
    if phase is None:
        assert not state['sidebar'] and not state['leaves'] and not state['floating'],state
    else:
        assert state['sidebar']==[note] and state['leaves']==[state['leaf']] and not state['floating'],state
        assert (state['path'],state['target'])==(PROTOCOL,note),state
    raw=stage+'/'+note
    assert raw not in readbacks.namelist()
    readbacks.writestr(raw,actual)
    return dict(raw=raw,sha256=hashlib.sha256(actual).hexdigest(),state=state)


def capture(page, context, ax, out, label, expected):
    cdp=context.new_cdp_session(page)
    try:
        tree=cdp.send('Accessibility.getFullAXTree')
    finally:
        cdp.detach()
    active={(n.get('role',{}).get('value'),n.get('name',{}).get('value')) for n in tree['nodes'] if not n.get('ignored')}
    assert set(expected)<=active, (label, set(expected)-active)
    ax.writestr(label+'.json',json.dumps(tree,ensure_ascii=False))
    page.screenshot(path=out/(label+'.png'))


def checkbox(runner,i):
    return runner.get_by_role('checkbox',name=CHECK[i],exact=True)


def close_after_check(page, runner, note):
    expect(runner).to_have_count(0)
    page.wait_for_function('note=>!app.plugins.plugins.radiprotocol.sidebarRunnersByNote.has(note)&&!app.workspace.getLeavesOfType("radiprotocol-sidebar-runner").length',arg=note)


def exercise(context,page,vault,out,fixture,ax,readbacks):
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    runner=page.locator(ROOT+':visible')
    note=fixture['notes']['ordinary']
    open_note(page,vault,note)
    protocol_picker(page,'runProtocol')
    expect(runner.get_by_text(FIRST,exact=True)).to_be_visible()
    start=snap(page,vault,readbacks,'ordinary-launch',note,fixture['base']['ordinary'],'at-node','first')
    record(out,'ordinary-launch',start=start)
    runner.locator('button.rp-answer-btn').filter(has_text=re.compile(r'^Finish ordinary run$')).click()
    expect(runner.get_by_role('heading',name='Protocol complete',exact=True)).to_be_visible()
    finished=snap(page,vault,readbacks,'ordinary-complete',note,fixture['expected']['ordinary'],'complete')
    for i in range(len(CHECK)):
        expect(checkbox(runner,i)).not_to_be_checked()
    checkbox(runner,0).click()
    expect(checkbox(runner,0)).to_be_checked()
    partial=snap(page,vault,readbacks,'ordinary-partial-check',note,fixture['expected']['ordinary'],'complete')
    assert partial['state']['checked']==[0] and not partial['state']['dirty'],partial
    checkbox(runner,1).press('Space')
    close_after_check(page,runner,note)
    closed=snap(page,vault,readbacks,'ordinary-closed',note,fixture['expected']['ordinary'],None)
    record(out,'clean-completion',complete=finished,partial=partial,closed=closed)

    note=fixture['notes']['fromNode']
    base=fixture['base']['fromNode']
    open_note(page,vault,note)
    protocol_picker(page,'startFromNode')
    node_prompt=page.get_by_placeholder(LOCALE['nodePicker']['searchPlaceholder'],exact=True)
    rows=page.locator('.prompt:visible .suggestion-item:not(.mod-empty)')
    expect(rows.locator('div')).to_have_text(STARTS)
    expect(rows.filter(has_text=STARTS[0])).to_have_class(re.compile(r'\bis-selected\b'))
    node_prompt.press('ArrowDown')
    expect(rows.filter(has_text=STARTS[1])).to_have_class(re.compile(r'\bis-selected\b'))
    node_prompt.press('Enter')
    field=runner.get_by_role('textbox',name=ANSWER,exact=True)
    expect(field).to_be_focused()
    expect(runner.get_by_text(FIRST,exact=True)).to_have_count(0)
    explicit=snap(page,vault,readbacks,'explicit-start',note,base,'at-node','entry')
    capture(page,context,ax,out,'explicit-start',[('textbox',ANSWER)])
    record(out,'explicit-start',rows=STARTS,selected=STARTS[1],start=explicit)

    draft=runner.locator('.rp-runner-draft-input')
    draft.fill(DRAFT)
    draft.press('Enter')
    draft.fill(PENDING)
    field.fill(ENTRY.split('\n')[0])
    field.press('Enter')
    page.keyboard.type(ENTRY.split('\n')[1])
    expect(field).to_have_value(ENTRY)
    typed=snap(page,vault,readbacks,'explicit-enter-no-submit',note,base,'at-node','entry')
    field.press('Shift+Enter')
    expect(runner.get_by_text(LOOP,exact=True)).to_be_visible()
    note_entry=base+ENTRY
    loop=snap(page,vault,readbacks,'loop-entry',note,note_entry,'awaiting-loop-pick','loop')
    back_button=runner.get_by_role('button',name=L['stepBack'],exact=True)
    redo_button=runner.get_by_role('button',name=L['stepRedo'],exact=True)
    # Loop entry has its own B2 history snapshot before the action that entered it.
    back_button.click()
    boundary=snap(page,vault,readbacks,'history-loop-boundary',note,note_entry,'awaiting-loop-pick','loop')
    assert loop['state']['loopDepth']==1 and boundary['state']['loopDepth']==0 and boundary['state']['undo']==1
    back_button.click()
    expect(field).to_be_visible()
    back=snap(page,vault,readbacks,'history-back',note,note_entry,'at-node','entry')
    assert back['state']['canRedo'] and back['state']['undo']==0
    expect(runner.get_by_role('button',name=L['stepSkip'],exact=True)).to_have_count(0)
    expect(redo_button).to_be_visible()
    capture(page,context,ax,out,'history-back',[('textbox',ANSWER),('button',L['stepRedo'])])
    redo_button.click()
    expect(runner.get_by_text(LOOP,exact=True)).to_be_visible()
    redo_boundary=snap(page,vault,readbacks,'history-redo-boundary',note,note_entry,'awaiting-loop-pick','loop')
    assert redo_boundary=={**boundary,'raw':redo_boundary['raw']}
    redo_button.click()
    redo=snap(page,vault,readbacks,'history-redo',note,note_entry,'awaiting-loop-pick','loop')
    assert redo=={**loop,'raw':redo['raw']} and redo['state']['leaf']==back['state']['leaf']
    expect(draft).to_have_value(PENDING)
    expect(runner.locator('.rp-runner-draft-line')).to_have_value(DRAFT)
    record(out,'entry-and-history',typed=typed,loop=loop,boundary=boundary,back=back,redoBoundary=redo_boundary,redo=redo,draft=[DRAFT,PENDING])

    loop_field=runner.get_by_role('textbox',name=LOOP_FIELD,exact=True)
    runner.get_by_role('button',name=L['freeTextSubmit'],exact=True).click()
    expect(runner.get_by_role('alert')).to_have_text(L['freeTextBlankError'])
    expect(loop_field).to_have_attribute('aria-invalid','true')
    expect(loop_field).to_be_focused()
    blank=snap(page,vault,readbacks,'loop-blank',note,note_entry,'awaiting-loop-pick','loop')
    capture(page,context,ax,out,'loop-blank',[('textbox',LOOP_FIELD),('alert','')])
    loop_field.fill(ITEM.split('\n')[0])
    loop_field.press('Enter')
    page.keyboard.type(ITEM.split('\n')[1])
    expect(loop_field).to_have_value(ITEM)
    expect(runner.get_by_role('alert')).to_have_count(0)
    loop_typed=snap(page,vault,readbacks,'loop-enter-no-submit',note,note_entry,'awaiting-loop-pick','loop')
    loop_field.press('Shift+Enter')
    expect(loop_field).to_have_value('')
    expect(runner.get_by_text(LOOP,exact=True)).to_be_visible()
    note_loop=note_entry+'\n'+ITEM
    loop_submitted=snap(page,vault,readbacks,'loop-submitted',note,note_loop,'awaiting-loop-pick','loop')
    record(out,'loop-empty-and-multiline',blank=blank,typed=loop_typed,submitted=loop_submitted)

    runner.locator('button.rp-loop-exit-btn').filter(has_text=re.compile(f'^{re.escape(EXIT)}$')).click()
    modal=page.locator('.rp-snippet-fill-modal:visible')
    expect(modal.get_by_text('PF13 synthetic sidebar snippet',exact=True)).to_be_visible()
    placeholder=modal.get_by_role('textbox',name='Synthetic value',exact=True)
    expect(placeholder).to_be_focused()
    placeholder.fill(VALUE)
    expect(modal.locator('.rp-snippet-preview')).to_have_text(SNIPPET_RESULT)
    before=snap(page,vault,readbacks,'snippet-before-submit',note,note_loop,'awaiting-snippet-fill','snippet')
    capture(page,context,ax,out,'snippet-before-submit',[('textbox','Synthetic value'),('button',LOCALE['snippetFillIn']['confirm'])])
    placeholder.press('Shift+Enter')
    expect(modal).to_have_count(0)
    expect(runner.get_by_text(LAST,exact=True)).to_be_visible()
    note_snippet=note_loop+'\n'+SNIPPET_RESULT
    after=snap(page,vault,readbacks,'snippet-after-submit',note,note_snippet,'at-node','last')
    record(out,'file-snippet-fill',before=before,after=after,preview=SNIPPET_RESULT)

    runner.locator('button.rp-answer-btn').filter(has_text=re.compile(r'^Finish extended run$')).click()
    expect(runner.get_by_role('heading',name='Protocol complete',exact=True)).to_be_visible()
    note_final=fixture['expected']['fromNode']
    complete=snap(page,vault,readbacks,'explicit-complete',note,note_final,'complete')
    for i in range(len(CHECK)):
        expect(checkbox(runner,i)).not_to_be_checked()
        checkbox(runner,i).click()
        expect(checkbox(runner,i)).to_be_checked()
    expect(draft).to_have_value(PENDING)
    expect(runner.locator('.rp-runner-draft-line')).to_have_value(DRAFT)
    dirty=snap(page,vault,readbacks,'explicit-dirty-checked',note,note_final,'complete')
    assert dirty['state']['dirty'] and dirty['state']['checked']==[0,1],dirty
    capture(page,context,ax,out,'explicit-dirty-checked',[('checkbox',label) for label in CHECK])
    # Clear the deliberately synthetic, uninserted draft using Runner controls;
    # checkbox selections survive these edits. Recheck the second box to close.
    draft.fill('')
    runner.get_by_role('button',name=LOCALE['runnerDraft']['deleteLine'],exact=True).click()
    expect(runner.locator('.rp-runner-draft-line')).to_have_count(0)
    for i in range(len(CHECK)):
        expect(checkbox(runner,i)).to_be_checked()
    cleared=snap(page,vault,readbacks,'explicit-draft-cleared',note,note_final,'complete')
    assert not cleared['state']['dirty'] and cleared['state']['checked']==[0,1],cleared
    checkbox(runner,1).click()
    expect(checkbox(runner,1)).not_to_be_checked()
    checkbox(runner,1).press('Space')
    close_after_check(page,runner,note)
    closed=snap(page,vault,readbacks,'explicit-closed',note,note_final,None)
    assert not errors,errors
    record(out,'dirty-completion',complete=complete,dirty=dirty,cleared=cleared,closed=closed,draft=[DRAFT,PENDING],pageErrors=errors)


def main():
    p=argparse.ArgumentParser()
    p.add_argument('out',type=Path)
    args=p.parse_args()
    out=args.out.resolve()
    assert out.parent==TMP and out.name.startswith('pf13-sidebar-flow.') and out.is_dir()
    (out/'results.jsonl').touch(exist_ok=False)
    run=out.name
    assert sha(ARCHIVE)==ARCHIVE_SHA
    root=out/'sidebar'
    vault,verified,fixture=seed(root,run)
    dump(out/'identity.json',dict(run=run,source=subprocess.check_output(['git','rev-parse','HEAD'],cwd=REPO,text=True).strip(),archiveSha=ARCHIVE_SHA,assets=verified,planned=list(CASES)))
    with zipfile.ZipFile(out/'raw-ax.zip','x',zipfile.ZIP_DEFLATED) as ax, zipfile.ZipFile(out/'raw-readbacks.zip','x',zipfile.ZIP_DEFLATED) as readbacks:
        with host(root,vault,verified,'fresh') as (context,page,_proc):
            exercise(context,page,vault,out,fixture,ax,readbacks)
        for k,note in fixture['notes'].items():
            data=(vault/note).read_bytes()
            assert data==fixture['expected'][k].encode(),(note,data)
            readbacks.writestr('after-quit/'+note,data)
        for name,digest in fixture['inputs'].items():
            assert sha(vault/name)==digest,name
            readbacks.writestr('after-quit/'+name,(vault/name).read_bytes())
    rows=[json.loads(line) for line in (out/'results.jsonl').read_text().splitlines()]
    assert [r['case'] for r in rows]==list(CASES)
    assert all(r['verdict']=='PASS' for r in rows)


if __name__=='__main__':
    main()
