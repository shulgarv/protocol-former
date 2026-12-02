"""Install a minimal synthetic plugin; no Protocol Former code is loaded."""
import hashlib
import json
from pathlib import Path
ROOT = Path(__file__).resolve().parent
TARGET = ROOT/'vault/.obsidian/plugins/pf13-toggle-probe'
TARGET.mkdir(parents=True, exist_ok=False)
main = r'''const {Plugin, PluginSettingTab, Setting, ToggleComponent, apiVersion} = require('obsidian');
module.exports = class ProbePlugin extends Plugin {
  onload() {
    const probe = {apiVersion, controls: {}, changes: [], renderCount: 0};
    const specs = [
      {id:'stock-false', label:'Stock false', value:false, direct:false, named:false},
      {id:'stock-true', label:'Stock true', value:true, direct:false, named:false},
      {id:'named-true', label:'Named true', value:true, direct:false, named:true},
      {id:'direct-true', label:'Direct true', value:true, direct:true, named:true}
    ];
    const add = (setting, spec) => {
      const setup = toggle => {
        toggle.toggleEl.dataset.probeId = spec.id;
        if(spec.named) toggle.toggleEl.setAttribute('aria-label', spec.label);
        toggle.setValue(spec.value).onChange(value => probe.changes.push({id:spec.id,value}));
        probe.controls[spec.id] = toggle;
      };
      if(spec.direct) setup(new ToggleComponent(setting.controlEl));
      else setting.addToggle(setup);
    };
    class ProbeTab extends PluginSettingTab {
      display() {
        this.containerEl.empty(); probe.controls = {}; probe.changes = []; probe.renderCount++;
        for(const spec of specs) add(new Setting(this.containerEl).setName(spec.label), spec);
        const row = new Setting(this.containerEl).setName('Plain HTML true');
        const label = row.controlEl.createEl('label'); label.setAttribute('aria-label','Plain HTML true');
        const input = label.createEl('input', {type:'checkbox'}); input.dataset.probeId='html-true'; input.checked=true;
      }
    }
    this.addSettingTab(new ProbeTab(this.app,this));
    window.pf13Probe = probe;
  }
  onunload() { delete window.pf13Probe; }
};
'''
(TARGET/'main.js').write_text(main)
(TARGET/'manifest.json').write_text(json.dumps({'id':'pf13-toggle-probe','name':'Synthetic Toggle Probe','version':'0.0.1','minAppVersion':'1.7.2','description':'Synthetic public ToggleComponent reproduction only.','author':'Local synthetic fixture','isDesktopOnly':True},indent=2)+'\n')
(ROOT/'probe-install.json').write_text(json.dumps({name:hashlib.sha256((TARGET/name).read_bytes()).hexdigest() for name in ['main.js','manifest.json']},indent=2)+'\n')
print(TARGET)
