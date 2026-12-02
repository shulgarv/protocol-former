"""Enable only the locally copied plugin in the new synthetic vault."""
from host import host

with host() as (_, page):
    page.get_by_role('button', name='Trust author and enable plugins', exact=True).click()
    page.evaluate('() => {app.setting.open(); app.setting.openTabById("community-plugins");}')
    row=page.locator('.setting-item[data-plugin-id="radiprotocol"]')
    row.locator('label.checkbox-container').click()
    page.wait_for_function('!!app.plugins.plugins.radiprotocol?.settingTab')
    page.evaluate('() => {app.setting.openTabById("radiprotocol");}')
    page.wait_for_function('app.setting.activeTab?.id === "radiprotocol"')
    assert page.evaluate('Object.keys(app.plugins.plugins)')==['radiprotocol']
    page.evaluate('() => {app.setting.close();}')
