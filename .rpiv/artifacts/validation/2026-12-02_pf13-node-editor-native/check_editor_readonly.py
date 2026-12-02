"""Synthetic managed-path native node-editor write guards, not installer E2E."""
from editor_host import *
with host() as p:
    original=sha(MANAGED)
    load(p,MANAGED)
    p.wait_for_timeout(650)
    assert p.locator('.rp-protocol-editor-library-banner').is_visible()
    assert p.evaluate('app.workspace.getLeavesOfType("radiprotocol-protocol-editor")[0].view.libraryReadOnly') is True
    assert sha(MANAGED)==original
    record('managed/read-only-path-banner-and-unchanged-load',{'hash':sha(MANAGED),'banner':p.locator('.rp-protocol-editor-library-banner').inner_text(),'scope':'synthetic managed path, not actual package install'})
    p.evaluate('''path => {
      const a=app.vault.adapter;
      const f=window.__pfEditorFault={original:a.write,attempts:0};
      a.write=async function(candidate,...args){if(candidate===path)f.attempts++;return f.original.call(this,candidate,...args);};
    }''',MANAGED)
    try:
        m=open_node(p,'q')
        field=m.get_by_role('textbox',name='Question text',exact=True)
        field.fill('SYNTHETIC_MANAGED_MUST_NOT_SAVE')
        m.get_by_role('button',name='Save',exact=True).click()
        p.wait_for_selector('.notice:has-text("read-only")')
        p.wait_for_timeout(450)
        assert m.count()==1 and sha(MANAGED)==original
        assert p.evaluate('__pfEditorFault.attempts')==0
        assert value('q','questionText',MANAGED)=='SYNTHETIC_QUESTION_BASE'
        ax(p,'managed-save-denied')
        p.screenshot(path=str(ROOT/((RUN+'-' if RUN else '')+'managed-save-denied-native.png')))
        record('managed/native-save-denied-zero-file-writes',{'hash':sha(MANAGED),'attempts':0,'typedTextRetained':field.input_value(),'ui':'Form and Save remain enabled; actual write is rejected with notice, not disabled-field UX'})
        m.get_by_role('button',name='Delete',exact=True).click()
        p.wait_for_timeout(60)
        assert p.locator(CONFIRM).count()==0
        assert len(data(MANAGED)['nodes'])==4 and sha(MANAGED)==original
        assert p.evaluate('__pfEditorFault.attempts')==0
        record('managed/native-delete-denied-no-confirmation-or-write',{'hash':sha(MANAGED),'attempts':0,'nodeCount':len(data(MANAGED)['nodes'])})
        m.get_by_role('button',name='Cancel',exact=True).click()
        p.locator(CONFIRM).get_by_role('button',name='Discard',exact=True).click()
        m.wait_for(state='detached')
        f=assert_node_focus(p,'q')
        assert sha(MANAGED)==original and p.evaluate('__pfEditorFault.attempts')==0
        record('managed/discard-draft-focus-return-file-unchanged',{'hash':sha(MANAGED),'focus':f,'attempts':0})
    finally:
        release_fault(p)
    load(p,PATH)
    assert p.evaluate('app.workspace.getLeavesOfType("radiprotocol-protocol-editor")[0].view.libraryReadOnly') is False
    p.wait_for_timeout(650)
