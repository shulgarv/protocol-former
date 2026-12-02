"""Resume bounded dirty/save/backdrop native scenarios after setup-only title assertions."""
from editor_host import *
with host() as p:
    original=sha()
    m=open_node(p,'q')
    field=m.get_by_role('textbox',name='Question text',exact=True)
    field.fill('SYNTHETIC_QUESTION_DIRTY_CANCEL')
    p.keyboard.press('Escape')
    c=p.locator(CONFIRM)
    c.wait_for()
    assert c.get_by_role('button',name='Cancel',exact=True).evaluate('e=>e===document.activeElement')
    names=ax(p,'question-dirty-confirm-accepted')
    assert any(n['role']=='dialog' and n['name']=='Save changes to this node?' for n in names)
    p.keyboard.press('Shift+Tab')
    assert c.get_by_role('button',name='Save',exact=True).evaluate('e=>e===document.activeElement')
    p.keyboard.press('Tab')
    assert c.get_by_role('button',name='Cancel',exact=True).evaluate('e=>e===document.activeElement')
    p.keyboard.press('Escape')
    c.wait_for(state='detached')
    assert field.input_value()=='SYNTHETIC_QUESTION_DIRTY_CANCEL'
    assert field.evaluate('e=>e===document.activeElement')
    assert sha()==original
    record('question/dirty-confirm-safe-focus-tab-escape-cancel-retains',{'focus':focus(p),'hash':sha()})
    m.get_by_role('button',name='Cancel',exact=True).click()
    c.get_by_role('button',name='Cancel',exact=True).click()
    assert field.input_value()=='SYNTHETIC_QUESTION_DIRTY_CANCEL' and sha()==original
    record('question/dirty-cancel-button-retains',{'hash':sha(),'focus':focus(p)})
    m.get_by_role('button',name='Cancel',exact=True).click()
    c.get_by_role('button',name='Discard',exact=True).click()
    m.wait_for(state='detached')
    f=assert_node_focus(p,'q')
    assert sha()==original
    record('question/discard-retains-file-and-restores-node-focus',{'focus':f,'hash':sha()})

    m=open_node(p,'q')
    field=m.get_by_role('textbox',name='Question text',exact=True)
    field.fill('SYNTHETIC_QUESTION_CONFIRM_SAVE')
    p.keyboard.press('Escape')
    p.locator(CONFIRM).get_by_role('button',name='Save',exact=True).click()
    m.wait_for(state='detached')
    f=assert_node_focus(p,'q')
    assert value('q','questionText')=='SYNTHETIC_QUESTION_CONFIRM_SAVE'
    record('question/dirty-confirm-save-persists-and-focus-return',{'focus':f,'hash':sha(),'value':value('q','questionText')})

    m=open_node(p,'q')
    field=m.get_by_role('textbox',name='Question text',exact=True)
    field.fill('SYNTHETIC_QUESTION_FOOTER_SAVE')
    m.get_by_role('button',name='Save',exact=True).click()
    m.wait_for(state='detached')
    f=assert_node_focus(p,'q')
    assert value('q','questionText')=='SYNTHETIC_QUESTION_FOOTER_SAVE'
    record('question/footer-save-persists-and-focus-return',{'focus':f,'hash':sha()})

    # True pointer-origin guard: press inside field, release outside modal.
    before=sha()
    m=open_node(p,'q')
    field=m.get_by_role('textbox',name='Question text',exact=True)
    field.fill('SYNTHETIC_QUESTION_BACKDROP_DIRTY')
    box=field.bounding_box()
    assert box
    p.mouse.move(box['x']+15,box['y']+15)
    p.mouse.down()
    p.mouse.move(8,8,steps=8)
    p.mouse.up()
    assert m.count()==1 and p.locator(CONFIRM).count()==0
    assert field.input_value()=='SYNTHETIC_QUESTION_BACKDROP_DIRTY' and sha()==before
    record('question/inside-pointer-release-backdrop-does-not-close',{'hash':sha(),'focus':focus(p)})
    # Genuine backdrop press requests dirty close; it must not discard.
    p.mouse.click(8,8)
    p.locator(CONFIRM).wait_for()
    assert sha()==before
    p.locator(CONFIRM).get_by_role('button',name='Cancel',exact=True).click()
    assert field.input_value()=='SYNTHETIC_QUESTION_BACKDROP_DIRTY'
    record('question/genuine-backdrop-dirty-confirm-cancel',{'hash':sha(),'focus':focus(p)})
    field.fill(value('q','questionText'))
    p.mouse.click(8,8)
    m.wait_for(state='detached')
    f=assert_node_focus(p,'q')
    assert sha()==before
    record('question/clean-backdrop-focus-return',{'hash':sha(),'focus':f})
