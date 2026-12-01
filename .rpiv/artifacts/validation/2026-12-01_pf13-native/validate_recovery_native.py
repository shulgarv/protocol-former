from pf13_host import *


def fault_save(p):
    p.evaluate('''() => {
      window.__pf13SaveOriginals=app.workspace.getLeavesOfType('markdown')
        .filter(l=>l.view.file?.path==='Target A renamed.md').map(l=>({view:l.view,save:l.view.save}));
      if(!window.__pf13SaveOriginals.length) throw Error('No target editor');
      for(const x of window.__pf13SaveOriginals) x.view.save=async function(...args) {
        await x.save.apply(this,args); throw Error('PF13 synthetic post-save rejection');
      };
    }''')


def restore_save(p):
    p.evaluate('''()=>{for(const x of window.__pf13SaveOriginals)x.view.save=x.save; delete window.__pf13SaveOriginals}''')


with host() as p:
    p.get_by_role('button',name='Run protocol',exact=True).click()
    p.locator('.prompt-input').fill('Matrix')
    p.keyboard.press('Enter')
    p.locator('.rp-free-text-answer-textarea').wait_for()
    fault_save(p)
    p.locator('.rp-free-text-answer-textarea').fill('SYNTHETIC_RECOVERY_FIXED_OUTPUT')
    p.locator('.rp-free-text-answer-textarea').press('Shift+Enter')
    retry=p.get_by_role('button',name='Retry saving',exact=True)
    retry.wait_for(state='visible')
    copy=p.get_by_role('button',name='Copy protocol result',exact=True)
    assert copy.is_visible()
    classes=p.locator('.rp-runner-session-root').get_attribute('class')
    assert 'rp-state-actions' in classes and 'rp-state-content-only' not in classes
    assert (ROOT/'vault-current/Target A renamed.md').read_text().count('SYNTHETIC_RECOVERY_FIXED_OUTPUT')==1
    p.screenshot(path=str(ROOT/'current-recovery-visible-buttons-after.png'))
    copy.click()
    copied=p.evaluate('require("electron").clipboard.readText()')
    assert 'SYNTHETIC_RECOVERY_FIXED_OUTPUT' in copied, copied
    restore_save(p)
    retry.click()
    p.locator('.rp-free-text-answer-textarea').wait_for()
    assert (ROOT/'vault-current/Target A renamed.md').read_text().count('SYNTHETIC_RECOVERY_FIXED_OUTPUT')==1
    record('current/ambiguous-write-recovery-buttons-fixed','PASS',{'nativeVisibleRetryCopy':True,'clipboard':copied,'singlePersistedInsertionAfterRetry':True,'fault':'injected rejection AFTER real editor save'})
    p.locator('.rp-loop-exit-btn').click()
    p.locator('.rp-snippet-modal-free-text').fill('FIXED_PASS_SNIPPET')
    p.locator('.rp-snippet-modal-free-text').press('Shift+Enter')
    p.locator('.rp-answer-btn').wait_for()
    p.locator('.rp-answer-btn').click()
    p.get_by_role('heading',name='Protocol complete',exact=True).wait_for()
    p.locator('.rp-runner-draft-input').fill('SYNTHETIC_RECOVERY_FIXED_DRAFT')
    fault_save(p)
    p.get_by_role('button',name='Insert conclusion',exact=True).click()
    recovery=p.locator('.rp-runner-session-actions .rp-answer-btn')
    recovery.first.wait_for(state='visible')
    assert recovery.count()==2 and recovery.nth(1).is_visible()
    classes=p.locator('.rp-runner-session-root').get_attribute('class')
    assert 'rp-state-actions' in classes and 'rp-state-content-only' not in classes
    assert (ROOT/'vault-current/Target A renamed.md').read_text().count('SYNTHETIC_RECOVERY_FIXED_DRAFT')==1
    recovery.nth(1).click()
    copied=p.evaluate('require("electron").clipboard.readText()')
    assert copied=='SYNTHETIC_RECOVERY_FIXED_DRAFT',copied
    p.screenshot(path=str(ROOT/'current-completed-draft-recovery-after.png'))
    restore_save(p)
    recovery.first.click()
    p.wait_for_timeout(200)
    assert (ROOT/'vault-current/Target A renamed.md').read_text().count('SYNTHETIC_RECOVERY_FIXED_DRAFT')==1
    assert 'rp-state-content-only' in p.locator('.rp-runner-session-root').get_attribute('class')
    assert p.locator('.rp-runner-draft-input').input_value()=='SYNTHETIC_RECOVERY_FIXED_DRAFT'
    record('current/completed-draft-recovery-buttons-fixed','PASS',{'nativeVisibleInsertCopy':True,'clipboard':copied,'singlePersistedInsertionAfterRetry':True,'fault':'injected rejection AFTER real editor save; completed runner'})
