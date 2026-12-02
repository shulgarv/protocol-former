"""Native before/after reproduction: dirty-backdrop Cancel focus containment."""
import sys
from editor_host import *
phase=sys.argv[1]
assert phase in ['before','after']
with host() as p:
    m=open_node(p,'q')
    p.wait_for_timeout(650)
    before=sha()
    field=m.get_by_role('textbox',name='Question text',exact=True)
    saved=value('q','questionText')
    field.fill('SYNTHETIC_BACKDROP_CANCEL_FOCUS_DRAFT')
    p.mouse.click(8,8)
    p.locator(CONFIRM).get_by_role('button',name='Cancel',exact=True).click()
    assert p.locator(CONFIRM).count()==0 and m.count()==1
    assert field.input_value()=='SYNTHETIC_BACKDROP_CANCEL_FOCUS_DRAFT' and sha()==before
    f=focus(p)
    nodes=ax(p,'backdrop-cancel-focus-'+phase)
    if phase=='before':
        assert not f['inParent'] and f['cls']=='rp-protocol-editor-modal-backdrop',f
        result='OBSERVED_DEFECT'
    else:
        assert f['inParent'] and f['cls']=='rp-protocol-editor-modal-close' and f['hostActive'],f
        p.keyboard.press('Tab')
        assert field.evaluate('e=>e===document.activeElement&&e.isActiveElement()')
        p.keyboard.press('Shift+Tab')
        assert m.locator('.rp-protocol-editor-modal-close').evaluate('e=>e===document.activeElement')
        result='PASS'
    row={'phase':phase,'result':result,'focusAfterCancel':f,'fileHashUnchanged':sha(),'draftRetained':True,'focusedAX':[n for n in nodes if any(x['name']=='focused' and x['value'].get('value') is True for x in n.get('properties',[]))]}
    target=ROOT/('backdrop-cancel-focus-'+phase+'.json')
    assert not target.exists()
    target.write_text(json.dumps(row,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps(row,ensure_ascii=False,indent=2))
    field.fill(saved)
    m.locator('.rp-protocol-editor-modal-close').click()
    m.wait_for(state='detached')
    assert_node_focus(p,'q')
