"""Native prewrite rejection/retry and in-flight-save/new-edit protection."""
from editor_host import *
with host() as p:
    before=sha()
    m=open_node(p,'q')
    field=m.get_by_role('textbox',name='Question text',exact=True)
    field.fill('SYNTHETIC_QUESTION_RETRY_SAVED')
    p.evaluate('''path => {
      if(window.__pfEditorFault)throw Error('Existing fault');
      const a=app.vault.adapter;
      const f=window.__pfEditorFault={original:a.write,attempts:0,successful:0,rejectOnce:true};
      a.write=async function(candidate,...args){
        if(candidate!==path)return f.original.call(this,candidate,...args);
        f.attempts++;
        if(f.rejectOnce){f.rejectOnce=false;throw Error('PF13_SYNTHETIC_PREWRITE_REJECTION');}
        const result=await f.original.call(this,candidate,...args);f.successful++;return result;
      };
    }''',PATH)
    try:
        m.get_by_role('button',name='Save',exact=True).click()
        p.wait_for_selector('.notice:has-text("PF13_SYNTHETIC_PREWRITE_REJECTION")')
        assert sha()==before and m.count()==1
        assert field.input_value()=='SYNTHETIC_QUESTION_RETRY_SAVED'
        stats=p.evaluate('() => ({attempts:__pfEditorFault.attempts,successful:__pfEditorFault.successful})')
        assert stats=={'attempts':1,'successful':0}
        ax(p,'question-save-rejection')
        p.screenshot(path=str(ROOT/((RUN+'-' if RUN else '')+'save-rejection-native.png')))
        record('question/prewrite-rejection-retains-form-and-file',{'hash':sha(),'stats':stats,'focus':focus(p),'fault':'synthetic adapter.write rejection before disk write, not physical IO fault'})
        m.get_by_role('button',name='Cancel',exact=True).click()
        p.locator(CONFIRM).wait_for()
        p.locator(CONFIRM).get_by_role('button',name='Cancel',exact=True).click()
        assert field.input_value()=='SYNTHETIC_QUESTION_RETRY_SAVED' and sha()==before
        record('question/failed-save-remains-dirty-and-cancellable',{'hash':sha()})
        m.get_by_role('button',name='Save',exact=True).click()
        m.wait_for(state='detached')
        f=assert_node_focus(p,'q')
        assert value('q','questionText')=='SYNTHETIC_QUESTION_RETRY_SAVED'
        stats=p.evaluate('() => ({attempts:__pfEditorFault.attempts,successful:__pfEditorFault.successful})')
        assert stats=={'attempts':2,'successful':1}
        record('question/retry-after-rejection-persists-once-focus-return',{'hash':sha(),'stats':stats,'focus':f})
    finally:
        release_fault(p)

    assert p.evaluate("typeof window.__pfEditorFault")=="undefined"
