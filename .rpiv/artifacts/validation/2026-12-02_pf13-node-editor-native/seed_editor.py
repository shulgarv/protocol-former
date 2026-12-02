"""Seed fresh synthetic editor fixtures and install exact local assets."""
import datetime
import hashlib
import json
import shutil
from pathlib import Path
ROOT=Path(__file__).resolve().parent
REPO=Path('/home/hermes/projects/protocol-former')
VAULT=ROOT/'vault'
assert (VAULT/'.obsidian/app.json').exists()
plugin=VAULT/'.obsidian/plugins/radiprotocol'
plugin.mkdir(parents=True,exist_ok=False)
expected={'main.js':'60fc639f1fb9017c042ade1380c1c7b1c32743aadd3030a99707de50fefaab9f','styles.css':'274e0dc26b92f74204b36895c0469c729e7c62b5c5bed49a97073671d55cad37','manifest.json':'1ed10771a98db178a29054633054288437a4b8475a1f05a87188c10adba4d2ac'}
for name,sha in expected.items():
    assert hashlib.sha256((REPO/name).read_bytes()).hexdigest()==sha,name
    shutil.copy2(REPO/name,plugin/name)
    assert (plugin/name).read_bytes()==(REPO/name).read_bytes()
settings={'snippetFolderPath':'Snippets','protocolFolderPath':'Protocols','locale':'en','textSeparator':'newline','libraryRegistryUrl':'','textExpansionEnabled':False,'textExpansionPhrases':[]}
(plugin/'data.json').write_text(json.dumps(settings,indent=2)+'\n')
now=datetime.datetime.now(datetime.timezone.utc).isoformat()
def node(id,kind,x,y,fields):
    return {'id':id,'kind':kind,'x':x,'y':y,'width':240,'height':100,'fields':fields}
doc={'schema':'radiprotocol.protocol','version':1,'id':'pf13-editor-synthetic','title':'Synthetic editor matrix','createdAt':now,'updatedAt':now,'nodes':[
node('start','start',0,0,{}),node('q','question',300,0,{'questionText':'SYNTHETIC_QUESTION_BASE'}),node('a','answer',300,200,{'displayLabel':'Synthetic answer','answerText':'SYNTHETIC_ANSWER_BASE','freeText':False}),node('s','snippet',600,0,{'snippetLabel':'SYNTHETIC_SNIPPET_BASE','snippetPath':'Alpha.md'})],
'edges':[{'id':'e0','fromNodeId':'start','toNodeId':'q'},{'id':'e1','fromNodeId':'q','toNodeId':'a'},{'id':'e2','fromNodeId':'a','toNodeId':'s'}]}
managed={**doc,'id':'pf13-editor-managed-synthetic','title':'Synthetic managed editor'}
files={'Protocols/Editor.rp.json':json.dumps(doc,indent=2)+'\n','Protocols/library/synthetic/1-0-0/Managed.rp.json':json.dumps(managed,indent=2)+'\n','Snippets/Alpha.md':'---\nname: Synthetic Alpha\n---\nSYNTHETIC_ALPHA\n','Snippets/Beta.md':'---\nname: Synthetic Beta\n---\nSYNTHETIC_BETA\n','Snippets/Group/Gamma.md':'---\nname: Synthetic Gamma\n---\nSYNTHETIC_GAMMA\n'}
for rel,text in files.items():
    p=VAULT/rel
    p.parent.mkdir(parents=True,exist_ok=True)
    assert not p.exists(),rel
    p.write_text(text)
(ROOT/'seed.json').write_text(json.dumps({'assets':expected,'files':{rel:hashlib.sha256((VAULT/rel).read_bytes()).hexdigest() for rel in files},'settings':settings},indent=2)+'\n')
(ROOT/'seed-document.json').write_text(json.dumps(doc,indent=2)+'\n')
print(json.dumps({'assets':expected,'fixtures':list(files)},indent=2))
