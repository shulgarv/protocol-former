from pf13_host import *
import copy

with host() as p:
    note = ROOT / 'vault-current/Protocol Former demo.md'
    proto = ROOT / 'vault-current/Protocols/Protocol Former demo.rp.json'
    before = (note.read_bytes(), proto.read_bytes())
    if p.locator('.modal').count() == 0:
        p.get_by_role('button', name='Try demo protocol', exact=True).click()
    p.locator('.modal').get_by_role('button', name='Try demo protocol', exact=True).click()
    p.wait_for_timeout(300)
    assert (note.read_bytes(), proto.read_bytes()) == before
    p.locator('.rp-runner-session-close-btn').click()
    p.wait_for_timeout(100)
    record('current/demo-reuse-no-overwrite', 'PASS', 'Explicit Try demo reused existing note/protocol byte-for-byte before any new answer')
    doc = json.loads(proto.read_text())
    doc.update(id='pf13-synthetic-matrix', title='Matrix', selfCheckEnabled=True, selfCheckItems=['Synthetic check one', 'Synthetic check two'])
    def node(id, kind, fields, idx):
        return {'id':id, 'kind':kind, 'x':idx*300, 'y':0, 'width':260, 'height':120, 'fields':fields}
    specs = [
        ('start','start',{}),
        ('first','question',{'questionText':'Synthetic first question'}),
        ('free','answer',{'answerText':'Synthetic answer','displayLabel':'Enter synthetic answer','freeText':True,'startPointEnabled':True}),
        ('loop','question',{'questionText':'Synthetic loop','loop':True}),
        ('loopfree','answer',{'answerText':'Synthetic loop item','displayLabel':'Loop free text','freeText':True}),
        ('snippet','snippet',{'snippetPath':'PF13.md','snippetLabel':'Synthetic snippet'}),
        ('last','question',{'questionText':'Synthetic final question'}),
        ('done','answer',{'answerText':'SYNTHETIC_END','displayLabel':'Finish synthetic'})]
    doc['nodes'] = [node(*s,i) for i,s in enumerate(specs)]
    paths = [('start','first'),('first','free'),('free','loop'),('loop','loopfree'),('loopfree','loop'),('loop','snippet'),('snippet','last'),('last','done')]
    doc['edges'] = [{'id':f'edge-{i}','fromNodeId':a,'toNodeId':b,**({'isLoopExit':True,'label':'Exit synthetic loop'} if a=='loop' and b=='snippet' else {})} for i,(a,b) in enumerate(paths)]
    files = {
      'Protocols/A/Matrix.rp.json':json.dumps(doc,ensure_ascii=False,indent=2),
      'Protocols/B/Matrix.rp.json':json.dumps({**copy.deepcopy(doc),'id':'pf13-duplicate-matrix'},ensure_ascii=False,indent=2),
      'Target A.md':'SYNTHETIC_A_START\n',
      'Target B.md':'SYNTHETIC_B_START\n',
      'Snippets/PF13.md':'---\nname: PF13 synthetic snippet\nplaceholders:\n  - id: value\n    label: Synthetic value\n    type: text\n---\nSNIPPET {{value}} END\n'
    }
    p.evaluate('''async files => {
      for (const [path,text] of Object.entries(files)) {
        const parts=path.split('/'); parts.pop(); let dir='';
        for (const part of parts) {dir=dir?dir+'/'+part:part; if(!app.vault.getAbstractFileByPath(dir)) await app.vault.createFolder(dir)}
        if(app.vault.getAbstractFileByPath(path)) throw Error('Refuse overwrite '+path);
        await app.vault.create(path,text);
      }
      await app.workspace.getLeaf(false).openFile(app.vault.getAbstractFileByPath('Target A.md'));
    }''',files)
    record('current/synthetic-fixture-seed','PASS',{'paths':list(files),'using':'real vault APIs, no fixture overwrite'})
    p.get_by_role('button',name='Run protocol',exact=True).click()
    p.wait_for_timeout(200)
    print(json.dumps(state(p),ensure_ascii=False,indent=2))
