"""Native Runner target deletion: two presentations, ready vs queued write."""
import hashlib
import json
import os
import re
from pathlib import Path
from playwright.sync_api import expect
from host import ROOT, VAULT, host

RUN = os.environ['PF13_DELETE_RUN']
assert re.fullmatch(r'[a-z0-9-]+', RUN)
OUT = ROOT / RUN
SIDEBAR = 'radiprotocol-sidebar-runner'
STAMP = '2026-01-01T00:00:00.000Z'

SETUP = '''async ({paths,bodies,sidebar,vault})=>{
  const a=app.vault,w=app.workspace,p=app.plugins.plugins.radiprotocol;
  if(a.adapter.basePath!==vault||!p||Object.keys(app.plugins.plugins).length!==1||window.__pf13Delete) throw Error('Wrong scope');
  if(p.inlineRunners.size||p.sidebarRunnersByNote.size||w.getLeavesOfType('radiprotocol-sidebar-runner').length) throw Error('Stale Runner at setup');
  if(!a.getAbstractFileByPath('Protocols')) await a.createFolder('Protocols');
  for(const [key,path] of Object.entries(paths)) if(await a.adapter.exists(path)) throw Error('Refuse fixture overwrite '+path);
  const protocol=await a.create(paths.protocol,bodies.protocol);
  const target=await a.create(paths.target,bodies.target);
  const decoy=await a.create(paths.decoy,bodies.decoy);
  const decoyLeaf=w.getLeaf('tab'); await decoyLeaf.openFile(decoy,{active:true});
  const targetLeaf=w.getLeaf('tab'); await targetLeaf.openFile(target,{active:true});
  w.setActiveLeaf(targetLeaf,{focus:true});
  if(w.getActiveFile()!==target) throw Error('Target is not active');
  const oldMode=p.settings.useSidebarRunner;
  p.settings.useSidebarRunner=sidebar;
  const restorers=[], events=[], mutations=[], locks=[], saveCalls=[];
  let released=null, blocker=null, shell=null, session=null, runnerLeaf=null, trashing=false;
  const wrap=(o,k,body)=>{
    const descriptor=Object.getOwnPropertyDescriptor(o,k), original=o[k];
    if(typeof original!=='function') return;
    o[k]=function(...args){return body.call(this,original,args);};
    restorers.push(()=>{if(descriptor) Object.defineProperty(o,k,descriptor); else delete o[k]; if(o[k]!==original) throw Error('Hook restoration failed '+k);});
  };
  const track=(source,path)=>{if(path===paths.target||path===paths.decoy) mutations.push([source,path]);};
  for (const [k,v] of [['target',targetLeaf.view],['decoy',decoyLeaf.view]]) {
    if(!v.editor||typeof v.editor.replaceRange!=='function') throw Error('Missing native editor '+k);
    wrap(v.editor,'replaceRange',function(orig,args){track('editor.replaceRange',paths[k]);return orig.apply(this,args);});
    wrap(v,'save',function(orig,args){
      saveCalls.push({path:paths[k],trashing,stack:String(new Error().stack).split('\\n').slice(1,7)});
      return orig.apply(this,args);
    });
  }
  for(const k of ['process','modify','append']) wrap(a,k,function(orig,args){track('vault.'+k,args[0]?.path);return orig.apply(this,args);});
  for(const k of ['write','append']) wrap(a.adapter,k,function(orig,args){track('adapter.'+k,args[0]);return orig.apply(this,args);});
  const origLock=p.insertMutex.runExclusive.bind(p.insertMutex);
  wrap(p.insertMutex,'runExclusive',async function(orig,args){
    if(args[0]!==paths.target&&args[0]!==paths.decoy) return orig.apply(this,args);
    const lock={path:args[0],finished:false}; locks.push(lock);
    try {return await orig.apply(this,args);} finally {lock.finished=true;}
  });
  const eventRef=a.on('delete',file=>{events.push({path:file.path,originalTarget:file===target});});
  const getRunner=()=>sidebar?p.sidebarRunnersByNote.get(paths.target)?.view:p.inlineRunners.get(paths.protocol+'#'+paths.target);
  const activate=()=>{w.setActiveLeaf(decoyLeaf,{focus:true}); if(w.getActiveFile()!==decoy) throw Error('Decoy is not active');};
  window.__pf13Delete={
    bind(){
      shell=getRunner(); session=shell?.sessionHost;
      if(!session?.isMounted()||!session.targetDeleteEventRef||session.options.targetNote!==target) throw Error('Expected Runner not bound');
      runnerLeaf=sidebar?p.sidebarRunnersByNote.get(paths.target):null;
    },
    read(){
      const workspace=w.getLeavesOfType('markdown').filter(l=>Object.values(paths).includes(l.view.file?.path)).map(l=>({id:l.id,path:l.view.file.path,text:l.view.editor.getValue()})).sort((a,b)=>a.path.localeCompare(b.path));
      return {workspace, active:w.getActiveFile()?.path??null, indexedTarget:!!a.getAbstractFileByPath(paths.target),
        sameTargetObject:a.getAbstractFileByPath(paths.target)===target,
        decoyLeafId:decoyLeaf.id,decoyBound:decoyLeaf.view.file===decoy,
        mounted:session?.isMounted()??null, listenerAttached:!!session?.targetDeleteEventRef,
        registered:!!getRunner(), runnerLeafPresent:runnerLeaf!==null&&w.getLeavesOfType('radiprotocol-sidebar-runner').includes(runnerLeaf),
        roots:document.querySelectorAll('.rp-runner-session-root').length, locks, events, mutations, saveCalls,
        writing:session?.output?.isWriting()??false,pending:session?.output?.getPendingText()??null};
    },
    reset(){events.length=0; mutations.length=0; locks.length=0; saveCalls.length=0;},
    clearMutations(){mutations.length=0;},
    activate,
    hold:async()=>{
      if(blocker) throw Error('Duplicate gate');
      await new Promise(ready=>{blocker=origLock(paths.target,()=>new Promise(resolve=>{released=resolve; ready();}));});
    },
    release:async()=>{if(released) {released(); released=null; await blocker;}},
    trash:async()=>{
      // Actual native local-trash implementation, not a synthetic event. Never use
      // a system trash or permanent delete, and require the exact original object.
      if(!/^PF13-delete-[a-z0-9-]+-target\\.md$/.test(paths.target)||a.adapter.basePath!==vault||a.getAbstractFileByPath(paths.target)!==target) throw Error('Refuse unscoped trash');
      trashing=true;
      try {await a.trash(target,false);} finally {trashing=false;}
    },
    replacement:async text=>{
      if(a.getAbstractFileByPath(paths.target) || await a.adapter.exists(paths.target)) throw Error('Refuse overwrite');
      const file=await a.create(paths.target,text);
      if(file===target||a.getAbstractFileByPath(paths.target)!==file) throw Error('Wrong replacement object');
    },
    restore:async()=>{
      if(released) await window.__pf13Delete.release();
      a.offref(eventRef); for(const restore of restorers.reverse()) restore();
      p.settings.useSidebarRunner=oldMode;
      delete window.__pf13Delete;
    },
    async detachNotes(){
      // Close only our synthetic editor tabs, not files or unrelated leaves.
      for(const leaf of [targetLeaf,decoyLeaf]) if(w.getLeavesOfType('markdown').includes(leaf)) leaf.detach();
    }
  };
}'''


def frozen(path, obj):
    with path.open('x') as out:
        out.write(json.dumps(obj,indent=2,ensure_ascii=False)+'\n')


def digest(text):
    return hashlib.sha256(text).hexdigest()


def fixtures(mode,phase):
    key=f'{RUN}-{mode}-{phase}'
    paths={'target':f'PF13-delete-{key}-target.md','decoy':f'PF13-delete-{key}-decoy.md','protocol':f'Protocols/PF13 delete {key}.rp.json'}
    def node(id,kind,i,fields):
        return {'id':id,'kind':kind,'x':i*300,'y':0,'width':220,'height':100,'fields':fields}
    control=f'SYNTHETIC_CONTROL_{key}'
    late=f'SYNTHETIC_PENDING_{key}'
    layout=[('start','start',{}),('first','question',{'questionText':'Synthetic control question'}),
            ('control','answer',{'displayLabel':'Write synthetic control','answerText':control}),
            ('next','question',{'questionText':'Synthetic waiting question'}),
            ('late','answer',{'displayLabel':'Submit synthetic pending output','answerText':late}),
            ('finish','question',{'questionText':'Synthetic question after pending output'}),
            ('end','answer',{'displayLabel':'Finish synthetic','answerText':'SYNTHETIC_FINISH'})]
    doc={'schema':'radiprotocol.protocol','version':1,'id':f'pf13-delete-{key}','title':f'PF13 delete {key}',
         'createdAt':STAMP,'updatedAt':STAMP,'nodes':[node(n,k,i,f) for i,(n,k,f) in enumerate(layout)],
         'edges':[{'id':f'e{i}','fromNodeId':a[0],'toNodeId':b[0]} for i,(a,b) in enumerate(zip(layout,layout[1:]))]}
    texts={'protocol':json.dumps(doc,ensure_ascii=False,indent=2)+'\n','target':f'TEST_TARGET {key}\n','decoy':f'TEST_DECOY {key}\n'}
    return paths,texts,control,late,f'TEST_REPLACEMENT {key}\n',doc['title']


def run_case(page,context,mode,phase):
    case=f'{mode}-{phase}'
    paths,bodies,control,late,new_note,title=fixtures(mode,phase)
    target,decoy=VAULT/paths['target'],VAULT/paths['decoy']
    trash=VAULT/'.trash'/paths['target']
    assert not trash.exists()
    page.evaluate(SETUP,{'paths':paths,'bodies':bodies,'sidebar':mode=='sidebar','vault':str(VAULT)})
    state=lambda: page.evaluate('window.__pf13Delete.read()')
    buffers=lambda s: {x['path']:x['text'] for x in s['workspace']}
    read=lambda p:p.read_bytes()
    probe={}
    try:
        assert page.evaluate('app.workspace.getActiveFile().path')==paths['target']
        menu=page.get_by_role('button',name='Run protocol',exact=True)
        menu.click()
        prompt=page.locator('.prompt-input')
        expect(prompt).to_be_visible()
        prompt.fill(title)
        prompt.press('Enter')
        root=page.locator('.rp-runner-session-root')
        expect(root).to_be_visible()
        control_button=root.get_by_role('button',name='1 Write synthetic control',exact=True)
        expect(control_button).to_be_visible()
        page.evaluate('window.__pf13Delete.bind()')
        s=state(); probe['bound']=s
        assert s['registered'] and s['mounted'] and s['listenerAttached'] and s['sameTargetObject'] and s['roots']==1,s
        assert s['runnerLeafPresent']==(mode=='sidebar'),s
        assert buffers(s)=={paths[k]:bodies[k] for k in ('target','decoy')},s
        control_button.click()
        late_button=root.get_by_role('button',name='1 Submit synthetic pending output',exact=True)
        expect(late_button).to_be_visible()
        s=state(); probe['control']=s
        target_control=read(target); decoy_seed=read(decoy)
        assert target_control==(bodies['target']+control).encode()
        assert buffers(s)[paths['target']]==target_control.decode() and buffers(s)[paths['decoy']]==bodies['decoy']
        assert decoy_seed==bodies['decoy'].encode(),s
        assert s['mutations']==[[method,paths['target']] for method in ('editor.replaceRange','vault.modify','adapter.write')],s
        assert s['locks']==[{'path':paths['target'],'finished':True}],s
        page.evaluate('window.__pf13Delete.reset()')
        if phase=='queued':
            page.evaluate('window.__pf13Delete.hold()')
            late_button.click()
            page.wait_for_function('window.__pf13Delete.read().writing')
            s=state(); probe['queued']=s
            assert s['locks']==[{'path':paths['target'],'finished':False}] and not s['mutations'],s
            assert late in s['pending'] and buffers(s)[paths['target']]==target_control.decode() and read(target)==target_control,s
        page.evaluate('window.__pf13Delete.activate()')
        s=state(); probe['beforeTrash']=s
        assert s['active']==paths['decoy'] and s['decoyBound'] and s['registered'] and s['mounted'],s
        assert buffers(s)[paths['decoy']]==bodies['decoy'] and read(decoy)==decoy_seed
        page.evaluate('window.__pf13Delete.trash()')
        page.wait_for_function('window.__pf13Delete.read().events.length===1 && !window.__pf13Delete.read().registered')
        expect(root).to_have_count(0)
        s=state(); probe['afterTrash']=s
        assert s['active']==paths['decoy'] and not s['indexedTarget'] and not s['mounted'] and not s['listenerAttached'] and not s['runnerLeafPresent'],s
        assert s['events']==[{'path':paths['target'],'originalTarget':True}] and not s['mutations'],s
        assert not target.exists() and read(trash)==target_control
        assert buffers(s)=={paths['decoy']:bodies['decoy']} and read(decoy)==decoy_seed,s
        page.screenshot(path=str(OUT/f'{case}-after.png'))
        cdp=context.new_cdp_session(page)
        frozen(OUT/f'{case}-after-ax.json', cdp.send('Accessibility.getFullAXTree'))
        cdp.detach()
        if phase=='queued':
            assert s['writing'] and s['locks'][0]['finished'] is False,s
            page.evaluate('text=>window.__pf13Delete.replacement(text)',new_note)
            s=state(); probe['replacementBeforeRelease']=s
            assert s['indexedTarget'] and not s['sameTargetObject'] and not s['registered'] and s['writing'],s
            assert read(target)==new_note.encode() and read(decoy)==decoy_seed
            assert s['mutations']==[['adapter.write',paths['target']]],s
            # Keep the actual lock ledger; clear only the expected mutation from our explicit create.
            page.evaluate('window.__pf13Delete.clearMutations()')
            page.evaluate('window.__pf13Delete.release()')
            page.wait_for_function('!window.__pf13Delete.read().writing && window.__pf13Delete.read().locks.every(l=>l.finished)')
        # Allow any deferred editor-save callback to surface before the final readback.
        page.wait_for_timeout(350)
        s=state(); probe['final']=s
        assert not s['mutations'] and not s['mounted'] and not s['registered'] and not s['listenerAttached'] and not s['roots'],s
        assert s['saveCalls']==probe['afterTrash']['saveCalls'] and len(s['saveCalls'])==1,s
        save,=s['saveCalls']
        assert save['path']==paths['target'] and save['trashing'] and any('onUnloadFile (app://obsidian.md/app.js:' in x for x in save['stack']),s
        assert s['decoyBound'] and s['decoyLeafId']==probe['bound']['decoyLeafId'] and buffers(s)[paths['decoy']]==bodies['decoy'] and read(decoy)==decoy_seed,s
        assert read(trash)==target_control and late.encode() not in target_control
        assert (read(target)==new_note.encode()) if phase=='queued' else not target.exists()
        paths_to_copy={'decoy':decoy,'trash':trash,'protocol':VAULT/paths['protocol']}
        if phase=='queued': paths_to_copy['replacement']=target
        hashes={}
        for k,path in paths_to_copy.items():
            data=read(path); hashes[k]=digest(data)
            with (OUT/f'{case}-{k}.bytes').open('xb') as f: f.write(data)
        row={'name':case,'result':'PASS','phase':phase,'mode':mode,'paths':paths,'control':control,'pending':late,
             'replacement':new_note if phase=='queued' else None,'sha256':hashes,'observations':probe}
        frozen(OUT/f'{case}.json',row)
        line=json.dumps(row,ensure_ascii=False)
        with (OUT/'results.jsonl').open('a') as f: f.write(line+'\n')
        print(line,flush=True)
    except Exception:
        frozen(OUT/f'{case}-failure.json',{'observations':probe,'state':state(),'runnerDom':page.locator('.rp-runner-session-root').all_inner_texts()})
        raise
    finally:
        page.evaluate('''async () => {if(window.__pf13Delete) {
           try {await window.__pf13Delete.detachNotes();} finally {await window.__pf13Delete.restore();}
        }}''')
        assert page.evaluate('typeof window.__pf13Delete')=='undefined'


if __name__=='__main__':
    OUT.mkdir(exist_ok=False)
    with host() as (context,page):
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        for mode in ('floating','sidebar'):
            for phase in ('ready','queued'):
                run_case(page,context,mode,phase)
        assert not errors,errors
