"""Recheck gated save, distinguishing existing viewport writes from node edits."""
from editor_host import *
with host() as p:
    m=open_node(p,'q')
    p.wait_for_timeout(650) # Settle existing viewport debounce, not suppress it.
    before=sha()
    field=m.get_by_role('textbox',name='Question text',exact=True)
    field.fill('SYNTHETIC_QUESTION_GATED_D')
    p.evaluate('''path => {
      if(window.__pfEditorFault)throw Error('Existing fault');
      const a=app.vault.adapter,s=app.plugins.plugins.radiprotocol.protocolDocumentStore;
      const f=window.__pfEditorFault={original:a.write,originalUpdate:s.update,operations:[],attempts:0,successful:0};
      f.gate=new Promise(resolve=>{f.release=resolve;});
      s.update=async function(candidate,mutator){
        if(candidate!==path)return f.originalUpdate.call(this,candidate,mutator);
        return f.originalUpdate.call(this,candidate,existing=>{
          const next=mutator(existing);
          f.operations.push({kind:next.nodes===existing.nodes&&next.edges===existing.edges?'viewport-only':'node-edit',q:next.nodes.find(n=>n.id==='q').fields.questionText});
          return next;
        });
      };
      a.write=async function(candidate,payload,...args){
        if(candidate!==path)return f.original.call(this,candidate,payload,...args);
        f.attempts++;
        await f.gate;
        const result=await f.original.call(this,candidate,payload,...args);f.successful++;return result;
      };
    }''',PATH)
    try:
        m.get_by_role('button',name='Save',exact=True).click()
        p.wait_for_function('__pfEditorFault.attempts===1')
        m.get_by_role('button',name='Save',exact=True).click()
        field.fill('SYNTHETIC_QUESTION_NEWER_E')
        p.keyboard.press('Escape')
        assert m.count()==1 and p.locator(CONFIRM).count()==0
        assert p.evaluate('__pfEditorFault.attempts')==1 and sha()==before
        record('question/gated-recheck-busy-close-and-duplicate-save',{'hash':sha(),'stats':p.evaluate('() => ({attempts:__pfEditorFault.attempts,operations:__pfEditorFault.operations})')})
        p.evaluate('() => {__pfEditorFault.release();}')
        p.wait_for_function('''() => app.workspace.getLeavesOfType('radiprotocol-protocol-editor')[0].view.doc.nodes.find(n=>n.id==='q').fields.questionText==='SYNTHETIC_QUESTION_GATED_D' ''')
        assert value('q','questionText')=='SYNTHETIC_QUESTION_GATED_D'
        assert field.input_value()=='SYNTHETIC_QUESTION_NEWER_E'
        p.keyboard.press('Escape')
        p.locator(CONFIRM).get_by_role('button',name='Cancel',exact=True).click()
        assert field.input_value()=='SYNTHETIC_QUESTION_NEWER_E'
        m.get_by_role('button',name='Cancel',exact=True).click()
        p.locator(CONFIRM).get_by_role('button',name='Discard',exact=True).click()
        m.wait_for(state='detached')
        f=assert_node_focus(p,'q')
        p.wait_for_timeout(650) # Observe, rather than disable, viewport persistence.
        assert value('q','questionText')=='SYNTHETIC_QUESTION_GATED_D'
        assert 'SYNTHETIC_QUESTION_GATED_D' in p.locator('.rp-protocol-editor-node[data-node-id="q"]').inner_text()
        stats=p.evaluate('() => ({attempts:__pfEditorFault.attempts,successful:__pfEditorFault.successful,operations:__pfEditorFault.operations})')
        assert [x for x in stats['operations'] if x['kind']=='node-edit']==[{'kind':'node-edit','q':'SYNTHETIC_QUESTION_GATED_D'}],stats
        assert all(x['q']=='SYNTHETIC_QUESTION_GATED_D' for x in stats['operations']),stats
        assert stats['attempts']==stats['successful']==len(stats['operations']),stats
        (ROOT/((RUN+'-' if RUN else '')+'gated-write-classification.json')).write_text(json.dumps(stats,indent=2)+'\n')
        record('question/gated-save-one-node-edit-newer-draft-discard-keeps-confirmed',{'hash':sha(),'focus':f,'stats':stats,'note':'Extra viewport-only writes are measured, not misclassified as duplicate node Save'})
    finally:
        p.evaluate('''() => {const f=window.__pfEditorFault;if(f){f.release();app.plugins.plugins.radiprotocol.protocolDocumentStore.update=f.originalUpdate;app.vault.adapter.write=f.original;delete window.__pfEditorFault;}}''')
